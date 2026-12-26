use super::{
    confirmed_event, generation_id, NotificationDisposition, QuotaResetEvent, QuotaResetReason,
};
use crate::domain::history::{account_fingerprint, generate_local_salt, AccountIdentity};
use crate::domain::usage::{DashboardSnapshot, QuotaWindow};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

const STATE_SCHEMA_VERSION: u32 = 2;

#[derive(Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct Cycle {
    generation_id: String,
    expected_reset_at: DateTime<Utc>,
    confirmed_event: Option<QuotaResetEvent>,
}

#[derive(Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct Observation {
    remaining_percent: u8,
}

#[derive(Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct EventLock {
    lock_expires_at: DateTime<Utc>,
}

/// 只保留重置识别和通知所需的字段，兼容旧版 v2 文件中的同名字段。
#[derive(Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WeeklyResetState {
    schema_version: u32,
    salt: String,
    account_fingerprint: Option<String>,
    window_fingerprint: Option<String>,
    #[serde(default)]
    generation_sequence: u64,
    active_cycle: Option<Cycle>,
    pending_reset_at: Option<DateTime<Utc>>,
    last_event_lock: Option<EventLock>,
    last_observation: Option<Observation>,
}

impl WeeklyResetState {
    pub fn fresh() -> Self {
        Self {
            schema_version: STATE_SCHEMA_VERSION,
            salt: generate_local_salt(),
            account_fingerprint: None,
            window_fingerprint: None,
            generation_sequence: 0,
            active_cycle: None,
            pending_reset_at: None,
            last_event_lock: None,
            last_observation: None,
        }
    }

    pub fn valid(&self) -> bool {
        self.schema_version == STATE_SCHEMA_VERSION
            && account_fingerprint(&self.salt, AccountIdentity::Token("validation")).is_ok()
    }

    pub fn event(&self) -> Option<&QuotaResetEvent> {
        self.active_cycle.as_ref()?.confirmed_event.as_ref()
    }

    pub fn event_mut(&mut self) -> Option<&mut QuotaResetEvent> {
        self.active_cycle.as_mut()?.confirmed_event.as_mut()
    }

    pub fn generation(&self) -> Option<&str> {
        Some(&self.active_cycle.as_ref()?.generation_id)
    }

    /// 选取最早到期的周窗口。缺失或仅有短窗口时保留原基线。
    pub fn weekly_window(snapshot: &DashboardSnapshot) -> Option<(&QuotaWindow, DateTime<Utc>)> {
        snapshot
            .quota_windows
            .iter()
            .filter(|window| (6 * 86400..=8 * 86400).contains(&window.window_seconds))
            .filter_map(|window| Some((window, window.reset_at?)))
            .min_by_key(|(_, reset_at)| *reset_at)
    }

    pub fn observe(
        &mut self,
        identity: AccountIdentity<'_>,
        window: &QuotaWindow,
        reset_at: DateTime<Utc>,
        now: DateTime<Utc>,
    ) -> Option<QuotaResetEvent> {
        let account = account_fingerprint(&self.salt, identity).ok()?;
        let fingerprint = quota_window_fingerprint(&self.salt, &window.id, window.window_seconds);
        let remaining_percent = window.remaining_percent;
        let previous = self
            .last_observation
            .replace(Observation { remaining_percent });
        if self.account_fingerprint.as_ref() != Some(&account)
            || self.window_fingerprint.as_ref() != Some(&fingerprint)
            || self.active_cycle.is_none()
        {
            // 首帧只建立基线，不能把切换账号或窗口当作重置。
            self.generation_sequence = self.generation_sequence.saturating_add(1);
            self.active_cycle = Some(Cycle {
                generation_id: generation_id(
                    &self.salt,
                    &account,
                    &fingerprint,
                    reset_at,
                    self.generation_sequence,
                ),
                expected_reset_at: reset_at,
                confirmed_event: None,
            });
            self.account_fingerprint = Some(account);
            self.window_fingerprint = Some(fingerprint);
            self.pending_reset_at = None;
            self.last_event_lock = None;
            return None;
        }

        let cycle = self.active_cycle.as_mut()?;
        // 先接纳已确认周期的截止时间。若离线跨周，本次快照可能已是再下一周。
        if let Some(event) = cycle.confirmed_event.as_ref().filter(|event| {
            !matches!(
                event.notification_disposition,
                NotificationDisposition::Pending | NotificationDisposition::Claimed
            )
        }) {
            let next = self
                .pending_reset_at
                .or_else(|| (reset_at > cycle.expected_reset_at).then_some(reset_at));
            if let Some(next) = next {
                cycle.expected_reset_at = next;
                self.pending_reset_at = None;
                self.last_event_lock = Some(EventLock {
                    lock_expires_at: event.lock_expires_at,
                });
                cycle.confirmed_event = None;
            }
        }

        // 截止时间提前推进时先暂存，只有旧周期到期或额度恢复才确认重置。
        if reset_at > cycle.expected_reset_at {
            self.pending_reset_at = Some(
                self.pending_reset_at
                    .map_or(reset_at, |known| known.max(reset_at)),
            );
        }

        let previous_percent =
            previous.map_or(remaining_percent, |sample| sample.remaining_percent);
        let reason = if previous_percent < 100 && remaining_percent == 100 {
            QuotaResetReason::QuotaRecovered
        } else if cycle.confirmed_event.is_none()
            && now >= cycle.expected_reset_at
            && self.pending_reset_at.is_some()
        {
            QuotaResetReason::DeadlineReached
        } else {
            return None;
        };
        if self
            .last_event_lock
            .as_ref()
            .is_some_and(|lock| now <= lock.lock_expires_at)
            || cycle
                .confirmed_event
                .as_ref()
                .is_some_and(|event| event.is_locked_at(now))
        {
            return None;
        }

        self.generation_sequence = self.generation_sequence.saturating_add(1);
        cycle.generation_id = generation_id(
            &self.salt,
            &account,
            &fingerprint,
            cycle.expected_reset_at,
            self.generation_sequence,
        );
        let event = confirmed_event(
            &self.salt,
            cycle.generation_id.clone(),
            fingerprint,
            window.window_seconds,
            reason,
            now,
            cycle.expected_reset_at,
            self.pending_reset_at.or(Some(reset_at)),
            previous_percent,
            remaining_percent,
        );
        cycle.confirmed_event = Some(event.clone());
        Some(event)
    }
}

// 维持已落盘的窗口指纹算法，避免升级时把原有窗口识别成新窗口。
fn quota_window_fingerprint(salt: &str, window_id: &str, window_seconds: i64) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"codex-usage-bar:quota-auto-continue:window:v1\0");
    hasher.update(salt.as_bytes());
    hasher.update(b"\0");
    hasher.update(window_id.as_bytes());
    hasher.update(b"\0");
    hasher.update(window_seconds.to_le_bytes());
    hex::encode(hasher.finalize())
}

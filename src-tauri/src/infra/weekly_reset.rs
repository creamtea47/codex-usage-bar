use crate::domain::history::{AccountIdentity, HistoryGenerationInput};
use crate::domain::quota_reset::{NotificationDisposition, QuotaResetEvent, WeeklyResetState};
use crate::domain::usage::{DashboardSnapshot, UsageAccountIdentity};
use crate::infra::accounts::atomic_write;
use crate::infra::quota_audit::{QuotaAuditAction, QuotaAuditLog, QuotaAuditRecord};
use chrono::{DateTime, Utc};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
};

pub const STATE_FILE_NAME: &str = "quota-reset.json";
pub const LEGACY_FILE_NAME: &str = "quota-auto-continue.json";

pub(crate) struct WeeklyResetRuntime {
    path: PathBuf,
    audit: QuotaAuditLog,
    state: Mutex<WeeklyResetState>,
}

fn load_state(path: &Path) -> Option<WeeklyResetState> {
    let state: WeeklyResetState = serde_json::from_slice(&fs::read(path).ok()?).ok()?;
    state.valid().then_some(state)
}

fn save_state(path: &Path, state: &WeeklyResetState) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(state).map_err(|_| "persistence")?;
    atomic_write(path, &bytes)
}

impl WeeklyResetRuntime {
    pub fn new(directory: &Path) -> Self {
        let path = directory.join(STATE_FILE_NAME);
        let audit = QuotaAuditLog::new(directory.to_owned(), Utc::now());
        // 仅在新文件缺失时读取旧版重置基线。旧文件中的其他内容不进入新文件。
        let legacy = !path.exists();
        let loaded = if legacy {
            load_state(&directory.join(LEGACY_FILE_NAME))
        } else {
            load_state(&path)
        };
        let migrated = legacy && loaded.is_some();
        let mut state = loaded.unwrap_or_else(WeeklyResetState::fresh);
        let interrupted = state
            .event_mut()
            .filter(|event| event.notification_disposition == NotificationDisposition::Claimed)
            .map(|event| {
                // 平台可能已接收上次通知，重启后禁止重复投递。
                event.notification_disposition = NotificationDisposition::Failed;
                event.clone()
            });
        if migrated || interrupted.is_some() {
            if save_state(&path, &state).is_err() {
                log::warn!("周额度重置基线保存失败。");
            } else if migrated {
                let _ = audit.append(&QuotaAuditRecord::info(
                    Utc::now(),
                    QuotaAuditAction::StateMigrated,
                ));
            }
        }
        if let Some(event) = interrupted {
            let mut record =
                QuotaAuditRecord::warning(Utc::now(), QuotaAuditAction::NotificationFailed)
                    .with_event(event.event_id, event.generation_id, event.reason);
            record.error_code = Some("claimInterrupted".to_owned());
            let _ = audit.append(&record);
        }
        Self {
            path,
            audit,
            state: Mutex::new(state),
        }
    }

    fn state(&self) -> MutexGuard<'_, WeeklyResetState> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn audit(&self, record: QuotaAuditRecord) {
        if self.audit.append(&record).is_err() {
            log::warn!("周额度重置审计写入失败。");
        }
    }

    /// 直接返回当前快照的趋势分段，通知和趋势使用同一次识别结果。
    pub fn observe_dashboard(
        &self,
        identity: &UsageAccountIdentity,
        snapshot: &DashboardSnapshot,
        now: DateTime<Utc>,
    ) -> Option<HistoryGenerationInput> {
        let (window, reset_at) = WeeklyResetState::weekly_window(snapshot)?;
        let identity = match identity {
            UsageAccountIdentity::AccountId(value) => AccountIdentity::AccountId(value),
            UsageAccountIdentity::Token(value) => AccountIdentity::Token(value),
        };
        let mut state = self.state();
        let previous = state.clone();
        let event = state.observe(identity, window, reset_at, now);
        if *state != previous && save_state(&self.path, &state).is_err() {
            log::warn!("周额度重置基线保存失败。");
        }
        let generation_id = state.generation()?.to_owned();
        drop(state);
        if let Some(event) = event {
            self.audit(reset_confirmed_audit(&event, now));
        }
        Some(HistoryGenerationInput {
            window_id: window.id.clone(),
            window_seconds: window.window_seconds,
            generation_id,
        })
    }

    /// 未处置的通知跨重启保留，去重锁到期也不丢弃。
    pub fn pending_reset_event(&self) -> Option<QuotaResetEvent> {
        self.state()
            .event()
            .filter(|event| event.notification_disposition == NotificationDisposition::Pending)
            .cloned()
    }

    pub fn mark_notification_queued(&self, event_id: &str, now: DateTime<Utc>) -> bool {
        self.mark_notification_disposition(
            event_id,
            NotificationDisposition::Queued,
            QuotaAuditAction::NotificationQueued,
            now,
        )
    }

    /// 在调用平台 `show()` 前原子领取事件；领取成功后 pending 查询立即不可见，保证至多一次。
    pub fn mark_notification_claimed(&self, event_id: &str, now: DateTime<Utc>) -> bool {
        self.mark_notification_disposition(
            event_id,
            NotificationDisposition::Claimed,
            QuotaAuditAction::NotificationClaimed,
            now,
        )
    }

    pub fn mark_notification_failed(&self, event_id: &str, now: DateTime<Utc>) -> bool {
        self.mark_notification_disposition(
            event_id,
            NotificationDisposition::Failed,
            QuotaAuditAction::NotificationFailed,
            now,
        )
    }

    pub fn mark_notification_suppressed(
        &self,
        event_id: &str,
        disposition: NotificationDisposition,
        now: DateTime<Utc>,
    ) -> bool {
        if !matches!(
            disposition,
            NotificationDisposition::SuppressedDisabled | NotificationDisposition::SuppressedQuiet
        ) {
            return false;
        }
        self.mark_notification_disposition(
            event_id,
            disposition,
            QuotaAuditAction::NotificationSuppressed,
            now,
        )
    }

    fn mark_notification_disposition(
        &self,
        event_id: &str,
        disposition: NotificationDisposition,
        action: QuotaAuditAction,
        now: DateTime<Utc>,
    ) -> bool {
        let mut persisted = self.state();
        let Some(event) = persisted
            .event_mut()
            .filter(|event| event.event_id == event_id)
        else {
            return false;
        };
        let transition_allowed = match disposition {
            NotificationDisposition::Claimed => {
                event.notification_disposition == NotificationDisposition::Pending
            }
            NotificationDisposition::Queued | NotificationDisposition::Failed => {
                event.notification_disposition == NotificationDisposition::Claimed
            }
            NotificationDisposition::SuppressedDisabled
            | NotificationDisposition::SuppressedQuiet => {
                event.notification_disposition == NotificationDisposition::Pending
            }
            NotificationDisposition::Pending => false,
        };
        if !transition_allowed {
            return false;
        }
        event.notification_disposition = disposition;
        let mut audit = QuotaAuditRecord::info(now, action).with_event(
            event.event_id.clone(),
            event.generation_id.clone(),
            event.reason,
        );
        audit.error_code = match disposition {
            NotificationDisposition::Failed => Some("platform".to_owned()),
            NotificationDisposition::SuppressedDisabled => Some("suppressedDisabled".to_owned()),
            NotificationDisposition::SuppressedQuiet => Some("suppressedQuiet".to_owned()),
            NotificationDisposition::Pending
            | NotificationDisposition::Claimed
            | NotificationDisposition::Queued => None,
        };
        if save_state(&self.path, &persisted).is_err() {
            log::warn!("额度重置通知处置状态持久化失败：类别=storage。");
            return false;
        }
        drop(persisted);
        self.audit(audit);
        true
    }
}

fn reset_confirmed_audit(event: &QuotaResetEvent, now: DateTime<Utc>) -> QuotaAuditRecord {
    let mut record = QuotaAuditRecord::info(now, QuotaAuditAction::ResetConfirmed).with_event(
        event.event_id.clone(),
        event.generation_id.clone(),
        event.reason,
    );
    record.old_remaining_percent = Some(event.previous_remaining_percent);
    record.new_remaining_percent = Some(event.current_remaining_percent);
    record.old_reset_at = Some(event.expected_reset_at);
    record.new_reset_at = event.next_reset_at;
    record
}

#[cfg(test)]
mod tests;

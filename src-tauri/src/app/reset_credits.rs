use crate::app::account_hub::AccountHub;
use crate::app::notifications::alerts_allowed;
use crate::app::state::{resolved_language, AppState};
use crate::domain::reset_credit_details::{ExpiryNotice, ResetCreditDetails};
use crate::domain::settings::Language;
use crate::domain::usage::ResetCreditAvailability;
use crate::infra::usage;
use chrono::{Local, Utc};
use std::sync::{atomic::Ordering, Arc};
use tauri::{plugin::PermissionState, AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

impl AppState {
    /// 账号页与后台提醒共享按账号串行的只读请求、缓存及凭据轮换。
    pub(crate) async fn reset_credit_details(
        &self,
        force: bool,
    ) -> Result<ResetCreditDetails, String> {
        let _flight = self.reset_credit_query_guard.lock().await;
        let account = self.account.as_ref().ok_or("accountMissing")?;
        if self.retired.load(Ordering::Acquire) {
            return Err("accountMissing".into());
        }
        let generation = {
            let cache = self
                .reset_credit_cache
                .lock()
                .unwrap_or_else(|v| v.into_inner());
            if !force {
                if let Some(value) = cache.get(Utc::now()) {
                    return Ok(value);
                }
            }
            cache.generation()
        };
        let network_revision = self.network_revision.load(Ordering::Acquire);
        let result = async {
            let credentials = account.credentials(false).await?;
            match self
                .usage_client
                .fetch_reset_credit_details(credentials)
                .await
            {
                Err(usage::UsageError::Unauthorized) => {
                    self.usage_client
                        .fetch_reset_credit_details(account.credentials(true).await?)
                        .await
                }
                value => value,
            }
        }
        .await;
        if self.retired.load(Ordering::Acquire) {
            return Err("accountMissing".into());
        }
        if self.network_revision.load(Ordering::Acquire) != network_revision {
            return Err("network".into());
        }
        if let Err(error) = &result {
            log::warn!(
                "Reset credit detail read failed: category={:?}",
                error.code()
            );
        }
        let response = self
            .reset_credit_cache
            .lock()
            .unwrap_or_else(|v| v.into_inner())
            .finish(
                generation,
                &account.id,
                result.map_err(|e| e.code()),
                Utc::now(),
            );
        Ok(response)
    }
}

/// 在用量刷新提交后独立检查。明细网络请求不占用刷新锁，失败也不影响用量排期或连接状态。
pub(crate) fn schedule_expiry_check(
    app: &AppHandle,
    state: &AppState,
    availability: Option<ResetCreditAvailability>,
) {
    if availability.is_none_or(|held| held.available_count == 0) || !state.monitoring_enabled() {
        return;
    }
    let settings = state.current_settings();
    if !settings.notifications.reset_credit_expiry_enabled || !alerts_allowed(&settings) {
        return;
    }
    let Some(account) = &state.account else {
        return;
    };
    let Ok(runtime) = app.state::<Arc<AccountHub>>().resolve(Some(&account.id)) else {
        return;
    };
    if !std::ptr::eq(runtime.as_ref(), state) {
        return;
    }
    let app = app.clone();
    let generation = state.refresh_generation.load(Ordering::Acquire);
    tauri::async_runtime::spawn(async move {
        if !matches!(
            app.notification().permission_state(),
            Ok(PermissionState::Granted)
        ) {
            return;
        }
        check_expiry(&runtime, generation, |label, language, notice| {
            if app
                .notification()
                .builder()
                .title(label)
                .body(expiry_body(language, notice))
                .show()
                .is_err()
            {
                log::warn!("重置卡到期提醒发送失败：类别=platform。");
                return false;
            }
            true
        })
        .await;
    });
}

async fn check_expiry(
    state: &AppState,
    generation: u64,
    notify: impl FnOnce(String, Language, &ExpiryNotice) -> bool,
) {
    let is_current = || {
        state.monitoring_enabled()
            && state.refresh_generation.load(Ordering::Acquire) == generation
            && state.completed_network_revision.load(Ordering::Acquire)
                == state.network_revision.load(Ordering::Acquire)
    };
    if !is_current() || state.reset_credit_details(false).await.is_err() {
        return;
    }

    // 网络等待期间可能已经移除账号、换了一批卡、撤销提醒或进入静默时段。
    let _publish = state.refresh_guard.lock().await;
    let _evaluation = state.notification_evaluation();
    let settings = state.current_settings();
    if !is_current()
        || !settings.notifications.reset_credit_expiry_enabled
        || !alerts_allowed(&settings)
    {
        return;
    }
    let Some(account) = state
        .account
        .as_ref()
        .and_then(|account| account.config())
        .filter(|a| a.enabled)
    else {
        return;
    };
    let now = Utc::now();
    let Some(details) = state
        .reset_credit_cache
        .lock()
        .unwrap_or_else(|v| v.into_inner())
        .get(now)
        .filter(|value| value.status == "ready" && value.account_id == account.id)
    else {
        return;
    };
    state.reset_credit_notifications.notify_expiring(
        &details.credits,
        now,
        settings.notifications.reset_credit_expiry_days,
        settings.notifications.reset_credit_expiry_repeat_hours,
        |notice| notify(account.label, resolved_language(settings.language), notice),
    );
}

fn expiry_body(language: Language, notice: &ExpiryNotice) -> String {
    let count = notice.count;
    let local = notice.earliest.with_timezone(&Local);
    let date = local.format("%Y/%m/%d %H:%M");
    match (language, count) {
        (Language::ZhCn, 1) => format!("1 张重置卡将于 {date} 到期。"),
        (Language::ZhCn, _) => format!("{count} 张重置卡即将到期，最早到期时间为 {date}。"),
        (_, 1) => format!("1 reset credit expires on {date}."),
        (_, _) => format!("{count} reset credits are expiring soon. Earliest expiry: {date}."),
    }
}

#[cfg(test)]
mod tests;

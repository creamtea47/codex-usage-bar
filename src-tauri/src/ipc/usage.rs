use crate::app::account_hub;
use crate::app::account_hub::AccountHub;
use crate::app::refresh::finalize_refresh_result;
use crate::app::state::AppState;
use crate::domain::usage::DashboardSnapshot;
use crate::infra::desktop::MAIN_WINDOW_LABEL;
use crate::infra::desktop::SETTINGS_WINDOW_LABEL;
use crate::ipc::access::require_window_label;
use std::sync::Arc;
use tauri::AppHandle;
use tauri::Manager;
use tauri::State;
use tauri::WebviewWindow;

/// 移除最后一个账号后不能回退到未托管的 Codex 凭据。
fn signed_out(app: &AppHandle, state: &AppState) -> bool {
    state.account.is_none() && app.try_state::<Arc<AccountHub>>().is_some()
}

#[tauri::command]
pub(crate) async fn get_dashboard(
    account_id: Option<String>,
    window: WebviewWindow,
    state: State<'_, Arc<AppState>>,
) -> Result<DashboardSnapshot, String> {
    // 此命令只服务主悬浮卡，设置窗口不会接触用量快照。
    require_window_label(&window, MAIN_WINDOW_LABEL)?;
    let state = account_hub::resolve(window.app_handle(), &state, account_id.as_deref())?;
    if signed_out(window.app_handle(), &state) {
        return Ok(DashboardSnapshot::signed_out());
    }
    Ok(state.current_snapshot().await)
}

#[tauri::command]
pub(crate) async fn refresh_dashboard(
    account_id: Option<String>,
    window: WebviewWindow,
    app: AppHandle,
    state: State<'_, Arc<AppState>>,
) -> Result<DashboardSnapshot, String> {
    require_window_label(&window, MAIN_WINDOW_LABEL)?;
    let state = account_hub::resolve(window.app_handle(), &state, account_id.as_deref())?;
    if signed_out(&app, &state) {
        return Ok(DashboardSnapshot::signed_out());
    }
    let result = state.refresh_dashboard().await;
    Ok(finalize_refresh_result(&app, &state, result).await)
}

#[tauri::command]
pub async fn get_reset_credit_details(
    account_id: String,
    force: Option<bool>,
    window: WebviewWindow,
    hub: State<'_, Arc<AccountHub>>,
) -> Result<crate::domain::reset_credit_details::ResetCreditDetails, String> {
    require_window_label(&window, SETTINGS_WINDOW_LABEL)?;
    let runtime = hub.resolve(Some(&account_id))?;
    runtime.reset_credit_details(force.unwrap_or(false)).await
}

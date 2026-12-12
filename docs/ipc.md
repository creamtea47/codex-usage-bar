# CodexUsageBar v0.10.0 桌面 IPC 参考

[工程架构](architecture.md) · [使用指南](guide-zh.md) · [English guide](guide.md)

[命令注册表](../src-tauri/src/app/bootstrap.rs)包含 36 个命令。表中列出前端传入的参数名和简写的 Rust 类型。窗口、应用句柄及进程状态由 Tauri 注入。调用方从 Promise 获取成功值或错误。Rust 在 [ipc/access.rs](../src-tauri/src/ipc/access.rs) 校验窗口标签，插件权限由 [capabilities](../src-tauri/capabilities/) 限定。

## 命令

| 命令 | JS 参数与类型 | 返回类型 | 允许窗口 |
|---|---|---|---|
| `account_login_pending` | — | `Result<bool,String>` | settings |
| `apply_codex_account` | `accountId: String` | `Result<(),String>` | settings |
| `cancel_account_login` | — | `Result<(),String>` | settings |
| `check_app_update` | — | `Result<AppUpdateInfo,String>` | settings |
| `clear_usage_history` | `accountId: Option<String>` | `Result<(),String>` | settings |
| `enter_lightweight` | — | `Result<(),String>` | settings |
| `get_account_models` | `accountId: String` | `Result<Vec<ModelOption>,String>` | settings |
| `get_accounts` | — | `Result<AccountsResponse,String>` | main, settings |
| `get_app_update_info` | — | `Result<AppUpdateInfo,String>` | main, settings |
| `get_autostart` | — | `Result<bool,String>` | settings |
| `get_dashboard` | `accountId: Option<String>` | `Result<DashboardSnapshot,String>` | main |
| `get_diagnostics` | — | `Result<String,String>` | settings |
| `get_lightweight_measurement` | — | `Result<Option<String>,String>` | settings |
| `get_quota_auto_continue_status` | `accountId: Option<String>` | `Result<QuotaAutoContinueStatus,String>` | settings |
| `get_reset_credit_details` | `accountId: String`, `force: Option<bool>` | `Result<ResetCreditDetails,String>` | settings |
| `get_settings` | — | `Result<Settings,String>` | main, settings |
| `get_usage_analytics` | `accountId: Option<String>`, `request: AnalyticsRequest` | `Result<Value,String>` | settings |
| `get_usage_history` | `request: UsageHistoryRequest`, `accountId: Option<String>` | `Result<UsageHistoryResponse,String>` | settings |
| `import_accounts` | — | `Result<ImportResponse,String>` | settings |
| `install_app_update` | — | `Result<(),String>` | settings |
| `login_and_import` | — | `Result<(),String>` | settings |
| `mark_main_size_manual` | — | `Result<(),String>` | main |
| `open_settings_window` | `section: Option<String>` | `Result<(),String>` | main |
| `refresh_dashboard` | `accountId: Option<String>` | `Result<DashboardSnapshot,String>` | main |
| `remove_account` | `accountId: String` | `Result<(),String>` | settings |
| `report_settings_ui_fault` | `faultCode: SettingsUiFaultCode` | `Result<(),String>` | settings |
| `restore_codex_account` | — | `Result<(),String>` | settings |
| `save_settings` | `settings: Settings` | `Result<Settings,String>` | settings |
| `select_account` | `accountId: String` | `Result<AccountsResponse,String>` | main, settings |
| `send_test_notification` | — | `Result<(),String>` | settings |
| `set_autostart` | `enabled: bool` | `Result<bool,String>` | settings |
| `set_history_enabled` | `enabled: bool` | `Result<Settings,String>` | settings |
| `set_notifications_enabled` | `enabled: bool` | `Result<NotificationEnableResult,String>` | settings |
| `set_quota_auto_continue_enabled` | `enabled: bool`, `accountId: Option<String>` | `Result<QuotaAutoContinueStatus,String>` | settings |
| `test_quota_auto_continue` | `accountId: Option<String>` | `Result<QuotaAutoContinueStatus,String>` | settings |
| `update_account` | `config: AccountConfig` | `Result<(),String>` | settings |

## 事件

| 名称 | 接收窗口 | 有效载荷 |
|---|---|---|
| `dashboard-updated` | main | 选中账号的 DashboardSnapshot |
| `accounts-updated` | 两个窗口 | 空，按调用窗口权限重新查询列表 |
| `account-login-finished` | settings | 空 |
| `usage-history-updated` | settings | 含可空 accountId 的对象 |
| `quota-auto-continue-updated` | settings | 当前账号的 QuotaAutoContinueStatus |
| `settings-updated` | 两个窗口 | Settings |
| `settings-navigate` | settings | 字符串 `"about"` 或 `"accounts"` |
| `app-update-updated` | 两个窗口 | AppUpdateInfo |
| `app-update-progress` | settings | AppUpdateProgress |

## 账号和窗口

- `get_accounts` 和 `select_account` 按调用窗口裁剪响应。`main` 不接收完整账号资料 `details` 及登录文件来源 `codexLogin`。`login_and_import` 在 Rust 中启动系统浏览器登录，前端无需传入凭证或回调地址。`apply_codex_account` 和 `restore_codex_account` 仅支持 Windows 文件凭证存储。
- 可选 `accountId` 缺省时解析当前选择，显式传入已移除账号会返回 `accountMissing`。无账号时，主卡读取和刷新返回未登录快照，接续状态为空且关闭。历史查询、清除、接续开关及测试需要有效账号。切换账号后，前端丢弃先前账号的过期响应。
- `open_settings_window` 的 `section` 可省略，指定时仅接受 `"about"` 和 `"accounts"`。创建窗口时通过 `#about` 或 `#accounts` 定位，已有窗口通过 `settings-navigate` 导航。主卡无账号时可直接打开账号管理。
- `DashboardSnapshot.nextRefreshAt` 表示实际自动刷新截止时间。已暂停的账号没有截止时间。托盘建议值及断线提醒的等待时间由 Rust 计算，无需新增 IPC 或前端定时查询。

## 设置与提醒

`save_settings` 保留总通知开关、历史采集开关和自动接续开关的当前值。设置页分别使用 `set_notifications_enabled`、`set_history_enabled` 和 `set_quota_auto_continue_enabled` 修改这些状态。`set_notifications_enabled` 根据实际系统授权返回 `enabled`、`permission` 和保存后的 `settings`。

重置卡到期规则位于 `Settings.notifications`，缺少字段时按下表补齐。即使总通知开关关闭也可预先保存规则。

| 字段 | 类型 | 默认值 | 有效值 |
|---|---|---|---|
| `resetCreditExpiryEnabled` | `bool` | `true` | 控制到期提醒，独立于到账提醒 `resetCreditEnabled` |
| `resetCreditExpiryDays` | `u8` | `3` | 提前 1–30 天，超出范围取最近边界 |
| `resetCreditExpiryRepeatHours` | `u16` | `24` | `0` 表示一次，`1–23` 表示小时，`24–720` 内的 24 的整数倍表示 1–30 天，其他值回退为 24 |

`get_reset_credit_details` 仅供设置窗口调用。`force` 默认为 `false`，显式传入 `true` 可跳过缓存重试。返回状态为 `ready`、`stale` 或 `unavailable`。Rust 在监测账号用量刷新成功后独立检查到期规则，与账号页共用按账号隔离的只读请求和 5 分钟缓存。提醒需要系统授权、通知开关开启及有效的 `ready` 明细。静默时段结束后，下次符合条件的刷新会重新检查仍有效的卡。

`get_diagnostics` 返回当前查看账号的脱敏状态摘要。`report_settings_ui_fault` 只接受固定故障码 `trends-render-failed`。令牌、原始认证文件、原始 HTTP 响应、更新包地址及签名均由 Rust 处理。

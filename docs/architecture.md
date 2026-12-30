# CodexUsageBar v0.13.0 工程架构

[使用与开发指南](guide-zh.md) · [English guide](guide.md) · [IPC 参考](ipc.md) · [截图指南](screenshots.md)

应用由一个 Tauri 2 进程和两个按需创建的 WebView 组成。`main` 显示悬浮卡，`settings` 提供账号管理、偏好、趋势和更新。两个窗口都释放后，Rust 仍负责托盘、刷新、提醒和已启用的后台任务。

## 前端模块

`src/main.tsx` 按窗口标签动态导入入口。`src/app/` 负责装配窗口、设置导航和订阅。设置窗口先注册事件再查询初始快照，进入趋势页后才加载图表。窗口重建时从 Rust 重新读取状态。

| `src/` 下的目录 | 主要职责 |
|---|---|
| `features/accounts/` | `accountsApi.ts` 封装命令，`accountStore.ts` 管理账号快照和订阅，`accountActions.ts` 写入后重读。`LoginSource.tsx` 核对本地登录，`AccountCard.tsx` 组合额度、订阅与操作，`AccountDetailsPanel.tsx` 分组展示资料。两个窗口复用 `AccountSelector.tsx`。 |
| `features/usage/`、`features/history/` | `AccountQuota` 和 `SeriesSummary` 复用 `usage/ForecastMetric.tsx` 与 `forecastPresentation.ts`。历史模块负责查询、图表数据转换、区间选择和周期明细。 |
| `features/settings/`、`features/notifications/` | 设置面板、提醒规则、权限和测试通知。 |
| `features/updates/` | 版本检查、安装确认和进度。 |
| `contracts/`、`platform/`、`shared/` | 分别定义传输类型、适配原生 SDK、提供主题、格式化及中英文资源。 |

React 19 与 TypeScript 负责视图和状态，Material UI 提供控件，i18next 管理翻译，Recharts 绘制趋势。模块内用相对导入，跨模块用 `@/`。页面只由所属业务和应用层装配。`pnpm lint` 检查依赖方向、循环引用和绕过平台层的调用。测试与实现放在一起，跨窗口装配用例放在 `src/app/`。

## Rust 模块

`src-tauri/src/app/bootstrap.rs` 初始化进程、注册命令并启动后台任务。`ipc/access.rs` 校验窗口标签，`src-tauri/capabilities/` 限定插件权限。前端调用与事件范围见 [IPC 参考](ipc.md)。

| `src-tauri/src/` 下的目录 | 主要职责 |
|---|---|
| `app/state.rs`、`app/account_hub.rs` | `SharedState` 共享设置、历史存储、更新器和窗口位置。`AccountHub` 为每个账号构造独立的 `AppState`，持有刷新排期、快照、提醒基线和明细缓存。 |
| `app/refresh.rs`、`app/network.rs`、`infra/network.rs` | 合并并发刷新，按截止时间唤醒任务，识别全局连接变化。macOS 观察网络和代理设置变化。 |
| `app/tray.rs`、`app/tray/summary.rs`、`app/tray/macos.rs`、`app/windows.rs`、`app/lightweight.rs` | 托盘菜单、建议值时钟、窗口布局、显隐和 WebView 释放与重建。 |
| `app/notifications.rs`、`app/reset_credits.rs`、`infra/credit_baseline.rs` | 执行提醒规则、发送本地化通知，共享只读重置卡明细并持久化到账及到期记录。 |
| `app/history.rs`、`domain/history/`、`infra/history_store.rs` | 按账号协调查询和写入，完成采样、分层压缩、预测与分析，处理迁移、备份及原子替换。 |
| `domain/quota_reset.rs`、`domain/quota_reset/weekly.rs`、`infra/weekly_reset.rs` | 根据成功的用量快照识别周额度重置，保存趋势周期标识和重置通知状态。升级时只迁移旧文件中的重置基线和通知状态。 |
| `infra/login.rs`、`infra/accounts.rs`、`infra/auth.rs`、`infra/usage.rs` | 系统浏览器 OAuth 与 PKCE 回调、托管凭证、文件导入与续期、用量及重置卡明细请求。 |
| `app/updates.rs`、`infra/app_update.rs` | 定时检查公开清单，用户确认后下载并验证更新包签名。 |

## 刷新与通知

账号页进入或恢复焦点时，通过 `get_accounts` 重读账号快照和磁盘登录来源。卡片的“刷新用量”把该卡的 `accountId` 传给仅对设置窗口开放的 `refresh_account_usage`。Rust 先用 `AccountHub::resolve` 取得对应运行状态，再沿用 `refresh_and_emit` 的去重、通知及事件流程。调用完成后前端重读快照。

耗尽时间由 Rust 根据本周期的历史样本估算。前端用本地时钟更新剩余时长和今天、明天的日期文案。时钟按分钟更新并在页面重新可见或窗口获得焦点时校准。展开预测依据直接使用已有样本统计。

1. 账号选择只决定显示对象。请求绑定发起时的账号。已移除账号、过期网络请求和被新快照替代的结果不能覆盖当前视图。没有账号时主卡返回未登录状态。
2. 同账号的并发刷新复用正在执行的结果，只有提交者发布事件。正常刷新使用用户间隔，失败后按 1、3、5、10、30 分钟退避，成功时恢复。暂停监测会清除排期。暂停账号的手动读取不影响全局断开和恢复事件。断线通知按实际截止时间计算剩余分秒。
3. 托盘只缓存当前查看账号的快照。菜单共用结构化的额度摘要，macOS 在主线程用 AppKit 绘制只读信息区，操作项仍由 Tauri 处理。内存测量结果只在设置页展示。有效的 5 小时和周窗口按剩余时间占比计算建议保留量，在显示值即将变化时更新菜单，无需联网。趋势中的耗尽预测另用本周期的实测记录计算。
4. `domain/notifications.rs` 按账号保存低额度和节奏基线，规则变化时只重建对应项。5 小时低额度提醒需越过原截止时间并观察到新截止时间后才能再次触发。周额度恢复到 100%，或旧截止时间已到且服务端给出更晚的截止时间时，重置提醒与趋势分段共用同一次识别结果。
5. 监测中账号成功刷新且持有重置卡时，`app/reset_credits.rs` 检查通知开关、权限和静默时段，再异步读取明细。账号页与后台共享 5 分钟缓存，持有量变化后失效。发送前再次核对账号、刷新代次、网络状态及明细。通知提交成功后才按到期时间、张数和发送时刻记录，无需保存卡号。静默结束后在下次符合条件的刷新中重新判断。

## 数据和发布边界

- 凭证、OAuth 回调和原始响应留在 Rust。仅设置窗口可获取白名单内的完整账号信息。账号注册表与托管凭证分开保存。Windows 的登录文件替换和恢复需要专门操作。
- 趋势按匿名化账号标识分区。最近 24 小时保留原始采样，1–7 天按 15 分钟、7–32 天按小时、更早按 UTC 自然日压缩。保留周期边界和首次观测到零的时刻。未知版本或无法读取的原文件禁止覆盖，损坏文件需成功隔离后再重建。
- 测试使用合成数据，Rust 的本地 HTTP 模拟服务位于仅在测试编译时启用的 `test_support/`。Vite 生成 `dist/`，Cargo 产物位于 `src-tauri/target/`。`scripts/` 提供更新清单生成器和独立验签器。
- [构建工作流](../.github/workflows/build.yml)先验证分支，在稳定版标签上为四个平台生成更新包签名。完整发布步骤和 15 个附件清单见[开发指南](guide-zh.md#发布稳定版)。

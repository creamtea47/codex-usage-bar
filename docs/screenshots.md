# CodexUsageBar v0.13.0 · Screenshots / 截图

[English README](../README.md) · [中文 README](../README-zh.md) · [Release notes / 更新说明](releases/v0.13.0.md)

| View / 页面 | English | 简体中文 |
| --- | --- | --- |
| Compact widget / 紧凑挂件 | [PNG](images/compact-main-en.png) | [PNG](images/compact-main-zh.png) |
| Light widget / 浅色挂件 | [PNG](images/dashboard-light-en.png) | [PNG](images/dashboard-light-zh.png) |
| Dark widget and extra credits / 深色挂件与额外额度 | [PNG](images/dashboard-dark-en.png) | [PNG](images/dashboard-dark-zh.png) |
| Tray menu / 托盘菜单 | [PNG](images/tray-en.png) | [PNG](images/tray-zh.png) |
| Last reading and retry timer / 上次额度与重试倒计时 | [PNG](images/retry-en.png) | [PNG](images/retry-zh.png) |
| Account profile and forecast / 账号资料与可用时长 | [PNG](images/accounts-details-en.png) | [PNG](images/accounts-details-zh.png) |
| Login source and files / 登录来源与认证文件 | [PNG](images/accounts-files-en.png) | [PNG](images/accounts-files-zh.png) |
| Accounts and expiry / 账号与重置卡有效期 | [PNG](images/accounts-credits-en.png) | [PNG](images/accounts-credits-zh.png) |
| Display and lightweight mode / 显示与轻量模式 | [PNG](images/display-en.png) | [PNG](images/display-zh.png) |
| Data and refresh / 数据与刷新 | [PNG](images/refresh-en.png) | [PNG](images/refresh-zh.png) |
| Notifications and recurrence / 通知与重复间隔 | [PNG](images/notifications-en.png) | [PNG](images/notifications-zh.png) |
| Trends and usage cycles / 趋势与用量周期 | [PNG](images/trends-en.png) | [PNG](images/trends-zh.png) |
| Forecast details / 展开预测依据 | [PNG](images/trends-forecast-en.png) | [PNG](images/trends-forecast-zh.png) |
| Startup / 启动 | [PNG](images/startup-en.png) | [PNG](images/startup-zh.png) |
| About and updates / 关于与更新 | [PNG](images/about-en.png) | [PNG](images/about-zh.png) |

## 如何复现

在已安装 Google Chrome 的开发环境运行以下命令。首次运行前需安装项目依赖。

```sh
pnpm install --frozen-lockfile
pnpm screenshots
```

- [截图脚本](../scripts/capture-ui.mjs)在本地运行 Vite 和无头 Chrome，使用项目的实际 React 组件。[演示数据](../scripts/screenshots/fixture.mjs)替代桌面接口，页面只允许访问本地服务。挂件、显示页和通知页等使用上海时间 2026/12/13 14:00，趋势页使用 2026/12/27 21:24，便于复现跨午夜预测。账号、额度、开关及排期均为示例。
- 命令更新 28 张中英文挂件和设置截图，并同步 `IMG/1.png` 至 `IMG/4.png` 的旧版链接。另用 `node scripts/capture-ui.mjs` 可预览到 `artifacts/screenshots/`。挂件宽 340 或 460 像素，设置页按内容扩高。脚本还检查高度 260 像素的双额度挂件、620 × 420 的设置窗口，以及宽度 620 和 1220 像素下带长邮箱的多账号卡片。
- 两张托盘截图单独制作。在隔离的 Tauri 实例中调用应用实际的菜单创建和 AppKit 渲染逻辑，仅捕获该菜单窗口。示例账号为 Pro Lite，周额度剩余 11%，建议保留 90%，重置日为 2027/01/05。
- 截图不读取真实凭据、不发送系统通知或模型请求。原生安装、权限与通知投递需单独验证。

## Reproducing the gallery

Run the commands above with Google Chrome installed. The [capture script](../scripts/capture-ui.mjs) runs the production React components in headless Chrome on a local Vite server. A [fixture](../scripts/screenshots/fixture.mjs) replaces the desktop APIs. The page can only reach the local server. The widget, Display and Notifications use 14:00 on December 13, 2026 in Shanghai. Trends uses 21:24 on December 27 to show an estimate that crosses midnight. The account, balances, switches and schedules are examples.

The command refreshes 28 English and Chinese widget and settings images and updates the four legacy copies in `IMG/`. Run `node scripts/capture-ui.mjs` to preview them under `artifacts/screenshots/`. The widget is 340 or 460 pixels wide. Settings expand vertically to fit the active page. Additional checks cover both quota windows at 260 pixels high and settings at 620 × 420. A separate check covers multiple accounts with long email addresses at widths of 620 and 1220 pixels.

The two tray images use the production Tauri menu and AppKit renderer in an isolated instance. Only the menu window was captured. The sample Pro Lite account has 11% left, a 90% target and a weekly reset on January 5, 2027. No real credentials, system alerts or model requests were used. Native installation, permissions and notification delivery require separate checks.

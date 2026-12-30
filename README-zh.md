<div align="center">

# CodexUsageBar

**在桌面和托盘查看 Codex 额度，了解按当前速度还能用多久。**

适用于 Windows 和 macOS，支持多账号、用量趋势和额度提醒。

[下载最新版本](https://github.com/creamtea47/codex-usage-bar/releases/latest) · [核心功能](#核心功能) · [截图](#截图) · [详细指南](docs/guide-zh.md)

[![Build](https://github.com/creamtea47/codex-usage-bar/actions/workflows/build.yml/badge.svg)](https://github.com/creamtea47/codex-usage-bar/actions/workflows/build.yml)
[![Latest Release](https://img.shields.io/github/v/release/creamtea47/codex-usage-bar?display_name=tag)](https://github.com/creamtea47/codex-usage-bar/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/creamtea47/codex-usage-bar/total)](https://github.com/creamtea47/codex-usage-bar/releases)

[English](README.md) | 简体中文

<img src="docs/images/compact-main-zh.png" alt="紧凑挂件上的剩余额度、建议刻度和重置日期" width="340">

</div>

## 核心功能

右键单击托盘图标，就能看到当前账号的额度。macOS 以进度条显示各周期余量，Windows 在菜单中按行显示。挂件上的进度条表示实际剩余，竖线标出按时间均匀使用时**此刻建议保留的比例**。例如一周过去两天，建议还剩 5/7，约 71%。如果实际还剩 93%，就比建议多 22 个百分点。

```text
5 小时限额 · 剩余 68% · 建议 ≥ 60% · 17:00 重置
周限额 · 剩余 93% · 建议 ≥ 71% · 2026/12/18 重置
```

建议值随本地时钟变化，实际额度在成功刷新后更新。5 小时限额跨天时会补上日期。没有可靠的周期时间时会隐藏建议。隐藏窗口或进入轻量模式后，托盘仍可用。

[查看 v0.13.0 更新说明](docs/releases/v0.13.0.md) · [托盘菜单截图](docs/images/tray-zh.png)

## 快速开始

1. 从 [最新版本](https://github.com/creamtea47/codex-usage-bar/releases/latest) 选择安装包，发布页也提供同名的 `.sha256` 校验文件。

   | 设备 | 安装包 |
   | --- | --- |
   | Windows x64 | `CodexUsageBar-x64-setup.exe` |
   | Windows ARM64 | `CodexUsageBar-arm64-setup.exe` |
   | Intel Mac（macOS 11+） | `CodexUsageBar-macos-x64.dmg` |
   | Apple 芯片 Mac（macOS 11+） | `CodexUsageBar-macos-arm64.dmg` |

2. Windows 通常可直接安装到当前用户目录。macOS 打开 DMG 后将应用拖到“应用程序”。macOS 安装包尚未经过 Apple 公证。
3. 启动时会尝试导入本机 Codex 登录。也可以打开 **设置 → 账号管理**，通过浏览器登录或从文件批量导入。默认每分钟刷新一次。可从挂件右上角刷新当前账号，或在账号卡上点**刷新用量**。
4. 在 **设置 → 启动** 选择开机启动、静默启动或关闭到托盘。单击托盘图标即可打开挂件。

应用会检查新版本，下载和安装需要确认。v0.2.5 及更早版本需要先手动升级一次。

## 通知和重置卡

在 **设置 → 通知** 中启用系统通知并授予系统权限。新安装默认关闭总开关。**升级前已启用系统通知的用户会自动开启重置卡到期提醒**，可以单独关闭这条规则。

- **到期提醒**默认提前 3 天、每 24 小时一次。可提前 1–30 天，也可以只提醒一次、每隔 1–23 小时或 1–30 天提醒。多张卡同次到期检查只发一条，显示数量和最早到期时间。
- **检查时机**为持卡账号成功刷新后，仅对开启监测的账号只读查询有效期，和账号页共用 5 分钟缓存。未知、过期或已用掉的卡不提醒，不自动兑换。静默时段结束后的下一次成功检查会重新判断仍有效的卡。
- **额度与到账**可按组展开，设置低额度、消耗过快、重置、重置卡和额外额度到账提醒。首次成功采集建立基线。低额度默认阈值为 20%，消耗过快默认阈值为落后建议 10 个百分点。
- **网络连接**中断时，通知会写明距下次自动重试的秒数或分钟数。挂件保留上次数据并显示倒计时，恢复后另行通知。

提醒依赖应用运行、成功刷新和系统权限。退出、休眠或断网时可能错过提醒。静默时段可跨午夜，除仍有效的到期提醒外，其他静默事件不会补发。

## 账号与趋势

在**设置 → 账号管理**，每张卡片把剩余额度和预计可用时长并排显示。点**刷新用量**只查询这一个账号，即使已暂停监测也能用。点右上角的 **…** 可编辑备注、应用到 Codex 或移除账号。切换查看账号会保留原来的 Codex 登录。

在**设置 → 趋势**，先看**预计还能用**，再看下方的预计耗尽时间。点旁边的 ⓘ 可查看计算用了多少样本、覆盖多长时间，以及预计会比重置早多久耗尽。

| 账号管理 · 查看资料和订阅 | 用量趋势 · 查看预测依据 |
| --- | --- |
| [![账号卡与账号详情](docs/images/accounts-details-zh.png)](docs/images/accounts-details-zh.png) | [![预计还能用 2 小时 51 分](docs/images/trends-forecast-zh.png)](docs/images/trends-forecast-zh.png) |

趋势默认按账号在本机记录额度变化。在图表上选两点，可查看跨重置的区间消耗。今日消耗从本地零点累计，跨周期可以超过 100%。在**本地历史**中可暂停采集或清除当前账号的历史。

## 截图

| 浅色挂件 | 深色挂件与额外额度 |
| --- | --- |
| ![浅色挂件](docs/images/dashboard-light-zh.png) | ![深色挂件](docs/images/dashboard-dark-zh.png) |

| 显示 · 主题预览与轻量模式 | 通知 · 提醒规则与静默时段 |
| --- | --- |
| [![显示设置](docs/images/display-zh.png)](docs/images/display-zh.png) | [![通知设置](docs/images/notifications-zh.png)](docs/images/notifications-zh.png) |

[双额度与重置卡](docs/images/accounts-credits-zh.png) · [认证与文件](docs/images/accounts-files-zh.png) · [网络重试](docs/images/retry-zh.png) · [用量趋势](docs/images/trends-zh.png) · [全部中英文截图及生成方法](docs/screenshots.md)

截图使用演示数据，图中的开关展示示例配置。

## 隐私与数据

Rust 后端在本机管理凭据和 OAuth 续期。首次启动依次查找可执行文件旁、`CODEX_HOME` 和用户主目录下 `.codex` 中的 `auth.json`。导入会保存托管副本。只有 Windows 文件凭据支持“应用到 Codex”和恢复，操作前需退出 Codex，完成后手动重开，原有 provider 配置保留。

设置、按账号区分的趋势和提醒记录保存在本机。旧趋势会降低采样密度，运行日志保留 14 天。详见[技术与使用指南](docs/guide-zh.md)。

## 开发

项目使用 Tauri 2、Rust、React 19、TypeScript、Material UI、Recharts 和 Vite。请安装 Node.js 22.13+ 或 24+、pnpm 10 和稳定版 Rust。Windows 另需 MSVC 和 WebView2，macOS 另需 Xcode Command Line Tools。

```sh
pnpm install --frozen-lockfile
pnpm tauri dev
```

```sh
pnpm lint
pnpm test
pnpm build
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

[模块结构](docs/architecture.md) · [IPC 权限](docs/ipc.md) · [打包与发布](docs/guide-zh.md) · [反馈问题](https://github.com/creamtea47/codex-usage-bar/issues)

反馈时请附系统、版本和复现步骤。可从“关于与更新”复制脱敏诊断，检查后再分享。请勿提交凭据、Token、私人账号信息或未经检查的日志。

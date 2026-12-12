<div align="center">

# CodexUsageBar

**Track Codex quota from your desktop or tray and get a reminder before reset credits expire.**

A compact widget for Windows and macOS with multiple accounts, usage trends and optional quota auto-continuation.

[Download](https://github.com/creamtea47/codex-usage-bar/releases/latest) · [Features](#features) · [Screenshots](#screenshots) · [Detailed guide](docs/guide.md)

[![Build](https://github.com/creamtea47/codex-usage-bar/actions/workflows/build.yml/badge.svg)](https://github.com/creamtea47/codex-usage-bar/actions/workflows/build.yml)
[![Latest Release](https://img.shields.io/github/v/release/creamtea47/codex-usage-bar?display_name=tag)](https://github.com/creamtea47/codex-usage-bar/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/creamtea47/codex-usage-bar/total)](https://github.com/creamtea47/codex-usage-bar/releases)

English | [简体中文](README-zh.md)

<img src="docs/images/compact-main-en.png" alt="Compact widget showing quota left, target markers and reset times" width="340">

</div>

## Features

Right-click the tray icon for the selected account’s quota. The bars in the widget show what you have left. The tick marks show **how much you would have left at an even pace**. Two days into a seven-day cycle the target is 5/7, about 71%. With 93% left, you are 22 percentage points above target.

```text
5-hour limit · 68% remaining · Target ≥ 60% · resets 17:00
Weekly limit · 93% remaining · Target ≥ 71% · resets 2026/12/18
```

Targets follow the local clock. Actual balances update on successful refreshes. A five-hour reset on a different day includes the date. If the cycle timing is unavailable, the target stays hidden. The tray keeps working while the windows are hidden or released in lightweight mode.

[What’s new in v0.10.0](docs/releases/v0.10.0.md) · [Tray menu screenshot](docs/images/tray-en.png)

## Quick start

1. Choose an installer from the [latest release](https://github.com/creamtea47/codex-usage-bar/releases/latest). Each has a matching `.sha256` checksum.

   | Device | Installer |
   | --- | --- |
   | Windows x64 | `CodexUsageBar-x64-setup.exe` |
   | Windows ARM64 | `CodexUsageBar-arm64-setup.exe` |
   | Intel Mac (macOS 11+) | `CodexUsageBar-macos-x64.dmg` |
   | Apple silicon Mac (macOS 11+) | `CodexUsageBar-macos-arm64.dmg` |

2. Windows installs for the current user. On macOS, open the DMG and drag the app to Applications. The macOS packages have not been notarized by Apple.
3. At first launch the app looks for an existing Codex login. You can also sign in through your browser or import files in **Settings → Accounts**. The widget refreshes every minute by default. Use the refresh button to check immediately.
4. In **Settings → Startup**, choose whether to start at login, launch silently or minimize to the tray on close. Click the tray icon to reopen the widget.

The app checks for updates and asks before downloading and installing. Versions v0.2.5 and earlier require one manual upgrade.

## Notifications and reset credits

Enable system notifications in **Settings → Notifications** and grant OS permission. The main switch is off on new installs. **Upgrading with notifications already on enables reset-credit expiry alerts automatically.** You can turn the rule off separately.

- **Expiry alerts** start 3 days early and repeat every 24 hours by default. Choose 1–30 days of lead time and a single alert, every 1–23 hours or every 1–30 days. Credits due in one check are grouped by account, with the count and earliest expiry.
- **Background checks** follow successful refreshes of monitored accounts holding credits. They share a five-minute read-only cache with Accounts. Used or expired credits and unknown dates are skipped. The app never redeems a credit. The next successful check after quiet hours re-evaluates credits that are still valid.
- **Quota and credit alerts** expand to show low balances, fast consumption, resets, new reset credits and extra credit increases. The first successful reading establishes a baseline. The default thresholds are 20% remaining and 10 percentage points behind target.
- **Connection alerts** show the scheduled retry delay in seconds or minutes. The widget keeps the last reading visible with a countdown. A separate alert reports recovery.

Alerts depend on the running app, successful refreshes and OS permissions. Sleep, lost connectivity and quitting the app can delay or prevent delivery. Quiet hours can cross midnight. Other events during quiet hours are skipped.

## Accounts, trends and auto-continuation

- **Accounts** lets you label accounts, pause monitoring individually, and inspect subscriptions, credits held, usable credits and expiry dates. Switching the account in view leaves the Codex login alone.
- **Trends** records quota percentages locally per account on successful refreshes by default. Choose a window and range, then select two points to measure consumption across resets. Today’s consumption starts at local midnight and can exceed 100% across resets. With enough samples, a local forecast estimates whether the quota will last. You can pause collection or clear the current account’s history.
- **Quota auto-continuation** is off by default. When enabled for an account, it sends a real, minimal `hi` request at the weekly reset or on detecting a new cycle. This can consume a small amount of quota. Eligible retries are scheduled at 1, 5 and 30 minutes after reset. Successful or uncertain sends stop further attempts. The app must be running and the computer awake. Resuming more than 30 minutes late can miss the cycle. **Test now** asks for confirmation and sends only once.

## Screenshots

| Light widget | Dark widget with extra credits |
| --- | --- |
| ![Light widget](docs/images/dashboard-light-en.png) | ![Dark widget](docs/images/dashboard-dark-en.png) |

![Reset-credit lead time, recurrence and quiet hours](docs/images/notifications-en.png)

[Accounts](docs/images/accounts-credits-en.png) · [Retry countdown](docs/images/retry-en.png) · [Usage trends](docs/images/trends-en.png) · [Auto-continuation](docs/images/auto-continue-en.png) · [Full bilingual gallery and capture instructions](docs/screenshots.md)

The screenshots use synthetic data and example settings.

## Privacy and local data

The Rust backend manages credentials and OAuth renewal locally. On first launch it looks for `auth.json` beside the executable, in `CODEX_HOME`, then in the home directory’s `.codex` folder. Import creates a managed copy. Applying or restoring credentials in Codex is a separate Windows-only action for file-based logins. Exit Codex first and reopen it afterwards. Provider settings are preserved.

Settings, per-account history and alert records stay local. Older history is downsampled and logs are kept for 14 days. See the [technical guide](docs/guide.md) for details.

## Development

Built with Tauri 2, Rust, React 19, TypeScript, Material UI, Recharts and Vite. Install Node.js 22.13+ or 24+, pnpm 10 and stable Rust. Windows also needs MSVC and WebView2. macOS requires Xcode Command Line Tools.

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

[Module map](docs/architecture.md) · [IPC permissions](docs/ipc.md) · [Packaging and releases](docs/guide.md) · [Report an issue](https://github.com/creamtea47/codex-usage-bar/issues)

Include your OS, app version and reproduction steps. Review sanitized diagnostics from **About & updates** before sharing. Never attach credentials, tokens, private account details or unchecked logs.

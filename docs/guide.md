# CodexUsageBar v0.13.0 guide

[README](../README.md) · [简体中文](guide-zh.md) · [Architecture](architecture.md) · [IPC reference](ipc.md) · [Screenshot instructions](screenshots.md)

## Sign in and choose an account

Open **Settings → Accounts** from the widget. If no account registry exists, the app looks for `auth.json` beside the executable, then in `CODEX_HOME`, then in `~/.codex`.

- **Sign in and import** opens the system browser for OAuth with PKCE. Rust receives the callback on `localhost:1455`. One sign-in can run at a time. Cancel a pending sign-in or start again after the five-minute timeout. Signing in again for the same account replaces its managed session and keeps its notes, preferences and history. The new session is independent of the Codex login file.
- **Import from files** accepts multiple `auth.json` files through the native file picker. The app keeps restricted copies and leaves the originals in place. Managed sessions can refresh credentials within 30 minutes of expiry. Access-only credentials work until expiry. For a bound account, Codex handles renewal and the widget reads its file.
- Select an account from the widget or Settings sidebar to change the view in both windows and the tray. Each monitored account refreshes independently. Pausing monitoring cancels its automatic refresh deadline. You can still refresh manually. Removing an account keeps its history and leaves Codex signed in.

### Check the login file and refresh usage

- Opening Accounts or returning focus to the window rechecks the **Codex login file** on disk. Expand the status row for the identity and file path. Use the refresh icon on that row to repeat the check. An open Codex session may still use cached credentials.
- Each limit shows the remaining percentage, forecast and reset time. **Refresh usage** checks only that account, preserving the current selection and monitoring setting. If a request fails, check the usage timestamp. The account in view can differ from the account in the Codex login file.
- Use **Monitor** to control background refreshes. Open **…** to edit the note, apply the account to Codex or remove it. Applying and removing require confirmation.
- Subscription dates come from the sign-in record. Hover over the credential date for details. A successful usage check can still show an old subscription date. Verify renewal separately if the recorded end date has passed.

Expand **Account details**. **Profile** lists the login method, user and account IDs, subscription start date and balances, including zero extra credits and zero reset credits. **Sign-in & files** shows token expiry, managed file location and data sources. Long IDs and paths are shortened on screen. The copy buttons retain the full values. **Model availability** appears when the account has model records.

[Profile](images/accounts-details-en.png) · [Login source and files](images/accounts-files-en.png) · [Multiple limits and credits](images/accounts-credits-en.png)

**Apply to Codex** and **Restore previous Codex credentials** are separate Windows actions for file-based credential storage. Exit Codex desktop, CLI and IDE sessions first. The app backs up and verifies the credentials and preserves `config.toml` and custom provider settings. Reopen Codex manually.

## Read the tray and control the widget

Left-click the tray icon to show the widget. Right-click to see the selected account’s masked email, plan and quota windows, open Settings or quit. The macOS menu shows remaining percentages and bars. Orange indicates a balance at or below 20% or below the suggested target. The color does not change notification thresholds. Windows lists the same values as text.

> Weekly limit · 93% remaining · Target ≥ 71% · resets 2026/12/18

**Target** is the percentage to keep for an even pace. It equals the time left divided by the full window duration, rounded to the nearest percent. With two hours left in a five-hour window, aim to keep 40%. Two days into a seven-day cycle, the target is 5/7, or 71%. A 93% balance is 22 percentage points above target.

The tray recalculates locally as the rounded target changes, including in lightweight mode. It shows targets for active five-hour and weekly windows with valid start and reset times. Weekly dates use local `YYYY/MM/DD`. Short windows show `HH:mm` for today and include the date on other days. Actual balances change on successful usage reads.

- Select **System**, **Light** or **Dark** under **Display → Appearance**. Set the language separately. **Window behavior** controls always-on-top and the position and size lock. Enter lightweight mode immediately or set a timer for when both windows are hidden (10 minutes by default). Reopening a window cancels the timer. Lightweight mode releases both WebViews while Rust keeps monitoring. Reopen Settings from the tray to see the last memory change in **Display → Lightweight mode**. Hover over ⓘ for the scope of the measurement.
- **Startup** controls autostart, silent startup and closing to the tray. Settings hides on close. Closing the widget hides it by default or exits if close-to-tray is disabled. Tray **Quit** stops the app and all background tasks.
- **Data & refresh** offers 1, 3, 5, 10 or 30 minutes between reads, initially 1 minute. After failures the delay grows through 1, 3, 5, 10 and 30 minutes, then stays at 30 until success. The last good snapshot is marked stale. **Refresh** bypasses the wait. Success restores the selected interval.

## Set up alerts

In **Settings → Notifications**, turn on **Enable system notifications**, grant OS permission and select **Send test notification** at the top right. Expand **Alert types → Quota and credit alerts** to adjust the thresholds. The master switch starts off. Individual rules start on and can be configured ahead of time. If system notifications are already on when you upgrade, the new expiry rule starts on too. You can turn it off separately.

### Reset-credit expiry

1. Enable **Reset-credit expiry alerts**. Choose **1–30 days** in advance (default **3**). Each day means 24 hours before the precise expiry time.
2. Choose **Once**, every **1–23 hours** or every **1–30 days**. The default is **Daily**, 24 hours after the previous successful submission to the OS.
3. Keep the app running and monitoring enabled for that account. After a successful usage refresh with credits held, Rust checks expiry details in the background. A single notice gives the account, number of credits due and earliest local expiry. Checks never redeem credits or wake the computer.

**Accounts** separates credits held from credits usable right now. Hover over the held credit count for individual dates. The page and background checks share a five-minute cache per account. A change in the held count invalidates it. A failed lookup keeps previous details visible for reference and offers a retry. Alerts require current details and skip used, expired or undated credits.

The app remembers successful alerts across restarts by account, expiry time and count. Additional credits with the same expiry can trigger another alert. **Quiet hours** are optional, initially 22:00–08:00 local time, including the start and excluding the end. Expiry checks resume on the next eligible refresh if the credits are still valid. Other alerts suppressed during quiet hours are skipped.

### Quota, credit arrivals and connectivity

- The first successful reading sets the baseline. Low quota alerts once per cycle at or below 20% by default. Fast consumption alerts when a long window falls behind its target by 10 percentage points by default. Both thresholds are adjustable. A new five-hour cycle can alert again after the previous deadline passes and the reset time advances.
- Confirmed weekly resets, increases in held reset credits and increases in extra credit balance or availability can trigger alerts. A credit arrival can share a notification with up to three quota windows for that account.
- One outage produces at most one disconnect alert across monitored accounts. The notice gives the scheduled delay in minutes or seconds, such as “Retrying automatically in about 1 min.” A failed manual refresh on a paused account leaves the disconnect alert available to monitored accounts. The first successful read for a monitored account signals recovery. Without a scheduled retry the alert omits the delay.

## Inspect Trends

Open **Settings → Trends** to see the current balance, today’s consumption and the forecast. The default range is 24 hours. Switching quota windows keeps the selected range.

When a limit may run out before reset, **Estimated time left** highlights the duration. For example, at 21:24 a forecast of 2 h 51 m points to 00:15 tomorrow. The duration updates every minute and when the window regains focus. Select ⓘ for the sample count, observation period, consumption and estimated gap before reset. The forecast also indicates insufficient samples, stable usage or enough quota until reset. An elapsed prediction waits for new data.

Expand a row in **Usage cycles** for the full timing, gap before reset and samples. **First sample** may be later than the actual reset. **Observed** marks the first recorded zero balance.

[Trends overview](images/trends-en.png) · [Forecast details](images/trends-forecast-en.png)

Collection starts enabled. Each account has its own local history. Choose a quota window and a range of 24 hours, 7 days, 30 days, all history or custom dates. The solid line shows observed balances and the dashed line shows the target. **Today's consumption** always starts at local midnight.

Select two points in either order to measure duration and consumption. Use the arrow keys to move, Enter to select and Escape to clear. Consumption adds the drop within each cycle. A drop from 80% to 20%, then 100% to 70% after a reset, totals 90 percentage points. The chart shows up to 1,000 points per series. Expand a cycle to page through 50 retained samples at a time.

Only successful reads are sampled, when the percentage changes or at least five minutes have passed. The newest 24 hours retain all collected samples. From 1–7 days the app groups samples into 15-minute intervals, from 7–32 days into hours and thereafter into UTC days. It keeps the last observation per interval, both endpoints of each cycle and the time of the first observed zero. History has no age cutoff or cloud sync. Open **Local history** in the upper right to pause collection and keep viewing saved samples. Choosing **Clear history** and confirming deletes only the selected account’s history.

Weekly reset alerts and trend charts use the same usage readings. Monitoring never sends a prompt to a model.

The exhaustion forecast uses up to six hours of evidence from the current cycle. It needs enough observations to estimate a rate. A predicted exhaustion time is rounded to 15 minutes and stops at reset. The widget summarizes the forecast and Trends shows the details.

## Updates and troubleshooting

**About & updates** checks shortly after startup and every six hours by default. Turn automatic checks off or choose **Check for updates** at any time. The widget’s update icon opens the confirmation dialog. Only **Download and install** starts a download. Signature failure blocks installation. Windows closes the app when installation starts. macOS restarts it after replacement.

If usage fails, check the account status and try **Refresh**. Native requests follow system proxy settings and `HTTP_PROXY` / `HTTPS_PROXY`. On macOS, network or proxy changes trigger fresh reads. For support, use **Copy sanitized diagnostics**, review the summary and choose what to share. **Report an issue** opens GitHub without attaching diagnostics.

| Local data | Windows | macOS |
|---|---|---|
| Configuration | `%APPDATA%\com.creamtea47.codexusagebar` | `~/Library/Application Support/com.creamtea47.codexusagebar` |
| Runtime log | `%LOCALAPPDATA%\com.creamtea47.codexusagebar\logs\codex-usage-bar.log` | `~/Library/Logs/com.creamtea47.codexusagebar/codex-usage-bar.log` |

- `settings.json` stores preferences and window geometry. `accounts/accounts.json` stores the registry. Each `accounts/<local-account-key>/` directory holds sensitive credentials in `auth.json`, weekly reset and notification state in `quota-reset.json`, and credit baselines and expiry reminders in `reset-credit-notification.json`.
- `usage-history.json` stores pseudonymous account partitions. The first schema v1 migration makes `usage-history.v1.backup.json`. Failed file replacement preserves the original. Unknown schemas and unreadable files block writes. A corrupt file must be moved to `usage-history.corrupt-<random>.json` before rebuilding.
- Rust handles credentials and upstream responses. Only Settings receives full account details and paths. Logs are retained for 14 days. Keep credentials, account details and unreviewed logs out of issues, screenshots and commits.

## Develop and test

Use Node.js 22.13+ or 24+, pnpm 10 and stable Rust. Install MSVC and WebView2 on Windows or Xcode Command Line Tools on macOS. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm test
pnpm build
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo test --locked --manifest-path src-tauri/Cargo.toml
pnpm tauri dev
```

`pnpm dev` serves just the frontend at `localhost:1420`. Use the native app for IPC. For an unsigned local installer, run the command for your platform.

```sh
# Windows
pnpm exec tauri build --bundles nsis --no-sign --ci --config src-tauri/tauri.unsigned.conf.json
# macOS
pnpm exec tauri build --bundles dmg --no-sign --ci --config src-tauri/tauri.unsigned.conf.json
```

Look under `src-tauri/target/release/bundle/nsis/` or `dmg/`. Check the Windows notification name and icon from an installed NSIS build. macOS uses `app.macOSPrivateApi` for transparent corners and distributes unnotarized DMGs via GitHub. Test updates from an installed `.app`. The development binary rejects installation before download.

## Publish a stable release

1. Align `package.json`, `src-tauri/Cargo.toml`, the app entry in `src-tauri/Cargo.lock` and `src-tauri/tauri.conf.json`. Add bilingual notes in [`docs/releases/v0.13.0.md`](releases/v0.13.0.md). Review the [screenshots](screenshots.md) using synthetic accounts and run the checks above.
2. Merge into `master` and run `git push origin master`. Wait for [build-and-release](../.github/workflows/build.yml) to pass on that exact commit. Branch CI validates and builds unsigned installers for Windows x64 and ARM64, Intel Mac and Apple silicon.
3. Tag only the validated commit. For v0.13.0, with `master` still at that commit, run `git tag -a v0.13.0 master -m "CodexUsageBar v0.13.0"` then `git push origin v0.13.0`. Stable releases use `vX.Y.Z`. Signing steps use the GitHub Actions secret `TAURI_SIGNING_PRIVATE_KEY` and, for an encrypted key, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
4. Follow the tag workflow. It checks the 14 nonempty build assets, generates `latest.json` and verifies four updater signatures against the embedded public key. It creates or resumes a draft and publishes only after all **15 assets** match. It refuses to overwrite a published release.
5. Check the public release with `gh release view v0.13.0 --json isDraft,isPrerelease,assets,url`. Verify the [stable manifest](https://github.com/creamtea47/codex-usage-bar/releases/latest/download/latest.json) has the released version and all four platform entries. Use a new patch version for fixes after publication.

| Assets for x64 and arm64 | Count |
|---|---:|
| `CodexUsageBar-{x64,arm64}-setup.exe` plus each `.sha256` and `.sig` | 6 |
| `CodexUsageBar-macos-{x64,arm64}.dmg` plus each `.sha256` | 4 |
| `CodexUsageBar-macos-{x64,arm64}.app.tar.gz` plus each `.sig` | 4 |
| `latest.json` linking the two EXEs and two app archives | 1 |

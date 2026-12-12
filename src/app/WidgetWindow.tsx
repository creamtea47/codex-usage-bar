import { settingsApi, type SettingsDestination } from '@/features/settings/settingsApi';
import { ExtraCreditBalance } from '@/features/usage/ExtraCreditBalance';
import { AccountSwitcher } from '@/features/accounts/AccountSelector';
import { useAccounts } from '@/features/accounts/accountStore';
import { forecastText } from '@/features/usage/forecastPresentation';
import ArrowCircleUpRoundedIcon from '@mui/icons-material/ArrowCircleUpRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import {
  Alert,
  AppBar,
  Box,
  Button,
  CircularProgress,
  CssBaseline,
  GlobalStyles,
  IconButton,
  Paper,
  Snackbar,
  Stack,
  ThemeProvider,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  type AlertColor,
} from '@mui/material';
import { getCurrentWindow } from '@/platform/desktop';
import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';

import {
  formatClock,
  formatCountdownDuration,
  formatDateTime,
  formatDuration,
  planLabel,
  statusLabel,
} from '@/shared/format';
import { applyLanguagePreference, resolveSupportedLanguage } from '@/shared/i18n/i18n';
import { QuotaWindowCard } from '@/features/usage/QuotaWindowCard';
import { hasValidPaceWindow } from '@/features/usage/quotaWindowPresentation';
import { createUsageTheme, resolveTheme } from '@/shared/theme';
import { type DashboardErrorCode } from '@/contracts/usage';

import { useDashboard } from '@/features/usage/useDashboard';

type ResizeDirection = 'East' | 'South' | 'SouthEast';

const dashboardErrorTranslationKeys = {
  authMissing: 'dashboardError.authMissing',
  authInvalid: 'dashboardError.authInvalid',
  network: 'feature.compact.network',
  rateLimited: 'feature.compact.rateLimited',
  serviceUnavailable: 'feature.compact.serviceUnavailable',
  invalidResponse: 'dashboardError.invalidResponse',
  localBridge: 'dashboardError.localBridge',
} as const satisfies Record<
  DashboardErrorCode,
  `dashboardError.${DashboardErrorCode}` | `feature.compact.${DashboardErrorCode}`
>;

function isDashboardErrorCode(value: string): value is DashboardErrorCode {
  return Object.hasOwn(dashboardErrorTranslationKeys, value);
}

function isInteractive(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(
      target.closest(
        'button, input, select, label, [role="button"], [role="combobox"], [role="checkbox"], [data-no-drag]',
      ),
    )
  );
}

/**
 * MUI 仅负责桌面悬浮卡呈现。认证文件、网络请求、窗口尺寸策略和本地设置仍全部留在 Rust 后端。
 * 前端只消费 Rust 传回的已脱敏数据，避免认证边界被跨窗口 UI 打破。
 */
export default function App() {
  const { selectedId, accounts, loadState } = useAccounts();
  const selected = accounts.find((account) => account.id === selectedId);
  return (
    <Dashboard
      key={selectedId ?? 'legacy'}
      accountId={selectedId}
      empty={loadState === 'ready' && !accounts.length}
      paused={selected?.enabled === false}
    />
  );
}

function Dashboard({
  accountId,
  empty,
  paused,
}: {
  accountId: string | null;
  empty: boolean;
  paused: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { snapshot, settings, isRefreshing, feedback, setFeedback, updateNotice, refresh } =
    useDashboard(accountId);
  const [now, setNow] = useState(() => Date.now());
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)', { noSsr: true });
  const language = resolveSupportedLanguage(i18n.resolvedLanguage ?? i18n.language);

  useEffect(() => {
    void applyLanguagePreference(settings.language);
  }, [settings.language]);

  useEffect(() => {
    let timer: number | undefined;
    function synchronize() {
      window.clearInterval(timer);
      if (document.visibilityState === 'hidden') return;
      setNow(Date.now());
      timer = window.setInterval(() => setNow(Date.now()), 1_000);
    }
    synchronize();
    document.addEventListener('visibilitychange', synchronize);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', synchronize);
    };
  }, []);

  const activeTheme = useMemo(() => resolveTheme(settings.theme, prefersDark), [settings.theme, prefersDark]);
  const muiTheme = useMemo(() => createUsageTheme(activeTheme), [activeTheme]);
  const isReady = snapshot.status === 'ready';
  const shortWindow = useMediaQuery('(max-height: 375px)', { noSsr: true });
  const compact = shortWindow && snapshot.quotaWindows.length > 1;
  const closeLabel = settings.minimizeToTrayOnClose ? t('feature.compact.hide') : t('app.quit');
  const deadline = Date.parse(snapshot.nextRefreshAt ?? '');
  const seconds = Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
  const duration =
    seconds !== null && seconds % 60 === 0
      ? t('feature.compact.minutes', { count: seconds / 60 })
      : formatCountdownDuration(seconds ?? 0, language);
  const refreshLabel = paused
    ? t('feature.paused')
    : isRefreshing || seconds === 0
      ? t('app.refreshing')
      : seconds === null
        ? null
        : t(isReady ? 'feature.compact.refreshAfter' : 'feature.compact.retryAfter', { duration });
  const updated =
    snapshot.refreshedAt &&
    t('feature.accountUi.refreshed', {
      date: formatClock(snapshot.refreshedAt, language),
    });
  const footer = [updated, refreshLabel].filter(Boolean).join(' · ');
  const accountSummary =
    [snapshot.accountEmailMasked, planLabel(snapshot.planLabel)]
      .filter((part): part is string => Boolean(part))
      .join(' · ') || t('app.quotaTitle');
  const messageCode: string | null = snapshot.message;
  const dashboardMessage = messageCode
    ? t(
        isDashboardErrorCode(messageCode)
          ? dashboardErrorTranslationKeys[messageCode]
          : 'dashboardError.generic',
      )
    : null;
  const forecastSuggestions = useMemo(
    () =>
      snapshot.quotaWindows.flatMap((quotaWindow) => {
        // Rust 用节奏标记区分长周期窗口；短周期、采集中和稳定状态不生成底部建议。
        if (!hasValidPaceWindow(quotaWindow, now) || !quotaWindow.forecast) return [];

        let forecastMessage: string | null = null;
        if (quotaWindow.forecast.status === 'lastsUntilReset') {
          forecastMessage = t('quota.forecast.lastsUntilReset');
        } else if (
          quotaWindow.forecast.status === 'exhaustsBeforeReset' &&
          quotaWindow.forecast.exhaustsAt &&
          Number.isFinite(new Date(quotaWindow.forecast.exhaustsAt).getTime())
        ) {
          forecastMessage = t('quota.forecast.exhaustsAt', {
            date: formatDateTime(quotaWindow.forecast.exhaustsAt, language),
          });
        }
        if (!forecastMessage) return [];

        const label =
          quotaWindow.label ??
          (quotaWindow.fallbackLabel === 'fiveHour'
            ? t('quota.fallbackLabel.fiveHour')
            : quotaWindow.fallbackLabel === 'weekly'
              ? t('quota.fallbackLabel.weekly')
              : t('quota.fallbackLabel.window', {
                  duration: formatDuration(quotaWindow.windowSeconds, language),
                }));
        const message = t('quota.forecast.suggestion', { label, forecast: forecastMessage });
        const detail =
          quotaWindow.forecast.status === 'exhaustsBeforeReset'
            ? t('quota.forecast.suggestion', {
                label,
                forecast: forecastText(quotaWindow.forecast, quotaWindow.resetAt, now, language),
              })
            : message;
        return [{ id: quotaWindow.id, message, detail }];
      }),
    [language, snapshot.quotaWindows, t, now],
  );

  const openSettings = async (section?: SettingsDestination) => {
    try {
      await settingsApi.openSettingsWindow(section);
    } catch {
      setFeedback({ code: 'openSettingsFailed', severity: 'error' });
    }
  };

  const beginDrag = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || settings.lockPosition || isInteractive(event.target)) return;
    void getCurrentWindow().startDragging();
  };

  const beginResize = (direction: ResizeDirection) => (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!settings.lockPosition) {
      // 仅由用户真实开始边缘拖拽触发手动模式；失败不应阻断原生缩放手势。
      void settingsApi.markMainSizeManual().catch(() => undefined);
      void getCurrentWindow().startResizeDragging(direction);
    }
  };

  const serviceAlertSeverity: AlertColor = snapshot.status === 'error' ? 'error' : 'warning';

  return (
    <ThemeProvider theme={muiTheme}>
      <CssBaseline />
      <GlobalStyles styles={{ '*': { boxSizing: 'border-box' } }} />
      <Box
        component="main"
        data-theme-mode={activeTheme}
        // 透明主窗口只有这一层圆角面板，避免透明区域与不透明底色叠出白色外框。
        sx={{
          position: 'relative',
          width: '100%',
          height: '100%',
          bgcolor: 'transparent',
          overflow: 'hidden',
          userSelect: 'none',
        }}
      >
        <Paper
          elevation={0}
          sx={{
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            border: 1,
            borderColor: 'divider',
            borderRadius: '14px',
            boxShadow: 'none',
          }}
        >
          <AppBar
            color="transparent"
            elevation={0}
            position="static"
            onMouseDown={beginDrag}
            sx={{
              bgcolor: 'transparent',
              color: 'text.primary',
              cursor: settings.lockPosition ? 'default' : 'grab',
            }}
          >
            <Toolbar
              disableGutters
              variant="dense"
              sx={{ minHeight: compact ? 35 : 43, pt: compact ? 0 : 0.5, pl: 2, pr: 1, gap: 0.25 }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
                <Box
                  role="img"
                  aria-label={isReady ? t('app.serviceOnline') : statusLabel(snapshot.status)}
                  sx={{
                    width: 11,
                    height: 11,
                    flexShrink: 0,
                    borderRadius: '50%',
                    bgcolor:
                      snapshot.status === 'ready'
                        ? '#18b870'
                        : snapshot.status === 'stale'
                          ? 'warning.main'
                          : snapshot.status === 'error'
                            ? 'error.main'
                            : 'action.active',
                  }}
                />
                <Typography component="h1" variant="subtitle1" noWrap sx={{ fontSize: 17, fontWeight: 750 }}>
                  {t('app.title')}
                </Typography>
              </Stack>
              <Box
                component="span"
                role="status"
                aria-live="polite"
                aria-atomic="true"
                sx={{
                  position: 'absolute',
                  width: '1px',
                  height: '1px',
                  p: 0,
                  m: '-1px',
                  overflow: 'hidden',
                  clipPath: 'inset(50%)',
                  whiteSpace: 'nowrap',
                  border: 0,
                }}
              >
                {updateNotice ? t('app.updateAvailableStatus', { version: updateNotice.latestVersion }) : ''}
              </Box>
              {updateNotice && (
                <Tooltip title={t('app.updateAvailableTooltip', { version: updateNotice.latestVersion })}>
                  <IconButton
                    aria-label={t('app.updateAvailableAria', { version: updateNotice.latestVersion })}
                    color="success"
                    size="small"
                    onClick={() => void openSettings('about')}
                  >
                    <ArrowCircleUpRoundedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
              <Tooltip title={isRefreshing ? t('app.refreshing') : t('app.refresh')}>
                <span>
                  <IconButton
                    aria-label={t('app.refresh')}
                    color="inherit"
                    disabled={isRefreshing || empty}
                    size="small"
                    onClick={() => void refresh()}
                  >
                    {isRefreshing ? (
                      <CircularProgress color="inherit" size={17} />
                    ) : (
                      <RefreshRoundedIcon fontSize="small" />
                    )}
                  </IconButton>
                </span>
              </Tooltip>
              <AccountSwitcher />
              <Tooltip title={t('app.settings')}>
                <IconButton
                  aria-label={t('app.openSettings')}
                  color="inherit"
                  size="small"
                  onClick={() => void openSettings(empty ? 'accounts' : undefined)}
                >
                  <SettingsOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={closeLabel}>
                <IconButton
                  aria-label={closeLabel}
                  color="inherit"
                  size="small"
                  onClick={() => void getCurrentWindow().close()}
                >
                  <CloseRoundedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Toolbar>
            <Typography
              variant="body2"
              noWrap
              color="text.secondary"
              title={empty ? undefined : accountSummary}
              sx={{ px: 2, pb: compact ? 0.5 : 1.25, fontSize: compact ? 12 : 14 }}
            >
              {empty
                ? t('feature.compact.noAccounts')
                : isReady || snapshot.accountEmailMasked
                  ? accountSummary
                  : statusLabel(snapshot.status)}
            </Typography>
          </AppBar>

          <Box
            component="section"
            aria-label={t('app.quotaWindowsAria')}
            sx={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              px: 2,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {empty ? (
              <Stack spacing={1.5} sx={{ m: 'auto', alignItems: 'center', textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  {t('feature.compact.empty')}
                </Typography>
                <Button variant="contained" onClick={() => void openSettings('accounts')}>
                  {t('feature.compact.openAccounts')}
                </Button>
              </Stack>
            ) : (
              <>
                {dashboardMessage && (
                  <Alert severity={serviceAlertSeverity} sx={{ flexShrink: 0, my: 0.5, py: 0 }}>
                    {snapshot.status === 'stale' && snapshot.accountEmailMasked && (
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {statusLabel(snapshot.status)}
                      </Typography>
                    )}
                    {dashboardMessage}
                  </Alert>
                )}
                <ExtraCreditBalance credits={snapshot.extraCredits} />
                {snapshot.quotaWindows.map((quotaWindow) => (
                  <QuotaWindowCard
                    key={quotaWindow.id}
                    now={now}
                    quotaWindow={quotaWindow}
                    compact={compact}
                    refreshedAt={snapshot.refreshedAt}
                  />
                ))}
                {!snapshot.quotaWindows.length && !snapshot.extraCredits && !dashboardMessage && (
                  <Stack spacing={1} sx={{ m: 'auto', color: 'text.secondary', alignItems: 'center' }}>
                    {snapshot.status === 'loading' && !paused && (
                      <CircularProgress aria-label={t('app.loadingQuota')} size={22} />
                    )}
                    <Typography variant="body2">
                      {snapshot.status === 'loading' && !paused
                        ? t('app.loadingQuota')
                        : t('app.noQuotaWindows')}
                    </Typography>
                  </Stack>
                )}
                {(messageCode === 'authMissing' || messageCode === 'authInvalid') && (
                  <Button sx={{ alignSelf: 'center' }} onClick={() => void openSettings('accounts')}>
                    {t('feature.compact.openAccounts')}
                  </Button>
                )}
              </>
            )}
          </Box>

          {!empty && forecastSuggestions.length > 0 && (
            <Box
              component="section"
              aria-label={t('quota.forecast.suggestionsAria')}
              sx={{
                flex: '0 0 auto',
                height: 16 + Math.min(forecastSuggestions.length, 3) * 20,
                overflowX: 'hidden',
                overflowY: forecastSuggestions.length > 3 ? 'auto' : 'hidden',
                boxShadow: (theme) => `inset 0 1px 0 ${theme.palette.divider}`,
                px: 1.75,
                py: 1,
              }}
            >
              {forecastSuggestions.map(({ id, message, detail }) => (
                <Tooltip key={id} title={detail} placement="top" describeChild>
                  <Typography
                    data-forecast-suggestion
                    tabIndex={0}
                    noWrap
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', height: 20, lineHeight: '20px' }}
                  >
                    {message}
                  </Typography>
                </Tooltip>
              ))}
            </Box>
          )}
          {!empty && footer && (
            <Typography
              component="footer"
              variant="caption"
              color="text.secondary"
              sx={{
                mx: 2,
                py: compact ? 0.5 : 1.25,
                borderTop: 1,
                borderColor: 'divider',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {footer}
            </Typography>
          )}
        </Paper>

        {!settings.lockPosition && (
          <>
            <Box
              aria-hidden
              data-resize-direction="East"
              onMouseDown={beginResize('East')}
              sx={{
                position: 'absolute',
                zIndex: 2,
                top: 20,
                right: 0,
                bottom: 20,
                width: 7,
                cursor: 'ew-resize',
              }}
            />
            <Box
              aria-hidden
              data-resize-direction="South"
              onMouseDown={beginResize('South')}
              sx={{
                position: 'absolute',
                zIndex: 2,
                right: 20,
                bottom: 0,
                left: 20,
                height: 7,
                cursor: 'ns-resize',
              }}
            />
            <Box
              aria-hidden
              data-resize-direction="SouthEast"
              onMouseDown={beginResize('SouthEast')}
              sx={{
                position: 'absolute',
                zIndex: 3,
                right: 0,
                bottom: 0,
                width: 16,
                height: 16,
                cursor: 'nwse-resize',
              }}
            />
          </>
        )}
      </Box>

      <Snackbar
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        autoHideDuration={2_400}
        open={Boolean(feedback)}
        onClose={() => setFeedback(null)}
      >
        <Alert
          closeText={t('common.close')}
          severity={feedback?.severity ?? 'info'}
          variant="filled"
          onClose={() => setFeedback(null)}
        >
          {feedback?.code === 'refreshFailed'
            ? t('app.feedback.refreshFailed')
            : feedback?.code === 'openSettingsFailed'
              ? t('app.feedback.openSettingsFailed')
              : null}
        </Alert>
      </Snackbar>
    </ThemeProvider>
  );
}

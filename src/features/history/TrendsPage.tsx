import CalendarTodayRoundedIcon from '@mui/icons-material/CalendarTodayRounded';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Snackbar,
  Stack,
  Typography,
  useTheme,
  type AlertColor,
} from '@mui/material';
import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatDateTime } from '@/shared/format';
import { buildCustomHistoryRequest, hasPartialHistoryCoverage } from './historyRange';
import type { CustomHistoryDates } from './CustomHistoryForm';
import type { UsageHistoryPreset, UsageHistoryRequest } from '@/contracts/history';

import { languageForFormatting, fallbackWindowLabel, type TrendsTranslationKey } from './chartData';
import { useHistoryQuery, type HistoryQuerySource } from './useHistoryQuery';
import { LocalHistoryMenu } from './LocalHistoryMenu';
import { SeriesCard } from './SeriesCard';

// The dialog mounts its content only when opened. Preset ranges need no date picker or adapter.
const CustomHistoryForm = lazy(() => import('./CustomHistoryForm'));

export interface TrendsPageProps extends HistoryQuerySource {
  accountId?: string | null;
  historyEnabled: boolean;
  onSetHistoryEnabled: (enabled: boolean) => Promise<void>;
  onClearUsageHistory: () => Promise<void>;
  /** Injectable clock keeps local-day boundaries deterministic in tests. */
  now?: () => Date;
}
interface Feedback {
  id: number;
  key: TrendsTranslationKey;
  severity: AlertColor;
}

const presets = [
  ['24h', 'trends.range.hours24'],
  ['7d', 'trends.range.days7'],
  ['30d', 'trends.range.days30'],
  ['all', 'trends.range.all'],
] as const;

/** Lazy-load this default export from SettingsWindow so Recharts stays out of the main-card chunk. */
export default function TrendsPage({
  accountId = null,
  historyEnabled,
  getUsageHistory,
  onSetHistoryEnabled,
  onClearUsageHistory,
  listenForUsageHistory,
  now = () => new Date(),
}: TrendsPageProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const language = languageForFormatting(i18n.resolvedLanguage ?? i18n.language);
  const [request, setRequest] = useState<UsageHistoryRequest>({ kind: 'preset', preset: '24h' });
  const [windowId, setWindowId] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [isClearDialogOpen, setIsClearDialogOpen] = useState(false);
  const [isCustomDialogOpen, setIsCustomDialogOpen] = useState(false);
  const [appliedCustomDates, setAppliedCustomDates] = useState<CustomHistoryDates | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const customTriggerRef = useRef<HTMLButtonElement | null>(null);
  const isMutatingRef = useRef(false);
  const feedbackIdRef = useRef(0);
  const showFeedback = useCallback(
    (key: TrendsTranslationKey, severity: AlertColor) => {
      feedbackIdRef.current += 1;
      setFeedback({ id: feedbackIdRef.current, key, severity });
      setIsFeedbackOpen(true);
    },
    [setFeedback, setIsFeedbackOpen],
  );
  const beginMutation = useCallback(() => {
    if (isMutatingRef.current) return false;
    isMutatingRef.current = true;
    setIsMutating(true);
    return true;
  }, []);
  const finishMutation = useCallback(() => {
    isMutatingRef.current = false;
    setIsMutating(false);
  }, []);
  const onListenerError = useCallback(() => showFeedback('trends.events.error', 'error'), [showFeedback]);
  const { history, isLoading, loadFailed, requestReload, changeRange, clearSnapshot } = useHistoryQuery(
    request,
    { getUsageHistory, listenForUsageHistory },
    onListenerError,
  );
  const setCollectionEnabled = async (enabled: boolean) => {
    if (!beginMutation()) return;
    try {
      await onSetHistoryEnabled(enabled);
      showFeedback(
        enabled ? 'trends.collection.enableSuccess' : 'trends.collection.disableSuccess',
        'success',
      );
    } catch {
      showFeedback('trends.collection.error', 'error');
    } finally {
      finishMutation();
    }
  };

  const clearHistory = async () => {
    if (!beginMutation()) return;
    try {
      await onClearUsageHistory();
      clearSnapshot();
      setIsClearDialogOpen(false);
      showFeedback('trends.clear.success', 'success');
    } catch {
      showFeedback('trends.clear.error', 'error');
    } finally {
      finishMutation();
    }
  };

  const isEmpty =
    !isLoading && !loadFailed && history?.storageStatus !== 'unavailable' && history?.series.length === 0;
  const rangeChoice = request.kind === 'preset' ? request.preset : 'custom';
  const isPartialCoverage = history
    ? hasPartialHistoryCoverage({
        truncatedByRetention: history.truncatedByRetention,
        appliedStartAt: history.appliedStartAt,
        availableStartAt: history.availableStartAt,
      })
    : false;

  const selectPreset = (preset: UsageHistoryPreset) => {
    if (rangeChoice === preset) return;
    changeRange();
    setRequest({ kind: 'preset', preset });
  };

  const selectedIndex = Math.max(0, history?.series.findIndex((series) => series.windowId === windowId) ?? 0);
  const selectedSeries = history?.series[selectedIndex];

  const applyCustomRange = (dates: CustomHistoryDates, applyInstant: Date) => {
    setAppliedCustomDates(dates);
    changeRange();
    setRequest(buildCustomHistoryRequest(dates.start, dates.end, applyInstant));
    setIsCustomDialogOpen(false);
  };

  return (
    <Stack
      component="section"
      spacing={1.75}
      aria-labelledby="trends-page-title"
      sx={{ containerType: 'inline-size', fontVariantNumeric: 'tabular-nums' }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: '4px 14px', flexWrap: 'wrap' }}>
          <Typography id="trends-page-title" component="h1" variant="h5" sx={{ fontWeight: 750 }}>
            {t('trends.title')}
          </Typography>
          {!loadFailed && history?.latestSampleAt && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}
            >
              <Box
                component="span"
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  bgcolor: historyEnabled ? 'primary.main' : 'warning.main',
                }}
              />
              {t('trends.latest', { date: formatDateTime(history.latestSampleAt, language) })}
            </Typography>
          )}
        </Stack>
        <LocalHistoryMenu
          enabled={historyEnabled}
          busy={isMutating}
          onToggle={setCollectionEnabled}
          onClear={() => setIsClearDialogOpen(true)}
        />
      </Stack>

      <Stack
        direction="row"
        sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.25 }}
      >
        <Stack
          role="group"
          aria-label={t('feature.quotaWindow')}
          direction="row"
          sx={{ flexWrap: 'wrap', gap: '4px 20px' }}
        >
          {!loadFailed &&
            history?.series.map((series, index) => {
              const label = fallbackWindowLabel(series.fallbackLabel, series.windowSeconds, language, t);
              const active = index === selectedIndex;
              return history.series.length === 1 ? (
                <Typography key={series.windowId} variant="subtitle1" color="primary">
                  {label}
                </Typography>
              ) : (
                <Button
                  key={series.windowId}
                  aria-pressed={active}
                  onClick={() => setWindowId(series.windowId)}
                  sx={{
                    minWidth: 0,
                    p: '5px 1px',
                    borderRadius: 0,
                    fontSize: 15,
                    fontWeight: active ? 700 : 500,
                    color: active ? 'primary.main' : 'text.secondary',
                    borderBottom: '2px solid',
                    borderColor: active ? 'primary.main' : 'transparent',
                  }}
                >
                  {label}
                </Button>
              );
            })}
        </Stack>
        <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1, maxWidth: '100%' }}>
          <Stack
            direction="row"
            role="group"
            aria-label={t('trends.range.aria')}
            sx={{ bgcolor: 'background.default', p: '3px', gap: '2px', borderRadius: 1, flexWrap: 'wrap' }}
          >
            {presets.map(([value, key]) => (
              <Button
                key={value}
                size="small"
                aria-pressed={rangeChoice === value}
                onClick={() => selectPreset(value)}
                sx={{
                  minWidth: 0,
                  px: 1.25,
                  py: 0.5,
                  fontWeight: 500,
                  color: 'text.secondary',
                  '&[aria-pressed="true"]': {
                    bgcolor: 'background.paper',
                    color: 'primary.main',
                    boxShadow: '0 1px 4px rgba(0,0,0,.12)',
                    fontWeight: 700,
                  },
                }}
              >
                {t(key)}
              </Button>
            ))}
          </Stack>
          <Button
            ref={customTriggerRef}
            aria-pressed={rangeChoice === 'custom'}
            aria-haspopup="dialog"
            onClick={() => setIsCustomDialogOpen(true)}
            size="small"
            startIcon={<CalendarTodayRoundedIcon />}
            variant="outlined"
            sx={{
              minHeight: 34,
              ...(rangeChoice === 'custom'
                ? { bgcolor: 'action.selected', borderColor: 'primary.main' }
                : { color: 'text.primary', borderColor: 'divider' }),
            }}
          >
            {rangeChoice === 'custom' ? t('trends.range.customApplied') : t('trends.range.custom')}
          </Button>
        </Stack>
      </Stack>
      {!historyEnabled && <Alert severity="warning">{t('trends.collection.disabled')}</Alert>}

      {isLoading && <LinearProgress aria-label={t('trends.loading')} />}

      {history?.storageStatus === 'recovered' && (
        <Alert severity="warning">{t('trends.storage.recovered')}</Alert>
      )}
      {history?.storageStatus === 'unavailable' && (
        <Alert severity="error">{t('trends.storage.unavailable')}</Alert>
      )}
      {isPartialCoverage && (
        <Alert severity="info">
          {history?.availableStartAt
            ? t('trends.partialCoverageFrom', {
                date: formatDateTime(history.availableStartAt, language),
              })
            : t('trends.partialCoverage')}
        </Alert>
      )}

      {loadFailed && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={requestReload}>
              {t('trends.retry')}
            </Button>
          }
        >
          {t('trends.loadError')}
        </Alert>
      )}

      {isLoading && !history && (
        <Stack spacing={1} sx={{ minHeight: 180, alignItems: 'center', justifyContent: 'center' }}>
          <CircularProgress size={28} />
          <Typography variant="body2" color="text.secondary">
            {t('trends.loading')}
          </Typography>
        </Stack>
      )}

      {isEmpty && (
        <Box sx={{ py: 5, textAlign: 'center' }}>
          <Typography variant="h6" sx={{ fontWeight: 800 }}>
            {t('trends.empty.title')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
            {t(historyEnabled ? 'trends.empty.enabledDescription' : 'trends.empty.disabledDescription')}
          </Typography>
        </Box>
      )}

      {!loadFailed && history && selectedSeries && (
        <SeriesCard
          accountId={accountId}
          key={`${history.accountId}-${selectedSeries.windowId}-${JSON.stringify(history.request)}`}
          request={history.request}
          series={selectedSeries}
          sampleCount={history.sampleCount}
          language={language}
        />
      )}

      <Dialog
        open={isCustomDialogOpen}
        onClose={() => setIsCustomDialogOpen(false)}
        aria-labelledby="custom-history-dialog-title"
        aria-describedby="custom-history-dialog-description"
        maxWidth="sm"
        fullWidth
        slotProps={{
          transition: {
            onExited: () => customTriggerRef.current?.focus(),
          },
        }}
      >
        <DialogTitle id="custom-history-dialog-title">{t('trends.custom.dialogTitle')}</DialogTitle>
        <Typography
          id="custom-history-dialog-description"
          variant="body2"
          color="text.secondary"
          sx={{ px: 3, mb: 2 }}
        >
          {t('trends.custom.dialogDescription')}
        </Typography>
        <Suspense
          fallback={
            <>
              <DialogContent>
                <LinearProgress aria-label={t('trends.custom.dialogTitle')} />
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setIsCustomDialogOpen(false)}>{t('trends.custom.cancel')}</Button>
              </DialogActions>
            </>
          }
        >
          <CustomHistoryForm
            appliedDates={appliedCustomDates}
            now={now}
            onCancel={() => setIsCustomDialogOpen(false)}
            onApply={applyCustomRange}
          />
        </Suspense>
      </Dialog>

      <Dialog
        open={isClearDialogOpen}
        onClose={() => {
          if (!isMutating) setIsClearDialogOpen(false);
        }}
        aria-labelledby="clear-history-dialog-title"
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle id="clear-history-dialog-title">{t('trends.clear.dialogTitle')}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {t('trends.clear.dialogBody')}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button disabled={isMutating} onClick={() => setIsClearDialogOpen(false)}>
            {t('trends.clear.cancel')}
          </Button>
          <Button color="error" variant="contained" disabled={isMutating} onClick={() => void clearHistory()}>
            {t('trends.clear.confirm')}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        key={feedback?.id ?? 0}
        open={feedback !== null && isFeedbackOpen}
        autoHideDuration={3_500}
        onClose={(_event, reason) => {
          if (reason !== 'clickaway') setIsFeedbackOpen(false);
        }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          closeText={t('common.close')}
          severity={feedback?.severity ?? 'info'}
          variant="filled"
          onClose={() => setIsFeedbackOpen(false)}
          sx={{
            color: theme.palette.getContrastText(theme.palette[feedback?.severity ?? 'info'].main),
          }}
        >
          {feedback ? t(feedback.key) : ''}
        </Alert>
      </Snackbar>
    </Stack>
  );
}

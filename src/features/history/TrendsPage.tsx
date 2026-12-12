import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import StorageRoundedIcon from '@mui/icons-material/StorageRounded';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  LinearProgress,
  Snackbar,
  Stack,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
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

type RangeChoice = UsageHistoryPreset | 'custom';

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
  const translate = useCallback(
    (key: TrendsTranslationKey, options?: Record<string, unknown>) =>
      t(key as never, options as never) as unknown as string,
    [t],
  );
  const translateAny = useCallback(
    (key: string, options?: Record<string, unknown>) =>
      t(key as never, options as never) as unknown as string,
    [t],
  );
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
  const rangeChoice: RangeChoice = request.kind === 'preset' ? request.preset : 'custom';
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
    <Stack component="section" spacing={2} aria-labelledby="trends-page-title">
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1.5}
        sx={{ justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' } }}
      >
        <Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography id="trends-page-title" component="h1" variant="h5" sx={{ fontWeight: 800 }}>
              {translate('trends.title')}
            </Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {translate('trends.subtitle')}
          </Typography>
        </Box>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={rangeChoice}
          onChange={(_, nextChoice: RangeChoice | null) => {
            if (!nextChoice) {
              if (rangeChoice === 'custom') setIsCustomDialogOpen(true);
              return;
            }
            if (nextChoice === 'custom') setIsCustomDialogOpen(true);
            else selectPreset(nextChoice);
          }}
          aria-label={translate('trends.range.aria')}
          sx={{
            alignSelf: { xs: 'stretch', md: 'auto' },
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, auto))',
            '& .MuiToggleButtonGroup-grouped': {
              minWidth: 0,
              py: 0.7,
              lineHeight: 1.35,
              m: 0,
              border: 1,
              borderColor: 'divider',
              borderRadius: 0,
              '&:first-of-type': { borderTopLeftRadius: 7, borderBottomLeftRadius: 7 },
              '&:last-of-type': { borderBottomRightRadius: 7, borderTopRightRadius: 7 },
            },
          }}
        >
          <ToggleButton value="24h">{translate('trends.range.hours24')}</ToggleButton>
          <ToggleButton value="7d">{translate('trends.range.days7')}</ToggleButton>
          <ToggleButton value="30d">{translate('trends.range.days30')}</ToggleButton>
          <ToggleButton value="all">{translate('trends.range.all')}</ToggleButton>
          <ToggleButton value="custom" ref={customTriggerRef}>
            {rangeChoice === 'custom'
              ? translate('trends.range.customApplied')
              : translate('trends.range.custom')}
          </ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      <Card variant="outlined">
        <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={1.25}
            sx={{ justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' } }}
          >
            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start' }}>
              <StorageRoundedIcon color="primary" sx={{ mt: 0.2 }} />
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                  {translate('trends.localOnly.title')}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                  {translate('trends.localOnly.description')}
                </Typography>
              </Box>
            </Stack>
            <Stack
              direction="row"
              sx={{
                alignItems: 'center',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                gap: 1,
                flexShrink: 0,
              }}
            >
              <FormControlLabel
                sx={{ m: 0 }}
                control={
                  <Switch
                    checked={historyEnabled}
                    disabled={isMutating}
                    onChange={(event) => void setCollectionEnabled(event.target.checked)}
                  />
                }
                label={translate('trends.collection.label')}
              />
              <Button
                color="error"
                variant="outlined"
                size="small"
                startIcon={<DeleteOutlineRoundedIcon />}
                disabled={isMutating}
                onClick={() => setIsClearDialogOpen(true)}
              >
                {translate('trends.clear.button')}
              </Button>
            </Stack>
          </Stack>
          {!historyEnabled && (
            <Alert severity="warning" sx={{ mt: 1.5 }}>
              {translate('trends.collection.disabled')}
            </Alert>
          )}
        </CardContent>
      </Card>

      {isLoading && <LinearProgress aria-label={translate('trends.loading')} />}

      {history?.storageStatus === 'recovered' && (
        <Alert severity="warning">{translate('trends.storage.recovered')}</Alert>
      )}
      {history?.storageStatus === 'unavailable' && (
        <Alert severity="error">{translate('trends.storage.unavailable')}</Alert>
      )}
      {isPartialCoverage && (
        <Alert severity="info">
          {history?.availableStartAt
            ? translate('trends.partialCoverageFrom', {
                date: formatDateTime(history.availableStartAt, language),
              })
            : translate('trends.partialCoverage')}
        </Alert>
      )}

      {loadFailed && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={requestReload}>
              {translate('trends.retry')}
            </Button>
          }
        >
          {translate('trends.loadError')}
        </Alert>
      )}

      {isLoading && !history && (
        <Stack spacing={1} sx={{ minHeight: 180, alignItems: 'center', justifyContent: 'center' }}>
          <CircularProgress size={28} />
          <Typography variant="body2" color="text.secondary">
            {translate('trends.loading')}
          </Typography>
        </Stack>
      )}

      {isEmpty && (
        <Box sx={{ py: 5, textAlign: 'center' }}>
          <Typography variant="h6" sx={{ fontWeight: 800 }}>
            {translate('trends.empty.title')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
            {translate(
              historyEnabled ? 'trends.empty.enabledDescription' : 'trends.empty.disabledDescription',
            )}
          </Typography>
        </Box>
      )}

      {!loadFailed && history && history.series.length > 0 && (
        <>
          <Typography variant="caption" color="text.secondary">
            {translate('trends.summary', {
              count: history.sampleCount,
              date: history.latestSampleAt
                ? formatDateTime(history.latestSampleAt, language)
                : translateAny('common.unavailable'),
            })}
          </Typography>
          <Stack spacing={2}>
            {history.series.length > 1 && (
              <ToggleButtonGroup
                exclusive
                size="small"
                value={selectedIndex}
                aria-label={translateAny('feature.quotaWindow')}
                sx={{ flexWrap: 'wrap' }}
                onChange={(_, index: number | null) => {
                  if (index !== null) setWindowId(history.series[index].windowId);
                }}
              >
                {history.series.map((series, index) => (
                  <ToggleButton key={series.windowId} value={index}>
                    {fallbackWindowLabel(series.fallbackLabel, series.windowSeconds, language, translateAny)}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            )}
            {selectedSeries && (
              <SeriesCard
                accountId={accountId}
                key={`${history.accountId}-${selectedSeries.windowId}-${JSON.stringify(history.request)}`}
                request={history.request}
                series={selectedSeries}
                language={language}
                translate={translate}
                translateAny={translateAny}
              />
            )}
          </Stack>
        </>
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
        <DialogTitle id="custom-history-dialog-title">{translate('trends.custom.dialogTitle')}</DialogTitle>
        <Typography
          id="custom-history-dialog-description"
          variant="body2"
          color="text.secondary"
          sx={{ px: 3, mb: 2 }}
        >
          {translate('trends.custom.dialogDescription')}
        </Typography>
        <Suspense
          fallback={
            <>
              <DialogContent>
                <LinearProgress aria-label={translate('trends.custom.dialogTitle')} />
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setIsCustomDialogOpen(false)}>
                  {translate('trends.custom.cancel')}
                </Button>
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
        <DialogTitle id="clear-history-dialog-title">{translate('trends.clear.dialogTitle')}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {translate('trends.clear.dialogBody')}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button disabled={isMutating} onClick={() => setIsClearDialogOpen(false)}>
            {translate('trends.clear.cancel')}
          </Button>
          <Button color="error" variant="contained" disabled={isMutating} onClick={() => void clearHistory()}>
            {translate('trends.clear.confirm')}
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
          closeText={translateAny('common.close')}
          severity={feedback?.severity ?? 'info'}
          variant="filled"
          onClose={() => setIsFeedbackOpen(false)}
          sx={{
            color: theme.palette.getContrastText(theme.palette[feedback?.severity ?? 'info'].main),
          }}
        >
          {feedback ? translate(feedback.key) : ''}
        </Alert>
      </Snackbar>
    </Stack>
  );
}

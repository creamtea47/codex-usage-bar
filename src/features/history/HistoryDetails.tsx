import { historyApi } from './historyApi';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  LinearProgress,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CycleSamples, CycleSummary, RangeSummary, UsageHistoryRequest } from '@/contracts/history';
import { formatDateTime } from '@/shared/format';
import { forecastText, minuteDuration, summarizeForecast } from '@/features/usage/forecastPresentation';

export function RangeSummaryView({ summary }: { summary: RangeSummary | null }) {
  const { t, i18n } = useTranslation();
  if (!summary) return <CircularProgress size={16} aria-label={t('trends.loading')} />;
  return (
    <Stack spacing={0.35} aria-live="polite">
      <Stack
        direction="row"
        sx={{ alignItems: 'center', flexWrap: 'wrap', gap: '2px 14px', typography: 'body2' }}
      >
        <Box component="span" sx={{ fontWeight: 600 }}>
          {formatDateTime(summary.startAt, i18n.language)} → {formatDateTime(summary.endAt, i18n.language)}
        </Box>
        <span>{minuteDuration(summary.durationSeconds, i18n.language)}</span>
        <span>
          {t('feature.consumed')} <strong>{t('feature.pp', { percent: summary.consumedPercent })}</strong>
        </span>
      </Stack>
      <Typography variant="caption" color="text.secondary">
        {t('feature.firstLast')} {summary.firstRemainingPercent ?? '—'}% →{' '}
        {summary.lastRemainingPercent ?? '—'}% · {t('feature.cycles', { count: summary.cycleCount })} ·{' '}
        {t('feature.samples', { count: summary.sampleCount })}
      </Typography>
      {summary.partial && (
        <Typography variant="caption" color="text.secondary">
          {t('feature.rangePartial')}
        </Typography>
      )}
    </Stack>
  );
}

function Samples({
  windowId,
  cycle,
  accountId,
}: {
  accountId: string | null;
  windowId: string;
  cycle: CycleSummary;
}) {
  const { t, i18n } = useTranslation();
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<CycleSamples | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let disposed = false;
    void historyApi
      .analytics<CycleSamples>({ kind: 'samples', windowId, cycleId: cycle.cycleId, offset }, accountId)
      .then((value) => {
        if (!disposed) {
          setData(value);
          setError(false);
        }
      })
      .catch(() => {
        if (!disposed) setError(true);
      });
    return () => {
      disposed = true;
    };
  }, [windowId, cycle.cycleId, cycle.sampleCount, offset, accountId]);
  if (error) return <Alert severity="error">{t('trends.loadError')}</Alert>;
  if (!data) return <CircularProgress size={16} />;
  return (
    <>
      <Typography variant="caption" color="text.secondary">
        {t('feature.retained')}{' '}
        {data.bucketSeconds > 0 &&
          t('feature.precision', { duration: minuteDuration(data.bucketSeconds, i18n.language) })}
      </Typography>
      <TableContainer>
        <Table size="small" aria-label={t('feature.detail')}>
          <TableHead>
            <TableRow>
              <TableCell>{t('feature.detail')}</TableCell>
              <TableCell>{t('feature.remaining')}</TableCell>
              <TableCell>{t('feature.used')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data.points.map((p) => (
              <TableRow key={p.sampledAt}>
                <TableCell>{formatDateTime(p.sampledAt, i18n.language)}</TableCell>
                <TableCell>{p.remainingPercent}%</TableCell>
                <TableCell>{100 - p.remainingPercent}%</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 1 }}>
        <Button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>
          {t('feature.previous')}
        </Button>
        <Typography variant="caption">
          {data.offset + 1}–{data.offset + data.points.length} / {data.total}
        </Typography>
        <Button disabled={offset + 50 >= data.total} onClick={() => setOffset(offset + 50)}>
          {t('feature.next')}
        </Button>
      </Stack>
    </>
  );
}

const cycleGrid = {
  display: 'grid',
  alignItems: 'center',
  width: '100%',
  minWidth: 0,
  gridTemplateColumns: '1.2fr 1.05fr 1fr 1.1fr',
  gap: '6px 12px',
  '@container (max-width: 580px)': {
    gridTemplateColumns: '1.2fr 0.8fr 1fr',
    '& > .cycle-reset': { display: 'none' },
  },
};

function CycleRow({
  cycle,
  accountId,
  windowId,
  now,
  expanded,
  onExpand,
}: {
  cycle: CycleSummary;
  accountId: string | null;
  windowId: string;
  now: number;
  expanded: boolean;
  onExpand: (expanded: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const empty = cycle.firstExhaustedAt;
  const early =
    empty && cycle.resetAt ? Math.max(0, (Date.parse(cycle.resetAt) - Date.parse(empty)) / 1000) : 0;
  const prediction = summarizeForecast(
    cycle.forecast,
    cycle.resetAt,
    now,
    i18n.language,
    cycle.lastRemainingPercent,
  );
  const description = empty
    ? t('feature.exhausted', { date: formatDateTime(empty, i18n.language) })
    : cycle.current
      ? (prediction.note ?? prediction.text)
      : t('feature.notExhausted');
  const used = 100 - cycle.lastRemainingPercent;
  const start = formatDateTime(cycle.startAt, i18n.language);
  const reset = formatDateTime(cycle.resetAt, i18n.language);
  const warning = !!empty || cycle.forecast?.status === 'exhaustsBeforeReset';
  return (
    <Accordion
      expanded={expanded}
      onChange={(_, value) => onExpand(value)}
      disableGutters
      square
      elevation={0}
      sx={{ borderTop: 1, borderColor: 'divider', '&::before': { display: 'none' } }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon color="action" />}
        sx={{
          '&:hover': { bgcolor: 'action.hover' },
          '& .MuiAccordionSummary-content': { minWidth: 0, my: 1.25 },
        }}
      >
        <Box component="span" sx={{ ...cycleGrid, typography: 'body2' }}>
          <Box component="span" sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
            {start}
            {cycle.current && (
              <Box
                component="span"
                sx={{
                  bgcolor: 'action.selected',
                  color: 'primary.main',
                  borderRadius: '5px',
                  px: 0.75,
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                {t('feature.current')}
              </Box>
            )}
          </Box>
          <span className="cycle-reset">{reset}</span>
          <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <LinearProgress
              aria-label={t('feature.used')}
              variant="determinate"
              value={used}
              color={warning ? 'warning' : 'primary'}
              sx={{
                width: '52%',
                maxWidth: 84,
                height: 6,
                bgcolor: 'action.hover',
                borderRadius: 1,
                '& .MuiLinearProgress-bar': {
                  borderRadius: 1,
                  ...(!warning && !cycle.current && { bgcolor: 'text.secondary', opacity: 0.6 }),
                },
              }}
            />
            {used}%
          </Box>
          <Typography
            variant="caption"
            color={warning ? 'warning.main' : cycle.current ? 'primary.main' : 'text.secondary'}
          >
            {description}
          </Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails>
        {expanded && (
          <Stack spacing={1}>
            {(cycle.partial || cycle.outsideChartRange) && (
              <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                {cycle.partial && <Chip size="small" label={t('feature.partial')} />}
                {cycle.outsideChartRange && <Chip size="small" label={t('feature.outside')} />}
              </Stack>
            )}
            <Typography variant="body2">
              {start} → {formatDateTime(cycle.endAt, i18n.language)} · {t('feature.reset')} {reset} ·{' '}
              {t('feature.duration')} {minuteDuration(cycle.durationSeconds, i18n.language)}
            </Typography>
            <Typography variant="body2">
              {t('feature.firstLast')} {cycle.firstRemainingPercent}% → {cycle.lastRemainingPercent}% ·{' '}
              {t('feature.consumed')} {t('feature.pp', { percent: cycle.consumedPercent })}
            </Typography>
            {early > 0 && (
              <Typography variant="body2">
                {t('feature.early', { duration: minuteDuration(early, i18n.language) })}
              </Typography>
            )}
            {!empty && cycle.current && prediction.earlySeconds !== undefined && (
              <Typography variant="body2">
                {forecastText(cycle.forecast, cycle.resetAt, now, i18n.language)}
              </Typography>
            )}
            <Samples accountId={accountId} windowId={windowId} cycle={cycle} />
          </Stack>
        )}
      </AccordionDetails>
    </Accordion>
  );
}

export function CycleList({
  accountId,
  windowId,
  request,
  lastSampleAt,
  sampleCount,
  onCurrentCycle,
  now,
}: {
  accountId: string | null;
  windowId: string;
  request: UsageHistoryRequest;
  lastSampleAt?: string;
  sampleCount: number;
  onCurrentCycle?: (cycle: CycleSummary | undefined) => void;
  now: number;
}) {
  const { t } = useTranslation();
  const [cycles, setCycles] = useState<CycleSummary[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [visible, setVisible] = useState(20);
  const [error, setError] = useState(false);
  const requestKey = JSON.stringify(request);

  useEffect(() => {
    let disposed = false;
    void historyApi
      .analytics<CycleSummary[]>(
        { kind: 'cycles', windowId, request: JSON.parse(requestKey) as UsageHistoryRequest },
        accountId,
      )
      .then((value) => {
        if (!disposed) {
          setCycles(value);
          setError(false);
          onCurrentCycle?.(value.find((c) => c.current));
        }
      })
      .catch(() => {
        if (!disposed) setError(true);
      });
    return () => {
      disposed = true;
    };
  }, [windowId, requestKey, lastSampleAt, accountId, onCurrentCycle]);
  return (
    <Box sx={{ mt: 2.5 }}>
      <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1.25 }}>
        <Typography component="h2" sx={{ fontSize: 17, fontWeight: 700 }}>
          {t('feature.cycleList')}
        </Typography>
        <Box sx={{ bgcolor: 'background.default', px: 0.9, borderRadius: '5px', typography: 'caption' }}>
          {cycles.length}
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
          {t('trends.summary', { count: sampleCount })}
        </Typography>
      </Stack>
      {error && <Alert severity="error">{t('trends.loadError')}</Alert>}
      {cycles.length > 0 && (
        <Box sx={{ border: 1, borderColor: 'divider', borderRadius: '12px', overflow: 'hidden' }}>
          <Box
            sx={{
              ...cycleGrid,
              typography: 'caption',
              bgcolor: 'background.default',
              color: 'text.secondary',
              pl: 2,
              pr: 5,
              py: 1,
            }}
          >
            <span>{t('trends.cycleStart')}</span>
            <span className="cycle-reset">{t('feature.reset')}</span>
            <span>{t('feature.used')}</span>
            <span>{t('trends.exhaustion')}</span>
          </Box>
          {cycles.slice(0, visible).map((cycle) => (
            <CycleRow
              key={cycle.cycleId}
              cycle={cycle}
              accountId={accountId}
              windowId={windowId}
              now={now}
              expanded={expanded === cycle.cycleId}
              onExpand={(value) => setExpanded(value ? cycle.cycleId : null)}
            />
          ))}
        </Box>
      )}
      {visible < cycles.length && (
        <Button onClick={() => setVisible(visible + 20)}>{t('feature.next')}</Button>
      )}
    </Box>
  );
}

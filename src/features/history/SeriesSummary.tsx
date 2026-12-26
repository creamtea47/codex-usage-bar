import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import { Box, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { UsageHistorySeries } from '@/contracts/history';
import { formatDateTime, formatDuration } from '@/shared/format';
import { clampPercent, safeConsumptionPercent } from './chartData';

interface SeriesSummaryProps {
  series: UsageHistorySeries;
  resetAt: string | null;
  prediction: string;
}

function Metric({ label, value, note }: { label: string; value: ReactNode; note: ReactNode }) {
  return (
    <Stack spacing={0.5} sx={{ minWidth: 0 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      {value}
      <Typography variant="caption" color="text.secondary">
        {note}
      </Typography>
    </Stack>
  );
}

function Percentage({ value, primary }: { value: number | null; primary?: boolean }) {
  const { t } = useTranslation();
  return (
    <Typography
      color={primary ? 'primary' : 'text.primary'}
      sx={{ fontSize: 'clamp(26px, 4.6cqw, 34px)', lineHeight: '39px', fontWeight: 700 }}
    >
      {value === null ? (
        <Box component="span" sx={{ fontSize: 17 }}>
          {t('common.unavailable')}
        </Box>
      ) : (
        <>
          {Math.round(value)}
          <Box component="span" sx={{ fontSize: '0.72em' }}>
            %
          </Box>
        </>
      )}
    </Typography>
  );
}

export function SeriesSummary({ series, resetAt, prediction }: SeriesSummaryProps) {
  const { t, i18n } = useTranslation();
  const { forecast, currentRemainingPercent, todayConsumedPercent } = series;
  const safe = forecast.status === 'lastsUntilReset';
  const early = forecast.status === 'exhaustsBeforeReset';
  const Icon = safe ? CheckCircleOutlineRoundedIcon : early ? WarningAmberRoundedIcon : AccessTimeRoundedIcon;
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1.42fr',
        mb: 2,
        '& > * + *': { borderLeft: 1, borderColor: 'divider', pl: 'clamp(12px, 3cqw, 30px)' },
        '@container (max-width: 560px)': {
          gridTemplateColumns: '1fr 1fr',
          rowGap: 1.5,
          '& > :last-child': {
            gridColumn: '1 / -1',
            borderLeft: 0,
            borderTop: 1,
            borderColor: 'divider',
            pl: 0,
            pt: 1.25,
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '4px 12px',
            '& > *': { m: 0 },
          },
        },
      }}
    >
      <Metric
        label={t('trends.current.label')}
        value={
          <Percentage
            value={currentRemainingPercent === null ? null : clampPercent(currentRemainingPercent)}
            primary
          />
        }
        note={t('quota.resetAt', { date: formatDateTime(resetAt, i18n.language) })}
      />
      <Metric
        label={t('trends.consumed.label')}
        value={<Percentage value={safeConsumptionPercent(todayConsumedPercent)} />}
        note={t('trends.sinceMidnight')}
      />
      <Metric
        label={t('trends.forecast.label')}
        value={
          <Stack
            direction="row"
            sx={{
              alignItems: 'center',
              gap: 0.75,
              minHeight: 39,
              '@container (max-width: 560px)': { minHeight: 22 },
            }}
          >
            <Icon color={safe ? 'primary' : early ? 'warning' : 'action'} sx={{ fontSize: 21 }} />
            <Typography
              sx={{ fontWeight: 700, fontSize: early ? 14 : 'clamp(15px, 2.5cqw, 19px)', lineHeight: 1.4 }}
            >
              {prediction}
            </Typography>
          </Stack>
        }
        note={t('trends.forecast.basis', {
          count: forecast.sampleCount,
          duration: formatDuration(forecast.observedSpanSeconds, i18n.language),
          percent: Math.round(clampPercent(forecast.consumedPercent)),
        })}
      />
    </Box>
  );
}

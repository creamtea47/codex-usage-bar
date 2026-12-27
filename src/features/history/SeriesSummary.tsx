import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';

import type { UsageHistorySeries } from '@/contracts/history';
import { ForecastMetric } from '@/features/usage/ForecastMetric';
import { summarizeForecast } from '@/features/usage/forecastPresentation';
import { formatDateTime } from '@/shared/format';
import { clampPercent, safeConsumptionPercent } from './chartData';

interface SeriesSummaryProps {
  series: UsageHistorySeries;
  resetAt: string | null;
  now: number;
}

function Percentage({ value, primary }: { value: number | null; primary?: boolean }) {
  const { t } = useTranslation();
  return (
    <Typography
      color={primary ? 'primary' : 'text.primary'}
      sx={{ fontSize: 'var(--quota-number)', lineHeight: '39px', fontWeight: 700 }}
    >
      {value === null ? (
        <Box component="span" sx={{ fontSize: 17 }}>
          {t('common.unavailable')}
        </Box>
      ) : (
        <>
          {Math.round(value)}
          <Box component="span" sx={{ fontSize: '0.72em', lineHeight: 1 }}>
            %
          </Box>
        </>
      )}
    </Typography>
  );
}

export function SeriesSummary({ series, resetAt, now }: SeriesSummaryProps) {
  const { t, i18n } = useTranslation();
  const { forecast, currentRemainingPercent, todayConsumedPercent } = series;
  const summary = summarizeForecast(forecast, resetAt, now, i18n.language, currentRemainingPercent);
  return (
    <Box
      sx={{
        '--quota-number': 'clamp(25px, 4.6cqw, 32px)',
        display: 'grid',
        gridTemplateColumns: '1fr 1.1fr 1.28fr',
        mb: 2,
        fontVariantNumeric: 'tabular-nums',
        '& > :nth-of-type(2), & > :nth-of-type(3)': {
          borderLeft: 1,
          borderColor: 'divider',
          pl: 'clamp(12px, 3cqw, 30px)',
        },
        '@container (max-width: 495px)': {
          gridTemplateColumns: '1fr 1fr',
          rowGap: 1.5,
          '& > [role=region]': { mt: 0 },
          '& > :nth-of-type(3)': {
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
      <Stack spacing={0.5} sx={{ minWidth: 0 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary', minHeight: 21 }}>
          {t('trends.current.label')}
        </Typography>
        <Percentage
          value={currentRemainingPercent === null ? null : clampPercent(currentRemainingPercent)}
          primary
        />
        <Typography variant="caption" color="text.secondary">
          {t('quota.resetAt', { date: formatDateTime(resetAt, i18n.language) })}
        </Typography>
      </Stack>
      <Stack spacing={0.5} sx={{ minWidth: 0 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary', minHeight: 21 }}>
          {t('trends.consumed.label')}
        </Typography>
        <Percentage value={safeConsumptionPercent(todayConsumedPercent)} />
        <Typography variant="caption" color="text.secondary">
          {t('trends.sinceMidnight')}
        </Typography>
      </Stack>
      <ForecastMetric summary={summary} forecast={forecast} />
    </Box>
  );
}

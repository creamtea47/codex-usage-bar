import { Box, LinearProgress, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';

import type { QuotaWindow } from '@/contracts/usage';
import { formatDateTime, formatDuration, resetCountdownSeconds } from '@/shared/format';
import { ForecastMetric } from '@/features/usage/ForecastMetric';
import { minuteDuration, summarizeForecast } from '@/features/usage/forecastPresentation';

interface Props {
  quota: QuotaWindow;
  now: number;
  refreshedAt: string | null;
  fresh: boolean;
}

export function AccountQuota({ quota, now, refreshedAt, fresh }: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const label =
    quota.label ??
    (quota.fallbackLabel === 'window'
      ? t('quota.fallbackLabel.window', { duration: formatDuration(quota.windowSeconds, language) })
      : t(`quota.fallbackLabel.${quota.fallbackLabel}`));
  const remaining = quota.remainingPercent;
  const color = remaining <= 20 ? 'error' : remaining <= 45 ? 'warning' : 'success';
  const countdown = resetCountdownSeconds(quota.resetAt, quota.resetAfterSeconds, refreshedAt, now);
  const untilReset =
    countdown !== null
      ? t('quota.remainingDuration', {
          duration: countdown < 60 ? t('duration.lessThanMinute') : minuteDuration(countdown, language),
        })
      : '';
  const reset =
    countdown === 0
      ? t('quota.resetting')
      : quota.resetAt
        ? t('quota.resetAt', { date: formatDateTime(quota.resetAt, language) })
        : untilReset;
  const forecast = fresh && countdown !== 0 ? quota.forecast : null;
  const summary = summarizeForecast(forecast, quota.resetAt, now, language, remaining);
  return (
    <Stack
      spacing={1}
      sx={{ '--quota-number': 'clamp(24px, 5.4cqw, 32px)', fontVariantNumeric: 'tabular-nums' }}
    >
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: forecast ? 'minmax(0, 0.93fr) minmax(0, 1.07fr)' : '1fr',
          '& > :nth-of-type(2)': { borderLeft: 1, borderColor: 'divider', pl: 'clamp(10px, 4cqw, 24px)' },
        }}
      >
        <Stack spacing={0.5} sx={{ minWidth: 0, pr: 1 }}>
          <Typography
            variant="body2"
            sx={{ color: 'text.secondary', minHeight: 21, overflowWrap: 'anywhere' }}
          >
            {t('feature.accountUi.remaining', { label })}
          </Typography>
          <Typography
            sx={{
              fontSize: 'var(--quota-number)',
              lineHeight: '39px',
              fontWeight: 750,
              color: `${color}.main`,
            }}
          >
            {remaining}%
          </Typography>
        </Stack>
        {forecast && <ForecastMetric forecast={forecast} summary={summary} separateNote />}
      </Box>
      <LinearProgress
        variant="determinate"
        color={color}
        value={remaining}
        aria-label={`${label}: ${remaining}%`}
        sx={{
          height: 9,
          bgcolor: 'action.hover',
          borderRadius: 999,
          '& .MuiLinearProgress-bar': { borderRadius: 999 },
        }}
      />
      <Stack
        direction="row"
        sx={{ justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '3px 8px' }}
      >
        <Tooltip title={quota.resetAt && countdown ? untilReset : ''} describeChild>
          <Typography tabIndex={0} variant="caption" color="text.secondary">
            {reset}
          </Typography>
        </Tooltip>
        {forecast && summary.note && (
          <Typography variant="caption" color="text.secondary">
            {summary.note}
          </Typography>
        )}
      </Stack>
    </Stack>
  );
}

import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { Box, IconButton, Stack, Typography } from '@mui/material';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { QuotaForecast } from '@/contracts/usage';
import { durationParts, minuteDuration, type ForecastSummary } from './forecastPresentation';

interface Props {
  summary: ForecastSummary;
  forecast: QuotaForecast;
  /** Account cards place the caption below the shared progress bar. */
  separateNote?: boolean;
}

export function ForecastMetric({ summary, forecast, separateNote = false }: Props) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const timed = summary.remainingSeconds !== undefined;
  const parts =
    summary.remainingSeconds !== undefined && summary.remainingSeconds >= 60
      ? durationParts(summary.remainingSeconds, i18n.language)
      : null;
  const label = timed ? t('trends.forecast.timeLeft') : t('trends.forecast.label');
  const detail = t('trends.forecast.details');
  const duration = (seconds: number) =>
    seconds < 60 ? t('duration.lessThanMinute') : minuteDuration(seconds, i18n.language);
  return (
    <>
      <Stack spacing={0.5} sx={{ minWidth: 0 }}>
        <Stack
          direction="row"
          sx={{ alignItems: 'center', gap: 0.25, minHeight: 21, color: 'text.secondary' }}
        >
          <Typography variant="body2">{label}</Typography>
          <IconButton
            size="small"
            aria-label={detail}
            aria-expanded={expanded}
            aria-controls={expanded ? id : undefined}
            onClick={() => setExpanded(!expanded)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setExpanded(false);
            }}
            sx={{ my: '-4px', color: expanded ? 'primary.main' : 'inherit' }}
          >
            <InfoOutlinedIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Stack>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 0.7,
            minHeight: 39,
            color: summary.tone ? `${summary.tone}.main` : 'text.primary',
            fontVariantNumeric: 'tabular-nums',
            fontWeight: 700,
            lineHeight: 1.3,
            fontSize: parts ? 'var(--quota-number)' : 'clamp(15px, 3cqw, 18px)',
          }}
        >
          {parts
            ? parts.slice(0, 2).map(({ value, unit }) => (
                <span key={unit}>
                  {value}
                  <Box component="span" sx={{ fontSize: '0.52em', fontWeight: 600, ml: 0.25 }}>
                    {unit}
                  </Box>
                </span>
              ))
            : summary.text}
        </Box>
        {!separateNote && summary.note && (
          <Typography variant="caption" color="text.secondary">
            {summary.note}
          </Typography>
        )}
      </Stack>
      {expanded && (
        <Stack
          id={id}
          role="region"
          aria-label={detail}
          direction="row"
          sx={{
            gridColumn: '1 / -1',
            mt: 1.5,
            px: 1.5,
            py: 1.25,
            borderRadius: '9px',
            bgcolor: 'background.default',
            color: 'text.secondary',
            typography: 'caption',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: '4px 12px',
          }}
        >
          <Box component="strong" sx={{ color: 'text.primary' }}>
            {detail}
          </Box>
          {parts && parts.length > 2 && (
            <span>
              {label} · {summary.text}
            </span>
          )}
          {summary.earlySeconds !== undefined && (
            <span>{t('feature.early', { duration: duration(summary.earlySeconds) })}</span>
          )}
          <span>
            {t('trends.forecast.basis', {
              count: forecast.sampleCount,
              duration: duration(forecast.observedSpanSeconds),
              percent: Math.round(Math.max(0, Math.min(100, forecast.consumedPercent))),
            })}
          </span>
        </Stack>
      )}
    </>
  );
}

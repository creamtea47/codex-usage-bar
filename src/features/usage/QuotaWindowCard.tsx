import { Box, LinearProgress, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';

import {
  formatCountdownDuration,
  formatDuration,
  formatResetDateTime,
  resetCountdownSeconds,
} from '@/shared/format';
import { resolveSupportedLanguage } from '@/shared/i18n/i18n';
import { hasValidPaceWindow } from './quotaWindowPresentation';
import type { QuotaWindow } from '@/contracts/usage';

interface QuotaWindowCardProps {
  quotaWindow: QuotaWindow;
  now: number;
  refreshedAt?: string | null;
  compact?: boolean;
}

function paceMarkerPercent(quotaWindow: QuotaWindow, now: number): number | null {
  if (!hasValidPaceWindow(quotaWindow, now)) return null;
  const start = Date.parse(quotaWindow.startAt);
  const reset = Date.parse(quotaWindow.resetAt);
  return (100 * (reset - now)) / (reset - start);
}

function resetLabel(quotaWindow: QuotaWindow, now: number): string | null {
  if (!quotaWindow.resetAt) return null;
  const reset = new Date(quotaWindow.resetAt);
  if (!Number.isFinite(reset.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const time = `${pad(reset.getHours())}:${pad(reset.getMinutes())}`;
  const date = `${reset.getFullYear()}/${pad(reset.getMonth() + 1)}/${pad(reset.getDate())}`;
  if (quotaWindow.fallbackLabel === 'weekly') return date;
  return reset.toDateString() === new Date(now).toDateString() ? time : `${date} ${time}`;
}

/** Visible labels stay short. The focusable reset label carries exact timing and usage details. */
export function QuotaWindowCard({
  quotaWindow,
  now,
  refreshedAt = null,
  compact = false,
}: QuotaWindowCardProps) {
  const { t, i18n } = useTranslation();
  const language = resolveSupportedLanguage(i18n.resolvedLanguage ?? i18n.language);
  const marker = paceMarkerPercent(quotaWindow, now);
  const suggestedRemaining = marker === null ? null : Math.round(marker);
  const remainingSeconds = resetCountdownSeconds(
    quotaWindow.resetAt,
    quotaWindow.resetAfterSeconds,
    refreshedAt,
    now,
  );
  const label =
    quotaWindow.label ??
    (quotaWindow.fallbackLabel === 'fiveHour'
      ? t('quota.fallbackLabel.fiveHour')
      : quotaWindow.fallbackLabel === 'weekly'
        ? t('quota.fallbackLabel.weekly')
        : t('quota.fallbackLabel.window', {
            duration: formatDuration(quotaWindow.windowSeconds, language),
          }));
  const remaining = quotaWindow.remainingPercent;
  const color = remaining > 45 ? 'success' : remaining > 20 ? 'warning' : 'error';
  const used = t('quota.used', { percent: quotaWindow.usedPercent });
  const reset = resetLabel(quotaWindow, now);
  const duration =
    remainingSeconds !== null && remainingSeconds > 0
      ? t('quota.remainingDuration', { duration: formatCountdownDuration(remainingSeconds, language) })
      : null;
  const details = [
    used,
    reset && t('quota.resetAt', { date: formatResetDateTime(quotaWindow.resetAt, language) }),
    duration,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Stack
      component="article"
      aria-label={t('quota.cardAria', { label, percent: remaining })}
      sx={{
        flex: '1 0 auto',
        justifyContent: 'center',
        py: compact ? 0.75 : 1.75,
        minHeight: compact ? 82 : 126,
        gap: compact ? 0.75 : 1.5,
        borderTop: 1,
        borderColor: 'divider',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography component="h2" noWrap title={label} sx={{ fontWeight: 720, fontSize: compact ? 15 : 18 }}>
          {label}
        </Typography>
        <Typography
          component="strong"
          color={color === 'success' ? 'text.primary' : `${color}.main`}
          sx={{ fontSize: compact ? 24 : 32, fontWeight: 750, lineHeight: 1.15, letterSpacing: '-0.03em' }}
        >
          {remaining}%
        </Typography>
      </Stack>
      <Box sx={{ position: 'relative' }}>
        <LinearProgress
          aria-label={t('quota.remainingAria', { percent: remaining })}
          color={color}
          variant="determinate"
          value={remaining}
          sx={{
            height: compact ? 9 : 14,
            borderRadius: 999,
            bgcolor: 'action.hover',
            '& .MuiLinearProgress-bar': {
              borderRadius: 999,
              ...(color === 'success' && {
                bgcolor: (theme) => (theme.palette.mode === 'dark' ? '#40cd8b' : '#1cb874'),
              }),
            },
          }}
        />
        {marker !== null && (
          <Box
            aria-hidden
            sx={{
              position: 'absolute',
              left: `${marker}%`,
              top: -3,
              width: 3,
              height: compact ? 15 : 20,
              borderRadius: 1,
              bgcolor: 'text.primary',
              transform: 'translateX(-50%)',
            }}
          />
        )}
      </Box>
      <Stack
        direction="row"
        spacing={1}
        sx={{
          justifyContent: 'space-between',
          alignItems: 'center',
          color: 'text.secondary',
          ...(compact && { '& .MuiTypography-body2': { fontSize: 12 } }),
        }}
      >
        {suggestedRemaining !== null ? (
          <Tooltip title={t('quota.paceTooltip')} placement="top" describeChild>
            <Typography
              tabIndex={0}
              variant="body2"
              noWrap
              aria-label={t('quota.paceAria', { percent: suggestedRemaining })}
              sx={{ cursor: 'help', flexShrink: 0 }}
            >
              {t('feature.compact.recommended', { percent: suggestedRemaining })}
            </Typography>
          </Tooltip>
        ) : (
          <Typography variant="body2" noWrap>
            {used}
          </Typography>
        )}
        {duration && reset && (
          <Typography variant="caption" noWrap sx={{ '@media (max-width: 410px)': { display: 'none' } }}>
            {duration}
          </Typography>
        )}
        <Tooltip title={details} placement="top" describeChild>
          <Typography variant="body2" tabIndex={0} noWrap sx={{ cursor: 'help', flexShrink: 0 }}>
            {remainingSeconds === 0
              ? t('quota.resetting')
              : reset
                ? t('feature.compact.reset', { time: reset })
                : (duration ?? t('common.unavailable'))}
          </Typography>
        </Tooltip>
      </Stack>
    </Stack>
  );
}

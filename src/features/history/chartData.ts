import type { ParseKeys, TFunction } from 'i18next';
import { formatDateTime, formatDuration } from '@/shared/format';
import type { ForecastStatus, QuotaFallbackLabel } from '@/contracts/usage';
import type { UsageHistoryPoint } from '@/contracts/history';

export type TrendsTranslationKey = Extract<ParseKeys, `trends.${string}`>;

interface ChartPoint {
  timestamp: number;
  remainingPercent: number | null;
  suggestedRemainingPercent?: number | null;
}

interface PreparedChartData {
  points: ChartPoint[];
  resetMarkers: number[];
  domain: [number, number];
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

export function safeConsumptionPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, value);
}

export function languageForFormatting(language?: string): 'zh-CN' | 'en' {
  return language && /^zh(?:-|$)/i.test(language) ? 'zh-CN' : 'en';
}

export function validHistoryPoints(points: UsageHistoryPoint[]) {
  return points
    .map((point) => ({
      timestamp: Date.parse(point.sampledAt),
      remainingPercent: clampPercent(point.remainingPercent),
      suggestedRemainingPercent: point.suggestedRemainingPercent ?? null,
      breakBefore: point.breakBefore,
    }))
    .filter((point) => Number.isFinite(point.timestamp))
    .sort((left, right) => left.timestamp - right.timestamp);
}

/** Inserts a null between reset cycles so Recharts cannot connect both sides. */
export function prepareChartData(points: UsageHistoryPoint[]): PreparedChartData {
  const valid = validHistoryPoints(points);
  const chartPoints: ChartPoint[] = [];
  const resetMarkers: number[] = [];

  valid.forEach((point, index) => {
    const previous = valid[index - 1];
    if (index > 0 && point.breakBefore && previous) {
      const midpoint =
        point.timestamp > previous.timestamp
          ? previous.timestamp + (point.timestamp - previous.timestamp) / 2
          : point.timestamp - 1;
      chartPoints.push({ timestamp: midpoint, remainingPercent: null });
      resetMarkers.push(point.timestamp);
    }
    chartPoints.push(point);
  });

  const timestamps = valid.map((point) => point.timestamp);
  const minimum = timestamps[0] ?? Date.now() - 30 * 60 * 1_000;
  const maximum = timestamps[timestamps.length - 1] ?? Date.now() + 30 * 60 * 1_000;
  const padding = minimum === maximum ? 30 * 60 * 1_000 : 0;
  return {
    points: chartPoints,
    resetMarkers,
    domain: [minimum - padding, maximum + padding],
  };
}

/** Base the scale on recorded time, even for a short custom or partially covered range. */
export function historyTimeAxis([start, end]: [number, number], language: 'zh-CN' | 'en') {
  const span = end - start;
  const day = 86_400_000;
  const showTime = span <= day;
  const formatter = new Intl.DateTimeFormat(
    language,
    showTime
      ? { hour: '2-digit', minute: '2-digit', hour12: false }
      : {
          month: '2-digit',
          day: '2-digit',
          ...(new Date(start).getFullYear() !== new Date(end).getFullYear() && { year: '2-digit' }),
        },
  );
  const tickFormatter = (timestamp: number) =>
    Number.isFinite(timestamp) ? formatter.format(timestamp) : '';
  if (showTime) return { tickFormatter };

  // Recharts may otherwise place multiple sub-day ticks with exactly the same day label.
  const intervals = Math.min(7, Math.round(span / day));
  const ticks = new Map<string, number>();
  for (let i = 0; i <= intervals; i++) {
    const timestamp = Math.round(start + (span * i) / intervals);
    ticks.set(tickFormatter(timestamp), timestamp);
  }
  return { ticks: [...ticks.values()], tickFormatter };
}

export function fallbackWindowLabel(
  fallbackLabel: QuotaFallbackLabel,
  windowSeconds: number,
  language: 'zh-CN' | 'en',
  translate: TFunction,
): string {
  if (fallbackLabel === 'fiveHour') return translate('quota.fallbackLabel.fiveHour');
  if (fallbackLabel === 'weekly') return translate('quota.fallbackLabel.weekly');
  return translate('quota.fallbackLabel.window', {
    duration: formatDuration(windowSeconds, language),
  });
}

export function forecastMessage(
  status: ForecastStatus,
  exhaustsAt: string | null,
  language: 'zh-CN' | 'en',
  translate: TFunction,
): string {
  if (status === 'collecting') return translate('trends.forecast.collecting');
  if (status === 'stable') return translate('trends.forecast.stable');
  if (status === 'lastsUntilReset') return translate('trends.forecast.lastsUntilReset');
  if (exhaustsAt) {
    return translate('trends.forecast.exhaustsAt', {
      date: formatDateTime(exhaustsAt, language),
    });
  }
  return translate('trends.forecast.exhaustsBeforeReset');
}

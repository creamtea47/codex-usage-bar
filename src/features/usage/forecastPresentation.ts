import { useEffect, useState } from 'react';
import i18n, { resolveSupportedLanguage } from '@/shared/i18n/i18n';
import { formatDateTime } from '@/shared/format';
import type { QuotaForecast } from '@/contracts/usage';

/** 预测仅精确到分钟，不能用秒级倒计时暗示超过采样的精度。 */
export function durationParts(seconds: number, language: string) {
  const total = Math.max(0, Math.floor(seconds / 60));
  const d = Math.floor(total / 1440);
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  const zh = resolveSupportedLanguage(language) === 'zh-CN';
  return [
    { value: d, unit: zh ? '天' : 'd' },
    { value: h, unit: zh ? '小时' : 'h' },
    { value: m, unit: zh ? '分' : 'm' },
  ].filter(({ value }, index) => value > 0 || (index === 2 && total === 0));
}

export function minuteDuration(seconds: number, language: string): string {
  return durationParts(seconds, language)
    .map(({ value, unit }) => value + unit)
    .join(resolveSupportedLanguage(language) === 'zh-CN' ? '' : ' ');
}

export function forecastText(
  forecast: QuotaForecast | null,
  resetAt: string | null,
  now: number,
  language: string,
): string {
  const lng = resolveSupportedLanguage(language);
  if (!forecast || forecast.status === 'collecting') return i18n.t('feature.collecting', { lng });
  if (forecast.status === 'stable') return i18n.t('feature.stable', { lng });
  if (forecast.status === 'lastsUntilReset') return i18n.t('feature.lasts', { lng });
  const empty = Date.parse(forecast.exhaustsAt ?? ''),
    reset = Date.parse(resetAt ?? '');
  if (!Number.isFinite(empty) || !Number.isFinite(reset)) return i18n.t('feature.collecting', { lng });
  return i18n.t(empty < now ? 'feature.predictionPast' : 'feature.prediction', {
    lng,
    date: formatDateTime(forecast.exhaustsAt, lng),
    remaining:
      empty - now < 60_000
        ? i18n.t('duration.lessThanMinute', { lng })
        : minuteDuration((empty - now) / 1000, lng),
    early: minuteDuration((reset - empty) / 1000, lng),
  });
}

export function useForecastClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const sync = () => setNow(Date.now());
    const timer = window.setInterval(sync, 60_000);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);
  return now;
}

/** Calendar dates in the user's timezone, including short and long DST days. */
function exhaustionDate(timestamp: number, now: number, lng: 'en' | 'zh-CN') {
  const date = new Date(timestamp);
  const today = new Date(now);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const clock = new Intl.DateTimeFormat(lng, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
  if (date.toDateString() === today.toDateString()) {
    return i18n.t('trends.forecast.today', { lng, clock });
  }
  if (date.toDateString() === tomorrow.toDateString()) {
    return i18n.t('trends.forecast.tomorrow', { lng, clock });
  }
  return formatDateTime(date.toISOString(), lng);
}

export interface ForecastSummary {
  text: string;
  note?: string;
  remainingSeconds?: number;
  earlySeconds?: number;
  tone?: 'primary' | 'warning';
}

export function summarizeForecast(
  forecast: QuotaForecast | null,
  resetAt: string | null,
  now: number,
  language: string,
  remaining: number | null,
): ForecastSummary {
  const lng = resolveSupportedLanguage(language);
  const reset = Date.parse(resetAt ?? '');
  const waiting = { text: i18n.t('trends.forecast.waiting', { lng }) };
  if (reset <= now) return waiting;
  if (remaining === 0) return { text: i18n.t('trends.forecast.empty', { lng }), tone: 'warning' };
  if (!forecast || forecast.status === 'collecting') return { text: i18n.t('feature.collecting', { lng }) };
  if (forecast.status === 'stable') return { text: i18n.t('trends.forecast.stable', { lng }) };
  if (forecast.status === 'lastsUntilReset') {
    return { text: i18n.t('trends.forecast.untilReset', { lng }), tone: 'primary' };
  }
  const empty = Date.parse(forecast.exhaustsAt ?? '');
  if (empty <= now) return waiting;
  if (!Number.isFinite(empty) || !Number.isFinite(reset) || empty >= reset) {
    return { text: i18n.t('feature.collecting', { lng }) };
  }
  const remainingSeconds = (empty - now) / 1000;
  const date = exhaustionDate(empty, now, lng);
  return {
    text:
      remainingSeconds < 60
        ? i18n.t('duration.lessThanMinute', { lng })
        : minuteDuration(remainingSeconds, lng),
    note: i18n.t('trends.forecast.exhaustsAt', { lng, date }),
    remainingSeconds,
    earlySeconds: (reset - empty) / 1000,
    tone: 'warning',
  };
}

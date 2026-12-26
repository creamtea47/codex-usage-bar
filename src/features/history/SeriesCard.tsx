import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import MouseRoundedIcon from '@mui/icons-material/MouseRounded';
import SettingsEthernetRoundedIcon from '@mui/icons-material/SettingsEthernetRounded';
import { Alert, Box, Card, IconButton, Stack, Typography, useTheme } from '@mui/material';
import { useEffectEvent, useLayoutEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ReferenceDot,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  usePlotArea,
  useXAxisInverseDataSnapScale,
} from 'recharts';

import type { CycleSummary, UsageHistoryRequest, UsageHistorySeries } from '@/contracts/history';
import { forecastText, useForecastClock } from '@/features/usage/forecastPresentation';
import { formatDateTime } from '@/shared/format';
import { CycleList, RangeSummaryView } from './HistoryDetails';
import { SeriesSummary } from './SeriesSummary';

import {
  prepareChartData,
  validHistoryPoints,
  historyTimeAxis,
  fallbackWindowLabel,
  forecastMessage,
} from './chartData';
import { useRangeSelection } from './useRangeSelection';

interface SeriesCardProps {
  accountId: string | null;
  request: UsageHistoryRequest;
  series: UsageHistorySeries;
  sampleCount: number;
  language: 'zh-CN' | 'en';
}

/** 捕获绘图区点击，避免曲线填充层拦住选择，也不依赖异步悬浮状态。 */
function RangeClickLayer({ onSelect }: { onSelect: (timestamp: number) => void }) {
  const handleSelect = useEffectEvent(onSelect);
  const plot = usePlotArea();
  const inverse = useXAxisInverseDataSnapScale();
  const marker = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const svg = marker.current?.ownerSVGElement;
    if (!plot || !inverse || !svg) return;
    const select = (event: MouseEvent) => {
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const local = point.matrixTransform(matrix.inverse());
      if (
        local.x < plot.x ||
        local.x > plot.x + plot.width ||
        local.y < plot.y ||
        local.y > plot.y + plot.height
      )
        return;
      handleSelect(Number(inverse(local.x)));
    };
    svg.addEventListener('click', select, true);
    return () => svg.removeEventListener('click', select, true);
  }, [plot, inverse]);
  return <g ref={marker} aria-hidden="true" />;
}

export function SeriesCard({ accountId, request, series, sampleCount, language }: SeriesCardProps) {
  const { t } = useTranslation();
  const forecastNow = useForecastClock();
  const { selection, setSelection, cursor, setCursor, rangeSummary, rangeError, start, end, selectPoint } =
    useRangeSelection(series, accountId);
  const [currentCycle, setCurrentCycle] = useState<CycleSummary | undefined>();
  const theme = useTheme();
  const gradientId = `usage-trend-${useId().replace(/:/g, '')}`;
  const chart = useMemo(() => prepareChartData(series.points), [series.points]);
  const points = useMemo(() => validHistoryPoints(series.points), [series.points]);
  const axis = useMemo(() => historyTimeAxis(chart.domain, language), [chart.domain, language]);
  const activePoint = points[Math.min(cursor, points.length - 1)];
  const [hovering, setHovering] = useState(false);
  const [chartFocused, setChartFocused] = useState(false);
  const label = fallbackWindowLabel(series.fallbackLabel, series.windowSeconds, language, t);
  const resetAt = series.currentResetAt ?? currentCycle?.resetAt ?? null;
  const prediction =
    series.currentResetAt || currentCycle
      ? forecastText(series.forecast, resetAt, forecastNow, language)
      : forecastMessage(series.forecast.status, series.forecast.exhaustsAt, language, t);
  const latest = points.at(-1);
  const selectedPoints = points.filter((p) => selection.includes(p.timestamp));
  const span = chart.domain[1] - chart.domain[0];
  const closeEndpoints =
    selectedPoints.length === 2 && selectedPoints[1].timestamp - selectedPoints[0].timestamp < span * 0.09;
  const useResetLegend = chart.resetMarkers.some(
    (timestamp, index, markers) => index > 0 && timestamp - markers[index - 1] < span * 0.11,
  );
  const hasPace = points.some((point) => point.suggestedRemainingPercent != null);
  const paceColor = theme.palette.text.secondary;
  const primary = theme.palette.primary.main;

  return (
    <Box component="article" aria-label={t('trends.windowAria', { label })}>
      <Card
        variant="outlined"
        sx={{
          overflow: 'visible',
          borderRadius: '15px',
          p: 'clamp(12px, 2.6cqw, 20px)',
          pb: 1.75,
        }}
      >
        <SeriesSummary series={series} resetAt={resetAt} prediction={prediction} />
        <Stack
          direction="row"
          sx={{
            pt: 1.5,
            borderTop: 1,
            borderColor: 'divider',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '4px 18px',
            color: 'text.secondary',
            typography: 'caption',
          }}
        >
          <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
            <Box component="span" sx={{ width: 18, height: 3, borderRadius: 1, bgcolor: primary }} />
            {t('trends.chart.remaining')}
          </Stack>
          {hasPace && (
            <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
              <Box component="span" sx={{ width: 18, borderTop: '2px dashed', opacity: 0.75 }} />
              {t('feature.suggestedRemaining')}
            </Stack>
          )}
          {useResetLegend && (
            <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
              <Box component="span" sx={{ height: 14, borderLeft: '1px dashed' }} />
              {t('trends.chart.reset')}
            </Stack>
          )}
          {latest && (
            <Box component="span" sx={{ ml: 'auto' }}>
              {formatDateTime(new Date(points[0].timestamp).toISOString(), language)}
              {points.length > 1 &&
                ` – ${formatDateTime(new Date(latest.timestamp).toISOString(), language)}`}
            </Box>
          )}
        </Stack>
        {chart.points.length > 0 ? (
          <Box
            role="group"
            tabIndex={0}
            onFocus={(event) => setChartFocused(event.target === event.currentTarget)}
            onPointerEnter={() => setHovering(true)}
            onPointerLeave={() => setHovering(false)}
            onMouseDown={(event) => {
              if (event.button !== 0) return;
              event.preventDefault();
              event.currentTarget.focus({ preventScroll: true });
              setChartFocused(false);
            }}
            onBlur={() => setChartFocused(false)}
            onKeyDown={(event) => {
              setChartFocused(true);
              if (event.key === 'Escape') setSelection([]);
              if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                event.preventDefault();
                setCursor((i) =>
                  Math.max(0, Math.min(points.length - 1, i + (event.key === 'ArrowRight' ? 1 : -1))),
                );
              }
              if (event.key === 'Enter' && activePoint) {
                event.preventDefault();
                selectPoint(activePoint.timestamp);
              }
            }}
            aria-label={t('trends.chart.aria', { label })}
            aria-description={t('feature.rangeHint')}
            sx={{ width: '100%', height: 224, mt: 0.75 }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart.points} margin={{ top: 24, right: 20, bottom: 0, left: -7 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={theme.palette.primary.main} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={theme.palette.primary.main} stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={theme.palette.divider} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="timestamp"
                  type="number"
                  scale="time"
                  domain={chart.domain}
                  {...axis}
                  interval="preserveStartEnd"
                  tick={{ fill: theme.palette.text.secondary, fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: theme.palette.divider }}
                  minTickGap={18}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  unit="%"
                  width={48}
                  tick={{ fill: theme.palette.text.secondary, fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                {start !== null && end !== null && (
                  <ReferenceArea x1={start} x2={end} fill={theme.palette.primary.main} fillOpacity={0.08} />
                )}
                {chartFocused && activePoint && (
                  <ReferenceLine
                    x={activePoint.timestamp}
                    stroke={theme.palette.text.secondary}
                    strokeDasharray="3 3"
                  />
                )}
                {selectedPoints.map((point) => (
                  <ReferenceLine
                    key={point.timestamp}
                    segment={[
                      { x: point.timestamp, y: 0 },
                      { x: point.timestamp, y: point.remainingPercent },
                    ]}
                    stroke={primary}
                    strokeDasharray="4 3"
                  />
                ))}
                <Tooltip
                  active={hovering ? undefined : false}
                  content={
                    selection.length === 2 && !rangeError
                      ? () => (
                          <Box
                            sx={{
                              p: 1.5,
                              bgcolor: 'background.paper',
                              border: 1,
                              borderColor: 'divider',
                              borderRadius: 1,
                              maxWidth: 380,
                            }}
                          >
                            <RangeSummaryView summary={rangeSummary} />
                          </Box>
                        )
                      : undefined
                  }
                  isAnimationActive={false}
                  formatter={(value, name) => [
                    `${Math.round(Number(Array.isArray(value) ? value[0] : value))}%`,
                    name === 'suggestedRemainingPercent'
                      ? t('feature.suggestedRemaining')
                      : t('trends.chart.remaining'),
                  ]}
                  labelFormatter={(value) => formatDateTime(new Date(Number(value)).toISOString(), language)}
                  contentStyle={{
                    borderRadius: theme.shape.borderRadius,
                    borderColor: theme.palette.divider,
                    backgroundColor: theme.palette.background.paper,
                    color: theme.palette.text.primary,
                  }}
                />
                {chart.resetMarkers.map((timestamp) => (
                  <ReferenceLine
                    key={timestamp}
                    x={timestamp}
                    stroke={paceColor}
                    strokeDasharray="4 4"
                    label={
                      !useResetLegend && {
                        value: t('trends.chart.reset'),
                        position: 'top',
                        fill: theme.palette.text.secondary,
                        fontSize: 11,
                      }
                    }
                  />
                ))}
                <Area
                  type="monotone"
                  dataKey="remainingPercent"
                  connectNulls={false}
                  stroke={theme.palette.primary.main}
                  strokeWidth={2.5}
                  fill={`url(#${gradientId})`}
                  activeDot={{ r: 4 }}
                  dot={points.length <= 12}
                  isAnimationActive={false}
                />
                <Area
                  type="linear"
                  dataKey="suggestedRemainingPercent"
                  connectNulls={false}
                  stroke={paceColor}
                  strokeOpacity={0.75}
                  strokeDasharray="5 5"
                  fill="none"
                  dot={false}
                  activeDot={false}
                  isAnimationActive={false}
                />
                {latest && (
                  <ReferenceDot
                    x={latest.timestamp}
                    y={latest.remainingPercent}
                    r={4.5}
                    fill={primary}
                    stroke={theme.palette.background.paper}
                    strokeWidth={1.5}
                  />
                )}
                {selectedPoints.map((point, index) => (
                  <ReferenceDot
                    key={point.timestamp}
                    x={point.timestamp}
                    y={point.remainingPercent}
                    r={4.5}
                    fill={theme.palette.background.paper}
                    stroke={primary}
                    strokeWidth={2.5}
                    label={{
                      value: `${point.remainingPercent}%`,
                      position: index === 1 && closeEndpoints ? 'bottom' : 'top',
                      fontSize: 12,
                      fontWeight: 700,
                      fill: primary,
                    }}
                  />
                ))}
                <RangeClickLayer
                  onSelect={(timestamp) => {
                    setChartFocused(false);
                    selectPoint(timestamp);
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </Box>
        ) : (
          <Alert severity="info" sx={{ mt: 1.5 }}>
            {t('trends.chart.noData')}
          </Alert>
        )}

        {chartFocused && activePoint && (
          <Typography component="p" color="primary" variant="body2" aria-live="polite">
            {formatDateTime(new Date(activePoint.timestamp).toISOString(), language)} ·{' '}
            {t('trends.current.value', { percent: activePoint.remainingPercent })}
          </Typography>
        )}
        <Stack
          direction="row"
          sx={{
            mt: 1.25,
            py: 1,
            px: 1.5,
            minHeight: 44,
            alignItems: 'center',
            gap: 1,
            borderRadius: 1,
            bgcolor: selection.length ? 'action.selected' : 'background.default',
            color: selection.length ? 'text.primary' : 'text.secondary',
          }}
        >
          {selection.length ? (
            <SettingsEthernetRoundedIcon color="primary" fontSize="small" />
          ) : (
            <MouseRoundedIcon sx={{ fontSize: 17 }} />
          )}
          {selection.length === 2 ? (
            rangeError ? (
              <Alert severity="error">{t('trends.loadError')}</Alert>
            ) : (
              <RangeSummaryView summary={rangeSummary} />
            )
          ) : (
            <Typography variant="caption" aria-live="polite">
              {selection.length === 1
                ? `${formatDateTime(new Date(selection[0]).toISOString(), language)} · ${t('trends.selectEnd')}`
                : t('feature.rangeHint')}
            </Typography>
          )}
          {!!selection.length && (
            <IconButton
              size="small"
              color="primary"
              aria-label={t('feature.clear')}
              onClick={() => setSelection([])}
              sx={{ ml: 'auto' }}
            >
              <CloseRoundedIcon fontSize="small" />
            </IconButton>
          )}
        </Stack>
      </Card>
      <CycleList
        accountId={accountId}
        now={forecastNow}
        windowId={series.windowId}
        request={request}
        sampleCount={sampleCount}
        lastSampleAt={series.points.at(-1)?.sampledAt}
        onCurrentCycle={setCurrentCycle}
      />
    </Box>
  );
}

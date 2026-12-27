import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { UsageHistorySeries } from '@/contracts/history';
import i18n from '@/shared/i18n/i18n';
import { SeriesSummary } from './SeriesSummary';

afterEach(cleanup);

it('shows time left across local midnight and keeps forecast evidence in the disclosure', async () => {
  await i18n.changeLanguage('zh-CN');
  const now = new Date(2030, 11, 31, 21, 24).getTime();
  const resetAt = new Date(2031, 0, 7, 8, 3).toISOString();
  const series: UsageHistorySeries = {
    windowId: 'weekly',
    windowSeconds: 604800,
    fallbackLabel: 'weekly',
    currentRemainingPercent: 17,
    todayConsumedPercent: 102,
    points: [],
    forecast: {
      status: 'exhaustsBeforeReset',
      exhaustsAt: new Date(2031, 0, 1, 0, 15).toISOString(),
      sampleCount: 83,
      consumedPercent: 35,
      observedSpanSeconds: 21180,
    },
  };
  const view = render(<SeriesSummary series={series} resetAt={resetAt} now={now} />);
  expect(view.container.textContent).toContain('预计还能用2小时51分');
  expect(view.container.textContent).toContain('102%');
  expect(screen.getByText('预计明天 00:15 耗尽')).toBeTruthy();
  expect(screen.queryByText(/83 个样本/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '预测依据' }));
  const basis = screen.getByRole('region', { name: '预测依据' });
  expect(basis.textContent).toContain('比重置提前 6天7小时48分');
  expect(basis.textContent).toContain('83 个样本');
  expect(basis.textContent).toContain('消耗 35%');
});

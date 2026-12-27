import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CycleList } from './HistoryDetails';
import i18n from '@/shared/i18n/i18n';
import type { CycleSummary } from '@/contracts/history';

const analytics = vi.hoisted(() => vi.fn());
vi.mock('./historyApi', () => ({ historyApi: { analytics } }));

afterEach(cleanup);
beforeEach(async () => {
  analytics.mockReset();
  await i18n.changeLanguage('en');
});
it('expands retained samples in pages and does not invent past exhaustion', async () => {
  const cycle: CycleSummary = {
    cycleId: 'cycle-one',
    startAt: '2030-01-01T00:00:00Z',
    endAt: '2030-01-02T00:00:00Z',
    resetAt: '2030-01-03T00:00:00Z',
    firstRemainingPercent: 90,
    lastRemainingPercent: 60,
    consumedPercent: 30,
    durationSeconds: 86400,
    sampleCount: 51,
    partial: true,
    outsideChartRange: true,
    current: false,
    firstExhaustedAt: null,
    bucketSeconds: 900,
    forecast: null,
  };
  analytics.mockImplementation(async (r) =>
    r.kind === 'cycles'
      ? [cycle]
      : {
          total: 51,
          offset: r.offset,
          bucketSeconds: 900,
          points: [
            {
              sampledAt: r.offset ? cycle.endAt : cycle.startAt,
              remainingPercent: r.offset ? 60 : 90,
              breakBefore: !r.offset,
            },
          ],
        },
  );
  render(
    <CycleList
      accountId="account-a"
      sampleCount={51}
      now={Date.parse(cycle.endAt)}
      windowId="weekly"
      request={{ kind: 'preset', preset: 'all' }}
    />,
  );
  await screen.findByText('Empty quota was not observed');
  expect(screen.getByText('51 samples in this range')).toBeTruthy();
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('40');
  fireEvent.click(screen.getByRole('button', { name: /40%/ }));
  expect(screen.getByText(/90% → 60%/)).toBeTruthy();
  expect(screen.getByText(/30 percentage points/)).toBeTruthy();
  expect(screen.getByText('Partial recording')).toBeTruthy();
  expect(screen.getByText('Includes data outside chart range')).toBeTruthy();
  await screen.findByRole('table', { name: 'Sample details' });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() =>
    expect(analytics).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'samples', cycleId: 'cycle-one', offset: 50 }),
      'account-a',
    ),
  );
});

it('distinguishes estimates from observed exhaustion and expands the selected cycle only', async () => {
  await i18n.changeLanguage('zh-CN');
  const now = Date.parse('2030-01-01T00:00:00Z');
  const current: CycleSummary = {
    cycleId: 'current',
    startAt: '2029-12-31T23:00:00Z',
    endAt: '2030-01-01T00:00:00Z',
    current: true,
    firstExhaustedAt: null,
    resetAt: '2030-01-01T04:00:00Z',
    firstRemainingPercent: 100,
    lastRemainingPercent: 17,
    consumedPercent: 83,
    durationSeconds: 3600,
    sampleCount: 12,
    partial: false,
    outsideChartRange: false,
    bucketSeconds: 0,
    forecast: {
      status: 'exhaustsBeforeReset',
      exhaustsAt: '2030-01-01T02:51:00Z',
      observedSpanSeconds: 1800,
      consumedPercent: 5,
      sampleCount: 6,
    },
  };
  const past: CycleSummary = {
    ...current,
    cycleId: 'previous',
    startAt: '2029-12-31T18:00:00Z',
    endAt: '2029-12-31T22:55:00Z',
    resetAt: current.startAt,
    current: false,
    forecast: null,
    firstExhaustedAt: '2029-12-31T22:10:00Z',
    lastRemainingPercent: 0,
    consumedPercent: 100,
  };
  analytics.mockResolvedValueOnce([current, past]).mockResolvedValue({
    total: 1,
    offset: 0,
    bucketSeconds: 0,
    points: [{ sampledAt: current.startAt, remainingPercent: 100, breakBefore: false }],
  });
  render(
    <CycleList
      accountId="demo"
      request={{ kind: 'preset', preset: '24h' }}
      windowId="fiveHours"
      sampleCount={24}
      now={now}
    />,
  );
  const prediction = await screen.findByRole('button', { name: /预计/ });
  expect(screen.queryByText(/比重置提前/)).toBeNull();
  fireEvent.click(prediction);
  await screen.findByRole('table');
  expect(screen.getByText(/约 2小时51分后，比重置提前 1小时9分/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /实测/ }));
  await screen.findByRole('table');
  expect(screen.getByText('比重置提前 50分')).toBeTruthy();
  expect(screen.queryByText(/约 2小时51分后/)).toBeNull();
  expect(analytics).toHaveBeenLastCalledWith(
    { kind: 'samples', windowId: 'fiveHours', cycleId: 'previous', offset: 0 },
    'demo',
  );
});

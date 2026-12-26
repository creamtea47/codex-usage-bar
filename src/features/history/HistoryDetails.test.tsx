import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CycleList } from './HistoryDetails';
import i18n from '@/shared/i18n/i18n';
import type { CycleSummary } from '@/contracts/history';

const analytics = vi.hoisted(() => vi.fn());
vi.mock('./historyApi', () => ({ historyApi: { analytics } }));

beforeEach(async () => {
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

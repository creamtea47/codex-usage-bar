import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QuotaWindowCard } from './QuotaWindowCard';
import { applyLanguagePreference } from '@/shared/i18n/i18n';
import type { QuotaWindow } from '@/contracts/usage';

const weeklyWindow: QuotaWindow = {
  id: 'weekly',
  label: '周限额',
  remainingPercent: 72,
  usedPercent: 28,
  windowSeconds: 604800,
  resetAt: '2030-01-08T00:00:00Z',
  resetAfterSeconds: 86_400,
  startAt: '2030-01-01T00:00:00Z',
  showPaceMarker: true,
  fallbackLabel: 'weekly',
  forecast: null,
};

describe('QuotaWindowCard', () => {
  beforeEach(async () => {
    await applyLanguagePreference('zh-CN');
  });

  afterEach(async () => {
    cleanup();
    vi.useRealTimers();
    await applyLanguagePreference('zh-CN');
  });

  it('shows a dynamic quota window and its suggested-remaining pace marker', async () => {
    render(
      <QuotaWindowCard
        quotaWindow={weeklyWindow}
        now={Date.parse('2030-01-04T00:00:00Z')}
        refreshedAt="2030-01-04T00:00:00Z"
      />,
    );
    expect(screen.getByText('周限额')).toBeTruthy();
    expect(screen.getByText('72%')).toBeTruthy();
    expect(screen.getByText('建议 ≥ 57%')).toBeTruthy();
    const marker = screen.getByLabelText('建议剩余不低于 57%');
    fireEvent.mouseOver(marker);
    expect(await screen.findByText('按当前窗口时间进度实时估算的平均消耗节奏，不代表官方阈值')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: '剩余 72%' }).getAttribute('aria-valuenow')).toBe('72');
  });

  it('does not show a pace marker or forecast inside short-window cards', () => {
    render(
      <QuotaWindowCard
        quotaWindow={{
          ...weeklyWindow,
          id: 'short',
          label: '短周期限额',
          showPaceMarker: false,
          forecast: {
            status: 'lastsUntilReset',
            exhaustsAt: null,
            sampleCount: 6,
            observedSpanSeconds: 3_600,
            consumedPercent: 4,
          },
        }}
        now={Date.now()}
      />,
    );
    expect(screen.queryByText(/建议 ≥/)).toBeNull();
    expect(screen.queryByText('预计可撑到重置')).toBeNull();
  });

  it('shows the suggested 40% reserve with two hours left in a five-hour window', () => {
    const quotaWindow = {
      ...weeklyWindow,
      windowSeconds: 18_000,
      startAt: '2030-01-01T00:00:00Z',
      resetAt: '2030-01-01T05:00:00Z',
      showPaceMarker: true,
    };
    render(<QuotaWindowCard quotaWindow={quotaWindow} now={Date.parse('2030-01-01T03:00:00Z')} />);
    expect(screen.getByText(/≥ 40%/)).toBeTruthy();
  });

  it('includes the calendar date only for a five-hour reset outside today, in local time', () => {
    const quotaWindow: QuotaWindow = {
      ...weeklyWindow,
      label: null,
      fallbackLabel: 'fiveHour',
      windowSeconds: 18_000,
      startAt: '2030-01-01T20:25:00',
      resetAt: '2030-01-02T01:25:00',
    };
    const view = render(
      <QuotaWindowCard quotaWindow={quotaWindow} now={Date.parse('2030-01-01T23:59:59')} />,
    );
    expect(screen.getByText('2030/01/02 01:25 重置')).toBeTruthy();
    view.rerender(<QuotaWindowCard quotaWindow={quotaWindow} now={Date.parse('2030-01-02T00:00:00')} />);
    expect(screen.getByText('01:25 重置')).toBeTruthy();
  });

  it('only shows targets for active windows and rounds halfway values up', () => {
    const window = { ...weeklyWindow, startAt: '2030-01-01T00:00:00', resetAt: '2030-01-01T10:00:00' };
    const card = (at: string) => <QuotaWindowCard quotaWindow={window} now={Date.parse(at)} />;
    const view = render(card('2029-12-31T23:59:59'));
    expect(screen.queryByText(/建议 ≥/)).toBeNull();
    view.rerender(card('2030-01-01T00:00:00'));
    expect(screen.getByText('建议 ≥ 100%')).toBeTruthy();
    view.rerender(card('2030-01-01T01:57:00'));
    expect(screen.getByText('建议 ≥ 81%')).toBeTruthy();
    view.rerender(card('2030-01-01T10:00:00'));
    expect(screen.queryByText(/建议 ≥/)).toBeNull();
    expect(screen.getByText('正在重置…')).toBeTruthy();
  });

  it('counts down from resetAt, clamps at zero, and shows the resetting state', () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-08T00:00:00Z');
    const resetAt = '2030-01-08T00:02:00Z';
    const quotaWindow = { ...weeklyWindow, resetAt };
    const { rerender } = render(
      <QuotaWindowCard quotaWindow={quotaWindow} now={Date.now()} refreshedAt="2030-01-08T00:00:00Z" />,
    );

    expect(screen.getByText('剩余 2分0秒')).toBeTruthy();
    vi.advanceTimersByTime(1_000);
    rerender(
      <QuotaWindowCard quotaWindow={quotaWindow} now={Date.now()} refreshedAt="2030-01-08T00:00:00Z" />,
    );
    expect(screen.getByText('剩余 1分59秒')).toBeTruthy();

    vi.advanceTimersByTime(119_000);
    rerender(
      <QuotaWindowCard quotaWindow={quotaWindow} now={Date.now()} refreshedAt="2030-01-08T00:00:00Z" />,
    );
    expect(screen.getByText('正在重置…')).toBeTruthy();
    expect(screen.queryByText(/剩余 -/)).toBeNull();
  });

  it('anchors the relative fallback to refreshedAt when resetAt is missing', () => {
    vi.useFakeTimers();
    vi.setSystemTime('2030-01-08T00:00:00Z');
    const quotaWindow = { ...weeklyWindow, resetAt: null, resetAfterSeconds: 3_600 };
    const { rerender } = render(
      <QuotaWindowCard quotaWindow={quotaWindow} now={Date.now()} refreshedAt="2030-01-08T00:00:00Z" />,
    );

    expect(screen.getByText('剩余 1小时0分0秒')).toBeTruthy();
    vi.advanceTimersByTime(1_000);
    rerender(
      <QuotaWindowCard quotaWindow={quotaWindow} now={Date.now()} refreshedAt="2030-01-08T00:00:00Z" />,
    );
    expect(screen.getByText('剩余 59分59秒')).toBeTruthy();
  });

  it('localizes fallback labels, reset copy, accessibility labels, and keeps the pace suggestion', async () => {
    await applyLanguagePreference('en');
    render(
      <QuotaWindowCard
        quotaWindow={{
          ...weeklyWindow,
          label: null,
          forecast: {
            status: 'lastsUntilReset',
            exhaustsAt: null,
            sampleCount: 6,
            observedSpanSeconds: 3_600,
            consumedPercent: 4,
          },
        }}
        now={Date.parse('2030-01-04T00:00:00Z')}
        refreshedAt="2030-01-04T00:00:00Z"
      />,
    );

    expect(screen.getByText('Weekly limit')).toBeTruthy();
    expect(screen.getByText('Target ≥ 57%')).toBeTruthy();
    expect(screen.queryByText('Likely lasts until reset')).toBeNull();
    const reset = screen.getByText(/^Resets 2030\/01\/0[78]$/);
    expect(reset.tabIndex).toBe(0);
    fireEvent.mouseOver(reset);
    expect((await screen.findByRole('tooltip')).textContent).toMatch(
      /28% used · Resets \d{2}\/\d{2} \d{2}:\d{2} \w{3}/,
    );
    expect(screen.getByRole('progressbar', { name: '72% remaining' })).toBeTruthy();
    expect(screen.getByRole('article', { name: 'Weekly limit, 72% remaining' })).toBeTruthy();
  });
});

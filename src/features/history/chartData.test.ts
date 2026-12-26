import { describe, expect, it } from 'vitest';

import { historyTimeAxis } from './chartData';

describe('history time axis', () => {
  it('shows times within short recordings regardless of the chosen range', () => {
    const start = new Date(2030, 0, 10, 8, 0).getTime();
    const end = new Date(2030, 0, 10, 12, 30).getTime();
    const axis = historyTimeAxis([start, end], 'zh-CN');
    expect(axis.tickFormatter(start)).toBe('08:00');
    expect(axis.tickFormatter(end)).toBe('12:30');
  });

  it('keeps both endpoints and uses distinct local dates for the seven-day view', () => {
    const start = new Date(2030, 0, 10, 14).getTime();
    const end = new Date(2030, 0, 17, 14).getTime();
    const { ticks, tickFormatter } = historyTimeAxis([start, end], 'en');
    expect(ticks?.at(0)).toBe(start);
    expect(ticks?.at(-1)).toBe(end);
    expect(new Set(ticks?.map(tickFormatter)).size).toBe(8);
  });

  it('includes the year when the first and last observation span different years', () => {
    const start = new Date(2029, 11, 31, 12).getTime();
    const end = new Date(2030, 11, 31, 12).getTime();
    const { tickFormatter } = historyTimeAxis([start, end], 'zh-CN');
    expect(tickFormatter(start)).not.toEqual(tickFormatter(end));
  });
});

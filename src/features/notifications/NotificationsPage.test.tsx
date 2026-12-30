import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyLanguagePreference } from '@/shared/i18n/i18n';
import { defaultSettings } from '@/features/settings/defaultSettings';
import NotificationsPage from './NotificationsPage';

function setup(options: Partial<typeof defaultSettings.notifications> = {}) {
  const onUpdate = vi.fn().mockResolvedValue(true);
  render(
    <NotificationsPage
      disabled={false}
      isSaving={false}
      isSendingTestNotification={false}
      notifications={{ ...defaultSettings.notifications, ...options }}
      onUpdate={onUpdate}
      onSetEnabled={vi.fn()}
      onSendTest={vi.fn()}
    />,
  );
  return onUpdate;
}

describe('Notification preferences', () => {
  beforeEach(async () => {
    await applyLanguagePreference('zh-CN');
  });

  it('defaults to 3 days ahead and daily, independent from arrivals and notification permission', () => {
    const save = setup();
    expect((screen.getByRole('switch', { name: '启用系统通知' }) as HTMLInputElement).checked).toBe(false);
    const expiry = screen.getByRole('switch', { name: '重置卡到期提醒' });
    expect((expiry as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('spinbutton', { name: '提前天数' }) as HTMLInputElement).value).toBe('3');
    const repeat = screen.getByRole('combobox', { name: '重复频率' }) as HTMLSelectElement;
    expect(repeat.value).toBe('24');
    for (const hours of [0, 1, 8, 23, 48, 720]) {
      fireEvent.change(repeat, { target: { value: String(hours) } });
      expect(save).toHaveBeenLastCalledWith({ resetCreditExpiryRepeatHours: hours });
    }
    fireEvent.click(expiry);
    expect(save).toHaveBeenLastCalledWith({ resetCreditExpiryEnabled: false });
  });

  it('ignores empty and unchanged input, bounds lead time and rolls back failed saves', async () => {
    const save = setup().mockResolvedValue(false);
    const days = screen.getByRole('spinbutton', { name: '提前天数' }) as HTMLInputElement;
    for (const value of ['', '3']) {
      fireEvent.change(days, { target: { value } });
      fireEvent.blur(days);
      expect(days.value).toBe('3');
    }
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(days, { target: { value: '31' } });
    fireEvent.blur(days);
    expect(save).toHaveBeenCalledWith({ resetCreditExpiryDays: 30 });
    await waitFor(() => expect(days.value).toBe('3'));
    fireEvent.click(screen.getByRole('button', { name: '减少提前天数' }));
    expect(save).toHaveBeenLastCalledWith({ resetCreditExpiryDays: 2 });
    await waitFor(() => expect(days.value).toBe('3'));
    fireEvent.click(screen.getByRole('button', { name: '额度与到账提醒' }));
    const low = screen.getByRole('spinbutton', { name: '低额度阈值 (%)' }) as HTMLInputElement;
    fireEvent.change(low, { target: { value: '' } });
    fireEvent.blur(low);
    expect(low.value).toBe('20');
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('keeps the test action by the heading and the scope on the master switch', () => {
    setup({ enabled: true, resetCreditExpiryEnabled: false, quietHoursEnabled: false });
    const header = screen.getByRole('heading', { name: '通知', level: 1 }).parentElement;
    expect(header?.contains(screen.getByRole('button', { name: '发送测试通知' }))).toBe(true);
    expect(screen.getByRole('heading', { name: '提醒内容', level: 2 })).toBeTruthy();
    expect(
      screen.getByRole('switch', {
        name: '启用系统通知',
        description: '适用于所有已开启监测的账号。',
      }),
    ).toBeTruthy();
    expect(screen.queryByRole('spinbutton', { name: '提前天数' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: '重复频率' })).toBeNull();
    expect(screen.queryByLabelText('开始时间')).toBeNull();
  });

  it('allows keyboard edits and cancellation, and only exposes quota controls on demand', async () => {
    const save = setup({ lowQuotaThresholdPercent: 100, paceDeficitThresholdPercent: 0 });
    const group = screen.getByRole('button', { name: '额度与到账提醒', expanded: false });
    expect(screen.queryByRole('spinbutton', { name: '低额度阈值 (%)' })).toBeNull();
    fireEvent.click(group);
    expect(group.getAttribute('aria-expanded')).toBe('true');
    const threshold = screen.getByRole('spinbutton', { name: '低额度阈值 (%)' }) as HTMLInputElement;
    const increase = screen.getByRole('button', { name: '提高低额度阈值 (%)' }) as HTMLButtonElement;
    expect(increase.disabled).toBe(true);
    const decrease = screen.getByRole('button', { name: '降低落后建议进度（百分点）' }) as HTMLButtonElement;
    expect(decrease.disabled).toBe(true);
    threshold.focus();
    fireEvent.change(threshold, { target: { value: '37' } });
    fireEvent.keyDown(threshold, { key: 'Escape' });
    expect(threshold.value).toBe('100');
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(threshold, { target: { value: '45' } });
    fireEvent.keyDown(threshold, { key: 'Enter' });
    expect(save).toHaveBeenCalledExactlyOnceWith({ lowQuotaThresholdPercent: 45 });
    await waitFor(() => expect(threshold.disabled).toBe(false));
    fireEvent.click(group);
    await waitFor(() => expect(screen.queryByRole('spinbutton', { name: '低额度阈值 (%)' })).toBeNull());
  });

  it('labels a one-day lead time correctly in English and blocks a decrement below one', async () => {
    await applyLanguagePreference('en');
    setup({ resetCreditExpiryDays: 1 });
    expect(screen.getByText('day')).toBeTruthy();
    const decrease = screen.getByRole('button', { name: 'Decrease days in advance' }) as HTMLButtonElement;
    expect(decrease.disabled).toBe(true);
  });

  it('exposes the complete English repeat list', async () => {
    await applyLanguagePreference('en');
    setup();
    expect(screen.getByRole('switch', { name: 'Reset-credit expiry alerts' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Every 23 hours' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Every 30 days' })).toBeTruthy();
    expect(screen.getAllByRole('option')).toHaveLength(54);
  });
});

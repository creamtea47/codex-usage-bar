import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyLanguagePreference } from '@/shared/i18n/i18n';
import { defaultSettings } from '@/features/settings/defaultSettings';
import NotificationsPage from './NotificationsPage';

function setup() {
  const onUpdate = vi.fn().mockResolvedValue(true);
  render(
    <NotificationsPage
      disabled={false}
      isSaving={false}
      isSendingTestNotification={false}
      notifications={defaultSettings.notifications}
      onUpdate={onUpdate}
      onSetEnabled={vi.fn()}
      onSendTest={vi.fn()}
    />,
  );
  return onUpdate;
}

describe('Reset-credit expiry preferences', () => {
  beforeEach(async () => {
    await applyLanguagePreference('zh-CN');
  });

  it('defaults to 3 days ahead and daily, independent from arrivals and notification permission', () => {
    const save = setup();
    expect((screen.getByRole('switch', { name: '启用系统通知' }) as HTMLInputElement).checked).toBe(false);
    const expiry = screen.getByRole('switch', { name: '重置卡到期提醒' });
    expect((expiry as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('spinbutton', { name: '提前天数' }) as HTMLInputElement).value).toBe('3');
    const repeat = screen.getByRole('combobox', { name: '重复' }) as HTMLSelectElement;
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

  it('exposes the complete English repeat list', async () => {
    await applyLanguagePreference('en');
    setup();
    expect(screen.getByRole('switch', { name: 'Reset-credit expiry alerts' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Every 23 hours' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Every 30 days' })).toBeTruthy();
    expect(screen.getAllByRole('option')).toHaveLength(54);
  });
});

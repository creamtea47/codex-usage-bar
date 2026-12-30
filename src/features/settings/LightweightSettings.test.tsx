import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { invoke } from '@tauri-apps/api/core';
import { LightweightSettings } from './LightweightSettings';
import i18n from '@/shared/i18n/i18n';
import { defaultSettings } from './defaultSettings';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('shows the measured scope, saves delay changes and requests immediate release', async () => {
  await i18n.changeLanguage('en');
  vi.mocked(invoke).mockResolvedValue({
    status: 'ready', before: 280_000_000, after: 110_000_000, includesWebviews: true,
  });
  const update = vi.fn().mockResolvedValue(true);
  const { rerender } = render(
    <LightweightSettings settings={defaultSettings} disabled={false} update={update} />,
  );
  expect(await screen.findByText('Saved 170.0 MB')).toBeTruthy();
  expect(screen.getByText('280.0 MB → 110.0 MB')).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Includes WebViews' })).toBeTruthy();
  const delay = () => screen.getByRole('spinbutton', { name: 'Delay (minutes)' }) as HTMLInputElement;
  expect(delay().value).toBe('10');
  expect(delay().disabled).toBe(true);
  fireEvent.click(screen.getByLabelText('Enter automatically after both windows are hidden'));
  expect(update).toHaveBeenCalledWith({ autoLightweight: true });

  rerender(
    <LightweightSettings
      settings={{ ...defaultSettings, autoLightweight: true }}
      disabled={false}
      update={update}
    />,
  );
  fireEvent.change(delay(), { target: { value: '3' } });
  fireEvent.blur(delay());
  expect(update).toHaveBeenCalledWith({ lightweightMinutes: 3 });
  fireEvent.click(screen.getByRole('button', { name: 'Enter lightweight mode now' }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith('enter_lightweight'));
});

it('reports increases accurately and restores the saved delay after invalid edits and a failed step', async () => {
  await i18n.changeLanguage('zh-CN');
  vi.mocked(invoke).mockResolvedValue({
    status: 'ready', before: 100_100_000, after: 110_000_000, includesWebviews: false,
  });
  const update = vi.fn().mockResolvedValue(false);
  render(
    <LightweightSettings
      settings={{ ...defaultSettings, autoLightweight: true, lightweightMinutes: 1 }}
      disabled={false}
      update={update}
    />,
  );
  expect(await screen.findByText('增加 9.9 MB')).toBeTruthy();
  expect(screen.getByRole('img', { name: '仅主进程' })).toBeTruthy();
  const delay = screen.getByRole<HTMLInputElement>('spinbutton', { name: '进入延迟（分钟）' });
  for (const value of ['0', '1441', '']) {
    fireEvent.change(delay, { target: { value } });
    fireEvent.blur(delay);
    expect(delay.value).toBe('1');
  }
  expect(update).not.toHaveBeenCalled();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: '减少延迟' }).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '增加延迟' }));
  expect(update).toHaveBeenCalledWith({ lightweightMinutes: 2 });
  await waitFor(() => expect(delay.value).toBe('1'));
});

it.each([
  ['measuring', '正在测量内存…'],
  ['interrupted', '窗口已重开，测量中断'],
  ['unavailable', '内存数据不可用'],
])('displays the %s state without a fabricated memory change', async (status, message) => {
  await i18n.changeLanguage('zh-CN');
  vi.mocked(invoke).mockResolvedValue({ status, before: null, after: null, includesWebviews: false });
  render(<LightweightSettings settings={defaultSettings} disabled={false} update={vi.fn()} />);
  expect(await screen.findByText(message)).toBeTruthy();
  expect(screen.queryByText(/节省|增加 .*MB/)).toBeNull();
});

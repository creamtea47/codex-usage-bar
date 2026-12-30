import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import i18n from '@/shared/i18n/i18n';
import { DisplaySettings } from './DisplaySettings';
import { defaultSettings } from './defaultSettings';

vi.mock('./lightweightApi', () => ({ lightweightApi: { measurement: async () => null } }));
afterEach(cleanup);

it('shows the stored theme and saves only the selected preview, including system mode', async () => {
  await i18n.changeLanguage('zh-CN');
  const props = {
    settings: defaultSettings,
    settingsControlsDisabled: false,
    updateSettings: vi.fn().mockResolvedValue(true),
    updateLanguage: vi.fn(),
  };
  const { rerender } = render(<DisplaySettings {...props} />);
  expect(screen.getByRole('radiogroup', { name: '主题' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: '跟随系统', checked: true })).toBeTruthy();
  fireEvent.click(screen.getByRole('radio', { name: '深色' }));
  expect(props.updateSettings).toHaveBeenLastCalledWith({ theme: 'dark' });
  rerender(<DisplaySettings {...props} settings={{ ...defaultSettings, theme: 'dark' }} />);
  expect(screen.getByRole('radio', { name: '深色', checked: true })).toBeTruthy();
  fireEvent.click(screen.getByRole('radio', { name: '跟随系统' }));
  expect(props.updateSettings).toHaveBeenLastCalledWith({ theme: 'system' });
  expect(props.updateLanguage).not.toHaveBeenCalled();
});

it('keeps all theme choices disabled until settings are loaded', async () => {
  await i18n.changeLanguage('en');
  render(
    <DisplaySettings
      settings={defaultSettings}
      settingsControlsDisabled
      updateSettings={vi.fn()}
      updateLanguage={vi.fn()}
    />,
  );
  const radios = screen.getAllByRole<HTMLInputElement>('radio');
  expect(radios).toHaveLength(3);
  expect(radios.every((input) => input.disabled)).toBe(true);
});

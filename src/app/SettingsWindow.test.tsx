import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SettingsWindow from './SettingsWindow';
import i18n from '@/shared/i18n/i18n';
import { defaultSettings } from '@/features/settings/defaultSettings';
import { type AppUpdateInfo } from '@/contracts/updates';
import { type NotificationEnableResult, type Settings } from '@/contracts/settings';
import { type QuotaAutoContinueStatus } from '@/contracts/continuation';
import { type UsageHistoryResponse } from '@/contracts/history';

// A full MUI render and the subsequent locale change can take over a second
// on Intel macOS runners. Queries still resolve as soon as the UI is ready.
configure({ asyncUtilTimeout: 5_000 });

const bridgeMocks = vi.hoisted(() => ({
  getDashboard: vi.fn(),
  refreshDashboard: vi.fn(),
  getSettings: vi.fn(),
  saveSettings: vi.fn(),
  setNotificationsEnabled: vi.fn(),
  sendTestNotification: vi.fn(),
  getUsageHistory: vi.fn(),
  setHistoryEnabled: vi.fn(),
  getQuotaAutoContinueStatus: vi.fn(),
  setQuotaAutoContinueEnabled: vi.fn(),
  testQuotaAutoContinue: vi.fn(),
  clearUsageHistory: vi.fn(),
  reportSettingsUiFault: vi.fn(),
  getDiagnostics: vi.fn(),
  getAutostart: vi.fn(),
  setAutostart: vi.fn(),
  getAppUpdateInfo: vi.fn(),
  checkAppUpdate: vi.fn(),
  installAppUpdate: vi.fn(),
  openSettingsWindow: vi.fn(),
  listenForDashboard: vi.fn(),
  listenForSettings: vi.fn(),
  listenForAppUpdate: vi.fn(),
  listenForAppUpdateProgress: vi.fn(),
  listenForSettingsNavigation: vi.fn(),
  listenForUsageHistory: vi.fn(),
  listenForQuotaAutoContinue: vi.fn(),
}));

const accountMocks = vi.hoisted(() => ({ useAccounts: vi.fn(), refreshAccounts: vi.fn() }));
vi.mock('@/features/accounts/accountStore', () => ({
  ...accountMocks,
  currentAccountId: () => accountMocks.useAccounts().selectedId,
}));
const openerMocks = vi.hoisted(() => ({ openUrl: vi.fn() }));
const clipboardMocks = vi.hoisted(() => ({ writeText: vi.fn() }));
const windowMocks = vi.hoisted(() => ({ setBackgroundColor: vi.fn(), setTheme: vi.fn() }));

vi.mock('@/features/usage/usageApi', () => ({ usageApi: bridgeMocks }));
vi.mock('@/features/settings/settingsApi', () => ({ settingsApi: bridgeMocks }));
vi.mock('@/features/history/historyApi', () => ({ historyApi: bridgeMocks }));
vi.mock('@/features/continuation/continuationApi', () => ({ continuationApi: bridgeMocks }));
vi.mock('@/features/updates/updateApi', () => ({ updateApi: bridgeMocks }));
vi.mock('@/features/notifications/notificationApi', () => ({ notificationApi: bridgeMocks }));
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => windowMocks }));
vi.mock('@tauri-apps/plugin-opener', () => openerMocks);
vi.mock('@tauri-apps/plugin-clipboard-manager', () => clipboardMocks);
vi.mock('@/features/history/TrendsErrorBoundary', () => ({
  default: ({
    active,
    children,
    recoveryRevision,
  }: {
    active?: boolean;
    children: React.ReactNode;
    recoveryRevision: number;
  }) => (
    <div data-active={String(active)} data-testid="trends-error-boundary" data-revision={recoveryRevision}>
      {active ? children : null}
    </div>
  ),
}));

const zhSettings: Settings = { ...defaultSettings, language: 'zh-CN' };
const enSettings: Settings = { ...defaultSettings, language: 'en' };

const availableUpdate: AppUpdateInfo = {
  currentVersion: '0.2.5',
  latestVersion: '0.2.6',
  updateAvailable: true,
  checkedAt: '2030-01-04T12:00:00Z',
};

const emptyHistory: UsageHistoryResponse = {
  request: { kind: 'preset', preset: '24h' },
  appliedStartAt: '2030-01-03T12:00:00Z',
  appliedEndAtExclusive: '2030-01-04T12:00:00Z',
  availableStartAt: null,
  availableEndAt: null,
  truncatedByRetention: false,
  bucketSeconds: null,
  historyEnabled: true,
  storageStatus: 'empty',
  sampleCount: 0,
  earliestSampleAt: null,
  latestSampleAt: null,
  series: [],
};

async function resetTestLanguage(language: 'zh-CN' | 'en') {
  await i18n.changeLanguage(language);
  document.documentElement.lang = language;
}

const disabledQuotaAutoContinue: QuotaAutoContinueStatus = {
  enabled: false,
  phase: 'disabled',
  targetResetAt: null,
  nextAttemptAt: null,
  attemptedCount: 0,
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastErrorCode: null,
  selectedModel: null,
  lastAutomaticResult: null,
  lastManualResult: null,
  lastTriggerReason: null,
  lastResetDetectedAt: null,
};

function installMatchMedia(prefersDark = false) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: prefersDark,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function prepareBridge(settings: Settings = zhSettings) {
  bridgeMocks.getSettings.mockResolvedValue(settings);
  bridgeMocks.saveSettings.mockImplementation(async (next: Settings) => next);
  bridgeMocks.setNotificationsEnabled.mockImplementation(
    async (enabled: boolean): Promise<NotificationEnableResult> => ({
      enabled,
      permission: 'granted',
      settings: { ...settings, notifications: { ...settings.notifications, enabled } },
    }),
  );
  bridgeMocks.sendTestNotification.mockResolvedValue(undefined);
  bridgeMocks.getUsageHistory.mockResolvedValue(emptyHistory);
  bridgeMocks.setHistoryEnabled.mockImplementation(async (enabled: boolean) => ({
    ...settings,
    historyEnabled: enabled,
  }));
  bridgeMocks.getQuotaAutoContinueStatus.mockResolvedValue({
    ...disabledQuotaAutoContinue,
    enabled: settings.quotaAutoContinueEnabled,
    phase: settings.quotaAutoContinueEnabled ? 'scheduled' : 'disabled',
  });
  bridgeMocks.setQuotaAutoContinueEnabled.mockImplementation(async (enabled: boolean) => ({
    ...disabledQuotaAutoContinue,
    enabled,
    phase: enabled ? 'waitingForWeeklyWindow' : 'disabled',
  }));
  bridgeMocks.testQuotaAutoContinue.mockResolvedValue({
    ...disabledQuotaAutoContinue,
    phase: 'succeeded',
    lastSuccessAt: '2030-01-04T12:00:00Z',
    selectedModel: 'gpt-5.4',
  });
  bridgeMocks.clearUsageHistory.mockResolvedValue(undefined);
  bridgeMocks.reportSettingsUiFault.mockResolvedValue(undefined);
  bridgeMocks.getDiagnostics.mockResolvedValue('CodexUsageBar diagnostics schema: 1\nplatform: macos');
  bridgeMocks.getAutostart.mockResolvedValue(false);
  bridgeMocks.setAutostart.mockImplementation(async (enabled: boolean) => enabled);
  bridgeMocks.getAppUpdateInfo.mockResolvedValue({
    ...availableUpdate,
    updateAvailable: false,
    latestVersion: '0.2.5',
  });
  bridgeMocks.checkAppUpdate.mockResolvedValue(availableUpdate);
  bridgeMocks.installAppUpdate.mockResolvedValue(undefined);
  windowMocks.setBackgroundColor.mockResolvedValue(undefined);
  windowMocks.setTheme.mockResolvedValue(undefined);
  bridgeMocks.listenForSettings.mockResolvedValue(() => undefined);
  bridgeMocks.listenForAppUpdate.mockResolvedValue(() => undefined);
  bridgeMocks.listenForAppUpdateProgress.mockResolvedValue(() => undefined);
  bridgeMocks.listenForSettingsNavigation.mockResolvedValue(() => undefined);
  bridgeMocks.listenForUsageHistory.mockResolvedValue(() => undefined);
  bridgeMocks.listenForQuotaAutoContinue.mockResolvedValue(() => undefined);
  openerMocks.openUrl.mockResolvedValue(undefined);
  clipboardMocks.writeText.mockResolvedValue(undefined);
}

async function renderLoaded(settings: Settings = zhSettings, quotaStatus?: QuotaAutoContinueStatus) {
  await resetTestLanguage(settings.language === 'en' ? 'en' : 'zh-CN');
  prepareBridge(settings);
  if (quotaStatus) bridgeMocks.getQuotaAutoContinueStatus.mockResolvedValue(quotaStatus);
  const result = render(<SettingsWindow />);
  await screen.findByRole('heading', { name: settings.language === 'en' ? 'Display' : '显示' });
  await waitFor(() =>
    expect(
      (
        screen.getByRole('switch', {
          name: settings.language === 'en' ? 'Always on top' : '始终置顶',
        }) as HTMLInputElement
      ).disabled,
    ).toBe(false),
  );
  await waitFor(() =>
    expect(document.documentElement.lang).toBe(settings.language === 'en' ? 'en' : 'zh-CN'),
  );
  return result;
}

beforeEach(async () => {
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('zh-CN');
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['zh-CN']);
  installMatchMedia();
  accountMocks.useAccounts.mockReturnValue({
    loadState: 'ready',
    selectedId: 'test',
    accounts: [{ id: 'test', label: 'Demo', enabled: true, model: null, dashboard: { planLabel: 'plus' } }],
  });
  accountMocks.refreshAccounts.mockResolvedValue(undefined);
  await resetTestLanguage('zh-CN');
});

afterEach(async () => {
  cleanup();
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  await resetTestLanguage('zh-CN');
  vi.restoreAllMocks();
});

// The longer permission and confirmation flows can take 14 s on a shared runner.
describe('SettingsWindow', { timeout: 30_000 }, () => {
  it.each([
    ['light', 'light'],
    ['dark', 'dark'],
  ] as const)('keeps the native title bar in sync with the %s theme', async (theme, expectedTheme) => {
    await renderLoaded({ ...zhSettings, theme });

    await waitFor(() => expect(windowMocks.setTheme).toHaveBeenLastCalledWith(expectedTheme));
    expect(windowMocks.setBackgroundColor).toHaveBeenLastCalledWith(theme === 'dark' ? '#1b2120' : '#ffffff');
  });

  it('leaves the native title bar in automatic mode when following the system theme', async () => {
    installMatchMedia(true);
    await renderLoaded({ ...zhSettings, theme: 'system' });

    await waitFor(() => expect(windowMocks.setTheme).toHaveBeenLastCalledWith(null));
  });

  it('provides eight ordered sidebar categories and keeps data settings focused on refresh and privacy', async () => {
    await renderLoaded();

    expect(screen.getByRole('button', { name: '显示' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: '数据与刷新' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '通知' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '趋势' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '额度自动接续' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '启动' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '关于与更新' })).toBeTruthy();
    expect(
      screen
        .getAllByRole('button')
        .slice(0, 8)
        .map((button) => button.textContent),
    ).toEqual(['账号管理', '显示', '数据与刷新', '通知', '趋势', '额度自动接续', '启动', '关于与更新']);

    fireEvent.click(screen.getByRole('button', { name: '数据与刷新' }));
    expect(await screen.findByRole('heading', { name: '数据与刷新' })).toBeTruthy();
    const refreshSelect = screen.getByRole('combobox', { name: '自动刷新' });
    fireEvent.mouseDown(refreshSelect);
    for (const minutes of [1, 3, 5, 10, 30]) {
      expect(await screen.findByRole('option', { name: `${minutes} 分钟` })).toBeTruthy();
    }
    expect(screen.queryByRole('option', { name: /智能/ })).toBeNull();
    fireEvent.click(screen.getByRole('option', { name: '1 分钟' }));
    expect(screen.queryByRole('switch', { name: '启用系统通知' })).toBeNull();
    expect(screen.queryByRole('spinbutton', { name: '低额度阈值 (%)' })).toBeNull();
    expect(screen.queryByRole('switch', { name: '静默时段' })).toBeNull();
    expect(screen.getByText(/用量数据默认由 Rust 后端只读获取/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '启动' }));
    expect(await screen.findByRole('heading', { name: '启动' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: '开机启动' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: '关闭时最小化到托盘' })).toBeTruthy();
  });

  it('keeps account actions unavailable while loading and directs empty accounts to import', async () => {
    accountMocks.useAccounts.mockReturnValue({ loadState: 'loading', selectedId: null, accounts: [] });
    const view = await renderLoaded();
    fireEvent.click(screen.getByRole('button', { name: '趋势' }));
    expect(screen.getByRole('progressbar', { name: '正在加载账号…' })).toBeTruthy();
    expect(bridgeMocks.getUsageHistory).not.toHaveBeenCalled();
    accountMocks.useAccounts.mockReturnValue({ loadState: 'ready', selectedId: null, accounts: [] });
    view.rerender(<SettingsWindow />);
    expect(screen.queryByRole('button', { name: '清除历史' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '额度自动接续' }));
    expect(screen.queryByRole('button', { name: '立即测试' })).toBeNull();
    expect(screen.queryByRole('switch', { name: '启用额度自动接续' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '打开账号管理' }));
    expect(await screen.findByRole('heading', { name: '账号管理' })).toBeTruthy();
  });

  it('shows retry instead of empty or destructive actions when account loading fails', async () => {
    accountMocks.useAccounts.mockReturnValue({ loadState: 'error', selectedId: null, accounts: [] });
    await renderLoaded();
    fireEvent.click(screen.getByRole('button', { name: '趋势' }));
    expect(screen.getByText('无法加载账号列表。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    expect(accountMocks.refreshAccounts).toHaveBeenCalledTimes(1);
    expect(bridgeMocks.getUsageHistory).not.toHaveBeenCalled();
  });

  it('requires confirmation before enabling or manually testing quota auto-continuation', async () => {
    await renderLoaded();
    fireEvent.click(screen.getByRole('button', { name: '额度自动接续' }));
    expect(await screen.findByRole('heading', { name: '额度自动接续' })).toBeTruthy();
    expect((screen.getByRole('switch', { name: '启用额度自动接续' }) as HTMLInputElement).checked).toBe(
      false,
    );
    expect(screen.getByText('关闭')).toBeTruthy();
    expect(screen.getByText('0 / 4')).toBeTruthy();
    expect(screen.getByText(/这不是只读操作/)).toBeTruthy();

    fireEvent.click(screen.getByRole('switch', { name: '启用额度自动接续' }));
    expect(await screen.findByRole('dialog', { name: '启用额度自动接续？' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bridgeMocks.setQuotaAutoContinueEnabled).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('switch', { name: '启用额度自动接续' }));
    fireEvent.click(await screen.findByRole('button', { name: '确认发送' }));
    await waitFor(() => expect(bridgeMocks.setQuotaAutoContinueEnabled).toHaveBeenCalledWith(true, 'test'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: '立即测试' }));
    expect(await screen.findByRole('dialog', { name: '立即发送真实测试请求？' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bridgeMocks.testQuotaAutoContinue).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '立即测试' }));
    fireEvent.click(await screen.findByRole('button', { name: '确认发送' }));
    await waitFor(() => expect(bridgeMocks.testQuotaAutoContinue).toHaveBeenCalledTimes(1));
  });

  it('renders the quota auto-continuation safety boundary in English', async () => {
    await renderLoaded(enSettings, {
      ...disabledQuotaAutoContinue,
      enabled: true,
      phase: 'scheduled',
      lastTriggerReason: 'deadlineReached',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Quota Auto-Continuation' }));

    expect(await screen.findByRole('heading', { name: 'Quota Auto-Continuation' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Enable Quota Auto-Continuation' })).toBeTruthy();
    expect(screen.getByText(/This is not read-only/)).toBeTruthy();
    expect(screen.getByText('Reset deadline reached')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Test now' })).toBeTruthy();
  });

  it('separates automatic and manual results and identifies quota recovery triggers', async () => {
    await renderLoaded(
      { ...zhSettings, quotaAutoContinueEnabled: true },
      {
        ...disabledQuotaAutoContinue,
        enabled: true,
        phase: 'scheduled',
        lastTriggerReason: 'quotaRecovered',
        lastResetDetectedAt: '2030-01-04T11:59:55Z',
        lastAutomaticResult: {
          attemptedAt: '2030-01-04T12:00:00Z',
          successAt: '2030-01-04T12:00:03Z',
          errorCode: null,
          model: 'gpt-5.4',
          slotIndex: 0,
        },
        lastManualResult: {
          attemptedAt: '2030-01-03T12:00:00Z',
          successAt: null,
          errorCode: 'network',
          model: null,
          slotIndex: null,
        },
      },
    );
    fireEvent.click(screen.getByRole('button', { name: '额度自动接续' }));

    expect(await screen.findByText('最近自动结果')).toBeTruthy();
    expect(screen.getByText('最近手动测试')).toBeTruthy();
    expect(screen.getByText('额度恢复')).toBeTruthy();
    expect(screen.getByText(/成功（.*） · 第 1 个尝试槽 · 模型 gpt-5\.4/)).toBeTruthy();
    expect(screen.getByText(/失败：网络请求失败/)).toBeTruthy();
  });

  it('preserves the dedicated quota auto-continuation flag during ordinary settings saves', async () => {
    const enabledSettings = { ...zhSettings, quotaAutoContinueEnabled: true };
    await renderLoaded(enabledSettings);

    fireEvent.click(screen.getByRole('switch', { name: '始终置顶' }));
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenCalledWith({
        ...enabledSettings,
        alwaysOnTop: true,
        quotaAutoContinueEnabled: true,
      }),
    );
    expect(bridgeMocks.setQuotaAutoContinueEnabled).not.toHaveBeenCalled();
  });

  it('persists display settings and reports the result', async () => {
    await renderLoaded();

    fireEvent.click(screen.getByRole('switch', { name: '始终置顶' }));
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenCalledWith({ ...zhSettings, alwaysOnTop: true }),
    );
    expect(await screen.findByText('设置已保存。')).toBeTruthy();
  });

  it('registers every listener before authoritative reads and preserves a newer settings event', async () => {
    const order: string[] = [];
    const newerSettings: Settings = { ...zhSettings, theme: 'dark' };
    let settingsListener: ((settings: Settings) => void) | undefined;
    prepareBridge();
    bridgeMocks.listenForSettings.mockImplementation(async (handler: (settings: Settings) => void) => {
      order.push('listen-settings');
      settingsListener = handler;
      return () => undefined;
    });
    bridgeMocks.listenForAppUpdate.mockImplementation(async () => {
      order.push('listen-update');
      return () => undefined;
    });
    bridgeMocks.listenForAppUpdateProgress.mockImplementation(async () => {
      order.push('listen-progress');
      return () => undefined;
    });
    bridgeMocks.listenForSettingsNavigation.mockImplementation(async () => {
      order.push('listen-navigation');
      return () => undefined;
    });
    bridgeMocks.listenForQuotaAutoContinue.mockImplementation(async () => {
      order.push('listen-quota-auto-continue');
      return () => undefined;
    });
    bridgeMocks.getSettings.mockImplementation(async () => {
      order.push('get-settings');
      settingsListener?.(newerSettings);
      return zhSettings;
    });
    bridgeMocks.getAutostart.mockImplementation(async () => {
      order.push('get-autostart');
      return false;
    });
    bridgeMocks.getAppUpdateInfo.mockImplementation(async () => {
      order.push('get-update');
      return { ...availableUpdate, updateAvailable: false };
    });
    bridgeMocks.getQuotaAutoContinueStatus.mockImplementation(async () => {
      order.push('get-quota-auto-continue');
      return disabledQuotaAutoContinue;
    });

    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });
    await waitFor(() => expect(windowMocks.setTheme).toHaveBeenLastCalledWith('dark'));

    const firstRead = Math.min(
      order.indexOf('get-settings'),
      order.indexOf('get-autostart'),
      order.indexOf('get-update'),
      order.indexOf('get-quota-auto-continue'),
    );
    for (const listener of [
      'listen-settings',
      'listen-update',
      'listen-progress',
      'listen-navigation',
      'listen-quota-auto-continue',
    ]) {
      expect(order.indexOf(listener)).toBeLessThan(firstRead);
    }
  });

  it('disables settings writes when the authoritative settings read fails', async () => {
    prepareBridge();
    bridgeMocks.getSettings.mockRejectedValueOnce(new Error('bridge unavailable'));
    render(<SettingsWindow />);

    await screen.findByRole('heading', { name: /显示|Display/ });
    expect(
      (await screen.findAllByText(/无法读取当前设置|Unable to read current settings/)).length,
    ).toBeGreaterThan(0);
    const alwaysOnTop = screen.getByRole('switch', { name: /始终置顶|Always on top/ });
    expect((alwaysOnTop as HTMLInputElement).disabled).toBe(true);
    await act(async () => alwaysOnTop.click());
    expect(bridgeMocks.saveSettings).not.toHaveBeenCalled();
  });

  it('keeps loaded settings editable when non-critical startup reads fail', async () => {
    prepareBridge();
    bridgeMocks.getAutostart.mockRejectedValueOnce(new Error('autostart unavailable'));
    bridgeMocks.getAppUpdateInfo.mockRejectedValueOnce(new Error('update cache unavailable'));
    render(<SettingsWindow />);

    await screen.findByRole('heading', { name: '显示' });
    const alwaysOnTop = screen.getByRole('switch', { name: '始终置顶' });
    await waitFor(() => expect((alwaysOnTop as HTMLInputElement).disabled).toBe(false));
    fireEvent.click(alwaysOnTop);
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenCalledWith({ ...zhSettings, alwaysOnTop: true }),
    );

    fireEvent.click(screen.getByRole('button', { name: '启动' }));
    expect(((await screen.findByRole('switch', { name: '开机启动' })) as HTMLInputElement).disabled).toBe(
      true,
    );
    const silentStartup = screen.getByRole('switch', { name: '静默启动' }) as HTMLInputElement;
    expect(silentStartup.checked).toBe(false);
    fireEvent.click(silentStartup);
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenCalledWith({
        ...zhSettings, alwaysOnTop: true, silentStartup: true,
      }),
    );
  });

  it('serializes rapid full-settings writes and merges each change into the latest confirmed snapshot', async () => {
    let releaseFirstSave: (() => void) | undefined;
    const firstSaveBlocked = new Promise<void>((resolve) => {
      releaseFirstSave = resolve;
    });
    prepareBridge();
    bridgeMocks.saveSettings.mockImplementation(async (next: Settings) => {
      if (bridgeMocks.saveSettings.mock.calls.length === 1) await firstSaveBlocked;
      return next;
    });
    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });

    const alwaysOnTop = screen.getByRole('switch', { name: '始终置顶' });
    const lockPosition = screen.getByRole('switch', { name: '锁定位置与大小' });
    await waitFor(() => {
      expect((alwaysOnTop as HTMLInputElement).disabled).toBe(false);
      expect((lockPosition as HTMLInputElement).disabled).toBe(false);
    });
    act(() => {
      alwaysOnTop.click();
      lockPosition.click();
    });

    await waitFor(() => expect(bridgeMocks.saveSettings).toHaveBeenCalledTimes(1));
    expect(bridgeMocks.saveSettings).toHaveBeenNthCalledWith(1, { ...zhSettings, alwaysOnTop: true });
    releaseFirstSave?.();
    await waitFor(() => expect(bridgeMocks.saveSettings).toHaveBeenCalledTimes(2));
    expect(bridgeMocks.saveSettings).toHaveBeenNthCalledWith(2, {
      ...zhSettings,
      alwaysOnTop: true,
      lockPosition: true,
    });
  });

  it('serializes notification permission changes with rule edits without dropping fields', async () => {
    let persisted = zhSettings;
    prepareBridge();
    bridgeMocks.setNotificationsEnabled.mockImplementation(async (enabled: boolean) => {
      persisted = { ...persisted, notifications: { ...persisted.notifications, enabled } };
      return { enabled, permission: 'granted', settings: persisted };
    });
    bridgeMocks.saveSettings.mockImplementation(async (next: Settings) => {
      persisted = next;
      return persisted;
    });
    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });
    fireEvent.click(screen.getByRole('button', { name: '通知' }));

    const notificationsEnabled = await screen.findByRole('switch', { name: '启用系统通知' });
    fireEvent.click(screen.getByRole('button', { name: '额度与到账提醒' }));
    const lowQuotaEnabled = screen.getByRole('switch', { name: '低额度提醒' });
    act(() => {
      notificationsEnabled.click();
      lowQuotaEnabled.click();
    });

    await waitFor(() => expect(bridgeMocks.setNotificationsEnabled).toHaveBeenCalledWith(true));
    await waitFor(() => expect(bridgeMocks.saveSettings).toHaveBeenCalledTimes(1));
    expect(bridgeMocks.saveSettings).toHaveBeenLastCalledWith({
      ...zhSettings,
      notifications: {
        ...zhSettings.notifications,
        enabled: true,
        lowQuotaEnabled: false,
      },
    });
  });

  it('loads English and applies a language selection immediately', async () => {
    await renderLoaded(enSettings);

    expect(screen.getByRole('button', { name: 'Display' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Data & refresh' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Trends' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'About & updates' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('en');

    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quota and credit alerts' }));
    expect(await screen.findByRole('switch', { name: 'Reset-credit arrival alert' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Display' }));

    const languageSelect = screen.getByRole('combobox', { name: 'Language' });
    fireEvent.mouseDown(languageSelect);
    expect(await screen.findByRole('option', { name: 'Use system language' })).toBeTruthy();
    expect(screen.getByRole('option', { name: '简体中文' })).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: '简体中文' }));

    expect(await screen.findByRole('heading', { name: '显示' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('zh-CN');
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenCalledWith({ ...enSettings, language: 'zh-CN' }),
    );
  });

  it('keeps notifications off and explains System Settings when permission is denied', async () => {
    prepareBridge();
    bridgeMocks.setNotificationsEnabled.mockResolvedValue({
      enabled: false,
      permission: 'denied',
      settings: zhSettings,
    });
    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });
    fireEvent.click(screen.getByRole('button', { name: '通知' }));

    const notificationsSwitch = await screen.findByRole('switch', { name: '启用系统通知' });
    fireEvent.click(notificationsSwitch);

    await waitFor(() => expect(bridgeMocks.setNotificationsEnabled).toHaveBeenCalledWith(true));
    expect((notificationsSwitch as HTMLInputElement).checked).toBe(false);
    expect(
      await screen.findByText(
        '系统通知权限未获允许，通知仍保持关闭。请前往系统设置中的通知权限为 CodexUsageBar 开启通知。',
      ),
    ).toBeTruthy();
  });

  it('persists notification rules with bounded thresholds and quiet-hour defaults', async () => {
    await renderLoaded();
    fireEvent.click(screen.getByRole('button', { name: '通知' }));

    fireEvent.click(screen.getByRole('button', { name: '额度与到账提醒' }));
    expect((screen.getByRole('spinbutton', { name: '低额度阈值 (%)' }) as HTMLInputElement).value).toBe('20');
    expect(
      (screen.getByRole('spinbutton', { name: '落后建议进度（百分点）' }) as HTMLInputElement).value,
    ).toBe('10');
    expect((screen.getByRole('switch', { name: '重置卡到账提醒' }) as HTMLInputElement).checked).toBe(true);
    const quietSwitch = screen.getByRole('switch', { name: '静默时段' });
    fireEvent.click(quietSwitch);
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenCalledWith({
        ...zhSettings,
        notifications: { ...zhSettings.notifications, quietHoursEnabled: true },
      }),
    );

    const lowThreshold = screen.getByRole('spinbutton', { name: '低额度阈值 (%)' });
    fireEvent.change(lowThreshold, { target: { value: '120' } });
    fireEvent.blur(lowThreshold);
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenLastCalledWith({
        ...zhSettings,
        notifications: {
          ...zhSettings.notifications,
          quietHoursEnabled: true,
          lowQuotaThresholdPercent: 100,
        },
      }),
    );

    fireEvent.click(screen.getByRole('switch', { name: '消耗过快提醒' }));
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenLastCalledWith({
        ...zhSettings,
        notifications: {
          ...zhSettings.notifications,
          quietHoursEnabled: true,
          lowQuotaThresholdPercent: 100,
          paceEnabled: false,
        },
      }),
    );

    fireEvent.click(screen.getByRole('switch', { name: '额度重置提醒' }));
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenLastCalledWith({
        ...zhSettings,
        notifications: {
          ...zhSettings.notifications,
          quietHoursEnabled: true,
          lowQuotaThresholdPercent: 100,
          paceEnabled: false,
          resetEnabled: false,
        },
      }),
    );

    fireEvent.click(screen.getByRole('switch', { name: '重置卡到账提醒' }));
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenLastCalledWith({
        ...zhSettings,
        notifications: {
          ...zhSettings.notifications,
          quietHoursEnabled: true,
          lowQuotaThresholdPercent: 100,
          paceEnabled: false,
          resetEnabled: false,
          resetCreditEnabled: false,
        },
      }),
    );

    const paceThreshold = screen.getByRole('spinbutton', { name: '落后建议进度（百分点）' });
    fireEvent.change(paceThreshold, { target: { value: '-5' } });
    fireEvent.blur(paceThreshold);
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenLastCalledWith({
        ...zhSettings,
        notifications: {
          ...zhSettings.notifications,
          quietHoursEnabled: true,
          lowQuotaThresholdPercent: 100,
          paceEnabled: false,
          resetEnabled: false,
          resetCreditEnabled: false,
          paceDeficitThresholdPercent: 0,
        },
      }),
    );

    const quietStart = screen.getByLabelText('开始时间');
    fireEvent.change(quietStart, { target: { value: '23:30' } });
    fireEvent.blur(quietStart);
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenLastCalledWith({
        ...zhSettings,
        notifications: {
          ...zhSettings.notifications,
          quietHoursEnabled: true,
          lowQuotaThresholdPercent: 100,
          paceEnabled: false,
          resetEnabled: false,
          resetCreditEnabled: false,
          paceDeficitThresholdPercent: 0,
          quietHoursStart: '23:30',
        },
      }),
    );

    const quietEnd = screen.getByLabelText('结束时间');
    fireEvent.change(quietEnd, { target: { value: '07:15' } });
    fireEvent.blur(quietEnd);
    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenLastCalledWith({
        ...zhSettings,
        notifications: {
          ...zhSettings.notifications,
          quietHoursEnabled: true,
          lowQuotaThresholdPercent: 100,
          paceEnabled: false,
          resetEnabled: false,
          resetCreditEnabled: false,
          paceDeficitThresholdPercent: 0,
          quietHoursStart: '23:30',
          quietHoursEnd: '07:15',
        },
      }),
    );
  });

  it('sends a test notification only after notifications are enabled', async () => {
    const enabledSettings: Settings = {
      ...zhSettings,
      notifications: { ...zhSettings.notifications, enabled: true },
    };
    await renderLoaded(enabledSettings);
    fireEvent.click(screen.getByRole('button', { name: '通知' }));

    fireEvent.click(await screen.findByRole('button', { name: '发送测试通知' }));

    await waitFor(() => expect(bridgeMocks.sendTestNotification).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('测试通知已提交给系统。')).toBeTruthy();
  });

  it('disables test notifications while the master switch is off and localizes send failures', async () => {
    const disabledView = await renderLoaded();
    fireEvent.click(screen.getByRole('button', { name: '通知' }));
    expect(
      ((await screen.findByRole('button', { name: '发送测试通知' })) as HTMLButtonElement).disabled,
    ).toBe(true);
    disabledView.unmount();

    const enabledSettings: Settings = {
      ...zhSettings,
      notifications: { ...zhSettings.notifications, enabled: true },
    };
    prepareBridge(enabledSettings);
    bridgeMocks.sendTestNotification.mockRejectedValueOnce(new Error('private platform error'));
    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });
    fireEvent.click(screen.getByRole('button', { name: '通知' }));
    fireEvent.click(await screen.findByRole('button', { name: '发送测试通知' }));

    expect(await screen.findByText('无法发送测试通知，请检查系统通知权限。')).toBeTruthy();
    expect(screen.queryByText('private platform error')).toBeNull();
  });

  it('lazy-loads the dedicated trends page through sanitized history IPC', async () => {
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: '趋势' }));

    expect(await screen.findByRole('heading', { name: '用量趋势' }, { timeout: 5_000 })).toBeTruthy();
    await waitFor(() =>
      expect(bridgeMocks.getUsageHistory).toHaveBeenCalledWith({ kind: 'preset', preset: '24h' }, 'test'),
    );
    expect(bridgeMocks.getDashboard).not.toHaveBeenCalled();
  });

  it('applies only matching authoritative false-to-true trend snapshots as successful operations', async () => {
    let persisted = zhSettings;
    prepareBridge();
    bridgeMocks.setHistoryEnabled.mockImplementation(async (enabled: boolean) => {
      persisted = { ...persisted, historyEnabled: enabled };
      return persisted;
    });
    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });
    fireEvent.click(screen.getByRole('button', { name: '趋势' }));
    await screen.findByRole('heading', { name: '用量趋势' });
    const collectionSwitch = screen.getByRole('switch', { name: '本地历史采集' });

    fireEvent.click(collectionSwitch);
    await waitFor(() => expect((collectionSwitch as HTMLInputElement).checked).toBe(false));
    expect(await screen.findByText('历史采集已暂停。')).toBeTruthy();

    fireEvent.click(collectionSwitch);
    await waitFor(() => expect((collectionSwitch as HTMLInputElement).checked).toBe(true));
    const feedbackClose = await screen.findByRole('button', { name: '关闭' });
    expect(feedbackClose.closest('[role="alert"]')?.textContent).toContain('历史采集已开启。');
    expect(screen.queryByText('趋势页面仍无法显示；历史采集设置可能已保存。')).toBeNull();
    expect(bridgeMocks.setHistoryEnabled.mock.calls).toEqual([[false], [true]]);
    expect(bridgeMocks.reportSettingsUiFault).not.toHaveBeenCalled();
  });

  it('holds a matching settings event until the delayed invoke response advances one revision', async () => {
    const disabledSettings = { ...zhSettings, historyEnabled: false };
    const eventSnapshot = { ...disabledSettings, historyEnabled: true, theme: 'light' as const };
    const invokeSnapshot = { ...disabledSettings, historyEnabled: true, theme: 'dark' as const };
    let settingsListener: ((settings: Settings) => void) | undefined;
    let finishEnable: ((settings: Settings) => void) | undefined;
    prepareBridge(disabledSettings);
    bridgeMocks.listenForSettings.mockImplementation(async (handler: (settings: Settings) => void) => {
      settingsListener = handler;
      return () => undefined;
    });
    bridgeMocks.setHistoryEnabled.mockImplementation(
      () =>
        new Promise<Settings>((resolve) => {
          finishEnable = resolve;
        }),
    );
    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });
    await waitFor(() => expect(settingsListener).toBeTypeOf('function'));
    fireEvent.click(screen.getByRole('button', { name: '趋势' }));
    await screen.findByRole('heading', { name: '用量趋势' });
    const boundary = screen.getByTestId('trends-error-boundary');
    const collectionSwitch = screen.getByRole('switch', { name: '本地历史采集' });
    expect(boundary.getAttribute('data-revision')).toBe('0');

    fireEvent.click(collectionSwitch);
    await waitFor(() => expect(bridgeMocks.setHistoryEnabled).toHaveBeenCalledWith(true));
    act(() => settingsListener?.(eventSnapshot));

    expect((collectionSwitch as HTMLInputElement).checked).toBe(false);
    expect(boundary.getAttribute('data-revision')).toBe('0');
    expect(windowMocks.setTheme).not.toHaveBeenCalledWith('light');

    await act(async () => {
      finishEnable?.(invokeSnapshot);
      settingsListener?.(eventSnapshot);
    });
    await waitFor(() => expect((collectionSwitch as HTMLInputElement).checked).toBe(true));
    expect(boundary.getAttribute('data-revision')).toBe('1');
    expect(document.querySelector('main')?.getAttribute('data-theme-mode')).toBe('dark');
    expect(windowMocks.setTheme).toHaveBeenLastCalledWith('dark');

    act(() => settingsListener?.(invokeSnapshot));
    expect(boundary.getAttribute('data-revision')).toBe('1');
    expect(document.querySelector('main')?.getAttribute('data-theme-mode')).toBe('dark');
    expect(screen.queryByText('趋势页面仍无法显示；历史采集设置可能已保存。')).toBeNull();
  });

  it('recovers a rejected invoke with a matching authoritative readback', async () => {
    const disabledSettings = { ...zhSettings, historyEnabled: false };
    const readbackSettings = { ...disabledSettings, historyEnabled: true, theme: 'dark' as const };
    let settingsListener: ((settings: Settings) => void) | undefined;
    let failEnable: ((error: Error) => void) | undefined;
    prepareBridge(disabledSettings);
    bridgeMocks.listenForSettings.mockImplementation(async (handler: (settings: Settings) => void) => {
      settingsListener = handler;
      return () => undefined;
    });
    bridgeMocks.setHistoryEnabled.mockImplementation(
      () =>
        new Promise<Settings>((_resolve, reject) => {
          failEnable = reject;
        }),
    );
    bridgeMocks.getSettings.mockResolvedValueOnce(disabledSettings).mockResolvedValueOnce(readbackSettings);
    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });
    await waitFor(() => expect(settingsListener).toBeTypeOf('function'));
    fireEvent.click(screen.getByRole('button', { name: '趋势' }));
    await screen.findByRole('heading', { name: '用量趋势' });
    const boundary = screen.getByTestId('trends-error-boundary');
    const collectionSwitch = screen.getByRole('switch', { name: '本地历史采集' });

    fireEvent.click(collectionSwitch);
    await waitFor(() => expect(bridgeMocks.setHistoryEnabled).toHaveBeenCalledWith(true));
    act(() => settingsListener?.({ ...disabledSettings, historyEnabled: true }));
    expect((collectionSwitch as HTMLInputElement).checked).toBe(false);
    expect(boundary.getAttribute('data-revision')).toBe('0');

    await act(async () => failEnable?.(new Error('invoke response lost')));
    await waitFor(() => expect((collectionSwitch as HTMLInputElement).checked).toBe(true));
    expect(boundary.getAttribute('data-revision')).toBe('1');
    expect(document.querySelector('main')?.getAttribute('data-theme-mode')).toBe('dark');
    expect(bridgeMocks.getSettings).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('无法更新历史采集设置。')).toBeNull();
    expect(bridgeMocks.reportSettingsUiFault).not.toHaveBeenCalled();
  });

  it('applies a mismatched readback after invoke rejection without advancing revision', async () => {
    const disabledSettings = { ...zhSettings, historyEnabled: false };
    let settingsListener: ((settings: Settings) => void) | undefined;
    let failEnable: ((error: Error) => void) | undefined;
    prepareBridge(disabledSettings);
    bridgeMocks.listenForSettings.mockImplementation(async (handler: (settings: Settings) => void) => {
      settingsListener = handler;
      return () => undefined;
    });
    bridgeMocks.setHistoryEnabled.mockImplementation(
      () =>
        new Promise<Settings>((_resolve, reject) => {
          failEnable = reject;
        }),
    );
    bridgeMocks.getSettings
      .mockResolvedValueOnce(disabledSettings)
      .mockResolvedValueOnce({ ...disabledSettings, theme: 'dark' });
    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });
    await waitFor(() => expect(settingsListener).toBeTypeOf('function'));
    fireEvent.click(screen.getByRole('button', { name: '趋势' }));
    await screen.findByRole('heading', { name: '用量趋势' });
    const boundary = screen.getByTestId('trends-error-boundary');
    const collectionSwitch = screen.getByRole('switch', { name: '本地历史采集' });

    fireEvent.click(collectionSwitch);
    await waitFor(() => expect(bridgeMocks.setHistoryEnabled).toHaveBeenCalledWith(true));
    act(() => settingsListener?.({ ...disabledSettings, historyEnabled: true, theme: 'light' }));
    expect((collectionSwitch as HTMLInputElement).checked).toBe(false);
    expect(boundary.getAttribute('data-revision')).toBe('0');
    await act(async () => failEnable?.(new Error('invoke response lost')));

    expect(await screen.findByText('无法更新历史采集设置。')).toBeTruthy();
    expect((collectionSwitch as HTMLInputElement).checked).toBe(false);
    expect(boundary.getAttribute('data-revision')).toBe('0');
    expect(document.querySelector('main')?.getAttribute('data-theme-mode')).toBe('dark');
  });

  it('retains the last reliable state when invoke and authoritative readback both fail', async () => {
    const disabledSettings = { ...zhSettings, historyEnabled: false };
    let settingsListener: ((settings: Settings) => void) | undefined;
    let failEnable: ((error: Error) => void) | undefined;
    prepareBridge(disabledSettings);
    bridgeMocks.listenForSettings.mockImplementation(async (handler: (settings: Settings) => void) => {
      settingsListener = handler;
      return () => undefined;
    });
    bridgeMocks.setHistoryEnabled.mockImplementation(
      () =>
        new Promise<Settings>((_resolve, reject) => {
          failEnable = reject;
        }),
    );
    bridgeMocks.getSettings
      .mockResolvedValueOnce(disabledSettings)
      .mockRejectedValueOnce(new Error('readback unavailable'));
    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });
    await waitFor(() => expect(settingsListener).toBeTypeOf('function'));
    fireEvent.click(screen.getByRole('button', { name: '趋势' }));
    await screen.findByRole('heading', { name: '用量趋势' });
    const boundary = screen.getByTestId('trends-error-boundary');
    const collectionSwitch = screen.getByRole('switch', { name: '本地历史采集' });

    fireEvent.click(collectionSwitch);
    await waitFor(() => expect(bridgeMocks.setHistoryEnabled).toHaveBeenCalledWith(true));
    act(() => settingsListener?.({ ...disabledSettings, historyEnabled: true, theme: 'dark' }));
    expect((collectionSwitch as HTMLInputElement).checked).toBe(false);
    expect(boundary.getAttribute('data-revision')).toBe('0');
    await act(async () => failEnable?.(new Error('invoke response lost')));

    expect(await screen.findByText('无法更新历史采集设置。')).toBeTruthy();
    expect((collectionSwitch as HTMLInputElement).checked).toBe(false);
    expect(boundary.getAttribute('data-revision')).toBe('0');
    expect(bridgeMocks.getSettings).toHaveBeenCalledTimes(2);
  });

  it('keeps the authoritative snapshot and treats a mismatched trend response as a save failure', async () => {
    prepareBridge({ ...zhSettings, historyEnabled: false });
    bridgeMocks.setHistoryEnabled.mockResolvedValue({ ...zhSettings, historyEnabled: false });
    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });
    fireEvent.click(screen.getByRole('button', { name: '趋势' }));
    await screen.findByRole('heading', { name: '用量趋势' });
    const collectionSwitch = screen.getByRole('switch', { name: '本地历史采集' });

    fireEvent.click(collectionSwitch);

    expect(await screen.findByText('无法更新历史采集设置。')).toBeTruthy();
    expect((collectionSwitch as HTMLInputElement).checked).toBe(false);
    expect(bridgeMocks.setHistoryEnabled).toHaveBeenCalledWith(true);
    expect(bridgeMocks.reportSettingsUiFault).not.toHaveBeenCalled();
  });

  it('persists the optional automatic update check preference', async () => {
    await renderLoaded();
    fireEvent.click(screen.getByRole('button', { name: '关于与更新' }));
    fireEvent.click(await screen.findByRole('switch', { name: '自动检查更新' }));

    await waitFor(() =>
      expect(bridgeMocks.saveSettings).toHaveBeenCalledWith({ ...zhSettings, autoCheckUpdates: false }),
    );
    expect(await screen.findByText('设置已保存。')).toBeTruthy();
  });

  it('opens only the exact GitHub repository root from the update card', async () => {
    await renderLoaded();
    fireEvent.click(screen.getByRole('button', { name: '关于与更新' }));

    fireEvent.click(await screen.findByRole('button', { name: 'GitHub 仓库' }));

    await waitFor(() =>
      expect(openerMocks.openUrl).toHaveBeenCalledWith('https://github.com/creamtea47/codex-usage-bar'),
    );
    expect(openerMocks.openUrl).toHaveBeenCalledTimes(1);
    expect(openerMocks.openUrl.mock.calls).toEqual([['https://github.com/creamtea47/codex-usage-bar']]);
  });

  it('shows a localized error when the GitHub repository cannot be opened', async () => {
    await renderLoaded();
    openerMocks.openUrl.mockRejectedValueOnce(new Error('private shell failure'));
    fireEvent.click(screen.getByRole('button', { name: '关于与更新' }));

    fireEvent.click(await screen.findByRole('button', { name: 'GitHub 仓库' }));

    expect(await screen.findByText('无法打开 GitHub 仓库，请稍后重试。')).toBeTruthy();
    expect(screen.queryByText('private shell failure')).toBeNull();
  });

  it('keeps sanitized diagnostics, issue reporting, and release notes as separate actions', async () => {
    const diagnostics = 'CodexUsageBar diagnostics schema: 1\nplatform: macos';
    await renderLoaded();
    bridgeMocks.getDiagnostics.mockResolvedValueOnce(diagnostics);
    fireEvent.click(screen.getByRole('button', { name: '关于与更新' }));

    fireEvent.click(await screen.findByRole('button', { name: '复制脱敏诊断' }));
    await waitFor(() => expect(clipboardMocks.writeText).toHaveBeenCalledWith(diagnostics));
    expect(await screen.findByText('脱敏诊断已复制到剪贴板。')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '反馈问题' }));
    await waitFor(() =>
      expect(openerMocks.openUrl).toHaveBeenCalledWith(
        'https://github.com/creamtea47/codex-usage-bar/issues/new/choose',
      ),
    );
    expect(openerMocks.openUrl.mock.calls.at(-1)?.[0]).not.toContain('diagnostics');
    expect(openerMocks.openUrl.mock.calls.at(-1)?.[0]).not.toContain('platform');

    fireEvent.click(screen.getByRole('button', { name: '查看更新说明' }));
    await waitFor(() =>
      expect(openerMocks.openUrl).toHaveBeenCalledWith(
        'https://github.com/creamtea47/codex-usage-bar/releases/tag/v0.2.5',
      ),
    );
  });

  it('falls back to the Releases index when the version is not a safe tag', async () => {
    prepareBridge();
    bridgeMocks.getAppUpdateInfo.mockResolvedValue({
      ...availableUpdate,
      currentVersion: '../../private',
      updateAvailable: false,
    });
    render(<SettingsWindow />);
    await screen.findByRole('heading', { name: '显示' });
    fireEvent.click(screen.getByRole('button', { name: '关于与更新' }));
    fireEvent.click(await screen.findByRole('button', { name: '查看更新说明' }));

    await waitFor(() =>
      expect(openerMocks.openUrl).toHaveBeenCalledWith(
        'https://github.com/creamtea47/codex-usage-bar/releases',
      ),
    );
  });

  it('checks signed update metadata and only installs after user confirmation', async () => {
    await renderLoaded();
    fireEvent.click(screen.getByRole('button', { name: '关于与更新' }));
    fireEvent.click(await screen.findByRole('button', { name: '检查更新' }));

    await waitFor(() => expect(bridgeMocks.checkAppUpdate).toHaveBeenCalledTimes(1));
    expect((await screen.findAllByText('发现新版本 v0.2.6')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: '下载并安装' })).toBeTruthy();
    expect(bridgeMocks.installAppUpdate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '发布页' }));
    await waitFor(() =>
      expect(openerMocks.openUrl).toHaveBeenCalledWith(
        'https://github.com/creamtea47/codex-usage-bar/releases',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: '下载并安装' }));
    await waitFor(() => expect(bridgeMocks.installAppUpdate).toHaveBeenCalledTimes(1));
  });

  it('routes an empty account list to Accounts on initial launch and later navigation events', async () => {
    prepareBridge();
    accountMocks.useAccounts.mockReturnValue({ loadState: 'ready', selectedId: null, accounts: [] });
    let navigate!: (section: 'accounts') => void;
    bridgeMocks.listenForSettingsNavigation.mockImplementation(async (handler) => {
      navigate = handler;
      return () => undefined;
    });
    const url = window.location.href;
    window.history.replaceState(null, '', '#accounts');
    try {
      render(<SettingsWindow />);
      expect(await screen.findByRole('heading', { name: '账号管理' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: '显示' }));
      await screen.findByRole('heading', { name: '显示' });
      await act(async () => navigate('accounts'));
      expect(screen.getByRole('heading', { name: '账号管理' })).toBeTruthy();
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      window.history.replaceState(null, '', url);
    }
  });

  it('opens the available-update dialog when the main card navigates to updates', async () => {
    let navigate: ((section: 'about') => void) | undefined;
    prepareBridge();
    bridgeMocks.getAppUpdateInfo.mockResolvedValue(availableUpdate);
    bridgeMocks.listenForSettingsNavigation.mockImplementation(
      async (handler: (section: 'about') => void) => {
        navigate = handler;
        return () => undefined;
      },
    );
    render(<SettingsWindow />);
    await waitFor(() => expect(navigate).toBeTypeOf('function'));

    await act(async () => navigate?.('about'));

    expect(await screen.findByRole('heading', { name: '发现新版本 v0.2.6' })).toBeTruthy();
    expect(bridgeMocks.installAppUpdate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));
    expect(await screen.findByRole('heading', { name: '关于与更新' })).toBeTruthy();
  });

  it('shows the safe signature-verification failure without exposing transport details', async () => {
    await renderLoaded();
    bridgeMocks.checkAppUpdate.mockRejectedValueOnce(
      new Error('更新包的签名验证失败，已取消安装。 https://private.invalid/detail'),
    );
    fireEvent.click(screen.getByRole('button', { name: '关于与更新' }));
    fireEvent.click(await screen.findByRole('button', { name: '检查更新' }));

    expect(await screen.findByText('更新包的签名验证失败，已取消安装。')).toBeTruthy();
    expect(screen.queryByText(/private\.invalid/)).toBeNull();
  });
});

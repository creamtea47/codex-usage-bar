import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import App from './WidgetWindow';
import { applyLanguagePreference } from '@/shared/i18n/i18n';
import { defaultSettings } from '@/features/settings/defaultSettings';
import { loadingSnapshot } from '@/features/usage/loadingSnapshot';
import { type AppUpdateInfo } from '@/contracts/updates';
import { type DashboardSnapshot } from '@/contracts/usage';
import { type Settings } from '@/contracts/settings';

const bridgeMocks = vi.hoisted(() => ({
  useAccounts: vi.fn(),
  getDashboard: vi.fn(),
  refreshDashboard: vi.fn(),
  getSettings: vi.fn(),
  saveSettings: vi.fn(),
  getAutostart: vi.fn(),
  setAutostart: vi.fn(),
  getAppUpdateInfo: vi.fn(),
  checkAppUpdate: vi.fn(),
  installAppUpdate: vi.fn(),
  openSettingsWindow: vi.fn(),
  markMainSizeManual: vi.fn(),
  listenForDashboard: vi.fn(),
  listenForSettings: vi.fn(),
  listenForAppUpdate: vi.fn(),
  listenForAppUpdateProgress: vi.fn(),
}));

const windowMocks = vi.hoisted(() => ({
  close: vi.fn(),
  startDragging: vi.fn(),
  startResizeDragging: vi.fn(),
}));

vi.mock('@/features/accounts/accountStore', () => ({ useAccounts: bridgeMocks.useAccounts }));
vi.mock('@/features/usage/usageApi', () => ({ usageApi: bridgeMocks }));
vi.mock('@/features/settings/settingsApi', () => ({ settingsApi: bridgeMocks }));
vi.mock('@/features/history/historyApi', () => ({ historyApi: bridgeMocks }));
vi.mock('@/features/continuation/continuationApi', () => ({ continuationApi: bridgeMocks }));
vi.mock('@/features/updates/updateApi', () => ({ updateApi: bridgeMocks }));
vi.mock('@/features/notifications/notificationApi', () => ({ notificationApi: bridgeMocks }));
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => windowMocks }));

const zhSettings: Settings = { ...defaultSettings, language: 'zh-CN' };
const enSettings: Settings = { ...defaultSettings, language: 'en' };

const readySnapshot: DashboardSnapshot = {
  status: 'ready',
  accountEmailMasked: 'j***@example.com',
  planLabel: 'Plus',
  refreshedAt: '2030-01-04T12:00:00Z',
  nextRefreshAt: '2030-01-04T12:05:00Z',
  message: null,
  quotaWindows: [
    {
      id: 'week',
      label: '周限额',
      remainingPercent: 72,
      usedPercent: 28,
      windowSeconds: 604800,
      resetAt: '2030-01-08T00:00:00Z',
      resetAfterSeconds: 86400,
      startAt: '2030-01-01T00:00:00Z',
      showPaceMarker: true,
      fallbackLabel: 'weekly',
      forecast: null,
    },
  ],
};

function installMatchMedia() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

function prepareBridge(snapshot: DashboardSnapshot = readySnapshot, settings: Settings = zhSettings) {
  bridgeMocks.getDashboard.mockResolvedValue(snapshot);
  bridgeMocks.refreshDashboard.mockResolvedValue(snapshot);
  bridgeMocks.getSettings.mockResolvedValue(settings);
  bridgeMocks.saveSettings.mockImplementation(async (next: Settings) => next);
  bridgeMocks.getAutostart.mockResolvedValue(false);
  bridgeMocks.setAutostart.mockImplementation(async (enabled: boolean) => enabled);
  bridgeMocks.getAppUpdateInfo.mockResolvedValue({
    currentVersion: '0.2.6',
    latestVersion: '0.2.6',
    updateAvailable: false,
    checkedAt: null,
  });
  bridgeMocks.checkAppUpdate.mockResolvedValue(null);
  bridgeMocks.installAppUpdate.mockResolvedValue(undefined);
  bridgeMocks.openSettingsWindow.mockResolvedValue(undefined);
  bridgeMocks.markMainSizeManual.mockResolvedValue(undefined);
  bridgeMocks.listenForDashboard.mockResolvedValue(() => undefined);
  bridgeMocks.listenForSettings.mockResolvedValue(() => undefined);
  bridgeMocks.listenForAppUpdate.mockResolvedValue(() => undefined);
  bridgeMocks.listenForAppUpdateProgress.mockResolvedValue(() => undefined);
}

async function renderLoaded(settings: Settings = zhSettings) {
  prepareBridge(readySnapshot, settings);
  const result = render(<App />);
  await screen.findByText('j***@example.com · Plus');
  return result;
}

beforeEach(() => {
  installMatchMedia();
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2030-01-04T12:00:00Z'));
  bridgeMocks.useAccounts.mockReturnValue({ selectedId: null, accounts: [], loadState: 'loading' });
  windowMocks.close.mockResolvedValue(undefined);
  windowMocks.startDragging.mockResolvedValue(undefined);
  windowMocks.startResizeDragging.mockResolvedValue(undefined);
});

afterEach(async () => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await applyLanguagePreference('zh-CN');
});

describe('App', () => {
  it('renders loading, stale, and error dashboard states', async () => {
    prepareBridge(loadingSnapshot);
    const { unmount } = render(<App />);
    expect(await screen.findByText('正在从 Codex 读取额度…')).toBeTruthy();
    unmount();

    prepareBridge({
      ...readySnapshot,
      status: 'stale',
      message: 'authInvalid',
      quotaWindows: [],
      extraCredits: { balance: '5.75', hasCredits: true, unlimited: false },
    });
    const staleView = render(<App />);
    expect(await screen.findByText('展示上次数据')).toBeTruthy();
    expect(screen.getByText('Codex 登录已失效，请重新登录。')).toBeTruthy();
    expect(screen.getByText(/更新于 .* · 5 分钟后重试/)).toBeTruthy();
    expect(screen.getByText('额外额度 · 5.75')).toBeTruthy();
    staleView.unmount();

    prepareBridge({ ...loadingSnapshot, status: 'error', message: 'authMissing' });
    render(<App />);
    expect(await screen.findByText('无法读取用量')).toBeTruthy();
    expect(screen.getByText('未找到 Codex 登录信息，请先登录 Codex。')).toBeTruthy();
  });

  it('loads English settings and localizes content, controls, dates, tooltips, and ARIA labels', async () => {
    prepareBridge(
      {
        ...readySnapshot,
        quotaWindows: readySnapshot.quotaWindows.map((quotaWindow) => ({ ...quotaWindow, label: null })),
      },
      enSettings,
    );
    render(<App />);

    expect(await screen.findByText('Codex Usage')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Codex Usage' })).toBeTruthy();
    expect(screen.getByText('Weekly limit')).toBeTruthy();
    expect(screen.getByText(/Updated .* · Refresh in 5 min/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Refresh usage' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open settings' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide to tray' })).toBeTruthy();
    expect(
      screen
        .getAllByRole('button')
        .slice(0, 4)
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Refresh usage', 'Switch viewed account', 'Open settings', 'Hide to tray']);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('region', { name: 'Quota windows' })).toBeTruthy();
    expect(screen.getByLabelText('Usage service online')).toBeTruthy();
    expect(document.documentElement.lang).toBe('en');
  });

  it('applies language changes received from the settings event', async () => {
    let settingsHandler: ((settings: Settings) => void) | undefined;
    prepareBridge(readySnapshot, zhSettings);
    bridgeMocks.listenForSettings.mockImplementation(async (handler: (settings: Settings) => void) => {
      settingsHandler = handler;
      return () => undefined;
    });
    render(<App />);

    expect(await screen.findByRole('button', { name: '刷新用量' })).toBeTruthy();
    await act(async () => settingsHandler?.(enSettings));
    expect(await screen.findByRole('button', { name: 'Refresh usage' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('en');
  });

  it('registers every listener before initial reads and keeps events emitted as reads begin', async () => {
    let dashboardHandler: ((snapshot: DashboardSnapshot) => void) | undefined;
    let settingsHandler: ((settings: Settings) => void) | undefined;
    let updateHandler: ((info: AppUpdateInfo) => void) | undefined;
    const newerUpdate: AppUpdateInfo = {
      currentVersion: '0.2.6',
      latestVersion: '0.2.7',
      updateAvailable: true,
      checkedAt: '2030-01-04T12:00:00Z',
    };
    prepareBridge(loadingSnapshot, zhSettings);
    bridgeMocks.listenForDashboard.mockImplementation(
      async (handler: (snapshot: DashboardSnapshot) => void) => {
        dashboardHandler = handler;
        return () => undefined;
      },
    );
    bridgeMocks.listenForSettings.mockImplementation(async (handler: (settings: Settings) => void) => {
      settingsHandler = handler;
      return () => undefined;
    });
    bridgeMocks.listenForAppUpdate.mockImplementation(async (handler: (info: AppUpdateInfo) => void) => {
      updateHandler = handler;
      return () => undefined;
    });
    bridgeMocks.getDashboard.mockImplementation(async () => {
      dashboardHandler?.(readySnapshot);
      return loadingSnapshot;
    });
    bridgeMocks.getSettings.mockImplementation(async () => {
      settingsHandler?.(enSettings);
      return zhSettings;
    });
    bridgeMocks.getAppUpdateInfo.mockImplementation(async () => {
      updateHandler?.(newerUpdate);
      return {
        currentVersion: '0.2.6',
        latestVersion: '0.2.6',
        updateAvailable: false,
        checkedAt: null,
      };
    });

    render(<App />);

    expect(await screen.findByText('j***@example.com · Plus')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Refresh usage' })).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: 'Version v0.2.7 is available; open Update settings' }),
    ).toBeTruthy();
    const lastListenerCall = Math.max(
      bridgeMocks.listenForDashboard.mock.invocationCallOrder[0],
      bridgeMocks.listenForSettings.mock.invocationCallOrder[0],
      bridgeMocks.listenForAppUpdate.mock.invocationCallOrder[0],
    );
    const firstReadCall = Math.min(
      bridgeMocks.getDashboard.mock.invocationCallOrder[0],
      bridgeMocks.getSettings.mock.invocationCallOrder[0],
      bridgeMocks.getAppUpdateInfo.mock.invocationCallOrder[0],
    );
    expect(lastListenerCall).toBeLessThan(firstReadCall);
  });

  it('retains working subscriptions and quota data when optional IPC channels fail', async () => {
    const removeDashboardListener = vi.fn();
    const removeUpdateListener = vi.fn();
    prepareBridge();
    bridgeMocks.listenForDashboard.mockResolvedValue(removeDashboardListener);
    bridgeMocks.listenForSettings.mockRejectedValue(new Error('settings listener failed'));
    bridgeMocks.listenForAppUpdate.mockResolvedValue(removeUpdateListener);
    bridgeMocks.getAppUpdateInfo.mockRejectedValueOnce(new Error('updates unavailable'));

    const { unmount } = render(<App />);
    expect(await screen.findByText('j***@example.com · Plus')).toBeTruthy();
    expect(screen.getByText('72%')).toBeTruthy();
    expect(removeDashboardListener).not.toHaveBeenCalled();
    expect(removeUpdateListener).not.toHaveBeenCalled();
    expect(bridgeMocks.getSettings).toHaveBeenCalledTimes(1);
    unmount();
    expect(removeDashboardListener).toHaveBeenCalledTimes(1);
    expect(removeUpdateListener).toHaveBeenCalledTimes(1);
  });

  it('keeps the newer account event if an older manual refresh returns late', async () => {
    let receive!: (snapshot: DashboardSnapshot) => void;
    let finish!: (snapshot: DashboardSnapshot) => void;
    prepareBridge({ ...readySnapshot, accountId: 'selected' });
    bridgeMocks.useAccounts.mockReturnValue({
      selectedId: 'selected',
      accounts: [{ id: 'selected', enabled: true, dashboard: readySnapshot }],
    });
    bridgeMocks.listenForDashboard.mockImplementation(async (handler) => {
      receive = handler;
      return () => {};
    });
    bridgeMocks.refreshDashboard.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: '刷新用量' }));
    await act(async () => {
      receive({ ...readySnapshot, accountId: 'selected', planLabel: 'Pro' });
      receive({ ...readySnapshot, accountId: 'other', planLabel: 'Free' });
      finish({ ...readySnapshot, accountId: 'selected' });
    });
    expect(screen.getByText('j***@example.com · Pro')).toBeTruthy();
  });

  it.each([true, false])(
    'only supersedes the initial read if manual refresh succeeds (%s)',
    async (succeeds) => {
      let finish!: (snapshot: DashboardSnapshot) => void;
      prepareBridge();
      bridgeMocks.getDashboard.mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      if (succeeds)
        bridgeMocks.refreshDashboard.mockResolvedValueOnce({ ...readySnapshot, planLabel: 'Pro' });
      else bridgeMocks.refreshDashboard.mockRejectedValueOnce(new Error('localBridge'));
      render(<App />);
      await waitFor(() => expect(bridgeMocks.getDashboard).toHaveBeenCalled());
      fireEvent.click(await screen.findByRole('button', { name: '刷新用量' }));
      await screen.findByText(succeeds ? 'j***@example.com · Pro' : '刷新请求未完成，请稍后重试。');
      await act(async () => finish(readySnapshot));
      expect(screen.getByText(succeeds ? 'j***@example.com · Pro' : 'j***@example.com · Plus')).toBeTruthy();
    },
  );

  it('offers manual refresh without a retry countdown while monitoring is paused', async () => {
    prepareBridge({ ...loadingSnapshot, status: 'error', message: 'network', nextRefreshAt: null });
    bridgeMocks.useAccounts.mockReturnValue({
      selectedId: 'paused',
      accounts: [{ id: 'paused', enabled: false, dashboard: readySnapshot }],
      loadState: 'ready',
    });
    render(<App />);
    await screen.findByText('无法连接用量服务。');
    expect(screen.getByText('后台监测已暂停')).toBeTruthy();
    expect(screen.queryByText(/后重试/)).toBeNull();
    await act(async () => screen.getByRole('button', { name: '刷新用量' }).click());
    expect(bridgeMocks.refreshDashboard).toHaveBeenCalledWith('paused');
  });

  it('shows the actual retry time without inventing a last successful update', async () => {
    prepareBridge({
      ...loadingSnapshot,
      status: 'error',
      message: 'network',
      nextRefreshAt: '2030-01-04T12:00:37Z',
    });
    render(<App />);
    expect(await screen.findByText('无法连接用量服务。')).toBeTruthy();
    expect(screen.getByText('37秒后重试')).toBeTruthy();
    expect(screen.queryByText(/更新于/)).toBeNull();
  });

  it('routes an empty account list to Accounts and does not enable refresh', async () => {
    prepareBridge({ ...loadingSnapshot, status: 'error', message: 'authMissing' });
    bridgeMocks.useAccounts.mockReturnValue({ selectedId: null, accounts: [], loadState: 'ready' });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: '打开账号管理' }));
    expect(bridgeMocks.openSettingsWindow).toHaveBeenCalledWith('accounts');
    expect((screen.getByRole('button', { name: '刷新用量' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText('暂无可显示的额度窗口')).toBeNull();
  });

  it('shows quit when close-to-tray is disabled', async () => {
    await renderLoaded({ ...enSettings, minimizeToTrayOnClose: false });
    fireEvent.click(await screen.findByRole('button', { name: 'Quit app' }));
    expect(windowMocks.close).toHaveBeenCalledTimes(1);
  });

  it('uses a localized generic message for an unknown dashboard error code', async () => {
    prepareBridge({
      ...loadingSnapshot,
      status: 'error',
      message: 'futureErrorCode' as unknown as DashboardSnapshot['message'],
    });
    const { unmount } = render(<App />);
    expect(await screen.findByText('暂时无法读取用量，请稍后重试。')).toBeTruthy();
    unmount();

    prepareBridge({
      ...loadingSnapshot,
      status: 'error',
      message: 'toString' as unknown as DashboardSnapshot['message'],
    });
    const prototypeKeyView = render(<App />);
    expect(await screen.findByText('暂时无法读取用量，请稍后重试。')).toBeTruthy();
    prototypeKeyView.unmount();

    prepareBridge(
      {
        ...loadingSnapshot,
        status: 'error',
        message: 'futureErrorCode' as unknown as DashboardSnapshot['message'],
      },
      enSettings,
    );
    render(<App />);
    expect(await screen.findByText('Unable to read usage right now. Try again later.')).toBeTruthy();
  });

  it('shows the masked account, plan, refresh countdown, and no legacy success title', async () => {
    await renderLoaded();

    expect(screen.getByText('j***@example.com · Plus')).toBeTruthy();
    expect(screen.getByText(/更新于 .* · 5 分钟后刷新/)).toBeTruthy();
    expect(screen.queryByText('数据已更新')).toBeNull();
  });

  it('shows only reliable long-cycle forecasts in an ordered, three-line footer', async () => {
    // 与下方耗尽时刻使用同一本地时区，避免 UTC 运行器产生不同的提前时长。
    const baseWindow = {
      ...readySnapshot.quotaWindows[0],
      startAt: '2030-01-01T08:00:00',
      resetAt: '2030-01-08T08:00:00',
    };
    const forecast = {
      status: 'lastsUntilReset' as const,
      exhaustsAt: null,
      sampleCount: 6,
      observedSpanSeconds: 3_600,
      consumedPercent: 4,
    };
    prepareBridge({
      ...readySnapshot,
      quotaWindows: [
        { ...baseWindow, id: 'weekly', label: '周限额', forecast },
        { ...baseWindow, id: 'short', label: '短周期限额', showPaceMarker: false, forecast },
        {
          ...baseWindow,
          id: 'monthly',
          label: '月限额',
          forecast: { ...forecast, status: 'exhaustsBeforeReset', exhaustsAt: '2030-01-07T10:30:00' },
        },
        { ...baseWindow, id: 'stable', label: '稳定额度', forecast: { ...forecast, status: 'stable' } },
        {
          ...baseWindow,
          id: 'invalid',
          label: '无效预测',
          forecast: { ...forecast, status: 'exhaustsBeforeReset', exhaustsAt: 'invalid' },
        },
        { ...baseWindow, id: 'invalid-cycle', label: '无效周期', startAt: 'invalid', forecast },
        { ...baseWindow, id: 'expired', label: '已过期', resetAt: '2030-01-04T12:00:00Z', forecast },
        { ...baseWindow, id: 'future', label: '未开始', startAt: '2030-01-04T12:00:01Z', forecast },
        {
          ...baseWindow,
          id: 'inverted-cycle',
          label: '倒置周期',
          startAt: '2030-01-09T00:00:00Z',
          resetAt: '2030-01-08T00:00:00Z',
          forecast,
        },
        { ...baseWindow, id: 'annual', label: '年限额', forecast },
        {
          ...baseWindow,
          id: 'quarterly',
          label: '季度限额',
          forecast: { ...forecast, status: 'exhaustsBeforeReset', exhaustsAt: '2030-01-07T11:45:00' },
        },
      ],
    });
    const { container } = render(<App />);
    await screen.findByText('j***@example.com · Plus');

    const suggestions = screen.getByRole('region', { name: '额度预测建议' });
    const suggestionRows = Array.from(suggestions.querySelectorAll('[data-forecast-suggestion]'));
    expect(suggestionRows.map((row) => row.textContent)).toEqual([
      '建议（周限额）：预计可撑到重置',
      '建议（月限额）：预计 01/07 10:30 耗尽',
      '建议（年限额）：预计可撑到重置',
      '建议（季度限额）：预计 01/07 11:45 耗尽',
    ]);
    expect(getComputedStyle(suggestions).height).toBe('76px');
    expect(getComputedStyle(suggestions).overflowY).toBe('auto');
    expect(getComputedStyle(suggestionRows[0]).whiteSpace).toBe('nowrap');
    fireEvent.mouseOver(suggestionRows[1]);
    expect((await screen.findByRole('tooltip')).textContent).toMatch(
      /^建议（月限额）：预计 01\/07 10:30 耗尽（约 .*比重置提前 21小时30分）$/,
    );
    expect(screen.queryByText(/建议（短周期限额）/)).toBeNull();
    expect(screen.queryByText(/建议（稳定额度）/)).toBeNull();
    expect(screen.queryByText(/建议（无效预测）/)).toBeNull();
    expect(screen.queryByText(/建议（无效周期）/)).toBeNull();
    expect(screen.queryByText(/建议（倒置周期）/)).toBeNull();

    const weeklyCard = within(container.querySelector('article[aria-label^="周限额"]')!);
    expect(weeklyCard.queryByText('预计可撑到重置')).toBeNull();
    expect(weeklyCard.getByText(/建议 ≥ \d+%/)).toBeTruthy();
  });

  it('removes the fixed forecast footer when a dashboard event clears forecasts', async () => {
    let dashboardHandler: ((snapshot: DashboardSnapshot) => void) | undefined;
    const forecast = {
      status: 'lastsUntilReset' as const,
      exhaustsAt: null,
      sampleCount: 6,
      observedSpanSeconds: 3_600,
      consumedPercent: 4,
    };
    const forecastSnapshot = {
      ...readySnapshot,
      quotaWindows: readySnapshot.quotaWindows.map((quotaWindow) => ({ ...quotaWindow, forecast })),
    };
    prepareBridge(forecastSnapshot);
    bridgeMocks.listenForDashboard.mockImplementation(
      async (handler: (snapshot: DashboardSnapshot) => void) => {
        dashboardHandler = handler;
        return () => undefined;
      },
    );
    render(<App />);

    expect(await screen.findByRole('region', { name: '额度预测建议' })).toBeTruthy();
    await act(async () => dashboardHandler?.(readySnapshot));
    expect(screen.queryByRole('region', { name: '额度预测建议' })).toBeNull();
  });

  it('falls back to the plan summary when Rust has no masked email', async () => {
    prepareBridge({ ...readySnapshot, accountEmailMasked: null });
    render(<App />);

    expect(await screen.findByText('Plus')).toBeTruthy();
    expect(screen.queryByText('null · Plus')).toBeNull();
  });

  it.each([
    ['system', 'light'],
    ['light', 'light'],
    ['dark', 'dark'],
  ] as const)('applies the %s theme', async (theme, expectedMode) => {
    await renderLoaded({ ...zhSettings, theme });
    await waitFor(() => expect(screen.getByRole('main').getAttribute('data-theme-mode')).toBe(expectedMode));
  });

  it('disables the top refresh icon until a manual refresh completes', async () => {
    await renderLoaded();
    let finishRefresh: ((snapshot: DashboardSnapshot) => void) | undefined;
    bridgeMocks.refreshDashboard.mockImplementation(
      () =>
        new Promise<DashboardSnapshot>((resolve) => {
          finishRefresh = resolve;
        }),
    );

    const refreshButton = screen.getByRole('button', { name: '刷新用量' }) as HTMLButtonElement;
    fireEvent.click(refreshButton);
    await waitFor(() => expect(refreshButton.disabled).toBe(true));

    await act(async () => finishRefresh?.(readySnapshot));
    await waitFor(() => expect(refreshButton.disabled).toBe(false));
  });

  it('requests settings activation for every settings button click', async () => {
    await renderLoaded();

    const settingsButton = screen.getByRole('button', { name: '打开设置' });
    fireEvent.click(settingsButton);
    fireEvent.click(settingsButton);

    await waitFor(() => expect(bridgeMocks.openSettingsWindow).toHaveBeenCalledTimes(2));
    expect(bridgeMocks.openSettingsWindow).toHaveBeenNthCalledWith(1, undefined);
    expect(bridgeMocks.openSettingsWindow).toHaveBeenNthCalledWith(2, undefined);
  });

  it('marks the size as manual only when the user starts a resize drag', async () => {
    const { container } = await renderLoaded();

    const eastEdge = container.querySelector('[data-resize-direction="East"]');
    expect(eastEdge).toBeTruthy();
    fireEvent.mouseDown(eastEdge!);

    expect(bridgeMocks.markMainSizeManual).toHaveBeenCalledTimes(1);
    expect(windowMocks.startResizeDragging).toHaveBeenCalledWith('East');
  });

  it('shows a feedback message when opening the settings window fails', async () => {
    await renderLoaded();
    bridgeMocks.openSettingsWindow.mockRejectedValueOnce(new Error('unavailable'));

    fireEvent.click(screen.getByRole('button', { name: '打开设置' }));
    expect(await screen.findByText('无法打开设置窗口，请稍后重试。')).toBeTruthy();
    expect(screen.getByRole('button', { name: '关闭' })).toBeTruthy();
  });

  it('localizes manual-refresh failures without exposing the raw bridge error', async () => {
    await renderLoaded(enSettings);
    bridgeMocks.refreshDashboard.mockRejectedValueOnce(new Error('private raw bridge detail'));

    fireEvent.click(screen.getByRole('button', { name: 'Refresh usage' }));
    expect(await screen.findByText('The refresh did not complete. Try again later.')).toBeTruthy();
    expect(screen.queryByText('private raw bridge detail')).toBeNull();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });

  it('maps a startup bridge failure to the stable localized bridge error', async () => {
    prepareBridge(readySnapshot, enSettings);
    bridgeMocks.getDashboard.mockRejectedValueOnce(new Error('private local path'));

    render(<App />);

    expect(
      await screen.findByText(
        'Unable to connect to the local usage service. Launch this page from the CodexUsageBar desktop app.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('private local path')).toBeNull();
  });

  it('shows a persistent top-right update icon and opens settings on demand', async () => {
    let updateHandler: ((info: AppUpdateInfo) => void) | undefined;
    prepareBridge();
    bridgeMocks.listenForAppUpdate.mockImplementation(async (handler: (info: AppUpdateInfo) => void) => {
      updateHandler = handler;
      return () => undefined;
    });
    render(<App />);
    await screen.findByText('j***@example.com · Plus');
    await act(async () => {
      updateHandler?.({
        currentVersion: '0.2.6',
        latestVersion: '0.2.7',
        updateAvailable: true,
        checkedAt: '2030-01-04T12:00:00Z',
      });
    });
    const updateButton = await screen.findByRole('button', { name: '发现新版本 v0.2.7，打开更新设置' });
    expect(screen.getByRole('status').textContent).toBe('发现新版本 v0.2.7，可打开更新设置');
    expect(screen.queryByText('发现新版本 v0.2.7，可在设置中下载并验证签名。')).toBeNull();
    fireEvent.click(updateButton);
    await waitFor(() => expect(bridgeMocks.openSettingsWindow).toHaveBeenCalledWith('about'));
    expect(screen.getByRole('button', { name: '发现新版本 v0.2.7，打开更新设置' })).toBeTruthy();

    await act(async () => {
      updateHandler?.({
        currentVersion: '0.2.7',
        latestVersion: '0.2.7',
        updateAvailable: false,
        checkedAt: '2030-01-04T12:01:00Z',
      });
    });
    expect(screen.queryByRole('button', { name: '发现新版本 v0.2.7，打开更新设置' })).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('restores a pending update icon from the startup snapshot', async () => {
    prepareBridge();
    bridgeMocks.getAppUpdateInfo.mockResolvedValue({
      currentVersion: '0.2.6',
      latestVersion: '0.2.7',
      updateAvailable: true,
      checkedAt: '2030-01-04T12:00:00Z',
    });

    render(<App />);

    expect(await screen.findByRole('button', { name: '发现新版本 v0.2.7，打开更新设置' })).toBeTruthy();
  });

  it('does not let an older startup snapshot overwrite a newer update event', async () => {
    let updateHandler: ((info: AppUpdateInfo) => void) | undefined;
    let finishUpdateLookup: ((info: AppUpdateInfo) => void) | undefined;
    prepareBridge();
    bridgeMocks.getAppUpdateInfo.mockImplementation(
      () =>
        new Promise<AppUpdateInfo>((resolve) => {
          finishUpdateLookup = (info) => resolve(info);
        }),
    );
    bridgeMocks.listenForAppUpdate.mockImplementation(async (handler: (info: AppUpdateInfo) => void) => {
      updateHandler = handler;
      return () => undefined;
    });
    render(<App />);
    await waitFor(() => expect(updateHandler).toBeTypeOf('function'));

    await act(async () => {
      updateHandler?.({
        currentVersion: '0.2.6',
        latestVersion: '0.2.6',
        updateAvailable: false,
        checkedAt: '2030-01-04T12:01:00Z',
      });
      finishUpdateLookup?.({
        currentVersion: '0.2.6',
        latestVersion: '0.2.7',
        updateAvailable: true,
        checkedAt: '2030-01-04T12:00:00Z',
      });
    });

    await screen.findByText('j***@example.com · Plus');
    expect(screen.queryByRole('button', { name: '发现新版本 v0.2.7，打开更新设置' })).toBeNull();
  });
});

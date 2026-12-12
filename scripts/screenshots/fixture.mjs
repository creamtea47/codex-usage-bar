// Used only by capture-ui.mjs. No imports from native SDKs, no filesystem or external traffic.
import { defaultSettings } from '../../src/features/settings/defaultSettings.ts';
import { version } from '../../package.json';

const options = new globalThis.URLSearchParams(globalThis.location.search);
const zh = options.get('lang') === 'zh';
const failed = options.has('offline');
const label = options.get('window');
const time = (seconds) => new Date(Date.now() + seconds * 1000).toISOString();
const day = 86400;
const email = 'demo@example.com';
const credits = { balance: '5.75', hasCredits: true, unlimited: false };
const forecast = {
  status: 'lastsUntilReset',
  sampleCount: 25,
  observedSpanSeconds: 21600,
  consumedPercent: 2,
  exhaustsAt: null,
};
const quotaWindows = [
  {
    id: 'short',
    windowSeconds: 18000,
    fallbackLabel: 'fiveHour',
    remainingPercent: 68,
    resetAfterSeconds: 10800,
  },
  {
    id: 'long',
    windowSeconds: 7 * day,
    fallbackLabel: 'weekly',
    remainingPercent: 93,
    resetAfterSeconds: 5 * day,
  },
].map((q) => ({
  ...q,
  label: null,
  usedPercent: 100 - q.remainingPercent,
  startAt: time(q.resetAfterSeconds - q.windowSeconds),
  resetAt: time(q.resetAfterSeconds),
  showPaceMarker: true,
  forecast: null,
}));
const dashboard = {
  accountId: 'demo',
  status: failed ? 'stale' : 'ready',
  message: failed ? 'network' : null,
  refreshedAt: time(failed ? -120 : -2),
  nextRefreshAt: time(failed ? 30 : 58),
  accountEmailMasked: 'd***@example.com',
  planLabel: 'plus',
  quotaWindows,
  extraCredits: options.has('extra') ? credits : null,
};
const examplePath = '/Users/demo/.codex/auth.json';
const account = {
  id: 'demo',
  label: zh ? '工作账号' : 'Work',
  enabled: true,
  boundToCodex: true,
  authStatus: 'ready',
  autoContinue: true,
  model: null,
  canRefresh: true,
  expiresAt: time(3600),
  dashboard,
  details: {
    email,
    name: null,
    loginProvider: 'ChatGPT',
    userId: null,
    accountId: null,
    planType: 'plus',
    identitySource: 'usage',
    planSource: 'usage',
    credentialObservedAt: time(-600),
    usageObservedAt: time(-2),
    subscriptionStartedAt: time(-7 * day),
    subscriptionEndsAt: time(23 * day),
    subscriptionCheckedAt: time(-600),
    managedAuthPath: examplePath,
    resetCredits: { available: 2, applicable: 1 },
    extraCredits: credits,
    models: [],
  },
};
const settings = {
  ...defaultSettings,
  language: zh ? 'zh-CN' : 'en',
  theme: options.get('theme') ?? 'light',
  quotaAutoContinueEnabled: true,
  autoLightweight: true,
  silentStartup: true,
  notifications: { ...defaultSettings.notifications, enabled: true, quietHoursEnabled: true },
};

const points = Array.from({ length: 97 }, (_, i) => ({
  sampledAt: time((i - 96) * 900),
  remainingPercent: 97 - [12, 57, 78, 93].filter((step) => i >= step).length,
  suggestedRemainingPercent: Math.round(((6 - i / 96) / 7) * 100),
  breakBefore: false,
}));
function history(request) {
  return {
    request,
    accountId: 'demo',
    historyEnabled: true,
    storageStatus: 'ready',
    appliedStartAt: time(-day),
    appliedEndAtExclusive: time(0),
    availableStartAt: time(-2 * day),
    availableEndAt: time(0),
    truncatedByRetention: false,
    bucketSeconds: null,
    sampleCount: points.length,
    earliestSampleAt: time(-day),
    latestSampleAt: time(0),
    series: [
      {
        windowId: 'long',
        windowSeconds: 7 * day,
        fallbackLabel: 'weekly',
        currentRemainingPercent: 93,
        todayConsumedPercent: 3,
        currentResetAt: time(5 * day),
        forecast,
        points,
      },
    ],
  };
}
export const getCurrentWindow = () => ({
  label,
  setTheme: async () => {},
  setBackgroundColor: async () => {},
});
export const listen = async () => () => {};
const unsupported = () => {
  throw new Error('Write or external action attempted during screenshot capture');
};
export const writeText = unsupported;
export const openUrl = unsupported;
export async function invoke(command, args) {
  switch (command) {
    case 'get_settings':
      return settings;
    case 'get_accounts':
      return {
        selectedId: account.id,
        accounts: [account],
        codexLogin: {
          path: examplePath,
          storage: 'file',
          status: 'matched',
          matchedAccountId: account.id,
          email,
          checkedAt: time(-2),
          bindingMatches: true,
        },
      };
    case 'get_dashboard':
      return dashboard;
    case 'get_reset_credit_details':
      return {
        accountId: 'demo',
        status: 'ready',
        checkedAt: time(-2),
        fetchedAt: time(-2),
        errorCode: null,
        credits: [2, 6].map((days) => ({
          expiresAt: time(days * day),
          status: 'available',
          supportedByPlan: true,
        })),
      };
    case 'get_app_update_info':
      return {
        currentVersion: version,
        latestVersion: version,
        checkedAt: time(-3600),
        updateAvailable: false,
      };
    case 'get_autostart':
      return true;
    case 'account_login_pending':
      return false;
    case 'get_lightweight_measurement':
      return null;
    case 'get_usage_history':
      return history(args.request);
    case 'get_usage_analytics':
      return [
        {
          cycleId: 'weekly-demo',
          startAt: time(-2 * day),
          endAt: time(0),
          resetAt: time(5 * day),
          firstRemainingPercent: 100,
          lastRemainingPercent: 93,
          consumedPercent: 7,
          durationSeconds: 2 * day,
          sampleCount: 193,
          partial: false,
          outsideChartRange: true,
          current: true,
          firstExhaustedAt: null,
          bucketSeconds: 0,
          forecast,
        },
      ];
    case 'get_quota_auto_continue_status':
      return {
        accountId: 'demo',
        enabled: true,
        phase: 'scheduled',
        targetResetAt: time(5 * day),
        nextAttemptAt: time(5 * day),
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
    default:
      throw new Error('Unexpected IPC: ' + command);
  }
}

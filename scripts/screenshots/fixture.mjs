// Used only by capture-ui.mjs. No imports from native SDKs, no filesystem or external traffic.
import { defaultSettings } from '../../src/features/settings/defaultSettings.ts';
import { version } from '../../package.json';

const options = new globalThis.URLSearchParams(globalThis.location.search);
const zh = options.get('lang') === 'zh';
const failed = options.has('offline');
const label = options.get('window');
const time = (seconds) => new Date(Date.now() + seconds * 1000).toISOString();
const day = 86400;
const preview = options.has('preview');
const email = preview ? 'lin@example.com' : 'demo@example.com';
const credits = { balance: '5.75', hasCredits: true, unlimited: false };
const forecast = {
  status: 'exhaustsBeforeReset',
  sampleCount: 73,
  observedSpanSeconds: 21600,
  consumedPercent: 35,
  exhaustsAt: time(171 * 60),
};
const weeklyReset = 6 * day + 10 * 3600 + 39 * 60;
const quotaWindows = (
  preview
    ? [
        {
          id: 'long',
          windowSeconds: 7 * day,
          fallbackLabel: 'weekly',
          remainingPercent: 17,
          resetAfterSeconds: weeklyReset,
        },
      ]
    : [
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
      ]
).map((q) => ({
  ...q,
  label: null,
  usedPercent: 100 - q.remainingPercent,
  startAt: time(q.resetAfterSeconds - q.windowSeconds),
  resetAt: time(q.resetAfterSeconds),
  showPaceMarker: true,
  forecast:
    label === 'main'
      ? null
      : preview
        ? forecast
        : q.id === 'short'
          ? {
              status: 'lastsUntilReset',
              exhaustsAt: null,
              sampleCount: 25,
              observedSpanSeconds: 7200,
              consumedPercent: 32,
            }
          : {
              status: 'stable',
              exhaustsAt: null,
              sampleCount: 73,
              observedSpanSeconds: 21600,
              consumedPercent: 1,
            },
}));
const dashboard = {
  accountId: 'demo',
  status: failed ? 'stale' : 'ready',
  message: failed ? 'network' : null,
  refreshedAt: time(failed ? -120 : preview ? 0 : -2),
  nextRefreshAt: time(failed ? 30 : 58),
  accountEmailMasked: 'd***@example.com',
  planLabel: preview ? 'prolite' : 'plus',
  quotaWindows,
  extraCredits: options.has('extra') ? credits : null,
};
const examplePath = '/Users/demo/.codex/auth.json';
const account = {
  id: 'demo',
  label: preview ? email : zh ? '工作账号' : 'Work',
  enabled: true,
  boundToCodex: true,
  authStatus: 'ready',
  canRefresh: true,
  expiresAt: time(3600),
  dashboard,
  details: {
    email,
    name: 'Lin',
    loginProvider: 'apple',
    userId: 'user-example0000000000000000007890',
    accountId: 'demo-1234-5678-90ab-000000000000',
    planType: dashboard.planLabel,
    identitySource: 'usage',
    planSource: 'usage',
    credentialObservedAt: time(-600),
    usageObservedAt: dashboard.refreshedAt,
    subscriptionStartedAt: time(-7 * day),
    subscriptionEndsAt: time(preview ? 5 * day + 3 * 3600 : 23 * day),
    subscriptionCheckedAt: time(preview ? -8 * day : -600),
    managedAuthPath:
      '/Users/demo/Library/Application Support/com.creamtea47.codexusagebar/accounts/example/auth.json',
    resetCredits: preview ? { available: 0, applicable: 0 } : { available: 2, applicable: 1 },
    extraCredits: preview ? { hasCredits: false, unlimited: false, balance: '0' } : credits,
    models: [{ id: 'example-model', available: true, availableAt: null }],
  },
};
const settings = {
  ...defaultSettings,
  language: zh ? 'zh-CN' : 'en',
  theme: options.get('theme') ?? 'light',
  autoLightweight: true,
  lightweightMinutes: 1,
  silentStartup: true,
  notifications: { ...defaultSettings.notifications, enabled: true, quietHoursEnabled: false },
};

// One weekly reset and two cycles. All samples and identifiers are fictitious.
const resetIndex = 128;
const levels = [
  [0, 49],
  [23, 46],
  [40, 31],
  [78, 24],
  [99, 12],
  [110, 0],
  [127, 0],
  [128, 100],
  [166, 99],
  [190, 78],
  [205, 74],
  [216, 52],
  [233, 42],
  [251, 38],
  [268, 21],
  [288, 17],
];
const points = Array.from({ length: 289 }, (_, i) => {
  const next = levels.findIndex(([index]) => index >= i);
  const [a, low] = levels[Math.max(0, next - 1)];
  const [b, high] = levels[next];
  const progress = (i - a) / Math.max(1, b - a);
  const remainingPercent = Math.round(
    low + (high - low) * (progress - Math.sin(progress * Math.PI * 2) * 0.07),
  );
  const offset = (i - 288) * 300;
  return {
    sampledAt: time(offset),
    remainingPercent,
    suggestedRemainingPercent: Math.round(
      (100 * ((i < resetIndex ? 0 : 7 * day) + weeklyReset - 7 * day - offset)) / (7 * day),
    ),
    breakBefore: i === resetIndex,
  };
});
const cycles = [
  {
    cycleId: 'weekly-demo',
    startAt: points[resetIndex].sampledAt,
    endAt: time(0),
    resetAt: time(weeklyReset),
    firstRemainingPercent: 100,
    lastRemainingPercent: 17,
    consumedPercent: 83,
    durationSeconds: (288 - resetIndex) * 300,
    sampleCount: 289 - resetIndex,
    partial: false,
    outsideChartRange: false,
    current: true,
    firstExhaustedAt: null,
    bucketSeconds: 0,
    forecast,
  },
  {
    cycleId: 'previous-demo',
    startAt: time(-2 * day),
    endAt: points[resetIndex - 1].sampledAt,
    resetAt: time(weeklyReset - 7 * day),
    firstRemainingPercent: 100,
    lastRemainingPercent: 0,
    consumedPercent: 100,
    durationSeconds: 2 * day + (resetIndex - 1 - 288) * 300,
    sampleCount: 288 + resetIndex,
    partial: false,
    outsideChartRange: true,
    current: false,
    firstExhaustedAt: points[110].sampledAt,
    bucketSeconds: 0,
    forecast: null,
  },
];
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
        currentRemainingPercent: 17,
        todayConsumedPercent: 83 + points[32].remainingPercent,
        currentResetAt: time(weeklyReset),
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
        accounts: options.has('multi')
          ? [
              account,
              {
                ...account,
                id: 'other',
                enabled: false,
                label: 'Project',
                details: {
                  ...account.details,
                  email: 'very-long-synthetic-address-for-layout-check@example.com',
                },
              },
            ]
          : [account],
        codexLogin: {
          path: examplePath,
          storage: 'file',
          status: 'matched',
          matchedAccountId: account.id,
          email,
          checkedAt: time(0),
          bindingMatches: true,
        },
      };
    case 'get_dashboard':
      return dashboard;
    case 'get_reset_credit_details':
      return {
        accountId: 'demo',
        status: 'ready',
        checkedAt: time(0),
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
      return { status: 'ready', before: 256_700_000, after: 136_400_000, includesWebviews: true };
    case 'get_usage_history':
      return history(args.request);
    case 'get_usage_analytics':
      if (args.request.kind === 'cycles') return cycles;
      throw new Error('Unexpected analytics request');
    default:
      throw new Error('Unexpected IPC: ' + command);
  }
}

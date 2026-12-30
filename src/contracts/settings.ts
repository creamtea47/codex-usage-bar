export type Theme = 'system' | 'light' | 'dark';
export type Language = 'system' | 'zh-CN' | 'en';
/** 设置窗口仅允许上报固定脱敏故障码，禁止携带异常正文或用户数据。 */
export type SettingsUiFaultCode = 'trends-render-failed';
export interface Settings {
  autoLightweight: boolean;
  lightweightMinutes: number;
  alwaysOnTop: boolean;
  lockPosition: boolean;
  /** 默认拦截主窗口关闭并隐藏到系统托盘。 */
  silentStartup: boolean;
  minimizeToTrayOnClose: boolean;
  refreshIntervalSeconds: number;
  theme: Theme;
  language: Language;
  notifications: NotificationSettings;
  historyEnabled: boolean;
  /** 自动检查只读取公开 HTTPS 更新清单；不会自动下载、安装或重启。 */
  autoCheckUpdates: boolean;
}

export interface NotificationSettings {
  enabled: boolean;
  lowQuotaEnabled: boolean;
  lowQuotaThresholdPercent: number;
  paceEnabled: boolean;
  paceDeficitThresholdPercent: number;
  resetEnabled: boolean;
  resetCreditEnabled: boolean;
  resetCreditExpiryEnabled: boolean;
  resetCreditExpiryDays: number;
  /** Zero means one alert per expiry. Otherwise use 1–23 hours or 1–30 whole days. */
  resetCreditExpiryRepeatHours: number;
  extraCreditEnabled: boolean;
  connectionEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export type NotificationPermission = 'granted' | 'denied' | 'prompt' | 'unavailable';

export interface NotificationEnableResult {
  enabled: boolean;
  permission: NotificationPermission;
  settings: Settings;
}

/** Process memory in bytes, measured on either side of releasing the hidden windows. */
export interface LightweightMeasurement {
  status: 'ready' | 'measuring' | 'interrupted' | 'unavailable';
  before: number | null;
  after: number | null;
  includesWebviews: boolean;
}

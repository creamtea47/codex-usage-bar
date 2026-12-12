import { SwitchRow } from '@/shared/SwitchRow';
import { Box, Divider, Paper, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';

import { type Settings } from '@/contracts/settings';

import type { usePreferences } from './usePreferences';
type Preferences = ReturnType<typeof usePreferences>;

interface Props {
  settings: Settings;
  settingsControlsDisabled: boolean;
  updateSettings: Preferences['updateSettings'];
  autostart: boolean;
  autostartLoaded: boolean;
  isChangingAutostart: boolean;
  updateAutostart: (enabled: boolean) => Promise<void>;
}
export function StartupSettings({
  settings,
  settingsControlsDisabled,
  updateSettings,
  autostart,
  autostartLoaded,
  isChangingAutostart,
  updateAutostart,
}: Props) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <Box>
        <Typography component="h1" variant="h5" sx={{ fontWeight: 800 }}>
          {t('settings.startup.title')}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t('settings.startup.subtitle')}
        </Typography>
      </Box>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={1.5} divider={<Divider />}>
          <SwitchRow
            label={t('settings.startup.autostart')}
            detail={t('settings.startup.description')}
            checked={autostart}
            disabled={!autostartLoaded || isChangingAutostart}
            onChange={(enabled) => void updateAutostart(enabled)}
          />
          <SwitchRow
            label={t('settings.startup.silentStartup')}
            detail={t('settings.startup.silentStartupDescription')}
            checked={settings.silentStartup}
            disabled={settingsControlsDisabled}
            onChange={(enabled) => void updateSettings({ silentStartup: enabled })}
          />
          <SwitchRow
            label={t('settings.startup.minimizeToTrayOnClose')}
            detail={t('settings.startup.minimizeToTrayOnCloseDescription')}
            checked={settings.minimizeToTrayOnClose}
            disabled={settingsControlsDisabled}
            onChange={(enabled) => void updateSettings({ minimizeToTrayOnClose: enabled })}
          />
        </Stack>
      </Paper>
    </Stack>
  );
}

import { Divider, MenuItem, Paper, Select, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';

import type { Language, Settings } from '@/contracts/settings';
import { SwitchRow } from '@/shared/SwitchRow';
import { LightweightSettings } from './LightweightSettings';
import { ThemePreviews } from './ThemePreviews';
import type { usePreferences } from './usePreferences';

type Preferences = ReturnType<typeof usePreferences>;

interface Props {
  settings: Settings;
  settingsControlsDisabled: boolean;
  updateSettings: Preferences['updateSettings'];
  updateLanguage: Preferences['updateLanguage'];
}

export function DisplaySettings({
  settings,
  settingsControlsDisabled,
  updateSettings,
  updateLanguage,
}: Props) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.75}>
      <Typography component="h1" variant="h5" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
        {t('settings.display.title')}
      </Typography>
      <Paper variant="outlined" sx={{ px: 1.75, py: 1 }}>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700, mb: 0.75 }}>
          {t('settings.display.appearance')}
        </Typography>
        <ThemePreviews
          value={settings.theme}
          disabled={settingsControlsDisabled}
          onChange={(theme) => void updateSettings({ theme })}
        />
        <Divider sx={{ my: 1 }} />
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography id="language-label">{t('settings.display.language')}</Typography>
          <Select
            size="small"
            disabled={settingsControlsDisabled}
            labelId="language-label"
            value={settings.language}
            onChange={(event) => void updateLanguage(event.target.value as Language)}
            sx={{ width: 190, maxWidth: '70%', fontSize: 13, '& .MuiSelect-select': { py: 0.65 } }}
          >
            <MenuItem value="system">{t('settings.display.languageSystem')}</MenuItem>
            <MenuItem value="zh-CN">{t('settings.display.languageChinese')}</MenuItem>
            <MenuItem value="en">{t('settings.display.languageEnglish')}</MenuItem>
          </Select>
        </Stack>
      </Paper>
      <Paper variant="outlined" sx={{ px: 1.75, pt: 1, pb: 0.5 }}>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
          {t('settings.display.windowBehavior')}
        </Typography>
        <SwitchRow
          label={t('settings.display.alwaysOnTop')}
          checked={settings.alwaysOnTop}
          disabled={settingsControlsDisabled}
          onChange={(enabled) => void updateSettings({ alwaysOnTop: enabled })}
        />
        <Divider />
        <SwitchRow
          label={t('settings.display.lockPosition')}
          checked={settings.lockPosition}
          disabled={settingsControlsDisabled}
          onChange={(enabled) => void updateSettings({ lockPosition: enabled })}
        />
      </Paper>
      <LightweightSettings settings={settings} update={updateSettings} disabled={settingsControlsDisabled} />
    </Stack>
  );
}

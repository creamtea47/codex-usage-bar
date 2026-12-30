import InfoOutlined from '@mui/icons-material/InfoOutlined';
import { Alert, Box, Button, Divider, Paper, Stack, Tooltip, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { LightweightMeasurement, Settings } from '@/contracts/settings';
import { NumberStepper } from '@/shared/NumberStepper';
import { SwitchRow } from '@/shared/SwitchRow';
import { lightweightApi } from './lightweightApi';

interface Props {
  settings: Settings;
  disabled: boolean;
  update: (patch: Partial<Settings>) => Promise<boolean>;
}

function megabytes(bytes: number) {
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

function MemorySummary({ measurement }: { measurement: LightweightMeasurement }) {
  const { t } = useTranslation();
  const { status, before, after, includesWebviews } = measurement;
  if (status !== 'ready' || before === null || after === null) {
    return (
      <Typography variant="caption" color="text.secondary">
        {status === 'measuring'
          ? t('feature.liteMeasuring')
          : status === 'interrupted'
            ? t('feature.liteInterrupted')
            : t('feature.liteUnavailable')}
      </Typography>
    );
  }
  const scope = t(includesWebviews ? 'feature.liteIncludesWebviews' : 'feature.liteMainOnly');
  const saved = before - after;
  // A change smaller than half of 0.1 MB would round to zero on screen.
  const showDelta = Math.abs(saved) >= 50_000;
  return (
    <Stack
      direction="row"
      sx={{
        alignItems: 'center',
        flexWrap: 'wrap',
        columnGap: 1,
        rowGap: 0.5,
        color: 'text.secondary',
        fontSize: 12,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {t('feature.liteMemory')}
      <span>{megabytes(before)} → {megabytes(after)}</span>
      <Tooltip title={scope}>
        <Box component="span" role="img" aria-label={scope} tabIndex={0} sx={{ display: 'flex', cursor: 'help' }}>
          <InfoOutlined sx={{ fontSize: 15 }} />
        </Box>
      </Tooltip>
      {showDelta && (
        <Typography
          sx={{ ml: 'auto', color: saved > 0 ? 'success.main' : 'text.secondary', fontSize: 13, fontWeight: 650 }}
        >
          {t(saved > 0 ? 'feature.liteSaved' : 'feature.liteIncreased', { amount: megabytes(Math.abs(saved)) })}
        </Typography>
      )}
    </Stack>
  );
}

export function LightweightSettings({ settings, disabled, update }: Props) {
  const { t } = useTranslation();
  const [measurement, setMeasurement] = useState<LightweightMeasurement | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void lightweightApi
      .measurement()
      .then((value) => {
        if (active) setMeasurement(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return (
    <Paper variant="outlined" sx={{ px: 1.75, py: 1 }}>
      <Stack spacing={0.875} divider={<Divider />}>
        <Stack
          direction="row"
          sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}
        >
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
            {t('feature.liteMode')}
          </Typography>
          <Button
            size="small"
            variant="outlined"
            disabled={disabled}
            onClick={() => {
              setFailed(false);
              void lightweightApi.enter().catch(() => setFailed(true));
            }}
          >
            {t('feature.enterLite')}
          </Button>
        </Stack>
        <SwitchRow
          disabled={disabled}
          checked={settings.autoLightweight}
          onChange={(enabled) => void update({ autoLightweight: enabled })}
          label={t('feature.autoLite')}
          detail={t('feature.liteHelp')}
        />
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Typography>{t('feature.liteDelayTitle')}</Typography>
          <NumberStepper
            label={t('feature.liteDelay')}
            unit={t('feature.liteMinutes')}
            decrement={t('feature.liteDecrease')}
            increment={t('feature.liteIncrease')}
            value={settings.lightweightMinutes}
            min={1}
            max={1440}
            rejectOutOfRange
            disabled={disabled || !settings.autoLightweight}
            onSave={(lightweightMinutes) => update({ lightweightMinutes })}
          />
        </Stack>
        {measurement && <MemorySummary measurement={measurement} />}
        {failed && <Alert severity="error">{t('feature.failed')}</Alert>}
      </Stack>
    </Paper>
  );
}

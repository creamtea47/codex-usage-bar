import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import RemoveRoundedIcon from '@mui/icons-material/RemoveRounded';
import {
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Collapse,
  Divider,
  IconButton,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useId, useState } from 'react';
import { SwitchRow } from '@/shared/SwitchRow';
import { useTranslation } from 'react-i18next';
import type { NotificationSettings } from '@/contracts/settings';

type RuleKey = Extract<keyof NotificationSettings, `${string}Enabled`>;

export interface NotificationsPageProps {
  notifications: NotificationSettings;
  disabled: boolean;
  isSaving: boolean;
  isSendingTestNotification: boolean;
  onSetEnabled: (enabled: boolean) => Promise<void>;
  onUpdate: (partial: Partial<NotificationSettings>) => Promise<boolean>;
  onSendTest: () => Promise<void>;
}

interface NumberFieldProps {
  label: string;
  value: number;
  disabled: boolean;
  onSave: (value: number) => Promise<boolean>;
  stepper?: boolean;
}

/** Keep incomplete edits local. A rejected write always returns to the confirmed value. */
function NumberField({ label, value, disabled, onSave, stepper }: NumberFieldProps) {
  const { t } = useTranslation();
  const [edit, setEdit] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const min = stepper ? 1 : 0;
  const max = stepper ? 30 : 100;
  const save = async (text: string) => {
    if (pending || disabled || !text.trim() || !Number.isFinite(Number(text))) {
      setEdit(null);
      return;
    }
    const next = Math.min(max, Math.max(min, Math.round(Number(text))));
    if (next === value) {
      setEdit(null);
      return;
    }
    setEdit(String(next));
    setPending(true);
    try {
      await onSave(next);
    } finally {
      setPending(false);
      setEdit(null);
    }
  };
  const change = (delta: number) => (
    <IconButton
      size="small"
      aria-label={t(delta < 0 ? 'settings.notifications.decrement' : 'settings.notifications.increment')}
      onMouseDown={(event) => event.preventDefault()}
      disabled={disabled || pending || (delta < 0 ? value <= min : value >= max)}
      onClick={() => void save(String(Number(edit || value) + delta))}
    >
      {delta < 0 ? <RemoveRoundedIcon fontSize="small" /> : <AddRoundedIcon fontSize="small" />}
    </IconButton>
  );
  return (
    <TextField
      label={stepper ? undefined : label}
      size="small"
      type="number"
      value={edit ?? value}
      disabled={disabled || pending}
      onChange={(event) => setEdit(event.target.value)}
      onBlur={(event) => void save(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.target.blur();
        if (event.key === 'Escape') setEdit(null);
      }}
      sx={
        stepper
          ? {
              width: 119,
              '& input': {
                textAlign: 'center',
                px: 0,
                appearance: 'textfield',
                fontVariantNumeric: 'tabular-nums',
              },
              '& input::-webkit-inner-spin-button, & input::-webkit-outer-spin-button': {
                WebkitAppearance: 'none',
              },
            }
          : { width: '100%', maxWidth: 300 }
      }
      slotProps={{
        htmlInput: { 'aria-label': label, min, max, step: 1 },
        input: stepper ? { sx: { px: 0.5 }, startAdornment: change(-1), endAdornment: change(1) } : undefined,
      }}
    />
  );
}

function ExpiryOptions({
  notifications,
  disabled,
  onUpdate,
}: Pick<NotificationsPageProps, 'notifications' | 'disabled' | 'onUpdate'>) {
  const { t } = useTranslation();
  const repeat = notifications.resetCreditExpiryRepeatHours;
  return (
    <Box sx={{ mt: 1 }}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', columnGap: 2.5, rowGap: 1.5 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography variant="body2">{t('settings.notifications.lead')}</Typography>
          <NumberField
            stepper
            label={t('settings.notifications.leadDays')}
            disabled={disabled}
            value={notifications.resetCreditExpiryDays}
            onSave={(resetCreditExpiryDays) => onUpdate({ resetCreditExpiryDays })}
          />
          <Typography variant="body2">{t('settings.notifications.days')}</Typography>
        </Stack>
        <TextField
          select
          size="small"
          label={t('settings.notifications.repeat')}
          disabled={disabled}
          sx={{ minWidth: 144, flex: '1 1 auto', maxWidth: 220 }}
          value={repeat}
          slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
          onChange={(e) => void onUpdate({ resetCreditExpiryRepeatHours: Number(e.target.value) })}
        >
          <option value={0}>{t('settings.notifications.once')}</option>
          <optgroup label={t('settings.notifications.hourGroup')}>
            <option value={1}>{t('settings.notifications.everyHour')}</option>
            {Array.from({ length: 22 }, (_, i) => (
              <option key={i} value={i + 2}>
                {t('settings.notifications.hoursInterval', { n: i + 2 })}
              </option>
            ))}
          </optgroup>
          <optgroup label={t('settings.notifications.dayGroup')}>
            <option value={24}>{t('settings.notifications.everyDay')}</option>
            {Array.from({ length: 29 }, (_, i) => (
              <option key={i} value={(i + 2) * 24}>
                {t('settings.notifications.daysInterval', { n: i + 2 })}
              </option>
            ))}
          </optgroup>
        </TextField>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
        {t('settings.notifications.expiryHelp')}
      </Typography>
    </Box>
  );
}

export default function NotificationsPage({
  notifications: n,
  disabled,
  isSaving,
  isSendingTestNotification,
  onSetEnabled,
  onUpdate,
  onSendTest,
}: NotificationsPageProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const groupId = useId();
  const rule = (key: RuleKey, label: string, detail?: string) => (
    <SwitchRow
      label={label}
      detail={detail}
      checked={n[key]}
      disabled={disabled}
      onChange={(next) => void onUpdate({ [key]: next })}
    />
  );
  return (
    <Stack component="section" spacing={1.75} aria-labelledby="notifications-page-title">
      <Box>
        <Typography id="notifications-page-title" component="h1" variant="h5" sx={{ fontWeight: 800 }}>
          {t('settings.notifications.title')}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t('settings.notifications.subtitle')}
        </Typography>
      </Box>
      <Paper variant="outlined">
        <Box sx={{ px: 2, py: 1.4 }}>
          <SwitchRow
            label={t('settings.notifications.enabled')}
            detail={!n.enabled ? t('settings.notifications.enabledDescription') : undefined}
            checked={n.enabled}
            disabled={disabled}
            onChange={(next) => void onSetEnabled(next)}
          />
        </Box>
        <Divider />
        <ButtonBase
          aria-expanded={expanded}
          aria-controls={groupId}
          onClick={() => setExpanded(!expanded)}
          sx={{
            width: '100%',
            justifyContent: 'space-between',
            px: 2,
            py: 1.6,
            '&:hover, &:focus-visible': { bgcolor: 'action.hover' },
          }}
        >
          <Typography variant="body2" sx={{ fontWeight: 650 }}>
            {t('settings.notifications.quotaGroup')}
          </Typography>
          <ExpandMoreRoundedIcon sx={{ mr: 1, transform: expanded ? 'rotate(180deg)' : undefined }} />
        </ButtonBase>
        <Collapse in={expanded} id={groupId}>
          <Stack spacing={1.5} sx={{ px: 2, pb: 1.5 }}>
            {rule(
              'lowQuotaEnabled',
              t('settings.notifications.lowQuota'),
              t('settings.notifications.lowQuotaDescription'),
            )}
            <NumberField
              label={t('settings.notifications.lowQuotaThreshold')}
              value={n.lowQuotaThresholdPercent}
              disabled={disabled}
              onSave={(lowQuotaThresholdPercent) => onUpdate({ lowQuotaThresholdPercent })}
            />
            {rule(
              'paceEnabled',
              t('settings.notifications.pace'),
              t('settings.notifications.paceDescription'),
            )}
            <NumberField
              label={t('settings.notifications.paceThreshold')}
              value={n.paceDeficitThresholdPercent}
              disabled={disabled}
              onSave={(paceDeficitThresholdPercent) => onUpdate({ paceDeficitThresholdPercent })}
            />
            {rule(
              'resetEnabled',
              t('settings.notifications.reset'),
              t('settings.notifications.resetDescription'),
            )}
            {rule(
              'resetCreditEnabled',
              t('settings.notifications.resetCredit'),
              t('settings.notifications.resetCreditDescription'),
            )}
            {rule('extraCreditEnabled', t('feature.extraCreditEnabled'))}
          </Stack>
        </Collapse>
        <Divider />
        <Box
          sx={{
            px: 2,
            py: 1.25,
            bgcolor: n.resetCreditExpiryEnabled && n.enabled ? 'action.selected' : undefined,
          }}
        >
          {rule('resetCreditExpiryEnabled', t('settings.notifications.expiry'))}
          <Collapse in={n.resetCreditExpiryEnabled}>
            <ExpiryOptions
              notifications={n}
              disabled={disabled || !n.resetCreditExpiryEnabled}
              onUpdate={onUpdate}
            />
          </Collapse>
        </Box>
        <Divider />
        <Box sx={{ px: 2, py: 1.5 }}>
          {rule(
            'connectionEnabled',
            t('settings.notifications.network'),
            t('settings.notifications.networkHelp'),
          )}
        </Box>
        <Divider />
        <Box sx={{ px: 2, py: 1.5 }}>
          {rule(
            'quietHoursEnabled',
            t('settings.notifications.quietHours'),
            t('settings.notifications.quietHoursDescription'),
          )}
          <Collapse in={n.quietHoursEnabled}>
            <Stack direction="row" spacing={1.5} sx={{ pt: 1.75 }}>
              {(['quietHoursStart', 'quietHoursEnd'] as const).map((key) => (
                <TextField
                  key={key + n[key]}
                  fullWidth
                  type="time"
                  size="small"
                  label={t(
                    key === 'quietHoursStart'
                      ? 'settings.notifications.quietStart'
                      : 'settings.notifications.quietEnd',
                  )}
                  defaultValue={n[key]}
                  disabled={disabled || !n.quietHoursEnabled}
                  onBlur={async ({ target }) => {
                    const value = target.value;
                    if (value === n[key]) return;
                    if (!value || !(await onUpdate({ [key]: value }))) target.value = n[key];
                  }}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              ))}
            </Stack>
          </Collapse>
        </Box>
      </Paper>
      <Button
        disabled={disabled || !n.enabled || isSendingTestNotification || isSaving}
        startIcon={
          isSendingTestNotification ? (
            <CircularProgress color="inherit" size={16} />
          ) : (
            <NotificationsOutlinedIcon />
          )
        }
        sx={{ alignSelf: 'flex-start' }}
        variant="outlined"
        onClick={() => void onSendTest()}
      >
        {t('settings.notifications.test')}
      </Button>
    </Stack>
  );
}

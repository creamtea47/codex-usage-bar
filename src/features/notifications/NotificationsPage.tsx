import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import {
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Collapse,
  Divider,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { NotificationSettings } from '@/contracts/settings';
import { NumberStepper } from '@/shared/NumberStepper';
import { SwitchRow } from '@/shared/SwitchRow';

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

const panel = {
  px: 1.75,
  bgcolor: 'background.paper',
  borderColor: 'divider',
  borderRadius: '10px',
  '& .MuiTypography-body2': { fontSize: 14 },
};

const standaloneRule = {
  ...panel,
  py: 1.75,
  display: 'grid',
  '& .MuiTypography-body2': { fontSize: 15, fontWeight: 700 },
};

const optionRow = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: 1,
  py: 0.75,
  '& .MuiTypography-body2': { fontWeight: 500 },
};

function ExpiryOptions({
  notifications,
  disabled,
  onUpdate,
}: Pick<NotificationsPageProps, 'notifications' | 'disabled' | 'onUpdate'>) {
  const { t } = useTranslation();
  const repeatId = useId();
  return (
    <Box sx={{ ml: 3, mt: 0.75 }}>
      <Box sx={optionRow}>
        <Typography variant="body2">{t('settings.notifications.lead')}</Typography>
        <NumberStepper
          label={t('settings.notifications.leadDays')}
          increment={t('settings.notifications.increment')}
          decrement={t('settings.notifications.decrement')}
          unit={(n) => t(n === 1 ? 'settings.notifications.day' : 'settings.notifications.days')}
          min={1}
          max={30}
          disabled={disabled}
          value={notifications.resetCreditExpiryDays}
          onSave={(resetCreditExpiryDays) => onUpdate({ resetCreditExpiryDays })}
        />
      </Box>
      <Divider />
      <Box sx={optionRow}>
        <Typography component="label" htmlFor={repeatId} variant="body2">
          {t('settings.notifications.repeat')}
        </Typography>
        <Select
          native
          id={repeatId}
          size="small"
          disabled={disabled}
          sx={{
            width: 152,
            height: 31,
            '& select': { py: 0.5 },
            '& .MuiOutlinedInput-notchedOutline': { borderColor: 'divider' },
          }}
          value={notifications.resetCreditExpiryRepeatHours}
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
        </Select>
      </Box>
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
  const threshold = (key: 'lowQuotaThresholdPercent' | 'paceDeficitThresholdPercent', name: string) => (
    <Box sx={{ ...optionRow, ml: 3 }}>
      <Typography variant="body2">{name}</Typography>
      <NumberStepper
        label={name}
        increment={t('settings.notifications.increaseThreshold', { name })}
        decrement={t('settings.notifications.decreaseThreshold', { name })}
        min={0}
        max={100}
        disabled={disabled}
        value={n[key]}
        onSave={(value) => onUpdate({ [key]: value })}
      />
    </Box>
  );
  const scope = t('settings.notifications.subtitle');
  return (
    <Stack component="section" spacing={1.75} aria-labelledby="notifications-page-title">
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
        <Typography id="notifications-page-title" component="h1" variant="h5" sx={{ fontWeight: 700 }}>
          {t('settings.notifications.title')}
        </Typography>
        <Button
          disabled={disabled || !n.enabled || isSendingTestNotification || isSaving}
          startIcon={
            isSendingTestNotification ? (
              <CircularProgress color="inherit" size={16} />
            ) : (
              <NotificationsOutlinedIcon />
            )
          }
          variant="outlined"
          onClick={() => void onSendTest()}
        >
          {t('settings.notifications.test')}
        </Button>
      </Stack>

      <Paper variant="outlined" sx={standaloneRule}>
        <SwitchRow
          label={t('settings.notifications.enabled')}
          detail={n.enabled ? scope : `${scope} ${t('settings.notifications.enabledDescription')}`}
          checked={n.enabled}
          disabled={disabled}
          onChange={(next) => void onSetEnabled(next)}
        />
      </Paper>

      <Paper variant="outlined" sx={panel}>
        <Typography component="h2" variant="subtitle1" sx={{ fontSize: 15, fontWeight: 700, py: 1.25 }}>
          {t('settings.notifications.contentGroup')}
        </Typography>
        <Divider />
        <ButtonBase
          aria-expanded={expanded}
          aria-controls={groupId}
          onClick={() => setExpanded(!expanded)}
          sx={{
            width: 'calc(100% + 12px)',
            justifyContent: 'space-between',
            mx: -0.75,
            px: 0.75,
            py: 1.5,
            borderRadius: '6px',
            '&:hover, &:focus-visible': { bgcolor: 'action.hover' },
          }}
        >
          <Typography component="span" variant="body2" sx={{ fontWeight: 650 }}>
            {t('settings.notifications.quotaGroup')}
          </Typography>
          <ChevronRightRoundedIcon
            fontSize="small"
            sx={{ transform: expanded ? 'rotate(90deg)' : undefined }}
          />
        </ButtonBase>
        <Box id={groupId}>
          <Collapse in={expanded} unmountOnExit>
            <Stack divider={<Divider />} spacing={1} sx={{ pl: 3, pb: 1.25 }}>
              <Box>
                {rule(
                  'lowQuotaEnabled',
                  t('settings.notifications.lowQuota'),
                  t('settings.notifications.lowQuotaDescription'),
                )}
                {threshold('lowQuotaThresholdPercent', t('settings.notifications.lowQuotaThreshold'))}
              </Box>
              <Box>
                {rule(
                  'paceEnabled',
                  t('settings.notifications.pace'),
                  t('settings.notifications.paceDescription'),
                )}
                {threshold('paceDeficitThresholdPercent', t('settings.notifications.paceThreshold'))}
              </Box>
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
        </Box>
        <Divider />
        <Box sx={{ pt: 1.25, pb: 1, display: 'grid' }}>
          {rule(
            'resetCreditExpiryEnabled',
            t('settings.notifications.expiry'),
            t('settings.notifications.expiryHelp'),
          )}
          <Collapse in={n.resetCreditExpiryEnabled} unmountOnExit>
            <ExpiryOptions
              notifications={n}
              disabled={disabled || !n.resetCreditExpiryEnabled}
              onUpdate={onUpdate}
            />
          </Collapse>
        </Box>
        <Divider />
        <Box sx={{ py: 1.25, display: 'grid' }}>
          {rule(
            'connectionEnabled',
            t('settings.notifications.network'),
            t('settings.notifications.networkHelp'),
          )}
        </Box>
      </Paper>

      <Paper variant="outlined" sx={standaloneRule}>
        {rule(
          'quietHoursEnabled',
          t('settings.notifications.quietHours'),
          t('settings.notifications.quietHoursDescription'),
        )}
        <Collapse in={n.quietHoursEnabled} unmountOnExit>
          <Box sx={{ display: 'flex', gap: 1.5, pt: 1.75, flexWrap: 'wrap' }}>
            {(['quietHoursStart', 'quietHoursEnd'] as const).map((key) => (
              <TextField
                key={key + n[key]}
                sx={{ flex: '1 1 140px' }}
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
          </Box>
        </Collapse>
      </Paper>
    </Stack>
  );
}

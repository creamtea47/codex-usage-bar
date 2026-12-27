import { Box, Stack, Tab, Tabs, Tooltip, Typography } from '@mui/material';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Account } from '@/contracts/accounts';
import { formatDateTime } from '@/shared/format';
import { accountError } from './accountError';
import { recordDate } from './accountPresentation';
import { CopyButton } from './CopyButton';

function DetailRow({ label, value, copy = false }: { label: string; value?: string | null; copy?: boolean }) {
  if (!value) return null;
  const display = copy && value.length > 28 ? `${value.slice(0, 12)}…${value.slice(-10)}` : value;
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, minHeight: 30 }}>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: '48%', overflowWrap: 'anywhere' }}>
        {label}
      </Typography>
      <Tooltip title={value !== display ? value : ''}>
        <Typography
          variant="body2"
          sx={{ flex: 1, minWidth: 0, textAlign: 'right', overflowWrap: 'anywhere' }}
        >
          {display}
        </Typography>
      </Tooltip>
      {copy && <CopyButton value={value} label={label} />}
    </Stack>
  );
}

const providers: Record<string, string> = {
  google: 'Google',
  apple: 'Apple',
  microsoft: 'Microsoft',
  auth0: 'OpenAI',
  email: 'Email',
};

export function AccountDetailsPanel({ account }: { account: Account }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [tab, setTab] = useState('profile');
  const details = account.details;
  const credits = account.dashboard.extraCredits ?? details?.extraCredits;
  const creditValue = credits?.unlimited
    ? t('feature.accountUi.unlimited')
    : (credits?.balance ??
      (credits?.hasCredits == null
        ? null
        : t(credits.hasCredits ? 'feature.accountUi.available' : 'feature.accountUi.unavailable')));
  const tabs: { key: string; label: string }[] = [
    { key: 'profile', label: t('feature.accountUi.profile') },
    { key: 'authentication', label: t('feature.accountUi.authentication') },
  ];
  if (details?.models.length) tabs.push({ key: 'models', label: t('feature.accountUi.availability') });
  const active = tabs.some(({ key }) => key === tab) ? tab : 'profile';
  const source = (value: 'usage' | 'credentials') =>
    t(value === 'usage' ? 'feature.accountUi.sourceUsage' : 'feature.accountUi.sourceCredentials');
  const date = (value?: string | null) => (value ? recordDate(value, i18n.language) : null);
  return (
    <>
      <Tabs
        aria-label={t('feature.accountUi.details')}
        value={active}
        onChange={(_, value: string) => setTab(value)}
        variant="scrollable"
        allowScrollButtonsMobile
        sx={{
          borderBottom: 1,
          borderColor: 'divider',
          minHeight: 38,
          '& .MuiTab-root': {
            px: 1.25,
            py: 0.5,
            minHeight: 38,
            minWidth: 0,
            fontSize: 13,
            textTransform: 'none',
          },
        }}
      >
        {tabs.map(({ key, label }) => (
          <Tab key={key} value={key} label={label} id={id + key} aria-controls={id + '-panel'} />
        ))}
      </Tabs>
      <Box role="tabpanel" aria-labelledby={id + active} id={id + '-panel'} sx={{ pt: 1 }}>
        {active === 'profile' && (
          <>
            <DetailRow label={t('feature.accountUi.name')} value={details?.name} />
            {!details && <DetailRow label={t('feature.note')} value={account.label} />}
            <DetailRow
              label={t('feature.accountUi.provider')}
              value={
                details?.loginProvider ? (providers[details.loginProvider] ?? details.loginProvider) : null
              }
            />
            <DetailRow label={t('feature.accountUi.userId')} value={details?.userId} copy />
            <DetailRow label={t('feature.accountUi.accountId')} value={details?.accountId} copy />
            <DetailRow
              label={t('feature.accountUi.subscriptionStart')}
              value={date(details?.subscriptionStartedAt)}
            />
            <DetailRow label={t('feature.accountUi.extraCredits')} value={creditValue} />
            {details?.resetCredits && (
              <DetailRow
                label={t('feature.compact.held', { count: details.resetCredits.available })}
                value={
                  details.resetCredits.applicable === null
                    ? '—'
                    : t('feature.compact.applicable', { count: details.resetCredits.applicable })
                }
              />
            )}
          </>
        )}
        {active === 'authentication' && (
          <>
            <DetailRow label={t('feature.auth')} value={accountError(account.authStatus)} />
            <DetailRow
              label={t(account.boundToCodex ? 'feature.bound' : 'feature.managed')}
              value={t(account.canRefresh ? 'feature.refreshable' : 'feature.noRefresh')}
            />
            <DetailRow label={t('feature.accountUi.tokenExpiry')} value={date(account.expiresAt)} />
            <DetailRow label={t('feature.accountUi.managedPath')} value={details?.managedAuthPath} copy />
            <DetailRow
              label={t('feature.accountUi.identitySource')}
              value={details?.email ? source(details.identitySource) : null}
            />
            <DetailRow
              label={t('feature.accountUi.planSource')}
              value={details?.planType ? source(details.planSource) : null}
            />
            <DetailRow
              label={t('feature.accountUi.recordTime')}
              value={date(details?.credentialObservedAt)}
            />
            <DetailRow label={t('feature.accountUi.usageTime')} value={date(details?.usageObservedAt)} />
          </>
        )}
        {active === 'models' &&
          details?.models.map((model) => (
            <DetailRow
              key={model.id}
              label={model.id}
              value={
                model.available
                  ? t('feature.accountUi.available')
                  : model.availableAt
                    ? t('feature.accountUi.availableAt', {
                        date: formatDateTime(model.availableAt, i18n.language),
                      })
                    : t('feature.accountUi.unavailable')
              }
            />
          ))}
      </Box>
    </>
  );
}

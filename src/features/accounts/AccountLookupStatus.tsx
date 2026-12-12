import { Alert, Button, LinearProgress } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { refreshAccounts, useAccounts } from './accountStore';

/** Keep account actions unavailable until the active selection is known. */
export function AccountLookupStatus({ openAccounts }: { openAccounts?: () => void }) {
  const { t } = useTranslation();
  const { loadState, selectedId, accounts } = useAccounts();
  if (loadState === 'loading') return <LinearProgress aria-label={t('feature.compact.loadingAccounts')} />;
  if (
    loadState === 'error' ||
    (openAccounts && accounts.length && !accounts.some((a) => a.id === selectedId))
  ) {
    return (
      <Alert
        severity="error"
        action={
          <Button size="small" color="inherit" onClick={() => void refreshAccounts().catch(() => {})}>
            {t('feature.compact.reload')}
          </Button>
        }
      >
        {t('feature.compact.loadAccountsFailed')}
      </Alert>
    );
  }
  if (accounts.length) return null;
  return (
    <Alert
      severity="info"
      action={
        openAccounts && (
          <Button size="small" color="inherit" onClick={openAccounts}>
            {t('feature.compact.openAccounts')}
          </Button>
        )
      }
    >
      {t('feature.empty')}
    </Alert>
  );
}

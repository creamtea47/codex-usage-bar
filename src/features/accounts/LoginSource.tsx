import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Box, ButtonBase, IconButton, Paper, Stack, Tooltip, Typography } from '@mui/material';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';

import type { Account, CodexLoginSource } from '@/contracts/accounts';
import { formatDateTime } from '@/shared/format';
import { accountTitle } from './accountPresentation';
import { refreshAccounts } from './accountStore';
import { CopyButton } from './CopyButton';

const labels = {
  matched: 'feature.accountUi.sourceMatched',
  unmanaged: 'feature.accountUi.sourceUnmanaged',
  missing: 'feature.accountUi.sourceMissing',
  invalid: 'feature.accountUi.sourceInvalid',
  unsupportedStore: 'feature.accountUi.sourceUnsupported',
  unavailable: 'feature.accountUi.sourceUnavailable',
} as const;

export function LoginSource({ source, accounts }: { source?: CodexLoginSource; accounts: Account[] }) {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const matched = accounts.find((a) => a.id === source?.matchedAccountId);
  const status = source?.status ?? 'unavailable';
  const ok = status === 'matched' && source?.bindingMatches !== false;
  const identity = matched ? accountTitle(matched) : source?.email;
  return (
    <Paper variant="outlined" sx={{ px: 1.5, py: 0.65 }}>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
        <ButtonBase
          onClick={() => setExpanded(!expanded)}
          aria-controls={expanded ? id : undefined}
          aria-expanded={expanded}
          aria-label={t('feature.accountUi.sourceTitle')}
          sx={{ flex: 1, minWidth: 0, py: 0.65, gap: 1, textAlign: 'left', borderRadius: 1 }}
        >
          {ok ? (
            <CheckCircleOutlineRoundedIcon color="primary" fontSize="small" />
          ) : (
            <InfoOutlinedIcon color="warning" fontSize="small" />
          )}
          <Stack
            component="span"
            direction="row"
            sx={{
              flex: 1,
              minWidth: 0,
              gap: '2px 10px',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Typography component="span" variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
              {t(labels[status], { storage: source?.storage ?? '—' })}
            </Typography>
            {source && (
              <Typography component="span" variant="caption" color="text.secondary">
                {t('feature.accountUi.checked', { date: formatDateTime(source.checkedAt, i18n.language) })}
              </Typography>
            )}
          </Stack>
          <ChevronRightRoundedIcon
            color="action"
            fontSize="small"
            sx={{ transform: expanded ? 'rotate(90deg)' : undefined }}
          />
        </ButtonBase>
        <Tooltip title={t('feature.accountUi.recheck')}>
          <span>
            <IconButton
              size="small"
              disabled={busy}
              aria-label={t('feature.accountUi.recheck')}
              onClick={() => {
                setBusy(true);
                setError(false);
                void refreshAccounts()
                  .catch(() => setError(true))
                  .finally(() => setBusy(false));
              }}
            >
              <RefreshRoundedIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>
      {source?.bindingMatches === false && (
        <Typography variant="body2" color="warning.main">
          {t('feature.accountUi.bindingChanged')}
        </Typography>
      )}
      {identity && (expanded || !ok) && (
        <Typography variant="body2" sx={{ overflowWrap: 'anywhere', mt: 0.75 }}>
          {identity}
        </Typography>
      )}
      {expanded && (
        <Box id={id} sx={{ pb: 0.75 }}>
          {source?.path && (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Tooltip title={source.path}>
                <Typography noWrap variant="body2" sx={{ minWidth: 0 }}>
                  {source.path}
                </Typography>
              </Tooltip>
              <CopyButton value={source.path} label={t('feature.accountUi.loginPath')} />
            </Stack>
          )}
          <Typography variant="caption" color="text.secondary">
            {t('feature.accountUi.sourceHint')}
          </Typography>
        </Box>
      )}
      {error && <Alert severity="error">{t('feature.failed')}</Alert>}
    </Paper>
  );
}

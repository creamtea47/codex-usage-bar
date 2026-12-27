import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ComputerOutlinedIcon from '@mui/icons-material/ComputerOutlined';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Account } from '@/contracts/accounts';
import { ExtraCreditBalance } from '@/features/usage/ExtraCreditBalance';
import { ResetCreditBadge } from '@/features/usage/ResetCreditBadge';
import { formatDateTime, planLabel } from '@/shared/format';
import { accountActions } from './accountActions';
import { accountError } from './accountError';
import { accountTitle, accountNote, recordDate } from './accountPresentation';
import { AccountDetailsPanel } from './AccountDetailsPanel';
import { AccountQuota } from './AccountQuota';

function Subscription({ details, now }: { details: Account['details']; now: number }) {
  const { t, i18n } = useTranslation();
  const end = Date.parse(details?.subscriptionEndsAt ?? '');
  if (!details || !Number.isFinite(end)) return null;
  const checked = details.subscriptionCheckedAt;
  const pending = end <= now;
  const checkedLabel = checked
    ? t('feature.accountUi.subscriptionChecked', { date: recordDate(checked, i18n.language) })
    : t('feature.accountUi.subscriptionUnchecked');
  return (
    <Stack direction="row" spacing={1.1} sx={{ alignItems: 'flex-start' }}>
      <EventAvailableOutlinedIcon fontSize="small" color={pending ? 'warning' : 'action'} />
      <Stack spacing={0.5}>
        <Stack direction="row" sx={{ gap: '3px 12px', alignItems: 'baseline', flexWrap: 'wrap' }}>
          <Typography variant="body2">{t('feature.accountUi.subscription')}</Typography>
          <Typography variant="body2" sx={{ fontWeight: 650 }}>
            {recordDate(details.subscriptionEndsAt, i18n.language)}
          </Typography>
          <Typography variant="body2" color={pending ? 'warning.main' : 'text.secondary'}>
            {pending
              ? t('feature.accountUi.verifySubscription')
              : t('feature.accountUi.daysRemaining', { count: Math.ceil((end - now) / 86400000) })}
          </Typography>
        </Stack>
        <Tooltip title={checkedLabel + ' · ' + t('feature.accountUi.subscriptionHint')} describeChild>
          <Typography
            variant="caption"
            tabIndex={0}
            color="text.secondary"
            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6, alignSelf: 'flex-start' }}
          >
            {checked
              ? t('feature.accountUi.credentialDate', { date: formatDateTime(checked, i18n.language) })
              : checkedLabel}
            <InfoOutlinedIcon sx={{ fontSize: 14 }} />
          </Typography>
        </Tooltip>
      </Stack>
    </Stack>
  );
}

interface Props {
  account: Account;
  selected: boolean;
  codexMatched: boolean;
  showContext?: boolean;
  now: number;
}

export function AccountCard({ account, selected, codexMatched, showContext = true, now }: Props) {
  const { t, i18n } = useTranslation();
  const panelId = useId();
  const [menu, setMenu] = useState<HTMLButtonElement | null>(null);
  const [note, setNote] = useState(accountNote(account) ?? '');
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [confirm, setConfirm] = useState<'apply' | 'remove' | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; failed: boolean } | null>(null);
  const { details, dashboard } = account;
  const title = accountTitle(account);
  const heading = accountNote(account) || details?.name || title;
  const plan = planLabel(details?.planType ?? dashboard.planLabel);
  const stale = dashboard.status === 'stale' || (dashboard.status === 'error' && !!details?.usageObservedAt);
  const issue =
    account.authStatus !== 'ready'
      ? accountError(account.authStatus)
      : dashboard.message
        ? t(`dashboardError.${dashboard.message}`)
        : null;
  const extra = dashboard.extraCredits ?? details?.extraCredits;
  const showExtra =
    extra && (extra.unlimited || (extra.balance != null ? Number(extra.balance) !== 0 : extra.hasCredits));
  const cards = details?.resetCredits;
  const showSubscription = Number.isFinite(Date.parse(details?.subscriptionEndsAt ?? ''));
  const run = async (action: () => Promise<unknown>, success: string = t('feature.saved')) => {
    setBusy(true);
    setFeedback(null);
    try {
      await action();
      setFeedback({ text: success, failed: false });
    } catch (error) {
      setFeedback({ text: accountError(error), failed: true });
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };
  const refresh = async () => {
    setRefreshing(true);
    setFeedback(null);
    try {
      const updated = await accountActions.refreshUsage(account.id);
      if (!updated) setFeedback({ text: t('dashboardError.generic'), failed: true });
    } catch (error) {
      setFeedback({ text: accountError(error), failed: true });
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <Card
      variant="outlined"
      component="article"
      aria-label={title}
      sx={{
        containerType: 'inline-size',
        minWidth: 0,
        borderRadius: '14px',
        borderColor: selected && showContext ? 'primary.main' : 'divider',
      }}
    >
      <Stack spacing={1.75} sx={{ px: 'clamp(14px, 3.5cqw, 22px)', py: 2 }}>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <Avatar
              sx={{
                bgcolor: 'action.selected',
                color: 'primary.main',
                width: 38,
                height: 38,
                fontSize: 18,
                fontWeight: 700,
              }}
            >
              {heading[0]?.toUpperCase()}
            </Avatar>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Stack direction="row" spacing={0.9} sx={{ alignItems: 'center' }}>
                <Tooltip title={heading}>
                  <Typography variant="subtitle1" noWrap sx={{ fontWeight: 700, fontSize: 17 }}>
                    {heading}
                  </Typography>
                </Tooltip>
                {plan && (
                  <Tooltip
                    title={
                      plan +
                      ' · ' +
                      t(
                        details?.planSource === 'credentials'
                          ? 'feature.accountUi.sourceCredentials'
                          : 'feature.accountUi.sourceUsage',
                      )
                    }
                  >
                    <Chip
                      size="small"
                      label={plan}
                      color="primary"
                      variant="outlined"
                      sx={{ maxWidth: '50%', height: 21, fontSize: 12, borderRadius: '6px' }}
                    />
                  </Tooltip>
                )}
              </Stack>
              {title !== heading && (
                <Tooltip title={title}>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {title}
                  </Typography>
                </Tooltip>
              )}
            </Box>
            <FormControlLabel
              labelPlacement="start"
              sx={{
                m: 0,
                gap: 0.4,
                '@container (max-width: 416px)': { '& .MuiFormControlLabel-label': { display: 'none' } },
              }}
              slotProps={{ typography: { variant: 'body2' } }}
              label={t('feature.accountUi.monitor')}
              control={
                <Switch
                  checked={account.enabled}
                  disabled={busy}
                  slotProps={{ input: { 'aria-label': t('feature.accountUi.monitor') } }}
                  onChange={(_, enabled) => void run(() => accountActions.update({ ...account, enabled }))}
                />
              }
            />
            <IconButton
              size="small"
              aria-label={t('feature.accountUi.actions')}
              aria-haspopup="menu"
              aria-expanded={!!menu}
              disabled={busy}
              onClick={(e) => setMenu(e.currentTarget)}
            >
              <MoreHorizRoundedIcon />
            </IconButton>
            <Menu
              anchorEl={menu}
              open={!!menu}
              onClose={() => setMenu(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
              <MenuItem
                onClick={() => {
                  setMenu(null);
                  setNote(accountNote(account) ?? '');
                  setEditing(true);
                }}
              >
                <ListItemIcon>
                  <EditOutlinedIcon fontSize="small" />
                </ListItemIcon>
                {t('feature.accountUi.editNote')}
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setMenu(null);
                  setConfirm('apply');
                }}
              >
                <ListItemIcon>
                  <ComputerOutlinedIcon fontSize="small" />
                </ListItemIcon>
                {t('feature.apply')}
              </MenuItem>
              <Divider />
              <MenuItem
                onClick={() => {
                  setMenu(null);
                  setConfirm('remove');
                }}
                sx={{ color: 'error.main' }}
              >
                <ListItemIcon>
                  <DeleteOutlineRoundedIcon color="error" fontSize="small" />
                </ListItemIcon>
                {t('feature.remove')}
              </MenuItem>
            </Menu>
          </Stack>
          {((showContext && (selected || codexMatched)) || issue || stale) && (
            <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }}>
              {showContext && selected && (
                <Chip size="small" variant="outlined" label={t('feature.accountUi.viewing')} />
              )}
              {showContext && codexMatched && (
                <Chip
                  size="small"
                  variant="outlined"
                  color="success"
                  icon={<ComputerOutlinedIcon />}
                  label={t('feature.accountUi.codexFile')}
                />
              )}
              {issue && (
                <Tooltip title={issue} describeChild>
                  <Chip
                    tabIndex={0}
                    size="small"
                    color="warning"
                    label={t(
                      account.authStatus !== 'ready'
                        ? 'feature.accountUi.authIssue'
                        : 'feature.accountUi.refreshIssue',
                    )}
                  />
                </Tooltip>
              )}
              {stale && (
                <Chip size="small" variant="outlined" color="warning" label={t('feature.accountUi.stale')} />
              )}
            </Stack>
          )}
          {editing && (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              <TextField
                autoFocus
                size="small"
                fullWidth
                label={t('feature.note')}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={busy}
              />
              <Button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await accountActions.update({
                      ...account,
                      label:
                        note.trim() || dashboard.accountEmailMasked || `Account ${account.id.slice(0, 8)}`,
                    });
                    setEditing(false);
                  })
                }
              >
                {t('feature.save')}
              </Button>
              <Button disabled={busy} onClick={() => setEditing(false)}>
                {t('feature.cancel')}
              </Button>
            </Stack>
          )}
        </Stack>
        <Divider />
        {dashboard.quotaWindows.length
          ? dashboard.quotaWindows.map((quota) => (
              <AccountQuota
                key={quota.id}
                quota={quota}
                now={now}
                refreshedAt={dashboard.refreshedAt}
                fresh={dashboard.status === 'ready'}
              />
            ))
          : !showExtra && (
              <Typography variant="body2" color="text.secondary">
                {t(
                  dashboard.status === 'loading' && account.enabled
                    ? 'feature.compact.loadingUsage'
                    : 'feature.accountUi.noQuotas',
                )}
              </Typography>
            )}
        {showExtra && <ExtraCreditBalance credits={extra} />}
        <Stack
          direction="row"
          sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 0.5 }}
        >
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: 'text.secondary' }}>
            <AccessTimeRoundedIcon sx={{ fontSize: 17 }} />
            <Typography variant="caption">
              {dashboard.refreshedAt
                ? t('feature.accountUi.updatedAt', {
                    date: formatDateTime(dashboard.refreshedAt, i18n.language),
                  })
                : t('feature.accountUi.noRefresh')}
            </Typography>
          </Stack>
          <Button
            size="small"
            startIcon={<RefreshRoundedIcon />}
            disabled={busy || refreshing}
            onClick={() => void refresh()}
          >
            {t(refreshing ? 'feature.accountUi.refreshing' : 'feature.accountUi.refreshUsage')}
          </Button>
        </Stack>
        {!account.enabled && (
          <Typography variant="caption" color="text.secondary">
            {t('feature.paused')}
          </Typography>
        )}
        {feedback && (
          <Alert severity={feedback.failed ? 'error' : 'success'} onClose={() => setFeedback(null)}>
            {feedback.text}
          </Alert>
        )}
        {(showSubscription || (cards && cards.available > 0)) && <Divider />}
        {showSubscription && <Subscription details={details} now={now} />}
        {cards && cards.available > 0 && (
          <ResetCreditBadge
            accountId={account.id}
            available={cards.available}
            applicable={cards.applicable}
            now={now}
          />
        )}
        <Divider />
        <Box>
          <Button
            size="small"
            color="inherit"
            aria-expanded={expanded}
            aria-controls={expanded ? panelId : undefined}
            endIcon={<ExpandMoreRoundedIcon sx={{ transform: expanded ? 'rotate(180deg)' : undefined }} />}
            onClick={() => setExpanded(!expanded)}
            sx={{ fontSize: 15, fontWeight: 700, px: 0, py: 0.25 }}
          >
            {t('feature.accountUi.details')}
          </Button>
          {expanded && (
            <Box id={panelId}>
              <AccountDetailsPanel account={account} />
            </Box>
          )}
        </Box>
      </Stack>
      <Dialog open={confirm !== null} onClose={() => !busy && setConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{t(confirm === 'apply' ? 'feature.apply' : 'feature.remove')}</DialogTitle>
        <DialogContent>
          <Typography>{t(confirm === 'apply' ? 'feature.applyConfirm' : 'feature.removeConfirm')}</Typography>
          {confirm === 'apply' && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              {t('feature.switchNotice')}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setConfirm(null)}>
            {t('feature.cancel')}
          </Button>
          <Button
            disabled={busy}
            onClick={() =>
              void run(
                () =>
                  confirm === 'apply' ? accountActions.apply(account.id) : accountActions.remove(account.id),
                t(confirm === 'apply' ? 'feature.applied' : 'feature.saved'),
              )
            }
          >
            {t('feature.confirm')}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}

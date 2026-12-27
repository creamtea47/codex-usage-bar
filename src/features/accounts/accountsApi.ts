import { invoke, listen } from '@/platform/ipc';
import type { AccountConfig, AccountsResponse } from '@/contracts/accounts';

export const accountsApi = {
  refreshUsage: (accountId: string) => invoke<boolean>('refresh_account_usage', { accountId }),
  list: () => invoke<AccountsResponse>('get_accounts'),
  onChange: (handler: () => void) => listen('accounts-updated', handler),
  select: (accountId: string) => invoke('select_account', { accountId }),
  login: () => invoke<void>('login_and_import'),
  cancelLogin: () => invoke<void>('cancel_account_login'),
  loginPending: () => invoke<boolean>('account_login_pending'),
  onLoginFinished: (handler: () => void) => listen('account-login-finished', handler),
  import: () => invoke<{ imported: number; errors: string[] }>('import_accounts'),
  update: ({ id, label, enabled }: AccountConfig) =>
    invoke('update_account', { config: { id, label, enabled } }),
  remove: (accountId: string) => invoke('remove_account', { accountId }),
  apply: (accountId: string) => invoke('apply_codex_account', { accountId }),
  restore: () => invoke('restore_codex_account'),
};

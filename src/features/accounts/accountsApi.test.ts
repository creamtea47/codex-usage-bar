import { expect, it, vi } from 'vitest';
import { invoke } from '@/platform/ipc';
import { accountsApi } from './accountsApi';

vi.mock('@/platform/ipc', () => ({ invoke: vi.fn(), listen: vi.fn() }));

it('refreshes the requested account through the settings command without changing selection', async () => {
  vi.mocked(invoke).mockResolvedValue(false);
  await expect(accountsApi.refreshUsage('paused-account')).resolves.toBe(false);
  expect(invoke).toHaveBeenCalledTimes(1);
  expect(invoke).toHaveBeenCalledWith('refresh_account_usage', { accountId: 'paused-account' });
});

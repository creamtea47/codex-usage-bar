import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { currentAccountId, refreshAccounts, useAccounts } from './accountStore';

const { listeners, invoke } = vi.hoisted(() => ({
  invoke: vi.fn(async () => ({ selectedId: null as string | null, accounts: [] })),
  listeners: [] as Array<(stop: () => void) => void>,
}));
vi.mock('@tauri-apps/api/event', () => ({
  listen: () => new Promise<() => void>((resolve) => listeners.push(resolve)),
}));
vi.mock('@tauri-apps/api/core', () => ({
  invoke,
}));

it('releases registrations that finish after their final subscriber leaves', async () => {
  const oldStop = vi.fn();
  const newStop = vi.fn();
  const first = renderHook(useAccounts);
  first.unmount();
  const second = renderHook(useAccounts);
  await act(async () => {
    listeners[1](newStop);
  });
  await act(async () => {
    listeners[0](oldStop);
  });
  second.unmount();
  expect(oldStop).toHaveBeenCalledOnce();
  expect(newStop).toHaveBeenCalledOnce();
});

it('keeps the new account selection when the previous read returns last', async () => {
  let finishOld!: (value: { selectedId: string; accounts: never[] }) => void;
  invoke.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishOld = resolve;
      }),
  );
  const oldRead = refreshAccounts();
  invoke.mockResolvedValueOnce({ selectedId: 'new', accounts: [] });
  await refreshAccounts();
  finishOld({ selectedId: 'old', accounts: [] });
  await oldRead;
  expect(currentAccountId()).toBe('new');
});

it('retains the last selection after lookup failure and distinguishes it from an empty result', async () => {
  invoke.mockResolvedValueOnce({ selectedId: 'retained', accounts: [] });
  const { result } = renderHook(useAccounts);
  await act(async () => {});
  expect(result.current).toMatchObject({ selectedId: 'retained', loadState: 'ready' });
  invoke.mockRejectedValueOnce(new Error('localBridge'));
  await act(async () => {
    await expect(refreshAccounts()).rejects.toThrow('localBridge');
  });
  expect(result.current).toMatchObject({ selectedId: 'retained', loadState: 'error' });
  await act(refreshAccounts);
  expect(result.current).toEqual({ selectedId: null, accounts: [], loadState: 'ready' });
});

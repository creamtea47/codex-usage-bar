import { updateApi } from '@/features/updates/updateApi';
import { settingsApi } from '@/features/settings/settingsApi';
import { usageApi } from './usageApi';
import { type AlertColor } from '@mui/material';
import { useEffect, useRef, useState } from 'react';

import { defaultSettings } from '@/features/settings/defaultSettings';
import { loadingSnapshot } from './loadingSnapshot';
import { type AppUpdateInfo } from '@/contracts/updates';
import { type DashboardSnapshot } from '@/contracts/usage';
import { type Settings } from '@/contracts/settings';

interface Feedback {
  code: 'refreshFailed' | 'openSettingsFailed';
  severity: AlertColor;
}

export function useDashboard(accountId: string | null) {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(loadingSnapshot);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [updateNotice, setUpdateNotice] = useState<AppUpdateInfo | null>(null);
  const revision = useRef(0);

  useEffect(() => {
    let disposed = false;
    const cleanups: Array<() => void> = [];
    const initial = revision.current;
    // Each channel subscribes before reading. Neither a failed subscription nor a
    // delayed optional update check can prevent the other snapshots from loading.
    async function connect<T>(
      listen: (receive: (value: T) => void) => Promise<() => void>,
      read: () => Promise<T>,
      apply: (value: T, fromEvent: boolean) => void,
      failed?: () => void,
    ) {
      let received = false;
      try {
        const remove = await listen((value) => {
          if (disposed) return;
          received = true;
          apply(value, true);
        });
        if (disposed) remove();
        else cleanups.push(remove);
      } catch {
        // A command read and manual refresh are still available without events.
      }
      if (disposed) return;
      try {
        const current = await read();
        if (!disposed && !received) apply(current, false);
      } catch {
        if (!disposed && !received) failed?.();
      }
    }
    void connect<DashboardSnapshot>(
      (receive) =>
        usageApi.listenForDashboard((next) => {
          if (accountId === null || next.accountId === accountId) receive(next);
        }),
      () => usageApi.getDashboard(accountId),
      (next, fromEvent) => {
        // An initial read can still be useful if a concurrent manual refresh failed.
        if (!fromEvent && revision.current !== initial) return;
        if (fromEvent) revision.current++;
        setSnapshot(next);
      },
      () => {
        if (revision.current !== initial) return;
        setSnapshot({ ...loadingSnapshot, status: 'error', message: 'localBridge' });
      },
    );
    void connect(settingsApi.listenForSettings, settingsApi.getSettings, setSettings);
    void connect(updateApi.listenForAppUpdate, updateApi.getAppUpdateInfo, (info) =>
      setUpdateNotice(info.updateAvailable ? info : null),
    );
    return () => {
      disposed = true;
      cleanups.forEach((remove) => remove());
    };
  }, [accountId]);
  const refresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    const requestedAt = revision.current;
    try {
      const next = await usageApi.refreshDashboard(accountId);
      if (requestedAt === revision.current) {
        revision.current++;
        setSnapshot(next);
      }
    } catch {
      if (requestedAt === revision.current) setFeedback({ code: 'refreshFailed', severity: 'error' });
    } finally {
      setIsRefreshing(false);
    }
  };
  return { snapshot, settings, feedback, setFeedback, updateNotice, isRefreshing, refresh };
}

import { updateApi } from '@/features/updates/updateApi';
import { settingsApi, type SettingsDestination } from '@/features/settings/settingsApi';
import { useEffect, useState } from 'react';

import { useUpdates } from '@/features/updates/useUpdates';
import type { Feedback } from '@/features/settings/feedback';
import { usePreferences } from '@/features/settings/usePreferences';
type SettingsLoadState = 'loading' | 'ready' | 'error';

export function useSettingsWindowData(
  onNavigate: (section: SettingsDestination) => void,
  setFeedback: (value: Feedback) => void,
) {
  const [autostart, setAutostart] = useState(false);
  const [autostartLoaded, setAutostartLoaded] = useState(false);
  const [settingsLoadState, setSettingsLoadState] = useState<SettingsLoadState>('loading');
  const {
    settings,
    trendsOperationRevision,
    isSaving,
    applySettingsSnapshot,
    settingsLoadedRef,
    pendingHistoryOperationRef,
    updateSettings,
    updateLanguage,
    updateNotificationSettings,
    updateNotificationsEnabled,
    updateHistoryEnabled,
  } = usePreferences(setFeedback);
  const updates = useUpdates(setFeedback);
  const { setUpdateInfo, setUpdateProgress, setIsUpdateDialogOpen } = updates;
  useEffect(() => {
    let disposed = false;
    const removeListeners: Array<() => void> = [];
    let settingsEventReceived = false;
    let updateEventReceived = false;

    void (async () => {
      const registerListener = async (listener: Promise<() => void>) => {
        try {
          const remove = await listener;
          if (disposed) remove();
          else removeListeners.push(remove);
        } catch {
          // A failed optional event stream must not prevent the authoritative reads below.
        }
      };

      await Promise.all([
        registerListener(
          settingsApi.listenForSettings((next) => {
            settingsEventReceived = true;
            const pendingHistoryOperation = pendingHistoryOperationRef.current;
            if (disposed) return;
            if (pendingHistoryOperation && next.historyEnabled === pendingHistoryOperation.enabled) {
              // Rust emits the authoritative snapshot before the invoke response resolves.
              // Commit only the command response (or an explicit readback) so settings and
              // the recovery revision change atomically and unrelated same-value events
              // cannot confirm this operation.
              return;
            }
            applySettingsSnapshot(next);
          }),
        ),
        registerListener(
          updateApi.listenForAppUpdate((next) => {
            updateEventReceived = true;
            if (!disposed) setUpdateInfo(next);
          }),
        ),
        registerListener(
          updateApi.listenForAppUpdateProgress((next) => {
            if (!disposed) setUpdateProgress(next);
          }),
        ),
        registerListener(
          settingsApi.listenForSettingsNavigation((section) => {
            if (!disposed) {
              onNavigate(section);
              setIsUpdateDialogOpen(section === 'about');
            }
          }),
        ),
      ]);

      if (disposed) return;

      const [settingsResult, autostartResult, updateResult] = await Promise.allSettled([
        settingsApi.getSettings(),
        settingsApi.getAutostart(),
        updateApi.getAppUpdateInfo(),
      ]);
      if (disposed) return;

      if (settingsResult.status === 'fulfilled') {
        if (!settingsEventReceived) applySettingsSnapshot(settingsResult.value);
        settingsLoadedRef.current = true;
        setSettingsLoadState('ready');
      } else {
        settingsLoadedRef.current = false;
        setSettingsLoadState('error');
        setFeedback({ key: 'settings.feedback.loadFailed', severity: 'error' });
      }
      if (autostartResult.status === 'fulfilled') {
        setAutostart(autostartResult.value);
        setAutostartLoaded(true);
      }
      if (updateResult.status === 'fulfilled' && !updateEventReceived) {
        setUpdateInfo(updateResult.value);
      }
    })();

    return () => {
      disposed = true;
      removeListeners.splice(0).forEach((remove) => remove());
    };
  }, [
    applySettingsSnapshot,
    pendingHistoryOperationRef,
    setIsUpdateDialogOpen,
    setUpdateInfo,
    setUpdateProgress,
    settingsLoadedRef,
    onNavigate,
    setFeedback,
  ]);
  return {
    settings,
    trendsOperationRevision,
    isSaving,
    updateSettings,
    updateLanguage,
    updateNotificationSettings,
    updateNotificationsEnabled,
    updateHistoryEnabled,
    updates,
    settingsLoadState,
    autostart,
    autostartLoaded,
    setAutostart,
  };
}

import { useCallback, useEffect, useState } from 'react';
import {
  choiceKey,
  enabledKey,
  type Feature,
  featureChoice,
  featureEnabled,
  featureMultiChoice,
  multiChoiceKey,
  pausedSites,
  pausedSitesKey,
  type SyncStorageSnapshot,
} from '@/lib/features';

export interface SyncSettings {
  snapshot: SyncStorageSnapshot | undefined;
  setEnabled(feature: Feature, value: boolean): void;
  setChoice(feature: Feature, value: string): void;
  setMultiChoice(feature: Feature, value: string[]): void;
  setPausedSites(sites: string[]): void;
  setMany(updates: Record<string, unknown>): void;
}

/**
 * Reads `browser.storage.sync` once and keeps a single `onChanged` listener for the whole popup
 * or settings page, with optimistic updates.
 */
export function useSyncSettings(): SyncSettings {
  const [snapshot, setSnapshot] = useState<SyncStorageSnapshot>();

  useEffect(() => {
    let active = true;
    browser.storage.sync.get(null).then((raw) => {
      if (active) setSnapshot({ ...raw });
    });
    const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area !== 'sync' || !active) return;
      setSnapshot((current) => {
        const next = { ...(current ?? {}) };
        for (const [key, change] of Object.entries(changes)) {
          if (change.newValue === undefined) delete next[key];
          else next[key] = change.newValue;
        }
        return next;
      });
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => {
      active = false;
      browser.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  const setEnabled = useCallback((feature: Feature, value: boolean) => {
    setSnapshot((current) => ({ ...(current ?? {}), [enabledKey(feature.id)]: value }));
    void featureEnabled(feature).setValue(value);
  }, []);

  const setChoice = useCallback((feature: Feature, value: string) => {
    setSnapshot((current) => ({ ...(current ?? {}), [choiceKey(feature.id)]: value }));
    void featureChoice(feature).setValue(value);
  }, []);

  const setMultiChoice = useCallback((feature: Feature, value: string[]) => {
    setSnapshot((current) => ({ ...(current ?? {}), [multiChoiceKey(feature.id)]: value }));
    void featureMultiChoice(feature).setValue(value);
  }, []);

  const setPaused = useCallback((sites: string[]) => {
    setSnapshot((current) => ({ ...(current ?? {}), [pausedSitesKey]: sites }));
    void pausedSites.setValue(sites);
  }, []);

  const setMany = useCallback((updates: Record<string, unknown>) => {
    if (Object.keys(updates).length === 0) return;
    setSnapshot((current) => ({ ...(current ?? {}), ...updates }));
    void browser.storage.sync.set(updates);
  }, []);

  return { snapshot, setEnabled, setChoice, setMultiChoice, setPausedSites: setPaused, setMany };
}

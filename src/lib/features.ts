import { storage } from '#imports';

/** Where a feature works; the settings UI groups its switches by this, in this order. */
export const featureGroups = ['YouTube', 'Reddit', 'LinkedIn', 'Popups', 'All websites'] as const;
export type FeatureGroup = (typeof featureGroups)[number];

export interface Feature {
  /** Stable kebab case id; part of the storage key, so never rename it. */
  id: string;
  /** Short name shown next to the switch. */
  name: string;
  /** One sentence explaining what the feature does. */
  description: string;
  /** Settings section the switch appears in. */
  group: FeatureGroup;
  enabledByDefault: boolean;
  /** A value the user picks next to the switch (e.g. a video quality); `options` maps value to label. */
  choice?: { label: string; options: Readonly<Record<string, string>>; default: string };
  /** Multiple selectable values (e.g. SponsorBlock categories), shown in the full settings page. */
  multiChoice?: {
    label: string;
    options: Readonly<Record<string, string>>;
    defaults: readonly string[];
  };
  /** Outside API the feature contacts while enabled, shown as a transparency badge in settings. */
  externalService?: { name: string; detail: string };
}

export const enabledKey = (id: string) => `features.${id}.enabled`;
export const choiceKey = (id: string) => `features.${id}.choice`;
export const multiChoiceKey = (id: string) => `features.${id}.choices`;
export const pausedSitesKey = 'pausedSites';

/** The on/off switch of a feature, synced across the user's browsers. */
export function featureEnabled(feature: Feature) {
  return storage.defineItem<boolean>(`sync:${enabledKey(feature.id)}`, {
    fallback: feature.enabledByDefault,
  });
}

/** The value picked for a feature's `choice`, synced like its switch. */
export function featureChoice(feature: Feature) {
  return storage.defineItem<string>(`sync:${choiceKey(feature.id)}`, {
    fallback: feature.choice?.default ?? '',
  });
}

/** The values picked for a feature's `multiChoice`, synced like its switch. */
export function featureMultiChoice(feature: Feature) {
  return storage.defineItem<string[]>(`sync:${multiChoiceKey(feature.id)}`, {
    fallback: [...(feature.multiChoice?.defaults ?? [])],
  });
}

/** Sites (host names) where the user paused every feature, from the popup. Synced like the switches. */
export const pausedSites = storage.defineItem<string[]>(`sync:${pausedSitesKey}`, { fallback: [] });

/** The host name of the tab's page: the top frame's, also when running inside an iframe. */
export function tabHost(loc: Location | undefined = globalThis.location): string {
  const top = loc?.ancestorOrigins?.[loc.ancestorOrigins.length - 1];
  return top ? new URL(top).hostname : (loc?.hostname ?? '');
}

/** Parses a hostname or URL typed by the user into a normalized lowercase hostname, if valid. */
export function normalizeHost(input: string): string | undefined {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed || /\s/.test(trimmed)) return undefined;
  const parsed = URL.parse(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return undefined;
  const host = parsed.hostname;
  if (!host || (host !== 'localhost' && !host.includes('.'))) return undefined;
  return host;
}

/** The site specific group that matches `host`, so the popup can show relevant switches first. */
export function groupForHost(host: string | undefined): FeatureGroup | undefined {
  if (!host) return undefined;
  if (host === 'youtube.com' || host.endsWith('.youtube.com')) return 'YouTube';
  if (host === 'reddit.com' || host.endsWith('.reddit.com')) return 'Reddit';
  if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) return 'LinkedIn';
  return undefined;
}

export type SyncStorageSnapshot = Record<string, unknown>;

export function readEnabled(snapshot: SyncStorageSnapshot, feature: Feature): boolean {
  const value = snapshot[enabledKey(feature.id)];
  return typeof value === 'boolean' ? value : feature.enabledByDefault;
}

export function readChoice(snapshot: SyncStorageSnapshot, feature: Feature): string {
  const value = snapshot[choiceKey(feature.id)];
  return typeof value === 'string' ? value : (feature.choice?.default ?? '');
}

export function readMultiChoice(snapshot: SyncStorageSnapshot, feature: Feature): string[] {
  const value = snapshot[multiChoiceKey(feature.id)];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [...(feature.multiChoice?.defaults ?? [])];
}

export function readPausedSites(snapshot: SyncStorageSnapshot): string[] {
  const value = snapshot[pausedSitesKey];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/**
 * Shared sync storage view for a page or entrypoint: reads `browser.storage.sync` once and keeps a
 * single `onChanged` listener, instead of one pair per feature.
 */
export interface FeatureHub {
  ready: Promise<SyncStorageSnapshot>;
  getSnapshot(): SyncStorageSnapshot | undefined;
  subscribe(listener: (snapshot: SyncStorageSnapshot) => void): () => void;
  follow(feature: Feature, apply: (on: boolean) => void): () => void;
  whileEnabled(feature: Feature, enable: () => () => void): () => void;
  stop(): void;
}

export function createFeatureHub(host = tabHost()): FeatureHub {
  let snapshot: SyncStorageSnapshot | undefined;
  const listeners = new Set<(data: SyncStorageSnapshot) => void>();
  const cleanups = new Set<() => void>();
  let stopped = false;

  const notify = () => {
    if (!snapshot || stopped) return;
    for (const listener of listeners) listener(snapshot);
  };

  const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== 'sync' || !snapshot || stopped) return;
    const next = { ...snapshot };
    for (const [key, change] of Object.entries(changes)) {
      if (change.newValue === undefined) delete next[key];
      else next[key] = change.newValue;
    }
    snapshot = next;
    notify();
  };
  browser.storage.onChanged.addListener(onChanged);

  const ready = browser.storage.sync.get(null).then((raw) => {
    if (!stopped) {
      snapshot = { ...raw };
      notify();
    }
    return snapshot ?? {};
  });

  const subscribe = (listener: (data: SyncStorageSnapshot) => void) => {
    listeners.add(listener);
    if (snapshot) listener(snapshot);
    return () => {
      listeners.delete(listener);
    };
  };

  const follow = (feature: Feature, apply: (on: boolean) => void) => {
    let last: boolean | undefined;
    const unsub = subscribe((data) => {
      const on = readEnabled(data, feature) && !readPausedSites(data).includes(host);
      if (on === last) return;
      last = on;
      apply(on);
    });
    cleanups.add(unsub);
    return () => {
      cleanups.delete(unsub);
      unsub();
    };
  };

  const runWhileEnabled = (feature: Feature, enable: () => () => void) => {
    let disable: (() => void) | undefined;
    const apply = (on: boolean) => {
      if (on && !disable) disable = enable();
      if (!on && disable) {
        disable();
        disable = undefined;
      }
    };
    const unfollow = follow(feature, apply);
    const cleanup = () => {
      unfollow();
      apply(false);
    };
    cleanups.add(cleanup);
    return () => {
      cleanups.delete(cleanup);
      cleanup();
    };
  };

  return {
    ready,
    getSnapshot: () => snapshot,
    subscribe,
    follow,
    whileEnabled: runWhileEnabled,
    stop() {
      stopped = true;
      browser.storage.onChanged.removeListener(onChanged);
      for (const cleanup of [...cleanups]) cleanup();
      cleanups.clear();
      listeners.clear();
    },
  };
}

/**
 * Calls `apply` with whether the feature should act on this page (switched on, and the site not
 * paused), now and on every change. Returns a function that stops watching.
 */
export async function followFeature(
  feature: Feature,
  apply: (on: boolean) => void,
  host = tabHost(),
) {
  const setting = featureEnabled(feature);
  let enabled: boolean | undefined;
  let paused: boolean | undefined;
  const update = () => {
    if (enabled !== undefined && paused !== undefined) apply(enabled && !paused);
  };
  const unwatchSetting = setting.watch((value) => {
    enabled = value;
    update();
  });
  const unwatchPaused = pausedSites.watch((sites) => {
    paused = sites.includes(host);
    update();
  });
  const [on, sites] = await Promise.all([setting.getValue(), pausedSites.getValue()]);
  enabled ??= on;
  paused ??= sites.includes(host);
  update();
  return () => {
    unwatchSetting();
    unwatchPaused();
  };
}

/**
 * Runs `enable` while the feature is switched on (and its site not paused), and the cleanup it
 * returns when that ends, reacting live. Returns a function that stops watching (and cleans up).
 */
export async function whileEnabled(feature: Feature, enable: () => () => void) {
  let disable: (() => void) | undefined;
  const apply = (on: boolean) => {
    if (on && !disable) disable = enable();
    if (!on && disable) {
      disable();
      disable = undefined;
    }
  };
  const unwatch = await followFeature(feature, apply);
  return () => {
    unwatch();
    apply(false);
  };
}

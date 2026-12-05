import { browser } from 'wxt/browser';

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

/** The host name of the tab's page: the top frame's, also when running inside an iframe. */
export function tabHost(loc: Location | undefined = globalThis.location): string {
  const top = loc?.ancestorOrigins?.[loc.ancestorOrigins.length - 1];
  return (top ? URL.parse(top)?.hostname : undefined) ?? loc?.hostname ?? '';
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
  let pendingChanges: Record<string, { newValue?: unknown }> | undefined;
  const listeners = new Set<(data: SyncStorageSnapshot) => void>();
  const cleanups = new Set<() => void>();
  let stopped = false;

  const notify = () => {
    if (!snapshot || stopped) return;
    for (const listener of listeners) listener(snapshot);
  };

  const applyChanges = (
    target: SyncStorageSnapshot,
    changes: Record<string, { newValue?: unknown }>,
  ) => {
    for (const [key, change] of Object.entries(changes)) {
      if (change.newValue === undefined) delete target[key];
      else target[key] = change.newValue;
    }
  };

  const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== 'sync' || stopped) return;
    if (!snapshot) {
      pendingChanges = { ...pendingChanges, ...changes };
      return;
    }
    const next = { ...snapshot };
    applyChanges(next, changes);
    snapshot = next;
    notify();
  };
  browser.storage.onChanged.addListener(onChanged);

  const ready = browser.storage.sync.get(null).then((raw) => {
    if (!stopped) {
      const initial: SyncStorageSnapshot = { ...raw };
      if (pendingChanges) {
        applyChanges(initial, pendingChanges);
        pendingChanges = undefined;
      }
      snapshot = initial;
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
 * paused), now and on every change. Reads both keys in one IPC call and keeps one listener.
 * Returns a function that stops watching.
 */
export async function followFeature(
  feature: Feature,
  apply: (on: boolean) => void,
  host = tabHost(),
) {
  const flagKey = enabledKey(feature.id);
  let enabled: boolean | undefined;
  let paused: boolean | undefined;
  let last: boolean | undefined;
  let stopped = false;

  const update = () => {
    if (stopped || enabled === undefined || paused === undefined) return;
    const next = enabled && !paused;
    if (next === last) return;
    last = next;
    apply(next);
  };

  const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== 'sync' || stopped) return;
    let relevant = false;
    if (Object.hasOwn(changes, flagKey)) {
      const value = changes[flagKey]?.newValue;
      enabled = typeof value === 'boolean' ? value : feature.enabledByDefault;
      relevant = true;
    }
    if (Object.hasOwn(changes, pausedSitesKey)) {
      const sites = changes[pausedSitesKey]?.newValue;
      paused = Array.isArray(sites) && sites.includes(host);
      relevant = true;
    }
    if (relevant) update();
  };

  browser.storage.onChanged.addListener(onChanged);
  const raw = await browser.storage.sync.get([flagKey, pausedSitesKey]);
  enabled ??= readEnabled(raw, feature);
  paused ??= readPausedSites(raw).includes(host);
  update();

  return () => {
    stopped = true;
    browser.storage.onChanged.removeListener(onChanged);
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

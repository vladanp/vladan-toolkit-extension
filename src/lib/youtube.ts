const maxCachedVideos = 50;

/** Inserts into a Map while keeping its size bounded (FIFO eviction). */
export function setBounded<K, V>(map: Map<K, V>, key: K, value: V, limit = maxCachedVideos) {
  if (!map.has(key) && map.size >= limit) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

/**
 * Looks up something per video, once while it's open: a failed lookup is tried again only when the
 * video is opened again, not on every page change (constant on YouTube). Failures (the service is
 * down, rate limited or blocked) are logged at debug level: not the extension's errors. Returns the
 * function to call with the open video's id on every check.
 */
export function videoLookups<T>(
  what: string,
  lookUp: (videoId: string) => Promise<T>,
  found: (videoId: string, value: T) => void,
) {
  const requested = new Set<string>();
  const failed = new Set<string>();
  let open: string | undefined;
  return (videoId: string | undefined) => {
    if (videoId !== open) {
      open = videoId;
      for (const id of failed) requested.delete(id);
      failed.clear();
    }
    if (!videoId || requested.has(videoId)) return;
    if (requested.size >= maxCachedVideos) {
      const oldest = requested.values().next().value;
      if (oldest !== undefined) requested.delete(oldest);
    }
    requested.add(videoId);
    lookUp(videoId).then(
      (value) => found(videoId, value),
      (error) => {
        console.debug(`Vladan Toolkit: ${what} lookup failed`, error);
        failed.add(videoId);
      },
    );
  };
}

const livePath = /^\/live\/([\w-]{11})(?:\/|$)/;

/** The video id of a YouTube watch or live VOD URL (`/watch?v=…` or `/live/…`), if it is one. */
export function watchPageVideoId(url: string): string | undefined {
  const parsed = URL.parse(url);
  if (!parsed) return undefined;
  if (parsed.pathname === '/watch') {
    const id = parsed.searchParams.get('v');
    return id && /^[\w-]{11}$/.test(id) ? id : undefined;
  }
  return livePath.exec(parsed.pathname)?.[1];
}

const watchMetadataSelector = 'ytd-watch-metadata';

interface NavigationTarget {
  addEventListener(type: 'currententrychange', listener: () => void): void;
  removeEventListener(type: 'currententrychange', listener: () => void): void;
}

export interface WatchPageHub {
  subscribe(listener: (videoId: string | undefined) => void): () => void;
  schedule(): void;
  stop(): void;
}

/**
 * Shared watcher for YouTube watch/live pages: keeps a single MutationObserver (disconnected off
 * watch pages, narrowed to `ytd-watch-metadata` + `<title>` once mounted) and one set of navigation
 * listeners, fanning updates out to every enabled YouTube feature.
 */
export function createWatchPageHub(doc: Document = document): WatchPageHub {
  const listeners = new Set<(videoId: string | undefined) => void>();
  let stopped = false;
  let running = false;
  let frameId: number | undefined;
  let watchedMetadata: Element | null = null;
  let watchedTitle: Element | null = null;
  let watchingDocument = false;

  const disconnectObserver = () => {
    if (watchedMetadata || watchedTitle || watchingDocument) {
      observer.disconnect();
      watchedMetadata = null;
      watchedTitle = null;
      watchingDocument = false;
    }
  };

  const syncObserver = (videoId: string | undefined) => {
    if (!videoId || listeners.size === 0) {
      disconnectObserver();
      return;
    }
    if (watchedMetadata && !watchedMetadata.isConnected) watchedMetadata = null;
    if (watchedTitle && !watchedTitle.isConnected) watchedTitle = null;
    const metadata = doc.querySelector(watchMetadataSelector);
    const titleEl = doc.querySelector('title');
    if (metadata && metadata === watchedMetadata && titleEl === watchedTitle && !watchingDocument) {
      return;
    }
    observer.disconnect();
    watchedMetadata = metadata;
    watchedTitle = titleEl;
    if (titleEl) {
      observer.observe(titleEl, { childList: true, subtree: true, characterData: true });
    } else if (doc.head) {
      observer.observe(doc.head, { childList: true });
    }
    if (metadata) {
      watchingDocument = false;
      observer.observe(metadata, { childList: true, subtree: true });
    } else if (doc.documentElement) {
      watchingDocument = true;
      observer.observe(doc.documentElement, { childList: true, subtree: true });
    }
  };

  const run = () => {
    if (stopped || listeners.size === 0) return;
    const videoId = watchPageVideoId(doc.location.href);
    syncObserver(videoId);
    for (const listener of [...listeners]) listener(videoId);
  };

  const schedule = () => {
    if (frameId !== undefined || stopped || listeners.size === 0) return;
    frameId = requestAnimationFrame(() => {
      frameId = undefined;
      run();
    });
  };

  const observer = new MutationObserver(schedule);
  const win = doc.defaultView as (Window & { navigation?: NavigationTarget }) | null;

  const attachNav = () => {
    if (running) return;
    running = true;
    win?.addEventListener('yt-navigate-start', schedule);
    win?.addEventListener('yt-navigate-finish', schedule);
    win?.addEventListener('popstate', schedule);
    win?.navigation?.addEventListener('currententrychange', schedule);
  };

  const detachNav = () => {
    if (!running) return;
    running = false;
    disconnectObserver();
    if (frameId !== undefined) {
      cancelAnimationFrame(frameId);
      frameId = undefined;
    }
    win?.removeEventListener('yt-navigate-start', schedule);
    win?.removeEventListener('yt-navigate-finish', schedule);
    win?.removeEventListener('popstate', schedule);
    win?.navigation?.removeEventListener('currententrychange', schedule);
  };

  return {
    subscribe(listener) {
      if (stopped) return () => {};
      listeners.add(listener);
      attachNav();
      const videoId = watchPageVideoId(doc.location.href);
      syncObserver(videoId);
      listener(videoId);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) detachNav();
      };
    },
    schedule,
    stop() {
      stopped = true;
      listeners.clear();
      detachNav();
    },
  };
}

/**
 * Convenience wrapper for a single consumer watching YouTube watch/live page updates.
 */
export function watchWatchPage(
  doc: Document,
  onUpdate: (videoId: string | undefined) => void,
): { schedule: () => void; stop: () => void } {
  const hub = createWatchPageHub(doc);
  hub.subscribe(onUpdate);
  return {
    schedule: () => hub.schedule(),
    stop: () => hub.stop(),
  };
}

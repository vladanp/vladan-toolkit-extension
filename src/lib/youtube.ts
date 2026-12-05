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

/** The video id of a watch page URL (youtube.com/watch?v=…), if it is one. */
export function watchPageVideoId(url: string): string | undefined {
  const parsed = URL.parse(url);
  if (parsed?.pathname !== '/watch') return undefined;
  const id = parsed.searchParams.get('v');
  return id && /^[\w-]{11}$/.test(id) ? id : undefined;
}

const watchMetadataSelector = 'ytd-watch-metadata';

interface NavigationTarget {
  addEventListener(type: 'currententrychange', listener: () => void): void;
  removeEventListener(type: 'currententrychange', listener: () => void): void;
}

/**
 * Calls `onUpdate` whenever a YouTube watch page's video or metadata changes, batched per frame.
 * Keeps its DOM observer disconnected while off `/watch` pages (Home, Subscriptions, Search) and
 * narrows observation to `ytd-watch-metadata` (plus `<title>`) once mounted.
 */
export function watchWatchPage(
  doc: Document,
  onUpdate: (videoId: string | undefined) => void,
): { schedule: () => void; stop: () => void } {
  let stopped = false;
  let frameId: number | undefined;
  let watchedMetadata: Element | null = null;
  let watchedTitle: Element | null = null;
  let watchingDocument = false;

  const syncObserver = (videoId: string | undefined) => {
    if (!videoId) {
      if (watchedMetadata || watchedTitle || watchingDocument) {
        observer.disconnect();
        watchedMetadata = null;
        watchedTitle = null;
        watchingDocument = false;
      }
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
    if (stopped) return;
    const videoId = watchPageVideoId(doc.location.href);
    syncObserver(videoId);
    onUpdate(videoId);
  };

  const schedule = () => {
    if (frameId !== undefined || stopped) return;
    frameId = requestAnimationFrame(() => {
      frameId = undefined;
      run();
    });
  };

  const observer = new MutationObserver(schedule);
  const win = doc.defaultView as (Window & { navigation?: NavigationTarget }) | null;
  win?.addEventListener('yt-navigate-finish', schedule);
  win?.addEventListener('popstate', schedule);
  win?.navigation?.addEventListener('currententrychange', schedule);
  run();

  return {
    schedule,
    stop() {
      stopped = true;
      observer.disconnect();
      if (frameId !== undefined) cancelAnimationFrame(frameId);
      win?.removeEventListener('yt-navigate-finish', schedule);
      win?.removeEventListener('popstate', schedule);
      win?.navigation?.removeEventListener('currententrychange', schedule);
    },
  };
}

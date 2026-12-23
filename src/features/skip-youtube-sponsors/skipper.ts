import { type WatchPageHub, watchPageVideoId } from '@/lib/youtube';
import { skipYoutubeSponsors } from '.';
import {
  type Category,
  defaultCategories,
  effectiveSegmentEnd,
  fetchSegmentsResilient,
  nextUpcomingSegment,
  type Segment,
  segmentToSkip,
  skippedCategories,
} from './segments';

interface VideoState {
  videoId: string;
  categoriesKey: string;
  segments: Segment[];
  /** Segments the user chose to watch (seeked into, or pressed Undo). */
  allowed: Set<Segment>;
  /** Where the user seeked to; also applied to segments that arrive later. */
  userSeeks: number[];
  /** Number of failed lookups so transient errors retry with backoff instead of locking empty. */
  failures: number;
  nextRetryAt: number;
  loading: boolean;
}

export interface SkipperHandle {
  stop(): void;
  refresh(): void;
}

const maxCachedVideos = 50;
const maxRetriesPerVideo = 3;
const retryBaseMs = 10_000;
const ownSeekWindowMs = 1500;
const userInputWindowMs = 1200;

export const categoryColors: Record<Category, string> = {
  sponsor: '#00d400',
  selfpromo: '#facc15',
  interaction: '#c084fc',
  intro: '#22d3ee',
  outro: '#3b82f6',
  preview: '#38bdf8',
  filler: '#a855f7',
  exclusive_access: '#10b981',
  music_offtopic: '#fb923c',
};

function allowSegmentsAt(state: VideoState, time: number) {
  for (const s of state.segments) if (time >= s.start && time < s.end) state.allowed.add(s);
}

/**
 * Skips SponsorBlock segments in the main YouTube player while it plays, marks segments on the
 * seekbar (including chaptered videos), and shows a modern toast with Undo (Backspace).
 */
export function startSkipping(
  getCategories: () => readonly Category[] = () => defaultCategories,
  options: {
    doc?: Document;
    watchHub?: WatchPageHub;
    loadSegments?: (videoId: string, categories: readonly Category[]) => Promise<Segment[]>;
  } = {},
): SkipperHandle {
  const doc = options.doc ?? document;
  const win = doc.defaultView ?? window;
  const loadSegments = options.loadSegments ?? fetchSegmentsResilient;

  const cache = new Map<string, Promise<Segment[]>>();
  let state: VideoState | undefined;
  let ownSeekTo: number | undefined;
  let ownSeekAt = 0;
  let lastTime: number | undefined;
  let hasPlayed = false;
  let lastUserInputAt = Number.NEGATIVE_INFINITY;
  let skipTimer: ReturnType<typeof setTimeout> | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let notice: HTMLElement | undefined;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  let onUndoShortcut: ((event: KeyboardEvent) => void) | undefined;
  let markerOverlay: HTMLElement | undefined;
  let markersRenderedFor: VideoState | undefined;
  let markersDuration = 0;
  let stopped = false;

  const markerContainerAttribute = 'data-vladan-toolkit-segments';
  const markerAttribute = 'data-vladan-toolkit-segment';

  const clearSkipTimer = () => {
    if (skipTimer !== undefined) {
      clearTimeout(skipTimer);
      skipTimer = undefined;
    }
  };

  const clearRetryTimer = () => {
    if (retryTimer !== undefined) {
      clearTimeout(retryTimer);
      retryTimer = undefined;
    }
  };

  const clearMarkers = () => {
    markerOverlay?.remove();
    markerOverlay = undefined;
    markersRenderedFor = undefined;
    markersDuration = 0;
    for (const el of doc.querySelectorAll(`[${markerContainerAttribute}], [${markerAttribute}]`)) {
      el.remove();
    }
  };

  const clearNotice = () => {
    clearTimeout(noticeTimer);
    noticeTimer = undefined;
    if (onUndoShortcut) {
      doc.removeEventListener('keydown', onUndoShortcut, true);
      onUndoShortcut = undefined;
    }
    notice?.remove();
    notice = undefined;
  };

  const findMainPlayerAndVideo = (): { player: Element; video: HTMLVideoElement } | undefined => {
    const player = doc.querySelector('#movie_player');
    if (!player) return undefined;
    const video = player.querySelector('video');
    if (!(video instanceof HTMLVideoElement)) return undefined;
    return { player, video };
  };

  const mainPlayerAndVideoFromEvent = (target: EventTarget | null) => {
    if (!(target instanceof HTMLVideoElement)) return undefined;
    const player = target.closest('#movie_player');
    if (!player || player.classList.contains('ad-showing')) return undefined; // Ads play in the same <video>.
    return { player, video: target };
  };

  const renderMarkers = (player: Element, current: VideoState, duration: number) => {
    if (!Number.isFinite(duration) || duration <= 0 || current.segments.length === 0) {
      clearMarkers();
      return;
    }
    // Prefer the full-width .ytp-progress-bar so chaptered videos (multiple .ytp-progress-list
    // elements) still position markers across the whole timeline; fall back to .ytp-progress-list.
    const host =
      player.querySelector('.ytp-progress-bar') ?? player.querySelector('.ytp-progress-list');
    if (!host) return;
    if (
      markersRenderedFor === current &&
      Math.abs(markersDuration - duration) < 0.5 &&
      markerOverlay?.isConnected &&
      host.contains(markerOverlay)
    ) {
      return;
    }
    clearMarkers();
    const container = doc.createElement('div');
    container.setAttribute(markerContainerAttribute, '');
    container.style.cssText =
      'position:absolute;inset:0;pointer-events:none;z-index:35;overflow:hidden;border-radius:inherit';

    for (const segment of current.segments) {
      const start = Math.max(0, Math.min(segment.start, duration));
      const end = Math.max(start, Math.min(segment.end, duration));
      const width = ((end - start) / duration) * 100;
      if (width <= 0) continue;
      const bar = doc.createElement('div');
      bar.setAttribute(markerAttribute, segment.category);
      bar.style.cssText =
        `position:absolute;top:0;bottom:0;left:${(start / duration) * 100}%;width:${width}%;` +
        `background:${categoryColors[segment.category]};opacity:0.82;pointer-events:none`;
      container.append(bar);
    }
    host.append(container);
    markerOverlay = container;
    markersRenderedFor = current;
    markersDuration = duration;
  };

  let lastHref: string | undefined;
  let lastVideoId: string | undefined;
  let lastCategoriesRef: readonly Category[] | undefined;
  let lastCategoriesKey = '';

  const currentVideoId = () => {
    const href = doc.location.href;
    if (href !== lastHref) {
      lastHref = href;
      lastVideoId = watchPageVideoId(href);
    }
    return lastVideoId;
  };

  const currentCategoriesKey = (categories: readonly Category[]) => {
    if (categories !== lastCategoriesRef) {
      lastCategoriesRef = categories;
      lastCategoriesKey = [...categories].sort().join(',');
    }
    return lastCategoriesKey;
  };

  const fetchForState = (target: VideoState, categories: readonly Category[]) => {
    const cacheKey = `${target.videoId}:${target.categoriesKey}`;
    let promise = cache.get(cacheKey);
    if (!promise) {
      if (cache.size >= maxCachedVideos) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      promise = loadSegments(target.videoId, categories);
      cache.set(cacheKey, promise);
    }
    target.loading = true;
    promise.then(
      (segments) => {
        target.loading = false;
        if (stopped || state !== target) return;
        target.segments = segments;
        target.failures = 0;
        for (const time of target.userSeeks) allowSegmentsAt(target, time);
        const found = findMainPlayerAndVideo();
        if (found && !found.player.classList.contains('ad-showing')) {
          renderMarkers(found.player, target, found.video.duration);
          checkPlayback(found.player, found.video);
        }
      },
      (error) => {
        target.loading = false;
        cache.delete(cacheKey);
        console.debug('Vladan Toolkit: SponsorBlock lookup failed', error);
        if (stopped || state !== target) return;
        target.failures++;
        if (target.failures <= maxRetriesPerVideo) {
          const delay = retryBaseMs * target.failures;
          target.nextRetryAt = Date.now() + delay;
          clearRetryTimer();
          retryTimer = setTimeout(() => {
            retryTimer = undefined;
            if (!stopped && state === target && !target.loading) {
              fetchForState(target, getCategories());
            }
          }, delay);
        }
      },
    );
  };

  /** State of the video on this watch/live page, prefetching immediately when new or updated. */
  const ensureState = (player?: Element, duration?: number) => {
    const videoId = currentVideoId();
    if (!videoId) {
      if (state) {
        state = undefined;
        lastTime = undefined;
        hasPlayed = false;
        clearSkipTimer();
        clearRetryTimer();
        clearNotice();
        clearMarkers();
      }
      return undefined;
    }
    const categories = getCategories();
    const categoriesKey = currentCategoriesKey(categories);
    if (state?.videoId !== videoId || state.categoriesKey !== categoriesKey) {
      const sameVideo = state?.videoId === videoId;
      if (!sameVideo) {
        clearNotice();
        lastTime = undefined;
        hasPlayed = false;
        ownSeekTo = undefined;
      }
      clearSkipTimer();
      clearRetryTimer();
      clearMarkers();
      const fresh: VideoState = {
        videoId,
        categoriesKey,
        segments: [],
        allowed: new Set(),
        userSeeks: sameVideo && state ? state.userSeeks : [],
        failures: 0,
        nextRetryAt: 0,
        loading: false,
      };
      state = fresh;
      fetchForState(fresh, categories);
    } else if (
      state &&
      !state.loading &&
      state.failures > 0 &&
      state.failures <= maxRetriesPerVideo &&
      Date.now() >= state.nextRetryAt
    ) {
      fetchForState(state, categories);
    } else if (
      state &&
      state.segments.length > 0 &&
      player &&
      duration &&
      Number.isFinite(duration)
    ) {
      renderMarkers(player, state, duration);
    }
    return state;
  };

  const showNotice = (player: Element, video: HTMLVideoElement, segment: Segment) => {
    clearNotice();
    const durationMs = 5000;
    const box = doc.createElement('div');
    box.dataset.vladanToolkit = skipYoutubeSponsors.id;
    box.setAttribute('role', 'status');
    box.style.cssText =
      'position:absolute;left:16px;bottom:76px;z-index:70;display:flex;gap:10px;align-items:center;' +
      'padding:9px 14px;border-radius:10px;background:rgba(15,15,18,.9);color:#f5f5f7;' +
      'border:1px solid rgba(255,255,255,.14);box-shadow:0 8px 24px rgba(0,0,0,.45);' +
      'backdrop-filter:blur(12px);font:500 13px/1.35 Roboto,Arial,sans-serif;' +
      'pointer-events:auto;overflow:hidden';

    const dot = doc.createElement('span');
    dot.setAttribute('aria-hidden', 'true');
    dot.style.cssText =
      `width:8px;height:8px;border-radius:9999px;flex-shrink:0;` +
      `background:${categoryColors[segment.category]};box-shadow:0 0 8px ${categoryColors[segment.category]}`;
    box.append(dot);

    const text = doc.createElement('span');
    text.textContent = `Skipped ${skippedCategories[segment.category]}`;
    box.append(text);

    const doUndo = () => {
      state?.allowed.add(segment);
      ownSeekTo = segment.start;
      ownSeekAt = win.performance.now();
      video.currentTime = segment.start;
      clearNotice();
    };

    const undo = doc.createElement('button');
    undo.type = 'button';
    undo.textContent = 'Undo';
    undo.title = 'Undo skip (Backspace)';
    undo.style.cssText =
      'all:unset;cursor:pointer;color:#60a5fa;font:inherit;font-weight:700;' +
      'padding:2px 8px;border-radius:6px;background:rgba(96,165,250,.14);margin-left:2px';
    undo.addEventListener('focus', () => {
      if (undo.matches(':focus-visible')) undo.style.outline = '2px solid #60a5fa';
    });
    undo.addEventListener('blur', () => {
      undo.style.outline = '';
    });
    undo.addEventListener('click', (event) => {
      event.stopPropagation(); // Don't let the player toggle play/pause.
      doUndo();
    });
    box.append(undo);

    const kbd = doc.createElement('span');
    kbd.setAttribute('aria-hidden', 'true');
    kbd.textContent = '⌫';
    kbd.style.cssText = 'font-size:11px;opacity:.55;margin-left:-4px';
    box.append(kbd);

    const progress = doc.createElement('div');
    progress.setAttribute('aria-hidden', 'true');
    progress.style.cssText =
      `position:absolute;left:0;right:0;bottom:0;height:2px;transform-origin:left;` +
      `background:${categoryColors[segment.category]};opacity:.75;` +
      `transition:transform ${durationMs}ms linear;transform:scaleX(1)`;
    box.append(progress);

    onUndoShortcut = (event: KeyboardEvent) => {
      if (event.key !== 'Backspace' || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      doUndo();
    };
    doc.addEventListener('keydown', onUndoShortcut, true);

    const scheduleDismiss = () => {
      clearTimeout(noticeTimer);
      progress.style.transition = `transform ${durationMs}ms linear`;
      progress.style.transform = 'scaleX(0)';
      noticeTimer = setTimeout(clearNotice, durationMs);
    };
    box.addEventListener('mouseenter', () => {
      clearTimeout(noticeTimer);
      progress.style.transition = 'none';
      progress.style.transform = 'scaleX(1)';
    });
    box.addEventListener('mouseleave', scheduleDismiss);

    player.append(box);
    notice = box;
    // Kick off the bar transition on the next frame so it animates smoothly.
    requestAnimationFrame(() => {
      if (notice === box) scheduleDismiss();
    });
    noticeTimer = setTimeout(clearNotice, durationMs + 100);
  };

  const scheduleNextSkip = (player: Element, video: HTMLVideoElement, current: VideoState) => {
    clearSkipTimer();
    if (video.paused || video.ended || player.classList.contains('ad-showing')) return;
    const next = nextUpcomingSegment(
      current.segments,
      video.currentTime,
      video.duration,
      current.allowed,
    );
    if (!next) return;
    const rate = video.playbackRate > 0 ? video.playbackRate : 1;
    const delayMs = ((next.start - video.currentTime) / rate) * 1000;
    // Cap timer horizon so long videos don't hold stale long timers; timeupdate keeps rescheduling.
    if (delayMs > 0 && delayMs <= 30_000) {
      skipTimer = setTimeout(
        () => {
          skipTimer = undefined;
          if (!stopped && !player.classList.contains('ad-showing')) checkPlayback(player, video);
        },
        Math.max(0, delayMs),
      );
    }
  };

  const checkPlayback = (player: Element, video: HTMLVideoElement) => {
    if (player.classList.contains('ad-showing')) {
      clearSkipTimer();
      return;
    }
    const current = ensureState(player, video.duration);
    if (!current) return;
    const segment = segmentToSkip(
      current.segments,
      video.currentTime,
      video.duration,
      current.allowed,
    );
    if (segment) {
      clearSkipTimer();
      const target = effectiveSegmentEnd(segment, video.duration);
      ownSeekTo = target;
      ownSeekAt = win.performance.now();
      lastTime = target;
      video.currentTime = target;
      showNotice(player, video, segment);
      scheduleNextSkip(player, video, current);
      return;
    }
    scheduleNextSkip(player, video, current);
  };

  const onTimeUpdate = (event: Event) => {
    const match = mainPlayerAndVideoFromEvent(event.target);
    if (!match) return;
    const { player, video } = match;
    if (!video.paused && video.currentTime > 0.25) hasPlayed = true;
    lastTime = video.currentTime;
    checkPlayback(player, video);
  };

  const onPlayOrRate = (event: Event) => {
    const match = mainPlayerAndVideoFromEvent(event.target);
    if (!match) return;
    checkPlayback(match.player, match.video);
  };

  const onPause = (event: Event) => {
    if (mainPlayerAndVideoFromEvent(event.target)) clearSkipTimer();
  };

  const onLoadedMetadata = (event: Event) => {
    const match = mainPlayerAndVideoFromEvent(event.target);
    if (!match) return;
    ensureState(match.player, match.video.duration);
    checkPlayback(match.player, match.video);
  };

  // `seeking` (not `seeked`): the browser fires `timeupdate` at the new position before `seeked`.
  const onSeeking = (event: Event) => {
    const match = mainPlayerAndVideoFromEvent(event.target);
    if (!match) return;
    const { player, video } = match;
    const now = win.performance.now();
    if (
      ownSeekTo !== undefined &&
      now - ownSeekAt < ownSeekWindowMs &&
      Math.abs(video.currentTime - ownSeekTo) < 2
    ) {
      ownSeekTo = undefined;
      return;
    }
    const current = ensureState(player, video.duration);
    if (!current) return;
    // Ignore automatic player seeks that aren't the user scrubbing into a segment:
    // 1. Initial load seek to ~0 before playback has started.
    // 2. Internal MSE quality/audio track switches that re-seek to almost the same timestamp.
    const recentInput = now - lastUserInputAt < userInputWindowMs;
    if (!recentInput) {
      if (!hasPlayed && video.currentTime < 0.5) return;
      if (lastTime !== undefined && Math.abs(video.currentTime - lastTime) < 0.75) return;
    }
    lastTime = video.currentTime;
    // The user jumped here: let them watch a segment they landed in.
    current.userSeeks.push(video.currentTime);
    allowSegmentsAt(current, video.currentTime);
  };

  const onUserInput = () => {
    lastUserInputAt = win.performance.now();
  };

  const onNavigate = () => {
    const found = findMainPlayerAndVideo();
    ensureState(found?.player, found?.video.duration);
  };

  const unsubWatchHub = options.watchHub?.subscribe(() => onNavigate());
  if (!options.watchHub) {
    win.addEventListener('yt-navigate-start', onNavigate);
    win.addEventListener('yt-navigate-finish', onNavigate);
    win.addEventListener('popstate', onNavigate);
  }

  doc.addEventListener('timeupdate', onTimeUpdate, true);
  doc.addEventListener('seeking', onSeeking, true);
  doc.addEventListener('seeked', onPlayOrRate, true);
  doc.addEventListener('play', onPlayOrRate, true);
  doc.addEventListener('playing', onPlayOrRate, true);
  doc.addEventListener('ratechange', onPlayOrRate, true);
  doc.addEventListener('durationchange', onLoadedMetadata, true);
  doc.addEventListener('loadedmetadata', onLoadedMetadata, true);
  doc.addEventListener('pause', onPause, true);
  doc.addEventListener('pointerdown', onUserInput, true);
  doc.addEventListener('keydown', onUserInput, true);

  // Prefetch right away if we're already on a watch/live page (even if paused or during an ad).
  onNavigate();

  return {
    refresh() {
      if (stopped) return;
      const found = findMainPlayerAndVideo();
      ensureState(found?.player, found?.video.duration);
    },
    stop() {
      stopped = true;
      unsubWatchHub?.();
      if (!options.watchHub) {
        win.removeEventListener('yt-navigate-start', onNavigate);
        win.removeEventListener('yt-navigate-finish', onNavigate);
        win.removeEventListener('popstate', onNavigate);
      }
      doc.removeEventListener('timeupdate', onTimeUpdate, true);
      doc.removeEventListener('seeking', onSeeking, true);
      doc.removeEventListener('seeked', onPlayOrRate, true);
      doc.removeEventListener('play', onPlayOrRate, true);
      doc.removeEventListener('playing', onPlayOrRate, true);
      doc.removeEventListener('ratechange', onPlayOrRate, true);
      doc.removeEventListener('durationchange', onLoadedMetadata, true);
      doc.removeEventListener('loadedmetadata', onLoadedMetadata, true);
      doc.removeEventListener('pause', onPause, true);
      doc.removeEventListener('pointerdown', onUserInput, true);
      doc.removeEventListener('keydown', onUserInput, true);
      clearSkipTimer();
      clearRetryTimer();
      clearNotice();
      clearMarkers();
      cache.clear();
    },
  };
}

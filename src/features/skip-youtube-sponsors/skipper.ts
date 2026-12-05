import { watchPageVideoId } from '@/lib/youtube';
import { skipYoutubeSponsors } from '.';
import {
  type Category,
  defaultCategories,
  fetchSegments,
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
}

const maxCachedVideos = 50;

function allowSegmentsAt(state: VideoState, time: number) {
  for (const s of state.segments) if (time >= s.start && time < s.end) state.allowed.add(s);
}

/**
 * Skips SponsorBlock segments in the main YouTube player while it plays, showing a short notice with
 * Undo. Returns a function that stops it.
 */
export function startSkipping(
  getCategories: () => readonly Category[] = () => defaultCategories,
): () => void {
  const cache = new Map<string, Promise<Segment[]>>();
  let state: VideoState | undefined;
  let ownSeekTo: number | undefined;
  let notice: HTMLElement | undefined;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;

  const segmentsFor = (videoId: string, categories: readonly Category[], key: string) => {
    const cacheKey = `${videoId}:${key}`;
    let segments = cache.get(cacheKey);
    if (!segments) {
      if (cache.size >= maxCachedVideos) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      segments = fetchSegments(videoId, fetch, categories).catch((error) => {
        // The service is down or blocked: not the extension's error, so not on the errors page.
        console.debug('Vladan Toolkit: SponsorBlock lookup failed', error);
        cache.delete(cacheKey); // Try again next time the video is opened.
        return [];
      });
      cache.set(cacheKey, segments);
    }
    return segments;
  };

  let lastHref: string | undefined;
  let lastVideoId: string | undefined;
  let lastCategoriesRef: readonly Category[] | undefined;
  let lastCategoriesKey = '';

  const currentVideoId = () => {
    const href = location.href;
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

  // Only the main player (not hover previews); media events don't bubble, so listen in capture phase.
  const mainPlayerAndVideo = (target: EventTarget | null) => {
    if (!(target instanceof HTMLVideoElement)) return undefined;
    const player = target.closest('#movie_player');
    if (!player || player.classList.contains('ad-showing')) return undefined; // Ads play in the same <video>.
    return { player, video: target };
  };

  const markerAttribute = 'data-vladan-toolkit-segment';
  const categoryColors: Record<Category, string> = {
    sponsor: '#00d400',
    selfpromo: '#ffff00',
    interaction: '#cc00ff',
    intro: '#00ffff',
    outro: '#0202ed',
    preview: '#008fd6',
    filler: '#7300ff',
    exclusive_access: '#008a5c',
    music_offtopic: '#ff9900',
  };

  let onUndoShortcut: ((event: KeyboardEvent) => void) | undefined;

  const clearMarkers = () => {
    for (const marker of document.querySelectorAll(`[${markerAttribute}]`)) marker.remove();
  };

  const renderMarkers = (player: Element, segments: readonly Segment[], duration: number) => {
    clearMarkers();
    if (!Number.isFinite(duration) || duration <= 0 || segments.length === 0) return;
    const progressList = player.querySelector('.ytp-progress-list');
    if (!progressList) return;
    for (const segment of segments) {
      const start = Math.max(0, Math.min(segment.start, duration));
      const end = Math.max(start, Math.min(segment.end, duration));
      const width = ((end - start) / duration) * 100;
      if (width <= 0) continue;
      const bar = document.createElement('div');
      bar.setAttribute(markerAttribute, segment.category);
      bar.style.cssText =
        `position:absolute;top:0;bottom:0;left:${(start / duration) * 100}%;width:${width}%;` +
        `background:${categoryColors[segment.category]};opacity:0.75;pointer-events:none;z-index:35`;
      progressList.append(bar);
    }
  };

  const clearNotice = () => {
    clearTimeout(noticeTimer);
    noticeTimer = undefined;
    if (onUndoShortcut) {
      document.removeEventListener('keydown', onUndoShortcut, true);
      onUndoShortcut = undefined;
    }
    notice?.remove();
    notice = undefined;
  };

  let markersRenderedFor: VideoState | undefined;

  /** State of the video on this watch page, looking up its segments when it's new or categories changed. */
  const currentState = (player?: Element, duration?: number) => {
    const videoId = currentVideoId();
    if (!videoId) return undefined;
    const categories = getCategories();
    const categoriesKey = currentCategoriesKey(categories);
    if (state?.videoId !== videoId || state.categoriesKey !== categoriesKey) {
      if (state?.videoId !== videoId) clearNotice();
      clearMarkers();
      markersRenderedFor = undefined;
      const fresh: VideoState = {
        videoId,
        categoriesKey,
        segments: [],
        allowed: new Set(),
        userSeeks: state?.videoId === videoId ? state.userSeeks : [],
      };
      state = fresh;
      segmentsFor(videoId, categories, categoriesKey).then((segments) => {
        fresh.segments = segments;
        for (const time of fresh.userSeeks) allowSegmentsAt(fresh, time);
        if (state === fresh && player && duration) {
          markersRenderedFor = fresh;
          renderMarkers(player, segments, duration);
        }
      });
    } else if (
      state &&
      markersRenderedFor !== state &&
      state.segments.length > 0 &&
      player &&
      duration &&
      Number.isFinite(duration)
    ) {
      markersRenderedFor = state;
      renderMarkers(player, state.segments, duration);
    }
    return state;
  };

  const onTimeUpdate = (event: Event) => {
    const match = mainPlayerAndVideo(event.target);
    if (!match) return;
    const { player, video } = match;
    const current = currentState(player, video.duration);
    if (!current) return;
    const segment = segmentToSkip(
      current.segments,
      video.currentTime,
      video.duration,
      current.allowed,
    );
    if (!segment) return;
    ownSeekTo = Number.isFinite(video.duration)
      ? Math.min(segment.end, video.duration)
      : segment.end;
    video.currentTime = ownSeekTo;
    showNotice(player, video, segment);
  };

  // `seeking` (not `seeked`): the browser fires `timeupdate` at the new position before `seeked`.
  const onSeeking = (event: Event) => {
    const match = mainPlayerAndVideo(event.target);
    if (!match) return;
    const { player, video } = match;
    if (ownSeekTo !== undefined && Math.abs(video.currentTime - ownSeekTo) < 1) {
      ownSeekTo = undefined;
      return;
    }
    const current = currentState(player, video.duration);
    if (!current) return;
    // The user jumped here: let them watch a segment they landed in.
    current.userSeeks.push(video.currentTime);
    allowSegmentsAt(current, video.currentTime);
  };

  const showNotice = (player: Element, video: HTMLVideoElement, segment: Segment) => {
    clearNotice();
    const box = document.createElement('div');
    box.dataset.vladanToolkit = skipYoutubeSponsors.id;
    box.setAttribute('role', 'status');
    box.style.cssText =
      'position:absolute;left:12px;bottom:72px;z-index:70;display:flex;gap:12px;align-items:center;' +
      'padding:8px 12px;border-radius:8px;background:rgba(0,0,0,.8);color:#fff;' +
      'font:500 14px/1.4 Roboto,Arial,sans-serif;pointer-events:auto';
    box.append(`Skipped ${skippedCategories[segment.category]}`);

    const doUndo = () => {
      state?.allowed.add(segment);
      video.currentTime = segment.start;
      clearNotice();
    };

    const undo = document.createElement('button');
    undo.type = 'button';
    undo.textContent = 'Undo';
    undo.title = 'Undo skip (Backspace)';
    undo.style.cssText =
      'all:unset;cursor:pointer;color:#3ea6ff;font:inherit;font-weight:700;padding:0 4px;border-radius:4px';
    undo.addEventListener('focus', () => {
      if (undo.matches(':focus-visible')) undo.style.outline = '2px solid #3ea6ff';
    });
    undo.addEventListener('blur', () => {
      undo.style.outline = '';
    });
    undo.addEventListener('click', (event) => {
      event.stopPropagation(); // Don't let the player toggle play/pause.
      doUndo();
    });
    box.append(undo);

    onUndoShortcut = (event: KeyboardEvent) => {
      if (event.key !== 'Backspace' || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      doUndo();
    };
    document.addEventListener('keydown', onUndoShortcut, true);

    const scheduleDismiss = () => {
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(clearNotice, 5000);
    };
    box.addEventListener('mouseenter', () => clearTimeout(noticeTimer));
    box.addEventListener('mouseleave', scheduleDismiss);

    player.append(box);
    scheduleDismiss();
    notice = box;
  };

  document.addEventListener('timeupdate', onTimeUpdate, true);
  document.addEventListener('seeking', onSeeking, true);
  return () => {
    document.removeEventListener('timeupdate', onTimeUpdate, true);
    document.removeEventListener('seeking', onSeeking, true);
    clearNotice();
    clearMarkers();
    cache.clear();
  };
}

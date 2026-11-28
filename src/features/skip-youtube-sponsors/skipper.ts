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

  // Only the main player (not hover previews); media events don't bubble, so listen in capture phase.
  const mainVideo = (target: EventTarget | null) =>
    target instanceof HTMLVideoElement && target.closest('#movie_player') ? target : undefined;

  /** State of the video on this watch page, looking up its segments when it's new or categories changed. */
  const currentState = () => {
    const videoId = watchPageVideoId(location.href);
    if (!videoId) return undefined;
    const categories = getCategories();
    const categoriesKey = [...categories].sort().join(',');
    if (state?.videoId !== videoId || state.categoriesKey !== categoriesKey) {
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
      });
    }
    return state;
  };

  const clearNotice = () => {
    clearTimeout(noticeTimer);
    noticeTimer = undefined;
    notice?.remove();
    notice = undefined;
  };

  const onTimeUpdate = (event: Event) => {
    const video = mainVideo(event.target);
    if (!video || video.closest('.ad-showing')) return; // Ads play in the same <video>.
    const current = currentState();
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
    showNotice(video, segment);
  };

  // `seeking` (not `seeked`): the browser fires `timeupdate` at the new position before `seeked`.
  const onSeeking = (event: Event) => {
    const video = mainVideo(event.target);
    if (!video || video.closest('.ad-showing')) return;
    if (ownSeekTo !== undefined && Math.abs(video.currentTime - ownSeekTo) < 1) {
      ownSeekTo = undefined;
      return;
    }
    const current = currentState();
    if (!current) return;
    // The user jumped here: let them watch a segment they landed in.
    current.userSeeks.push(video.currentTime);
    allowSegmentsAt(current, video.currentTime);
  };

  const showNotice = (video: HTMLVideoElement, segment: Segment) => {
    clearNotice();
    const box = document.createElement('div');
    box.dataset.vladanToolkit = skipYoutubeSponsors.id;
    box.setAttribute('role', 'status');
    box.style.cssText =
      'position:absolute;left:12px;bottom:72px;z-index:70;display:flex;gap:12px;align-items:center;' +
      'padding:8px 12px;border-radius:8px;background:rgba(0,0,0,.8);color:#fff;' +
      'font:500 14px/1.4 Roboto,Arial,sans-serif;pointer-events:auto';
    box.append(`Skipped ${skippedCategories[segment.category]}`);

    const undo = document.createElement('button');
    undo.type = 'button';
    undo.textContent = 'Undo';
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
      state?.allowed.add(segment);
      video.currentTime = segment.start;
      clearNotice();
    });
    box.append(undo);

    const scheduleDismiss = () => {
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(clearNotice, 5000);
    };
    box.addEventListener('mouseenter', () => clearTimeout(noticeTimer));
    box.addEventListener('mouseleave', scheduleDismiss);

    (video.closest('#movie_player') ?? document.body).append(box);
    scheduleDismiss();
    notice = box;
  };

  document.addEventListener('timeupdate', onTimeUpdate, true);
  document.addEventListener('seeking', onSeeking, true);
  return () => {
    document.removeEventListener('timeupdate', onTimeUpdate, true);
    document.removeEventListener('seeking', onSeeking, true);
    clearNotice();
    cache.clear();
  };
}

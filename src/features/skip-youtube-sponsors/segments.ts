import { fetchViaBackground, fetchWithTimeout } from '@/lib/background-fetch';

// SponsorBlock (https://sponsor.ajay.app, data CC BY-NC-SA 4.0): crowdsourced segments of YouTube videos.
const primaryApi = 'https://sponsor.ajay.app/api/skipSegments/';
const fallbackApi = 'https://api.sponsor.ajay.app/api/skipSegments/';

/** SponsorBlock categories the user can skip, with the label shown after skipping. */
export const skippedCategories = {
  sponsor: 'sponsor',
  selfpromo: 'self promotion',
  interaction: 'subscribe reminder',
  intro: 'intro',
  outro: 'outro',
  preview: 'preview',
  filler: 'filler',
  exclusive_access: 'exclusive access',
  music_offtopic: 'non-music section',
} as const;
export type Category = keyof typeof skippedCategories;

/** Categories skipped by default when the user hasn't customized them. */
export const defaultCategories: readonly Category[] = [
  'sponsor',
  'selfpromo',
  'interaction',
  'intro',
];

export function isCategory(value: string): value is Category {
  return Object.hasOwn(skippedCategories, value);
}

export interface Segment {
  start: number;
  end: number;
  category: Category;
  /** Length of the video the segment was submitted for, in seconds (0 = unknown). */
  videoDuration: number;
}

interface ApiVideo {
  videoID: string;
  segments: {
    segment: [number, number];
    category: string;
    actionType: string;
    videoDuration?: number;
  }[];
}

/** Hex SHA-256 prefix of a video id: the only thing sent to SponsorBlock (k anonymity). */
export async function hashPrefix(videoId: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(videoId));
  return [...new Uint8Array(hash, 0, 2)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function parseSegments(
  videos: ApiVideo[],
  videoId: string,
  wantedSet: ReadonlySet<string>,
): Segment[] {
  return (videos.find((video) => video.videoID === videoId)?.segments ?? [])
    .filter((s) => s.actionType === 'skip' && wantedSet.has(s.category))
    .map((s) => ({
      start: s.segment[0],
      end: s.segment[1],
      category: s.category as Category,
      videoDuration: s.videoDuration ?? 0,
    }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start);
}

function buildUrl(base: string, prefix: string, wanted: readonly Category[]): string {
  const query = new URLSearchParams({
    categories: JSON.stringify(wanted),
    actionTypes: JSON.stringify(['skip']),
  });
  return `${base}${prefix}?${query}`;
}

/**
 * Looks up the skippable segments of a video, sorted by start time. The API answers for every video
 * sharing the hash prefix; the requested one is picked locally.
 */
export async function fetchSegments(
  videoId: string,
  fetchFn = fetch,
  categories: readonly Category[] = defaultCategories,
  apiBase = primaryApi,
): Promise<Segment[]> {
  const wanted = categories.filter(isCategory);
  if (wanted.length === 0) return [];
  const wantedSet = new Set<string>(wanted);
  const url = buildUrl(apiBase, await hashPrefix(videoId), wanted);
  const response = await fetchFn(url, { credentials: 'omit' });
  if (response.status === 404) return []; // No segments for any video with this prefix.
  if (!response.ok) throw new Error(`SponsorBlock responded ${response.status}`);
  const videos = (await response.json()) as ApiVideo[];
  return parseSegments(videos, videoId, wantedSet);
}

/**
 * Resilient SponsorBlock lookup for live YouTube playback:
 * 1. Direct fetch to primary endpoint with timeout (fast, keeps service worker idle).
 * 2. On network/CORS/5xx/429 failure, falls back to direct `api.sponsor.ajay.app` and then to
 *    the extension service worker (bypasses page-origin CORS/CSP/content blockers).
 */
export async function fetchSegmentsResilient(
  videoId: string,
  categories: readonly Category[] = defaultCategories,
  directFetch: typeof fetch = (input, init) => fetchWithTimeout(String(input), init, 8000),
  backgroundFetch: typeof fetch = (input) => fetchViaBackground(String(input)),
): Promise<Segment[]> {
  const wanted = categories.filter(isCategory);
  if (wanted.length === 0) return [];
  try {
    return await fetchSegments(videoId, directFetch, wanted, primaryApi);
  } catch {
    // Primary failed (Cloudflare 5xx/429, timeout, or page-origin block): try alternate host, then SW.
  }
  try {
    return await fetchSegments(videoId, directFetch, wanted, fallbackApi);
  } catch {
    // Fall through to extension service worker fetch.
  }
  try {
    return await fetchSegments(videoId, backgroundFetch, wanted, primaryApi);
  } catch {
    return await fetchSegments(videoId, backgroundFetch, wanted, fallbackApi);
  }
}

// A reuploaded or edited video has a different length; allow minor DASH/container rounding drift
// (at least 5s, up to 2% of duration, capped at 15s) while still rejecting re-edited uploads.
function durationTolerance(duration: number): number {
  return Math.min(15, Math.max(5, duration * 0.02));
}

// Don't skip in the last moment of a segment (the jump would be pointless).
const endMargin = 0.2;

export function matchesDuration(segment: Segment, duration: number): boolean {
  return (
    !segment.videoDuration ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    Math.abs(segment.videoDuration - duration) <= durationTolerance(duration)
  );
}

/** Effective end of a segment clamped to the playing video's duration (avoids end-of-video loops). */
export function effectiveSegmentEnd(segment: Segment, duration: number): number {
  return Number.isFinite(duration) && duration > 0 ? Math.min(segment.end, duration) : segment.end;
}

/** The segment playback at `time` is in and should skip, if any. */
export function segmentToSkip(
  segments: readonly Segment[],
  time: number,
  duration: number,
  allowed: ReadonlySet<Segment>,
): Segment | undefined {
  return segments.find(
    (s) =>
      !allowed.has(s) &&
      time >= s.start &&
      time < effectiveSegmentEnd(s, duration) - endMargin &&
      matchesDuration(s, duration),
  );
}

/** The earliest upcoming eligible segment starting after `time`, used to schedule instant skips. */
export function nextUpcomingSegment(
  segments: readonly Segment[],
  time: number,
  duration: number,
  allowed: ReadonlySet<Segment>,
): Segment | undefined {
  return segments.find(
    (s) =>
      !allowed.has(s) &&
      s.start > time &&
      s.start < effectiveSegmentEnd(s, duration) - endMargin &&
      matchesDuration(s, duration),
  );
}

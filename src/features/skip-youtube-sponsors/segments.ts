// SponsorBlock (https://sponsor.ajay.app, data CC BY-NC-SA 4.0): crowdsourced segments of YouTube videos.
const api = 'https://sponsor.ajay.app/api/skipSegments/';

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

/**
 * Looks up the skippable segments of a video, sorted by start time. The API answers for every video
 * sharing the hash prefix; the requested one is picked locally.
 */
export async function fetchSegments(
  videoId: string,
  fetchFn = fetch,
  categories: readonly Category[] = defaultCategories,
): Promise<Segment[]> {
  const wanted = categories.filter(isCategory);
  if (wanted.length === 0) return [];
  const wantedSet = new Set<string>(wanted);
  const query = new URLSearchParams({
    categories: JSON.stringify(wanted),
    actionTypes: JSON.stringify(['skip']),
  });
  const response = await fetchFn(`${api}${await hashPrefix(videoId)}?${query}`, {
    credentials: 'omit',
  });
  if (response.status === 404) return []; // No segments for any video with this prefix.
  if (!response.ok) throw new Error(`SponsorBlock responded ${response.status}`);
  const videos = (await response.json()) as ApiVideo[];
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

// A reuploaded or edited video has a different length; its old segments would skip the wrong parts.
const durationTolerance = 2;
// Don't skip in the last moment of a segment (the jump would be pointless).
const endMargin = 0.2;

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
      time < s.end - endMargin &&
      (!s.videoDuration ||
        !Number.isFinite(duration) ||
        Math.abs(s.videoDuration - duration) <= durationTolerance),
  );
}

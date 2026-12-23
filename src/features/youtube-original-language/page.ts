// Runs in the page's own JavaScript world (no imports): YouTube's player API is only visible there.

/** Attribute on <html> present while the feature is on (set by the isolated world). */
export const originalAudioAttribute = 'data-vladan-toolkit-original-audio';

/** The bits of YouTube's player API (methods on the #movie_player element) this uses. */
export interface AudioTrack {
  getXtags?(): string;
  xtags?: string;
  name?: string;
  displayName?: string;
  isDefault?: boolean;
  [key: string]: unknown;
}
interface Player extends HTMLElement {
  getAvailableAudioTracks?(): AudioTrack[];
  getAudioTrack?(): AudioTrack;
  setAudioTrack?(track: AudioTrack): void;
  getVideoData?(): { video_id?: string };
}

function decodeBase64(value: string): string {
  try {
    return atob(value.replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    return '';
  }
}

/**
 * Whether YouTube tags the track as the original audio: primarily base64 protobuf xtags with
 * "acont"="original", with fallbacks if YouTube changes its internal getter name.
 */
export function isOriginal(track: AudioTrack): boolean {
  const rawXtags = track.getXtags?.() ?? (typeof track.xtags === 'string' ? track.xtags : '');
  if (rawXtags) {
    if (decodeBase64(rawXtags).includes('original')) return true;
    if (rawXtags.includes('acont=original')) return true;
  }
  // Fallback: inspect shallow track metadata objects YouTube uses in newer player builds.
  for (const value of Object.values(track)) {
    if (typeof value === 'string') {
      if (/\(original\)/i.test(value) || value.includes('acont=original')) return true;
    } else if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      if (typeof record.xtags === 'string' && decodeBase64(record.xtags).includes('original')) {
        return true;
      }
      if (typeof record.name === 'string' && /\(original\)/i.test(record.name)) return true;
    }
  }
  return false;
}

/**
 * Page world: when a video with several audio tracks loads (or the switch turns on), plays its
 * original track. Skips ads, retries on `canplay`/`playing` if tracks load late, and acts once per
 * video so a track the user picks afterwards stays.
 */
export function keepOriginalAudio(doc: Document = document) {
  let done: string | undefined;
  const apply = (player: Player | null) => {
    if (
      !player ||
      player.classList.contains('ad-showing') ||
      !doc.documentElement.hasAttribute(originalAudioAttribute)
    ) {
      return;
    }
    const video = player.getVideoData?.().video_id;
    const tracks = player.getAvailableAudioTracks?.() ?? [];
    if (!video || video === done || tracks.length < 2) return;
    const original = tracks.find(isOriginal);
    const current = player.getAudioTrack?.();
    if (!original || !current) return;
    done = video;
    if (!isOriginal(current)) player.setAudioTrack?.(original);
  };
  // Every video (also after in page navigation) loads into the same <video>. Media events don't bubble.
  for (const type of ['loadedmetadata', 'canplay', 'playing'] as const) {
    doc.addEventListener(
      type,
      (event) => {
        if (event.target instanceof HTMLVideoElement) apply(event.target.closest('#movie_player'));
      },
      true,
    );
  }
  new MutationObserver(() => apply(doc.querySelector('#movie_player'))).observe(
    doc.documentElement,
    { attributeFilter: [originalAudioAttribute] },
  );
}

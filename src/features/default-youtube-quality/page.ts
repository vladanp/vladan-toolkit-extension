// Runs in the page's own JavaScript world (no imports): YouTube's player API is only visible there.

/** Attribute on <html> holding the picked quality while the feature is on (set by the isolated world). */
export const qualityAttribute = 'data-vladan-toolkit-quality';

/** YouTube's quality names, best first. */
const ranked = [
  'highres',
  'hd2880',
  'hd2160',
  'hd1440',
  'hd1080',
  'hd720',
  'large',
  'medium',
  'small',
  'tiny',
];

/** The best of the video's qualities that isn't above `preferred` ("best": the best it has). */
export function pickQuality(available: readonly string[], preferred: string): string | undefined {
  const levels = available
    .filter((quality) => ranked.includes(quality))
    .sort((a, b) => ranked.indexOf(a) - ranked.indexOf(b));
  const cap = ranked.indexOf(preferred);
  return levels.find((quality) => ranked.indexOf(quality) >= cap) ?? levels.at(-1);
}

/** The bit of YouTube's player API (methods on the #movie_player element) this uses. */
interface Player extends HTMLElement {
  getAvailableQualityLevels?(): string[];
  setPlaybackQuality?(quality: string): void;
  setPlaybackQualityRange?(min: string, max: string): void;
  getVideoData?(): { video_id?: string };
}

/**
 * Page world: puts the main player in the picked quality whenever a video loads, and when the pick
 * changes. Skips ads, retries on `canplay`/`playing` if levels arrive late (e.g. after a pre-roll
 * ad), and releases the lock when switched off.
 */
export function keepPickedQuality(doc: Document = document) {
  let locked = false;
  let appliedKey: string | undefined;
  const apply = (player: Player | null, force = false) => {
    if (!player || player.classList.contains('ad-showing')) return;
    const preferred = doc.documentElement.getAttribute(qualityAttribute);
    if (!preferred) {
      appliedKey = undefined;
      if (locked) {
        locked = false;
        player.setPlaybackQualityRange?.('tiny', 'highres');
      }
      return;
    }
    const videoId = player.getVideoData?.().video_id ?? '';
    const key = `${videoId}:${preferred}`;
    if (!force && appliedKey === key) return;
    const available = player.getAvailableQualityLevels?.();
    if (!available || available.length === 0) return;
    const quality = pickQuality(available, preferred);
    if (quality) {
      locked = true;
      appliedKey = key;
      player.setPlaybackQualityRange?.(quality, quality);
      player.setPlaybackQuality?.(quality);
    }
  };
  // Every video (also after in page navigation) loads into the same <video>. Media events don't bubble.
  doc.addEventListener(
    'loadedmetadata',
    (event) => {
      if (event.target instanceof HTMLVideoElement) {
        appliedKey = undefined;
        apply(event.target.closest('#movie_player'), true);
      }
    },
    true,
  );
  // Slow connections or post-ad transitions sometimes report empty levels during loadedmetadata.
  for (const type of ['canplay', 'playing'] as const) {
    doc.addEventListener(
      type,
      (event) => {
        if (event.target instanceof HTMLVideoElement) {
          apply(event.target.closest('#movie_player'), false);
        }
      },
      true,
    );
  }
  // A new pick (or the switch turned on/off) also applies to the video that is already playing.
  new MutationObserver(() => apply(doc.querySelector('#movie_player'), true)).observe(
    doc.documentElement,
    { attributeFilter: [qualityAttribute] },
  );
}

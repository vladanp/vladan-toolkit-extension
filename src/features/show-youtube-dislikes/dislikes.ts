import { fetchViaBackground, fetchWithTimeout } from '@/lib/background-fetch';
import { injectStyle } from '@/lib/style';
import { setBounded, videoLookups, type WatchPageHub, watchWatchPage } from '@/lib/youtube';
import { showYoutubeDislikes } from '.';
import css from './dislikes.css?inline';

// Return YouTube Dislike (https://returnyoutubedislike.com): archived counts from before YouTube hid
// them, extrapolated from its users' votes since.
const api = 'https://returnyoutubedislikeapi.com/votes?videoId=';

export async function fetchDislikes(videoId: string): Promise<number> {
  const url = `${api}${encodeURIComponent(videoId)}`;
  let response: Response;
  try {
    response = await fetchWithTimeout(url, { credentials: 'omit' }, 8000);
    if (!response.ok && response.status >= 500) throw new Error(`RYD ${response.status}`);
  } catch {
    response = await fetchViaBackground(url);
  }
  if (!response.ok) throw new Error(`Return YouTube Dislike responded ${response.status}`);
  const { dislikes } = (await response.json()) as { dislikes?: unknown };
  if (typeof dislikes !== 'number') throw new Error('Return YouTube Dislike sent no count');
  return dislikes;
}

const buttonSelector = 'ytd-watch-metadata dislike-button-view-model button';
const countAttribute = 'data-vladan-toolkit-dislikes';

/** Writes the watched video's dislike count into its dislike button. Returns a function that stops. */
export function startShowingDislikes(
  doc: Document = document,
  watchHub?: WatchPageHub,
): () => void {
  const removeStyle = injectStyle(css, showYoutubeDislikes.id, doc);
  const shown = new Map<string, string>(); // Video id to formatted count, once it has arrived.
  let cachedLang: string | undefined;
  let formatter: Intl.NumberFormat | undefined;

  const formatCount = (dislikes: number) => {
    const lang = doc.documentElement.lang || undefined;
    if (!formatter || lang !== cachedLang) {
      cachedLang = lang;
      formatter = new Intl.NumberFormat(lang, { notation: 'compact' });
    }
    return formatter.format(dislikes);
  };

  let schedule = () => {};
  const lookUp = videoLookups('dislike count', fetchDislikes, (videoId, dislikes) => {
    // Like YouTube's own counts: 1.2K, 12K, 521K, 19M.
    setBounded(shown, videoId, formatCount(dislikes));
    schedule();
  });

  const render = (videoId: string | undefined) => {
    lookUp(videoId);
    const text = videoId && shown.get(videoId);
    for (const button of doc.querySelectorAll(buttonSelector)) {
      let count = button.querySelector(`[${countAttribute}]`);
      if (!text) {
        count?.remove(); // Never leave the previous video's count up.
        continue;
      }
      if (!count) {
        count = doc.createElement('span');
        count.setAttribute(countAttribute, '');
        button.append(count);
      }
      if (count.textContent !== text) count.textContent = text;
    }
  };

  let stopWatching: () => void;
  if (watchHub) {
    schedule = () => watchHub.schedule();
    stopWatching = watchHub.subscribe(render);
  } else {
    const owned = watchWatchPage(doc, render);
    schedule = owned.schedule;
    stopWatching = owned.stop;
  }

  return () => {
    stopWatching();
    removeStyle();
    for (const count of doc.querySelectorAll(`[${countAttribute}]`)) count.remove();
  };
}

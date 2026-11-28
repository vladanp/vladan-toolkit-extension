import { injectStyle } from '@/lib/style';
import { videoLookups, watchPageVideoId } from '@/lib/youtube';
import { showYoutubeDislikes } from '.';
import css from './dislikes.css?inline';

// Return YouTube Dislike (https://returnyoutubedislike.com): archived counts from before YouTube hid
// them, extrapolated from its users' votes since.
const api = 'https://returnyoutubedislikeapi.com/votes?videoId=';

export async function fetchDislikes(videoId: string): Promise<number> {
  const response = await fetch(`${api}${encodeURIComponent(videoId)}`, { credentials: 'omit' });
  if (!response.ok) throw new Error(`Return YouTube Dislike responded ${response.status}`);
  const { dislikes } = (await response.json()) as { dislikes?: unknown };
  if (typeof dislikes !== 'number') throw new Error('Return YouTube Dislike sent no count');
  return dislikes;
}

const metadataSelector = 'ytd-watch-metadata';
const buttonSelector = `${metadataSelector} dislike-button-view-model button`;
const countAttribute = 'data-vladan-toolkit-dislikes';

/** Writes the watched video's dislike count into its dislike button. Returns a function that stops. */
export function startShowingDislikes(doc: Document = document): () => void {
  const removeStyle = injectStyle(css, showYoutubeDislikes.id, doc);
  const shown = new Map<string, string>(); // Video id to formatted count, once it has arrived.
  let stopped = false;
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

  const lookUp = videoLookups('dislike count', fetchDislikes, (videoId, dislikes) => {
    // Like YouTube's own counts: 1.2K, 12K, 521K, 19M.
    shown.set(videoId, formatCount(dislikes));
    if (!stopped) render();
  });

  let watchedMetadata: Element | null = null;
  let watchingDocument = false;

  const attachObserver = () => {
    const metadata = doc.querySelector(metadataSelector);
    if (metadata && metadata === watchedMetadata && !watchingDocument) return;
    observer.disconnect();
    watchedMetadata = metadata;
    if (doc.head)
      observer.observe(doc.head, { childList: true, subtree: true, characterData: true });
    if (metadata) {
      watchingDocument = false;
      observer.observe(metadata, { childList: true, subtree: true });
    } else if (doc.documentElement) {
      watchingDocument = true;
      observer.observe(doc.documentElement, { childList: true, subtree: true });
    }
  };

  // YouTube rerenders the buttons and swaps videos without loading a new page.
  const render = () => {
    if (watchedMetadata && !watchedMetadata.isConnected) watchedMetadata = null;
    attachObserver();
    const videoId = watchPageVideoId(doc.location.href);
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

  let pending = false;
  const schedule = () => {
    if (pending || stopped) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (!stopped) render();
    });
  };
  const observer = new MutationObserver(schedule);
  const win = doc.defaultView;
  win?.addEventListener('yt-navigate-finish', schedule);
  win?.addEventListener('popstate', schedule);
  render();

  return () => {
    stopped = true;
    observer.disconnect();
    win?.removeEventListener('yt-navigate-finish', schedule);
    win?.removeEventListener('popstate', schedule);
    removeStyle();
    for (const count of doc.querySelectorAll(`[${countAttribute}]`)) count.remove();
  };
}

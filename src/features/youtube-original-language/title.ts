import { fetchWithTimeout } from '@/lib/background-fetch';
import { injectStyle } from '@/lib/style';
import { setBounded, videoLookups, type WatchPageHub, watchWatchPage } from '@/lib/youtube';
import { youtubeOriginalLanguage } from '.';
import css from './title.css?inline';

/** The title as uploaded, from YouTube's own oEmbed endpoint (the page shows a translation). */
export async function fetchOriginalTitle(videoId: string): Promise<string> {
  const page = `https://www.youtube.com/watch?v=${videoId}`;
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`;
  let response: Response;
  try {
    response = await fetchWithTimeout(url, { credentials: 'omit' }, 8000);
  } catch {
    response = await fetchWithTimeout(url, { credentials: 'omit' }, 8000);
  }
  if (!response.ok) throw new Error(`YouTube oEmbed responded ${response.status}`);
  const { title } = (await response.json()) as { title?: unknown };
  if (typeof title !== 'string' || !title) throw new Error('YouTube oEmbed sent no title');
  return title;
}

const titleSelector = 'ytd-watch-metadata h1';
const titleAttribute = 'data-vladan-toolkit-original-title';

/** Shows the watched video's original title in place of YouTube's translation. Returns a function that stops. */
export function startShowingOriginalTitles(
  doc: Document = document,
  watchHub?: WatchPageHub,
): () => void {
  const removeStyle = injectStyle(css, youtubeOriginalLanguage.id, doc);
  const titles = new Map<string, string>(); // Video id to original title, once it has arrived.
  let appliedDocTitle: string | undefined;
  let youtubeDocTitle: string | undefined;

  let schedule = () => {};
  // (Fails for videos that can't be embedded: their title then stays as YouTube shows it.)
  const lookUp = videoLookups('original title', fetchOriginalTitle, (videoId, title) => {
    setBounded(titles, videoId, title);
    schedule();
  });

  const render = (videoId: string | undefined) => {
    lookUp(videoId);
    const title = videoId && titles.get(videoId);
    for (const heading of doc.querySelectorAll(titleSelector)) {
      let original = heading.querySelector(`:scope > [${titleAttribute}]`);
      if (!title) {
        original?.remove(); // Never leave the previous video's title up.
        continue;
      }
      // Leave YouTube's native heading untouched when it already matches the original title.
      if (!original && heading.textContent?.trim() === title) continue;
      if (!original) {
        original = doc.createElement('span');
        original.setAttribute(titleAttribute, '');
        heading.append(original);
      }
      if (original.textContent !== title) original.textContent = title;
    }
    if (title) {
      const desired = `${title} - YouTube`;
      if (doc.title !== desired) {
        if (doc.title !== appliedDocTitle) youtubeDocTitle = doc.title;
        appliedDocTitle = desired;
        doc.title = desired;
      }
    } else if (appliedDocTitle && doc.title === appliedDocTitle && youtubeDocTitle !== undefined) {
      doc.title = youtubeDocTitle;
      appliedDocTitle = undefined;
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
    for (const original of doc.querySelectorAll(`[${titleAttribute}]`)) original.remove();
    if (appliedDocTitle && doc.title === appliedDocTitle && youtubeDocTitle !== undefined) {
      doc.title = youtubeDocTitle;
    }
    removeStyle();
  };
}

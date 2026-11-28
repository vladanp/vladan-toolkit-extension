import { injectStyle } from '@/lib/style';
import { videoLookups, watchPageVideoId } from '@/lib/youtube';
import { youtubeOriginalLanguage } from '.';
import css from './title.css?inline';

/** The title as uploaded, from YouTube's own oEmbed endpoint (the page shows a translation). */
export async function fetchOriginalTitle(videoId: string): Promise<string> {
  const page = `https://www.youtube.com/watch?v=${videoId}`;
  const response = await fetch(
    `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`,
    { credentials: 'omit' },
  );
  if (!response.ok) throw new Error(`YouTube oEmbed responded ${response.status}`);
  const { title } = (await response.json()) as { title?: unknown };
  if (typeof title !== 'string' || !title) throw new Error('YouTube oEmbed sent no title');
  return title;
}

const metadataSelector = 'ytd-watch-metadata';
const titleSelector = `${metadataSelector} h1`;
const titleAttribute = 'data-vladan-toolkit-original-title';

/** Shows the watched video's original title in place of YouTube's translation. Returns a function that stops. */
export function startShowingOriginalTitles(doc: Document = document): () => void {
  const removeStyle = injectStyle(css, youtubeOriginalLanguage.id, doc);
  const titles = new Map<string, string>(); // Video id to original title, once it has arrived.
  let stopped = false;
  let appliedDocTitle: string | undefined;
  let youtubeDocTitle: string | undefined;

  // (Fails for videos that can't be embedded: their title then stays as YouTube shows it.)
  const lookUp = videoLookups('original title', fetchOriginalTitle, (videoId, title) => {
    titles.set(videoId, title);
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

  // YouTube rerenders the title and swaps videos without loading a new page.
  const render = () => {
    if (watchedMetadata && !watchedMetadata.isConnected) watchedMetadata = null;
    attachObserver();
    const videoId = watchPageVideoId(doc.location.href);
    lookUp(videoId);
    const title = videoId && titles.get(videoId);
    for (const heading of doc.querySelectorAll(titleSelector)) {
      let original = heading.querySelector(`:scope > [${titleAttribute}]`);
      if (!title) {
        original?.remove(); // Never leave the previous video's title up.
        continue;
      }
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
    for (const original of doc.querySelectorAll(`[${titleAttribute}]`)) original.remove();
    if (appliedDocTitle && doc.title === appliedDocTitle && youtubeDocTitle !== undefined) {
      doc.title = youtubeDocTitle;
    }
    removeStyle();
  };
}

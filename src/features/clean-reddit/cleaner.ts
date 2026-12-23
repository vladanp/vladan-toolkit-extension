import { injectStyle } from '@/lib/style';
import { cleanReddit } from '.';
import pageCss from './clean-reddit.css?inline';
import searchCss from './search.css?inline';

/** Hides Reddit clutter, also inside the search box's shadow root. Returns the cleanup. */
export function startCleaning(doc: Document = document): () => void {
  const undo = [injectStyle(pageCss, cleanReddit.id, doc)];
  // Old Reddit has no shadow DOM search web component: the stylesheet alone is enough.
  if (doc.location?.hostname === 'old.reddit.com') {
    return () => {
      for (const remove of undo) remove();
    };
  }

  const styled = new WeakSet<ShadowRoot>();
  const trackedBoxes = new Set<Element>();
  let unreadyBoxes = false;

  // The search box renders (and may be recreated) after load, so check again as the page changes.
  const styleSearchBoxes = () => {
    unreadyBoxes = false;
    for (const box of trackedBoxes) {
      if (!box.isConnected) trackedBoxes.delete(box);
    }
    for (const box of doc.querySelectorAll('reddit-search-large')) {
      const root = box.shadowRoot;
      if (!root) {
        unreadyBoxes = true;
        continue;
      }
      trackedBoxes.add(box);
      if (!styled.has(root)) {
        styled.add(root);
        undo.push(injectStyle(searchCss, cleanReddit.id, root));
      }
    }
  };

  const hasSearchBox = (records: MutationRecord[]) => {
    if (trackedBoxes.size === 0 || unreadyBoxes) return true;
    for (const box of trackedBoxes) {
      if (!box.isConnected) return true;
    }
    for (const record of records) {
      // Once the search box is mounted, ignore feed/main scrolling churn.
      if (
        record.target instanceof Element &&
        record.target.closest('shreddit-feed, main') !== null
      ) {
        continue;
      }
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (
          node.localName === 'reddit-search-large' ||
          node.getElementsByTagName('reddit-search-large').length > 0
        ) {
          return true;
        }
      }
    }
    return false;
  };

  let frameId: number | undefined;
  const observer = new MutationObserver((records) => {
    if (frameId !== undefined || !hasSearchBox(records)) return;
    frameId = requestAnimationFrame(() => {
      frameId = undefined;
      styleSearchBoxes();
    });
  });
  observer.observe(doc, { childList: true, subtree: true });
  styleSearchBoxes();

  return () => {
    observer.disconnect();
    if (frameId !== undefined) cancelAnimationFrame(frameId);
    for (const remove of undo) remove();
  };
}

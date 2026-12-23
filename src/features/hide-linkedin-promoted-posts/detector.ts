import { injectStyle } from '@/lib/style';
import { hideLinkedinPromotedPosts } from '.';

// Posts: the 2026 feed renders div[role=listitem]s with hashed classes; post pages and profile
// activity still use the classic markup. LinkedIn's class names change, its labels rarely do.
const postSelector =
  'div[role="listitem"], div[data-id^="urn:li:activity"], div.feed-shared-update-v2';
// A post's (or comment's) own text, where the same words are just prose.
const bodySelector =
  '[data-testid="expandable-text-box"], .feed-shared-update-v2__description, .update-components-text';
const sponsoredLink = '[aria-label="View Sponsored Content"]';
const labelSelector = `p, span, h2, ${sponsoredLink}`;

/**
 * Ad label, in LinkedIn's main languages: "Promoted", "Promoted by Acme", "Promoted • Partnership
 * with Acme". Not "Promoted to VP!" or an author called "Promoted Solutions".
 */
export const promotedLabel =
  /^(?:Promoted|Promocionado|Sponsorisé|Anzeige|Gesponsert|Promosso|Patrocinado|Promovisano|Sponzorisano|Promowane|Gepromoot|Tanıtılan|Marknadsfört|Propagováno|プロモーション|프로모션|推广)(?: (?:by|por|par|von|da|od)\b| •|$)/;
/** Suggested post header, in LinkedIn's main languages. */
export const suggestedLabel =
  /^(?:Suggested|Suggested for you|Recommended for you|Sugerido|Sugerido para ti|Suggéré|Vorgeschlagen|Empfohlen|Consigliato|Sugerido para você|Predloženo|Preporučeno za vas|Polecane|Sugerowane|Aanbevolen|Voorgesteld|Önerilen|Föreslaget|Doporučeno|おすすめ|추천|推荐)$/;

const hiddenAttribute = 'data-vladan-toolkit-linkedin';
const css = `[${hiddenAttribute}] { display: none !important; }`;

/** First non-empty direct text node inside `el`, without allocating a childNodes array. */
function leadText(el: Element): string | undefined {
  for (let child = el.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === Node.TEXT_NODE) {
      const trimmed = child.textContent?.trim();
      if (trimmed) return trimmed;
    }
  }
  return undefined;
}

/** Why the element's post should be hidden, if its leading text (or aria-label) is a label. */
function reason(el: Element): string | undefined {
  if (el.matches(sponsoredLink)) return 'promoted';
  // Test the short leading text first so 99% of elements avoid expensive `closest()` ancestor walks.
  const lead = leadText(el);
  if (!lead) return undefined;
  let kind: string | undefined;
  if (promotedLabel.test(lead)) kind = 'promoted';
  else if (suggestedLabel.test(lead)) kind = 'suggested';
  if (!kind || el.closest(bodySelector)) return undefined;
  return kind;
}

function check(el: Element) {
  const why = reason(el);
  if (!why) return;
  const post = el.closest(postSelector);
  if (!post || post.hasAttribute(hiddenAttribute)) return;
  post.setAttribute(hiddenAttribute, why);
}

function scan(root: Element) {
  if (!root.isConnected || root.closest(`[${hiddenAttribute}]`)) return;
  if (root.matches(labelSelector)) check(root);
  for (const el of root.querySelectorAll(labelSelector)) check(el);
}

/** Hides promoted and suggested posts, also ones that load (or finish rendering) later. */
export function startHidingLinkedinPosts(doc: Document = document): () => void {
  const removeStyle = injectStyle(css, hideLinkedinPromotedPosts.id, doc);
  const queued = new Set<Element>();
  let frameId: number | undefined;

  const flush = () => {
    frameId = undefined;
    for (const el of queued) scan(el);
    queued.clear();
  };

  // Only what changed: the feed keeps growing as you scroll, batched per frame.
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        const el = node instanceof Element ? node : node.parentElement;
        if (el) queued.add(el);
      }
    }
    if (queued.size > 0 && frameId === undefined) {
      frameId = requestAnimationFrame(flush);
    }
  });
  observer.observe(doc, { childList: true, subtree: true });
  scan(doc.documentElement);

  return () => {
    observer.disconnect();
    if (frameId !== undefined) cancelAnimationFrame(frameId);
    queued.clear();
    removeStyle();
    for (const post of doc.querySelectorAll(`[${hiddenAttribute}]`)) {
      post.removeAttribute(hiddenAttribute);
    }
  };
}

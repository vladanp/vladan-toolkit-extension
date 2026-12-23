import { injectStyle } from '@/lib/style';
import { flagDarkPatterns } from '.';
import {
  buyAction,
  clockNumbers,
  countsDown,
  isScarcityMessage,
  normalize,
  productSchema,
  realTimerHost,
  scarcityCue,
  urgencyWords,
} from './patterns';

const owner = flagDarkPatterns.id;
const attribute = 'data-vladan-toolkit-pressure';
const titleAttribute = 'data-vladan-toolkit-title'; // Marks titles we added (removed on cleanup).
const css = `
[${attribute}] {
  outline: 2px dashed #f59e0b !important;
  outline-offset: 2px !important;
  filter: grayscale(1) !important;
  opacity: 0.5 !important;
}
`;
const labels = {
  countdown: 'Vladan Toolkit: countdown timer, a common way to rush you',
  scarcity: 'Vladan Toolkit: stock or popularity message, a common way to rush you',
};
type Kind = keyof typeof labels;

const skipped = 'script, style, noscript, textarea, input, select, [contenteditable]';
// Timers are a few small elements; bigger mutated containers (feeds, grids) aren't worth reading.
const maxClockChildren = 8;
// Delay before rechecking a page that didn't look like a shop yet (late rendered buy buttons / SPA nav).
const shopRecheckMs = 3000;

interface ClockState {
  last: number[];
  ticksDown: number;
  ignored: boolean;
}

interface NavigationTarget {
  addEventListener(type: 'currententrychange', listener: () => void): void;
  removeEventListener(type: 'currententrychange', listener: () => void): void;
}

/** Whether the page sells something: product/offer metadata, or buy/book buttons. */
export function looksLikeShop(doc: Document): boolean {
  if (
    doc.querySelector(
      'meta[property^="product:"], meta[property="og:type"][content*="product" i], [itemtype*="schema.org/Product"], [itemtype*="schema.org/Offer"]',
    )
  ) {
    return true;
  }
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    if (productSchema.test(script.textContent ?? '')) return true;
  }
  for (const el of doc.querySelectorAll('button, a, input[type="submit"], [role="button"]')) {
    // Visible text and accessible name can differ ("See availability" / "Opens Hotel X information").
    // Skip `textContent` on big card-wrapper anchors (lots of descendants) to avoid building huge strings.
    const labels =
      el.childElementCount <= 6
        ? [el.textContent, el.getAttribute('aria-label'), (el as HTMLInputElement).value]
        : [el.getAttribute('aria-label'), (el as HTMLInputElement).value];
    for (const label of labels) {
      if (label && label.length < 60 && buyAction.test(label)) return true;
    }
  }
  return false;
}

/**
 * Marks dark patterns on shopping pages: scarcity messages ("only 2 left", "12 people are viewing")
 * and countdown timers (text whose numbers tick down, next to words like "sale ends").
 * The heavy DOM observer only attaches once the page looks like a shop, keeping non-shop pages idle.
 * Returns the cleanup.
 */
export function startFlagging(doc: Document = document): () => void {
  if (realTimerHost.test(doc.location?.hostname ?? '')) return () => {};
  const removeStyle = injectStyle(css, owner, doc);
  const clocks = new WeakMap<Element, ClockState>();
  const win = doc.defaultView as (Window & { navigation?: NavigationTarget }) | null;

  let active = false;
  let stopped = false;
  let shopTimer: ReturnType<typeof setTimeout> | undefined;
  let lastCheckedUrl: string | undefined;

  const isFlagged = (el: Element) => el.closest(`[${attribute}]`) !== null;

  const flag = (el: Element, kind: Kind) => {
    if (isFlagged(el) || el.closest(skipped)) return;
    el.setAttribute(attribute, kind);
    if (!el.hasAttribute('title')) {
      el.setAttribute('title', labels[kind]);
      el.setAttribute(titleAttribute, '');
    }
  };

  // Scarcity: the smallest element (up to 3 levels above the text) whose text is such a message.
  const checkText = (text: Text) => {
    if (text.data.length > 160 || !scarcityCue.test(text.data)) return;
    let el = text.parentElement;
    for (let level = 0; el && el !== doc.body && level < 4; level++, el = el.parentElement) {
      if (el.childElementCount > 20) return; // A container, not a message.
      const content = normalize(el.textContent ?? '');
      if (content.length > 160) return;
      if (isScarcityMessage(content)) {
        flag(el, 'scarcity');
        return;
      }
    }
  };
  const scanTree = (root: Node) => {
    if (root.nodeType === Node.TEXT_NODE) return checkText(root as Text);
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) checkText(node as Text);
  };

  // Countdowns: the clock is the highest short ancestor holding the changing numbers.
  const clockOf = (el: Element) => {
    let clock: Element | undefined;
    for (
      let node: Element | null = el, level = 0;
      node && node !== doc.body && level < 4;
      level++
    ) {
      if (node.childElementCount > maxClockChildren) break;
      const content = normalize(node.textContent ?? '');
      if (content.length > 40) break;
      if (clockNumbers(content).length >= 2) clock = node;
      node = node.parentElement;
    }
    return clock;
  };
  const onTick = (el: Element) => {
    const clock = clockOf(el);
    if (!clock || isFlagged(clock)) return;
    const numbers = clockNumbers(clock.textContent ?? '');
    const state = clocks.get(clock);
    if (!state) {
      clocks.set(clock, { last: numbers, ticksDown: 0, ignored: false });
      return;
    }
    if (state.ignored) return;
    if (countsDown(state.last, numbers)) state.ticksDown++;
    else if (numbers.join() !== state.last.join()) state.ignored = true; // Counts up: a clock.
    state.last = numbers;
    if (state.ticksDown < 2) return;
    // Flag it together with its label ("Sale ends in"), if a sales word is close by.
    let widget: Element | null = clock;
    for (let level = 0; widget && widget !== doc.body && level < 4; level++) {
      if (widget.childElementCount > 20) break;
      const content = normalize(widget.textContent ?? '');
      if (content.length > 200) break;
      if (urgencyWords.test(content)) {
        flag(widget, 'countdown');
        return;
      }
      widget = widget.parentElement;
    }
    state.ignored = true; // No sales context: a game clock, video time, etc.
  };

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData') {
        const parent = record.target.parentElement;
        if (parent) onTick(parent);
        checkText(record.target as Text);
      } else {
        const target = record.target as Element;
        if (target.childElementCount <= maxClockChildren) onTick(target);
        for (const node of record.addedNodes) scanTree(node);
      }
    }
  });

  // Lightweight watcher for SPA route changes (URL/metadata changes in <head>) while not a shop yet.
  const headObserver = new MutationObserver((records) => {
    if (active || stopped) return;
    const urlChanged = doc.location?.href !== lastCheckedUrl;
    const addedMetadata = records.some((record) =>
      [...record.addedNodes].some(
        (node) =>
          node instanceof Element &&
          (node.tagName === 'META' ||
            (node.tagName === 'SCRIPT' && node.getAttribute('type') === 'application/ld+json')),
      ),
    );
    if (urlChanged || addedMetadata) scheduleShopCheck();
  });

  const activate = () => {
    if (active || stopped || !doc.body) return;
    active = true;
    clearTimeout(shopTimer);
    shopTimer = undefined;
    headObserver.disconnect();
    win?.removeEventListener('popstate', scheduleShopCheck);
    win?.removeEventListener('hashchange', scheduleShopCheck);
    win?.navigation?.removeEventListener('currententrychange', scheduleShopCheck);
    observer.observe(doc.body, { subtree: true, childList: true, characterData: true });
    scanTree(doc.body);
  };

  const checkShop = () => {
    if (active || stopped || !doc.body) return;
    lastCheckedUrl = doc.location?.href;
    if (looksLikeShop(doc)) activate();
  };

  const scheduleShopCheck = () => {
    if (active || stopped || shopTimer !== undefined) return;
    shopTimer = setTimeout(() => {
      shopTimer = undefined;
      checkShop();
    }, shopRecheckMs);
  };

  const start = () => {
    if (stopped || !doc.body) return;
    lastCheckedUrl = doc.location?.href;
    if (looksLikeShop(doc)) {
      activate();
      return;
    }
    // Not a shop on initial render: check once more after late SPA hydration, and on route changes.
    scheduleShopCheck();
    if (doc.head) headObserver.observe(doc.head, { childList: true, subtree: true });
    win?.addEventListener('popstate', scheduleShopCheck);
    win?.addEventListener('hashchange', scheduleShopCheck);
    win?.navigation?.addEventListener('currententrychange', scheduleShopCheck);
  };
  if (doc.body) start();
  else doc.addEventListener('DOMContentLoaded', start, { once: true });

  return () => {
    stopped = true;
    observer.disconnect();
    headObserver.disconnect();
    clearTimeout(shopTimer);
    win?.removeEventListener('popstate', scheduleShopCheck);
    win?.removeEventListener('hashchange', scheduleShopCheck);
    win?.navigation?.removeEventListener('currententrychange', scheduleShopCheck);
    doc.removeEventListener('DOMContentLoaded', start);
    for (const el of doc.querySelectorAll(`[${attribute}]`)) {
      el.removeAttribute(attribute);
      if (el.hasAttribute(titleAttribute)) {
        el.removeAttribute('title');
        el.removeAttribute(titleAttribute);
      }
    }
    removeStyle();
  };
}

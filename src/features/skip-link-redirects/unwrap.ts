/** Redirect pages that carry the real address in a query parameter. */
const wrappers: { host: RegExp; path: RegExp; params: string[] }[] = [
  // Google search, Gmail, Docs: google.com/url?q=… (also google.de, google.co.uk, …)
  {
    host: /^(?:www\.)?google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/,
    path: /^\/url$/,
    params: ['q', 'url'],
  },
  { host: /^(?:www|m)\.youtube\.com$/, path: /^\/redirect$/, params: ['q'] },
  { host: /^(?:l|lm)\.facebook\.com$/, path: /^\/l\.php$/, params: ['u'] },
  { host: /^l\.messenger\.com$/, path: /^\/l\.php$/, params: ['u'] },
  { host: /^l\.instagram\.com$/, path: /^\/$/, params: ['u'] },
  { host: /^l\.threads\.(?:net|com)$/, path: /^\/$/, params: ['u'] },
  { host: /^out\.reddit\.com$/, path: /^\//, params: ['url'] },
  { host: /^www\.linkedin\.com$/, path: /^\/safety\/go\/?$/, params: ['url'] },
  { host: /^steamcommunity\.com$/, path: /^\/linkfilter\/?$/, params: ['u', 'url'] },
  { host: /^slack-redir\.net$/, path: /^\/link$/, params: ['url'] },
  { host: /^t\.umblr\.com$/, path: /^\/redirect$/, params: ['z'] },
  { host: /^away\.vk\.com$/, path: /^\/away\.php$/, params: ['to'] },
  // Microsoft Outlook / Defender Safe Links
  { host: /\.safelinks\.protection\.outlook\.com$/, path: /^\//, params: ['url'] },
  // Substack link redirects
  { host: /^substack\.com$/, path: /^\/redirect\//, params: ['url', 'u'] },
  // GMX and WEB.DE webmail
  { host: /^deref-(?:gmx|web)\.(?:net|de|com)$/, path: /dereferrer/, params: ['redirectUrl'] },
];

const bingRedirectHost = /^(?:www\.)?bing\.com$/;
const utf8Decoder = new TextDecoder('utf-8', { fatal: false });

function httpHref(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const target = URL.parse(raw);
  return target && (target.protocol === 'https:' || target.protocol === 'http:')
    ? target.href
    : undefined;
}

/** Bing search outbound redirect: `/ck/a?...&u=a1<base64url of UTF-8 target URL>`. */
function unwrapBing(url: URL): string | undefined {
  if (!bingRedirectHost.test(url.hostname) || url.pathname !== '/ck/a') return undefined;
  const encoded = url.searchParams.get('u');
  if (!encoded?.startsWith('a1')) return undefined;
  try {
    const base64 = encoded.slice(2).replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return httpHref(utf8Decoder.decode(bytes));
  } catch {
    return undefined;
  }
}

function unwrapOnce(href: string): string | undefined {
  const url = URL.parse(href);
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return undefined;
  const bing = unwrapBing(url);
  if (bing) return bing;
  const wrapper = wrappers.find((w) => w.host.test(url.hostname) && w.path.test(url.pathname));
  for (const param of wrapper?.params ?? []) {
    const target = httpHref(url.searchParams.get(param));
    if (target) return target;
  }
  return undefined;
}

/**
 * The real address behind a redirect link (unwrapping up to 3 nested redirect hops, e.g. Outlook
 * Safe Links wrapping a Google or Substack redirect). Only http/https targets.
 */
export function unwrapLink(href: string): string | undefined {
  let current = unwrapOnce(href);
  if (!current) return undefined;
  for (let hop = 0; hop < 2; hop++) {
    const next = unwrapOnce(current);
    if (!next || next === current) break;
    current = next;
  }
  return current;
}

/**
 * Takes links to redirect pages straight to the real page: on a redirect page itself, goes on at
 * once; on other pages, rewrites a wrapped link when clicked, middle clicked, right clicked (so
 * "Copy link address" copies the real one), or activated via Enter. Returns a function that stops.
 */
export function startSkippingRedirects(win: Window = window): () => void {
  const target = win === win.top ? unwrapLink(win.location.href) : undefined;
  if (target) {
    win.location.replace(target);
    return () => {};
  }
  const fix = (event: Event) => {
    if (event.type === 'mousedown' && (event as MouseEvent).button !== 1) return;
    if (event.type === 'keydown' && (event as KeyboardEvent).key !== 'Enter') return;
    // composedPath: also links inside shadow roots.
    const link = event
      .composedPath()
      .find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement);
    const real = link && unwrapLink(link.href);
    if (link && real) link.href = real;
  };
  const types = ['click', 'auxclick', 'mousedown', 'contextmenu', 'keydown'];
  for (const type of types) win.addEventListener(type, fix, true);
  return () => {
    for (const type of types) win.removeEventListener(type, fix, true);
  };
}

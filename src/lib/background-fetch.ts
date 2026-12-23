import { browser } from 'wxt/browser';

export const backgroundFetchFeature = 'background-fetch';

export interface BackgroundFetchRequest {
  feature: typeof backgroundFetchFeature;
  url: string;
}

export interface BackgroundFetchResponse {
  ok: boolean;
  status: number;
  body?: string;
}

/**
 * Only the extension's two outside JSON APIs may be proxied through the service worker:
 * SponsorBlock (4 char hash prefix only) and Return YouTube Dislike.
 */
const allowedUrls = [
  /^https:\/\/(?:api\.)?sponsor\.ajay\.app\/api\/skipSegments\/[0-9a-f]{4}\?/,
  /^https:\/\/returnyoutubedislikeapi\.com\/votes\?videoId=[\w-]{11}$/,
];

export function isAllowedBackgroundUrl(url: string): boolean {
  return allowedUrls.some((pattern) => pattern.test(url));
}

export function isBackgroundFetchRequest(value: unknown): value is BackgroundFetchRequest {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { feature?: unknown }).feature === backgroundFetchFeature &&
    typeof (value as { url?: unknown }).url === 'string'
  );
}

/** Fetch with an AbortSignal timeout so hung external APIs fail fast and can retry/fallback. */
export function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 8000,
  fetchFn = fetch,
): Promise<Response> {
  if (typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal) {
    return fetchFn(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetchFn(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

const cacheTtlMs = 5 * 60_000;
const maxCacheEntries = 50;

interface CachedEntry {
  expiresAt: number;
  response: BackgroundFetchResponse;
}

/**
 * Background side: fetches an allowlisted API URL with bounded in-memory caching and in-flight
 * deduplication, avoiding page-origin CORS/CSP or content-blocker issues.
 */
export function createBackgroundFetcher(fetchFn = fetch, now = () => Date.now()) {
  const cache = new Map<string, CachedEntry>();
  const inflight = new Map<string, Promise<BackgroundFetchResponse>>();

  return async (url: string): Promise<BackgroundFetchResponse> => {
    if (!isAllowedBackgroundUrl(url)) return { ok: false, status: 403 };
    const cached = cache.get(url);
    if (cached && cached.expiresAt > now()) return cached.response;
    if (cached) cache.delete(url);

    let pending = inflight.get(url);
    if (!pending) {
      pending = fetchWithTimeout(url, { credentials: 'omit' }, 8000, fetchFn)
        .then(async (response): Promise<BackgroundFetchResponse> => {
          const body = response.ok ? await response.text() : undefined;
          const result: BackgroundFetchResponse = {
            ok: response.ok,
            status: response.status,
            ...(body !== undefined && { body }),
          };
          if (response.ok || response.status === 404) {
            if (cache.size >= maxCacheEntries) {
              const oldest = cache.keys().next().value;
              if (oldest !== undefined) cache.delete(oldest);
            }
            cache.set(url, { expiresAt: now() + cacheTtlMs, response: result });
          }
          return result;
        })
        .catch((): BackgroundFetchResponse => ({ ok: false, status: 0 }))
        .finally(() => {
          inflight.delete(url);
        });
      inflight.set(url, pending);
    }
    return pending;
  };
}

/** Content script fallback: asks the service worker to fetch an allowlisted API URL. */
export async function fetchViaBackground(url: string): Promise<Response> {
  const reply = (await browser.runtime.sendMessage({
    feature: backgroundFetchFeature,
    url,
  } satisfies BackgroundFetchRequest)) as BackgroundFetchResponse | null | undefined;
  if (!reply || reply.status === 0) throw new Error('Background fetch failed');
  return new Response(reply.body ?? '', {
    status: reply.status,
    headers: { 'content-type': 'application/json' },
  });
}

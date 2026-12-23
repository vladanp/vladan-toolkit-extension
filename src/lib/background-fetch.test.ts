import { describe, expect, it, vi } from 'vitest';
import {
  createBackgroundFetcher,
  isAllowedBackgroundUrl,
  isBackgroundFetchRequest,
} from './background-fetch';

describe('isAllowedBackgroundUrl', () => {
  it('allows only SponsorBlock prefix endpoints and Return YouTube Dislike votes', () => {
    expect(
      isAllowedBackgroundUrl(
        'https://sponsor.ajay.app/api/skipSegments/5f6b?categories=%5B%22sponsor%22%5D',
      ),
    ).toBe(true);
    expect(
      isAllowedBackgroundUrl(
        'https://api.sponsor.ajay.app/api/skipSegments/dead?categories=%5B%22sponsor%22%5D',
      ),
    ).toBe(true);
    expect(
      isAllowedBackgroundUrl('https://returnyoutubedislikeapi.com/votes?videoId=dQw4w9WgXcQ'),
    ).toBe(true);
    expect(isAllowedBackgroundUrl('https://evil.example.com/api')).toBe(false);
    expect(isAllowedBackgroundUrl('https://sponsor.ajay.app/api/skipSegments/nothex?x=1')).toBe(
      false,
    );
    expect(isAllowedBackgroundUrl('https://returnyoutubedislikeapi.com/votes?videoId=bad')).toBe(
      false,
    );
  });
});

describe('isBackgroundFetchRequest', () => {
  it('validates message shape', () => {
    expect(
      isBackgroundFetchRequest({
        feature: 'background-fetch',
        url: 'https://sponsor.ajay.app/api/skipSegments/5f6b?x=1',
      }),
    ).toBe(true);
    expect(isBackgroundFetchRequest({ feature: 'other', url: 'https://example.com' })).toBe(false);
    expect(isBackgroundFetchRequest(null)).toBe(false);
  });
});

describe('createBackgroundFetcher', () => {
  it('rejects disallowed URLs and caches + deduplicates allowed responses', async () => {
    const fetchFn = vi.fn(
      async () =>
        new Response(JSON.stringify([{ videoID: 'abc' }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    let clock = 1000;
    const fetcher = createBackgroundFetcher(fetchFn, () => clock);

    expect(await fetcher('https://evil.example.com/')).toEqual({ ok: false, status: 403 });
    expect(fetchFn).not.toHaveBeenCalled();

    const url = 'https://sponsor.ajay.app/api/skipSegments/5f6b?categories=%5B%22sponsor%22%5D';
    const [a, b] = await Promise.all([fetcher(url), fetcher(url)]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ ok: true, status: 200, body: '[{"videoID":"abc"}]' });
    expect(b).toEqual(a);

    // Still cached before TTL expires.
    clock += 60_000;
    await fetcher(url);
    expect(fetchFn).toHaveBeenCalledTimes(1);

    // Expired after TTL: refetches.
    clock += 5 * 60_000;
    await fetcher(url);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});

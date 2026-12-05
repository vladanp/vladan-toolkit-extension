// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { cleanCopiedText, cleanUrl } from './clean';
import { startCleaningCopiedLinks } from './content';
import { cleanClipboardWrites } from './page';

describe('cleanUrl', () => {
  it('strips global and site specific tracking parameters while keeping real ones', () => {
    expect(cleanUrl('https://example.com/post?id=7&utm_source=chatgpt.com&fbclid=abc#top')).toBe(
      'https://example.com/post?id=7#top',
    );
    expect(cleanUrl('https://youtu.be/dQw4w9WgXcQ?si=share123&t=42')).toBe(
      'https://youtu.be/dQw4w9WgXcQ?t=42',
    );
    expect(cleanUrl('https://www.amazon.com/dp/B000123?tag=aff-20&psc=1&th=1')).toBe(
      'https://www.amazon.com/dp/B000123?th=1',
    );
    expect(cleanUrl('https://www.reddit.com/r/test/comments/abc?share_id=xyz&sort=new')).toBe(
      'https://www.reddit.com/r/test/comments/abc?sort=new',
    );
  });

  it('leaves clean URLs, non matching site params and non http URLs alone', () => {
    expect(cleanUrl('https://example.com/watch?si=not-youtube')).toBeUndefined();
    expect(cleanUrl('https://example.com/article?page=2')).toBeUndefined();
    expect(cleanUrl('mailto:test@example.com?utm_source=x')).toBeUndefined();
    expect(cleanUrl('not a url')).toBeUndefined();
  });
});

describe('cleanCopiedText', () => {
  it('cleans a single URL and preserves surrounding whitespace, leaving prose alone', () => {
    expect(cleanCopiedText('  https://youtu.be/abc?si=123\n')).toBe('  https://youtu.be/abc\n');
    expect(cleanCopiedText('Check https://youtu.be/abc?si=123 out')).toBeUndefined();
    expect(cleanCopiedText('plain text')).toBeUndefined();
  });
});

describe('cleanClipboardWrites', () => {
  it('cleans URLs written via navigator.clipboard.writeText while enabled', async () => {
    let on = true;
    const writeText = vi.fn(async (_text: string) => {});
    const fakeWin = {
      navigator: { clipboard: { writeText } },
    } as unknown as Window;

    cleanClipboardWrites(fakeWin, () => on);
    await fakeWin.navigator.clipboard.writeText('https://open.spotify.com/track/1?si=secret');
    expect(writeText).toHaveBeenLastCalledWith('https://open.spotify.com/track/1');

    on = false;
    await fakeWin.navigator.clipboard.writeText('https://open.spotify.com/track/1?si=secret');
    expect(writeText).toHaveBeenLastCalledWith('https://open.spotify.com/track/1?si=secret');
  });
});

describe('startCleaningCopiedLinks', () => {
  it('cleans link href on right-click and stops when disabled', () => {
    document.body.innerHTML =
      '<a id="tracked" href="https://youtu.be/abc?si=123&t=5">Video</a><a id="clean" href="https://example.com/?page=2">Page</a>';
    const stop = startCleaningCopiedLinks(window);
    const tracked = document.querySelector<HTMLAnchorElement>('#tracked');
    const clean = document.querySelector<HTMLAnchorElement>('#clean');
    const rightClick = (el: HTMLAnchorElement | null) =>
      el?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, composed: true }));

    rightClick(tracked);
    rightClick(clean);
    expect(tracked?.href).toBe('https://youtu.be/abc?t=5');
    expect(clean?.href).toBe('https://example.com/?page=2');

    stop();
    if (tracked) tracked.href = 'https://youtu.be/abc?si=999';
    rightClick(tracked);
    expect(tracked?.href).toBe('https://youtu.be/abc?si=999');
  });
});

// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { startSkippingRedirects, unwrapLink } from './unwrap';

describe('unwrapLink', () => {
  it('finds the real address behind known redirect links', () => {
    const cases: [string, string][] = [
      [
        'https://www.google.com/url?q=https://example.com/a?b%3D1%26c%3D2&sa=D&source=gmail',
        'https://example.com/a?b=1&c=2',
      ],
      ['https://www.google.de/url?url=https%3A%2F%2Fexample.org%2F&rct=j', 'https://example.org/'],
      ['https://google.com/url?q=https%3A%2F%2Fexample.net%2F', 'https://example.net/'],
      [
        'https://www.youtube.com/redirect?event=video_description&q=https%3A%2F%2Fshop.example%2Fx',
        'https://shop.example/x',
      ],
      [
        'https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2F%3Fp%3D1&h=AT0',
        'https://example.com/?p=1',
      ],
      ['https://l.instagram.com/?u=https%3A%2F%2Fexample.com%2F&e=AT1', 'https://example.com/'],
      [
        'https://out.reddit.com/t3_abc?url=https%3A%2F%2Fexample.com%2Fpost&token=x',
        'https://example.com/post',
      ],
      [
        'https://www.linkedin.com/safety/go?url=https%3A%2F%2Fexample.com&trk=x',
        'https://example.com/',
      ],
      [
        'https://steamcommunity.com/linkfilter/?u=https%3A%2F%2Fexample.com',
        'https://example.com/',
      ],
      ['https://m.youtube.com/redirect?q=https%3A%2F%2Fexample.com%2Fm', 'https://example.com/m'],
      [
        'https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.com%2Fdoc&data=05',
        'https://example.com/doc',
      ],
      [
        'https://substack.com/redirect/2/abc?url=https%3A%2F%2Fexample.org%2Fpost',
        'https://example.org/post',
      ],
      [
        `https://www.bing.com/ck/a?u=a1${btoa('https://example.com/from-bing?x=1').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`,
        'https://example.com/from-bing?x=1',
      ],
      [
        `https://www.bing.com/ck/a?u=a1${Buffer.from('https://example.com/café', 'utf8').toString('base64url')}`,
        'https://example.com/caf%C3%A9',
      ],
      [
        'https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fwww.google.com%2Furl%3Fq%3Dhttps%253A%252F%252Fexample.com%252Fnested',
        'https://example.com/nested',
      ],
      [
        'https://deref-gmx.net/mail/client/abc/dereferrer/?redirectUrl=https%3A%2F%2Fexample.com',
        'https://example.com/',
      ],
    ];
    for (const [wrapped, real] of cases) expect(unwrapLink(wrapped), wrapped).toBe(real);
  });

  it('leaves everything else alone', () => {
    for (const href of [
      'https://www.google.com/search?q=https://example.com',
      'https://www.google.com/url?q=javascript:alert(1)', // Only http(s) targets.
      'https://www.google.com/url?q=not%20a%20url',
      'https://www.google.evil.example/url?q=https://example.com', // Not a Google host.
      'https://www.youtube.com/watch?v=abc&q=https://example.com',
      'https://www.bing.com/ck/a?u=a1not-valid-base64!!!',
      'https://example.com/l.php?u=https://example.org',
      'mailto:someone@example.com',
      'not a url',
    ]) {
      expect(unwrapLink(href), href).toBeUndefined();
    }
  });
});

describe('startSkippingRedirects', () => {
  it('rewrites a wrapped link when clicked or middle clicked, and stops when switched off', () => {
    document.body.innerHTML = `
      <a id="wrapped" href="https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2F">x</a>
      <a id="middle" href="https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.net%2F">m</a>
      <a id="plain" href="https://example.org/">y</a>`;
    const stop = startSkippingRedirects(window);
    const wrapped = document.querySelector<HTMLAnchorElement>('#wrapped');
    const middle = document.querySelector<HTMLAnchorElement>('#middle');
    const plain = document.querySelector<HTMLAnchorElement>('#plain');
    const click = (link: HTMLAnchorElement | null) =>
      link?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, composed: true }));

    click(wrapped);
    click(plain);
    middle?.dispatchEvent(
      new MouseEvent('mousedown', { button: 1, bubbles: true, composed: true }),
    );
    expect(wrapped?.href).toBe('https://example.com/');
    expect(middle?.href).toBe('https://example.net/');
    expect(plain?.href).toBe('https://example.org/');

    stop();
    if (wrapped) wrapped.href = 'https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2F';
    click(wrapped);
    expect(wrapped?.href).toContain('l.facebook.com');
  });
});

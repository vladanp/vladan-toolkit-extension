import { describe, expect, it } from 'vitest';
import { hideYoutubeShortsRuleset, shortsRedirectRegex } from './rules';

describe('YouTube Shorts redirect rule', () => {
  const re = new RegExp(shortsRedirectRegex);

  it('redirects desktop and mobile Shorts URLs to the regular watch page', () => {
    expect(
      'https://www.youtube.com/shorts/dQw4w9WgXcQ'.replace(
        re,
        'https://www.youtube.com/watch?v=$1',
      ),
    ).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(
      'https://m.youtube.com/shorts/dQw4w9WgXcQ?feature=share'.replace(
        re,
        'https://www.youtube.com/watch?v=$1',
      ),
    ).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });

  it('leaves the Shorts feed root and normal watch URLs alone', () => {
    expect(re.test('https://www.youtube.com/shorts')).toBe(false);
    expect(re.test('https://www.youtube.com/shorts/')).toBe(false);
    expect(re.test('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(false);
    expect(hideYoutubeShortsRuleset.id).toBe('hide-youtube-shorts');
  });
});

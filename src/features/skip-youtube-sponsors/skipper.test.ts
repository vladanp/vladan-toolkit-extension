// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { Segment } from './segments';
import { startSkipping } from './skipper';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setupWatchDom(path = '/watch?v=dQw4w9WgXcQ') {
  window.history.replaceState({}, '', path);
  document.body.innerHTML = `
    <div id="movie_player" class="html5-video-player">
      <video></video>
      <div class="ytp-progress-bar">
        <div class="ytp-chapters-container">
          <div class="ytp-chapter-hover-container"><div class="ytp-progress-list"></div></div>
          <div class="ytp-chapter-hover-container"><div class="ytp-progress-list"></div></div>
        </div>
      </div>
    </div>
  `;
  const player = document.querySelector('#movie_player') as HTMLElement;
  const video = player.querySelector('video') as HTMLVideoElement;
  let time = 0;
  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => time,
    set: (v: number) => {
      time = v;
    },
  });
  Object.defineProperty(video, 'duration', { configurable: true, get: () => 100 });
  Object.defineProperty(video, 'paused', { configurable: true, get: () => false });
  return { player, video, setTime: (v: number) => (time = v) };
}

describe('startSkipping', () => {
  it('prefetches segments immediately, overlays markers on .ytp-progress-bar, and ignores automatic seeks', async () => {
    const { player, video, setTime } = setupWatchDom();
    const segments: Segment[] = [
      { start: 0, end: 5, category: 'intro', videoDuration: 100 },
      { start: 20, end: 35, category: 'sponsor', videoDuration: 100 },
    ];
    const loadSegments = vi.fn(async () => segments);

    const handle = startSkipping(() => ['intro', 'sponsor'], { doc: document, loadSegments });
    await settle();

    // Prefetched immediately without waiting for timeupdate, and markers sit inside .ytp-progress-bar
    // rather than the first chapter's .ytp-progress-list.
    expect(loadSegments).toHaveBeenCalledTimes(1);
    const bar = player.querySelector('.ytp-progress-bar');
    expect(bar?.querySelectorAll('[data-vladan-toolkit-segment]')).toHaveLength(2);
    expect(bar?.querySelector(':scope > [data-vladan-toolkit-segments]')).not.toBeNull();

    // An automatic startup seek to 0 must NOT mark the intro as allowed.
    setTime(0);
    video.dispatchEvent(new Event('seeking'));
    video.dispatchEvent(new Event('timeupdate'));
    expect(video.currentTime).toBe(5);

    // An automatic quality/audio re-seek at the same timestamp inside a sponsor must NOT allow it.
    setTime(20.1);
    video.dispatchEvent(new Event('timeupdate'));
    expect(video.currentTime).toBe(35);

    // An automatic MSE re-seek within 0.75s of currentTime (no user input) does not disable skipping.
    setTime(19.8);
    video.dispatchEvent(new Event('timeupdate'));
    setTime(20.2);
    video.dispatchEvent(new Event('seeking'));
    video.dispatchEvent(new Event('timeupdate'));
    expect(video.currentTime).toBe(35);

    handle.stop();
    expect(player.querySelector('[data-vladan-toolkit-segments]')).toBeNull();
  });

  it('works on /live/ VOD URLs and refreshes markers when categories change', async () => {
    const { player } = setupWatchDom('/live/dQw4w9WgXcQ');
    let cats: ('sponsor' | 'outro')[] = ['sponsor'];
    const loadSegments = vi.fn(async (_id: string, requested: readonly string[]) =>
      requested.includes('outro')
        ? [{ start: 80, end: 95, category: 'outro' as const, videoDuration: 100 }]
        : [],
    );

    const handle = startSkipping(() => cats, { doc: document, loadSegments });
    await settle();
    expect(loadSegments).toHaveBeenCalledWith('dQw4w9WgXcQ', ['sponsor']);
    expect(player.querySelectorAll('[data-vladan-toolkit-segment]')).toHaveLength(0);

    cats = ['sponsor', 'outro'];
    handle.refresh();
    await settle();
    expect(loadSegments).toHaveBeenCalledWith('dQw4w9WgXcQ', ['sponsor', 'outro']);
    expect(player.querySelectorAll('[data-vladan-toolkit-segment="outro"]')).toHaveLength(1);

    handle.stop();
  });
});

import path from 'node:path';
import { expect, expectRuleset, setFeature, test } from './fixtures';

const youtubePage = path.join(import.meta.dirname, 'fixtures', 'youtube.html');

const shorts = [
  '#guide-shorts',
  '#mini-guide-shorts',
  '#mini-guide-shorts-nested',
  '#home-shorts-shelf',
  '#home-short',
  '#search-shorts-shelf',
  '#search-short',
  '#reel-shelf',
  '#compact-short',
  '#lockup-short',
  '#tab-shorts',
  '#grid-short',
];
const regular = [
  '#guide-home',
  '#mini-guide-home',
  '#home-news-shelf',
  '#home-video',
  '#search-video-grid',
  '#search-video',
  '#compact-video',
  '#lockup-video',
  '#tab-videos',
  '#grid-video',
];

test.beforeEach(async ({ context }) => {
  // Serve the YouTube model offline; the content script still runs because the URL matches.
  await context.route('https://www.youtube.com/**', (route) =>
    route.fulfill({ path: youtubePage, contentType: 'text/html' }),
  );
});

test('hides every kind of Shorts element and nothing else', async ({ page }) => {
  await page.goto('https://www.youtube.com/');
  for (const selector of shorts) await expect(page.locator(selector), selector).toBeHidden();
  for (const selector of regular) await expect(page.locator(selector), selector).toBeVisible();
});

test('opens direct Shorts links in the regular watch player when enabled', async ({
  context,
  page,
  extensionId,
  serviceWorker,
}) => {
  await expectRuleset(serviceWorker, 'hide-youtube-shorts', true);
  await page.goto('https://www.youtube.com/shorts/dQw4w9WgXcQ');
  await page.waitForURL('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

  await setFeature(context, extensionId, 'Hide YouTube Shorts', false);
  await expectRuleset(serviceWorker, 'hide-youtube-shorts', false);
  await page.goto('https://www.youtube.com/shorts/dQw4w9WgXcQ');
  await page.waitForTimeout(400);
  expect(page.url()).toBe('https://www.youtube.com/shorts/dQw4w9WgXcQ');
});

test('the popup switch turns it off and on live, without reloading YouTube', async ({
  context,
  page,
  extensionId,
}) => {
  await page.goto('https://www.youtube.com/');
  await expect(page.locator('#home-shorts-shelf')).toBeHidden();

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  const toggle = popup.getByRole('switch', { name: 'Hide YouTube Shorts' });
  await expect(toggle).toBeChecked();

  await toggle.uncheck();
  for (const selector of shorts) await expect(page.locator(selector), selector).toBeVisible();

  await toggle.check();
  for (const selector of shorts) await expect(page.locator(selector), selector).toBeHidden();
});

import { expect, servePage, setFeature, test } from './fixtures';

const site = 'https://share.example.com/';

test.beforeEach(async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: site });
  await context.route(`${site}**`, (route) => route.fulfill(servePage('clean-copy.html')));
  await page.goto(site);
  await page.waitForTimeout(300); // Wait for page world switch announcement.
});

test('strips tracking parameters on Share buttons, Ctrl+C and right-click, leaving prose alone', async ({
  page,
}) => {
  // Share button calling navigator.clipboard.writeText.
  await page.locator('#share-btn').click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('https://open.spotify.com/track/abc');

  // Prose with a URL inside stays untouched.
  await page.locator('#share-prose').click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('Check https://open.spotify.com/track/abc?si=keepinprose');

  // Selecting a URL and pressing Ctrl+C strips tracking params.
  await page.locator('#url-text').click({ clickCount: 3 });
  await page.keyboard.press('Control+C');
  await expect
    .poll(() => page.evaluate(async () => (await navigator.clipboard.readText()).trim()))
    .toBe('https://example.com/article?id=9#sec');

  // Right-click rewrites link href so "Copy link address" copies the clean link.
  await page.locator('#tracked-link').click({ button: 'right' });
  await page.keyboard.press('Escape');
  await expect(page.locator('#tracked-link')).toHaveAttribute(
    'href',
    'https://youtu.be/dQw4w9WgXcQ?t=12',
  );

  // Right-clicking a wrapped redirect link unwraps it AND strips tracking params in one step.
  await page.locator('#wrapped-tracked-link').click({ button: 'right' });
  await page.keyboard.press('Escape');
  await expect(page.locator('#wrapped-tracked-link')).toHaveAttribute(
    'href',
    'https://example.com/post?id=42',
  );
});

test('switched off live, leaves copied links unchanged', async ({ context, page, extensionId }) => {
  await setFeature(context, extensionId, 'Copy clean links', false);

  await page.locator('#share-btn').click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('https://open.spotify.com/track/abc?si=tracker123');

  await page.locator('#tracked-link').click({ button: 'right' });
  await page.keyboard.press('Escape');
  await expect(page.locator('#tracked-link')).toHaveAttribute(
    'href',
    'https://youtu.be/dQw4w9WgXcQ?si=share99&t=12',
  );
});

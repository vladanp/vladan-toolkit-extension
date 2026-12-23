import { features } from '../src/features/registry';
import { expect, servePage, test } from './fixtures';

test('popup shows every feature switch, grouped by site, and the version', async ({
  page,
  extensionId,
}) => {
  await page.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(page.getByRole('heading', { name: 'Vladan Toolkit' })).toBeVisible();
  for (const feature of features) {
    const group = page.getByRole('region', { name: feature.group });
    const toggle = group.getByRole('switch', { name: feature.name });
    if (feature.enabledByDefault) await expect(toggle, feature.id).toBeChecked();
    else await expect(toggle, feature.id).not.toBeChecked();
  }
  await expect(page.getByRole('switch')).toHaveCount(features.length);
  await expect(page.getByTestId('version')).toHaveText(/^v\d+\.\d+\.\d+$/);

  // Turning a feature with a choice off disables its dropdown.
  const qualitySwitch = page.getByRole('switch', { name: 'Default video quality' });
  const qualitySelect = page.getByRole('combobox', { name: 'Video quality' });
  await expect(qualitySelect).toBeEnabled();
  await qualitySwitch.uncheck();
  await expect(qualitySelect).toBeDisabled();

  // Popup search narrows features live and clears cleanly.
  const search = page.getByRole('searchbox', { name: 'Filter features' });
  await search.fill('SponsorBlock');
  await expect(page.getByRole('switch')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.getByRole('switch')).toHaveCount(features.length);
});

test('popup puts the active tab site group first', async ({ context, page, extensionId }) => {
  await context.route('https://www.reddit.com/**', (route) =>
    route.fulfill(servePage('reddit.html')),
  );
  await page.goto('https://www.reddit.com/');
  const popup = await context.newPage();
  await page.bringToFront();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(popup.locator('section h2').first()).toHaveText('Reddit');
});

test('settings page shares state, filters features, manages paused sites and resets defaults', async ({
  context,
  page,
  extensionId,
}) => {
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(page.getByRole('heading', { name: 'Vladan Toolkit settings' })).toBeVisible();
  await page.getByRole('switch', { name: 'Hide YouTube Shorts' }).uncheck();

  // SponsorBlock categories and external service badges appear in Options.
  const outroBox = page.getByRole('checkbox', { name: 'Outro' });
  await expect(outroBox).not.toBeChecked();
  await outroBox.check();
  await expect(outroBox).toBeChecked();
  await expect(page.getByText('Uses SponsorBlock')).toBeVisible();

  // Filter narrows the feature list; group tabs scope to a single section.
  const filter = page.getByRole('searchbox', { name: 'Filter features' });
  await filter.fill('SponsorBlock');
  await expect(page.getByRole('switch')).toHaveCount(1);
  await filter.fill('');
  await expect(page.getByRole('switch')).toHaveCount(features.length);

  await page.getByRole('tab', { name: 'Reddit' }).click();
  await expect(page.getByRole('switch')).toHaveCount(
    features.filter((feature) => feature.group === 'Reddit').length,
  );
  await page.getByRole('tab', { name: 'All', exact: true }).click();
  await expect(page.getByRole('switch')).toHaveCount(features.length);

  // Paused sites manager adds and removes sites.
  const addInput = page.getByRole('textbox', { name: 'Add site to pause' });
  await addInput.fill('https://Shop.Example.com/cart');
  await page.getByRole('button', { name: 'Pause site' }).click();
  await expect(page.getByText('shop.example.com')).toBeVisible();

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(popup.getByRole('switch', { name: 'Hide YouTube Shorts' })).not.toBeChecked();

  // Reset restores switches, categories and clears paused sites.
  await page.getByRole('button', { name: 'Reset to defaults' }).click();
  await page.getByRole('button', { name: 'Confirm reset' }).click();
  await expect(page.getByRole('switch', { name: 'Hide YouTube Shorts' })).toBeChecked();
  await expect(outroBox).not.toBeChecked();
  await expect(page.getByText('shop.example.com')).toBeHidden();
});

import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { type Feature, featureEnabled, pausedSites } from './features';
import { pausedSitesRuleId, syncPausedSites, syncRuleset, syncRulesets } from './rulesets';

const feature: Feature = {
  id: 'test-rules',
  name: 'Test rules',
  description: 'For tests',
  group: 'All websites',
  enabledByDefault: true,
};

// The fake browser has no declarativeNetRequest; record what would be switched.
const updateEnabledRulesets = vi.fn(async (_options: object) => {});
const updateDynamicRules = vi.fn(async (_options: object) => {});
Object.assign(fakeBrowser, {
  declarativeNetRequest: { updateEnabledRulesets, updateDynamicRules },
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

describe('syncRuleset', () => {
  it('enables the ruleset while the switch is on and follows it live', async () => {
    syncRuleset(feature);
    await settle();
    expect(updateEnabledRulesets).toHaveBeenLastCalledWith({ enableRulesetIds: ['test-rules'] });

    await featureEnabled(feature).setValue(false);
    await settle();
    expect(updateEnabledRulesets).toHaveBeenLastCalledWith({ disableRulesetIds: ['test-rules'] });

    await featureEnabled(feature).setValue(true);
    await settle();
    expect(updateEnabledRulesets).toHaveBeenLastCalledWith({ enableRulesetIds: ['test-rules'] });
  });

  it('starts disabled for features that are off by default', async () => {
    syncRuleset({ ...feature, enabledByDefault: false });
    await settle();
    expect(updateEnabledRulesets).toHaveBeenLastCalledWith({ disableRulesetIds: ['test-rules'] });
  });

  it('batches multiple rulesets into a single updateEnabledRulesets call', async () => {
    const second: Feature = { ...feature, id: 'second-rules', enabledByDefault: false };
    updateEnabledRulesets.mockClear();
    syncRulesets([feature, second]);
    await settle();
    expect(updateEnabledRulesets).toHaveBeenCalledTimes(1);
    expect(updateEnabledRulesets).toHaveBeenLastCalledWith({
      enableRulesetIds: ['test-rules'],
      disableRulesetIds: ['second-rules'],
    });
  });
});

describe('syncPausedSites', () => {
  it('lets requests to exact paused hosts through, following the list live', async () => {
    syncPausedSites();
    await settle();
    expect(updateDynamicRules).toHaveBeenLastCalledWith({
      removeRuleIds: [pausedSitesRuleId],
      addRules: [],
    });

    await pausedSites.setValue(['news.example.com', 'shop.example.org']);
    await settle();
    expect(updateDynamicRules).toHaveBeenLastCalledWith({
      removeRuleIds: [pausedSitesRuleId],
      addRules: [
        {
          id: pausedSitesRuleId,
          priority: 100,
          action: { type: 'allow' },
          condition: {
            requestDomains: ['news.example.com'],
            regexFilter: '^https?://news\\.example\\.com(?::\\d+)?(?:/|\\?|#|$)',
            resourceTypes: ['main_frame', 'sub_frame'],
          },
        },
        {
          id: pausedSitesRuleId + 1,
          priority: 100,
          action: { type: 'allow' },
          condition: {
            requestDomains: ['shop.example.org'],
            regexFilter: '^https?://shop\\.example\\.org(?::\\d+)?(?:/|\\?|#|$)',
            resourceTypes: ['main_frame', 'sub_frame'],
          },
        },
      ],
    });
  });
});

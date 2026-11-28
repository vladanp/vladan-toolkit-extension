import { features } from '@/features/registry';
import { rejectCookieBanners } from '@/features/reject-cookie-banners';
import { answerCookieBannerRequest } from '@/features/reject-cookie-banners/background';
import { isCookieBannerRequest } from '@/features/reject-cookie-banners/protocol';
import { rulesets } from '@/features/rulesets';
import { type Feature, featureEnabled, pausedSites } from '@/lib/features';
import { syncPausedSites, syncRulesets } from '@/lib/rulesets';

function urlHost(url: string | undefined): string {
  const parsed = URL.parse(url ?? '');
  return parsed?.protocol === 'https:' || parsed?.protocol === 'http:' ? parsed.hostname : '';
}

/** Shows a muted "OFF" badge on tabs whose site is paused, and clears it everywhere else. */
function syncPausedBadge() {
  const updateTab = async (tabId: number, url: string | undefined, sites?: string[]) => {
    const paused = (sites ?? (await pausedSites.getValue())).includes(urlHost(url));
    try {
      await browser.action.setBadgeText({ tabId, text: paused ? 'OFF' : '' });
      if (paused) {
        await browser.action.setBadgeBackgroundColor({ tabId, color: '#6b7280' });
        await browser.action.setBadgeTextColor?.({ tabId, color: '#ffffff' });
      }
    } catch {
      // Tab closed before the badge could be updated.
    }
  };

  const refreshAll = async (sites?: string[]) => {
    const list = sites ?? (await pausedSites.getValue());
    const tabs = await browser.tabs.query({}).catch(() => []);
    await Promise.all(
      tabs.map((tab) =>
        tab.id !== undefined ? updateTab(tab.id, tab.url, list) : Promise.resolve(),
      ),
    );
  };

  pausedSites.watch((sites) => {
    void refreshAll(sites);
  });
  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.url || changeInfo.status === 'loading') {
      void updateTab(tabId, changeInfo.url ?? tab.url);
    }
  });
  browser.tabs.onActivated.addListener(({ tabId }) => {
    void browser.tabs
      .get(tabId)
      .then((tab) => updateTab(tabId, tab.url))
      .catch(() => {});
  });
  void refreshAll();
}

export default defineBackground(() => {
  // Network level features: Chrome applies their rules while their switch is on, except on paused sites.
  const rulesetFeatures = rulesets
    .map(({ id }) => features.find((f) => f.id === id))
    .filter((f): f is Feature => f !== undefined);
  syncRulesets(rulesetFeatures);
  syncPausedSites();
  syncPausedBadge();

  const cookieBannersOn = featureEnabled(rejectCookieBanners);
  browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!isCookieBannerRequest(request)) return;
    Promise.all([cookieBannersOn.getValue(), pausedSites.getValue()])
      .then(([on, sites]) => {
        const host = urlHost(sender.tab?.url ?? sender.url);
        if (!on || (host && sites.includes(host))) return null;
        return answerCookieBannerRequest(request, sender);
      })
      .then(sendResponse, () => sendResponse(null));
    return true; // Responds asynchronously.
  });
});

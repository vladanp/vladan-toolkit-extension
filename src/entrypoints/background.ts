import { features } from '@/features/registry';
import { rejectCookieBanners } from '@/features/reject-cookie-banners';
import {
  answerCookieBannerRequest,
  type CookieBannerMode,
} from '@/features/reject-cookie-banners/background';
import { isCookieBannerRequest } from '@/features/reject-cookie-banners/protocol';
import { rulesets } from '@/features/rulesets';
import { createBackgroundFetcher, isBackgroundFetchRequest } from '@/lib/background-fetch';
import {
  choiceKey,
  enabledKey,
  type Feature,
  pausedSitesKey,
  readChoice,
  readEnabled,
  readPausedSites,
} from '@/lib/feature-hub';
import { syncPausedSites, syncRulesets } from '@/lib/rulesets';

function urlHost(url: string | undefined): string {
  const parsed = URL.parse(url ?? '');
  return parsed?.protocol === 'https:' || parsed?.protocol === 'http:' ? parsed.hostname : '';
}

function asHeuristicMode(value: unknown): CookieBannerMode {
  return value === 'tier1' ? 'tier1' : 'reject';
}

export default defineBackground(() => {
  // Network level features: Chrome applies their rules while their switch is on, except on paused sites.
  const rulesetFeatures = rulesets
    .map(({ id }) => features.find((f) => f.id === id))
    .filter((f): f is Feature => f !== undefined);
  syncRulesets(rulesetFeatures);
  syncPausedSites();

  const backgroundFetch = createBackgroundFetcher();

  // Cached per service worker lifetime so tab events and cookie banner messages avoid repeated storage IPC.
  const cookieKey = enabledKey(rejectCookieBanners.id);
  const cookieModeKey = choiceKey(rejectCookieBanners.id);
  let pausedSet: Set<string> | undefined;
  let cookieBannersEnabled: boolean | undefined;
  let cookieBannerMode: CookieBannerMode | undefined;
  const badgedTabs = new Set<number>();

  const stateReady = browser.storage.sync
    .get([pausedSitesKey, cookieKey, cookieModeKey])
    .then((raw) => {
      pausedSet ??= new Set(readPausedSites(raw));
      cookieBannersEnabled ??= readEnabled(raw, rejectCookieBanners);
      cookieBannerMode ??= asHeuristicMode(readChoice(raw, rejectCookieBanners));
    });

  const updateTabBadge = async (tabId: number, url: string | undefined, forceClear = false) => {
    await stateReady;
    const paused = pausedSet?.has(urlHost(url)) ?? false;
    if (!paused && !forceClear && !badgedTabs.has(tabId)) return;
    try {
      await browser.action.setBadgeText({ tabId, text: paused ? 'OFF' : '' });
      if (paused) {
        badgedTabs.add(tabId);
        await browser.action.setBadgeBackgroundColor({ tabId, color: '#6b7280' });
        await browser.action.setBadgeTextColor?.({ tabId, color: '#ffffff' });
      } else {
        badgedTabs.delete(tabId);
      }
    } catch {
      badgedTabs.delete(tabId);
    }
  };

  const refreshAllBadges = async (forceClear = false) => {
    await stateReady;
    if (!forceClear && pausedSet?.size === 0) return;
    const tabs = await browser.tabs.query({}).catch(() => []);
    await Promise.all(
      tabs.map((tab) =>
        tab.id !== undefined ? updateTabBadge(tab.id, tab.url, forceClear) : Promise.resolve(),
      ),
    );
  };

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    if (Object.hasOwn(changes, cookieKey)) {
      const next = changes[cookieKey]?.newValue;
      cookieBannersEnabled =
        typeof next === 'boolean' ? next : rejectCookieBanners.enabledByDefault;
    }
    if (Object.hasOwn(changes, cookieModeKey)) {
      cookieBannerMode = asHeuristicMode(changes[cookieModeKey]?.newValue);
    }
    if (Object.hasOwn(changes, pausedSitesKey)) {
      const next = changes[pausedSitesKey]?.newValue;
      pausedSet = new Set(
        Array.isArray(next) ? next.filter((item): item is string => typeof item === 'string') : [],
      );
      void refreshAllBadges(true);
    }
  });

  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (pausedSet && pausedSet.size === 0 && !badgedTabs.has(tabId)) return;
    if (changeInfo.url || changeInfo.status === 'loading') {
      void updateTabBadge(tabId, changeInfo.url ?? tab.url);
    }
  });
  browser.tabs.onActivated.addListener(({ tabId }) => {
    if (pausedSet && pausedSet.size === 0 && !badgedTabs.has(tabId)) return;
    void browser.tabs
      .get(tabId)
      .then((tab) => updateTabBadge(tabId, tab.url))
      .catch(() => {});
  });
  browser.tabs.onRemoved.addListener((tabId) => {
    badgedTabs.delete(tabId);
  });
  void refreshAllBadges();

  browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (isBackgroundFetchRequest(request)) {
      backgroundFetch(request.url).then(sendResponse, () => sendResponse({ ok: false, status: 0 }));
      return true;
    }
    if (!isCookieBannerRequest(request)) return;
    stateReady
      .then(() => {
        const host = urlHost(sender.tab?.url ?? sender.url);
        if (!cookieBannersEnabled || (host && pausedSet?.has(host))) return null;
        return answerCookieBannerRequest(
          request,
          sender,
          undefined,
          undefined,
          cookieBannerMode ?? 'reject',
        );
      })
      .then(sendResponse, () => sendResponse(null));
    return true; // Responds asynchronously.
  });
});

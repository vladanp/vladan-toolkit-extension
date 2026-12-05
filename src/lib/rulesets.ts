import { browser } from 'wxt/browser';
import {
  enabledKey,
  type Feature,
  pausedSitesKey,
  readEnabled,
  readPausedSites,
} from './feature-hub';

/**
 * A declarativeNetRequest rule (the subset this extension uses). Chrome applies these itself, before
 * pages load, without running any extension code on the page.
 * https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest#type-Rule
 */
export interface Rule {
  id: number;
  priority?: number;
  action:
    | {
        type: 'redirect';
        redirect: {
          transform?: { queryTransform?: { removeParams?: string[] } };
          regexSubstitution?: string;
        };
      }
    | { type: 'allow' };
  condition: {
    urlFilter?: string;
    regexFilter?: string;
    isUrlFilterCaseSensitive?: boolean;
    requestDomains?: string[];
    resourceTypes: ('main_frame' | 'sub_frame')[];
  };
}

/** A static ruleset, shipped as `rules/<id>.json`; `id` is the id of the feature that switches it. */
export interface Ruleset {
  id: string;
  rules: Rule[];
}

/**
 * Background: keeps static rulesets enabled exactly while their switches are on, in a single
 * batched update (Chrome resets static rulesets to "disabled" on every extension update, so this
 * runs at each service worker start).
 */
export function syncRulesets(rulesetFeatures: readonly Feature[]) {
  if (rulesetFeatures.length === 0) return;
  const keys = rulesetFeatures.map((feature) => enabledKey(feature.id));
  const keySet = new Set(keys);
  let queue = Promise.resolve();
  const sync = () => {
    // Serialized and rereading settings in one batch, so a late result can't overwrite a newer one.
    queue = queue
      .then(async () => {
        const snapshot = await browser.storage.sync.get(keys);
        const enableRulesetIds: string[] = [];
        const disableRulesetIds: string[] = [];
        for (const feature of rulesetFeatures) {
          if (readEnabled(snapshot, feature)) enableRulesetIds.push(feature.id);
          else disableRulesetIds.push(feature.id);
        }
        await browser.declarativeNetRequest.updateEnabledRulesets({
          ...(enableRulesetIds.length > 0 && { enableRulesetIds }),
          ...(disableRulesetIds.length > 0 && { disableRulesetIds }),
        });
      })
      .catch((error) => console.error("Couldn't switch the network rules", error));
  };
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    if (Object.keys(changes).some((key) => keySet.has(key))) sync();
  });
  sync();
}

/** Starting id for the dynamic rules that exempt paused sites (dynamic rules have their own id space). */
export const pausedSitesRuleId = 1;

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Rules letting requests to paused sites through untouched: an allow rule outranks the redirects.
 * `regexFilter` pins each rule to the exact hostname (matching content script pausing, so pausing
 * `example.com` does not exempt `news.example.com`), while `requestDomains` keeps DNR's fast index.
 */
export function pausedSitesRule(sites: string[]): Rule[] {
  return sites.map((site, index) => ({
    id: pausedSitesRuleId + index,
    priority: 100,
    action: { type: 'allow' },
    condition: {
      requestDomains: [site],
      regexFilter: `^https?://${escapeRegex(site)}(?::\\d+)?(?:/|\\?|#|$)`,
      resourceTypes: ['main_frame', 'sub_frame'],
    },
  }));
}

/** Background: keeps the network rules away from the sites the user paused (now and on changes). */
export function syncPausedSites() {
  let queue = Promise.resolve();
  let lastCount = 1;
  const sync = () => {
    queue = queue
      .then(async () => {
        const existing = await browser.declarativeNetRequest.getDynamicRules?.();
        const removeRuleIds = existing
          ? existing.map((rule) => rule.id)
          : Array.from({ length: lastCount }, (_, i) => pausedSitesRuleId + i);
        const snapshot = await browser.storage.sync.get([pausedSitesKey]);
        const addRules = pausedSitesRule(readPausedSites(snapshot));
        lastCount = Math.max(addRules.length, 1);
        await browser.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
      })
      .catch((error) => console.error("Couldn't exempt the paused sites", error));
  };
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && Object.hasOwn(changes, pausedSitesKey)) sync();
  });
  sync();
}

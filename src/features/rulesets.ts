// Network level features: one static declarativeNetRequest ruleset each (ruleset id = feature id).
// wxt.config.ts imports this to generate `rules/<id>.json` and the manifest entries, so it may only
// import the rules modules (relative paths, no runtime `@/` or `#imports`).
import { hideYoutubeShortsRuleset } from './hide-youtube-shorts/rules';
import { trackingParamsRuleset } from './remove-tracking-params/rules';
import { redditTranslationsRuleset } from './skip-reddit-translations/rules';

export const rulesets = [
  trackingParamsRuleset,
  redditTranslationsRuleset,
  hideYoutubeShortsRuleset,
];

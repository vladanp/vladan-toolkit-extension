// Imported by wxt.config.ts at build time: keep imports type only.
import type { Ruleset } from '@/lib/rulesets';

/** Direct links to YouTube Shorts: redirect to the normal watch player. */
export const shortsRedirectRegex =
  '^https://(?:www\\.|m\\.)?youtube\\.com/shorts/([\\w-]{11})(?:[/?#].*)?$';

export const hideYoutubeShortsRuleset: Ruleset = {
  id: 'hide-youtube-shorts',
  rules: [
    {
      id: 1,
      action: {
        type: 'redirect',
        redirect: { regexSubstitution: 'https://www.youtube.com/watch?v=\\1' },
      },
      condition: {
        regexFilter: shortsRedirectRegex,
        resourceTypes: ['main_frame'],
      },
    },
  ],
};

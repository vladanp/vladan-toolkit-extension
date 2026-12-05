import type { Feature } from '@/lib/features';

export const hideWatchedSubscriptions = {
  id: 'hide-watched-subscriptions',
  name: 'Hide watched videos in Subscriptions',
  description: "Hides videos you've started or finished from your Subscriptions feed.",
  group: 'YouTube',
  enabledByDefault: true,
  choice: {
    label: 'Hide threshold',
    options: {
      any: 'Any progress',
      mostly: '80%+',
    },
    default: 'any',
  },
} satisfies Feature;

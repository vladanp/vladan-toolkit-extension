import type { Feature } from '@/lib/features';

export const hideYoutubeShorts = {
  id: 'hide-youtube-shorts',
  name: 'Hide YouTube Shorts',
  description:
    'Hides Shorts shelves, Shorts in feeds and search, the Shorts menu entries and tab, and opens Shorts links in the regular player.',
  group: 'YouTube',
  enabledByDefault: true,
} satisfies Feature;

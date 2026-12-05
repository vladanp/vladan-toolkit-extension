import type { Feature } from '@/lib/features';

export const skipYoutubeSponsors = {
  id: 'skip-youtube-sponsors',
  name: 'Skip sponsors in YouTube videos',
  description:
    'Skips sponsor segments, self promotion, subscribe reminders and intros, using community data from SponsorBlock.',
  group: 'YouTube',
  enabledByDefault: true,
  multiChoice: {
    label: 'Categories to skip',
    options: {
      sponsor: 'Sponsor',
      selfpromo: 'Self promotion',
      interaction: 'Subscribe reminder',
      intro: 'Intro',
      outro: 'Outro',
      preview: 'Preview / recap',
      filler: 'Filler',
      exclusive_access: 'Exclusive access',
      music_offtopic: 'Non-music section',
    },
    defaults: ['sponsor', 'selfpromo', 'interaction', 'intro'],
  },
  externalService: {
    name: 'SponsorBlock',
    detail: 'Looks up segments privately by a 4 character hash prefix of the video id.',
  },
} satisfies Feature;

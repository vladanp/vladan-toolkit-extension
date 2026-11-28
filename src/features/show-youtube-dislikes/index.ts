import type { Feature } from '@/lib/features';

export const showYoutubeDislikes = {
  id: 'show-youtube-dislikes',
  name: 'Show YouTube dislikes',
  description:
    'Shows the dislike count next to the dislike button, using estimates from Return YouTube Dislike.',
  group: 'YouTube',
  enabledByDefault: false,
  externalService: {
    name: 'Return YouTube Dislike',
    detail: 'Sends the opened video id to returnyoutubedislikeapi.com to look up dislike counts.',
  },
} satisfies Feature;

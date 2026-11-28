import { keepPickedQuality } from '@/features/default-youtube-quality/page';
import { keepOriginalAudio } from '@/features/youtube-original-language/page';

// Page world script for YouTube: drives player quality and original audio from <html> attributes.
export default defineContentScript({
  matches: ['*://www.youtube.com/*'],
  runAt: 'document_start',
  world: 'MAIN',
  main() {
    keepPickedQuality();
    keepOriginalAudio();
  },
});

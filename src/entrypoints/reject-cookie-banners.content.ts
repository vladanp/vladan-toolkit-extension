import { rejectCookieBanners } from '@/features/reject-cookie-banners';
import { startRejecting } from '@/features/reject-cookie-banners/content';
import { whileEnabled } from '@/lib/feature-hub';

export default defineContentScript({
  matches: ['*://*/*'],
  allFrames: true, // Many consent popups live in iframes.
  runAt: 'document_start',
  async main(ctx) {
    // Skip non-HTTP iframes (about:blank, blob:, data:) before touching storage IPC.
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    const stop = await whileEnabled(rejectCookieBanners, () => startRejecting());
    ctx.onInvalidated(stop);
  },
});

import { defaultYoutubeQuality } from '@/features/default-youtube-quality';
import { qualityAttribute } from '@/features/default-youtube-quality/page';
import { hideWatchedSubscriptions } from '@/features/hide-watched-subscriptions';
import hideWatchedCss from '@/features/hide-watched-subscriptions/hide-watched.css?inline';
import { hideYoutubeShorts } from '@/features/hide-youtube-shorts';
import hideShortsCss from '@/features/hide-youtube-shorts/hide-shorts.css?inline';
import { showYoutubeDislikes } from '@/features/show-youtube-dislikes';
import { startShowingDislikes } from '@/features/show-youtube-dislikes/dislikes';
import { skipYoutubeSponsors } from '@/features/skip-youtube-sponsors';
import { isCategory } from '@/features/skip-youtube-sponsors/segments';
import { startSkipping } from '@/features/skip-youtube-sponsors/skipper';
import { youtubeOriginalLanguage } from '@/features/youtube-original-language';
import { originalAudioAttribute } from '@/features/youtube-original-language/page';
import { startShowingOriginalTitles } from '@/features/youtube-original-language/title';
import { createFeatureHub, readChoice, readMultiChoice } from '@/lib/features';
import { injectStyle } from '@/lib/style';

// Isolated world content script for all YouTube features, sharing one storage subscription.
export default defineContentScript({
  matches: ['*://www.youtube.com/*'],
  runAt: 'document_start',
  main(ctx) {
    const hub = createFeatureHub();
    ctx.onInvalidated(() => hub.stop());

    const html = document.documentElement;
    hub.whileEnabled(hideYoutubeShorts, () => injectStyle(hideShortsCss, hideYoutubeShorts.id));
    hub.whileEnabled(hideWatchedSubscriptions, () =>
      injectStyle(hideWatchedCss, hideWatchedSubscriptions.id),
    );

    hub.whileEnabled(defaultYoutubeQuality, () => {
      const unsub = hub.subscribe((snapshot) => {
        html.setAttribute(qualityAttribute, readChoice(snapshot, defaultYoutubeQuality));
      });
      return () => {
        unsub();
        html.removeAttribute(qualityAttribute);
      };
    });

    hub.whileEnabled(youtubeOriginalLanguage, () => {
      html.setAttribute(originalAudioAttribute, '');
      const stopTitles = startShowingOriginalTitles();
      return () => {
        html.removeAttribute(originalAudioAttribute);
        stopTitles();
      };
    });

    hub.whileEnabled(skipYoutubeSponsors, () =>
      startSkipping(() => {
        const snapshot = hub.getSnapshot();
        const picked = snapshot ? readMultiChoice(snapshot, skipYoutubeSponsors) : [];
        return picked.filter(isCategory);
      }),
    );

    hub.whileEnabled(showYoutubeDislikes, () => startShowingDislikes());
  },
});

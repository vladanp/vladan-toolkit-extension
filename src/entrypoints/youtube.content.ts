import { defaultYoutubeQuality } from '@/features/default-youtube-quality';
import { qualityAttribute } from '@/features/default-youtube-quality/page';
import { hideWatchedSubscriptions } from '@/features/hide-watched-subscriptions';
import hideWatchedCss from '@/features/hide-watched-subscriptions/hide-watched.css?inline';
import hideWatchedMostlyCss from '@/features/hide-watched-subscriptions/hide-watched-mostly.css?inline';
import { hideYoutubeShorts } from '@/features/hide-youtube-shorts';
import hideShortsCss from '@/features/hide-youtube-shorts/hide-shorts.css?inline';
import { showYoutubeDislikes } from '@/features/show-youtube-dislikes';
import { startShowingDislikes } from '@/features/show-youtube-dislikes/dislikes';
import { skipYoutubeSponsors } from '@/features/skip-youtube-sponsors';
import { type Category, isCategory } from '@/features/skip-youtube-sponsors/segments';
import { startSkipping } from '@/features/skip-youtube-sponsors/skipper';
import { youtubeOriginalLanguage } from '@/features/youtube-original-language';
import { originalAudioAttribute } from '@/features/youtube-original-language/page';
import { startShowingOriginalTitles } from '@/features/youtube-original-language/title';
import { createFeatureHub, readChoice, readMultiChoice } from '@/lib/feature-hub';
import { injectStyle } from '@/lib/style';
import { createWatchPageHub } from '@/lib/youtube';

const shortsPath = /^\/shorts\/([\w-]{11})(?:\/|$)/;

interface NavigationTarget {
  addEventListener(type: 'currententrychange', listener: () => void): void;
  removeEventListener(type: 'currententrychange', listener: () => void): void;
}

// Isolated world content script for all YouTube features, sharing one storage subscription and one watch hub.
export default defineContentScript({
  matches: ['*://www.youtube.com/*'],
  runAt: 'document_start',
  main(ctx) {
    const hub = createFeatureHub();
    const watchHub = createWatchPageHub(document);
    ctx.onInvalidated(() => {
      hub.stop();
      watchHub.stop();
    });

    const html = document.documentElement;
    const nav = (window as Window & { navigation?: NavigationTarget }).navigation;

    hub.whileEnabled(hideYoutubeShorts, () => {
      const removeCss = injectStyle(hideShortsCss, hideYoutubeShorts.id);
      const redirectIfShorts = () => {
        const match = shortsPath.exec(location.pathname);
        if (match) location.replace(`/watch?v=${match[1]}`);
      };
      window.addEventListener('yt-navigate-start', redirectIfShorts);
      window.addEventListener('yt-navigate-finish', redirectIfShorts);
      window.addEventListener('popstate', redirectIfShorts);
      nav?.addEventListener('currententrychange', redirectIfShorts);
      redirectIfShorts();
      return () => {
        window.removeEventListener('yt-navigate-start', redirectIfShorts);
        window.removeEventListener('yt-navigate-finish', redirectIfShorts);
        window.removeEventListener('popstate', redirectIfShorts);
        nav?.removeEventListener('currententrychange', redirectIfShorts);
        removeCss();
      };
    });

    hub.whileEnabled(hideWatchedSubscriptions, () => {
      let currentMode: string | undefined;
      let removeCss: (() => void) | undefined;
      const unsub = hub.subscribe((snapshot) => {
        const mode = readChoice(snapshot, hideWatchedSubscriptions);
        if (mode === currentMode) return;
        currentMode = mode;
        removeCss?.();
        removeCss = injectStyle(
          mode === 'mostly' ? hideWatchedMostlyCss : hideWatchedCss,
          hideWatchedSubscriptions.id,
        );
      });
      return () => {
        unsub();
        removeCss?.();
      };
    });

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
      const stopTitles = startShowingOriginalTitles(document, watchHub);
      return () => {
        html.removeAttribute(originalAudioAttribute);
        stopTitles();
      };
    });

    hub.whileEnabled(skipYoutubeSponsors, () => {
      let categories: Category[] = [];
      let skipper: ReturnType<typeof startSkipping> | undefined;
      const unsub = hub.subscribe((snapshot) => {
        categories = readMultiChoice(snapshot, skipYoutubeSponsors).filter(isCategory);
        skipper?.refresh();
      });
      skipper = startSkipping(() => categories, { doc: document, watchHub });
      return () => {
        unsub();
        skipper?.stop();
      };
    });

    hub.whileEnabled(showYoutubeDislikes, () => startShowingDislikes(document, watchHub));
  },
});

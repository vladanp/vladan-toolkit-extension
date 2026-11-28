import { allowCopyPaste } from '@/features/allow-copy-paste';
import selectableCss from '@/features/allow-copy-paste/selectable.css?inline';
import { blockLeavePrompts } from '@/features/block-leave-prompts';
import { blockNotificationPrompts } from '@/features/block-notification-prompts';
import softPromptsCss from '@/features/block-notification-prompts/soft-prompts.css?inline';
import { flagDarkPatterns } from '@/features/flag-dark-patterns';
import { startFlagging } from '@/features/flag-dark-patterns/detector';
import { hideChatWidgets } from '@/features/hide-chat-widgets';
import chatWidgetsCss from '@/features/hide-chat-widgets/chat-widgets.css?inline';
import { hideGoogleOneTap } from '@/features/hide-google-one-tap';
import oneTapCss from '@/features/hide-google-one-tap/one-tap.css?inline';
import { hideNewsletterPopups } from '@/features/hide-newsletter-popups';
import { startHidingNewsletterPopups } from '@/features/hide-newsletter-popups/detector';
import { skipAmpPages } from '@/features/skip-amp-pages';
import { originalPage } from '@/features/skip-amp-pages/amp';
import { skipLinkRedirects } from '@/features/skip-link-redirects';
import { startSkippingRedirects } from '@/features/skip-link-redirects/unwrap';
import { createFeatureHub } from '@/lib/features';
import { shareSwitchWithPage } from '@/lib/page-switch';
import { injectStyle } from '@/lib/style';

// Isolated world content script for all-websites features, sharing one storage subscription.
export default defineContentScript({
  matches: ['*://*/*'],
  runAt: 'document_start',
  main(ctx) {
    const hub = createFeatureHub();
    ctx.onInvalidated(() => hub.stop());

    // Early (document_start): stylesheets, redirect unwrapping, and page world switch bridges.
    hub.whileEnabled(hideChatWidgets, () => injectStyle(chatWidgetsCss, hideChatWidgets.id));

    if (location.hostname !== 'accounts.google.com') {
      ctx.onInvalidated(shareSwitchWithPage(hideGoogleOneTap, document, hub));
      hub.whileEnabled(hideGoogleOneTap, () => injectStyle(oneTapCss, hideGoogleOneTap.id));
    }

    ctx.onInvalidated(shareSwitchWithPage(blockNotificationPrompts, document, hub));
    hub.whileEnabled(blockNotificationPrompts, () =>
      injectStyle(softPromptsCss, blockNotificationPrompts.id),
    );

    ctx.onInvalidated(shareSwitchWithPage(blockLeavePrompts, document, hub));

    ctx.onInvalidated(shareSwitchWithPage(allowCopyPaste, document, hub));
    hub.whileEnabled(allowCopyPaste, () => injectStyle(selectableCss, allowCopyPaste.id));

    hub.whileEnabled(skipLinkRedirects, () => startSkippingRedirects());

    // After DOM parsing: AMP canonical redirect, newsletter popup detection, and dark patterns.
    const startDomFeatures = () => {
      hub.whileEnabled(skipAmpPages, () => {
        const original = originalPage();
        if (original) location.replace(original);
        return () => {};
      });
      hub.whileEnabled(hideNewsletterPopups, () => startHidingNewsletterPopups());
      hub.whileEnabled(flagDarkPatterns, () => startFlagging());
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startDomFeatures, { once: true });
      ctx.onInvalidated(() => document.removeEventListener('DOMContentLoaded', startDomFeatures));
    } else {
      startDomFeatures();
    }
  },
});

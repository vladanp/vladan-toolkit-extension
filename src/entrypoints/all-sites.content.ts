import { allowCopyPaste } from '@/features/allow-copy-paste';
import selectableCss from '@/features/allow-copy-paste/selectable.css?inline';
import { blockLeavePrompts } from '@/features/block-leave-prompts';
import { blockNotificationPrompts } from '@/features/block-notification-prompts';
import softPromptsCss from '@/features/block-notification-prompts/soft-prompts.css?inline';
import { copyCleanLinks } from '@/features/copy-clean-links';
import { startCleaningCopiedLinks } from '@/features/copy-clean-links/content';
import { flagDarkPatterns } from '@/features/flag-dark-patterns';
import { startFlagging } from '@/features/flag-dark-patterns/detector';
import { hideChatWidgets } from '@/features/hide-chat-widgets';
import chatWidgetsCss from '@/features/hide-chat-widgets/chat-widgets.css?inline';
import { hideGoogleOneTap } from '@/features/hide-google-one-tap';
import oneTapCss from '@/features/hide-google-one-tap/one-tap.css?inline';
import { hideNewsletterPopups } from '@/features/hide-newsletter-popups';
import { startHidingNewsletterPopups } from '@/features/hide-newsletter-popups/detector';
import { skipLinkRedirects } from '@/features/skip-link-redirects';
import { startSkippingRedirects } from '@/features/skip-link-redirects/unwrap';
import { createFeatureHub } from '@/lib/feature-hub';
import { shareSwitchesWithPage } from '@/lib/page-switch';
import { injectStyle } from '@/lib/style';

// Isolated world content script for all websites features, sharing one storage subscription.
export default defineContentScript({
  matches: ['*://*/*'],
  runAt: 'document_start',
  main(ctx) {
    const hub = createFeatureHub();
    ctx.onInvalidated(() => hub.stop());

    const isGoogleAccounts = location.hostname === 'accounts.google.com';

    // Single shared isolated -> page world switch bridge for all MAIN-world wrappers.
    ctx.onInvalidated(
      shareSwitchesWithPage(
        [
          allowCopyPaste,
          copyCleanLinks,
          blockLeavePrompts,
          blockNotificationPrompts,
          ...(isGoogleAccounts ? [] : [hideGoogleOneTap]),
        ],
        document,
        hub,
      ),
    );

    // Early (document_start): stylesheets, redirect unwrapping, clean copy.
    hub.whileEnabled(hideChatWidgets, () => injectStyle(chatWidgetsCss, hideChatWidgets.id));
    if (!isGoogleAccounts) {
      hub.whileEnabled(hideGoogleOneTap, () => injectStyle(oneTapCss, hideGoogleOneTap.id));
    }
    hub.whileEnabled(blockNotificationPrompts, () =>
      injectStyle(softPromptsCss, blockNotificationPrompts.id),
    );
    hub.whileEnabled(allowCopyPaste, () => injectStyle(selectableCss, allowCopyPaste.id));

    // Order matters: unwrap redirect links BEFORE cleaning tracking parameters on right-click so a
    // wrapped link like google.com/url?q=https://example.com/?utm_source=x is unwrapped AND cleaned.
    hub.whileEnabled(skipLinkRedirects, () => startSkippingRedirects());
    hub.whileEnabled(copyCleanLinks, () => startCleaningCopiedLinks());

    // After DOM parsing: newsletter popup detection and dark patterns.
    const startDomFeatures = () => {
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

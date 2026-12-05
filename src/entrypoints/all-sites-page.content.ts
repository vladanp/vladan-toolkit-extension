import { allowCopyPaste } from '@/features/allow-copy-paste';
import { defuseCopyBlockers } from '@/features/allow-copy-paste/page';
import { blockLeavePrompts } from '@/features/block-leave-prompts';
import { defuseLeavePrompts } from '@/features/block-leave-prompts/page';
import { blockNotificationPrompts } from '@/features/block-notification-prompts';
import { blockNotificationRequests } from '@/features/block-notification-prompts/page';
import { copyCleanLinks } from '@/features/copy-clean-links';
import { cleanClipboardWrites } from '@/features/copy-clean-links/page';
import { hideGoogleOneTap } from '@/features/hide-google-one-tap';
import { blockOneTap } from '@/features/hide-google-one-tap/page';
import { mainWorldSwitch } from '@/lib/main-world';

// Page world script for all websites, running before page scripts to wrap browser APIs.
export default defineContentScript({
  matches: ['*://*/*'],
  runAt: 'document_start',
  world: 'MAIN',
  main() {
    defuseCopyBlockers(window, mainWorldSwitch(allowCopyPaste.id).now);
    cleanClipboardWrites(window, mainWorldSwitch(copyCleanLinks.id).now);
    defuseLeavePrompts(window, mainWorldSwitch(blockLeavePrompts.id).now);
    blockNotificationRequests(window, mainWorldSwitch(blockNotificationPrompts.id));
    if (location.hostname !== 'accounts.google.com') {
      blockOneTap(window, mainWorldSwitch(hideGoogleOneTap.id));
    }
  },
});

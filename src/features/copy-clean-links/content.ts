import { cleanCopiedText, cleanUrl } from './clean';

function selectedText(win: Window): string {
  const active = win.document.activeElement;
  if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
    const start = active.selectionStart ?? 0;
    const end = active.selectionEnd ?? 0;
    if (end > start) return active.value.slice(start, end);
  }
  return win.getSelection()?.toString() ?? '';
}

/**
 * Strips tracking parameters when copying a link via Ctrl+C (plain text selection or input
 * selection) or via right-click "Copy link address" on an `<a>` element. Returns the cleanup.
 */
export function startCleaningCopiedLinks(win: Window = window): () => void {
  const onContextMenu = (event: Event) => {
    const link = event
      .composedPath()
      .find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement);
    const cleaned = link && cleanUrl(link.href);
    if (link && cleaned) link.href = cleaned;
  };

  const onCopy = (event: Event) => {
    const clipboardEvent = event as ClipboardEvent;
    if (clipboardEvent.defaultPrevented || !clipboardEvent.clipboardData) return;
    const cleaned = cleanCopiedText(selectedText(win));
    if (!cleaned) return;
    clipboardEvent.clipboardData.setData('text/plain', cleaned);
    clipboardEvent.preventDefault();
  };

  win.addEventListener('contextmenu', onContextMenu, true);
  win.addEventListener('copy', onCopy, false);
  return () => {
    win.removeEventListener('contextmenu', onContextMenu, true);
    win.removeEventListener('copy', onCopy, false);
  };
}

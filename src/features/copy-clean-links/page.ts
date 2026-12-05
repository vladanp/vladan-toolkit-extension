// Runs in the page's own JavaScript world (see lib/main-world.ts): no extension APIs here.
import { cleanCopiedText } from './clean';

const wrapped = new WeakSet<object>();

/**
 * While the feature is on, cleans tracking parameters from single links that page scripts copy via
 * `navigator.clipboard.writeText()` (e.g. YouTube, Spotify, X, Instagram and Reddit Share buttons).
 * Runs after `defuseCopyBlockers` so custom copy handlers still register as legitimate clipboard use.
 */
export function cleanClipboardWrites(win: Window, isOn: () => boolean) {
  const clipboardTarget =
    (win as Window & { Clipboard?: { prototype: object } }).Clipboard?.prototype ??
    win.navigator?.clipboard;
  if (!clipboardTarget || wrapped.has(clipboardTarget)) return;
  const target = clipboardTarget as Record<string, unknown>;
  const original = target.writeText;
  if (typeof original !== 'function') return;
  wrapped.add(clipboardTarget);

  Object.defineProperty(clipboardTarget, 'writeText', {
    configurable: true,
    value: function writeText(this: unknown, text: string) {
      const next = typeof text === 'string' && isOn() ? (cleanCopiedText(text) ?? text) : text;
      return (original as (this: unknown, data: string) => Promise<void>).call(this, next);
    },
  });
}

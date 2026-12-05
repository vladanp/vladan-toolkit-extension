import { siteTrackingParams, trackingParams } from '../remove-tracking-params/rules';

const globalParamSet = new Set(trackingParams);

function siteParamsFor(hostname: string): string[] {
  const host = hostname.toLowerCase();
  const extra: string[] = [];
  for (const group of siteTrackingParams) {
    if (group.domains.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
      extra.push(...group.params);
    }
  }
  return extra;
}

/**
 * Strips known tracking parameters from an http(s) URL. Returns the cleaned URL only when at least
 * one parameter was removed, or undefined if nothing changed (or the input isn't an http(s) URL).
 */
export function cleanUrl(raw: string): string | undefined {
  const url = URL.parse(raw);
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return undefined;
  if (!url.search) return undefined;

  const siteParams = siteParamsFor(url.hostname);
  const siteParamSet = siteParams.length > 0 ? new Set(siteParams) : undefined;
  let removed = false;
  for (const key of [...new Set(url.searchParams.keys())]) {
    if (globalParamSet.has(key) || siteParamSet?.has(key)) {
      url.searchParams.delete(key);
      removed = true;
    }
  }
  return removed ? url.href : undefined;
}

const singleUrl = /^(\s*)(https?:\/\/\S+)(\s*)$/;

/**
 * Cleans copied text when it is a single http(s) link (preserving surrounding whitespace). Multi
 * word prose and non URL text are returned as undefined (untouched).
 */
export function cleanCopiedText(text: string): string | undefined {
  const match = singleUrl.exec(text);
  if (!match) return undefined;
  const [, leading = '', rawUrl = '', trailing = ''] = match;
  const cleaned = cleanUrl(rawUrl);
  return cleaned ? `${leading}${cleaned}${trailing}` : undefined;
}

import { storage } from '#imports';
import { choiceKey, enabledKey, type Feature, multiChoiceKey, pausedSitesKey } from './feature-hub';

export * from './feature-hub';

/** The on/off switch of a feature, synced across the user's browsers. */
export function featureEnabled(feature: Feature) {
  return storage.defineItem<boolean>(`sync:${enabledKey(feature.id)}`, {
    fallback: feature.enabledByDefault,
  });
}

/** The value picked for a feature's `choice`, synced like its switch. */
export function featureChoice(feature: Feature) {
  return storage.defineItem<string>(`sync:${choiceKey(feature.id)}`, {
    fallback: feature.choice?.default ?? '',
  });
}

/** The values picked for a feature's `multiChoice`, synced like its switch. */
export function featureMultiChoice(feature: Feature) {
  return storage.defineItem<string[]>(`sync:${multiChoiceKey(feature.id)}`, {
    fallback: [...(feature.multiChoice?.defaults ?? [])],
  });
}

/** Sites (host names) where the user paused every feature, from the popup. Synced like the switches. */
export const pausedSites = storage.defineItem<string[]>(`sync:${pausedSitesKey}`, {
  fallback: [],
});

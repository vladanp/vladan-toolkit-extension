import { type Feature, type FeatureHub, followFeature } from './feature-hub';
import { askEvent, switchDetail, switchEvent } from './main-world';

/**
 * Isolated world: keeps several page-world scripts informed behind a single `askEvent` listener on
 * `doc` and one shared `FeatureHub`. Returns a function that stops.
 */
export function shareSwitchesWithPage(
  list: readonly Feature[],
  doc: Document = document,
  hub?: FeatureHub,
): () => void {
  const states = new Map<string, boolean | undefined>();
  const announce = (featureId: string) => {
    const on = states.get(featureId);
    if (on === undefined) return;
    doc.dispatchEvent(new CustomEvent(switchEvent, { detail: switchDetail(featureId, on) }));
  };
  const onAsk = (event: Event) => {
    const detail = (event as CustomEvent<unknown>).detail;
    if (typeof detail === 'string' && states.has(detail)) announce(detail);
  };
  for (const feature of list) states.set(feature.id, undefined);
  doc.addEventListener(askEvent, onAsk);

  const stops: (() => void)[] = [];
  for (const feature of list) {
    const handle = (value: boolean) => {
      states.set(feature.id, value);
      announce(feature.id);
    };
    if (hub) {
      stops.push(hub.follow(feature, handle));
    } else {
      const following = followFeature(feature, handle);
      stops.push(() => {
        void following.then((stop) => stop());
      });
    }
  }

  return () => {
    doc.removeEventListener(askEvent, onAsk);
    for (const stop of stops) stop();
  };
}

/**
 * Isolated world: keeps the feature's page world script (see mainWorldSwitch) informed of its switch
 * (off on paused sites), now and on every change. Pass `hub` to share one storage subscription with
 * other features in the same content script. Returns a function that stops.
 */
export function shareSwitchWithPage(
  feature: Feature,
  doc: Document = document,
  hub?: FeatureHub,
): () => void {
  return shareSwitchesWithPage([feature], doc, hub);
}

import { type Feature, type FeatureHub, followFeature } from './feature-hub';
import { askEvent, switchDetail, switchEvent } from './main-world';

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
  let on: boolean | undefined;
  const announce = () => {
    if (on === undefined) return;
    doc.dispatchEvent(new CustomEvent(switchEvent, { detail: switchDetail(feature.id, on) }));
  };
  const onAsk = (event: Event) => {
    if ((event as CustomEvent<unknown>).detail === feature.id) announce();
  };
  doc.addEventListener(askEvent, onAsk);
  const handle = (value: boolean) => {
    on = value;
    announce();
  };
  if (hub) {
    const unfollow = hub.follow(feature, handle);
    return () => {
      doc.removeEventListener(askEvent, onAsk);
      unfollow();
    };
  }
  const following = followFeature(feature, handle);
  return () => {
    doc.removeEventListener(askEvent, onAsk);
    following.then((stop) => stop());
  };
}

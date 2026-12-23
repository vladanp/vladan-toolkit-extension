// Scripts in the page's own JavaScript world (`world: 'MAIN'`) can override page APIs, but can't read
// extension storage. An isolated world script announces the feature's switch to them with DOM events
// (see shareSwitchWithPage in ./page-switch.ts). This file has no imports: it runs in the page world.

export const askEvent = 'vladan-toolkit:ask';
export const switchEvent = 'vladan-toolkit:switch';

/** `detail` of a switch event: "<feature-id>=1" (on) or "<feature-id>=0" (off). */
export const switchDetail = (featureId: string, on: boolean) => `${featureId}=${on ? 1 : 0}`;

export interface MainWorldSwitch {
  (): Promise<boolean>;
  /** The answer right now, for code that can't wait (e.g. inside a beforeunload event): "off" until known. */
  now(): boolean;
}

/**
 * Page world: returns a factory sharing a single `switchEvent` listener on `doc` across multiple
 * features instead of registering one listener per feature on every webpage.
 */
export function createMainWorldSwitches(
  doc: Document = document,
  timeout = 3000,
): (featureId: string) => MainWorldSwitch {
  const states = new Map<string, boolean | undefined>();
  const waiters = new Map<string, Set<(on: boolean) => void>>();

  doc.addEventListener(switchEvent, (event) => {
    const detail = (event as CustomEvent<unknown>).detail;
    if (typeof detail !== 'string') return;
    const eq = detail.indexOf('=');
    if (eq <= 0) return;
    const id = detail.slice(0, eq);
    if (!states.has(id)) return;
    const on = detail.slice(eq + 1) === '1';
    states.set(id, on);
    const pending = waiters.get(id);
    if (pending && pending.size > 0) {
      for (const resolve of pending) resolve(on);
      pending.clear();
    }
  });

  return (featureId: string): MainWorldSwitch => {
    if (!states.has(featureId)) {
      states.set(featureId, undefined);
      waiters.set(featureId, new Set());
    }
    doc.dispatchEvent(new CustomEvent(askEvent, { detail: featureId }));
    const isOn = ((): Promise<boolean> => {
      const current = states.get(featureId);
      if (current !== undefined) return Promise.resolve(current);
      return new Promise((resolve) => {
        const pending = waiters.get(featureId);
        pending?.add(resolve);
        setTimeout(() => {
          pending?.delete(resolve);
          resolve(states.get(featureId) ?? false);
        }, timeout);
      });
    }) as MainWorldSwitch;
    isOn.now = () => states.get(featureId) ?? false;
    return isOn;
  };
}

/**
 * Page world: returns a function resolving whether the feature is switched on. Until the first
 * announcement arrives it waits (up to `timeout` ms, then answers "off").
 */
export function mainWorldSwitch(featureId: string, doc: Document = document, timeout = 3000) {
  return createMainWorldSwitches(doc, timeout)(featureId);
}

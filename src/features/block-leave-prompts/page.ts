// Runs in the page's own JavaScript world (see lib/main-world.ts): no extension APIs here.

/**
 * While the feature is on, a page's beforeunload handlers can't make Chrome ask "Leave site?", unless
 * the user typed on the page (then the warning may protect unsaved text, so it stays). Must run before
 * the page's own scripts.
 */
export function defuseLeavePrompts(win: Window, isOn: () => boolean) {
  let typed = false;
  const markEdited = () => {
    typed = true;
    win.removeEventListener('input', markEdited, true);
    win.removeEventListener('change', markEdited, true);
  };
  win.addEventListener('input', markEdited, true); // Only user input fires "input".
  win.addEventListener('change', markEdited, true); // File pickers and selects fire "change".
  const blocking = () => isOn() && !typed;

  // `window.onbeforeunload = () => "…"` asks by returning a value: drop it.
  let owner: object | null = win;
  while (owner && !Object.hasOwn(owner, 'onbeforeunload')) owner = Object.getPrototypeOf(owner);
  const native = owner && Object.getOwnPropertyDescriptor(owner, 'onbeforeunload');
  const wrapped = new WeakSet<object>();

  const wrap = (page: (event: BeforeUnloadEvent) => unknown) => {
    const fn = function (this: Window, event: BeforeUnloadEvent) {
      const result = page.call(this, event);
      return blocking() ? undefined : result;
    };
    wrapped.add(fn);
    return fn;
  };

  // Listeners ask with event.preventDefault() or event.returnValue = "…": make both do nothing.
  // Registered first, so it runs before every listener the page adds.
  win.addEventListener(
    'beforeunload',
    (event) => {
      if (!blocking()) return;
      Object.defineProperties(event, {
        preventDefault: { configurable: true, value: () => {} },
        returnValue: { configurable: true, get: () => '', set: () => {} },
      });
      // `<body onbeforeunload="…">` in HTML registers directly on the native property, bypassing
      // our setter: wrap it right before it runs so its return value is also dropped.
      const bodyHandler = native?.get?.call(win);
      if (typeof bodyHandler === 'function' && !wrapped.has(bodyHandler)) {
        native?.set?.call(win, wrap(bodyHandler as (event: BeforeUnloadEvent) => unknown));
      }
    },
    true,
  );

  if (!native?.set) return;
  let handler: ((event: BeforeUnloadEvent) => unknown) | null = null;
  Object.defineProperty(win, 'onbeforeunload', {
    configurable: true,
    enumerable: true,
    get: () => handler,
    set(value: unknown) {
      handler = typeof value === 'function' ? (value as typeof handler) : null;
      native.set?.call(win, handler ? wrap(handler) : null);
    },
  });
}

// The first script of stage.html, before any module. The desktop app puts the functions that talk to it
// into every page of its windows, on Windows into frames as well. The live preview has no use for them, so
// they are closed here. This is the second lock: the first is that only our own code runs in the frame,
// that it takes nothing but checked data, and that the page's policy lets it reach no other address.
(() => {
  // Most of them can be taken away. Some are defined for good (__TAURI_INTERNALS__, ipc): those stay
  // where they are, and calling them fails, because what they need to send anything is gone.
  const APP = ['__TAURI__', '__TAURI_IIFE__', '__TAURI_INTERNALS__', '__TAURI_EVENT_PLUGIN_INTERNALS__', '__TAURI_PATTERN__', 'isTauri', 'ipc'];
  // The browser's own door to the app around it, and the request headers every call to the app starts
  // with. Nothing in the preview needs either.
  const DOORS = ['chrome', 'webkit', 'Headers'];
  for (const name of [...APP, ...DOORS]) {
    try { if (delete window[name] && !(name in window)) continue; } catch { /* it stays */ }
    try { Object.defineProperty(window, name, { value: undefined, writable: false, configurable: false }); } catch { /* defined for good */ }
  }
})();

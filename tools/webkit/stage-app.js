// Put before everything else in the preview's frame by tools/check-stage.mjs: the functions the desktop app
// puts into its pages, defined the way it defines them (Tauri 2.12), and a look at what the frame does.
window.seen = { reached: [], blocked: [], frames: 0 };
const intervals = window.seen.intervals = new Set(), every = window.setInterval, stopEvery = window.clearInterval;
window.setInterval = (...args) => { const id = every(...args); intervals.add(id); return id; };
window.clearInterval = id => { intervals.delete(id); stopEvery(id); };
window.__TAURI__ = { core: { invoke: () => seen.reached.push('__TAURI__') } };
Object.defineProperty(window, 'isTauri', { value: true });
Object.defineProperty(window, 'ipc', { value: Object.freeze({ postMessage: () => seen.reached.push('ipc') }) });
const internals = {};
Object.defineProperty(internals, 'invoke', { value: cmd => new Promise((resolve, reject) => {
  const headers = new Headers({});
  headers.set('Tauri-Callback', '1');
  seen.reached.push('fetch');
  fetch(`http://ipc.localhost/${cmd}`, { method: 'POST', headers }).then(resolve, () => { window.ipc.postMessage(cmd); reject(new Error('sent the other way')); });
}) });
Object.defineProperty(window, '__TAURI_INTERNALS__', { value: internals });

addEventListener('securitypolicyviolation', e => seen.blocked.push(`${e.violatedDirective} ${e.blockedURI}`));
const draw = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = callback => { seen.frames++; return draw(callback); };
// (Never what this computer is set to: a Mac on GitHub asks for less motion, and nobody would walk.)
const ask = window.matchMedia.bind(window);
window.matchMedia = query => (query.includes('reduced-motion') ? { matches: Boolean(parent.lessMotion), addEventListener() {} } : ask(query));

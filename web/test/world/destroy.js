// Counts what the page world adds (event listeners, observers, the safe-area probe) and checks that
// destroy() takes all of it away and that nothing calls back afterwards. The result is put on
// window.__destroyCheck for web/check-world.mjs.
const live = new Set(), observers = new Set();
const add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener;
const captureOf = options => (typeof options === 'boolean' ? options : !!options?.capture);
EventTarget.prototype.addEventListener = function (type, fn, options) {
  const entry = { target: this, type, fn, capture: captureOf(options) };
  live.add(entry);
  const signal = typeof options === 'object' ? options?.signal : null;
  if (signal) add.call(signal, 'abort', () => live.delete(entry));
  return add.call(this, type, fn, options);
};
EventTarget.prototype.removeEventListener = function (type, fn, options) {
  for (const e of live) if (e.target === this && e.type === type && e.fn === fn && e.capture === captureOf(options)) live.delete(e);
  return remove.call(this, type, fn, options);
};
for (const name of ['MutationObserver', 'ResizeObserver', 'IntersectionObserver']) {
  const Base = window[name];
  window[name] = class extends Base {
    constructor(...args) { super(...args); this.watching = 0; this.kind = name; observers.add(this); }
    observe(...args) { this.watching++; return super.observe(...args); }
    unobserve(...args) { this.watching = Math.max(0, this.watching - 1); return super.unobserve(...args); }
    disconnect() { this.watching = 0; return super.disconnect(); }
  };
}

const wait = ms => new Promise(r => setTimeout(r, ms));
const result = { ok: false, steps: [] };
window.__destroyCheck = result;
try {
  const baseline = new Set(live), added = () => [...live].filter(e => !baseline.has(e));
  const { createPageWorld } = await import('../../page-world.js');
  const world = createPageWorld({ root: document });
  let calls = 0;
  world.subscribe(() => { calls++; });
  const first = world.snapshot();
  result.steps.push(`surfaces before destroy: ${first.surfaces.length}`);
  document.getElementById('content').append(Object.assign(document.createElement('p'), { textContent: 'Added later, a short line.' }));
  await wait(800);
  result.steps.push(`changed() calls after a mutation: ${calls}`);
  const listening = added().length, watching = [...observers].filter(o => o.watching > 0).map(o => o.kind);
  result.steps.push(`while alive: ${listening} listeners, observers ${watching.join(', ')}`);
  const probe = !!document.querySelector('companions-probe');

  world.destroy();
  const leftListeners = added().map(e => e.type);
  const leftObservers = [...observers].filter(o => o.watching > 0).map(o => o.kind);
  const callsAtDestroy = calls;
  document.getElementById('content').append(Object.assign(document.createElement('p'), { textContent: 'Added after destroy.' }));
  window.dispatchEvent(new Event('resize'));
  scrollBy(0, 200);
  await wait(900);
  const after = world.snapshot();
  const problems = [];
  if (!(first.surfaces.length > 0)) problems.push('no surfaces before destroy');
  if (!(calls >= 1)) problems.push('changed() was not called after a mutation');
  if (!(listening > 0 && watching.length >= 3)) problems.push('the world did not listen and observe while alive');
  if (!probe) problems.push('the safe-area probe was not added');
  if (leftListeners.length) problems.push(`listeners left after destroy: ${leftListeners.join(', ')}`);
  if (leftObservers.length) problems.push(`observers left after destroy: ${leftObservers.join(', ')}`);
  if (document.querySelector('companions-probe')) problems.push('the probe element was left in the page');
  if (calls !== callsAtDestroy) problems.push('changed() was called after destroy');
  if (after.surfaces.length || after.occluders.length) problems.push('snapshot() after destroy is not empty');
  result.problems = problems;
  result.ok = problems.length === 0;
} catch (e) {
  result.problems = [String(e?.stack || e)];
}
result.done = true;

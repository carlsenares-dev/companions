// Counts what the page world adds (event listeners, observers, the safe-area probe) and checks that
// destroy() takes all of it away and that nothing calls back afterwards. The result is put on
// window.__destroyCheck for web/check-world.mjs.
const live = new Set(), observers = new Set();
let batches = 0;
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
    constructor(callback, options) {
      super((...args) => { if (name === 'MutationObserver') batches++; callback(...args); }, options);
      this.watching = 0; this.kind = name; observers.add(this);
    }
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
  let far, farReads = 0;
  const rect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () { if (this === far) farReads++; return rect.call(this); };
  let focused = 0;
  const world = createPageWorld({ root: document, focus: () => { focused++; } });
  Element.prototype.getBoundingClientRect = rect;
  let calls = 0;
  const stop = world.subscribe(() => { calls++; });
  const first = world.snapshot();
  result.steps.push(`surfaces before destroy: ${first.surfaces.length}`);
  document.getElementById('content').append(Object.assign(document.createElement('p'), { textContent: 'Added later, a short line.' }));
  await wait(800);
  result.steps.push(`changed() calls after a mutation: ${calls}`);
  const listening = added().length, watching = [...observers].filter(o => o.watching > 0).map(o => o.kind);
  result.steps.push(`while alive: ${listening} listeners, observers ${watching.join(', ')}`);
  const probe = !!document.querySelector('companions-probe');
  const problems = [];

  // A changing bubble beside a thousand short paragraphs, then a clock in one of them.
  const feed = document.createElement('section'), bubble = document.createElement('div');
  bubble.setAttribute('data-companions-ignore', '');
  bubble.style.position = 'fixed';
  document.body.prepend(feed, bubble);
  for (let i = 0; i < 1000; i++) {
    const p = document.createElement('p');
    Object.assign(p.style, { margin: '0', font: '10px/2px monospace' });
    p.textContent = '12.30';
    feed.append(p);
  }
  const host = document.createElement('div'), shadow = host.attachShadow({ mode: 'open' });
  shadow.textContent = 'One';
  feed.prepend(host);
  const button = document.createElement('button');
  button.textContent = 'Buy';
  Object.assign(button.style, { position: 'fixed', bottom: '0', left: '0', width: '80px' });
  document.body.append(button);
  world.startIds(feed); world.snapshot();
  await wait(600);
  world.snapshot();
  const before = world.stats();
  far = feed.lastElementChild;
  if (!before.roots || before.blocks.length < 1000) problems.push('missing shadow root or paragraphs');
  let ranges = 0;
  const read = Range.prototype.getClientRects;
  Range.prototype.getClientRects = function () { ranges++; return read.call(this); };
  for (let i = 0; i < 20; i++) {
    bubble.textContent = String(i);
    bubble.style.left = i + 'px';
    await wait(10);
    world.snapshot();
  }
  await wait(500);
  world.snapshot();
  if (world.stats().scans !== before.scans || ranges || farReads) problems.push('an ignored bubble caused discovery or text measurement');
  const clock = feed.querySelector('p');
  const clearAt = x => world.snapshot().floor.rest.some(([a, b]) => a <= x && x < b);
  if (!clearAt(1160)) problems.push('no free floor beside the feed');
  button.style.left = '1150px';
  if (clearAt(1160)) problems.push('floor still free under a moving button');
  clock.firstChild.data = '12.31';
  world.snapshot();
  if (farReads) problems.push('a local change measured the far end of the feed');
  await wait(550);
  world.snapshot();
  if (!ranges || ranges > 2 || world.stats().scans === before.scans) problems.push('range reads for one clock: ' + ranges);
  Range.prototype.getClientRects = read;

  const focusInside = () => shadow.dispatchEvent(new Event('focusin'));
  focusInside();
  if (focused !== 1) problems.push('missing or duplicate shadow focus listener');
  host.remove();
  world.startIds(feed);
  focusInside();
  if (focused !== 1) problems.push('a detached root still reports focus');
  const observed = batches;
  shadow.textContent = 'Two';
  await wait(20);
  if (world.stats().roots || added().some(e => e.target === shadow) || batches !== observed) problems.push('still watching a detached root');
  feed.prepend(host);
  world.startIds(feed);
  clock.textContent = '12.32';
  await Promise.resolve();                         // a discovery is pending
  const last = batches, scans = world.stats().scans;
  stop();
  focusInside();
  if (focused !== 1 || added().some(e => e.target === shadow)) problems.push('a suspended root still reports focus');
  for (let i = 0; i < 1000; i++) { clock.textContent = String(i); await Promise.resolve(); }
  await wait(550);
  if (last !== batches || [...observers].some(o => o.watching)) problems.push('observing while paused');
  world.subscribe(() => { calls++; });
  world.snapshot();
  focusInside();
  if (focused !== 2) problems.push('expected one shadow focus listener on return');
  await wait(550);
  if (world.stats().scans !== scans + 1 || !world.stats().blocks.some(b => b.el === clock && b.lines?.length)) problems.push('expected one fresh discovery on return');

  world.destroy();
  const leftListeners = added().map(e => e.type);
  const leftObservers = [...observers].filter(o => o.watching > 0).map(o => o.kind);
  const callsAtDestroy = calls;
  document.getElementById('content').append(Object.assign(document.createElement('p'), { textContent: 'Added after destroy.' }));
  window.dispatchEvent(new Event('resize'));
  scrollBy(0, 200);
  await wait(900);
  const after = world.snapshot();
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

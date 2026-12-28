// The menu and its picture have separate clocks. Count the work in both, without keeping any elements alive.
const pending = new Set(), timers = new Set(), listeners = new WeakMap();
const work = window.menuWork = { calls: 0, reads: 0, paints: 0, elements: 0, canvases: 0 };
for (const [start, end, ids] of [['requestAnimationFrame', 'cancelAnimationFrame', pending], ['setTimeout', 'clearTimeout', timers], ['setInterval', 'clearInterval', timers]]) {
  const run = window[start], stop = window[end];
  window[start] = (fn, ...args) => {
    const id = run((...values) => {
      if (start !== 'setInterval') ids.delete(id);
      work.calls++;
      window.menuCalls?.add([start, args[0], fn.name].join(' '));
      fn(...values);
    }, ...args);
    ids.add(id);
    return id;
  };
  window[end] = id => { ids.delete(id); stop(id); };
}
const create = document.createElement;
document.createElement = function (tag, ...args) {
  work.elements++;
  if (tag === 'canvas') work.canvases++;
  return create.call(this, tag, ...args);
};
for (const [proto, method, count] of [[HTMLCanvasElement.prototype, 'getContext', 'paints'], [CanvasRenderingContext2D.prototype, 'getImageData', 'reads']]) {
  const call = proto[method];
  proto[method] = function (...args) { work[count]++; return call.apply(this, args); };
}
// Listeners on the document, window and elements still in the document.
const events = EventTarget.prototype, add = events.addEventListener, remove = events.removeEventListener;
events.addEventListener = function (type, fn, options) {
  const target = this ?? window;
  add.call(target, type, fn, options);
  if (!listeners.has(target)) listeners.set(target, []);
  const list = listeners.get(target), item = { type, fn };
  list.push(item);
  if (options?.signal) add.call(options.signal, 'abort', () => { if (list.includes(item)) list.splice(list.indexOf(item), 1); }, { once: true });
};
events.removeEventListener = function (type, fn, options) {
  const target = this ?? window;
  remove.call(target, type, fn, options);
  const list = listeners.get(target), i = list?.findIndex(item => item.type === type && item.fn === fn);
  if (i >= 0) list.splice(i, 1);
};
window.menuLeft = () => ({
  canvases: document.querySelectorAll('canvas:not(#cast)').length,
  listeners: [window, document, ...document.querySelectorAll('*')].reduce((n, node) => n + (listeners.get(node)?.length ?? 0), 0),
  timers: timers.size, frames: pending.size,
});

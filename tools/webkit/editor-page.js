// The page of tools/check-editor.mjs. What the page has running is counted from the start, to see that a closed editor
// leaves nothing. (The page allows no styles or scripts in its markup, as in the app.)
const running = window.running = { timers: new Set(), listeners: 0, sizes: 0, workers: new Set(), begun: 0, heard: [] };
for (const [start, stop] of [['setInterval', 'clearInterval'], ['setTimeout', 'clearTimeout']]) {
  const [begin, end] = [window[start].bind(window), window[stop].bind(window)];
  window[start] = (does, ms, ...more) => { const id = begin((...args) => { if (start === 'setTimeout') running.timers.delete(id); does(...args); }, ms, ...more); running.timers.add(id); return id; };
  window[stop] = id => { running.timers.delete(id); end(id); };
}
for (const target of [window, document, MediaQueryList.prototype]) {
  const { addEventListener: add, removeEventListener: remove } = target;
  target.addEventListener = function (...args) { running.listeners++; add.apply(this ?? window, args); };
  target.removeEventListener = function (...args) { running.listeners--; remove.apply(this ?? window, args); };
}
window.ResizeObserver = class extends ResizeObserver { constructor(does) { super(does); running.sizes++; } disconnect() { running.sizes--; super.disconnect(); } };
// Every worker too, with how long each thing it said held the page (ms).
window.Worker = class extends Worker {
  constructor(...how) { super(...how); running.workers.add(this); running.begun++; }
  set onmessage(does) { super.onmessage = does && (event => { const from = performance.now(); does(event); running.heard.push(performance.now() - from); }); }
  get onmessage() { return super.onmessage; }
  terminate() { running.workers.delete(this); super.terminate(); }
};

const place = document.getElementById('place');
document.body.style.margin = '0';
const { createEditor } = await import('/maker/editor/editor.js'), { checkDesign } = await import('/maker/stage-check.js'), { applyTheme, THEME_CSS } = await import('/ui/theme.js'), { addStyles } = await import('/ui/styles.js');
addStyles(document.body, THEME_CSS);
applyTheme(place, { theme: 'light', colors: 'blue', density: 'comfortable' });
Object.assign(window, { createEditor, checkDesign, applyTheme, ready: true });
// In Chrome the page runs the checks itself and hands back what they give.
if (new URLSearchParams(location.search).has('run')) {
  const { default: all } = await import('./editor.js');
  await fetch('/result', { method: 'POST', body: await all().catch(e => JSON.stringify([{ what: `the script: ${e.stack || e.message}`, ok: false }])) });
}

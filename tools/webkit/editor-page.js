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
  // (Added twice is there once, and one that isn't there can be removed: the browser takes both.)
  const there = [], at = (on, [type, does, how]) => there.findIndex(one => one[0] === on && one[1] === type && one[2] === does && one[3] === !!(how?.capture ?? how));
  target.addEventListener = function (...args) { const on = this ?? window; if (at(on, args) < 0) { there.push([on, args[0], args[1], !!(args[2]?.capture ?? args[2])]); running.listeners++; } add.apply(on, args); };
  target.removeEventListener = function (...args) { const on = this ?? window, i = at(on, args); if (i >= 0) { there.splice(i, 1); running.listeners--; } remove.apply(on, args); };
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
const { createEditor } = await import('/maker/editor/editor.js'), { createSkinEditor } = await import('/maker/editor/skin-editor.js'), { createHatEditor } = await import('/maker/editor/hat-editor.js'), { createPlayEditor } = await import('/maker/editor/play-editor.js'), { checkDesign } = await import('/maker/stage-check.js'), { wear, LOOK_CSS } = await import('/ui/menu/css/look.js'), { default: PICTURE_CSS } = await import('/ui/menu/css/picture.js'), { addStyles } = await import('/ui/styles.js');
addStyles(document.body, LOOK_CSS + PICTURE_CSS);                // (as in the menu, which has the picture's rules, too)
wear(place, { theme: 'light', color: 'sky', density: 'comfortable' });
Object.assign(window, { createEditor, createSkinEditor, createHatEditor, createPlayEditor, checkDesign, wear, ready: true });
// In Chrome the page runs the checks itself and hands back what they give.
if (new URLSearchParams(location.search).has('run')) {
  await fetch('/result', { method: 'POST', body: await import('./editor.js').then(({ default: all }) => all()).catch(e => JSON.stringify([{ what: `the script: ${e.stack || e.message}`, ok: false }])) });
}

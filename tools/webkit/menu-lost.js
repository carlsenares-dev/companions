// Runs inside the preview (tools/check-menu.mjs): the process that draws canvases ends while the menu is open (ui/lost.js). In
// WebKit it really does: page.swift ends it, and every canvas is empty. Chrome only gets the same to see: its canvases are
// emptied, and the pixel that is looked at is empty once.
// Returns a JSON list of { what, saw, ok }.
const results = [];
const check = (what, saw, ok) => results.push({ what, saw: typeof saw === 'string' ? saw : JSON.stringify(saw), ok: Boolean(ok) });
const pause = ms => new Promise(done => setTimeout(done, ms));
async function until(done, what, most = 25000) {
  for (const end = performance.now() + most; performance.now() < end; await pause(50)) if (done()) return;
  throw new Error(`never: ${what}`);
}
const style = document.createElement('style');
style.textContent = '#settings { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; max-height: none !important; z-index: 9999; margin: 0 !important; }';
document.head.append(style);
const menu = document.querySelector('.companion-settings'), one = selector => menu.querySelector(selector), on = key => one(`[data-focus="${CSS.escape(key)}"]`);
async function click(key) { await until(() => on(key), key); on(key).click(); await pause(60); }

// ---------- what is seen ----------
// The pictures in sight: { size, data }, or null for an empty one.
const { getImageData } = CanvasRenderingContext2D.prototype;
function look(canvas) {
  const copy = document.createElement('canvas'), ctx = copy.getContext('2d');
  copy.width = canvas.width; copy.height = canvas.height;
  ctx.drawImage(canvas, 0, 0);
  const { data } = getImageData.call(ctx, 0, 0, copy.width, copy.height);
  return data.some(v => v > 0) ? { size: `${copy.width}x${copy.height}`, data } : null;
}
// How much of a picture is another one, in %. (Edges drawn a second time can be a hair different: WebKit.)
function apart(a, b) {
  if (!a || !b || a.size !== b.size) return 100;
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) if ([0, 1, 2, 3].some(k => Math.abs(a.data[i + k] - b.data[i + k]) > 40)) n++;
  return 400 * n / a.data.length;
}
const same = (a, b) => apart(a, b) < 3;                      // (a candle flickers)
const inSight = el => { const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2; return b.width > 0 && x > 0 && y > 0 && x < innerWidth && y < innerHeight && el.checkVisibility() && el.closest('button, .portrait, .brand, .ed-paper')?.contains(document.elementFromPoint(x, y)); };
const pictures = () => [...menu.querySelectorAll('canvas')].filter(inSight).map(look);
const all = () => { const seen = pictures(); return seen.length > 0 && seen.every(Boolean); };

// ---------- the process that draws is gone ----------
let isGone = false;
CanvasRenderingContext2D.prototype.getImageData = function (...area) {
  const image = getImageData.apply(this, area);
  if (isGone && this.canvas.width === 1 && this.canvas.height === 1) { isGone = false; image.data.fill(0); }
  return image;
};
async function lose() {
  await pause(2100);                                          // (it's looked for every two seconds at most)
  const real = window.webkit?.messageHandlers.drawing;
  if (real) { await real.postMessage('end'); await pause(300); return; }
  for (const canvas of menu.querySelectorAll('canvas')) { const ctx = canvas.getContext('2d'); ctx.save(); ctx.resetTransform(); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore(); }
  isGone = true;
}
const comesBack = () => dispatchEvent(new Event('focus'));

try {
  window.__companion.runtime.setOptions({ companions: ['bit'] });
  await click('roster:gingerbread');
  await until(all, 'the pictures of the menu');
  const before = pictures(), entry = on('roster:gingerbread').querySelector('canvas');
  await lose();
  const empty = pictures();
  check('it ends, and every picture in the menu is empty', `${empty.filter(one => !one).length} of ${empty.length}`, before.length > 10 && empty.length === before.length && !empty.some(Boolean));
  comesBack();
  await until(all, 'the pictures are there again');
  const after = pictures();
  check('somebody comes back: the menu has all of them again, the same ones', `${after.filter((one, i) => same(one, before[i])).length} of ${before.length}, at most ${Math.max(...after.map((one, i) => apart(one, before[i]))).toFixed(2)} % of one is different`, after.length === before.length && after.every((one, i) => same(one, before[i])));
  check('its list still has the entries it had', String(entry.isConnected), entry.isConnected && !!look(entry));
  const list = one('.list');
  list.scrollTop = list.scrollHeight;
  await pause(100);
  await until(all, 'the pictures at the end of the list');
  check('so have those that come into view later', `${pictures().length} pictures`, all());

  // The drawing somebody works on.
  await click('makeentry'); await click('made:color'); await click('start:noLegs'); await click('start:empty');
  await until(() => one('.ed-paper canvas'), 'the grid');
  const paper = one('.ed-paper'), square = parseFloat(paper.style.getPropertyValue('--sq')), box = paper.getBoundingClientRect();
  const send = (type, c, r) => paper.dispatchEvent(new PointerEvent(type, { clientX: box.left + (c + .5) * square, clientY: box.top + (r + .5) * square, pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, bubbles: true, cancelable: true }));
  send('pointerdown', 5, 5); send('pointermove', 8, 8); send('pointerup', 8, 8);
  await until(() => one('.ed-state')?.textContent.includes('Draft kept'), 'the stroke is kept');
  const drawing = look(one('.ed-squares'));
  await lose();
  const gone = look(one('.ed-squares'));
  comesBack();
  await until(() => same(look(one('.ed-squares')), drawing), 'the drawing is there again', 10000).catch(() => {});
  check('and what somebody is drawing is on its grid again', `${drawing?.size}, then ${gone ? 'still there' : 'empty'}, then ${apart(look(one('.ed-squares')), drawing).toFixed(2)} % different`, drawing && !gone && same(look(one('.ed-squares')), drawing));
} catch (error) { check('the check goes on to its end', `${error?.stack ?? error}`, false); }
return JSON.stringify(results);

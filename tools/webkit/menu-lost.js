// Runs inside the preview (tools/check-menu.mjs): the process that draws canvases ends while the menu is open (engine/lost.js,
// ui/lost.js). In WebKit it really does: page.swift ends it, and every canvas is empty. In Chrome the menu's canvases are only
// emptied, and everybody is told, as they are when Chrome says so itself (tools/lost.test.mjs has that). So it is in a WebKit
// where page.swift makes all canvases in memory: the end of that process takes nothing from those.
// Returns a JSON list of { what, saw, ok }.
const { openColoring } = await import('/maker/coloring.js');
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
const menu = document.querySelector('.companions-menu'), one = selector => menu.querySelector(selector), on = key => one(`[data-focus="${CSS.escape(key)}"]`);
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
const same = (a, b) => apart(a, b) < 2;
const inSight = el => { const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2; return b.width > 0 && x > 0 && y > 0 && x < innerWidth && y < innerHeight && el.checkVisibility() && el.closest('button, .draft, .ed-paper')?.contains(document.elementFromPoint(x, y)); };
const pictures = () => [...menu.querySelectorAll('canvas')].filter(inSight).map(look);
const all = () => { const seen = pictures(); return seen.length > 0 && seen.every(Boolean); };

// ---------- the process that draws is gone ----------
const real = window.canvasesInMemory ? null : window.webkit?.messageHandlers.drawing, engine = await import('/engine/lost.js');
// (Whether it's really gone is told by a canvas that nobody draws again: the menu can be quicker than this looks.)
async function lose() {
  await pause(2100);                                          // (it's looked for every two seconds at most)
  if (real) {
    const own = document.createElement('canvas');
    own.getContext('2d').fillRect(0, 0, own.width, own.height);
    const there = look(own);
    await real.postMessage('end'); await pause(300);
    return Boolean(there) && !look(own);
  }
  for (const canvas of menu.querySelectorAll('canvas')) { const ctx = canvas.getContext('2d'); ctx.save(); ctx.resetTransform(); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore(); }
  return true;
}
const comesBack = () => { if (real) dispatchEvent(new Event('focus')); else engine.look(true); };

try {
  window.__companion.runtime.setOptions({ companions: [...new Set(['bit', 'gingerbread', ...Object.keys(window.__companion.runtime.inspect.all).slice(0, 32)])] });
  window.__companion.runtime.setCompanion('bit', { activity: 'still' });   // (on its own it tries on other colors now and then: another picture)
  // Bit's page, with two skins of one's own in it: a tile, and the line of one that isn't finished. (All of it at once: WebKit
  // ends the page itself when that process ends a third time soon after.)
  const { skins, panel } = window.__companion, used = await skins.open('bit'), begun = await skins.open('bit'), unfinished = `skin:continue:bit:${begun.id}`;
  const red = ({ id, editor }, name) => { const work = openColoring(editor.design, { id, name }); work.choose(['B'], '#e5484d'); return work.result(); };
  await skins.use('bit', used.id, { skin: red(used, 'Sunset'), name: 'Sunset' });
  await skins.keep('bit', begun.id, red(begun, 'Half done'), 'Half done');
  panel.choose('bit');
  await until(() => on(unfinished), 'the line of the unfinished one');
  await until(all, 'the page');
  // (All of it of one moment, or a candle flickers and a rainbow has moved on.)
  window.__companion.runtime.pause();
  engine.look(true);
  await pause(500);
  await until(all, 'the pictures of that moment');
  const its = () => [on(`own:${used.id}`), on(unfinished).closest('.draft')].map(el => look(el.querySelector('canvas')));
  on(unfinished).scrollIntoView({ block: 'center' });
  on('roster:gingerbread').scrollIntoView({ block: 'center' });   // (Qubit, close to Bit in the list, shimmers)
  await until(() => all() && its().every(Boolean), 'the pictures of the menu');
  // With ?timer the big picture is the menu's own canvas. The live frame has its check in scene.js.
  const large = () => look(one('.little[data-still] .little-still')), portrait = large();
  const before = pictures(), worn = its(), entry = on('roster:gingerbread').querySelector('canvas');
  await lose();
  const empty = pictures(), none = its(), gone = !large();
  check('it ends, and every picture in the menu is empty', `${empty.filter(one => !one).length} of ${empty.length}`, before.length > 10 && empty.length === before.length && !empty.some(Boolean));
  comesBack();
  await until(all, 'the pictures are there again');
  const after = pictures();
  check('the large picture comes back as it was', apart(large(), portrait), gone && same(large(), portrait));
  check('somebody comes back: the menu has all of them again, the same ones', `${after.filter((one, i) => same(one, before[i])).length} of ${before.length}, at most ${Math.max(...after.map((one, i) => apart(one, before[i]))).toFixed(2)} % of one is different`, after.length === before.length && after.every((one, i) => same(one, before[i])));
  check('its list still has the entries it had', String(entry.isConnected), entry.isConnected && !!look(entry));
  await until(() => its().every(Boolean), 'the pictures of the skins again', 10000).catch(() => {});
  check('it has one’s own skins again, too', `${none.filter(one => !one).length} of 2 empty, then at most ${Math.max(...its().map((one, i) => apart(one, worn[i]))).toFixed(2)} % of one is different`, !none.some(Boolean) && its().every((one, i) => same(one, worn[i])));
  one('.body').scrollTop = 0;
  const list = one('.them');
  list.scrollTop = list.scrollHeight;
  await pause(100);
  await until(all, 'the pictures at the end of the list');
  check('so have those that come into view later', `${pictures().length} pictures`, all());

  // The drawing somebody works on.
  await click('makeentry'); await click('make:companion'); await click('made:color'); await click('start:empty'); await click('kind:noLegs');
  await until(() => one('.ed-paper canvas'), 'the grid');
  const paper = one('.ed-paper'), square = parseFloat(paper.style.getPropertyValue('--sq')), box = paper.getBoundingClientRect();
  const send = (type, c, r) => paper.dispatchEvent(new PointerEvent(type, { clientX: box.left + (c + .5) * square, clientY: box.top + (r + .5) * square, pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, bubbles: true, cancelable: true }));
  send('pointerdown', 5, 5); send('pointermove', 8, 8); send('pointerup', 8, 8);
  await until(() => one('.ed-state')?.textContent.includes('Draft kept'), 'the stroke is kept');
  const drawing = look(one('.ed-squares')), lost = await lose(), then = look(one('.ed-squares'));
  comesBack();
  await until(() => same(look(one('.ed-squares')), drawing), 'the drawing is there again', 10000).catch(() => {});
  check('and what somebody is drawing is on its grid again', `${drawing?.size}, then ${!lost ? 'not lost' : then ? 'lost and there again' : 'empty'}, then ${apart(look(one('.ed-squares')), drawing).toFixed(2)} % different`, drawing && lost && same(look(one('.ed-squares')), drawing));
} catch (error) { check('the check goes on to its end', `${error?.stack ?? error}`, false); }
return JSON.stringify(results);

// Companions on a desk with two windows, with the real runtime on a clock that only moves when it's told to: what
// film.mjs makes its films and strips of pictures from. ?ids=ares,artemis&on=browser:0.2,browser:0.7&seed=3
import { createRuntime } from '/runtime/index.js';
import { loadDesigns } from '/engine/designs.js';
import { loadAbilities } from '/engine/abilities.js';
import { testDesign } from '/tools/skin/test-design.mjs';
import { createPreviewWorld } from '/preview/world.js';
import { randomFrom, seedOf } from '/preview/gallery/random.js';
import { duelOn } from '/engine/duel.js';
import { attackOnce, clashOnce, togetherOnce, ultraOnce } from '/engine/fights.js';
import { togetherOf } from '/engine/fight-help.js';
import { arrive } from '/engine/travel.js';
import { spanOf } from '/engine/companion.js';

const q = new URLSearchParams(location.search), duelists = q.get('ids').split(','), friend = q.get('with');
const ids = friend ? [...duelists, friend] : duelists, spots = q.get('on').split(',').map(s => s.split(':'));
Math.random = randomFrom(seedOf(`${duelists}:${q.get('seed')}`));
const isSkin = id => id.startsWith('skin-'), skins = Object.fromEntries(ids.filter(isSkin).map(id => [id, testDesign(id.slice(5))]));
await loadAbilities(skins);
const designs = { ...await loadDesigns(ids.filter(id => !isSkin(id))), ...skins };
if (friend) {
  const [a, b] = duelists, move = togetherOf({ design: designs[a] }, { design: designs[friend] });
  if (!move) throw new Error(`${a} and ${friend} have no paired attack`);
  const [[surface, first], [foeSurface, second]] = spots;
  if (surface !== foeSurface || (spots[2] && spots[2][0] !== surface)) throw new Error('Place all three on the same surface with --on');
  if (!spots[2]) {
    const onRight = (Number(second) > Number(first)) === (move.stand === 'across');
    const outside = onRight ? Math.max(first, second) : Math.min(first, second);
    spots.push([surface, (outside + Number(onRight)) / 2]);
  }
}
const W = 1920, H = 1080, canvas = document.getElementById('stage');
let at = 100000, date = Date.UTC(2026, 5, 22, 10), serial = 0, frames = new Map(), began = null;
Date.now = () => date;
const failed = [];
// (&front=1: no window hides anything of them.)
const desktop = createPreviewWorld(document.getElementById('scene'));
const world = q.get('front') ? { ...desktop, snapshot: (...all) => ({ ...desktop.snapshot(...all), layered: false }) } : desktop;
const runtime = await createRuntime({ canvas, designs, world,
  input: { subscribe: () => () => {} }, storage: { get: () => null, set() {} },
  clock: { now: () => at, requestFrame: fn => { frames.set(++serial, fn); return serial; }, cancelFrame: id => frames.delete(id) },
  options: { companions: ids, size: 3, pixelScale: 2, alive: false, gatherings: 'never', language: 'en',
    initialSpots: Object.fromEntries(ids.map((id, i) => [id, { surfaceId: spots[i][0] === 'floor' ? 'floor' : `${spots[i][0]}:top`, at: Number(spots[i][1]), rest: 'stand' }])) } });
runtime.on('change', c => { if (c.type === 'failed') failed.push(`${c.id}: ${c.text}`); });
runtime.start();
const settle = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
async function frame() {
  at += 1000 / 60; date += 1000 / 60;
  const due = frames; frames = new Map();
  for (const fn of due.values()) fn(at);
  await settle();
}
const { all } = runtime.inspect, pair = duelists.map(id => all[id]), cast = ids.map(id => all[id]);
const now = () => at - (began ?? at), done = () => began !== null && now() > 1500 && cast.every(me => me.idle);
// (&ultra=1: only the big attack of the first one, on the other. &clash=1: two gods' big attacks, which crash into each other.)
let paired = null;
const begin = () => {
  began = at;
  const commands = runtime.commands;
  if (friend) commands.runGroup(cast, async ([g, foe, gF]) => {
    paired = !!await togetherOnce(g, gF, foe);
    if (!paired) failed.push('There is no room for the paired attack at these positions');
  });
  else if (q.get('clash')) commands.runPair(...pair, (gA, gB) => clashOnce(gA, gB));
  else if (q.get('ultra')) commands.runPair(...pair, (gA, gB) => ultraOnce(gA, gB, q.get('ultra') === '1' ? {} : { ultra: q.get('ultra') }));
  else commands.startDuel(...pair);
};
const BEFORE = 36;                                                   // pictures of them standing there before it begins

function bounds() {
  const xs = cast.map(me => me.x), ys = cast.map(me => me.y - (friend ? me.jump : 0));
  const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
  return { x: (l + r) / 2, y: (t + b) / 2, wide: r - l, high: b - t };
}

// (One frame, so that they are drawn.)
await frame();
// The desk behind them, as one picture (film.mjs takes it while they're hidden).
let behind = null;
const hide = on => { canvas.style.visibility = on ? 'hidden' : 'visible'; };
async function desk(data) { behind = new Image(); behind.src = data; await behind.decode(); }
const sheet = document.createElement('canvas'), to = sheet.getContext('2d');
const shoot = (x, y, w, h, X, Y, W1, H1) => { to.imageSmoothingEnabled = true; to.imageSmoothingQuality = 'high'; for (const from of [behind, canvas]) to.drawImage(from, x, y, w, h, X, Y, W1, H1); };

// The next page of a strip: a picture every `every` ms, cols x rows of them, w x h each, around the two. Null when it's over.
let left = 2;
async function page({ every, cols, rows, w, h, until = 60000, from = 0 }) {
  if (began === null) { for (let k = 0; k < BEFORE; k++) await frame(); begin(); }
  while (now() < from) await frame();
  if (left <= 0 || now() > until) return null;
  sheet.width = cols * (w + 4); sheet.height = rows * (h + 4);
  to.fillStyle = '#000'; to.fillRect(0, 0, sheet.width, sheet.height);
  for (let k = 0; k < cols * rows && left > 0 && now() <= until; k++) {
    const X = (k % cols) * (w + 4), Y = Math.floor(k / cols) * (h + 4), group = bounds();
    const cw = Math.min(W, Math.max(660, group.wide + 260, (group.high + 260) * w / h)), ch = cw * h / w;
    const x = Math.min(W - cw, Math.max(0, group.x - cw / 2)), y = Math.min(H - ch, Math.max(0, group.y - ch * 0.62));
    shoot(x, y, cw, ch, X, Y, w, h);
    const D = duelOn(), says = D ? pair.map(me => { const f = D.f.get(me); return `${f.hp}${f.doing ? ' ' + f.doing : ''}`; }).join(' | ') : '';
    to.fillStyle = 'rgba(0,0,0,.65)'; to.fillRect(X, Y, w, 15);
    to.fillStyle = '#fff'; to.font = '12px sans-serif'; to.fillText(`${(now() / 1000).toFixed(1)}  ${says}`, X + 4, Y + 12);
    if (done()) left--;
    const next = now() + every;
    while (now() < next - 1) await frame();
  }
  return sheet.toDataURL('image/jpeg', 0.82);
}

// One move after another by itself, a row of pictures for each, close up: the first one's, on the other, which takes it (fate
// 'hit') or gets out of its way ('out').
async function moves({ list, fate = 'hit', gap = 20, every = 100, cols = 10, w = 190, h = 136, cut = 460 }) {
  const [A, B] = pair, S = 6, ledge = A.anchor.ledge, wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
  sheet.width = cols * (w + 3); sheet.height = list.length * (h + 3);
  to.fillStyle = '#000'; to.fillRect(0, 0, sheet.width, sheet.height);
  for (const [row, move] of list.entries()) {
    const g = ledge.geom(), x = (g.x1 + g.x2) / 2, off = (wide(A) + wide(B) + gap * S) / 2;
    arrive(A, { ledge, dx: x - off - g.x1, rest: 'stand' }); arrive(B, { ledge, dx: x + off - g.x1, rest: 'stand' });
    for (let k = 0; k < 20; k++) await frame();
    let over = false;
    const t0 = at;
    runtime.commands.runPair(A, B, async (gA, gB) => { try { await attackOnce(gA, gB, { move, fate, after: 900 }); } finally { over = true; } });
    for (let k = 0, X = 0; k < cols; k++, X += w + 3) {
      while (at < t0 + 40 + k * every) await frame();
      const Y = row * (h + 3), ch = cut * h / w;
      shoot(Math.min(W - cut, Math.max(0, (A.x + B.x) / 2 - cut / 2)), Math.max(0, g.y - ch * 0.84), cut, ch, X, Y, w, h);
      to.fillStyle = '#fff'; to.font = '11px sans-serif'; to.fillText(k ? `${Math.round(at - t0)}` : `${move} ${fate}`, X + 3, Y + 11);
    }
    for (let k = 0; !over && k < 600; k++) await frame();
    for (let k = 0; k < 10; k++) await frame();
  }
  return sheet.toDataURL('image/jpeg', 0.86);
}

// The part of the desk a film shows that stays with the two: at least `least` wide, wider while they're far apart, and it
// follows them slowly.
const FILM_W = 1900, FILM_H = 800;
let view = null;
function follow(least) {
  const group = bounds(), shape = FILM_W / FILM_H, near = (a, b) => (view ? a + (b - a) * 0.035 : b);
  const w = near(view?.w, Math.min(W, Math.max(least, group.wide + 560, (group.high + 330) * shape)));
  view = { w, x: near(view?.x, group.x), y: near(view?.y, group.y) };
  const h = w / shape;
  return [Math.min(W - w, Math.max(0, view.x - w / 2)), Math.min(H - h, Math.max(0, view.y - h * 0.62)), w, h];
}

// The whole of it as a film, 60 pictures a second: the bytes of an H.264 stream. close: only the part around the two (follow).
async function film({ bitrate = 9e6, after = 48, close = 0 } = {}) {
  const parts = [];
  let wrong = null, n = 0, over = null;
  const coder = new VideoEncoder({ output: c => { const b = new Uint8Array(c.byteLength); c.copyTo(b); parts.push(b); }, error: e => { wrong = e; } });
  const [w, h] = close ? [FILM_W, FILM_H] : [W, H], config = { width: w, height: h, bitrate, framerate: 60, latencyMode: 'quality', avc: { format: 'annexb' } };
  const codec = (await Promise.all(['avc1.64002a', 'avc1.4d002a', 'avc1.42002a'].map(async codec => ((await VideoEncoder.isConfigSupported({ ...config, codec })).supported ? codec : null)))).find(Boolean);
  if (!codec) throw new Error('This browser writes no H.264');
  coder.configure({ ...config, codec });
  sheet.width = w; sheet.height = h;
  for (let end = Infinity; n < end && n < 60 * 60; n++) {
    if (n === BEFORE) begin();
    await frame();
    shoot(...(close ? follow(close) : [0, 0, W, H]), 0, 0, w, h);
    const picture = new VideoFrame(sheet, { timestamp: Math.round(n * 1e6 / 60), duration: Math.round(1e6 / 60) });
    coder.encode(picture, { keyFrame: n % 120 === 0 }); picture.close();
    while (coder.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 2));
    if (wrong) throw wrong;
    if (over === null && done()) { over = now(); end = n + after; }
  }
  await coder.flush();
  const url = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob(parts)); });
  return { data: url.slice(url.indexOf(',') + 1), over, pictures: n, codec };
}
window.desk = { hide, desk, page, moves, film, failed, tell: () => ({ ms: Math.round(now()), over: done(), failed, ...(friend && { paired }) }) };
window.ready = true;

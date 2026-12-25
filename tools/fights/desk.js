// Two companions on a desk with two windows, with the real runtime on a clock that only moves when it's told to: what
// film.mjs makes its films and strips of pictures from. ?ids=ares,artemis&on=browser:0.2,browser:0.7&seed=3
import { createRuntime } from '/runtime/index.js';
import { loadDesigns } from '/engine/designs.js';
import { createPreviewWorld } from '/preview/world.js';
import { randomFrom, seedOf } from '/preview/gallery/random.js';
import { duelOn } from '/engine/duel.js';

const q = new URLSearchParams(location.search), ids = q.get('ids').split(','), spots = q.get('on').split(',').map(s => s.split(':'));
Math.random = randomFrom(seedOf(`${ids}:${q.get('seed')}`));
const W = 1920, H = 1080, canvas = document.getElementById('stage');
let at = 100000, date = Date.UTC(2026, 5, 22, 10), serial = 0, frames = new Map(), began = null;
Date.now = () => date;
const failed = [];
const runtime = await createRuntime({ canvas, designs: await loadDesigns(ids), world: createPreviewWorld(document.getElementById('scene')),
  input: { subscribe: () => () => {} }, storage: { get: () => null, set() {} },
  clock: { now: () => at, requestFrame: fn => { frames.set(++serial, fn); return serial; }, cancelFrame: id => frames.delete(id) },
  options: { companions: ids, size: 3, pixelScale: 2, alive: false, gatherings: 'never', language: 'en',
    initialSpots: Object.fromEntries(ids.map((id, i) => [id, { surfaceId: `${spots[i][0]}:top`, at: Number(spots[i][1]), rest: 'stand' }])) } });
runtime.on('change', c => { if (c.type === 'failed') failed.push(`${c.id}: ${c.text}`); });
runtime.start();
const settle = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
async function frame() {
  at += 1000 / 60; date += 1000 / 60;
  const due = frames; frames = new Map();
  for (const fn of due.values()) fn(at);
  await settle();
}
const { all } = runtime.inspect, pair = ids.map(id => all[id]);
const now = () => at - (began ?? at), done = () => began !== null && now() > 1500 && pair.every(me => me.idle);
const begin = () => { began = at; runtime.commands.startDuel(...pair); };
const BEFORE = 36;                                                   // pictures of the two just standing there, before it begins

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
    const X = (k % cols) * (w + 4), Y = Math.floor(k / cols) * (h + 4), [A, B] = pair;
    const cw = Math.min(W, Math.max(660, Math.abs(A.x - B.x) + 260)), ch = cw * h / w;
    const x = Math.min(W - cw, Math.max(0, (A.x + B.x) / 2 - cw / 2)), y = Math.min(H - ch, Math.max(0, (A.y + B.y) / 2 - ch * 0.62));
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

// The whole of it as a film, 60 pictures a second: the bytes of an H.264 stream.
async function film({ bitrate = 9e6, after = 48 } = {}) {
  const parts = [];
  let wrong = null, n = 0, over = null;
  const coder = new VideoEncoder({ output: c => { const b = new Uint8Array(c.byteLength); c.copyTo(b); parts.push(b); }, error: e => { wrong = e; } });
  const config = { width: W, height: H, bitrate, framerate: 60, latencyMode: 'quality', avc: { format: 'annexb' } };
  const codec = (await Promise.all(['avc1.64002a', 'avc1.4d002a', 'avc1.42002a'].map(async codec => ((await VideoEncoder.isConfigSupported({ ...config, codec })).supported ? codec : null)))).find(Boolean);
  if (!codec) throw new Error('This browser writes no H.264');
  coder.configure({ ...config, codec });
  sheet.width = W; sheet.height = H;
  for (let end = Infinity; n < end && n < 60 * 60; n++) {
    if (n === BEFORE) begin();
    await frame();
    shoot(0, 0, W, H, 0, 0, W, H);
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
window.desk = { hide, desk, page, film, failed, tell: () => ({ ms: Math.round(now()), over: done(), failed }) };
window.ready = true;

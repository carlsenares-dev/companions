// A tiny test host for the page-world fixtures (not the embed): a fixed transparent canvas with the
// runtime on it, and below it a second canvas with the world's snapshot drawn on it (?debug):
// surfaces as lines (orange edges, blue text, pink search-bar insides, green floor) with a thin tick
// for the room above each, occluders as boxes (red for fixed and sticky bars). Styles are set through CSSOM only, as on a strict-CSP page.
//
//   ?companions=clawd,chrome   who is on the page      ?size=4      their size
//   ?debug                     draw the snapshot       ?noruntime   only the world (timing checks)
//   ?repeat=4                  the article four more times
//   ?still                     they stay where they are put (alive: false)
//   ?ride                      they wait on a spot that scrolls out (the embed's scroll: 'ride')
import { createPageWorld } from '../../page-world.js';
import { createRuntime } from '../../../runtime/index.js';
import { createBrowserInput } from '../../../runtime/input.js';
import { loadDesigns } from '../../../engine/designs.js';
import { baseOf } from '../../../engine/travel.js';

const params = new URLSearchParams(location.search);
const phone = matchMedia('(max-width: 600px)').matches;
// ?repeat=4 makes a long page: the article's content four more times (for timing).
const article = document.querySelector('article');
for (let i = 0; article && i < Number(params.get('repeat') || 0); i++) {
  for (const node of [...article.children]) {
    const copy = node.cloneNode(true);
    copy.removeAttribute('id');
    for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
    article.append(copy);
  }
}
const state = { ready: false, world: null, runtime: null, frames: 0 };
window.__world = state;

const layer = (z) => {
  const c = document.createElement('canvas');
  for (const [k, v] of [['position', 'fixed'], ['left', '0'], ['top', '0'], ['pointer-events', 'none'], ['z-index', String(z)]]) c.style.setProperty(k, v);
  return c;
};
const overlay = document.createElement('div');
overlay.id = 'companions-test-overlay';
const debug = layer(2147483646), canvas = layer(2147483647);
overlay.append(debug, canvas);
document.body.append(overlay);

const ride = params.has('ride');
const riders = () => (state.runtime?.inspect.cast ?? []).flatMap(me => [me.anchor, me.dest].filter(Boolean).flatMap(spot => [spot.ledge.id, baseOf(spot).id]));
const world = createPageWorld({ root: document, exclude: [overlay], riders: ride ? riders : null });
state.world = world;

if (!params.has('noruntime')) {
  const ids = (params.get('companions') || (phone ? 'clawd,chrome' : 'clawd,chrome,terminal,clippy,duck')).split(',').filter(Boolean);
  const data = new Map();
  const runtime = await createRuntime({
    canvas, world, designs: await loadDesigns(ids),
    input: createBrowserInput({ target: document.documentElement, toPoint: e => ({ x: e.clientX, y: e.clientY }) }),
    storage: { get: k => data.get(k), set: (k, v) => data.set(k, v) },
    // As the embed does: they start on the page's own spots.
    options: { companions: ids, size: Number(params.get('size') || (phone ? 3 : 4)), activity: params.get('activity') || 'normal', startOn: 'surfaces',
      alive: !params.has('still'), ride },
  });
  runtime.start();
  state.runtime = runtime;
}

const COLORS = { edge: '#ff8a00', text: '#1e90ff', pill: '#ff2bd6' };
function draw() {
  state.frames++;
  if (params.has('debug')) {
    const snap = world.snapshot(), { width, height, dpr = 1 } = snap.viewport;
    if (debug.width !== Math.round(width * dpr) || debug.height !== Math.round(height * dpr)) {
      debug.width = Math.round(width * dpr); debug.height = Math.round(height * dpr);
      debug.style.setProperty('width', width + 'px'); debug.style.setProperty('height', height + 'px');
    }
    const ctx = debug.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    for (const o of snap.occluders) {
      if (o.r - o.l < 1) continue;
      ctx.strokeStyle = o.z >= 5e5 ? 'rgba(230,30,30,0.9)' : 'rgba(200,60,90,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(o.l + 0.5, o.t + 0.5, o.r - o.l - 1, o.b - o.t - 1);
    }
    for (const s of snap.surfaces) {
      ctx.strokeStyle = COLORS[s.kind] || '#000';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y); ctx.lineTo(s.x2, s.y); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillRect(s.x1 - 1, s.y - 4, 2, 5); ctx.fillRect(s.x2 - 1, s.y - 4, 2, 5);
      if (s.room) { ctx.globalAlpha = 0.45; ctx.fillRect((s.x1 + s.x2) / 2, s.y - s.room, 1, s.room); ctx.globalAlpha = 1; }   // the room above it
    }
    if (snap.floor) {
      ctx.strokeStyle = '#18b45b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(snap.floor.x1, snap.floor.y); ctx.lineTo(snap.floor.x2, snap.floor.y); ctx.stroke();
    }
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
state.ready = true;

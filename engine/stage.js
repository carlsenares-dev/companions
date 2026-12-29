// Things companions put into the world: furniture, wormholes, a grappling hook, a thrown file.
// They are only drawn, never part of the apps underneath. Each has an `owner`.

import { env } from './core.js';
import { blit } from './pixels.js';
import { chairPixels, castlePixels, bedBackPixels, blanketPixels, FILE } from './props.js';
import { home, castleLeft, castleScale, floorY } from './world.js';
import { placesHeld } from './edges.js';
import { cut, thingBehind } from './cover.js';

export const props = new Set();
placesHeld.push(() => props);
// The one being drawn just now, null outside of it: when a drawing throws, the runtime takes away
// that one and its owner.
export let drawing = null;
const CHAIR = chairPixels(), CASTLE = !import.meta.companionsEmbed && castlePixels(), BED = bedBackPixels();

// A companion's things go when its action is interrupted.
export function clearProps(owner) { for (const p of props) if (p.owner === owner) props.delete(p); }

// In the order they came, but those with a lower `layer` first (0 without one): sky windows hang behind
// everything else, even a chair that was there before them (skywindows.js).
const byLayer = (a, b) => (a.layer ?? 0) - (b.layer ?? 0);

function drawProp(prop, draw) {
  cut(thingBehind(prop), () => {
    if (!prop.aboveFloor) return draw();
    const { ctx, W } = env;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, floorY()); ctx.clip();
    try { draw(); } finally { ctx.restore(); }
  });
}

// `between(now)`, if there is one, draws once: over the castle and the things with a negative layer, under all others.
export function drawStage(now, between = null) {
  let waits = between !== null;
  const drawBetween = () => { waits = false; drawing = null; between(now); };
  if (CASTLE && home()) blit(CASTLE, castleLeft(), floorY(), castleScale(), now, null);
  for (const p of [...props].sort(byLayer)) {
    if (waits && (p.layer ?? 0) >= 0) drawBetween();
    drawing = p;
    if (p.ledge) {                       // stays on its surface when the window moves
      const g = p.ledge.geom();
      if (g) { p.x = g.x1 + p.dx; p.y = g.y; }
    }
    drawProp(p, () => drawBack(p, now));
  }
  drawing = null;
  if (waits) drawBetween();
}
function drawBack(p, now) {
  const ctx = env.ctx;
  ctx.globalAlpha = p.alpha ?? 1;
  if (p.kind === 'chair' || p.kind === 'bed') {
    // It unfolds from the floor up: rows above `reveal` aren't drawn yet.
    blit((p.kind === 'bed' ? BED : CHAIR).filter(([, r]) => r >= -p.reveal), p.x, p.y, p.s, now, null);
  } else if (p.kind === 'file') {                      // a thrown file, spinning
    ctx.save();
    ctx.translate(Math.round(p.x), Math.round(p.y)); ctx.rotate(p.rot || 0);
    blit(FILE, -1.5 * p.s, -0.5 * p.s, p.s, now, null);
    ctx.restore();
  } else if (p.draw) {                  // something that draws itself (a pest, an ability's things)
    p.draw(now);
  }
  ctx.globalAlpha = 1;
}

// Drawn after the companions: a bed's blanket (so it lies under it) and a grappling hook's gun (in
// its owner's hand).
export function drawStageFront(now) {
  for (const p of props) { drawing = p; drawProp(p, () => drawInFront(p, now)); }
  drawing = null;
}
function drawInFront(p, now) {
  if (p.kind === 'bed' && p.reveal >= 14) blit(blanketPixels(p.breathIn), p.x, p.y, p.s, now, null);
  else if (p.drawFront) {               // something an ability draws in front of everyone (a speech bubble)
    env.ctx.globalAlpha = p.alpha ?? 1;
    p.drawFront(now);
    env.ctx.globalAlpha = 1;
  }
}

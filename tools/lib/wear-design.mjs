// Uses a design as the app does, for tests of designs from outside: in every skin and look, from the front
// and both sides, in the poses the engine has. The canvas is as strict as a browser's or stricter: it throws
// when an empty one is drawn, for a place or a size that isn't a number, a color that isn't one, and for one
// of more than LARGEST pixels a side; wearAll also for one larger than all of a companion that's drawn turned gets
// (FARTHEST in engine/rig.js to every side). And it throws for a letter without a color, and for a part to click that
// isn't a number or is one of more than 24.
import '../live-runtime.mjs';            // (sets up a page without a browser)
import '../../engine/plays.js';          // (a design can have animations of its own)
import { clickBoxes } from '../../engine/clickable.js';

export const LARGEST = 4096, MISSING = '#FF00FF';   // (MISSING: what the engine draws a letter in that has no color)
const seen = { side: 0, squares: 0 };    // the largest canvas, and how many squares were painted
const canvas = document.createElement('canvas'), Canvas = Object.getPrototypeOf(canvas), Context = Object.getPrototypeOf(canvas.getContext('2d'));
for (const side of ['width', 'height']) {
  const { get, set } = Object.getOwnPropertyDescriptor(Canvas, side);
  Object.defineProperty(Canvas, side, { get, set(v) {
    if (!(v >= 0 && v <= LARGEST)) throw new Error(`A canvas of ${v}`);
    seen.side = Math.max(seen.side, v);
    set.call(this, v);
  } });
}
const strict = (name, look) => { const plain = Context[name]; Context[name] = function (...a) { look?.call(this, ...a); for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${name}(${a.join(', ')})`); return plain.apply(this, a); }; };
strict('fillRect', function () { seen.squares++; if (!/^(#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([\d., %]+\))$/i.test(this.fillStyle) || this.fillStyle === MISSING) throw new Error(`The color ${this.fillStyle}`); });
strict('drawImage', source => { if (!source.width || !source.height) throw new Error('Drew an empty canvas'); });
for (const name of ['setTransform', 'translate', 'rotate', 'scale', 'rect', 'moveTo', 'lineTo', 'arc', 'ellipse', 'clearRect']) strict(name);

const { env } = await import('../../engine/core.js');
const { useClock } = await import('../../engine/clock.js');
const { makeCompanion, drawCompanion, resetPose, snapShape, setShape, reachOf, heightOf, pointOf, aboveHead } = await import('../../engine/companion.js');
const { lookFor, skinsFor, skinEffects } = await import('../../engine/skins.js');
const { FARTHEST } = await import('../../engine/rig.js');
const { itemPx, reachOf: lengthOf } = await import('../../engine/abilities/weapons.js');
const fx = await import('../../engine/particles.js');

const LEAN = 0.15;
// Each: what differs from standing still. shape: one of its sizes, turn: how far all of it is turned.
const POSES = [
  {}, { sit: true, legs: 'walk', stride: 1 }, { legs: 'walk', stride: 2.2, eyes: 'left' }, { legs: 'spread', armL: 'up', armR: 'up', eyes: 'wide', shape: 'stretch' },
  { legs: 'kick', armL: 'hold', armR: 'reach', eyes: 'up', shape: 'squash', nod: 1, tail: 0.6 }, { armL: 'none', armR: 'crossed', shape: 'lean', turn: LEAN },
  { sit: true, legs: 'none', eyes: 'sleep', capDown: true, shape: 'lie' }, { glasses: true, armL: 'head', armR: 'down', nod: 0.6, hat: 'tophat', clothes: 'suit' },
  { armL: 1.1, armR: 0.7, grip: 'weapon', wrist: 0.4, armsFront: true, breath: true, turn: 0.5, clothes: 'cape' }, { hold: 'drink', eyes: 'closed', shape: 'tall', nod: -1, turn: Math.PI },
  { pack: 'jetNew', flame: 3, legs: 'none', chute: 1, armL: 2.4, armR: Math.PI, grip: 'weapon', shape: 'largest', hat: 'nightcap' },
];
const WAYS = [['front', 1], ['side', 1], ['side', -1], ['front', -1]];

// The letters a design, or its skin, has a color for.
function coloredIn({ body: { palette, arms, legs } }, skin) {
  const limbs = { arms: arms?.color, hands: arms?.hand, legs: legs?.color, feet: legs?.foot };
  const all = new Set(['main', ...Object.keys(palette || {}), ...Object.keys(limbs).filter(key => limbs[key]), ...Object.keys(skin?.colors || {})]);
  // The right arm's own, or the one for both.
  for (const [key, own, both] of [['armsR', arms?.right?.color, 'arms'], ['handsR', arms?.right?.hand, 'hands']]) if (own || all.has(both)) all.add(key);
  return all;
}

// Draws all of it and returns { side (the largest canvas), squares (the most in one frame, without a hat or clothes), sparks }.
// `quick`: its looks and skins in one pose each.
export function wearAll(design, { quick = false, scale = 4 } = {}) {
  Object.assign(env, { ctx: canvas.getContext('2d'), S: scale, W: 1200, H: 800, MIN_S: 1, MAX_S: 8, unit: 1 });
  Object.assign(seen, { side: 0, squares: 0 });
  let now = 5000, squares = 0, colored = coloredIn(design);
  useClock({ now: () => now, frame: () => {}, later: () => 0 });
  fx.clear();
  const me = makeCompanion(design, scale), { variants = {}, side } = design.body, weapon = design.moves?.weapon;
  Object.assign(me, { x: 600, y: 700 });
  // Half way from one shape to the next it can be as wide as the one and as high as the other.
  const most = by => Math.max(...Object.values(me.shapes).map(size => size[by]));
  me.shapes.largest = { bw: most('bw'), bh: most('bh'), leg: most('leg') };
  const draw = ({ shape = 'normal', turn = 0, hat = 'none', clothes = 'none', grip = null, chute = 0, ...pose }, [view, face]) => {
    resetPose(me);
    Object.assign(me.pose, pose, { grip: grip && (weapon || 'swordUp') });
    me.rot = turn; me.chute = chute; me.outfit = { head: hat, body: clothes };
    setShape(me, view === 'side' && { squash: 'sideSquash', lie: 'sideLie', normal: 'side' }[shape] || shape, view, face); snapShape(me);
    const before = seen.squares;
    drawCompanion(me, now += 137);
    if (hat === 'none' && clothes === 'none') squares = Math.max(squares, seen.squares - before);
    for (const v of Object.values(me.bbox)) if (!Number.isFinite(v)) throw new Error('Its box isn\'t a number');
    const parts = clickBoxes(me.hit);
    if (parts.length > 24 || !parts.every(q => [q.x, q.y, q.width, q.height].every(Number.isFinite))) throw new Error(`Its parts to click: ${JSON.stringify(parts)}`);
    for (const { px, limb } of me.rig.layers || []) for (const [, , tag] of px || limb.px) {
      if (tag[0] === '@' && !colored.has(tag.replace(/^@[\^_~+]?/, ''))) throw new Error(`No color for ${tag}`);
    }
    skinEffects(me, now); fx.draw(now);
    for (const at of [design.body.art && (view === 'front' || side?.art) ? pointOf(me, [0, 0]) : me, aboveHead(me) || me]) if (!Number.isFinite(at.x + at.y)) throw new Error('A place on it isn\'t a number');
  };
  const names = view => [...new Set([...Object.keys(view?.variants || {})])];
  for (const key of skinsFor(design)) {
    me.look = lookFor(design, key);
    if (![reachOf(me), heightOf(me)].every(Number.isFinite)) throw new Error('How far it reaches isn\'t a number');
    const own = design.skins?.[key], body = me.look.design?.body || design.body;
    colored = coloredIn(design, own);
    if (weapon && ![lengthOf(itemPx(me, weapon))].every(Number.isFinite)) throw new Error('How long its weapon is isn\'t a number');
    if (key !== 'original' && !own) continue;                                        // (a shared skin only has other colors)
    for (const pose of quick ? POSES.slice(0, 1) : POSES) for (const way of WAYS) draw(pose, way);
    for (const variant of new Set([...names(body), ...names(body.side), ...names(body.side?.left)])) for (const way of WAYS.slice(0, 3)) for (const shape of own ? ['largest'] : ['normal', 'largest']) for (const nod of [0, 1]) draw({ variant, shape, nod }, way);
    // A size it has a drawing for, if it ever gets that big, and that of a look, which it still has after a move with it.
    const { normal, largest } = me.shapes, sizes = [...Object.keys(body.sized || {}), ...Object.keys(body.side?.sized || {})].map(size => size.split('x').map(Number)).filter(([bw, bh]) => bw <= largest.bw && bh <= largest.bh);
    const looks = [body, body.side, body.side?.left].flatMap(view => Object.values(view?.variants || {})).filter(look => look.art).map(({ art }) => [art[0].length, art.length]);
    for (const size of new Set([...sizes, ...looks].map(String))) {
      const [bw, bh] = size.split(',').map(Number);
      me.shapes.sized = { bw, bh, leg: normal.leg };
      for (const way of WAYS.slice(0, 3)) draw({ shape: 'sized', nod: 1 }, way);
    }
  }
  me.look = lookFor(design); me.evil = {}; colored = coloredIn(design);
  for (const way of WAYS) draw({}, way);
  me.evil = null;
  for (let i = 0; i < 40; i++) { now += 100; skinEffects(me, now); fx.draw(now); }
  useClock(null);
  const end = (2 * FARTHEST + 2) * scale;                                            // (what it's drawn on turned, with a square to spare around it)
  if (seen.side > end) throw new Error(`A canvas of ${seen.side}, further than ${end}`);
  return { side: seen.side, squares, sparks: fx.count() };
}

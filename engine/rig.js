// Draws a companion from its design and a pose.
//
// Limbs come in two kinds. Stick limbs (the app companions, Clawd) are one pixel thick: arms
// stick out sideways, legs are short columns. Block limbs (animals, figures) are solid rectangles
// `width` pixels thick that turn at one joint: their shape never changes, only their angle. Arms
// hang beside the body at rest, with a sleeve and a hand; legs end in a foot of their own color.
// Those that float have legs of style "none" whose length is how high they hover.
//
// The result is a list of layers drawn in order: pixels, and block limbs turned to an angle
// that isn't a right angle (those are drawn turned smoothly; see companion.js).
//
// The body is always clean: a block (Clawd) or a pixel-art drawing (app companions), resized
// by whole rows and columns, never shifted row by row. Eyes, arms, legs, outfits and things
// strapped to the back are added the same way for every design, so every move works for every
// companion. Any tilt is a smooth rotation of the finished drawing (see companion.js).
//
// Coordinates: x = 0 is the companion's center line, y = 0 the surface under its feet. Rows
// above the surface are negative.

import { clamp, hash } from './core.js';
import { dialTurns } from './clock.js';
import { mirror, linePx, square } from './pixels.js';
import { behindShown, inked, keyShown } from './ink.js';
import { drawOutfit } from './outfits.js';
import { ITEMS } from './props.js';
import { armsInView, differ, liftOf, nearColumn, rowOfArm, rowsOut, soleArm } from './arms.js';
import { painted, placesOn } from './block-shape.js';
import { carefulFit, carefulSquare, hangingLimbs, widestTurn } from './careful.js';
import { pictureFor } from './plays-here.js';

// How far its box goes (companion.js) and how much of it is drawn on a canvas of its own to be put down turned, whatever
// its drawing is like: so many of its own pixels from the middle of its feet to every side.
export const FARTHEST = 112;
export const isNear = ([c, r]) => c >= -FARTHEST && c < FARTHEST && r >= -FARTHEST && r < FARTHEST;

// The size of each shape: [width, height, leg length]. A design can give its own; art bodies
// get them worked out from the size of their drawing.
export function shapesOf(design) {
  if (design.shapes) return Object.fromEntries(Object.entries(design.shapes).map(([k, [bw, bh, leg]]) => [k, { bw, bh, leg }]));
  const H = design.body.art.length, W = design.body.art[0].length, r = Math.round;
  // Legs with a length of their own (block legs, hovering) keep it; stick legs grow a little to stretch.
  const n = design.body.legs?.length, leg = n ?? 1, longer = n ?? 2;
  // Turned to the side it's squeezed a little, or drawn with its own side view if it has one.
  const side = design.body.side?.art, SW = side?.[0].length, SH = side?.length;
  return {
    normal: { bw: W, bh: H, leg }, squash: { bw: W + 1, bh: H - 1, leg }, stretch: { bw: W - 1, bh: H + 1, leg },
    tall: { bw: W - 1, bh: H + 1, leg: longer },
    side: side ? { bw: SW, bh: SH, leg } : { bw: r(W * 0.75), bh: H, leg },
    sideSquash: side ? { bw: SW + 1, bh: SH - 1, leg } : { bw: r(W * 0.8), bh: H - 1, leg },
    lean: side ? { bw: SW, bh: SH, leg: longer } : { bw: r(W * 0.7), bh: H + 1, leg: longer },
    lie: { bw: W + 1, bh: H - 2, leg: 0 },
    sideLie: side ? { bw: SW, bh: SH, leg: 0 } : { bw: W + 1, bh: H - 2, leg: 0 },   // lying in profile, legs tucked under
  };
}

// Left arm offsets from (left body column, arm row); the right arm mirrors them.
const ARM = {
  side:  [[-2, 0], [-1, 0]],
  up:    [[-1, -1], [-2, -2]],
  down:  [[-2, 1], [-1, 1]],
  head:  [[-1, -1], [-1, -2], [0, -3]],    // hand behind the head
  hold:  [[-1, 0], [-2, 0], [-3, 0]],
  reach: [[-1, -1], [-2, -1], [-3, -2]],
  none:  [],
};
const HAND = { side: [-2, 0], up: [-2, -2], down: [-2, 1], hold: [-3, 0], reach: [-3, -2], head: [0, -3], none: [-1, 0] };

const FLAME = ['#FFE38A', '#FF9B3D', '#E5482F'];
const METAL = { hi: '#E3E8EE', mid: '#B5BDC6', dark: '#8A939D', low: '#6B737C', nozzle: '#4A5058', strap: '#4A3B30' };
const WHITE = '#FFFFFF';
const OTHER_WAY = { left: 'right', right: 'left' };
const TOGETHER = { L: 0, R: 0, legs: 0 };

// ---------- what a drawing takes from the clock ----------
// Whatever in it moves by itself asks for that here, with a question of its own. Whoever keeps a drawing asks the same questions
// again (rigOf in companion.js): as long as every answer is the one from before, the same design and pose give the same drawing.
let answers = null;                                        // [question, answer, question, answer, ...] of the one being made, or null: nobody keeps it
function ask(now, question) {
  const answer = question(now);
  answers?.push(question, answer);
  return answer;
}
export function answersAsBefore(before, now) {
  for (let i = 0; i < before.length; i += 2) if (before[i](now) !== before[i + 1]) return false;
  return true;
}
// buildCompanion for whoever keeps it: { rig, answers }.
export function buildToKeep(design, p, now) {
  const before = answers, mine = answers = [];
  try { return { rig: buildCompanion(design, p, now), answers: mine }; } finally { answers = before; }
}

export function buildCompanion(design, p, now) {
  if (!import.meta.companionsEmbed && p.pack === 'jetOld') return legacyJetpack(p, ask(now, t => t));
  const side = p.view === 'side';
  // Facing left it's drawn mirrored: its side view, and a front drawing that faces right
  // ("faces": "right", a 3/4 view). A pose says where its eyes look on the screen, so before
  // the mirroring they look the other way.
  const mirrored = isMirrored(design.body, p);
  if (mirrored && OTHER_WAY[p.eyes]) p = { ...p, eyes: OTHER_WAY[p.eyes] };
  const leg = p.leg ?? 1, body = bodyNow(design, p, now), { L0, R0, top, bottom } = placeOf(p, body);
  const out = [], under = [];
  const put = (c, r, tag, ink) => out.push(square(c, r, tag, ink));
  const putUnder = (c, r, tag, ink) => under.push(square(c, r, tag, ink));   // drawn behind the body
  const hatPx = new Set(), putHat = (c, r, tag, ink) => { const q = square(c, r, tag, ink); out.push(q); hatPx.add(q); };   // its hat goes along when its head turns
  const hand = {};
  const limbs = [];                             // block limbs, placed at the end (clothes may dress them first)

  for (const q of body.px) put(L0 + q[0], top + q[1], q[2], q[3]);
  for (const [c, r, tag] of body.extra || []) put(L0 + c, top + r, tag);   // what its skin adds (a pirate's hat and eye patch)
  for (const [c, r, tag, ink] of body.behind || []) putUnder(L0 + c, top + r, tag, ink);   // what hangs behind it (a cape)
  for (const part of body.behindLimbs || []) {
    limbs.push({ ...part, pivot: [L0 + part.pivot[0], top + part.pivot[1]] });
  }
  const eyes = body.eyes.map(([c, r]) => [L0 + c, top + r]);
  // A face with an eye drawn shut lists only its open one; its sunglasses still have two lenses
  // ("lenses" in its eyes: where each eye would start, in the front drawing).
  const worn = p.glasses && body.lenses ? body.lenses.map(([c, r]) => [L0 + c, top + r]) : eyes;
  // (Resized with care an eye keeps to the drawing; glasses may stick out.)
  // (Whoever is dressed keeps count of the squares of its eyes: looking down they come to where its clothes are.)
  const wears = p.outfit && (p.outfit.own || [p.outfit.body, p.outfit.head].some(on => on && on !== 'none')), eyeSquares = new Set();
  const putEye = wears ? (c, r, tag, ink) => { eyeSquares.add(c + ',' + r); put(c, r, tag, ink); } : put;
  drawEyes(body.eyeStyle, worn, p, { put: putEye, top, bottom, def: { ...body.eyeDef, ...p.eyeColors }, lids: body.eyelids, inks: body.shutOn, ...(!p.glasses && body.fit?.eyesInside(putEye, L0, R0)) });
  // Arms attach at the body's edges, or `at` columns further in (so ears or a wide drawing can
  // stick out past them). Whose arm each one is: armsInView in arms.js.
  // (pose.apart: so many columns further out, and its legs so many rows further down, for one of whom something covers
  // what is between: in a snowball its hands and feet stick out of that.)
  const { shoulders } = body, apart = p.apart || TOGETHER, AL = L0 + shoulders.L.inset[0] - apart.L, AR = R0 - shoulders.R.inset[1] + apart.R;

  // What hangs from it ("hanging": careful.js), behind it and behind its limbs.
  const hanging = body.hangs === false ? [] : hangingLimbs(design.body, body, p, now, L0, top);
  if (hanging.length) ask(now, t => ((p.pace ?? 1) ? t : 0));   // (they swing all the time)
  limbs.push(...hanging);

  // Arms. Turned to the side, the front arm works as usual and the back arm hides behind.
  const rows = { L: top + shoulders.L.row, R: top + shoulders.R.row }, armPx = [];
  const putArm = (c, r, tag, inner) => { put(c, r, tag); armPx.push({ c, r, inner }); };
  // A body whose arms differ, or with one, holds what belongs to a hand it doesn't have right beside its outline at
  // that height. (All others: beside where an arm would begin. Whoever has no arms: besideAll, below.)
  const beside = which => {
    const left = which === 'L', cols = shoulders.differ ? body.px.filter(([, r]) => r === shoulders[which].row).map(([c]) => L0 + c) : [];
    return [left ? Math.min(...(cols.length ? cols : [AL])) - 1 : Math.max(...(cols.length ? cols : [AR])) + 1, rows[which]];
  };
  // One arm does what one hand does: seen from the front it also stands in for the other one.
  const alone = !!body.arms?.only, sole = alone && !side ? (shoulders.L.missing ? 'R' : 'L') : null, own = sole && soleArm(p, sole);
  const armless = !body.arms || body.arms.style === 'none';
  const poses = { L: side && !p.profileArms ? (p.pack || p.armL === 'none' ? 'none' : 'back') : p.armL, R: p.armR };
  if (sole) poses[sole] = own.pose;
  const holder = alone ? sole || 'R' : p.holdArm || 'R';
  if (body.arms?.style === 'block') {
    // Turned, the near arm hangs over the body (where the side view says) and swings while walking,
    // more for long arms ("swing": how much more).
    // pose.armsFront draws both arms over the body (fists brought to its chest).
    const swing = side ? armSwing(p) * (body.arms.swing ?? 1) : 0;
    for (const which of ['L', 'R']) {
      const arm = shoulders[which], pose = poses[which];
      const far = side && p.profileArms && which === 'L' && shoulders.R.col !== undefined;
      const limb = arm.missing ? null : armLimb(pose, which, { ...arm, L0: AL, R0: AR, ar: rows[which] - (far ? 1 : 0), side, swing, front: !!p.armsFront,
        at: far ? L0 + shoulders.R.col + arm.width / 2 - 2 : arm.col === undefined ? undefined : L0 + arm.col + arm.width / 2,
        ...(arm.col === undefined ? {} : { layer: 'front' }) });   // (its own `at` is already in AL and AR)
      hand[which] = limb ? limb.hand : beside(which);
      // What it grips (a sword), or always holds when its hand is free and not folded away (its
      // design's "grip"), turns with the arm; drawn first, so the fist closes over the handle.
      // A design that carries something in each hand ("gripL" too: a spear and a shield) keeps
      // each in its own hand; "upright" keeps what it carries pointing the same way whatever the arm does.
      // (Where the arms differ, the one that shows from the side is the left one or the right one: its own hand's.)
      const holds = which === holder, both = !!body.arms.gripL, ofLeft = (arm.of ?? arm.which) === 'L';
      const carried = both && ofLeft ? body.arms.gripL : both || (holds && (alone || ofLeft === (which === 'L'))) ? body.arms.grip : null;
      const grip = holds && p.grip ? p.grip : (holds && p.hold) || pose === 'crossed' ? null : carried;
      // ("wristSide": turned the way it carries it in profile, a spear leaning forward past its face.)
      const ownWrist = (both && ofLeft ? body.arms.wristL : side ? body.arms.wristSide ?? body.arms.wrist : body.arms.wrist) || 0;
      const wrist = holds && p.grip ? p.wrist || 0 : (holds && p.wrist) || ownWrist;   // "wrist" in its arms: how it carries its own item
      const upright = !!body.arms.upright && !(holds && p.grip);
      const item = limb && grip && gripLimb(limb, itemArt(design, grip, mirrored !== (which === 'L')), which, wrist, upright);
      if (item) limbs.push(item);
      if (limb) limbs.push(limb);
    }
  } else if (armless) {                                  // no arms: things it holds are at its sides (how far out: below)
    hand.L = beside('L'); hand.R = beside('R');
  } else {
    for (const which of ['L', 'R']) {
      const { missing, tag } = shoulders[which], pose = poses[which], ar = rows[which], dark = `@~${tag.slice(1)}`;
      if (missing) { hand[which] = beside(which); continue; }
      const col = which === 'L' ? dc => AL + dc : dc => AR - dc, folded = which === 'L' ? AL + 1 : AR - 3;
      if (pose === 'back') put(AL - 1, ar, dark);
      else if (pose === 'crossed' && (which === 'R' || sole)) for (let c = folded; c < folded + 3; c++) put(c, ar, dark);   // across the front
      else {
        const cells = ARM[pose] || ARM.side, sleeve = cells.findIndex(([dc]) => dc === -1);          // (its sleeve: the first square beside the body)
        cells.forEach(([dc, dr], i) => putArm(col(dc), ar + dr, tag, i === sleeve));
      }
      const [dc, dr] = HAND[pose] || HAND.side;
      hand[which] = [col(dc), ar + dr];
    }
  }
  if (own?.lent) hand[sole === 'L' ? 'R' : 'L'] = hand[sole];

  // Legs.
  const legPx = [];
  const legArgs = { cols: body.legCols.map(c => L0 + c), bottom: bottom + apart.legs, leg, now, put: (c, r, tag = body.legTag) => { put(c, r, tag); legPx.push({ c, r }); } };
  if (body.legs?.style === 'block') {
    const splay = body.splay && { hipY: top + body.splay.hip + 0.5, down: apart.legs, reach: body.splay.reach };
    // Side-on, legs can have a drawing of their own ("sideArt"), both pointing the same way (an elf's curly toes forward).
    const sideArt = side && body.legs.sideArt;
    limbs.push(...legLimbs(p, { ...legArgs, side, splay, w: body.legs.width || 2, foot: body.legs.foot ? '@feet' : '@legs', footRows: body.legs.footRows || 1,
      art: sideArt || body.legs.art, alike: !!sideArt, give: body.legs.give, key: !sideArt ? 'leg' : body.left ? 'leftLeg' : 'legSide', grids: design.body.ink?.drawings }));
  } else if (body.legs?.style !== 'none') drawLegs(p, legArgs);
  // Its tail, in the side view: a block limb behind the body (see tailLimb).
  if (body.tail) limbs.push(...tailLimb(body.tail, p, L0, top));

  // Clothes and hats. Clothes dress stick limbs pixel by pixel and block limbs by recoloring
  // their sleeves and legs (feet keep their own color). What they cover shows no paint.
  const dressArms = color => {
    for (const a of armPx) if (a.inner) put(a.c, a.r, color);
    for (const l of limbs) if (l.kind === 'arm') l.px = l.px.map(q => (q[1] < l.sleeve ? [q[0], q[1], color] : q));
  };
  const dressLegs = color => {
    for (const q of legPx) put(q.c, q.r, color);
    for (const l of limbs) if (l.kind === 'leg') l.px = l.px.map(q => (q[1] < l.n - l.footRows ? [q[0], q[1], color] : q));
  };
  // Clothes cover the body's pixels, or only the letters its design dresses ("dress": a
  // torso, not its wings or head); then those also set how wide a cape or a tie sits.
  const dress = design.body.dress && new Set(design.body.dress.map(k => '@' + k));
  // (Only what it wears asks for them.)
  const bodyPx = wears ? body.px.filter(([, , tag]) => !dress || dress.has(tag)).map(([c, r]) => [L0 + c, top + r]) : [];
  // On a picture of a play they are put on as on its main drawing, where that lies in the picture ("trunk" in artBody): as
  // wide and as long, so in a hop a cape ends as far above the ground as its feet are. (leg: how many rows come after the
  // body's last one down to there. With its knees bent they are fewer, or a cape would go into the ground.)
  const { cols: [first, last], rows: [high, low], below } = body.trunk || { cols: [0, R0 - L0], rows: [0, bottom - top], below: 0 };
  const box = { L0: L0 + first, R0: L0 + last, top: top + high, bottom: top + low, leg: body.trunk ? Math.min(leg + below, -1 - top - low) : leg };
  const dressed = dress && bodyPx.length && !body.trunk ? { ...box, L0: Math.min(...bodyPx.map(q => q[0])), R0: Math.max(...bodyPx.map(q => q[0])) } : box;
  const hat = body.head ? { L0: L0 + body.head.cols[0], R0: L0 + body.head.cols[1], top: top + body.head.top } : null;
  // A front drawing that faces a way ("faces") is dressed like a side view: tie in front, cape behind.
  const placeHat = p.hatDrop ? (c, r, tag, ink) => putHat(c, r + p.hatDrop, tag, ink) : putHat;
  const clothed = { put, putUnder, putHat: placeHat, ...dressed, ar: top + body.clothesRow, side: side || design.body.faces === 'right', bodyPx, armPx, legPx, eyes, eyeSquares, hat, dressArms, dressLegs, limbs, design, now };
  const hatTop = drawOutfit(p.outfit, p, clothed);
  for (const [c, r, tag, ink] of body.droppedHat || []) placeHat(L0 + c, top + r, tag, ink);
  // Letters of its drawing that stay in front of a hat it wears ("overHat" in its body: the
  // Unicorn's horn pokes out of it; ears could stand up past a brim): drawn again over the hat,
  // and going along with it when the head turns at the neck.
  const overHat = design.body.overHat && p.outfit?.head && p.outfit.head !== 'none' && new Set(design.body.overHat.map(k => '@' + k));
  if (overHat) for (const [c, r, tag, ink] of body.px) if (overHat.has(tag)) putHat(L0 + c, top + r, tag, ink);

  // The jetpack strapped to its back, where the design says its back is (in the side view);
  // without that, at the drawing's edge.
  // Turned to the side, the back is on the left before mirroring.
  const back = body.back ? { col: L0 + body.back.col, top: top + body.back.top, bottom: top + body.back.bottom } : { col: L0, top, bottom };
  if (p.pack === 'jetNew') jetpack(p, now, { L0: back.col, top: back.top, bottom: back.bottom, put });

  // Its head turns at the neck (a capybara grazing): the head, with its eyes and anything on it,
  // comes off the body and turns as one block around the joint, lowered as it goes. It's drawn
  // before the limbs, so a near arm raised in front of it stays in front.
  if (body.neck && p.nod) { const head = headLimb(out, hatPx, body.neck, p.nod, L0, top); if (head) limbs.unshift(head); }

  // Block limbs at right angles land on the pixel grid; the others are drawn turned. Either way
  // they're drawn in their order (a sword under the fist that grips it, an arm over the head).
  // (`of`: the limb whose squares these are, before any mirroring.)
  const limbLayer = limb => { const cells = exactCells(limb); return cells ? { px: cells, of: limb } : { limb }; };
  // What stays level however it's turned ("level" in its body: { "at": [x, y], "turns": letters }, the water in a
  // goldfish bowl): everything but those letters and a hat, which go round the point `at` (measured in squares from
  // the drawing's top left corner). A layer of its own, which drawTurned (companion.js) keeps upright.
  const lv = design.body.level, turning = lv && new Set(lv.turns.map(k => '@' + k)), goesRound = q => turning.has(q[2]) || hatPx.has(q);
  const level = lv && [(mirrored ? -1 : 1) * (L0 + lv.at[0]), top + lv.at[1]];
  let layers = [{ px: under }, ...limbs.filter(l => l.layer !== 'front').map(limbLayer),
    ...(lv ? [{ px: out.filter(q => !goesRound(q)), level }, { px: out.filter(goesRound) }] : [{ px: out }]), ...limbs.filter(l => l.layer === 'front').map(limbLayer)];
  if (mirrored) {
    layers = layers.map(layer => (layer.px ? { ...layer, px: mirror(layer.px) } : { limb: mirrorLimb(layer.limb) }));
    for (const k of Object.keys(hand)) hand[k] = [-1 - hand[k][0], hand[k][1]];   // R stays the front claw
  }
  const swings = hanging.map(limb => ({ px: limb.px, ...widestTurn(mirrored ? mirrorLimb(limb) : limb) }));
  // All its pixels in one list (turned limbs roughly), for its size and for where to grab it.
  const px = layers.flatMap(layer => (layer.px ? layer.px : approxCells(layer.limb)));
  if (armless) for (const which of ['L', 'R']) {
    const at = hand[which], held = (which === holder && ITEMS[p.hold]) || IN_HAND, left = (which === 'L') !== mirrored;
    const facing = side ? p.face : which === 'L' ? -1 : 1;    // (as the thing is drawn: companion.js)
    onlyWhenAsked(hand, which, () => {
      // (A tail that wags goes by behind it, or the thing would swing along. And beside wings that beat it stays as far out as they reach.)
      const still = layers.flatMap(({ px: cells, of: limb, limb: turned = limb }) => (turned?.kind === 'tail' ? [] : cells ?? approxCells(turned)));
      const beats = p.cycleFrame === undefined ? [...new Set(design.body.cycle?.variants)] : [];
      const cols = [besideAll(still, at, held, facing, left), ...beats.map(cycleFrame => buildCompanion(design, { ...p, cycleFrame }, now).hand[which][0])];
      return [left ? Math.min(...cols) : Math.max(...cols), at[1]];
    });
  }
  return { px, layers, hand, top, bottom, L0, R0, hatTop: Math.min(top, hatTop), seatTop: Math.min(top, clothed.seat ?? hatTop),   // (seatTop: where something sits on its head)
    ar: clothed.ar,             // (ar: the row its clothes begin on)
    ...(alone && { holder }),   // (holder: where it has one arm, the hand that holds what's in its hand)
    ...(level && { level }),    // (level: the point what stays level turns about)
    ...(swings.length && { swings }) };   // (swings: how far each part that hangs from it goes at its widest turn, and its squares)
}

// A value that is worked out when it's asked for the first time: most drawings are made without anybody asking for it.
const onlyWhenAsked = (on, key, work) => { let value; Object.defineProperty(on, key, { enumerable: true, get: () => value ??= work() }); };
// Where somebody without arms holds a thing: as close to its left or its right as it goes without lying over anything that is drawn
// of it at the heights the thing takes up (its legs, a wider row, its ears). hand: [column, row]; facing: which way the thing is drawn.
const IN_HAND = [[0, -1], [0, 0], [0, 1]];                 // (anything else that's put in a hand: about three squares high)
function besideAll(px, [col, row], thing, facing, left) {
  const way = left ? -1 : 1, edge = new Map();
  for (const [c, r] of px) edge.set(r - row, Math.max(edge.get(r - row) ?? -Infinity, c * way));
  const out = Math.max(...thing.map(([c, r]) => (edge.get(r) ?? -Infinity) + 1 - c * facing * way));
  return out === -Infinity ? col : out * way;
}

// ---------- bodies ----------
// Body poses squash to at least 4 by 2. A play's picture keeps its own dimensions.
function bodyNow(design, p, now) {
  const frame = pictureFor(p.variant);
  const bw = Math.max(frame ? 1 : 4, Math.round(p.bw)), bh = Math.max(frame ? 1 : 2, Math.round(p.bh));
  if (design.body.kind !== 'art') {
    // (A picture of an animation is a drawing, whatever its body is.)
    const picture = frame || (!p.variant && pictureFor(flown(p, now)));
    if (!picture) return blockBody(p, bw, bh, design.body.ink?.drawings[p.view === 'side' ? 'side' : 'front']);
    design = picture.asDrawing(design);
  }
  const drawn = artBody(design, p, bw, bh, now);
  if (design.body.edged) painted.asOnBlock(drawn);
  if (drawn.px.length) return drawn;
  // A drawing of a few pixels can lose them all in the rows and columns a smaller size (or a breath)
  // leaves out. For that moment it's drawn whole, so there is always something to see.
  const whole = artBody(design, { ...p, breath: false }, Math.max(4, drawn.W), Math.max(2, drawn.H), now);
  return whole.px.length ? whole : drawn;
}
// The picture it shows in the air (pose.fly: plays.js), or null.
const flown = (p, now) => (p.fly ? ask(now, t => p.fly(t, p.view)) : null);
// Where a body of that size goes (bottom: its lowest row), and whether it's mirrored.
function placeOf(p, { bw, bh }) {
  const L0 = -Math.floor(bw / 2), bottom = p.sit ? -1 : -1 - (p.leg ?? 1);
  return { L0, R0: L0 + bw - 1, top: bottom - bh + 1, bottom };
}
const isMirrored = (body, p) => (p.view === 'side' || body.faces === 'right') && p.face < 0;

// A block (Clawd): rows of equal width. Top and bottom rows carry their own tags so skins can
// shade them. paint: what a person painted on it (a grid, ink.js), which goes along with its size as
// its eyes do. Where all of that goes on one of any size: block-shape.js.
function blockBody(p, bw, bh, paint) {
  const px = [], side = p.view === 'side', { eyes, legs, arms } = placesOn(bw, bh, side), from = paint && painted.paintOn(paint, bw, bh, side);
  for (let r = 0; r < bh; r++) {
    const inset = p.breath && r === 0 ? 1 : 0, inks = from?.paint[from.rows[r]];         // a breath narrows the top row a little
    for (let c = inset; c < bw - inset; c++) px.push(square(c, r, r === 0 ? '@^body' : r === bh - 1 ? '@_body' : '@body', inks?.[from.cols[c]]));
  }
  const arm = { row: arms, inset: [0, 0], tag: '@arms' };
  return { px, bw, bh, eyes, shutOn: from?.shutOn, eyeStyle: 'notch', clothesRow: arms, legCols: legs, arms: { style: 'stick' }, shoulders: { L: arm, R: arm }, legTag: '@legs' };
}

// Each letter's opposite number in its row: the first for the last, and so on.
const turnedRows = rows => Object.fromEntries(rows.flatMap(row => [...row].map((ch, i) => [ch, row[row.length - 1 - i]])));

// Where its head is in the drawing of a view: where that says so ("head"), else at its top, as wide as all of it.
export const headOf = ({ art, head }) => head || { cols: [0, art[0].length - 1], top: 0 };
// The first and last column of it that clothes go by: of the letters they go on ("dress"), else of all of it.
const widthOf = ({ art }, dress) => {
  const cols = dress ? art.flatMap(row => [...row].flatMap((ch, c) => (dress.includes(ch) ? [c] : []))) : [];
  return cols.length ? [Math.min(...cols), Math.max(...cols)] : [0, art[0].length - 1];
};

// The drawing of a look (none: null), from the side view if it's turned and has one (profile).
const artOf = (body, profile, look) => profile?.variants?.[look]?.art || profile?.art || body.variants?.[look]?.art || body.art;
// The key of that drawing, as a person's paint names it (ink.js).
const viewOf = (body, profile) => (!profile ? 'front' : profile === body.side ? 'side' : 'left');
const keyOf = (body, profile, look) => keyShown(body, viewOf(body, profile), look);

// A drawing (every companion but Clawd), resized to the shape by picking whole rows and columns.
// Turned to the side it uses its side view ("side": { "art", "eyes", "legs" }) if it has one,
// drawn facing right.
function artBody(design, p, bw, bh, now) {
  const { body } = design, side = p.view === 'side';
  // A variant asked for by the pose (Foldi opening up), or the next frame of its idle animation
  // ("cycle": { "variants": ["", "flap"], "every": 120 }: wings flapping; p.pace
  // speeds it up or slows it down). A cycle can go on under some looks ("under": ["shoot"]):
  // the cells its frames change keep moving, the rest shows the look.
  // A form is a variant it keeps on until it changes it (pose.form, which resetPose leaves alone:
  // a bat that is a vampire for a while), shown whenever no other look is asked for. Eyes drawn
  // into the picture can't open wide, so a design can have a look for that ("wide" in its eyes:
  // Glyph's "!"). Then the pictures somebody drew for it in the air (pose.fly, which resetPose
  // leaves alone too: plays.js).
  const asked = p.variant || p.form || (p.eyes === 'wide' && body.eyes.wide);
  // A short arm can vanish behind a large head. A front look can carry the raised sleeve past it.
  const raised = !side && p.armR === 'up' && !p.hold && !p.grip && !p.apart &&
    (p.armL === 'up' ? body.arms?.up : p.armL === 'side' && body.arms?.wave);
  const shown = asked || flown(p, now) || raised || null;
  const under = !!shown && !!body.cycle?.under?.includes(shown);
  const cycle = (!shown || under) && body.cycle;
  const frame = cycle ? p.cycleFrame ?? ask(now, t => cycle.variants[Math.floor(t * (p.pace ?? 1) / cycle.every) % cycle.variants.length]) : null;
  const name = shown || frame;
  const variant = name && body.variants?.[name], picture = pictureFor(name);
  // Turned to the side, a variant comes from the side view's own variants, if it has them.
  // Facing left it's the same drawing mirrored, unless its left side has drawings of its own (never
  // of the pictures of a play).
  const left = (side && p.face < 0 && !picture && body.side?.left) || null;
  const profile = side && body.side ? (left ? leftSide(body.side) : body.side) : null, sideVariant = profile && name && profile.variants?.[name];
  const eyesOf = name => (profile ? profile.variants?.[name]?.eyes || profile.eyes || [] : body.variants?.[name]?.eyes || body.eyes.at);
  const drawn = k => (under ? { art: underCycle(body, profile, shown, k), eyes: eyesOf(shown) } : { art: artOf(body, profile, k), eyes: eyesOf(k) });
  const { art, eyes: eyesAt } = drawn(under ? frame : name), H = art.length, W = art[0].length, worn = profile ? sideVariant : variant;
  // What a picture of a play doesn't say itself (where its eyes, a hat, its clothes, a clock's hands and what its skin
  // adds go) is where it is in the main drawing, moved to where that place lies in the picture.
  // (One for the air is as large as the main drawing, and flies in its place.)
  const moved = picture && worn ? picture.placeIn(profile || body, worn, W, H, asked ? picture.belowDrawing(design, p.view) : 0) : null, by = way => ([c, r]) => (moved ? [c + moved[way][0], r + moved[way][1]] : [c, r]), byHead = by('head'), byBody = by('body');
  const eyeAt = moved && !worn.eyes ? eyesAt.map(byHead) : eyesAt;
  // A drawing of its own for exactly this size, without a variant ("sized": { "10x6": { "art",
  // "eyes" } } in its body or side view: a squash and stretch drawn by hand, so its face
  // stays whole), instead of the resized one. Its eyes are where it says, unscaled. (Whoever has no side view is squeezed when
  // it turns: that can be drawn by hand like this, too.)
  const own = !name && (profile || body).sized?.[`${bw}x${bh}`];
  const eyeDef = profile?.eye ? { ...body.eyes, ...profile.eye } : body.eyes;
  // Resized with care ("fit": careful.js): which rows and columns show, and where that puts everything. Or null.
  const fit = carefulFit(body, { profile, art, eyes: eyeAt, eyeDef, frames: cycle && (() => cycle.variants.map(drawn)), sized: own }, bw, bh);
  const sized = fit ? null : own, src = sized ? sized.art : art, SH = src.length, SW = src[0].length;
  const blinkOff = body.blink && ask(now, t => Math.floor(t / body.blink.period) % 2 === 1);
  const shut = (p.blink || p.eyes === 'closed' || p.eyes === 'sleep') && body.eyes.closed;   // { letter: letter } while the eyes are shut
  const gaze = body.eyes.gaze?.[p.eyes];   // { letter: letter } while painted eyes look left or right
  // A picture of a play can have other colors around its eyes than the drawing: then its "lids" say which letters come
  // in place of those, { letter: letter }, and its "eyelids" what the engine shuts each of its own eyes with (lay-plays.js).
  const lidOf = ch => worn?.lids?.[ch] ?? ch;
  // Its own hat ("hat": { "letters", "head" } in its body: a snowman's top hat) comes off while it
  // wears another: those letters aren't drawn, and the other hat sits on the head "hat" marks (its
  // side view and looks can mark theirs: "hat": { "head" }). (A picture of a play can be without it.)
  const hatOff = body.hat && p.outfit?.head && p.outfit.head !== 'none' && (!moved || src.some(row => [...body.hat.letters].some(ch => row.includes(ch)))) ? body.hat : null;
  // Letters its moves draw as others for now (pose.swap: { letter: letter }, or a function that
  // gives one as it's drawn; resetPose leaves it alone): Byte's cells going on and off, Beep's
  // battery bar running down.
  const swap = typeof p.swap === 'function' ? p.swap() : p.swap;
  // Squares its moves lay over the drawing for now (pose.patch: { col, row, rows }, or a function like that of
  // pose.swap; resetPose leaves it alone, too): rows of letters from that square of the drawing on, '.' where there
  // is nothing. For what changes its outline, as letters drawn as others can't: Almost's number, which stands in the
  // air. It is resized and mirrored with the drawing. `inks`, rows like those: the paint (ink.js) of a square that shows
  // one from somewhere else in the drawing; without one, a square keeps what is painted there as long as its letter stays.
  const patch = typeof p.patch === 'function' ? p.patch() : p.patch;
  // A light of its own that flickers ("flicker": { "every": ms, "frames": [{ letter: letter }, ...] }
  // in its body: a jack-o'-lantern's candle): every `every` ms a frame picked at random draws some
  // of its letters as others, in every look (an empty frame: as drawn). pose.swap goes over it.
  const fl = body.flicker, flicker = fl && ask(now, t => fl.frames[Math.floor(hash(Math.floor(t / fl.every), 7, 13) * fl.frames.length)]);
  // A number or a word on it ("reads" in its body: rows of its letters, left to right) is never
  // mirrored: those letters change places before the whole drawing is mirrored (Unread's number).
  const turned = body.reads && isMirrored(body, p) ? turnedRows(body.reads) : null;
  // What a person painted on that drawing ("ink": ink.js), square by square as the drawing itself.
  const grid = body.ink && (under ? inkUnder(body, profile, shown, frame) : body.ink.drawings[sized ? `${left ? 'left' : profile ? 'side' : 'front'}@${bw}x${bh}` : keyOf(body, profile, name)]);
  const grids = body.ink?.drawings, px = [], droppedHat = [];
  for (let r = 0; r < bh; r++) {
    const from = fit ? fit.rows.shown[r] : Math.min(SH - 1, Math.floor((r + 0.5) * SH / bh)), row = src[from], inks = grid?.[from];
    for (let c = 0; c < bw; c++) {
      const at = fit ? fit.cols.shown[c] : Math.min(SW - 1, Math.floor((c + 0.5) * SW / bw)), drawn = row[at];
      const laid = patch?.rows[from - patch.row]?.[at - patch.col] ?? drawn, brought = patch?.inks?.[from - patch.row]?.[at - patch.col];
      let ch = laid;
      if (ch === '.' || ch === ' ') continue;
      if (hatOff?.letters.includes(ch)) continue;
      if (turned?.[ch]) ch = turned[ch];
      if (blinkOff && ch === body.blink.letter) ch = body.blink.off;
      if (shut && shut[ch]) ch = lidOf(shut[ch]);
      else if (gaze?.[ch]) ch = lidOf(gaze[ch]);
      if (flicker?.[ch]) ch = flicker[ch];
      if (swap?.[ch]) ch = swap[ch];
      if (p.breath && r === 0 && (c === 0 || c === bw - 1)) continue;
      const layer = p.hatDrop && body.hat?.letters.includes(ch) ? droppedHat : px;
      layer.push(inks ? square(c, r, '@' + ch, brought === undefined ? inked(inks[at], ch === drawn) : inked(brought, ch === laid)) : [c, r, '@' + ch]);
    }
  }
  const slide = side && !profile ? 1 : 0;                  // squeezed when turned: the face slides toward the front
  // A clock's hands on its face (not on a side drawing of its own), showing the real time.
  // (On a picture of a play they are as long as ever, whatever its size, and go with the body.)
  const [dialW, dialH] = moved ? [W, H] : [body.art[0].length, body.art.length];
  if (body.hands && !profile) {
    const turns = p.handTurns ?? dialTurns(p.time ?? ask(now, () => Math.floor(Date.now() / 1000) * 1000));
    // (Mirrored with the whole drawing they would tell another time. So they turn the other way before that.)
    const shown = isMirrored(body, p) ? turns.map(turn => -turn) : turns;
    px.push(...clockHands({ ...body.hands, at: byBody(body.hands.at) }, bw / dialW, bh / dialH, slide, fit, shown));
  }
  const to = fit?.places || evenPlaces(bw, bh, W, H);
  const eyeCell = ([c, r]) => [to.eye(c, slide), to.row(r)];
  const eyes = sized?.eyes || eyeAt.map(eyeCell);
  const lenses = profile ? null : body.eyes.lenses?.map(at => eyeCell(byHead(at)));
  // A look can change stance (an upright animal dropping onto all fours), keeping rigid limbs.
  const legCols = (sideVariant?.legs || profile?.legs || variant?.legs || body.legs?.cols || []).map(to.col);
  // Its arms, the left side's painted one if it has a side of its own there.
  const arms = left && body.arms ? { ...body.arms, sideArt: left.arm } : body.arms, rowOn = r => clamp(to.row(byBody([0, r])[1]), 0, bh - 1);
  const armRow = arms ? rowOn(profile?.armRow ?? arms.row) : Math.round(bh / 2);
  const clothesAt = profile?.clothesRow ?? body.clothesRow;
  const clothesRow = clothesAt !== undefined ? rowOn(clothesAt) : armRow;
  const bare = hatOff && (profile ? sideVariant?.hat?.head || profile.hat?.head : variant?.hat?.head || hatOff.head);   // (its own hat off)
  // (Without one marked it is the top of the body, as wide as that: of its main drawing, on a picture of a play.)
  const ownHead = bare || (profile || body).head || (moved && headOf(profile || body)), headAt = (!bare && worn?.head)                       // a look can move it (a lid)
    || (moved ? { cols: ownHead.cols.map(c => byHead([c, 0])[0]), top: byHead([0, ownHead.top || 0])[1] } : ownHead);
  // (Where its main drawing lies in a picture of a play: the columns its clothes go by, its rows, and how many come after
  // those at rest.)
  const trunk = moved && { cols: to.cols(widthOf(profile || body, body.dress).map(c => c + moved.body[0])), rows: [to.firstRow(moved.body[1]), to.lastRow(moved.body[1] + moved.h - 1)], below: moved.below };
  const head = headAt && { cols: to.cols(headAt.cols), top: to.firstRow(headAt.top || 0) };
  // Where its back is in the side view (the jetpack straps on there).
  const back = profile?.back && { col: to.col(profile.back.col), top: to.firstRow(profile.back.rows[0]), bottom: to.lastRow(profile.back.rows[1]) };
  // Where each arm starts: its row, how far in, and in the side view the near one's column. (One of another width than
  // the first arm keeps its middle there, on whole squares; the painted one's column is its own.)
  const armCol = profile?.armCol !== undefined ? to.col(profile.armCol) : undefined, inView = arms && armsInView(arms, side, p.face);
  // (Where they differ, one that begins above the body or below it stays there. Alike they're held at its edge.)
  const place = arm => {
    const key = left && arm.which === 'side' ? 'leftArm' : arm.key, row = rowOfArm(arms, arm, profile?.armRow), named = profile?.art && (profile.armRow !== undefined || (arm.which === 'side' && arms.side?.row !== undefined)) ? profile : body;
    return { ...arm, inks: grids?.[key], row: rowOn(row) + (differ(arms) ? rowsOut(row, Math.max(H, named.art.length)) : 0), inset: arm.at ? to.inset(arm.at) : [0, 0] };
  };
  const shoulders = inView ? { L: place(inView.L), R: place(inView.R), differ: differ(arms) } : { L: { row: armRow, inset: [0, 0] }, R: { row: armRow, inset: [0, 0] } };
  if (inView && armCol !== undefined) shoulders.R.col = nearColumn(arms, shoulders.R, profile, to.col);
  // Its neck in the side view: where its head is (areas [left, right, bottom]: those columns,
  // from above the drawing down to that row), the joint the head turns around, and how far it
  // turns (degrees) and drops (rows) at a full nod. A front drawing can have one too ("neck" in
  // its body), to tilt its head to one side or the other (pose.nod 1 or -1: a dog that wonders).
  const nk = profile ? sideVariant?.neck || profile.neck : !side && (variant?.neck ?? body.neck);
  const neck = nk && { areas: nk.head.map(to.area), pivot: to.point(nk.pivot), turn: nk.turn * Math.PI / 180, drop: nk.drop * bh / H };
  // Little drawings its skin adds ("extra"): each keeps its own shape,
  // placed where its [col, row] lands when the body is resized. Its own "behind" drawings (in its
  // body, side view or a look) are placed the same way, behind everything: a cape hanging down
  // past its legs, a halo around its head (they may start left of the drawing). word: how their keys
  // begin, if somebody can paint on them (ink.js).
  const drawings = (list, at = to.col, word = null, start = 0) => (list || []).flatMap(([c0, r0, rows], i) => {
    const inks = word && grids?.[`${word}.${start + i}`];
    return rows.flatMap((line, k) => [...line].flatMap((ch, j) => (ch === '.' ? [] : [square(at(c0) + j, to.row(r0) + k, '@' + ch, inks?.[k]?.[j])])));
  });
  const adds = p.extra?.[profile ? 'side' : 'front'], beside = c => Math.round(to.middle(c));
  const extra = moved ? drawings(adds?.map(([c, r, rows]) => [...byHead([clamp(c, 0, moved.w - 1), r]), rows]), beside) : drawings(adds);
  // A look with all of that in its drawing says "hanging": false: then neither what hangs behind the body nor
  // its parts that swing (careful.js) are drawn beside it.
  const hangs = worn?.hanging !== false, { word, list } = behindShown(body, viewOf(body, profile), name || '');
  const behind = p.behindTurns ? [] : drawings(list, beside, word), behindLimbs = [];
  if (p.behindTurns) {
    for (const [i, part] of list.entries()) {
      const [c, r, rows] = part, turn = p.behindTurns[i];
      const x = beside(c), y = to.row(r);
      if (!turn?.angle) {
        behind.push(...drawings([part], beside, word, i));
        continue;
      }
      const inks = grids?.[`${word}.${i}`], n = rows.length, w = Math.max(...rows.map(row => row.length)), px = [];
      for (let k = 0; k < n; k++) for (let j = 0; j < rows[k].length; j++) limbSquare(px, j, k, rows, inks, k, rows[k].length, false);
      const pivot = [beside(turn.at[0]), to.row(turn.at[1])];
      behindLimbs.push({ w, n, px, pivot, ox: x - pivot[0], oy: y - pivot[1], angle: turn.angle, layer: 'back' });
    }
  }
  // Splayed legs (a crab's): the row of their hips, and each leg's length (see legLimbs).
  const splayAt = profile ? profile.splay : body.legs?.splay;
  const splay = splayAt && { hip: to.row(splayAt.hip), reach: splayAt.reach };
  // Its tail in the side view. A side variant can move it (a dog sitting has it on the ground)
  // or leave it out ("tail": false, when its drawing has the tail in it).
  const tailAt = profile?.tail && sideVariant?.tail !== false && { ...profile.tail, ...sideVariant?.tail,
    tip: profile.tail.tip && { ...profile.tail.tip, ...sideVariant?.tail?.tip } };
  const tailKey = (word, own) => (own ? `${left ? `leftT${word.slice(1)}` : word}.${name}` : word);          // (as ink.js names them)
  const tail = tailAt && { ...tailAt, at: to.point(tailAt.at), inks: grids && [tailKey('tail', sideVariant?.tail?.art), tailKey('tailTip', sideVariant?.tail?.tip?.art)].map(key => grids[key]) };
  return { px, bw, bh, W, H, profile, look: artOf(body, profile, shown), fit, places: to, eyes, eyelids: worn?.eyelids, lenses, eyeStyle: body.eyes.style || 'pupil', eyeDef, clothesRow, trunk, shoulders, head, back, legCols, neck, extra, behind, behindLimbs, droppedHat, hangs, splay, tail,
    arms: (sideVariant || variant)?.arms === false ? null : arms || null,
    legs: left && body.legs ? { ...body.legs, sideArt: left.leg } : body.legs, legTag: '@legs', left: !!left };
}

// ---------- resizing ----------
// Where what a design names in squares of its drawing (w by h) goes when that is drawn bw by bh.
// Evenly spread, each kind of thing has a rounding of its own. (eye(c, slide): the first column of an eye
// that starts at column c, on a face that slides that far.) A drawing resized with care has a map of its own.
function evenPlaces(bw, bh, w, h) {
  const row = r => Math.round(r * bh / h), left = c => Math.round(c * bw / w), middle = c => (c + 0.5) * bw / w - 0.5;
  const col = c => clamp(Math.round(middle(c)), 0, bw - 1);
  return { row, left, middle, col, eye: (c, slide) => clamp(left(c) + slide, 0, bw - 2), cols: list => list.map(col), firstRow: row, lastRow: row,
    inset: n => [left(n), left(n)], point: ([c, r]) => [c * bw / w, r * bh / h],
    area: ([c0, c1, r1]) => [left(c0), left(c1 + 1) - 1, row(r1 + 1) - 1] };
}
// Where the middle of a square of its drawing is on it, whole or between two: in pixels from its middle
// and its feet. [col, row] is named in a drawing of `size` ([w, h]), or in the look it has on; p: its
// pose, with its view, the way it faces and its shape. Evenly spread it goes by the shape alone, and is
// mirrored where a design has a side view or a front that faces a way. Resized with care it's the place
// that square is drawn at now.
export function squareAt(design, p, now, cell, size) {
  const { body } = design;
  if (body.fit === 'careful') {
    // (Nobody sees this drawing: no letters are swapped for it, nothing is laid over it, and no clock is read. Each square asked for
    // makes one, 0.02 ms for the largest drawing: a few in a frame are fine, hundreds aren't.)
    const drawn = bodyNow(design, { ...p, swap: null, patch: null, time: 0 }, now), { L0, top } = placeOf(p, drawn), [c, r] = carefulSquare(drawn, cell, size);
    return [isMirrored(body, p) ? -(L0 + c) : L0 + c, top + r];
  }
  const { bw, bh } = p, [col, row] = cell, [w, h] = size, x = -Math.floor(bw / 2) + (col + 0.5) * bw / w;
  const mirrored = p.face < 0 && ((p.view === 'side' && !!body.side) || body.faces === 'right');
  return [mirrored ? -x : x, (p.sit ? -1 : -(p.leg + 1)) - bh + 1 + (row + 0.5) * bh / h];
}

// The side view of a body whose two sides differ, facing left ("left" in its side view: { "art",
// "behind", "arm", "leg", "sized", "variants" }, all drawn facing right like the others and mirrored
// with them). Where things are (its legs, arm, back, neck, head) and its tail are the side view's;
// what's drawn is the left side's own or nothing: a look, a size or a cape it has no drawing for
// never shows the right side's. Then a look and a size show the left side's plain drawing, and an
// arm, a leg or what hangs from it is the one the front view has.
const leftSides = new WeakMap();
function leftSide(side) {
  if (!leftSides.has(side)) leftSides.set(side, { ...side, behind: undefined, sized: undefined, variants: undefined, hanging: undefined, ...side.left });
  return leftSides.get(side);
}

// A clock's hands ("hands": { "at": [col, row], "letter", "hour", "minute" } in its body): they
// turn around the hub at [col, row] of its drawing with the real time of day, the hour hand
// `hour` and the minute hand `minute` of its pixels long, drawn in palette letter `letter` as
// part of the body (so its eyes and clothes go over them). kx, ky: how much the drawing is
// resized; shift: how far its face slides when it's squeezed turning; fit: where its squares went, if
// it's resized with care. The two hands can also be posed separately.
function clockHands({ at: [c, r], letter, hour, minute }, kx, ky, shift, fit, [hourTurn, minuteTurn]) {
  const cx = (c + 0.5) * kx - 0.5 + shift, cy = (r + 0.5) * ky - 0.5, tag = '@' + letter;
  // The pixel at dx, dy from the hub.
  const at = (dx, dy) => (fit ? [fit.cols.at(c + dx) + shift, fit.rows.at(r + dy)] : [cx + dx * kx, cy + dy * ky]).map(Math.round), hub = at(0, 0);
  const px = [[...hub, tag]];
  for (const [turn, length] of [[hourTurn, hour], [minuteTurn, minute]]) {
    const a = turn * 2 * Math.PI;
    px.push(...linePx(...hub, ...at(Math.sin(a) * length, -Math.cos(a) * length), tag));
  }
  return px;
}

// A look with the moving cells of its idle animation taken from the frame (see artBody): the
// cells that differ between the cycle's frames, front or side. Worked out once per look and frame,
// and again when the frames are other ones (a drawing somebody is changing).
const underArts = new WeakMap();
const fromFrame = (frames, mine, r, c) => mine[r]?.[c] !== undefined && frames.some(f => f[r]?.[c] !== frames[0][r]?.[c]);
function keptUnder(body, profile, art) {
  const frames = body.cycle.variants.map(name => artOf(body, profile, name)), kept = underArts.get(art);
  if (kept?.frames.length === frames.length && kept.frames.every((f, i) => f === frames[i])) return kept;
  const fresh = { frames, made: new Map(), inks: new Map() };
  underArts.set(art, fresh);
  return fresh;
}
function underCycle(body, profile, look, frame) {
  const art = artOf(body, profile, look), mine = artOf(body, profile, frame), { frames, made } = keptUnder(body, profile, art);
  if (!made.has(mine)) made.set(mine, art.map((row, r) => [...row].map((ch, c) => (fromFrame(frames, mine, r, c) ? mine[r][c] : ch)).join('')));
  return made.get(mine);
}
// The paint of that: each square's from the drawing it was taken from, or none where that one has no grid. Kept for the
// grids it was made of (another skin of the same design has others).
function inkUnder(body, profile, look, frame) {
  const [over, step] = [look, frame].map(name => body.ink.drawings[keyOf(body, profile, name)]);
  if (!over && !step) return undefined;
  const art = artOf(body, profile, look), mine = artOf(body, profile, frame), { frames, inks } = keptUnder(body, profile, art), last = inks.get(mine);
  if (last?.over === over && last?.step === step) return last.grid;
  const grid = art.map((row, r) => [...row].map((ch, c) => (fromFrame(frames, mine, r, c) ? step : over)?.[r]?.[c]));
  inks.set(mine, { over, step, grid });
  return grid;
}

// ---------- eyes ----------
// notch: Clawd's single dark pixels. pupil: a white 2 x 2 eye with a dark pupil, for bodies
// whose colors would hide a dark dot. block: a flat eye, a row of `w` pixels (2 by default)
// in white with the iris at the inner end; looking left or right moves the iris, a blink closes it with the "lid" color. none: the eyes are part of
// the drawing (a ghost's, a duck's) and don't move or blink. A pupil's
// white and its pupil, and a notch, can take colors too (white, iris: glowing evil eyes); a
// notch with a "glow" color is two pixels tall, that color on top. bead: a plush toy's shiny eye,
// `w` x `h` (2 x 3 by default) in the skin's eye color (or "iris") with a shine ("white") in its top
// corner: the whole eye moves a pixel to look around, wide it's a row taller, shut it's a line (in
// the "lid" color, if it has one: on dark fur a dark line wouldn't show). shades: what its sunglasses are made of
// (sunglasses.js), black if nobody says. aside(c, w, dx): how far an eye
// (or its iris) `w` wide at column c goes aside when it's to go dx. lids: what each eye shuts with where the look says
// so, "" for one that shuts as usual. inks: the paint each eye of a block lies on (block.js).
function drawEyes(style, eyes, p, { put, top, bottom, aside = (c, w, dx) => dx, def = {}, lids = [], inks = [] }) {
  const closed = p.blink || p.eyes === 'closed' || p.eyes === 'sleep';
  if (!eyes.length || (style === 'none' && !p.glasses)) return;
  const bw = def.w || 2;
  if (p.glasses) {
    const w = style === 'pupil' ? 2 : style === 'block' || (style === 'bead' && bw > 2) ? bw : 1;   // a wide eye gets a wide lens
    for (const [ec, er] of eyes) for (let c = ec - 1; c <= ec + w; c++) for (const r of [er, er + 1]) put(c, r, def.shades || '#121212');
    if (eyes.length > 1) for (let c = eyes[0][0] + w + 1; c <= eyes[1][0] - 2; c++) put(c, eyes[0][1], def.shades || '#2E2E2E');
    for (const [ec, er] of eyes) put(ec - 1, er, '#C4E8FF');
    return;
  }
  if (style === 'block') {
    const white = def.white || WHITE, iris = def.iris || '#1A1A1A';
    eyes.forEach(([ec, er], i) => {
      if (closed) { for (let dc = 0; dc < bw; dc++) put(ec + dc, er, lids[i] || def.lid || 'C'); return; }
      const inner = i === 0 ? bw - 1 : 0;
      const at = aside(ec, 1, p.eyes === 'left' ? 0 : p.eyes === 'right' ? bw - 1 : inner);
      for (let dc = 0; dc < bw; dc++) put(ec + dc, er, dc === at ? iris : white);
    });
    return;
  }
  if (style === 'pupil') {
    eyes.forEach(([ec, er], i) => {
      if (closed) { put(ec, er + 1, 'E'); put(ec + 1, er + 1, 'E'); return; }
      for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(ec + dc, er + dr, def.white || WHITE);
      const look = { left: [0, 1], right: [1, 1], up: [i === 0 ? 1 : 0, 0], down: [i === 0 ? 1 : 0, 1], wide: [i === 0 ? 1 : 0, 0] }[p.eyes] || [i === 0 ? 1 : 0, 1];
      put(ec + aside(ec, 1, look[0]), er + look[1], def.iris || 'E');
    });
    return;
  }
  if (style === 'bead') {
    const h = def.h || 3, [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[p.eyes] || [0, 0];
    const eye = def.iris || 'E', top0 = p.eyes === 'wide' ? -1 : 0;
    for (const [i, [ec, er]] of eyes.entries()) {
      if (closed) { for (let dc = 0; dc < bw; dc++) put(ec + dc, er + Math.floor(h / 2), lids[i] || def.lid || eye); continue; }
      const x = ec + aside(ec, bw, dx);
      for (let r = top0; r < h; r++) for (let c = 0; c < bw; c++) put(x + c, er + dy + r, r === top0 && c === 0 ? def.white || WHITE : eye);
    }
    return;
  }
  const look = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[p.eyes] || [0, 0];
  const notch = def.iris || 'E';
  for (const [i, [ec, er]] of eyes.entries()) {
    if (closed) put(ec, er, lids[i] || 'C', inks[i]);
    else if (p.eyes === 'wide') { put(ec, er, notch); if (er - 1 >= top) put(ec, er - 1, def.glow || notch); }
    else {
      const c = ec + aside(ec, 1, look[0]), r = clamp(er + look[1], top, bottom);
      put(c, r, notch);
      if (def.glow && r - 1 >= top) put(c, r - 1, def.glow);
    }
  }
}

// ---------- legs ----------
const kickOf = now => ask(now, t => Math.floor(t / 90) % 2);   // which way they kick now: 0 or 1
function drawLegs(p, { cols, bottom, leg, now, put }) {
  const mode = p.legs || 'stand';
  if (mode === 'none' || leg === 0 && !p.sit) return;
  if (p.sit) {                                 // legs hang over the edge and swing now and then
    cols.forEach((c, i) => {
      put(c, 0);
      if (ask(now, t => Math.sin(t / 520 + i * 1.9) < 0.55)) put(c, 1);
    });
    return;
  }
  const half = cols.length / 2;
  let feet = cols.map(() => 0);
  if (mode === 'walkB') feet = cols.map((_, i) => (i < half ? -1 : 1));
  else if (mode === 'spread') feet = cols.map((_, i) => (i < half ? -2 + i : 1 + i - Math.ceil(half)));
  else if (mode === 'kick') feet = kickOf(now) ? cols.map((_, i) => (i < half ? -2 : 2)) : cols.map((_, i) => (i < half ? 1 : -1));
  for (let k = 1; k <= leg; k++) {
    const r = bottom + k, foot = k === leg;
    cols.forEach((c, i) => put(c + (foot ? feet[i] : 0), r));
  }
}

// ---------- block limbs ----------
// A block limb is a rectangle `w` wide and `n` long that hangs down from its pivot (its joint).
// Its pixels are listed across it (j) and along it (k), and drawn from (ox, oy) relative to the
// pivot. Angle 0 points down; positive angles turn it clockwise, which for the left arm is
// outward. At right angles it lands exactly on the pixel grid.
const QUARTER = Math.PI / 2;
// How far each arm pose turns the left arm out from hanging down; the right arm mirrors it.
const ARM_ANGLE = { side: 0, down: 0, hold: QUARTER, reach: QUARTER * 1.5, up: Math.PI, head: Math.PI * 0.85, crossed: -QUARTER,
  forward: QUARTER };   // held out in front (seen side-on; from the front only its end shows)

// The arms swing back and forth while it walks in profile, opposite to the legs.
const armSwing = p => (p.legs === 'walk' ? -0.45 * Math.sin(p.stride || 0) : p.legs === 'walkA' ? -0.35 : p.legs === 'walkB' ? 0.35 : 0);

// An arm that was drawn going up ("lift": arms.js) stays as it is at rest in every pose, only higher: turned, what it holds
// would be upside down. (Down and folded it's as it is at rest.)
// It is drawn behind the body, or over it with "layer": "front" in its design's arms (a panda's, black on its white belly).
function armLimb(pose, which, { L0, R0, ar, width: w, length: n, sleeve, swing, at, layer, side, rest, lift, rows, inks, tag: own, handTag, front }) {
  if (pose === 'side' && rest) pose = rest;             // its own resting pose ("rest": "forward": held out in front)
  if (pose === 'none' || pose === 'back') return null;
  const left = which === 'L', crossed = !lift && pose === 'crossed';
  if (crossed) n = Math.min(n, R0 - L0 + 1 + w / 2);   // folded arms stay in front of the body
  const endOn = !lift && pose === 'forward' && !side;   // held out toward you: only the end of the hand shows
  if (endOn) { n = w; sleeve = 0; }
  // A number is an angle of its own (a sword swing). Folded arms seen side-on point forward
  // across the chest, not back past it.
  const angleOf = pose => (typeof pose === 'number' ? pose : crossed && side ? QUARTER : ARM_ANGLE[pose] ?? 0);
  const out = lift ? angleOf(rest) : angleOf(pose), up = lift && pose !== 'down' && pose !== 'crossed' ? liftOf(angleOf(pose), out) : 0;
  const angle = endOn ? 0 : (left ? 1 : -1) * out + (!lift && (pose === 'side' || pose === 'down') ? swing : 0);
  // The pivot is the middle of the arm's top square, just outside the body (or where the side view says).
  const pivot = [at ?? (left ? L0 - w / 2 : R0 + 1 + w / 2), ar + w / 2 - up];
  const px = [];
  for (let k = 0; k < n; k++) for (let j = 0; j < w; j++) {
    if (rows) limbSquare(px, j, k, rows, inks, k, w, left);
    else px.push([j, k, k < sleeve ? own : handTag]);
  }
  const limb = { kind: 'arm', which, w, n, px, pivot, ox: -w / 2, oy: -w / 2, angle, sleeve, layer: crossed || front ? 'front' : layer || 'back' };
  limb.hand = cellAt(limb, 0, n - 0.5 - w / 2);         // the middle of its last row
  return limb;
}

// Something gripped in a block hand (a sword) is part of the arm: its handle sits in the fist and
// it turns with the arm. Its drawing (in ITEMS) points up from the handle at
// (0, 0); in the hand it points forward from the fist (outward, seen from the front), turned on
// by `wrist` (radians, toward the front). Upright, it keeps the turn it has with the arm hanging
// down, wherever the arm goes (a spear carried upright). An item that goes in front ("front": a
// shield) is drawn over the body while the arm is lowered, and behind it once the arm is raised.
function gripLimb(arm, item, which, wrist, upright) {
  if (!item) return null;
  const art = item.px, flip = which === 'L' ? -1 : 1, px = art.map(([c, r, t]) => [flip * c, r, t]);
  const cs = px.map(q => q[0]), rs = px.map(q => q[1]), c0 = Math.min(...cs), r0 = Math.min(...rs);
  const y = arm.n - arm.w, cos = Math.cos(arm.angle), sin = Math.sin(arm.angle);   // y: the middle of the fist, along the arm
  const front = item.front && Math.abs(arm.angle) <= QUARTER + 1e-6;
  return { kind: 'item', which, w: Math.max(...cs) - c0 + 1, n: Math.max(...rs) - r0 + 1, px: px.map(([c, r, t]) => [c - c0, r - r0, t]),
    pivot: [arm.pivot[0] - y * sin, arm.pivot[1] + y * cos], ox: c0 - 0.5, oy: r0 - 0.5,
    angle: (upright ? 0 : arm.angle) + flip * (QUARTER + wrist), layer: front ? 'front' : arm.layer };
}

// An item by name: one of the design's own ("items": { "spear": { "art": rows of its palette
// letters, pointing up, "grip": [col, row] where the hand holds it, "front" } }, so its skins
// color it), or one from ITEMS. As { px, front }, worked out once per item. `mirrored`: it will be
// drawn mirrored (in its left hand, or facing left), so what's written on it ("reads": [col, row,
// cols, rows] of its drawing) is turned round first and reads the right way (the λ on a flag).
const itemCache = new WeakMap();
export function itemArt(design, name, mirrored = false) {
  const own = design.items?.[name];
  if (!own) return ITEMS[name] ? { px: ITEMS[name] } : null;
  if (!itemCache.has(own)) {
    const [gc, gr] = own.grip || [0, 0];
    const cells = place => own.art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[place(c, r) - gc, r - gr, '@' + ch]])));
    const [c0, r0, cols, rows] = own.reads || [0, 0, 0, 0];
    const turned = (c, r) => (c >= c0 && c < c0 + cols && r >= r0 && r < r0 + rows ? 2 * c0 + cols - 1 - c : c);
    itemCache.set(own, [false, true].map(turn => ({ px: cells(turn ? turned : c => c), front: !!own.front })));
  }
  return itemCache.get(own)[mirrored ? 1 : 0];
}

// Block legs hang from the hips. Walking in profile swings them back and forth with the stride
// (p.stride); the old walkA/walkB steps tilt them a little; spread turns them apart, a kick
// swings them in turn, and sitting lets them hang over the edge. pose.legsTurn (radians) turns all of them on
// top of that, as pose.tail does a tail: legs that stay upright under a body bent forward. pose.legTurns has a number
// for each instead, for those it says one of. (Not splayed ones, and not legs that aren't blocks.)
//
// Splayed legs (a crab's, "splay": { "hip": row, "reach": [...] }) come out of the body at the
// hip row and reach out and down to the ground, each as long as its reach says, its foot on the
// side the reach's sign says (- left, + right; turned, + is forward). The lower the body, the
// flatter they spread, so crouching or sitting splays them out. Walking lifts them in turn.
//
// "art" can also be a list of drawings, one for each leg (a spider in eight different socks):
// each is drawn as it is, while a single drawing is mirrored for the legs on the right.
// key, grids: how paint names that drawing, or a list's (key.0, key.1, ...), and all grids (ink.js).
function legLimbs(p, { cols, bottom, leg, now, side, w, foot, footRows, splay, art, give, alike = false, key, grids }) {
  const mode = p.legs || 'stand';
  if (mode === 'none' || (leg === 0 && !p.sit && !splay)) return [];
  const half = cols.length / 2, kick = mode === 'kick' ? kickOf(now) : 0, amp = side ? 0.5 : 0.12;
  return cols.flatMap((c0, i) => {
    if (p.legHide === i) return [];
    let angle = 0, n = p.sit ? Math.max(1, leg) : leg, pivotY = p.sit ? 0 : bottom + 1;
    if (mode === 'walk' && !splay) angle = amp * Math.sin((p.stride || 0) + (i % 2) * Math.PI);
    else if (mode === 'walkA') angle = i % 2 ? amp : -amp;
    else if (mode === 'walkB') angle = i % 2 ? -amp : amp;
    else if (mode === 'kick') angle = (i + kick) % 2 ? 0.5 : -0.5;
    else if (mode === 'spread') angle = i < half ? 0.3 : -0.3;
    if (!splay) angle += (p.legTurns?.[i] ?? p.legsTurn) || 0;
    if (splay) {
      const reach = splay.reach[i % splay.reach.length];
      n = Math.abs(reach); pivotY = splay.hipY + splay.down;
      const lift = mode === 'walk' ? 0.45 * Math.max(0, Math.sin((p.stride || 0) + (i % 2) * Math.PI)) : 0;   // half of them up, half down
      angle += -Math.sign(reach) * (Math.acos(clamp(-splay.hipY / n, 0, 1)) + lift);
    }
    const each = Array.isArray(art?.[0]), px = [], drawn = each ? art[i % art.length] : art, inks = grids?.[each ? `${key}.${i % art.length}` : key];
    for (let k = 0; k < n; k++) for (let j = 0; j < w; j++) {
      if (drawn) limbSquare(px, j, k, drawn, inks, legRow(drawn, k, n, give), w, !alike && !each && i >= half);   // (alike: none mirrored)
      else px.push([j, k, k >= n - footRows ? foot : '@legs']);
    }
    return [{ kind: 'leg', w, n, px, pivot: [c0 + w / 2, pivotY], ox: -w / 2, oy: 0, angle, footRows, layer: 'back' }];
  });
}

// The row of a leg's drawing at row k of a leg n long. One row can give ("give" in its legs: that
// row's number): a longer leg repeats it, a shorter one leaves rows out from there up, so the foot
// stays whole at the end however long the leg is (the hut's chicken legs, which stretch as tall as
// it likes). Without it the drawing runs from the hip down and its last row repeats.
const legRow = (art, k, n, give) => (give === undefined ? k : k >= n - (art.length - 1 - give) ? art.length - n + k : Math.min(k, give));

// A tail ("tail" in the side view: { "at": [col, row], "art": [...], "angle" }) is a block limb
// behind the body, drawn from its texture (rows from the root out, "." for none) and turning at
// its root: the middle of its first square sits at [col, row] of the side drawing, and it points
// "angle" degrees from hanging down toward the back. pose.tail turns it further (radians: a wag),
// walking makes it bob a little, and leaning its back on a wall (the back arm against it, the
// other crossed) it keeps it down, out of the wall. A tail in two pieces, like a cat's, has a
// "tip": { "art", "angle" } that goes on from the end of the first piece, turned "angle" degrees
// further. Returns the pieces.
function tailLimb(tail, p, L0, top) {
  const piece = (art, inks, pivot, angle) => {
    const w = art[0].length, n = art.length, px = [];
    for (let k = 0; k < n; k++) for (let j = 0; j < w; j++) limbSquare(px, j, k, art, inks, k, w, false);
    return { kind: 'tail', w, n, px, pivot, ox: -w / 2, oy: -w / 2, angle, layer: 'back' };
  };
  const bob = p.legs === 'walk' ? 0.12 * Math.sin(2 * (p.stride || 0)) : 0;
  const lean = p.armL === 'none' && p.armR === 'crossed' ? -Math.PI / 2 : 0;
  const [ink, tipInk] = tail.inks || [], root = piece(tail.art, ink, [L0 + tail.at[0], top + tail.at[1]], (tail.angle ?? 90) * Math.PI / 180 + (p.tail || 0) + bob + lean);
  if (!tail.tip) return [root];
  // The tip starts on the root piece's last square, so the bend has no gap.
  const reach = root.n - root.w, end = [root.pivot[0] - reach * Math.sin(root.angle), root.pivot[1] + reach * Math.cos(root.angle)];
  return [root, piece(tail.tip.art, tipInk, end, root.angle + (tail.tip.angle ?? 0) * Math.PI / 180)];
}

// A block limb drawn from its texture ("art" in "arms" or "legs": rows of palette letters from
// the top down, as wide as the limb; "artR" for a right arm that differs): puts its square at column j,
// row k into px, with the letter of its row `from` and the paint on that very square (inks: the grid over
// the drawing, if it has one). The other side's limb is the mirror image. A "." is
// nothing: the gap in a crab's open claw. So is a drawing with no rows: a limb that isn't there.
function limbSquare(px, j, k, rows, inks, from, w, mirrored) {
  if (!rows.length) return;
  const r = Math.min(from, rows.length - 1), c = mirrored ? w - 1 - j : j;
  if (rows[r][c] !== '.') px.push(square(j, k, '@' + rows[r][c], inks?.[r]?.[c]));
}

// The pixel cell at a point given relative to the limb's pivot before turning.
function cellAt(limb, x, y) {
  const cos = Math.cos(limb.angle), sin = Math.sin(limb.angle);
  return [Math.floor(limb.pivot[0] + x * cos - y * sin + 1e-9), Math.floor(limb.pivot[1] + x * sin + y * cos + 1e-9)];
}
// Every pixel of a limb at a right angle, on the grid; null at other angles.
function exactCells(limb) {
  const q = limb.angle / QUARTER;
  if (Math.abs(q - Math.round(q)) > 1e-6) return null;
  return approxCells(limb);
}
function approxCells(limb) {
  return limb.px.map(q => { const at = cellAt(limb, q[0] + 0.5 + limb.ox, q[1] + 0.5 + limb.oy); return square(at[0], at[1], q[2], q[3]); });
}
// Turned to face left: the limb flips around the body's middle and turns the other way.
function mirrorLimb(limb) {
  return { ...limb, pivot: [-limb.pivot[0], limb.pivot[1]], ox: -limb.ox - limb.w, angle: -limb.angle, px: limb.px.map(q => square(limb.w - 1 - q[0], q[1], q[2], q[3])) };
}

// The head, turned at the neck by p.nod (0..1): every pixel in the head's areas (with whatever
// sits on it) and its hat leaves the body and becomes one block that turns around the joint and
// drops. (What lies too far out stays where it is: beside a small look of a large body, something its skin adds
// can be thousands of pixels away, and the canvas a block is drawn on would be as large.)
// Tipped up (less than 0) it lifts off the body at the front of its neck. So there the neck's lowest two rows stay with the body, too.
const NECK = 2;
function headLimb(out, hatPx, neck, nod, L0, top) {
  const inHead = q => isNear(q) && (hatPx.has(q) || neck.areas.some(([c0, c1, r1]) => q[0] >= L0 + c0 && q[0] <= L0 + c1 && q[1] <= top + r1));
  const head = out.filter(inHead);
  if (!head.length) return null;
  const rest = out.filter(q => !inHead(q));
  out.length = 0; out.push(...rest);
  if (nod < 0) {
    const under = new Set(rest.map(q => q[0] + ',' + q[1]));
    out.push(...head.filter(q => neck.areas.some(([c0, c1, r1]) => q[0] >= L0 + c0 && q[0] <= L0 + c1 && q[1] <= top + r1 && q[1] > top + r1 - NECK && under.has(q[0] + ',' + (top + r1 + 1)))));
  }
  const cs = head.map(q => q[0]), rs = head.map(q => q[1]), c0 = Math.min(...cs), r0 = Math.min(...rs);
  const jx = L0 + neck.pivot[0], jy = top + neck.pivot[1];
  return { kind: 'head', w: Math.max(...cs) - c0 + 1, n: Math.max(...rs) - r0 + 1, px: head.map(([c, r, t, ink]) => square(c - c0, r - r0, t, ink)),
    pivot: [jx, jy + nod * neck.drop], ox: c0 - jx, oy: r0 - jy, angle: nod * neck.turn, layer: 'front' };
}

// ---------- packs ----------
function jetpack(p, now, { L0, top, bottom, put }) {
  // A pack flush against its back, as tall as the body, with two nozzles underneath.
  const rows = bottom - top + 1;
  for (let i = 0; i < rows; i++) {
    const shade = i === 0 ? [METAL.hi, METAL.mid, METAL.mid] : i === rows - 1 ? [METAL.low, METAL.low, METAL.low] : [METAL.mid, METAL.mid, METAL.dark];
    shade.forEach((col, j) => put(L0 - 3 + j, top + i, col));
  }
  put(L0, top + 1, METAL.strap); put(L0, bottom, METAL.strap);
  put(L0 - 3, bottom + 1, METAL.nozzle); put(L0 - 1, bottom + 1, METAL.nozzle);
  if (p.flame > 0) {
    const t = ask(now, t => Math.floor(t / 70));
    for (const c of [L0 - 3, L0 - 1]) {
      const len = clamp(p.flame - (hash(c, 7, t) < 0.5 ? 1 : 0), p.flame > 1 ? 1 : 0, 3);
      for (let k = 0; k < len; k++) put(c, bottom + 2 + k, FLAME[k]);
    }
  }
}

// The first jetpack, kept unchanged so it can be compared with the new one. Its tanks bend
// when it tilts, because only the top two rows lean.
function legacyJetpack(p, now) {
  const px = [];
  for (let r = 0; r < 4; r++) for (let c = 3; c <= 14; c++) px.push([c, r, '@body']);
  const EYES = { center: [0, 1], left: [-1, 1], right: [1, 1], up: [0, 0] };
  if (p.blink) px.push([5, 1, 'C'], [12, 1, 'C']);
  else { const [dx, row] = EYES[p.eyes] || EYES.center; px.push([5 + dx, row, 'E'], [12 + dx, row, 'E']); }
  for (const x0 of [1, 15]) for (let r = 0; r <= 3; r++) {
    px.push([x0, r, r === 0 ? '#B5BDC6' : r === 3 ? '#6B737C' : '#C9D1D9']);
    px.push([x0 + 1, r, r === 3 ? '#5C636B' : '#9AA3AD']);
  }
  const old = p.tilt ? [p.tilt, p.tilt, 0, 0] : null;
  if (old) for (const q of px) if (q[1] <= 3) q[0] += old[clamp(q[1], 0, 3)] || 0;
  if (p.flying) [4, 6, 11, 13].forEach((c, i) => { px.push([c, 4, '@body']); if (Math.sin(now / 520 + i * 1.9) < 0.55) px.push([c, 5, '@body']); });
  else for (const c of [4, 6, 11, 13]) px.push([c, 4, '@body']);
  for (const c of [1, 2, 15, 16]) px.push([c, 4, '#4A5058']);
  if (p.flame > 0) {
    const t = Math.floor(now / 70);
    for (const c of [1, 2, 15, 16]) {
      const len = clamp(p.flame - (hash(c, 7, t) < 0.5 ? 1 : 0), p.flame > 1 ? 1 : 0, 3);
      for (let k = 0; k < len; k++) px.push([c, 5 + k, FLAME[k]]);
    }
  }
  const mapped = px.map(([c, r, t]) => [c - 9, r - 5, t]);
  return { px: mapped, hand: { L: [-8, -3], R: [7, -3] }, top: -5, bottom: -2, L0: -6, R0: 5, hatTop: -5 };
}

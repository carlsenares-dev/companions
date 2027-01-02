// Medusa's still life (engine/abilities/stonestill.js) by itself, on a pretend screen: whoever it is for is struck once, wherever they stand; each way it
// can go is played; it is only as dark as it may be, and nothing flickers; and cut short at any moment it leaves nothing behind. And the stone
// itself (petrify.js), on everybody there is.
//   node --test tools/ultra-medusa.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoundsCanvas, BoundsContext } from './lib/bounds-canvas.mjs';
import { designs, ids } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

globalThis.document = { createElement: () => new BoundsCanvas() };
const { makeStage, crooked, props, cast, fx, ability, loadAbilities, env, Cancelled } = await import('./lib/pretend-stage.mjs');
const { rigOf, spanOf } = await import('../engine/companion.js');
const { colorOf } = await import('../engine/pixels.js');
const { clearProps, drawStage, drawStageFront } = await import('../engine/stage.js');
const { startRun } = await import('../engine/core.js');
const { skinsFor } = await import('../engine/skins.js');
const { petrify } = await import('../engine/abilities/petrify.js');
const { veiled, unveiled } = await import('../engine/abilities/veiled.js');
const { lightness } = await import('../engine/color.js');
const { setShape } = await import('../engine/companion.js');
const skin = testDesign('gardener');
await loadAbilities({ ...designs, [skin.id]: skin });
const move = ability('stonestill');

// What is drawn on the screen itself: its rectangles ([x, y, w, h, color, alpha]), since the frame began.
const NIGHT = '#0C1311';
let painted = [];
class Watched extends BoundsContext {
  fillRect(x, y, w, h) { if (!this.matrix[1] && !this.matrix[2]) painted.push([...this.box(x, y, w, h), this.fillStyle, this.globalAlpha]); super.fillRect(x, y, w, h); }
  // (What was made for another kind of canvas counts as nothing here. Pieces of the dark come as one picture over all of the screen.)
  drawImage(image, ...to) {
    if (!image.getContext('2d').bounds) return;
    if (to.length === 4 && to[2] >= 0.9 * env.W && to[3] >= 0.9 * env.H) painted.push([...to, NIGHT, this.globalAlpha]);
    super.drawImage(image, ...to);
  }
  reset() { painted = []; super.reset(); }
}
class Screen extends BoundsCanvas { constructor() { super(); this.ctx = Object.preventExtensions(new Watched(this)); this.width = this.height = 300; } }

const SIZES = { '1920 by 1080': { w: 384, h: 216, s: 5 }, '760 by 480': { w: 253, h: 160, s: 3 }, '760 by 480, large': { w: 152, h: 96, s: 5 } };
// Where she stands and the others ([along the screen, how high up, of the screen]).
const PLACES = { 'on the right': [0.3, [[0.7]]], 'on the left': [0.75, [[0.25]]], 'close by': [0.5, [[0.57]]], 'in the same place': [0.5, [[0.5]]], 'at the edge': [0.4, [[0.96]]], 'on a window': [0.3, [[0.7, 0.45]]],
  'right under the top': [0.3, [[0.7, 0.74]]], three: [0.45, [[0.75], [0.1], [0.6, 0.4]]], eight: [0.5, [[0.08], [0.2], [0.33], [0.66], [0.78], [0.9], [0.25, 0.5], [0.72, 0.5]]] };
// Where somebody hangs by its feet, under a window.
const HANGS = { 'under a window': [0.3, [[0.7, 0.45, 'hang']]], 'under a window on the left': [0.75, [[0.3, 0.5, 'hang']]] };
const WHO = ['clawd', 'duck', 'terminal', 'ghost', 'cerberus', 'bee', 'zeus', 'snail'];
const OWN = /^(gorgon|petrified|stone|rubble|splinter|butterfly|item)/;
const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;

// What is drawn of somebody, between what is drawn behind everybody and what in front: its layers.
function drawnOf(me, rig = rigOf(me, 1000), now = 1000) {
  drawStage(now);
  try { return me.veil?.(rig, now) ?? rig.layers ?? [{ px: rig.px }]; } finally { drawStageFront(now); }
}
// Her stone on somebody, if there is one.
const stoneOn = me => [...props].find(p => p.kind === 'petrified' && p.me === me);
// One of them. each(saw) is asked in every frame; true ends it. how: what slips answers; refuse: who can't be struck (its number).
// begin(saw): right before it begins.
async function play(size, where, { how, refuse = -1, who = WHO, each = () => {}, begin = () => {}, cut = Infinity, seed = '' } = {}) {
  const { w, h } = SIZES[size], [x, others] = PLACES[where] ?? HANGS[where], windows = others.flatMap(([at, up, hang], i) => (up ? [{ id: `w${i}`, x1: Math.max(0, at - 0.13) * w, x2: Math.min(1, at + 0.13) * w, rise: up * h + (hang ? 24 : 0), ...(hang && { foot: up * h, under: true }) }] : []));
  const stage = makeStage({ ...SIZES[size], canvas: new Screen(), seed: `${size} ${where} ${seed}`, windows });
  const me = stage.add(designs.medusa, 'floor', x * w), foes = others.map(([at, up, hang], i) => stage.add(designs[who[i % who.length]], hang ? `under:w${i}` : up ? `w${i}` : 'floor', at * w, hang && { rest: 'hang' }));
  for (const o of cast) o.auraNext = Array(9).fill(Infinity);
  const saw = { stage, me, foes, struck: new Map(), asked: [], back: 0, dark: [], over: null, t: 0 };
  try {
    await stage.play(200);
    await begin(saw);
    const t0 = stage.now(), before = foes.map(o => JSON.stringify([o.x, o.y, o.jump, o.pose]));
    let ended = false;
    const job = stage.run(me, async g => {
      const strike = foe => { saw.struck.set(foe, [...(saw.struck.get(foe) ?? []), stage.now() - t0]); return foes.indexOf(foe) !== refuse; };
      strike.back = one => { assert.equal(one, me); saw.back++; };
      strike.claim = foe => { assert.ok(foes.includes(foe) && !(saw.claims ??= new Set()).has(foe), 'said once'); saw.claims.add(foe); };
      await move.ultra(g, [...foes], strike, how && ((foe, ms) => { saw.asked.push([stage.now() - t0, ms]); saw.blow = stage.now() - t0 + ms; return how(foe, saw); }));
      saw.over = stage.now() - t0;
    });
    job.then(() => { ended = true; });
    await stage.play(20000, () => {
      saw.t = stage.now() - t0;
      saw.dark.push(Math.max(0, ...painted.filter(([, , , , color]) => color === NIGHT).map(q => q[5])));
      if (saw.t >= cut) { me.gen++; return true; }
      saw.seen = [...props].filter(p => OWN.test(p.kind));
      return each(saw) === true || saw.over !== null || stage.errors.length > 0;
    });
    assert.ok(await stage.play(3000, () => ended), 'it ends');
    saw.first = [...props].filter(p => OWN.test(p.kind)).map(p => p.kind);
    saw.veils = cast.filter(o => o.veil).length;
    saw.changed = foes.map((o, i) => JSON.stringify([o.x, o.y, o.jump, o.pose]) !== before[i]);
    saw.crooked = [crooked(me), ...foes.filter(o => !saw.struck.has(o) && !o.held && o.gen < 2).map(crooked)].flat();
    await stage.play(900, () => !(props.size + fx.count()));
    saw.left = [...props].map(p => p.kind); saw.sparks = fx.count();
    assert.deepEqual(stage.errors.filter(e => !(e instanceof Cancelled)).map(e => e.stack ?? String(e)), []);
    return saw;
  } finally { stage.done(); }
}

for (const size of Object.keys(SIZES)) test(`everyone is struck once, in time, and stands by himself afterwards: ${size}`, async t => {
  for (const where of Object.keys(PLACES)) {
    const said = `${where}, ${size}`, tops = [], saw = await play(size, where, { each: ({ foes }) => { for (const o of foes) if (stoneOn(o) && o.bbox) tops.push(o.bbox.t); } });
    const hits = [...saw.struck.values()].flat();
    assert.deepEqual(saw.foes.map(o => saw.struck.get(o)?.length), saw.foes.map(() => 1), said);
    assert.ok(saw.over >= 8000 && saw.over <= 11500, `${said}: ${saw.over} ms`);
    assert.ok(Math.min(...hits) > 0.6 * saw.over && Math.max(...hits) < saw.over - 1000, `${said}: struck at ${hits} of ${saw.over} ms`);
    assert.deepEqual([saw.first, saw.veils, saw.left, saw.sparks, saw.crooked], [[], 0, [], 0, []], said);
    assert.ok(Math.min(...tops) >= -2 * env.S, `${said}: a statue up to ${Math.min(...tops)}`);
    for (const o of saw.foes) if (where !== 'eight' && Math.abs(o.y - saw.me.y) < 5) assert.ok(Math.abs(o.x - saw.me.x) > half(o) + half(saw.me) - 2 * env.S, `${said}: she stands in ${o.design.id}`);
    t.diagnostic(`${said}: ${Math.round(saw.over)} ms, struck at ${hits.map(Math.round)}`);
  }
});

test('a third darker at most, and nothing flickers: it gets dark once and light once', async () => {
  for (const where of ['on the right', 'eight']) {
    const { dark } = await play('1920 by 1080', where), turns = dark.filter((v, i) => i > 1 && (v - dark[i - 1]) * (dark[i - 1] - dark[i - 2]) < 0).length;
    assert.ok(Math.max(...dark) > 0.2 && Math.max(...dark) <= 1 / 3, `${where}: ${Math.max(...dark)}`);
    assert.ok(turns <= 1, `${where}: lighter and darker again ${turns} times`);
    assert.ok(dark.every((v, i) => !i || Math.abs(v - dark[i - 1]) < 0.05), `${where}: never at once`);
  }
});

// What of hers is drawn in flat colors, with how light it is all in all: when that turns from up to down or back three times within a second, it flickers.
function lightIn(prop, now) {
  const was = env.ctx, kept = painted;
  env.ctx = new Screen().ctx; painted = [];
  prop.draw?.(now); prop.drawFront?.(now);
  const list = painted.map(([l, t, r, b, color, alpha]) => [(r - l) * (b - t) * alpha, lightness(color.slice(0, 7))]), area = list.reduce((n, [a]) => n + a, 0);
  env.ctx = was; painted = kept;
  return area ? list.reduce((n, [a, k]) => n + a * k, 0) / area : null;
}
test('what flies and what shines keeps its light as well: the little stone, the chips, her finger, the mirror', async () => {
  const ways = { 'on a window': [undefined, ['splinter', 'gorgonFinger']], three: [undefined, ['splinter']], 'on the right': [stays('returned'), ['stoneMirror']], 'on the left': [stays('dodged'), ['stoneHands']] };
  for (const [where, [how, kinds]] of Object.entries(ways)) {
    const was = new Map(), turns = new Map(), seen = new Set();
    await play('1920 by 1080', where, { how, who: ['zeus', 'duck', 'clawd'], each({ seen: all, stage }) {
      for (const p of all) if (['splinter', 'gorgonFinger', 'stoneMirror', 'stoneHands', 'gorgonLight', 'gorgonTick'].includes(p.kind)) {
        const light = lightIn(p, stage.now()), last = was.get(p);
        if (light === null) continue;
        seen.add(p.kind);
        const way = last && Math.abs(light - last.light) > 0.05 ? Math.sign(light - last.light) : 0;
        if (way && last.way && way !== last.way) turns.set(p, [...(turns.get(p) ?? []), stage.now()]);
        was.set(p, { light: way || !last ? light : last.light, way: way || last?.way || 0 });
      }
    } });
    for (const kind of kinds) assert.ok(seen.has(kind), `${where}: ${kind}`);
    assert.deepEqual([...turns].filter(([, times]) => times.some((t, i) => times[i + 2] - t <= 1000)).map(([p, times]) => `${p.kind} ${times.length} times in ${Math.round(times.at(-1) - times[0])} ms`), [], where);
  }
});

test('the statue stands still, and so does everything else before the crack', async () => {
  let still = 0, moved = 0, was = null;
  await play('1920 by 1080', 'on the right', { each({ foes: [foe], me, stage }) {
    const stone = stoneOn(foe), now = stone?.level === 1 && !stone.cracks ? JSON.stringify(drawnOf(foe, foe.rig, stage.now())) : null;
    if (now && was) { if (now === was) still++; else moved++; }
    was = now;
    if (stone?.level === 1 && me.pose.pace === 0) assert.equal(me.pose.variant === 'hiss', false);
  } });
  assert.ok(still > 80 && !moved, `${still} the same, ${moved} another`);
});

test('it climbs: never down again, from the feet up, slower in between, and the other one fights it', async () => {
  const levels = [], arms = new Set(), turns = new Set();
  await play('1920 by 1080', 'on the right', { who: ['zeus'], each({ foes: [foe], stage }) {
    const stone = stoneOn(foe);
    if (!stone?.level || stone.level >= 1) return;
    levels.push(stone.level); arms.add(Math.round(10 * foe.pose.armR)); turns.add(Math.round(50 * foe.rot));
    const layers = drawnOf(foe, foe.rig, stage.now()), grey = layers.flatMap(l => l.px ?? []).filter(q => /^#/.test(q[2])).map(q => q[1]);
    if (stone.level > 0.2 && stone.level < 0.5) assert.ok(Math.min(...grey) > foe.rig.top + 0.2 * (foe.rig.bottom - foe.rig.top), 'not at the head yet');
  } });
  assert.ok(levels.length > 60 && levels.every((v, i) => !i || v >= levels[i - 1]), 'up and up');
  assert.ok(levels.filter((v, i) => i && v === levels[i - 1]).length > 10, 'it is held up twice');
  assert.ok(arms.size > 8 && turns.size > 2, 'arms and a tug at the feet');
});

// ---------- it doesn't hit ----------
const stays = how => foe => (foe ? { x: foe.x, y: foe.y, how } : how);
for (const how of ['dodged', 'blocked', 'returned']) test(`told that it is ${how}: nobody is struck, and it is over soon`, async () => {
  for (const size of Object.keys(SIZES)) for (const where of ['on the right', 'on the left', 'close by', 'at the edge', 'on a window']) for (const who of [['ares'], ['athena'], ['zeus'], ['aphrodite']]) {
    const said = `${how}, ${where}, ${size}, ${who}`;
    let touched = 0, shadow = null;
    const saw = await play(size, where, { how: stays(how), who, each({ foes: [foe] }) {
      if (stoneOn(foe)) touched++;
      const block = [...props].find(p => p.kind === 'stoneBlock');
      if (block && foe.bbox) shadow = Math.abs(block.x - foe.x) / env.S;
    } }), none = [[], 0, [], 0, []];
    assert.deepEqual([saw.struck.size, touched, saw.asked.length, saw.back], [0, 0, 1, how === 'returned' ? 1 : 0], said);
    assert.ok(saw.asked[0][1] >= 350, `${said}: ${saw.asked[0][1]} ms`);
    assert.deepEqual([saw.first, saw.veils, saw.left, saw.sparks, saw.crooked], none, said);
    if (how === 'returned') assert.ok(saw.over - saw.blow < 6500, `${said}: over after ${saw.over - saw.blow}`);
    else { assert.ok(saw.over - saw.blow <= 1220, `${said}: over after ${saw.over - saw.blow}`); assert.ok(shadow > 8, `${said}: the shadow is ${shadow} from it`); }
  }
});

test('sent back it is she who turns to stone, from below, and her snakes last', async () => {
  let body = 0, hair = 0, whole = 0, early = 0;
  await play('1920 by 1080', 'on the right', { how: stays('returned'), who: ['athena'], each({ me, stage }) {
    const stone = stoneOn(me);
    if (!stone) return;
    if (stone.level < 1) { body++; if (stone.late) early++; } else if (stone.late < 1) hair++; else whole++;
    if (stone.level === 1 && stone.late > 0.3 && stone.late < 0.7) {
      const px = drawnOf(me, me.rig, stage.now()).flatMap(l => l.px ?? []), snakes = px.filter(q => q[2] === '@G' || q[2] === '@H');
      assert.ok(snakes.length > 5, 'some of her snakes are still alive');
      assert.ok(!px.some(q => q[2] === '@S' || q[2] === '@B' || q[2] === '@K'), 'and the rest of her is stone');
    }
  } });
  assert.ok(body > 60 && hair > 40 && whole > 30 && !early, `${[body, hair, whole, early]}`);
});

test('one that has got away is left alone, and only its shadow is stone, where it stood', async () => {
  for (const size of Object.keys(SIZES)) for (const where of ['on the right', 'on the left', 'at the edge', 'on a window']) {
    let was = null, other = 0, at = null;
    const now = foe => JSON.stringify([foe.x, foe.y, foe.jump, foe.rot, foe.pose, !!stoneOn(foe)]);
    const saw = await play(size, where, { who: ['hermes'], how(foe, saw) {
      saw.place = { x: foe.x, y: foe.y };
      Object.assign(foe, { x: foe.x < env.W / 2 ? env.W * 0.95 : env.W * 0.05, y: 70, moving: true, anchor: null });
      was = now(foe);
      return saw.place;
    }, each({ foes: [foe] }) {
      if (was && now(foe) !== was) other++;
      at ??= [...props].find(p => p.kind === 'stoneBlock') ?? null;
    } });
    assert.deepEqual([saw.struck.size, other, at?.x, at?.y], [0, 0, saw.place.x, saw.place.y], `${where}, ${size}`);
    assert.ok(saw.over - saw.blow <= 1220, `${where}, ${size}: over after ${saw.over - saw.blow}`);
    assert.deepEqual([saw.first, saw.left, saw.sparks], [[], [], 0]);
  }
});

test('its ways out are as an attack says them', () => {
  const stage = makeStage({ ...SIZES['1920 by 1080'] });
  try {
    const me = stage.add(designs.medusa, 'floor', 100), foe = stage.add(designs.ares, 'floor', 250), ways = move.clear(me, foe);
    assert.ok(ways.length > 1 && ways.every(({ side, over = 0, after = 0 }) => [-1, 0, 1].includes(side) && over >= 0 && after >= 0 && after < 1200));
    assert.equal(ways[0].side, 1);
  } finally { stage.done(); }
});

test('somebody saves it: no blow, and it stands there as before', async () => {
  for (const where of ['on the right', 'three']) {
    const saw = await play('760 by 480', where, { refuse: 0 });
    assert.deepEqual([...saw.struck.values()].map(list => list.length), saw.foes.map(() => 1));
    assert.deepEqual(crooked(saw.foes[0]).filter(s => s !== 'shape'), [], where);
  }
});

test('one that is picked up, or has something else to do, is out of the stone with the next picture, as it was before, and nobody touches it again', async () => {
  for (const held of [true, false]) for (const when of [2100, 2600, 3500, 4600, 5600, 6400, 7000]) for (const where of ['on the right', 'three']) {
    // (own: what it gets itself by what it does then, which is not put back; the rest is as before.)
    let was = null, wrong = 0, before = null;
    const own = { x: 400, y: 300, jump: 3, rot: 0.3, anchor: null, moving: true }, now = foe => JSON.stringify([foe.x, foe.y, foe.jump, foe.rot, foe.pose, foe.tint, foe.target]);
    const saw = await play('1920 by 1080', where, { begin({ foes: [foe] }) { before = JSON.stringify([400, 300, 3, 0.3, foe.pose, foe.tint, foe.target]); }, each({ foes: [foe], t }) {
      if (was === null && t >= when) { startRun(foe); foe.held = held; Object.assign(foe, own); was = before; } else if (was && (now(foe) !== was || stoneOn(foe))) wrong++;
    } });
    assert.equal(wrong, 0, `${held}, ${when}, ${where}`);
    assert.equal(saw.struck.size, saw.foes.length - 1);
    assert.deepEqual([saw.first, saw.left, saw.sparks], [[], [], 0], `${held}, ${when}, ${where}`);
  }
});

test('cut short at forty moments, in each way it can go, nothing stays', async () => {
  const ways = { hits: [undefined, 'three', 9600], dodged: [stays('dodged'), 'on the right', 3300], returned: [stays('returned'), 'on the left', 7600] };
  for (const [name, [how, where, long]] of Object.entries(ways)) for (let k = 0; k < 40; k++) {
    const cut = 30 + k * (long - 30) / 40, said = `${name}, cut after ${Math.round(cut)} ms`, saw = await play('760 by 480', where, { how, cut, who: ['ares', 'ghost', 'duck'] });
    assert.deepEqual([saw.first, saw.veils, saw.left, saw.sparks], [[], 0, [], 0], said);
    assert.ok(saw.foes.every(o => saw.struck.has(o) || (!o.jump && !o.rot && o.pose.eyes === 'center')), said);
  }
});

test('everybody can be turned to stone, can cover its eyes and can send it back', async () => {
  const ways = [undefined, stays('dodged'), stays('returned')];
  for (const [i, id] of ids.entries()) if (id !== 'medusa') {
    const how = ways[i % 3], saw = await play('1920 by 1080', 'on the right', { how, who: [id] }), said = `${id}, ${how?.() ?? 'hit'}`;
    assert.deepEqual([saw.struck.size, saw.first, saw.veils, saw.left, saw.sparks, saw.crooked], [how ? 0 : 1, [], 0, [], 0, []], said);
  }
});

// ---------- cut off, and left ----------
const standing = foe => ({ ...Object.fromEntries(['x', 'y', 'jump', 'rot', 'rotAround', 'moving', 'steady', 'anchor', 'face'].map(k => [k, foe[k]])), veil: foe.veil ?? null, pose: { ...foe.pose }, view: foe.target.view, target: { ...foe.target } });
const differs = (a, b) => Object.keys(b).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
test('cut off at any moment, by her or by the other one, it stands there as before: turned to the side, in its own pose and on the ground', async () => {
  const wrong = {}, notes = (who, keys, t) => { for (const k of keys) (wrong[`${who} ${k}`] ??= []).push(t); };
  const ways = { hits: [undefined, 9400], dodged: [stays('dodged'), 3500], returned: [stays('returned'), 7900] };
  for (const [name, [how, long]] of Object.entries(ways)) for (const by of ['her', 'the other']) for (let t = 40; t < long; t += 167) {
    let before = null, hers = null;
    const saw = await play('760 by 480', 'on the right', { how, who: ['clawd'], cut: by === 'her' ? t : Infinity,
      async begin({ me, foes: [foe], stage }) {
        setShape(foe, 'normal', 'side', -1); Object.assign(foe.pose, { armL: 0.4, armR: 1.2, eyes: 'up' });
        await stage.play(200);
        [before, hers] = [standing(foe), { ...me.target }];
      }, each({ foes: [foe], t: now }) { if (by !== 'her' && now >= t && foe.gen < 2) startRun(foe); } });
    if (saw.struck.size) continue;
    const now = standing(saw.foes[0]);
    notes(`${name}, by ${by}:`, [...differs({ ...now, pose: 0, anchor: 0 }, { ...before, pose: 0, anchor: 0 }), ...differs(now.pose, before.pose).map(k => `pose.${k}`), ...(now.anchor === before.anchor ? [] : ['anchor'])], t);
    if (by === 'her') notes(`${name}, she:`, [...differs(saw.me.target, hers), ...crooked(saw.me).filter(s => s !== 'shape')], t);
  }
  assert.deepEqual(Object.entries(wrong).map(([what, times]) => `${what}, ${times.length} times from ${times[0]} ms`), []);
});

const LEAVES = { 'called away': foe => startRun(foe), 'picked up': foe => { foe.held = true; }, 'taken off the screen': foe => { cast.splice(cast.indexOf(foe), 1); } };
const lightOn = props => props.filter(p => p.kind === 'gorgonLight').reduce((sum, p) => sum + p.k + p.glow, 0);
test('when the last one goes it gets light at once, the light of her eyes and the stone on the ground go with it, and it is soon over', async () => {
  for (const [name, leaves] of Object.entries(LEAVES)) for (const where of ['on the right', 'three']) for (const how of where === 'three' ? [undefined] : [undefined, stays('dodged')]) for (const t of [300, 1020, 1700, 2400, 3100, 4450, 5300, 6400, 7100]) {
    const said = `${name} after ${t} ms, ${where}, ${how?.() ?? 'hit'}`, dark = [], light = [];
    let gone = null, whole = 0;
    const saw = await play('1920 by 1080', where, { how, each(saw) {
      if (gone !== null) { dark.push(saw.dark.at(-1)); light.push(lightOn(saw.seen)); whole += saw.seen.filter(p => p.kind === 'gorgonGround' && p.to > 0 && !p.broken).length; return; }
      if (saw.t < t) return;
      if (where === 'three') { const left = saw.foes.find(o => cast.includes(o) && !o.held && o.gen < 2); leaves(left); if (left !== saw.foes.at(-1)) return; } else leaves(saw.foes[0]);
      gone = saw.t; dark.push(saw.dark.at(-1)); light.push(lightOn(saw.seen));
    } });
    if (gone === null) { assert.ok(how && saw.over < t + 20, said); continue; }
    assert.ok(saw.over - gone <= 750, `${said}: over after ${saw.over - gone} ms`);
    assert.ok(dark.every((v, i) => i < 2 || v <= dark[i - 1] + 1e-9) && dark[12] < 0.9 * dark[1] + 1e-9 && dark.at(-1) < 0.02, `${said}: dark ${dark.map(v => v.toFixed(2))}`);
    assert.ok(light.every((v, i) => i < 2 || v <= light[i - 1] + 1e-9) && light[18] === 0, `${said}: light ${light.map(v => v.toFixed(2))}`);
    assert.ok(whole <= 1, `${said}: the ground is whole for ${whole} frames more`);
    assert.deepEqual([saw.struck.size, saw.back, saw.first, saw.left, saw.sparks, crooked(saw.me)], [0, 0, [], [], 0, []], said);
  }
});

test('when whoever holds up the mirror goes, the mirror and its light go, and she is no stone', async () => {
  for (const [name, leaves] of Object.entries(LEAVES)) for (const who of ['athena', 'zeus']) for (const after of [0, 300, 700, 1100, 2000, 2900, 4100, 4700]) {
    const said = `${who} ${name}, ${after} ms after the mirror`, levels = [];
    let seen = null, gone = null, wrong = 0;
    const saw = await play('1920 by 1080', 'on the right', { how: stays('returned'), who: [who], each(saw) {
      const held = saw.seen.filter(p => ['stoneMirror', 'item'].includes(p.kind)).length;
      if (held) seen ??= saw.t;
      if (gone !== null) {
        const stone = saw.seen.find(p => p.kind === 'petrified');
        levels.push((stone?.level ?? 0) + (stone?.late ?? 0));
        if (levels.length > 1) wrong += held + saw.seen.filter(p => p.kind === 'gorgonLight').length - 1;
      } else if (seen !== null && saw.t >= seen + after) { leaves(saw.foes[0]); gone = saw.t; }
    } });
    assert.ok(gone !== null, said);
    assert.deepEqual([saw.back, saw.struck.size, wrong <= 0, saw.first, saw.veils, saw.left, saw.sparks, crooked(saw.me)], [0, 0, true, [], 0, [], 0, []], said);
    assert.ok(saw.over - gone <= 750, `${said}: over after ${saw.over - gone} ms`);
    assert.ok(levels.every((v, i) => i < 2 || v <= levels[i - 1]), `${said}: ${levels.map(v => v.toFixed(2))}`);
  }
});

// How far up something of hers is drawn.
function topOf(prop, now) {
  const was = env.ctx, { ctx } = new BoundsCanvas();
  env.ctx = ctx;
  try { prop.draw?.(now); prop.drawFront?.(now); } finally { env.ctx = was; }
  return ctx.bounds[1];
}
// The lowest row there is of it.
const lowest = layers => Math.max(...layers.flatMap(({ px, limb: l }) => (px ?? l.px).map(q => (px ? q[1] : Math.floor(l.pivot[1] + (l.ox + q[0] + 0.5) * Math.sin(l.angle) + (l.oy + q[1] + 0.5) * Math.cos(l.angle))))));
test('a statue stands on its feet: on the ground, and then on its plinth, never in it', async () => {
  for (const who of ['clawd', 'panda', 'terminal', 'ghost', 'zeus', 'duck']) {
    const off = { ground: new Set(), plinth: new Set() };
    await play('1920 by 1080', 'on the right', { who: [who], each({ foes: [foe], stage }) {
      const stone = stoneOn(foe);
      if (stone?.level !== 1) return;
      const top = topOf(stone, stage.now()), on = Number.isFinite(top) ? 'plinth' : 'ground', feet = foe.y - foe.jump + (lowest(drawnOf(foe, foe.rig, stage.now())) + 1) * foe.s;
      off[on].add(Math.round((feet - (on === 'plinth' ? top : foe.y)) / foe.s * 2) / 2);
    } });
    assert.deepEqual([[...off.ground], [...off.plinth]].map(list => list.map(Math.abs)), [[0], [0]], who);
  }
});
test('one that hangs under a window turns to stone as it hangs, and nothing of it is ever in the window', async () => {
  const WHOLE = ['petrified', 'rubble', 'stoneBlock', 'stoneHands', 'stoneMirror', 'stoneDust', 'item', 'gorgonGround'];
  for (const size of ['1920 by 1080', '760 by 480']) for (const where of Object.keys(HANGS)) for (const who of ['bat', 'ghost', 'clawd', 'zeus', 'bee']) for (const how of [undefined, stays('dodged'), stays('returned')]) {
    const said = `${who} ${where}, ${size}, ${how?.() ?? 'hit'}`, levels = [];
    let before = null, down = null;
    const saw = await play(size, where, { how, who: [who], begin({ foes: [foe] }) { before = standing(foe); }, each({ foes: [foe], stage, seen, struck }) {
      assert.ok(foe.bbox.t >= foe.y - 2 * foe.s && foe.bbox.b > foe.y + 4 * foe.s, `${said}: from ${foe.bbox.t - foe.y} to ${foe.bbox.b - foe.y}`);
      const stone = seen.find(p => p.kind === 'petrified' && p.level > 0);
      if (stone && !how) {
        levels.push(stone.level);
        // (From its feet, which are on top.)
        const px = drawnOf(foe, foe.rig, stage.now()).flatMap(l => l.px ?? []), grey = px.filter(q => /^#/.test(q[2]) && lightness(q[2]) > 0).length;
        if (stone.level === 1) assert.ok(grey > 0.9 * px.length, `${said}: ${grey} of ${px.length}`);
      }
      for (const p of seen) if (WHOLE.includes(p.kind) && !(p.kind === 'petrified' && how)) { const top = topOf(p, stage.now()); assert.ok(top >= foe.y - 2 * foe.s || (how?.() === 'returned' && p.kind !== 'stoneMirror'), `${said}: ${p.kind} up to ${top - foe.y}`); }
      if (struck.size) down ??= Math.max(...seen.filter(p => p.kind === 'rubble').map(p => topOf(p, stage.now())));
    } });
    assert.deepEqual([saw.struck.size, saw.first, saw.veils, saw.left, saw.sparks, saw.back], [how ? 0 : 1, [], 0, [], 0, how?.() === 'returned' ? 1 : 0], said);
    assert.deepEqual(standing(saw.foes[0]), before, said);
    if (!how) { assert.ok(levels.at(-1) === 1, said); assert.ok(down > before.y + 2 * env.S, `${said}: the pieces fall, they are at ${down - before.y}`); }
  }
});

// ---------- the stone itself ----------
const grey = color => { const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)); return Math.max(r, g, b) - Math.min(r, g, b) <= 20; };
const inkOf = (me, layers) => layers.flatMap((l, i) => (l.px ?? l.limb.px).map(q => [i, q[0], q[1], colorOf(q[2], q[0], q[1], 0, me.look, q[3])]));
test('on everybody, in every look and skin: as much of it as there was, all of it grey at the end, and off again as if nothing had been', () => {
  const stage = makeStage({ w: 200, h: 120, s: 4 });
  try {
    for (const design of [...ids.map(id => designs[id]), skin]) for (const look of [null, ...Object.keys(design.skins ?? {})]) for (const pose of [{}, { armL: 'up', armR: 1.1, eyes: 'wide' }]) {
      const me = stage.add(design, 'floor', 100, { skin: look ?? undefined }), said = `${design.id}, ${look}`;
      Object.assign(me.pose, pose);
      const rig = rigOf(me, 1000), was = JSON.stringify([me.x, me.y, me.jump, me.rot, me.pose, me.tint]), plain = inkOf(me, rig.layers ?? [{ px: rig.px }]);
      const stone = petrify(me), seen = [];
      for (const level of [0, 0.3, 0.6, 1]) {
        stone.level = level;
        const all = inkOf(me, drawnOf(me, rig));
        assert.deepEqual(all.map(q => q.slice(0, 3)), plain.map(q => q.slice(0, 3)), said);
        seen.push(all.filter((q, i) => q[3] !== plain[i][3]).length);
        if (level === 1) assert.ok(all.every(q => grey(q[3]) || (q[3].length === 9 && parseInt(q[3].slice(7), 16) < 48)), `${said}: all stone`);
      }
      assert.ok(seen[0] === 0 && seen[1] > 0 && seen[1] < seen[2] && seen[2] <= seen[3] + 2, `${said}: ${seen}`);
      stone.plinth(12); stone.crackAt(me.x, me.y); stone.cracks = 1;
      drawnOf(me, rig);
      assert.ok(stone.fall() && stone.fall() === null, 'once');
      assert.deepEqual([me.veil ?? null, JSON.stringify([me.x, me.y, me.jump, me.rot, me.pose, me.tint]), [...props].some(p => p.kind === 'petrified')], [null, was, false], said);
      cast.length = 0; props.clear();
    }
  } finally { stage.done(); }
});

test('whoever takes its thing away, or the one in it, ends it', () => {
  const stage = makeStage({ w: 200, h: 120, s: 4 });
  try {
    const me = stage.add(designs.clawd, 'floor', 100), by = stage.add(designs.medusa, 'floor', 60), rig = rigOf(me, 1000);
    for (const end of [() => clearProps(by), () => startRun(me), () => { me.held = true; }]) {
      const stone = petrify(me, { owner: by });
      stone.level = 0.7;
      const usual = rig.layers ?? [{ px: rig.px }], squares = layers => JSON.stringify(layers.map(l => l.px ?? l.limb.px));
      assert.ok(stone.on && squares(drawnOf(me, rig)) !== squares(usual));
      end();
      assert.equal(squares(drawnOf(me, rig)), squares(usual));
      assert.deepEqual([me.veil ?? null, stone.on, props.has(stone)], [null, false, false]);
      me.held = false;
    }
  } finally { stage.done(); }
});

// Somebody whose own drawing is put away meanwhile (me.veil), by a move that says so (veiled.js) or that keeps what there was and puts that back.
const one = [[0, -3, '#C02020']], pixels = layers => layers.flatMap(l => l.px ?? l.limb.px), squares = layers => pixels(layers).length;
// How much of what is drawn of it has another color than it would have by itself (own: its layers then).
const turned = (layers, own) => { const was = new Map(pixels(own).map(([c, r, color]) => [`${c} ${r}`, color])); return pixels(layers).filter(([c, r, color]) => was.get(`${c} ${r}`) !== color).length / squares(layers); };
test('a veil that ends while there is stone over it: nothing of the stone is left behind, and nothing is steady', async () => {
  const stage = makeStage({ w: 200, h: 120, s: 4 }), left = [];
  try {
    for (const [end, ends] of Object.entries({ 'something else to do': (ghost, stone) => startRun(ghost), 'taken off': (ghost, stone) => stone.off() })) for (const shows of [true, false]) {
      const ghost = stage.add(designs.ghost, 'floor', 120), by = stage.add(designs.medusa, 'floor', 60);
      veiled(ghost, () => [{ px: one }], () => '');
      const stone = petrify(ghost, { owner: by });
      stone.level = 1;
      await stage.play(100);
      if (!shows) cast.splice(cast.indexOf(ghost), 1);
      unveiled(ghost); ends(ghost, stone);
      await stage.play(300);
      left.push([end, shows, stone.on, [...props].filter(p => p.kind === 'petrified').length, !!ghost.steady, ghost.veil ?? null]);
      cast.length = 0; props.clear();
    }
  } finally { stage.done(); }
  assert.deepEqual(left, ['something else to do', 'taken off'].flatMap(end => [true, false].map(shows => [end, shows, false, 0, false, null])));
});
test('a veil under the stone: what it hides stays hidden, and when it goes first the rest of it is stone as well', async () => {
  const stage = makeStage({ w: 200, h: 120, s: 4 });
  try {
    for (const shows of [1, 0.5]) for (const end of ['off', 'run', 'owner']) for (const first of ['veil', 'stone']) {
      const said = `alpha ${shows}, ${end}, ${first} first`, ghost = stage.add(designs.ghost, 'floor', 120), by = stage.add(designs.medusa, 'floor', 60);
      const rig = rigOf(ghost, 1000), drawn = () => drawnOf(ghost, rig), own = drawn();
      ghost.alpha = by.alpha = shows === 1 ? 1 : 0;                  // (0: nothing to paint of it)
      const plain = squares(own);
      veiled(ghost, () => [{ px: one }], () => '');
      const stone = petrify(ghost, { owner: by });
      await stage.play(100);
      for (const level of [0.2, 0.6, 1]) { stone.level = level; assert.equal(squares(drawn()), 1, `${said}: as little of it as before, at ${level}`); }
      assert.equal(turned(drawn(), [{ px: one }]), 1, `${said}: and that is stone`);
      const ends = { off: () => stone.off(), run: () => startRun(ghost), owner: () => clearProps(by) };
      if (first === 'veil') {
        unveiled(ghost); await stage.play(50);
        assert.ok(stone.on && squares(drawn()) === plain, `${said}: all of it, in stone`);
        assert.ok(turned(drawn(), own) > 0.95, said);
        ends[end]();
      } else { ends[end](); await stage.play(50); assert.equal(drawn()[0].px, one, said); unveiled(ghost); }
      if (end !== 'off') await stage.play(300);
      assert.deepEqual([ghost.veil ?? null, !!ghost.steady, [...props].filter(p => p.kind === 'petrified').length, stone.on], [null, false, 0, false], said);
      assert.deepEqual([squares(drawn()), turned(drawn(), own)], [plain, 0], said);
      cast.length = 0; props.clear();
    }
  } finally { stage.done(); }
});

// Every order in which two stones and a veil can come and go: 'A' it comes, 'a' it goes.
function orders(left = ['A', 'B', 'V'], on = []) {
  const next = [...left.map(k => [k, left.filter(q => q !== k), [...on, k]]), ...on.map(k => [k.toLowerCase(), left, on.filter(q => q !== k)])];
  return next.length ? next.flatMap(([k, l, o]) => orders(l, o).map(rest => k + rest)) : [''];
}
test('two stones and a veil on one, in every order, drawn in between or not: it has on what it would have without them', async () => {
  const stage = makeStage({ w: 200, h: 120, s: 4 }), all = orders(), wrong = {}, notes = (what, said) => (wrong[what] ??= []).push(said);
  let tried = 0;
  try {
    assert.equal(all.length, 90);
    for (const order of all) for (const draws of [true, false]) for (const ends of ['off', 'owner']) for (const keeps of [true, false]) for (const steady of [false, true]) {
      const said = `${order}, ${draws ? 'drawn' : 'not drawn'}, ${ends}, ${keeps ? 'keeps what it had' : 'takes it off'}, steady ${steady}`;
      // (The same twice: once without the stones.)
      const [me, plain] = [0, 1].map(() => stage.add(designs.ghost, 'floor', 100)), owners = { A: stage.add(designs.medusa, 'floor', 40), B: stage.add(designs.athena, 'floor', 160) }, stones = {}, had = new Map();
      me.steady = plain.steady = steady;
      const veil = () => [{ px: one }], step = { A: k => { stones[k] = petrify(me, { owner: owners[k] }); stones[k].level = 0.7; }, a: k => (ends === 'off' ? stones[k].off() : clearProps(owners[k])),
        V: () => { for (const o of [me, plain]) { had.set(o, o.veil); o.veil = veil; } }, v: () => { for (const o of [me, plain]) if (o.veil === veil) o.veil = keeps ? had.get(o) : null; } };
      step.B = step.A; step.b = step.a;
      for (const k of order) {
        step[k](k.toUpperCase());
        if (draws) { const layers = drawnOf(me), seen = ['A', 'B'].some(q => stones[q]?.on);
          if ((squares(layers) === 1) !== !!plain.veil) notes('what the veil hides', `${said}: after ${k}`);
          else if (turned(layers, drawnOf(plain)) > 0 !== seen) notes('what is stone', `${said}: after ${k}`);
        }
        if (!['A', 'B'].some(q => stones[q]?.on)) { if ((me.veil ?? null) !== (plain.veil ?? null)) notes('what is drawn in its place', `${said}: after ${k}`); if (!!me.steady !== steady) notes('steady', `${said}: after ${k}`); }
      }
      if ([...props].some(p => p.kind === 'petrified')) notes('still there', said);
      cast.length = 0; props.clear(); tried++;
    }
  } finally { stage.done(); }
  assert.equal(tried, 90 * 16);
  assert.deepEqual(Object.entries(wrong).map(([what, list]) => `${what}: ${list.length} times, first ${list[0]}`), []);
});

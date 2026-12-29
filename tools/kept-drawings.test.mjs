// The drawing of a companion that is kept from one frame to the next (drawingOf in engine/companion.js) is the one that would be made anew:
// every companion goes through poses, looks, clothes, moving skins and some time, drawn as itself, with what is kept of it, and by
// somebody new in every frame, who has nothing. Every call on the canvas has to be the same, and so have its squares, its box and where it takes clicks.
//   node --test tools/kept-drawings.test.mjs                 a part of our companions
//   KEPT=all node --test tools/kept-drawings.test.mjs        every one of ours
//   KEPT=bee,ghost node --test tools/kept-drawings.test.mjs  these
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { FULL, PLAYED, frozen } from './lib/hostile-designs.mjs';

// ---------- a canvas that writes down what it's told ----------
// What is put on it from another canvas counts with all that is on that one just then.
class Context {
  constructor() { this.said = []; this.on = { fillStyle: '#000000', globalAlpha: 1, imageSmoothingEnabled: true }; }
  drawImage(image, ...where) { this.said.push('put', ...image.context.said, 'at', ...where); }
  getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; }
}
for (const name of ['fillStyle', 'globalAlpha', 'imageSmoothingEnabled']) Object.defineProperty(Context.prototype, name, { get() { return this.on[name]; }, set(v) { this.on[name] = v; this.said.push(name, v); } });
for (const name of ['save', 'restore', 'setTransform', 'translate', 'rotate', 'scale', 'clearRect', 'fillRect', 'beginPath', 'rect', 'clip']) Context.prototype[name] = function (...all) { this.said.push(name, ...all); };
class Canvas {
  constructor() { this.context = new Context(); }
  set width(v) { this.context.said = ['width', v]; }
  set height(v) { this.context.said.push('height', v); }
  getContext() { return this.context; }
}
globalThis.document = { createElement: () => new Canvas() };
globalThis.window = { devicePixelRatio: 2 };

const { env } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { makeCompanion, drawCompanion, holdIdle, resetPose, rigOf } = await import('../engine/companion.js');
const { lookFor, skinsFor } = await import('../engine/skins.js');
const { OUTFITS, wardrobe } = await import('../engine/outfits.js');
const { ITEMS } = await import('../engine/props.js');
const { registerDesigns, loadAbilities } = await import('../engine/abilities.js');
const { clickBoxes } = await import('../engine/clickable.js');
const { camouflage } = await import('../engine/abilities/camouflage.js');
const { layOver, takeOff } = await import('../engine/look-over.js');
await import('../engine/plays.js');
await import('../engine/abilities/playerarmor.js');

const read = file => JSON.parse(readFileSync(new URL(`../companions/${file}`, import.meta.url), 'utf8'));
const everyone = read('index.json'), KEPT = process.env.KEPT || '';
// Hands that tell the time, lights that flicker or blink, legs and arms of all kinds, a bowl of water, eyes that never leave the pointer, armor.
const some = ['clawd', 'ares', 'bit', 'byte', 'cerberus', 'ghost', 'jack-o-lantern', 'zombie', 'mona-lisa', 'goldfish', 'unicorn', 'hermit-crab', 'clock', 'terminal', 'corner', 'unread'];
const asked = everyone.filter(id => KEPT.split(',').includes(id));
const who = KEPT === 'all' ? everyone : asked.length ? asked : [...new Set([...some, ...everyone.filter((_, i) => i % 9 === 0)])];
const designs = Object.fromEntries(everyone.map(id => [id, read(`${id}/design.json`)]));
registerDesigns(designs);

let now = 0;
useClock({ now: () => now, frame: () => {}, later: () => 0 });
Object.assign(env, { S: 4, W: 1200, H: 800, MIN_S: 1, MAX_S: 8, unit: 1 });
const { now: realNow } = Date;

// The garbage collector, to be called.
const freshGc = () => { setFlagsFromString('--expose-gc'); return runInNewContext('gc'); };

const NONE = { body: 'none', head: 'none' };
// What it goes through: [what it does, ms from then on for each frame of it, one after the other].
function* through(me) {
  const p = me.pose, { body } = me.design, still = [16, 16, 0, 90, 260, 700];
  const over = () => { resetPose(me); Object.assign(p, { swap: null, form: null, fly: null, stride: 0 }); Object.assign(me, { view: 'front', face: 1, shape: { ...me.shapes.normal }, outfit: { ...NONE }, tint: null, sink: 0, jump: 0 }); };
  yield ['stands', still];
  p.blink = true; yield ['blinks', [16, 16]];
  p.blink = false; yield ['and looks again', [16]];
  for (const eyes of ['left', 'up', 'wide', 'closed', 'center']) { p.eyes = eyes; yield [`eyes ${eyes}`, [16, 16]]; }
  me.gaze = 'right'; yield ['watches the pointer', [16, 16]];
  me.gaze = null;
  p.breath = true; yield ['breathes in', [16]];
  p.breath = false; p.sit = true; yield ['sits', [16, 300, 300, 300, 300, 300]];
  over();
  for (const face of [1, -1]) {
    Object.assign(me, { view: 'side', face, shape: { ...me.shapes.side } });
    yield [`turned ${face}`, still];
    p.legs = 'walk';
    for (const stride of [0.3, 0.6, 0.6, 0.9]) { p.stride = stride; yield [`walks ${face}`, [16]]; }
    for (const legs of ['walkA', 'walkB', 'kick', 'spread', 'none']) { p.legs = legs; yield [legs, [16, 90, 90]]; }
    over();
  }
  p.legs = 'kick'; yield ['kicks', [16, 90, 90]];
  over();
  for (const arm of ['up', 'head', 'hold', 'reach', 'forward', 'crossed', 'none', 0.7]) { p.armR = arm; p.armL = arm === 'up' ? 'down' : arm; yield [`arms ${arm}`, [16, 16]]; }
  p.armsFront = true; p.armR = p.armL = 'up'; yield ['fists on its chest', [16, 16]];
  over();
  const [one, other] = Object.keys(ITEMS);
  p.hold = one; yield ['holds something', [16, 16]];
  p.holdArm = 'L'; yield ['in the other hand', [16, 16]];
  p.hold = other; yield ['something else', [16, 16]];
  p.hold = null; p.grip = Object.keys(me.design.items ?? {})[0] ?? one; yield ['has it in its fist', [16, 16]];
  p.wrist = 0.4; yield ['and turns it', [16, 16]];
  over();
  for (const head of Object.keys(OUTFITS.head)) { me.outfit.head = head; yield [`puts on ${head}`, [16, 16]]; }              // (its outfit is changed in place)
  for (const cloth of Object.keys(wardrobe(me.design, 'body'))) { me.outfit.body = cloth; yield [`puts on ${cloth}`, [16, 16, 400]]; }
  over();
  for (const cap of [true, false]) { me.outfit.head = 'nightcap'; p.capDown = cap; yield [`a nightcap, ${cap}`, [16, 16]]; }
  over();
  Object.assign(p, { glasses: true }); yield ['sunglasses', [16, 16]];
  over();
  for (const nod of [0.5, 0.5, 1, -1]) { p.nod = nod; yield [`nods ${nod}`, [16]]; }
  p.tail = 0.4; me.view = 'side'; me.shape = { ...me.shapes.side }; yield ['wags and nods', [16, 16]];
  over();
  Object.assign(p, { pack: 'jetNew', flame: 2 }); yield ['a jetpack', [16, 16, 70, 70]];
  Object.assign(p, { pack: 'jetOld', flying: true, tilt: 1 }); yield ['the old one', [16, 70, 300]];
  over();
  const letters = Object.keys(body.palette ?? {}), [a, b, c] = letters;
  if (c) {
    p.swap = { [a]: b }; yield ['other letters', [16, 16]];
    p.swap[a] = c; yield ['changed in place', [16, 16]];
    p.swap[b] = a; yield ['and one more', [16, 16]];
    delete p.swap[a]; yield ['and one less', [16, 16]];
    p.swap = () => ({ [a]: Math.floor(now / 100) % 2 ? b : c }); yield ['asked for each time', [16, 16, 100, 16, 100]];
    over();
  }
  for (const pace of [0, 0.3, 2.5]) { p.pace = pace; yield [`pace ${pace}`, [16, 100, 100, 600]]; }
  over();
  for (const look of Object.keys(body.variants ?? {})) { p.variant = look; yield [`look ${look}`, [16, 16, 130]]; }
  over();
  const [form] = Object.keys(body.variants ?? {});
  if (form) { p.form = form; yield ['a form', [16, 16]]; }
  over();
  for (const look of Object.keys(body.side?.variants ?? {})) { Object.assign(me, { view: 'side', face: -1, shape: { ...me.shapes.side } }); p.variant = look; yield [`look ${look} from the side`, [16, 16, 130]]; }
  over();
  const flies = Object.keys(body.variants ?? {}).filter(name => name.startsWith('my-'));
  if (flies.length) { p.fly = (t, view) => (view === 'front' ? flies[Math.floor(now / 200) % flies.length] : null); yield ['pictures in the air', [16, 16, 200, 200]]; }
  over();
  for (const shape of Object.keys(me.shapes)) { me.shape = { ...me.shapes[shape] }; yield [`shape ${shape}`, [16, 16]]; }
  me.shape.bw--; yield ['one column less', [16, 16]];
  over();
  for (const [rot, around] of [[0.15, 'feet'], [-0.15, 'feet'], [1, 'center'], [2.4, 'top'], [Math.PI, 'feet']]) { Object.assign(me, { rot, rotAround: around }); p.hold = one; yield [`turned by ${rot}`, [16, 16]]; }
  over();
  Object.assign(me, { sink: 0.4 }); yield ['dug in', [16, 16]];
  over();
  me.tint = color => color.slice(0, 7); yield ['tinted', [16, 16]];
  over();
  Object.assign(me, { think: true, chute: 1, alpha: 0.5 }); yield ['thinks under a parachute', [16, 400]];
  Object.assign(me, { think: false, chute: 0, alpha: 1 });
  me.x += 30; yield ['somewhere else', [16, 16]];
  for (const turned of [0, 0.3, 0.6, 0.6, 0]) { Object.assign(me, { x: me.x + 7, y: me.y - 5, rot: turned }); yield ['on its way', [16]]; }
  for (const sink of [0.3, 0.2, 0.1, 0]) { Object.assign(me, { x: me.x + 7, sink }); yield ['on its way in the ground', [16]]; }
  yield ['there', [16, 16]];
  p.legs = 'walk'; p.stride = 0.6; p.armR = 0.7; yield ['walks there', [16, 16]];
  for (const density of [1, 2]) { window.devicePixelRatio = density; yield [`on a display with ${density} pixels a point`, [16, 16]]; }
  over();
  me.s = 3; yield ['smaller', [16, 16]];
  me.s = 4;
  me.evil = { until: Infinity }; yield ['evil', [16, 16]];
  me.evil = null; yield ['itself again', [16, 16]];
  holdIdle(true); yield ['held still', [16, 300, 300]];
  holdIdle(false); yield ['and not', [16, 300]];
  for (const skin of skinsFor(me.design)) { me.look = lookFor(me.design, skin); yield [`skin ${skin}`, [16, 16, 200]]; }
  me.look = lookFor(me.design); yield ['its own colors', [16, 16]];
  yield ['a clock that goes back', [-500, 16]];
  yield ['stays for a while', [16, 5000, 6900, 100, 100, 16]];
}

// Its last frame, as one with nothing kept draws it: another companion in every frame, that has all that is said of this one.
const anew = me => ({ ...me, get s() { return me.s; } });
function drawn(me, wasHit) {
  const { context } = new Canvas();
  Object.assign(env, { ctx: context });
  me.hit = wasHit;
  drawCompanion(me, now);
  return context.said;
}
// Where it takes clicks, and until when each cell goes on doing that by itself (Infinity: it was so in the last frame this was right for; and
// null: not worked out yet).
const HOLD = 12000, when = (time, { seen }) => (time === Infinity ? seen : time);
const taken = ({ px, color, seen, until, took, needed, lift, ...hit }) => ({ ...hit, lift: lift + 0, needed: when(needed, { seen }) });
const cells = ({ took, seen }) => [...took].map(([at, time]) => [at, when(time, { seen })]).filter(([, time]) => now - time < HOLD).sort((a, b) => a[0] - b[0]);
function goesThrough(design, { frozenToo = false } = {}) {
  const me = Object.assign(makeCompanion(design, 4), { x: 400, y: 600 });
  let hit = null, frames = 0, kept = 0, last = null;
  now = 100000;
  for (const [does, times] of through(me)) for (const ms of times) {
    now += ms;
    const what = `${design.id ?? design.name}: ${does}, frame ${frames++}`, its = drawn(me, me.hit), other = anew(me), fresh = drawn(other, hit);
    hit = other.hit;
    if (its.length !== fresh.length || its.some((v, i) => v !== fresh[i])) assert.deepEqual(its, fresh, what);
    assert.deepEqual(me.rig, other.rig, what);
    assert.deepEqual(me.bbox, other.bbox, what);
    assert.deepEqual(taken(me.hit), taken(other.hit), what);
    if (me.hit.took && other.hit.took) assert.deepEqual(cells(me.hit), cells(other.hit), what);
    if (me.rig === last) kept++;
    last = me.rig;
    if (frozenToo) frozen(me.rig);
  }
  return { frames, kept };
}

test('what is kept of a companion is what would be made anew, whatever it does', async () => {
  Date.now = () => 1.7e12 + now;
  try {
    await loadAbilities(Object.fromEntries(who.map(id => [id, designs[id]])));
    for (const id of who) {
      const { frames, kept } = goesThrough(designs[id]);
      assert.ok(frames > 150, `${id}: ${frames} frames`);
      assert.ok(kept > frames / 5 || id === 'mona-lisa', `${id}: only ${kept} of ${frames} were kept`);
    }
  } finally { Date.now = realNow; }
});

test('the same with drawings that hang, blink, flicker and tell the time, and with pictures of its own', () => {
  Date.now = () => 1.7e12 + now;
  try { for (const design of [FULL, PLAYED]) goesThrough({ id: 'made', ...design }); } finally { Date.now = realNow; }
});

test('whoever changes a kept one is found out: nothing in a rig can be changed once it is frozen, and drawing needs no change', () => {
  for (const id of ['clawd', 'ares', 'bit']) goesThrough(designs[id], { frozenToo: true });
  const me = Object.assign(makeCompanion(designs.bit, 4), { x: 400, y: 600 }), rig = frozen(rigOf(me, now));
  assert.equal(rigOf(me, now), rig);
  assert.throws(() => { rig.px[0][0]++; }, TypeError);
  assert.throws(() => { rig.layers.push({ px: [] }); }, TypeError);
});

test('letters a move swaps count by what is said for each frame, also while its pose is the very same', () => {
  const { palette } = designs.bit.body, [a, b, c] = Object.keys(palette), me = Object.assign(makeCompanion(designs.bit, 4), { x: 400, y: 600 });
  const inIt = letter => rigOf(me, now).px.filter(([, , tag]) => tag === `@${letter}`).length, all = inIt(a), others = { b: inIt(b), c: inIt(c) };
  assert.ok(all > 0, `${a} is in its drawing`);
  // A function: a new answer each time, the same one changed in place, none, and as before. (The clock stands still, and nothing sets the pose again.)
  let says = { [a]: b }, asked = 0;
  me.pose.swap = () => { asked++; return says; };
  assert.deepEqual([inIt(a), inIt(b)], [0, others.b + all]);
  says = { [a]: c };
  assert.deepEqual([inIt(a), inIt(b), inIt(c)], [0, others.b, others.c + all]);
  says[a] = b;
  assert.deepEqual([inIt(a), inIt(b), inIt(c)], [0, others.b + all, others.c]);
  says = null;
  assert.deepEqual([inIt(a), inIt(b), inIt(c)], [all, others.b, others.c]);
  // Asked once for each drawing, and kept as long as it says the same.
  asked = 0;
  const rig = rigOf(me, now);
  says = {};
  const [one, other] = [rigOf(me, now), rigOf(me, (says = {}, now))];
  assert.equal(asked, 3);
  assert.notEqual(one, rig);
  assert.equal(other, one);
});

test('whatever is in a pose counts, whether this test or the engine knows it or not', () => {
  const me = Object.assign(makeCompanion(designs.bit, 4), { x: 400, y: 600 });
  let rig = rigOf(me, now), row = 'ab';
  const same = what => assert.equal(rigOf(me, now), rig, what), another = what => { const is = rigOf(me, now); assert.notEqual(is, rig, what); rig = is; same(`${what}, and once more`); };
  for (const value of [1, 'one', true, null, { L: 1, R: 1 }, { rows: ['ab', 'cd'] }, ['ab']]) { me.pose.unheardOf = value; another(`unheardOf: ${JSON.stringify(value)}`); }
  me.pose.unheardOf = ['ab']; same('the same said again');
  me.pose.unheardOf[0] = 'ba'; another('changed in place');
  me.pose.unheardOf = { rows: ['ab'] }; another('a list in a list');
  me.pose.unheardOf.rows[0] = 'ba'; another('that changed in place');
  me.pose.unheardOf.rows.push('ab'); another('with one more');
  me.pose.unheardOf = () => ({ rows: [row] }); another('a function');
  row = 'ba'; another('that says something else');
  me.pose.unheardOf = { a: undefined }; another('one that says nothing');
  me.pose.unheardOf = { b: 1 }; another('another one in its place, as many as before');
  delete me.pose.unheardOf; another('gone');
});

// Drawn frame after frame as itself and by somebody new, who has nothing: the parts that take clicks have to be the same ones, each time.
function* clicksOf(me) {
  let hit = null;
  for (let frame = 0; ; frame++) {
    const other = anew(me), its = drawn(me, me.hit), fresh = drawn(other, hit);
    hit = other.hit;
    assert.deepEqual(its, fresh, `frame ${frame}: drawn`);
    assert.deepEqual(clickBoxes(me.hit), clickBoxes(hit), `frame ${frame}: takes clicks`);
    yield JSON.stringify(me.hit.parts);
  }
}
const still = id => { const me = Object.assign(makeCompanion(designs[id], 4), { x: 400, y: 600 }); me.pose.pace = 0; return me; };

test('a function that a page has given every object is none of a pose: it is never called, and the drawing is the same', () => {
  const me = makeCompanion(designs.clawd);
  const drawn = () => { const canvas = new Canvas(); env.ctx = canvas.getContext(); drawCompanion(me, now); return canvas.context.said; };
  now += 16;
  const before = drawn();
  let calls = 0;
  Object.prototype.each = function () { calls++; throw new Error('nobody asked for it'); };
  try {
    me.pose.blink = !me.pose.blink; drawn();                  // (made anew)
    me.pose.blink = !me.pose.blink;
    assert.deepEqual(drawn(), before);
  } finally { delete Object.prototype.each; }
  assert.equal(calls, 0);
});

test('what somebody keeping still takes clicks with goes by its colors in every frame: a camouflage goes on and off', () => {
  for (const color of ['#3A7A52', null]) {
    const me = still('octopus'), own = me.look, frames = clicksOf(me), goes = ms => { for (const end = now + ms; now < end; now += 40) frames.next(); };
    now = 5e6;
    goes(400);
    for (let k = 0; k < 2; k++) {
      const state = camouflage(me, color);
      goes(2000);
      state.outAt = now;
      goes(1200);
      state.end();
      assert.equal(me.look, own);
      goes(400);
    }
  }
});

test('and somebody whose colors go and come back, with the look the very same one', () => {
  const me = still('octopus'), frames = clicksOf(me), own = me.look.color, seen = new Set(), low = me.shape.bh / 2;
  let gone = 0;                      // how much of it can't be seen
  const goes = ms => { for (const end = now + ms; now < end; now += 200) seen.add(frames.next().value); };
  const faded = (tag, c, r, at, ink) => own(tag, c, r, at, ink).slice(0, 7) + (gone > 1 || (gone && r > -low) ? '08' : '');
  now = 6e6;
  goes(1000);
  // A layer over its skin, that says itself how far it is; then its own skin, with another way to color in it.
  const layer = { make: under => Object.assign(Object.create(under), { color: faded }) };
  layOver(me, layer);
  for (const far of [0, 1, 2, 1, 0, 2, 0]) { gone = far; goes(400); goes(13000); }
  gone = 2;
  takeOff(me, layer); goes(400); goes(13000);
  me.look.color = faded; goes(400); goes(13000);
  me.x += 5; goes(200);
  me.look.color = own; goes(400); goes(13000);
  assert.ok(seen.size >= 3, `${seen.size} different ways to take clicks`);   // (all of it, a part of it, and hardly more than the white of its eyes)
});

test('and somebody in a skin that moves over a part of it nobody sees in its own colors: that part takes clicks while the skin shows on it', () => {
  const lines = (n, letter) => Array(n).fill(letter.repeat(10)), hidden = '#3E8E5A00';
  const design = { id: 'made', name: 'Made', body: { kind: 'art', art: [...lines(10, 'q'), ...lines(6, 'K')], palette: { K: '#3E8E5A', q: hidden }, main: 'K', eyes: { style: 'none', at: [] }, legs: { cols: [2, 7], color: '#3E8E5A' } },
    skins: Object.fromEntries(['sparkle', 'gold', 'galaxy'].map(fx => [fx, { label: fx, fx, colors: { q: hidden } }])) };
  let comesAndGoes = 0;
  for (const skin of Object.keys(design.skins)) {
    const me = Object.assign(makeCompanion(design, 4), { x: 300, y: 600, look: lookFor(design, skin) }), seen = new Set();
    now = 7e6; me.pose.pace = 0;
    const frames = clicksOf(me);
    for (let k = 0; k < 400; k++) { now += 16; seen.add(frames.next().value); }
    if (seen.size > 1) comesAndGoes++;
  }
  assert.ok(comesAndGoes > 0, 'none of these skins shows anything on it for a while only');
});

// (The same way as a picture of itself is measured, or somebody is drawn once more in the same frame.)
test('a copy of somebody has a drawing of its own, and it is gone with the copy', async () => {
  const me = still('bit'), gc = freshGc(), rig = rigOf(me, now), copies = [];
  drawn(me, null);
  const { hit, bbox } = me;
  for (let k = 0; k < 500; k++) {
    const copy = { ...me, x: k, pose: { ...me.pose, sit: k % 2 === 0 } };
    drawn(copy, null);
    copies.push(new WeakRef(copy), new WeakRef(copy.rig), new WeakRef(copy.hit));
  }
  assert.equal(rigOf(me, now), rig);
  assert.equal(me.hit, hit); assert.equal(me.bbox, bbox);
  await new Promise(done => setTimeout(done, 20));
  gc();
  const left = copies.filter(ref => ref.deref()).length;
  assert.ok(left < 10, `${left} of ${copies.length} are still there`);
  // Drawn a second time in one frame, elsewhere, with its place put back: as if that hadn't been.
  const at = { x: me.x, s: me.s };
  Object.assign(me, { x: 90, s: 2 }); drawn(me, null);
  Object.assign(me, at, { hit, bbox });
  const before = JSON.stringify(clickBoxes(hit));
  drawn(me, hit);
  assert.equal(JSON.stringify(clickBoxes(me.hit)), before);
  assert.equal(me.rig, rig);
});

test('two that look the same have a drawing each, and a new one of a design begins without', () => {
  const [one, two] = [1, 2].map(() => Object.assign(makeCompanion(designs.bit, 4), { x: 400, y: 600 }));
  assert.notEqual(rigOf(one, now), rigOf(two, now));
  assert.equal(rigOf(one, now), rigOf(one, now + 1));
});

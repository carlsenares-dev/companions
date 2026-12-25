// What the live preview shows when a dance is changed into something else and back, stopped, or clicked in the list: it prints what is seen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { design } from './live-runtime.mjs';
import { MY, MY_OTHER, animated, dotted } from './lib/animated.mjs';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { SIZES, open } from './lib/open-stage.mjs';
import { whole } from './lib/whole-stage.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { clockNow } from '../engine/clock.js';
import * as fx from '../engine/particles.js';
import { props } from '../engine/stage.js';
import { discoverLedges } from '../engine/world.js';
import { layPlays } from '../engine/lay-plays.js';
import { build } from '../maker/plans/free.js';
import { REST } from '../maker/stage-loop.js';
import { nameOnStage } from '../maker/stage-name.js';

const FRAME = 33, ORDERS = Number(process.env.LOOP_ORDERS) || 300;
const EYES = marked([2, 2, 3, 2], [6, 2, 7, 2]), ROUND = ['..BBBBBB..', '.BBBBBBBB.', '.BWKBBWKB.', '.BBBBBBBB.', '..BBBBBB..'], ASIDE = { art: ['..BBBBB...', '.BBBBBBB..', '.BBBBWKB..', '.BBBBBBB..', '..BBBBB...'] };
const WALKER = ['..BBBBBB..', '.BBBBBBBB.', '.BWKBBWKB.', '.BBBBBBBB.', '.BBBBBBBB.', '..BB..BB..', '..BB..BB..'], WALKS = { art: ['..BBBBB...', '.BBBBBBB..', '.BBBBWKB..', '.BBBBBBB..', '.BBBBBBB..', '..BB.BB...', '..BB.BB...'], legs: marked([2, 5, 3, 6], [5, 5, 6, 6]) };
const made = (rows, more) => ({ ...build(drawing(rows, { eyes: EYES, ...more }), { name: 'Made' }).design, id: 'my-000000000009' });
const walker = () => made(WALKER, { kind: 'legs', legs: marked([2, 5, 3, 6], [6, 5, 7, 6]), side: WALKS }), floater = (...travel) => made(ROUND, { kind: 'floats', side: ASIDE, picks: { travel } });
// Pictures to fly with as large as its drawing, each of one color: for one whose arms or wings nobody can make a beginning of.
function flown(d, view = 'front', ms = 200) {
  const { art } = view === 'side' ? d.body.side : d.body, full = ch => art.map(row => ch.repeat(row.length));
  return layPlays(d, [{ id: MY, name: 'Mine', as: 'fly', view, back: false, pictures: [{ art: full('A'), ms }, { art: full('B'), ms }] }], { colors: { A: '#ff0000', B: '#00ff00' } }).design;
}
const shape = play => play.steps.map(([, ms]) => ms), roundOf = play => shape(play).reduce((a, b) => a + b, 0) + (play.back ? shape(play).slice(1, -1).reduce((a, b) => a + b, 0) : 0);

// A stage with one design that is there, no tour, and what is drawn every frame: { at, me: the companion, look: the number of
// the picture (null: none), view, face, x, y, up: rows above the floor, bugs, zeds, box }.
async function staged(t, d, size, more) {
  const it = await open(t, size, more), seen = [];
  it.show.tour(false);
  assert.ok(await it.shown(it.put(d)));
  await it.step(30);                                           // (the dust of its landing settles)
  it.show.runtime().on('frame', at => {
    const me = it.me();
    if (!me) return;
    const look = me.pose.variant || me.pose.fly?.(clockNow(), me.view) || null, pests = [...props].filter(p => p.kind === 'pest');
    seen.push({ at, me, look: look?.startsWith('my-') ? Number(look.split('-')[2]) : null, other: look && !look.startsWith('my-') ? look : null, view: me.view, face: me.face, x: me.x, y: me.y, up: (it.fit().floor.y - me.y) / me.s, bugs: pests, effects: fx.count(), box: { ...me.bbox } });
  });
  return { ...it, seen, frames: async n => { seen.length = 0; await it.step(n); return [...seen]; } };
}
// What was drawn as one row of stretches: { look, from, to } for every picture, and those without one.
const stretches = (seen, of = f => f.look) => seen.reduce((all, f) => { const last = all.at(-1); if (last && last.what === of(f)) { last.n++; last.to = f; } else all.push({ what: of(f), n: 1, from: f, to: f }); return all; }, []);
const near = (is, to, by, what) => assert.ok(Math.abs(is - to) <= by, `${what}: ${is}, not about ${to}`);
const inside = (seen, [width, height]) => { for (const { box: b } of seen) assert.ok(b.l >= 0 && b.t >= 0 && b.r <= width && b.b <= height, `out of the picture at ${JSON.stringify(b)}`); };
const lastLoop = told => told.findLast(m => m.type === 'looping');


const DESIGNS = () => ({ bit: design('bit'), medusa: design('medusa'), walker: walker(), goldfish: design('goldfish') });
const VARIANTS = { idle: ['idle'], idleSide: ['idle', { view: 'side', way: 'still' }], dance: ['dance'], danceSide: ['dance', { view: 'side', way: 'still' }], danceOne: ['dance', { way: 'still' }], sleep: ['sleep'], walk: ['walk'], attack: ['attack', { way: 'still' }] };
for (const [who, d] of Object.entries(DESIGNS())) test(`matrix ${who}`, async t => {
  const make = {};
  for (const [name, wanted] of Object.entries(VARIANTS)) try { make[name] = animated(d, wanted); } catch (e) { console.log(who, name, 'none'); }
  const rows = [];
  for (const from of Object.keys(make)) for (const to of Object.keys(make)) {
    if (!/dance/.test(from + to) || from === to) continue;
    await t.test(`${from} ${to}`, async t => {
    const it = await staged(t, make[from]);
    assert.equal(await it.loop(MY), 'played');
    await it.step(37);
    const old = it.me();
    it.seen.length = 0;
    assert.ok(await it.shown(it.put(make[to])));
    await it.step(120);
    const fresh = it.seen.filter(f => f.me !== old), nulls = fresh.findIndex(f => f.look !== null), late = fresh.slice(30).filter(f => f.look === null).length;
    const m = it.me(), badY = /dance|idle|walk/.test(to) ? fresh.slice(5).filter(f => f.y !== it.fit().floor.y).length : 0;
    rows.push([from, to, 'first null frames', nulls, 'later null', late, 'badY', badY, 'jump', to === 'danceOne' ? '-' : m.jump, 'rot', m.rot, 'loops', it.told.filter(x => x.type === 'looping').length, 'failed', it.told.filter(x => x.type === 'failed').length].join(' '));
    });
  }
  console.log(who + '\n' + rows.join('\n'));
});

test('stop in the middle: how it stands then', async t => {
  for (const [name, wanted] of Object.entries(VARIANTS)) for (const n of [3, 20, 41]) await t.test(`${name} ${n}`, async t => {
    const it = await staged(t, animated(design('bit'), wanted));
    await it.loop(MY); await it.step(n); it.show.loop(null); await it.step(1); const m1 = [it.me().view, it.me().jump, it.me().pose.variant, it.me().shape.bw, it.me().shape.bh];
    await it.step(60); const f = it.seen.at(-1);
    console.log(name, n, JSON.stringify(m1), 'later', f.view, f.look, it.me().jump, JSON.stringify(it.me().shape), it.me().anchor?.ledge?.id ?? it.me().anchor?.rest);
  });
});

for (const wanted of [['dance'], ['dance', { view: 'side', way: 'still' }], ['dance', { way: 'still' }], ['idle']]) test(`clicked in the list ${JSON.stringify(wanted)}`, async t => {
    const it = await staged(t, animated(design('bit'), wanted)), key = nameOnStage(MY);
    await it.step(2);
    const t0 = it.seen.at(-1).at; const a = await it.play(key); const took = it.seen.at(-1).at - t0; await it.step(10);
    console.log(JSON.stringify(wanted), 'played', a.played, a.reason, 'ms', Math.round(took), 'after', it.me().view, it.me().jump, it.me().pose.variant, 'props', [...props].map(p => p.kind).join());
    it.show.play(key, 900); await it.step(25); const r = await it.loop(MY); await it.step(20);
    console.log('  loop over it', r, it.told.find(m => m.call === 900)?.reason, 'props', [...props].map(p => p.kind).join(), 'look', it.seen.at(-1).look);
    it.show.loop(null); await it.step(30); it.show.play(key, 901); await it.step(25); await it.shown(it.put(animated(design('bit'), [wanted[0], { ...wanted[1], change: p => dotted(p, 3) }]))); await it.step(60);
    console.log('  design over it', it.told.find(m => m.call === 901)?.reason, 'props', [...props].map(p => p.kind).join(), 'look', it.seen.at(-1).look, it.me().view, it.me().jump, 'failed', it.told.filter(x => x.type === 'failed').length);
});

test('a rest and less motion in the middle of a dance', async t => {
  const it = await staged(t, animated(design('bit'), 'dance'));
  await it.loop(MY); await it.step(20); it.show.rest(true); const n = it.seen.length; await it.step(200); const m = it.seen.length; it.show.rest(false); it.seen.length = 0; await it.step(120);
  console.log('rest: frames meanwhile', m - n, 'null after', it.seen.filter(f => f.look === null).length, 'of', it.seen.length, 'looks', [...new Set(it.seen.map(f => f.look))].join());
  it.show.reducedMotion(true); it.seen.length = 0; await it.step(120); console.log('less motion', [...new Set(it.seen.map(f => f.look))].join());
});

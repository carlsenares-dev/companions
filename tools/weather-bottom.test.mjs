// Snow at the bottom of the screen (engine/weather/field.js, index.js): how soon there are hills one sees, where what comes down between two of them goes, and what happens when somebody switches it on while
// it snows.   node --test tools/weather-bottom.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lands, weather, field, beginning, forSeeds, ASKED, SECOND, MINUTE, SNOW } from './lib/snow-lands.mjs';
import { STAYS } from './lib/snow-lays.mjs';

const S = 3, { landing: { ground, wide }, soon } = SNOW;
const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1];
// How deep it lies on every column of the bottom that is open to the sky.
const open = page => { const floor = page.heap('floor'), all = []; page.field.landOwner.forEach((owner, k) => { if (owner === 'floor') all.push(floor.h[Math.floor(((k + 0.5) * S - floor.x0) / S)]); }); return all; };
const share = (list, units) => list.filter(h => h >= units).length / list.length;

test('in an ordinary shower there are hills at the bottom one sees after a minute, higher ones after three, and bare ground between them', () => {
  for (const [name, windows] of [['no windows', {}], ['two large ones', { a: [40, 120, 760, 700], b: [800, 180, 1470, 760] }]]) {
    const one = [], three = [];
    for (let seed = 1; seed <= 8; seed++) {
      const page = lands(windows, { w: 1900, h: 982, at: beginning(seed), bottom: true }).snow().flurry({ seed });
      page.play(MINUTE, 100); one.push(Math.max(...open(page)));
      page.play(2 * MINUTE, 100); three.push(Math.max(...open(page)));
      if (name === 'no windows') assert.ok(share(open(page), 0.4) < 0.9, `${name}, seed ${seed}: snow on ${share(open(page), 0.4)} of it`);
    }
    assert.ok(middle(one) >= 1.5, `${name}: the highest is ${middle(one)} after a minute`);
    assert.ok(middle(three) >= 3, `${name}: the highest is ${middle(three)} after three`);
  }
});

test('what comes down on bare ground between two hills lies on the nearer one, a little way into it', () => forSeeds('bare', 12, (random, seed) => {
  // (Snow that stays where it comes down, to see where that is.)
  const kind = { ...SNOW, hills: { ...SNOW.hills, ...STAYS } }, page = lands({}, { w: 1900, at: beginning(seed), bottom: true, kind }).snow();
  page.advance(page.wall + 1);
  const floor = page.heap('floor'), { goal, high, from } = floor.runs[0], bare = c => !(goal[c - from] > ground.bare * high);
  for (let tried = 0; tried < 12; tried++) {
    const c = from + 20 + Math.floor(random() * (goal.length - 40));
    if (!bare(c)) continue;
    floor.h.fill(0);
    for (let k = 0; k < 6; k++) field.tell(page.field, floor, floor.x0 + (c + 0.5) * S);
    let t = page.field.at, near = 0;
    while (page.field.told.n) { field.grow(page.field, t, t + 5, ASKED, page.started); t += 5; }
    page.field.at = t;
    while (bare(c - near) && bare(c + near)) near++;
    const lies = [...floor.h.keys()].filter(k => floor.h[k] > 0);
    assert.ok(lies.length > 0, `what fell on column ${c} is nowhere`);
    for (const k of lies) assert.ok(Math.abs(k - c) >= near - wide && Math.abs(k - c) <= near + ground.blown + wide, `from ${c} to ${k}, and the hill begins ${near} columns away`);
  }
}));

test('where the floor is the very edge of the screen as much lies there as above a bar', () => {
  forSeeds('edge', 4, (random, seed) => {
    const [edge, above] = [982, 1022].map(h => {
      const page = lands({ a: [300, 300, 900, 700] }, { w: 1500, h, floor: { y: 982 }, at: beginning(seed), bottom: true }).snow();
      page.play(3 * MINUTE, 100);
      const { h: lies, show, limit } = page.heap('floor'), was = { lies: [...lies], show: [...show], limit: [...limit] };
      // What slides off a window comes down on it.
      page.see({ a: [900, 300, 1400, 700] }); page.play(500, 100);
      return { ...was, fell: page.fell.map(({ x, units, to, toY }) => [x, units, to, toY]) };
    });
    assert.ok(edge.lies.some(units => units > 0) && edge.show.every(Boolean), `${edge.lies.filter(units => units > 0).length} columns with snow, ${edge.show.filter(Boolean).length} of ${edge.show.length} show`);
    assert.ok(edge.fell.some(([,, to]) => to === 'floor'), 'nothing slides off onto it');
    assert.deepEqual(edge, above);
  });
  // The flakes one sees, too, when frames are slow and a flake goes some pixels with each.
  for (const seed of [1, 2]) {
    const [edge, above] = [982, 1022].map(h => lands({ a: [300, 300, 900, 700] }, { w: 1500, h, floor: { y: 982 }, at: beginning(seed), bottom: true }).snow().flurry({ seed }).play(MINUTE, 100).sum('floor'));
    assert.ok(edge > above * 0.95, `${edge} units, and ${above} above a bar`);
  }
});

// The whole weather, without flakes: then everything comes down by the clock, the same every time.
const windows = { a: [60, 150, 360, 260] };
async function ofIt(at, { on = null, dry = false } = {}) {
  const page = await weather(windows, { at, saves: true });
  try {
    const started = page.wall - (dry ? 20 * MINUTE : 0), set = bottom => page.weather.set({ kind: 'snow', often: ASKED, started, balls: false, bottom });
    set(false);
    page.play(40 * SECOND, 100);
    const before = page.sum('floor');
    if (on !== null) set(true);
    const now = () => { set(on !== null); return { floor: page.sum('floor'), a: page.depths('a') }; };      // (choosing the same again brings the field to this very moment)
    page.play(soon + SECOND, 100);
    const first = now();
    page.play(20 * SECOND, 100);
    return { before, first, ...now() };
  } finally { page.close(); }
}
test('switched on while it snows some lies there within seconds, and not a flake more anywhere else', async () => {
  for (const seed of [1, 2, 3]) {
    const off = await ofIt(beginning(seed)), on = await ofIt(beginning(seed), { on: true });
    assert.deepEqual([off.before, off.floor, on.before], [0, 0, 0]);
    assert.ok(on.first.floor > 30, `seed ${seed}: ${on.first.floor} units after ${soon + SECOND} ms`);
    // (As much of it. In what steps it settled is another matter: less than one can see.)
    for (const [one, other] of [[on.first.a, off.first.a], [on.a, off.a]]) { const sum = list => list.reduce((all, h) => all + h, 0); assert.ok(Math.abs(sum(one) - sum(other)) < 1e-6, 'the window has jumped'); one.forEach((h, c) => assert.ok(Math.abs(h - other[c]) < 0.25, `${h} and ${other[c]} on ${c}`)); }
    assert.ok(on.floor > on.first.floor);
  }
});
test('switched on when it doesn\'t snow, nothing comes', async () => {
  const dry = await ofIt(beginning(4), { on: true, dry: true });
  assert.deepEqual([dry.first.floor, dry.floor], [0, 0]);
});

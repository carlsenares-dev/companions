// Snow at the bottom of the screen (engine/weather/field.js, index.js): how soon there are drifts one sees, where what comes down between two of them goes, and what happens when somebody switches it on while
// it snows.   node --test tools/weather-bottom.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lands, weather, field, beginning, ASKED, SECOND, MINUTE, SNOW } from './lib/snow-lands.mjs';

const S = 3, { landing: { ground, mound }, drifts, soon } = SNOW;
const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1];
// How deep it lies on every column of the bottom that is open to the sky.
const open = page => { const floor = page.heap('floor'), all = []; page.field.landOwner.forEach((owner, k) => { if (owner === 'floor') all.push(floor.h[Math.floor(((k + 0.5) * S - floor.x0) / S)]); }); return all; };
const share = (list, units) => list.filter(h => h >= units).length / list.length;

test('in an ordinary shower the drifts at the bottom are two units deep over a third of it after a minute, and four after three; uneven, with bare ground between them', () => {
  for (const [name, windows] of [['no windows', {}], ['two large ones', { a: [40, 120, 760, 700], b: [800, 180, 1470, 760] }]]) {
    const one = [], three = [];
    for (let seed = 1; seed <= 8; seed++) {
      const page = lands(windows, { w: 1900, h: 982, at: beginning(seed), bottom: true }).snow().flurry({ seed });
      page.play(MINUTE, 100); one.push(share(open(page), 2));
      page.play(2 * MINUTE, 100); three.push(share(open(page), 4));
      const h = open(page), flat = h.filter((v, i) => i && v > 0.5 && Math.abs(v - h[i - 1]) < 0.01).length;
      assert.ok(flat < 0.15 * h.length, `${name}, seed ${seed}: ${flat} of ${h.length} columns are as high as the one beside them`);
      if (name === 'no windows') assert.ok(h.filter(v => v === 0).length > 0.08 * h.length, `${name}, seed ${seed}: no bare ground`);
    }
    assert.ok(middle(one) >= 1 / 3, `${name}: two units over ${middle(one)} of it after a minute`);
    assert.ok(middle(three) >= 1 / 3, `${name}: four units over ${middle(three)} of it after three`);
  }
});

test('what comes down on bare ground between two drifts lies on the nearer one, a little way into it', () => {
  const page = lands({}, { w: 1900, at: beginning(1), bottom: true }).snow(), floor = page.heap('floor'), { cap, n } = floor;
  let tried = 0;
  for (let from = 0; from < n; from++) if (cap[from] === 0 && cap[from - 1] > 0) {
    let to = from;
    while (to < n && cap[to] === 0) to++;
    if (to === n || to - from < 8) continue;
    for (const [c, edge, dir] of [[from + 2, from - 1, -1], [to - 3, to, 1]]) {
      floor.h.fill(0);
      for (let k = 0; k < 6; k++) field.tell(page.field, floor, floor.x0 + (c + 0.5) * S);
      let t = page.field.at;
      while (page.field.told.n) { field.grow(page.field, t, t + 5); t += 5; }
      page.field.at = t;
      const lies = [...floor.h.keys()].filter(k => floor.h[k] > 0);
      assert.ok(lies.length > 0, `what fell on column ${c} is nowhere`);
      for (const k of lies) assert.ok((k - edge) * dir >= -mound && (k - edge) * dir <= ground.blown + 2 * mound, `from ${c} to ${k}, and the drift begins at ${edge}`);
      tried++;
    }
  }
  assert.ok(tried >= 4, `${tried}`);
  assert.ok(drifts.bare.between > 8);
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
    assert.deepEqual(on.first.a, off.first.a, 'the window has jumped');
    assert.deepEqual(on.a, off.a);
    assert.ok(on.floor > on.first.floor);
  }
});
test('switched on when it doesn\'t snow, nothing comes', async () => {
  const dry = await ofIt(beginning(4), { on: true, dry: true });
  assert.deepEqual([dry.first.floor, dry.floor], [0, 0]);
});

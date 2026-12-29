import { designs, live } from './lib/live.mjs';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { apart, lightness } from '../engine/color.js';
import { bringColors, choicesOf, colorChoice, lookFor, skinsFor } from '../engine/skins.js';
import { ownLook } from '../engine/look-over.js';
import { paintedOf } from './lib/our-plays.mjs';
import { createHistory } from '../ui/menu/history.js';
import { createChanges } from '../ui/menu/changes.js';
import { coat } from '../engine/abilities/paintover.js';
import { sleep } from '../engine/acts.js';
import dance from '../engine/abilities/softshoe.js';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { build } from '../maker/plans/player.js';
import { normalize, readSkin } from '../maker/skin/index.js';
import { applyPlan } from '../engine/plans.js';
import { eyeSquares } from './lib/eye-squares.mjs';
import { packed } from '../engine/paint-squares.js';

const id = 'my-000000000001', choice = colorChoice(id), pink = '#FF6FA8';
const list = hex => [{ id, name: hex, colors: [hex] }];
afterEach(() => bringColors([]));

test('plain, painted and held, a new value under the same id draws anew', () => {
  const d = designs.ghost, { main } = choicesOf(d);
  bringColors(list(pink));
  assert.equal(skinsFor(d).at(-1), choice);
  const a = lookFor(d, choice), b = lookFor(d, choice, { [main]: true });
  assert.equal(a.main, pink);
  const held = lookFor(d, choice, { [main]: false });
  assert.equal(held.main, d.body.palette[main]);
  assert.equal(held.whole, a);
  bringColors(list('#000000'));
  assert.notEqual(lookFor(d, choice).id, a.id);
  assert.notEqual(lookFor(d, choice, { [main]: true }).id, b.id);
  assert.ok(Math.abs(lightness(lookFor(d, choice).main) - lightness('#26262B')) < 0.003);
  assert.equal(lookFor(d, choice).skinColor, '#000000');
  bringColors(list('#FEFEFE'));
  assert.equal(lookFor(designs.android, choice).eyes.iris, '#24292F');
  assert.equal(lookFor(designs['loose-shadow'], choice).color('@S').slice(0, 7), '#F6F3ED');
  assert.ok(skinsFor(designs.fox).includes(choice));
});

test('a drawn skin and a color with the same id survive Undo and restart independently', async () => {
  const saved = new Map(), storage = { get: name => saved.get(name) ?? null, set: (name, value) => saved.set(name, String(value)) };
  const skin = paintedOf(designs.bit, 1);
  assert.equal(skin.id, id);
  for (const restart of [false, true]) {
    const world = await live(['bit'], { storage });
    try {
      const { runtime } = world, me = world.me('bit');
      runtime.setOwn('bit', { skins: [skin] });
      if (restart) {
        assert.equal(me.look.key, 'original');
        assert.equal(me.parachute.color, id);
        assert.equal(runtime.getCompanion('bit').skin, choice);
      }
      runtime.setColors(list(pink));
      if (!restart) {
        runtime.setCompanion('bit', { skin: choice, parachute: { color: id } });
        const menu = createChanges({ runtime, around: {}, history: createHistory(), say() {}, redraw() {} });
        menu.set('bit', { skin: id, parachute: { color: choice } }, 'Pink');
        assert.deepEqual([me.look.key, me.parachute.color], [id, choice]);
        await menu.undo();
      }
      assert.deepEqual([me.look.key, me.parachute.color], [choice, id]);
      assert.equal(me.look.skinColor, pink);
    } finally { await world.close(); bringColors([]); }
  }
});

test('an imported player keeps its face and paint follows the shirt', () => {
  const source = readSkin(normalize(TEST_SKINS.gardener.draw()));
  const player = options => applyPlan({ id, name: 'Skin', group: 'Yours', ...build(source, options).design });
  const d = player();
  const { main } = choicesOf(d), { art } = d.body;
  const painted = player({ painted: { front: { body: Array(12).fill('xxxxxxxx') } }, colors: { x: '#123456' },
    follows: { x: { part: 'body', color: d.body.palette[main] } } });
  assert.equal(painted.body.ink.follows.x, main);
  for (const hex of ['#000000', '#101112', pink]) {
    bringColors(list(hex));
    const look = lookFor(painted, choice);
    for (const ch of new Set(art.slice(0, 8).join(''))) if (!d.body.eyes.closed?.[ch]) assert.equal(look.color('@' + ch), d.body.palette[ch], ch);
    assert.equal(look.color('@' + main, 0, 0, 0, 'x'), look.main);
    const squares = { front: packed(art.map(row => row.replace(/./g, '-'))) };
    const separate = lookFor(d, choice, { squares });
    assert.equal(separate.color('@' + main, 0, 0, 0, separate.design.body.ink.drawings.front[0][0]), d.body.palette[main]);
  }
});

for (const moment of ['coat', 'swap', 'sleep', 'dance', 'Show me']) test('gone and back during ' + moment, async () => {
  const world = await live(['clawd']);
  try {
    const { runtime } = world, me = world.me('clawd');
    runtime.setColors(list(pink));
    runtime.setCompanion('clawd', { skin: choice, parachute: { color: choice } });
    await world.until(() => me.idle);
    world.place('clawd', 'window', 600);
    if (moment === 'Show me') {
      runtime.showMe.run('clawd', 'nap');
      await world.until(() => me.sleeping);
    }
    if (moment === 'sleep') {
      runtime.commands.run(me, g => sleep(g, () => false, { bed: false, minMs: 0 }));
      await world.until(() => me.outfit.head === 'nightcap');
    }
    if (moment === 'dance') {
      runtime.commands.run(me, g => dance.idle(g));
      await world.until(() => me.outfit.head === 'tophat');
    }
    if (moment === 'swap') me.pose.swap = { B: 'B' };
    if (moment === 'coat') coat(me, 'red', 5000).progress = 0.4;
    const pose = { ...me.pose }, head = me.outfit.head, baby = { look: me.look };
    me.babies.push({ c: baby });
    for (const hex of [null, pink, '#123456']) {
      runtime.setColors(hex ? list(hex) : []);
      assert.equal(ownLook(me).main, hex ?? me.design.colors.body);
      assert.equal(baby.look, me.look);
      assert.deepEqual(me.pose, pose);
      assert.equal(me.outfit.head, head);
      if (moment === 'Show me') assert.ok(me.sleeping);
      if (moment === 'coat') assert.equal(me.look.coat.progress, 0.4);
      assert.equal(me.parachute.color, hex ? choice : 'match');
      assert.equal(runtime.getCompanion('clawd').skin, choice);
    }
    me.babies.pop();
  } finally { await world.close(); }
});

test('the clearest eye against its lid, or an iris against its white or face, in both views', () => {
  const missing = new Set(), views = ['front', 'side'];
  for (const hex of ['#000000', '#19191B', '#303840', '#888888', pink, '#00FF00', '#EEEEEE', '#FFFFFF']) {
    bringColors(list(hex));
    for (const view of views) {
      let lowest = Infinity, who, count = 0;
      for (const d of Object.values(designs)) {
        const { body } = d, { eyes } = body, look = lookFor(d, choice);
        const tags = [...eyeSquares(d, { view, eyeColors: look.eyes }).values()];
        const resolve = tag => tag.startsWith('#') ? tag : look.color(tag, 0, 0, 0);
        const pairs = [];
        if (body.kind === 'block') pairs.push([look.eye, look.main]);
        else if (eyes.style === 'none') {
          for (const [eye, lid] of Object.entries(eyes.closed ?? {})) if (tags.includes('@' + eye)) pairs.push([resolve('@' + eye), resolve('@' + lid)]);
        } else if (tags.length) {
          const side = view === 'side' && body.side?.art, art = side || body.art, def = { ...eyes, ...side && body.side.eye, ...look.eyes };
          const first = (side ? body.side.eyes : eyes.at)?.[0];
          const iris = resolve(def.iris || (eyes.style === 'block' ? '#1A1A1A' : 'E'));
          if (!['notch', 'bead'].includes(eyes.style)) pairs.push([iris, resolve(def.white || '#FFFFFF')]);
          else if (first) {
            const [x, y] = first, w = eyes.style === 'notch' ? 1 : def.w || 2, h = eyes.style === 'notch' ? 1 : def.h || 3, n = {};
            for (let r = y - 1; r <= y + h; r++) for (let c = x - 1; c <= x + w; c++) {
              const ch = art[r]?.[c];
              if (body.palette[ch] && (c < x || c >= x + w || r < y || r >= y + h)) n[ch] = (n[ch] || 0) + 1;
            }
            const face = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
            if (face) pairs.push([iris, resolve('@' + face)]);
          }
        }
        if (!pairs.length) { missing.add(view + '/' + d.id); continue; }
        count++;
        const distance = Math.max(...pairs.map(pair => apart(...pair)));
        if (distance < lowest) { lowest = distance; who = d.id; }
      }
      console.log(hex, view, count, lowest.toFixed(5), who);
      assert.ok(lowest >= 0.15, who);
    }
  }
  console.log('Unmeasured', [...missing].join(', '));
});

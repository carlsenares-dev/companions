// Each attack of a companion that has several, switched off by itself. Written from what is promised, without a look at how it's done: which
// there are, that one that is off is never taken for a bug while all others are, how often each of them is, all of them off, and Show me.
// The attacks themselves are stand-ins here that write down who was picked and finish the bug.
//   node --test tools/attacks-from-outside.test.mjs
import { app, browser, byChance, closeLeft, open } from './lib/events-outside.mjs';   // (first: it brings what the engine needs of a page)
import { after, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { design, startLive } from './live-runtime.mjs';
import { actionsFor, attackMoves, attacksOn, can, hasSwitch } from '../engine/catalog.js';
import { attackOf, pestFight } from '../engine/acts.js';
import { killMite } from '../engine/pests.js';
import { markedMoments, picksOf } from './lib/marked-plays.mjs';

const EVERYONE = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url)));
const FAR = 20;                                               // of its pixels: further off than this is far

// Who has several, from the files of the attacks themselves: a companion's id -> { style, moves }.
const several = {};
for (const id of EVERYONE) {
  const style = design(id).moves?.attack;
  if (!style || style === 'sword') continue;
  const { default: its } = await import(`../engine/abilities/${style}.js`);
  if (its.moves?.length > 1) several[id] = { style, its, moves: its.moves, keys: its.moves.map(move => `attack.${style}.${move.id}`) };
}
const MANY = Object.keys(several), picked = [], real = new Map();   // (picked: [key, whose it was])
// (Some share one: Santa throws the snowman's snowball, Athena a spear as Ares does. So whoever does it says what it's called.)
for (const { moves } of Object.values(several)) for (const { move } of moves) {
  if (real.has(move)) continue;
  real.set(move, move.attack);
  move.attack = async (g, mite) => { const { id } = g.me.design, its = several[id]; picked.push([its.keys[its.moves.findIndex(one => one.move === move)], id]); killMite(mite); };
}
// (Hermes' own attack doesn't go through his list: one that does stands in for it, as often the one as the other.)
const { its: hermes, moves: his } = several.hermes, { attack: hisOwn } = hermes;
hermes.attack = (g, mite) => his[Math.random() < 0.5 ? 0 : 1].move.attack(g, mite);
afterEach(closeLeft);
after(() => { for (const [move, attack] of real) move.attack = attack; hermes.attack = hisOwn; });

// (alive: false: nobody does anything by itself, so nobody is called away.)
async function live(ids, run, more = {}) {
  const its = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), ...more, options: { gatherings: 'never', alive: false, companions: ids, ...more.options } });
  its.run = async (me, does, ms = 33) => {
    let over = false, wrong = null;
    its.runtime.commands.run(me, async g => { try { await does(g); } catch (error) { wrong = error; } finally { over = true; } });
    for (let i = 0; i < 6000 && !over; i++) await its.step(1, ms);
    if (wrong) throw wrong;
    assert.ok(over, `${me.design.id} doesn't come to an end`);
  };
  picked.length = 0;
  try { await its.step(3); await run(its); assert.deepEqual(its.errors, []); } finally { await its.stop(); }
}
const off = keys => Object.fromEntries(keys.map(key => [key, false]));
// n bugs that stand there at once, this many of its pixels off, and which attack was taken for each.
async function bugs({ run }, me, n, far) {
  const from = picked.length;
  await run(me, async g => {
    for (let i = 0; i < n; i++) {
      const mite = { kind: 'pest', type: 'bug', x: me.x + far * me.s * (i % 2 ? 1 : -1), y: me.y, s: me.s, face: 1, hit: 0, alive: true, back: 3, tall: 5, colors: ['#000000'], alpha: 1, die() {} };
      await attackOf(me)(g, mite);
    }
  });
  const those = picked.slice(from).map(([key]) => key);
  assert.equal(those.length, n, `${me.design.id}: one attack for each bug`);
  return those;
}
// How often each comes when they are picked by these numbers and never the same twice running. (The chance to go from i to j is
// w[j] / (all - w[i]), so i comes w[i] * (all - w[i]) times out of the sum of those.)
function shares(weights) {
  if (weights.length === 1) return [1];
  const all = weights.reduce((sum, w) => sum + w, 0), each = weights.map(w => w * (all - w)), sum = each.reduce((a, b) => a + b, 0);
  return each.map(one => one / sum);
}

// ---------- which there are ----------
test('everybody who has several has each of them by its name, and nobody else has any', () => live(EVERYONE, ({ all }) => {
  for (const id of EVERYONE) {
    const attacks = attackMoves(all[id].design);
    assert.deepEqual(attacks.map(attack => attack.id), several[id]?.keys ?? [], id);
    assert.equal(new Set(attacks.map(attack => attack.label)).size, attacks.length, `${id}: two of one name`);
    for (const attack of attacks) {
      assert.ok(typeof attack.label === 'string' && attack.label.trim(), attack.id);
      assert.deepEqual([hasSwitch(attack.id), can(all[id], attack.id)], [true, true], attack.id);
    }
    assert.deepEqual(attacksOn(all[id]).map(attack => attack.id), attacks.map(attack => attack.id), id);
    assert.deepEqual(actionsFor(all[id].design).filter(action => action.id.startsWith('attack.')), [], `${id}: they are no actions of today's menu`);
  }
  assert.deepEqual([several.ares.keys.length, several.raccoon.keys.includes('attack.banditfight.munch')], [8, true]);
}, { options: { companions: [] } }));

test('the raccoon’s snack isn’t for duels', () => { assert.equal(several.raccoon.moves.find(move => move.id === 'munch').duel, 0); });

// ---------- one off ----------
test('each attack off once: it’s never taken for a bug, near or far, and each of the others is', () => live(MANY, async its => {
  for (const id of MANY) {
    const me = its.all[id], { keys } = several[id];
    for (const key of keys) {
      its.runtime.setCompanion(id, { does: off([key]) });
      assert.deepEqual([can(me, key), attacksOn(me).map(attack => attack.id)], [false, keys.filter(other => other !== key)]);
      const taken = new Set([...await bugs(its, me, 250, 10), ...await bugs(its, me, 250, 60)]);
      assert.deepEqual([...taken].sort(), keys.filter(other => other !== key).sort(), `${id} without ${key}`);
    }
    its.runtime.setCompanion(id, { does: {} });
    assert.deepEqual(new Set([...await bugs(its, me, 300, 10), ...await bugs(its, me, 300, 60)]), new Set(keys), `${id}, all on again`);
  }
}));

test('some off, by chance: just the others are taken, never the same twice running while there is another', () => live(MANY, async its => {
  const { some, one } = byChance('some off');
  for (let round = 0; round < 4; round++) for (const id of MANY) {
    const me = its.all[id], { keys } = several[id], stays = one(keys), gone = some(keys).filter(key => key !== stays), left = keys.filter(key => !gone.includes(key));
    if (!gone.length) continue;
    its.runtime.setCompanion(id, { does: off(gone) });
    for (const far of [10, 60]) {
      const taken = await bugs(its, me, 200, far);
      assert.deepEqual([...new Set(taken)].filter(key => gone.includes(key)), [], `${id} without ${gone}`);
      if (left.length > 1) assert.equal(taken.findIndex((key, i) => i && key === taken[i - 1]), -1, `${id} without ${gone}: twice running`);
      else assert.ok(taken.every(key => key === stays), `${id} with only ${stays}`);
    }
  }
}));

test('with one off the others come as often as their numbers say: anywhere, else near or far, else all the same', () => live(MANY, async its => {
  const wrong = [];
  for (const id of MANY) {
    const me = its.all[id], { moves, keys } = several[id];
    for (const [far, side] of [[8, 'near'], [70, 'far']]) {
      const left = moves.slice(1);
      // (One that has a number for the other side only is left open.)
      if (left.some(move => move.pest === undefined && move[side] === undefined && (move.near ?? move.far) !== undefined)) continue;
      its.runtime.setCompanion(id, { does: off([keys[0]]) });
      const taken = await bugs(its, me, 3000, far), expected = shares(left.map(move => move.pest ?? move[side] ?? 1));
      left.forEach((move, i) => {
        const share = taken.filter(key => key === keys[i + 1]).length / taken.length;
        if (Math.abs(share - expected[i]) > 0.04) wrong.push(`${keys[i + 1]}, ${side}: ${share.toFixed(3)}, not ${expected[i].toFixed(3)}`);
      });
    }
  }
  assert.deepEqual(wrong, []);
}));

test('near is up to 20 of its pixels, at every size', () => live(['ares'], async its => {
  const me = its.all.ares, throwAndThrust = several.ares.keys.filter(key => !/\.(thrust|spearthrow|summon)$/.test(key));   // (a thrust is for near, a throw for far; with a third one either can follow the other)
  for (const size of [-2, 0, 2]) {
    its.runtime.setCompanion('ares', { size, does: off(throwAndThrust) });
    await its.step(3);
    const share = async far => { const taken = await bugs(its, me, 2000, far); return taken.filter(key => key.endsWith('.thrust')).length / taken.length; };
    const [near, far] = [shares([4, 0.4, 1.2])[0], shares([1.5, 3.5, 1.6])[0]];
    for (const [off, expected] of [[FAR - 1, near], [FAR + 1, far]]) assert.ok(Math.abs(await share(off) - expected) < 0.04, `size ${size}, ${off} pixels off`);
  }
}));

// ---------- all on, all off ----------
test('while none is off the attack is the one it always was, and again once the last one is back on', () => live(MANY, async its => {
  const asked = [], were = MANY.map(id => [several[id].its, several[id].its.attack]);
  for (const [one, attack] of were) one.attack = (...args) => { asked.push(one); return attack(...args); };
  try {
    for (const id of MANY) {
      const me = its.all[id], { keys, its: one } = several[id];
      for (const [does, own] of [[{}, true], [off([keys[0]]), false], [{ [keys[0]]: true }, true]]) {
        asked.length = 0;
        its.runtime.setCompanion(id, { does });
        await bugs(its, me, 5, 10);
        assert.deepEqual(asked, own ? Array(5).fill(one) : [], `${id}, ${JSON.stringify(does)}`);
      }
    }
  } finally { for (const [one, attack] of were) one.attack = attack; }
}));

test('all of them off is as if all were on: every bug finds one, and every one is taken', () => live(MANY, async its => {
  for (const id of MANY) {
    const me = its.all[id], { keys } = several[id];
    its.runtime.setCompanion(id, { does: off(keys) });
    assert.deepEqual(its.runtime.getCompanion(id).does, off(keys), `${id}: what was chosen stays`);
    assert.deepEqual(attacksOn(me).map(attack => attack.id), keys, id);
    assert.deepEqual(new Set([...await bugs(its, me, 300, 10), ...await bugs(its, me, 300, 60)]), new Set(keys), id);
  }
}));

// ---------- a whole fight ----------
test('bugs and glitches that really come: the one that is off is never taken, and each fight ends without the bug', () => live(['ares', 'raccoon', 'hermes', 'sloth', 'easter-bunny', 'bat'], async its => {
  const { props } = its.runtime.inspect;
  for (const id of ['ares', 'raccoon', 'hermes', 'sloth', 'easter-bunny', 'bat']) {
    const me = its.all[id];
    for (const key of several[id].keys) {
      its.runtime.setCompanion(id, { does: off([key]) });
      const from = picked.length;
      for (let n = 0; n < 12; n++) await its.run(me, g => pestFight(g, me.anchor, n % 2 ? 'glitch' : 'bug'), 150);
      const taken = picked.slice(from).filter(([, who]) => who === id).map(([key]) => key);
      assert.ok(taken.length > 8, `${id}: ${taken.length} of 12 bugs were fought`);
      assert.ok(!taken.includes(key), `${id} took ${key}, which is off`);
      assert.deepEqual([...props].filter(prop => prop.kind === 'pest' && prop.owner === me), []);
    }
  }
}));

test('an animation somebody made for bugs is played instead of all of them, also with one of them off', () => live(['bit'], async its => {
  const me = its.all.bit, files = markedMoments(design('bit')), { attack } = files;
  its.runtime.setOwn('bit', { animations: [attack] });
  its.runtime.setCompanion('bit', { plays: { attack: picksOf(files).attack }, does: off([several.bit.keys[0]]) });
  await its.step(3);
  for (let n = 0; n < 6; n++) await its.run(me, g => pestFight(g, me.anchor, 'bug'), 100);
  assert.deepEqual(picked, []);
  its.runtime.setCompanion('bit', { plays: {} });
  await its.run(me, g => pestFight(g, me.anchor, 'bug'), 100);
  assert.equal(picked.length, 1);
}));

// ---------- Show me ----------
test('Show me has each of them, right after the two pests, and plays just that one, on a bug, also when it’s off and bugs are off for everyone', () => live(MANY, async its => {
  const { runtime, step } = its;
  its.runtime.setOptions({ events: { bugs: false } });
  for (const id of EVERYONE.filter(id => runtime.isReady(id))) {
    const list = runtime.showMe.list(id), at = list.findIndex(({ key }) => key === 'pests:glitch'), { keys } = several[id];
    assert.deepEqual(list.slice(at + 1, at + 1 + keys.length).map(({ key, action }) => [key, action]), keys.map(key => [key, key]), id);
    assert.deepEqual(list.filter(({ key }) => key.startsWith('attack.')).length, keys.length, id);
    for (const key of id === 'ares' ? keys : [keys.at(-1)]) {
      runtime.setCompanion(id, { does: off([key]) });
      const from = picked.length, seen = new Set();
      let answer = null;
      runtime.showMe.play(id, key).then(said => { answer = said; });
      for (let i = 0; i < 1500 && !answer; i++) { await step(1, 60); for (const prop of runtime.inspect.props) if (prop.kind === 'pest' && prop.owner === its.all[id]) seen.add(prop.type); }
      assert.equal(answer?.played, true, `${key}: ${JSON.stringify(answer)}`);
      assert.deepEqual([picked.slice(from).filter(([, who]) => who === id).map(([key]) => key), [...seen]], [[key], ['bug']], key);
    }
  }
}));

// ---------- before their moves are here ----------
test('one that is off is kept while its moves aren’t here, also when something else is saved then, and is off once they are', async () => {
  for (const host of [browser, app]) {
    const its = host(), all = MANY.slice(0, 12), gone = Object.fromEntries(all.map(id => [id, off([several[id].keys.at(-1)])]));
    let page = await open(its, { all });
    for (const id of all) page.runtime.setCompanion(id, { does: gone[id] });
    await page.close();
    for (let start = 0; start < 3; start++) {
      page = await open(its, { all, here: [] });
      const design = page.runtime.ready(all, { moves: false });
      while (page.waiting.length) page.waiting.shift().arrive();
      await design;
      for (const id of all) {
        const key = several[id].keys.at(-1);
        assert.deepEqual([page.runtime.isReady(id), attackMoves(page.me(id).design), page.runtime.getCompanion(id).does[key]], [false, [], undefined], `${its.name}: ${id}, start ${start + 1}`);
        page.runtime.setCompanion(id, { skin: start % 2 ? 'original' : 'gold' });
        page.runtime.setCompanion(id, { does: { ...page.runtime.getCompanion(id).does, 'fight.duel': start % 2 === 1 } });
      }
      await page.sent();
      for (const id of all) assert.equal(JSON.parse(its.kept.get(`companion.${id}`)).does[several[id].keys.at(-1)], false, `${its.name}: ${id}, saved`);
      if (start === 1) { await page.close(); continue; }       // (this time they never come)
      const moves = page.runtime.ready(all);
      while (page.waiting.length) page.waiting.shift().arrive();
      await moves;
      for (const id of all) assert.deepEqual(attacksOn(page.me(id)).map(attack => attack.id), several[id].keys.slice(0, -1), `${its.name}: ${id}, start ${start + 1}`);
      assert.deepEqual(page.errors, []);
      await page.close();
    }
  }
});

// Exercise each branch on a wide ledge with another companion nearby.
// Let the script itself find room and partners. The token is automatic,
// even though the test picks which script should run.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { allAbilities, SIZES } from './lib/sizes.mjs';
import { branches } from './lib/mode-branches.mjs';
import { observe, audio, displays, flash, sound } from './lib/mode-watch.mjs';

let sample;
observe({
  answer: reason => reason, chance() {}, draw() {}, picked() {}, selected() {}, trip() {}, end() {}, closed() {}, effect() {},
  begin(r, decision) {
    if (!sample) return;
    if (r.id === sample.id) sample.record = r;
    for (const me of r.runs.keys()) {
      if (!decision.members.includes(me)) sample.errors.push('unasked ' + me.design.id);
      if (r.id === sample.id || r.runs.size > 1) sample.people.add(me.design.id);
    }
  },
  branch(g, size, allowed) {
    if (sample && doing(g.me)?.id === sample.id) sample.questions.push([size, allowed]);
  },
  grew(r, d) {
    if (!sample || r.id !== sample.id) return;
    sample.size = r.size;
    for (const me of d.members) sample.people.add(me.design.id);
  },
  glance(me) { if (sample) sample.glances.add(me.design.id); },
});
audio(() => { if (sample) sample.sounds++; });
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (url.endsWith('/abilities/recipient.js')) return { ...result,
    source: result.source.toString().replace('function glance(me, eyes) {', '$& modeWatch.glance(me);') };
  if (!url.endsWith('/runtime/index.js')) return result;
  return { ...result, source: result.source.toString().replace('inspect: { all, cast,', '$& run,') };
} });
const { live, designs } = await import('./lib/live.mjs');
const { doing } = await import('../engine/records.js');
const { ability } = await import('../engine/abilities.js');
const { travelTo } = await import('../engine/travel.js');
const { FLOOR } = await import('../engine/world.js');
const { idleFitsRoom } = await import('../engine/idle-room.js');
const { IDLE_REACH } = await import('../engine/idle-reach-data.js');
const edge = { id: 'ledge', ownerId: 'desk', kind: 'edge', x1: 160, x2: 1380, y: 460 };
const line = { id: 'line', ownerId: 'desk', kind: 'text', x1: 190, x2: 720, y: 650, s: 3, room: 150 };
let start = 1000000;

async function show(id, mode, seed, guest, guestMode = mode, gap = 190) {
  const who = Object.keys(designs).find(name => ['idle', 'travel'].some(key => designs[name].moves?.[key]?.includes(id)));
  assert.ok(who, id);
  const friend = guest ?? (id === 'catcourt' ? 'cat' : who === 'bit' ? 'clawd' : 'bit');
  const w = await live([who, friend], { size: 5, seed: id + seed, start: start += 200000,
    surfaces: id === 'hideintext' ? [edge, line] : [edge], options: { mode, looks: { [friend]: { mode: guestMode } } } });
  const { inspect } = w.runtime, a = w.me(who), b = w.me(friend), move = ability(id);
  const out = { id, mode, people: new Set(), questions: [], props: new Set(), poses: new Set(),
    glances: new Set(), dressed: new Set(), errors: [], sounds: 0, flashes: 0, extent: 0, frames: 0 };
  const restore = displays(inspect.props, (kind, owner, prop) => {
    if (!sample) return;
    out.props.add(kind);
    if (kind === 'worn' && prop.me) out.dressed.add(prop.me.design.id);
    if (flash(kind)) out.flashes++;
    if (sound(kind)) out.sounds++;
  });
  try {
    await w.until(() => a.idle && b.idle);
    w.place(who, edge.id, 550);
    w.place(friend, edge.id, 550 + gap);
    if (id === 'standtall' && !guest) b.activity = 'still'; // otherwise the friend takes the place of the leaf
    // The full draw avoids its previous trial. Otherwise it can pick ice too.
    if (id === 'shrugoff') a.lastForms = { shrugoff: 'frozen' };
    if (id === 'nudge') w.send({ type: 'move', pointerId: 1, x: a.x, y: a.y - 6 });
    const origin = [a.x, a.y, b.x, b.y], travel = !!move.travel;
    sample = out;
    assert.ok(inspect.run(a, { id: travel ? 'far' : id, turn: !travel }, g => travel
      ? travelTo({ ledge: FLOOR, dx: 1320, rest: 'stand' }, g, id)
      : move.idle(g)));
    for (; out.frames < 2000; out.frames++) {
      await w.frame(50);
      if (b.look.coat) out.dressed.add(friend);
      out.other = Math.max(out.other ?? 0, Math.hypot(b.x - origin[2], b.y - b.jump - origin[3]));
      out.extent = Math.max(out.extent, Math.hypot(a.x - origin[0], a.y - a.jump - origin[1]));
      out.poses.add([a.pose.eyes, a.pose.variant, a.pose.armL, a.pose.armR, a.view].join('/'));
      if (w.errors.length || (out.record?.over && a.idle)) break;
    }
    assert.deepEqual(w.errors, []);
    assert.deepEqual(out.errors, []);
    assert.ok(out.record && out.frames < 2000, id + ' did not finish');
    out.travel = travel;
    out.size ??= out.record.size ?? move.size;
    return out;
  } finally { sample = null; restore(); await w.close(); }
}

function evidence(s) {
  return { who: [...s.people], count: s.people.size, props: [...s.props], sounds: s.sounds, flashes: s.flashes,
    px: Math.round(s.extent), otherPx: Math.round(s.other), ms: 50 * s.frames, poses: s.poses.size };
}
const APART = { sharedbuds: 800 };  // alone, it needs its friend too far off to go to
for (const [quiet, louder, names] of branches) for (const id of names.split(' ')) test('both ways of ' + id, async () => {
  // For a random branch (the burnt marshmallow, for example) keep the
  // same seed on both sides. A run that never asked proves nothing.
  for (let seed = 0; seed < 24; seed++) {
    const low = await show(id, quiet === 'small' ? 'ambient' : 'relaxed', seed, undefined, undefined, APART[id]);
    const asked = s => s.questions.find(([size]) => size === louder);     // (it can have asked for a smaller one before)
    if (!asked(low)) continue;
    if (low.questions.some(([size, yes]) => size === quiet && !yes)) continue;     // alone in Relaxed its medium way comes only by chance, else it does a small one
    const high = await show(id, 'wild', seed, undefined, undefined, APART[id]);
    if (!asked(high)) continue;
    assert.deepEqual(asked(low), [louder, false]);
    assert.deepEqual(asked(high), [louder, true]);
    assert.equal(low.size, quiet);
    assert.equal(high.size, louder);
    const a = evidence(low), b = evidence(high);
    if (id === 'shrugoff') {
      assert.ok(low.props.has('ice'));
      assert.ok(['meteor', 'lightning', 'space'].some(kind => high.props.has(kind)));
    }
    console.log(id, seed, JSON.stringify([a, b]));
    assert.ok(a.ms && b.ms && Number.isFinite(a.px + b.px));
    assert.notDeepEqual(a, b, 'two distinct performances');
    assert.ok(a.count <= 2);
    if (quiet === 'small') {
      assert.equal(a.flashes + a.sounds, 0);
      assert.ok(a.px <= 120, 'small move went ' + a.px + ' px');
    }
    return;
  }
  assert.fail('did not reach both branches of ' + id);
});

for (const id of ['paintover', 'regrow', 'knit', 'ship', 'pingpong']) test(id + ' checks the recipient before reaching them', async () => {
  for (const mode of ['ambient', 'wild']) {
    const s = await show(id, 'wild', 0, 'clawd', mode);
    const received = ['ship', 'pingpong'].includes(id) ? s.glances : s.dressed;
    assert.equal(received.has('clawd'), mode === 'wild', mode + ' recipient');
    assert.equal(s.people.has('clawd'), mode === 'wild', mode + ' decision');
    if (!['ship', 'pingpong'].includes(id)) assert.equal(s.size, mode === 'wild' ? 'medium' : 'small');
    console.log(id, mode, JSON.stringify(evidence(s)));
  }
});

// A named partner matters for some meetings. For others, try more than
// one distance and body shape. Don't count merely selecting a candidate.
const companion = { bellyrub: 'cerberus', rainshower: 'baby-dragon', heel: 'cerberus', gatherflowers: 'hades', rivals: 'ares', reflection: 'athena' };
const ALONE = { letters: ['big'], standtall: ['medium', 'big'] };   // letters asks for the way with a friend first, so its list below has that one; standtall draws which
const TOGETHER = { standtall: 'medium' };    // its big way is one of those it does alone
// Alone in Wild, one that also has a quieter way shows its loudest: `shrugoff` alone, say, is big there.
const loudest = (id, size) => branches.reduce((most, [, louder, names]) => names.split(' ').includes(id) && SIZES.indexOf(louder) > SIZES.indexOf(most) ? louder : most, size);
for (const [id, move] of await allAbilities()) {
  if (!move.idle || !Array.isArray(move.size) || !move.size.every(Boolean)) continue;
  if (['paintover', 'knit', 'regrow'].includes(id)) continue; // checked on the recipient above
  test(id + ' alone and with a friend', async () => {
    const who = Object.keys(designs).find(name => designs[name].moves?.idle?.includes(id));
    const guests = companion[id] ? [companion[id]] : move.partners ?? ['clawd', 'bit', 'cat'];
    const partners = guests.filter(name => designs[name] && name !== who);
    assert.ok(partners.length, id);
    const alone = await show(id, 'wild', 0, who === 'bit' ? 'clawd' : 'bit', 'ambient');
    assert.deepEqual([...alone.people], [who]);
    const [solo, pair] = move.size;
    assert.ok((ALONE[id] ?? [loudest(id, solo)]).includes(alone.record.size), id + ' was ' + alone.record.size);
    for (let k = 0; k < 12; k++) {
      const guest = partners[k % partners.length];
      const both = await show(id, 'wild', k, guest, 'wild', [190, 130, 280, 100][k % 4]);
      if (!both.people.has(guest)) continue;
      assert.deepEqual([...both.people], [who, guest]);
      assert.equal(both.record.size, solo === 'big' ? solo : TOGETHER[id] ?? branches.find(([size, , names]) => size === pair && names.split(' ').includes(id))?.[1] ?? pair);
      console.log(id, k, JSON.stringify([evidence(alone), evidence(both)]));
      assert.ok(Number.isFinite(both.extent + both.other + alone.extent));
      if (alone.record.size === 'small') assert.equal(alone.sounds + alone.flashes, 0);
      return;
    }
    assert.fail(id + ' did not reach a meeting with ' + partners.join(', '));
  });
}

test('the idle picker checks both the measured reach and the neighbour', async t => {
  const w = await live(['snail', 'bit'], { size: 5, surfaces: [edge] });
  t.after(() => w.close());
  const a = w.me('snail'), b = w.me('bit');
  await w.until(() => a.idle && b.idle);
  w.place('snail', edge.id, 550); w.place('bit', edge.id, 740);
  const q = { ...edge, room: 420 };
  a.anchor = { ledge: { kind: 'edge', geom: () => q }, rest: 'stand' };
  const entry = IDLE_REACH.snail.rainshower;
  assert.ok(entry.solo);
  assert.equal(idleFitsRoom(a, 'rainshower'), false);
  b.atHome = true;
  assert.ok(idleFitsRoom(a, 'rainshower'));
  q.room = 1;
  assert.equal(idleFitsRoom(a, 'rainshower'), false);
});

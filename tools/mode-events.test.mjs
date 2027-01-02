import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Observe the actual passes, including ownerless pictures and particles.
const drawn = new Set(), bodies = new Set(), sounds = [];
globalThis.eventPaint = { drawn, bodies };
globalThis.Audio = class { play() { sounds.push(this); } };
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (url.endsWith('/runtime/index.js'))
    return { ...result, source: result.source.toString().replace('inspect: { all, cast,', '$& run,') };
  if (!/\/engine\/(stage|companion|particles|skins|travel|fights|fight-help)\.js$/.test(url)) return result;
  // Mark permanent body smoke at its emitter. Dust from touching down
  // belongs to the generation that landed, even after it starts resting.
  let source = result.source.toString()
    .replace(/if \(dust\) fx\.burst\((.*)\);/, 'if (dust) fx.burst($1, { me, n: g.n });')
    .replace('g = 0, life = 600)', 'g = 0, life = 600, landing)')
    .replace('x, y, vx: Math.cos(a) * v,', 'landing, $&')
    .replace('x: b.l + rand(l, r)', 'bodyAura: me.design.body.aura === aura, $&')
    .replace(/function (drawBack|drawInFront|paint)\(p,[^{]+\{/g, '$& globalThis.eventPaint.drawn.add(p);')
    .replace(/function drawCompanion\(me, now[^{]*\) \{/, '$& globalThis.eventPaint.bodies.add(me);')
    .replace('h.booked = { me, n: me.gen, began: me.gen };', '$& globalThis.eventPaint.booked?.(h);');
  if (url.endsWith('/fights.js')) source += '\nexport { standIn };';
  return { ...result, source };
} });

const { live, designs } = await import('./lib/live.mjs');
const { testDesign } = await import('./skin/test-design.mjs');
const { screenMode } = await import('../engine/modes.js');
const { props } = await import('../engine/stage.js');
const { partyOn } = await import('../engine/party.js');
const { duelOn, bigAttack } = await import('../engine/duel.js');
const { doing, during } = await import('../engine/records.js');
const { Cancelled } = await import('../engine/core.js');
const { default: giant } = await import('../engine/abilities/playergiant.js');
const { makeBed } = await import('../engine/abilities/playerbedparts.js');
const { layOver, liesOn } = await import('../engine/look-over.js');
const { rollFor } = await import('./lib/rolls.mjs');
const fights = await import('../engine/fights.js');
const together = await import('../engine/together.js');
const skin = testDesign('gardener');
designs[skin.id] = skin;
designs['skin-soot'] = testDesign('soot');

const current = kind => [...screenMode.events.active].find(h => h.kind === kind);
const picture = kind => [...props].find(p => p.kind === kind);
async function scene(ids, check, extra = {}) {
  const w = await live(ids, { surfaces: [], options: { mode: 'wild' }, ...extra });
  try {
    await w.until(() => w.runtime.inspect.cast.every(me => me.idle), 3000);
    ids.forEach((id, i) => w.place(id, 'floor', [740, 930, 310, 1200][i]));
    await w.frame();
    await check(w, w.runtime.commands, ...ids.map(w.me));
  } finally { await w.close(); }
  assert.deepEqual(w.errors.map(String), []);
}

function cut(h) {
  assert.ok(h?.record && !h.over, 'the event began');
  h.end();
  const ended = h.ended;
  h.end();
  assert.ok(h.over && h.ended === ended);
  assert.ok(!h.record.turn?.owner, 'the turn came back');
  assert.ok(!partyOn() && !duelOn() && !bigAttack());
}

async function clear(w, h, keep = []) {
  const settled = p => p.landing && p.landing.n > h.tokens.get(p.landing.me)?.g.n;
  await w.play(960, 40);
  drawn.clear(); bodies.clear(); sounds.length = 0;
  await w.frame(40);
  for (const ms of [1000, 3000]) {
    if (ms === 3000) await w.play(2000, 40);
    assert.deepEqual([...drawn].filter(p => !p.bodyAura && !settled(p) && !keep.includes(p)).map(p => p.kind), [], 'still painting at ' + ms);
    assert.equal(sounds.length, 0);
    for (const me of w.runtime.inspect.cast) {
      assert.ok(bodies.has(me), 'missing body ' + me.design.id);
      if (ms < 3000) continue;
      assert.ok(me.idle && me.anchor && !doing(me), 'still busy ' + me.design.id);
      assert.ok(!me.held && !me.carrier && !me.moving && !me.evil && !me.tint && !me.dancing && !me.babies.length);
      assert.deepEqual([me.s, me.alpha, me.rot, me.jump, me.pose.armL, me.pose.armR, me.pose.hold, me.pose.variant],
        [4, 1, 0, 0, 'side', 'side', null, null]);
      assert.ok(Math.abs(me.y - 880) <= 2);
    }
  }
  assert.ok(!screenMode.events.active.has(h));
  assert.deepEqual([...props].filter(p => !keep.includes(p)).map(p => p.kind), []);
}

test('music stops with the last note and guests return the same turn', () =>
  scene(['clawd', 'bit'], async (w, c, a, b) => {
    c.startParty(a);
    const h = current('party');
    assert.ok(h.asked);
    drawn.clear();
    await w.until(() => b.dancing && [...drawn].some(p => p.kind === 'sprite' && p.wobble));
    assert.equal(doing(b).turn.owner === h.record, true);
    assert.equal(doing(b).asked, false);
    cut(h);
    await clear(w, h);
  }));

test('the music ends during packing too', () =>
  scene(['clawd', 'bit'], async (w, c, a) => {
    c.startParty(a);
    const h = current('party');
    await w.until(() => h.party && !h.party.on && !a.stand && a.speaker);
    cut(h);
    await clear(w, h);
  }));

test('an invitation cannot retract a click or wake a quiet guest', () =>
  scene(['clawd', 'bit', 'cat', 'fox'], async (w, c, a, b, quiet, clicked) => {
    for (const me of [b, quiet, clicked]) me.sleeping = true;
    quiet.mode = 'ambient';
    c.startParty(a);
    const h = current('party');
    await w.until(() => h.party);
    assert.ok(b.wakeRequest === h && clicked.wakeRequest === h && !quiet.wakeRequest);
    clicked.wakeRequest = true;
    cut(h);
    assert.ok(!b.wakeRequest && clicked.wakeRequest === true);
  }));

test('a spell ends its own chase and the run away', () =>
  scene(['clawd', 'bit'], async (w, c, a, b) => {
    b.does = { ...b.does, 'fight.duel': false };
    w.runtime.showMe.play('clawd', 'fight.evil');
    const h = current('evil');
    await w.until(() => doing(b)?.id === 'flee', 10000);
    assert.ok(h.tokens.has(b) && a.evil.target === b);
    cut(h);
    await clear(w, h);
  }));

test('one birth stops and another family stays', () =>
  scene(['clawd'], async (w, c, a) => {
    w.runtime.showMe.play('clawd', 'babies');
    const h = current('babies');
    await w.until(() => a.babies.length === 1);
    const other = { ...a.babies[0], event: null };
    a.babies.push(other);
    cut(h);
    await w.play(3000, 40);
    assert.ok(a.babies.length === 1 && a.babies[0] === other);
  }));

test('a later run keeps its prop and a stale action cannot open', () =>
  scene(['clawd', 'bit'], async (w, c, a, b) => {
    c.startParty(a);
    await w.until(() => b.dancing);
    const h = current('party'), old = h.tokens.get(b).g;
    const prop = { owner: b, kind: 'new' };
    const { wait } = await import('../engine/core.js');
    c.run(b, async g => {
      props.add(prop);
      await wait(4000, g);
    });
    await w.until(() => props.has(prop));
    const gen = b.gen;
    cut(h);
    await assert.rejects(during(old, 'look', () => assert.fail('stale action')), Cancelled);
    // A derived token with the current number still belongs to the run that began it.
    const borrowed = { me: b, n: gen, began: old.n };
    await assert.rejects(during(borrowed, 'look', () => assert.fail('wrong owner')), Cancelled);
    during(old, 'lounge', () => assert.fail('stale pose'));
    await w.play(3000, 40);
    assert.ok(b.gen === gen && props.has(prop));
  }));

test('the last blow cannot take hold after cancellation', () =>
  scene(['clawd', 'bit'], async (w, c, a, b) => {
    c.startDuel(a, b);
    const h = current('duel');
    await w.until(() => duelOn());
    const shot = fights.standIn(duelOn(), a, b);
    shot.close = false;
    shot.alive = false;
    assert.ok(shot.connected);
    cut(h);
    await Promise.resolve();
    assert.equal(b.alpha, 1, 'a queued blow hid the other fighter');
    await clear(w, h);
  }));

test('a booked helper cannot arrive after the duel ends', () =>
  scene(['ares', 'bit', 'byte'], async (w, c, a, b, helper) => {
    const random = Math.random;
    Math.random = () => rollFor({ pair: null, help: true }, { wins: 4 });
    c.startDuel(a, b);
    const h = current('duel');
    await w.until(() => h.duel);
    Math.random = random;
    const D = h.duel;
    await w.until(() => Number.isFinite(D.endAt));
    let booked;
    globalThis.eventPaint.booked = q => {
      booked = !q.g && q.me === helper && q.booked.n === helper.gen;
      h.end();
    };
    D.endAt = w.now;
    try { await w.until(() => h.over, 20000); }
    finally { delete globalThis.eventPaint.booked; }
    assert.ok(booked && h.tokens.has(helper));
    await clear(w, h);
    assert.ok(!D.help.g && !D.result?.winner);
  }, { storage: new Map([['gods.wins', '4']]) }));

test('a giant built at rest stays off screen after a change to Ambient', () =>
  scene([skin.id], async (w, c, a) => {
    a.does = { ...a.does, playergiant: true };
    assert.ok(w.runtime.inspect.run(a, { id: 'playergiant', turn: true }, giant.idle));
    await w.until(() => picture('giant'), 10000);
    const body = picture('giant');
    await w.play(1000, 20);
    assert.ok(drawn.has(body));
    assert.notEqual(body.phase, 'gone');
    assert.ok(c.setMode('ambient'));
    assert.equal(body.phase, 'gone');
    await w.play(980, 20);
    drawn.clear();
    await w.frame(20);
    assert.ok(!drawn.has(body) && !props.has(body));
    assert.ok(![...drawn].some(p => p.kind === 'square' && !p.bodyAura));
  }));

test('giant feathers disappear while a separate bed and layer stay', () =>
  scene([skin.id, 'skin-soot', 'clawd'], async (w, c, a, b, other) => {
    w.runtime.showMe.play(skin.id, 'fight.ultra', { with: 'skin-soot' });
    const h = current('duel');
    await w.until(() => picture('giant'));
    const bed = makeBed(other, { ledge: other.anchor.ledge, x: other.x + 120 });
    bed.stands();
    const layer = { make: under => Object.create(under) };
    layOver(b, layer);
    await w.until(() => picture('feathers'));
    assert.ok(picture('giant'));
    cut(h);
    await clear(w, h, [bed]);
    assert.ok(drawn.has(bed) && props.has(bed) && liesOn(b, layer));
  }));

test('the pale layer comes off from under a newer one', () =>
  scene(['hades', 'bit'], async (w, c, a, b) => {
    w.runtime.showMe.play('hades', 'fight.ultra', { with: 'bit' });
    const h = current('duel');
    await w.until(() => h.layers.some(([me, layer]) => me === b && liesOn(me, layer)), 20000);
    const top = { make: under => Object.create(under) };
    layOver(b, top);
    cut(h);
    assert.ok(liesOn(b, top) && !b.look.laid.under.laid);
    await clear(w, h);
    assert.ok(liesOn(b, top));
  }));

for (const when of ['before', 'in the last exchange before', 'right after the blow with which', 'after']) test('cancel ' + when + ' a god wins', async () => {
  const after = /after/.test(when);
  const storage = new Map([['gods.wins', '2']]);
  await scene(['ares', 'bit'], async (w, c, a, b) => {
    const random = Math.random;
    Math.random = () => .8;
    c.startDuel(a, b);
    const h = current('duel');
    await w.until(() => h.duel);
    Math.random = random;
    const D = h.duel;
    await w.until(() => Number.isFinite(D.endAt));
    D.endAt = w.now;
    if (when === 'after') await w.until(() => D.result?.winner === a, 30000);
    else if (when !== 'before') await w.until(() => (after ? D.won : D.favor.ends), 30000);
    if (when !== 'after') assert.ok(!D.result);
    cut(h);
    await clear(w, h);
    assert.deepEqual([D.result.winner ?? null, !!D.result.off], after ? [a, false] : [null, true]);
    assert.equal(storage.get('gods.wins'), after ? '3' : '2');
  }, { storage });
});

test('a held fighter keeps the hand', () =>
  scene(['clawd', 'bit'], async (w, c, a, b) => {
    c.startDuel(a, b);
    const h = current('duel');
    await w.until(() => duelOn());
    await w.frame();
    const release = w.pickUp('bit');
    const n = b.gen;
    cut(h);
    await w.play(500);
    assert.ok(b.held && n === b.gen);
    release();
  }));

for (const [kind, part, module, start] of [
  ['party', 'together', together, (c, a) => c.startParty(a)],
  ['duel', 'fights', fights, (c, a, b) => c.startDuel(a, b)],
  ['evil', 'fights', fights, (c, a) => c.turnEvil(a)],
  ['ball', 'together', together, (c, a, b, w) => w.runtime.showMe.play('clawd', 'basketball.throw', { with: 'recycle-bin' })],
]) test(kind + ' before the code arrives', async () => {
  const load = Promise.withResolvers();
  await scene(['clawd', 'recycle-bin'], async (w, c, a, b) => {
    const n = a.gen;
    start(c, a, b, w);
    const h = current(kind);
    assert.ok(h.asked && !h.record && !doing(a));
    h.end();
    load.resolve(module);
    await w.play(1000);
    assert.ok(h.over && !h.record && a.gen === n);
  }, { host: { [part]: () => load.promise } });
});

test('a download from a destroyed runtime cannot start a second duel', async () => {
  const load = Promise.withResolvers();
  let h;
  await scene(['clawd', 'bit'], async (w, c, a, b) => {
    c.startDuel(a, b);
    h = current('duel');
  }, { host: { fights: () => load.promise } });
  assert.ok(h.over);
  await scene(['clawd', 'bit'], async (w, c, a, b) => {
    c.startDuel(a, b);
    const active = current('duel');
    await w.until(() => duelOn());
    load.resolve(fights);
    await w.play(500);
    assert.ok(duelOn() === active.duel && !h.record);
    cut(active);
  });
});

test('ending a sip cannot drop another cup after the sweep', () =>
  scene([skin.id, 'bit'], async (w, c, a, b) => {
    const { DRAWN } = await import('../engine/abilities/playerextras.js');
    const saved = { ...DRAWN };
    try {
      Object.assign(DRAWN, { id: { [skin.id]: 'quick' }, late: false });
      c.startDuel(a, b);
      const h = current('duel');
      await w.until(() => h.duel?.f.get(a)?.doing === 'drinks' && picture('weapon'), 6000);
      cut(h);
      await w.frame();
      assert.ok(!picture('cup'));
      await clear(w, h);
    } finally { Object.assign(DRAWN, saved); }
  }));

test('the bed duel is already stopped at undo and loose blocks go with it', () =>
  scene([skin.id, 'skin-soot'], async (w, c, a, b) => {
    c.startDuel(a, b);
    const h = current('duel');
    await w.until(() => h.duel);
    const D = h.duel, undo = D.undo;
    const blocks = { kind: 'bedbreaks', me: a, owner: null };
    props.add(blocks);
    let stopped = false;
    D.undo = (...args) => {
      stopped = D.over && !D.live();
      undo?.apply(D, args);
    };
    await w.frame();
    assert.ok(D.live() && drawn.has(blocks));
    cut(h);
    assert.ok(stopped && !props.has(blocks));
    await clear(w, h);
  }));

test('destroy empties a live party before a plain runtime draws', async () => {
  let party;
  await scene(['clawd', 'bit'], async (w, c, a, b) => {
    c.startParty(a);
    party = current('party');
    await w.until(() => b.dancing && partyOn());
  });
  assert.ok(party.over && !party.record.turn.owner && !partyOn());
  await scene(['clawd', 'bit'], async w => {
    await w.play(1000);
    assert.ok(!screenMode.events && !partyOn() && !props.size);
    assert.ok(w.runtime.inspect.cast.every(me => me.idle && !doing(me)));
  }, { options: {} });
});

// Independent cuts from the request through the visible animation. Small
// frame steps for setup, longer ones where a song or a spell lasts.
for (const [kind, ids, key, span] of [
  ['party', ['clawd', 'bit'], null, 22000],
  ['duel', ['clawd', 'bit'], null, 5000],
  ['duel', ['ares', 'bit'], 'fight.ultra', 4200],
  ['duel', ['hades', 'bit'], 'fight.ultra', 4600],
  ['duel', [skin.id, 'skin-soot'], 'fight.ultra', 9200],
  ['duel', [skin.id, 'skin-soot'], null, 5000],
  ['ball', ['clawd', 'recycle-bin'], 'basketball.throw', 5000],
  ['evil', ['clawd', 'bit'], 'fight.evil', 7200],
  ['babies', ['clawd'], 'babies', 20000],
]) test(kind + ' at forty moments with ' + ids.join(' and '), async () => {
  const seen = new Set();
  for (let i = 0; i < 40; i++) await scene(ids, async (w, c, a, b) => {
    if (key) w.runtime.showMe.play(ids[0], key, b && kind !== 'evil' ? { with: ids[1] } : {});
    else if (kind === 'party') c.startParty(a);
    else c.startDuel(a, b);
    const h = current(kind);
    assert.ok(h?.asked && !h.over);
    if (!i && !h.record) { h.end(); await clear(w, h); return; }
    await w.until(() => h.record, 1500);
    await w.play(i * span / 40, 40);
    for (const p of props) { seen.add(p.kind); if (p.phase === 'heap' && b.anchor) seen.add('in the heap'); }
    if (a.babies.length) seen.add('babies');
    if (a.evil) seen.add('evil');
    if (duelOn()) seen.add('duel');
    if (partyOn()) seen.add('party');
    if (h.fight) seen.add('hunt');
    cut(h);
    await clear(w, h);
  });
  const expected = key === 'fight.ultra' ? { ares: 'storm', hades: 'handfrombelow', [skin.id]: 'giant' }[ids[0]]
    : kind === 'ball' ? 'file' : kind;
  assert.ok(seen.has(expected), 'never saw ' + expected);
  if (kind === 'evil') assert.ok(seen.has('hunt'));
  // (Up to where the one that loses sits in what is left of its giant.)
  if (expected === 'giant') assert.ok(seen.has('in the heap'), [...seen].join());
});

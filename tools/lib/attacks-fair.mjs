import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { AttackCanvas, shownBox, contact, paintGap, meets } from './attacks-fair-canvas.mjs';
import { ink, install } from './attacks-fair-hooks.mjs';
import { distantContact } from './attacks-fair-contact.mjs';
import { knownFaults } from './attacks-fair-known.mjs';

install();
globalThis.document = { createElement: tag => {
  assert.equal(tag, 'canvas');
  return new AttackCanvas(true);
} };
const { live, designs, ids } = await import('./live.mjs');
const { Cancelled } = await import('../../engine/core.js');
const { clockNow } = await import('../../engine/clock.js');
const { ability, loadAbilities, ultrasOf } = await import('../../engine/abilities.js');
const { attackStyle, walkStyle } = await import('../../engine/catalog.js');
const { TIMES } = await import('../../engine/fight-times.js');
const { attackOnce, ultraOnce, duel } = await import('../../engine/fights.js');
const { baseOf, spanOf } = await import('../../engine/companion.js');
const { FLOOR } = await import('../../engine/world.js');
const { props } = await import('../../engine/stage.js');

const W = 760, H = 480, SIZE = 5, FRAME = 16, REST = 700, PAINT_BEFORE = 120;
// The wide ledge gives dodges room. The other ledges put pressure on height, width and visibility.
const SETUPS = {
  land: { x1: 40, x2: 720, y: 280, foe: 'bit' },
  high: { x1: 40, x2: 720, y: 105, foe: 'bit' },
  edge: { x1: 510, x2: W, y: 270, foe: 'cerberus', edge: true },
  layered: { x1: 40, x2: 720, y: 280, foe: 'cerberus', cover: true },
};
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const width = box => box[2] - box[0];
const height = box => box[3] - box[1];
const nonempty = box => width(box) > 0 && height(box) > 0;
const TOP = 'over the top', SIDE = 'over the side', AIR = 'stays beside the window', HIDDEN = 'hidden by a window';
const OVERLAP = 'end overlap', LEFT = 'left after 300 ms', WINDOW = 'left after window closes';
const NEW = 'new effect after cut', MISS = 'covers on a dodge', HIT = 'hit without drawn contact', DOUBLE = 'two blows in one contact';
const DODGE_HIT = 'hit a dodging opponent', OFF = 'uses a switched-off move';
const LONGEST = 30000;
const grounded = (me, floor) => me.anchor?.rest === 'stand' && !me.moving && !me.held && !me.carrier && me.jump < 2 &&
  Math.abs(me.anchor.ledge.geom()?.y - me.y) <= 2 && (!floor || baseOf(me.anchor) === FLOOR);
const floatingScenes = new Set(['moonbow', 'ultrathink']);
const loose = p => p.kind === 'square' || p.kind === 'star';
const keyOf = (id, move) => `${id}.${move.name}`;

function movesOf(id) {
  const design = designs[id], style = attackStyle(design), own = ability(style)?.moves;
  return [
    ...(own?.filter(m => m.duel !== 0).map(m => ({ name: m.id, move: m.id, style, reach: m.reach, single: false })) ??
      [{ name: style, move: 'own', style, single: true }]),
    ...ultrasOf(design).filter(name => ability(name)?.ultra).map(name => ({ name, ultra: true })),
  ];
}

function trialState(attacker, defender, name, start, options) {
  const effects = new Map(), things = new Set(), faults = new Map(), births = new Map();
  const said = () => `${name} vs ${defender.design.id}`;
  return {
    attacker, defender, effects, things, faults, births, blows: [], frames: [], start,
    picked(duel, me, move) {
      this.duel ??= duel;
      if (me === attacker) this.selected = move.id;
      if (options.whole) this.lastExchange = move;
    },
    began(move) {
      this.move ??= move;
      this.at ??= clockNow();
      if (options.whole) this.lastExchange = move;
    },
    blow(blow) { if (blow.S.from === attacker) this.blows.push(blow); },
    ultraBlow(U, target, t) { if (U.by === attacker && target === defender) this.blows.push({ S: U, lands: true, damage: 1, power: 1, t }); },
    prop(p) { things.add(p); if (!births.has(p)) births.set(p, clockNow()); },
    particle(p, list) { effects.set(p, list); births.set(p, p.born); },
    wants(who) {
      return who && (options.whole || options.cut ? this.capture && (who === attacker || who === defender)
        : who === attacker || who === defender || things.has(who) || effects.has(who));
    },
    fault(rule, t, detail, severity = 0) {
      const row = { rule, case: said(), ms: t - start, detail, severity, options };
      if (!faults.has(rule) || faults.get(rule).severity < severity) faults.set(rule, row);
    },
  };
}

function see(trial, state, time, marks, screen, during) {
  const { attacker, defender } = trial;
  const bodies = [attacker, defender].map(me => marks.filter(mark => mark.who === me && !mark.weapon && mark.alpha >= 0.18));
  // Keep the poses just before contact and the next few frames of the attack's paint.
  const art = marks.filter(mark => trial.things.has(mark.who));
  const frame = {
    time, bodies,
    attack: [...art, ...marks.filter(mark => (mark.who === attacker && mark.weapon) || trial.effects.has(mark.who))],
  };
  trial.frames.push(frame);
  while (trial.frames[0].time < time - PAINT_BEFORE - FRAME) trial.frames.shift();
  for (const blow of trial.blows) {
    if (blow.t >= time - 3 * FRAME && !blow.frames) blow.frames = trial.frames.filter(q => q.time >= blow.t - PAINT_BEFORE);
    else if (blow.t >= time - 3 * FRAME) blow.frames.push(frame);
  }
  if (!during) return;
  for (const [i, me] of [attacker, defender].entries()) {
    const box = shownBox(bodies[i]), name = me.design.id, q = state[i];
    const h = height(box), tooHigh = -box[1], tooWide = Math.max(-box[0], box[2] - W);
    const doing = trial.duel?.f.get(me)?.doing;
    if (nonempty(box) && tooHigh > Math.max(h / 2, q.top)) {
      q.high ??= time;
      const duration = time - q.high;
      if (duration > 150) trial.fault(TOP, q.high, `${name} · ${duration} ms more than half out${doing ? ` · ${doing}` : ''}`, duration);
    } else q.high = null;
    if (nonempty(box) && tooWide > Math.max(h / 3, q.side) + 1) {
      trial.fault(SIDE, time, `${name} · ${Math.round(tooWide)} px beyond the side · x ${Math.round(me.x)}${doing ? ` · ${doing}` : ''}`, tooWide / h);
    }
    const covers = screen.occluders.filter(o => me.behind?.includes(o.id));
    const raw = covers.length && !nonempty(box) && shownBox(bodies[i], false);
    if (raw && nonempty(raw) && me.alpha >= 0.5 && covers.some(o => meets([o.l, o.t, o.r, o.b], raw))) {
      q.hidden ??= time;
      if (time - q.hidden >= 48) trial.fault(HIDDEN, q.hidden, `${name} · ${time - q.hidden} ms`, (time - q.hidden) / 1000);
    } else q.hidden = null;
    // A landing on another surface ends the excursion, as does leaving this height in a fall.
    const on = me.anchor && baseOf(me.anchor).geom(), feet = me.y - me.jump + me.bob;
    const ground = on ?? q.home;
    const beside = ground && (me.x < ground.x1 - me.s || me.x > ground.x2 + me.s) && feet < H - 25;
    const onScenery = art.some(({ box: [l, t, r, b], alpha }) =>
      alpha >= 0.25 && l < me.x + me.s && r > me.x - me.s && t <= feet + 2 * me.s && b >= feet - me.s);
    // These scenes move the attacker by hand, also as their paint fades away.
    const inFlightScene = me === attacker && [...trial.things].some(prop => floatingScenes.has(prop.kind) && props.has(prop));
    const flying = ['fly', 'none'].includes(walkStyle(me.design)) || me.pose.fly || me.chute > 0 || inFlightScene;
    if (beside && !onScenery && !flying && !me.carrier && !me.riding) {
      q.off ??= time;
      if (time - q.off > 650) trial.fault(AIR, q.off, `${name} · ${time - q.off} ms`, (time - q.off) / 1000);
    } else q.off = null;
  }
}

function contacts(trial, name) {
  let prev;
  for (const blow of trial.blows) {
    const { S, t, dodging, lands, damage, power } = blow;
    const frames = blow.frames ?? [];
    const before = frames.filter(q => q.time <= t && q.bodies[1].length).at(-1);
    const paintedBy = q => [...q.attack.filter(mark => !trial.effects.has(mark.who) || mark.who.born <= t), ...q.bodies[0]];
    const way = S.way ?? 'hit';
    if (dodging && lands) trial.fault(DODGE_HIT, t, way, 1);
    if (!lands && (dodging || S.fate === 'out')) {
      const cover = Math.max(0, ...frames.filter(q => Math.abs(q.time - t) <= FRAME).map(q => contact(q.bodies[1], way === 'through' ? q.attack : paintedBy(q), 0.75)));
      if (cover >= 3) trial.fault(MISS, t, `${way} · ${cover * 4} px² of opaque paint`, cover * 4);
    }
    if (lands) {
      if (before && (damage > 0 || S.peace) && !distantContact[name]) {
        let gap = Infinity;
        const allowed = SIZE;
        for (const q of [...frames].sort((a, b) => Math.abs(a.time - t) - Math.abs(b.time - t))) {
          gap = paintGap(q.time <= t ? q.bodies[1] : before.bodies[1], paintedBy(q), allowed, gap);
          if (gap <= allowed) break;
        }
        if (gap > allowed) trial.fault(HIT, t, `${Number.isFinite(gap) ? `${Math.ceil(gap * 10) / 10} px gap` : 'no visible strike'} · ${way}`, Number.isFinite(gap) ? gap : 1000);
      }
      if (damage > power || (damage && prev && (prev.S === S || t - prev.t <= 2 * FRAME))) trial.fault(DOUBLE, t, `${t - (prev?.t ?? t)} ms between damage events`, 1);
      if (damage) prev = blow;
    } else prev = null;
  }
}

function remains(trial, interrupted) {
  // A move can hand a prop over to the scenery when its normal finish leaves it lying there.
  const found = [...trial.things].filter(p => props.has(p) && (interrupted || p.owner !== p)).map(p => p.kind ?? 'prop');
  for (const [p, list] of trial.effects) if (!loose(p) && list.includes(p)) found.push(p.kind ?? 'particle');
  return [...new Set(found)].sort(order).join(', ');
}

async function play(id, move, { fixture, way, cut, at, only, whole, opponent, afterBlow, again } = {}) {
  const { x1, x2, y, foe, edge, cover } = SETUPS[fixture];
  const wanted = opponent ?? foe, other = id === wanted ? (wanted === 'bit' ? 'byte' : wanted === 'nessie' ? 'cerberus' : 'nessie') : wanted;
  const back = { id: 'back', l: x1, t: y, r: x2, b: H, z: 1 };
  const top = { id: 'w', ownerId: back.id, x1, x2, y, kind: 'edge' };
  const front = { id: 'front', l: 570, t: 140, r: 760, b: 350, z: 2 };
  const canvas = new AttackCanvas();
  const world = await live([id, other], {
    canvas, surfaces: [top], occluders: cover ? [back, front] : [back], layered: true,
    width: W, height: H, size: SIZE, seed: `attacks-fair:${id}:${move.name}:${fixture}${again ? ':again' : ''}`,
  });
  const a = world.me(id), b = world.me(other);
  const name = [fixture, whole && 'whole duel', way, cut, cut && `+${at} ms${afterBlow ? ' after the blow' : ''}`, only && `only ${only} on`].filter(Boolean).join(' / ');
  const switches = ability(move.style)?.moves?.map(m => m.id) ?? [];
  if (only) world.runtime.setCompanion(id, { does: Object.fromEntries(switches.map(m => [`attack.${move.style}.${m}`, m === only])) });
  try {
    const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
    const gap = move.ultra ? 22 : way === 'through' ? 16 : (ability(move.style)?.range === 'far' && (move.reach || move.single) && !['flash', 'tridentthrust'].includes(move.name) ? 18 : 3);
    const targetX = edge ? Math.min(x2 - 90, x2 - wide(b) - 25) : fixture === 'layered' ? 485 : 460;
    world.place(id, 'w', Math.max(x1 + wide(a) + 2, targetX - wide(a) - wide(b) - gap * SIZE));
    world.place(other, 'w', targetX);
    const trial = trialState(a, b, name, world.now + 96, { fixture, way, cut, at, only, whole, opponent, afterBlow });
    ink.trial = trial;
    await world.play(96);
    const state = [a, b].map(me => {
      const box = shownBox(canvas.ctx.list.filter(mark => mark.who === me));
      return { home: me.anchor && baseOf(me.anchor).geom(), top: -box[1], side: Math.max(-box[0], box[2] - W) };
    });
    let done = null, result, cutAt = null, lastAttackEnd = null, standingOverlap = null;
    const overlapping = () => {
      const marks = canvas.ctx.list;
      return contact(marks.filter(q => q.who === a && !q.weapon && q.alpha >= 0.5),
        marks.filter(q => q.who === b && !q.weapon), 0.5);
    };
    const closeEnough = () => Math.abs(a.x - b.x) < wide(a) + wide(b) + 4 * SIZE && Math.abs(a.y - b.y) < SIZE;
    world.runtime.commands.runPair(a, b, async (gA, gB) => {
      try {
        result = whole && !move.ultra ? await duel(gA, gB, {
          shown: true, alone: true, hits: [6, 6],
          asks: me => me === a ? { move: move.move, fate: way ? 'out' : 'hit', way } : null,
        }) : only ? await duel(gA, gB, { shown: true, alone: true, hits: [9, 9] })
          : move.ultra ? await ultraOnce(gA, gB, { ultra: move.name })
            : await attackOnce(gA, gB, { move: move.move, fate: way ? 'out' : 'hit', way, began() {} });
      } catch (e) { if (!(e instanceof Cancelled)) throw e; }
      finally { done = world.now; }
    });
    for (let t; (t = world.now) - trial.start < (whole ? 45000 : LONGEST) && (done === null || t - (cut ? Math.max(done, cutAt ?? done) : done) < (cut ? 2100 : whole ? 752 : 352) || !a.idle || !b.idle);) {
      const cutFrom = afterBlow ? trial.blows.find(blow => move.ultra || blow.S.id === move.move)?.t : trial.at;
      if (cut && cutAt === null && cutFrom !== undefined && t - cutFrom >= at && done === null) {
        cutAt = t;
        if (cut === 'window') { world.screen.surfaces = []; world.screen.occluders = []; }
        else if (cut === 'attack') world.runtime.commands.runPair(a, b, (gA, gB) => ink.replacement(() => attackOnce(gA, gB, { move: 'shove', began() {} })));
        else world.runtime.commands.run(a, async () => {});
      }
      if (whole || cut) trial.capture = closeEnough() && [a, b].every(me => grounded(me, false));
      await world.frame(whole && !cut ? 2 * FRAME : FRAME);
      if (whole && !cut) {
        const { duel: D, lastExchange: exchange } = trial;
        const now = world.now;
        const quiet = move.ultra ? exchange && !exchange.on
          : trial.at !== undefined && exchange?.done && D && !D.ultra?.on && [...D.f.values()].every(f => !f.attack && !f.down && !f.heldBy);
        if (!quiet) lastAttackEnd = null;
        else lastAttackEnd ??= now;
        if (lastAttackEnd !== null && now - lastAttackEnd >= REST && [a, b].every(me => grounded(me, false))) {
          const overlap = overlapping();
          if (overlap >= 6) trial.fault(OVERLAP, now, `${overlap * 4} px² overlap after ${now - lastAttackEnd} ms`, overlap * 4);
        }
        continue;
      }
      if (only) {
        if (trial.selected && switches.includes(trial.selected)) {
          if (trial.selected !== only) trial.fault(OFF, world.now, `${only} on · ${trial.selected} played`, 1);
          break;
        }
        continue;
      }
      if (!cut) see(trial, state, world.now, canvas.ctx.list, world.screen, cutAt === null && done === null);
      if (cutAt !== null) {
        const after = world.now - cutAt;
        const lateBirths = [...trial.births].filter(([, born]) => born === world.now && born - cutAt > 50);
        if (lateBirths.length) trial.fault(NEW, world.now, `${after} ms after the cut · ${[...new Set(lateBirths.map(([p]) => p.kind ?? 'prop'))].sort(order).join(', ')}`, after);
        if (cut === 'window' && after === 2 * FRAME) {
          const left = remains(trial, true);
          if (left) trial.fault(WINDOW, world.now, left, 1);
        }
      }
      if (cutAt !== null && a.idle && b.idle && [a, b].every(me => grounded(me, cut === 'window'))) {
        const overlap = overlapping();
        if (overlap >= 6) standingOverlap ??= world.now;
        else standingOverlap = null;
        if (standingOverlap !== null && world.now - standingOverlap >= REST) {
          trial.fault(OVERLAP, standingOverlap, `${overlap * 4} px² overlap for ${world.now - standingOverlap} ms`, overlap * 4);
        }
      } else standingOverlap = null;
      if ((cutAt ?? done) !== null && world.now - (cutAt ?? done) === 304) {
        const left = remains(trial, cutAt !== null);
        if (left) trial.fault(LEFT, world.now, left, 1);
      }
    }
    assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), [], `${keyOf(id, move)} ${name}`);
    if (only) {
      if (!switches.includes(trial.selected)) trial.fault('no enabled move in the duel', world.now, `${only} on · no own move picked`, 1);
      return trial;
    }
    assert.notEqual(done, null, `${keyOf(id, move)} ${name} did not end`);
    if (whole) return trial;
    if (cut && cutAt === null) trial.fault('cut did not reach the move', done, 'the attack ended before the cut', 1);
    if (move.ultra) assert.ok(trial.move?.targets?.includes(b), `${keyOf(id, move)} ${name} did not play its ultra`);
    else assert.equal(trial.selected, move.move, `${keyOf(id, move)} ${name} played a different move`);
    if (!cut) contacts(trial, keyOf(id, move));
    if (!cut && !way && !trial.blows.some(b => b.lands) && !result) trial.fault('no hit on a standing opponent', done, 'no blow landed', 1);
    return Object.assign(trial, { duration: Math.max(FRAME, done - (trial.at ?? done)) });
  } finally { ink.trial = null; await world.close(); }
}

function keep(found, trial) {
  for (const fault of trial.faults.values()) {
    const old = found.find(f => f.rule === fault.rule);
    if (!old) found.push(fault);
    else if (old.severity < fault.severity) found[found.indexOf(old)] = fault;
  }
}

async function measure(id, move, onlyCase) {
  const found = [];
  if (onlyCase) {
    keep(found, await play(id, move, onlyCase));
    return found;
  }
  const whole = await play(id, move, { fixture: 'land' });
  keep(found, whole);
  for (const fixture of ['high', 'edge', 'layered']) keep(found, await play(id, move, { fixture }));
  keep(found, await play(id, move, { fixture: 'land', whole: true, way: move.ultra ? undefined : 'through' }));
  if (!move.ultra) {
    const times = TIMES[move.single ? move.style : `${move.style}.${move.name}`], far = ability(move.style)?.range === 'far';
    for (const way of new Set(far ? [times?.[2]?.includes('l') ? 'hop' : 'under', 'hop', 'through'] : ['back', 'through'])) {
      keep(found, await play(id, move, { fixture: 'land', way }));
    }
  }
  if (whole.at !== undefined) {
    const first = (whole.blows[0]?.t ?? whole.at + whole.duration / 2) - whole.at;
    const cuts = [
      { cut: 'action', at: 0 },
      { cut: 'attack', at: Math.max(0, first - 32) },
      { cut: 'window', at: Math.min(first + 64, whole.duration - 2 * FRAME) },
    ];
    for (const cut of cuts) {
      const shown = await play(id, move, { fixture: 'land', ...cut, at: Math.max(0, cut.at) });
      const overlap = shown.faults.delete(OVERLAP);
      keep(found, shown);
      // The isolated attack can spot an overlap. Ask for the same move in a whole
      // duel to see whether it still happens when the two can make room.
      if (overlap) {
        const when = cut.at >= first ? { at: cut.at - first, afterBlow: true } : { at: Math.max(0, cut.at) };
        const full = await play(id, move, { fixture: 'land', whole: true, cut: cut.cut, ...when });
        if (full.faults.has(OVERLAP)) keep(found, { faults: [full.faults.get(OVERLAP)] });
      }
    }
  }
  const switches = ability(move.style)?.moves?.filter(m => m.duel !== 0) ?? [];
  if (switches.length > 1 && switches[0].id === move.name) {
    const only = switches.at(-1).id;
    let disabled = await play(id, move, { fixture: 'edge', only });
    // (In a short duel, two or three attacks each, it can be chance that none of its own came: another duel tells.)
    if (!switches.some(m => m.id === disabled.selected)) disabled = await play(id, move, { fixture: 'edge', only, again: true });
    keep(found, disabled);
  }
  return found;
}

// The list of known faults made anew, this part's attacks from what they do now and the others as they are (ATTACKS_FAIR_KNOWN=1, the
// five files one after the other).
const KNOWN = new URL('./attacks-fair-known.mjs', import.meta.url);
function writeKnown(faults) {
  const head = readFileSync(KNOWN, 'utf8').split('export const')[0], rows = Object.entries(faults).sort(([a], [b]) => order(a, b));
  writeFileSync(KNOWN, `${head}export const knownFaults = {\n${rows.map(([name, rules]) => `  ${JSON.stringify(name)}: [${rules.map(rule => JSON.stringify(rule)).join(', ')}],\n`).join('')}};\n`);
}

export function fairTests(part = 0, parts = 1) {
  const filter = process.env.ATTACKS_FAIR?.split(','),
    onlyCase = process.env.ATTACKS_FAIR_CASE && JSON.parse(process.env.ATTACKS_FAIR_CASE);
  const companions = [...ids].sort(order).filter((id, i) => filter ? filter.some(key => id === key || key.startsWith(`${id}.`)) : i % parts === part);
  // (Half a minute by itself; on a small machine with other tests beside it, some minutes.)
  test('duel attacks in tight spaces and when cut short', { timeout: 300000 }, async t => {
    await loadAbilities(designs);
    const exercised = new Set(), mismatches = [], found = {}, mended = [];
    for (const id of companions) for (const move of movesOf(id)) {
      const name = keyOf(id, move);
      if (filter && !filter.includes(id) && !filter.includes(name)) continue;
      exercised.add(name);
      let cases;
      try { cases = (await measure(id, move, onlyCase)).sort((a, b) => order(a.rule, b.rule)); }
      catch (error) {
        mismatches.push({ name, error: error.stack });
        if (process.env.ATTACKS_FAIR_LIST) console.log('ATTACKS_FAIR_ERROR', JSON.stringify({ name, error: error.message }));
        continue;
      }
      const actual = cases.map(f => f.rule), expected = knownFaults[name] ?? [];
      if (process.env.ATTACKS_FAIR_LIST) console.log('ATTACKS_FAIR', JSON.stringify({ name, cases }));
      if (actual.length) found[name] = actual;
      if (actual.some(rule => !expected.includes(rule))) mismatches.push({ name, expected, actual: cases });
      // (Somebody who mended one gets no red test for it: it is only said that it can go from the list.)
      const gone = onlyCase ? [] : expected.filter(rule => !actual.includes(rule));
      if (gone.length) mended.push(`${name}: ${gone.join(', ')}`);
    }
    assert.ok(exercised.size, 'no matching attacks');
    if (!filter) for (const name of Object.keys(knownFaults)) {
      if ((companions.includes(name.split('.')[0]) || part === 0 && !ids.includes(name.split('.')[0])) && !exercised.has(name)) mended.push(`${name}: no such attack any more`);
    }
    if (process.env.ATTACKS_FAIR_KNOWN) {
      assert.ok(!filter && !onlyCase && !mismatches.some(row => row.error), 'the list is made from a whole part, without errors');
      const mine = name => companions.includes(name.split('.')[0]) || part === 0 && !ids.includes(name.split('.')[0]);
      writeKnown({ ...Object.fromEntries(Object.entries(knownFaults).filter(([name]) => !mine(name))), ...found });
      return;
    }
    for (const line of mended) t.diagnostic(`no longer needed in attacks-fair-known.mjs: ${line}`);
    assert.deepEqual(process.env.ATTACKS_FAIR_LIST === '1' ? mismatches.filter(row => row.error) : mismatches, []);
  });
}

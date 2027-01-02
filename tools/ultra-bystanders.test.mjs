// All-target ultras on a pretend screen. One design at a time:
//   node tools/ultra-bystanders.test.mjs --attack=ares
// (Or one ultra of a design with several, by its name: --attack=ultrathink.)
// For slower designs, split the ten cuts with --part=1 and --part=2.
// Add --cut=attacker-remove --mutation=tint (or sink, anchor) to check a broken copy.
import assert from 'node:assert/strict';
import test from 'node:test';
import { designs } from './lib/live.mjs';
import { bodyHeight, feet, FRAME, scene, trace, ultras } from './lib/ultra-bystanders.mjs';

const { spotPoint } = await import('../engine/companion.js');
const argument = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.split('=')[1];
const attack = argument('attack'), onlyCut = argument('cut'), mutation = argument('mutation');
const chosen = ultras.filter(({ id, name }) => !attack || attack === id || attack === name);
assert.ok(chosen.length, `no ultra for ${attack}`);
const idOf = me => me.design.id;
// As in gods-finish.test.mjs. Only short-lived marks get time to fade.
const marks = new Set(['cracks', 'shockwave', 'ripple', 'flash', 'splash', 'scorch']);
function pointsOf(s, me) {
  const { width, height } = s.world.screen;
  const boxes = s.regions().find(({ id }) => id === idOf(me))?.parts ?? [];
  if (!me.bbox) return [];
  const points = [];
  for (const box of boxes) {
    const l = Math.max(0, me.bbox.l, box.x), r = Math.min(width, me.bbox.r, box.x + box.width);
    const t = Math.max(0, me.bbox.t, box.y), b = Math.min(height, me.bbox.b, box.y + box.height);
    if (r > l && b > t) points.push({ x: (l + r) / 2, y: (t + b) / 2, l, r, t, b });
  }
  return points;
}
const pointer = (s, type, at) => s.world.send({ type, pointerId: 1, ...at });

function press(s, me, blockers) {
  const points = pointsOf(s, me);
  // Start close to the head, where a held companion follows the pointer.
  const distance = p => Math.hypot(p.x - me.x, p.y - (feet(me) - bodyHeight(me)));
  points.sort((a, b) => distance(a) - distance(b));
  // When they overlap the middle can belong to someone else.
  for (const [u, v] of [[0.5, 0.5], [0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) {
    for (const { l, r, t, b } of points) {
      const at = { x: l + u * (r - l), y: t + v * (b - t) };
      const hit = pointer(s, 'down', at);
      if (hit === idOf(me)) return at;
      if (hit) {
        blockers?.add(typeof hit === 'string' ? hit : hit.thing);
        pointer(s, 'cancel', at);
      }
    }
  }
  return null;
}

async function canPickUp(s, me) {
  const blockers = new Set(), hit = press(s, me, blockers);
  if (!hit) return blockers.size ? `another body took the press (${[...blockers].join(', ')})` : 'no press reached its visible body';
  pointer(s, 'move', { x: hit.x + 8, y: hit.y - 8 });
  for (let i = 0; i < 18 && !me.held; i++) await s.world.frame();
  const held = me.held;
  if (held) {
    // Leave room to test a body that was behind this one.
    pointer(s, 'move', { x: 64, y: 120 });
    await s.world.play(2 * FRAME);
  }
  pointer(s, 'cancel', hit);
  return held ? null : 'the press reached it but it never came into the hand';
}

function grab(s, me, relocate = false) {
  const height = bodyHeight(me);
  let at = press(s, me);
  if (!at) {
    // At some cut frames the target has no click region. Use the host's
    // existing drag handoff at its current position so the cut is on time.
    at = { x: me.x, y: feet(me) - bodyHeight(me) };
    assert.ok(s.runtime.commands.hold(idOf(me), { ...at, pointerId: 1 }), 'host took the drag');
    s.handoffs++;
  }
  const to = { x: at.x + 8, y: at.y - 8 };
  pointer(s, 'move', to);
  s.hand = { me, at, to, relocate, height };
}

const remove = (s, me) => {
  s.runtime.setOnScreen(idOf(me), false);
  assert.ok(!s.runtime.inspect.cast.includes(me), 'removed through the screen switch');
  s.removed = me;
};

const cuts = {
  'attacker-pick-up': s => grab(s, s.A),
  'attacker-remove': s => remove(s, s.A),
  'opponent-pick-up': s => grab(s, s.B),
  'opponent-remove': s => remove(s, s.B),
  'spectator-relocate': s => grab(s, s.C, true),
  'spectator-remove': s => remove(s, s.C),
  'still-and-show-me': s => {
    s.runtime.setCompanion(idOf(s.C), { activity: 'still' });
    assert.equal(s.runtime.getCompanion(idOf(s.C)).activity, 'still');
    s.runtime.showMe.play(idOf(s.E), 'near').then(answer => { s.show = answer; });
  },
  'window-close': s => {
    s.windowUnder = s.C.anchor?.ledge.id === s.world.screen.surfaces[0].id;
    s.world.screen.surfaces.length = 0;
  },
  'duel-off': s => {
    // Replace both runs together. Merely setting D.over leaves the raw
    // tokens live and finish() can still choose a winner.
    for (const me of s.D.fighters) s.runtime.commands.run(me, async () => {});
  },
  'pause-resume': async s => {
    if (!s.runtime.pause || !s.runtime.resume) return false;
    const started = s.draws;
    s.runtime.pause();
    s.world.pass(1000);
    await s.world.frame();
    assert.equal(s.draws, started, 'the runtime rested');
    s.runtime.resume();
  },
};
assert.ok(!onlyCut || Object.hasOwn(cuts, onlyCut), `unknown cut ${onlyCut}`);
const part = argument('part');
assert.ok(!part || (!onlyCut && ['1', '2'].includes(part)), 'use --part=1 or --part=2 without --cut');
const selected = Object.keys(cuts).filter((cut, i) => part ? i % 2 + 1 === Number(part) : !onlyCut || cut === onlyCut);

const defects = {
  tint: me => { me.tint = () => '#ec004b'; },
  sink: me => { me.sink = 1; },
  anchor: me => { me.anchor = null; },
};
assert.ok(!mutation || (Object.hasOwn(defects, mutation) && attack === 'ares' && onlyCut === 'attacker-remove'),
  'a mutation needs --attack=ares --cut=attacker-remove');

function read(me) {
  return { x: me.x, y: feet(me), held: me.held, alpha: me.alpha, height: bodyHeight(me) };
}

function motion(state, before, now, own, hand, elapsed, issue) {
  const dx = now.x - before.x, dy = now.y - before.y;
  const distance = Math.hypot(dx, dy);
  // Compare to the visible body while enlarged, not just its ordinary size.
  const pickupHeight = now.held && hand && elapsed <= hand.acquired + FRAME ? hand.height : 0;
  const height = Math.max(own.s * (own.front.bh + own.front.leg), now.height, before.height, pickupHeight);
  // Fast rises and drops can cover a body height in one frame. A nearby
  // step in the same direction distinguishes that motion from a snap.
  const continues = (x, y, nearX, nearY) => x * nearX + y * nearY >= (x * x + y * y) / 2;
  const pending = state.pending;
  if (pending && !continues(pending.dx, pending.dy, dx, dy)) pending.report();
  state.pending = null;
  const allowance = now.held ? 4 : 0; // A held body can swing a few pixels past its height.
  if (now.alpha > 0 && before.alpha > 0 && !(before.held && !now.held) &&
      distance > height + allowance && !continues(dx, dy, state.dx ?? 0, state.dy ?? 0)) {
    const where = p => `(${Math.round(p.x)}, ${Math.round(p.y)})${p.held ? ' held' : ''}`;
    const report = () => issue('jump', `jumped ${Math.round(distance)} px from ${where(before)} to ${where(now)} in a frame (body ${height} px)`);
    state.pending = { dx, dy, report };
  }
  state.dx = dx;
  state.dy = dy;
  if (distance > 0.05) state.moved = elapsed;
  if (dy > 0.05) state.down = elapsed;
  if (Math.abs(dy) > 0.05) state.vertical = elapsed;
}

function ownShape(me, sh, sitting, state, elapsed) {
  const { bw, bh, leg } = me.shape;
  if (bw === sh.bw && bh === sh.bh && (leg === sh.leg || (sitting && leg === 0))) {
    state.pose = undefined;
    return true;
  }
  // A landing or a clap trades rows for columns for a few frames. A
  // companion that stays flattened fails even if still marked as busy.
  const pose = `${bw}×${bh}+${leg}`;
  if (state.pose !== pose) {
    state.pose = pose;
    state.changed = elapsed;
  }
  return !me.idle && !me.held && elapsed - state.changed < 256 &&
    Math.abs(bw - sh.bw) <= 3 && Math.abs(bh - sh.bh) <= 3 &&
    Math.abs(bw + bh - sh.bw - sh.bh) <= 1 && leg >= 0 && leg <= sh.leg + 1;
}

function restored(s, me, state, elapsed, full, issue) {
  const moving = elapsed - state.moved < 112, falling = elapsed - state.down < 112;
  const jumping = elapsed - state.vertical < 112;
  const { shape, view, anchor } = me, own = s.own.get(me);
  const sh = view === 'side' ? own.side : own.front;
  const sitting = ['sit', 'lounge', 'chair'].includes(anchor?.rest);
  const ground = anchor && spotPoint(me, anchor);
  // A winner can start for the loser with both feet still on the floor,
  // before the trip sets its destination. A window always needs a live anchor.
  const onFloor = Math.abs(feet(me) - s.floorY) <= 2 && me.x >= 0 && me.x <= s.world.screen.width;
  const supported = onFloor || (ground && Math.hypot(me.x - ground.x, me.y - ground.y) <= 3 &&
    (Math.abs(feet(me) - ground.y) <= 3 || jumping));
  const traveling = moving && me.moving && ((me.dest && spotPoint(me, me.dest)) || me.along?.geom());
  if (me.alpha !== 1) issue('alpha', `alpha ${me.alpha}`);
  if ((me.sink ?? 0) !== 0) issue('sink', `sink ${me.sink}`);
  if ((me.tint ?? null) !== own.tint && (typeof me.tint !== 'function' ||
      [own.main, '#655f64', '#dcfa00', '#0000ff'].some(color => me.tint(color) !== color))) issue('tint', 'tint still visible');
  if (me.look.color !== own.color || me.look.color('@main', 0, 0, 0) !== own.main) issue('color', 'its own colors changed');
  if (me.s !== own.s) issue('size', `size ${me.s} instead of ${own.s}`);
  if ((me.pose.form ?? null) !== own.form) issue('form', `form ${me.pose.form}`);
  if (!ownShape(me, sh, sitting, state, elapsed)) {
    issue('shape', `shape ${shape.bw}×${shape.bh}+${shape.leg} instead of ${sh.bw}×${sh.bh}+${sh.leg}`);
  }
  if (!full) return; // Normal swing in the hand while dragging.
  const rotation = Math.abs(Math.atan2(Math.sin(me.rot), Math.cos(me.rot)));
  if (rotation > 0.001 && !traveling && !jumping && anchor?.rest !== 'hang' && anchor?.rest !== 'lean') {
    issue('rotation', `turned ${me.rot.toFixed(2)} radians`);
  }
  if (!me.held && !supported && !traveling && !falling) {
    issue('support', `in the air with no support or fall at (${Math.round(me.x)}, ${Math.round(feet(me))})`);
  }
  if (me.alpha === 1 && !pointsOf(s, me).length) issue('hit', 'no place to pick it up where it shows');
}

function moveHand(s, elapsed) {
  if (!s.hand?.relocate || s.hand.released) return;
  const { at } = s.hand;
  const progress = Math.max(0, Math.min(1, (elapsed - 512) / 480));
  const to = { x: at.x + 8 - 180 * progress, y: at.y - 8 - 20 * progress };
  s.hand.to = to;
  pointer(s, 'move', to);
  if (progress === 1) {
    pointer(s, 'up', to);
    s.hand.released = true;
  }
}

function checkHand(hand, me, elapsed, issue) {
  if (hand?.me !== me || hand.released) {
    if (me.held && elapsed >= 6000) issue('hand', 'still held without a pointer');
    return false;
  }
  // run() waits at most 250 ms for the previous action to stop. Until then it waits where it is, and only then hangs from the hand, by its top.
  if (me.held && me.rotAround === 'top') hand.acquired ??= elapsed;
  else if (hand.acquired !== undefined || elapsed >= 272) issue('hand', hand.acquired !== undefined ? 'came out of the hand' : 'never reached the hand');
  if (me.held && elapsed >= 512) {
    const gap = Math.hypot(me.x - hand.to.x, feet(me) - bodyHeight(me) - hand.to.y);
    if (gap > bodyHeight(me) / 2) issue('drag', `head ${Math.round(gap)} px from the pointer`);
  }
  return true;
}

// In a friendly duel the loser stays down until helped up. Spectators
// instead pop and return dizzy (520 ms). Only extend the loser's own
// observation, and bound both waits so a missing return still fails.
// Whoever is in the air as the attack ends comes down in its own time first (at most 4 seconds, engine/abilities/letdown.js),
// and only then does what the attack did to it.
function recoveryAt({ D, B }, me, state, elapsed, end) {
  if (me.fall) state.fell = elapsed;
  const ordinary = Math.max(end, Math.min(state.fell ?? 0, end + 4000)) + 6000;
  if (!D.ultra.struck.has(me) || me.held) return ordinary;
  state.struck ??= elapsed;
  if (me === B && D.friendly) {
    if (D.met !== undefined || me.idle || me.gen !== state.gen) state.up ??= elapsed;
    return Math.max(ordinary, Math.min(ordinary + 2000, (state.up ?? Infinity) + 256));
  }
  if (me.alpha === 0) state.gone = true;
  if (state.gone && me.alpha === 1) state.back ??= elapsed;
  if (!state.gone && (me.idle || me.gen !== state.gen || elapsed > state.struck + 2000)) return ordinary;
  return Math.max(ordinary, Math.min(state.struck + 7000, (state.back ?? Infinity) + 544));
}

async function trial({ id, name }, cut, ms, span) {
  return scene(id, async s => {
    const { world, runtime, D, A, B, C, E, at } = s;
    const cast = [A, B, C, E], failures = new Map();
    const label = `${id}/${name} ${cut} at ${ms} ms`;
    const record = (who, kind, message, elapsed) => {
      const faults = failures.get(who) ?? new Map();
      if (!faults.has(kind)) faults.set(kind, `${message} (+${elapsed} ms)`);
      failures.set(who, faults);
    };
    s.handoffs = s.draws = 0;
    const rendered = new Map(cast.map(me => [me, read(me)]));
    const states = new Map(cast.map(me => [me, {}]));
    runtime.on('drawn', () => {
      s.draws++;
      if (!s.observing) for (const me of cast) {
        const now = read(me), before = rendered.get(me);
        Object.assign(states.get(me), { dx: now.x - before.x, dy: now.y - before.y });
        rendered.set(me, now);
      }
    });
    if (ms) await world.play(ms);
    assert.ok(world.now === at + ms && D.ultra.on, 'replayed the cut inside the ultra');
    const beforeCut = new Set(runtime.inspect.props), descentBeams = new Set(), hitBefore = D.ultra.struck.has(B);
    for (const me of cast) states.get(me).gen = me.gen;
    if (await cuts[cut](s) === false) return { skipped: true };
    const resumedAt = world.now;
    const latestEnd = span - ms + 2000;
    let remaining = 8000, ultraEnd, descentEnded;
    // Check exactly what was on screen, with the click regions from that
    // frame, before the next animation step runs in a microtask.
    s.observing = true;
    const stop = runtime.on('frame', () => {
      const elapsed = world.now - resumedAt;
      if (!D.ultra.on) ultraEnd ??= elapsed;
      if (A.fall?.own) for (const prop of runtime.inspect.props) {
        if (prop.owner === A && prop.kind === 'moonshaft' && !beforeCut.has(prop)) descentBeams.add(prop);
      }
      else if (descentBeams.size) descentEnded ??= elapsed;
      const end = ultraEnd ?? latestEnd;
      remaining = end + 8000;
      for (const me of cast) {
        const who = idOf(me), state = states.get(me);
        const issue = (kind, what) => record(who, kind, what, elapsed);
        if (!runtime.inspect.cast.includes(me)) {
          if (me !== s.removed) issue('removed', 'disappeared from the on-screen list');
          continue;
        }
        const now = read(me);
        const hand = checkHand(s.hand, me, elapsed, issue);
        motion(state, rendered.get(me), now, s.own.get(me), hand ? s.hand : null, elapsed, issue);
        rendered.set(me, now);
        const deadline = recoveryAt(s, me, state, elapsed, end);
        remaining = Math.max(remaining, deadline + 2000);
        const recovered = ultraEnd !== undefined && elapsed >= deadline;
        if (recovered || (hand && elapsed >= 512)) {
          restored(s, me, state, elapsed, recovered, issue);
        }
      }
      if (ultraEnd !== undefined && elapsed >= end + 3000) {
        // Artemis's descent beam fades for 500 ms after she reaches the surface.
        const descending = prop => descentBeams.has(prop) && elapsed - (descentEnded ?? elapsed) <= 600;
        const props = [...runtime.inspect.props].filter(prop => prop.owner === A &&
          (marks.has(prop.kind) || elapsed >= end + 6000) && !descending(prop));
        const kinds = [...new Set(props.map(prop => prop.kind))].join(', ');
        if (props.length) record(id, 'props', 'attack left ' + kinds, elapsed);
      }
    });
    while (world.now - resumedAt < remaining && world.now - resumedAt < latestEnd + 12000) {
      moveHand(s, world.now - resumedAt);
      const before = s.draws;
      await world.frame();
      assert.ok(s.draws > before, 'runtime did not draw the next frame');
    }
    stop();
    for (const state of states.values()) state.pending?.report();
    if (D.ultra.on || world.now - resumedAt < remaining) {
      record(id, 'timeout', D.ultra.on ? 'attack never ended' : 'recovery never finished', world.now - resumedAt);
    }
    // (Cut after the impact it stays won.)
    const won = D.favor?.winner === A && hitBefore;
    if (cut === 'duel-off' && !(won ? D.result?.winner === A : D.result?.off)) record(id, 'duel', won ? 'it was won, and then not any more' : 'duel was not called off', remaining);
    if (cut === 'still-and-show-me' && s.show?.played !== true) record(idOf(E), 'show', `Show me did not play (${s.show?.reason ?? 'pending'})`, remaining);
    // Probe the actual screen input once the observation is complete. A held
    // companion uses the one pointer until then.
    if (s.hand && !s.hand.released) {
      // Move the held one clear before dropping it, so it cannot hide
      // another companion's hit regions in the pickup probe.
      const clear = { x: 64, y: 120 };
      pointer(s, 'move', clear);
      await world.play(160);
      pointer(s, 'cancel', clear);
      await world.play(64);
      if (s.hand.me === A && id === 'athena' && A.fall?.own) await world.until(() => A.alpha === 1 && A.anchor, 2400); // Starfall hides her during the drop.
    }
    const probes = new Map(runtime.inspect.cast.map(me => [me, null]));
    let cleared;
    do {
      cleared = false;
      for (const me of probes.keys()) {
        const missed = await canPickUp(s, me);
        if (missed) probes.set(me, missed);
        else { probes.delete(me); cleared = true; }
      }
    } while (cleared && probes.size);
    for (const [me, missed] of probes) record(idOf(me), 'hit', missed, world.now - resumedAt);
    return {
      failures: [...failures], errors: world.errors, label, handoffs: s.handoffs, windowUnder: s.windowUnder,
    };
  }, { defect: defects[mutation], name });
}

for (const one of chosen) {
  const { id, name } = one;
  let sampled;
  for (const cut of selected) {
    test(`${id}/${name} ${cut}`, { timeout: 60000 }, async t => {
      sampled ??= trace(id, name);
      const { span, moments } = await sampled;
      const times = mutation ? [moments[2]] : moments;
      let failed = 0, handoffs = 0, under = 0;
      for (const ms of times) {
        try {
          const result = await trial(one, cut, ms, span);
          if (result.skipped) { t.skip('runtime has no pause and resume'); return; }
          const { failures, errors, label } = result;
          handoffs += result.handoffs;
          under += Number(!!result.windowUnder);
          if (errors.length) failures.push(['runtime', new Map(errors.map(e => [String(e), String(e).replace(/\s+/g, ' ')]))]);
          if (failures.length) failed++;
          for (const [who, faults] of failures) t.diagnostic(`${label} ${who} — ${[...faults.values()].join(', ')}`);
        } catch (error) {
          failed++;
          t.diagnostic(`${id}/${name} ${cut} at ${ms} ms fixture — ${String(error).replace(/\s+/g, ' ')}`);
        }
      }
      t.diagnostic(`${times.length} cuts across ${span} ms${handoffs ? `, ${handoffs} host drag handoffs` : ''}${cut === 'window-close' ? `, ${under} with the spectator still on that window` : ''}`);
      assert.equal(failed, 0, `${failed} of ${times.length} cut moments failed`);
    });
  }
}

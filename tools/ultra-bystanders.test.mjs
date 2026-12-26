// All-target ultras on a pretend screen. One design at a time:
//   node tools/ultra-bystanders.test.mjs --attack=ares
// Add --cut=attacker-remove --mutation=tint (or sink, anchor) to check a broken copy.
import assert from 'node:assert/strict';
import test from 'node:test';
import { designs } from './lib/live.mjs';
import { attacks, bodyHeight, feet, scene, trace } from './lib/ultra-bystanders.mjs';

const { spotPoint } = await import('../engine/companion.js');
const argument = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.split('=')[1];
const attack = argument('attack'), onlyCut = argument('cut'), mutation = argument('mutation');
const chosen = attacks.filter(id => !attack || attack === id);
assert.ok(chosen.length, `no ultra for ${attack}`);
const idOf = me => me.design.id;
// As in gods-clash.test.mjs. Only short-lived marks get time to fade.
const marks = new Set(['cracks', 'shockwave', 'ripple', 'flash', 'splash', 'scorch']);
function pointsOf(s, me) {
  const { width, height } = s.world.screen;
  const boxes = s.regions().find(({ id }) => id === idOf(me))?.parts ?? [];
  if (!me.bbox) return [];
  const points = [];
  for (const box of boxes) {
    const l = Math.max(0, me.bbox.l, box.x), r = Math.min(width, me.bbox.r, box.x + box.width);
    const t = Math.max(0, me.bbox.t, box.y), b = Math.min(height, me.bbox.b, box.y + box.height);
    if (r > l && b > t) points.push({ x: (l + r) / 2, y: (t + b) / 2 });
  }
  return points;
}
const pointer = (s, type, at) => s.world.send({ type, pointerId: 1, ...at });

function press(s, me) {
  const points = pointsOf(s, me);
  // Start close to the head, where a held companion follows the pointer.
  const distance = p => Math.hypot(p.x - me.x, p.y - (feet(me) - bodyHeight(me)));
  for (const at of points.sort((a, b) => distance(a) - distance(b))) {
    const hit = pointer(s, 'down', at);
    if (hit === idOf(me)) return at;
    if (hit) pointer(s, 'cancel', at);
  }
  return null;
}

async function canPickUp(s, me) {
  const hit = press(s, me);
  if (!hit) return false;
  pointer(s, 'move', { x: hit.x + 8, y: hit.y - 8 });
  for (let i = 0; i < 18 && !me.held; i++) await s.world.frame();
  const held = me.held;
  pointer(s, 'cancel', hit);
  return held;
}

function grab(s, me, relocate = false) {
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
  s.hand = { me, at, to, relocate };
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
  'duel-off': s => { s.D.over = true; }, // End both duel tokens at once.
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

const defects = {
  tint: me => { me.tint = () => '#ec004b'; },
  sink: me => { me.sink = 1; },
  anchor: me => { me.anchor = null; },
};
assert.ok(!mutation || (Object.hasOwn(defects, mutation) && attack === 'ares' && onlyCut === 'attacker-remove'),
  'a mutation needs --attack=ares --cut=attacker-remove');

function read(me) {
  return { x: me.x, y: feet(me), held: me.held, alpha: me.alpha };
}

const HOPS = ['normal', 'squash', 'stretch', 'side', 'sideSquash', 'sideStretch'];
function ownShape(me, sh, sitting, strict) {
  const { bw, bh, leg } = me.shape;
  if (bw === sh.bw && bh === sh.bh && (leg === sh.leg || (sitting && leg === 0))) return true;
  if (strict) return false;
  // Walking, hopping, sitting down and getting back up can pass through
  // intermediate sizes between the design's own shapes.
  const poses = HOPS.map(name => me.shapes[name]).filter(Boolean);
  return ['bw', 'bh', 'leg'].every(field => {
    const sizes = poses.map(pose => pose[field]);
    if (sitting && field === 'leg') sizes.push(0);
    return me.shape[field] >= Math.min(...sizes) && me.shape[field] <= Math.max(...sizes);
  });
}

function restored(s, me, { full, moving, falling, jumping }, issue) {
  const { shape, view, anchor } = me, own = s.own.get(me);
  const sh = view === 'side' ? own.side : own.front;
  const sitting = ['sit', 'lounge', 'chair'].includes(anchor?.rest);
  const ground = anchor && spotPoint(me, anchor);
  const supported = ground && Math.hypot(me.x - ground.x, me.y - ground.y) <= 3 &&
    (Math.abs(feet(me) - ground.y) <= 3 || jumping);
  const traveling = moving && me.moving && ((me.dest && spotPoint(me, me.dest)) || me.along?.geom());
  if (me.alpha !== 1) issue('alpha', `alpha ${me.alpha}`);
  if ((me.sink ?? 0) !== 0) issue('sink', `sink ${me.sink}`);
  if ((me.tint ?? null) !== own.tint && (typeof me.tint !== 'function' ||
      [own.main, '#655f64', '#dcfa00', '#0000ff'].some(color => me.tint(color) !== color))) issue('tint', 'tint still visible');
  if (me.look.color !== own.color || me.look.color('@main', 0, 0, 0) !== own.main) issue('color', 'its own colors changed');
  if (me.s !== own.s) issue('size', `size ${me.s} instead of ${own.s}`);
  if ((me.pose.form ?? null) !== own.form) issue('form', `form ${me.pose.form}`);
  if (!ownShape(me, sh, sitting, me.idle || me.held)) {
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

// In a friendly duel the loser stays down until helped up. Spectators
// instead pop and return dizzy (520 ms). Only extend the loser's own
// observation, and bound both waits so a missing return still fails.
function recoveryAt({ D, B }, me, state, elapsed, limit) {
  if (!D.ultra.struck.has(me) || me.held) return 6000;
  state.struck ??= elapsed;
  if (me === B && D.friendly) {
    if (D.met !== undefined || me.idle || me.gen !== state.gen) state.up ??= elapsed;
    return Math.max(6000, Math.min(limit, (state.up ?? limit) + 256));
  }
  if (me.alpha === 0) state.gone = true;
  if (state.gone && me.alpha === 1) state.back ??= elapsed;
  if (!state.gone && (me.idle || me.gen !== state.gen || elapsed > state.struck + 2000)) return 6000;
  return Math.max(6000, Math.min(state.struck + 7000, (state.back ?? Infinity) + 544));
}

async function trial(id, cut, ms, span) {
  return scene(id, async s => {
    const { world, runtime, D, A, B, C, E, at } = s;
    const cast = [A, B, C, E], failures = new Map();
    const label = `${id}/${designs[id].fight.ultra} ${cut} at ${ms} ms`;
    const record = (who, kind, message, elapsed) => {
      const faults = failures.get(who) ?? new Map();
      if (!faults.has(kind)) faults.set(kind, `${message} (+${elapsed} ms)`);
      failures.set(who, faults);
    };
    s.handoffs = s.draws = 0;
    const rendered = new Map(cast.map(me => [me, read(me)]));
    runtime.on('drawn', () => {
      s.draws++;
      if (!s.observing) for (const me of cast) rendered.set(me, read(me));
    });
    if (ms) await world.play(ms);
    assert.ok(world.now === at + ms && D.ultra.on, 'replayed the cut inside the ultra');
    const states = new Map(cast.map(me => [me, { gen: me.gen }]));
    if (await cuts[cut](s) === false) return { skipped: true };
    const resumedAt = world.now;
    const latestEnd = span - ms + 2000;
    let remaining = 8000, ultraEnd, acquired = false;
    // Check exactly what was on screen, with the click regions from that
    // frame, before the next animation step runs in a microtask.
    s.observing = true;
    const stop = runtime.on('frame', () => {
      const elapsed = world.now - resumedAt;
      if (!D.ultra.on) ultraEnd ??= elapsed;
      const end = ultraEnd ?? latestEnd;
      remaining = Math.max(8000, end + 3000);
      for (const me of cast) {
        const who = idOf(me), state = states.get(me);
        const issue = (kind, what) => record(who, kind, what, elapsed);
        if (!runtime.inspect.cast.includes(me)) {
          if (me !== s.removed) issue('removed', 'disappeared from the on-screen list');
          continue;
        }
        const before = rendered.get(me), now = read(me), own = s.own.get(me);
        const height = own.s * (own.front.bh + own.front.leg);
        const distance = Math.hypot(now.x - before.x, now.y - before.y);
        if (now.alpha > 0 && before.alpha > 0 && !(before.held && !now.held) && distance > height + 1) {
          issue('jump', `jumped ${Math.round(distance)} px in a frame (body ${height} px)`);
        }
        if (distance > 0.05) state.moved = elapsed;
        if (now.y - before.y > 0.05) state.down = elapsed;
        if (Math.abs(now.y - before.y) > 0.05) state.vertical = elapsed;
        rendered.set(me, now);
        const hand = s.hand?.me === me && !s.hand.released;
        if (hand) {
          acquired ||= me.held;
          // run() waits at most 250 ms for the previous action to stop.
          if (!me.held && (acquired || elapsed >= 272)) issue('hand', acquired ? 'came out of the hand' : 'never reached the hand');
          if (me.held && elapsed >= 512) {
            const { x, y } = s.hand.to;
            const gap = Math.hypot(me.x - x, feet(me) - bodyHeight(me) - y);
            if (gap > bodyHeight(me) / 2) issue('drag', `head ${Math.round(gap)} px from the pointer`);
          }
        } else if (me.held && elapsed >= 6000) {
          issue('hand', 'still held without a pointer');
        }
        const deadline = recoveryAt(s, me, state, elapsed, end + 6000);
        remaining = Math.max(remaining, deadline + 2000);
        if (elapsed >= deadline || (hand && elapsed >= 512)) restored(s, me, {
          full: elapsed >= deadline, moving: elapsed - state.moved < 112,
          falling: elapsed - state.down < 112, jumping: elapsed - state.vertical < 112,
        }, D.ultra.on ? (kind, what) => issue('during-' + kind, what + ' during attack') : issue);
      }
      if (elapsed >= 6000) {
        const props = [...runtime.inspect.props].filter(prop => prop.owner === A &&
          (elapsed >= end + 3000 || !marks.has(prop.kind)));
        const kinds = [...new Set(props.map(prop => prop.kind))].join(', ');
        if (props.length) {
          if (D.ultra.on) record(id, 'late', 'attack still running with ' + kinds, elapsed);
          else record(id, 'props', 'attack left ' + kinds, elapsed);
        }
      }
    });
    while (world.now - resumedAt < remaining && world.now - resumedAt < latestEnd + 12000) {
      moveHand(s, world.now - resumedAt);
      const before = s.draws;
      await world.frame();
      assert.ok(s.draws > before, 'runtime did not draw the next frame');
    }
    stop();
    if (cut === 'still-and-show-me' && s.show?.played !== true) record(idOf(E), 'show', `Show me did not play (${s.show?.reason ?? 'pending'})`, remaining);
    // Probe the actual screen input once the observation is complete. A held
    // companion uses the one pointer until then.
    if (s.hand && !s.hand.released) {
      pointer(s, 'cancel', s.hand.to);
      await world.frame();
    }
    for (const me of [...runtime.inspect.cast]) {
      if (!await canPickUp(s, me)) record(idOf(me), 'hit', 'could not pick up its visible body', world.now - resumedAt);
    }
    return {
      failures: [...failures], errors: world.errors, label, handoffs: s.handoffs, windowUnder: s.windowUnder,
    };
  }, defects[mutation]);
}

for (const id of chosen) {
  let sampled;
  for (const cut of Object.keys(cuts).filter(cut => !onlyCut || cut === onlyCut)) {
    test(`${id}/${designs[id].fight.ultra} ${cut}`, { timeout: 60000 }, async t => {
      sampled ??= trace(id);
      const { span, moments } = await sampled;
      const times = mutation ? [moments[2]] : moments;
      let failed = 0, handoffs = 0, under = 0;
      for (const ms of times) {
        try {
          const result = await trial(id, cut, ms, span);
          if (result.skipped) { t.skip('runtime has no pause and resume'); return; }
          const { failures, errors, label } = result;
          handoffs += result.handoffs;
          under += Number(!!result.windowUnder);
          if (errors.length) failures.push(['runtime', new Map(errors.map(e => [String(e), String(e).replace(/\s+/g, ' ')]))]);
          if (failures.length) failed++;
          for (const [who, faults] of failures) t.diagnostic(`${label} ${who} — ${[...faults.values()].join(', ')}`);
        } catch (error) {
          failed++;
          t.diagnostic(`${id}/${designs[id].fight.ultra} ${cut} at ${ms} ms fixture — ${String(error).replace(/\s+/g, ' ')}`);
        }
      }
      t.diagnostic(`${times.length} cuts across ${span} ms${handoffs ? `, ${handoffs} host drag handoffs` : ''}${cut === 'window-close' ? `, ${under} with the spectator still on that window` : ''}`);
      assert.equal(failed, 0, `${failed} of ${times.length} cut moments failed`);
    });
  }
}

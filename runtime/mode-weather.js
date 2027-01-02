// Only hosts with a weather slot and a screen mode can opt in. Keep the
// clock local even when several screens share the same saved times.
import { cast } from '../engine/companion.js';
import { modeOf, screenMode } from '../engine/modes.js';
import { row } from '../engine/mode-rules.js';
import { doing } from '../engine/records.js';
import { props } from '../engine/stage.js';

// Include approaches, reactions and the outer play while a trip borrows
// its turn. Stop both partners even if replacing the first closes the record.
function pause(stop) {
  const cuts = new Map();
  for (const p of props) if (p.kind === 'specks' && !doing(p.me)?.asked) props.delete(p);
  for (const me of cast) {
    for (let r = doing(me); r; r = r.outer) {
      if (r.asked || !(r.snow || ['up', 'snowball', 'snowFight', 'snowman', 'flake', 'hit'].includes(r.id))) continue;
      for (const [member, gen] of r.runs) cuts.set(member, gen);
      break;
    }
  }
  for (const [me, gen] of cuts) if (me.gen === gen) {
    for (let r = doing(me); r; r = r.outer) if (r.things) for (const p of r.things) props.delete(p);
    stop(me);
  }
}

export function modeWeather({ saved, options, inForce, snowsUntil, snowsAlways, snowedBetween, times, stop }) {
  let mode = modeOf();
  const fieldOf = inMode => (inMode === 'ambient' ? 'calm' : 'kind');
  // By the switch of that mode: its own, where what a person changed about the modes counts. Else there is one for Ambient and one for
  // the others.
  function isOn(edit, inMode = mode) {
    const verdict = !import.meta.companionsEmbed && screenMode.verdict;
    if (verdict) return verdict.isOn(inMode, 'snow');
    const field = fieldOf(inMode), value = edit?.[field] ?? saved[field];
    return value === 'snow' || (!value && row(inMode).may.snow);
  }
  // Somebody wanted snow in that mode all the same, for once: as saved (`once`), for the shower that was asked for last, until the
  // snow is stopped. Whoever writes it there takes it away when that shower has melted or its mode is left (README.md, Weather).
  let text = null, once = null;
  function isOnce(inMode) {
    if (!saved.once) return false;
    if (text !== saved.once) {
      text = saved.once;
      try { once = JSON.parse(text); } catch { once = null; }
    }
    const { started, ended } = options();
    return once?.mode === inMode && once.started === started && started > ended;
  }
  const kind = (edit, inMode = mode) => (isOn(edit, inMode) || (!edit?.[fieldOf(inMode)] && isOnce(inMode)) ? 'snow' : 'off');
  let on = kind() === 'snow', until = 0, melt = 0;
  let retired = null, after = 0, restart = 0, previous = options(), lastOften = saved.often;

  function apply(now) {
    now.kind = kind();
    if (now.kind === 'snow' && !isOn()) now.often = 'never';      // (by itself: only what was asked for)
    else if (!saved.often && (row(mode).may.snow || !import.meta.companionsEmbed && screenMode.verdict)) now.often = row(mode).clocks.snow;
    if (retired === now.started) {
      now.started = restart;
      now.more = 0;
      if (restart) now.gentle = true;
    }
    now.ended = Math.max(now.ended, after);
    return now;
  }

  // A requested shower can bridge two natural ones. Find the last
  // natural start to exclude, without skipping a future custom shower
  // in this same slot. A stop here is never paired with a saved start.
  function resume(wall) {
    const now = options(wall);
    retired = now.started;
    restart = after = 0;
    const { often } = inForce(wall);
    if (snowsAlways({ ...now, often })) {
      restart = wall;
      after = wall - 1;
      // A same-frame restart is fresh. Once melting has begun let it finish.
      if (melt === wall + times.clearing.heaps) melt = wall;
      until = 0;
    } else {
      const to = Math.max(until, wall + 1);
      after = snowedBetween(to - times.melting.replay, to, often, 0).parts.at(-1)?.start ?? 0;
    }
  }

  return {
    kind, apply,
    pause: () => pause(stop),
    // Another mode on the screen, or (`change`) the same one with its switches changed: what falls by a switch that is off now ends, and by
    // one that is on now none of what fell before comes again. Answers whether there was anything to do.
    mode(next, wall, change) {
      const old = inForce(wall), was = isOn();
      // (What was asked for in the mode that is left ends with it, also where the new one has snow.)
      const wasOnce = !import.meta.companionsEmbed && screenMode.verdict && next !== mode && on && !was;
      mode = next;
      change?.();
      if (change && isOn() === was) return false;
      if (on && kind() === 'off') {
        const end = snowsUntil(wall, old.often, old.started, old.ended);
        if (end < Infinity) until = Math.max(until, end);
      } else if ((!on || wasOnce) && kind() === 'snow') resume(wall);
      return true;
    },
    // Before the first picture there is nothing to end, and what falls already is to be seen.
    begin(change) { change(); on = kind() === 'snow'; },
    update(wall, edit, present, received) {
      const was = on;
      on = kind() === 'snow';
      if (was && !on) {
        pause(stop);
        if (!edit && present && !melt) melt = wall + times.clearing.heaps;
      }
      if (!edit) return;
      const now = options(wall);
      // A relay can repeat the entire snapshot for a single changed field.
      if ((!received && edit.started != null) || now.started !== previous.started || now.ended !== previous.ended) {
        retired = null;
        after = restart = until = 0;
        if (melt) melt = wall;
      }
      if (saved.often !== lastOften && retired !== null) {
        until = 0;
        resume(wall);
      }
      previous = now;
      lastOften = saved.often;
    },
    clearing: wall => wall < melt,
    over() { melt = on ? 0 : Date.now() + times.clearing.heaps; },
    thaw(next, wall, ended) {
      // The local cutoff excludes an old shower. It isn't the time
      // when the heaps began melting on this screen.
      if (wall < melt) { next.ended = ended; next.thaw = melt; }
    },
    melted(wall) {
      if (!melt || wall < melt) return false;
      melt = 0;
      return true;
    },
    show(next, wall) {
      next.show = true;
      next.balls = false;
      if (next.started && next.started <= next.ended) {
        next.started = wall;
        next.ended = wall - 1;
      }
    },
  };
}

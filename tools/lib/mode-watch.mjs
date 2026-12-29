// Install before importing the runtime. Only the test loader sees these
// taps. In particular a successful question is never evidence of a start.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';

export function observe(observer) {
  globalThis.modeWatch = observer;
  const root = new URL('../../engine/', import.meta.url).href;
  registerHooks({ load(url, context, next) {
    const result = next(url, context);
    const director = url.endsWith('/runtime/mode-director.js');
    if (!director && !url.startsWith(root)) return result;
    let source = result.source.toString();
    function change(where, replacement) {
      assert.equal(source.split(where).length, 2, where);
      source = source.replace(where, replacement);
    }
    switch (director ? 'director' : url.slice(root.length)) {
      case 'director':
        change('const forced = opening?.due.has(timer.kind);', `$&
          modeWatch.tick?.(timer, dt, ended + gap - now,
            () => !forced && !blocked && timer.part.code && players(timer.kind, true).length);`);
        change('return h.start(() => {', '$& modeWatch.attempt?.(timer);');
        change('timer.last = clockNow();', '$& modeWatch.spend?.(timer, visible, ended, events.opening?.due.has(kind));');
        break;
      case 'bystander.js':
        change('return !screenMode.cast.some(', 'const room = !screenMode.cast.some(');
        change('10 * env.S));', '$& modeWatch.room?.(players, room); return room;');
        break;
      case 'mode-rules.js':
        change('return Math.random() >= share;', `const lost = Math.random() >= share;
          modeWatch.medium?.(decision, !lost);
          return lost;`);
        break;
      case 'records.js':
        change('return limits(me, what, others, outer);', 'return modeWatch.answer(limits(me, what, others, outer));');
        change('active.set(g.me, r);\n  }', '$& modeWatch.begin(r, decision, continued);');
        change('r.over = true;', 'modeWatch.end(r); $&');
        change('r.runs.clear();', 'modeWatch.closed(r); $&');
        change('if (!allowed) return false;', 'modeWatch.branch(g, size, allowed); $&');
        change('raise(yes.owner, yes.size);', '$& modeWatch.grew(r, yes);');
        change('raise(decision.owner, decision.size);', '$& modeWatch.effect(me, decision);');
        break;
      case 'acts.js':
        change('const r = Math.random(), a = me.anchor, level = activityOf(me)', 'modeWatch.chance(me, ownWays); $&');
        change('const { me } = g, ways = ownWays(me);', '$& modeWatch.draw(me, ways, small);');
        change('decision = admit(me, { id, turn: true });', 'modeWatch.picked(me, id); $&');
        change('const { id } = decision.what;', '$& modeWatch.selected(decision);');
        break;
      case 'travel.js':
        change('trip.what.id = way.route', 'modeWatch.trip(trip); $&');
        break;
      default: return result;
    }
    return { ...result, source };
  } });
}

// Measure effects at insertion, including ones removed within a frame.
export function displays(props, report) {
  const add = props.add, watched = new WeakSet();
  props.add = function (p, by) {
    report(p.kind, p.owner, p);
    // Some props flash later, without adding a separate flash object.
    if (!watched.has(p)) for (const key of ['flash', 'flashAt']) {
      const field = Object.getOwnPropertyDescriptor(p, key);
      if (!field?.writable || !field.configurable) continue;
      watched.add(p);
      let value = p[key];
      Object.defineProperty(p, key, {
        configurable: true, enumerable: field.enumerable, get: () => value,
        set(next) {
          if (key === 'flashAt' || p.kind === 'storm' ? next > value : next && !value) report('flash', p.owner, p);
          value = next;
        },
      });
    }
    return add.call(this, p, by);
  };
  return () => { delete props.add; };
}
export function audio(report) {
  globalThis.Audio = class {
    play() { report('audio'); return Promise.resolve(); }
    pause() {}
  };
}
export const sound = kind => /^(audio|rings|sound|soundwaves|soundrings|music|note|notes)$/i.test(kind);
export const flash = kind => /flash|lightning|thunderbolt|kaboom/i.test(kind);

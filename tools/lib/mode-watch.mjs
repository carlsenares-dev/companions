// Install before importing the runtime. Only the test loader sees these
// taps. In particular a successful question is never evidence of a start.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';

export function observe(observer) {
  globalThis.modeWatch = observer;
  const root = new URL('../../engine/', import.meta.url).href;
  registerHooks({ load(url, context, next) {
    const result = next(url, context);
    if (!url.startsWith(root)) return result;
    let source = result.source.toString();
    function change(where, replacement) {
      assert.equal(source.split(where).length, 2, where);
      source = source.replace(where, replacement);
    }
    switch (url.slice(root.length)) {
      case 'records.js':
        change('return limits(me, what, others, outer);', 'return modeWatch.answer(limits(me, what, others, outer));');
        change('active.set(g.me, r);\n  }', '$& modeWatch.begin(r, decision, continued);');
        change('r.over = true;', 'modeWatch.end(r); $&');
        change('r.runs.clear();', 'modeWatch.closed(r); $&');
        change('if (!yes) return false;', 'modeWatch.branch(g, size, !!yes); $&');
        change('raise(yes.owner, yes.size);', '$& modeWatch.grew(r, yes);');
        change('raise(decision.owner, decision.size);', '$& modeWatch.effect(me, decision);');
        break;
      case 'acts.js':
        change('const r = Math.random(), a = me.anchor, level = activityOf(me)', 'modeWatch.chance(me, ownWays); $&');
        change('const { me } = g, ways = ownWays(me);', '$& modeWatch.draw(me, ways, small);');
        change('decision = admit(me, { id, turn: true });\n    }', 'modeWatch.picked(id); $&');
        change('if (decision || !modeOf(me)) break;', 'if (decision || !modeOf(me)) { modeWatch.picked(id); break; }');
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
  props.add = function (p) {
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
    return add.call(this, p);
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

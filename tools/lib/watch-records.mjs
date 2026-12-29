// Observe transitions in memory. Keep no history of companions or finished actions.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';

export function watchRecords(root, inspect = null, failed = null) {
  const starts = new Set(), live = new Set(), changed = new WeakSet(), reasons = new WeakSet();
  let opened = 0, ended = 0, peak = 0;
  const tag = 'globalThis[Symbol.for("companions.actions")]';
  globalThis[Symbol.for('companions.actions')] = {
    begin(r, continued) {
      inspect?.(r);
      starts.add(r.id);
      if (r.kind) starts.add(r.kind);
      if (r.id === 'rounds' && r.by?.design.id === 'santa') starts.add('rounds(santa)');
      if (r.runs.size > 1) starts.add('group');
      for (const me of r.runs.keys()) changed.add(me);
      if (!continued) { live.add(r); opened++; peak = Math.max(peak, live.size); }
    },
    end(r) {
      if (!live.delete(r)) {
        const problem = 'action ended twice: ' + r.id;
        if (failed) failed(problem, r.asker);
        else assert.fail(problem);
      }
      for (const me of r.runs.keys()) changed.add(me);
      ended++;
    },
    ask(me, what) {
      if (me) reasons.add(me);
      if (['cheer', 'shower', 'firstFlakes', 'startle', 'wake', 'lateReply', 'quake'].includes(what.id ?? what)) starts.add(what.id ?? what);
    },
  };
  registerHooks({
    load(url, context, next) {
      const result = next(url, context);
      if (url !== new URL('engine/records.js', root).href) return result;
      const source = result.source.toString()
        .replace('if (!decision) return false;', 'if (!decision) return false; ' + tag + '.ask(me, decision.what);')
        .replace('r.over = true;', tag + '.end(r); r.over = true;')
        .replace('active.set(g.me, r);\n  }', 'active.set(g.me, r);\n  } ' + tag + '.begin(r, continued);');
      return { ...result, source };
    },
  });
  return { starts, live, changed, reasons, counts: () => ({ opened, ended, peak }) };
}

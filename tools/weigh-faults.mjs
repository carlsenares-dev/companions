// Run each weighing check with a single fault in memory. Leave all files intact.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

const faults = ['miss', 'double', 'canvas', 'leak', 'anchor', 'hop', 'gen', 'gate', 'cost', 'favor'];
const cases = [];
globalThis.collect = (name, check) => cases.push({ name, check });
registerHooks({ load(url, ctx, next) {
  const match = url.split('/').pop();
  if (!['heartscale.js','acts.js','ultra-anubis.test.mjs'].includes(match)) return next(url, ctx);
  let source = readFileSync(new URL(url), 'utf8');
  function change(before, after) {
    assert.ok(source.includes(before), before);
    source = source.replace(before, after);
  }
  if (match === 'ultra-anubis.test.mjs') {
    change("import test from 'node:test';", "const test = globalThis.collect;");
    change("for (const roll of", "if (globalThis.fault === 'favor') delete designs.anubis.fight.ultra; for (const roll of");
  } else if (match === 'acts.js') {
    change('if (me.fall || me.carrier?.has()) return;', "if (globalThis.fault !== 'hop' && (me.fall || me.carrier?.has())) return;");
  } else {
    change('strike(v.foe);', "if (globalThis.fault !== 'miss') strike(v.foe); if (globalThis.fault === 'double') strike(v.foe);");
    change('const pictures = new Map();', 'const pictures = new Map(), fixed = env.ctx;');
    change('env.ctx.drawImage(pic.canvas', "(globalThis.fault === 'canvas' ? fixed : env.ctx).drawImage(pic.canvas");
    change('props.delete(o);', "if (globalThis.fault !== 'leak') props.delete(o);");
    change('const anchor = duel ? null', "const anchor = (globalThis.fault === 'anchor' ? duel?.targets[0] === foe : duel) ? null");
    change('foe.gen === gen &&', "(globalThis.fault === 'gen' || foe.gen === gen) &&");
    change('0.24 * H, gate', "(globalThis.fault === 'gate' ? 0.02 : 0.24) * H, gate");
    change('if (o.crash) wings(o);', "if (o.crash) wings(o); if (globalThis.fault === 'cost' && o.crash) for (let i=0; i<4000; i++) bar('Y', i, 0);");
  }
  return { format: 'module', source, shortCircuit: true };
} });
await import('./ultra-anubis.test.mjs');
assert.equal(cases.length, faults.length);
const passed = [];
for (const [i, { name, check }] of cases.entries()) {
  globalThis.fault = faults[i];
  try {
    await check({ diagnostic() {} });
    console.log('Missed', faults[i], name);
  } catch (e) {
    if (e.code !== 'ERR_ASSERTION') throw e;
    console.log('Detected', faults[i], name, e.message.slice(0,100));
    passed.push(faults[i]);
  }
}
assert.deepEqual(passed, faults);

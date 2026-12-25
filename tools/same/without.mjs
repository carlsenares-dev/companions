// Takes each rule out of a copy of the tree, one at a time, and runs the test that is to notice. Every line has to say "noticed".
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const from = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), to = mkdtempSync(path.join(os.tmpdir(), 'without-'));
for (const dir of ['engine', 'runtime', 'ui', 'preview', 'tools', 'companions', 'i18n', 'web', 'desktop/app', 'desktop/tests', 'package.json']) cpSync(path.join(from, dir), path.join(to, dir), { recursive: true });
const E = 'tools/events.test.mjs', S = 'tools/single-attacks.test.mjs', N = 'tools/no-switch.test.mjs', F = 'tools/for-now.test.mjs', D = 'desktop/tests/store.test.mjs';
const MUTANTS = [
  ['off for everyone', 'engine/catalog.js', ' || forEveryone(id) === false) return false', ') return false', E],
  ['on for everyone', 'engine/catalog.js', '(me.does?.[id] ?? forEveryone(id) ?? ', '(me.does?.[id] ?? ', E],
  ['own switch before everyone\'s', 'engine/catalog.js', '(me.does?.[id] ?? forEveryone(id) ?? ', '(forEveryone(id) ?? me.does?.[id] ?? ', E],
  ['only known events', 'engine/catalog.js', "filter(event => typeof given?.[event] === 'boolean')", 'filter(event => given?.[event] !== undefined)', E],
  ['turn follows everyone', 'engine/catalog.js', '(forEveryone(id) || canByDefault(design, id))', 'canByDefault(design, id)', E],
  ['own off is kept', 'engine/settings.js', ' || (!on && !!eventOf(id))', '', E],
  ['events are saved', 'runtime/index.js', "store.set('events', JSON.stringify(forAll.events));", '', E],
  ['a host\'s own wins', 'runtime/index.js', 'options.events ?? eventsSaved', 'eventsSaved ?? options.events', E],
  ['a damaged one', 'runtime/index.js', "try { eventsSaved = JSON.parse(store.get('events', 'null')); } catch { /* nobody switched any, as far as anybody knows */ }", "eventsSaved = JSON.parse(store.get('events', 'null'));", E],
  ['a copy', 'runtime/index.js', 'events: { ...forAll.events }', 'events: forAll.events', E],
  ['an attack that is off is kept', 'engine/settings.js', "(id.startsWith('attack.') && possible(design, id)) || ", '', S],
  ['before its moves are here', 'engine/catalog.js', 'const label = ability(style) ? ', 'const label = true ? ', S],
  ['off for bugs', 'engine/acts.js', 'return on.length < attackMoves(me.design).length ? ', 'return false ? ', S],
  ['none twice running', 'engine/acts.js', 'const m = weighted(from, ', 'const m = weighted(moves, ', S],
  ['far', 'engine/acts.js', '(far ? m.far : m.near)', 'm.near', S],
  ['stands up', 'engine/acts.js', '  standHere(me);                 // (up off an edge it sat on)\n', '', S],
  ['all off is all', 'engine/catalog.js', 'return on.length ? on : all;', 'return on;', S],
  ['Show me lists them', 'runtime/showme.js', 'for (const attack of attackMoves(me.design)) add(attack.id, attack.id);', '', S],
  ['Show me plays that one', 'runtime/showme-play.js', "return pest('bug', acts.oneOf([attack.move]));", "return pest('bug');", S],
  ['the quick snack', 'engine/abilities/banditfight.js', 'moves: MOVES,', 'moves: MOVES.filter(m => m.duel > 0),', S],
  ['texts', 'tools/strings.mjs', 'putMoves(name, id);', '', S],
  ['an old off counts for nothing', 'engine/settings.js', '.filter(([id]) => hasSwitch(id))', '', N],
  ['a design\'s own no', 'engine/catalog.js', "const NO_SWITCH = new Set([...IS_ALWAYS, 'nap',", "IS_ALWAYS.add('nap').add('dance.wave'); const NO_SWITCH = new Set([...IS_ALWAYS, 'nap',", N],
  ['a page\'s wish stays', 'runtime/index.js', 'if (hasSwitch(action) && does[action]', 'if (does[action]', N],
  ['no rows', 'ui/actions.js', 'actionsFor(design).filter(a => hasSwitch(a.id))', 'actionsFor(design)', N],
  ['the menu follows everyone', 'ui/actions.js', 'ctx.setDoes(does => turn(me.design, does, row.id, v))', 'ctx.setDoes(does => { does[row.id] = v; })', F],
  ['the other page', 'desktop/app/store.js', "      else if (key === EVENTS) runtime.setOptions({ events: JSON.parse(value || '{}') });\n", '', D],
];
const only = process.argv[2];
// (Nothing taken out: all green.)
for (const test of [E, S, N, F, D]) {
  const run = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-timeout=120000', test], { cwd: from, encoding: 'utf8' });
  console.log(`${run.status ? 'RED' : 'green'} as it is: ${test}, ${run.stdout.match(/duration_ms ([\d.]+)/)?.[1]} ms`);
  if (run.status) console.log(run.stdout.slice(run.stdout.indexOf('failing tests')).slice(0, 3000));
}
for (const [what, file, was, is, test] of MUTANTS) {
  if (only && !what.includes(only)) continue;
  const text = readFileSync(`${from}/${file}`, 'utf8');
  if (text.split(was).length !== 2) { console.log(`NOT THERE ONCE: ${what}`); continue; }
  writeFileSync(`${to}/${file}`, text.replace(was, () => is));
  writeFileSync(`${to}/${test}`, readFileSync(`${from}/${test}`));
  const run = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-timeout=60000', test], { cwd: to, encoding: 'utf8' });
  const red = [...run.stdout.matchAll(/^✖ (.+?) \(/gm)].map(m => m[1]), first = run.stdout.match(/AssertionError[^\n]*\n?[^\n]*/)?.[0] ?? run.stdout.match(/\w*Error: [^\n]*/)?.[0];
  console.log(`${run.status ? 'noticed' : 'NOT NOTICED'}: ${what} | ${[...new Set(red)].join(' / ').slice(0, 200)} | ${String(first).slice(0, 160)}`);
  writeFileSync(`${to}/${file}`, text);
}

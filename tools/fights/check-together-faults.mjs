import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const engine = 'engine/fights.js', help = 'engine/fight-help.js', load = 'engine/abilities.js';
const cases = [
  [load, '...Object.values(fight?.with ?? {})', '...[]', 'one friend names'],
  [help, 'together: i % 3 === 0', 'together: i % 2 === 0', 'a third of the original rolls'],
  [help, 'h.move.owner === winner ? h.move.play(g, gF, targets, strike) : h.move.play(gF, g, targets, strike)',
    'h.move.play(g, gF, targets, strike)', 'plays .* on either side'],
  [help, 'if (!hit && winner !== D.favor.god) { D.ultra = null; return false; }',
    'if (!hit && winner !== D.favor.god) return true;', 'A handles the friend leaving'],
  [engine, 'if (here.length < 2 || !settled) D.result = { off: true };',
    'if (here.length < 2 || !settled) D.result = { winner: D.favor?.winner };',
    'handles the (fighter|opponent) leaving'],
  [help, 'if (!D.runHelper || D.alone || D.gods || !helpRoll(roll, wins).together) return null;',
    'if (!D.runHelper || D.alone || D.gods || !wins || !helpRoll(roll, wins).together) return null;', 'B plays'],
  [help, 'if (!move || !approach(D, h, god, loser)) continue;', 'if (!move) continue;', 'ineligible pair.*tight'],
  [engine, 'const attackToken = parent => Object.assign(stoppable(parent, stopped),',
    'const attackToken = parent => Object.assign(Object.create(parent),', 'B handles the friend leaving'],
  [engine, 'pending.forEach(strike);', 'if (!pair) pending.forEach(strike);', 'a completed pair delivers'],
  [engine, '!pending.delete(target)', '!pending.has(target)', 'plays .* on either side'],
  [help, 'await both(...[...net].map', 'await both(...[].map', 'all visible frames'],
];

for (const [file, from, to, pattern] of cases) {
  const original = readFileSync(file, 'utf8');
  if (!original.includes(from)) throw new Error(`Mutation target is missing in ${file}: ${from}`);
  try {
    writeFileSync(file, original.replace(from, to));
    const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-name-pattern', pattern,
      'tools/fights-together.test.mjs'], { encoding: 'utf8', timeout: 90000, maxBuffer: 8 * 1024 * 1024 });
    const failed = result.stdout?.split('\n').filter(line => /^not ok \d+ - /.test(line) && line.includes(' - ')) ?? [];
    if (result.status !== 1 || !failed.some(line => new RegExp(pattern).test(line)) || result.stdout.includes('SyntaxError:')) {
      console.error(result.error ?? result.stderr, result.stdout);
      throw new Error(`The fault did not fail its test: ${pattern}`);
    }
    console.log(`RED ${pattern}: ${failed.join(', ')}`);
  } finally { writeFileSync(file, original); }
}

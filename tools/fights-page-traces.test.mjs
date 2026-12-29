import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { designs, play } from './lib/page-fight.mjs';

const earlier = process.env.EARLIER;
const { DRAWN } = await import('../engine/abilities/playerfight.js');

async function earlierPage() {
  const root = new URL('../', import.meta.url), modules = {};
  for (const name of ['choices', 'direct', 'screen']) {
    const path = `preview/fights/${name}.js`, url = new URL(path, root);
    const source = execFileSync('git', ['show', `${earlier}:${path}`], { cwd: root, encoding: 'utf8' });
    const imports = source.replace(/from '([.][^']+)'/g, (_, specifier) => `from '${new URL(specifier, url).href}'`);
    Object.assign(modules, await import(`data:text/javascript;base64,${Buffer.from(imports).toString('base64')}`));
  }
  const { equip } = modules;
  modules.equip = (c, all) => {
    // Keep the earlier directed fights on their ordinary path for two skins.
    DRAWN.beds = c.do !== 'fight' && [c.left, c.right].every(id => designs[id].plan === 'player') ? false : null;
    equip(c, all);
  };
  return modules;
}

const skins = { left: 'skin-gardener', right: 'skin-keeper' };
const cases = [
  { ...skins, do: 'fight' },
  { ...skins, do: 'fight', on: 'window' },
  { left: 'zeus', right: 'poseidon', do: 'fight', on: 'windows' },
  { left: 'zeus', right: 'poseidon', do: 'big', end: 'past' },
  { left: 'zeus', right: 'cat', third: 'neko', do: 'friend' },
  { left: 'bit', right: 'zeus', do: 'together' },
  { ...skins, do: 'big' },
  { ...skins, do: 'armor' },
  { ...skins, do: 'charm' },
  { ...skins, do: 'weapon', which: 'bow', on: 'window' },
  { ...skins, do: 'drink', which: 'high', on: 'windows' },
];
const traceOf = saw => [saw.trace, saw.beds, saw.came, saw.big.map(q => [q.by, q.with, q.name, q.struck]), saw.winner, saw.gods, saw.ms];

for (const desk of ['wide', 'narrow']) test(`same traces on the ${desk} desk`, { skip: !earlier && 'set EARLIER to the earlier page revision', timeout: 180000 }, async () => {
  const page = await earlierPage();
  for (const c of cases) for (const seed of ['1', '2', '3']) {
    const options = { desk, seed, trace: true }, previous = await play(c, { ...options, page }), current = await play(c, options);
    const at = `${desk}: ${page.write(designs, previous.c)}`;
    assert.deepEqual(previous.errors, [], at);
    assert.deepEqual(current.errors, [], at);
    assert.ok(isDeepStrictEqual(traceOf(previous), traceOf(current)), at);
  }
});

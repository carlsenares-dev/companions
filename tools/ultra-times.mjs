// How long a big attack shown on somebody takes, from many beginnings: with the code as it is, and with the giant's blow asked only
// after its dust (as it was).
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const FILE = 'engine/abilities/ultracode.js';
if (process.argv[2] === 'one') {
  const { live, designs } = await import('./lib/live.mjs'), { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js');
  await loadAbilities(designs);
  const TWO = [{ id: 'left', kind: 'edge', x1: 60, x2: 760, y: 330 }, { id: 'right', kind: 'edge', x1: 860, x2: 1540, y: 420 }], all = [];
  for (let i = 0; i < 24; i++) {
    const world = await live(['clawd', 'artemis'], { surfaces: TWO, size: 4, seed: `ultra:clawd:artemis${i || ''}`, options: { gatherings: 'never' } });
    try {
      world.place('clawd', 'left', 300); world.place('artemis', 'right', 1200);
      await world.play(200);
      const t0 = world.now, saw = {};
      let answer = null;
      world.runtime.showMe.play('clawd', 'fight.ultra', { with: 'artemis' }).then(a => { answer = a; });
      await world.until(() => {
        const U = duelOn()?.ultra;
        if (U) saw.begins ??= world.now - t0;
        if (U?.struck.size) saw.strikes ??= world.now - t0;
        if (U && !U.on) saw.ends ??= world.now - t0;
        return answer;
      }, 60000);
      all.push(world.now - t0);
      console.log(`TIME ${process.argv[3]} ${i}: begins ${Math.round(saw.begins)}, strikes ${Math.round(saw.strikes)}, attack over ${Math.round(saw.ends)}, all over ${Math.round(all.at(-1))}`);
    } finally { await world.close(); }
  }
  all.sort((a, b) => a - b);
  console.log(`TIME ${process.argv[3]}: from ${Math.round(all[0])} to ${Math.round(all.at(-1))}, the middle one ${Math.round(all[12])}, over 20 s: ${all.filter(ms => ms > 20000).length} of ${all.length}`);
} else {
  const run = said => spawnSync('node', ['tools/ultra-times.mjs', 'one', said], { stdio: 'inherit' }), source = readFileSync(FILE, 'utf8');
  run('now');
  const changed = source.replace('    one.struck = strike(foe) !== false && own;\n    if (!one.struck) continue;\n', '    if (!own) continue;\n').replace(/(    for \(let k = 0; k < Math\.round\(46 \* p\); k\+\+\) .*\n)/, '$1    one.struck = strike(foe);\n');
  if (changed === source || !changed.includes('one.struck = strike(foe);')) throw new Error('not found');
  writeFileSync(FILE, changed);
  try { run('before'); } finally { writeFileSync(FILE, source); }
}

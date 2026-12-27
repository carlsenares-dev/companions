import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const file = 'engine/abilities/heartloop.js', good = readFileSync(file, 'utf8');
for (const [pattern, from, to] of [
  ['one great heart on 760', 'if (strike(b.o)', 'strike(b.o); if (strike(b.o)'],
  ['one great heart on 1920', '830 / Math.max', '1300 / Math.max'],
  ['interrupted or removed', 'props.delete(scene);', 'if (isCurrent(g)) props.delete(scene);'],
  ['every coloring', 'if (strike(b.o) && here(b))', 'if (strike(b.o) || here(b))'],
  ['the perch follows', 'o.bbox?.t ??', ''],
  ['peak cost', 'env.ctx.drawImage(tile,', 'for(let i=0;i<2000;i++) env.ctx.fillRect(0,0,1,1); env.ctx.drawImage(tile,'],
  ['a closing window', 'moving: true, rotAround:', 'moving: true, anchor: null, rotAround:'],
  ['the duel favors', 'label: \'Heart loop\', ultra,', 'label: \'Heart loop\','],
]) {
  const changed = good.replace(from, to);
  if (good === changed) throw new Error(pattern);
  try {
    writeFileSync(file, changed);
    const run = spawnSync(process.execPath, ['--test','--test-reporter=spec','--test-name-pattern='+pattern, 'tools/ultra-cupid.test.mjs'], {encoding:'utf8', timeout:45000});
    const why = run.stdout.split('\n').filter(l=>l.includes('Error')||l.startsWith('✖')).map(l=>l.slice(0,125)).slice(-3);
    console.log('Fault check', pattern, run.status, why.join(' / '));
    if (run.status !== 1 || !why.length) process.exitCode = 1;
  } finally { writeFileSync(file,good); }
}

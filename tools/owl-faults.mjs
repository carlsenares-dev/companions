import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const owl = 'engine/abilities/owlfall.js', help = 'engine/fight-help.js';
for (const [file, from, to, pattern, test='athena'] of [
  [owl, 'strike.claim?.(foe);', '', 'owl claims'],
  [owl, 'accepted && !!held', '!!held', 'refused blow'],
  [owl, 'if (duel || !p.rang)', 'if (duel)', 'refused blow'],
  [owl, 'if (duel || !p.rang)', 'if (!p.rang)', 'lets go before'],
  [owl, 'const call = sweep', 'const call = 0 * sweep', 'calls the owl'],
  [owl, 'emptyPlace(slips,', 'emptyPlace(null,', 'owlfall: whoever', 'missed'],
  [help, 'await drop(D, g);\n        }\n        await dazed', 'void 0;\n        }\n        await dazed', 'lets go before.*helper'],
  [help, 'if (run.move) run.move.stop', 'if (false) run.move.stop', 'athena takes over a watcher during (duck|byte|walk|hook|wormhole)', 'watch']
]) {
  const source = readFileSync(file, 'utf8');
  if (!source.includes(from)) throw new Error(from);
  try {
    writeFileSync(file,source.replace(from,to));
    const r = spawnSync(process.execPath,['--test','--test-reporter=spec','--test-name-pattern='+pattern,'tools/ultra-'+test+'.test.mjs'],{encoding:'utf8',timeout:120000});
    console.log('FAULT', from, r.status, (r.stdout+r.stderr).slice(0,2000));
    if (r.status !== 1) process.exitCode = 1;
  } finally { writeFileSync(file,source); }
}

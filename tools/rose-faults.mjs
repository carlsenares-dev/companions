// Run the checks once with one mistake at a time in the registered move.
import { spawnSync } from 'node:child_process';
const cases = [
  ['double','the shield, kiss'],
  ['palette','both outfits'],
  ['miss','the point reaches'],
  ['refused','only an accepted'],
  ['bow','the pair knocks'],
  ['leak','taking away'],
];
if (!process.env.ROSE_FAULT) {
  for (const [mode, pattern] of cases) {
    const run = spawnSync(process.execPath, ['--import','./tools/rose-faults.mjs','--test','--test-reporter=spec',
      '--test-name-pattern='+pattern, 'tools/roselance.test.mjs'], { encoding:'utf8', env:{...process.env, ROSE_FAULT:mode} });
    const output = run.stdout + run.stderr;
    console.log('FAULT',mode,run.status,output.slice(0,840));
    if (run.status !== 1 || !output.includes('AssertionError')) process.exitCode = 1;
  }
} else {
  const { designs } = await import('./lib/live.mjs');
  const { loadAbilities, ability } = await import('../engine/abilities.js');
  const { props } = await import('../engine/stage.js');
  const { lookFor } = await import('../engine/skins.js');
  await loadAbilities(designs);
  const move = ability('roselance').together, play = move.play, mode = process.env.ROSE_FAULT;
  const { duelOn } = await import('../engine/duel.js');
  move.play = async function (g, friend, targets, strike) {
    if (mode === 'palette') for (const {me} of [g, friend]) me.look = lookFor(me.design);
    if (mode === 'miss') targets = [Object.assign(Object.create(targets[0]), { x: targets[0].x + 120 })];
    try {
      return await play(g, friend, targets, o => {
        if (mode === 'double') strike(o);
        return strike(o) || mode === 'refused';
      });
    } finally {
      if (mode === 'bow') duelOn().bowed = true;
      if (mode === 'leak') props.add({kind:'roselance'});
    }
  };
}

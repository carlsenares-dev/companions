// Check the assertions by putting one fault at a time into a temporary test checkout.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const file = 'engine/abilities/queenbloom.js', good = readFileSync(file, 'utf8');
const suite = 'tools/ultra-persephone.test.mjs';
function check(name, from, to, pattern, test = suite) {
  const changed = good.replace(from, to);
  if (changed === good) throw Error(name + ' not applied');
  try {
    writeFileSync(file, changed);
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-name-pattern=' + pattern, test], { encoding: 'utf8', maxBuffer: 8e6 });
    const fails = r.stdout?.match(/^not ok .*/gm);
    if (!fails || !/ERR_ASSERTION|Expected values to be strictly deep-equal/.test(r.stdout)) {
      console.log(r.stdout?.slice(-500), r.stderr?.slice(-500));
      process.exitCode = 1;
    }
    console.log('FAULT', name, fails?.length ?? 0, fails?.[0]);
  } finally { writeFileSync(file, good); }
}
check('double bite', 'strike(target);', 'strike(target); strike(target);', 'each flower lifts');
check('crowd', 'makeRoom(list);', 'void 0;', 'smaller flowers open');
check('straight up', 'lerp(o.launch.x, o.home, flight)', 'o.home', 'launch crosses');
check('unrestored jump', 'const pose = { ...me.pose }, shape', 'me.jump = 30; const pose = { ...me.pose }, shape', 'even without a target');
check('left turned', 'shape, target, view, face, rot, jump });', 'shape, target, view, face, rot: 1, jump });', 'through the seasons');
check('new run', 'target.gen === gen', 'true', 'a spectator that starts');
check('turn taken away', 'foe.rot === last.rot && foe.rotAround === last.rotAround', 'true', 'a spectator that starts');
check('hat peeks through', 'env.H + tall * 2', 'foe.s', 'tallest hat');
check('too many fills', 'winter(me, dir, t);', 'winter(me, dir, t); if (t < 40) for (let j = 0; j < 3100; j++) env.ctx.fillRect(1,1,1,1);', 'screen fills');
check('spectator missing', 'if (o.here && duel &&', 'if (false && o.here && duel &&', 'one hard bite', 'tools/fights-gods.test.mjs');

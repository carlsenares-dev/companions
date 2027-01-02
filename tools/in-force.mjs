// Tests once more with the modes in force as they come: as if a person could change them (engine/saved-modes.js) and hasn't.
//   node tools/in-force.mjs tools/parties.test.mjs tools/naps.test.mjs
// What asks for the switches from before is red then, and has to be: what each of those says is in the output.
import { spawnSync } from 'node:child_process';

const files = process.argv.slice(2);
if (!files.length) throw new Error('node tools/in-force.mjs <test files>');
const { status } = spawnSync(process.execPath, ['--test', '--test-concurrency=2', ...files], { stdio: 'inherit', env: { ...process.env, MODES_IN_FORCE: '1' } });
process.exit(status ?? 1);

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const dir = mkdtempSync(join(tmpdir(), 'owl-'));
function run(...args) {
  const r = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (r.status) throw Error(args[0]);
}
function send(path) {
  const { status, stdout } = spawnSync('git', ['diff', '--binary', '--no-index', '--', '/dev/null', path],
    { cwd: dir, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8' });
  if (status !== 1 || !stdout.includes('GIT binary patch')) throw Error(path);
  console.log('PICTURE',path);
  for (const row of stdout.split('\n')) console.log('G:' + row);
  console.log('ENDPICTURE');
}
const src = 'engine/abilities/owlfall.js', good = readFileSync(src,'utf8');
for (const [pattern, from, to] of [
  ['dives vertically','if (sill) overSill','if (false) overSill'],
  ['after a rescue','if (!empty) shield','if (!empty && t < HIT) shield']
]) {
  try {
    const bad = good.replace(from,to);
    if (good === bad) throw Error(from);
    writeFileSync(src,bad);
    const r = spawnSync(process.execPath,['--test','--test-reporter=spec','--test-name-pattern='+pattern,'tools/ultra-athena.test.mjs'],{encoding:'utf8'});
    console.log('FAULT',r.status,r.stdout.slice(0,1200));
    if (r.status !== 1) process.exitCode = 1;
  } finally { writeFileSync(src,good); }
}
run('tools/fights/clock-owl.mjs');
const out = join(dir,'gallery');
run('tools/gallery.mjs','--only','owlfall,owlfall-missed','--out',out);
for (const name of readdirSync(out,{recursive:true})) if (name.endsWith('.png')) {
  const path = 'gallery/animations/' + name.split('/').at(-1);
  mkdirSync(join(out,'animations'), { recursive:true });
  if ('gallery/' + name !== path) copyFileSync(join(out,name), join(dir,path));
  send(path);
}
const folder = 'companions/athena';
run('tools/stills.mjs','--only','athena');
run('tools/stills.mjs','--only','athena','--check');
mkdirSync(join(dir,folder), { recursive:true });
copyFileSync(folder+'/stills.png',join(dir,folder,'stills.png'));
send(folder+'/stills.png');
console.log('STILLS',JSON.stringify(readFileSync(folder+'/stills.json','utf8')));
run('tools/look-groups.mjs','--only','athena');
console.log('LOOKS',readFileSync('engine/look-groups-data.js','utf8').match(/^\/\/   athena .+$/m)[0]);

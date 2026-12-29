// Whether the strips of single attacks and of duels are the same pictures with and without attacks that somebody can draw: drawn once as the
// files are, once with tools/own-before.patch taken back, on the same machine. "same" is every byte. Of one that differs both are written out.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const STRIPS = 'duel-attacks,player-mace,player-bow,player-rod,player-blocks,explorer-duel,alien-moves,sock-moves,duel,duel-together'.split(',');
const patch = back => { const { status, stderr } = spawnSync('git', ['apply', ...(back ? ['-R'] : []), 'tools/own-before.patch'], { encoding: 'utf8' }); if (status) throw new Error(`the patch: ${stderr}`); };
function draw() {
  const out = mkdtempSync(join(tmpdir(), 'strips-')), { status } = spawnSync(process.execPath, ['tools/gallery.mjs', '--only', STRIPS.join(), '--out', out], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, GALLERY_TIMEOUT: '1800' } });
  return { status, pictures: new Map(readdirSync(out, { recursive: true }).filter(name => name.endsWith('.png')).map(name => [name, readFileSync(join(out, name))])) };
}
const now = draw();
let before;
patch(true);
try { before = draw(); } finally { patch(false); }
let same = 0;
for (const name of new Set([...before.pictures.keys(), ...now.pictures.keys()])) {
  const [one, other] = [before, now].map(({ pictures }) => pictures.get(name)), alike = !!one && !!other && one.equals(other);
  if (alike) same++;
  console.log('@strip', name, alike ? `same, ${one.length} bytes` : one && other ? 'DIFFERENT' : `ONLY ${one ? 'BEFORE' : 'NOW'}`);
  if (!alike) for (const [when, picture] of [['before', one], ['now', other]]) if (picture) { console.log(`PICTURE ${when}-${name}`); for (const line of picture.toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`); }
}
const all = same === STRIPS.length && before.pictures.size === same && now.pictures.size === same && !before.status && !now.status;
console.log('@strips', all ? 'ALL THE SAME' : 'NOT ALL THE SAME', `${same} of ${STRIPS.length}`, `${before.pictures.size} before, ${now.pictures.size} now`, before.status, now.status);
process.exitCode = all ? 0 : 1;

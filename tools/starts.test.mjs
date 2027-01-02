// Run with WRITE_STARTS=1 to list changes, then check every changed entry and its id.
import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url)), list = join(root, 'tools/starts.txt');
const sources = new Map();
for (const dir of ['engine', 'runtime', 'desktop/app', 'preview', 'ui', 'web']) {
  for (const file of readdirSync(join(root, dir), { recursive: dir !== 'web' })) {
    if (!file.endsWith('.js')) continue;
    const path = dir + '/' + file.replaceAll('\\', '/');
    sources.set(path, readFileSync(join(root, path), 'utf8'));
  }
}
const names = new Set([...sources].filter(([path, text]) => path.startsWith('engine/abilities/') && /(?:^|[,{]\s*)(?:async\s+)?idle\s*[:(,}]/m.test(text))
  .map(([path]) => path.split('/').pop()));
const common = /\b(?:hideAway|comesBack|appears|firstWords|startRun)\s*\(|\bshowMe\??\.(?:play|run)\b|\bcommands\s*(?:\??\.\s*\w+|\[\s*['"]\w+['"]\s*\])|\b(?:admit|effect|why|during|bystander|canMakeRoom|canMeet|wayFrom|hasSpace|asksAway)\s*\(|\broomForPair\b|\bwakeRequest['"]?\s*(?:\|\|=|=(?!=)|:)/;
const engine = /\b(?:may(?=\(g\w*,)|open(?=\(\[)|playWith|takeAlong|napApart|makeRoom|glance|standingBy|startle|shakeEveryone|later|LIVES|runHelper|canHelp)\b|\.(?:idle|travel|snow|play|pointerIn)\s*(?:\?\.)?\s*\(|\b(?!me\b)\w+\.(sleeping|napping)\b|\bwon\s*[:(]/;
const runtime = /\b(?:makeRoom|takeAlong|standingBy|shakeEveryone|glance|run(?:Group|Pair)?|gameChoice|leave|join(?=\(\w+,)|startParty|runDuel|open|hideAway|comesBack|goesAway)\b/;
function entries(path, text) {
  const found = [];
  let region = '';
  // Track calls too, including a named script used under a local alias.
  const scripts = new Map();
  text = text.replace(/^import\s+[^;]*?\s+from\s*['"][^'"]+['"]/gm, clause => clause.replace(/\s+/g, ' '));
  for (const raw of text.split('\n')) {
    const line = raw.split('//')[0].trim();
    if (!line) continue;
    if (path === 'engine/acts.js' && /^async function dwell/.test(raw)) region = 'life';
    if (path === 'engine/travel.js' && /^export (?:async )?function travelTo/.test(raw)) region = 'travel';
    if (path === 'engine/travel.js' && /^async function movingOn/.test(raw)) region = '';
    if (path === 'engine/weather/index.js' && /^  const plays =/.test(raw)) region = 'weather';
    if (path === 'engine/weather/index.js' && /^  const playful =/.test(raw)) region = '';
    if (path === 'engine/weather/moves.js' && /^export function thingsInSnow/.test(raw)) region = 'weather';
    if (path === 'engine/weather/moves.js' && /^}/.test(raw)) region = '';
    if (path === 'engine/abilities/playerarmorlives.js' && /^export const LIVES/.test(raw)) region = 'armor';
    const source = line.match(/from\s*['"]([^'"]+\.js)['"]/i)?.[1];
    const target = source?.split('/').pop();
    const imported = path.startsWith('engine/') && target && names.has(target) && (source.includes('/abilities/') || path.startsWith('engine/abilities/') && source.startsWith('./'));
    if (imported) for (const item of (line.match(/\{([^}]+)\}/)?.[1] ?? '').split(',')) {
      const local = item.trim().split(/\s+as\s+/).at(-1);
      if (local) scripts.set(local, target);
    }
    const borrowed = [...line.matchAll(/\b(\w+)\s*\(\s*g\w*\b/g)].map(m => scripts.get(m[1])).find(Boolean);
    const call = imported || borrowed;
    if ((line.startsWith('import ') && !call) || line.startsWith('export {')) continue;
    const snowRoom = path === 'engine/weather/goingup.js' && /\b(?:clears|makesRoom)\(/.test(line);
    const spectator = /\b(?:cast|watchers)\b.*\.pose\.\w+\s*=(?!=)/.test(line);
    if (!region && !call && !snowRoom && !spectator && !common.test(line) && !(path.startsWith('runtime/') && runtime.test(line))
        && !(path.startsWith('engine/') && engine.test(line))) continue;
    const host = line.match(/\b(firstWords)\(|\b(?:commands\??\.|showMe\??\.(?=play|run))(\w+)\(/);
    const action = host?.[1] ?? host?.[2] ?? line.match(/event\(\w+, '([^']+)'/)?.[1] ?? (path === 'runtime/keep-free.js' ? (/comesBack|appears/.test(line) ? 'return' : 'hide') : null);
    const id = action ?? line.match(/open\(\[[^\]]+\], '([^']+)'/)?.[1] ?? line.match(/(?:\b(?:id|what):\s*|(?:during|run|why|event|admit|effect|join|gameChoice)\(\w+,\s*|wish\()'([^']+)'/)?.[1]
      ?? (call ? (borrowed || target).slice(0, -3) : region || (path.startsWith('engine/abilities/') ? path.split('/').pop().slice(0, -3) : 'scene'));
    const operation = imported ? 'import' : borrowed ? 'script' : line.match(common)?.[0] ?? line.match(path.startsWith('runtime/') ? runtime : engine)?.[0] ?? (spectator ? 'pose' : snowRoom ? 'makeRoom' : region);
    // Keep an edit to the arguments detectable even when the action name stays the same.
    const stamp = createHash('sha256').update(line).digest('hex').slice(0, 12);
    found.push([path, id, operation.trim().replaceAll(/\s+/g, ' '), stamp].join(' '));
  }
  return found;
}
const current = [...sources.keys()].sort().flatMap(path => entries(path, sources.get(path)));
if (process.env.WRITE_STARTS === '1') writeFileSync(list, current.join('\n') + '\n');
const expected = readFileSync(list, 'utf8').trimEnd().split('\n');
function check(lines, known) {
  const changed = lines.find((line, i) => line !== known[i]) ?? (lines.length < known.length && known[lines.length]);
  if (changed) throw Error('Action start changed. Supply its record or why, then update tools/starts.txt and check the id. ' + changed);
}
test('the places that start actions match the list', () => check(current, expected));

for (const [name, path, from, to] of [
  ['a run without what', 'runtime/index.js', "run(me, wish('click'),", 'run(me,'],
  ['an own thing called directly', 'engine/abilities/remotecontrol.js', "during(g, 'typeaway', () => typeaway.idle(g))", 'typeaway.idle(g)'],
  ['an idle lion cheering without asking', 'engine/abilities/playerarmor.js', " && effect(me, 'cheer')", ''],
  ['a bed for another sleeper', 'engine/abilities/playerbed.js', "during(g, { id: 'giveBed', turn: true }, () => give(g, bed, other), [other])", 'give(g, bed, other)'],
  ['a delayed bubble', 'engine/abilities/latereply.js', " || !effect(me, 'lateReply')", ''],
  ['a party without its host record', 'runtime/index.js', "event(host, 'party.host')", 'undefined'],
  ['a departure without asking', 'runtime/index.js', 'const departure = what && admit(me, what, [], null)', 'const departure = what'],
  ['an assigned wake request', 'engine/acts.js', 'export const SLEEP_AFTER =', 'Object.assign(o, { wakeRequest: true });\nexport const SLEEP_AFTER ='],
  ['a glance without asking', 'engine/abilities/playerfirework.js', " && bystander(o, 'look')", ''],
  ['a direct spectator pose', 'engine/abilities/quake.js', '  const shaken', "  for (const o of cast) o.pose.eyes = 'wide';\n  const shaken"],
  ['a new glance', 'engine/abilities/quake.js', '  const shaken', "  glance(o, 'up');\n  const shaken"],
  ['a late wake without asking', 'engine/abilities/aroma.js', " && bystander(o, 'wake')) o.wakeRequest", ') o.wakeRequest'],
  ['a room refusal ignored', 'engine/abilities/race.js', 'if (hooks.makeRoom', 'if (false && hooks.makeRoom'],
  ['a missing room check', 'engine/abilities/race.js', 'if (!canMakeRoom', 'if (false && !canMakeRoom'],
  ['a louder branch', 'engine/abilities/rewind.js', "may(g, 'big')", 'true'],
  ['a borrowed trip', 'engine/abilities/waddle.js', 'export default', "ability(other).travel(spot, g);\nexport default"],
  ['a borrowed pointer action', 'engine/abilities/nekochase.js', "during(g, 'nekoyawn', yawn)", 'yawn(g)'],
  ['an ability in the weather', 'engine/weather/moves.js', 'export function thingsInSnow', "import { stir as show } from '../abilities/seasons.js';\nshow(g);\nexport function thingsInSnow"],
  ['a snow script', 'engine/weather/moves.js', 'way.snow(g)', 'other.snow(g)'],
  ...['commands.startDuel', 'commands.startParty', 'commands.turnEvil', 'commands.enter', 'showMe.play'].map(method =>
    ['a host using ' + method, 'desktop/app/overlay.js', 'const firstWords', 'rt.' + method + '(a, b);\nconst firstWords']),
  ['another imported script', 'engine/abilities/remotecontrol.js', 'export default', "import { stir } from './seasons.js';\nexport default"],
]) {
  test('detects ' + name, () => {
    const original = sources.get(path), copy = original.replace(from, to);
    assert.notEqual(copy, original, 'the change was made');
    assert.throws(() => check(entries(path, copy), entries(path, original)), /Action start changed/);
  });
}

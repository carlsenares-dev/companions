// Which course of the strip of an end shows somebody that runs away best, and those pictures as text.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const file = 'preview/gallery/sheets.js', was = readFileSync(file, 'utf8');
const put = (s, a, b) => { if (s.split(a).length !== 2) throw new Error(`Not there once: ${a}`); return s.replace(a, () => b); };
let said = put(was, 'rules = {}, nth = 0 } = g.me.shows, usual', 'rules = {}, nth: given = 0 } = g.me.shows, nth = globalThis.NTH ?? given, away = { L: 0, R: 0 }, usual');
said = put(said, '        D.apart(clock.now());                                            // (the runtime does', "        for (const [k, me] of [['L', g.me], ['R', foe.me]]) if (D.beds?.sides && !D.settled) away[k] = D.f.get(me).doing === 'runs away' ? away[k] + 1 : Math.max(0, away[k] - 0.2);\n        D.apart(clock.now());                                            // (the runtime does");
said = put(said, "      if (failed) throw failed;\n      if (!told('built'))", "      globalThis.SAID?.push(`${JSON.stringify(rules.ends)} away ${away.L.toFixed(0)} ${away.R.toFixed(0)} | ` + D.beds.told.map(q => `${Math.round(q.t / 100)}${q.who === ids[0] ? 'L' : q.who === ids[1] ? 'R' : ''} ${q.what}${q.what === 'ends' ? ':' + q.how : ''}`).join(', '));\n      if (failed) throw failed;\n      if (!told('built'))");
writeFileSync('preview/gallery/sheets-said.js', said);
const many = Array.from({ length: 24 }, (_, i) => i).join();
const it = spawnSync(process.execPath, ['tools/nth.mjs', process.cwd(), 'player-beds-end', tmpdir(), many], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 900000 });
console.log(it.stderr?.slice(-1500));
const found = [];
let n = null;
for (const line of it.stdout.split('\n')) {
  const head = /^== \S+ nth (\d+)/.exec(line); if (head) { n = +head[1]; continue; }
  const m = /^\s+\["run"\] away (\d+) (\d+) \| (.*)$/.exec(line); if (!m) continue;
  console.log('@run', n, m[1], m[2], m[3]);
  const end = /(\d+)([LR]) ends:run/.exec(m[3]), begun = Math.max(...[...m[3].matchAll(/(\d+)[LR]? built/g)].map(q => +q[1]));
  if (end) found.push({ n, away: +m[end[2] === 'L' ? 2 : 1], long: +end[1] - begun });
}
found.sort((a, b) => Math.min(b.away, 40) - Math.min(a.away, 40) || a.long - b.long);
console.log('@best', JSON.stringify(found.slice(0, 8)));
const line = "['run', 'It runs', 2, 1, 'soot', 'courier']";
for (const { n: k } of found.slice(0, 3)) {
  writeFileSync(file, put(was, line, `['run', 'It runs', ${k}, 1, 'soot', 'courier']`));
  const out = mkdtempSync(join(tmpdir(), 'end-')), { status } = spawnSync(process.execPath, ['tools/gallery.mjs', '--only', 'player-beds-end', '--out', out], { stdio: 'inherit' });
  if (status) process.exitCode = status;
  const find = spawnSync('find', [out, '-name', 'player-beds-end.png'], { encoding: 'utf8' }).stdout.trim().split('\n')[0];
  console.log(`PICTURE run-${k}.png`); for (const part of readFileSync(find).toString('base64').match(/.{1,2000}/g)) console.log(`P:${part}`);
}
writeFileSync(file, was);

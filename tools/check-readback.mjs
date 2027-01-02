// What comes of reading a canvas back in the engines people see the app in, WebKit and Chrome (tools/lib/in-engines.mjs has how):
// a plain canvas, one with willReadFrequently, and a plain one drawn onto such a one, each by getImageData, toDataURL, toBlob and
// createImageBitmap, in a page and in a worker. Then, in WebKit, what is left when the process that draws has ended (engine/lost.js).
// A look, not a check: it prints tables and ends well whatever they say, unless an engine gave none (it ran out of time). The ways are in tools/webkit/readback-ways.js.
//   node tools/check-readback.mjs [--engine WebKit|Chrome]      LIMIT=<seconds>: how long an engine gets for each of the two, else 900
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { checkInEngines } from './lib/in-engines.mjs';

// ---------- this computer ----------
const say = (command, ...args) => { try { return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 }).trim(); } catch { return ''; } };
if (process.platform === 'darwin') {
  // (An update of Safari brings its WebKit with it, on a system that stays as it is.)
  const version = (bundle, key = 'CFBundleVersion') => say('/usr/bin/plutil', '-extract', key, 'raw', `${bundle}/Info.plist`) || '?';
  console.log(`macOS ${say('/usr/bin/sw_vers', '-productVersion')} (${say('/usr/bin/sw_vers', '-buildVersion')}), WebKit ${version('/System/Library/Frameworks/WebKit.framework/Resources')}, Safari ${version('/Applications/Safari.app/Contents', 'CFBundleShortVersionString')}`);
  const graphics = say('/usr/sbin/system_profiler', 'SPDisplaysDataType').split('\n').filter(line => /Chipset Model|Metal|Vendor/.test(line)).map(line => line.trim());
  console.log(`Graphics: ${graphics.join(', ') || 'the system names none'}`);
} else console.log(`${os.type()} ${os.release()}`);

// ---------- tables ----------
const shown = results => {
  const [{ agent }, ...rows] = results, words = new Map(), lines = [agent];
  const cell = (seen = []) => {
    for (const { saw, more } of seen) if (more) words.set(`${saw}: ${more}`, true);
    return [...new Set(seen.map(one => one.saw))].join(', later ');
  };
  if (!rows.length) return `${agent}\nnothing to see here`;
  const ways = Object.keys(rows[0].ways), table = [['', 'size', ...ways], ...rows.map(row => [`${row.where}: ${row.what}`, String(row.size), ...ways.map(way => cell(row.ways[way]))])];
  const widths = table[0].map((_, i) => Math.max(...table.map(line => line[i].length)));
  for (const line of table) lines.push(line.map((text, i) => text.padEnd(widths[i])).join('  ').trimEnd());
  return [...lines, ...words.keys()].join('\n');
};

process.env.CANVASES = 'plain';                              // (tools/webkit/page.swift would make all of them in memory where that is needed)
// (Each in a page of its own: the second ends the process that draws.)
let missing = 0;
for (const [part, title] of [['read', 'Canvases read back'], ['ended', 'The process that draws has ended']]) {
  console.log(`\n${title}`);
  await checkInEngines({ name: 'check-readback', page: '/tools/webkit/readback.html', script: '/tools/webkit/readback.js', parts: [part], limit: (Number(process.env.LIMIT) || 900) * 1000, shown });
  missing ||= process.exitCode;
}
process.exitCode = missing;

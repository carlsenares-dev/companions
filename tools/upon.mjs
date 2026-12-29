// upon.mjs <from> <to>: how the last row of the dynamite strip goes in another course of it.
import { readFileSync, writeFileSync } from 'node:fs';
const file = new URL('../preview/gallery/sheets.js', import.meta.url), was = readFileSync(file, 'utf8');
const i = was.indexOf("bedRow('gardener', 'keeper', 'At wool', { nth: 1, from: 'dynamite'"), j = was.indexOf("bedRow('soot', 'reefling', 'Up on it'"); if (i < 0 || j < i) throw new Error('rows');
writeFileSync(file, was.slice(0, i) + was.slice(j));
process.on('exit', () => writeFileSync(file, was));
process.argv[4] = 'player-beds-dynamite';
await import('./nth.mjs');

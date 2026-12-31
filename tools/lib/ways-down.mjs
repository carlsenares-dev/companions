// Who comes down in a way of its own on the shared course (engine/abilities/letdown.js): { companion: the way's name }. ONLY=clawd,fox
// in the environment leaves only those: node --test takes no other words.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url), read = file => readFileSync(new URL(file, ROOT), 'utf8');
const source = name => read(`engine/abilities/${name}.js`);
const names = new Set(readdirSync(new URL('engine/abilities/', ROOT)).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3))
  .filter(name => name !== 'letdown' && /from '\.\/letdown\.js'/.test(source(name)) && /\bdown: true\b/.test(source(name))));
const only = process.env.ONLY?.split(',');
export const designs = {}, ways = {};
for (const id of readdirSync(new URL('companions/', ROOT)).sort()) {
  if ((only && !only.includes(id)) || !existsSync(new URL(`companions/${id}/design.json`, ROOT))) continue;
  const design = JSON.parse(read(`companions/${id}/design.json`)), way = design.moves?.travel?.find(name => names.has(name));
  if (way) { designs[id] = design; ways[id] = way; }
}
// One that falls part of the way, or all of it (a course of its own), is faster than one that sinks.
export const falls = id => /\bflight\b/.test(source(ways[id]));

#!/usr/bin/env node
// The things somebody can put into an animation without drawing them, maker/objects.json: [{ id, group, object }], in the order in
// which they are shown, those of a group together. object: what an object's file has (engine/scene-file.js) but its id, since here it
// has the pack's own, a word, which "from" names in an animation. The chair and the table are there twice, from the front and from
// the side: an object is one row of pictures.
//
//   node tools/objects.mjs            lists them
//   node tools/objects.mjs --check    fails when one of them can't be read as such a file or comes out of it another way, has no name,
//                                     has an empty edge that goes through all its pictures, or has an id or a name that is there twice
//
// Their names and those of the groups are texts: `object.<id>` and `objectGroup.<Group>` (ui/content.js, tools/strings.mjs).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EVERYONE, cleanName } from '../engine/made-name.js';
import { objectParts } from '../engine/scene-file.js';

export const readPack = () => JSON.parse(readFileSync(fileURLToPath(new URL('../maker/objects.json', import.meta.url)), 'utf8'));

// An object of the pack as a file has it. (The reader wants an id as somebody's own things have it.)
const ID = 'my-000000000001';
export const asFile = ({ object }) => ({ format: 'companion-object', version: 1, for: EVERYONE, object: { id: ID, ...object } });

// The sides on which every picture of it has nothing: each place for it would be off by that much.
function emptyEdges({ pictures }) {
  const all = pictures.map(({ art }) => art), nothing = { top: art => art[0], bottom: art => art.at(-1), left: art => art.map(row => row[0]).join(''), right: art => art.map(row => row.at(-1)).join('') };
  return Object.keys(nothing).filter(side => all.every(art => /^\.+$/.test(nothing[side](art))));
}

// What is wrong with a pack, each as a line. None: nothing is.
export function problemsIn(pack) {
  const problems = [], ids = new Set(), names = new Set(), groups = [];
  pack.forEach((one, i) => {
    const { id, group, object, ...more } = one, say = text => problems.push(`${id ?? `Number ${i + 1}`}: ${text}`);
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id)) say('its id is no word of a to z, 0 to 9 and -, 40 letters at most');
    if (ids.has(id)) say('its id is there twice');
    ids.add(id);
    if (Object.keys(more).length) say(`nobody reads ${Object.keys(more).join(', ')}`);
    if (typeof group !== 'string' || !group) say('it is in no group');
    if (group !== groups.at(-1)) { if (groups.includes(group)) say(`the others of ${group} are further up`); groups.push(group); }
    const read = objectParts(asFile({ object }));
    if (!read) return say("it can't be read as an object");
    const { id: _, ...its } = read.object;
    if (!cleanName(object.name)) say('it has no name');
    else if (JSON.stringify(its) !== JSON.stringify(object)) say('it comes out of the reader another way than it is here');
    if (names.has(object.name)) say(`${object.name} is there twice`);
    names.add(object.name);
    const edges = emptyEdges(object);
    if (edges.length) say(`empty in every picture: ${edges.join(', ')}`);
  });
  return problems;
}

function main() {
  const pack = readPack();
  if (process.argv.includes('--check')) {
    const problems = problemsIn(pack);
    for (const problem of problems) console.error(problem);
    console.log(problems.length ? 'Objects: not as they have to be.' : `Objects: ${pack.length}, all as they have to be.`);
    process.exitCode = problems.length ? 1 : 0;
    return;
  }
  for (const { id, group, object: { name, pictures, places = {} } } of pack) {
    const [{ art }] = pictures;
    console.log([group.padEnd(9), id.padEnd(14), name.padEnd(20), `${art[0].length} x ${art.length}`.padEnd(8), `${pictures.length} picture${pictures.length > 1 ? 's' : ''}`.padEnd(10), Object.keys(places).join(', ')].join(' ').trimEnd());
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();

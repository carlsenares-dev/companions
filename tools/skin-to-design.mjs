// Turns a player skin (a 64 x 64 PNG, or the old 64 x 32 one) into a companion's files, to look at it:
//
//   node tools/skin-to-design.mjs skin.png                      writes companions/my-skin/design.json
//   node tools/skin-to-design.mjs skin.png --id me --name Me    writes companions/me/design.json
//   ... --eyes 1,4,2,1    where its left eye is on the 8 x 8 face (column, row, width, height), when
//                         the ones it finds are wrong; --eyes none for a face without
//   ... --arms slim       (or wide) when the arms it finds are wrong
//   ... --confirmed       it is a skin, though it doesn't quite look like one
//   node tools/skin-to-design.mjs --test-skins                  the six test skins, as companions/skin-<name>/
//
// Then draw it: node tools/gallery.mjs --only my-skin --out <folder>. The work is done in maker/skin/,
// the same code a page runs. The written design has its moves in it (applyPlan), as the other
// companions do; the one the import gives has only its body.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyPlan } from '../engine/plans.js';
import { encodePng, openSkin } from '../maker/skin/index.js';
import { TEST_SKINS } from './skin/test-skins.mjs';

const COMPANIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'companions');
const args = process.argv.slice(2);
const option = name => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const flag = name => { const i = args.indexOf(name); return i >= 0 && !!args.splice(i, 1); };

async function write(bytes, { id, name, about }, choices) {
  const { design, notes, refused, unsure } = await openSkin(bytes, choices);
  if (!design) throw new Error((refused || unsure).text + (unsure ? ' (--confirmed)' : ''));
  const folder = path.join(COMPANIONS, id);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'design.json'), JSON.stringify({ id, name, about, ...applyPlan(design) }, null, 2) + '\n');
  const at = notes.patch, eyes = at ? `eyes at column ${at.c}, row ${at.r} (${at.w} x ${at.h})` : 'no eyes: it won\'t blink';
  console.log(`companions/${id}/design.json: ${notes.old ? 'old layout' : `${notes.arms} arms`}, ${eyes}${notes.eyes === 'unsure' ? ', not sure' : ''}, ${notes.kept} colors of ${notes.colors}`);
}

async function main() {
  if (args[0] === '--test-skins') {
    for (const [key, { name, what, draw }] of Object.entries(TEST_SKINS)) await write(await encodePng(draw()), { id: `skin-${key}`, name, about: `A test skin: ${what}.` });
    return;
  }
  const id = option('--id') ?? 'my-skin', name = option('--name') ?? 'My skin', marked = option('--eyes') ?? 'auto', arms = option('--arms') ?? 'auto';
  const confirmed = flag('--confirmed'), [file] = args;
  if (!file || args.length > 1) throw new Error('Usage: node tools/skin-to-design.mjs skin.png [--id my-skin] [--name "My skin"] [--eyes column,row,width,height | none] [--arms wide | slim] [--confirmed]');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error('--id: small letters, digits and dashes');
  if (JSON.parse(fs.readFileSync(path.join(COMPANIONS, 'index.json'), 'utf8')).includes(id)) throw new Error(`The companion "${id}" is there already: --id has to be a new name`);
  let eyes = marked;
  if (/^\d/.test(marked)) { const [c, r, w, h] = marked.split(',').map(Number); eyes = { c, r, w, h }; }
  await write(new Uint8Array(fs.readFileSync(file)), { id, name, about: 'From a player skin.' }, { eyes, arms, confirmed });
}

main().catch(err => { console.error(err.message); process.exitCode = 1; });

// The made-up pages (pages/) through the app's own rules, as the bench does it: red when a companion is offered a place where
// nothing is drawn, when too many that are let go come down on one, or when fewer of the lines in the pages have a place or
// take who is let go right at them. (What is only a guess isn't offered to anybody: it counts where somebody is let go.)
//   node desktop/tests/lines/check.mjs [--out <folder>]
// Needs a Mac, a Chrome or Chromium and cargo (rules.mjs). --out: a picture of every page, as the bench draws it.
import fs from 'node:fs';
import path from 'node:path';
import { MADE_UP, judge, recordAll, table } from './bench.mjs';
import { drawn, guessed } from './measure.mjs';

// What the rules can't tell apart, and how many places on no line it leaves in a page at most.
const KNOWN = {
  table: [2, "the top of a table that has lines only between its rows"],
  'table-plain': [13, 'a table without lines: it tells the same as one with them'],
  settings: [4, 'a button without a box among others that have one, and a group with room around what it holds but no box'],
  letter: [2, "a list to choose from in a letter's toolbar, without a box like the buttons beside it"],
};
// Of all pages but the one with tables without lines, for a companion of size 3 and of size 5: so many of the lines have a
// place at least, so many times one stays that is let go right at such a line, and so many of those let go anywhere over a
// page come down on a line. Fonts differ a little from Mac to Mac.
const LINES = 0.8, AIMED = 0.78, LANDED = 0.83;

const args = process.argv.slice(2), out = args[0] === '--out' ? args[1] : null;
const pages = await recordAll(MADE_UP), problems = [];
for (const size of [3, 5]) {
  const all = await judge(pages, size);
  console.log(`size ${size}\n${table(all)}\n`);
  if (out) { fs.mkdirSync(out, { recursive: true }); for (const r of all) fs.writeFileSync(path.join(out, `${r.name}-${size}.png`), drawn(r.picture, r.found, r.drops)); }
  for (const r of all) {
    const wrong = r.found.places.filter(p => !p.seen && !guessed(p)), [most, why] = KNOWN[r.name] ?? [0];
    for (const p of wrong) console.log(`size ${size}, ${r.name}: on no line from ${p.x1} to ${p.x2}, ${p.y} down${p.byHand ? ', by hand' : ''}`);
    if (wrong.length > most) problems.push(`size ${size}, ${r.name}: ${wrong.length} places where nothing is drawn${why ? `, and not ${most} (${why})` : ''}`);
    if (!r.found.places.length) problems.push(`size ${size}, ${r.name}: no place at all`);
  }
  const share = key => { const [a, b] = all.filter(r => r.name !== 'table-plain').reduce((sum, r) => [sum[0] + r[key][0], sum[1] + r[key][1]], [0, 0]); return a / b; };
  if (!(share('lines') >= LINES)) problems.push(`size ${size}: ${Math.round(share('lines') * 100)} % of the lines have a place, not ${LINES * 100} %`);
  if (!(share('aimed') >= AIMED)) problems.push(`size ${size}: ${Math.round(share('aimed') * 100)} % of those let go right at a line stay there, not ${AIMED * 100} %`);
  if (!(share('landed') >= LANDED)) problems.push(`size ${size}: ${Math.round(share('landed') * 100)} % of those let go come down on a line, not ${LANDED * 100} %`);
}
for (const p of problems) console.error(p);
process.exit(problems.length ? 1 : 0);

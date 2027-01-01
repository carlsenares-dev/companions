// The numbers of the big snowballs (big.js, cover.js, catapult.js), beside those of all the other snow (snow.js): a page without them has nothing of them, these neither.
import { SNOW_WEATHER } from './snow.js';

const SECOND = 1000;

export const BIG_SNOW = { ...SNOW_WEATHER,
  // The big ones on the glass (cover.js), lengths in units: one reaches `reach` of the page's shorter side from its middle, with so many `arms` and `lumps`, and `most` of them burst until `enough` of the page is covered, each of which `adds` so much at least. One `flies` there, `up` over the
  // straight line, until it is `near` of its reach large (its drawing is `drawn` units wide). It opens from that share (`opens`) within `bursts` (`softly`, with less flashing). All of it `stays` after the last one and `slides` for so long, by up to `down`, in
  // strips so wide (`streak`), some of them ahead of the others by `late` (a share of that). The pointer wipes `wipes` to either side of its way. Called off it is gone within `sooner`; after a `gap` between two frames (the computer's time), or `most` after the first
  // one flew, at once (`longest`). Its picture is made `rows` rows a frame.
  cover: { reach: 0.52, arms: 13, lumps: 26, most: 4, enough: 0.7, adds: 0.05, flies: 760, up: 14, near: 0.42, drawn: 14, spin: 4, opens: 0.5, bursts: 120, softly: 500, stays: 1.4 * SECOND, slides: 2.2 * SECOND, down: 60, streak: [2, 6], late: 0.3, wipes: 19,
    sooner: 350, between: 860, gap: 1 * SECOND, longest: 8 * SECOND, rows: 24, specks: 26 },

  // Those who throw them (big.js), lengths in units: for that the person has hit so many `different` ones (all, where fewer are on the page) with so many `hits` in all `within` this time, and hasn't worked for `rests`. Others are looked for every
  // `looksFor`, and for so long in all (`gathers`) it is waited for those who have no time just now; for stretches of an edge with `high` over it, in steps of `step`, with a `gap` between all that stands there, and `apart` (a share of a ball) where two make
  // them side by side; a burst `spares` them (a share of its reach, less of it until a share `covers` of the page is covered). A ball is so wide (`across`) and `takes` some snow.
  // They lean by `leans` (radians) and `whispers`, `looks` at the pointer; one `rolls` a ball and `heaves` it onto the pile, another `holds` up a piece, `puts` it there and at last `proves` the thing; one `points`, a `hush`, and then there is one `every` so
  // often, from whichever catapult: in with it (`loads`), it `waits`, the arm `swings`. They hop `cheers` times in a row, each `hops` long and `jumps` high, and one `packs` it away. `rope`: the color of what holds it together.
  big: { different: 3, hits: 4, within: 180 * SECOND, rests: 3.5 * SECOND, looksFor: 500, gathers: 8 * SECOND, high: 40, step: 3, gap: 2, apart: 0.8, spares: [0.76, 0.66, 0.56, 0.46, 0.36], covers: 0.6, across: 12, takes: 1, leans: 0.16, whispers: 520, looks: 420, rolls: 680, heaves: 260, holds: 300,
    puts: 260, proves: 420, points: 620, hush: 260, every: 860, loads: 260, waits: 130, swings: 110, cheers: 4, hops: 330, jumps: 4, packs: 620, rope: '#E8D9B8' },
};

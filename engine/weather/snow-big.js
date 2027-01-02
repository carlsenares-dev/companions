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

  // Two different companions at least in the last `within`, with a count drawn from `hits` once a snowfall. The host may take `asks` for its first answer. Those who are
  // in the middle of something are waited for up to `gathers`, and those on their way to the others up to `meets`.
  // They have at most `builds` to get there and finish building. An empty team waits `returns` for somebody to come back. Ready to throw, they wait up to `ready` for `rests` without work.
  // They look along an edge in steps of `step`, with `high` above, a `gap` between things, and `apart` (a share of a ball) where two make
  // them side by side; a burst `spares` them (a share of its reach, less of it until a share `covers` of the page is covered). A ball is so wide (`across`) and `takes` some snow.
  // They lean by `leans` (radians) and `whispers`, `looks` at the pointer; one `rolls` a ball and `heaves` it onto the pile, another `holds` up a piece, `puts` it there and at last `proves` the thing; one `points`, a `hush`, and then there is one `every` so
  // often, from whichever catapult: in with it (`loads`), it `waits`, the arm `swings`. They hop `cheers` times in a row, each `hops` long and `jumps` high, and one `packs` it away. `rope`: the color of what holds it together.
  big: { different: 2, hits: [2, 3, 4], within: 180 * SECOND, rests: SECOND, asks: 2500, gathers: 20 * SECOND, meets: 2500, builds: 60 * SECOND, returns: 10 * SECOND, ready: 30 * SECOND, high: 40, step: 3, gap: 2, apart: 0.8, spares: [0.76, 0.66, 0.56, 0.46, 0.36], covers: 0.6, across: 12, takes: 1, leans: 0.16, whispers: 520, looks: 420, rolls: 680, heaves: 260, holds: 300,
    puts: 260, proves: 420, points: 620, hush: 260, every: 860, loads: 260, waits: 130, swings: 110, cheers: 4, hops: 330, jumps: 4, packs: 620, rope: '#E8D9B8' },
};

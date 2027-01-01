// Snow: every number and color of it, for the files beside this one (showers.js: when it falls, field.js: how it lies, hills.js: the form it settles into, ends.js: how it slides over an edge's end, heaps.js,
// flakes.js and clumps.js: how it looks, hits.js, ride.js, stuck.js and bury.js: what it does to somebody, ball.js, press.js, rub.js, offers.js and throwback.js: the
// snowball for the person, index.js: what makes one weather of them).
// Another kind of weather is another file like this. Lengths are in units (a unit is one art pixel at the person's size, a
// column is one unit wide), times in ms, unless something else is said.
import { SNOW_TIMES } from './snow-times.js';

const SECOND = 1000, MINUTE = 60 * SECOND;

export const SNOW_WEATHER = {
  ...SNOW_TIMES,

  // How high it lies: at most, on a window and on the floor, and always `air` less than there is room above it. Where that isn't `least` units there is none, nor on a narrow window. On the floor
  // in front of a window that reaches down to it (within `near`, from more than `under` above it) only `under` units are drawn: that window's text stays readable.
  heights: { window: 12, floor: 9, least: 3, air: 2, narrow: 12, under: 3, near: 1 },

  // The hills it settles into (hills.js), lengths in columns. A window has one, from about so many columns on a second and a third (`more`); the bottom of the screen one to about so many (`apart`). Each has a `part` of the edge, wider or
  // narrower, and its top somewhere in that (`at`: as a share of it, from and to); it goes down over so much of its part to either side (`half`), but over `least` columns; the others are so `tall` beside the tallest. On an edge of n columns
  // none is higher than `narrow.from` units and one more for so many columns each (`window`, `floor`).
  // The `layer` between them gets `deep` units on average, in waves about so `long` (two lengths, one over the other). With little snow only what is above the first of `patches` of a wave has any, when it is as deep as it gets all that is above the second one: from less than half to one and a half times `deep`.
  // Snow lies up to `under` columns in under what catches it. Toward the `ends` of an edge it runs out over about `least` columns and `long` more for each unit that it is high there. Those at the bottom of the screen are narrower at first, and get
  // wider as they grow (`grows`). (After a gap in time it settles after every `pieces` of the snowfall.)
  // It `settles` within about that time, less than a unit of it sooner, down to that share of the time (`quick`); what is steeper than `steep` units a column slides down, where nothing comes down already what is steeper than `soft`, a little further each time so much time went by (`slides`), at most so often at once, and so much of a bump or a hollow goes to either side (`evens`). A print `fades` as it
  // settles, in steps one can see (`fills`: `each` so much time), and is gone when less than `least` of it is left; not while somebody stands in it. What is less than `still` units from where it will lie is there. What lies there as it begins to snow stays as it is, if it is `higher` anywhere by so many units than the hills would be.
  // Of so many `tries` an edge takes the first that is `unlike` by so much to every other edge's (as a share of its length).
  hills: {
    more: [115, 400], apart: 190, part: [0.7, 1.4], at: [0.15, 0.85], half: { window: [0.3, 0.58], floor: [0.34, 0.62] }, least: 14, tall: [0.4, 0.75], narrow: { from: 2.5, window: 16, floor: 32 },
    layer: { deep: 1.2, long: [26, 70], patches: [0.74, -0.3] }, under: 10, ends: { least: 9, long: 1.8 }, grows: 3, pieces: 10 * SECOND,
    settles: 35 * SECOND, quick: 0.2, steep: 0.9, soft: 0.3, slides: { each: 25, most: 24 }, evens: 0.3, fades: 40 * SECOND, fills: { each: 30 * SECOND, least: 0.25 }, still: 0.3, higher: 0.1, tries: 10, unlike: 0.3,
  },

  // What comes down while it snows: so many `lots` a second for each column of the page, each of so many `units` (over one column), and in a big snowfall up to so many `more` of them. Each lies softly over
  // so many columns (`wide`). The `fastest` flakes come down by so many units a second: earlier than one of those none comes down. A `typical` one (each counted by the snow it brings) says how long ago what comes down now was at the top.
  // At the bottom of the screen (`ground`) it is `bare` where there is less than that share of a hill, and what comes down there is blown to the nearest one, up to so many columns into it (`blown`).
  landing: { lots: 0.08, units: 0.46, more: 0.8, wide: 13, fastest: 17, typical: 12.4, ground: { bare: 0.15, blown: 24 } },
  // How fast it piles up, as somebody chose: so many times the units in every lot, from no more flakes than ever. What companions wait for before they play in it comes as much sooner (`first` in playing, `first` and `late` in building).
  piles: { slowly: 1, fast: 3 },

  // More of it at once, for whoever asks for that (helpings.js): each `helping` is as much as falls in that time, however fast it piles up. At the bottom of the screen it also lies in front of windows that catch what falls.
  // For that the hills get higher than for what falls by itself, up to `high` times as high: the more so the more was asked for (`slower`: so many times as much is needed for that as to fill them). Of what they hold then the share `stays` lies there for good. The nearer they are to that, from the share `from` of it on, the more
  // they swell for a moment, up to all they hold, and what is too much sinks down again within about `sinks` (ms), sliding over the ends of the edge in lumps of so many units (`lump`, from and to), one about every `every` ms on the whole page. Helpings asked for within `joins` ms come as one.
  // While they come it snows thicker, as in a big snowfall: that is there within `comes`, stays for `lasts` after the last of them and goes within `goes`.
  more: { helping: 2 * MINUTE, high: 1.5, slower: 2.5, stays: 0.92, from: 0.8, sinks: 0.7 * SECOND, lump: [3, 9], every: 280, joins: 150, flurry: { comes: 0.3 * SECOND, lasts: 3.5 * SECOND, goes: 1.5 * SECOND } },

  // Steps of the clock: the lying snow is brought up to now so often while it falls, and so often when it doesn't. A frame that comes later than
  // `gap` is one after a gap (the computer slept), and in one frame nothing falls further than in `longest`.
  steps: { falling: 250, lying: 5 * SECOND, gap: 2 * SECOND, longest: 250 },
  // What fell in a shower that began a while ago settles within `lasts`, where the host wants that to be seen; its heaps are drawn again every `each`. Its flakes are all over the page within `flakes`, as in the middle of any.
  settling: { lasts: 1.8 * SECOND, each: 50, flakes: 0.2 * SECOND },

  // A window that moves more than `nudge` page pixels shakes off `shaken` of its snow, including columns left under `remainder` units. Snow lies
  // on it again after `slips.still`. Windows that move together keep their snow and count as moving for `still`. A column under `least` units can't make a lump of its own.
  // The snow of a closed one hangs in the air for `hangs` before it falls. Of windows
  // that are away (another Space, minimized) at most `away` keep their snow. One that comes back has `back` to grow to its size, and shakes nothing off.
  windows: { nudge: 1, shaken: 0.7, still: 500, back: 1000, remainder: 1.2, least: 0.5, hangs: 250, away: 40 },

  // What falls off a window: at most `most` lumps per heap, each from `wide` columns or more, with `gravity` in units per second squared. One
  // leaves `leaves` of its snow where it lands, spread over the columns around it like this.
  lumps: { most: 24, wide: 3, gravity: 300, leaves: 0.5, spread: [0.04, 0.07, 0.11, 0.16, 0.24, 0.16, 0.11, 0.07, 0.04] },

  // What somebody left too near the end of a window's edge goes over that (ends.js), heights in units: when it is higher anywhere than `from` ([times the highest that a hill is there, and so much more]) it slides, `within` that time, until it is
  // no higher than `rests` (the same) anywhere. It falls in lumps of so many units (`lump`, from and to), so many units `beside` the window's side: so long one takes to slide out there (`out`), going down by `down` units a second from the start. Where another edge begins no more than `next` units from there (aside, up or down) it comes down on that.
  // Where the end is a new one, the window made narrower, it does so from `fresh` on (the same), once that has stood `still` for so long.
  slips: { from: [1.3, 1.8], fresh: [1, 1.1], rests: [1, 0.1], within: 1.2 * SECOND, still: 250, lump: [3, 9], beside: [1, 3.5], next: [4, 3], out: 160, down: 14 },

  // Where feet come down the snow is pressed down by `deep` units, but by no more than `most` of its height. Each time somebody treads there again it
  // is packed by `again` units more, until it is down by a share of its height that is between the first two of `packs` and another one every so many
  // units (the third): a path that is used a lot is uneven. At least `keeps` units always stay, so a window that is walked on all day keeps its snow.
  // A print fills with new flakes, and by itself (`fades` in hills). Somebody with feet leaves one every `stride` pixels of its own, about where they come down as
  // it walks, but with `apart` units or more between two (and as much as one is wide), each `wide` units or more, so that a small one's are prints,
  // too. Whoever slides along on its body leaves a groove; one that rolls stands on `ball` of its width. In one step nobody walks further than
  // `leap` of its own pixels (further, it was put there).
  prints: { deep: 1, most: 0.35, again: 0.02, packs: [0.2, 0.45, 3], keeps: 1, stride: 7, apart: 3, wide: 2, ball: 0.3, leap: 40 },

  // A ball that hits somebody (hits.js). From `middle` on, its radius in pixels of the one it hits, it's a middle one: that bowls it over, a small one
  // makes it flinch. For `again` after a hit every other one flies through it. With its `many`th hit `within` that time it ducks for `ducks` afterwards. (Not a `large` one of the person's: that hits them whenever it comes.)
  // A sleeper wakes from a small one with this chance (`wakes`). Within `edge` units of the end of a window it falls off there. A ball that comes from
  // above, with less than `aslant` of its speed sideways, knocks it over to the side it didn't hit.
  // Every second middle one that the person threw or dropped catches it instead (`caught`).
  // From `large` on (measured like `middle`) one that the person threw or let roll doesn't burst on anybody: it goes on, over everybody it can bowl over and with one of
  // them inside it (ride.js). Each of those costs it a share of its speed along the ground (`costs`).
  hits: { middle: 6, large: 11, costs: 0.15, again: 4 * SECOND, many: 3, within: 60 * SECOND, ducks: 20 * SECOND, wakes: 1 / 3, edge: 10, aslant: 0.35 },

  // Snow that sticks to it: `per` specks for each pixel of the ball's radius, from `least` to `most` of them, for `sticks`. They come off one after the other
  // within `off`.
  specks: { per: 1.4, least: 4, most: 14, sticks: 2 * SECOND, off: 320 },

  // How it takes it, lengths in its own pixels. A flinch: it's pushed over by `tilt` (radians) and up by `hop` in `jolt`, looks where that came from for
  // `looks`, then shakes itself for `shakes`. Bowled over: down in `tips` while it slides `slides` pixels, lies there for `lies`, gets up in `rises` and is
  // dizzy for `dizzy`; one that floats turns over in the air and drifts `drifts` pixels. Off an edge or in the air: a somersault of `tumbles`, `high`
  // pixels up and `far` aside; past the edge it hangs in the air for `hangs` before it falls. One that hangs by its feet swings `swings` times, so far
  // (`swing`), in `swinging`; bowled off it lets go in `lets`. Now and then (`laughs`) it laughs about it.
  reacting: {
    tilt: 0.24, hop: 2.5, jolt: 280, looks: 520, shakes: 520, tips: 260, slides: 4, lies: 1200, rises: 480, dizzy: 1100, drifts: 7,
    tumbles: 560, high: 5, far: 9, hangs: 620, swing: 0.5, swings: 3, swinging: 2200, lets: 260, laughs: 0.4,
  },

  // Caught in a middle ball of the person's (hits.js), the first time and then every second one: the snow closes round it. For that the ball `grows` within that time to as large as this one
  // needs (`inside`). What it gets larger by comes from the edge there, from the columns up to `reach` times its radius to either side, `most` units of one and less further out; `lasts`: how long somebody is in it at most, whatever
  // becomes of the ball. From `rolls` units a second sideways, and with `ahead` free units before it, it rolls on with whoever is in it, as a large one does (`riding`).
  // Else that one is `stuck` (stuck.js), from the touch on: it swings by `tilts` (radians) within `swings` and back by that share (`back`) of it within `settles`, `looks` at itself, throws its weight to either side, `rocks` times, `rock` each, further each
  // time (`by`, from and to), with a crumb falling off (what its hands and feet lift the ball by meanwhile it loses by `sinks` units a second), makes a few `hops`, each in `hop`, `far` and `high` units, the ball giving by `gives` as it sets off and comes down, and strains for `strains`: then the ball falls in two. Out it
  // `leaps`, `up` of its pixels high (with more than `falls` units under it, it only falls), and `shakes` itself. Of the ball's movements its head is so far behind, or ahead where it makes them itself (`follows`, ms); it comes out of it by up to `out` units. In a ball that nobody gets into within `waits` nobody is.
  // The two halves roll over onto their round sides, by `opens` within `falls`, lie there for `lies`, are snow again, and sink into that within `sinks`.
  caught: {
    grows: 160, reach: 1.6, most: 1, rolls: 60, ahead: 20, waits: 300, lasts: { rolling: 6.5 * SECOND, stuck: 3 * SECOND },
    stuck: { tilts: 0.26, swings: 330, back: 0.24, settles: 130, looks: 250, rocks: 3, rock: 160, by: [0.2, 0.34], sinks: 25, hops: [2, 3], hop: 205, far: 4, high: 2.6, gives: 0.14, strains: 180, follows: 42, out: 1.1, leaps: 250, up: 6, falls: 40, shakes: 320 },
    halves: { opens: 1.3, falls: 330, lies: 120, sinks: 300 },
  },

  // How somebody sits in a ball, any of them (inside.js), in their own pixels: with `room` round the thick of their body, in one of at most `most` in radius that closed round them. (One thin under its head shows at most `shows` of its body below the ball, over its legs.) The opening is `edge` wider than their eyes and mouth
  // to each side, and those count for at least `least` to each side of their middle. Hands and feet stick out by about `sticks`, with `lumps` of snow (a radius) up against them. It opens last of all, `from` so long after they got in and `within` that.
  inside: { most: 13, room: 0.2, edge: 1.6, least: 1.9, sticks: 2.4, lumps: 1, shows: 2.5, opens: { from: 70, within: 90 } },

  // Inside a large ball (ride.js), or a middle one that rolls on: up to `most` of them in a large one, and when another gets in the others go over to sides of their own within `shifts`. One is drawn in within `draws`; its eyes are wide for `wide`, then
  // they go round, too, and its arms go up and down, `kicks` each way (`raises`: how long one takes all the way at most). With somebody in it the ball is heavier and
  // loses only `slows` units a second every second. It takes them along for `lasts` at most. When it has come to its end it trembles for `trembles`, by `shakes` units to
  // either side, and bursts. Hands, feet or a head that come round to the underside lift it by as much as they need, and it comes down on them with `specks` of snow; where the
  // ground is gone from under them the ball sinks back by at most `falls` units a second. Out of it, it's upright again within `rights`.
  riding: { draws: 100, most: 3, shifts: 260, wide: 450, kicks: 240, raises: 90, slows: 90, lasts: 6 * SECOND, trembles: 300, shakes: 0.75, specks: 5, falls: 90, rights: 180 },

  // Ducking it's down behind the edge it stands on, in `down`, so far that its eyes are just above that and the snow there, but at least by `least` of its
  // height. Every `peeks` it comes up a little (`peek` of the way) and looks around. A ball that flies over makes it hide altogether for `hides`.
  ducking: { down: 160, least: 0.35, most: 0.85, peeks: 4200, peek: 0.45, hides: 700 },

  // Snow off a window that comes down on somebody (bury.js): `units` of it on one body `within` that time bury it. The heap is there in `heaps`, up to its
  // eyes and `wider` units wider than it is at either side. It waits for `waits`, digs for `digs` and gets out with a jump of `hop` of its pixels, while the
  // heap falls apart in `falls`. What doesn't bury anybody bursts on it into `bursts` flakes.
  buried: { units: 10, within: 500, heaps: 240, wider: 4, waits: 1500, digs: 420, hop: 6, falls: 520, bursts: 5 },

  // How a heap is drawn: one calm line with a soft edge, and the shade under it goes along with that (heaps.js, snowpaint.js). Its line is evened out so many times (`evens`), and what prints take from it so many (`presses`), so that they are dents and no notches; whoever asks how high it is drawn is told that for
  // `fine` places a unit, in fractions (the balls and the person's snowmen are drawn in so many pixels a unit). Snow comes out of the edge softly and goes back into it so: what is less than `thin` units is drawn as less. Its very edge is a hint of blue, over `rim` units. The `light` goes `least` units deep and the deeper the higher it is there (`part`), deeper on slopes to the left and less on those to the right (`slope`, over `wide` columns to either side), and from there on down it gets more and more blue. The drift in
  // `front`, which whoever stands there is in, is so high a `part` of it, and comes a little later (`aside`). It `hides` at most that part of somebody, and toward both sides of it up to `bowl` units more: it goes round it softly. One that is drawn lower than the edge it is on by more than `hangs` of its pixels hangs there on purpose. At the bottom of the screen the last `toe` of a hill isn't drawn: it doesn't end in a thin line. Nor is at the ends of an edge what is less than `tips.thin` high, over the last `tips.long` columns less and less. At the ends it goes down over the window's `corner`, that round (page pixels), up to `over` units. A heap that changed is drawn again after `pause` at the earliest, and after `calm` where snow only lands, settles or melts.
  mounds: { fine: 2, evens: 8, presses: 8, thin: 0.6, rim: 0.7, light: { least: 0.6, part: 0.3, slope: 2, wide: 5 }, front: { part: 0.42, aside: 4 }, hides: 0.3, hangs: 2, bowl: 2, toe: 0.4, tips: { thin: 0.7, long: 9 }, corner: 9, over: 1.5, pause: 250, calm: 700 },

  // Every `every` one grain of a heap may catch the light, with this `chance`.
  glints: { every: 60 * SECOND, chance: 0.6 },

  // What a lump that falls looks like: a chunk, a `bigger` one from so many units of snow on, let go within `lets`, and around it `crumbs` (how
  // many units across), which fall `lighter` than it does and drift `aside` (units a second, at most, either way). Where it comes down `splash`
  // specks jump up, for `splashes`: `up` and `out` units a second, half as heavy. `shadow`: how strong the color `under` is behind it all.
  chunks: { bigger: [10, 20, 36], lets: 160, crumbs: [2, 1, 1, 0.5, 0.5], lighter: [0.4, 0.9], aside: 6, splash: 5, splashes: 380, up: [18, 44], out: 9, shadow: 0.45 },

  // The flakes: one to so many square units of the page (`per`), at most `most`. `sizes`, from the back to the front: how many of them are like that (`share`), whether
  // they fall `far` away, behind the windows, their `look` (flakes.js), their `speed` in units a second, times a pace of each one's own, how much they flutter aside
  // (`sway`, units a second, each in a rhythm of its own around `swing`), and of how many lots of snow one tells as it comes down, next to the others (`leaves`; at most `tells` times that,
  // where there are so few flakes that they can't tell of all). Side by side they are evenly spread, and only by that share of the page anywhere else (`loose`).
  // They come thicker and thinner: where and when it is thinnest only the share `thin` of them, and of the snow. Such a place is about `cloud` units wide and lasts for about `lasts`.
  // `onto`: 0, the near ones fall everywhere; 1, only where they come down on snow; between that, some of them.
  // One that has come down on a bare edge lies there for a moment (`rests`, from and to). On snow it is one with that at once.
  // In front of a window that has no room for snow on top only `veil` of the near ones fall on. They come in within `comes`; when the shower is over they fall on for
  // `after`, then fade within `fades`. The wind blows them aside by so much of itself (`blown`). How strong the far ones are (`faint`).
  flakes: {
    per: 46, most: 1700,
    sizes: [
      { share: 0.16, far: true, look: 'dust', speed: 6, sway: 0.4, leaves: 0 },
      { share: 0.24, far: true, look: 'grain', speed: 8, sway: 0.5, leaves: 0 },
      { share: 0.23, look: 'grain', speed: 10, sway: 0.8, leaves: 0.6 },
      { share: 0.27, look: 'dot', speed: 12.5, sway: 0.7, leaves: 1 },
      { share: 0.085, look: 'round', speed: 15, sway: 0.6, leaves: 1.6 },
      { share: 0.015, look: 'star', speed: 13.5, sway: 0.7, leaves: 1.6 },
    ],
    pace: [0.86, 1.14], swing: 7000, loose: 0.035, cloud: 260, lasts: 50 * SECOND, thin: 0.4, onto: 0, tells: 2, rests: [0.4 * SECOND, 1.2 * SECOND], veil: 0.07,
    comes: 1 * SECOND, after: 15 * SECOND, fades: 2 * SECOND, faint: 0.8, blown: 1,
  },
  // What is different where the computer is set to less motion. Whoever switches the snow on there wants to see it snow, too: far fewer flakes,
  // which fall straight down, however the wind blows (`blown`). As it begins some lies there at once, as after `ahead`. So much comes down at the bottom of the screen, too, within `soon`, when
  // snow may lie there from now on and it's snowing.
  calmer: { per: 1200, still: true, blown: 0 },
  ahead: 40 * SECOND, soon: 2 * SECOND,
  // What a big snowfall adds (heavier.js), a second set: what is different about its flakes, everywhere and with less motion, and within how long they
  // are gone where they take too much time (`gives`). It is strong by large ones that fall fast and by its gusts, not by many: each flake costs time in
  // every frame, so it adds a third as many as there are ordinary ones at most. Few fall in front of a window that somebody reads (`veil`).
  heavier: {
    per: 138, most: 566,
    sizes: [
      { share: 0.1, far: true, look: 'grain', speed: 8, sway: 0.5, leaves: 0 },
      { share: 0.42, look: 'dot', speed: 12.5, sway: 0.7, leaves: 1 },
      { share: 0.48, look: 'round', speed: 15, sway: 0.6, leaves: 1.6 },
    ],
    pace: [1.3, 1.95], veil: 0.02, gives: 1 * SECOND,
  },
  heavierCalm: { per: 3600, pace: [0.8, 1.25] },
  // The small snowfall above one companion (above.js), for a Show me: as wide as so many of its `bodies`, but `least` units. So `many` flakes for each column, but `most` on the whole page (when several play at once, what the others left of that, and one for each column at least), come down very fast and bring so many units a second for each column (`brings`),
  // until all but that share of it is there (`lacks`): then they are gone within `fades`. What they bring (lent.js) is `deep` in the middle, less in `waves` of that share, and goes down to nothing over so many columns to either side (`sides`), and
  // at the end of an edge (`ends`). When the play is over it `sinks` away within about that time. It begins anew when who it is for has gone further `aside` than that part of it. Between windows it needs `gap` columns to either side.
  above: {
    bodies: 3, least: 40, many: 5, most: 480, brings: 2, deep: 2.4, lacks: 0.12, sides: 9, ends: 6, waves: 0.25, sinks: 0.5 * SECOND, aside: 0.25, gap: 10, thin: 1, comes: 0.15 * SECOND, fades: 0.6 * SECOND,
    sizes: [{ share: 0.25, look: 'grain', speed: 56, sway: 0.8, leaves: 0 }, { share: 0.45, look: 'dot', speed: 68, sway: 0.7, leaves: 0 }, { share: 0.3, look: 'round', speed: 80, sway: 0.6, leaves: 0 }],
  },

  // No flakes (the snow comes down all the same, by lots) when nobody has touched the computer for `idle`, with more than `companions` on the page, or when
  // its frames take longer than `slow` on average over `over` (then until the shower ends). A big snowfall goes on as an ordinary shower first.
  without: { idle: 10 * MINUTE, companions: 20, slow: 12, over: 2 * SECOND },
  // Nor when there is nothing to see of it: that takes `share` of the page's columns, each with an edge that snow comes down on or with `free` of its height not behind a window. Then nothing
  // comes down either, so no snow lies there afterwards that nobody saw fall. The first moments of a snowfall that somebody asked for (`asked`) have their flakes even so.
  open: { share: 0.02, free: 0.1, asked: 15 * SECOND },

  // A shower wakes one that naps, if somebody was there within `there`. Each companion notices the snow once, from a moment of its own within
  // `within` after the first flake that can be seen, until `until` after it.
  noticing: { there: 5 * MINUTE, within: 20 * SECOND, until: 60 * SECOND },

  // What companions do in the snow they stand in (at least `deep` units): so likely next, of about 100 for all the rest, while it falls and while
  // it lies, until `after` the last of it fell. Each lets it be for a while of `again` after it did, or of `rematch` after a snowball fight, and the page has the next one after the shorter of that. A snowball fight begins once it has snowed for
  // `first`, and there are at most `fights` in one snowfall, whoever begins them. For a Show me the weather may take until `comes` to be there. Where too little lies it waits for what comes down there then (`above`), in a place
  // where at least `room` units can lie; until `settles` at most. One with a way of its own that goes farther than its feet needs `along` units all the way (`wide` in its ability). For a snowball at least `shows` units are drawn where it is made: nobody makes one of snow that can't be seen.
  playing: { deep: 0.6, shows: 0.75, along: 1, room: 2, falling: 36, lying: 12, after: 10 * MINUTE, again: [2 * MINUTE, 4 * MINUTE], rematch: [80 * SECOND, 160 * SECOND], first: 1 * MINUTE, fights: 4, comes: 0.5 * SECOND, settles: 4 * SECOND },

  // Going up into the snow (goingup.js): one alone, as likely as it would play in it, or two for a fight or a snowman, `eager` times as likely for the first of a snowfall. One such
  // way at a time on the page, the next one `after` the last was over, times the page's pace, but at most `slowest` times that. They look at places `every` so many units along an edge and
  // try the nearest few (`tries`), and ask so many friends (`asks`). Two stand `apart`: at least, best and at most so many of their pixels; for a snowman `ends` units or more from
  // the end of the edge, and all of them `room` units or more from anybody else. For a snowman whoever is free steps `aside`, all within `clears` units (each of
  // them makes a place so many units worse; that there is only room for an`other` size of it than the one they'd like best, so many), and the two wait for that until `waits`, looking every `looks`. When there was no place for one anywhere, nobody looks for one again before `later`. Nobody goes to where the pointer is within `keeps` units of them, `tall` as they are, or `beside` for the one that brings it a snowball: best `from` so far away.
  up: { after: 8 * SECOND, slowest: 4, eager: 3, every: 6, tries: 8, asks: 3, apart: [34, 56, 90], ends: 50, room: 20, aside: 30, hides: 120, clears: 28, waits: 6 * SECOND, later: 15 * SECOND, other: 120, looks: 300, keeps: 30, tall: 22, beside: 16, from: 36 },

  // A snowball fight (fight.js). `hits` of the throws hit, but a third miss in a row is none, and at the latest the one throw of `most` that has to hits so that somebody loses. After
  // `quick` throws or fewer the loser wants the `last` word so often. Times: they look at each other as it `begins`; each throw is done at its own `pace` (1: as written here), leaning
  // back by `leans` (radians) in `winds`, and the arm `swings` through. Too high, a ball `clears` the head by so much and comes down `behind` it, `least`: how high its arc
  // is at least; the other one `ducks` so long before it is there, and for so long, and looks `after` it. Too `short`, it comes down at that share of the way between them, where both of them
  // `stares` at it; it `lies` there for a while. `sticks`: how much of a hit stays on it (as the radius of a ball, `specks`). One `looks` before it laughs.
  // The last word: how `big` the ball gets (its radius, from and to), while it `rolls`; it `lifts` it, `wobbles` under it, and it `falls`.
  fight: {
    hits: 0.55, misses: 2, most: 6, quick: 4, last: 0.5, begins: 380, pace: [1, 0.92, 0.85, 0.78, 0.72, 0.68], leans: 0.16, winds: 240, swings: 300,
    clears: 1.5, behind: 11, least: 3, ducks: [190, 420], after: 200, short: 0.5, stares: 280, lies: 900, sticks: 4, looks: 150,
    big: [5, 9], rolls: 1000, lifts: 420, wobbles: 950, falls: 230,
  },

  // The snowball that a person takes, rolls bigger and throws (ball.js). `size`: its radius when it's made, `most` when it is rolled up as far as it goes, on
  // a window and on the floor, and never more than that share of the page's smaller side (`page`). One that is as large as it gets there takes nothing more.
  // Each unit of snow it takes adds `gains` to the square of its radius: that is 11 after some 130 columns 2.5 deep. In the hand it takes the snow it comes past
  // from up to `reach` units above that, and leaves `leaves` of a column. An edge holds it up until the hand is `gives` units further down, then it follows within
  // `eases` (ms). It `sits` so many units deep in the snow it lies on, never more than `rides` over the edge, and `follows` the ups and downs of that as it rolls (units a second).
  //
  // Thrown it is as fast as the hand was over the last `over` ms, at most `most` units a second; slower than `least` it is only let go, and within `clicks` units of where it was
  // taken only put down: it hits nobody. `tick`: so
  // short are the pieces of its way (ms), `spin` how much slower it turns in the air than it would rolling. Under a radius of `small` it bursts where it comes
  // down; a larger one keeps `keeps` of its speed, rolls on and loses `slows` units a second every second, till it lies there at `stops`. After a
  // fall of more than `breaks` units that one bursts, too. The snow of it is so much as in `holds` times the square of its radius, and it bursts into at most
  // `bursts` pieces. Not all of it comes back: where it bursts on snow it leaves as large a share of it there as a lump does (`lumps.leaves`), two fifths of what it took (`holds` * `lumps.leaves` * `gains`), and the rest flies
  // apart. In the air, on a snowman or on somebody it leaves none.
  //
  // Left lying it is gone after `lies.other`, from a radius of `lies.from` on after `lies.big`, sinking for `sinks`; one that somebody threw back to the person crumbles after `lies.back`; `rights`: how fast it turns until it lies
  // straight (radians a second). One that is held out for the person `twinkles` gold every so often.
  //
  // A companion throws it in an `arc`: `high` units above the higher end of its way and `higher` of the way across on top of that. Under the top of the screen it's
  // lower, but where there isn't room for `least` units it isn't thrown.
  //
  // Out of a hill into the hand (`scoop`) it is about `size` units large at once, of the snow from the middle of `wide` columns, or if that isn't enough of more; under `least` units there is none. From then on it can be larger by a unit
  // each `swells` ms. As it grows on an edge the hand is further down in it; off the edge it comes back to where it was held within about `sags` ms. In the hand it throws up a crumb (`sprays`) for so many `units` of snow it takes, at most so many (`most`)
  // in a frame, as fast as it goes itself, up to the `fastest` units a second.
  ball: {
    size: 4, most: { window: 16, floor: 20, page: 1 / 5 }, gains: 0.4, reach: 2, leaves: 0.5, gives: 5, eases: 45,
    throws: { over: 80, least: 40, most: 460, clicks: 3 }, gravity: 300, tick: 4, spin: 0.6,
    sits: 1, rides: 2, follows: 60, small: 6, keeps: 0.7, slows: 220, stops: 10, breaks: 30, holds: 2, bursts: 80,
    lies: { from: 8, big: 10 * SECOND, other: 5 * MINUTE, back: 12 * SECOND }, sinks: 1 * SECOND, rights: 9, twinkles: 900,
    arc: { high: 16, higher: 0.25, least: 8 },
    scoop: { size: 3, wide: [11, 17, 23], least: 2, swells: 45 }, sags: 110, sprays: { units: 9, most: 2, fastest: 60 },
  },

  // One's hand in the snow (press.js), lengths in points where nothing else is said. As many `hills` on the page can be pressed into, where at least `deep` units and `high` points are drawn, on `wide` points or more; snow that goes
  // down to that share (`valley`) of the lower top and up again is two hills. Their boxes end so many columns `inside` what is that high, on a `grid`, and are looked at again `every` so often: they stay when they cover that share of what new ones would (`enough`). They begin `above` the edge (from there on it is pulled at to make the window larger) and stay away `ends` from both its ends, `beside` from the sides and the
  // lower edge of every other window, and as far from its top as a `title` bar is high. A press is a drag once it `begins` to be so long; one that isn't makes a `puff` of so many specks. A ball that lies there gives way when it is
  // clicked `twice` within so long, and is `fresh` so long after it was set down: then it can be taken again although the pointer never left it.
  press: { hills: 4, deep: 3, high: 12, wide: 12, valley: 0.7, inside: 1, enough: 0.9, grid: 2, every: 1 * SECOND, above: 6, ends: 14, beside: 8, title: 44, begins: 3, puff: 6, twice: 2 * SECOND, fresh: 3 * SECOND },

  // A snowball of one's own (rub.js): the pointer goes to and fro through the snow, with no button down, in `strokes` of `wide` columns or more, all within `within` and between the edge and
  // `above` units over the snow that is drawn there; for `after` a press or a drag there is none. Once it has turned round and come back by `begins` columns it leaves a track: each time it takes
  // `track` units of a column, but leaves `leaves`, and a speck flies up about every `specks` columns. There has to be so much snow on average (`deep`) as it begins. A turn is one of `turns` columns or more.
  // Then the ball rolls together within `forms` over `along` units, `beside` units or more from where the pointer went. Where one lies already within `near` units, that grows by `grows` units of snow.
  // It is asked for as long as the pointer moved within the last `lasts`.
  rub: { strokes: 3, wide: 8, within: 2 * SECOND, above: 3, after: 1 * SECOND, begins: 4, track: 0.5, leaves: 0.5, specks: 3, deep: 0.7, turns: 2, forms: 500, along: 5, beside: 2, near: 40, grows: 30, lasts: 400 },

  // Who holds one out, and when (offers.js). The first in a snowfall comes once `columns` side by side have `deep` units and somebody can, looked for every `looksFor`, and like all of them only while the person hasn't worked for `free`; at
  // most so many go up into the snow for it (`climbs`). After that there is one for a pointer that `rests` beside somebody (within `near` pixels of its own) and hasn't for longer than `until`; the next one only when the pointer was `away`
  // units from there, or the person took that one. It is held out for `holds`, `clear` units or more beside the pointer. After one that nobody took there is no other for so long (`ignored`), longer each time until the person takes one; then also
  // for a pointer that is still there. "Throw it!" stands there for `says`.
  offers: { columns: 10, deep: 1.2, looksFor: 1 * SECOND, free: 3.5 * SECOND, rests: 1400, near: 26, climbs: 2, until: 5 * MINUTE, away: 40, holds: 8 * SECOND, clear: 3, ignored: [45 * SECOND, 2 * MINUTE, 5 * MINUTE], says: 3500 },

  // What becomes of one that nobody took (endings.js). It `looks` at the pointer, `sinks` with a sigh, has an `idea` and `sees` what for. It winds up in `winds`, leaning back by `leans` (radians), and stays like that for `stays`; the throw takes it
  // `follows` of that forward, in `swings`. For a snowman it `puts` the ball down and pats it in, so many `pats` of `pat` each. Thrown up it stays `clear` units away from the pointer, and is a surprise for so long (`surprised`). Else it `crumbles`.
  endings: { looks: 520, sinks: 420, idea: 260, sees: 420, winds: 380, leans: 0.24, stays: 160, swings: 420, follows: 0.7, puts: 340, pats: 3, pat: 230, clear: 3, surprised: 680, crumbles: 620 },

  // Throwing one back (throwback.js). Somebody on the page does it `again` after the last one at the earliest, and only when the person hasn't worked for `rests`: asked
  // as it begins, as it winds up and as it lets go. The ball goes to `beside` units beside where the pointer was `ago`. First it looks there for `looks`, a glint in
  // its eye. It winds up in `winds`, leaning back by `leans` (radians), and stays like that for `stays`; the throw takes it `follows` of that forward, in `throws`. Then it
  // watches the ball for up to `watches`.
  back: { again: 20 * SECOND, rests: 3.5 * SECOND, ago: 300, beside: 10, looks: 620, winds: 380, leans: 0.24, stays: 160, throws: 420, follows: 0.7, watches: 2 * SECOND },

  // Every second one of those doesn't go to the pointer, but at the glass (glass.js), lengths in units: it `flies` there, `up` over the straight line, turning by `spin` (radians), until it seems as large as `near`, and bursts with arms that reach `size` out from its
  // middle, so many `arms` and `specks`. It opens from that share (`opens`) within `bursts`, sticks there for `stays`, slides down in `falls` by up to `slides`, in streaks `streak` fine pixels wide, and has dropped off within `sooner` when the person goes on
  // working. One of its `places` beside its thrower ([out, up]) has to be free, `clear` away from the pointer; and what the pointer comes to within `wipes` comes off.
  glass: { flies: 620, up: 9, spin: 5, near: 8, size: 9, arms: 9, specks: 12, opens: 0.45, bursts: 110, stays: 2 * SECOND, falls: 2.4 * SECOND, slides: 15, streak: 4, sooner: 350, clear: 5, wipes: 3.5,
    places: [[34, 34], [44, 26], [26, 46], [54, 36], [20, 60], [64, 24], [42, 60]] },

  // Throwing one at the pointer (teasing.js): at most `most` times in a snowfall by all of them together, `again` after the last one at the earliest, times the page's pace. It begins with a pointer that moved
  // within the last `moved`, rests for `rests`, while nobody has worked for `free`. Whoever does it is between `near` units away from it, looks at it for `looks`, leaning over to it by `nods` (radians), winds up in `winds`, leaning back by `leans`
  // (radians), and stays like that for `stays`; the ball is on its way for `flies` (from, to). It bursts with its edge `beside` units beside the tip: into so many `specks` that fly off, and so many that slide
  // down there, gone after `bursts`. A pointer more than `strays` units from where it was aimed by then was missed. Else its thrower bounces with laughter, `laughs` times, rocking by `rocks`. Somebody who can is looked for every
  // `looksFor`.
  teases: { most: 3, again: 45 * SECOND, moved: 15 * SECOND, rests: 1400, free: 3.5 * SECOND, near: [26, 170], looks: 620, nods: 0.12, raises: 180, winds: 380, leans: 0.24, stays: 160, flies: [420, 900], beside: 1.5, specks: [7, 6],
    bursts: 600, strays: 8, laughs: 4, rocks: 0.07, looksFor: 400 },

  // Throwing one at each other (throws.js), one such thing at a time on a page: `again` after the last one was over (from, to), or anything else that companions did with a snowball, times the page's pace, each in a turn of its own within `turns`, and when the person hasn't worked for `free`
  // and `more` (from, to). Somebody who can is looked for every `looksFor`, and tries so many (`tries`) of those that are `near` units away (from, to) and weren't thrown at for the `same` time. Two in the same snow less than `fights` of
  // their pixels apart have a fight instead. The ball stays `clear` units away from the pointer, asked every `looksEvery` units of its way. Its `arc` is that `share` of the way high, between `up` (units, from, to), but over one further up it comes from
  // `over` units more; it falls with `pull` units per second squared, and is on its way for `flies` (from, to), turning by `spin` (radians). For one that walks it is aimed ahead, by how fast that went for the last `watches`; where there is no
  // way through it is thrown `higher` (times its arc).
  // It looks for `looks`, brings the ball up in `raises`, winds up in `winds`, leaning back by `leans` (radians), and stays like that for `stays`. Every so often (`middle`) the ball is a middle one, so much `larger` than has to be for that, if it isn't larger than that share of its thrower
  // (`lifts`); it `rolls` it and gets it up in `lift`. Having hit, it bounces with laughter, `laughs` times, rocking by `rocks`, and `waits` to be looked at. The one it hit throws one `back` so often, if it can within `answers`, and the other one `stands` there for that long at most to see it come; at most `most` are thrown
  // in all.
  throws: {
    again: [30 * SECOND, 60 * SECOND], turns: 3 * SECOND, free: 4 * SECOND, more: [1 * SECOND, 5 * SECOND], looksFor: 1 * SECOND, tries: 5, near: [20, 170], same: 60 * SECOND, fights: 110, clear: 20, looksEvery: 4,
    arc: { share: 0.3, up: [6, 40], over: 4, pull: 300 }, higher: [1, 1.5, 2.2, 0.6], flies: [380, 1300], spin: 6, watches: 200,
    looks: 480, raises: 180, winds: 340, leans: 0.22, stays: 120, middle: 0.2, larger: 1.06, lifts: 0.9, rolls: 900, lift: 360, laughs: 3, rocks: 0.07, waits: 5 * SECOND, answers: 6 * SECOND, stands: 12 * SECOND, back: 0.5, most: 3,
  },

  // A snowman (snowman.js), lengths in its own pixels: those are as large as the smaller builder's. At most `most` of the companions' stand on a page, one on a heap; only beside a big one there can be a tiny one, too. It wobbles by `tilt`
  // (radians) for `wobbles` when its window is moved or a small ball bursts on it, and its hat jumps by `hop` then. In a fall `apart` ms go by from one of its balls
  // to the next one above it. It melts within `melts` from when the snow under it begins to. Its hat falls so much slower than the snow (`light`), sinks no faster than
  // `sails` pixels a second, swaying by `sways` to either side, and lies there for `lies`. Hit by a middle ball its head flies off with `flies` ([along, up], pixels
  // a second); by a large one it bursts apart with `bursts`, the upper balls more than the lower ones.
  // Once in a snowfall it `winks`, when it has stood for `stood` and nobody is within `alone` units. One of its builders within `near` units is dismayed for `dismay`.
  // Its face turns to what it looks at (gaze.js) in whole pixels: to a side, up or down when that is turned by more than so much of all it can (`beside`, `above`, `below`). Built, it `looks` at its builder for so long, and a big one at the tiny one that has just been built beside it.
  snowman: {
    most: 3, tilt: 0.13, wobbles: 900, hop: 4, apart: 70, melts: 20 * MINUTE, light: 0.45, sails: 26, sways: 5, lies: 1200, flies: [70, 85], bursts: [46, 70],
    winks: 200, stood: 1 * MINUTE, alone: 40, near: 60, dismay: 700, looks: 1800, gaze: { beside: 0.5, above: 0.6, below: 0.62 },
  },

  // One of the person's own snowballs (stacks.js, stacklook.js), lengths in units where nothing else is said. `most` of them on the page, a single ball counts, of so many balls (`high`), all together no higher than that
  // share of the page (`page`); each `sits` so deep in the one below, as a share of how large the smaller one is. A ball `holds` when its middle is at most that share of the lower radius beside that one's, and it is slower than
  // `slow` (units a second) along; further out it slides off: moved `out` of what it touches so fast, pushed `off` to one side (units a second every second), with a little `bounce`, and on the ground it rolls `along`. They
  // touch when they are nearer than that share of both radii (`touches`). Touched for `lasts` ms in all (it is free after so many without), or by less than a unit from where it was within `stands` ms, it is stuck: it goes onto one that has room, or bursts.
  // Where a window in front leaves too little room for it, it rolls to where there is some within so many units (`aside`).
  // In the hand it is drawn to its place (`pulls`) when that is within so much of the lower radius and its own to the side (`wide`), and of both together up or down (`high`): by `most` of the way at the most, within about `eases` ms. It
  // comes to the middle within `settles`; so much of what it came down beside that stays (`rests`), up to that share of the lower radius.
  // Where one comes down fastest (`fast`, units a second) both give by `press` of how high they are, the one below by that part (`under`) of it, up and down again `every` so often, `stills` ms until it is a third, for `lasts`; `pressed`
  // is when a finger is on it, `freed` when the one above is taken off, and what the ball in the hand presses down comes `up` again within about so many ms.
  // It `wakes` `after` the last ball came: when each thing of it comes, one eye, the other, the carrot, three buttons, two arms, each with a `pop` so long; `lasts`: all of it. It `blinks` every so often.
  // Its `face`: how large an `eye` is, how `thick` its carrot is and how `long` that is, as shares of the head's radius; how far `apart` and `up` the eyes are and the `nose` down, how far it `turns` at the most to the side and up or
  // down, and how far `aside` the carrot points as it looks ahead (radians). So much of a head's `lumps` still shows.
  // Its arms: how `long` and `thick`, as shares of the radius of the ball that has them; how far each points `up` (radians) and how high up they are (`at`), how much they droop (`droops`) with each stage of melting; `twigs`: [where, turned by, how long].
  // Melting, stage by stage: how large its balls still are, how much flatter, how much deeper they sit. From `bare` on it has no arms and nothing can be set on it.
  stack: {
    most: 3, high: 3, page: 1 / 3, sits: 0.16, holds: 0.6, slow: 90, touches: 0.96, slides: { out: 90, off: 70, bounce: 0.12, along: 38, lasts: 900, stands: 240, free: 150, aside: 24 },
    pulls: { wide: [0.9, 0.35], high: 0.55, most: 0.8, eases: 45 }, settles: 150, rests: [0.3, 0.1],
    gives: { press: 0.3, fast: 70, under: 0.55, every: 280, stills: 110, lasts: 450, pressed: 0.08, freed: -0.1, up: 40 },
    wakes: { after: 500, pop: 170, face: [0, 140, 310], buttons: [470, 560, 650], arms: [780, 910], lasts: 1100 }, blinks: [2.5 * SECOND, 7 * SECOND],
    face: { eye: 0.13, apart: 0.42, up: 0.2, nose: 0.16, turns: [0.62, 0.5], aside: 0.5, long: 0.95, thick: 0.19, lumps: 0.4 },
    buttons: { size: 0.09 }, arms: { long: 0.92, thick: 0.1, up: [0.5, 0.8], at: 0.2, droops: 0.16, twigs: [[0.5, 0.75, 0.32], [0.74, -0.6, 0.26]] },
    // What a companion gives it (gift.js), as shares of its head's radius: a hat `at` that height of the head, a top hat with a `brim`, a `strip` and a crown so `high` (`wide`, `crown`: half of how wide those are) or a woolen one with a `cuff`,
    // a `dome` and a `ball` (`warm`); and a scarf, `half` as wide, that `sags` in the middle, with one end so `long`. One comes with it so long `after` it woke, from no further than `near` units, never when the pointer is within
    // `keeps` of the two, nor before the person has done nothing for `free`; it steps `back` so many of its own pixels to look at it. (`high`: how near above or below the edge another one is in its way.)
    hats: { at: 0.62, brim: 0.14, wide: 0.98, high: 0.72, crown: 0.62, strip: 0.17, cuff: 0.26, warm: 0.84, dome: 0.62, ball: 0.24 }, scarf: { half: 0.74, thick: 0.3, up: 0.06, sags: 0.12, end: 0.36, long: 0.72 },
    gift: { after: [5 * SECOND, 20 * SECOND], near: 160, keeps: 30, free: 3.5 * SECOND, back: 5, high: 20, hops: 2 },
    melts: [[1, 0, 0], [0.96, 0.03, 0], [0.91, 0.06, 0.02], [0.85, 0.1, 0.04], [0.77, 0.14, 0.06], [0.67, 0.2, 0.1], [0.55, 0.28, 0.16], [0.4, 0.36, 0.2]], bare: 6,
  },

  // Where a snowman's face looks (gaze.js): at the pointer `within` so many points of its head, while that has moved within `forgets`; else at whoever is `about` within so many units; `keeps`: so much further once it does. The nearer that is (`close`, as a
  // share of the head's radius), the less it has to turn. Its eyes set off and follow within about so many ms (`starts`, `eyes`), its carrot them (`nose`); it `rests` when it is off by no more than that. Frames are asked for when the pointer moved within `lasts`.
  gaze: { within: 250, about: 60, keeps: 1.15, close: 0.9, forgets: 20 * SECOND, lasts: 500, starts: 45, eyes: 70, nose: 150, rests: 0.03 },

  // Building one (building.js). From `first` after it began to snow on, in each snowfall up to `late` later, once in it on the whole page; by two of them at the earliest `again` after the last time, times
  // the page's pace. No column gives more than `takes` units.
  // There are three `sizes` of them: a big one of three balls, a small one of two and a tiny one of two little ones. Each comes so `often` where there is room for all of them (as a share of all), and never one after another of its
  // kind. It stands `clear` units or more from the end of the edge, with `high` of its pixels free above that. The first ball is rolled over `way` units, about as many as somebody `likes`, the others of the same builder over
  // `short` ones (that is for the head, a larger one goes further), through snow that is `deep` units deep on average (little balls need little of it), and in the end they stand `back` of the snowman's pixels from its middle.
  // Every second big one gets a tiny one `beside` it, `gap` of its pixels from it, when it has `stood` there whole for so long (at least and at most): on an edge of `edge` units or more, that share of which stays `free` then.
  // So does one of the person's `own` (parents.js), but only that `share` of them, when it has been awake for so long (`after`, at least and at most) and the person's hand off everything for `hand`. Nothing else begins by itself within `again` of that.
  // How long each of their movements takes (ms), lengths in their own pixels, turns in radians. They `greet`. One `scoops` snow together, bent down by `bends`, so many times. It pushes its
  // ball for `pushes` (the shortest way, the longest), fast at first and ever slower (`slows`: 1 would be evenly), leaning into it more and more (`leans`, from and to), a step every `steps`;
  // with a last `heave` it is there. It pats it so many times (`pats`), each in `pat`. Lifting: it `crouches`, has it up in `lifts`, a little too far back, and `wobbles` under it,
  // the ball swaying by `sways`; it carries it `carries` pixels a second; up it goes in `hops`, over onto the others in `hands`, and it lands in `lands`. A head that came down
  // `off` columns from its place is looked at for `oh`, and pushed there. A thing is dug out in so many `digs`, comes up in `comes`, is held up for `shows` and is put on in
  // `puts`, with a jump of at most `jumps`; a coal is poked in in `pokes`. They step back in `backs`, look at it for `looks`, and blink (`blinks`).
  // One whose head is more than `bows` of its pixels higher than where the ball goes doesn't hop: it bows and `lets` it roll down there.
  // One alone goes `tails` pixels further for each that its tail is longer than the other side of it, to have that behind it.
  // One that pushes itself along goes `shoves` of its pixels at a time, in `shove`.
  // A big one is built alone only by somebody whose head comes up so high that a hop of `reaches` of its pixels is enough for the last ball. That one gets up in two goes: it is half up (`tries`), the arms `shake`, it `slips` down again
  // and is just caught, a `breath`, and with the next heave it is up there, swaying by `reels`.
  // A tiny one is made with a light hand: in so much of the time (`light`). Its head is taken up in the hands and set `down` on it, they `bow` down to it to dress it, and one alone strokes it so many times (`strokes`), each in `stroke`.
  building: {
    first: 80 * SECOND, late: 100 * SECOND, again: 3 * MINUTE, takes: 1.5,
    sizes: {
      big: { often: 0.45, high: 31, clear: 12, way: [14, 26], likes: 18, short: 8, deep: 1.5, back: 13 },
      small: { often: 0.25, high: 28, clear: 12, way: [14, 26], likes: 18, short: 8, deep: 1.5, back: 13 },
      tiny: { often: 0.3, high: 16, clear: 7, way: [6, 11], likes: 8, short: 5, deep: 1, back: 8 },
    },
    beside: { gap: 2, stood: [2 * MINUTE, 3 * MINUTE], edge: 150, free: 0.5, own: { share: 2 / 3, after: [40 * SECOND, 90 * SECOND], hand: 3.5 * SECOND } },
    greets: 320, scoops: 2, bends: 0.2, pushes: [1200, 1800], slows: 1.8, leans: [0.07, 0.2], steps: 95, heave: 250, pats: 2, pat: 190,
    crouches: 140, lifts: 380, wobbles: 600, sways: 2, carries: 38, hops: 200, hands: 180, lands: 160, off: 2, oh: 280,
    digs: 2, comes: 220, shows: 90, puts: 320, jumps: 15, pokes: 170, backs: 400, looks: 420, blinks: 110, shoves: 7, shove: 460, bows: 5, lets: 340, tails: 12,
    reaches: 8, tries: 300, shake: 320, slips: 170, breath: 300, reels: 4, light: 0.65, down: 380, bow: 160, strokes: 2, stroke: 260,
  },

  // One of them keeps a snowman company for a moment (company.js): one at a time on a page, the next so long after the last one began (`every`, from and to, times the page's Activity), when somebody can come then; whoever it is sets out within `waits`, or
  // nobody does. Of the person's own one is as good as sure of its turn, one of theirs so many times less likely (`own`), and one that has stood there for `long` only `later` as likely; what is left of a turn passes. They come along the edge from within `near` units, with nobody in the way who is no further than
  // `high` units above or below it. While the person works, or hasn't been still for `free` yet, nobody does so within `keeps` units of the pointer, and never does one begin within `clear` of it. Whoever is in the way of their hand goes `aside`, so many units from it.
  // How often each moment comes, with lengths in body pixels (`gap` between them, `back` for the step away) and turns in radians. Each first looks for `sees` milliseconds.
  // One greets it with so many `waves`, each a `wave` long, or `nods`, bowing by `bows`; after a moment the snowman `answers`, its hat up by `hop`, and it `stays` before it goes on, and `looks` back. One that hugs it leans on it by up to `leans`,
  // comes that close within `comes`, `holds` it, pressing it once more (`gives`), with a heart of that `size` that `rises`, and `lets` go; it `backs` away with a ball's worth of `snow` on it, `looks` down at that and `shakes` it off. One that sits there `settles`, sees what the snowman sees for a few `views`,
  // each so long, `far` units away, so much `after` that one, and `smiles`. A dance has so many `beats`; it takes `steps` to the side, turned by up to `leans`.
  company: {
    every: [45 * SECOND, 120 * SECOND], waits: 4 * SECOND, own: 3, long: 5 * MINUTE, later: 0.5, near: 130, high: 20, back: 7, keeps: 30, free: 3.5 * SECOND, clear: 6, aside: 12, sees: 380,
    greets: { often: 3, gap: 4, waves: 3, wave: 330, nods: 2, nod: 460, bows: 0.2, answers: 650, hop: 2.4, stays: 420, looks: 700 },
    hugs: { often: 3, back: 6, leans: 0.15, comes: 480, holds: 1900, gives: 0.22, size: 2, rises: 6, lets: 380, snow: 5, backs: 460, looks: 520, shakes: 560, stays: 500 },
    sits: { often: 2, gap: 1, settles: 520, views: [2.6 * SECOND, 4 * SECOND], far: 60, after: 420, smiles: 650, backs: 460 },
    dances: { often: 2, gap: 6, beats: 16, hop: 1.6, steps: 3, leans: 0.14, stays: 500 },
  },

  // Snow on a companion that keeps still while it snows (caps.js). `rows`: after how long there the first row of it comes, the second and, asleep, the third; each
  // takes `comes` until it lies on every column that gets one: where the drawing is `thick` squares thick or more and, two rows further down, `broad` squares broad or
  // more, and where `wide` columns or more side by side go up or down by at most `steps` from one to the next. What is less solid than `clear` (of 255) holds none, nor does what embers or
  // smoke rise from by `hot` or more ("aura" in a design), nor somebody who is turned by more than `slopes` (radians). It stays through what it does in its place: up to
  // `nudge` page pixels aside, `turns` radians, a hop of `hops` of its own pixels, and a column that goes up or down by `gives`. When more than the share `slips` of
  // it loses its hold at once, all of it falls off. What it lies on is looked at every `looks`, also when its squares are the same. After the snowfall it stays for `lies`, then melts within `melts`.
  caps: {
    rows: [15 * SECOND, 90 * SECOND, 4 * MINUTE], comes: 18 * SECOND, thick: 2, broad: 4, wide: 3, steps: 1, clear: 200, hot: 5, slopes: 0.35,
    nudge: 1, turns: 0.12, hops: 2, gives: 2, slips: 1 / 3, looks: 250, lies: 2 * MINUTE, melts: 40 * SECOND,
  },

  // Lying snow: its top, the uppermost row of that, what is under the top, the drift in front of whoever stands there, what is in the shade, a print, a glint. Flakes: what
  // shows them on a light wallpaper, one far away, the middle of one that somebody holds. The rim of one thrown to burst beside the pointer (teasing.js). The person's ball: how it is lit (`ball`: its rim in the light
  // and in the shade, and where it turns away from the light, more and more), and the lumps on it that turn (`marks`, from the edge to the middle: that one is as on a snowman's ball).
  // The snowman (`man`): coal, twigs, the carrot in the light and in the shade, the ribbon of its top hat, a bucket's tin, the flower in its pot, a bobble's wool, and its `snow`: in the light (white, as the
  // hills it is made of), its outermost squares toward the light (just enough to end on a white page), in the shade, a lump on a ball that is rolled, and what a ball left on it.
  colors: { top: '#FFFFFF', edge: '#E0EAF9', body: '#E5EDFB', front: '#CFDEF5', shade: '#CBDAF0', glint: '#FFF3D0', under: '#8FA8CF', far: '#B4C7E6', cross: '#BFD3EC', rim: '#7F9BCB',
    ball: { rim: ['#C9D8F0', '#A3BBE1'], turns: ['#EDF3FC', '#DAE5F7', '#C6D6F0'], marks: ['#F6F9FE', '#EFF4FC', '#E9F0FB'],
      // In an opening of it: the snow behind who is in there, and the shades of its edge, [units to the right, units down, color], one over the other.
      inside: { snow: '#B9CBEA', shades: [[0.35, 1.1, 'rgba(60,90,150,.28)'], [0.25, 0.5, 'rgba(60,90,150,.3)'], [-0.5, 0, 'rgba(110,140,200,.35)'], [0, -0.5, 'rgba(110,140,200,.35)']] } },
    man: { coal: '#33363F', twig: '#7A5434', carrot: ['#F28C28', '#D9701A'], band: '#FFD04A', tin: '#8A93A6', petal: '#FF8FB8', leaf: '#4E9A51', wool: '#F4F7FC',
      snow: { body: '#FFFFFF', rim: '#DCE7F8', shade: '#B4C9EC', lump: '#E9F0FB', fresh: '#D3E1F6' } } },
};

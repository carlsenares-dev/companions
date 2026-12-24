// Snow: every number and color of it, for the files beside this one (showers.js: when it falls, field.js: how it lies, heaps.js,
// flakes.js and clumps.js: how it looks, hits.js, ride.js and bury.js: what it does to somebody, ball.js, rub.js, offers.js and throwback.js: the
// snowball for the person, index.js: what makes one weather of them).
// Another kind of weather is another file like this. Lengths are in units (a unit is one art pixel at the person's size, a
// column is one unit wide), times in ms, unless something else is said.
const SECOND = 1000, MINUTE = 60 * SECOND;

export const SNOW_WEATHER = {
  id: 'snow',

  // Time is cut into slots; a share of them has a shower, which begins within `latest` and is over before its slot is.
  showers: {
    slot: 20 * MINUTE, latest: 10 * MINUTE, shortest: 4 * MINUTE, longest: 7 * MINUTE,
    share: { rarely: 1 / 18, sometimes: 1 / 6, often: 1 / 3 },   // (about every 6, 2 and 1 hours: the card in App settings says so)
    asked: 5 * MINUTE,                                           // one somebody asked for
    wind: 0.2,                                                   // at most so far sideways per unit fallen, either way
    // So many of them are big snowfalls, which build up within `builds` and calm down in as long. Their gusts come one every so often, each with a share of what there
    // can be (`strong`): at most so far sideways, with the shower's own wind.
    heavy: 1 / 6, builds: 40 * SECOND, gusts: { every: 8 * SECOND, strong: [0.55, 1], most: 0.45 },
  },

  // How high it lies: at most, on a window and on the floor. A window's top with less free height above it than that and
  // `air` gets none, nor does a narrow one. On the floor in front of a window that reaches down to it (within `near`, from more
  // than `under` above it) only `under` units are drawn: that window's text stays readable.
  heights: { window: 6, floor: 7, air: 2, narrow: 12, under: 3, near: 1 },

  // The drifts it grows into, the most that each column can hold, as a share of the greatest height: `least` everywhere, on that `long` drifts and `short` mounds, one to so many columns
  // (`apart`), but some of them are `gone`, each from so wide to so wide to either side of its middle (`half`) and from so tall to so tall. At both ends it is round (`ends`: how high one
  // column in). On the floor there is `bare` ground between drifts: one of them to so many columns, from so wide to so wide to either side of its middle, and at least so much ground `between` two; they are higher (`least`).
  // One that the page's end leaves less than a `crumb` of isn't there.
  drifts: {
    least: 0.18, long: { apart: 31, half: [12, 58], tall: [0.12, 0.7], gone: 0.3 }, short: { apart: 13, half: [5, 14], tall: [0.05, 0.36], gone: 0.4 }, ends: 1.45,
    bare: { apart: 112, half: [32, 49], between: 14, crumb: 20, least: 0.65 },
  },

  // What comes down while it snows: so many `lots` a second for each column of the page, each of so many `units` (over one column), and in a big snowfall up to so many `more` of them. It rolls down where the
  // snow beside it is lower by more than `rolls`. On a bare edge only the share `stays` of it does, in some places (about `patchy` columns wide) hardly any and in others twice that, the more the more lies there already, from `holds` on all of it. Where less than `specks` lies it's
  // a speck, one to three columns wide, from `holds` on a mound over `mound` columns. The `fastest` flakes come down by so many units a second: earlier than one of those none comes down.
  // A `typical` one (each counted by the snow it brings) says how long ago what comes down now was at the top.
  // At the bottom of the screen (`ground`) about the share `stays` of it does also where none lies yet, and what comes down between two drifts is `blown` up to so many columns into the nearest one.
  landing: { lots: 0.08, units: 0.8, more: 0.8, rolls: 0.35, stays: 0.13, patchy: 7, holds: 1, specks: 0.4, mound: 5, fastest: 26, typical: 17, ground: { stays: 0.75, blown: 14 } },

  // How long it lies after it last snowed there, and how long the highest heap then takes to melt. A gap in time (the
  // computer slept) is gone through shower by shower as far back as `replay`, and before that only melted.
  melting: { lies: 45 * MINUTE, melts: 10 * MINUTE, replay: 60 * MINUTE },

  // Steps of the clock: the lying snow is brought up to now so often while it falls, and so often when it doesn't. A frame that comes later than
  // `gap` is one after a gap (the computer slept), and in one frame nothing falls further than in `longest`.
  steps: { falling: 250, lying: 5 * SECOND, gap: 2 * SECOND, longest: 250 },

  // Switched off, the flakes are gone after `flakes` and the lying snow after `heaps`.
  clearing: { flakes: 1 * SECOND, heaps: 10 * SECOND },

  // A window that moves more than `nudge` page pixels shakes off `shaken` of its snow, once until it has stood still for `still`; of what
  // is left, a column under `least` units is gone. The snow of a closed one hangs in the air for `hangs` before it falls. Of windows
  // that are away (another Space, minimized) at most `away` keep their snow.
  windows: { nudge: 1, shaken: 0.7, still: 500, least: 0.5, hangs: 250, away: 40 },

  // What falls off a window: at most `most` lumps per heap, each from `wide` columns or more, with `gravity` in units per second squared. One
  // leaves `leaves` of its snow where it lands, spread over the columns around it like this.
  lumps: { most: 24, wide: 3, gravity: 300, leaves: 0.5, spread: [0.04, 0.07, 0.11, 0.16, 0.24, 0.16, 0.11, 0.07, 0.04] },

  // Where feet come down the snow is pressed down by `deep` units, but by no more than `most` of its height. Each time somebody treads there again it
  // is packed by `again` units more, until it is down by a share of its height that is between the first two of `packs` and another one every so many
  // units (the third): a path that is used a lot is uneven. At least `keeps` units always stay, so a window that is walked on all day keeps its snow.
  // Only new flakes fill a print. Somebody with feet leaves one every `stride` pixels of its own, about where they come down as
  // it walks, but with `apart` units or more between two (and as much as one is wide), each `wide` units or more, so that a small one's are prints,
  // too. Whoever slides along on its body leaves a groove; one that rolls stands on `ball` of its width. In one step nobody walks further than
  // `leap` of its own pixels (further, it was put there).
  prints: { deep: 1, most: 0.35, again: 0.02, packs: [0.2, 0.45, 3], keeps: 1, stride: 7, apart: 3, wide: 2, ball: 0.3, leap: 40 },

  // A ball that hits somebody (hits.js). From `middle` on, its radius in pixels of the one it hits, it's a middle one: that bowls it over, a small one
  // makes it flinch. For `again` after a hit every other one flies through it. With its `many`th hit `within` that time it ducks for `ducks` afterwards.
  // A sleeper wakes from a small one with this chance (`wakes`). Within `edge` units of the end of a window it falls off there. A ball that comes from
  // above, with less than `aslant` of its speed sideways, knocks it over to the side it didn't hit.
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

  // Inside a large ball (ride.js). It's drawn in within `draws`; its eyes are wide for `wide`, then they go round, too. With somebody in it the ball is heavier and
  // loses only `slows` units a second every second. It takes them along for `lasts` at most. When it has come to its end it trembles for `trembles`, by `shakes` units to
  // either side, and bursts. A head that comes round to the underside lifts it by as much as it needs, and it comes down on it with `specks` of snow; where the
  // ground is gone from under a head the ball sinks back by at most `falls` units a second. Out of it, it's upright again within `rights`.
  riding: { draws: 100, wide: 450, slows: 90, lasts: 6 * SECOND, trembles: 300, shakes: 0.75, specks: 5, falls: 90, rights: 180 },

  // Ducking it's down behind the edge it stands on, in `down`, so far that its eyes are just above that and the snow there, but at least by `least` of its
  // height. Every `peeks` it comes up a little (`peek` of the way) and looks around. A ball that flies over makes it hide altogether for `hides`.
  ducking: { down: 160, least: 0.35, most: 0.85, peeks: 4200, peek: 0.45, hides: 700 },

  // Snow off a window that comes down on somebody (bury.js): `units` of it on one body `within` that time bury it. The heap is there in `heaps`, up to its
  // eyes and `wider` units wider than it is at either side. It waits for `waits`, digs for `digs` and gets out with a jump of `hop` of its pixels, while the
  // heap falls apart in `falls`. What doesn't bury anybody bursts on it into `bursts` flakes.
  buried: { units: 10, within: 500, heaps: 240, wider: 4, waits: 1500, digs: 420, hop: 6, falls: 520, bursts: 5 },

  // How a heap is drawn: up to `dusts` units it's more and more a soft cover and less a dusting of specks, which are about `grain` half columns wide. The cover is evened out over `even` more columns on either
  // side, with `lumps` of its own (each: about how many half columns across, and how many units high from the lowest to the highest), and at most `more` units above what really lies there. The `light` falls on
  // `least` half units of it and up to so many more, unevenly, in waves about so many half columns `long`, and `slope` more or less on its left and right sides. Where more than `from` units lie it hangs over
  // the edge by up to a unit (`over`: the deeper the more, and unevenly, in waves so `long`). A heap that was touched is
  // drawn again after `pause` at the earliest, however many walk on it.
  mounds: { even: 1, dusts: 1, grain: 1.7, lumps: [[31, 1.8], [11, 1.2], [5, 0.8]], more: 0.75, light: { least: 1, uneven: 2.6, long: 11, slope: 1 }, over: { from: 1.7, deep: 0.4, uneven: 1.6, long: 17 }, pause: 250 },

  // Every `every` one grain of a heap may catch the light, with this `chance`.
  glints: { every: 4 * SECOND, chance: 0.35 },

  // What a lump that falls looks like: a chunk, a `bigger` one from so many units of snow on, let go within `lets`, and around it `crumbs` (how
  // many units across), which fall `lighter` than it does and drift `aside` (units a second, at most, either way). Where it comes down `splash`
  // specks jump up, for `splashes`: `up` and `out` units a second, half as heavy. `shadow`: how strong the color `under` is behind it all.
  chunks: { bigger: [10, 20], lets: 160, crumbs: [2, 1, 1, 0.5, 0.5], lighter: [0.4, 0.9], aside: 6, splash: 5, splashes: 380, up: [18, 44], out: 9, shadow: 0.45 },

  // The flakes: one to so many square units of the page (`per`), at most `most`. `sizes`, from the back to the front: how many of them are like that (`share`), whether
  // they fall `far` away, behind the windows, their `look` (flakes.js), their `speed` in units a second, times a pace of each one's own, how much they flutter aside
  // (`sway`, units a second, each in a rhythm of its own around `swing`), and of how many lots of snow one tells as it comes down, next to the others (`leaves`; at most `tells` times that,
  // where there are so few flakes that they can't tell of all).
  // They come thicker and thinner: where and when it is thinnest only the share `thin` of them, and of the snow. Such a place is about `cloud` units wide and lasts for about `lasts`.
  // `onto`: 0, the near ones fall everywhere; 1, only where they come down on snow; between that, some of them.
  // One that has come down lies there for a moment, longer on a bare edge than on snow (`rests`, from and to), before it is one with the rest.
  // In front of a window that has no room for snow on top only `veil` of the near ones fall on. They come in within `comes`; when the shower is over they fall on for
  // `after`, then fade within `fades`. The wind blows them aside by so much of itself (`blown`). How strong the far ones are (`faint`).
  flakes: {
    per: 50, most: 1600,
    sizes: [
      { share: 0.135, far: true, look: 'dust', speed: 6, sway: 0.5, leaves: 0 },
      { share: 0.27, far: true, look: 'grain', speed: 9, sway: 0.8, leaves: 0 },
      { share: 0.175, look: 'grain', speed: 11, sway: 1.4, leaves: 0.4 },
      { share: 0.26, look: 'dot', speed: 14, sway: 1.1, leaves: 1 },
      { share: 0.04, look: 'cross', speed: 17, sway: 1.2, leaves: 1.6 },
      { share: 0.12, look: 'tuft', speed: 21, sway: 0.9, leaves: 3 },
    ],
    pace: [0.8, 1.25], swing: 5600, cloud: 260, lasts: 50 * SECOND, thin: 0.2, onto: 0, tells: 2, rests: { bare: [0.5 * SECOND, 2 * SECOND], snow: [0.15 * SECOND, 0.6 * SECOND] }, veil: 0.07,
    comes: 1 * SECOND, after: 15 * SECOND, fades: 2 * SECOND, faint: 0.8, blown: 1,
  },
  // What is different where the computer is set to less motion. Whoever switches the snow on there wants to see it snow, too: far fewer flakes,
  // which fall straight down, however the wind blows (`blown`). As it begins some lies there at once, as after `ahead`. So much comes down at the bottom of the screen, too, within `soon`, when
  // snow may lie there from now on and it's snowing.
  calmer: { per: 1200, still: true, blown: 0 },
  ahead: 40 * SECOND, soon: 2 * SECOND,
  // What a big snowfall adds (heavier.js), a second set: what is different about its flakes, everywhere and with less motion, and within how long they
  // are gone where they take too much time (`gives`). More of them are large ones. Few fall in front of a window that somebody reads (`veil`).
  heavier: {
    per: 80, most: 1150,
    sizes: [
      { share: 0.25, far: true, look: 'grain', speed: 9, sway: 0.8, leaves: 0 },
      { share: 0.1, look: 'grain', speed: 11, sway: 1.4, leaves: 0.4 },
      { share: 0.3, look: 'dot', speed: 14, sway: 1.1, leaves: 1 },
      { share: 0.1, look: 'cross', speed: 17, sway: 1.2, leaves: 1.6 },
      { share: 0.25, look: 'tuft', speed: 21, sway: 0.9, leaves: 3 },
    ],
    pace: [1.05, 1.65], veil: 0.02, gives: 1 * SECOND,
  },
  heavierCalm: { per: 2400, pace: [0.8, 1.25] },
  // The small snowfall above one companion (above.js), for a Show me: as wide as so many of its `bodies`, but `least` units. So `many` flakes, the second with less motion, bring so many
  // units a second for each column (`brings`). When it is over they are gone within `fades`.
  above: {
    bodies: 2, least: 24, many: [54, 14], brings: 0.2, thin: 1, veil: 1, fades: 1 * SECOND,
    sizes: [{ share: 0.3, look: 'grain', speed: 13, sway: 1.4, leaves: 0 }, { share: 0.45, look: 'dot', speed: 16, sway: 1.1, leaves: 0 }, { share: 0.25, look: 'tuft', speed: 21, sway: 0.9, leaves: 0 }],
  },

  // No flakes (the snow comes down all the same, by lots) when nobody has touched the computer for `idle`, with more than `companions` on the page, or when
  // its frames take longer than `slow` on average over `over` (then until the shower ends). A big snowfall goes on as an ordinary shower first.
  without: { idle: 10 * MINUTE, companions: 20, slow: 12, over: 2 * SECOND },

  // A shower wakes one that naps, if somebody was there within `there`. Each companion notices the snow once, from a moment of its own within
  // `within` after the first flake that can be seen, until `until` after it.
  noticing: { there: 5 * MINUTE, within: 20 * SECOND, until: 60 * SECOND },

  // What companions do in the snow they stand in (at least `deep` units): so likely next, of about 100 for all the rest, while it falls and while
  // it lies, until `after` the last of it fell. Each lets it be for a while of `again` after it did. A snowball fight begins once it has snowed for
  // `first`, at most `fights` times in one snowfall. For a Show me the weather may take until `comes` to be there. Where it has only just begun to snow: it looks up after the first of `settles`, and waits
  // for the snow until the second at most, in a place where at least `room` units can lie.
  playing: { deep: 1, room: 2, falling: 36, lying: 12, after: 10 * MINUTE, again: [2 * MINUTE, 4 * MINUTE], first: 1 * MINUTE, fights: 4, comes: 0.5 * SECOND, settles: [0.5 * SECOND, 14 * SECOND] },

  // Going up into the snow (goingup.js): one alone, as likely as it would play in it, or two for a fight or a snowman, `eager` times as likely for the first of a snowfall. One such
  // way at a time on the page, the next one `after` the last was over, times the page's pace, but at most `slowest` times that. They look at places `every` so many units along an edge and
  // try the nearest few (`tries`), and ask so many friends (`asks`). Two stand `apart`: at least, best and at most so many of their pixels; for a snowman `ends` units or more from
  // the end of the edge. Nobody goes to where the pointer is within `keeps` units of them, `tall` as they are, or `beside` for the one that brings it a snowball: best `from` so far away.
  up: { after: 8 * SECOND, slowest: 4, eager: 3, every: 6, tries: 8, asks: 3, apart: [34, 56, 90], ends: 50, keeps: 30, tall: 22, beside: 16, from: 36 },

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
  // `eases` (ms). It `sits` so many units deep in the snow it lies on, and `follows` the ups and downs of that as it rolls (units a second).
  //
  // Thrown it is as fast as the hand was over the last `over` ms, at most `most` units a second; slower than `least` it is only let go, and within `clicks` units of where it was
  // taken only put down: it hits nobody. `tick`: so
  // short are the pieces of its way (ms), `spin` how much slower it turns in the air than it would rolling. Under a radius of `small` it bursts where it comes
  // down; a larger one keeps `keeps` of its speed, rolls on and loses `slows` units a second every second, till it lies there at `stops`. After a
  // fall of more than `breaks` units that one bursts, too. The snow of it is so much as in `holds` times the square of its radius, and it bursts into at most
  // `bursts` pieces.
  //
  // Left lying it is gone after `lies.other`, from a radius of `lies.from` on after `lies.big`, sinking for `sinks`; `rights`: how fast it turns until it lies
  // straight (radians a second). `forms`: how long one takes that rolls together by itself, over `along` units. One that is held out for the person
  // `twinkles` gold every so often.
  //
  // A companion throws it in an `arc`: `high` units above the higher end of its way and `higher` of the way across on top of that. Under the top of the screen it's
  // lower, but where there isn't room for `least` units it isn't thrown.
  ball: {
    size: 4, most: { window: 16, floor: 20, page: 1 / 5 }, gains: 0.4, reach: 2, leaves: 0.5, gives: 5, eases: 45,
    throws: { over: 80, least: 40, most: 460, clicks: 3 }, gravity: 300, tick: 4, spin: 0.6,
    sits: 1, follows: 60, small: 6, keeps: 0.7, slows: 220, stops: 10, breaks: 30, holds: 2, bursts: 80,
    lies: { from: 8, big: 10 * SECOND, other: 5 * MINUTE }, sinks: 1 * SECOND, rights: 9, forms: 1400, along: 10, twinkles: 900,
    arc: { high: 16, higher: 0.25, least: 8 },
  },

  // A snowball of one's own (rub.js): the pointer goes to and fro through the snow, with no button down, in `strokes` of `wide` columns or more, all within `within` and between the edge and
  // `above` units over the snow that is drawn there; for `after` a press or a drag there is none. Once it has turned round and come back by `begins` columns it leaves a track: each time it takes
  // `track` units of a column, but leaves `leaves`, and a speck flies up about every `specks` columns. There has to be so much snow on average (`deep`). A turn is one of `turns` columns or more.
  // Then the ball rolls together within `forms` over `along` units, `beside` units or more from where the pointer went. Where one lies already within `near` units, that grows by `grows` units of snow.
  // It is asked for as long as the pointer moved within the last `lasts`.
  rub: { strokes: 3, wide: 8, within: 2 * SECOND, above: 3, after: 1 * SECOND, begins: 4, track: 0.5, leaves: 0.5, specks: 3, deep: 0.7, turns: 2, forms: 500, along: 5, beside: 2, near: 40, grows: 30, lasts: 400 },

  // Who holds one out, and when (offers.js). The first in a snowfall comes once `columns` side by side have `deep` units, and rolls together by itself if
  // nobody was free for it within `waits`, all of them only while the person hasn't worked for `free`. Where nothing on the page can hold any snow somebody makes it of the flakes it catches,
  // once it has snowed for `catches`, and where there still isn't enough of it anywhere after `late`, too. After that there is one for a pointer that `rests` beside somebody (within `near` pixels of its
  // own) and hasn't for longer than `until`, or for one within `lobs` units of somebody who can lob it over to beside that; at most so many go up for the first one (`climbs`); the next one only when the pointer was `away` units from there. It is held out for `holds`, `clear` units or more beside the
  // pointer. After one that nobody took there is no other for so long (`ignored`), longer each time until the person takes one; then also for a pointer that is still there, and the
  // one that still lies beside it makes room. "Throw it!" stands there for `says`.
  offers: { columns: 10, deep: 1.2, waits: 20 * SECOND, catches: 30 * SECOND, late: 90 * SECOND, free: 3.5 * SECOND, rests: 1400, near: 26, lobs: 60, climbs: 2, until: 5 * MINUTE, away: 40, holds: 8 * SECOND, clear: 3, ignored: [45 * SECOND, 2 * MINUTE, 5 * MINUTE], says: 3500 },

  // Throwing one back (throwback.js). Somebody on the page does it `again` after the last one at the earliest, and only when the person hasn't worked for `rests`: asked
  // as it begins, as it winds up and as it lets go. The ball goes to `beside` units beside where the pointer was `ago`. First it looks there for `looks`, a glint in
  // its eye. It winds up in `winds`, leaning back by `leans` (radians), and stays like that for `stays`; the throw takes it `follows` of that forward, in `throws`. Then it
  // watches the ball for up to `watches`.
  back: { again: 20 * SECOND, rests: 3.5 * SECOND, ago: 300, beside: 10, looks: 620, winds: 380, leans: 0.24, stays: 160, throws: 420, follows: 0.7, watches: 2 * SECOND },

  // Throwing one at the pointer (teasing.js): at most `most` times in a snowfall by all of them together, `again` after the last one at the earliest, times the page's pace. The pointer moved within the last
  // `moved`, rests for `rests` and nobody has worked for `free`. Whoever does it is between `near` units away from there, looks for `looks`, and the ball is on its way for `flies` (from, to). It bursts `beside`
  // units beside the tip into `specks` specks that are gone after `bursts`. Somebody is looked for who can every `looksFor`.
  // `typing`: every so often (times the page's pace) while a key was pressed within the last `since`, one that leaves a heap of `units` on the window's top edge, `clear` units or more from the pointer.
  teases: { most: 3, again: 45 * SECOND, moved: 15 * SECOND, rests: 1400, free: 3.5 * SECOND, near: [18, 170], looks: 620, flies: [420, 900], beside: 8, specks: 11, bursts: 500, looksFor: 400,
    typing: { every: 5 * MINUTE, since: 3 * SECOND, units: 9, clear: 20 } },

  // A snowman (snowman.js), lengths in its own pixels: those are as large as the smaller builder's. At most `most` stand on a page, one on a heap. It wobbles by `tilt`
  // (radians) for `wobbles` when its window is moved or a small ball bursts on it, and its hat jumps by `hop` then. In a fall `apart` ms go by from one of its balls
  // to the next one above it. It melts within `melts` from when the snow under it begins to. Its hat falls so much slower than the snow (`light`), sinks no faster than
  // `sails` pixels a second, swaying by `sways` to either side, and lies there for `lies`. Hit by a middle ball its head flies off with `flies` ([along, up], pixels
  // a second); by a large one it bursts apart with `bursts`, the upper balls more than the lower ones.
  // Once in a snowfall it `winks`, when it has stood for `stood` and nobody is within `alone` units. One of its builders within `near` units is dismayed for `dismay`.
  snowman: {
    most: 2, tilt: 0.13, wobbles: 900, hop: 4, apart: 70, melts: 20 * MINUTE, light: 0.45, sails: 26, sways: 5, lies: 1200, flies: [70, 85], bursts: [46, 70],
    winks: 200, stood: 1 * MINUTE, alone: 40, near: 60, dismay: 700,
  },

  // Building one (building.js). From `first` after it began to snow on, once in a snowfall on the whole page; by two of them at the earliest `again` after the last time, times
  // the page's pace. The snow is `deep` units deep on average over the way there. It stands `clear` units or more from the end of the edge, with `high` of its pixels free
  // above that. Each rolls its ball over `way` units, about as many as it `likes`, and stands `back` of the snowman's pixels from its middle in the end. No column gives more than `takes`
  // units. How long they take (ms): they `greet`, push the snow together (`begins`), the second begins `later`, a ball `flies` up, a head is made (`heaps`), a thing `throws` over, they
  // `look`. One that pushes itself along goes `shoves` of its pixels at a time, in `shove`.
  building: {
    first: 100 * SECOND, again: 3 * MINUTE, deep: 1.5, clear: 12, high: 29, way: [14, 30], likes: 20, back: 12, takes: 1.5,
    greets: 500, begins: 420, later: 450, flies: 560, heaps: 760, throws: 430, looks: 700, shoves: 7, shove: 460,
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

  // Lying snow: its top, where it is thin and runs out, what is under the top, the shaded pixel under a step down, a print, a glint. Flakes: what
  // shows them on a light wallpaper, one far away, the middle of a cross. The ball: its rim, and the seam of the snow that is rolled up in a big one.
  // The snowman (`man`): coal, twigs, the carrot in the light and in the shade, the ribbon of its top hat, a bucket's tin, the flower in its pot.
  colors: { top: '#FFFFFF', thin: '#E3ECF8', body: '#E9F0FB', shade: '#CBDAF0', print: '#D6E3F5', glint: '#FFF3D0', under: '#8FA8CF', far: '#B4C7E6', cross: '#BFD3EC', rim: '#7F9BCB', seam: '#BACCE8',
    man: { coal: '#23242B', twig: '#7A5434', carrot: ['#F28C28', '#D9701A'], band: '#FFD04A', tin: '#8A93A6', petal: '#FF8FB8', leaf: '#4E9A51' } },
};

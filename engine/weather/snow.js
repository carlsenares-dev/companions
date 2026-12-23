// Snow: every number and color of it, for the files beside this one (showers.js: when it falls, field.js: how it lies, heaps.js,
// flakes.js and clumps.js: how it looks, hits.js, ride.js and bury.js: what it does to somebody, ball.js, offers.js and throwback.js: the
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
  heights: { window: 5, floor: 7, air: 2, narrow: 12, under: 3, near: 1 },

  // It grows fast up to `soon` units (within `soonIn`) and slowly after that (`slow` units a second). Every column has a pace of
  // its own that both are multiplied by, so they rise in scattered order.
  growing: { soon: 3, soonIn: 20 * SECOND, slow: 0.02, pace: [0.7, 1.3] },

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
  // New snow fills a print by `fills` units a second. Somebody with feet leaves one every `stride` pixels of its own, about where they come down as
  // it walks, but with `apart` units or more between two (and as much as one is wide), each `wide` units or more, so that a small one's are prints,
  // too. Whoever slides along on its body leaves a groove; one that rolls stands on `ball` of its width. In one step nobody walks further than
  // `leap` of its own pixels (further, it was put there).
  prints: { deep: 1, most: 0.35, again: 0.02, packs: [0.2, 0.45, 3], keeps: 1, fills: 0.03, stride: 7, apart: 3, wide: 2, ball: 0.3, leap: 40 },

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

  // How a heap is drawn: each column evened out over `even` more on either side, with lumps of its own up to `lumps` units high or deep and
  // about `wide` columns across, and at most `more` units above what really lies there. A heap that was touched is drawn again after `pause` at the
  // earliest, however many walk on it.
  mounds: { even: 4, lumps: 0.6, wide: 7, more: 0.75, pause: 250 },

  // Every `every` one grain of a heap may catch the light, with this `chance`.
  glints: { every: 900, chance: 0.5 },

  // What a lump that falls looks like: a chunk, a `bigger` one from so many units of snow on, let go within `lets`, and around it `crumbs` (how
  // many units across), which fall `lighter` than it does and drift `aside` (units a second, at most, either way). Where it comes down `splash`
  // specks jump up, for `splashes`: `up` and `out` units a second, half as heavy. `shadow`: how strong the color `under` is behind it all.
  chunks: { bigger: [10, 20], lets: 160, crumbs: [2, 1, 1, 0.5, 0.5], lighter: [0.4, 0.9], aside: 6, splash: 5, splashes: 380, up: [18, 44], out: 9, shadow: 0.45 },

  // The flakes: one to so many square page pixels (`per`), at most `most`. `far` of them fall behind the windows, the others in front of
  // everything; of those some are small crosses and a few gold sparkles (shares of all). `speed` in units a second, times a pace of
  // each one's own; they sway by `sway` units a second, each in a rhythm of `swing`. In front of a window that has no room for snow on
  // top only `veil` of the near ones fall on. They come in within `comes`; when the shower is over they fall on for `after`, then fade within `fades`.
  // The wind blows them aside by so much of itself (`blown`). A sparkle twinkles every `twinkles`. How strong the far ones are (`faint`), and the color `under` behind all (`shadow`).
  flakes: {
    per: 11000, most: 520, far: 0.5, crosses: 0.125, sparkles: 1 / 70,
    speed: { far: 9, near: 14, pace: [0.75, 1.25] }, sway: 0.9, swing: 5600, veil: 0.4,
    comes: 1 * SECOND, after: 15 * SECOND, fades: 2 * SECOND, twinkles: 260, faint: 0.75, shadow: 1, blown: 1,
  },
  // What is different where the computer is set to less motion. Whoever switches the snow on there wants to see it snow, too: far fewer flakes,
  // which fall straight down, however the wind blows (`blown`), and don't twinkle.
  calmer: { per: 30000, sway: 0, blown: 0, twinkles: Infinity },
  // What a big snowfall adds (heavier.js), a second set: what is different about its flakes, everywhere and with less motion, and within how long they
  // are gone where they take too much time (`gives`). Few of them fall in front of a window that somebody reads (`veil`).
  heavier: { per: 13500, most: 430, crosses: 0.2, sparkles: 1 / 60, speed: { far: 12, near: 18.7, pace: [0.75, 1.25] }, veil: 0.15, gives: 1 * SECOND },
  heavierCalm: { per: 60000, speed: { far: 9, near: 14, pace: [0.75, 1.25] } },

  // No flakes, though the snow still grows, when nobody has touched the computer for `idle`, with more than `companions` on the page, or when
  // its frames take longer than `slow` on average over `over` (then until the shower ends). A big snowfall goes on as an ordinary shower first.
  without: { idle: 10 * MINUTE, companions: 20, slow: 12, over: 2 * SECOND },

  // A shower wakes one that naps, if somebody was there within `there`. Each companion notices the snow once, from a moment of its own within
  // `within` after the first flake that can be seen, until `until` after it.
  noticing: { there: 5 * MINUTE, within: 20 * SECOND, until: 60 * SECOND },

  // What companions do in the snow they stand in (at least `deep` units): so likely next, of about 100 for all the rest, while it falls and while
  // it lies, until `after` the last of it fell. Each lets it be for a while of `again` after it did. A snowball fight begins once it has snowed for
  // `first`, at most `fights` times in one snowfall. Where it has only just begun to snow for a Show me: it looks up after the first of `settles`, and waits
  // for the snow until the second at most.
  playing: { deep: 1, falling: 36, lying: 12, after: 10 * MINUTE, again: [2 * MINUTE, 4 * MINUTE], first: 1 * MINUTE, fights: 2, settles: [0.5 * SECOND, 12 * SECOND] },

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
  // Each unit of snow it takes adds `gains` to the square of its radius: that is 11 after some 130 columns 4 deep. In the hand it takes the snow it comes past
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
  // straight (radians a second). `forms`: how long one takes that rolls together by itself, over `along` units.
  //
  // A companion throws it in an `arc`: `high` units above the higher end of its way and `higher` of the way across on top of that. Under the top of the screen it's
  // lower, but where there isn't room for `least` units it isn't thrown.
  ball: {
    size: 4, most: { window: 16, floor: 20, page: 1 / 5 }, gains: 0.2, reach: 2, leaves: 0.5, gives: 5, eases: 45,
    throws: { over: 80, least: 40, most: 460, clicks: 3 }, gravity: 300, tick: 4, spin: 0.6,
    sits: 1, follows: 60, small: 6, keeps: 0.7, slows: 220, stops: 10, breaks: 30, holds: 2, bursts: 80,
    lies: { from: 8, big: 10 * SECOND, other: 5 * MINUTE }, sinks: 1 * SECOND, rights: 9, forms: 1400, along: 10,
    arc: { high: 16, higher: 0.25, least: 8 },
  },

  // Who holds one out, and when (offers.js). The first in a snowfall comes once `columns` side by side have `deep` units, and rolls together by itself if
  // nobody was free for it within `waits`, both only while the person hasn't worked for `free`. After that there is one for a pointer that `rests` beside somebody (within `near` pixels of its own) and hasn't
  // for longer than `until`; the next one only when the pointer was `away` units from there. It is held out for `holds`, `clear` units or more beside the
  // pointer. One that nobody took lies there for a while: so long (`ignored`) there is no other. "Throw it!" stands there for `says`.
  offers: { columns: 12, deep: 3, waits: 20 * SECOND, free: 3.5 * SECOND, rests: 1400, near: 26, until: 1 * MINUTE, away: 40, holds: 8 * SECOND, clear: 3, ignored: 5 * MINUTE, says: 3500 },

  // Throwing one back (throwback.js). Somebody on the page does it `again` after the last one at the earliest, and only when the person hasn't worked for `rests`: asked
  // as it begins, as it winds up and as it lets go. The ball goes to `beside` units beside where the pointer was `ago`. First it looks there for `looks`, a glint in
  // its eye. It winds up in `winds`, leaning back by `leans` (radians), and stays like that for `stays`; the throw takes it `follows` of that forward, in `throws`. Then it
  // watches the ball for up to `watches`.
  back: { again: 20 * SECOND, rests: 3.5 * SECOND, ago: 300, beside: 10, looks: 620, winds: 380, leans: 0.24, stays: 160, throws: 420, follows: 0.7, watches: 2 * SECOND },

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
    first: 3 * MINUTE, again: 3 * MINUTE, deep: 2.5, clear: 12, high: 29, way: [14, 30], likes: 20, back: 12, takes: 1.5,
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

  // Lying snow: its top, what is under that, the shaded pixel under a step down, the line of shadow where it lies, a print, a glint. Flakes: what
  // shows them on a light wallpaper, the middle of a cross, a sparkle. The ball: its rim, and the seam of the snow that is rolled up in a big one.
  // The snowman (`man`): coal, twigs, the carrot in the light and in the shade, the ribbon of its top hat, a bucket's tin, the flower in its pot.
  colors: { top: '#FFFFFF', body: '#E9F0FB', shade: '#CBDAF0', deep: '#A9BEDD', print: '#D6E3F5', glint: '#FFF6C8', under: '#8FA8CF', cross: '#BFD3EC', sparkle: '#FFE38A', rim: '#9FB7DB', seam: '#BACCE8',
    man: { coal: '#23242B', twig: '#7A5434', carrot: ['#F28C28', '#D9701A'], band: '#FFD04A', tin: '#8A93A6', petal: '#FF8FB8', leaf: '#4E9A51' } },
};

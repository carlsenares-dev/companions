// When it snows, how long what fell lies, and how fast it is gone: the part of snow.js that is asked for before there is any snow, in a file of its own,
// so that a page can have it without the rest.
const SECOND = 1000, MINUTE = 60 * SECOND;

export const SNOW_TIMES = {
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
    // Where it snows always, or by own times for longer than this: what there is only so often in a snowfall there is again after every full `anew` of it.
    anew: 60 * MINUTE,
  },

  // How long it lies after it last snowed there, and how long the highest heap then takes to melt. A gap in time (the
  // computer slept) is gone through shower by shower as far back as `replay`, and before that only melted.
  melting: { lies: 45 * MINUTE, melts: 10 * MINUTE, replay: 60 * MINUTE },

  // Switched off, the flakes are gone after `flakes` and the lying snow after `heaps`.
  clearing: { flakes: 1 * SECOND, heaps: 10 * SECOND },
};

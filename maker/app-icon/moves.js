// What a companion made from an app's icon does, from the category the app names for itself (on a Mac its
// LSApplicationCategoryType, "public.app-category.games"; any other system's word for it does as well). Only names of
// moves that are there already (engine/made-moves.js); nothing is drawn. Every app icon gets EVERYONE's two as well.
const EVERYONE = ['redbadge', 'jiggle'], PLAIN = { idle: ['popup', 'topple', 'colorcycle'] };
const PLAY = { idle: ['voxelbuild', 'minibits', 'topple'], hop: 'bounce', attack: 'sword', travel: ['bounce'] }, PICTURES = { idle: ['colorcycle', 'camouflage', 'rainbow'], travel: ['rainbowslide'] };
const DESK = { idle: ['voxelbuild', 'nodoff', 'popup'], sleep: 'armchair' }, READING = { idle: ['constellation', 'moonrise', 'nodoff'], sleep: 'moonnap' }, BODY = { idle: ['hamsterwheel', 'gumbubble', 'onsen'], hop: 'bounce' };
export const MOVES = {
  music: { idle: ['softshoe', 'rainbowribbon', 'topple'], hop: 'bounce', sleep: 'dreamcloud' }, games: PLAY, entertainment: { ...PLAY, idle: ['softshoe', 'mirrortwin', 'topple'] },
  photography: PICTURES, 'graphics-design': PICTURES, video: PICTURES,
  'social-networking': { idle: ['company', 'mirrortwin', 'popup'], attack: 'blownkiss', travel: ['bubble'] },
  'developer-tools': { idle: ['minibits', 'voxelbuild', 'nodoff'], attack: 'triplefire', travel: ['teleport'] },
  productivity: DESK, business: DESK, finance: { ...DESK, idle: ['clover', 'nodoff', 'popup'], sleep: 'coinnap' },
  weather: { idle: ['rainshower', 'moonrise', 'fountain'], attack: 'stormcloud', travel: ['flowerlift'] }, travel: { idle: ['moonrise', 'constellation', 'popup'], travel: ['shootingstar'] },
  news: READING, reference: READING, education: READING, 'healthcare-fitness': BODY, sports: BODY, medical: BODY,
  lifestyle: { idle: ['flowerring', 'onsen', 'gumbubble'], sleep: 'petalbed' }, utilities: { idle: ['popup', 'tailchase', 'gumbubble'] },
};
export function movesFor(category) {
  const name = (category ?? '').replace('public.app-category.', ''), own = Object.hasOwn(MOVES, name) ? MOVES[name] : /games$/.test(name) ? PLAY : PLAIN;
  return { ...own, idle: [...own.idle, ...EVERYONE] };
}

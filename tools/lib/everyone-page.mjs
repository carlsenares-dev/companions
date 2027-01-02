// The page Everyone as the plain tree it is, with modes that a person can change: the real runtime behind it, the engine's own answers, and
// the app's side of saving (mode-rows.mjs). For tests of that page, and with `of` (an id) of that companion's tab Moves.
import { live } from './live.mjs';
import { menuWith } from './mode-rows.mjs';
const { createChanges } = await import('../../ui/menu/changes.js'), { createHistory } = await import('../../ui/menu/history.js'), { createPlace } = await import('../../ui/menu/place.js');
const { everyone } = await import('../../ui/menu/pages/everyone.js'), { activity, moves } = await import('../../ui/menu/pages/moves.js'), { h } = await import('../../ui/menu/tree.js');

export function* inside(tree) { yield tree; for (const child of tree?.children ?? []) yield* inside(child); }
export const every = (tree, fits) => [...inside(tree)].filter(node => node.props && fits(node.props, node));
export const textOf = tree => (typeof tree === 'string' ? tree : (tree?.children ?? []).map(textOf).filter(Boolean).join(' ').trim());

// ids: who is on the screen, their order. inForce: false, and the page is as it is without all that. waits: a Set of those whose moves aren't there
// yet; at.asked says whose were asked for.
export async function openEveryone(t, { of = null, ways = 'tiles', ids = ['bit', 'clawd', 'tux'], screen = 'lively', saved = {}, own = {}, settings = {}, lives = true, inForce = true, snowNow = null, waits = null } = {}) {
  const world = await live(ids, { weather: () => import('../../engine/weather/index.js') }), place = createPlace(), history = createHistory(), seen = [...ids], laid = [];
  t.after(() => world.close());
  const at = { said: [], played: [], snows: [], focused: [], into: [], shown: null, now: null, stops: 0, answer: { played: true, reason: null }, hidden: false, stopped: [], asked: [] };
  const runtime = waits ? { ...world.runtime, isReady: id => !waits.has(id), ready: async ids => { at.asked.push(...ids); } } : world.runtime;
  const does = { place, runtime, has: { snow: true, together: true, animations: true }, host: { settings, rows: () => [] }, look: { moves: ways }, lives, redraws: 0,
    around: { onScreen: me => ({ on: seen.includes(me.design.id), waits: at.stopped.includes(me.design.id) }), notices: () => [] },
    isHidden: () => at.hidden, isNarrow: () => false, pageVisible: () => true, notices: () => [], unfinished: () => new Set(), cannotShow: () => false,
    redraw() { does.redraws++; history.observe(); }, say: text => at.said.push(text), goTo: key => at.focused.push(key), fold: (key, open) => place.fold(key, open), reveal() {}, lay: tree => laid.push(tree), pop(key) { place.pop = key; },
    turn: more => place.turn(more), into(page, more) { at.into.push([page, more]); place.into(page, more); },
    shows(what) { at.shown = what; }, snow: on => at.snows.push(on), stop() { at.stops++; at.now = null; },
    async play(id, key, how, design, picture) { at.played.push({ id, key, picture }); return at.answer; }, isPlaying: (id, key) => at.now?.[0] === id && at.now[1] === key };
  Object.assign(does, createChanges({ runtime, around: does.around, everyone: null, history, say: does.say, redraw: does.redraw }));
  const it = menuWith({ page: { all: runtime.inspect.all, does, history, said: at.said }, saved, screen, own, seen, inForce });
  does.modes.snowNow = snowNow ?? (async () => { at.once = (at.once ?? 0) + 1; return true; });
  if (of) place.go('one', { id: of, tab: 'moves' }); else place.go('everyone');
  const tree = () => { laid.length = 0; return of ? h('div', {}, activity(place, does), moves(place, does)) : everyone(place, does); }, on = key => every(tree(), props => props['data-focus'] === key)[0]?.props;
  return { ...it, world, place, at, seen, tree, on, laid, run: runtime,
    line: key => textOf(every(tree(), props => props['data-line'] === key)[0]),
    async press(key) { const { onclick } = on(key); onclick({ stopPropagation() {}, currentTarget: { closest: () => null, parentElement: { querySelector: () => null } } }); await history.settled(); } };
}
export const isOn = props => props?.['aria-checked'] === 'true';

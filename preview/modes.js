import { order } from '../engine/modes.js';
import { changeableModes } from './changeable-modes.js';

const HALF_HOUR = 30 * 60000, STORE = 'preview.modes';
const ordinary = mode => order.includes(mode) && mode !== 'wild';
const valid = mode => mode === 'still' || ordinary(mode);

// A different URL starts in the requested mode. Reloading the same
// preview continues the last choice, including the end of Wild.
// changeable: a person can change the modes themselves, too.
export function previewModes(initial, store, clock = globalThis, { changeable = false } = {}) {
  if (!order.includes(initial)) return null;
  let saved;
  try { saved = JSON.parse(store.get(STORE)); } catch { /* start over */ }
  const own = new Map(Object.entries(saved?.own ?? {}).filter(([, mode]) => valid(mode)));
  const listeners = new Set(), now = () => clock.Date.now();
  let timer, runtime;
  const start = (mode, back) => mode === 'wild'
    ? { mode, until: now() + HALF_HOUR, back } : { mode, until: null, back: null };
  let state = start(initial, 'lively');
  if (saved?.initial === initial) {
    if (ordinary(saved.mode)) state = start(saved.mode);
    if (saved.mode === 'wild' && ordinary(saved.back) && (saved.until === null || Number.isFinite(saved.until))) {
      state = { mode: 'wild', back: saved.back, until: saved.until };
    }
  }
  function keep() {
    store.set(STORE, JSON.stringify({ initial, ...state, own: Object.fromEntries(own) }));
    for (const tell of listeners) tell();
  }
  function wake() {
    clock.clearTimeout(timer);
    if (state.until === null) return;
    const left = state.until - now();
    if (left > 0) timer = clock.setTimeout(wake, left);
    else {
      state = start(state.back);
      runtime?.commands.setMode(state.mode, { gently: true });
      keep();
    }
  }
  if (state.until !== null && state.until <= now()) state = start(state.back);
  keep();
  return {
    options: { mode: state.mode, looks: Object.fromEntries([...own].map(([id, mode]) => [id, { mode }])) },
    bind(to, on) {
      runtime = to;
      on(clock, 'pageshow', wake);
      on(clock, 'focus', wake);
      on(clock.document, 'visibilitychange', wake);
      runtime.on('destroy', () => clock.clearTimeout(timer));
      wake();
      return {
        ...(changeable && changeableModes({ store, runtime, mode: () => state.mode, tell: () => { for (const tell of listeners) tell(); }, on: fn => listeners.add(fn) })),
        now: () => ({ ...state, chosen: true }),
        of: id => own.get(id) ?? null,
        async set(mode) {
          if (mode === state.mode) return true;
          if (!runtime.commands.setMode(mode)) return false;
          state = start(mode, state.mode);
          wake();
          keep();
          return true;
        },
        async stay(on) {
          if (state.mode !== 'wild') return false;
          state.until = on ? null : now() + HALF_HOUR;
          wake();
          keep();
          return true;
        },
        async setOf(id, mode) {
          if (mode !== null && !valid(mode)) return false;
          if (!runtime.commands.setModeOf(id, mode)) return false;
          if (mode === null) own.delete(id); else own.set(id, mode);
          keep();
          return true;
        },
        on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      };
    },
  };
}

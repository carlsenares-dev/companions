// Modes that a person can change, in a page without the app behind it: the preview with ?mode=lively&changeable, and the menu's test page
// (tools/webkit/menu.html) with the same words. What the menu asks its host for then (desktop/app/modes.js says what each is), with the
// texts kept in `store`, where another window of the same page finds them.
import { modesIn } from '../engine/saved-modes.js';

const STORE = 'preview.modes.changes', START = { is: { 'modes.taken': '1' }, rev: 0 };

// mode(): the screen's. tell(): something is another now. on(fn): fn is called after each change, of the mode as well.
export function changeableModes({ store, runtime, mode, tell, on }) {
  const { inspect } = runtime;
  let now = START, last = Promise.resolve(), told = null;
  function read() {
    try { now = JSON.parse(store.get(STORE)) ?? START; } catch { now = START; }
    runtime.setModes({ ...modesIn(now.is), taken: true }, { inForce: true });
  }
  // One change after the other. All of it is saved, or nothing where something it goes by is another by then.
  function change(what) {
    last = last.then(() => {
      const wanted = typeof what === 'function' ? what({ is: { ...now.is }, rev: now.rev }) : what, answer = (ok, why) => ({ ok, why, is: { ...now.is }, rev: now.rev });
      if (!wanted) return answer(true, null);
      const { was, now: next, rev = null } = wanted;
      if ((rev !== null && rev !== now.rev) || Object.entries(was).some(([key, text]) => (now.is[key] ?? null) !== text)) return answer(false, 'conflict');
      const is = Object.fromEntries(Object.entries({ ...now.is, ...next }).filter(([, text]) => text !== null));
      store.set(STORE, JSON.stringify({ is, rev: now.rev + 1 }));
      read();
      tell();
      return answer(true, null);
    }).catch(error => { console.error(error); return { ok: false, why: 'failed', is: { ...now.is }, rev: now.rev }; });
    return last;
  }
  // The weather goes by what is saved for it alone, one thing for Ambient and one for the others. So it is told what the switch of this mode says.
  function weather() {
    const inMode = mode(), isOn = inspect.modes()[inMode]?.on?.snow ?? inspect.given(inMode).on.snow, edit = { [inMode === 'ambient' ? 'calm' : 'kind']: isOn ? 'snow' : 'off' }, text = JSON.stringify(edit);
    if (text === told) return;
    told = text;
    runtime.readWeather(edit);
  }
  read();
  weather();
  on(weather);
  return {
    inForce: true, change,
    saved: () => ({ is: { ...now.is }, rev: now.rev }),
    // Once, in the mode there is now, whatever its switch says.
    async snowNow() {
      const at = Date.now(), started = String(at), once = JSON.stringify({ started: at, mode: mode() });
      store.set('weather.once', once);
      store.set('weather.started', started);
      runtime.readWeather({ once, started });      // (as from the app: whoever shows the weather hears of it)
      return true;
    },
    // Another window has saved something.
    heard() { read(); tell(); },
  };
}

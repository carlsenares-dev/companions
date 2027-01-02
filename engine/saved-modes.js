// What a person changed about the modes, as it is saved: texts, each under a key of its own, and every one of them JSON.
//   modes.<mode>           { "on": { "fights": false }, "its": {} }: what that mode does
//   modes.of.<companion>   { "wild": { "idle:juggle": true }, "ambient": {} }: what that companion does in each mode
//   modes.all              the same for everybody
//   modes.taken            there: these count. Not there: the settings from before them do.
// A mode of a person's own has an id that begins with `own-`, so none is ever called `of`, `all` or `taken`.
// What can't be read here, and what is in a text that nobody here knows, is somebody else's (a later version's): it stays as it is.
// The app keeps the texts and never looks into them to write them anew (`change_modes` in desktop/src-tauri/src/modes.rs).

export const SAVED_MODES = 'modes.';
const OF = 'of.', TAKEN = `${SAVED_MODES}taken`;

// Whether any of it counts. Off, the settings from before do, whatever is saved here. The app says the same (`IN_FORCE` in
// desktop/src-tauri/src/modes.rs): desktop/tests/kinds.test.mjs.
export const MODES_IN_FORCE = false;

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
// What a text says, or null where it can't be read.
function read(text) {
  try {
    const value = JSON.parse(text);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

// One tick in what is saved for a companion (`modes.of.<companion>`) or for everybody (`modes.all`): the text with `name` in `mode`
// switched on (true) or off (false), or without a word about it (null). Text in, text out; null is "nothing saved", both ways.
// Everything else in the text stays. It is the very same text where the tick was that already. A text that can't be read is
// refused with an error, so nobody writes over it. (A mode's own switches are written the same way: `withTick(text, 'on', 'fights', false)`.)
export function withTick(text, mode, name, on) {
  if (![mode, name].every(word => typeof word === 'string' && word) || ![true, false, null].includes(on)) throw new TypeError('a tick has a mode, a name, and is true, false or null');
  const all = text === null ? {} : read(text), ticks = all && Object.hasOwn(all, mode) ? all[mode] : {};
  if (!all || !isObject(ticks)) throw new Error('what is saved there is not to be read');
  if (on === null ? !Object.hasOwn(ticks, name) : Object.hasOwn(ticks, name) && ticks[name] === on) return text;
  const { [name]: before, ...otherTicks } = ticks, { [mode]: changed, ...otherModes } = all;
  const now = on === null ? otherTicks : { ...ticks, [name]: on };
  const next = Object.keys(now).length ? { ...all, [mode]: now } : otherModes;
  return Object.keys(next).length ? JSON.stringify(next) : null;
}

// Whether what is saved counts: in force, and taken over from the settings before it.
export const modesCount = (saved, inForce = MODES_IN_FORCE) => inForce && Object.hasOwn(saved, TAKEN);

// All of it in one, as the runtime takes it (`setModes`): { <mode>: { on, its }, of: { <companion>: { <mode>: { <name>: true } } },
// all: { <mode>: { <name>: true } } }, and `taken: true` where the settings from before have been taken over: without that the runtime
// goes by those. What can't be read isn't in there.
export function modesIn(saved) {
  const texts = Object.entries(saved).filter(([key]) => key.startsWith(SAVED_MODES)).map(([key, text]) => [key.slice(SAVED_MODES.length), read(text)]);
  const readable = texts.filter(([, value]) => value), isOf = ([name]) => name.startsWith(OF);
  return {
    all: {},
    ...Object.fromEntries(readable.filter(one => !isOf(one))),
    of: Object.fromEntries(readable.filter(isOf).map(([name, value]) => [name.slice(OF.length), value])),
    ...(Object.hasOwn(saved, TAKEN) && { taken: true }),
  };
}

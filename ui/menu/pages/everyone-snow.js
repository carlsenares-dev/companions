// Snow at times of one's own, as the menu has it: which times there are to choose from, and what follows when one of them changes.
// { every, lasts } in minutes: from the beginning of one snowfall to the next, and how long each lasts (OWN_TIMES in
// engine/weather-options.js). Without the page, but for their names in the menu's language.
import { language } from '../../../engine/i18n.js';
import { beginsSnow, oftenFor, ownTimes } from '../../../engine/weather-options.js';

export const OWN = 'own';                    // the choice in the menu; what is saved is the times themselves
const FIRST = { every: 30, lasts: 5 };
const EVERY = [10, 15, 30, 60, 120, 240, 480, 720], LASTS = [1, 2, 5, 10, 15, 30, 60, 120, 240];

// Which times to show and to begin with: those that are saved, else the last ones there were as long as this menu is there.
const last = new WeakMap();
export function timesOf(place, often) {
  const now = ownTimes(often);
  if (now) last.set(place, now);
  return now ?? last.get(place) ?? FIRST;
}

// What is saved and is no step stands among them as it is.
const among = (steps, saved) => [...new Set([...steps, saved])].sort((a, b) => a - b);
// (Snow that lasts until the next begins never ends: for that there is Always.)
const shorter = every => LASTS.filter(lasts => lasts < every);
export const everySteps = ({ every }) => among(EVERY, every);
export const lastsSteps = ({ every, lasts }) => among(shorter(every), lasts);

// What to save for another time. Snow that wouldn't be over before the next one gets as long as it can be.
export const withEvery = ({ lasts }, every) => oftenFor({ every, lasts: lasts < every ? lasts : Math.max(...shorter(every)) });
export const withLasts = ({ every }, lasts) => oftenFor({ every, lasts });

// '30 min', '2 hr': whole hours as hours.
export function inWords(minutes) {
  const [n, unit] = minutes % 60 ? [minutes, 'minute'] : [minutes / 60, 'hour'];
  return new Intl.NumberFormat(language(), { style: 'unit', unit, unitDisplay: 'short' }).format(n);
}

// Modes can supply snow and its frequency when no choice is saved.
// Remember the saved fields, never a screen's local cutoff or restart.
export function changeSnow(does, label, edit, command = null) {
  const { runtime } = does;
  if (!does.modes) {
    if (command) return command();
    return does.setAll({ weather: edit }, label);
  }
  const fields = Object.keys(edit);
  if (!command && beginsSnow(runtime.inspect.inForce(), { ...edit, kind: edit.calm ?? edit.kind })) fields.push('started', 'more');
  function read() {
    const saved = runtime.inspect.weatherChoice();
    // weatherChoice supplies ordinary defaults for absent kind and often.
    for (const field of ['kind', 'often']) {
      if (fields.includes(field)) saved[field] = runtime.getPreference(field === 'kind' ? 'weather' : 'weather.often', '');
    }
    return Object.fromEntries(fields.map(field => [field, saved[field] ?? '']));
  }
  const write = weather => runtime.setOptions({ weather: { started: runtime.getOptions().weather.started, ...weather } });
  let result;
  does.change(label, { keys: fields.map(field => 'all weather ' + field), read, write }, () => {
    if (command) result = command(); else runtime.setOptions({ weather: edit });
  });
  return result;
}

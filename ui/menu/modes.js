import { companionName } from '../content.js';
import { t } from '../strings.js';

// Only the choice goes into history. The host gives Wild a new end and
// return mode on every entry, including Undo and Redo.
export function menuModes(host, does) {
  // Stay belongs to one visit to Wild. Only retracing a screen choice
  // can return to that visit, even though its timer starts afresh.
  let visit = null;
  function screen() {
    const { mode } = host.now();
    if (mode !== 'wild') visit = null;
    return mode;
  }
  function choose(key, name, read, set, to, chosen = () => true) {
    let remember;
    const write = async value => await set(value) && read() === value;
    does.change(name, {
      keys: [key], read, write, inOrder: true,
      // A newer choice can overtake a successful answer. Leave that
      // choice alone, without reporting a failure or adding a step.
      accepted: () => remember && read() === to,
    }, () => {
      remember = chosen();
      if (!remember || read() !== to) return set(to);
    });
  }
  return {
    now: host.now,
    of: host.of,
    // What a person changed about the modes themselves, for mode-ticks.js, which also makes the steps for Undo.
    // (inForce: a host in a test or in the preview says it where the version itself doesn't yet.)
    saved: host.saved,
    change: host.change,
    track: host.track,
    inForce: host.inForce,
    snowNow: host.snowNow,
    on: redraw => host.on(() => { screen(); redraw(); }),
    set(mode) {
      let left = null;
      async function select(value) {
        if (screen() === 'wild') left = visit;
        if (!await host.set(value)) return false;
        if (value === 'wild' && left) visit = left;
        return true;
      }
      choose('screen mode', t('everyone.mode'), screen, select, mode, () => host.now().chosen);
    },
    stay(on) {
      if (screen() !== 'wild') return;
      const here = visit ??= {};
      function stays() {
        if (screen() !== 'wild') return undefined;
        return visit === here ? host.now().until === null : null;
      }
      choose('wild stay', t('mode.stay'), stays, value => stays() != null && host.stay(value), on);
    },
    setOf(id, mode) {
      const name = companionName(does.runtime.inspect.all[id].design);
      choose(id + ' mode', t('frame.of', { name, what: t('everyone.mode') }), () => host.of(id), value => host.setOf(id, value), mode);
    },
  };
}

export const modeName = mode => t(mode === 'still' ? 'stillMark' : 'mode.' + mode);
export const modeOption = mode => [mode, modeName(mode), t(mode === 'still' ? 'moves.level.still' : 'everyone.for.' + mode)];
export function screenChoice(does) {
  const { chosen, mode } = does.modes.now();
  return !chosen && does.runtime.getOptions().reducedMotion ? 'still' : mode;
}

// Wake at the next change of the displayed minute, including the last one.
export function countdown(until, now = Date.now) {
  const left = until - now();
  if (until == null || left <= 0) return null;
  const minutes = Math.ceil(left / 60000);
  return { minutes, wait: left - (minutes - 1) * 60000 };
}

export const stillInMode = (does, id) => (does.modes.of(id) ?? screenChoice(does)) === 'still';

export function notInMode(does, id, what) {
  if (!does.modes || (id === null && screenChoice(does) === 'still')) return null;
  const reason = does.runtime.inspect.whyNot?.(id, what)?.find(one => one.why === 'mode');
  return reason ? t('moves.notInMode', { mode: modeName(reason.mode) }) : null;
}

import { companionName } from '../content.js';
import { t } from '../strings.js';

// Only the choice goes into history. The host gives Wild a new end and
// return mode on every entry, including Undo and Redo.
export function menuModes(host, does) {
  const screen = () => host.now().mode;
  const stays = () => screen() === 'wild' ? host.now().until === null : null;
  function choose(key, name, read, set, to, remember = true) {
    if (remember && read() === to) return;
    const write = async value => await set(value) && read() === value;
    does.change(name, {
      keys: [key], read, write,
      // A newer choice can overtake a successful answer. Leave that
      // choice alone, without reporting a failure or adding a step.
      accepted: () => remember && read() === to,
    }, async () => set(to));
  }
  return {
    now: host.now,
    of: host.of,
    set(mode) {
      choose('screen mode', t('everyone.mode'), screen, host.set, mode, host.now().chosen);
    },
    stay(on) {
      if (screen() === 'wild') choose('wild stay', t('mode.stay'), stays, host.stay, on);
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
  if (!does.modes) return null;
  const reason = does.runtime.inspect.whyNot?.(id, what)?.find(one => one.why === 'mode');
  return reason ? t('moves.notInMode', { mode: modeName(reason.mode) }) : null;
}

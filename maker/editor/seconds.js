// How long a picture shows, as a number somebody can type: "0.13" and "0,13" are the same in every language, and it's shown with the
// sign of the menu's. It counts once, with Enter or when the keyboard goes elsewhere (by a press: right before its click, see onLeave in kit.js).
// Escape takes back what was typed.
//
//   const field = createSeconds({ t, label, focus, on: { time(ms), done(), typed() } })     done: it's through with the keyboard. typed (may
//                            be left out): there is something now that is typed and doesn't count yet, or it's gone
//   field.el                 with its unit
//   field.show(ms, about)    ms: how long now, or null where it's no single time (then it's empty). about: what it's the time of. What
//                            somebody is typing stays there, unless it's about something else by now
//   field.settle()           what is typed counts now
//   field.isTyped(), field.forget()      whether something is typed that doesn't count yet; that goes, and the time shows again
//
//   inSeconds(ms)            for a text: written in the menu's language, and still a number where a text goes by how many there are
//   readSeconds(text)        ms, or null when it's no number
import { language } from '../../engine/i18n.js';
import { h, onLeave, takesAll } from './kit.js';

const written = ms => new Intl.NumberFormat(language(), { maximumFractionDigits: 3, useGrouping: false }).format(ms / 1000);
export const inSeconds = ms => ({ valueOf: () => ms / 1000, toString: () => written(ms) });

export function readSeconds(text) {
  // (Keyboards for Japanese, Chinese and Korean can give wide digits.)
  const said = text.normalize('NFKC').trim().replace(/\s*s$/i, '').replace(',', '.');
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(said) ? Number(said) * 1000 : null;
}

export function createSeconds({ t, label, focus, on }) {
  let now = null, of = null, isTyped = false;                  // isTyped: what stands in it is somebody's, and doesn't count yet
  const field = takesAll(h('input', { type: 'text', inputmode: 'decimal', class: 'name-field ed-seconds', 'aria-label': label, title: label, maxlength: '12', autocomplete: 'off', spellcheck: 'false', dir: 'ltr', 'data-focus': focus,
    oninput: () => typed(true), onkeydown(e) {
      if (e.isComposing || !['Enter', 'Escape'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape' && isTyped) { forget(); return; }
      settle();
      on.done();
    } }));
  onLeave(field, settle);
  function typed(is) { if (isTyped === is) return; isTyped = is; on.typed?.(); }
  function forget() { typed(false); write(); }
  function write() { const text = now === null ? '' : written(now); if (field.value !== text) field.value = text; }
  function settle() {
    if (!isTyped) return;
    isTyped = false;                                           // (whoever hears of the time may ask)
    const ms = readSeconds(field.value);
    // (The same number again is no other time, however it's written.)
    if (ms !== null && Math.round(ms) !== now) on.time(ms);
    write(); on.typed?.();
  }
  return {
    el: h('span', { class: 'ed-time' }, field, h('span', { 'aria-hidden': 'true' }, t('play.unit'))), settle, forget, isTyped: () => isTyped,
    show(ms, about) {
      if (about !== of) typed(false);
      now = ms; of = about;
      if (!isTyped) write();
    },
  };
}

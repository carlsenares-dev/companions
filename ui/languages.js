// The languages the menu can be in, for whoever lets somebody choose one: today's App settings, the globe in the website's sheet
// (languageList) and the page Settings of ui/menu/ (languagesOf).
import { LANGUAGES, language } from '../engine/i18n.js';
import { t } from './strings.js';
import { h } from './dom.js';

// now       what is chosen: a code, or 'auto', which follows the computer, the browser or the page the companions are on
// system    what 'auto' is here, by that language's own name, or null when nobody has said so
// isPage    it's the page that says it
// Each language is called by its own name (LANGUAGES).
export function languagesOf(runtime) {
  const options = runtime.getOptions(), now = options.language && options.language !== 'auto' ? options.language : 'auto';
  return { now, system: LANGUAGES[options.systemLanguage ?? (now === 'auto' ? language() : null)] ?? null, isPage: options.systemLanguageFrom === 'page' };
}

// All of them in a list, 'auto' first. A pick sets the runtime's language option, which loads its texts and redraws the menu; then
// picked(code) is told.
export function languageList(runtime, picked = () => {}) {
  const { now, system, isPage } = languagesOf(runtime);
  const pick = code => () => { runtime.setOptions({ language: code }); picked(code); };
  const option = (code, text, langAttr) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(now === code), class: 'lang' + (now === code ? ' on' : ''),
    lang: langAttr, 'data-focus': `lang:${code}`, onclick: pick(code) }, h('i', { 'aria-hidden': 'true' }), h('span', {}, text));
  return h('div', { class: 'langs', role: 'radiogroup', 'aria-label': t('language') },
    h('div', { class: 'lang-system' }, option('auto', system ? t(isPage ? 'languagePage' : 'languageSystem', { lang: system }) : t('languageSystemPlain'))),
    Object.entries(LANGUAGES).map(([code, name]) => option(code, name, code)));
}

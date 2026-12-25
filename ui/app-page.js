// App settings, the list's first entry: the language first, where someone who can't read the menu
// finds it, then the menu's look and the host's own parts (the desktop's: where companions go, with a
// list of apps that grows, starting and full screen). On a website there are no parts of the host's,
// so it is "Look and language". Where the code is comes last, for everybody.
import { LANGUAGES, language } from '../engine/i18n.js';
import { t } from './strings.js';
import { h, card, seg } from './dom.js';
import { LOOK } from './theme.js';
import { sectionButtons } from './sections.js';
import { sourceRow } from './source-code.js';

// ctx: { runtime, sections: [{ key, icon, title, build() }], look, setLook(key, value), hasApp, jump(section), openSource() or null }.
export function appPage(ctx) {
  const sections = [
    { key: 'language', title: t('language'), build: () => languageList(ctx.runtime) },
    { key: 'appearance', title: t('appearance'), build: () => appearance(ctx) },
    ...ctx.sections.map(s => ({ ...s, title: typeof s.title === 'function' ? s.title() : s.title })),
  ];
  return [
    h('section', { class: 'card hero app', 'aria-label': ctx.hasApp ? t('appSettings') : t('lookAndLanguage') },
      h('div', { class: 'who' }, h('div', { class: 'kicker' }, t('thisApp')), h('h1', {}, ctx.hasApp ? t('appSettings') : t('lookAndLanguage')))),
    ctx.hasApp ? sectionButtons(sections, ctx.jump) : '',   // (the website's two parts are in view together)
    ...sections.map(s => card({ section: s.key, icon: s.icon ?? s.key, title: s.title }, ...[].concat(s.build()))),
    sourceRow(ctx.openSource),
  ];
}

// What stands under App settings in the list: the parts it begins with. `short()` is a host's name for one of its parts that
// is short enough for that line.
export function appLine(sections) {
  if (!sections.length) return t('lookAndLanguageSub');
  if (sections.some(({ key }) => key === 'places')) return t('appSettingsSub');
  return [t('language'), t('appearance'), sections.find(({ short }) => short)?.short()].filter(Boolean).join(' · ');
}

function appearance(ctx) {
  const line = (key, label, names) => h('div', { class: 'look-row' }, h('div', { class: 'look-label' }, h('span', {}, label)),
    h('div', { class: 'look-body' }, seg({ options: LOOK[key].map((v, i) => [v, names[i]]), value: ctx.look[key], label, focus: `look:${key}`, onPick: v => ctx.setLook(key, v) })));
  return [
    line('theme', t('theme'), [t('themeSystem'), t('themeLight'), t('themeDark')]),
    line('colors', t('colors'), [t('colorsBlue'), t('colorsNeutral')]),
    line('list', t('listAs'), [t('listAsRows'), t('listAsPictures')]),
    line('density', t('density'), [t('comfortable'), t('compact')]),
    line('columns', t('actionColumns'), [t('twoColumns'), t('oneColumn')]),
  ];
}

// The languages: like the system (the computer's or the browser's) or like the page the companions are on,
// whichever 'auto' follows here, then each in its own name.
// A pick sets the runtime's language option, which loads its texts and redraws the menu.
// (The website's sheet shows this list in its globe's popover too.)
export function languageList(runtime, picked = () => {}) {
  const options = runtime.getOptions(), choice = options.language && options.language !== 'auto' ? options.language : 'auto';
  const system = options.systemLanguage ?? (choice === 'auto' ? language() : null);
  const pick = code => () => { runtime.setOptions({ language: code }); picked(code); };
  const option = (code, text, langAttr) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(choice === code), class: 'lang' + (choice === code ? ' on' : ''),
    lang: langAttr, 'data-focus': `lang:${code}`, onclick: pick(code) }, h('i', { 'aria-hidden': 'true' }), h('span', {}, text));
  return h('div', { class: 'langs', role: 'radiogroup', 'aria-label': t('language') },
    h('div', { class: 'lang-system' }, option('auto', system && LANGUAGES[system] ? t(options.systemLanguageFrom === 'page' ? 'languagePage' : 'languageSystem', { lang: LANGUAGES[system] }) : t('languageSystemPlain'))),
    Object.entries(LANGUAGES).map(([code, name]) => option(code, name, code)));
}

// The chosen companion's page: who it is (its picture with a touch of its own color, its name and
// description, on screen or not, the host's switches), its size and behavior, an index of the
// page that stays at the top while it scrolls, its looks and its actions.
import { settingsOf } from '../engine/settings.js';
import { STILL } from '../engine/activity.js';
import { t } from './strings.js';
import { companionName, about, groupName, levelName, sizeName, LEVELS } from './content.js';
import { h, icon, seg, labeledSwitch } from './dom.js';
import { sprite, picture, fitScale, mainColor } from './portrait.js';
import { looksCard } from './looks.js';
import { actionCards, menuOf, showKeys, showButton, switchable, countOn } from './actions.js';

const SIZE_STEPS = [-2, -1, 0, 1, 2];

// ctx: { runtime, switches, play, pop, setPop, columns, density, more, setMore, setCompanion(partial),
//   setDoes(edit), toggleOnScreen(me), screenLevel, smallPortrait, extraRows(me), jump(section), rerender }.
export function companionPage(ctx, me) {
  const id = me.design.id, ready = ctx.runtime.isReady(id);
  const keys = ready ? showKeys(ctx.runtime, id) : [];
  const menu = ready ? menuOf(me, keys, ctx.extraRows(me)) : [];
  const parts = [hero(ctx, me), tune(ctx, me), index(ctx, me, menu)];
  const showMeButton = key => {
    const k = keys.find(k => k.key === key);
    return k ? showButton(ctx, me, { id: k.action ?? key, label: t('parachute') }, k) : null;
  };
  parts.push(looksCard({ setCompanion: ctx.setCompanion, showMeButton }, me));
  // Its switches come with its moves: a host that loads companions when needed (the website)
  // brings them first.
  if (!ready) {
    parts.push(h('p', { class: 'hint loading' }, t('loadingMoves')));
    ctx.runtime.ready([id]).then(() => ctx.rerender(), e => console.error(e));
  } else {
    parts.push(...actionCards(ctx, me, menu));
    parts.push(h('div', { class: 'foot' }, h('button', { type: 'button', class: 'btn quiet', onclick: () => ctx.setDoes(null) }, t('reset'))));
  }
  return parts;
}

function hero(ctx, me) {
  const design = me.design, id = design.id, on = ctx.runtime.inspect.cast.includes(me), name = companionName(design);
  const sp = sprite(design, me.look, settingsOf(me).outfit), tint = mainColor(sp);
  const card = h('section', { class: 'card hero' + (tint ? ' tinted' : ''), 'aria-label': name },
    h('div', { class: 'portrait' }, picture(sp, ctx.smallPortrait ? fitScale([sp], 84, 80, 5) : fitScale([sp], 116, 100, 6))),
    h('div', { class: 'who' },
      h('div', { class: 'kicker' }, groupName(design.group || 'Others')),
      h('h1', {}, name),
      h('p', { class: 'about' + (ctx.more ? ' open' : '') }, about(design)),
      h('button', { type: 'button', class: 'link', 'aria-expanded': String(ctx.more), onclick: () => ctx.setMore(!ctx.more) }, ctx.more ? t('less') : t('more')),
      h('div', { class: 'switches' },
        labeledSwitch({ on, text: on ? t('onScreen') : t('notOnScreen'), title: on ? t('takeOff', { name }) : t('putOn', { name }), focus: 'hero:onScreen',
          onToggle: () => ctx.toggleOnScreen(me) }),
        ctx.switches.map((s, i) => {
          const value = Boolean(s.get(id));
          return labeledSwitch({ on: value, text: typeof s.label === 'function' ? s.label() : s.label, title: s.title?.(value, name), focus: `host:${i}`,
            onToggle: v => { s.set(id, v); ctx.rerender(); } });
        }))));
  if (tint) card.style.setProperty('--tint', tint);
  return card;
}

function tune(ctx, me) {
  const settings = settingsOf(me), level = settings.activity ?? null;
  return h('section', { class: 'card tune', 'aria-label': `${t('itsSize')} · ${t('itsBehavior')}` },
    h('span', { class: 'flabel' }, t('itsSize')),
    seg({ options: SIZE_STEPS.map(s => [s, sizeName(s)]), value: settings.size, label: t('itsSize'), focus: 'size', onPick: v => ctx.setCompanion({ size: v }) }),
    h('span', { class: 'hint' }, t('itsSizeHint')),
    h('span', { class: 'flabel' }, t('itsBehavior')),
    seg({ options: [[null, t('likeEveryone'), t('likeEveryoneTitle', { level: levelName(ctx.screenLevel) })], ...LEVELS.map(k => [k, levelName(k)])],
      value: level, label: t('itsBehavior'), cls: 'levels', focus: 'level', onPick: v => ctx.setCompanion({ activity: v }) }),
    level === STILL ? h('p', { class: 'still-hint' }, icon('still'), h('span', {}, t('stillHint'))) : null);
}

// The page's sections, at the top while it scrolls; the one being read is marked (panel.js).
function index(ctx, me, menu) {
  // (A screen reader hears the count in words: "Getting around, 3 of 6 on".)
  const chip = (key, text, n, m) => h('button', { type: 'button', 'data-key': key, 'data-focus': `index:${key}`, onclick: () => ctx.jump(key),
    'aria-label': m ? `${text}, ${t('countOn', { n, m })}` : null }, text, m ? h('span', { class: 'n' }, `${n}/${m}`) : null);
  return h('nav', { class: 'index', 'aria-label': t('sections') }, h('div', { class: 'index-in' },
    chip('looks', t('looks')),
    menu.map(g => chip(g.key, g.title, countOn(me, g), switchable(g).length))));
}

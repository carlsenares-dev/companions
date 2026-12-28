// The chosen companion's page: who it is (its picture with a touch of its own color, its name and
// description, on screen or not, the host's switches), its size and behavior, the buttons for the
// page's sections that stay at the top while it scrolls, its looks and its actions.
import { outfitHere } from '../engine/outfits.js';
import { settingsOf } from '../engine/settings.js';
import { STILL } from '../engine/activity.js';
import { t } from './strings.js';
import { companionName, about, groupName, groupOf, levelName, sizeName, LEVELS } from './content.js';
import { h, icon, seg, labeledSwitch } from './dom.js';
import { sprite, picture, fitScale, mainColor } from './portrait.js';
import { looksCard } from './looks.js';
import { sectionButtons } from './sections.js';
import { actionCards, menuOf, showKeys, showButton, switchable, countOn } from './actions.js';

const SIZE_STEPS = [-2, -1, 0, 1, 2];

// ctx: { runtime, switches, play, pop, setPop, columns, density, more, setMore, setCompanion(partial),
//   setDoes(edit), setMany(from, what, edit), undo(…keys), onScreen(me), toggleOnScreen(me), underSwitch(me), changeCard(me),
//   editButton(me), unfinishedNote(me), copyButton(me), screenLevel, smallPortrait, extraRows(me), jump(section), rerender,
//   looks (what recolor.js needs besides) }.
// onScreen: { on, text }, what its switch says; underSwitch and changeCard: what stands under the switch, and the
// card that changes one a person made, or null. editButton and unfinishedNote: for one that was colored here, or null.
// copyButton: begins a drawing with a copy of one of ours, or null.
export function companionPage(ctx, me) {
  const id = me.design.id, ready = ctx.runtime.isReady(id);
  const keys = ready ? showKeys(ctx.runtime, id) : [];
  const menu = ready ? menuOf(me, keys, ctx.extraRows(me), Object.values(ctx.runtime.inspect.all)) : [];
  const parts = [hero(ctx, me), ctx.changeCard(me), tune(ctx, me), sectionButtons([
    { key: 'general', title: t('general') }, { key: 'looks', title: t('looks') },
    ...menu.map(g => ({ key: g.key, title: g.title, n: countOn(me, g), m: switchable(g).length })),
  ], ctx.jump)];
  const showMeButton = key => {
    const k = keys.find(k => k.key === key);
    return k ? showButton(ctx, me, { id: k.action ?? key, label: t('parachute') }, k) : null;
  };
  parts.push(looksCard({ ...ctx.looks, setCompanion: ctx.setCompanion, undo: ctx.undo, rerender: ctx.rerender, showMeButton }, me));
  // Its switches come with its moves: a host that loads companions when needed (the website)
  // brings them first.
  if (!ready) {
    parts.push(h('p', { class: 'hint loading' }, t('loading')));
    ctx.runtime.ready([id]).then(() => ctx.rerender(), e => console.error(e));
  } else {
    parts.push(...actionCards(ctx, me, menu));
    parts.push(h('div', { class: 'foot' }, ctx.copyButton(me), h('button', { type: 'button', class: 'btn quiet', 'data-focus': 'reset', onclick: () => ctx.setMany('reset', t('reset'), null) }, t('reset')),
      ctx.undo('reset')));
  }
  return parts.filter(Boolean);
}

function hero(ctx, me) {
  const design = me.design, id = design.id, { on, text } = ctx.onScreen(me), name = companionName(design);
  const sp = sprite(design, me.look, outfitHere(me)), tint = mainColor(sp);
  const card = h('section', { class: 'card hero' + (tint ? ' tinted' : ''), 'aria-label': name, 'data-section': 'general' },
    h('div', { class: 'portrait' }, picture(sp, ctx.smallPortrait ? fitScale([sp], 84, 80, 5) : fitScale([sp], 116, 100, 6))),
    h('div', { class: 'who' },
      h('div', { class: 'kicker' }, groupName(groupOf(design))),
      h('h1', {}, name),
      h('p', { class: 'about' + (ctx.more ? ' open' : '') }, about(design)),
      h('button', { type: 'button', class: 'link', 'aria-expanded': String(ctx.more), onclick: () => ctx.setMore(!ctx.more) }, ctx.more ? t('less') : t('more')),
      h('div', { class: 'switches' },
        labeledSwitch({ on, text, title: on ? t('takeOff', { name }) : t('putOn', { name }), focus: 'hero:onScreen',
          onToggle: () => ctx.toggleOnScreen(me) }),
        ctx.switches.map((s, i) => {
          const value = Boolean(s.get(id));
          return labeledSwitch({ on: value, text: typeof s.label === 'function' ? s.label() : s.label, title: s.title?.(value, name), focus: `host:${i}`,
            onToggle: v => { s.set(id, v); ctx.rerender(); } });
        }), ctx.editButton(me)),
      ctx.underSwitch(me), ctx.unfinishedNote(me)));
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

// A companion's actions on its page: every action it can do as a switch (does it on its own or
// not) with its Show me buttons, in six groups. Its attacks are with the pests and fights. Show me's buttons come from the runtime (runtime.showMe:
// which keys a companion has, for which action, and who could be its partner); the menu has their
// labels, and plays one through the host's showMe hook.
import { actionsFor, can, hasSwitch, ownIdle, ownTravel } from '../engine/catalog.js';
import { turn } from './turn.js';
import { keepsStill } from '../engine/activity.js';
import { asChosen } from '../engine/settings.js';
import { t, STRINGS } from './strings.js';
import { actionName, attackName, walkName, hopName, companionName } from './content.js';
import { h, icon, card, switchButton, hint, oneStop } from './dom.js';
import { language } from '../engine/i18n.js';
import { smallPicture, LIST_BOX } from './portrait.js';

export const MENU_GROUPS = ['travel', 'idle', 'sleep', 'fight', 'games', 'dance'];
const ICONS = { travel: 'travel', idle: 'idle', sleep: 'sleep', fight: 'fight', games: 'games', dance: 'dance' };

// What Show me offers for a companion, [{ key, action, partner }] (runtime/README.md), and who
// could take part in one that needs a partner. Nothing while the runtime has no Show me.
export function showKeys(runtime, id) {
  try { return runtime.showMe?.list?.(id) || []; } catch (e) { console.error(e); return []; }
}
function partnersOf(runtime, id, key) {
  try { return (runtime.showMe?.partners?.(id, key) || []).map(p => (typeof p === 'string' ? p : p.id)); } catch (e) { console.error(e); return []; }
}
// A Show me button's text: its key's own (Bug, Duel, Near …), else "Show me".
function showLabel(key) {
  const own = 'show.' + key.replace(/:/g, '.');
  return Object.hasOwn(STRINGS, own) ? t(own) : t('showMe');
}

// The menu's model of a companion's actions: six groups of rows. A row is an action with its
// switch, or something it always does (walking and hopping, file basketball, going home) with only Show me, or a
// host's own row (extra: [{ group, label, sub, buttons: [{ label, title, run() }] }], the preview's
// chat with Clawd). Its own ways and things come first; `only` marks those nobody else in
// `everyone` can do.
export function menuOf(me, keys, extra = [], everyone = []) {
  const design = me.design, groups = Object.fromEntries(MENU_GROUPS.map(g => [g, []]));
  const keysOf = action => keys.filter(k => (k.action ?? null) === action);
  const loose = keysOf(null);
  const walk = loose.filter(k => k.key === 'near' || k.key === 'far'), home = loose.filter(k => k.key === 'home' || k.key === 'out'), ball = loose.filter(k => k.key.startsWith('basketball.'));
  groups.travel.push({ id: 'walk', always: true, label: t('walksHops'), sub: [walkName(design), hopName(design)].filter(Boolean).join(' · '), keys: walk });
  const list = actionsFor(design).filter(a => hasSwitch(a.id));
  const others = new Set(everyone.filter(o => o !== me).flatMap(o => [...ownTravel(o.design), ...ownIdle(o.design)]));
  for (const a of [...list.filter(a => a.own), ...list.filter(a => !a.own)]) {
    if (a.id === 'weather' && !keysOf(a.id).length) continue;   // (a host without weather, like the website)
    const row = { id: a.id, action: a, label: actionName(a), only: a.own && !others.has(a.id), sub: '', keys: keysOf(a.id) };
    if (a.id === 'pests') row.sub = t('pestsFight', { attack: attackName(design) });
    const group = a.id === 'pests' || a.id.startsWith('fight.') ? 'fight' : a.group === 'together' ? 'games' : a.group;
    groups[group].push(row);
  }
  if (ball.length) groups.games.push({ id: 'basketball', always: true, label: t('playsBasketball'), sub: '', keys: ball });
  if (home.length) groups.travel.push({ id: 'home', always: true, label: t('homeOut'), sub: '', keys: home });
  extra.forEach((x, i) => groups[MENU_GROUPS.includes(x.group) ? x.group : 'idle'].push({ id: `host:${i}`, always: true, label: x.label, sub: x.sub || '', keys: [], buttons: x.buttons || [] }));
  return MENU_GROUPS.map(key => ({ key, title: t('group.' + key), rows: groups[key] })).filter(g => g.rows.length);
}
export const switchable = group => group.rows.filter(r => !r.always);
export const countOn = (me, group) => switchable(group).filter(r => can(asChosen(me), r.id)).length;

function choose(design, does, id, on) {
  turn(design, does, id, on);
  does[id] ??= null;   // name it for the writer even when it's the default
}

// The cards of its actions. ctx: { runtime, play(id, key, options) → promise of true/false or
// { played, reason }, refused (the Show me that couldn't be played: { id, key, text }), playing (what is
// under way and its button: playingOf), setDoes(edit),
// setMany(from, what, edit), undo(…keys), pop, setPop(key), columns: 1|2, rerender }.
export function actionCards(ctx, me, menu) {
  const resting = keepsStill(asChosen(me));
  return menu.map(g => {
    const n = countOn(me, g), m = switchable(g).length;
    const all = (key, text, on) => h('button', { type: 'button', 'aria-label': `${text}: ${g.title}`, 'data-focus': `${key}:${g.key}`,
      onclick: () => ctx.setMany(`${key}:${g.key}`, `${text}: ${g.title}`, does => { for (const r of switchable(g)) choose(me.design, does, r.id, on); }) }, text);
    return card({ section: g.key, icon: ICONS[g.key], title: g.title, extra: [
      m ? h('span', { class: 'count' }, t('countOn', { n, m })) : null,
      m > 1 ? h('span', { class: 'bulk' }, all('allOn', t('allOn'), true), all('allOff', t('allOff'), false)) : null,
      ctx.undo(`allOn:${g.key}`, `allOff:${g.key}`),
    ] },
    g.key === 'games' ? hint(t('togetherHint'), 'block') : null,
    resting && g.key === 'travel' ? h('p', { class: 'still-note' }, icon('still'), h('span', {}, t('stillActions'))) : null,
    h('div', { class: 'acts' + (ctx.columns === 1 ? ' one' : '') + (resting ? ' resting' : '') }, g.rows.map(r => actionRow(ctx, me, r))));
  });
}

function actionRow(ctx, me, row) {
  const id = me.design.id, on = row.always || can(asChosen(me), row.id);
  const wide = ctx.columns === 2 && (row.keys.length > 1 || row.sub.length > 40);
  const toggle = switchButton({ on, title: on ? t('doesIt') : t('doesntDoIt'), label: row.label, focus: `does:${row.id}`,
    onToggle: v => ctx.setDoes(does => choose(me.design, does, row.id, v)) });
  return h('div', { class: 'act' + (on ? '' : ' off') + (wide ? ' wide' : '') + (row.always ? ' always' : '') },
    row.always ? h('span', { class: 'always-dot', 'aria-hidden': 'true' }) : toggle,
    h('div', { class: 'act-text' },
      h('div', { class: 'act-label' }, row.label),
      row.only || row.sub ? h('div', { class: 'act-sub' }, row.only ? h('span', { class: 'tag' }, t('own', { name: companionName(me.design) })) : null, row.sub) : null,
      row.keys.some(k => refused(ctx, me, k)) ? h('div', { class: 'act-sub why', role: 'status' }, ctx.refused.text) : null),
    row.keys.length || row.buttons?.length ? h('div', { class: 'shows' }, row.keys.map(k => showButton(ctx, me, row, k)),
      (row.buttons || []).map((b, i) => h('button', { type: 'button', class: 'show', title: b.title, 'data-focus': `${row.id}:${i}`,
        onclick: e => { e.stopPropagation(); b.run(); } }, icon('play', 'play'), h('span', {}, b.label)))) : null,
    row.keys.some(k => k.partner && ctx.pop === `${row.id}|${k.key}`) ? partnerPop(ctx, me, row, row.keys.find(k => ctx.pop === `${row.id}|${k.key}`)) : null);
}

// A Show me button. One that needs a partner opens the list of who could take part.
export function showButton(ctx, me, row, k) {
  const label = showLabel(k.key), open = ctx.pop === `${row.id}|${k.key}`;
  const failed = refused(ctx, me, k), playing = ctx.playing?.get(playingOf(me, k.key));
  const button = h('button', { type: 'button', class: 'show' + (open ? ' open' : '') + (failed ? ' failed' : '') + (playing ? ' busy' : ''), title: failed ? ctx.refused.text : t('showMeHint'),
    'aria-label': `${label}: ${row.label}`, 'aria-haspopup': k.partner ? 'dialog' : null, 'aria-expanded': k.partner ? String(open) : null,
    'data-focus': `show:${row.id}:${k.key}`,
    onclick: e => {
      e.stopPropagation();
      if (k.partner) { ctx.setPop(open ? null : `${row.id}|${k.key}`); return; }
      play(ctx, me, k.key, {}, button);
    } }, icon('play', 'play'), h('span', {}, label), k.partner ? icon('down') : null);
  if (playing) playing.button = button;
  return button;
}
// Plays one. When it couldn't, its row says why (ctx.refused) until the next one is played: only
// the answer to the latest click counts (ctx.clicks), an earlier one may come after it. The
// host answers true or false, or { played, reason }, with a sentence for some reasons ('reason.room').
// Its button is busy meanwhile, also the new one when the page is drawn again (one that isn't on screen comes for its
// Show me, and that draws it).
function play(ctx, me, key, options, button) {
  button?.closest('.page')?.querySelectorAll('.why').forEach(note => note.remove());
  button?.classList.remove('failed');
  button?.classList.add('busy');
  const name = playingOf(me, key), playing = { button };
  if (button) (ctx.playing ??= new Map()).set(name, playing);
  ctx.refused = null;
  const click = ctx.clicks = (ctx.clicks ?? 0) + 1;
  Promise.resolve(ctx.play(me.design.id, key, options)).then(answer => {
    const { played, reason } = answer && typeof answer === 'object' ? answer : { played: answer !== false };
    if (played || click !== ctx.clicks) return;
    const sentence = 'reason.' + reason;
    ctx.refused = { id: me.design.id, key, text: Object.hasOwn(STRINGS, sentence) ? t(sentence) : t('showFailed') };
    ctx.rerender();
  }, e => console.error(e)).finally(() => {
    if (ctx.playing?.get(name) !== playing) return;            // (pressed again: that one is under way)
    ctx.playing.delete(name);
    playing.button.classList.remove('busy');
  });
}
const playingOf = (me, key) => `${me.design.id}|${key}`;
const refused = (ctx, me, k) => ctx.refused?.id === me.design.id && ctx.refused.key === k.key;

// The partner list's title: who takes the other part (a duel's foe, the catcher, the party's host).
function partnerTitle(key) {
  const own = 'partner.' + key;
  return Object.hasOwn(STRINGS, own) ? t(own) : t('partner');
}

// Who could take part (a duel's foe, a catcher …): those on screen as pictures, the others as
// names from A to Z, one stop for the Tab key; "Anyone" lets the runtime pick.
function partnerPop(ctx, me, row, k) {
  const { all, cast } = ctx.runtime.inspect;
  const ids = partnersOf(ctx.runtime, me.design.id, k.key).filter(pid => Object.hasOwn(all, pid));
  const here = ids.filter(pid => cast.includes(all[pid])), nameOf = pid => companionName(all[pid].design);
  const away = ids.filter(pid => !cast.includes(all[pid])).sort((a, b) => nameOf(a).localeCompare(nameOf(b), language()));
  const go = pid => e => { e.stopPropagation(); ctx.setPop(null); play(ctx, me, k.key, pid ? { with: pid } : {}, null); };
  const box = LIST_BOX[ctx.density] || LIST_BOX.comfortable;   // the pictures of the list of companions
  const title = partnerTitle(k.key);
  return h('div', { class: 'pop', role: 'dialog', 'aria-label': title, 'data-opener': `show:${row.id}:${k.key}`, onclick: e => e.stopPropagation() },
    h('div', { class: 'pop-title' }, title),
    h('div', { class: 'foes' },
      here.map(pid => h('button', { type: 'button', class: 'foe', 'data-focus': `partner:${pid}`, onclick: go(pid) }, h('span', { class: 'foe-pic' }, smallPicture(all[pid], box)), h('span', {}, nameOf(pid)))),
      h('button', { type: 'button', class: 'foe any', 'data-focus': 'partner-any', onclick: go(null) }, h('span', { class: 'foe-pic' }, '?'), h('span', {}, t('partnerAnyone')))),
    away.length ? h('div', { class: 'sublabel' }, t('partnerOthers')) : null,
    away.length ? oneStop(h('div', { class: 'away' }, away.map(pid => h('button', { type: 'button', class: 'chip', 'data-focus': `partner:${pid}`, onclick: go(pid) }, nameOf(pid))))) : null);
}

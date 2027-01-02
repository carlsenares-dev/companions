// A companion's page: its head, and its two tabs (looks.js, moves.js). The big picture is about it alone, but for its size: then others
// stand beside it.
import { tr } from '../../../engine/i18n.js';
import { about, companionName } from '../../content.js';
import { t } from '../../strings.js';
import { changeable } from '../mode-ticks.js';
import { btn, done, icon } from '../parts.js';
import { page, signsOf } from '../page.js';
import { h } from '../tree.js';
import { kindsOf, looks, openKind } from './looks.js';
import { besides, isAtSize, leaveSize } from './looks-size.js';
import { activity, moves } from './moves.js';

// What the big picture shows. A parachute that is tried on is seen in the air.
function scene(place, does) {
  const { id, tab, trying } = place;
  if (tab === 'moves') return { scene: 'wide', cast: [id] };
  if (isAtSize(place) && !trying) return { scene: 'line', cast: besides(id, does), front: id };
  return { scene: trying?.id === id && trying.parachute ? 'chute' : 'close', cast: [id] };
}

export function one(place, does) {
  const { id, tab } = place, me = does.runtime.inspect.all[id], { design } = me, { around } = does, { on } = around.onScreen(me), name = companionName(design), says = about(design), change = around.maker?.edit(me), kinds = tab === 'looks' ? kindsOf(place, does) : null;
  if (!kinds || openKind(place, kinds).key !== 'size') leaveSize(place);
  // (Once it's put there from here, the same place says so.)
  const right = [change ? btn([icon('make'), t('editor.own.change')], () => change.does(), { focus: change.focus, title: change.title }) : null,
    !on ? btn(t('one.add'), () => { place.still('put', () => new Set()).add(id); does.put(id, true); }, { focus: 'hero:onScreen', kind: 'primary' }) : place.still('put', () => new Set()).has(id) ? done(t('onScreen'), 'hero:onScreen') : null].filter(Boolean);
  // What it is: a word beside its name, and all of it once the name is pressed. The arrow behind the name says that there is something to open.
  const kind = design.kind ? tr(`companion.${id}.kind`, design.kind) : null, isTold = !!says && place.isOpen('hero:about');
  const title = says ? h('button', { type: 'button', class: 'who', key: 'who', 'data-focus': 'hero:about', title: says, 'aria-expanded': String(isTold), onclick: () => does.fold('hero:about') }, name, icon('open', isTold ? 'down' : '')) : name;
  return page(place, does, { title, label: name, [changeable(does) ? 'under' : 'small']: kind, signs: signsOf(does, me), right: right.length ? right : null, picture: scene(place, does), kind: tab,
    // (What it is comes last: a long one would push the others out of sight.)
    notes: [around.aboutScreen(me), around.maker?.about(me), isTold ? { key: 'about', text: says } : null].filter(Boolean),
    tabs: { options: [['looks', t('looks')], ['moves', t('one.moves')]], now: tab, pick: does.tab, right: activity(place, does) } }, kinds ? looks(place, does, kinds) : moves(place, does));
}

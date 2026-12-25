// A companion's page: its head, and its two tabs (looks.js, moves.js). The big picture is about it alone.
import { about, companionName } from '../../content.js';
import { t } from '../../strings.js';
import { btn, done, icon } from '../parts.js';
import { page, signsOf } from '../page.js';
import { looks } from './looks.js';
import { activity, moves } from './moves.js';

const TABS = { looks, moves };
export function one(place, does) {
  const { id, tab } = place, me = does.runtime.inspect.all[id], { around } = does, { on } = around.onScreen(me), name = companionName(me.design), change = around.maker?.edit(me);
  // (Once it's put there from here, the same place says so.)
  const right = [change ? btn([icon('make'), t('editor.own.change')], () => change.does(), { focus: change.focus, title: change.title }) : null,
    !on ? btn(t('one.add'), () => { place.still('put', () => new Set()).add(id); does.put(id, true); }, { focus: 'hero:onScreen', kind: 'primary' }) : place.still('put', () => new Set()).has(id) ? done(t('onScreen'), 'hero:onScreen') : null].filter(Boolean);
  return page(place, does, { title: name, tip: about(me.design), signs: signsOf(does, me), right: right.length ? right : null,
    picture: { scene: tab === 'moves' ? 'wide' : 'close', cast: [id] },
    notes: [around.aboutScreen(me), around.maker?.about(me)].filter(Boolean),
    tabs: { options: [['looks', t('looks')], ['moves', t('one.moves')]], now: tab, pick: does.tab, right: activity(place, does) } }, TABS[tab](place, does));
}

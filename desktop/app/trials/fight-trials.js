// Starts at once, on a real screen, what companions otherwise do by chance: one certain thing in a fight (fight-choices.js), and setting out
// for a roomier place in the calm modes. Each answers { ok: true } once it has begun, or { ok: false, why, who }, `who` being the one it is about:
//   'absent'      isn't on this screen      'busy'  held, asleep, at home, in a fight of its own, or in the middle of something with others
//   'impossible'  these two can't do that   'flashing'  not with less flashing     'window'  no window has a free side with a long way down
//   'mode'        not in this mode          'room'  nobody has a roomier place just now
import { can } from '../../engine/catalog.js';
import { dueling, duelOn } from '../../engine/duel.js';
import { lessFlashing } from '../../engine/less-flashing.js';
import { trips } from '../../engine/mode-trips.js';
import { onItsWay } from '../../engine/mode-steps.js';
import { roomier } from '../../engine/spread.js';
import { directing, ending, equip, place } from './fight-direct.js';
import { settled } from './fight-choices.js';

const FLASHES = ['big', 'friend', 'together'];
const BEGINS = 4000;             // ms: a fight that hasn't begun by then doesn't any more
const no = (why, who = null) => ({ ok: false, why, who });

export function createFightTrials(runtime) {
  const { all, cast } = runtime.inspect;
  let now = null;                                          // the one that is going on: { members, end }

  const here = id => cast.includes(all[id]);
  const away = me => me.held || me.sleeping || me.atHome || me.alpha < 0.5 || (dueling(me) && !now?.members.includes(me));

  // Ends the one that is going on, as if one of the two had been called away.
  function stop() {
    if (!now) return;
    const { members, end, begun } = now;
    end();
    for (const me of members) if (cast.includes(me) && (dueling(me) || !begun)) runtime.commands.run(me, async () => {});
  }

  async function start(wanted) {
    const ids = [wanted.left, wanted.right, wanted.third].filter(Boolean);
    for (const id of ids) if (!here(id)) return no('absent', id);
    // (Only what was chosen, with who is here: nothing is put right any more.)
    const c = settled(Object.fromEntries(ids.map(id => [id, all[id].design])), wanted);
    if (['do', 'left', 'right', 'third', 'by', 'which'].some(key => (wanted[key] ?? null) !== null && wanted[key] !== c[key]) || (c.third && !ids.includes(c.third))) return no('impossible');
    if (lessFlashing() && (FLASHES.includes(c.do) || (c.do === 'fight' && c.end === 'big'))) return no('flashing');
    const members = ids.map(id => all[id]), tired = members.find(away);
    if (tired) return no('busy', tired.design.id);
    const other = duelOn() && !duelOn().fighters.some(me => members.includes(me) || now?.members.includes(me)) && duelOn().fighters[0];
    if (other) return no('busy', other.design.id);
    const unwilling = members.find(me => !can(me, 'fight.duel'));
    if (unwilling) return no('impossible', unwilling.design.id);
    stop();

    if (!place(c, all, cast)) return no('window');
    const [left, right] = members, back = equip(c, all), each = directing(c, all, runtime.commands.run);
    return new Promise(answer => {
      let D = null, from = null;
      const own = { members, begun: false, end: () => { offFrame(); offEnd(); back(); if (now === own) now = null; answer(no('busy', (members.find(me => !runtime.inspect.free(me)) ?? left).design.id)); } };   // (an answer that was given stays)
      const offFrame = runtime.on('frame', at => {
        from ??= at;
        const live = duelOn();
        if (!D && live?.fighters.includes(left) && live.fighters.includes(right)) { D = live; own.begun = true; answer({ ok: true }); }
        if (D ? live !== D : at - from > BEGINS) own.end();
        else each(at);
      });
      const offEnd = runtime.on('destroy', own.end);
      now = own;
      runtime.commands.startDuel(left, right, ending(c));
    });
  }
  return { start, stop };
}

export function createModeTrials(runtime) {
  return {
    // Whoever has most to gain from it sets out for a roomier place now, in its own way, as it would some time by itself.
    async spread() {
      const calm = runtime.inspect.cast.filter(trips.takesSteps);
      if (!calm.length) return no('mode');
      const going = calm.find(onItsWay);             // (one at a time: the next one would only hear that there is no way)
      if (going) return no('busy', going.design.id);
      const found = calm.filter(runtime.inspect.free).map(me => ({ me, to: roomier(me) })).filter(({ to }) => to);
      if (!found.length) return no('room');
      const { me, to } = found.sort((a, b) => b.to.pull - a.to.pull)[0];
      runtime.commands.run(me, g => trips.far(g, to));
      return { ok: true };
    },
  };
}

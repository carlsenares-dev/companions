// Starts at once, on a real screen, what companions otherwise do by chance: one certain thing in a fight (fight-choices.js), and setting out
// for a roomier place in the calm modes. Each answers { ok: true } once it has begun, or { ok: false, why, who }, `who` being the one it is about:
//   'absent'      couldn't come here        'elsewhere'  is on another monitor's screen
//   'busy'        held, asleep, at home, in a fight of its own, or in the middle of something with others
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
  let now = null, turns = 0;                               // the one that is going on: { members, end }; how often one was asked for

  const here = id => cast.includes(all[id]);
  const away = me => me.held || me.sleeping || me.atHome || me.alpha < 0.5 || (dueling(me) && !now?.members.includes(me));

  // Ends the one that is going on, as if one of the two had been called away.
  function stop() {
    if (!now) return;
    const { members, end, begun } = now;
    end();
    for (const me of members) if (cast.includes(me) && (dueling(me) || !begun)) runtime.commands.run(me, async () => {});
  }

  // Whoever isn't here comes for it as a guest (invite in runtime/README.md) and goes again when it is over, ends early or can't begin.
  // elsewhere: who is on another monitor's screen, and so doesn't come.
  async function start(wanted, elsewhere = []) {
    const ids = [wanted.left, wanted.right, wanted.third].filter(Boolean), far = ids.find(id => elsewhere.includes(id)), turn = ++turns;
    if (far) return no('elsewhere', far);
    for (const id of ids) if (!runtime.isReady(id)) {
      try { await runtime.ready([id]); } catch { return no('absent', id); }
      if (turn !== turns) return no('busy', id);           // (asked again meanwhile: that one counts)
    }
    // (Only what was chosen, with who is here: nothing is put right any more.)
    const c = settled(Object.fromEntries(ids.map(id => [id, all[id].design])), wanted);
    if (['do', 'left', 'right', 'third', 'by', 'which'].some(key => (wanted[key] ?? null) !== null && wanted[key] !== c[key]) || (c.third && !ids.includes(c.third))) return no('impossible');
    if (lessFlashing() && (FLASHES.includes(c.do) || (c.do === 'fight' && c.end === 'big'))) return no('flashing');
    const members = ids.map(id => all[id]), tired = members.find(me => cast.includes(me) && away(me));
    if (tired) return no('busy', tired.design.id);
    const other = duelOn() && !duelOn().fighters.some(me => members.includes(me) || now?.members.includes(me)) && duelOn().fighters[0];
    if (other) return no('busy', other.design.id);
    const unwilling = members.find(me => !can(me, 'fight.duel'));
    if (unwilling) return no('impossible', unwilling.design.id);
    stop();

    // (A guest of the one before is asked again, and then stays for this one.)
    const guests = ids.filter(id => runtime.commands.invite(id)), bye = () => guests.forEach(id => runtime.commands.seeOff(id)), missing = ids.find(id => !here(id));
    if (missing || !place(c, all, cast)) { bye(); return missing ? no('absent', missing) : no('window'); }
    const [left, right] = members, back = equip(c, all), each = directing(c, all, runtime.commands.run);
    return new Promise(answer => {
      let D = null, from = null;
      const own = { members, begun: false, end: () => { offFrame(); offEnd(); back(); bye(); if (now === own) now = null; answer(no('busy', (members.find(me => !runtime.inspect.free(me)) ?? left).design.id)); } };   // (an answer that was given stays)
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

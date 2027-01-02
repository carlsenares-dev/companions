// Each interval measures eligible play time. Only a start or a failed
// search for party space draws the next one.
import { aBug, ownWays, pestsReady } from '../engine/acts.js';
import { ability } from '../engine/abilities.js';
import { can } from '../engine/catalog.js';
import { cast } from '../engine/companion.js';
import { clockNow, env, pick, rand } from '../engine/core.js';
import { pace } from '../engine/activity.js';
import { modeOf, order, screenMode } from '../engine/modes.js';
import { row, sizeOf } from '../engine/mode-rules.js';
import { doing, why, bystander } from '../engine/records.js';
import { partyOn } from '../engine/party.js';
import { duelOn, mayBegin } from '../engine/duel.js';

const kinds = ['party', 'duel', 'ball', 'evil'];
// The event each of them is, for a person's switches. (A ball game has none above it: who plays is a question for when one is due.)
const EVENTS = { party: 'parties', duel: 'fights', evil: 'evil' };
const draw = value => 60000 * (Array.isArray(value) ? rand(...value) : value);

export function createDirector(events, rt) {
  const { state, together, fights, own, joins, free, join, run, startParty, startDuel, turnEvil, runPair } = rt;
  const timers = events.timers = [];
  let on, here, last, ended = -Infinity;  // (on: the screen's mode, here: its row)
  const firstBugs = new Map();            // by mode: { elapsed, due }, from when somebody switched bugs on there until the first one came
  // Whether it comes at all in this mode of the screen.
  function comes(kind) {
    const verdict = !import.meta.companionsEmbed && screenMode.verdict;
    return verdict ? !EVENTS[kind] || verdict.isOn(on, EVENTS[kind]) : here.may[kind];
  }
  const clockOf = (kind, interval) => ({ kind, part: kind === 'party' || kind === 'ball' ? together : fights, last: -Infinity, elapsed: 0, interval });

  function finishOpening() {
    if (!events.opening) return;
    events.opening = null;
    for (const timer of timers) if (timer.pending && !timer.pending.record && timer.elapsed < timer.interval) {
      timer.pending.end();
      timer.pending = null;
      timer.until = null;
    }
  }

  events.reset = (mode, open) => {
    finishOpening();
    on = mode;
    here = row(mode);
    last = clockNow();
    const previous = timers.splice(0);
    for (const kind of kinds) if (comes(kind)) {
      const { first, every } = here.clocks[kind], was = previous.find(t => t.kind === kind);
      const interval = draw(!was && first || every);
      const timer = was ?? clockOf(kind);
      timer.elapsed = was ? was.elapsed / was.interval * interval : 0;
      timer.interval = interval;
      timers.push(timer);
    }
    events.opening = mode === 'wild' && open ? { due: new Set() } : null;
  };
  events.reset(modeOf(), true);

  if (!import.meta.companionsEmbed) Object.assign(events, {
    // As it begins: nothing has had any time yet.
    anew() { timers.length = 0; events.reset(modeOf(), true); },
    // The switches of the modes were changed. Only the clock of what was switched in the screen's mode changes: it goes with what was queued
    // for it, or it begins. noBugs: the modes that had bugs off until now.
    switched(noBugs) {
      for (const kind of kinds) {
        const i = timers.findIndex(timer => timer.kind === kind), timer = timers[i];
        if (timer && !comes(kind)) {
          timers.splice(i, 1);
          events.opening?.due.delete(kind);
          if (timer.pending && !timer.pending.record) timer.pending.end();
        } else if (!timer && comes(kind)) {
          const { after, every } = here.clocks[kind];
          timers.push(clockOf(kind, draw(after ?? every)));
          timers.sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
        }
      }
      if (!screenMode.verdict) firstBugs.clear();
      else for (const mode of order) {
        if (!rt.switches.isOn(mode, 'bugs')) firstBugs.delete(mode);
        else if (noBugs.includes(mode)) firstBugs.set(mode, { elapsed: 0, due: draw(row(mode).clocks.bug.after) });
      }
    },
    // Bugs have no clock. Only the first one is due at some time once they were switched on: the next turn of somebody who chases them.
    bugIsDue: me => { const first = firstBugs.get(modeOf(me)); return !!first && first.elapsed >= first.due; },
    bugCame(me) { firstBugs.delete(modeOf(me)); },
    firstBugs,
  });

  // Sleep and a visit home can postpone a start, but the clock runs.
  // Stop at the first possible cast until the kind is due.
  function players(kind, ready) {
    const choices = [];
    const verdict = !import.meta.companionsEmbed && screenMode.verdict;
    // (By the verdict each one's own switch for it says that, `can`. Who is hunted has none.)
    const fits = me => own(me) && !rt.staysAway(me) && (kind === 'party' || kind === 'evil' || !me.babies.length)
      && (verdict ? kind !== 'evil' || verdict.takesPart(me, 'evil', []) : row(modeOf(me)).may[kind]) && (!ready || joins(me));
    const first = { party: 'party.host', duel: 'fight.duel', ball: 'basketball.throw', evil: 'fight.evil' }[kind];
    for (const a of cast) {
      if (!fits(a) || !can(a, first, false) || ready && !why(a, first, [], null)) continue;
      if (kind === 'party') choices.push([a]);
      else for (const b of cast) {
        if (a === b || !fits(b)) continue;
        if (kind === 'duel' && !can(b, first, false) || kind === 'ball' && !can(b, 'basketball.catch', false)) continue;
        if (kind !== 'ball' && !mayBegin(a, b)) continue;
        if (ready && kind !== 'evil' && !why(a, first, [b], null)) continue;
        choices.push([a, b]);
        if (!ready || kind === 'evil') break;
      }
      if (!ready && choices.length) break;
    }
    return choices;
  }

  function tryStart(timer) {
    const { kind } = timer, ready = players(kind, true);
    if (!ready.length) return false;
    const [a, b] = pick(ready), h = timer.pending;
    const spend = visible => {
      if (h.over || h.record.over || timer.pending !== h) return;
      timer.last = clockNow();
      if (comes(kind)) timer.interval = draw(here.clocks[kind].every);
      timer.elapsed = 0;
      timer.until = timer.pending = null;
      h.visible = visible;
      if (visible) finishOpening();
      else events.opening?.due.delete(kind);
    };
    h.begin = () => spend(true);
    h.onEnd = () => {
      if (timer.pending === h) timer.pending = null;
      if (h.visible) ended = h.ended;
    };
    if (kind === 'party' && events.opening) events.opening.party = h;
    return h.start(() => {
      if (kind === 'party') return startParty(a, () => spend(false));
      if (kind === 'duel') return startDuel(a, b);
      if (kind === 'ball') return runPair(a, b, 'basketball.throw', together.code.basketball);
      return turnEvil(a);
    });
  }

  // Earlier choices stay in the race while their code arrives. A slow
  // download cannot take time from the two later attempts.
  function openWild(now, opening) {
    const { due } = opening;
    const count = cast.filter(me => own(me) && !rt.staysAway(me)).length;
    if (!count) return;
    if (!opening.queue) {
      opening.queue = [];
      if (pace.gatherings !== 'never') {
        if (count >= 3 && players('party', false).length) opening.queue.push('party');
        if (players('duel', false).length) opening.queue.push('duel');
      }
      if (cast.some(me => own(me) && can(me, 'pests'))) {
        pestsReady();
        opening.queue.push('bug');
      }
      opening.queue.push('own');
      opening.at = now;
      opening.limit = now + 20000;
    }
    while (opening.queue.length && (now >= opening.at || now >= opening.limit)) {
      due.add(opening.queue.shift());
      opening.at += 10000;
    }
  }

  function solo(opening, checkOnly = false) {
    if (opening.busy) return;
    const bug = opening.due.has('bug') && pestsReady();
    for (const me of cast) {
      if (!joins(me) || !me.anchor || doing(me)?.asked) continue;
      const own = opening.due.has('own') && ownWays(me).find(id => sizeOf(me, { id }) === 'big' && why(me, id, [], null));
      const id = own || (bug && can(me, 'pests') && why(me, 'bug', [], null) && 'bug');
      if (!id) continue;
      if (checkOnly) return true;
      if (run(me, { id, turn: true }, g => {
        if (opening !== events.opening) return;
        // A move can return without showing anything. Only a start that
        // survives until drawing wins the opening.
        opening.started = doing(me);
        return id === 'bug' ? aBug(g) : ability(id).idle(g);
      })) {
        opening.busy = me;
        opening.gen = me.gen;
        break;
      }
    }
  }

  events.drewOpening = () => {
    const r = events.opening?.started;
    if (r && !r.over && r.asker.alpha >= .5) finishOpening();
  };

  function schedule(now, paused, blocked) {
    // (However long the computer slept, that was one step.)
    const dt = !import.meta.companionsEmbed && screenMode.verdict ? Math.min(1000, now - last) : now - (last ?? now);
    last = now;
    events.reserved = false;
    if (paused) return;
    if (!import.meta.companionsEmbed) for (const [mode, first] of firstBugs) if (first.elapsed < first.due && cast.some(me => modeOf(me) === mode && own(me) && !rt.staysAway(me) && can(me, 'pests', false))) first.elapsed += dt;
    const opening = events.opening;
    if (opening && !blocked) {
      openWild(now, opening);
      if (opening.busy?.gen !== opening.gen || opening.busy?.idle) opening.busy = null;
    }
    if (pace.gatherings === 'never') { if (opening && !blocked) solo(opening); return; }
    const gap = here.clocks.gap * 60000;
    const due = [];
    for (const timer of timers) {
      timer.possible = !!players(timer.kind, false).length;
      if (!timer.possible) continue;
      timer.elapsed += dt;
      const forced = opening?.due.has(timer.kind);
      if (!forced && timer.elapsed < timer.interval) continue;
      if (!timer.pending || timer.pending.over) timer.pending = events.request(timer.kind);
      if (!timer.part.ready() || blocked || !forced && now - ended < gap) continue;
      if (timer.kind === 'party' || timer.kind === 'duel') {
        timer.until ??= now + 60000;
        if (here.much.alone && now < timer.until) events.reserved = true;
      }
      due.push(timer);
    }
    for (const timer of due.sort((a, b) => a.last - b.last)) {
      if (tryStart(timer)) { events.reserved = false; return; }
    }
    if (opening && !blocked) solo(opening);
  }

  function hunt(E, now, alive) {
    if (free(E) && (own(E) || rt.shown(E))) {
      run(E, { id: 'hunt', asked: E.evil.event?.asked }, g => fights.code.hunt(g, {
        victims: cast.filter(o => o !== E && joins(o, E) && why(E, 'hunt', [o], null)), ...rt.hunting,
      }));
    }
    if (!alive) return;
    for (const me of cast) {
      if (me === E || me === E.evil?.target || !joins(me) || now < (me.waryAt || 0)) continue;
      if (Math.abs(me.x - E.x) < 30 * env.S && Math.abs(me.y - E.y) < 12 * env.S &&
          bystander(me, 'aside') && why(me, { id: 'flee', by: E }, [E], null) &&
          run(me, { id: 'keepAway', by: E }, g => fights.code.keepAway(g, E))) me.waryAt = now + 5000;
    }
  }

  return now => {
    const alive = state.alive(), chat = state.chatOpen(), party = partyOn(), duel = duelOn();
    let paused = !alive || chat, blocked = false;
    for (const h of events.active) if (h.record && h.kind !== 'babies') {
      // The walk to a party spot can take longer than the whole opening.
      // Keep walking until another opening has a ready player.
      const opening = events.opening;
      if (!paused && opening?.party === h) {
        openWild(now, opening);
        const { due } = opening;
        const duelReady = due.has('duel') && fights.ready() && players('duel', true).length;
        if (duelReady || (due.has('bug') || due.has('own')) && solo(opening, true)) {
          due.delete('party');
          h.end();
          continue;
        }
      }
      blocked = true;
      if (!h.hunt && (h.kind !== 'evil' || !h.record.over)) paused = true;
    }
    if (party) for (const me of cast) {
      if (me !== party.host && free(me) && rt.joinsParty(me)) rt.joinParty(me, party);
    }
    if (duel && !party && alive) for (const me of cast) {
      if (joins(me) && bystander(me, 'pose') && !duel.fighters.includes(me)) join(me, 'watch', duel.fighters, g => fights.code.watch(g, duel));
    }
    for (const me of cast) if (me.evil) {
      blocked = true;
      const asked = me.evil.event?.asked;
      if (me.evil.event?.retiring) {
        if (doing(me)?.event !== me.evil.event && !duel) me.evil = null;
        continue;
      }
      if ((!asked && (!alive || !own(me))) ||
          (now > me.evil.until && (chat || party || duel || !free(me)) && doing(me)?.event !== me.evil.event)) me.evil = null;
      else if (!chat && !party && !duel && !rt.inGroup(me)) hunt(me, now, alive);
    }
    schedule(now, paused, blocked);
  };
}

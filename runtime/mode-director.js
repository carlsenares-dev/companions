// Each interval measures eligible play time. Only a start or a failed
// search for party space draws the next one.
import { can } from '../engine/catalog.js';
import { cast } from '../engine/companion.js';
import { clockNow, env, pick, rand } from '../engine/core.js';
import { pace } from '../engine/activity.js';
import { modeOf } from '../engine/modes.js';
import { MODES } from '../engine/mode-rules.js';
import { doing, why } from '../engine/records.js';
import { partyOn } from '../engine/party.js';
import { duelOn } from '../engine/duel.js';

const kinds = ['party', 'duel', 'ball', 'evil'];
const draw = value => 60000 * (Array.isArray(value) ? rand(...value) : value);

export function createDirector(events, rt) {
  const { state, together, fights, own, joins, free, join, run, startParty, startDuel, turnEvil, runPair } = rt;
  const row = MODES[modeOf()];
  const timers = kinds.filter(kind => row[kind]).map(kind => ({
    kind, part: kind === 'party' || kind === 'ball' ? together : fights,
    interval: draw(kind === 'party' && row.first || row[kind]), elapsed: 0, last: -Infinity,
  }));
  let last, ended = -Infinity;

  // Sleep and a visit home can postpone a start, but the clock runs.
  // Stop at the first possible cast until the kind is due.
  function players(kind, ready) {
    const choices = [];
    const fits = me => own(me) && !rt.staysAway(me) && (kind === 'party' || kind === 'evil' || !me.babies.length)
      && MODES[modeOf(me)][kind] && (!ready || joins(me));
    const first = { party: 'party.host', duel: 'fight.duel', ball: 'basketball.throw', evil: 'fight.evil' }[kind];
    for (const a of cast) {
      if (!fits(a) || !can(a, first) || ready && !why(a, first, [], null)) continue;
      if (kind === 'party') choices.push([a]);
      else for (const b of cast) {
        if (a === b || !fits(b)) continue;
        if (kind === 'duel' && !can(b, first) || kind === 'ball' && !can(b, 'basketball.catch')) continue;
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
      timer.interval = draw(row[kind]);
      timer.elapsed = 0;
      timer.until = timer.pending = null;
      h.visible = visible;
    };
    h.begin = () => spend(true);
    h.onEnd = () => {
      if (timer.pending === h) timer.pending = null;
      if (h.visible) ended = h.ended;
    };
    return h.start(() => {
      if (kind === 'party') return startParty(a, () => spend(false));
      if (kind === 'duel') return startDuel(a, b);
      if (kind === 'ball') return runPair(a, b, 'basketball.throw', together.code.basketball);
      return turnEvil(a);
    });
  }

  function schedule(now, paused, blocked) {
    const dt = now - (last ?? now);
    last = now;
    events.reserved = false;
    if (paused || pace.gatherings === 'never') return;
    const gap = row === MODES.wild ? 45000 : 300000;
    const due = [];
    for (const timer of timers) {
      if (!players(timer.kind, false).length) continue;
      timer.elapsed += dt;
      if (timer.elapsed < timer.interval) continue;
      if (!timer.pending || timer.pending.over) timer.pending = events.request(timer.kind);
      if (!timer.part.ready() || blocked || now - ended < gap) continue;
      if (timer.kind === 'party' || timer.kind === 'duel') {
        timer.until ??= now + 60000;
        if (row.turn && now < timer.until) events.reserved = true;
      }
      due.push(timer);
    }
    for (const timer of due.sort((a, b) => a.last - b.last)) {
      if (tryStart(timer)) { events.reserved = false; break; }
    }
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
          why(me, { id: 'flee', by: E }, [E], null) &&
          run(me, { id: 'keepAway', by: E }, g => fights.code.keepAway(g, E))) me.waryAt = now + 5000;
    }
  }

  events.timers = timers;
  return now => {
    const alive = state.alive(), chat = state.chatOpen(), party = partyOn(), duel = duelOn();
    let paused = !alive || chat, blocked = false;
    for (const h of events.active) if (h.record && h.kind !== 'babies') {
      blocked = true;
      if (!h.hunt && (h.kind !== 'evil' || !h.record.over)) paused = true;
    }
    if (party) for (const me of cast) {
      if (me !== party.host && free(me) && rt.joinsParty(me)) rt.joinParty(me, party);
    }
    if (duel && !party && alive) for (const me of cast) {
      if (joins(me) && !duel.fighters.includes(me)) join(me, 'watch', duel.fighters, g => fights.code.watch(g, duel));
    }
    for (const me of cast) if (me.evil) {
      blocked = true;
      const asked = me.evil.event?.asked;
      if ((!asked && (!alive || !own(me))) ||
          (now > me.evil.until && (chat || party || duel || !free(me)) && doing(me)?.event !== me.evil.event)) me.evil = null;
      else if (!chat && !party && !duel && !rt.inGroup(me)) hunt(me, now, alive);
    }
    schedule(now, paused, blocked);
  };
}

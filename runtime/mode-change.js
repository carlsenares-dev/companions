// A change belongs to this runtime. Keep requests, clocks and the first
// frame in the new mode together even when the host pauses drawing.
import { clockNow, tick } from '../engine/core.js';
import { cast, arrive } from '../engine/companion.js';
import { spotUnder } from '../engine/travel.js';
import { modeOf, order, screenMode } from '../engine/modes.js';
import { row, strictest, louder, pointerAllowed, pointerRecord } from '../engine/mode-rules.js';
import { doing, bystander } from '../engine/records.js';
import { working } from '../engine/pointer.js';
import { modeWeather } from './mode-weather.js';
import { props } from '../engine/stage.js';
import * as fx from '../engine/particles.js';

// What a person changed about the modes, where that counts (mode-verdict.js).
const inForce = () => !import.meta.companionsEmbed && screenMode.verdict;

function allowed(r) {
  const verdict = inForce();
  if (verdict && !r.trip) return verdict.goesOn(r);
  const mode = verdict ? modeOf(r.asker) : strictest(r.runs.keys()), { may, travel } = row(mode);
  if (r.trip) {
    let { limit } = travel;
    if (limit === 'big') return true;
    if (!verdict) for (let parent = r.outer; parent; parent = parent.outer)
      if (parent.size && louder(limit, parent.size)) limit = parent.size;
    return !louder(r.trip.size, limit) && (limit !== 'small' || r.trip.near || r.trip.step);
  }
  return r.id === 'pointer' ? pointerAllowed(mode, r.size) : !louder(r.size, may.largest);
}

function permitted(h) {
  if (h.asked) return true;
  const verdict = inForce();
  if (verdict) return takesPart(verdict, h, h.parent ?? null) && h.members().every(me => isGuest(h, me) || takesPart(verdict, h, me));
  return h.hunt || row(strictest(h.members(), true)).may[h.kind];
}
const EVENTS = { party: 'parties', duel: 'fights', evil: 'evil' };
// me: one of those in it. null: nobody is yet, so it's only the screen's mode that says something.
function takesPart(verdict, h, me) {
  const event = h.hunt && me === h.parent ? 'evil' : EVENTS[h.kind];
  if (!me) return !event || verdict.isOn(modeOf(), event);
  if (!event) return verdict.may(me, h.kind === 'babies' ? 'babies' : me === h.parent ? 'basketball.throw' : 'basketball.catch', false);
  return verdict.takesPart(me, event, event === 'evil' && me !== h.parent ? [] : undefined);
}
// Somebody at a party or helping in a duel, which goes on without them.
const isGuest = (h, me) => (h.kind === 'party' ? me !== h.parent : h.kind === 'duel' && !!h.duel && !h.duel.fighters.includes(me));

export function changes(events, rt) {
  const seen = new WeakMap();
  const pointerKey = 'pointer.calm';
  events.pointerCalm = rt.store.get(pointerKey, '');
  const weather = rt.weather?.follow(modeWeather, me => { stop(me); rt.restoreHit(me, me.gen); });
  let told = false;                        // somebody has said what was changed about the modes
  function remember(now) {
    for (const me of cast) {
      if (!me.held && me.alpha >= .5) seen.set(me, { x: me.x, y: me.y - me.jump + me.bob });
      const nap = me.napState;
      // Preparation (including a shared approach) can outlast the deadline.
      // Once asleep the normal wake script takes care of leaving the bed.
      if (nap?.wild && (me.sleeping || now >= nap.wakeAt && !me.held)) {
        nap.wild = false;
        if (!me.sleeping) stop(me);
      }
    }
  }

  function stop(me) {
    if (me.held || me.riding || me.atHome || rt.visitors.has(me)) return;
    // (Out of an animation with things in it: it is where its feet were seen then.)
    const amid = !import.meta.companionsEmbed && me.around;
    if (amid) amid.end();
    const point = amid ? { x: me.x, y: me.y } : seen.get(me) ?? { x: me.x, y: me.y - me.jump + me.bob };
    const by = clockNow() + 2000;
    rt.run(me, 'stop', async g => {
      Object.assign(me, point, { anchor: null, inLeap: null, rot: 0, rotAround: 'feet', tint: null });
      const start = clockNow(), span = Math.min(1500, by - start);
      for (;;) {
        const to = rt.under(me);
        const t = span <= 0 ? 1 : Math.min(1, (clockNow() - start) / span);
        if (to.g.y - me.y <= 2 || t >= 1) { arrive(me, spotUnder(me, to)); return; }
        me.moving = true;
        me.y = Math.max(me.y, point.y + (to.g.y - point.y) * t);
        await tick(g);
      }
    }, { snap: false });
  }

  function cutRun(me, n) {
    for (let r = doing(me); r; r = r.outer) if (r.things) for (const p of r.things) {
      if (p.kind === 'giant') p.end();
      else props.delete(p);
    }
    if (me.playingPointer) {
      me.pointerCut = n;
      me.playingPointer = false;
      me.hurry = false;
    }
    stop(me);
  }

  function cutPointers(cut) {
    let stopped = false;
    for (const me of cast) {
      const r = pointerRecord(doing(me));
      if (!r || !cut(me)) continue;
      cutRun(me, me.gen);
      stopped = true;
    }
    return stopped;
  }

  function setPointer(next, received = false) {
    const calm = next?.calm;
    if (typeof calm !== 'string') return;
    const wasOn = events.pointerCalm === 'on';
    events.pointerCalm = calm;
    if (!received) rt.store.set(pointerKey, calm);
    if (wasOn && calm !== 'on') {
      events.revision++;
      if (cutPointers(me => modeOf(me) === 'ambient')) fx.clear();
    }
  }

  // A trip may have been decided before standing up, or substituted
  // after its original way failed to open.
  function beforeWay(r) {
    if (r.trip.rescue || allowed(r)) return true;
    for (let p = r; p; p = p.outer) if (p.asked || p.event || ['moveOn', 'leave', 'enter', 'fall'].includes(p.id)) return true;
    stop(r.asker);
    return false;
  }

  const chainOf = me => { const chain = []; for (let r = doing(me); r; r = r.outer) chain.unshift(r); return chain; };
  // Whatever goes on now although it isn't allowed: that began some other way, and no change of a switch ends it. (Only where what a person
  // changed about the modes counts, before or after: until then a change ends all that isn't allowed in the new mode.)
  function refused(only) {
    const those = new Set();
    for (const h of events.active) if (!permitted(h)) those.add(h);
    for (const me of only ? [only] : cast) {
      for (const r of chainOf(me)) if (!allowed(r)) those.add(r);
      if (me.napState && !naps(me)) those.add(me.napState);
    }
    return those;
  }
  const naps = me => inForce() ? inForce().may(me, 'nap', false) : row(modeOf(me)).may.naps;

  // Ends what is louder than allowed now, in what everybody does or (`only`) in what this one takes part in. Gently, what they are
  // in the middle of may finish. wakes: naps end soon, too. before: what was refused already, where that is known. edit: the modes are the
  // same, only what is switched on in them isn't. Answers whether anything was cut off.
  function quiet(only, { gently = false, wakes, before, edit = false }) {
    // Passive effects can outlive a turn. Only their own cleanup may
    // restore what is still in place, even on a gentle change.
    if (!edit) for (const p of props) {
      const wearer = p.kind === 'worn' ? p.me : p.kind === 'duck' && p.on;
      if (wearer && (!only || wearer === only) && !bystander(wearer, 'pose')) props.delete(p);
    }
    const cuts = new Map();
    for (const h of events.active) {
      if (only && !h.members().includes(only)) continue;
      if (permitted(h)) { if (before && !h.asked) leaveOut(h, only); continue; }
      if (before?.has(h)) continue;
      if (!gently || !h.record || rt.runs.get(h.parent)?.acting?.n !== h.parent.gen && !h.record.over) h.end();
      else if (h.kind === 'evil') h.retiring = true;
    }
    for (const me of only ? [only] : cast) {
      if (!edit && !bystander(me, 'look')) me.restoreGaze?.();
      if (!edit && !bystander(me, 'pose')) me.look.coat?.remove?.();
      if (!edit && !bystander(me, 'wake') && (me.wakeRequest === 'noise' || me.wakeRequest?.invited?.has(me))) me.wakeRequest = false;
      if (me.held || me.riding || rt.visitors.has(me) || rt.shown(me)) continue;
      if (me.napState && !doing(me)?.asked) {
        if (before ? !naps(me) && !before.has(me.napState) : wakes) {
          const nap = me.napState;
          nap.wild = !me.sleeping;
          nap.wakeAt = Math.min(nap.wakeAt ?? Infinity, clockNow() + 5000);
        }
        continue;
      }
      const chain = chainOf(me);
      if (!edit && chain.some(r => r.kind === 'crossing' && (!row(modeOf(me)).travel.leaves || !allowed(r)) ||
          r.kind === 'arriving' && row(modeOf(me)).travel.limit !== 'big' ||
          r.id === 'watch' && !bystander(me, 'pose') ||
          (r.id === 'keepAway' || r.id === 'makeRoom') && !bystander(me, 'aside'))) {
        stop(me);
        continue;
      }
      if (me.idle && !edit) me.restAgain = true;
      if (chain.some(r => r.asked || r.event || r.trip?.rescue) ||
          ['leave', 'enter', 'return', 'moveOn', 'fall', 'scene'].includes(chain[0]?.id)) continue;
      if (gently && rt.runs.get(me).acting?.n === me.gen) continue;
      for (const r of chain) if (!before?.has(r) && !allowed(r)) {
        for (const [member, n] of r.runs) cuts.set(member, n);
        break;
      }
    }
    for (const [me, n] of cuts) if (me.gen === n) cutRun(me, n);
    return cuts.size > 0;
  }

  // A guest who isn't to take part any more goes, and one who was asked along isn't.
  function leaveOut(h, only) {
    for (const me of h.invited) if ((!only || me === only) && me.wakeRequest === h && !takesPart(inForce(), h, me)) me.wakeRequest = false;
    for (const [me, { g }] of h.tokens) if ((!only || me === only) && g.n === me.gen && isGuest(h, me) && !takesPart(inForce(), h, me)) stop(me);
  }

  function change(mode, { gently = false } = {}) {
    if (events !== screenMode.events || !order.includes(mode)) return false;
    if (mode === modeOf()) return true;
    const before = inForce() ? refused() : undefined;
    screenMode.mode = mode;
    events.revision++;
    events.reserved = false;
    events.reset(mode, !gently);
    weather?.(mode);
    const cut = quiet(null, { gently, wakes: mode === 'wild', before });
    let overlap = false;
    if (!gently && mode === 'ambient') {
      let first = true;
      overlap = cutPointers(() => { const keep = first; first = false; return !keep; });
    }
    if (cut || overlap) fx.clear();
    rt.emit('mode', mode);
    return true;
  }
  Object.assign(events, {
    remember, change, stop, beforeWay, revision: 0, setPointer,
    // This one goes by another mode than before (runtime/chosen-modes.js), and the screen by the same. before: refused(me), from before that.
    ...(!import.meta.companionsEmbed && { refused: me => (inForce() ? refused(me) : undefined), changeOne(me, { gently = false, before } = {}) {
      if (events !== screenMode.events || !cast.includes(me)) return;
      events.revision++;
      let cut = quiet(me, { gently, wakes: modeOf(me) === 'wild', before });
      // (With one in Ambient only one of them plays with the pointer.)
      const plays = o => !!pointerRecord(doing(o));
      if (!gently && modeOf(me) === 'ambient' && cast.some(o => o !== me && plays(o))) cut = cutPointers(o => o === me) || cut;
      if (cut) fx.clear();
    } }),
    // What a person changed about the modes, all of it at once (mode-verdict.js). Said before anything was to be seen, it is how it begins.
    ...(!import.meta.companionsEmbed && { setModes(saved, how) {
      const { isOn, set } = rt.switches, first = !told && !rt.begun(), noBugs = order.filter(mode => !isOn(mode, 'bugs'));
      const change = () => set(saved, how), counted = !!inForce(), before = first ? null : refused();
      told = true;
      if (weather) weather(modeOf(), change, first); else change();
      if (first) { events.anew(); return; }
      if (!inForce() && !counted) return;                        // (the settings from before count, as they did)
      events.revision++;
      events.reserved = false;
      events.switched(noBugs);
      if (quiet(null, { edit: true, before })) fx.clear();
    } }),
    pointerOptions: () => ({ pointer: { calm: events.pointerCalm } }),
    pointerInput(now) {
      if (working(now)) cutPointers(me => modeOf(me) === 'ambient');
    },
    relay: {
      readPointer(snapshot) {
        rt.checkLive();
        setPointer(snapshot, true);
        rt.emit('change', { type: 'options' });
      },
    },
  });
}

// A change belongs to this runtime. Keep requests, clocks and the first
// frame in the new mode together even when the host pauses drawing.
import { clockNow, tick } from '../engine/core.js';
import { cast, arrive } from '../engine/companion.js';
import { spotUnder } from '../engine/travel.js';
import { modeOf, order, screenMode } from '../engine/modes.js';
import { MODES, strictest, louder, pointerAllowed, pointerRecord } from '../engine/mode-rules.js';
import { doing, bystander } from '../engine/records.js';
import { working } from '../engine/pointer.js';
import { modeWeather } from './mode-weather.js';
import { props } from '../engine/stage.js';
import * as fx from '../engine/particles.js';

function allowed(r) {
  const mode = strictest(r.runs.keys()), row = MODES[mode];
  if (r.trip) {
    if (row.largest === 'big') return true;
    let limit = row.largest;
    for (let parent = r.outer; parent; parent = parent.outer)
      if (parent.size && louder(limit, parent.size)) limit = parent.size;
    return !louder(r.trip.size, limit) && (limit !== 'small' || r.trip.near);
  }
  return r.id === 'pointer' ? pointerAllowed(mode, r.size) : !louder(r.size, row.largest);
}

function permitted(h) {
  if (h.asked || h.hunt) return true;
  const row = MODES[strictest(h.tokens.keys(), true)];
  return !!row[h.kind];
}

export function changes(events, rt) {
  const seen = new WeakMap();
  const pointerKey = 'pointer.calm';
  events.pointerCalm = rt.store.get(pointerKey, '');
  const weather = rt.weather?.follow(modeWeather, me => { stop(me); rt.restoreHit(me, me.gen); });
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
    const point = seen.get(me) ?? { x: me.x, y: me.y - me.jump + me.bob };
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

  function change(mode, { gently = false } = {}) {
    if (events !== screenMode.events || !order.includes(mode)) return false;
    if (mode === modeOf()) return true;
    screenMode.mode = mode;
    events.revision++;
    events.reserved = false;
    events.reset(mode, !gently);
    weather?.(mode);
    // Passive effects can outlive a turn. Only their own cleanup may
    // restore what is still in place, even on a gentle change.
    for (const p of props) {
      const wearer = p.kind === 'worn' ? p.me : p.kind === 'duck' && p.on;
      if (wearer && !bystander(wearer, 'pose')) props.delete(p);
    }
    const cuts = new Map();
    for (const h of events.active) {
      if (permitted(h)) continue;
      if (!gently || !h.record || rt.runs.get(h.parent)?.acting?.n !== h.parent.gen && !h.record.over) h.end();
      else if (h.kind === 'evil') h.retiring = true;
    }
    for (const me of cast) {
      if (!bystander(me, 'look')) me.restoreGaze?.();
      if (!bystander(me, 'pose')) me.look.coat?.remove?.();
      if (!bystander(me, 'wake') && (me.wakeRequest === 'noise' || me.wakeRequest?.invited?.has(me))) me.wakeRequest = false;
      if (me.held || me.riding || rt.visitors.has(me) || rt.shown(me)) continue;
      if (me.napState && !doing(me)?.asked) {
        if (mode === 'wild') {
          const nap = me.napState;
          nap.wild = !me.sleeping;
          nap.wakeAt = Math.min(nap.wakeAt ?? Infinity, clockNow() + 5000);
        }
        continue;
      }
      const chain = [];
      for (let r = doing(me); r; r = r.outer) chain.unshift(r);
      if (chain.some(r => r.kind === 'crossing' && (modeOf(me) === 'ambient' || !allowed(r)) ||
          r.kind === 'arriving' && MODES[modeOf(me)].largest !== 'big' ||
          r.id === 'watch' && !bystander(me, 'pose') ||
          (r.id === 'keepAway' || r.id === 'makeRoom') && !bystander(me, 'aside'))) {
        stop(me);
        continue;
      }
      if (me.idle) me.restAgain = true;
      if (chain.some(r => r.asked || r.event || r.trip?.rescue) ||
          ['leave', 'enter', 'return', 'moveOn', 'fall', 'scene'].includes(chain[0]?.id)) continue;
      if (gently && rt.runs.get(me).acting?.n === me.gen) continue;
      for (const r of chain) if (!allowed(r)) {
        for (const [member, n] of r.runs) cuts.set(member, n);
        break;
      }
    }
    for (const [me, n] of cuts) if (me.gen === n) cutRun(me, n);
    let overlap = false;
    if (!gently && mode === 'ambient') {
      let first = true;
      overlap = cutPointers(() => { const keep = first; first = false; return !keep; });
    }
    if (cuts.size || overlap) fx.clear();
    rt.emit('mode', mode);
    return true;
  }
  Object.assign(events, {
    remember, change, stop, beforeWay, revision: 0, setPointer,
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

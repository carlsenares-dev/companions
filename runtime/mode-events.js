// A request owns no turn until the runs start. Its record owns the turn,
// and each invitation borrows that same turn with a token of its own.
import { clockNow, isCurrent, putSince } from '../engine/core.js';
import { changes } from './mode-change.js';
import { createDirector } from './mode-director.js';
import { screenMode } from '../engine/modes.js';
import { doing, bystander } from '../engine/records.js';
import { props } from '../engine/stage.js';
import { resetPose, setShape, snapShape, scaleOf, spotScale } from '../engine/companion.js';
import { takeOff } from '../engine/look-over.js';
import { duelEnds } from '../engine/duel.js';
import { partyEnds } from '../engine/party.js';
import * as fx from '../engine/particles.js';

const kinds = new Map([
  ['party.host', 'party'], ['party.join', 'party'], ['basketball.throw', 'ball'], ['basketball.catch', 'ball'],
  ['fight.duel', 'duel'], ['fight.ultra', 'duel'], ['fight.evil', 'evil'], ['babies', 'babies'],
]);

export function createEvents(goOn) {
  const active = new Set();
  let starting;

  function request(kind, asked = false) {
    const tokens = new Map(), things = new Set(), layers = [], invited = new Set();
    const h = {
      kind, asked, tokens, things, layers, invited, record: null, over: false, ended: null,
      start(begin) {
        if (h.over) return false;
        const before = starting;
        starting = h;
        try { return begin(); }
        finally { starting = before; if (!h.record) finish(); }
      },
      releaseTurn(owner) {
        for (const me of tokens.keys()) {
          for (let r = doing(me); r && r !== owner; r = r.outer)
            if (r.turn === owner.turn) r.turn = undefined;
        }
      },
      unused() { if (!h.record) finish(); },
      invite(me) {
        if (me.wakeRequest || !bystander(me, 'wake')) return;
        me.wakeRequest = h;
        invited.add(me);
      },
      end() {
        if (h.over) return;
        finish();
        if (!h.record) return;
        const { duel, party, parent } = h;
        const here = [...tokens.values()].filter(owns);
        if (party) { party.on = false; partyEnds(party); }
        if (duel) {
          duel.cancelled = duel.stop = duel.over = true;
          duelEnds(duel);
          if (duel.ultra) {
            duel.ultra.on = false;
            duel.ultra.released = true;
            duel.ultra.spectators.clear();
          }
          if (duel.help) duel.help.closed = true;
          duel.undo?.();
        }
        if (kind === 'evil') {
          if (parent.evil?.event === h) parent.evil = null;
          h.fight?.end();
        }
        for (const [me, layer] of layers) takeOff(me, layer);
        for (const { g, g: { me }, point, form } of here) {
          if (!isCurrent(g) || me.held) continue;
          if (me.hosting === g) me.hosting = null;
          if (!putSince(g)) {
            const feet = point ?? { x: me.x, y: me.y - me.jump + me.bob };
            Object.assign(me, feet);
            if (me.jump || me.moving || me.carrier) me.anchor = null;
            if (!me.anchor) me.inLeap = { y: feet.y, pace: 0 };
          }
          resetPose(me);
          me.pose.form = form;
          Object.assign(me, { jump: 0, bob: 0, tint: null, carrier: null, sink: 0, nextMorph: 0,
            alpha: me.atHome ? 0 : 1, dancing: false, hurry: false, speaker: null, stand: null });
          me.s = me.anchor ? spotScale(me, me.anchor) : scaleOf(me);
          setShape(me, 'normal');
          snapShape(me);
          if (!me.anchor && !me.atHome) screenMode.events.stop(me); else goOn(me);
        }
        for (const p of things) {
          if (p.kind === 'giant') p.end();
          props.delete(p);
        }
        fx.clear();
        if (kind === 'babies') for (const b of parent.babies.slice()) if (b.event === h) {
          parent.babies.splice(parent.babies.indexOf(b), 1);
          fx.puff(b.c.x, b.c.y - b.c.jump, b.c.s);
        }
      },
    };
    function finish() {
      if (h.over) return;
      h.over = true;
      h.ended = clockNow();
      active.delete(h);
      for (const me of invited) if (me.wakeRequest === h) me.wakeRequest = false;
      if (kind === 'babies') for (const { g } of tokens.values()) if (g.event === h) delete g.event;
      h.onEnd?.();
    }
    h.finish = finish;
    // Who takes part in it now. A guest who left a party has no say in it any more; the other kinds end with any of theirs.
    h.members = () => [...tokens].filter(([me, member]) => kind !== 'party' || me === h.parent || owns(member)).map(([me]) => me);
    active.add(h);
    return h;
  }

  function owns({ g, record }) {
    return isCurrent(g) && (!record.over || record === record.event.record && ['ball', 'duel'].includes(record.event.kind));
  }

  function opened(record, gs, decision) {
    const { id, asker, by } = record;
    let h = decision.owner?.event ?? record.outer?.event;
    if (id === 'hunt' || id === 'keepAway' || id === 'flee') h = by.evil?.event;
    if (h) {
      if (h.over || !record.outer && h.record?.over && h.kind !== 'evil') return;
      record.event = h;
      if (record.outer?.event === h) return;
    } else {
      const kind = kinds.get(id);
      if (!kind || id === 'party.join' && !starting) return;
      h = starting ?? request(kind, record.asked);
      if (!starting && kind === 'duel' && asker.evil?.event) {
        h.hunt = true;
        asker.evil.event.fight = h;
      }
      record.event = h;
      if (!h.record) {
        h.record = record;
        h.parent = asker;
      }
    }
    for (const g of gs) {
      g.event = h;
      if (h.record !== record && ['duel', 'party'].includes(h.kind)) record.turn = h.record.turn;
      h.tokens.set(g.me, { g, record, form: g.me.pose.form });
    }
  }

  // Capture the last visible feet, including those of a rider or captive.
  function drawn() {
    screenMode.events.remember(clockNow());
    screenMode.events.drewOpening();
    for (const h of active) {
      if (!h.record) continue;
      if (h.duel && !h.visible) h.begin?.();
      for (const [me, member] of h.tokens) if (owns(member) && me.alpha >= .5 && !me.held)
        member.point = { x: me.x, y: me.y - me.jump + me.bob };
      if (!h.record.over) continue;
      if (h.kind === 'evil' && (h.parent.evil?.event === h || h.fight && !h.fight.over)) continue;
      if (h.kind === 'babies' && h.parent.babies.some(b => b.event === h)) continue;
      h.finish();
    }
  }
  return screenMode.events = {
    active, request, opened, drawn,
    direct(rt) { changes(this, rt); return createDirector(this, rt); },
    get waiting() { return this.reserved && !starting; },
    show(key) { const kind = kinds.get(key); return kind && request(kind, true); },
    put(p, by) {
      // The bed duel's last loose blocks can outlive its own undo.
      if (p.kind === 'bedbreaks') by = p.me;
      if (!by) return;
      const r = doing(by);
      if (r?.event) r.event.things.add(p);
      else if (r) (r.things ??= new Set()).add(p);
    },
    destroy() {
      for (const h of active) h.end();
      screenMode.events = null;
    },
  };
}

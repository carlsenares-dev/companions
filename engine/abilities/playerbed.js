// How the player skins sleep: in a bed they have in their pocket, seen from the front. Some nights it's their fort instead
// (playerfort.js). And when they aren't the only ones who are tired, it isn't only for them: they share it with
// one who's near (playerbedshare.js), or give another one to somebody asleep on the bare ground
// (playerbedgift.js).
//
// The bed is a thing of its own (playerbedparts.js), and what happens in it is in playerbedtime.js. Here is only which night it is.

import { admit, during, isCurrent, tick } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { can } from '../catalog.js';
import { another } from './another.js';
import { bedOfOne, roomOf, roomFor } from './playerbedparts.js';
import { inBed, goToBed, lies, getUp, standsUp, snoresAt, bedOf, ownBed } from './playerbedtime.js';
import { guestFor, asks } from './playerbedshare.js';
import { sleeperFor, give } from './playerbedgift.js';
import { fort, fortSpot } from './playerfort.js';
import { undress } from './playerarmor.js';
import { walkOver } from './pond.js';

const SHARE = 1 / 2;              // so many nights it shares its bed, where somebody is near who fits
const FORT = 1 / 3;               // so often its first night alone is in its fort, where there's room; after that, bed and fort take turns
const inFort = new WeakSet();     // who sleeps in one tonight

export default {
  label: 'Pocket bed',
  bed: true,                      // (that gives it the switch "Sleeps in bed")
  sleep: {
    // With that switched off it sleeps as one without a way of its own, sitting, with its cap on. (bed: true asks for the bed all the same.)
    tonight: (me, how) => (how?.bed === true || can(me, 'bed')) && !!admit(me, 'bed'),
    zeds: me => { const bed = bedOf(me); return bed ? snoresAt(bed) : !!inFort.has(me) && fort.sleep.zeds(me); },
    async fallAsleep(g, { awake } = {}) {
      const me = g.me, asked = !me.napping;             // (asked for a nap, it shows its bed, and asked again its fort)
      inFort.delete(me);
      if (!isCurrent(g)) await tick(g);                 // (somebody has just taken it along into theirs)
      if (!me.anchor) return;
      standHere(me);
      setShape(me, 'normal', 'front');
      // Is somebody going to sleep on the bare ground? Or is there one to share with?
      const other = asked ? null : sleeperFor(me), guest = asked || other || Math.random() >= SHARE ? null : guestFor(me);
      if (guest && asks(me, guest, awake)) await tick(g);                                       // (here this run ends)
      if (me.over) await undress(g);
      const place = me.anchor && roomFor(me, ...roomOf(bedOfOne()));
      const night = another(me, 'playerbed', asked || other ? { bed: 1, fort: 0 } : { fort: FORT, bed: 1 - FORT }, where => (where === 'bed' ? !!place : !other && !!fortSpot(me)));
      const big = night === 'fort', spot = night === 'bed' && place;
      // (Where there's no room for a bed either, it's the smallest fort there is.)
      if (!spot || !await walkOver(g, spot.ledge, spot.x)) { inFort.add(me); await fort.sleep.fallAsleep(g, { small: !big }); return; }
      setShape(me, 'normal', 'front');
      const bed = ownBed(me, spot.ledge, bedOfOne(me.face < 0 ? -1 : 1));
      await inBed(g, bed, g => goToBed(g, bed, other && (g => during(g, { id: 'giveBed', turn: true }, () => give(g, bed, other), [other]))));
      bed.calm = true;
    },
    sleeping(me, now) {
      const bed = bedOf(me);
      if (!bed && inFort.has(me)) fort.sleep.sleeping(me, now); else lies(me, bed);
    },
    async wakeUp(g) {
      const bed = bedOf(g.me);
      if (bed) { await inBed(g, bed, g => getUp(g, bed)); return; }
      if (inFort.has(g.me)) { g.me.jump = 0; await fort.sleep.wakeUp(g); } else standsUp(g.me);
    },
    cutShort(me) { const bed = bedOf(me); if (bed?.by === me && !bed.sleepers) bed.breaks(); },
  },
};

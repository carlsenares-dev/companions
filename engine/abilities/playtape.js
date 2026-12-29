// Playing a song (Mixtape): play lights up, its reels turn and notes float up. Side A is for dancing,
// a quick beat with its arms going up in turns; side B is slow, for swaying with your eyes shut, a
// heart now and then. Friends standing about free move along where they are. At the end of the side
// it goes clunk and turns itself over, so next time it's the other side's turn.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has.
// play() is the whole song with every run token (its own first), for the gallery.

import { wait, animate, chance, isCurrent } from '../core.js';
import { clockNow } from '../clock.js';
import { cast, setShape, pulse } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { sideOf, signProp, runReels, note, flipOver } from './tapereels.js';

const AGAIN = 5 * 60000;         // ms between songs played for friends, at the screen's normal pace
const MOST = 3;                  // friends who dance along, at most
const NEAR = 90;                 // ...from this near (its pixels)
const SONGS = { A: { beat: 470, beats: 12, reels: 9 }, B: { beat: 1050, beats: 6, reels: 4 } };

// One beat for anyone: a little bounce on side A, a sway to one side and back on side B.
async function move(g, side, k, own) {
  const me = g.me, p = me.pose, { beat } = SONGS[side], dir = k % 2 ? 1 : -1;
  if (own && side === 'A') { p.armL = k % 2 ? 'up' : 'side'; p.armR = k % 2 ? 'side' : 'up'; }
  await animate(beat, g, t => {
    if (side === 'A') {
      me.jump = 4 * 2.2 * me.s * Math.min(1, t * 1.5) * (1 - Math.min(1, t * 1.5));
      me.rot = dir * 0.09 * Math.sin(Math.PI * t);
    } else {
      me.rot = dir * 0.11 * Math.sin(Math.PI * t);
      me.jump = 0.6 * me.s * Math.sin(Math.PI * t);
    }
  });
}
const still = me => { me.jump = 0; me.rot = 0; Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' }); };

// A friend moving along from when it hears it until the song is over.
async function alongWith(g, song) {
  const me = g.me;
  try {
    standHere(me);
    me.pose.eyes = song.me.x > me.x ? 'right' : 'left';
    while (song.beat < 1) await wait(60, g);
    if (song.side === 'B') me.pose.eyes = 'closed';
    for (let k = song.beat; song.on; k++) await move(g, song.side, k, false);
  } finally { still(me); }
}

export async function play([g, ...friends]) {
  const me = g.me, p = me.pose, side = sideOf(me), { beat, beats, reels: speed } = SONGS[side];
  standHere(me);
  setShape(me, 'normal', 'front');
  const song = { me, side, on: true, beat: 0 }, reels = runReels(g, 0);
  let sign = null;
  const dancing = friends.map(f => alongWith(f, song).catch(() => {}));
  try {
    sign = signProp(me, 'play');
    pulse(me, 'squash');
    await wait(650, g);
    props.delete(sign); sign = null;
    reels.rate = speed;
    p.eyes = side === 'B' ? 'closed' : 'center';
    for (let k = 0; k < beats; k++) {
      song.beat = k + 1;
      note(me, { slow: side === 'B' });
      if (side === 'B' && k % 2) fx.heart(me.x + 6 * me.s, me.y - 14 * me.s, me.s);
      await move(g, side, k, true);
    }
    // The end of the side: clunk, and over it turns.
    song.on = false;
    reels.stop();
    still(me);
    sign = signProp(me, 'stop');
    pulse(me, 'squash');
    await wait(520, g);
    props.delete(sign); sign = null;
    await animate(110, g, t => { me.jump = 2.5 * me.s * t; });
    await flipOver(g);
    await animate(110, g, t => { me.jump = 2.5 * me.s * (1 - t); });
    pulse(me, 'squash');
    await wait(300, g);
    await Promise.all(dancing);
    for (const f of friends) if (isCurrent(f) && chance(0.7)) fx.heart(f.me.x, (f.me.bbox?.t ?? f.me.y - 10 * f.me.s) - f.me.s, f.me.s);
  } finally {
    song.on = false;
    reels.stop();
    if (sign) props.delete(sign);
    still(me);
  }
}

export default {
  label: 'Plays song',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.playedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)).slice(0, MOST) : [];
    if (friends.length && hooks.playWith?.(me, friends, play, { alone: true })) { me.playedAt = clockNow(); return; }   // together from here
    await play([g]);
  },
};

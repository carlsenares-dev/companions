// A quiet ringing call: both companions answer from their own spots, wave and trade reactions.
import { clockNow } from '../clock.js';
import { wait, isCurrent } from '../core.js';
import { cast, setShape } from '../companion.js';
import { hooks, standHere, lookAround, wave } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import { stoppable } from '../pointer.js';
import { free } from './company.js';
import { friendNow } from './bitride.js';
import { reaction } from './teamsreact.js';
import { callControl, status, THUMB, HEART } from './teamsui.js';

const AGAIN = 3 * 60000;

export async function callFriend([own, visitor]) {
  const me = own.me, friend = visitor.me;
  standHere(me); standHere(friend);
  if (!me.anchor || !friend.anchor) return;
  // Either participant being picked up, removed or losing its surface ends the call at once.
  const gone = () => !me.anchor || !friend.anchor;
  const g = stoppable(own, () => !isCurrent(visitor) || gone());
  const other = stoppable(visitor, () => !isCurrent(own) || gone());
  const controls = [callControl(me), callControl(friend)], dots = [status(me, 'busy')];
  // Useful to a host's diagnostics too: an accepted call really includes this companion.
  me.teamsCalling = friend.design.id; friend.teamsCalling = me.design.id;
  try {
    for (const o of [me, friend]) setShape(o, 'normal', 'front');
    me.pose.eyes = friend.x > me.x ? 'right' : 'left';
    await wait(1100, g);
    friend.pose.eyes = me.x > friend.x ? 'right' : 'left'; friend.pose.armR = 'up';
    await wait(450, other);
    for (const c of controls) { c.ringing = false; c.connected = true; }
    await Promise.all([wave(g), wave(other)]);
    await say(g, "You're on mute!", 1300);
    friend.pose.armR = 'up'; await wait(280, other);
    await say(other, 'Hi!', 850);
    for (const c of controls) props.delete(c);
    await Promise.all([reaction(g, THUMB), reaction(other, HEART)]);
    dots[0].state = 'available';
    await wait(650, g);
  } finally {
    for (const prop of [...controls, ...dots]) props.delete(prop);
    for (const token of [own, visitor]) {
      const o = token.me;
      delete o.teamsCalling;
      if (isCurrent(token)) Object.assign(o.pose, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  }
}

export default {
  label: 'Calls a friend',
  partners: ['discord'],
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.teamsCalledAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && !g.together) {
      // Show me brings Disco. Wait for that visitor and put it first even with nearer bystanders.
      const selected = !me.idle ? await friendNow(g, 'discord') : null;
      const friends = cast.filter(o => free(me, o) && (!me.idle || Math.hypot(o.x - me.x, o.y - me.y) < 900));
      friends.sort((a, b) => (a === selected ? -1 : b === selected ? 1 : Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)));
      for (const friend of friends) {
        if (hooks.playWith?.(me, [friend], callFriend)) { me.teamsCalledAt = clockNow(); return; }
      }
    }
    const phone = callControl(me);
    try { await wait(1100, g); props.delete(phone); await lookAround(g); }
    finally { props.delete(phone); }
  },
};

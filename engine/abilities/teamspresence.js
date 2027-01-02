// Available, Busy, Away. Sleeping is a quiet yellow Away clock in the icon's corner.
import { wait } from '../core.js';
import { setShape, sitsToSleep } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { status } from './teamsui.js';

export default {
  label: 'Changes status',
  size: 'small',
  async idle(g) {
    const me = g.me;
    standHere(me); setShape(me, 'normal', 'front');
    const dot = status(me, 'available');
    try {
      me.pose.armR = 'reach'; await wait(750, g);
      dot.state = 'busy'; me.pose.armL = me.pose.armR = 'crossed'; await wait(1100, g);
      dot.state = 'away'; me.pose.armL = me.pose.armR = 'side'; me.pose.eyes = 'closed'; await wait(1000, g);
      dot.state = 'available'; me.pose.eyes = 'wide'; me.pose.armR = 'up'; await wait(950, g);
    } finally {
      props.delete(dot); Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
  sleep: {
    async fallAsleep(g) {
      const me = g.me;
      sitsToSleep(me);
      me.pose.armL = me.pose.armR = 'side'; me.pose.eyes = 'closed';
      status(me, 'away');
      await wait(450, g);
    },
    async wakeUp(g) {
      const me = g.me, dot = [...props].find(p => p.kind === 'teams-status' && p.owner === me) || status(me, 'away');
      try { dot.state = 'available'; me.pose.eyes = 'wide'; await wait(750, g); }
      finally { props.delete(dot); }
    },
  },
};

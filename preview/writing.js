// The preview chat writes a pretend answer in its Writer window.
import { clockNow } from '../engine/clock.js';
import { env, clamp, tick, wait } from '../engine/core.js';
import { applyRest } from '../engine/companion.js';
import { travelTo } from '../engine/travel.js';
import { think, happyHop } from '../engine/acts.js';

export function createWriting(writer, replyPara, zTop, relEl) {
  const caret = document.createElement('span');
  caret.className = 'caret'; caret.textContent = '▍';
  const CARET = { id: 'caret', kind: 'text', weight: 0, ownerId: writer.id,
    geom: () => {
      if (!caret.isConnected || writer.hidden) return null;
      const r = relEl(caret), fs = parseFloat(getComputedStyle(replyPara).fontSize) || 14;
      const s = clamp(Math.round(fs / 4.6), 2, env.S);
      return { x1: r.r + 9 * s + 2, x2: r.r + 9 * s + 2, y: r.b - (r.b - r.t) * 0.24, s };
    } };
  return { ownerId: writer.id, caret: CARET, destroy: () => caret.remove(),
    async answer(text, g) {
      const me = g.me;
      await think(g);
      writer.style.zIndex = zTop();                     // the app it writes in comes to the front
      replyPara.replaceChildren();
      const node = document.createTextNode('');
      replyPara.append(node, caret);
      await travelTo({ ledge: CARET, dx: 0, rest: 'sit' }, g);
      me.typing = true;
      const reply = `About "${text}": an assistant's answer would be written right here. This preview has no AI, so this is a placeholder, but I really do move to wherever I'm writing.`;
      let i = 0, last = clockNow(), acc = 0, armT = 0, flip = false;
      while (i < reply.length) {
        await tick(g);
        const now = clockNow(); acc += now - last; armT += now - last; last = now;
        while (acc > 30 && i < reply.length) { acc -= 30; node.data += reply[i++]; }
        if (armT > 110) { armT = 0; flip = !flip; me.pose.armL = flip ? 'down' : 'side'; me.pose.armR = flip ? 'side' : 'down'; }
      }
      me.typing = false;
      applyRest(me, me.anchor);
      await wait(900, g);
      await happyHop(g, 1);
    }
  };
}

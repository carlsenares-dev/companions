// Working on his post when nobody has any for him: Ratatoskr unrolls a sheet, pulls a quill out from
// behind his ear and scribbles, thinks hard with his nose in the air, scribbles again, and reads it
// out to hear how it sounds. He finds it very funny.

import { clockNow } from '../clock.js';
import { wait, animate, chance } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, mirror } from '../pixels.js';
import { say } from '../speech.js';
import { cellPoint } from './heads.js';
import { flick } from './scurry.js';
import { RUDE, RUDEST, insult, lookAs, openScroll } from './insultscroll.js';

const QUILL = [[0, 0, '#3A2A1C'], [1, -1, '#8A7A66'], ...[[2, -2], [3, -3], [4, -4], [5, -5]].flatMap(([c, r]) => [[c, r, '#6F86C6'], [c, r - 1, '#AFC2EE'], [c + 1, r, '#8FA6E0']]), [6, -6, '#AFC2EE']];

// Laughing at it: his shoulders shake.
export async function snicker(g, ms = 900) {
  const me = g.me, keep = me.pose.eyes;
  me.pose.eyes = 'closed';
  await animate(ms, g, t => { me.bob = Math.floor(t * ms / 90) % 2 ? -Math.max(1, Math.round(me.s * 0.5)) : 0; });
  me.bob = 0;
  me.pose.eyes = keep;
}

export async function writeOne(g) {
  const me = g.me, p = me.pose, s = me.s, dir = chance(0.5) ? 1 : -1;
  let scroll = null, quill = null;
  try {
    lookAs(me, 'up', dir);
    await wait(200, g);
    scroll = openScroll(me, { ink: 0 });
    await animate(300, g, t => { scroll.rows = 5 * t; });
    // The quill goes along the lines as they fill.
    quill = { kind: 'quill', owner: me, busy: true, drawFront(now) {
      const at = cellPoint(me, [12, 8 + 4 * scroll.ink]), along = quill.busy ? Math.sin(clockNow() / 70) * 2 : 0;
      blit(dir < 0 ? mirror(QUILL) : QUILL, Math.round(at.x + dir * along * s), Math.round(at.y), s, now, null);
    } };
    props.add(quill);
    p.eyes = 'down';
    await animate(1100, g, t => { scroll.ink = 0.5 * t; });
    // Hm. Ruder.
    quill.busy = false;
    p.eyes = 'up';
    await wait(300, g);
    await flick(g, 3);
    await wait(450, g);
    quill.busy = true;
    p.eyes = 'down';
    await animate(1000, g, t => { scroll.ink = 0.5 + 0.5 * t; });
    props.delete(quill);
    p.eyes = 'center';
    await wait(250, g);
    // How does it sound?
    lookAs(me, 'upshout', dir);
    await say(g, insult(me, chance(0.7) ? RUDE : RUDEST), 1300);
    lookAs(me, 'up', dir);
    const laugh = say(g, 'Hee hee!', 900);
    laugh.catch(() => {});
    await snicker(g, 1100);
    await laugh;
    await animate(260, g, t => { scroll.rows = 5 * (1 - t); });
  } finally {
    if (quill) props.delete(quill);
    scroll?.close();
    me.bob = 0; p.variant = null; p.eyes = 'center';
  }
  me.shape = { ...me.shapes.side };
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'Writes insults',
  size: 'small',
  async idle(g) {
    standHere(g.me);
    await writeOne(g);
  },
};

import { animate, easeInOut, wait } from '../core.js';
import { handPoint, setShape } from '../companion.js';
import { sprite } from '../pixels.js';
import { roomierSide, tight } from './endsof.js';
import { props } from '../stage.js';
import { flowerProp } from './sewparts.js';

const DAISY = sprite(`
...W...
.WWwWW.
.wYYYWw
WWYyYWW
wwYYYww
.WWwWW.
.wwWww.
...g.LL
...gLg.
.G.g...
..Gg...
...g...
`, { W: '#FFFFFF', w: '#88A0C2', Y: '#FFCF28', y: '#EB981A', g: '#387C40', G: '#60A844', L: '#89C64A' }, -3, -11);

export default {
  label: 'Holds flower',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { sit, eyes, armL, armR, armsFront } = p, { target } = me;
    const side = roomierSide(me, 1), hand = side > 0 ? 'R' : 'L';
    const arm = 'arm' + hand;
    const angle = tight(me, 14) ? 0.15 : 0.4;
    let flower;
    try {
      p.sit = false;
      setShape(me, 'normal', 'front');
      me.target = { ...me.target, leg: 1 };
      p.eyes = 'down';
      p.armsFront = true;
      await animate(1300, g, t => {
        p[arm] = 1.3 * easeInOut(t);
      });
      flower = flowerProp(me, me.x, me.y, { picture: DAISY });
      flower.at = () => handPoint(me, hand);
      p.eyes = side > 0 ? 'right' : 'left';
      flower.angle = side * angle;
      flower.alpha = 0;
      await animate(1400, g, t => { flower.alpha = easeInOut(t); });
      await animate(4500, g, t => {
        const breath = Math.sin(Math.PI * t) ** 2;
        flower.angle = side * (angle - 0.15 * breath);
        p[arm] = 1.3 + 0.35 * breath;
      });
      p.eyes = 'closed';
      await wait(800, g);
      await animate(1500, g, t => {
        const k = easeInOut(t);
        flower.alpha = 1 - k;
        p[arm] = 1.3 * (1 - k);
      });
      me.target = target;
      await wait(700, g);
    } finally {
      if (flower) props.delete(flower);
      Object.assign(p, { sit, eyes, armL, armR, armsFront });
      me.target = target;
    }
  },
};

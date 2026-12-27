// The last weighing. Both pans hang from the same rigid beam until the lighter one
// comes off its hook. All distances on the balance are in its own pixels.
import { env, animate, clamp, easeOut, easeInOut, lerp, hash } from '../core.js';
import { clockNow } from '../clock.js';
import { keeps } from '../lost.js';
import { cast, handPoint } from '../companion.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import { FLOOR, floorY } from '../world.js';
import { letterColor } from './fire.js';
import { holding } from './footing.js';
import { before, clash, flies } from './godsclash.js';

const PI = Math.PI, sides = [-1, 1];
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const smooth = (t, a, b) => easeInOut(part(t, a, b));
const HIT = 6100, END = 9600;

// The plume curls back at the tip. Its shaft becomes the pen at the end.
const plume = [
  '........wwww..', '......wwwwwwc.', '....wwwcyw..cc', '...wwwcyww....',
  '..wwwcywwwc...', '.wwwwywwwwc...', '.wwwywwwwc....', 'wwwcywwc......',
  'wwcywwwwcc....', 'wcyywwwwwc....', '.wywwwwwwc....', 'wcywwwwcc.....',
  'wcywwcc.......', 'wcywwwwwc.....', 'ccywwwwc......', '.cywwwc.......',
  '..ywwc........', '..ygcc........', '...g..........', '...g..........', '...g..........',
];
const eye = [
  '.......YYYYYYY.......', '.....YYGGGGGGGYY.....', '....YGGGRRRRRGGGY....',
  '...YGGRRRYYYRRRGGY...', '..YGGRYYYYYYYYYRGGY..', '..YGRYbbbbbbbbbYRGg..',
  '.YGgbbbTTTTTTTbbbgGg.', '.YgbbTTbbbbbbbTTbbgg.', 'YGGbTbbwwKKKwwbbTbGGg',
  'YGbTbbwwKKKKKwwbbTbGg', 'YGbbbwwwKKYKKwwwbbbGg', 'YGGbbwwwKKKKKwwwbbGgg',
  'gGGbbbbwwKKKwwbbbbGGg', '.gGGTbbbbbbbbbbbTGGg.', '.gGGGTTbTTTTTbTTGGGg.',
  '..gGGGTbTTTTTbTGGGg..', '..ggGGGbGGbbGbGGGgg..', '...ggGGbGGGbbGGGgg...',
  '....ggGbGGGGGGGgg....', '......ggggggggg......', '........zzzzz........',
];
const jewel = ['..Y..', '.YTY.', 'GTwTg', '.gBg.', '..z..'];
const ankh = ['.YYY.', 'Y...G', 'Y...G', '.G.G.', '..G..', 'YYGYY', '..G..', '..G..', '..g..'];
// Combine adjacent squares when the picture is made, including the long faces of the metalwork.
function rows(art, x, y) {
  const runs = [];
  art.forEach((row, r) => {
    for (let i = 0, j; i < row.length; i = j) {
      for (j = i + 1; row[j] === row[i]; j++);
      if (row[i] !== '.') runs.push([row[i], x + i, y + r, j - i]);
    }
  });
  return runs;
}
const feather = rows(plume, -3, -21), pivot = rows(eye, -10, -10), gem = rows(jewel, -2, -2), life = rows(ankh, -2, -4);

function gold(me) {
  const colors = { w: '#FFFFFF', c: '#9CDDEC', y: '#FFBC49', z: '#894322', a: '#ED8132', n: '#13112E' };
  for (const tag of 'YGgBbTRK') colors[tag] = letterColor(me, tag);
  return colors;
}

let generation = 0;
keeps(() => generation++);

function painter(colors) {
  const pictures = new Map();
  function bar(c, x, y, w = 1, h = 1) {
    const { ctx } = env;
    ctx.fillStyle = colors[c];
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  // Keep the enamel, plume and chain links at one pixel per square. The
  // pictures belong to this set of scales and go away with it.
  function stamp(art) {
    let pic = pictures.get(art);
    if (pic?.generation !== generation) {
      const x = Math.min(...art.map(r => r[1])), y = Math.min(...art.map(r => r[2]));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(...art.map(r => r[1] + r[3])) - x;
      canvas.height = Math.max(...art.map(r => r[2])) + 1 - y;
      const brush = canvas.getContext('2d');
      for (const [c, i, j, w] of art) {
        brush.fillStyle = colors[c];
        brush.fillRect(i - x, j - y, w, 1);
      }
      pic = { generation, canvas, x, y };
      pictures.set(art, pic);
    }
    env.ctx.imageSmoothingEnabled = false;
    env.ctx.drawImage(pic.canvas, pic.x, pic.y);
  }
  function at(x, y, u, angle, draw) {
    const { ctx } = env;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(angle); ctx.scale(u, u);
    draw();
    ctx.restore();
  }
  function star(x, y, r) {
    bar('Y', x - r, y, 2 * r + 1); bar('w', x, y - r, 1, 2 * r + 1);
  }
  return { bar, stamp, at, star };
}

// Curved gold, lapis and enamel. The two sides catch the light differently.
function bowl(half) {
  const art = [];
  for (let r = 0; r < 15; r++) {
    const w = Math.round(half * Math.sqrt(1 - (r / 15) ** 2));
    let row = '';
    for (let i = -half; i <= half; i++) {
      const x = i / w, band = Math.floor((x + 1) * 13);
      const shine = Math.abs(i + half * 0.46 - r * 0.55);
      const metal = shine < 2 ? 'w' : shine < 5 ? 'Y' : x < -0.8 ? 'g' : x > 0.74 ? 'z' : x > 0.35 ? 'a' : 'G';
      const inlay = band % 2 ? 'b' : band % 4 ? 'T' : 'B';
      row += Math.abs(i) > w ? '.' : r === 0 ? 'Y' : r === 3 || r === 9 || r === 14 ? 'z'
        : r === 4 || r === 10 ? 'Y' : r > 4 && r < 9 ? inlay : metal;
    }
    art.push(row);
  }
  return rows(art, -half, 0);
}

function scales(me) {
  const { W } = env, H = floorY(), u = Math.max(1, Math.round(Math.min(W / 215, H / 121)));
  const arm = Math.round(W * 0.284 / u), half = Math.round(W * 0.156 / u), chain = Math.round(H * 0.495 / u);
  const pan = bowl(half), paint = painter(gold(me)), { bar, at, star, stamp } = paint;
  const o = { owner: me, kind: 'heartscale', u, H, half, arm, chain, pan, paint, t: 0, dark: 0, visible: 0, quill: null,
    x: W / 2, y: 0, tilt: 0, dir: 1, loose: null, shadow: 0, crash: 0,
    end(side) {
      return { x: o.x + side * arm * u * Math.cos(o.tilt), y: o.y + side * arm * u * Math.sin(o.tilt) };
    },
    plate(side) { const e = o.end(side); return { x: e.x, y: e.y + chain * u }; },
  };
  function beam() {
    bar('z', -arm, -3, 2 * arm, 8);
    bar('Y', -arm, -4, 2 * arm, 2); bar('G', -arm, -2, 2 * arm, 5);
    bar('b', -arm, -2, 2 * arm, 3); bar('g', -arm, 2, 2 * arm);
    for (const d of sides) {
      for (let i = 12; i < arm - 4; i += 9) {
        bar('T', d * i - 2, -1, 5); bar('G', d * i, -2, 1, 3);
      }
      at(d * arm, 0, 1, 0, () => {
        bar('g', -4, -5, 9, 11); bar('Y', -4, -6, 9, 2);
        bar('G', -3, -4, 7, 8); bar('R', -2, -3, 5, 6);
        stamp(gem); bar('G', -2, -9, 5, 3); bar('Y', -1, -10, 3);
      });
    }
    for (let i = 8; i < 29; i++) {
      const w = i < 16 ? 3 : i < 24 ? 2 : 1;
      bar('g', -w, i, 2 * w + 1); bar(i < 24 ? 'Y' : 'G', -w, i, w);
    }
    at(0, 22, 1, 0, () => stamp(gem));
    const gleam = Math.round(2 * arm * (o.t % 2300) / 2300) - arm;
    if (Math.abs(gleam) > 10) star(gleam, -4, 3);
  }
  const length = Math.round(Math.hypot(half - 3, chain - 5));
  const link = ['YGG', 'Ybg', 'Ybg', 'YGg', 'gYg', '.G.'];
  const links = rows(Array.from({ length }, (_, i) => link[i % 6]), -1, 0);
  function chains() {
    for (const d of sides) {
      at(0, 5, 1, -Math.atan2((half - 3) * d, chain - 5), () => stamp(links));
    }
  }
  function dish(q) {
    at(q.x, q.y, q.size ?? u, q.angle ?? 0, () => {
      stamp(pan);
      for (const d of sides) {
        bar('g', d * (half - 3) - 2, -2, 5, 4);
        bar('Y', d * (half - 3) - 2, -2, 4);
      }
      at(0, 6, 1.55, 0, () => stamp(gem));
      star(-half * 0.48, 0, 2 + Math.round(Math.sin(o.t / 113)));
    });
  }
  Object.assign(o, { dish, beam, chains });
  o.draw = () => {
    if (!o.dark) return;
    const { ctx } = env;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    for (let i = 0; i < 12; i++) {
      ctx.globalAlpha = o.dark * (0.32 - i * 0.013);
      bar('n', 0, H * i / 12, W, Math.round(H * (i + 1) / 12) - Math.round(H * i / 12));
    }
    for (let i = 0; i < 47; i++) {
      ctx.globalAlpha = o.dark * (0.52 + 0.38 * Math.sin(o.t / 360 + i));
      const x = hash(2, i, 3) * W, y = (hash(i, 2, 5) + 1 - o.t / 16000) % 1 * H;
      if (i % 5) bar('w', x, y, u * 0.72, u * 0.72);
      else at(x, y, u * 0.72, 0, () => star(0, 0, 2));
    }
    if (o.visible) {
      ctx.globalAlpha = o.visible;
      at(o.x, o.y, u, o.tilt, beam);
      at(o.x, o.y, u, 0, () => stamp(pivot));
      for (const d of sides) {
        const e = o.end(d);
        at(e.x, e.y, u, 0, chains);
        if (!o.loose || d !== o.dir) dish(o.plate(d));
      }
    }
    if (o.shadow) {
      ctx.globalAlpha = 0.52;
      at(o.loose.x, H, u, 0, () => {
        const w = Math.round(half * o.shadow);
        bar('n', -w, -2, 2 * w, 2); bar('n', -w * 0.68, -3, 1.36 * w);
      });
    }
    if (o.crash) wings(o);
    ctx.restore();
  };
  o.drawFront = () => {
    if (o.loose) dish(o.loose);
    if (o.sky) sky(o);
    if (o.quill?.size) {
      const { x, y, size, angle } = o.quill;
      at(x, y, size, angle, () => {
        env.ctx.scale(o.dir, 1);
        stamp(feather);
        const glint = Math.round(4 * Math.sin(PI * part(o.t, 4340, 4630)));
        if (glint) star(0, -1, glint);
      });
    }
    if (o.record) record(o);
  };
  return o;
}

// They shoot through a door in the night sky. Keep their real bodies just
// inside the desktop so a hand that catches one can always bring it back.
function sky({ sky: { x, y }, u, half, paint: { at, bar, star, stamp } }) {
  at(x, y, u, 0, () => {
    const w = half + 8, h = Math.ceil(env.H / u * 0.28);
    bar('n', -w, -h, 2 * w, h);
    for (let i = 0; i < 32; i++) star((2 * hash(i, 7, 2) - 1) * (w - 2), -4 - hash(i, 4, 1) * h, i % 6 ? 0 : 1);
    bar('G', -w, -1, 2 * w, 2);
    bar('Y', -w, 1, 2 * w);
    for (let i = 0; i < 4; i++) {
      const n = w - i * 6;
      bar(i % 2 ? 'T' : 'B', -n, 2 + i * 2, 2 * n, 2);
    }
    for (const d of sides) at(d * w, 0, 1, 0, () => {
      env.ctx.scale(d, 1);
      bar('G', 0, -h, 7, h); bar('Y', 0, -h, 2, h);
      bar('b', 3, -h, 3, h); bar('T', 3, -h, 1, h);
      for (let i = 0; i < 3; i++) bar('Y', -1, -6 - i * 2, 10 + i * 2);
      bar('G', -2, -4, 12, 6);
      at(4, -1, 1.4, 0, () => stamp(gem));
      at(3, -19, 1, 0, () => stamp(life));
    });
    at(0, 3, 1, 0, () => stamp(pivot));
  });
}

// At the blow the two wings of the sun open out from under the pan.
function wings({ paint: { at, bar, star, stamp }, loose, H, u, crash }) {
  const { ctx } = env;
  const k = easeOut(part(crash, 0, 0.25)), fade = 1 - smooth(crash, 0.4, 1);
  ctx.globalAlpha = fade;
  const radius = Math.min(H, env.W * 0.53);
  for (const d of sides) at(loose.x, H - 2 * u, u, 0, () => {
    ctx.scale(d, 1);
    for (let j = 0; j < 11; j++) {
      const len = Math.round((0.94 - j * 0.054) * radius / u * k);
      if (len < 9) continue;
      at(0, 0, 1, 0.28 + j * (0.065 + 0.051 * k) + 0.09 * crash, () => {
        bar('z', -5, -len + 7, 11, len - 7);
        bar('G', -5, -len + 4, 10, len - 4);
        bar('Y', -4, -len, 7, len); bar('w', -3, -len - 3, 4, len);
        bar('w', -2, -len - 5, 2, 3);
        const band = Math.round(len * 0.82);
        bar('b', -4, -band, 9, band);
        bar('B', -4, -band + 2, 7, band - 2);
        bar('T', -4, -band + 2, 3, band - 2);
        bar('Y', -5, -band * 0.8, 10, 5);
        bar('R', -5, -band * 0.8 + 1, 10, 3);
        bar('G', -5, -band * 0.53, 10, 2);
      });
    }
    const r = Math.round(easeOut(part(crash, 0, 0.58)) * env.W * 0.53 / u);
    bar('G', 0, -2, r, 4); bar('Y', 0, -3, r, 2); bar('w', r - 9, -4, 9, 2);
  });
  const y = H - k * H * (0.53 + 0.12 * crash);
  at(loose.x, y, u * 2.3 * k, 0, () => {
    for (let i = 0; i < 16; i++) at(0, 0, 1, PI * (i / 8 + crash * 0.18), () => {
      bar('G', -1, -13, 3, 5); bar('Y', 0, i % 2 ? -14 : -17, 1, 8);
    });
    stamp(pivot);
    star(-6, -7, 2);
  });
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, r = (0.35 + hash(i, 2, 7) * 0.65) * H * easeOut(part(crash, 0, 0.68));
    at(loose.x + Math.cos(a) * r, H - Math.abs(Math.sin(a)) * r + H * crash ** 2 * 0.33, u, a * crash, () => {
      if (i % 6) star(0, 0, i % 3 + 1); else stamp(life);
    });
  }
}

const paperSide = me => me.x > 26 * me.s ? -1 : 1;
function record({ owner: me, record: t, paint: { at, bar, stamp } }) {
  const s = me.s, x = me.x + paperSide(me) * 16 * s;
  at(x, me.y - me.jump - 13 * s, s, 0, () => {
    const h = Math.round(11 * smooth(t, 0, 0.14));
    bar('Y', -6, 0, 13, h); bar('g', -7, -1, 15, 2); bar('G', -7, h, 15, 2);
    const n = Math.round(18 * part(t, 0.15, 0.64));
    for (let i = 0; i < n; i++) {
      if (i !== 3 && i !== 14) bar('K', -4 + i % 9, 2 + Math.floor(i / 9) * 3, 1, i % 3 ? 1 : 2);
    }
    if (n >= 18) { bar('R', 2, 8, 3, 3); bar('Y', 3, 9); }
    else if (t >= 0.15) at(-4 + n % 9, 2 + Math.floor(n / 9) * 3, 0.55, 0.55 + 0.18 * Math.sin(t * 70), () => stamp(feather));
  });
}

// The pivot rises with the load. A last small dip, stillness, then the feather wins.
function weighing(o, t) {
  const { dir, H, arm, u, chain } = o;
  const drop = smooth(t, 360, 1340), lift = smooth(t, 1450, 2620), snap = part(t, 4790, 5130);
  const tilt = 0.045 * Math.sin(t / 250) * (1 - drop) + 0.063 * smooth(t, 1440, 2040) * (1 - smooth(t, 2420, 4280))
    - 0.24 * snap ** 2 + 0.018 * Math.sin(part(t, 5130, 5560) * PI);
  o.t = t;
  o.visible = smooth(t, 340, 940) * (1 - smooth(t, 5170, 5520));
  o.dark = smooth(t, 60, 1090) * (1 - smooth(t, 6450, 8000));
  o.tilt = dir * Math.asin(clamp(H * tilt / (arm * u), -0.75, 0.75));
  o.y = H * (0.91 * drop - 0.23 * lift) - chain * u;
}

// The same feather from his hand to the opposite pan. Watch its tip, which
// lags a little behind each change of direction.
function release(o, t) {
  const { owner: me, dir, H, u } = o;
  const hand = handPoint(me, dir > 0 ? 'L' : 'R'), pan = o.plate(-dir);
  const show = smooth(t, 2050, 2470), toss = easeOut(part(t, 2610, 3110)), drift = part(t, 3110, 4370);
  const sway = Math.sin(drift * PI * 3) * Math.sin(PI * drift), large = smooth(t, 2650, 3100);
  const x = lerp(hand.x, pan.x - dir * 4 * u, toss) + dir * (sway * 0.074 * H - 0.04 * H * Math.sin(PI * toss));
  const y = drift === 1 ? pan.y : lerp(hand.y, 0.45 * H, toss) + (pan.y - 0.45 * H) * drift;
  const angle = dir * (-0.55 + 0.58 * toss - 0.52 * sway + 0.08 * drift);
  const back = smooth(t, 5280, 6000);
  o.quill = { x: lerp(x, hand.x, back), y: lerp(y, hand.y, back) - 0.42 * H * Math.sin(PI * back),
    angle: lerp(angle, -dir * 0.45, back), size: show * lerp(me.s * 0.48, u * (1.14 + 0.19 * drift), large - back) };
  if (t > 7100) {
    const write = smooth(t, 7100, lerp(7450, 9360, 0.15));
    o.quill = write === 1 ? null : { x: lerp(hand.x, me.x + (16 * paperSide(me) - 4) * me.s, write),
      y: lerp(hand.y, me.y - me.jump - 11 * me.s, write) - 11 * me.s * Math.sin(PI * write),
      angle: lerp(-dir * 0.45, dir * 0.55, write), size: 0.55 * me.s };
  }
  me.pose.eyes = t < 1800 || t > 2780 ? 'up' : dir > 0 ? 'left' : 'right';
  me.pose[dir > 0 ? 'armL' : 'armR'] = t > 5740 || (t > 1950 && t < 2620) ? 'hold' : t > 1950 && t < 3170 ? 'up' : 'side';
}

function passenger(foe) {
  const { gen } = foe, duel = duelOn()?.ultra;
  return { foe, get here() { return foe.gen === gen && cast.includes(foe) && !foe.held && foe.alpha >= 0.5; },
    take(me) {
      const { x, y, jump, anchor, dest, moving, rot, rotAround, carrier } = foe;
      this.was = { x, y, jump, anchor, dest, moving, rot, rotAround, carrier };
      const { eyes, armL, armR, legs } = foe.pose;
      this.pose = { eyes, armL, armR, legs };
      Object.assign(foe, { anchor: null, dest: null, moving: true, rotAround: 'center' });
      holding(foe, me);
    },
    letGo(land) {
      if (!this.was || !this.here) return;
      const { carrier } = this.was;
      Object.assign(foe.pose, this.pose);
      if (land) {
        const { x1, x2 } = FLOOR.geom(), x = clamp(foe.x, x1, x2);
        // Let the duel find the ground under them at impact. An anchor
        // here would let awe take one last step or a spectator start a
        // whole trip out of the way before noticing the blow.
        const anchor = duel ? null : { ledge: FLOOR, dx: x - x1, rest: 'stand' };
        Object.assign(foe, { x, y: floorY(), jump: 0, moving: false, anchor, carrier, rot: 0, rotAround: 'feet' });
      } else if (duel) {
        // Leave the actual feet to the duel. Its ending and spectator recovery
        // drop them from here even if their old window has since disappeared.
        Object.assign(foe, { carrier, rot: 0, rotAround: 'feet' });
      } else Object.assign(foe, this.was);
      this.was = null;
    },
  };
}

function ride(o, v, i, count, t) {
  if (!v.here || t < 1210 || t >= HIT) return;
  const { foe } = v, { owner, dir, H, u, half } = o;
  if (!v.was) v.take(owner);
  const k = smooth(t, 1210, 1920), fly = part(t, 5130, 5970);
  const pan = o.plate(dir), gap = Math.min(16 * u, 1.52 * half * u / Math.max(1, count - 1));
  const dx = (i - (count - 1) / 2) * gap;
  const x = (o.loose?.x ?? pan.x) + dx;
  const y = fly ? H * (0.44 + 0.56 * fly - 2.3 * fly * (1 - fly)) : pan.y;
  Object.assign(foe, { x: lerp(v.was.x, x, k), y: lerp(v.was.y - v.was.jump, y, k) - 4 * k * (1 - k) * H * (i ? 0.24 : 0.1),
    jump: 0, rot: dir * (i % 2 ? -1 : 1) * 2 * PI * fly });
  const watching = t > 2600 && t < 4700;
  Object.assign(foe.pose, { eyes: watching ? (o.quill.y < foe.y - 0.18 * H ? 'up' : dir > 0 ? 'left' : 'right') : 'wide',
    armL: watching ? 'side' : 'up', armR: watching ? 'side' : 'up', legs: fly > 0 && fly < 1 ? 'kick' : 'stand' });
}

async function ultra(g, targets, strike) {
  const me = g.me, p = me.pose, { eyes, armL, armR } = p, { rot } = me;
  const o = scales(me), { H, u } = o, group = targets.map(passenger);
  o.dir = (targets[0]?.x ?? env.W) < env.W / 2 ? -1 : 1;
  const { dir } = o;
  // Leave the judge clear of the pan, even with both on the same side.
  const away = me.x > env.W / 2 ? -1 : 1;
  const landing = env.W / 2 + away * Math.max(0.12 * env.W, 0.21 * env.W - Math.abs(me.x - env.W / 2));
  const sizeAtHit = Math.min(1.46 * u, (Math.abs(landing - me.x) - 7 * me.s) / o.half);
  const call = dir > 0 ? 'armR' : 'armL';
  let landed = false;
  props.add(o);
  try {
    await animate(END, g, f => {
      const t = f * END;
      weighing(o, t);
      p[call] = t < 150 ? 'side' : t < 1250 ? 'up' : 'side';
      release(o, t);
      if (t > 5130 && t < 7350) {
        const q = o.plate(dir), up = easeOut(part(t, 5130, 5510)), fall = part(t, 5560, HIT);
        const size = lerp(u, Math.max(u, sizeAtHit), smooth(t, 5510, HIT));
        const bounce = part(t, HIT, 6920);
        const rise = smooth(t, 5190, 5550);
        const y = lerp(lerp(q.y, -18 * u, rise), H - 15 * size, fall ** 3) - Math.abs(Math.sin(bounce * 3 * PI)) * (1 - bounce) ** 2 * 0.2 * H;
        o.loose = { x: lerp(q.x, landing, up), y: y - smooth(t, 6900, 7350) * H, size };
        const gate = smooth(t, 5130, 5330) * (1 - smooth(t, 5570, 5820));
        o.sky = gate ? { x: o.loose.x, y: lerp(-16 * u, 0.24 * H, gate) } : null;
        o.shadow = part(t, 5450, 6000) * (1 - part(t, 6900, 7320));
        o.crash = t >= HIT ? part(t, HIT - 40, 7140) : 0;
      } else { o.loose = o.sky = null; o.shadow = o.crash = 0; }
      if (!landed && t >= HIT) {
        landed = true;
        for (const v of group) {
          v.letGo(true);
          strike(v.foe);
        }
      } else if (!landed) group.forEach((v, i) => ride(o, v, i, group.length, t));
      if (t > 5910) {
        p.eyes = t < 6350 ? 'closed' : t < 7500 ? (away > 0 ? 'right' : 'left') : t < 8700 ? 'down' : 'closed';
        o.record = part(t, 7450, 9360);
        if (t > 9360) o.record = 0;
        const shake = part(t, 8660, 9390);
        me.rot = rot + 0.22 * Math.sin(4 * PI * shake) * Math.sin(PI * shake);
        if (o.record) p[paperSide(me) < 0 ? 'armL' : 'armR'] = 'hold';
      }
    });
  } finally {
    props.delete(o);
    for (const v of group) v.letGo(false);
    Object.assign(p, { eyes, armL, armR });
    me.rot = rot;
  }
}

// In a meeting with another god the lip of the empty pan stops a finger
// short. It follows the other god until the answering blow hits that lip.
const LANDS = 4520;
async function comes(g, foe, hold) {
  const { me } = g, o = scales(me), q = before(foe, me), p = me.pose;
  const { eyes, armL, armR } = p, dir = o.dir = Math.sign(foe.x - me.x) || 1;
  const aim = k => {
    const pan = o.plate(dir), angle = dir * 0.52 * k;
    const reach = dir * o.half * o.u;
    o.loose = { angle, x: lerp(pan.x, q.x - reach * Math.cos(angle), k),
      y: lerp(pan.y, q.y - reach * Math.sin(angle), k) - 0.18 * o.H * Math.sin(PI * k) };
  };
  props.add(o);
  try {
    await animate(LANDS, g, f => {
      const t = Math.min(5130, f * 5700);
      weighing(o, t);
      release(o, t);
      p[dir > 0 ? 'armR' : 'armL'] = t < 1300 ? 'up' : 'side';
      if (t >= 5130) aim(part(f, 0.9, 1) ** 2);
    });
    await hold.until(g, () => ({ x: q.x, y: q.y }), way => {
      props.delete(o);
      hold.leaves(broken(o, way));
    }, () => aim(1));
    p.eyes = 'wide';
    await hold.struck(g);
  } finally {
    props.delete(o);
    Object.assign(p, { eyes, armL, armR });
  }
}

// Two swinging pans and a tumbling beam shrink away. The plume drifts
// after him through the knockback and settles on the end of his muzzle.
function broken(o, way) {
  const { owner: me, dir, u, H, paint: { at, stamp } } = o, start = clockNow();
  const { x, y, angle, size } = o.quill;
  return { kind: 'fallenScales', owner: me, draw(now) {
    const { ctx } = env;
    const t = now - start;
    if (t > 1050) return;
    const k = part(t, 0, 850), small = u * (1 - 0.76 * easeOut(k));
    ctx.save();
    ctx.globalAlpha = 1 - part(t, 750, 1050);
    at(o.x + way[0] * k * H * 0.2, lerp(o.y, H, k * k), small, o.tilt + dir * 2.8 * k, () => {
      o.beam();
      stamp(pivot);
    });
    for (const d of sides) {
      const q = d === dir ? o.loose : o.plate(d);
      const swing = Math.sin(k * 12) * (1 - k);
      const px = q.x + (way[0] * k + d * swing) * 0.18 * H;
      const py = lerp(q.y, H - 15 * small, k * k) - 0.15 * H * Math.abs(swing);
      const turn = d * swing + (q.angle ?? 0) * (1 - k);
      at(px, py, small, turn, () => {
        ctx.translate(0, -o.chain);
        o.chains();
      });
      o.dish({ x: px, y: py, angle: turn, size: small });
    }
    ctx.restore();
  }, drawFront(now) {
    const { ctx } = env;
    const t = now - start, k = part(t, 0, 2220), face = me.view === 'side' ? me.face : 0;
    if (t >= 2970) return;
    const nose = me.y - me.jump + me.bob - (me.shape.bh + me.shape.leg - (face ? 6 : 9)) * me.s;
    const px = lerp(x, me.x + face * 5 * me.s, easeOut(k)) + 0.12 * H * Math.sin(5 * PI * k) * (1 - k);
    const py = lerp(y, nose, k) - 0.55 * H * Math.sin(PI * k);
    ctx.save();
    ctx.globalAlpha = 1 - part(t, 2640, 2970);
    at(px, py, lerp(size, me.s * 0.62, easeOut(k)), angle + 0.56 * Math.sin(5 * PI * k), () => {
      ctx.scale(dir, 1);
      stamp(feather);
    });
    ctx.restore();
  } };
}

// Answer with a pan flung like a discus. Its leading rim is the point
// flies() follows. It grows to full size once clear of his hand.
async function through(g, from, foe, hit) {
  const { me } = g, p = me.pose, { eyes, armR } = p, o = scales(me), { at, stamp, star } = o.paint;
  const dir = Math.sign(foe.x - me.x) || 1, hand = () => handPoint(me, 'R');
  let ready = 0;
  const disc = { kind: 'sunPan', owner: me, drawFront() {
    const h = disc.head;
    if (!h) {
      const q = hand();
      at(q.x, q.y, me.s * 0.7 * ready, dir * 0.3, () => { stamp(feather); star(0, -9, 3); });
      return;
    }
    const size = o.u * (0.18 + 0.82 * smooth(h.t, 0, 1.53)), angle = dir * 0.47;
    const x = h.x - dir * o.half * size * Math.cos(angle), y = h.y - dir * o.half * size * Math.sin(angle);
    at(x, y, size, angle, () => {
      for (let i = 0; i < 3; i++) at(-dir * (i * 11), 0, 1.1 + i * 0.2, -dir * (0.55 + i * 0.24), () => stamp(feather));
    });
    o.dish({ x, y, angle, size });
    at(h.x, h.y, size, 0, () => star(0, 0, 4));
  } };
  props.add(disc);
  try {
    p.eyes = 'wide'; p.armR = 'up';
    await animate(310, g, t => { ready = easeOut(t); });
    await from.comes(g);
    p.armR = 'hold';
    await flies(g, hand(), from, foe, h => { disc.head = h; }, hit);
  } finally {
    props.delete(disc);
    Object.assign(p, { eyes, armR });
  }
}

export default { label: 'Final weighing', ultra, meets: { lands: LANDS, clash }, comes, through };

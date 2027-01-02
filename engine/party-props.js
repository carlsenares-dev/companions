// The speaker and lights come with the party (together.js).
import { env } from './core.js';
import { mixHex } from './color.js';
import { blit } from './pixels.js';
import { PARTY_COLORS } from './game-art.js';

// Distance of cell (c, r) from the middle of an n x n square, for drawing round speaker cones.
const fromMiddle = (n, c, r) => Math.hypot(c - (n - 1) / 2, r - (n - 1) / 2);

// (0, 0) is the surface under the speaker's middle: a cabinet 12 wide and 16 tall on two feet.
// pump (0..1) pushes the woofer out on the beat; playing turns the light green.
export const SPEAKER_ROWS = 17;
export function speakerPixels(pump, playing) {
  const px = [], CAB = '#1E1E24', EDGE = '#3A3A46', DARK = '#121216';
  const at = (c, r, t) => px.push([c - 6, r - SPEAKER_ROWS, t]);
  for (let r = 0; r < 16; r++) for (let c = 0; c < 12; c++) at(c, r, r === 0 || c === 0 ? EDGE : r === 15 || c === 11 ? DARK : CAB);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {                   // the tweeter
    const d = fromMiddle(4, c, r);
    if (d < 2) at(4 + c, 2 + r, d < 1 ? '#9A9AAA' : '#4A4A58');
  }
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {                   // the woofer
    const d = fromMiddle(8, c, r);
    if (d > 4.1) continue;
    at(2 + c, 7 + r, d > 3.3 ? '#4E4E5C' : d < 1 + pump ? '#6E6E80' : pump > 0.5 && d > 2.2 ? '#5A5A6A' : '#2A2A33');
  }
  at(9, 5, playing ? '#5CFF7A' : '#7A2E2E');
  for (const c of [1, 10]) at(c, 16, DARK);
  return px;
}

// A light stand: a tripod and pole, a bar with a lamp under each end, a mirror ball on top.
// (0, 0) is the surface under the pole. `lit` lamps are on; beat turns the ball and the colors.
export const STAND = { rows: 22, lamps: [[-6, -15], [5, -15]], ball: { c: 0.5, r: -19.5 } };
const BALL = ['.XXX.', 'XXXXX', 'XXXXX', 'XXXXX', '.XXX.'];
export function standPixels(beat, lit) {
  const px = [], POLE = '#3A3A46', HI = '#5A5A68', CAN = '#24242C';
  px.push([-3, -1, POLE], [3, -1, POLE], [-2, -2, POLE], [2, -2, POLE], [-1, -3, POLE], [1, -3, POLE]);
  for (let r = -15; r <= -2; r++) px.push([0, r, r % 5 === 0 ? HI : POLE]);
  for (let c = -6; c <= 6; c++) px.push([c, -16, POLE]);
  STAND.lamps.forEach(([c, r], i) => {
    const color = i < lit ? PARTY_COLORS[(beat + i * 3) % PARTY_COLORS.length] : '#5A5A66';
    px.push([c, r, CAN], [c + 1, r, CAN], [c, r + 1, color], [c + 1, r + 1, color]);
  });
  px.push([0, -17, POLE]);
  const cells = [];
  BALL.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'X') cells.push([c - 2, r - 22]); }));
  const glint = cells[(beat * 7) % cells.length];
  for (const [c, r] of cells) {
    const tile = Math.abs(c + r + beat) % 2 ? '#D7DEE8' : '#8E99A8';
    px.push([c, r, lit && c === glint[0] && r === glint[1] ? '#FFFFFF' : tile]);
  }
  return px;
}

// Both unfold from the floor up.
function revealed(p, pixels, now) {
  blit(pixels.filter(([, r]) => r >= -p.reveal), p.x, p.y, p.s, now, null);
}

export function drawSpeaker(p, now) {
  const b = playing(p, now), pump = b ? Math.max(0, 1 - b.f * 4) : 0;
  revealed(p, speakerPixels(pump, !!b), now);
}

export function drawStand(p, now) {
  const b = playing(p, now);
  if (b) drawBeams(p, now, b);
  revealed(p, standPixels(b ? b.n : 0, p.lit), now);
}

// ---------- party lights ----------
// The beat of the party a prop belongs to, or null when the music is off.
const playing = (p, now) => (p.party?.live() ? p.party.beat(now) : null);
const partyColor = k => PARTY_COLORS[((k % PARTY_COLORS.length) + PARTY_COLORS.length) % PARTY_COLORS.length];

// A soft cone of light from (x0, y0), w0 wide, down to a strip w1 wide at y1, with a glow where it lands.
function cone(x0, y0, w0, x1, y1, w1, color, alpha) {
  const ctx = env.ctx;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(x0 - w0 / 2, y0); ctx.lineTo(x0 + w0 / 2, y0); ctx.lineTo(x1 + w1 / 2, y1); ctx.lineTo(x1 - w1 / 2, y1);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = Math.min(1, alpha * 2.2);
  ctx.beginPath(); ctx.ellipse(x1, y1, w1 / 2, Math.max(2, w1 / 9), 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}

// The stand's two lamps sweep their beams back and forth across the surface it stands on.
function drawBeams(p, now, b) {
  const s = p.s, sweep = ((now - p.party.t0) / (p.party.beatMs * 8)) * Math.PI * 2;
  STAND.lamps.slice(0, p.lit).forEach(([c, r], i) => {
    const x0 = p.x + (c + 1) * s, y0 = p.y + (r + 2) * s;
    const angle = (i ? 0.3 : -0.3) + 0.5 * Math.sin(sweep + i * Math.PI);
    const x1 = x0 + Math.tan(angle) * (p.y - y0);
    cone(x0, y0, 1.5 * s, x1, p.y, 14 * s, partyColor(b.n + i * 3), b.f < 0.15 ? 0.24 : 0.16);
  });
}

// Every dancer gets its own lights: a colored spotlight from above and little lights circling
// around it. They change color on every beat. The circle is drawn in two halves, behind and
// in front of the dancer.
export function drawPartyLight(p, now, layer) {
  const me = p.of, b = playing(p, now);
  if (!b || me.alpha <= 0) return;
  const s = me.s, ctx = env.ctx, height = (me.shape.bh + me.shape.leg) * s;
  if (layer === 'back') cone(me.x, me.y - height - 20 * s, 2 * s, me.x, me.y, 18 * s, partyColor(b.n + p.hue), b.f < 0.15 ? 0.2 : 0.13);
  const turn = ((b.n + b.f) / 2) * Math.PI * 2, rx = (me.shape.bw / 2 + 4) * s, ry = 2.5 * s, cy = me.y - height / 2 - s;
  for (let k = 0; k < 5; k++) {
    const a = turn + (k / 5) * Math.PI * 2, behind = Math.sin(a) < 0;
    if (behind !== (layer === 'back')) continue;
    const x = Math.round(me.x + Math.cos(a) * rx), y = Math.round(cy + Math.sin(a) * ry);
    const color = partyColor(b.n + k + p.hue), u = Math.max(2, Math.round(s * 0.8));
    ctx.globalAlpha = 0.3; ctx.fillStyle = color;
    ctx.fillRect(x - u, y - u, 3 * u, 3 * u);
    ctx.globalAlpha = 1; ctx.fillStyle = b.f < 0.2 ? mixHex(color, 1.4) : color;
    ctx.fillRect(x, y, u, u);
  }
}

import '../live-runtime.mjs';
import assert from 'node:assert/strict';
import { drawBlock } from '../../engine/abilities/playerblocks.js';
import { standsAtRest, underLimb } from '../../engine/at-rest.js';
import { blockChoice } from '../../engine/made-name.js';
import { placeOf } from '../../engine/hat-place.js';
import { layPlays } from '../../engine/lay-plays.js';
import { bringBlocks } from '../../engine/own-blocks.js';
import { fitSkin } from '../../engine/own-skin.js';
import { showHat } from '../../engine/outfits.js';
import { colorOf } from '../../engine/pixels.js';
import { buildCompanion } from '../../engine/rig.js';
import { lookFor, tryingColor } from '../../engine/skins.js';
import { pixelCanvases } from '../lib/pixel-canvas.mjs';

function grid(pixels) {
  assert.ok(pixels.length, 'there are visible pixels');
  const left = Math.min(...pixels.map(([x]) => x)), right = Math.max(...pixels.map(([x]) => x));
  const top = Math.min(...pixels.map(([, y]) => y)), bottom = Math.max(...pixels.map(([, y]) => y));
  const rows = Array.from({ length: bottom - top + 1 }, () => Array(right - left + 1).fill('.'));
  const colors = [...new Set(pixels.map(([, , color]) => color))].sort();
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const tokens = colors.map((_, i) => letters[i] ?? String.fromCharCode(0xc0 + i - letters.length));
  for (const [x, y, color] of pixels) rows[y - top][x - left] = tokens[colors.indexOf(color)];
  return [`origin ${left} ${top}`, ...rows.map(row => row.join('')), colors.map((color, i) => `${tokens[i]}=${color}`).join(' ')].join('\n');
}

export function bodyPixels(design, view, face = 1, { variant, art, skin, hat, leg, color } = {}) {
  const look = color ? tryingColor(design, color) : lookFor(design, skin);
  const at = standsAtRest(look.design ?? design, view);
  assert.ok(at, view);
  const pose = { ...at.pose, face, variant, eyeColors: look.eyes, ...(leg !== undefined && { leg }),
    ...(art && { bw: art[0].length, bh: art.length }), ...(hat && { outfit: { head: hat, body: 'none' } }) };
  const rig = buildCompanion(at.design, pose, 0), seen = new Map();
  const put = (c, r, tag, ink) => {
    const color = colorOf(tag, c, r, 0, look, ink).toLowerCase();
    if (!(color.length === 9 && color.endsWith('00'))) seen.set(`${c} ${r}`, [c, r, color]);
  };
  for (const { px, limb } of rig.layers) {
    if (px) px.forEach(([c, r, tag, ink]) => put(c, r, tag, ink));
    else for (const [c, r, i] of underLimb(limb)) put(c, r, limb.px[i][2], limb.px[i][3]);
  }
  return grid([...seen.values()]);
}

export function companionPixels(design, options) {
  const { body } = design, pictures = {};
  for (const [name, part, view, face] of [
    ['front', body, 'front', 1], ['side', body.side, 'side', 1], ['left', body.side?.left ?? body.side, 'side', -1],
  ]) {
    if (!part?.art) continue;
    pictures[name] = bodyPixels(design, view, face, options);
    for (const [variant, { art }] of Object.entries(part.variants ?? {})) {
      if (art) pictures[`${name}.${variant}`] = bodyPixels(design, view, face, { ...options, variant, art });
    }
  }
  for (const { id, view, steps, as, hit } of design.plays ?? []) {
    const part = view === 'side' ? body.side : body;
    steps.forEach(([variant, ms], i) => {
      pictures[`${as} ${id} picture ${i + 1}, ${ms} ms${i === hit ? ', hit' : ''}`] =
        bodyPixels(design, view, 1, { ...options, variant, art: part.variants[variant].art, leg: 0 });
    });
  }
  return Object.entries(pictures).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([name, pixels]) => `[${name}]\n${pixels}\n`).join('\n');
}

export function animationPixels(design, { play, colors, follows }) {
  const { design: laid, left } = layPlays(design, [play], { colors, follows });
  assert.deepEqual(left, []);
  return companionPixels(laid);
}

export function skinPixels(design, skin) {
  const fitted = fitSkin(skin, design).skin;
  assert.ok(fitted, 'the skin fits its companion');
  return companionPixels({ ...design, skins: { ...design.skins, [skin.id]: fitted } }, { skin: skin.id });
}

export const hatPixels = (design, hat) => companionPixels(design, { hat: showHat(hat, placeOf, 'fixture-hat') });
export const colorPixels = (design, color) => companionPixels(design, { color });

let hasCanvas = false;
export function blockPixels(block) {
  if (!hasCanvas) { pixelCanvases(); hasCanvas = true; }
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = 10;
  canvas.height = 7;
  bringBlocks([block]);
  try {
    drawBlock({ s: 1, block: blockChoice(block.id) }, 5, 7, { ctx });
    const { data } = ctx.getImageData(0, 0, 10, 7), pixels = [];
    for (let k = 0; k < data.length; k += 4) if (data[k + 3]) {
      pixels.push([(k / 4) % 10, Math.floor(k / 40), '#' + Buffer.from(data.subarray(k, k + 3)).toString('hex')]);
    }
    return grid(pixels) + '\n';
  } finally { bringBlocks([]); }
}

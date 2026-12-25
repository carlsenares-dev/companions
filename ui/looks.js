// A companion's looks on its page: its skin (the shared ones as round swatches, its own as small
// pictures of it in that skin), its hat and clothes (pictures of it wearing them), what a player skin
// builds with, and its parachute while it uses one. Every row is one row that scrolls sideways when it holds more than
// fits; the chosen one's name stands under the row's name.
import { possible, can } from '../engine/catalog.js';
import { SKINS, skinsFor, lookFor } from '../engine/skins.js';
import { OUTFITS, wardrobe } from '../engine/outfits.js';
import { CHUTE_PATTERNS } from '../engine/props.js';
import { asChosen, isOwnSkin, settingsOf, wornOf } from '../engine/settings.js';
import { drawBlock, HIGH, LONG } from '../engine/abilities/playerblocks.js';
import { t } from './strings.js';
import { skinName, hatName, clothesName, blockName, patternName } from './content.js';
import { h, card, oneStop } from './dom.js';
import { sprites, canopy, picture, fitScale } from './portrait.js';
import { stillSwatch } from './swatches.js';
import { recolorRow } from './recolor.js';

// A round swatch for a look (swatches.js): a moving skin's picture comes from its CSS class.
export function paintSwatch(node, look, extra = '') {
  node.className = `swatch ${look.fx || ''} ${extra}`.replace(/\s+/g, ' ').trim();
  if (!look.fx) node.style.background = stillSwatch(look);
  return node;
}

// One of its blocks, as it builds with them: in its own colors as they are in its skin now.
function blockPicture(me, kind) {
  const canvas = document.createElement('canvas'), w = LONG + 2, h = HIGH + 2;
  canvas.width = w; canvas.height = h;
  drawBlock({ design: me.design, look: me.look, s: 1 }, w / 2, h - 1, { kind, ctx: canvas.getContext('2d') });
  return { canvas, w, h };
}

// ctx: { setCompanion(edit), showMeButton(key) → a Show me button or null, and what recolor.js needs, ownSkins(me) → what the row
// "Skin" ends with, for one a person can make skins for: theirs, and the way to a new one (skins-menu.js), or null }.
// (Without that part theirs are among the companion's own ones, to be put on.)
export function looksCard(ctx, me) {
  const design = me.design, settings = settingsOf(me), { skin: worn } = wornOf(me), theirs = ctx.ownSkins?.(me) ?? null;
  const keys = skinsFor(design), shared = keys.filter(k => SKINS[k]), own = keys.filter(k => !SKINS[k] && !(theirs && isOwnSkin(k)));
  const wears = design.outfits || [];
  const hats = wears.includes('head') ? Object.keys(OUTFITS.head).filter(k => k !== 'none') : [];
  const clothes = wears.includes('body') ? Object.keys(wardrobe(design, 'body')).filter(k => k !== 'none') : [];
  const original = lookFor(design, 'original');
  // Its own skins, hats and clothes, drawn at one scale for the whole companion, so they compare.
  const all = sprites([...own.map(k => [design, lookFor(design, k)]),
    ...hats.map(k => [design, original, { head: k, body: 'none' }]),
    ...clothes.map(k => [design, original, { head: 'none', body: k }])]);
  const pics = { own: all.slice(0, own.length), hats: all.slice(own.length, own.length + hats.length), clothes: all.slice(own.length + hats.length) };
  const k = all.length ? fitScale(all, 56, 56, 3) : 1;

  const swatch = (look, label, on, pick, extra = '') => paintSwatch(h('button', { type: 'button', title: label, 'aria-label': label, 'aria-pressed': String(on),
    'data-focus': `swatch:${extra}:${look.key}`, onclick: pick }), look, `${extra}${on ? ' on' : ''}`);
  const chip = (label, sp, on, pick, focus, scale = k) => h('button', { type: 'button', class: 'pchip' + (on ? ' on' : ''), title: label, 'aria-label': label,
    'aria-pressed': String(on), 'data-focus': focus, onclick: pick }, sp ? picture(sp, scale) : h('span', { class: 'none', 'aria-hidden': 'true' }, '–'));
  const strip = (label, ...items) => h('div', { class: 'strip', role: 'group', 'aria-label': label }, ...items);
  // Each row's choices are one stop for the Tab key (dom.js oneStop): the skins' two strips
  // together; the parachute's colors, then its patterns, then their Show me.
  const row = (name, chosen, ...body) => h('div', { class: 'look-row' }, h('div', { class: 'look-label' }, h('span', {}, name), chosen ? h('small', {}, chosen) : null),
    oneStop(h('div', { class: 'look-body' }, ...body), '.swatch, .pchip'));

  // (What is on, not what was chosen: one of a person's own can be chosen and not be there.)
  const skinRow = row(t('skin'), skinName(design, worn),
    strip(t('skin'), shared.map(key => swatch(lookFor(design, key), skinName(design, key), worn === key, () => ctx.setCompanion({ skin: key })))),
    own.length ? strip(t('skin'), own.map((key, i) => chip(skinName(design, key), pics.own[i], worn === key, () => ctx.setCompanion({ skin: key }), `own:${key}`))) : null, theirs);
  const hat = settings.outfit.head || 'none', body = settings.outfit.body || 'none';
  const hatRow = hats.length ? row(t('hat'), hat === 'none' ? t('nothing') : hatName(hat),
    strip(t('hat'), chip(t('nothing'), null, hat === 'none', () => ctx.setCompanion({ outfit: { head: 'none' } }), 'hat:none'),
      hats.map((key, i) => chip(hatName(key), pics.hats[i], hat === key, () => ctx.setCompanion({ outfit: { head: key } }), `hat:${key}`)))) : null;
  const clothesRow = clothes.length ? row(t('clothes'), body === 'none' ? t('nothing') : clothesName(body, design),
    strip(t('clothes'), chip(t('nothing'), null, body === 'none', () => ctx.setCompanion({ outfit: { body: 'none' } }), 'clothes:none'),
      clothes.map((key, i) => chip(clothesName(key, design), pics.clothes[i], body === key, () => ctx.setCompanion({ outfit: { body: key } }), `clothes:${key}`)))) : null;

  // What it builds with. The choices are the design's own list, so a new one is here by itself.
  let blockRow = null;
  if (design.blocks) {
    const kinds = Object.keys(design.blocks), now = settings.block ?? kinds[0], blocks = kinds.map(kind => blockPicture(me, kind)), kb = fitScale(blocks, 56, 56, 4);
    blockRow = row(t('blocks'), blockName(now, design),
      strip(t('blocks'), kinds.map((kind, i) => chip(blockName(kind, design), blocks[i], now === kind, () => ctx.setCompanion({ block: kind }), `block:${kind}`, kb))));
  }

  // The parachute, only while it uses one (Getting around › Parachute).
  let chuteRow = null;
  if (possible(design, 'parachute') && can(asChosen(me), 'parachute')) {
    const chute = settings.parachute;
    const canopies = sprites(Object.keys(CHUTE_PATTERNS).map(p => [design, me.look, undefined, { color: chute.color, pattern: p }])).map(canopy);
    const kc = fitScale(canopies, 52, 18, 2);
    chuteRow = row(t('parachute'), chute.color === 'match' ? t('chuteMatch') : skinName(design, chute.color),
      strip(t('parachute'),
        swatch(me.look, t('chuteMatch'), chute.color === 'match', () => ctx.setCompanion({ parachute: { color: 'match' } }), 'match'),
        keys.map(key => swatch(lookFor(design, key), skinName(design, key), chute.color === key, () => ctx.setCompanion({ parachute: { color: key } }), 'small'))),
      oneStop(strip(t('chutePattern'),
        Object.keys(CHUTE_PATTERNS).map((p, i) => h('button', { type: 'button', class: 'chute' + (chute.pattern === p ? ' on' : ''), 'aria-pressed': String(chute.pattern === p),
          'data-focus': `pattern:${p}`, onclick: () => ctx.setCompanion({ parachute: { pattern: p } }) }, picture(canopies[i], kc), h('span', {}, patternName(p)))),
        ctx.showMeButton('parachute')), '.chute'));
  }
  return card({ section: 'looks', icon: 'looks', title: t('looks') }, skinRow, recolorRow(ctx, me), hatRow, clothesRow, blockRow, chuteRow);
}

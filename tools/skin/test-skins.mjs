// Six skins drawn here by code, to try the import on (tools/skin-to-design.mjs --test-skins, and
// its test): characters of our own, each hard in another way. Where every face of every box is in
// the file is written out as a table (from the public description at github.com/minotar/skin-spec),
// not computed as maker/skin/read.js does it, so a mistake there can't hide itself here.

// part: { side: [x, y, width, height] }. "right" is the character's own right: its right arm is on
// the left when it looks at you.
const box = (right, front, left, back, top, bottom) => ({ right, front, left, back, top, bottom });
const PARTS = {
  head: box([0, 8, 8, 8], [8, 8, 8, 8], [16, 8, 8, 8], [24, 8, 8, 8], [8, 0, 8, 8], [16, 0, 8, 8]),
  hat: box([32, 8, 8, 8], [40, 8, 8, 8], [48, 8, 8, 8], [56, 8, 8, 8], [40, 0, 8, 8], [48, 0, 8, 8]),
  body: box([16, 20, 4, 12], [20, 20, 8, 12], [28, 20, 4, 12], [32, 20, 8, 12], [20, 16, 8, 4], [28, 16, 8, 4]),
  jacket: box([16, 36, 4, 12], [20, 36, 8, 12], [28, 36, 4, 12], [32, 36, 8, 12], [20, 32, 8, 4], [28, 32, 8, 4]),
  armR: box([40, 20, 4, 12], [44, 20, 4, 12], [48, 20, 4, 12], [52, 20, 4, 12], [44, 16, 4, 4], [48, 16, 4, 4]),
  sleeveR: box([40, 36, 4, 12], [44, 36, 4, 12], [48, 36, 4, 12], [52, 36, 4, 12], [44, 32, 4, 4], [48, 32, 4, 4]),
  armL: box([32, 52, 4, 12], [36, 52, 4, 12], [40, 52, 4, 12], [44, 52, 4, 12], [36, 48, 4, 4], [40, 48, 4, 4]),
  sleeveL: box([48, 52, 4, 12], [52, 52, 4, 12], [56, 52, 4, 12], [60, 52, 4, 12], [52, 48, 4, 4], [56, 48, 4, 4]),
  legR: box([0, 20, 4, 12], [4, 20, 4, 12], [8, 20, 4, 12], [12, 20, 4, 12], [4, 16, 4, 4], [8, 16, 4, 4]),
  trouserR: box([0, 36, 4, 12], [4, 36, 4, 12], [8, 36, 4, 12], [12, 36, 4, 12], [4, 32, 4, 4], [8, 32, 4, 4]),
  legL: box([16, 52, 4, 12], [20, 52, 4, 12], [24, 52, 4, 12], [28, 52, 4, 12], [20, 48, 4, 4], [24, 48, 4, 4]),
  trouserL: box([0, 52, 4, 12], [4, 52, 4, 12], [8, 52, 4, 12], [12, 52, 4, 12], [4, 48, 4, 4], [8, 48, 4, 4]),
};
// Arms three pixels wide: the front, back, top and bottom are narrower and what follows moves up.
const SLIM = {
  armR: box([40, 20, 4, 12], [44, 20, 3, 12], [47, 20, 4, 12], [51, 20, 3, 12], [44, 16, 3, 4], [47, 16, 3, 4]),
  sleeveR: box([40, 36, 4, 12], [44, 36, 3, 12], [47, 36, 4, 12], [51, 36, 3, 12], [44, 32, 3, 4], [47, 32, 3, 4]),
  armL: box([32, 52, 4, 12], [36, 52, 3, 12], [39, 52, 4, 12], [43, 52, 3, 12], [36, 48, 3, 4], [39, 48, 3, 4]),
  sleeveL: box([48, 52, 4, 12], [52, 52, 3, 12], [55, 52, 4, 12], [59, 52, 3, 12], [52, 48, 3, 4], [55, 48, 3, 4]),
};
const AROUND = ['right', 'front', 'left', 'back'], ALL = [...AROUND, 'top', 'bottom'];

const rgba = hex => { const n = parseInt(hex.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255, hex.length === 9 ? parseInt(hex.slice(7), 16) : 255]; };

// A picture to paint on, by part and side.
function canvas(height = 64, slim = false) {
  const data = new Uint8ClampedArray(64 * height * 4);
  const parts = slim ? { ...PARTS, ...SLIM } : PARTS;
  const dot = (x, y, hex) => data.set(rgba(hex), (y * 64 + x) * 4);
  // fill(part, sides, (column, row, side, width) => color or null)
  const fill = (part, sides, color) => {
    for (const side of [].concat(sides)) {
      const [x, y, w, h] = parts[part][side];
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
        const hex = typeof color === 'function' ? color(c, r, side, w) : color;
        if (hex) dot(x + c, y + r, hex);
      }
    }
  };
  // draw(part, side, rows of letters, { letter: color }): "." leaves what's there.
  const draw = (part, side, rows, colors) => rows.forEach((line, r) => [...line].forEach((ch, c) => {
    const [x, y] = parts[part][side];
    if (ch !== '.') dot(x + c, y + r, colors[ch]);
  }));
  return { width: 64, height, data, dot, fill, draw };
}
const picture = ({ width, height, data }) => ({ width, height, data });

// The same noise on every run (mulberry32), and a color a little lighter or darker.
function noise(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const shade = (hex, by) => '#' + rgba(hex).slice(0, 3).map(v => Math.max(0, Math.min(255, Math.round(v + by))).toString(16).padStart(2, '0')).join('');

// ---------- the six ----------
// Slim arms: a gardener with red hair in a green tunic, a brown belt with a gold buckle, a leaf on
// the chest, short sleeves, one glove, striped stockings and boots.
function gardener() {
  const p = canvas(64, true), hair = '#B4441F', hair2 = '#96340F', skin = '#F0C09A', green = '#4E9B47', dark = '#3B7A38', belt = '#6A4122', stocking = '#F3EBDD', boot = '#5A3418';
  p.fill('head', ALL, skin);
  p.fill('head', ['top', 'back'], (c, r) => ((c + r) % 3 ? hair : hair2));
  p.draw('head', 'front', ['hHhhhHhh', 'hhHhhhhH', 'hssssssh', 'hssssssh', 'swessews', 'sssssssf', 'sfsmmsss', 'ssssssss'],
    { h: hair, H: hair2, s: skin, w: '#FFFFFF', e: '#2F7D4F', f: '#E0A57C', m: '#C46A5A' });
  p.draw('head', 'right', ['hhHhhhHh', 'hHhhhHhh', 'hhhhhhhs', 'hhHhhhss', 'hhhhhsss', 'Hhhhssss', 'hhhsssss', 'hhhsssss'], { h: hair, H: hair2, s: skin });
  p.draw('head', 'left', ['hhHhhhHh', 'hHhhhHhh', 'shhhhhhh', 'sshhHhhh', 'ssshhhhh', 'sssshhhH', 'ssssshhh', 'ssssshhh'], { h: hair, H: hair2, s: skin });
  p.fill('body', ALL, (c, r) => (r === 8 ? belt : r > 8 ? dark : green));
  p.draw('body', 'front', ['ggssssgg', 'gggssggg', 'gggggggg', 'gggglggg', 'ggglllgg', 'ggglllgg', 'ggggdggg', 'gggggggg', 'bbbyybbb', 'dddddddd', 'dddddddd', 'dddddddd'],
    { g: green, s: skin, l: '#C9E86A', d: dark, b: belt, y: '#F2C230' });
  for (const arm of ['armR', 'armL']) p.fill(arm, ALL, (c, r) => (r < 4 ? green : r === 4 ? dark : skin));
  p.fill('armL', AROUND, (c, r) => (r > 8 ? '#8A5A33' : null));   // a glove on its left hand only
  for (const leg of ['legR', 'legL']) p.fill(leg, ALL, (c, r) => (r < 3 ? dark : r < 9 ? (r % 2 ? stocking : '#C0392B') : boot));
  return picture(p);
}

// The old layout, 64x32: a lighthouse keeper in a striped jumper, with a grey beard and a cap in
// the second layer. No left limbs in the file.
function keeper() {
  const p = canvas(32), skin = '#D79B78', beard = '#B9BEC4', beard2 = '#9EA5AD', navy = '#23395B', white = '#EDEFF2', cap = '#1C2B45', peak = '#0E1626';
  p.fill('head', ALL, skin);
  p.draw('head', 'front', ['bbbbbbbb', 'bssssssb', 'ssssssss', 'sbbssbbs', 'swissiws', 'ssnnnnss', 'bBbmmbBb', 'BbBbbBbB'],
    { s: skin, b: beard, B: beard2, w: '#FFFFFF', i: '#3A6EA5', n: '#C68463', m: '#8E4B3A' });
  p.draw('head', 'right', ['bbbbbbbb', 'bBbbBbbs', 'bbBbbsss', 'bBbbssss', 'bbbbssss', 'bBbbbsss', 'bbbBbbbb', 'sbbbBbBb'], { s: skin, b: beard, B: beard2 });
  p.draw('head', 'left', ['bbbbbbbb', 'sbbBbbBb', 'sssbbBbb', 'ssssbbBb', 'ssssbbbb', 'sssbbbBb', 'bbbbBbbb', 'bBbBbbbs'], { s: skin, b: beard, B: beard2 });
  p.fill('head', ['top', 'back'], beard2);
  p.fill('hat', AROUND, (c, r, side) => (r < 2 ? cap : r === 2 ? (side === 'front' ? peak : '#C9A227') : null));
  p.fill('hat', 'top', cap);
  p.fill('body', ALL, (c, r) => (r > 9 ? '#4A3B2E' : r % 3 === 2 ? white : navy));
  p.fill('armR', ALL, (c, r) => (r > 9 ? skin : r % 3 === 2 ? white : navy));
  p.fill('legR', ALL, (c, r) => (r > 7 ? '#E3B43A' : '#4A3B2E'));   // tall yellow rubber boots
  return picture(p);
}

// A big second layer: a courier under a violet hood with cat ears, a pale fringe, see-through teal
// goggles, an open jacket with a bright lining over a grey shirt.
function courier() {
  const p = canvas(), hood = '#6B3FA0', hood2 = '#53307E', hair = '#F2E3C6', skin = '#8D5A3C', shirt = '#9AA3AD', lining = '#FFB52E', trouser = '#2F3542';
  p.fill('head', ALL, skin);
  p.draw('head', 'front', ['hhhhhhhh', 'hhhhhhhh', 'hhshhshh', 'ssssssss', 'swissiws', 'ssssssss', 'sssmmsss', 'ssssssss'], { h: hair, s: skin, w: '#FFFFFF', i: '#3B2A1E', m: '#6B3E28' });
  p.fill('head', ['right', 'left', 'back', 'top'], (c, r) => (r < 5 ? hair : skin));
  p.fill('hat', ['right', 'left', 'back', 'top'], (c, r) => ((c * 3 + r) % 5 ? hood : hood2));
  p.draw('hat', 'front', ['oeooooeo', 'o......o', 'O......O', 'o......o', 'ogggggGo', 'o......o', 'O......O', 'oo....oo'],
    { o: hood, O: hood2, e: '#F29CC2', g: '#2FD6C980', G: '#2FD6C980' });
  p.fill('body', ALL, shirt);
  p.draw('body', 'front', ['shhhhhhs', ...Array(11).fill('ssssssss')], { s: shirt, h: skin });
  p.fill('jacket', ['right', 'left', 'back'], (c, r) => (r === 11 ? hood2 : hood));
  p.draw('jacket', 'front', ['oy....yo', ...Array(9).fill('ooy..yoo'), 'OOy..yOO', 'OOy..yOO'], { o: hood, O: hood2, y: lining });
  for (const arm of ['armR', 'armL']) p.fill(arm, ALL, (c, r) => (r < 9 ? shirt : skin));
  for (const sleeve of ['sleeveR', 'sleeveL']) p.fill(sleeve, AROUND, (c, r) => (r < 8 ? hood : r === 8 ? lining : null));
  for (const leg of ['legR', 'legL']) p.fill(leg, ALL, (c, r) => (r > 9 ? '#EDEDED' : trouser));
  for (const leg of ['trouserR', 'trouserL']) p.fill(leg, ['right', 'front', 'left'], (c, r, side) => (side === 'front' && r > 3 && r < 7 ? '#454D60' : null));   // knee patches
  return picture(p);
}

// Almost no contrast: a figure in soot black, dark skin, dark hair, dark clothes, eyes only a
// little lighter.
function soot() {
  const p = canvas(), rnd = noise(11), skin = '#2B2320', hair = '#191615', coat = '#211E24', coat2 = '#1B191E', trouser = '#1D1C20';
  const n = (hex, by = 3) => shade(hex, (rnd() - 0.5) * 2 * by);
  p.fill('head', ALL, () => n(skin));
  p.fill('head', ['top', 'back'], () => n(hair));
  p.draw('head', 'front', ['hhhhhhhh', 'hhhhhhhh', 'h......h', '........', '.wi..iw.', '........', '..mmmm..', '........'], { h: hair, w: '#4A4340', i: '#120F0E', m: '#211917' });
  for (const side of ['right', 'left']) p.fill('head', side, (c, r) => (r < 3 || (side === 'right' ? c < 4 : c > 3) ? n(hair) : null));
  p.fill('body', ALL, (c, r) => n(r > 8 ? coat2 : coat));
  p.draw('body', 'front', ['...cc...', '...cc...', ...Array(5).fill('...b....'), 'kkkkkkkk'], { c: '#352D2A', b: '#38343D', k: '#141216' });
  for (const arm of ['armR', 'armL']) p.fill(arm, ALL, (c, r) => n(r > 9 ? skin : coat));
  for (const leg of ['legR', 'legL']) p.fill(leg, ALL, (c, r) => n(r > 9 ? '#121114' : trouser));
  return picture(p);
}

// A creature without eyes: a reef thing, coral pink with spots, gills on its cheeks and a wide mouth
// full of teeth. Its whole body is skin.
function reefling() {
  const p = canvas(), rnd = noise(5), pink = '#E8776B', spot = '#C2506B', belly = '#F7C9A8', tooth = '#FFF7E0', mouth = '#4A1030';
  const hide = (c, r) => (((c * 5 + r * 3) % 7 === 0) ? spot : shade(pink, (rnd() - 0.5) * 12));
  for (const part of ['head', 'body', 'armR', 'armL', 'legR', 'legL']) p.fill(part, ALL, hide);
  p.draw('head', 'front', ['...qq...', '........', '........', 'g......g', 'MMMMMMMM', 'MtMttMtM', 'MMtMMtMM', '.MMMMMM.'], { q: '#5FD0C5', g: '#8E2F55', M: mouth, t: tooth });
  p.draw('head', 'right', ['........', '........', '..g.g...', '..g.g...', '......MM', '......Mt', '......MM', '........'], { g: '#8E2F55', M: mouth, t: tooth });
  p.draw('head', 'left', ['........', '........', '...g.g..', '...g.g..', 'MM......', 'tM......', 'MM......', '........'], { g: '#8E2F55', M: mouth, t: tooth });
  p.fill('body', 'front', (c, r) => (c > 1 && c < 6 && r > 1 ? shade(belly, (r % 3) * -8) : null));
  for (const part of ['armR', 'armL', 'legR', 'legL']) p.fill(part, AROUND, (c, r) => (r > 9 ? '#5FD0C5' : null));   // teal claws and feet
  p.fill('hat', 'top', (c, r) => (c > 2 && c < 5 ? '#5FD0C5' : null));
  p.fill('hat', 'front', (c, r) => (r === 0 && c > 2 && c < 5 ? '#5FD0C5' : null));
  return picture(p);
}

// Many colors, shaded pixel by pixel as painted skins are, and nothing the same left and right: a
// knight with one steel arm, one odd boot, a sun on the chest, tall blue eyes and a scar.
function knight() {
  const p = canvas(), rnd = noise(77);
  const paint = (hex, spread = 14) => (c, r, side, w) => shade(hex, (rnd() - 0.5) * 2 * spread + (5.5 - r) * 2.2 - Math.abs(c - (w - 1) / 2) * 3);
  const skin = paint('#E2AE8C', 6), hair = paint('#6B4A2B', 16), red = paint('#A8323A', 14), steel = paint('#9FA9B8', 18), cloth = paint('#3A3F5C', 12), leather = paint('#5B3A22', 12);
  p.fill('head', ALL, skin);
  p.fill('head', ['top', 'back'], hair);
  p.fill('head', 'right', (c, r, s, w) => (r < 3 || c < 5 ? hair(c, r, s, w) : null));
  p.fill('head', 'left', (c, r, s, w) => (r < 3 || c > 2 ? hair(c, r, s, w) : null));
  p.fill('head', 'front', (c, r, s, w) => (r < 2 || (r === 2 && (c < 2 || c > 5)) ? hair(c, r, s, w) : null));
  p.draw('head', 'front', ['........', '........', '........', '.wb..bw.', '.wB..Bw.', '......r.', '...mm.r.', '........'], { w: '#F4F7FA', b: '#5DA0E6', B: '#2B62B0', m: '#A8655A', r: '#C4574F' });
  p.fill('body', ALL, red);
  p.draw('body', 'front', ['........', '...yy...', '..yYYy..', '.yYOOYy.', '..yYYy..', '...yy...'], { y: '#F2C230', Y: '#FFDF6E', O: '#FFF6CF' });
  p.fill('body', AROUND, (c, r, s, w) => (r === 9 ? leather(c, r, s, w) : r > 9 ? steel(c, r, s, w) : null));
  p.fill('armR', ALL, steel);
  p.fill('armR', AROUND, (c, r, s, w) => (r === 4 ? '#5F6878' : r > 9 ? '#4A5160' : null));
  p.fill('armL', ALL, red);
  p.fill('armL', AROUND, (c, r, s, w) => (r > 9 ? skin(c, r, s, w) : r > 7 ? leather(c, r, s, w) : null));
  p.fill('legR', ALL, cloth); p.fill('legL', ALL, cloth);
  p.fill('legR', AROUND, (c, r, s, w) => (r > 6 ? steel(c, r, s, w) : null));
  p.fill('legL', AROUND, (c, r, s, w) => (r > 8 ? leather(c, r, s, w) : null));
  return picture(p);
}

export const TEST_SKINS = {
  gardener: { name: 'Gardener', what: 'slim arms', draw: gardener },
  keeper: { name: 'Lighthouse keeper', what: 'old layout, 64x32', draw: keeper },
  courier: { name: 'Courier', what: 'big second layer', draw: courier },
  soot: { name: 'Soot', what: 'dark, almost no contrast', draw: soot },
  reefling: { name: 'Reefling', what: 'a creature without eyes', draw: reefling },
  knight: { name: 'Knight', what: 'many colors, two different sides', draw: knight },
};

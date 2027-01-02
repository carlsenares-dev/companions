// Four hundred apps that don't exist, for the menu's checks (menu-apps.js, settings.js), as desktop/app/installed.js gives them.
// Their icons are drawn here: a tile in one color with a light sign on it, a round one without a tile, or a light tile with a
// sign in color. Some have none.
const FIRST = 'Amber,Birch,Copper,Dapple,Ember,Fennel,Gable,Hazel,Ivory,Juniper,Kindle,Linen,Maple,Nettle,Ochre,Pebble,Quartz,Russet,Saffron,Tansy'.split(',');
const SECOND = 'Anvil,Barrow,Candle,Drum,Easel,Flagon,Gimlet,Hatbox,Inkpot,Jug,Kettle,Lantern,Mitten,Napkin,Oar,Pail,Quiver,Rake,Spindle,Teapot'.split(',');
export const APPS = FIRST.flatMap((first, i) => SECOND.map((second, k) => {
  const name = `${first} ${second}`;
  return { id: `made-up-${String(i * SECOND.length + k).padStart(3, '0')}`, name, category: null, files: [`${name}.app`, `${name}.lnk`] };
}));

const WHITE = [250, 250, 250], PALE = [244, 244, 250], COLORS = [[30, 110, 240], [200, 60, 90], [40, 170, 90], [120, 80, 220], [240, 140, 60], [20, 150, 170], [90, 95, 110]];
const far = (x, y) => Math.hypot(x - 0.5, y - 0.5), wide = x => Math.abs(x - 0.5);
const isTile = (x, y) => wide(x) < 0.42 && wide(y) < 0.42 && Math.hypot(Math.max(0, wide(x) - 0.24), Math.max(0, wide(y) - 0.24)) < 0.18;
const SIGNS = [(x, y) => far(x, y) < 0.24, (x, y) => far(x, y) < 0.3 && far(x, y) > 0.17, (x, y) => wide(x) < 0.1 && wide(y) < 0.26, (x, y) => wide(x) + wide(y) < 0.26];
const LOOKS = [
  ...SIGNS.map(isSign => (x, y, color) => (isTile(x, y) ? isSign(x, y) ? WHITE : color : null)),
  (x, y, color) => (far(x, y) < 0.38 ? color : null),
  (x, y, color) => (isTile(x, y) ? Math.hypot((x - 0.5) / 1.4, y - 0.5) < 0.17 ? color : PALE : null),
];
export const hasIcon = id => Number(id.slice(-3)) % 13 !== 5;
// The bytes of its icon, four for each pixel, `size` pixels a side.
export function iconOf(id, size) {
  const n = Number(id.slice(-3)), look = LOOKS[n % LOOKS.length], color = COLORS[n % COLORS.length], bytes = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const rgb = look((i % size + 0.5) / size, (Math.floor(i / size) + 0.5) / size, color);
    if (rgb) bytes.set([...rgb, 255], i * 4);
  }
  return bytes;
}

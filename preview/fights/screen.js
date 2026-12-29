// The two desks: a wide one, and one for a narrow page, each always of the same size (l, t, w, h of its two windows). Under the windows there is room
// for a leap over the biggest of them on the floor, and over them for a weapon that is heaved up.
export const DESKS = {
  wide: { w: 1290, h: 570, browser: [38, 176, 645, 182], writer: [710, 206, 542, 152] },
  narrow: { w: 642, h: 540, browser: [14, 176, 346, 152], writer: [374, 202, 254, 126] },
};
// Give the small covers roof space and a clear drop at either end of the window.
export function deskFor(name, choice) {
  const desk = DESKS[name];
  if (choice?.do !== 'beds' || choice.brings !== 'fall') return desk;
  const browser = [(desk.w - 354) / 2, 186, 354, desk.browser[3]];
  const writer = [(desk.w - 254) / 2, 366, 254, desk.writer[3]];
  return { ...desk, browser, writer };
}
const BAR = 30, FLOOR = 6;

// What the runtime is told about it (runtime/README.md).
export function snapshotOf({ w, h, browser, writer }, dpr = 1) {
  const edge = (owner, part, [l, t, wide], down, inset) => ({ id: `${owner}:${part}`, ownerId: owner, kind: 'edge', x1: l + inset, x2: l + wide - inset, y: t + down });
  const box = (id, z, [l, t, wide, high]) => ({ id, z, l, t, r: l + wide, b: t + high });
  return { viewport: { width: w, height: h, dpr }, layered: true, home: null, floor: { y: h - FLOOR },
    surfaces: [edge('browser', 'top', browser, 0, 4), edge('browser', 'tb0', browser, BAR, 4), edge('writer', 'top', writer, 0, 4), edge('writer', 'tb0', writer, BAR, 4)],
    occluders: [box('browser', 1, browser), box('writer', 2, writer)] };
}

// The two desks: a wide one, and one for a narrow page, each always of the same size. The windows as in fights.html.
export const DESKS = {
  wide: { w: 1290, h: 540, browser: [38, 170, 645, 292], writer: [710, 206, 542, 262] },
  narrow: { w: 642, h: 441, browser: [14, 166, 346, 208], writer: [374, 198, 254, 182] },
};
const BAR = 30, FLOOR = 6;

// What the runtime is told about it (runtime/README.md).
export function snapshotOf({ w, h, browser, writer }, dpr = 1) {
  const edge = (owner, part, [l, t, wide], down, inset) => ({ id: `${owner}:${part}`, ownerId: owner, kind: 'edge', x1: l + inset, x2: l + wide - inset, y: t + down });
  const box = (id, z, [l, t, wide, high]) => ({ id, z, l, t, r: l + wide, b: t + high });
  return { viewport: { width: w, height: h, dpr }, layered: true, home: null, floor: { y: h - FLOOR },
    surfaces: [edge('browser', 'top', browser, 0, 4), edge('browser', 'tb0', browser, BAR, 4), edge('writer', 'top', writer, 0, 4), edge('writer', 'tb0', writer, BAR, 4)],
    occluders: [box('browser', 1, browser), box('writer', 2, writer)] };
}

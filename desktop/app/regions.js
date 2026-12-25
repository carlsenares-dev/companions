// The runtime's hit regions as the app gets them (overlay.js: set_hit_regions): the parts of everyone that take clicks, in
// one list of whole pixels. A companion's are rounded outwards, and the app adds a margin (src-tauri/src/overlay). A
// thing's (`exact`), and those of a companion beside a window that covers the rest of it, are rounded inwards and get no
// margin: whatever the app takes for one, the page takes too, so no click beside it is lost.
export function toRegions(list) {
  return list.flatMap(({ id, exact, parts }) => parts.flatMap(part => (exact || part.exact ? inwards(id, part) : [outwards(id, part)])));
}
function outwards(id, { x, y, width, height }) {
  const left = Math.floor(x), top = Math.floor(y);
  return { id, x: left, y: top, width: Math.ceil(x + width) - left, height: Math.ceil(y + height) - top };
}
// (None when no whole pixel is in it.)
function inwards(id, { x, y, width, height }) {
  const left = Math.ceil(x), top = Math.ceil(y), right = Math.floor(x + width), bottom = Math.floor(y + height);
  return right > left && bottom > top ? [{ id, x: left, y: top, width: right - left, height: bottom - top, exact: true }] : [];
}

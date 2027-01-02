// Two logical pixels of room to catch one that moved between reporting its parts and the press arriving. Compare
// the places of consecutive drawings, so a change of pose in place and the motion of a neighbour add no room.
export function motionMargins(pixelScale = 1) {
  const places = new WeakMap(), margins = new Map();
  return cast => {
    margins.clear();
    for (const me of cast) {
      const last = places.get(me), here = me.hit;
      if (last && here && (last.x !== here.x || last.y !== here.y)) margins.set(me.design.id, 2 * pixelScale);
      places.set(me, here);
    }
    return margins;
  };
}

// Keep a resting companion's edges until the app converts them to screen pixels. A thing's parts and those beside
// a covering window stay strictly inside the page's boxes even if the browser rounds the pointer down.
export function toRegions(list, margins) {
  return list.flatMap(({ id, exact, parts }) => parts.flatMap(part =>
    exact || part.exact ? inwards(id, part) : [companion(id, part, margins?.get(id))]));
}
function companion(id, { x, y, width, height }, room) {
  if (!room) return { id, x, y, width, height };
  const left = Math.floor(x - room), top = Math.floor(y - room);
  return { id, x: left, y: top, width: Math.ceil(x + width + room) - left, height: Math.ceil(y + height + room) - top };
}
// (None when no whole pixel is in it.)
function inwards(id, { x, y, width, height }) {
  const left = Math.ceil(x), top = Math.ceil(y), right = Math.floor(x + width), bottom = Math.floor(y + height);
  return right > left && bottom > top ? [{ id, x: left, y: top, width: right - left, height: bottom - top, exact: true }] : [];
}

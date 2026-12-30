// The top of a companion in any look. On its own here, for one that needs nobody else (ontop.js has the rest). Not an ability itself.

// The top of a companion's drawing at `at` of its width from its middle (-1 its left end, 1 its
// right), on screen: { x, y }, or null while it isn't drawn.
export function topAt(host, at) {
  const rig = host.rig;
  if (!rig || host.alpha <= 0) return null;
  const s = host.s, c = Math.round(at * host.shape.bw / 2 - 0.5);
  let top = Infinity;
  for (const [pc, pr] of rig.px) if (Math.abs(pc - c) <= 1 && pr < top) top = pr;
  if (top === Infinity) return null;
  return { x: host.x + (c + 0.5) * s, y: host.y - host.jump + host.bob + top * s };
}

// Designs from a host's load(ids, options), all at once. When that fails, each is asked for on its own,
// so one that can't be had costs only itself: its error is in `missed` (id -> error).
export async function loadApart(load, ids, options = {}, missed = new Map()) {
  if (!ids.length) return {};
  try { return await load(ids, options); }
  catch (error) { if (ids.length === 1) { missed.set(ids[0], error); return {}; } }
  return Object.assign({}, ...await Promise.all(ids.map(id => loadApart(load, [id], options, missed))));
}

// A hat that goes away with the rest of whoever wears it, and comes back with them: the Cheshire Cat's while there is only its grin, the
// Kitsune's while it looks like a friend. Kept as restoreHead, so its settings know it meanwhile, and a new action puts it back by itself
// (settle in runtime/index.js). Not an ability itself.

export function hatOff(me) {
  if (!('restoreHead' in me)) me.restoreHead = me.outfit.head;
  me.outfit = { ...me.outfit, head: 'none' };
}
export function hatBack(me) {
  if (!('restoreHead' in me)) return;
  me.outfit = { ...me.outfit, head: me.restoreHead };
  delete me.restoreHead;
}

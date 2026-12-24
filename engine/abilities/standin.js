// Something drawn in a companion's place for a while (a folder folded up small, one that has been through a pipe):
// while `prop` is on stage the companion itself isn't seen, but it's still there: it can be clicked, picked up and
// speaks. The prop draws the stand-in, and calls hide() whenever it does. Not an ability itself.

import { props } from '../stage.js';

export function standIn(me, prop) {
  const unseen = c => (props.has(prop) ? '#00000000' : c);
  prop.hide = () => { me.tint = unseen; };
  prop.done = () => { props.delete(prop); if (me.tint === unseen) me.tint = null; };
  props.add(prop);
  prop.hide();
  return prop;
}

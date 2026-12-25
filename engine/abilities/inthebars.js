// Eyes that stay in their bars (RGB, "always" in its moves): a bar is four squares wide, its eyes in the first and the third, so
// to the right they have a square to go, to the left they'd look out of the bar, into the gap beside it; and stretched, a bar is
// three wide and has no room on either side. So from the front nobody finds it looking where there is no room, neither where a
// move has it look (pose.eyes) nor after the pointer (gaze): it looks ahead then. (The bars on their own, rgbbars.js, have eyes
// that know that by themselves.)

const knows = new WeakSet();     // those it's seen to already

const noRoom = (me, way) => me.view !== 'side' && (way === 'left' || (way === 'right' && me.shape.bw < me.shapes.normal.bw));

// `name` of `it`, read as `ahead` for as long as it says a way there is no room for.
function within(me, it, name, ahead) {
  let value = it[name];
  Object.defineProperty(it, name, { configurable: true, enumerable: true, set(to) { value = to; }, get: () => (noRoom(me, value) ? ahead : value) });
}

export default {
  label: 'Keeps its eyes in their bars',
  // Asked each time it's drawn; the first time is enough.
  swap(me) {
    if (!knows.has(me)) { knows.add(me); within(me, me.pose, 'eyes', 'center'); within(me, me, 'gaze', null); }
    return null;
  },
};

// "Less flashing" in Settings, for the whole screen: the big attacks and giants are left out, and so are the animations from files
// somebody opened (opened.js). Off until somebody switches it on. A host that has the switch says here how it stands, before the
// first companion comes and at every change, and nobody else keeps it.
let on = false;
export const lessFlashing = () => on;
export function setLessFlashing(value) { on = !!value; }

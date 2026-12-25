// Which moves can be seen in the menu's big picture (scene-show.js), in a file of its own: the menu's end asks it too
// (scene-link.js), and needs nothing else of what plays them.
//   showsHere(id, key)   false for the few that need more of a screen than there is in there
const NOT_HERE = { bat: ['dangle'], phoenix: ['phoenixtears'], 'recycle-bin': ['basketball.throw'] };
export const showsHere = (id, key) => !(Object.hasOwn(NOT_HERE, id) && NOT_HERE[id].includes(key));

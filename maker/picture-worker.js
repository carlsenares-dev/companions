// Works out drawings beside the page (picture-reader.js): the picture comes once, then one wish after the other.
import { createDrawer } from './picture-part.js';

let draw = null;
onmessage = ({ data: { picture, wish } }) => {
  if (picture) draw = createDrawer(picture);
  if (wish) postMessage(draw(wish));
};

// Makes companions of an app's icon beside the page (reader.js): the picture comes once, then what is known of the app, as in
// ../picture-worker.js.
import { createMarker } from './marked.js';

let make = null;
onmessage = ({ data: { picture, wish } }) => {
  if (picture) make = createMarker(picture);
  if (wish) postMessage(make(wish));
};

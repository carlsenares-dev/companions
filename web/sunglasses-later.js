// What the website's script has in the place of engine/sunglasses.js (web/build.mjs puts it there): many visits end before anybody
// puts on sunglasses. They are black, as on nearly everybody, until that file is here, and where it can't be had they stay so.
import { comesLater } from '../runtime/later.js';
import { loadPart } from './designs.js';

const glasses = comesLater(() => loadPart('sunglasses'), 'only black sunglasses');
export const eyeColorsIn = (look, design, worn) => (worn && glasses.ready() ? glasses.code.eyeColorsIn(look, design, worn) : look.eyes);

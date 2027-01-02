// Through the sky (Foldi), its other way to somewhere far: who opens windows all day knows that there is a sky behind them.
// The windows are those of engine/skywindows.js. One row of them at a time: while somebody else's hang there, it goes another way.

import { WAYS, openSky } from '../travel.js';
import { skyWindowsFit } from '../skywindows.js';

export default {
  label: 'Sky windows',
  size: 'big',
  often: 4,
  part: 'sky',
  ready: me => openSky(me),
  goes: (me, spot) => skyWindowsFit(me, spot),
  travel: (spot, g, from) => WAYS.skywindows(spot, g, from),
};

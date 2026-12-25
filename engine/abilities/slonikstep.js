// Small, deliberate elephant steps; the body stays whole and the feet turn at their hips.
import { bobWalk } from './patter.js';

export default {
  label: 'Elephant walk',
  walk: (ledge, toX, g, opts) => bobWalk(ledge, toX, g, opts, 0.3),
};

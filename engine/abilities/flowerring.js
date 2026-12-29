// Flowers come up all round it out of the ground, petals swirl up, and it turns about among them; then they wilt.
// (Persephone's in an outfit with only one season: stir in seasons.js.)

import { during } from '../records.js';
import { standHere } from '../acts.js';
import { stir } from './seasons.js';

export default {
  label: 'Flower ring',
  async idle(g) {
    standHere(g.me);
    if (g.me.anchor) await during(g, 'seasons', () => stir(g));
  },
};

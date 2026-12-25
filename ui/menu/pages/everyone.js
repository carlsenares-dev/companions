// Everyone: all who are on the screen stand in the big picture, and what is set here holds for all of them.
import { t } from '../../strings.js';
import { page } from '../page.js';

export const everyone = (place, does) => {
  const on = does.onScreen();
  return page(place, does, { title: t('everyone'), picture: on.length ? { scene: 'line', cast: on, pick: true } : null });
};

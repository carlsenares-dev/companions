// Add companions: all there are, to look at and to put on the screen.
import { t } from '../../strings.js';
import { page } from '../page.js';

export const add = (place, does) => page(place, does, { title: t('frame.add'), kind: 'pictures' });
// The ids of those that are new. The side bar says how many.
export const fresh = () => [];

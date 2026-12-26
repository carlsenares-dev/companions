// Make your own: companions, skins and animations of one's own. place.step says which page inside it is open.
import { t } from '../../strings.js';
import { page } from '../page.js';

export const make = (place, does) => page(place, does, { title: t('made.entry') });

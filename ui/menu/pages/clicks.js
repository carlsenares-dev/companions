// Which companions open this menu when they're clicked on the screen. It's opened from Settings.
import { t } from '../../strings.js';
import { page } from '../page.js';

export const clicks = (place, does) => page(place, does, { title: t('clicks.title'), kind: 'pictures' });

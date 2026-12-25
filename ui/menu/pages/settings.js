// Settings: how the menu looks, and what the host has to set (has.js, `settings`).
import { t } from '../../strings.js';
import { page } from '../page.js';

export const settings = (place, does) => page(place, does, { title: t('frame.settings') });

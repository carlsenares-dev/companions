// Who it is in few words, for more than one page (the website's menu leaves out some pages, so it stands by itself): "Bit and Chromie",
// "All but Termi"; "12 of 148" where that would be more than three names.
import { language } from '../../engine/i18n.js';
import { companionName } from '../content.js';
import { t } from '../strings.js';

export const FEW = 3;
export const names = (all, ids) => new Intl.ListFormat(language(), { type: 'conjunction' }).format(ids.map(id => companionName(all[id].design)));
export const allBut = (all, off, total) => off.length <= FEW ? t('clicks.but', { names: names(all, off) }) : t('moves.count', { n: total - off.length, m: total });

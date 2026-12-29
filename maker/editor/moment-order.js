// The same moments in both editors. When drawing a companion its movement comes first.
// When drawing an animation, begin with what it can do at any time.
import { MOMENTS } from '../../engine/play-moments.js';

const free = ['idle', 'dance'], moving = ['walk', 'fly', 'hop', 'travel'];
const start = [...free, ...moving, 'pointer'];
const next = ['sleep', 'fight'];
const rest = [...next, ...MOMENTS.filter(as => !start.includes(as) && !next.includes(as))];
export const FOR_PLAY = [...start, ...rest];
export const FOR_COMPANION = [...moving, ...rest, ...free, 'pointer'];

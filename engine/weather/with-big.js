// The weather with the big snowballs in it (big.js): for a host that can say whether anybody else could be watching the screen (`bigSnow` in runtime/README.md). Everybody else loads index.js, and has none of their code.
import { createWeather as withoutBig } from './index.js';
import { createBig } from './big.js';

export * from './index.js';
export const createWeather = host => withoutBig(host, { createBig });

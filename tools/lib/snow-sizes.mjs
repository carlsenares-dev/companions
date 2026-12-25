// Which sizes of snowman companions build in a test: only('big') and no other, only('small', 'tiny') those two by chance, only() all of them again, each as often as it comes.
// (engine/weather/building.js chooses among them; with one alone it is that one again and again.)
import { SNOW_WEATHER } from '../../engine/weather/snow.js';

const { sizes } = SNOW_WEATHER.building, often = Object.fromEntries(Object.entries(sizes).map(([name, size]) => [name, size.often]));
export function only(...names) { for (const name of Object.keys(sizes)) sizes[name].often = !names.length || names.includes(name) ? often[name] : 0; }

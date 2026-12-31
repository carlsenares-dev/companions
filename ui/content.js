// The names and descriptions of what companions are, have and do, as the menu shows them: English
// from the engine and the designs, any other language from its table (i18n/<code>.json). Brand
// names stay as they are (Clippy); folklore names take each language's own (Santa).
//
// The keys, for translators:
//   companion.<id>.name        a companion's name                 companion.santa.name: Santa
//   companion.<id>.kind        what it is, in a word or two, where  companion.ferris.kind: crab
//                              its name doesn't say it
//   companion.<id>.about       its description                    companion.santa.about: Santa Claus, round …
//   group.<Group>              a group of companions               group.Critters: Animals
//   action.<id>                an action from engine/catalog.js     action.bed: Sleeps in bed   (only one with a switch)
//   ability.<name>             an ability's own label (its own ways  ability.sleigh: Flying sleigh
//                              to travel and things to do, and how   ability.spook: Says boo
//                              it walks, fights and sleeps)
//   style.walk.<style>         how it walks, the engine's own ways  style.walk.profile: Strolls
//   style.attack.<style>       how it fights pests (sword)          style.attack.sword: Sword swing
//   attack.<style>.<move>      one move of an attack made of        attack.hoplite.thrust: Spear thrust
//                              several (an ability's "moves")
//   style.sleep.<style>        how it sleeps (bed, sit)             style.sleep.bed: Sleeps in bed
//   skin.<key>                 a skin every companion has           skin.rainbow: Rainbow
//   skin.<id>.<key>            a companion's own skin               skin.santa.nikolaus: St. Nikolaus
//   hat.<key>, clothes.<key>   an outfit                            hat.crown: Crown
//   block.<key>                what a player skin builds with       block.linen: Linen
//   pattern.<key>              a parachute's pattern                pattern.dots: Polka dots
//   object.<id>                a thing that is there to put into    object.bench: Bench         (the one to sit on)
//                              an animation (maker/objects.json)
//   objectGroup.<Group>        a group of those things              objectGroup.Outdoors: Outdoors
//   level.<key>                a behavior level (and still)         level.background: Background
//   size.<step>                a companion's size next to others    size.-2: Tiny
//   say.<English>              what a companion says in a bubble    say.Ho ho ho!: Ho ho ho!
//                              (engine/speech.js), keyed by the
//                              English as written
// tools/strings.mjs collects every one of them, with the menu's (ui/strings.js), into
// i18n/source/en.json, the English the translators work from, and checks each language's table.
import { tr } from '../engine/i18n.js';
import { attackStyle, sleepStyle, walkStyle } from '../engine/catalog.js';
import { ability } from '../engine/abilities.js';
import { recipe, lookFor } from '../engine/skins.js';
import { OUTFITS, wardrobe } from '../engine/outfits.js';
import { CHUTE_PATTERNS } from '../engine/props.js';
import { SIZES } from '../engine/companion.js';
import { ACTIVITY, OWN_LEVELS, STILL } from '../engine/activity.js';
import { GROUP_ORDER, groupOf } from './groups.js';

// Companions in the order of their groups.
export { GROUP_ORDER, groupOf };
const rank = me => GROUP_ORDER.indexOf(groupOf(me.design)) + 1 || GROUP_ORDER.length + 1;
export const inListOrder = companions => [...companions].sort((a, b) => rank(a) - rank(b));

// The engine's own ways of walking, fighting and sleeping (the others are abilities with a label).
export const WALKS = { walk: 'Walks', profile: 'Strolls', hop: 'Hops', fly: 'Flies', roll: 'Rolls', none: 'Floats' };
export const ATTACKS = { sword: 'Sword swing' };
export const SLEEPS = { bed: 'Sleeps in bed', sit: 'Naps' };
// The screen's behavior levels, and a companion's own: those and Still, which only a companion can be.
export const SCREEN_LEVELS = Object.keys(ACTIVITY);
export const LEVELS = Object.keys(OWN_LEVELS);

export const companionName = design => tr(`companion.${design.id}.name`, design.name);
export const about = design => tr(`companion.${design.id}.about`, design.about || '');
export const kindName = design => tr(`companion.${design.id}.kind`, design.kind || '');
// (Two groups are called otherwise than they are in the designs.)
const GROUPS = { Critters: 'Animals', Mythology: 'Myths' };
export const groupInEnglish = group => GROUPS[group] ?? group;
export const groupName = group => tr(`group.${group}`, groupInEnglish(group));
// An action from the catalog, or one of the design's own (an ability: its label).
export const actionName = action => (action.own ? tr(`ability.${action.id}`, action.label) : tr(`action.${action.id}`, action.label));
const styleName = (kind, name, builtIn) => (Object.hasOwn(builtIn, name) ? tr(`style.${kind}.${name}`, builtIn[name])
  : tr(`ability.${name}`, ability(name)?.label || name));
export const walkName = design => styleName('walk', walkStyle(design), WALKS);
export const hopName = design => (design.moves?.hop ? tr(`ability.${design.moves.hop}`, ability(design.moves.hop)?.label || design.moves.hop) : '');
export const attackName = design => styleName('attack', attackStyle(design), ATTACKS);
// One of its attacks, where it has several (attackMoves in engine/catalog.js).
export const attackMoveName = ({ id, label }) => tr(id, label);
export const sleepName = design => styleName('sleep', sleepStyle(design), SLEEPS);
export function skinName(design, key) {
  const label = lookFor(design, key).label;
  const skin = recipe(key);
  if (key.startsWith('my-') || skin?.hex) return label;      // (a person's own: the name in its file)
  return skin ? tr(`skin.${key}`, label) : tr(`skin.${design.id}.${key}`, label);
}
// The same for whoever can't see it: two colors of somebody's own can both be called "Blue".
export function skinNameHeard(design, key) {
  const name = skinName(design, key), { hex } = recipe(key) ?? {};
  return hex && name !== hex ? `${name} ${hex}` : name;
}
// Those that only it has, as they are called here and in English: somebody looks for "Husky" or "Neptune" (ui/search.js).
export const ownSkinNames = design => Object.entries(design.skins ?? {}).filter(([, skin]) => skin?.label).map(([key, { label }]) => [key.startsWith('my-') ? label : tr(`skin.${design.id}.${key}`, label), label]);
// (One that a person made has the name they gave it. It's among those that this design can wear.)
export const hatName = (key, design = null) => (Object.hasOwn(OUTFITS.head, key) || !design ? tr(`hat.${key}`, OUTFITS.head[key] ?? key) : wardrobe(design, 'head')[key] ?? key);
export const clothesName = (key, design = null) => tr(`clothes.${key}`, OUTFITS.body[key] ?? design?.clothes?.[key] ?? key);
export const blockName = (key, design) => tr(`block.${key}`, design.blocks[key] ?? key);
export const patternName = key => tr(`pattern.${key}`, CHUTE_PATTERNS[key] ?? key);
// A thing of maker/objects.json, as it is there, and the group it says.
export const objectName = ({ id, object }) => tr(`object.${id}`, object.name);
export const objectGroupName = group => tr(`objectGroup.${group}`, group);
export const levelName = key => tr(`level.${key}`, OWN_LEVELS[key]?.label ?? key);
// The level of everybody without one of their own (options: the runtime's getOptions()). Where the system asks for less motion that is Still
// until somebody chooses one.
export const levelForAll = ({ activity, activityChosen, reducedMotion }) => (reducedMotion && !activityChosen ? STILL : activity);
export const sizeName = step => tr(`size.${step}`, SIZES[step] ?? String(step));

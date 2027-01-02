// What the website's script has in the place of engine/clothes.js (web/build.mjs puts it there): few companions ever wear clothes. They come
// with the colors a person chose, in the same file and along with the menu, and are handed to takeClothes() before those: takePaint()
// tells the runtime. Until then nobody has any on (outfitHere in engine/outfits.js).
export let HERE = false, drawClothes = () => {};
export function takeClothes(clothes) { ({ HERE, drawClothes } = clothes); }

// How the runtime gets the code for the colors a person chose (engine/paint.js) and for clothes (engine/clothes.js): not at all, it's
// here from the start, with everything else. The website's script goes without it: its build (web/build.mjs) replaces this module with a
// function that loads both from a file of their own, and those two with web/paint-later.js and web/clothes-later.js.
export default null;

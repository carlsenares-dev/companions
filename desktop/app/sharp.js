// How many pixels an overlay's canvas has for each pixel of its page.
//
// The canvas is as large as the screen, and in a Retina screen's own pixels it has four for each point: with one the page
// needs less memory (README, What it costs). So where the screen has two or more to a point the canvas has one, and the
// browser enlarges it without smoothing (overlay.css): a companion's squares are whole points anyway and look the same.
// What is turned, or slides by less than a point, shows larger steps. "Extra sharp" in the settings gives the canvas all of the screen's pixels.
//
// `pixels`: the screen's to one of the page's (devicePixelRatio). A canvas can't have a part of a pixel, so with 1.25 it has one.
// `halves`: whether this system's overlays do this at all (config.halvesCanvas: on a Mac).
// `size`: the one everybody has. At 2.5 a square is two and a half points, which only the screen's own pixels can draw evenly.
export function canvasDpr({ pixels, halves, sharp, size }) {
  if (!Number.isInteger(pixels)) return 1;
  return halves && !sharp && Number.isInteger(size) ? 1 : pixels;
}

// Reading what is on a canvas. One that the graphics card draws can't be read everywhere: with the WebKit of macOS 27 (seen on
// GitHub's machines) getImageData and createImageBitmap throw there, and toDataURL and toBlob give nothing. One that is told it is
// read often (`willReadFrequently`) stays in the computer's memory and can be read, also what was copied onto it from any other. So a
// canvas is drawn as always, and only a copy of it is read. (Nothing else gets that setting: in memory turned parts come out a
// little different, and what is drawn from there onto the screen has to be sent to the card first.)
//   inMemory(w, h)          a context to read from, of a canvas of its own
//   readBack(canvas, into)  its pixels ({ width, height, data }), through a copy in `into`, for whoever reads the same one again and
//                           again. It can still throw or give nothing but empty pixels (too little memory, lost.js).
export function inMemory(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return canvas.getContext('2d', { willReadFrequently: true });
}
export function readBack(canvas, into = inMemory(canvas.width, canvas.height)) {
  const { width, height } = canvas;
  into.clearRect(0, 0, width, height);
  into.drawImage(canvas, 0, 0);
  return into.getImageData(0, 0, width, height);
}

// What toDataURL gives for a canvas of the page, for the checks that compare two pictures: the same text for the same picture. Where a
// canvas gives none the text is `data:,` every time, and two of those would pass for the same picture: so the check ends there.
//   const { readPicture } = await import('/tools/webkit/read-canvas.js');
export function readPicture(canvas) {
  const { width, height } = canvas, picture = canvas.toDataURL();
  if (width && height && !picture.startsWith('data:image/png')) throw new Error(`a canvas of ${width} x ${height} gives no picture: ${picture.slice(0, 20)}`);
  return picture;
}

// The squares of a thing, made once for each shape it has and kept as long as the thing is there: squares(shape, make), with a number that
// says which shape it is. (A list made anew in every frame is the most memory a scene takes.) Not an ability itself.

export function keptSquares() {
  const kept = new Map();
  return (shape, make) => {
    if (!kept.has(shape)) kept.set(shape, make());
    return kept.get(shape);
  };
}

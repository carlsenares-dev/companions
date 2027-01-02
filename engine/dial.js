// Where the hands of a clock point at a wall-clock time, in turns from the top.
export function dialTurns(time) {
  const d = new Date(time), min = d.getMinutes() + d.getSeconds() / 60;
  return [((d.getHours() % 12) + min / 60) / 12, min / 60];
}

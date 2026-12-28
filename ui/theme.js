// Saved menu preferences. The first of each is the default.
export const LOOK = {
  theme: ['system', 'light', 'dark'],
  density: ['comfortable', 'compact'],
  color: ['sky', 'lilac', 'mint', 'rose', 'peach'],
  moves: ['tiles', 'groups'],
  dots: ['dots', 'pictures'],
};
export function readLook(runtime) {
  return Object.fromEntries(Object.entries(LOOK).map(([key, choices]) => {
    const saved = runtime.getPreference('panel.' + key, choices[0]);
    return [key, choices.includes(saved) ? saved : choices[0]];
  }));
}
export function saveLook(runtime, key, value) {
  if (LOOK[key]?.includes(value)) runtime.setPreference('panel.' + key, value);
}

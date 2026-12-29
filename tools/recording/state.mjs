import { coordinate } from './canvas.mjs';

export const byName = (a, b) => a < b ? -1 : a > b ? 1 : 0;
// Prop objects can point back to their owners, surfaces, and to one another.
// The picture also observes effects whose live coordinates are in closures.
export function plain(value, depth = 4) {
  if (typeof value === 'number') return coordinate(value);
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (!value || typeof value !== 'object' || !depth) return undefined;
  if (value.design?.id && value.pose) return value.design.id;
  if (value.geom && value.id) return value.id;
  if (Array.isArray(value)) return value.map(item => plain(item, depth - 1));
  if (value instanceof Map) return [...value].map(([key, data]) => [plain(key, depth - 1), plain(data, depth - 1)]);
  if (value instanceof Set) return [...value].map(item => plain(item, depth - 1));
  const result = {};
  for (const key of Object.keys(value).sort(byName)) {
    const field = plain(value[key], depth - 1);
    if (field !== undefined) result[key] = field;
  }
  return result;
}

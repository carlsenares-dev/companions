import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { fps } from './scenes.mjs';

export const manifest = (names, seconds) => ({ format: 'companions recording 1', scenes: names, seconds, fps });

function reader(file) {
  const fd = openSync(file, 'r');
  const end = fstatSync(fd).size;
  let at = 0;
  const read = (offset, bytes) => {
    const buffer = Buffer.allocUnsafe(bytes);
    if (readSync(fd, buffer, 0, bytes, offset) !== bytes) throw new Error('Incomplete recording');
    return buffer;
  };
  const header = () => {
    if (at === end) return null;
    const buffer = read(at, Math.min(4096, end - at)), newline = buffer.indexOf(10);
    if (newline < 0) throw new Error('Missing recording header');
    at += newline + 1;
    return JSON.parse(buffer.toString('utf8', 0, newline));
  };
  return {
    close: () => closeSync(fd),
    header,
    block() {
      const row = header();
      if (row === null) return null;
      const [scene, second, hash, bytes] = row, offset = at;
      if (typeof scene !== 'string' || !Number.isInteger(second) || !/^[a-f0-9]{64}$/.test(hash)
        || !Number.isSafeInteger(bytes) || bytes < 0 || at + bytes > end) throw new Error('Invalid recording block');
      at += bytes;
      return {
        scene, second, hash,
        lines: () => bytes ? read(offset, bytes).toString('utf8').trimEnd().split('\n') : [],
      };
    },
  };
}

export function readManifest(file) {
  const recording = reader(file);
  try {
    const header = recording.header();
    if (header?.format !== manifest().format || header.fps !== fps || !Array.isArray(header.scenes)
      || !Number.isInteger(header.seconds) || header.seconds < 1) throw new Error('Unknown recording format');
    return header;
  } finally { recording.close(); }
}

function atPath(object, path) {
  for (const key of path) object = object?.[key];
  return object;
}
function difference(before, now, path = []) {
  if (Object.is(before, now)) return null;
  if (before && now && typeof before === 'object' && typeof now === 'object') {
    for (const key of new Set([...Object.keys(before), ...Object.keys(now)])) {
      const found = difference(before[key], now[key], [...path, key]);
      if (found) return found;
    }
    return null;
  }
  return { path, before, now };
}

const groups = new Set(['companions', 'props']);
const sampled = new Set(['canvas', 'options', 'weather', 'party', 'duel']);
function replay(state, row) {
  for (const [group, delta] of Object.entries(row ?? {})) {
    if (groups.has(group)) {
      for (const [id, values] of Object.entries(delta)) {
        const bucket = state[group] ??= {};
        if (values === null) delete bucket[id];
        else Object.assign(bucket[id] ??= {}, values);
      }
    } else if (sampled.has(group)) state[group] = delta;
  }
}
function states(file, scene, beforeSecond) {
  const recording = reader(file), state = {};
  try {
    recording.header();
    for (let block; (block = recording.block()) !== null;) {
      if (block.scene !== scene) continue;
      if (block.second >= beforeSecond) break;
      for (const line of block.lines()) replay(state, JSON.parse(line)[1]);
    }
    return state;
  } finally { recording.close(); }
}

const fieldOf = path => {
  const [group, id, ...fields] = path;
  const name = fields.join(' / ');
  if (group === 'companions') return `${id}${name ? ' / ' + name : ''}`;
  if (group === 'props') return `prop ${id}${name ? ' / ' + name : ''}`;
  if (group === 'random' && id !== undefined) return `random draw ${Number(id) + 1} of this frame${fields[0] === '0' ? ' / source' : fields[0] === '1' ? ' / value' : ''}`;
  if (group === 'storage' && id !== undefined) return `storage write ${Number(id) + 1}${fields[0] === '0' ? ' / name' : fields[0] === '1' ? ' / value' : ''}`;
  return path.join(' / ');
};
const value = thing => thing === undefined ? '(absent)' : JSON.stringify(thing);
function describe(scene, frame, diff) {
  return `${scene}, ${(frame / fps).toFixed(3)}s (frame ${frame}), ${fieldOf(diff.path)}\nBefore ${value(diff.before)}\nNow    ${value(diff.now)}`;
}

export function compare(beforeFile, nowFile) {
  const a = reader(beforeFile), b = reader(nowFile);
  try {
    const before = a.header(), now = b.header();
    if (JSON.stringify(before) !== JSON.stringify(now)) return `Recording settings differ\nBefore ${value(before)}\nNow    ${value(now)}`;
    let left, right, previous;
    for (;;) {
      left = a.block(); right = b.block();
      if (!left && !right) return null;
      if (left?.scene !== right?.scene || left?.second !== right?.second) {
        return `Recording blocks differ\nBefore ${left ? `${left.scene} at ${left.second}s` : '(end)'}\nNow    ${right ? `${right.scene} at ${right.second}s` : '(end)'}`;
      }
      if (left.hash !== right.hash) break;
      previous = left;
    }
    const { scene, second } = left;
    const linesA = left.lines(), linesB = right.lines();
    const rowsA = new Map(linesA.map(line => JSON.parse(line))), rowsB = new Map(linesB.map(line => JSON.parse(line)));
    const indexes = [...new Set([...rowsA.keys(), ...rowsB.keys()])].sort((a, b) => a - b);
    const shared = states(beforeFile, scene, second);
    const A = structuredClone(shared), B = structuredClone(shared);
    for (const frame of indexes) {
      const old = rowsA.get(frame) ?? {}, fresh = rowsB.get(frame) ?? {};
      replay(A, old); replay(B, fresh);
      const diff = difference(old, fresh);
      if (!diff) continue;
      if (groups.has(diff.path[0]) || sampled.has(diff.path[0])) {
        diff.before = atPath(A, diff.path);
        diff.now = atPath(B, diff.path);
        if (Object.is(diff.before, diff.now)) continue;
      }
      const adjacent = (block, end) => block?.scene === scene ? (end ? block.lines().slice(-2) : block.lines().slice(0, 2)) : [];
      function nearby(lines, next) {
        const all = [...adjacent(previous, true), ...lines, ...adjacent(next, false)];
        const at = all.findIndex(line => JSON.parse(line)[0] >= frame);
        return (at < 0 ? all.slice(-2) : all.slice(Math.max(0, at - 2), at + 3)).join('\n');
      }
      return `${describe(scene, frame, diff)}\n\nBefore frames\n${nearby(linesA, a.block())}\n\nNow frames\n${nearby(linesB, b.block())}`;
    }
    return `${scene} at ${second}s has different frame data`;
  } finally { a.close(); b.close(); }
}

// Reads the YAML a workflow of ours is written in, so that tests can ask what a job may do instead of
// searching its text: maps and lists by their indentation, `key: |` blocks, "quoted" and 'quoted'
// words, [short, lists] and { short: maps }. Anything else (anchors, tags, folded blocks) is an error, never
// a guess. (Node has no YAML reader, and a package only for this isn't worth it.)

/** The text as objects, arrays and strings; true, false and whole numbers as themselves. */
export function readYaml(text) {
  const lines = text.split('\n').map((raw, i) => ({ raw, number: i + 1, indent: raw.search(/\S/) }));
  let at = 0;
  const fail = (line, why) => { throw new Error(`line ${line.number}: ${why}: ${line.raw.trim()}`); };
  const skip = () => { while (at < lines.length && (lines[at].indent < 0 || lines[at].raw[lines[at].indent] === '#')) at++; };

  // A value on one line, without the comment after it.
  function scalar(word, line) {
    const quoted = /^(?:'((?:[^']|'')*)'|"([^"\\]*)")\s*(?:#.*)?$/.exec(word);
    if (quoted) return quoted[1]?.replaceAll("''", "'") ?? quoted[2];
    const plain = word.replace(/\s+#.*$/, '').trim();
    if (plain === '{}') return {};
    const short = /^\{ ([\w-]+: [^{}[\]'"]+) \}$/.exec(plain);
    if (short) return Object.fromEntries(short[1].split(/,\s*/).map((one) => { const [key, value] = one.split(/:\s+/); return [key, scalar(value ?? '', line)]; }));
    const list = /^\[(.*)\]$/.exec(plain);
    if (list) return list[1].trim() ? list[1].split(/,\s*/).map((one) => scalar(one.trim(), line)) : [];
    if (/^['"&*!>|{[%@`]/.test(plain) || /:\s/.test(plain)) fail(line, 'more YAML than this reads');
    if (/^-?\d+$/.test(plain)) return Number(plain);
    return { true: true, false: false, '': null }[plain] ?? (plain === '' ? null : plain);
  }

  // `key: |`: every line further in than its key, as it is.
  function block(outer) {
    const taken = [];
    while (at < lines.length && (lines[at].indent < 0 || lines[at].indent > outer)) taken.push(lines[at++].raw);
    while (taken.length && !taken.at(-1).trim()) taken.pop();
    const cut = Math.min(...taken.filter((l) => l.trim()).map((l) => l.search(/\S/)));
    return `${taken.map((l) => l.slice(cut)).join('\n')}\n`;
  }

  function map(indent) {
    const all = {};
    for (skip(); at < lines.length && lines[at].indent === indent; skip()) {
      const line = lines[at];
      const found = /^([\w-]+|'[^']+'):(?:\s+(.*))?$/.exec(line.raw.slice(indent));
      if (!found) {
        if (line.raw.startsWith('- ', indent)) break;
        fail(line, 'not a key');
      }
      const key = found[1].replaceAll("'", '');
      if (Object.hasOwn(all, key)) fail(line, 'a key twice');
      const rest = (found[2] ?? '').replace(/^#.*$/, '');
      at++;
      if (/^\|\s*(#.*)?$/.test(rest)) all[key] = block(indent);
      else if (rest) all[key] = scalar(rest, line);
      else {
        skip();
        const next = lines[at];
        // (A list may stand as far out as its key.)
        const list = next && next.raw.startsWith('- ', next.indent) && next.indent >= indent;
        all[key] = list ? items(next.indent) : next && next.indent > indent ? map(next.indent) : null;
      }
    }
    if (at < lines.length && lines[at].indent > indent) fail(lines[at], 'further in than its neighbors');
    return all;
  }

  function items(indent) {
    const all = [];
    for (skip(); at < lines.length && lines[at].indent === indent && lines[at].raw.startsWith('- ', indent); skip()) {
      const line = lines[at];
      const rest = line.raw.slice(indent + 2);
      if (/^\s*[\w-]+:(\s|$)/.test(rest)) {
        // The item's first key stands behind the dash.
        const inner = indent + 2 + rest.search(/\S/);
        lines[at] = { ...line, raw: ' '.repeat(inner) + rest.trimStart(), indent: inner };
        all.push(map(inner));
      } else {
        at++;
        all.push(scalar(rest, line));
      }
    }
    return all;
  }

  const all = map(0);
  skip();
  if (at < lines.length) fail(lines[at], 'not part of anything');
  return all;
}

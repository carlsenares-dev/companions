// Checks an update's signature the way an installed copy will (tauri-plugin-updater): made with the
// key whose public half is inside the app, over exactly this file, for exactly this version. A
// release signed with any other key would look fine and then be refused by every copy, for good.
//
//   node scripts/verify-update.mjs <file> [<signature file>] [--version <version>] [--config <file>]
//
// The signature is `<file>.sig` unless named, the version the app's (version.mjs), the public key
// `plugins.updater.pubkey` of tauri.conf.json, with --config's file laid over it as `tauri build
// --config` does. Exit code 0: an installed copy takes it. 1: it doesn't, and why.
//
// The signatures are minisign's (https://jedisct1.github.io/minisign/), as `tauri signer sign` writes
// them, in base64: an Ed25519 signature over the file's BLAKE2b hash, and a second one over the first
// and the "trusted" comment, which names the version. Node has both, so nothing is installed for it.

import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { appConfig, command, options } from './release-files.mjs';
import { currentVersion } from './version.mjs';

const COMMENT = 'trusted comment: ';

// Strictly: Node would skip over characters that aren't base64, the app refuses them.
function base64(text, what, length) {
  const bytes = Buffer.from(text, 'base64');
  if (!text || bytes.toString('base64') !== text) throw new Error(`${what} isn't base64`);
  if (length !== undefined && bytes.length !== length) throw new Error(`${what} has ${bytes.length} bytes, not ${length}`);
  return bytes;
}

// (The app refuses what isn't UTF-8 too, also in the comments.)
function lines(text, what) {
  const bytes = base64(text, what);
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes).replace(/\n$/, '').split('\n');
  } catch {
    throw new Error(`${what} isn't text`);
  }
}

// As minisign writes a key's number: its eight bytes, the last one first.
const number = (id) => Buffer.from(id).reverse().toString('hex').toUpperCase();

/** The public key in tauri.conf.json: { id, number, key }. */
export function readPublicKey(pubkey) {
  const [, line = ''] = lines(pubkey, 'the public key');
  const bytes = base64(line, "the public key's second line", 42);
  if (bytes.toString('latin1', 0, 2) !== 'Ed') throw new Error("the public key isn't one of minisign's");
  const id = bytes.subarray(2, 10);
  const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: bytes.subarray(10).toString('base64url') }, format: 'jwk' });
  return { id, number: number(id), key };
}

/** A `.sig` file's parts. Nothing in it is trustworthy before `verifyUpdate` has checked it. */
export function readSignature(signature) {
  // (Tauri's have about 400 characters.)
  if (signature.length > 4096) throw new Error(`the signature is ${signature.length} characters long`);
  const text = lines(signature, 'the signature');
  if (text.length !== 4) throw new Error(`the signature has ${text.length} lines, not 4`);
  const [, first, comment, second] = text;
  if (!comment.startsWith(COMMENT)) throw new Error('the signature has no trusted comment');
  const bytes = base64(first, "the signature's second line", 74);
  // "ED" is over the file's hash, "Ed" (minisign's older way, which Tauri never writes) over the file.
  if (bytes.toString('latin1', 0, 2) !== 'ED') throw new Error("the signature isn't over the file's hash");
  return {
    id: bytes.subarray(2, 10),
    signature: bytes.subarray(10),
    comment: comment.slice(COMMENT.length),
    commentSignature: base64(second, "the signature's last line", 64),
  };
}

/** What the trusted comment says: `timestamp:<t>\tfile:<name>\tversion:<v>`. */
const field = (comment, name) => comment.split('\t').find((f) => f.startsWith(`${name}:`))?.slice(name.length + 1);

/**
 * Throws unless an installed copy with this public key takes `data` as the update to `version`.
 * `signature` is the .sig file's text, `pubkey` the one in tauri.conf.json.
 */
export function verifyUpdate({ data, signature, pubkey, version }) {
  const own = readPublicKey(pubkey);
  const signed = readSignature(signature.trim());
  if (!own.id.equals(signed.id)) {
    throw new Error(`signed with another key (${number(signed.id)}) than the one in the app (${own.number})`);
  }
  const hash = createHash('blake2b512').update(data).digest();
  if (!verify(null, hash, own.key, signed.signature)) throw new Error("the signature doesn't fit the file");
  if (!verify(null, Buffer.concat([signed.signature, Buffer.from(signed.comment)]), own.key, signed.commentSignature)) {
    throw new Error("the signature doesn't fit its comment");
  }
  // Only now does the comment count.
  const announced = field(signed.comment, 'version');
  if (announced !== version) throw new Error(`signed for version ${announced ?? '(none)'}, not ${version}`);
  return { key: own.number, version, file: field(signed.comment, 'file') };
}

await command(import.meta.url, (argv) => {
  const { args, config, version = currentVersion() } = options(argv, ['config', 'version']);
  const [file, signature = `${file}.sig`] = args;
  if (!file || args.length > 2) {
    throw new Error('usage: node scripts/verify-update.mjs <file> [<signature file>] [--version <version>] [--config <file>]');
  }
  const { pubkey } = appConfig(config);
  const { key } = verifyUpdate({ data: readFileSync(file), signature: readFileSync(signature, 'utf8'), pubkey, version });
  console.log(`${file}: signed for ${version} with the app's key ${key}`);
});

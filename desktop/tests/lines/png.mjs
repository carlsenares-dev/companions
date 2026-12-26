// Writes RGBA pixels as a PNG, for the bench's pictures (web/test/png.mjs reads them).
import zlib from 'node:zlib';

const chunk = (kind, body) => {
  const head = Buffer.from(kind, 'latin1'), out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0); head.copy(out, 4); body.copy(out, 8);
  out.writeUInt32BE(zlib.crc32(Buffer.concat([head, body])), 8 + body.length);
  return out;
};

export function encodePng({ width, height, data }) {
  const head = Buffer.alloc(13), rows = Buffer.alloc(height * (width * 4 + 1));
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 6, 0, 0, 0], 8);
  for (let y = 0; y < height; y++) Buffer.from(data.buffer, data.byteOffset + y * width * 4, width * 4).copy(rows, y * (width * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

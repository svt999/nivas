// Generates the placeholder PWA icons in public/icons/ (a white "N" on the primary colour).
// Run once with `node scripts/generate-icons.js`; replace the PNGs with designed icons later.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PRIMARY = [0x1b, 0x5e, 0x8c];
const WHITE = [0xff, 0xff, 0xff];

function crc32(buf) {
  let c;
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

// "N": two vertical bars and a diagonal, inside a safe zone (maskable icons crop ~10%).
function isLetter(x, y, size) {
  const m = size * 0.28;
  const w = size * 0.12;
  const left = x >= m && x < m + w;
  const right = x >= size - m - w && x < size - m;
  const inY = y >= m && y < size - m;
  const t = (y - m) / (size - 2 * m);
  const diagX = m + t * (size - 2 * m - w);
  const diag = x >= diagX && x < diagX + w;
  return inY && (left || right || diag);
}

function png(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = isLetter(x, y, size) ? WHITE : PRIMARY;
      const i = y * (size * 3 + 1) + 1 + x * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(out, { recursive: true });
for (const size of [180, 192, 512]) {
  fs.writeFileSync(path.join(out, `icon-${size}.png`), png(size));
}
fs.copyFileSync(
  path.join(out, 'icon-192.png'),
  path.join(__dirname, '..', 'public', 'favicon.png'),
);
console.log('Icons written to public/icons');

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(__dirname, '../assets/icons');
fs.mkdirSync(iconsDir, { recursive: true });

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = wx * vx + wy * vy;
  if (c1 <= 0) return Math.hypot(px - ax, py - ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - bx, py - by);
  const b = c1 / c2;
  return Math.hypot(px - (ax + b * vx), py - (ay + b * vy));
}

function renderAuraIconRgba(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.44;
  const cornerRadius = size * 0.24;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x + 0.5;
      const ny = y + 0.5;

      // Rounded square SDF
      const dx = Math.max(Math.abs(nx - cx) - (radius - cornerRadius), 0);
      const dy = Math.max(Math.abs(ny - cy) - (radius - cornerRadius), 0);
      const sdf = Math.hypot(dx, dy) - cornerRadius;

      if (sdf > 1.2) {
        buf[idx + 3] = 0;
        continue;
      }

      const aa = Math.max(0, Math.min(1, 1.2 - sdf));

      // Background dark espresso gradient with orange top-right radial glow
      const glow = Math.max(0, 1 - Math.hypot((nx - size * 0.62) / (size * 0.55), (ny - size * 0.36) / (size * 0.55)));
      let r = 18 + glow * 42;
      let g = 10 + glow * 16;
      let b = 8 + glow * 8;

      // Illuminated 1px/2px orange rim
      if (sdf > -size * 0.045) {
        const rimT = Math.max(0, Math.min(1, (sdf + size * 0.045) / (size * 0.03)));
        r = r * (1 - rimT * 0.85) + 255 * rimT * 0.85;
        g = g * (1 - rimT * 0.85) + 122 * rimT * 0.85;
        b = b * (1 - rimT * 0.85) + 38 * rimT * 0.85;
      }

      // Stylized glowing 'A' glyph (two slanted legs + glowing crossbar delta)
      const ux = nx / size;
      const uy = ny / size;
      const dLeft = distToSegment(ux, uy, 0.5, 0.24, 0.3, 0.74);
      const dRight = distToSegment(ux, uy, 0.5, 0.24, 0.7, 0.74);
      const dBar = distToSegment(ux, uy, 0.39, 0.58, 0.61, 0.58);
      const minD = Math.min(dLeft, dRight, dBar);

      const stroke = 0.068;
      if (minD < stroke + 0.06) {
        const glowAmt = Math.max(0, 1 - minD / (stroke + 0.06));
        r = Math.min(255, r + glowAmt * 90);
        g = Math.min(255, g + glowAmt * 35);
      }
      if (minD <= stroke) {
        const core = Math.max(0, Math.min(1, (stroke - minD) / 0.025));
        const tY = Math.max(0, Math.min(1, (uy - 0.24) / 0.5));
        const gr = 255;
        const gg = Math.round(176 - tY * 70);
        const gb = Math.round(92 - tY * 66);
        r = r * (1 - core) + gr * core;
        g = g * (1 - core) + gg * core;
        b = b * (1 - core) + gb * core;
      }

      buf[idx] = Math.round(Math.max(0, Math.min(255, r)));
      buf[idx + 1] = Math.round(Math.max(0, Math.min(255, g)));
      buf[idx + 2] = Math.round(Math.max(0, Math.min(255, b)));
      buf[idx + 3] = Math.round(aa * 255);
    }
  }
  return buf;
}

function buildIco(pngFrames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Icon type
  header.writeUInt16LE(pngFrames.length, 4);

  const dirEntries = [];
  let offset = 6 + pngFrames.length * 16;

  for (const frame of pngFrames) {
    const entry = Buffer.alloc(16);
    entry[0] = frame.size >= 256 ? 0 : frame.size;
    entry[1] = frame.size >= 256 ? 0 : frame.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(frame.png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += frame.png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngFrames.map((f) => f.png)]);
}

const sizes = [16, 32, 48, 64, 128, 256];
const frames = sizes.map((size) => ({
  size,
  png: encodePng(size, size, renderAuraIconRgba(size)),
}));

fs.writeFileSync(path.join(iconsDir, 'aura.ico'), buildIco(frames));
fs.writeFileSync(path.join(iconsDir, 'aura-256.png'), frames.find((f) => f.size === 256).png);
fs.writeFileSync(path.join(iconsDir, 'tray.png'), frames.find((f) => f.size === 32).png);
console.log('Generated aura.ico, aura-256.png, and tray.png');

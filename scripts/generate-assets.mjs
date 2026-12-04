import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve('frontend', 'public', 'images');
fs.mkdirSync(OUT_DIR, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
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

function createLuxuryPng(filename, width, height, bgTop, bgBottom, accent, shape) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  const cx = width / 2;
  const cy = height / 2;

  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    const ty = y / height;

    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 4;
      let r = Math.round(bgTop[0] * (1 - ty) + bgBottom[0] * ty);
      let g = Math.round(bgTop[1] * (1 - ty) + bgBottom[1] * ty);
      let b = Math.round(bgTop[2] * (1 - ty) + bgBottom[2] * ty);

      const dx = (x - cx) / width;
      const dy = (y - cy) / height;
      const dist = Math.hypot(dx, dy);

      const glow = Math.max(0, 1 - dist * 1.9);
      r = Math.min(255, Math.round(r + glow * 14));
      g = Math.min(255, Math.round(g + glow * 12));
      b = Math.min(255, Math.round(b + glow * 8));

      let drawAccent = false;
      let drawHighlight = false;

      if (shape === 'vessel') {
        if (Math.abs(dx) < 0.16 && dy > -0.18 && dy < 0.24) drawAccent = true;
        if (Math.abs(dx) < 0.08 && dy > -0.27 && dy <= -0.18) drawAccent = true;
        if (Math.abs(dist - 0.31) < 0.005) drawHighlight = true;
      } else if (shape === 'arch') {
        const inArch = Math.abs(dx) < 0.22 && dy > -0.05 && dy < 0.26;
        const inCap = Math.hypot(dx, dy + 0.05) < 0.22 && dy <= -0.05;
        if (inArch || inCap) drawAccent = true;
        if (Math.abs(dx) < 0.18 && dy > 0.22 && dy < 0.26) drawHighlight = true;
      } else if (shape === 'bottle') {
        if (Math.abs(dx) < 0.14 && dy > -0.1 && dy < 0.24) drawAccent = true;
        if (Math.abs(dx) < 0.05 && dy > -0.24 && dy <= -0.1) drawHighlight = true;
      } else if (shape === 'tote') {
        if (Math.abs(dx) < 0.2 && dy > -0.06 && dy < 0.22) drawAccent = true;
        const handle = Math.hypot(dx, dy + 0.08);
        if (handle > 0.09 && handle < 0.12 && dy < -0.06) drawHighlight = true;
      } else if (shape === 'lamp') {
        const dome = Math.hypot(dx, dy + 0.08) < 0.19 && dy < -0.04;
        const stem = Math.abs(dx) < 0.025 && dy >= -0.04 && dy < 0.22;
        const base = Math.abs(dx) < 0.12 && dy >= 0.22 && dy < 0.26;
        if (dome || stem || base) drawAccent = true;
        if (dome && dy > -0.08) drawHighlight = true;
      } else if (shape === 'tray') {
        if (Math.abs(dx) < 0.28 && Math.abs(dy) < 0.1) drawAccent = true;
        if (Math.abs(dx) < 0.26 && dy > 0.06 && dy < 0.09) drawHighlight = true;
      } else if (shape === 'hero') {
        const ring = Math.abs(dist - 0.28);
        if (ring < 0.008) drawHighlight = true;
        if (Math.abs(dx) < 0.14 && Math.abs(dy) < 0.22) drawAccent = true;
      }

      if (drawAccent) {
        r = Math.round(r * 0.22 + accent[0] * 0.78);
        g = Math.round(g * 0.22 + accent[1] * 0.78);
        b = Math.round(b * 0.22 + accent[2] * 0.78);
      }
      if (drawHighlight) {
        r = 201;
        g = 162;
        b = 75;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);

  fs.writeFileSync(path.join(OUT_DIR, filename), png);
}

createLuxuryPng('hero-atelier.png', 960, 720, [255, 255, 255], [246, 241, 231], [229, 221, 206], 'hero');
createLuxuryPng('alabaster-vessel.png', 800, 800, [255, 255, 255], [248, 245, 238], [224, 214, 198], 'vessel');
createLuxuryPng('cashmere-throw.png', 800, 800, [255, 255, 255], [245, 247, 250], [218, 224, 234], 'arch');
createLuxuryPng('ambre-parfum.png', 800, 800, [255, 255, 255], [250, 246, 236], [216, 185, 118], 'bottle');
createLuxuryPng('atelier-tote.png', 800, 800, [255, 255, 255], [247, 243, 236], [208, 186, 152], 'tote');
createLuxuryPng('brass-lamp.png', 800, 800, [255, 255, 255], [244, 248, 252], [201, 162, 75], 'lamp');
createLuxuryPng('travertine-tray.png', 800, 800, [255, 255, 255], [249, 247, 242], [226, 218, 204], 'tray');

console.log('Generated 7 luxury bright-palette PNG assets in frontend/public/images.');

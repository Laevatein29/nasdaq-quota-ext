const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function createPng(width, height, getPixelRgba) {
  const rowSize = 1 + width * 4;
  const rawData = Buffer.alloc(rowSize * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    rawData[rowOffset] = 0; // Filter: None
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = getPixelRgba(x, y, width, height);
      const pixelOffset = rowOffset + 1 + x * 4;
      rawData[pixelOffset] = Math.max(0, Math.min(255, Math.round(r)));
      rawData[pixelOffset + 1] = Math.max(0, Math.min(255, Math.round(g)));
      rawData[pixelOffset + 2] = Math.max(0, Math.min(255, Math.round(b)));
      rawData[pixelOffset + 3] = Math.max(0, Math.min(255, Math.round(a)));
    }
  }

  const compressedData = zlib.deflateSync(rawData);

  function makeChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    const chunkCombined = Buffer.concat([typeBuf, data]);
    crc.writeUInt32BE(zlib.crc32(chunkCombined), 0);
    return Buffer.concat([len, chunkCombined, crc]);
  }

  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // 8-bit depth
  ihdrData[9] = 6; // RGBA
  ihdrData[10] = 0; // Compression
  ihdrData[11] = 0; // Filter
  ihdrData[12] = 0; // Interlace (none)

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    makeChunk('IHDR', ihdrData),
    makeChunk('IDAT', compressedData),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function renderIcon(size) {
  return createPng(size, size, (x, y, w, h) => {
    const nx = (x + 0.5) / w; // 0..1
    const ny = (y + 0.5) / h; // 0..1

    // 1. Squircle background mask
    const cornerR = 0.22;
    const qx = Math.max(0, Math.abs(nx - 0.5) - (0.5 - cornerR));
    const qy = Math.max(0, Math.abs(ny - 0.5) - (0.5 - cornerR));
    const distCorner = Math.hypot(qx, qy);
    if (distCorner > cornerR) {
      return [0, 0, 0, 0];
    }
    // Antialiasing edge
    const edgeAlpha = Math.min(1, Math.max(0, (cornerR - distCorner) * size));

    // Gradient background: deep navy (#0b1120) to deep violet-blue (#1e1b4b)
    const tBg = (nx + ny) / 2;
    let r = 11 + tBg * 20;
    let g = 17 + tBg * 15;
    let b = 32 + tBg * 50;

    // Subtle radial glow near top right
    const glowDist = Math.hypot(nx - 0.8, ny - 0.2);
    if (glowDist < 0.6) {
      const glow = (1 - glowDist / 0.6) * 40;
      r += glow * 0.3;
      g += glow * 0.7;
      b += glow * 1.0;
    }

    // Modern Upward Trend Polyline:
    // P0: (0.18, 0.72) -> P1: (0.40, 0.58) -> P2: (0.58, 0.62) -> P3: (0.82, 0.28)
    const pts = [
      [0.18, 0.72],
      [0.40, 0.58],
      [0.58, 0.62],
      [0.82, 0.28]
    ];

    const lineWidth = size <= 16 ? 0.08 : (size <= 32 ? 0.06 : 0.045);
    let minLineDist = 999;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distToSegment(nx, ny, pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1]);
      if (d < minLineDist) minLineDist = d;
    }

    // Gradient fill under the trend line
    let polyY = 0;
    if (nx >= pts[0][0] && nx <= pts[pts.length - 1][0]) {
      for (let i = 0; i < pts.length - 1; i++) {
        if (nx >= pts[i][0] && nx <= pts[i+1][0]) {
          const t = (nx - pts[i][0]) / (pts[i+1][0] - pts[i][0]);
          polyY = pts[i][1] + t * (pts[i+1][1] - pts[i][1]);
          break;
        }
      }
      if (ny >= polyY && ny <= 0.82) {
        const fillT = (ny - polyY) / (0.82 - polyY);
        const fillAlpha = Math.max(0, (1 - fillT) * 0.25);
        r = r * (1 - fillAlpha) + 56 * fillAlpha;
        g = g * (1 - fillAlpha) + 189 * fillAlpha;
        b = b * (1 - fillAlpha) + 248 * fillAlpha;
      }
    }

    // Draw Line
    if (minLineDist < lineWidth) {
      const lineT = Math.min(1, Math.max(0, (lineWidth - minLineDist) * (size / 1.5)));
      // Emerald / Cyan Gradient
      const cr = 52 + nx * 50;
      const cg = 211 + (1 - nx) * 30;
      const cb = 153 + nx * 90;
      r = r * (1 - lineT) + cr * lineT;
      g = g * (1 - lineT) + cg * lineT;
      b = b * (1 - lineT) + cb * lineT;
    }

    // Top Right Arrow / Bull Point
    const bullDist = Math.hypot(nx - 0.82, ny - 0.28);
    const bullR = size <= 16 ? 0.09 : 0.07;
    if (bullDist < bullR) {
      const dotAlpha = Math.min(1, Math.max(0, (bullR - bullDist) * size));
      r = r * (1 - dotAlpha) + 52 * dotAlpha;
      g = g * (1 - dotAlpha) + 211 * dotAlpha;
      b = b * (1 - dotAlpha) + 153 * dotAlpha;
    }

    // Subtle Q emblem glow or 100 on larger icons
    if (size >= 32) {
      // Small Q letter / circle at top left (0.32, 0.36)
      const qDist = Math.hypot(nx - 0.32, ny - 0.34);
      if (qDist >= 0.07 && qDist <= 0.11) {
        const qAlpha = Math.min(1, Math.max(0, (0.02 - Math.abs(qDist - 0.09)) * size * 0.8));
        r = r * (1 - qAlpha) + 147 * qAlpha;
        g = g * (1 - qAlpha) + 197 * qAlpha;
        b = b * (1 - qAlpha) + 253 * qAlpha;
      }
    }

    return [r, g, b, edgeAlpha * 255];
  });
}

[16, 32, 48, 128].forEach(size => {
  const buf = renderIcon(size);
  const outPath = path.join(__dirname, '..', 'icons', `icon${size}.png`);
  fs.writeFileSync(outPath, buf);
  console.log(`Generated: ${outPath} (${buf.length} bytes)`);
});

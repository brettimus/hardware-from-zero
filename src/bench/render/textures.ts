/** Procedural textures for the bench. Seeded, so every visit and every screenshot is the same. */
import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import type { Texture } from 'three';

/** Small seeded generator (mulberry32), 0..1. */
export function rand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Periodic value noise, -1..1. `cols` and `rows` must be powers of two so that the pattern tiles. */
export function noise(cols: number, rows: number, seed: number): (u: number, v: number) => number {
  const next = rand(seed);
  const val = new Float32Array(cols * rows);
  for (let i = 0; i < val.length; i++) val[i] = next() * 2 - 1;
  return (u, v) => {
    const x = u * cols, y = v * rows, i = Math.floor(x), j = Math.floor(y);
    const a = i & (cols - 1), b = (i + 1) & (cols - 1);
    const c = (j & (rows - 1)) * cols, d = ((j + 1) & (rows - 1)) * cols;
    const fx = x - i, fy = y - j, s = fx * fx * (3 - 2 * fx), t = fy * fy * (3 - 2 * fy);
    return (val[a + c] * (1 - s) + val[b + c] * s) * (1 - t) + (val[a + d] * (1 - s) + val[b + d] * s) * t;
  };
}

/** A tiling texture that is computed per pixel. `px` returns [r, g, b], each 0..255. */
export function tile(w: number, h: number, srgb: boolean, px: (u: number, v: number) => [number, number, number]): DataTexture {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const c = px(x / w, y / h);
      data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
    }
  }
  const t = new DataTexture(new Uint8Array(data.buffer), w, h);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** An sRGB texture painted with the 2D canvas API. */
export function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Fine pebble grain: red is height (bump), green is roughness. */
export function grainTexture(): Texture {
  const a = noise(64, 64, 11), b = noise(128, 128, 12), c = noise(8, 8, 13);
  return tile(256, 256, false, (u, v) => {
    const g = a(u, v) * 0.6 + b(u, v) * 0.5;
    return [128 + 70 * g, 205 + 18 * g + 16 * c(u, v), 0];
  });
}

/** Printed face of the ESD mat, `w` x `h` mm. */
export function matFace(w: number, h: number): Texture {
  const s = 2048 / w;
  return paint(2048, Math.round(h * s), (g, W, H) => {
    g.fillStyle = '#17529b';
    g.fillRect(0, 0, W, H);
    // Slow tone changes from years of use.
    const r = rand(5);
    for (let i = 0; i < 26; i++) {
      const x = r() * W, y = r() * H, q = 160 + r() * 420;
      const k = g.createRadialGradient(x, y, 0, x, y, q);
      const c = r() > 0.5 ? '120,180,245' : '5,25,70';
      k.addColorStop(0, `rgba(${c},0.05)`);
      k.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = k;
      g.fillRect(0, 0, W, H);
    }
    // Grid: a line each 10 mm, a stronger line each 50 mm, ticks on the border.
    const m = 10, x0 = m * s, y0 = m * s, x1 = W - m * s, y1 = H - m * s;
    const line = (ax: number, ay: number, bx: number, by: number, lw: number, al: number) => {
      g.strokeStyle = `rgba(214,232,255,${al})`;
      g.lineWidth = lw * s;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    };
    const cx = W / 2, cy = H / 2;
    for (let i = -Math.floor((w / 2 - m) / 10); i <= (w / 2 - m) / 10; i++) line(cx + i * 10 * s, y0, cx + i * 10 * s, y1, i % 5 ? 0.22 : 0.38, i % 5 ? 0.24 : 0.42);
    for (let i = -Math.floor((h / 2 - m) / 10); i <= (h / 2 - m) / 10; i++) line(x0, cy + i * 10 * s, x1, cy + i * 10 * s, i % 5 ? 0.22 : 0.38, i % 5 ? 0.24 : 0.42);
    g.strokeStyle = 'rgba(224,238,255,0.66)';
    g.lineWidth = 0.5 * s;
    g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    for (let i = 0; i <= w - 2 * m; i += 2) {
      const l = i % 10 ? 1.5 : 3;
      line(x0 + i * s, y1, x0 + i * s, y1 + l * s, 0.22, 0.6);
      line(x0 + i * s, y0, x0 + i * s, y0 - l * s, 0.22, 0.6);
    }
    // Light scratches and two old heat marks.
    for (let i = 0; i < 46; i++) {
      const x = r() * W, y = r() * H, a = r() * 6.28, l = (4 + r() * 22) * s;
      g.strokeStyle = `rgba(${r() > 0.4 ? '190,215,250' : '8,24,60'},${0.04 + r() * 0.08})`;
      g.lineWidth = 0.6 + r() * 1.2;
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r() * 14, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    for (const [x, y, q] of [[0.72, 0.8, 1.6], [0.33, 0.87, 1.1]]) {
      const k = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, q * s);
      k.addColorStop(0, 'rgba(20,18,26,0.6)'); k.addColorStop(0.6, 'rgba(30,26,36,0.35)'); k.addColorStop(1, 'rgba(30,26,36,0)');
      g.fillStyle = k;
      g.fillRect(x * W - q * s, y * H - q * s, 2 * q * s, 2 * q * s);
    }
  });
}

/** Birch veneer. The grain runs along u. */
export function woodTexture(): Texture {
  const bend = noise(4, 4, 91), band = noise(2, 32, 93), fibre = noise(16, 256, 94), pore = noise(64, 256, 95);
  return tile(1024, 512, true, (u, v) => {
    const t = v + 0.03 * bend(u, v);
    const k = Math.sin(6.283 * (t * 9 + 0.5 * bend(u, v))) * 5 + band(u, t) * 9 + fibre(u, t) * 7 - Math.max(0, pore(u, t) - 0.55) * 46;
    return [202 + k, 165 + k * 0.95, 119 + k * 0.8];
  });
}

/** Cut edge of plywood: layers along v, end grain between them. */
export function plyTexture(): Texture {
  const f = noise(256, 64, 33), g = noise(32, 8, 34);
  return tile(512, 128, true, (u, v) => {
    const l = Math.floor(v * 9), e = Math.abs(v * 9 - l - 0.5);
    const k = f(u, v) * (l % 2 ? 26 : 9) + g(u, v) * 8 - (e > 0.44 ? 40 : 0);
    return l % 2 ? [150 + k, 108 + k, 68 + k] : [205 + k, 166 + k, 118 + k];
  });
}

/** One 25 mm cell of a pegboard. White, so that the material colour tints it. */
export function pegTexture(): Texture {
  const t = paint(128, 128, (g) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 128, 128);
    const k = g.createRadialGradient(64, 65.5, 6, 64, 64, 15);
    k.addColorStop(0, '#4a4a50'); k.addColorStop(0.72, '#5a5a60'); k.addColorStop(0.86, '#dcdcdc'); k.addColorStop(1, '#fff');
    g.fillStyle = k;
    g.beginPath(); g.arc(64, 64, 15, 0, 7); g.fill();
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** Soft dark spot for contact shadows (black, alpha falls to 0 at the border). */
export function blobTexture(): Texture {
  return paint(128, 128, (g) => {
    const d = g.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      // Rounded-box falloff: flat centre, smooth edge.
      const q = (n: number) => Math.max(0, Math.abs(n / 63.5 - 1) - 0.5) / 0.5;
      const k = Math.max(0, 1 - Math.hypot(q(x), q(y)));
      d.data[(y * 128 + x) * 4 + 3] = 255 * k * k * (3 - 2 * k);
    }
    g.putImageData(d, 0, 0);
  });
}

/** Additive glow for lamps. */
export function glowTexture(): Texture {
  return paint(128, 128, (g) => {
    const k = g.createRadialGradient(64, 64, 1, 64, 64, 64);
    k.addColorStop(0, 'rgba(255,226,170,0.85)'); k.addColorStop(0.25, 'rgba(255,190,110,0.32)'); k.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = k;
    g.fillRect(0, 0, 128, 128);
  });
}

/** Front panel display of the power supply with its segments off. */
export function displayTexture(): Texture {
  return paint(256, 128, (g) => {
    g.fillStyle = '#07090c';
    g.fillRect(0, 0, 256, 128);
    const seg = (x: number, y: number, c: string) => {
      g.strokeStyle = c; g.lineWidth = 5; g.lineCap = 'round';
      const w = 22, h = 20;
      for (const [a, b, p, q] of [[0, 0, w, 0], [0, h, w, h], [0, 2 * h, w, 2 * h], [0, 0, 0, h], [w, 0, w, h], [0, h, 0, 2 * h], [w, h, w, 2 * h]]) {
        const dx = Math.sign(p - a) * 4, dy = Math.sign(q - b) * 4;
        g.beginPath(); g.moveTo(x + a + dx, y + b + dy); g.lineTo(x + p - dx, y + q - dy); g.stroke();
      }
    };
    for (let i = 0; i < 4; i++) { seg(40 + i * 48, 14, '#2b1512'); seg(40 + i * 48, 74, '#122416'); }
  });
}

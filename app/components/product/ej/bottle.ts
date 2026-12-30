/**
 * Ehab Jasser — prepare a transparent bottle photo for the 3D stage, in the browser.
 *
 * Finds the cap (the narrow, straight-sided part at the top, above where the
 * bottle widens), cuts it out of the body, and unrolls it into a strip that
 * wraps around a 3D cylinder. Also picks an accent colour from the bottle.
 * Images are fetched as blobs so the canvas stays readable whatever headers
 * the image server sends.
 */
export interface CapInfo {
  /** rows of the trimmed image where the cap starts / ends */
  top: number;
  bot: number;
  /** cap width in px and its centre as a fraction of the image width */
  cw: number;
  cx: number;
  /** average cap colour, #rrggbb */
  color: string;
  /** unrolled cap surface */
  texture: HTMLCanvasElement;
}
export interface BottleData {
  body: HTMLCanvasElement;
  w: number;
  h: number;
  cap: CapInfo | null;
  accent: string;
  /** false when the photo has no transparent background */
  transparent: boolean;
}

export interface CapRange {
  top: number;
  bot: number;
  x0: number;
  cw: number;
}

/**
 * Pure part, testable without a canvas: given an alpha mask (row-major, 0..255),
 * find the cap. Returns null when the top of the shape is not a cap.
 */
export function findCap(alpha: Uint8ClampedArray | number[], w: number, h: number): CapRange | null {
  const rows: [number, number][] = [];
  for (let y = 0; y < h; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < w; x++) {
      if (alpha[y * w + x] > 128) {
        if (a < 0) a = x;
        b = x;
      }
    }
    rows.push([a, b]);
  }
  const width = rows.map(([a, b]) => (a < 0 ? 0 : b - a + 1));
  const sample = width.slice(Math.floor(h * 0.04), Math.floor(h * 0.14)).filter((v) => v > 0).sort((p, q) => p - q);
  if (sample.length < 3) return null;
  const capW = sample[Math.floor(sample.length / 2)];
  const top = width.findIndex((v) => v >= capW * 0.95);
  if (top < 0) return null;
  let bot = -1;
  for (let y = top + 10; y < h; y++) {
    if (width[y] > capW * 1.03 || width[y] < capW * 0.9) {
      bot = y;
      break;
    }
  }
  // a believable cap: not too thin, not most of the bottle, narrower than the body
  const maxW = Math.max(...width);
  if (bot < 0 || bot - top < h * 0.08 || bot - top > h * 0.4 || capW > maxW * 0.8) return null;
  const starts = rows.slice(top, bot).map(([a]) => a).sort((p, q) => p - q);
  return { top, bot, x0: starts[Math.floor(starts.length / 2)], cw: capW };
}

const hex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

export async function loadBottle(
  url: string,
  maxH = 900,
  opts: { requireTransparent?: boolean } = {}
): Promise<BottleData> {
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!res.ok) throw new Error(`image ${res.status}`);
  const bmp = await createImageBitmap(await res.blob());
  const scale = Math.min(1, maxH / bmp.height);
  const W0 = Math.round(bmp.width * scale), H0 = Math.round(bmp.height * scale);
  const src = document.createElement('canvas');
  src.width = W0; src.height = H0;
  const sx = src.getContext('2d', { willReadFrequently: true })!;
  sx.drawImage(bmp, 0, 0, W0, H0);
  const full = sx.getImageData(0, 0, W0, H0).data;
  const corner = (x: number, y: number) => full[(y * W0 + x) * 4 + 3];
  const transparent = [corner(0, 0), corner(W0 - 1, 0), corner(0, H0 - 1), corner(W0 - 1, H0 - 1)].some((a) => a < 20);
  // A PNG saved on a white background is no use as a cut-out when a better one may follow.
  if (opts.requireTransparent && !transparent) throw new Error('opaque');

  // trim to the visible shape
  let x0 = W0, y0 = H0, x1 = 0, y1 = 0;
  if (transparent) {
    for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) {
      if (full[(y * W0 + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
  } else { x0 = 0; y0 = 0; x1 = W0 - 1; y1 = H0 - 1; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const body = document.createElement('canvas');
  body.width = w; body.height = h;
  const bx = body.getContext('2d', { willReadFrequently: true })!;
  bx.drawImage(src, x0, y0, w, h, 0, 0, w, h);
  const img = bx.getImageData(0, 0, w, h);
  const px = img.data;

  // accent: average of solid, not-too-dark-or-light pixels, a little more saturated
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < px.length; i += 16) {
    if (px[i + 3] < 200) continue;
    const l = (px[i] + px[i + 1] + px[i + 2]) / 3;
    if (l < 25 || l > 235) continue;
    r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
  }
  let accent = '#d9a441';
  if (n) {
    r /= n; g /= n; b /= n;
    const m = (r + g + b) / 3;
    accent = hex(m + (r - m) * 1.5, m + (g - m) * 1.5, m + (b - m) * 1.5);
  }

  let cap: CapInfo | null = null;
  if (transparent) {
    const alpha = new Uint8ClampedArray(w * h);
    for (let i = 0; i < w * h; i++) alpha[i] = px[i * 4 + 3];
    const c = findCap(alpha, w, h);
    if (c) {
      // unroll: sample columns at sin(θ) so the strip is even around the cylinder
      const capH = c.bot - c.top, N = 256, lim = (78 * Math.PI) / 180;
      const strip = document.createElement('canvas');
      strip.width = N; strip.height = capH;
      const tx = strip.getContext('2d')!;
      const out = tx.createImageData(N, capH);
      const lum = new Float32Array(N);
      for (let k = 0; k < N; k++) {
        const th = -lim + (2 * lim * k) / (N - 1);
        const col = Math.round(c.x0 + (Math.sin(th) / Math.sin(lim) * 0.5 + 0.5) * (c.cw - 1));
        for (let y = 0; y < capH; y++) {
          const si = ((c.top + y) * w + col) * 4, di = (y * N + k) * 4;
          out.data[di] = px[si]; out.data[di + 1] = px[si + 1]; out.data[di + 2] = px[si + 2]; out.data[di + 3] = 255;
          lum[k] += px[si] + px[si + 1] + px[si + 2];
        }
      }
      // flatten the photo's left-right shading so the 3D light does it instead
      const sm = new Float32Array(N);
      for (let k = 0; k < N; k++) { let s = 0, q = 0; for (let j = -15; j <= 15; j++) { const kk = Math.min(N - 1, Math.max(0, k + j)); s += lum[kk]; q++; } sm[k] = s / q; }
      const mid = sm[N >> 1];
      let cr = 0, cg = 0, cb = 0, cn = 0;
      for (let k = 0; k < N; k++) {
        const f = mid / Math.max(1, sm[k]);
        for (let y = 0; y < capH; y++) {
          const di = (y * N + k) * 4;
          out.data[di] = Math.min(255, out.data[di] * f); out.data[di + 1] = Math.min(255, out.data[di + 1] * f); out.data[di + 2] = Math.min(255, out.data[di + 2] * f);
          if (k > 64 && k < 192) { cr += out.data[di]; cg += out.data[di + 1]; cb += out.data[di + 2]; cn++; }
        }
      }
      tx.putImageData(out, 0, 0);
      // remove the cap from the body
      for (let y = 0; y < c.bot - 1; y++) for (let x = 0; x < w; x++) px[(y * w + x) * 4 + 3] = 0;
      bx.putImageData(img, 0, 0);
      cap = { top: c.top, bot: c.bot, cw: c.cw, cx: (c.x0 + c.cw / 2) / w, color: hex(cr / cn, cg / cn, cb / cn), texture: strip };
    }
  }
  bmp.close?.();
  return { body, w, h, cap, accent, transparent };
}

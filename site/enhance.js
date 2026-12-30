// Photo enhancement in the browser, for the photos that come from the system's gallery (Cloudinary photos are
// enhanced by Cloudinary itself, see media.js). Gentle on purpose: auto levels, a little colour, a light sharpen —
// the photo should look like a well-taken photo of the real lift, never retouched.
const load = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });

export async function enhance(src, { sharpen = 0.45, maxSide = 1800 } = {}) {
  const im = await load(src);
  const s = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight));
  const w = Math.max(1, Math.round(im.naturalWidth * s)), h = Math.max(1, Math.round(im.naturalHeight * s));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0, w, h);
  const id = g.getImageData(0, 0, w, h), d = id.data, n = w * h;

  // 1. levels: stretch the brightness so the darkest 0.4% is black and the brightest 0.4% is white,
  //    the same curve on all three colours (keeps gold looking gold)
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8]++;
  const cut = n * 0.004;
  let lo = 0, hi = 255, acc = 0;
  while (lo < 254 && (acc += hist[lo]) < cut) lo++;
  acc = 0; while (hi > lo + 1 && (acc += hist[hi]) < cut) hi--;
  // never stretch more than 25%, so a dark, moody cabin stays moody
  const span = Math.max(hi - lo, 204);
  lo = Math.min(lo, 255 - span);
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    const x = Math.min(1, Math.max(0, (v - lo) / span));
    lut[v] = Math.round(255 * (x + 0.06 * x * (1 - x) * (x < 0.5 ? -1 : 1) * 2)); // slight S-curve: a touch more contrast
  }

  // 2. colour: lift the duller colours more than the strong ones (vibrance), +10% at most
  for (let i = 0; i < d.length; i += 4) {
    let r = lut[d[i]], gg = lut[d[i + 1]], b = lut[d[i + 2]];
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), avg = (r + gg + b) / 3;
    const k = 0.1 * (1 - (mx - mn) / 255);
    r += (r - avg) * k; gg += (gg - avg) * k; b += (b - avg) * k;
    d[i] = r; d[i + 1] = gg; d[i + 2] = b;
  }

  // 3. sharpen: unsharp mask with a 3×3 blur
  if (sharpen > 0) {
    const src2 = new Uint8ClampedArray(d);
    const row = w * 4;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * row + x * 4;
        for (let ch = 0; ch < 3; ch++) {
          const j = i + ch;
          const blur = (src2[j - row - 4] + src2[j - row] + src2[j - row + 4] + src2[j - 4] + src2[j] + src2[j + 4] + src2[j + row - 4] + src2[j + row] + src2[j + row + 4]) / 9;
          d[j] = src2[j] + (src2[j] - blur) * sharpen;
        }
      }
    }
  }
  g.putImageData(id, 0, 0);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  return blob ? URL.createObjectURL(blob) : src;
}

// run jobs one after another, giving the page a breath between them
export const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 200 }) : setTimeout(r, 16)));

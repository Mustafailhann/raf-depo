// Image operations for the client-side scanner. The raw upload never leaves this tab.
export type Rect = { x: number; y: number; w: number; h: number };
export type ReadLine = { text: string; conf: number; box: Rect };
export const full = { x: 0, y: 0, w: 1, h: 1 };
export function photoUrl(id: string) {
  return "/api/photo?id=" + encodeURIComponent(id);
}
export const clamp = (v: number, lo = 0, hi = 1) =>
  Math.min(hi, Math.max(lo, v));
function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
const ctx = (c: HTMLCanvasElement) =>
  c.getContext("2d", { willReadFrequently: true })!;
export function crop(
  c: HTMLCanvasElement,
  r: Rect = full,
  size = 1800,
  maxScale = 1,
) {
  const w = r.w * c.width,
    h = r.h * c.height,
    scale = Math.min(maxScale, size / Math.max(w, h));
  const out = canvas(w * scale, h * scale),
    gc = ctx(out);
  gc.imageSmoothingQuality = "high";
  gc.drawImage(
    c,
    r.x * c.width,
    r.y * c.height,
    w,
    h,
    0,
    0,
    out.width,
    out.height,
  );
  return out;
}
export function jpeg(c: HTMLCanvasElement, r: Rect) {
  for (const size of [800, 600, 440, 300]) {
    const output = crop(c, r, size).toDataURL("image/jpeg", 0.86);
    if (output.length <= 490000 && output.startsWith("data:image/jpeg;"))
      return output;
  }
  return "";
}
export function turn(c: HTMLCanvasElement, steps: number) {
  steps = ((steps % 4) + 4) % 4;
  if (!steps) return c;
  const out = canvas(
    steps % 2 ? c.height : c.width,
    steps % 2 ? c.width : c.height,
  );
  const g = ctx(out);
  g.translate(out.width / 2, out.height / 2);
  g.rotate((steps * Math.PI) / 2);
  g.drawImage(c, -c.width / 2, -c.height / 2);
  return out;
}
export async function decodeFile(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const ratio = Math.min(
      1,
      2560 / Math.max(img.naturalWidth, img.naturalHeight),
      Math.sqrt(4_200_000 / (img.naturalWidth * img.naturalHeight)),
    );
    const c = canvas(img.naturalWidth * ratio, img.naturalHeight * ratio);
    const g = ctx(c);
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Side = { pos: number; slope: number; score: number };
// Find long straight edges across the outer thirds. Vote by the number of
// independent segments so that a dense barcode cannot win a boundary vote.
function edge(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  vertical: boolean,
  far: boolean,
): Side {
  const n = vertical ? w : h,
    m = vertical ? h : w,
    bound = Math.floor(n * 0.295);
  const at = (a: number, b: number) => 4 * (vertical ? b * w + a : a * w + b);
  const pts: number[] = [];
  const threshold = 20;
  for (let j = Math.ceil(m * 0.065); j < m * 0.935; j++) {
    const v = j - m / 2;
    for (let a = 2; a < bound; a++) {
      const i = far ? n - 1 - a : a,
        left = at(i - 1, j),
        right = at(i + 1, j);
      const diff =
        (Math.abs(data[left] - data[right]) +
          Math.abs(data[left + 1] - data[right + 1]) +
          Math.abs(data[left + 2] - data[right + 2])) /
        3;
      if (diff > threshold) pts.push(i, v, Math.min(1, diff / 80));
    }
  }
  let result = { pos: far ? n - 1 : 0, slope: 0, score: 0 };
  const step = 1 / m,
    hist = new Float32Array(n),
    last = new Int32Array(n);
  for (let t = -Math.ceil(m * 0.22); t <= Math.ceil(m * 0.22); t++) {
    hist.fill(0);
    last.fill(-1);
    const s = t * step;
    for (let k = 0; k < pts.length; k += 3) {
      const u = Math.round(pts[k] - s * pts[k + 1]),
        v = pts[k + 1] + m / 2;
      if (u < 0 || u >= n || last[u] === v) continue;
      last[u] = v;
      hist[u] += 0.58 + 0.42 * pts[k + 2];
    }
    for (let i = 1; i < bound; i++) {
      const u = far ? n - 1 - i : i;
      const score =
        ((hist[u] + (hist[u - 1] + hist[u + 1]) * 0.32) / m) *
        (1 - (i / n) * 0.67);
      if (score > result.score) result = { pos: u, slope: s, score };
    }
  }
  return result.score < 0.28
    ? { pos: far ? n - 1 : 0, slope: 0, score: 0 }
    : result;
}
export function straighten(src: HTMLCanvasElement) {
  const small = crop(src, full, 450),
    { width: w, height: h } = small,
    data = ctx(small).getImageData(0, 0, w, h).data;
  const [l, r, t, b] = [
    edge(data, w, h, true, false),
    edge(data, w, h, true, true),
    edge(data, w, h, false, false),
    edge(data, w, h, false, true),
  ];
  if ([l, r, t, b].filter((e) => e.score).length < 2) return src;
  const corner = (v: Side, u: Side) => {
    const x =
      (v.pos + v.slope * (u.pos - h / 2 - (u.slope * w) / 2)) /
      (1 - v.slope * u.slope);
    return {
      x: clamp(x / w) * (src.width - 1),
      y: clamp((u.pos + u.slope * (x - w / 2)) / h) * (src.height - 1),
    };
  };
  const tl = corner(l, t),
    tr = corner(r, t),
    bl = corner(l, b),
    br = corner(r, b);
  const width = (tr.x - tl.x + br.x - bl.x) / 2,
    height = (bl.y - tl.y + br.y - tr.y) / 2;
  if (width < src.width * 0.57 || height < src.height * 0.57) return src;
  const out = canvas(width, height),
    g = ctx(out),
    target = g.createImageData(out.width, out.height);
  const px = ctx(src).getImageData(0, 0, src.width, src.height).data,
    dst = target.data;
  for (let j = 0; j < out.height; j++) {
    const v = 0.007 + (0.986 * j) / out.height;
    const lx = tl.x * (1 - v) + bl.x * v,
      ly = tl.y * (1 - v) + bl.y * v;
    const dx = tr.x * (1 - v) + br.x * v - lx,
      dy = tr.y * (1 - v) + br.y * v - ly;
    for (let i = 0; i < out.width; i++) {
      const u = 0.007 + (0.986 * i) / out.width;
      const x = lx + dx * u,
        y = ly + dy * u;
      const p = (Math.floor(y) * src.width + Math.floor(x)) * 4,
        q = (j * out.width + i) * 4;
      const xf = x % 1,
        yf = y % 1,
        next = p + src.width * 4;
      for (let k = 0; k < 3; k++)
        dst[q + k] =
          (1 - yf) * (px[p + k] * (1 - xf) + px[p + 4 + k] * xf) +
          yf * (px[next + k] * (1 - xf) + px[next + k + 4] * xf);
      dst[q + 3] = 255;
    }
  }
  g.putImageData(target, 0, 0);
  return out;
}
// Box fronts often have white type on dark panels and black type on light ones.
// Use a windowed background estimate to present dark type on light paper to OCR.
export function contrast(c: HTMLCanvasElement) {
  const out = crop(c, full, 1640),
    g = ctx(out),
    { width: w, height: h } = out;
  const img = g.getImageData(0, 0, w, h),
    px = img.data;
  const radius = Math.max(12, Math.round(Math.min(w, h) * 0.041));
  const sat = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const value = (px[i] * 3 + px[i + 1] * 6 + px[i + 2]) / 10;
      px[i] = value;
      sum += px[i];
      sat[(y + 1) * (w + 1) + x + 1] = sum + sat[y * (w + 1) + x + 1];
    }
  }
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - radius),
      b = Math.min(h, y + radius);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = Math.max(0, x - radius),
        r = Math.min(w, x + radius);
      const bg =
        (sat[b * (w + 1) + r] -
          sat[b * (w + 1) + l] -
          sat[a * (w + 1) + r] +
          sat[a * (w + 1) + l]) /
        ((r - l) * (b - a));
      const d = bg < 122 ? px[i] - bg : bg - px[i];
      px[i] = px[i + 1] = px[i + 2] = 255 - 3.4 * (d - 15);
    }
  }
  g.putImageData(img, 0, 0);
  return out;
}

// Rank flat packaging panels by their separating edge and the proportion
// of recognized text outside them. Fall back to the main uncluttered area.
export function productRect(c: HTMLCanvasElement, words: ReadLine[]): Rect {
  const small = crop(c, full, 320),
    { width: w, height: h } = small,
    px = ctx(small).getImageData(0, 0, w, h).data;
  const lines = words.filter((l) => l.conf > 61 && l.text.trim().length > 2);
  let best = 0,
    frame = full;
  for (const vertical of [true, false]) {
    const n = vertical ? w : h,
      m = vertical ? h : w;
    for (let i = Math.round(n * 0.13); i < n * 0.87; i++) {
      let strength = 0;
      for (let j = 0; j < m; j++) {
        const k = 4 * (vertical ? j * w + i : i * w + j),
          d = (vertical ? 1 : w) * 8;
        strength += Math.min(
          1,
          (Math.abs(px[k - d] - px[k + d]) +
            Math.abs(px[k - d + 1] - px[k + d + 1]) +
            Math.abs(px[k - d + 2] - px[k + d + 2])) /
            185,
        );
      }
      strength /= m;
      if (strength < 0.47) continue;
      const f = i / n,
        prior =
          lines.filter((l) =>
            vertical ? l.box.x + l.box.w / 2 < f : l.box.y + l.box.h / 2 < f,
          ).length / Math.max(1, lines.length);
      for (const first of [true, false]) {
        const area = first ? f : 1 - f,
          ratio = first ? prior : 1 - prior;
        if (area < 0.34 || ratio > 0.45 || !lines.length) continue;
        const score = strength * 1.2 + area - ratio;
        if (score <= best) continue;
        best = score;
        frame = vertical
          ? { x: first ? 0 : f + 0.012, y: 0, w: area - 0.012, h: 1 }
          : { x: 0, y: first ? 0 : f + 0.012, w: 1, h: area - 0.012 };
      }
    }
  }
  if (!best && lines.length >= 3) {
    // If a group of text occupies a single margin, use the other side.
    for (const vertical of [true, false]) {
      const starts = lines
        .map((l) => (vertical ? l.box.x : l.box.y))
        .sort((a, b) => a - b);
      const ends = lines
        .map((l) => (vertical ? l.box.x + l.box.w : l.box.y + l.box.h))
        .sort((a, b) => b - a);
      const cut = Math.floor(lines.length * 0.18),
        a = starts[cut] - 0.022,
        b = ends[cut] + 0.022;
      if (a > 0.52) {
        frame = { ...full, ...(vertical ? { w: a } : { h: a }) };
        break;
      }
      if (b < 0.48) {
        frame = {
          ...full,
          ...(vertical ? { x: b, w: 1 - b } : { y: b, h: 1 - b }),
        };
        break;
      }
    }
  }
  // Estimate foreground bounds within the chosen panel, ignoring printed labels.
  const xs: number[] = [],
    ys: number[] = [];
  for (
    let y = Math.round(h * (frame.y + 0.018));
    y < h * (frame.y + frame.h - 0.018);
    y++
  ) {
    for (
      let x = Math.round(w * (frame.x + 0.018));
      x < w * (frame.x + frame.w - 0.018);
      x++
    ) {
      const k = (y * w + x) * 4;
      const contrast = Math.max(
        Math.abs(px[k - 4] - px[k + 4]),
        Math.abs(px[k - w * 4] - px[k + w * 4]),
      );
      if (
        contrast < 16 ||
        lines.some(
          ({ box: r }) =>
            x / w > r.x - 0.012 &&
            x / w < r.x + r.w + 0.012 &&
            y / h > r.y - 0.014 &&
            y / h < r.y + r.h + 0.014,
        )
      )
        continue;
      xs.push(x / w);
      ys.push(y / h);
    }
  }
  if (xs.length > 65) {
    xs.sort((a, b) => a - b);
    ys.sort((a, b) => a - b);
    const n = Math.floor(xs.length * 0.006),
      end = xs.length - 1 - n,
      pad = 0.047;
    const x = Math.max(frame.x, xs[n] - pad),
      y = Math.max(frame.y, ys[n] - pad);
    const width = Math.min(frame.x + frame.w, xs[end] + pad) - x,
      height = Math.min(frame.y + frame.h, ys[end] + pad) - y;
    if (
      width > frame.w * 0.49 &&
      height > frame.h * 0.39 &&
      width * height > 0.19
    )
      return { x, y, w: width, h: height };
  }
  return frame;
}

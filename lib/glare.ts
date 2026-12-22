// Detect a *local* washout over the printed surface. Bright paper, isolated
// ceiling lights and high-contrast black letters on white are common negatives.
export function hasGlare(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
) {
  const tile = Math.max(6, Math.floor(Math.min(width, height) / 30));
  const cols = Math.floor(width / tile),
    rows = Math.floor(height / tile);
  const bright = new Uint8Array(cols * rows);
  const white = new Uint8Array(cols * rows);
  const mean = new Float32Array(cols * rows);
  // Resampling a small gallery photo averages out the brightest pixels.
  const peakShare = Math.min(width, height) < 380 ? 0.025 : 0.065;
  const step = Math.max(1, Math.floor(tile / 16));
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let count = 0,
        total = 0,
        square = 0,
        peak = 0,
        pale = 0,
        ink = 0;
      for (let y = row * tile; y < (row + 1) * tile; y += step) {
        for (let x = col * tile; x < (col + 1) * tile; x += step) {
          const i = (y * width + x) * 4;
          const v = pixels[i + 1];
          count++;
          total += v;
          square += v * v;
          if (v < 150) ink++;
          if (v >= 241 && pixels[i] >= 225 && pixels[i + 2] >= 215) {
            pale++;
            if (v >= 248) peak++;
          }
        }
      }
      const index = row * cols + col;
      const avg = total / count;
      mean[index] = avg;
      const variance = square / count - avg * avg;
      // Shiny patterned foil has clipped speckles interspersed with faint ink.
      if (
        avg > 222 &&
        avg < 249 &&
        variance > 45 &&
        ink < count * 0.04 &&
        peak >= count * peakShare &&
        pale >= count * 0.29
      )
        bright[index] = 1;
      if (peak > count * 0.8) white[index] = 1;
    }
  }
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const center = y * cols + x;
      let cluster = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++)
          cluster += bright[center + dy * cols + dx];
      if (cluster >= 5) return true;

      // Smooth flash hotspot: require a bright core and a gradual falloff in
      // several directions. A plain white label has no such light gradient.
      if (!white[center] || x < 5 || y < 5 || x >= cols - 5 || y >= rows - 5)
        continue;
      let slopes = 0;
      for (const d of [
        1,
        -1,
        cols,
        -cols,
        cols + 1,
        cols - 1,
        1 - cols,
        -1 - cols,
      ]) {
        const mid = mean[center + 2 * d],
          far = mean[center + 5 * d];
        if (
          mid > 207 &&
          mid < mean[center] - 3 &&
          far < mid - 12 &&
          far < mean[center] - 28
        )
          slopes++;
      }
      if (slopes >= 6) return true;
    }
  }
  return false;
}

export class GlareError extends Error {
  constructor() {
    super("Fotoğraf parlama nedeniyle kabul edilmedi.");
  }
}

import type { Position } from "zxing-wasm/reader";

type Frame = Pick<ImageData, "width" | "height" | "data">;

// Compare coarse colour averages inside the symbol and on either side.
// Defocus destroys narrow bars long before it changes the average ink coverage.
// Coordinates are relative to the video crop, even when decode resolution changes.
export function barcodeView(frame: Frame, position: Position) {
  const points = [
    position.topLeft,
    position.topRight,
    position.bottomLeft,
    position.bottomRight,
  ].map(({ x, y }) => ({ x: x / frame.width, y: y / frame.height }));
  const [tl, tr, bl, br] = points;
  const columns = 8,
    rows = 4,
    samples = 16;
  function sample({ data, width, height }: Frame) {
    const tiles = new Float32Array(columns * rows);
    let light = 0,
      red = 0,
      blue = 0,
      border = 0,
      outer = 0;
    for (let y = 0; y < rows * 4; y++) {
      const v = 0.08 + (0.84 * (y + 0.5)) / (rows * 4);
      const x0 = tl.x + (bl.x - tl.x) * v,
        y0 = tl.y + (bl.y - tl.y) * v;
      const dx = tr.x + (br.x - tr.x) * v - x0;
      const dy = tr.y + (br.y - tr.y) * v - y0;
      // The wider pair of strips still sees the edge when the phone moves
      // closer while refocusing. Sample them without copying the whole frame.
      for (let x = -16; x < columns * samples + 16; x++) {
        const offset = x < -8 ? -0.1 : x >= columns * samples + 8 ? 0.1 : 0;
        const u = (x + 0.5) / (columns * samples) + offset;
        const px = Math.max(
          0,
          Math.min(width - 1, Math.floor((x0 + dx * u) * width)),
        );
        const py = Math.max(
          0,
          Math.min(height - 1, Math.floor((y0 + dy * u) * height)),
        );
        const i = (py * width + px) * 4;
        const r = data[i],
          g = data[i + 1],
          b = data[i + 2];
        const luma = (r + 2 * g + b) / 4;
        if (offset) {
          outer += luma;
        } else if (x < 0 || x >= columns * samples) {
          border += luma;
        } else {
          tiles[(y >> 2) * columns + Math.floor(x / samples)] +=
            luma / (4 * samples);
          light += luma;
          red += r - g;
          blue += b - g;
        }
      }
    }
    const n = columns * samples * rows * 4;
    const sideSamples = 16 * rows * 4;
    return {
      tiles,
      light: light / n,
      red: red / n,
      blue: blue / n,
      border: border / sideSamples,
      outer: outer / sideSamples,
    };
  }
  const before = sample(frame);
  return (current: Frame) => {
    const after = sample(current);
    // A covered lens, persistent ink band or a mere exposure shift is ambiguous.
    if (after.light < 12) return false;
    const margin = before.border - before.light;
    const remaining = after.border - after.light;
    // Compare with both sides in the current frame so an exposure adjustment
    // cannot make a blurred dark-on-light (or inverted) band look empty.
    const polarity = Math.sign(margin);
    if (
      Math.abs(margin) > 26 &&
      (polarity * remaining > 15 ||
        (polarity * (before.outer - before.light) > 30 &&
          polarity * (after.outer - after.light) > 21))
    )
      return false;
    const colourChange = Math.hypot(
      after.red - before.red,
      after.blue - before.blue,
    );
    // On a plain grey wall the average brightness may equal the ink/paper
    // mixture. Check that both quiet zones and the entire pattern disappeared.
    if (
      Math.abs(margin) > 40 &&
      Math.abs(remaining) < 10 &&
      Math.abs(after.border - before.border) > 35 &&
      Math.max(...after.tiles) - Math.min(...after.tiles) < 20
    )
      return true;
    let changed = 0;
    for (let i = 0; i < before.tiles.length; i++) {
      if (Math.abs(before.tiles[i] - after.tiles[i]) > 32) changed++;
    }
    return (
      colourChange > 24 ||
      (changed >= before.tiles.length * 0.65 &&
        (Math.abs(after.light - before.light) > 34 ||
          Math.abs(remaining - margin) > 36))
    );
  };
}

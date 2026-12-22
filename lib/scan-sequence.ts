// Require two matching frames, then latch until a different code is confirmed
// or the scanner has actually seen an empty frame for a sustained interval.
export function scanSequence() {
  let held = "",
    candidate = "",
    clearedAt: number | undefined;
  return (codes: string[], now: number) => {
    if (!codes.length) {
      clearedAt ??= now;
      if (now - clearedAt >= 650) held = "";
      candidate = "";
      return;
    }
    clearedAt = undefined;
    if (codes.length !== 1 || codes[0] === held) {
      candidate = "";
      return;
    }
    if (candidate !== codes[0]) {
      candidate = codes[0];
      return;
    }
    held = candidate;
    candidate = "";
    return held;
  };
}

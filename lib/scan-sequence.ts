// A stalled or backgrounded camera is not evidence of an empty view.
const clearMs = 650;
export function scanSequence() {
  let held = "",
    candidate = "",
    previousFrame: number | undefined,
    clearedAt: number | undefined;
  return (codes: string[], now: number) => {
    if (previousFrame !== undefined && now - previousFrame > 1500)
      clearedAt = undefined;
    previousFrame = now;
    if (!codes.length) {
      clearedAt ??= now;
      if (now - clearedAt >= clearMs) held = "";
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

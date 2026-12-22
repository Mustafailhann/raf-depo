// Missing reads alone never release a barcode. Require fresh frames showing
// a changed scene. Different codes do not have to wait for the clear interval.
const clearMs = 360;
const maxFrameGap = 650;
const confirmationMs = 450;

export function scanSequence() {
  let held = "",
    candidate = "";
  let candidateAt = 0,
    candidateMissed = false;
  let previousFrame: number | undefined, clearedAt: number | undefined;
  let clearFrames = 0;
  function interrupt() {
    candidate = "";
    clearedAt = undefined;
    clearFrames = 0;
  }
  function read(codes: string[], now: number, removed = false) {
    if (
      previousFrame !== undefined &&
      (now <= previousFrame || now - previousFrame > maxFrameGap)
    )
      interrupt();
    previousFrame = now;
    if (held && !codes.length && removed) {
      candidate = "";
      clearedAt ??= now;
      clearFrames++;
      if (clearFrames >= 3 && now - clearedAt >= clearMs) {
        held = "";
        interrupt();
      }
      return;
    }
    clearedAt = undefined;
    clearFrames = 0;
    if (
      !codes.length &&
      !removed &&
      candidate &&
      !candidateMissed &&
      now - candidateAt <= confirmationMs
    ) {
      // A brief unsuccessful decode is common with autofocus. Still require
      // a second matching fresh frame, and discard any conflicting code.
      candidateMissed = true;
      return;
    }
    if (codes.length !== 1 || codes[0] === held) {
      candidate = "";
      return;
    }
    if (candidate !== codes[0] || now - candidateAt > confirmationMs) {
      candidate = codes[0];
      candidateAt = now;
      candidateMissed = false;
      return;
    }
    held = candidate;
    candidate = "";
    return held;
  }
  return Object.assign(read, { interrupt, held: () => held });
}

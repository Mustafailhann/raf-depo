// Unlock Web Audio in the tap handler, before awaiting camera permission.
let audio: AudioContext | undefined;
export function enableScanFeedback() {
  try {
    audio ??= new AudioContext();
    void audio.resume().catch(() => {});
  } catch {
    // Sound may be disabled. The visual counter still works.
  }
}
export function releaseScanFeedback() {
  void audio?.close().catch(() => {});
  audio = undefined;
}
export function notifyScan() {
  try {
    navigator.vibrate?.(65);
  } catch {
    // Haptics are optional.
  }
  if (!audio || audio.state !== "running") return;
  try {
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    const start = audio.currentTime;
    tone.frequency.value = 1040;
    gain.gain.setValueAtTime(0.12, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.11);
    tone.connect(gain).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.12);
  } catch {
    // Do not interrupt a successful scan if audio is unavailable.
  }
}

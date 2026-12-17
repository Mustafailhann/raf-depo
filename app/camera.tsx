"use client";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, ScanLine, TriangleAlert } from "lucide-react";

let readerPromise: Promise<typeof import("zxing-wasm/reader")> | undefined;
function getReader() {
  if (!readerPromise)
    readerPromise = import("zxing-wasm/reader")
      .then(async (api) => {
        await api.prepareZXingModule({
          overrides: { locateFile: () => "/zxing_reader.wasm" },
          fireImmediately: true,
        });
        return api;
      })
      .catch((e) => {
        readerPromise = undefined;
        throw e;
      });
  return readerPromise;
}
async function codes(img: ImageData | Blob) {
  const api = await getReader();
  const results = await api.readBarcodes(img, {
    tryHarder: true,
    tryRotate: true,
    maxNumberOfSymbols: 5,
    textMode: "Plain",
  });
  return Array.from(new Set(results.map((r) => r.text.trim()).filter(Boolean)));
}
export default function CameraPanel({
  found,
  close,
}: {
  found: (s: string) => void;
  close: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null),
    file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(""),
    [hint, setHint] = useState("Kamera açılıyor…"),
    [options, setOptions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const finished = useRef(false),
    onFound = useRef(found);
  onFound.current = found;
  function choose(list: string[]) {
    if (finished.current || !list.length) return;
    finished.current = true;
    if (list.length === 1) onFound.current(list[0]);
    else setOptions(list);
  }
  useEffect(() => {
    if (options.length) return;
    const el = video.current!;
    if (!window.isSecureContext) {
      setError("Canlı barkod taraması için Raf’ın HTTPS adresini açın.");
      return;
    }
    let ended = false,
      stream: MediaStream | undefined,
      timer: number;
    function stop() {
      stream?.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
    }
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Error();
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (ended) {
          stop();
          return;
        }
        el.srcObject = stream;
        await el.play();
        if (ended) return;
      } catch (e) {
        stop();
        if (!ended)
          setError(
            e instanceof DOMException && e.name === "NotAllowedError"
              ? "Kamera izni kapalı. Tarayıcı ayarlarından kameraya izin verin veya fotoğraf seçin."
              : "Kamera açılamadı. Fotoğraf seçin veya kodu elle girin.",
          );
        return;
      }
      const cv = document.createElement("canvas"),
        context = cv.getContext("2d", { willReadFrequently: true })!;
      setHint("Barkodu çerçevenin içine getirin.");
      async function scan() {
        if (ended || finished.current) return;
        try {
          if (el.readyState >= 2 && !document.hidden) {
            const w = el.videoWidth,
              h = el.videoHeight;
            const ratio = Math.min(w / h, 1.65),
              sw = Math.min(w, w * 0.94, h * 1.8),
              sh = Math.min(h * 0.91, sw / Math.max(0.96, ratio));
            cv.width = Math.min(sw, 1540);
            cv.height = (sh * cv.width) / sw;
            context.drawImage(
              el,
              (w - sw) / 2,
              (h - sh) / 2,
              sw,
              sh,
              0,
              0,
              cv.width,
              cv.height,
            );
            const list = await codes(
              context.getImageData(0, 0, cv.width, cv.height),
            );
            if (!ended && list.length) {
              choose(list);
              return;
            }
          }
        } catch {
          if (!ended)
            setError(
              "Barkod okuyucu yüklenemedi. Bağlantınızı kontrol edin veya kodu elle girin.",
            );
          stop();
          return;
        }
        if (!ended) timer = window.setTimeout(scan, 160);
      }
      void scan();
    }
    void start();
    return () => {
      ended = true;
      clearTimeout(timer);
      stop();
    };
  }, [options]);
  async function photo(blob: File) {
    setBusy(true);
    try {
      const list = await codes(blob);
      if (list.length) choose(list);
      else setHint("Barkod bulunamadı. Daha net bir fotoğraf seçin.");
    } catch {
      setHint("Bu fotoğraf okunamadı. JPG veya PNG deneyin.");
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }
  if (options.length)
    return (
      <div className="stack">
        <p>Birden fazla kod bulundu. Cihazın seri numarasını seçin.</p>
        {options.map((s) => (
          <button
            className="btn outline code"
            key={s}
            onClick={() => onFound.current(s)}
          >
            {s}
          </button>
        ))}
      </div>
    );
  return (
    <div className="stack">
      {error ? (
        <div className="warning">
          <TriangleAlert />
          {error}
        </div>
      ) : (
        <div className="video">
          <video ref={video} playsInline muted autoPlay />
          <div className="finder">
            <i />
          </div>
        </div>
      )}
      {(!error ||
        hint.startsWith("Barkod bulunamadı") ||
        hint.startsWith("Bu fotoğraf")) && (
        <p role="status" className="center small">
          {hint}
        </p>
      )}
      <div className="split">
        <input
          hidden
          type="file"
          accept="image/*"
          ref={file}
          aria-label="Barkod fotoğrafı"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void photo(f);
          }}
        />
        <button
          type="button"
          className="btn outline"
          disabled={busy}
          onClick={() => file.current?.click()}
        >
          <ImagePlus />
          {busy ? "Okunuyor…" : "Fotoğraf seç"}
        </button>
        <button type="button" className="btn primary" onClick={close}>
          <ScanLine />
          Elle gir
        </button>
      </div>
    </div>
  );
}

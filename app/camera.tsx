"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ImagePlus, ScanLine, TriangleAlert, Undo2 } from "lucide-react";
import { batchLimit } from "@/lib/stock";
import { scanSequence } from "@/lib/scan-sequence";
import { barcodeView } from "@/lib/barcode-view";
import { notifyScan, releaseScanFeedback } from "./scan-feedback";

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
async function decode(img: ImageData | Blob) {
  const api = await getReader();
  const results = await api.readBarcodes(img, {
    tryHarder: true,
    tryRotate: true,
    maxNumberOfSymbols: 5,
    minLineCount: img instanceof Blob ? 2 : 3,
    textMode: "Plain",
  });
  return results.filter((r) => r.isValid && !r.error && r.text.trim());
}
export default function CameraPanel({
  found,
  close,
  batch,
}: {
  batch?: {
    codes: string[];
    product: string;
    undo: () => void;
    finish: () => void;
  };
  found: (s: string) => string | void;
  close: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null),
    file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(""),
    [hint, setHint] = useState("Kamera açılıyor…"),
    [options, setOptions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [rejected, setRejected] = useState(false);
  const continuous = !!batch;
  const full = !!batch && batch.codes.length >= batchLimit;
  const finished = useRef(false);
  const onFound = useRef(found);
  const readingPhoto = useRef(false);
  const sequence = useRef(scanSequence());
  const removed = useRef<ReturnType<typeof barcodeView> | null>(null);
  useEffect(() => {
    onFound.current = found;
  }, [found]);
  useEffect(() => {
    if (continuous) return releaseScanFeedback;
  }, [continuous]);
  const accept = useCallback(
    (code: string) => {
      const problem = onFound.current(code);
      if (!continuous) return;
      setRejected(!!problem);
      setNotice(problem || code + " eklendi.");
      if (!problem) notifyScan();
    },
    [continuous],
  );
  const choose = useCallback(
    (list: string[]) => {
      if (finished.current || !list.length || full) return;
      if (!continuous) finished.current = true;
      if (list.length === 1) accept(list[0]);
      else setOptions(list);
    },
    [accept, continuous, full],
  );
  useEffect(() => {
    if (options.length || full || error) return;
    const el = video.current!;
    let ended = false,
      stream: MediaStream | undefined,
      timer: number,
      frameId: number;
    const scanner = sequence.current;
    const interrupt = () => scanner.interrupt();
    document.addEventListener("visibilitychange", interrupt);
    function stop() {
      stream?.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
    }
    async function start() {
      // Load the local reader in parallel with camera start-up.
      void getReader().catch(() => {});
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
            !window.isSecureContext
              ? "Canlı barkod taraması için Logos Tech’in HTTPS adresini açın."
              : e instanceof DOMException && e.name === "NotAllowedError"
                ? "Kamera izni kapalı. Tarayıcı ayarlarından kameraya izin verin veya fotoğraf seçin."
                : "Kamera açılamadı. Fotoğraf seçin veya kodu elle girin.",
          );
        return;
      }
      const cv = document.createElement("canvas"),
        context = cv.getContext("2d", { willReadFrequently: true })!;
      const detailCanvas = document.createElement("canvas"),
        detailContext = detailCanvas.getContext("2d", {
          willReadFrequently: true,
        })!;
      setHint("Barkodu çerçevenin içine getirin.");
      let nextRead = 0,
        lastMediaTime = -1,
        misses = 0,
        detailed = false;
      let lastReadable = performance.now();
      const focusHint =
        "Barkod netleşmiyorsa telefonu biraz uzaklaştırıp çerçeveye hizalayın.";
      function schedule() {
        if (ended || finished.current) return;
        if (typeof el.requestVideoFrameCallback === "function") {
          frameId = el.requestVideoFrameCallback(
            (_, meta) => void scan(meta.mediaTime),
          );
        } else {
          timer = window.setTimeout(() => void scan(el.currentTime), 40);
        }
      }
      async function scan(mediaTime: number) {
        if (ended || finished.current) return;
        try {
          const now = performance.now();
          if (
            now >= nextRead &&
            mediaTime !== lastMediaTime &&
            el.readyState >= 2 &&
            !document.hidden &&
            !readingPhoto.current
          ) {
            lastMediaTime = mediaTime;
            nextRead = now + 75;
            const w = el.videoWidth,
              h = el.videoHeight;
            const ratio = Math.min(w / h, 1.65),
              sw = Math.min(w, w * 0.94, h * 1.8),
              sh = Math.min(h * 0.91, sw / Math.max(0.96, ratio));
            // Retry at native camera resolution immediately after a fast miss.
            // Do not discard pixels from small/dense codes at the detailed pass.
            const high = !continuous || detailed || misses % 2 === 1;
            const width = Math.round(high ? sw : Math.min(sw, 960));
            const height = Math.round((sh * width) / sw);
            if (cv.width !== width) cv.width = width;
            if (cv.height !== height) cv.height = height;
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
            const frame = context.getImageData(0, 0, cv.width, cv.height);
            let results = await decode(frame);
            if (
              high &&
              !results.length &&
              !ended &&
              !document.hidden &&
              !readingPhoto.current
            ) {
              // Enlarge the central region to make thin bars easier to
              // distinguish during a detailed ZXing scan.
              const margin = 0.21;
              const fraction = 1 - margin * 2;
              const detailWidth = Math.round(cv.width * fraction * 1.5);
              const detailHeight = Math.round(cv.height * fraction * 1.5);
              if (detailCanvas.width !== detailWidth)
                detailCanvas.width = detailWidth;
              if (detailCanvas.height !== detailHeight)
                detailCanvas.height = detailHeight;
              detailContext.imageSmoothingQuality = "high";
              detailContext.drawImage(
                cv,
                cv.width * margin,
                cv.height * margin,
                cv.width * fraction,
                cv.height * fraction,
                0,
                0,
                detailCanvas.width,
                detailCanvas.height,
              );
              results = await decode(
                detailContext.getImageData(
                  0,
                  0,
                  detailCanvas.width,
                  detailCanvas.height,
                ),
              );
              // The duplicate guard compares the barcode region on the full
              // frame, so keep positions in that coordinate system.
              for (const result of results) {
                for (const point of Object.values(result.position)) {
                  point.x =
                    cv.width *
                    (margin + (fraction * point.x) / detailCanvas.width);
                  point.y =
                    cv.height *
                    (margin + (fraction * point.y) / detailCanvas.height);
                }
              }
            }
            const list = results.map((r) => r.text.trim());
            if (!ended && !readingPhoto.current && !document.hidden) {
              if (list.length) lastReadable = now;
              const needsFocus = now - lastReadable >= 1800;
              if (!continuous && list.length) {
                choose([...new Set(list)]);
                return;
              }
              if (!continuous) {
                setHint(
                  needsFocus ? focusHint : "Barkodu çerçevenin içine getirin.",
                );
              }
              if (continuous) {
                misses = list.length ? 0 : misses + 1;
                detailed =
                  high && list.length === 1 && list[0] !== scanner.held();
                const clear = !list.length && !!removed.current?.(frame);
                const next = scanner(list, now, clear);
                if (list.length === 1 && list[0] === scanner.held()) {
                  removed.current = barcodeView(frame, results[0].position);
                } else if (!scanner.held()) {
                  removed.current = null;
                }
                if (next) accept(next);
                setHint(
                  list.length > 1
                    ? "Birden fazla kod görünüyor. Tek barkodu kadraja alın."
                    : scanner.held()
                      ? "Aynı barkodu tekrar saymak için kadrajdan çıkarın."
                      : needsFocus
                        ? "Hazır. " + focusHint
                        : "Hazır. Barkodu çerçevenin içine getirin.",
                );
              }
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
        schedule();
      }
      schedule();
    }
    void start();
    return () => {
      ended = true;
      clearTimeout(timer);
      if (frameId !== undefined) el.cancelVideoFrameCallback?.(frameId);
      document.removeEventListener("visibilitychange", interrupt);
      interrupt();
      stop();
    };
  }, [options, continuous, full, accept, choose, error]);
  async function photo(blob: File) {
    readingPhoto.current = true;
    setBusy(true);
    try {
      const list = [...new Set((await decode(blob)).map((r) => r.text.trim()))];
      if (!file.current) return;
      if (list.length) choose(list);
      else setHint("Barkod bulunamadı. Daha net bir fotoğraf seçin.");
    } catch {
      setHint("Bu fotoğraf okunamadı. JPG veya PNG deneyin.");
    } finally {
      readingPhoto.current = false;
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
            onClick={() => {
              if (continuous) setOptions([]);
              accept(s);
            }}
          >
            {s}
          </button>
        ))}
        {continuous && (
          <button className="btn outline" onClick={() => setOptions([])}>
            Taramaya dön
          </button>
        )}
      </div>
    );
  return (
    <div className="stack">
      {batch && (
        <div className="batchHeading">
          <div>
            <strong>Seri barkod okuma</strong>
            <p className="small">
              {batch.product || "Aynı modele ait barkodları okutun."}
            </p>
          </div>
          <strong aria-live="polite">
            {batch.codes.length} / {batchLimit}
          </strong>
        </div>
      )}
      {full ? (
        <p className="info">
          50 adet sınırına ulaştınız. Kaydı tamamlayabilirsiniz.
        </p>
      ) : error ? (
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
      {!full &&
        (!error ||
          hint.startsWith("Barkod bulunamadı") ||
          hint.startsWith("Bu fotoğraf")) && (
          <p role="status" className="center small">
            {hint}
          </p>
        )}
      {batch && (
        <div className="batchResult">
          <span role="status" className={rejected ? "batchError" : ""}>
            {notice ||
              (batch.codes.length
                ? "Son kod · " + batch.codes.at(-1)
                : "İlk barkod bekleniyor")}
          </span>
          {!!batch.codes.length && (
            <button
              className="textbtn"
              type="button"
              disabled={busy}
              onClick={() => {
                batch.undo();
                setNotice("");
                setRejected(false);
              }}
            >
              <Undo2 /> Geri al
            </button>
          )}
        </div>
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
          disabled={busy || full}
          onClick={() => file.current?.click()}
        >
          <ImagePlus />
          {busy ? "Okunuyor…" : "Fotoğraf seç"}
        </button>
        <button
          type="button"
          className={batch ? "btn outline" : "btn primary"}
          onClick={close}
        >
          <ScanLine />
          {batch ? "Forma dön" : "Elle gir"}
        </button>
      </div>
      {batch && (
        <>
          <p className="small center">
            {batch.product
              ? "Bitir ile listedeki tüm barkodlar stoğa eklenecek."
              : "Bitir ile ürün bilgilerini tamamlayıp kaydedebilirsiniz."}
          </p>
          <button
            type="button"
            className="btn primary"
            disabled={busy || !batch.codes.length}
            onClick={batch.finish}
          >
            <Check /> Bitir
          </button>
        </>
      )}
    </div>
  );
}

"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ImagePlus, ScanLine, TriangleAlert, Undo2 } from "lucide-react";
import { batchLimit } from "@/lib/stock";
import { scanSequence } from "@/lib/scan-sequence";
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
      setHint("Barkodu çerçevenin içine getirin.");
      async function scan() {
        if (ended || finished.current) return;
        try {
          if (el.readyState >= 2 && !document.hidden && !readingPhoto.current) {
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
            if (!ended && !readingPhoto.current && !document.hidden) {
              if (!continuous && list.length) {
                choose(list);
                return;
              }
              if (continuous) {
                const next = sequence.current(list, performance.now());
                if (next) accept(next);
                setHint(
                  list.length > 1
                    ? "Birden fazla kod görünüyor. Tek barkodu kadraja alın."
                    : "Aynı barkodu tekrar saymak için kadrajı bir saniye boşaltıp yeniden gösterin.",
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
  }, [options, continuous, full, accept, choose, error]);
  async function photo(blob: File) {
    readingPhoto.current = true;
    setBusy(true);
    try {
      const list = await codes(blob);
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

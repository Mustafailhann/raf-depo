"use client";
import { useEffect, useRef, useState } from "react";
import {
  TriangleAlert,
  Camera,
  ImagePlus,
  Crop,
  Check,
  RotateCw,
  Package,
  LoaderCircle,
  X,
  ScanText,
  RefreshCw,
} from "lucide-react";
import { fold, type StockGroup } from "@/lib/stock";
import { clamp, full, jpeg, photoUrl, turn, type Rect } from "@/lib/box-image";
import { GlareError } from "@/lib/glare";
import { scanProduct } from "@/lib/scan-product";

export function ProductTile({ id }: { id?: string }) {
  const [failed, setFailed] = useState("");
  return id && failed !== id ? (
    <img
      className="productThumb"
      loading="lazy"
      src={photoUrl(id)}
      alt="Ürün görseli"
      onError={() => setFailed(id)}
    />
  ) : (
    <span className="tile">
      <Package />
    </span>
  );
}

function Capture({
  take,
  close,
  pick,
}: {
  take: (file: File) => void;
  close: () => void;
  pick: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(false);
  useEffect(() => {
    let ended = false,
      stream: MediaStream | undefined;
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 2048 },
            height: { ideal: 1536 },
          },
          audio: false,
        });
        if (ended) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.current!.srcObject = stream;
        await video.current!.play();
        if (!ended) setReady(true);
      } catch {
        if (!ended) setError(true);
      }
    }
    void start();
    return () => {
      ended = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  function shoot() {
    const el = video.current;
    if (!el?.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = el.videoWidth;
    c.height = el.videoHeight;
    c.getContext("2d")!.drawImage(el, 0, 0);
    c.toBlob(
      (b) => {
        if (b && video.current)
          take(new File([b], "kutum.jpg", { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.96,
    );
  }
  return (
    <div className="stack smallgap">
      {error ? (
        <div className="warning">
          Kamera açılamadı. Tarayıcıya kamera izni verin veya kayıtlı bir
          fotoğraf seçin.
        </div>
      ) : (
        <div className="livephoto">
          <video ref={video} muted playsInline autoPlay />
          <i />
        </div>
      )}
      <p className="small">Ürün görseli, marka ve model aynı karede olsun.</p>
      <div className="split">
        <button className="btn outline" onClick={close}>
          Vazgeç
        </button>
        {error ? (
          <button className="btn primary" onClick={pick}>
            <ImagePlus />
            Fotoğraf seç
          </button>
        ) : (
          <button className="btn primary" disabled={!ready} onClick={shoot}>
            <Camera />
            Çek ve tara
          </button>
        )}
      </div>
    </div>
  );
}

type Preview = { source: HTMLCanvasElement; rect: Rect };
function Cropper({
  preview,
  save,
  back,
}: {
  preview: Preview;
  save: (next: Preview) => void;
  back: () => void;
}) {
  const [source, setSource] = useState(preview.source),
    [r, set] = useState(preview.rect);
  const area = useRef<HTMLDivElement>(null),
    display = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; handle: string; r: Rect } | null>(
    null,
  );
  useEffect(() => {
    const c = display.current!;
    c.width = source.width;
    c.height = source.height;
    c.getContext("2d")!.drawImage(source, 0, 0);
  }, [source]);
  function resize(s: Rect, handle: string, dx: number, dy: number) {
    if (handle === "move")
      return set({
        ...s,
        x: clamp(s.x + dx, 0, 1 - s.w),
        y: clamp(s.y + dy, 0, 1 - s.h),
      });
    const x = handle.includes("l") ? clamp(s.x + dx, 0, s.x + s.w - 0.1) : s.x;
    const y = handle.includes("t") ? clamp(s.y + dy, 0, s.y + s.h - 0.1) : s.y;
    const right = handle.includes("r")
      ? clamp(s.x + s.w + dx, s.x + 0.1, 1)
      : s.x + s.w;
    const bottom = handle.includes("b")
      ? clamp(s.y + s.h + dy, s.y + 0.1, 1)
      : s.y + s.h;
    set({ x, y, w: right - x, h: bottom - y });
  }
  function rotate() {
    setSource(turn(source, 1));
    set({ x: 1 - r.y - r.h, y: r.x, w: r.h, h: r.w });
  }
  return (
    <div className="stack smallgap">
      <div
        className="cropwrap"
        ref={area}
        style={{
          aspectRatio: source.width + "/" + source.height,
          width: "min(100%, " + (source.width / source.height) * 43 + "vh)",
        }}
        onPointerDown={(e) => {
          const handle = (e.target as HTMLElement).dataset.handle;
          if (!handle) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, handle, r };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const b = area.current!.getBoundingClientRect();
          resize(
            d.r,
            d.handle,
            (e.clientX - d.x) / b.width,
            (e.clientY - d.y) / b.height,
          );
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onLostPointerCapture={() => (drag.current = null)}
      >
        <canvas ref={display} />
        <div
          className="cropbox"
          data-handle="move"
          style={{
            left: r.x * 100 + "%",
            top: r.y * 100 + "%",
            width: r.w * 100 + "%",
            height: r.h * 100 + "%",
          }}
        >
          {["tl", "tr", "bl", "br"].map((handle, i) => (
            <button
              type="button"
              data-handle={handle}
              key={handle}
              aria-label={["Sol üst", "Sağ üst", "Sol alt", "Sağ alt"][i]}
              className={"handle " + handle}
              onKeyDown={(e) => {
                if (e.key.startsWith("Arrow")) {
                  e.preventDefault();
                  resize(
                    r,
                    handle,
                    e.key === "ArrowRight"
                      ? 0.02
                      : e.key === "ArrowLeft"
                        ? -0.02
                        : 0,
                    e.key === "ArrowDown"
                      ? 0.02
                      : e.key === "ArrowUp"
                        ? -0.02
                        : 0,
                  );
                }
              }}
            />
          ))}
        </div>
      </div>
      <p className="small">
        Görseli seçmek için çerçeveyi veya köşelerini sürükleyin.
      </p>
      <div className="cropactions">
        <button className="textbtn" onClick={rotate}>
          <RotateCw />
          Döndür
        </button>
        <button className="textbtn" onClick={() => set(full)}>
          Tümü
        </button>
        <button className="textbtn" onClick={back}>
          İptal
        </button>
        <button
          className="btn primary"
          onClick={() => save({ source, rect: r })}
        >
          <Check />
          Uygula
        </button>
      </div>
    </div>
  );
}
function GlareWarning({
  retry,
  pick,
  dismiss,
}: {
  retry: () => void;
  pick: () => void;
  dismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="glareWarning"
      role="alertdialog"
      ref={dialog}
      aria-labelledby="glare-title"
      aria-describedby="glare-description"
      onCancel={(event) => {
        event.stopPropagation();
        event.preventDefault();
        dismiss();
      }}
    >
      <div className="glareContent">
        <TriangleAlert aria-hidden="true" className="glareIcon" />
        <h2 id="glare-title">Fotoğrafta parlama var</h2>
        <p id="glare-description">
          Fotoğraf kabul edilmedi. Flaşı kapatın ve kutuyu hafifçe eğerek
          yeniden çekin.
        </p>
        <button type="button" className="btn glareRetry" onClick={retry}>
          <Camera /> Yeniden çek
        </button>
        <button type="button" className="btn glarePick" onClick={pick}>
          <ImagePlus /> Başka fotoğraf seç
        </button>
        <button type="button" className="glareCancel" onClick={dismiss}>
          Vazgeç
        </button>
      </div>
    </dialog>
  );
}

type AutoFields = { productName: string; brand: string; model: string };
export function PhotoInput({
  list,
  photo,
  prior,
  change,
  fill,
  fields,
  lock,
  busy,
}: {
  list: StockGroup[];
  photo: string;
  prior?: string;
  change: (photo: string) => void;
  fill: (s: AutoFields) => void;
  fields: AutoFields;
  lock: (b: boolean) => void;
  busy: boolean;
}) {
  const [preview, setPreview] = useState<Preview | null>(null),
    [status, setStatus] = useState(""),
    [message, setMessage] = useState("");
  const [scannedText, setScannedText] = useState("");
  const [facts, setFacts] = useState({ size: "", protection: "" });
  const [supplement, setSupplement] = useState(false);
  const [glare, setGlare] = useState(false);
  const [capture, setCapture] = useState(false),
    [adjust, setAdjust] = useState(false),
    [replace, setReplace] = useState(false);
  const picking = replace || supplement;
  const job = useRef<AbortController | null>(null);
  const gallery = useRef<HTMLInputElement>(null),
    phone = useRef<HTMLInputElement>(null);
  useEffect(() => () => job.current?.abort(), []);
  function camera() {
    if (
      matchMedia("(pointer:coarse)").matches ||
      !navigator.mediaDevices?.getUserMedia
    )
      phone.current?.click();
    else {
      setCapture(true);
      lock(true);
    }
  }
  function cancel() {
    job.current?.abort();
    setCapture(false);
    setAdjust(false);
    setStatus("");
    lock(false);
  }
  async function take(file: File) {
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    setCapture(false);
    setStatus("Fotoğraf açılıyor…");
    lock(true);
    try {
      const result = await scanProduct(
        file,
        list,
        controller.signal,
        setStatus,
      );
      if (controller.signal.aborted) return;
      const { brand, model, productName } = result.profile;
      setReplace(false);
      setSupplement(false);
      if (supplement) {
        if (
          (fields.brand && brand && fold(fields.brand) !== fold(brand)) ||
          (fields.model && model && fold(fields.model) !== fold(model)) ||
          (facts.size &&
            result.details.size &&
            facts.size !== result.details.size)
        ) {
          setMessage(
            "Etiket önceki bilgilerle eşleşmedi. Ürün bilgileri değiştirilmedi.",
          );
          return;
        }
        setScannedText([scannedText, result.text].filter(Boolean).join("\n\n"));
        setFacts({
          size: facts.size || result.details.size,
          protection: facts.protection || result.details.protection,
        });
        fill({
          brand: fields.brand || brand,
          model: fields.model || model,
          productName: fields.productName || productName,
        });
      } else {
        setPreview({ source: result.source, rect: result.rect });
        setScannedText(result.text);
        setFacts(result.details);
        change(jpeg(result.source, result.rect));
        fill({ brand, model, productName });
      }
      const missingModel = !model && !(supplement && fields.model);
      setMessage(
        result.error ||
          (missingModel
            ? "Model kodu okunamadı. Yan etiketi tarayın veya modeli elle girin."
            : "Kaydetmeden önce okunan bilgileri kontrol edin."),
      );
    } catch (error) {
      if (!controller.signal.aborted && error instanceof GlareError) {
        setGlare(true);
        return;
      }
      if (!controller.signal.aborted) {
        setReplace(false);
        setSupplement(false);
        setMessage("Fotoğraf açılamadı. JPG veya PNG olarak tekrar deneyin.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setStatus("");
        lock(false);
      }
    }
  }
  function fileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void take(file);
  }
  const shown = photo || (prior ? photoUrl(prior) : "");
  return (
    <section className="productScan">
      {glare && (
        <GlareWarning
          retry={() => {
            setGlare(false);
            camera();
          }}
          pick={() => {
            setGlare(false);
            gallery.current?.click();
          }}
          dismiss={() => {
            setGlare(false);
            setSupplement(false);
            setReplace(false);
          }}
        />
      )}
      <input
        type="file"
        hidden
        accept="image/*"
        capture="environment"
        aria-label="Kutunun fotoğrafını çek"
        onChange={fileChange}
        ref={phone}
      />
      <input
        type="file"
        hidden
        accept="image/*"
        aria-label="Ürün fotoğrafı seç"
        onChange={fileChange}
        ref={gallery}
      />
      {status ? (
        <div className="reading" role="status">
          <LoaderCircle className="spinner" />
          <div>
            <strong>Ürün taranıyor</strong>
            <p className="small">{status}</p>
          </div>
          <button
            className="icon"
            onClick={cancel}
            aria-label="Taramayı durdur"
          >
            <X />
          </button>
        </div>
      ) : capture ? (
        <Capture
          close={cancel}
          take={take}
          pick={() => {
            cancel();
            gallery.current?.click();
          }}
        />
      ) : adjust && preview ? (
        <Cropper
          preview={preview}
          back={cancel}
          save={(next) => {
            change(jpeg(next.source, next.rect));
            setPreview(next);
            cancel();
          }}
        />
      ) : shown && !picking ? (
        <div className="readResult">
          <img className="readThumb" src={shown} alt="Ürün önizlemesi" />
          <div>
            <strong>Ürün görseli</strong>
            <div className="photoActions">
              {preview && (
                <button
                  className="textbtn"
                  disabled={busy}
                  onClick={() => {
                    setAdjust(true);
                    lock(true);
                  }}
                >
                  <Crop />
                  Kırp
                </button>
              )}
              <button
                className="textbtn"
                disabled={busy}
                onClick={() => setReplace(true)}
              >
                <RefreshCw />
                Değiştir
              </button>
            </div>
          </div>
          {photo && (
            <button
              className="icon"
              aria-label="Yeni görseli kaldır"
              disabled={busy}
              onClick={() => {
                change("");
                setPreview(null);
                setScannedText("");
                setFacts({ size: "", protection: "" });
                setMessage("");
              }}
            >
              <X />
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="scanHeading">
            <ScanText />
            <div>
              <strong>{supplement ? "Etiketi tara" : "Kutuyu tara"}</strong>
              <p className="small">
                {supplement
                  ? "Aynı ürünün model etiketini yakından çekin. İlk fotoğraf ve dolu alanlar korunur."
                  : "Marka, ürün adı ve modeli fotoğraftan doldurun."}
              </p>
            </div>
            {picking && (
              <button
                className="icon"
                aria-label="Fotoğraf seçimini iptal et"
                onClick={() => {
                  setReplace(false);
                  setSupplement(false);
                }}
              >
                <X />
              </button>
            )}
          </div>
          <div className="split">
            <button
              className="btn primary"
              type="button"
              onClick={camera}
              disabled={busy}
            >
              <Camera />
              Fotoğraf çek
            </button>
            <button
              className="btn outline"
              type="button"
              onClick={() => gallery.current?.click()}
              disabled={busy}
            >
              <ImagePlus />
              Fotoğraf seç
            </button>
          </div>
        </>
      )}
      {!status &&
        !capture &&
        !adjust &&
        !picking &&
        (facts.size || facts.protection) && (
          <div className="readFacts">
            {facts.size && (
              <span>
                Ölçü <strong>{facts.size.replaceAll("x", " × ")}</strong>
              </span>
            )}
            {facts.protection && (
              <span>
                Koruma <strong>{facts.protection}</strong>
              </span>
            )}
            {facts.size && !fields.model.trim() && (
              <button
                className="textbtn"
                type="button"
                disabled={busy}
                onClick={() => {
                  fill({ ...fields, model: facts.size });
                  setMessage(
                    "Ölçü model alanına eklendi. Kaydetmeden önce kontrol edin.",
                  );
                }}
              >
                Ölçüyü model olarak kullan
              </button>
            )}
          </div>
        )}
      {!status && !capture && !adjust && !picking && scannedText && (
        <details className="scanDetails">
          <summary>Okunan yazılar</summary>
          <textarea
            aria-label="Fotoğraftan okunan metin"
            readOnly
            rows={5}
            value={scannedText}
          />
        </details>
      )}
      {!status && !capture && !adjust && !picking && message && (
        <p role="status" className="small readmessage">
          {message}
        </p>
      )}
      {!status && !capture && !adjust && !picking && shown && (
        <button
          className="btn outline"
          type="button"
          disabled={busy}
          onClick={() => setSupplement(true)}
        >
          <ScanText /> Etiketi tara
        </button>
      )}
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { brandName } from "@/lib/branding";

let writerPromise: Promise<typeof import("zxing-wasm/writer")> | undefined;

function getWriter() {
  if (!writerPromise) {
    writerPromise = import("zxing-wasm/writer")
      .then(async (writer) => {
        await writer.prepareZXingModule({
          overrides: { locateFile: () => "/zxing_writer.wasm" },
          fireImmediately: true,
        });
        return writer;
      })
      .catch((error) => {
        writerPromise = undefined;
        throw error;
      });
  }
  return writerPromise;
}

export function BarcodeLabel({ code }: { code: string }) {
  const [source, setSource] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setSource("");
    setError("");
    async function load() {
      try {
        const writer = await getWriter();
        const result = await writer.writeBarcode(code, {
          format: "Code128",
          scale: 3,
          addHRT: true,
          addQuietZones: true,
        });
        if (!result.svg || result.error) throw Error(result.error);
        if (!cancelled)
          setSource("data:image/svg+xml;charset=utf-8," + encodeURIComponent(result.svg));
      } catch {
        if (!cancelled) setError("Barkod görseli oluşturulamadı. Etiketi yeniden açın.");
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [code]);

  function print() {
    const page = window.open("", "_blank", "width=620,height=430");
    if (!page) {
      setError("Yazdırma penceresi açılamadı. Etiketi indirerek yazdırabilirsiniz.");
      return;
    }
    page.opener = null;
    page.document.title = brandName + " • " + code;
    const style = page.document.createElement("style");
    style.textContent = "body{margin:16px;font:16px system-ui;text-align:center}img{display:block;width:80mm;max-width:100%;height:auto;margin:12px auto}button{padding:8px 16px}@media print{button{display:none}body{margin:0}}";
    page.document.head.appendChild(style);
    const label = page.document.createElement("img");
    label.alt = code + " barkod etiketi";
    label.src = source;
    const button = page.document.createElement("button");
    button.textContent = "Etiketi yazdır";
    button.onclick = () => page.print();
    page.document.body.appendChild(label);
    page.document.body.appendChild(button);
  }

  return (
    <div className="barcodeLabel">
      {source ? (
        <>
          <img src={source} alt={code + " Code 128 barkodu"} />
          <div className="barcodeActions">
            <button type="button" className="btn outline" onClick={print}>
              <Printer /> Yazdır
            </button>
            <a className="btn outline" href={source} download={code + ".svg"}>
              <Download /> Etiketi indir
            </a>
          </div>
        </>
      ) : !error && <p className="small" role="status">Barkod etiketi hazırlanıyor…</p>}
      {error && <p className="small" role="alert">{error}</p>}
    </div>
  );
}

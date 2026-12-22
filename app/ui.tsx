"use client";
import { useEffect, useRef, useState } from "react";
import {
  X,
  ScanBarcode,
  Plus,
  Smartphone,
  ChevronRight,
  Camera,
  Search,
  Check,
  Boxes,
  Barcode,
  Building2,
  ScanLine,
  PackageMinus,
  RefreshCcw,
  Pencil,
  Tag,
  Layers3,
  Undo2,
  Play,
} from "lucide-react";
import { PhotoInput, ProductTile } from "./photo-ui";
import { photoUrl } from "@/lib/box-image";
import { QRCodeSVG } from "qrcode.react";
import { BarcodeLabel } from "./barcode-label";
import CameraPanel from "./camera";
import { enableScanFeedback } from "./scan-feedback";
import { createBarcode, isGeneratedBarcode } from "@/lib/barcodes";
import { companyName, type Company } from "@/lib/companies";
import {
  batchLimit,
  countBarcodes,
  currentStock,
  fold,
  isRetailBarcode,
  isSharedBarcode,
  matches,
  modelKey,
  stockQuantity,
  shelfCategories,
  shelfKey,
  tidy,
  validCode,
  type Movement,
  type StockGroup,
  type Kind,
  fmt,
  labels,
} from "@/lib/stock";

export type Change = {
  kind: Kind;
  productName?: string;
  photo?: string;
  brand: string;
  model: string;
  shelf: string;
  supplier?: string;
  items: { code: string; version: number; count?: number; sharedBarcode?: boolean }[];
};
export type Catalog = ReturnType<typeof currentStock>;
export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    if (matchMedia("(pointer:fine)").matches)
      el.querySelector<HTMLInputElement>("[data-initial]")?.focus({
        preventScroll: true,
      });
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      className={wide ? "wide" : ""}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modalwrap">
        <header className="dialoghead">
          <h2>{title}</h2>
          <button
            className="icon"
            aria-label="Kapat"
            onClick={close}
            type="button"
          >
            <X />
          </button>
        </header>
        <div className="modalbody">{children}</div>
      </div>
    </dialog>
  );
}
export function Field({
  value,
  change,
  submit,
  photo,
  hero = false,
  refEl,
  initial = false,
}: {
  value: string;
  change: (s: string) => void;
  submit: () => void;
  photo: () => void;
  hero?: boolean;
  refEl: React.RefObject<HTMLInputElement | null>;
  initial?: boolean;
}) {
  return (
    <div className={hero ? "scanrow mainfield" : "scanrow"}>
      <div className="field">
        <ScanBarcode />
        <input
          ref={refEl}
          spellCheck="false"
          autoCorrect="off"
          autoCapitalize="none"
          autoComplete="off"
          aria-label={hero ? "Barkod veya seri numarası" : "Cihaz barkodu"}
          data-initial={initial ? "yes" : undefined}
          placeholder={
            hero ? "Barkod okutun veya seri numarası girin" : "Barkod girin"
          }
          value={value}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" ||
              (e.key === "Tab" && value.trim() && !e.shiftKey)
            ) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <button
          className={"enter" + (value.trim() ? " filled" : "")}
          type="button"
          aria-label={hero ? "Barkodu işle" : "Barkodu ekle"}
          onClick={submit}
        >
          {hero ? (
            <>
              <span>Enter</span>
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M16 4v7H4m4-4-4 4 4 4" />
              </svg>
            </>
          ) : (
            <Plus />
          )}
        </button>
      </div>
      <button
        className="btn cam"
        type="button"
        aria-label={hero ? "Barkod tara" : "Barkod kamerasını aç"}
        onClick={photo}
      >
        <Camera />
        {hero && <span>Barkod tara</span>}
      </button>
    </div>
  );
}
export function Example({ demo }: { demo: () => void }) {
  return (
    <div className="starter">
      <div className="intro">
        <div className="introLabel">
          <Layers3 />
          Nasıl çalışır?
        </div>
        <h2>Aynı model, tek satır</h2>
        <p>
          Her cihazın barkodunu ayrı okutun. Marka ve modeli aynı olan cihazlar
          stokta birlikte sayılır.
        </p>
        <button className="btn outline" onClick={demo}>
          <Play />
          Örneği dene
        </button>
      </div>
      <div className="example">
        <div className="samples">
          {["KAM-001", "KAM-002"].map((s) => (
            <div className="label" key={s}>
              <img alt="" src={"/" + s + ".svg"} />
              <span>{s}</span>
            </div>
          ))}
        </div>
        <svg
          viewBox="0 0 88 154"
          className="joins"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden
        >
          <path
            d="M0 34H24Q39 34 39 51V103Q39 120 24 120H0M39 77H88"
            stroke="#87AEFC"
            strokeWidth="2"
          />
          <circle
            cx="39"
            cy="77"
            r="5"
            fill="#2D70FD"
            stroke="white"
            strokeWidth="2"
          />
        </svg>
        <div className="productExample">
          <img src="/camera.svg" alt="Güvenlik kamerası" />
          <div>
            <strong>Hikvision</strong>
            <span>DS-2CD2043G2-I</span>
          </div>
          <b>2 adet</b>
        </div>
      </div>
    </div>
  );
}
export function Demo({ close }: { close: () => void }) {
  const [seen, setSeen] = useState<string[]>([]),
    [msg, setMsg] = useState(""),
    [input, setInput] = useState("");
  function scan(s: string) {
    setInput("");
    if (!["KAM-001", "KAM-002"].includes(s))
      return setMsg("Bu denemede KAM-001 ve KAM-002 kodları geçerli.");
    if (seen.includes(s)) return setMsg(s + " zaten stokta. Adet değişmedi.");
    setMsg("");
    setSeen([...seen, s]);
  }
  return (
    <div className="stack">
      <p>
        İki kameranın barkodlarına sırayla dokunun veya okuyucuyla okutun. Bu
        deneme deponuzu etkilemez.
      </p>
      <div className="samples demo">
        {["KAM-001", "KAM-002"].map((s) => (
          <button
            className={"label" + (seen.includes(s) ? " picked" : "")}
            key={s}
            onClick={() => scan(s)}
          >
            <img alt="" src={"/" + s + ".svg"} />
            <span>{s}</span>
          </button>
        ))}
      </div>
      <input
        className="input"
        data-initial
        aria-label="Örnek kod"
        placeholder="Örnek barkod"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            scan(input.trim());
          }
        }}
      />
      {msg && <div className="warning">{msg}</div>}
      <div className="productExample demoproduct">
        <img src="/camera.svg" alt="" />
        <div>
          <strong>Hikvision</strong>
          <span>DS-2CD2043G2-I</span>
        </div>
        <b aria-live="polite">{seen.length} adet</b>
      </div>
      <div className="split">
        <button
          className="btn outline"
          onClick={() => {
            setSeen([]);
            setMsg("");
            setInput("");
          }}
        >
          <RefreshCcw />
          Sıfırla
        </button>
        <button className="btn primary" onClick={close}>
          Depoya dön
        </button>
      </div>
    </div>
  );
}
export function Help({ demo, phone }: { demo: () => void; phone: () => void }) {
  return (
    <div className="stack guidance">
      <section>
        <ScanBarcode />
        <div>
          <h3>İlk cihazı kaydedin</h3>
          <p>
            “Fotoğraftan ekle” ile kutunun ön yüzünü çekin. Ürün görselini ve
            okunan alanları kontrol edin. Kutunun barkodunu okutun,
            ardından “Stoğa ekle”yi seçin. Okuyucunuz klavye gibi çalışıyorsa F2
            ile barkod alanına geçin ve kodu Enter ile gönderin.
          </p>
          <p>
            Barkodu olmayan cihazlar için “Barkod oluştur” düğmesini kullanıp
            etiketi yazdırabilirsiniz.
          </p>
        </div>
      </section>
      <section>
        <Building2 />
        <div>
          <h3>Firma ve kategori</h3>
          <p>
            Sekizde Sekiz veya Logos sekmesini seçin. Stok işlemleri seçilen
            firmaya kaydedilir. Ürün eklerken mevcut bir kategori seçebilir veya
            “Yeni kategori ekle” ile bir kategori oluşturabilirsiniz. Stok listesini
            “Tüm kategoriler” menüsünden filtreleyebilirsiniz.
          </p>
          <p>
            Alım yaptığınız firmayı “Tedarikçi” listesinden seçebilir veya
            “Yeni tedarikçi ekle” ile kaydedebilirsiniz. Seçim isteğe bağlıdır.
          </p>
        </div>
      </section>
      <section>
        <Boxes />
        <div>
          <h3>Aynı modelden birden fazla cihaz</h3>
          <p>
            Ortak ürün barkodunu her kutu için bir kez okutun. Kayıtlı bir ortak
            barkodu stok girişinde okutmak 1 adet ekler. Seri numaralarını
            ayrı ayrı okutun. Bir işlemde en fazla {batchLimit} adet ekleyebilirsiniz.
          </p>
        </div>
      </section>
      <section>
        <PackageMinus />
        <div>
          <h3>Çıkış ve iade</h3>
          <p>
            Stok çıkışında cihazı okutun ve onaylayın. Geri gelirse aynı kodu
            stok girişinde okutmanız yeterli. Yanlış model veya kategori bilgisini
            cihaz detayından düzeltebilirsiniz.
          </p>
        </div>
      </section>
      <section>
        <Smartphone />
        <div>
          <h3>Telefondan tarama</h3>
          <p>
            Kameraya izin verin veya bir barkod fotoğrafı seçin. İnternete bağlı
            cihazlar aynı hesapla açıldığında stok listesi otomatik güncellenir.
          </p>
        </div>
      </section>
      <div className="split">
        <button className="btn outline" onClick={demo}>
          <Play />
          Örneği dene
        </button>
        <button className="btn primary" onClick={phone}>
          <Smartphone />
          Telefonda aç
        </button>
      </div>
    </div>
  );
}
export function Phone() {
  const url = window.location.origin + "/";
  return (
    <div className="stack center">
      <p>
        Telefonunuzun kamerasıyla bu QR kodunu okutun. Aynı ChatGPT hesabıyla
        giriş yaptığınızda deponuz açılır.
      </p>
      <div className="qr">
        <QRCodeSVG value={url} size={205} level="M" marginSize={3} />
      </div>
      <a className="url" href={url}>
        {url}
      </a>
    </div>
  );
}
export function SearchBox({
  value,
  change,
  hint,
}: {
  value: string;
  change: (s: string) => void;
  hint: string;
}) {
  return (
    <label className="search">
      <Search />
      <input
        type="search"
        autoComplete="off"
        placeholder={hint}
        aria-label={hint}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
export function ModelForm({
  all,
  company,
  initialCode = "",
  initialBatch = false,
  initialGroup,
  edit,
  save,
  busy,
  launch,
  back,
}: {
  all: Catalog;
  company: Company;
  initialCode?: string;
  initialBatch?: boolean;
  initialGroup?: StockGroup;
  edit?: Movement;
  save: (c: Change) => void;
  busy: boolean;
  launch: (fn: (s: string) => void) => void;
  back: () => void;
}) {
  const original = edit ? all.products.get(modelKey(edit)) : undefined;
  const [productName, setProductName] = useState(original?.productName || "");
  const [photo, setPhoto] = useState("");
  const [scanning, setScanning] = useState(false);
  const [batchOpen, setBatchOpen] = useState(initialBatch);
  const [overwrite, setOverwrite] = useState(false);
  const [selected, setSelected] = useState(initialGroup?.key || ""),
    [brand, setBrand] = useState(edit?.brand || ""),
    [model, setModel] = useState(edit?.model || "");
  const [shelf, setShelf] = useState(
    edit?.shelf ??
      (initialGroup?.shelves.length === 1 ? initialGroup.shelves[0] : ""),
  );
  const [addingCategory, setAddingCategory] = useState(false);
  const categories = shelfCategories(all.units.values()).filter((item) => item.key);
  const selectedCategory = categories.find((item) => item.key === shelfKey(shelf));
  const categoryInput = useRef<HTMLInputElement>(null);
  const [supplier, setSupplier] = useState("");
  const [addingSupplier, setAddingSupplier] = useState(false);
  const supplierInput = useRef<HTMLInputElement>(null);
  const supplierKey = fold(supplier);
  const supplierName = all.suppliers.find(([key]) => key === supplierKey)?.[1];
  const [tag, setTag] = useState(""),
    [codes, setCodes] = useState<string[]>(initialCode ? [initialCode] : []),
    [warn, setWarn] = useState("");
  const [barcodeMode, setBarcodeMode] = useState<"auto" | "shared" | "serial">("auto");
  const [labelCode, setLabelCode] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (warn) problem.current?.scrollIntoView({ block: "nearest" });
  }, [warn]);
  const existing = all.products.get(selected),
    chosen = existing || { brand: tidy(brand), model: tidy(model) };
  const match = all.products.get(modelKey(chosen));
  const group = match || chosen;
  const generatedCodes = [...new Set(codes.filter(isGeneratedBarcode))];
  const activeLabel = generatedCodes.includes(labelCode) ? labelCode : generatedCodes.at(-1);
  const changingSaved = !!(
    match &&
    (!edit || match.key !== original?.key) &&
    !existing &&
    ((photo && match.photoId) ||
      (productName &&
        match.productName &&
        tidy(productName) !== match.productName))
  );
  function fillPhoto(result: {
    brand: string;
    productName: string;
    model: string;
  }) {
    setOverwrite(false);
    setWarn("");
    setBrand(result.brand || (edit?.brand ?? ""));
    setModel(result.model || (edit?.model ?? ""));
    setProductName(result.productName || (original?.productName ?? ""));
  }
  function sharesBarcode(code: string) {
    const saved = all.units.get(code);
    if (saved) return isSharedBarcode(saved);
    return barcodeMode === "auto" ? isRetailBarcode(code) : barcodeMode === "shared";
  }
  function check(c: string, arr: string[], target = group) {
    if (!validCode(c))
      return "Geçerli bir barkod girin (en fazla 180 karakter).";
    if (!sharesBarcode(c) && arr.includes(c))
      return "Bu seri numarası zaten listede. Adet değişmedi.";
    if (arr.length >= batchLimit)
      return "Bu girişte en fazla " + batchLimit + " cihaz kaydedebilirsiniz.";
    const unit = all.units.get(c);
    if (unit && !isSharedBarcode(unit) && stockQuantity(unit) > 0)
      return c + " zaten stokta (" + unit.brand + " " + unit.model + ").";
    if (unit && modelKey(unit) !== modelKey(target))
      return (
        c +
        " kodu " +
        unit.brand +
        " " +
        unit.model +
        " modeline ait. Bu modeli seçin."
      );
    return "";
  }
  function append(s: string) {
    const c = s.trim();
    const err = check(c, codes);
    setWarn(err);
    if (!err) {
      setCodes([...codes, c]);
      setTag("");
    } else if (c === tag.trim()) setTag("");
    field.current?.focus();
  }
  function startBatch() {
    const code = tag.trim();
    if (code) {
      const err = check(code, codes);
      if (err) { setWarn(err); return; }
      setCodes([...codes, code]);
      setTag("");
    }
    setWarn("");
    enableScanFeedback();
    setBatchOpen(true);
  }
  function readBatch(code: string) {
    const unit = all.units.get(code);
    const firstGroup = !codes.length && !group.brand && !group.model && unit
      ? all.products.get(modelKey(unit)) : undefined;
    const err = check(code, codes, firstGroup || group);
    if (err) return err;
    if (firstGroup) {
      setSelected(firstGroup.key);
      if (!shelf && !addingCategory) setShelf(unit?.shelf || "");
    }
    setCodes([...codes, code]);
    return "";
  }
  function generate() {
    let code = createBarcode();
    while (codes.includes(code) || all.units.has(code)) code = createBarcode();
    const error = check(code, codes);
    setWarn(error);
    if (!error) {
      setCodes([...codes, code]);
      setLabelCode(code);
    }
  }
  function submit() {
    if (busy || scanning) return;
    if (addingCategory && !tidy(shelf)) {
      setWarn("Yeni kategori adını girin veya listeden bir seçim yapın.");
      categoryInput.current?.focus();
      return;
    }
    if (addingSupplier && !supplierKey) {
      setWarn("Tedarikçi adını yazın veya menüden “Tedarikçi seçin” seçeneğine dönün.");
      supplierInput.current?.focus();
      return;
    }
    const pending = tag.trim() ? [...codes, tag.trim()] : codes;
    if (!edit) {
      if (!pending.length) {
        setWarn("En az bir barkod okutun veya Barkod oluştur düğmesini kullanın.");
        field.current?.focus();
        return;
      }
      for (let i = 0; i < pending.length; i++) {
        const err = check(pending[i], pending.slice(0, i));
        if (err) {
          setWarn(err);
          return;
        }
      }
    }
    if (!group.brand || !group.model) {
      setWarn("Marka ve modeli belirtin.");
      return;
    }
    setWarn("");
    save({
      kind: edit ? "edit" : "in",
      brand: group.brand,
      model: group.model,
      ...(!existing && photo && (!match?.photoId || !changingSaved || overwrite)
        ? { photo }
        : {}),
      ...(!existing &&
      ((tidy(productName) &&
        (!match?.productName || !changingSaved || overwrite)) ||
        (edit && original?.key === match?.key && original?.productName))
        ? { productName: tidy(productName) }
        : {}),
      shelf: selectedCategory?.label ?? tidy(shelf),
      ...(!edit && supplierKey ? { supplier: supplierName ?? tidy(supplier) } : {}),
      items: edit
        ? [{ code: edit.code, version: edit.version }]
        : Array.from(countBarcodes(pending), ([code, count]) => ({
            code,
            count,
            sharedBarcode: sharesBarcode(code),
            version: all.units.get(code)?.version || 0,
          })),
    });
  }
  return (
    <>
      {batchOpen && (
        <CameraPanel
          found={readBatch}
          close={() => setBatchOpen(false)}
          batch={{
            codes,
            product: group.brand && group.model ? group.brand + " · " + group.model : "",
            undo: () => setCodes((previous) => previous.slice(0, -1)),
            finish: () => {
              setBatchOpen(false);
              if (group.brand && group.model) submit();
              else setWarn("Barkodlar listeye eklendi. Marka ve modeli doldurup stoğa ekleyin.");
            },
          }}
        />
      )}
      <div className="stack" style={batchOpen ? { display: "none" } : undefined}>
      <div className="companyContext"><Building2 /> {companyName(company)} ürünleri</div>
      {warn && (
        <div ref={problem} role="alert" className="warning">
          {warn}
        </div>
      )}
      {!existing && (
        <PhotoInput
          list={all.list}
          prior={original?.photoId}
          photo={photo}
          fields={{ brand, model, productName }}
          fill={fillPhoto}
          change={setPhoto}
          lock={setScanning}
          busy={busy}
        />
      )}
      {all.list.length > 0 && (
        <label className="formlabel">
          Ürün modeli
          <select
            disabled={busy || scanning}
            value={selected}
            onChange={(e) => {
              const g = all.products.get(e.target.value);
              setSelected(e.target.value);
              setOverwrite(false);
              setWarn("");
              if (g) {
                setAddingCategory(false);
                setShelf(g.shelves.length === 1 ? g.shelves[0] : "");
              }
            }}
          >
            <option value="">
              {edit ? "Bilgileri düzenle" : "Yeni model tanımla"}
            </option>
            {all.list.map((g) => (
              <option key={g.key} value={g.key}>
                {g.brand} · {g.model}
                {g.productName ? " · " + g.productName : ""} ({g.count} adet)
              </option>
            ))}
          </select>
        </label>
      )}
      {existing && (existing.photoId || existing.productName) && (
        <div className="modelhero">
          <ProductTile id={existing.photoId} />
          <div>
            <strong>{existing.productName || existing.brand}</strong>
            <span>
              {existing.brand} · {existing.model}
            </span>
          </div>
        </div>
      )}
      {!existing && (
        <label className="formlabel">
          Ürün adı
          <input
            className="input"
            placeholder="Örn. IP güvenlik kamerası"
            maxLength={160}
            value={productName}
            onChange={(e) => setProductName(e.target.value)}
            disabled={scanning || busy}
          />
        </label>
      )}
      {!existing && (
        <div className="pair">
          <label className="formlabel">
            Marka
            <input
              className="input"
              data-initial={edit ? "yes" : undefined}
              disabled={scanning || busy}
              maxLength={80}
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Örn. Hikvision"
              list="brands"
            />
          </label>
          <datalist id="brands">
            {Array.from(new Set(all.list.map((g) => g.brand))).map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
          <label className="formlabel">
            Model
            <input
              className="input"
              disabled={scanning || busy}
              maxLength={120}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Örn. EWR-F303"
            />
          </label>
        </div>
      )}
      {match && (!edit || modelKey(edit) !== match.key) && (
        <div className="info">
          <Layers3 />
          Bu model stokta {match.count} adet. Kaydettiğinizde aynı satırda
          görünecek.
        </div>
      )}
      {changingSaved && (
        <label className="check">
          <input
            type="checkbox"
            checked={overwrite}
            onChange={(e) => setOverwrite(e.target.checked)}
          />
          Kayıtlı modelin ürün bilgilerini yeni taramayla güncelle
        </label>
      )}
      {edit && original && !existing && match?.key === original.key && (
        <p className="small">
          Ürün adı ve görseli bu modelin tüm cihazları için ortaktır.
        </p>
      )}
      {edit ? (
        <>
          <div className="codebox">
            <Barcode />
            <span>{edit.code}</span>
          </div>
          {isSharedBarcode(edit) && stockQuantity(edit) > 1 && (
            <p className="small">Bilgiler bu barkoddaki {stockQuantity(edit)} ürün için güncellenecek.</p>
          )}
        </>
      ) : (
        <>
          <label className="formlabel">
            Yeni barkod türü
            <select
              disabled={busy || scanning}
              value={barcodeMode}
              onChange={(event) => {
                const mode = event.currentTarget.value;
                setBarcodeMode(mode === "shared" || mode === "serial" ? mode : "auto");
                setWarn("");
              }}
            >
              <option value="auto">Otomatik</option>
              <option value="shared">Ortak ürün barkodu</option>
              <option value="serial">Cihaza özel seri numarası</option>
            </select>
          </label>
          <div className="stack smallgap serials">
            <div className="labelrow">
              Cihaz barkodları{" "}
              <span>
                {codes.length} / {batchLimit}
              </span>
            </div>
            {codes.length > 0 && (
              <div className="tokens">
                {Array.from(countBarcodes(codes), ([c, count]) => (
                  <span key={c}>
                    {c}
                    {count > 1 && " × " + count}
                    <button
                      type="button"
                      aria-label={c + " kodunu kaldır"}
                      onClick={() => {
                        const index = codes.lastIndexOf(c);
                        setCodes(codes.filter((_, i) => i !== index));
                        setWarn("");
                      }}
                    >
                      <X />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <Field
              refEl={field}
              value={tag}
              change={(s) => {
                setTag(s);
                setWarn("");
              }}
              submit={() => append(tag)}
              photo={() => launch(append)}
              initial={true}
            />
            <div className="split batchActions">
              <button type="button" className="btn outline"
                disabled={busy || scanning || codes.length >= batchLimit}
                onClick={startBatch}>
                <ScanLine /> Seri tara
              </button>
              <button
              type="button"
              className="btn outline generateBarcode"
              disabled={busy || scanning || codes.length >= batchLimit}
              onClick={generate}
            >
                <ScanBarcode /> Barkod oluştur
              </button>
            </div>
            {activeLabel && (
              <div className="generatedLabels">
                {generatedCodes.length > 1 ? (
                  <label className="formlabel">
                    Oluşturulan barkodlar
                    <select value={activeLabel} onChange={(e) => setLabelCode(e.currentTarget.value)}>
                      {generatedCodes.map((code) => <option key={code} value={code}>{code}</option>)}
                    </select>
                  </label>
                ) : <strong>Barkod etiketi</strong>}
                <BarcodeLabel key={activeLabel} code={activeLabel} />
              </div>
            )}
            <p className="small">
              Her ortak ürün barkodu okuması 1 adet ekler. Seri numaraları tekil kaydedilir.
            </p>
          </div>
        </>
      )}
      <label className="formlabel">
        <span>Kategori <em>(isteğe bağlı)</em></span>
        <select
          aria-label="Kategori"
          disabled={busy || scanning}
          value={addingCategory ? "new" : shelfKey(shelf)}
          onChange={(e) => {
            const key = e.target.value;
            setAddingCategory(key === "new");
            setShelf(categories.find((item) => item.key === key)?.label ?? "");
            setWarn("");
          }}
        >
          <option value="">Kategori seçin</option>
          {categories.map((item) => (
            <option key={item.key} value={item.key}>{item.label}</option>
          ))}
          {shelf && !addingCategory && !selectedCategory && (
            <option value={shelfKey(shelf)}>{shelf}</option>
          )}
          <option value="new">+ Yeni kategori ekle</option>
        </select>
      </label>
      {addingCategory && (
        <label className="formlabel">
          Yeni kategori adı
          <input
            ref={categoryInput}
            className="input"
            maxLength={60}
            value={shelf}
            disabled={busy || scanning}
            placeholder="Örn. Modem veya Kamera"
            onChange={(e) => setShelf(e.target.value)}
            autoFocus
          />
          <span className="small">
            {selectedCategory
              ? "Bu kategori zaten var. “" + selectedCategory.label + "” seçilecek."
              : "Yeni kategori ürünle birlikte kaydedilir."}
          </span>
        </label>
      )}
      {!edit && (
        <label className="formlabel">
          <span>Tedarikçi <em>(isteğe bağlı)</em></span>
          <select
            aria-label="Tedarikçi"
            disabled={busy || scanning}
            value={addingSupplier ? "new" : supplierKey}
            onChange={(event) => {
              const key = event.target.value;
              setAddingSupplier(key === "new");
              setSupplier(all.suppliers.find(([id]) => id === key)?.[1] ?? "");
              setWarn("");
            }}
          >
            <option value="">Tedarikçi seçin</option>
            {all.suppliers.map(([key, name]) => (
              <option key={key} value={key}>{name}</option>
            ))}
            <option value="new">+ Yeni tedarikçi ekle</option>
          </select>
        </label>
      )}
      {addingSupplier && (
        <label className="formlabel">
          Yeni tedarikçi adı
          <input
            ref={supplierInput}
            className="input"
            maxLength={120}
            value={supplier}
            disabled={busy || scanning}
            placeholder="Tedarikçi firma adı"
            onChange={(event) => {
              setSupplier(event.target.value);
              setWarn("");
            }}
            autoFocus
          />
          <span className="small">
            {supplierName
              ? "Bu tedarikçi zaten var. “" + supplierName + "” seçilecek."
              : "Yeni tedarikçi stok girişiyle birlikte kaydedilir."}
          </span>
        </label>
      )}
      <div className="actions">
        <button className="btn outline" disabled={busy} onClick={back}>
          Vazgeç
        </button>
        <button
          className="btn primary"
          disabled={busy || scanning}
          onClick={submit}
        >
          <Check />
          {busy ? "Kaydediliyor…" : edit ? "Kaydet" : "Stoğa ekle"}
        </button>
      </div>
      </div>
    </>
  );
}
export function ModelDetail({
  group,
  unit,
  add,
}: {
  group: StockGroup;
  unit: (m: Movement) => void;
  add: () => void;
}) {
  const [expanded, expand] = useState(false);
  const [search, setSearch] = useState(""),
    [showOut, setShowOut] = useState(group.count === 0);
  const outCount = group.devices.filter((m) => stockQuantity(m) === 0).length;
  const rows = group.devices.filter(
    (m) => matches(m, search) && (showOut || stockQuantity(m) > 0),
  );
  return (
    <div className="stack">
      <div className="modelhero">
        {group.photoId ? (
          <button
            aria-label={expanded ? "Görseli küçült" : "Görseli büyüt"}
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
            className="zoomPhoto"
          >
            <ProductTile id={group.photoId} />
          </button>
        ) : (
          <ProductTile />
        )}
        <div>
          <strong>{group.productName || group.brand}</strong>
          <span>
            {group.productName ? group.brand + " · " : ""}
            {group.model}
          </span>
        </div>
        <b>{group.count} adet</b>
      </div>
      {expanded && group.photoId && (
        <button
          aria-label="Büyük görseli kapat"
          className="zoomed"
          onClick={() => expand(false)}
        >
          <img
            alt={group.productName || group.brand + " " + group.model}
            src={photoUrl(group.photoId)}
          />
        </button>
      )}
      <SearchBox value={search} change={setSearch} hint="Barkod veya kategori ara" />
      {outCount > 0 && (
        <label className="check">
          <input
            type="checkbox"
            checked={showOut}
            onChange={(e) => setShowOut(e.target.checked)}
          />
          Stokta olmayan barkodları göster ({outCount})
        </label>
      )}
      <div className="devices">
        {rows.length === 0 && <p className="center">Barkod bulunamadı.</p>}
        {rows.map((m) => (
          <button key={m.id} onClick={() => unit(m)} className="device">
            <Barcode />
            <div>
              <strong className="code">{m.code}</strong>
              <small>
                {m.shelf ? "Kategori · " + m.shelf + " · " : ""}
                {fmt(m.time)}
              </small>
            </div>
            <span className={"status " + (stockQuantity(m) === 0 ? "out" : "in")}>
              {stockQuantity(m) === 0
                ? "Stokta yok"
                : isSharedBarcode(m)
                  ? stockQuantity(m) + " adet"
                  : "Stokta"}
            </span>
            <ChevronRight />
          </button>
        ))}
      </div>
      <button className="btn primary" onClick={add}>
        <Plus />
        Barkod ekle
      </button>
    </div>
  );
}
export function Unit({
  group,
  m,
  log,
  dup,
  view,
  edit,
  act,
  busy,
}: {
  m: Movement;
  group?: StockGroup;
  log: Movement[];
  dup: boolean;
  view: () => void;
  edit: () => void;
  act: (c: Change) => void;
  busy: boolean;
}) {
  const quantity = stockQuantity(m);
  const out = quantity === 0;
  const shared = isSharedBarcode(m);
  const entries = log.filter((row) => row.code === m.code).reverse();
  const lastReceipt = entries.find((row) => row.kind === "in");
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="stack">
      {dup && (
        <div className="warning" role="alert">
          {out
            ? shared
              ? "Bu barkodda çıkış yapılabilecek ürün kalmadı."
              : "Bu cihazın çıkışı zaten yapılmış."
            : "Bu barkod zaten stokta. Adet değişmedi."}
        </div>
      )}
      <div className="unitbar">
        <b className="code">
          <Barcode />
          {m.code}
        </b>
        <span className={"status " + (out ? "out" : "in")}>
          {out ? "Stokta yok" : shared ? quantity + " adet stokta" : "Stokta"}
        </span>
      </div>
      {isGeneratedBarcode(m.code) && (
        <details className="savedLabel">
          <summary>Barkod etiketi</summary>
          <BarcodeLabel key={m.code} code={m.code} />
        </details>
      )}
      <button className="modelhero" onClick={view}>
        <ProductTile id={group?.photoId} />
        <div>
          <strong>{group?.productName || m.brand}</strong>
          <span>
            {group?.productName ? m.brand + " · " : ""}
            {m.model}
          </span>
        </div>
        <ChevronRight />
      </button>
      <div className="unitbar">
        <span>
          <Tag />
          {m.shelf ? "Kategori · " + m.shelf : "Kategori belirtilmedi"}
        </span>
        {!out && (
          <button className="textbtn" onClick={edit}>
            <Pencil />
            Düzenle
          </button>
        )}
      </div>
      {lastReceipt?.supplier && (
        <div className="unitbar" style={{ overflowWrap: "anywhere" }}>
          <span><Building2 /> Son giriş tedarikçisi · {lastReceipt.supplier}</span>
        </div>
      )}
      <details>
        <summary>Hareket geçmişi ({entries.length})</summary>
        <div className="timeline">
          {entries.map((x) => (
            <div key={x.id}>
              <b>{labels[x.kind]}</b>
              <small>{fmt(x.time)}</small>
              <span>
                {x.brand} · {x.model}
                {x.shelf ? " · " + x.shelf : ""}
                {x.supplier ? " · Tedarikçi · " + x.supplier : ""}
                {isSharedBarcode(x) ? " · Stok " + stockQuantity(x) + " adet" : ""}
              </span>
            </div>
          ))}
        </div>
      </details>
      {!confirm ? (
        <button
          className={"btn " + (out ? "primary" : "danger")}
          onClick={() => setConfirm(true)}
        >
          {out ? (
            <>
              <Undo2 />
              Stoğa geri al
            </>
          ) : (
            <>
              <PackageMinus />
              {shared ? "1 adet çıkar" : "Çıkış yap"}
            </>
          )}
        </button>
      ) : (
        <Confirm m={m} act={act} busy={busy} back={() => setConfirm(false)} />
      )}
    </div>
  );
}
export function Confirm({
  m,
  act,
  busy,
  back,
}: {
  m: Movement;
  act: (c: Change) => void;
  busy: boolean;
  detail?: boolean;
  back: () => void;
}) {
  const out = stockQuantity(m) === 0;
  return (
    <div className="stack">
      <p>
        <strong>{m.code}</strong> kodlu {m.brand} {m.model}{" "}
        {isSharedBarcode(m)
          ? out
            ? "üründen 1 adet eklenecek."
            : "üründen 1 adet çıkarılacak."
          : out
            ? "stoğa geri alınacak."
            : "stoktan düşülecek."}
      </p>
      <div className="actions">
        <button className="btn outline" disabled={busy} onClick={back}>
          Vazgeç
        </button>
        <button
          className={"btn " + (out ? "primary" : "danger")}
          disabled={busy}
          onClick={() =>
            act({
              kind: out ? "in" : "out",
              brand: m.brand,
              model: m.model,
              shelf: m.shelf,
              items: [{ code: m.code, version: m.version }],
            })
          }
        >
          {busy ? "Kaydediliyor…" : out ? "Girişi onayla" : "Çıkışı onayla"}
        </button>
      </div>
    </div>
  );
}

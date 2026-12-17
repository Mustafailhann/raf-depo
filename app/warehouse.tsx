"use client";
import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import {
  Boxes,
  History,
  Smartphone,
  CircleHelp,
  Warehouse as Depot,
  ScanLine,
  ScanText,
  PackagePlus,
  PackageMinus,
  Search,
  Plus,
  Download,
  ChevronRight,
  Barcode,
  MapPin,
  CheckCircle2,
  X,
  RefreshCcw,
  AlertCircle,
  SlidersHorizontal,
} from "lucide-react";
import {
  currentStock,
  isSharedBarcode,
  stockQuantity,
  validCode,
  matches,
  type Movement,
  modelKey,
  fold,
} from "@/lib/stock";
import {
  Dialog,
  Example,
  Demo,
  Phone,
  Help,
  ModelForm,
  ModelDetail,
  Unit,
  Confirm,
  Field,
  SearchBox,
  fmt,
  labels,
  exportCsv,
  type Change,
} from "./ui";
import { ProductTile } from "./photo-ui";
import CameraPanel from "./camera";

const modes = [
  ["in", "Stok girişi", PackagePlus],
  ["out", "Stok çıkışı", PackageMinus],
  ["find", "Sorgula", Search],
] as const;
type Mode = (typeof modes)[number][0];
type Panel =
  | { type: "help" | "phone" | "demo" }
  | { type: "new"; code?: string; group?: string; edit?: Movement }
  | { type: "group"; key: string }
  | { type: "unit"; code: string; dup?: boolean }
  | { type: "confirm"; m: Movement }
  | { type: "missing"; code: string };
const perPage = 25;
const syncFail = "Depo güncellenemedi. İnternet bağlantınızı kontrol edin.";
export default function Warehouse() {
  const [log, setLog] = useState<Movement[]>([]),
    [view, setView] = useState<"stock" | "log">("stock"),
    [mode, setMode] = useState<Mode>("in");
  const all = useMemo(() => currentStock(log), [log]),
    isLog = view === "log";
  const [loading, setLoading] = useState(true),
    [syncError, setSyncError] = useState(""),
    [busy, setBusy] = useState(false);
  const [value, setValue] = useState(""),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [page, setPage] = useState(1);
  const [panel, setPanel] = useState<Panel | null>(null),
    [camera, setCamera] = useState<{ fn: (s: string) => void } | null>(null);
  const [problem, setProblem] = useState(""),
    [toast, setToast] = useState("");
  const scanner = useRef<HTMLInputElement>(null),
    events = useRef<Movement[]>([]),
    fetching = useRef<Promise<boolean> | null>(null);
  const saving = useRef(false),
    lastSync = useRef(0);
  const sync = useCallback(function load(): Promise<boolean> {
    if (fetching.current) return fetching.current;
    const task = (async () => {
      try {
        let after = events.current.at(-1)?.id || 0;
        const extra: Movement[] = [];
        for (;;) {
          const res = await fetch("/api/stock?after=" + after, {
            cache: "no-store",
            signal: AbortSignal.timeout(16000),
          });
          if (!res.ok) {
            if (res.status === 401) {
              setSyncError("Oturumunuzu yenilemek için sayfayı yeniden açın.");
              return false;
            }
            throw Error();
          }
          const { events: batch, more } = (await res.json()) as {
            events: Movement[];
            more: boolean;
          };
          extra.push(...batch);
          if (!more) break;
          after = extra[extra.length - 1].id;
        }
        if (extra.length) {
          events.current = events.current.concat(extra);
          setLog(events.current);
        }
        lastSync.current = Date.now();
        setSyncError("");
        return true;
      } catch {
        setSyncError(syncFail);
        return false;
      } finally {
        setLoading(false);
        fetching.current = null;
      }
    })();
    fetching.current = task;
    return task;
  }, []);
  useEffect(() => {
    void sync();
    function suspended() {
      if (!document.hidden) void sync();
    }
    const timer = setInterval(suspended, 8000);
    window.addEventListener("focus", suspended);
    window.addEventListener("online", suspended);
    document.addEventListener("visibilitychange", suspended);
    return () => {
      window.removeEventListener("focus", suspended);
      window.removeEventListener("online", suspended);
      document.removeEventListener("visibilitychange", suspended);
      clearInterval(timer);
    };
  }, [sync]);
  const focus = useCallback(() => {
    if (matchMedia("(pointer:fine)").matches)
      scanner.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!panel && !camera && !isLog) focus();
  }, [panel, camera, isLog, mode, focus]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (panel || camera || isLog) return;
      if (e.key === "F2") {
        e.preventDefault();
        scanner.current?.focus();
        scanner.current?.select();
      } else if (e.key === "Escape") {
        setValue("");
        setProblem("");
        setToast("");
      } else if (
        e.key.length === 1 &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        document.activeElement === document.body
      )
        scanner.current?.focus();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [panel, camera, isLog]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  function open(p: Panel | null) {
    setProblem("");
    setToast("");
    setPanel(p);
  }
  function close() {
    if (!saving.current) open(null);
  }
  function reset() {
    setPage(1);
    setSearch("");
    setFilter("all");
  }
  function navigate(v: "stock" | "log") {
    setView(v);
    setProblem("");
    reset();
    setMode("in");
    setValue("");
    void sync();
  }
  function launch(fn: (s: string) => void) {
    setCamera({ fn });
  }
  function openUnit(m: Movement) {
    open({ type: "unit", code: m.code });
  }
  function group(key: string) {
    open({ type: "group", key });
  }
  async function scan(raw: string) {
    const code = raw.trim();
    if (!validCode(code)) {
      setProblem("Bir barkod veya seri numarası girin.");
      scanner.current?.focus();
      return;
    }
    if (loading || busy || saving.current || panel) return;
    setValue("");
    setProblem("");
    if (syncError || (mode !== "in" && Date.now() - lastSync.current > 3000)) {
      setBusy(true);
      const ok = await sync();
      setBusy(false);
      if (!ok) {
        setValue(code);
        return;
      }
    }
    if (mode === "in" && Date.now() - lastSync.current > 3000) void sync();
    const m = currentStock(events.current).units.get(code);
    if (!m)
      return open(
        mode === "in" ? { type: "new", code } : { type: "missing", code },
      );
    if (mode === "find") return openUnit(m);
    if (mode === "in" && isSharedBarcode(m))
      return save({
        kind: "in",
        brand: m.brand,
        model: m.model,
        shelf: m.shelf,
        items: [{ code: m.code, version: m.version }],
      });
    if ((mode === "in") === (stockQuantity(m) > 0))
      return open({ type: "unit", code, dup: true });
    open({ type: "confirm", m });
  }
  async function save(c: Change) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setProblem("");
    try {
      const res = await fetch("/api/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Raf": "1" },
        body: JSON.stringify(c),
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setProblem(err.error || "Kayıt tamamlanamadı. Lütfen yeniden deneyin.");
        if (res.status === 409) void sync();
        return;
      }
      if (fetching.current) await fetching.current;
      const updated = await sync();
      open(null);
      reset();
      setValue("");
      setView("stock");
      const n =
        currentStock(events.current).products.get(modelKey(c))?.count || 0;
      setToast(
        updated
          ? c.brand +
              " " +
              c.model +
              " · " +
              (c.kind === "edit"
                ? "Kayıt güncellendi"
                : c.items.reduce((sum, item) => sum + (item.count ?? 1), 0) +
                  " adet " +
                  (c.kind === "in" ? "eklendi" : "çıkarıldı")) +
              " · Stok " +
              n +
              " adet"
          : "Kaydedildi. Stok listesini yenileyin.",
      );
    } catch {
      setProblem(
        "İşlem doğrulanamadı. Tekrar denemeden önce bağlantıyı ve stok listesini kontrol edin.",
      );
      void sync();
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const groups = useMemo(
    () =>
      all.list.filter(
        (g) =>
          (filter === "all" ||
            (filter === "yes" ? g.count > 0 : g.count === 0)) &&
          (!search ||
            fold(g.productName).includes(fold(search)) ||
            g.devices.some((m) => matches(m, search))),
      ),
    [all, filter, search],
  );
  const history = useMemo(
    () =>
      isLog
        ? log
            .filter(
              (m) =>
                (filter === "all" || m.kind === filter) && matches(m, search),
            )
            .reverse()
        : [],
    [log, isLog, filter, search],
  );
  const count = isLog ? history.length : groups.length,
    maxPage = Math.max(1, Math.ceil(count / perPage)),
    currentPage = Math.min(page, maxPage);
  const start = (currentPage - 1) * perPage;
  const model =
    panel?.type === "group" ? all.products.get(panel.key) : undefined;
  const device = panel?.type === "unit" ? all.units.get(panel.code) : undefined;
  const panelTitle =
    panel?.type === "new"
      ? panel.edit
        ? "Cihazı düzenle"
        : panel.group
          ? "Barkod ekle"
          : "Ürün ekle"
      : panel?.type === "group"
        ? "Model detayları"
        : panel?.type === "unit"
          ? device && isSharedBarcode(device) ? "Ürün barkodu detayları" : "Cihaz detayları"
          : panel?.type === "confirm"
            ? stockQuantity(panel.m) === 0
              ? "Stoğa geri al"
              : "Stok çıkışı"
            : panel?.type === "phone"
              ? "Telefonda aç"
              : panel?.type === "help"
                ? "Kullanım rehberi"
                : panel?.type === "demo"
                  ? "İki kamera örneği"
                  : "Barkod bulunamadı";
  return (
    <>
      <header className="top">
        <div className="container topin">
          <button
            className="brand"
            onClick={() => navigate("stock")}
            aria-label="Raf ana sayfa"
          >
            <img src="/favicon.svg" alt="" />
            Raf
          </button>
          <nav>
            <button
              aria-current={!isLog ? "page" : undefined}
              onClick={() => navigate("stock")}
            >
              <Boxes />
              Stoklar
            </button>
            <button
              aria-current={isLog ? "page" : undefined}
              onClick={() => navigate("log")}
            >
              <History />
              Hareketler
            </button>
          </nav>
          <div className="tools">
            <button
              className="phonebtn"
              onClick={() => open({ type: "phone" })}
              aria-label="Telefonda aç"
            >
              <Smartphone />
              <span>Telefonda aç</span>
            </button>
            <button
              className="icon"
              aria-label="Yardım"
              title="Yardım"
              onClick={() => open({ type: "help" })}
            >
              <CircleHelp />
            </button>
            <span className="depot">
              <Depot />
              Ana Depo
            </span>
          </div>
        </div>
      </header>
      <main className="container">
        {syncError && (
          <div className="warning sync">
            <AlertCircle />
            {syncError}
            <button className="textbtn" onClick={() => void sync()}>
              <RefreshCcw />
              Yenile
            </button>
          </div>
        )}
        {!isLog && (
          <div className="hero">
            <div className="heroart" aria-hidden="true" />
            <div className="capture">
              <div className="modes" role="group" aria-label="İşlem türü">
                {modes.map(([key, title, Icon]) => (
                  <button
                    key={key}
                    disabled={busy}
                    aria-pressed={mode === key}
                    onClick={() => {
                      setMode(key);
                      setProblem("");
                      focus();
                    }}
                  >
                    <Icon />
                    {title}
                  </button>
                ))}
              </div>
              <Field
                hero
                refEl={scanner}
                value={value}
                change={(s) => {
                  setProblem("");
                  setValue(s);
                }}
                submit={() => void scan(value)}
                photo={() => launch((s) => void scan(s))}
              />
              <div className="tip">
                {!panel && problem ? (
                  <>
                    <AlertCircle />
                    {problem}
                  </>
                ) : (
                  <>
                    {mode === "in" ? (
                      <button
                        className="photoEntry"
                        disabled={busy || loading || !!syncError}
                        onClick={() =>
                          open({ type: "new", code: value.trim() || undefined })
                        }
                      >
                        <ScanText />
                        Fotoğraftan ekle
                      </button>
                    ) : (
                      <>
                        <ScanLine />
                        {mode === "out"
                          ? "Çıkışını yapacağınız cihazın barkodunu okutun."
                          : "Barkodla cihazın modelini, rafını ve geçmişini görün."}
                      </>
                    )}
                    <span className="shortcut">
                      <kbd>F2</kbd> Barkod alanı
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
        <div className="titlebar">
          <div className="heading">
            <h1>{isLog ? "Stok hareketleri" : "Stok listesi"}</h1>
            {!loading && !syncError && (
              <span className="count">
                {isLog ? (
                  log.length + " işlem"
                ) : (
                  <>
                    {all.list.length} model
                    <i />
                    {all.total} adet
                  </>
                )}
              </span>
            )}
          </div>
          <div className="controls">
            {log.length > 0 && (
              <button
                className="btn outline"
                disabled={!count}
                onClick={() => exportCsv(isLog, history, groups)}
                aria-label="CSV indir"
              >
                <Download />
                <span>CSV indir</span>
              </button>
            )}
            {!isLog && (
              <button
                className="btn primary"
                disabled={loading || !!syncError || busy}
                onClick={() =>
                  open({
                    type: "new",
                    code: mode === "in" ? value.trim() || undefined : undefined,
                  })
                }
              >
                <Plus />
                Ürün ekle
              </button>
            )}
          </div>
        </div>
        {loading ? (
          <div className="empty">Stok yükleniyor…</div>
        ) : !log.length ? (
          syncError ? (
            <div className="empty">Depoya bağlanılamadı.</div>
          ) : isLog ? (
            <div className="empty">
              <History />
              <h3>Henüz hareket yok</h3>
              <p>
                Cihaz girişleri, çıkışları ve düzeltmeleri burada görünecek.
              </p>
              <button className="btn outline" onClick={() => navigate("stock")}>
                Stoklara dön
              </button>
            </div>
          ) : (
            <Example demo={() => open({ type: "demo" })} />
          )
        ) : (
          <div className="sheet">
            <div className="filters">
              <SearchBox
                value={search}
                change={(s) => {
                  setSearch(s);
                  setPage(1);
                }}
                hint={isLog ? "Hareket ara" : "Ürün veya barkod ara"}
              />
              <div className="filter">
                <SlidersHorizontal />
                <select
                  aria-label="Filtrele"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">
                    {isLog ? "Tüm işlemler" : "Tüm stoklar"}
                  </option>
                  {isLog ? (
                    <>
                      <option value="in">Stok girişi</option>
                      <option value="out">Stok çıkışı</option>
                      <option value="edit">Düzeltme</option>
                    </>
                  ) : (
                    <>
                      <option value="yes">Stokta var</option>
                      <option value="no">Tükendi</option>
                    </>
                  )}
                </select>
              </div>
            </div>
            {!count ? (
              <div className="empty">
                <Search />
                <h3>Sonuç bulunamadı</h3>
                <button className="btn outline" onClick={reset}>
                  Filtreleri temizle
                </button>
              </div>
            ) : isLog ? (
              <div className="movements">
                <div className="gridrow tablehead">
                  <span>Tarih ve saat</span>
                  <span>İşlem</span>
                  <span>Ürün ve model</span>
                  <span>Barkod</span>
                  <span>Raf</span>
                </div>
                {history.slice(start, start + perPage).map((m) => (
                  <button
                    key={m.id}
                    className="gridrow row"
                    onClick={() => openUnit(m)}
                  >
                    <span className="date">{fmt(m.time)}</span>
                    <span className={"status " + m.kind}>{labels[m.kind]}</span>
                    <div className="name">
                      <strong>{m.brand}</strong>
                      <span>{m.model}</span>
                    </div>
                    <span className="code">{m.code}</span>
                    <span className="shelf">{m.shelf || "—"}</span>
                    <ChevronRight />
                  </button>
                ))}
              </div>
            ) : (
              <div className="inventory">
                <div className="gridrow tablehead">
                  <span>Ürün ve model</span>
                  <span>Raf</span>
                  <span>Son işlem</span>
                  <span>Stok adedi</span>
                  <span>Barkodlar</span>
                </div>
                {groups.slice(start, start + perPage).map((g) => (
                  <button
                    className="gridrow row"
                    key={g.key}
                    onClick={() => group(g.key)}
                  >
                    <div className="name">
                      <ProductTile id={g.photoId} />
                      <div>
                        <strong>{g.productName || g.brand}</strong>
                        <span>
                          {g.productName ? g.brand + " · " : ""}
                          {g.model}
                        </span>
                      </div>
                    </div>
                    <span className="shelf">
                      {g.shelves.length > 0 && <MapPin />}
                      {g.shelves.join(", ") || "—"}
                    </span>
                    <span className="date">{fmt(g.devices[0].time)}</span>
                    <b className={g.count ? "stocknum" : "stocknum zero"}>
                      {g.count} adet
                    </b>
                    <span className="barcodes">
                      <Barcode />
                      {g.devices.length} barkod
                    </span>
                    <ChevronRight />
                  </button>
                ))}
              </div>
            )}
            {maxPage > 1 && (
              <div className="pages">
                <button
                  className="btn outline"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Önceki
                </button>
                {currentPage} / {maxPage}
                <button
                  className="btn outline"
                  disabled={currentPage >= maxPage}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Sonraki
                </button>
              </div>
            )}
          </div>
        )}
      </main>
      {panel && (
        <Dialog
          key={panel.type}
          title={panelTitle}
          close={close}
          wide={panel.type === "new"}
        >
          {problem && (
            <div className="warning formproblem" role="alert">
              {problem}
            </div>
          )}
          {panel.type === "new" && (
            <ModelForm
              initialCode={panel.code}
              initialGroup={
                panel.group ? all.products.get(panel.group) : undefined
              }
              edit={panel.edit}
              all={all}
              busy={busy}
              save={save}
              launch={launch}
              back={close}
            />
          )}
          {panel.type === "demo" && <Demo close={close} />}
          {panel.type === "help" && (
            <Help
              phone={() => open({ type: "phone" })}
              demo={() => open({ type: "demo" })}
            />
          )}
          {panel.type === "phone" && <Phone />}
          {panel.type === "missing" && (
            <div className="stack">
              <p>
                <b className="code">{panel.code}</b> kodlu bir kayıt yok. Bu
                cihazı stoğa ekleyebilirsiniz.
              </p>
              <button
                onClick={() => open({ type: "new", code: panel.code })}
                className="btn primary"
              >
                <Plus />
                Ürün ekle
              </button>
            </div>
          )}
          {panel.type === "group" &&
            (model ? (
              <ModelDetail
                group={model}
                unit={openUnit}
                add={() => open({ type: "new", group: model.key })}
              />
            ) : (
              <p>Model değişti. Lütfen listeyi kontrol edin.</p>
            ))}
          {panel.type === "unit" && device && (
            <Unit
              key={device.id}
              m={device}
              group={all.products.get(modelKey(device))}
              log={log}
              dup={!!panel.dup}
              view={() => group(modelKey(device))}
              edit={() => open({ type: "new", edit: device })}
              act={save}
              busy={busy}
            />
          )}
          {panel.type === "confirm" && (
            <Confirm m={panel.m} act={save} busy={busy} back={close} />
          )}
        </Dialog>
      )}
      {camera && (
        <Dialog title="Barkod tara" close={() => setCamera(null)}>
          <CameraPanel
            found={(s) => {
              setCamera(null);
              camera.fn(s);
            }}
            close={() => {
              setCamera(null);
              requestAnimationFrame(() => {
                const el = document.querySelector<HTMLInputElement>(
                  "dialog[open] .field input,body:not(:has(dialog[open])) .mainfield input",
                );
                el?.focus();
              });
            }}
          />
        </Dialog>
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 />
          {toast}
          <button
            className="icon"
            aria-label="Bildirimi kapat"
            onClick={() => setToast("")}
          >
            <X />
          </button>
        </div>
      )}
    </>
  );
}

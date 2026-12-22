import type { Image as ExcelImage, Row } from "write-excel-file/universal-single-thread";
import { photoUrl } from "./box-image";
import { companyName, type Company } from "./companies";
import { fmt, labels, isSharedBarcode, stockQuantity, type Movement, type StockGroup } from "./stock";

type Thumbnail = Omit<ExcelImage, "anchor">;
type ExcelValue = string | number | Thumbnail;
type ExcelSheet = {
  name: string;
  headers: string[];
  rows: ExcelValue[][];
  widths: number[];
};

async function thumbnail(id: string): Promise<Thumbnail> {
  const photo = new Image();
  photo.src = photoUrl(id);
  await photo.decode();
  // Keep a 2x thumbnail for sharp text without repeating full photos for each barcode.
  const scale = Math.min(96 / photo.naturalWidth, 76 / photo.naturalHeight, 1);
  const width = Math.max(1, Math.round(photo.naturalWidth * scale));
  const height = Math.max(1, Math.round(photo.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
  const content = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("JPEG")), "image/jpeg", 0.88),
  );
  return {
    content, contentType: "image/jpeg", width, height, dpi: 96,
    offsetX: Math.round((112 - width) / 2),
    offsetY: Math.round((88 - height) / 2),
  };
}

async function workbook(sheets: ExcelSheet[]) {
  const { default: writeExcelFile } = await import("write-excel-file/universal-single-thread");
  return writeExcelFile(sheets.map((sheet) => {
    const images: ExcelImage[] = [];
    const data: Row[] = [
      sheet.headers.map((value) => ({
        value,
        type: String,
        fontWeight: "bold",
        backgroundColor: "#205FF3",
        textColor: "#FFFFFF",
      })),
      ...sheet.rows.map((row, index): Row => {
        const height = row.some((value) => typeof value === "object") ? 66 : undefined;
        return row.map((value, column) => {
          if (typeof value === "object") {
            images.push({ ...value, anchor: { row: index + 2, column: column + 1 } });
            return null;
          }
          const style = { height, alignVertical: "center" as const };
          return typeof value === "number"
            ? { ...style, value, type: Number }
            : { ...style, value, type: String, format: "@" };
        });
      }),
    ];
    return {
      sheet: sheet.name,
      data,
      images: images.length ? images : undefined,
      columns: sheet.widths.map((width) => ({ width })),
      stickyRowsCount: 1,
      autoFilter: sheet.rows.length
        ? {
            from: { row: 1, column: 1 },
            to: { row: sheet.rows.length + 1, column: sheet.headers.length },
          }
        : false,
    };
  })).toBlob();
}

function summaryText(text: string) {
  return text.length <= 32767 ? text : "Tam liste Barkodlar sayfasında.";
}

export async function stockWorkbook(
  groups: StockGroup[],
  numbers: Map<string, number>,
  onMissing?: (count: number) => void,
) {
  const ids = [...new Set(groups.map((g) => g.photoId).filter(Boolean))];
  const photos = new Map<string, Thumbnail>();
  // Limit simultaneous decodes on phones. A missing photo must not lose the stock list.
  for (let i = 0; i < ids.length; i += 4) {
    const batch = ids.slice(i, i + 4);
    const results = await Promise.allSettled(batch.map(thumbnail));
    results.forEach((result, j) => {
      if (result.status === "fulfilled") photos.set(batch[j], result.value);
    });
  }
  if (photos.size < ids.length) onMissing?.(ids.length - photos.size);
  const active = groups.flatMap((group) =>
    group.devices.filter((m) => stockQuantity(m) > 0).map((m) => ({
      number: numbers.get(group.key)!,
      name: group.productName,
      photo: photos.get(group.photoId) ?? "",
      movement: m,
    })),
  );
  return workbook([
    {
      name: "Stok listesi",
      headers: ["No", "Ürün adı", "Görsel", "Marka", "Model", "Stok adedi", "Stoktaki barkodlar", "Kategoriler"],
      widths: [8, 36, 16, 20, 24, 14, 46, 24],
      rows: groups.map((group) => [
        numbers.get(group.key)!,
        group.productName,
        photos.get(group.photoId) ?? "",
        group.brand,
        group.model,
        group.count,
        summaryText(group.devices.filter((m) => stockQuantity(m) > 0)
          .map((m) => isSharedBarcode(m) ? m.code + " × " + stockQuantity(m) : m.code)
          .join(" | ")),
        summaryText(group.shelves.join(" | ")),
      ]),
    },
    {
      name: "Barkodlar",
      headers: ["Stok No", "Ürün adı", "Görsel", "Marka", "Model", "Barkod", "Adet", "Kategori"],
      widths: [12, 36, 16, 20, 24, 34, 12, 24],
      rows: active.map(({ number, name, photo, movement: m }) => [
        number, name, photo, m.brand, m.model, m.code, stockQuantity(m), m.shelf,
      ]),
    },
  ]);
}

export function movementsWorkbook(rows: Movement[], numbers: Map<number, number>) {
  return workbook([{
    name: "Hareketler",
    headers: ["No", "Tarih (İstanbul)", "İşlem", "Marka", "Model", "Barkod", "Kategori"],
    widths: [8, 22, 18, 20, 24, 34, 24],
    rows: rows.map((m) => [
      numbers.get(m.id)!, fmt(m.time), labels[m.kind], m.brand, m.model, m.code, m.shelf,
    ]),
  }]);
}

export function downloadWorkbook(file: Blob, title: string, company: Company) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = title + "-" + companyName(company).replace(/\s+/g, "-") +
    "-" + new Date().toISOString().slice(0, 10) + ".xlsx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

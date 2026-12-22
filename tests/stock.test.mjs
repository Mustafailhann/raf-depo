import { test } from "node:test";
import assert from "node:assert/strict";
import {
  countBarcodes,
  companyMovements,
  groupsForShelf,
  shelfCategories,
  currentStock,
  isRetailBarcode,
  isSharedBarcode,
  modelKey,
  rowNumbers,
  stockQuantity,
  validCode,
} from "../lib/stock.ts";
import { createBarcode, isGeneratedBarcode } from "../lib/barcodes.ts";
import { stockWorkbook } from "../lib/excel.ts";

function scan(id, code, overrides = {}) {
  return {
    id,
    code,
    version: 1,
    brand: "Hikvision",
    model: "DS-2CD2043G2-I",
    kind: "in",
    shelf: "A-03",
    time: id,
    ...overrides,
  };
}
test("İki barkod tek modelde iki cihaz sayılır", () => {
  const a = scan(1, "001"),
    b = scan(2, "002", {
      brand: " HİKVİSİON ",
      model: "ds-2cd2043g2-i",
      shelf: "B-04",
    });
  const stock = currentStock([a, b]);
  assert.equal(stock.list.length, 1);
  assert.equal(stock.products.get(modelKey(a)).count, 2);
  assert.equal(stock.units.get("001").code, "001");
  assert.deepEqual(stock.list[0].shelves, ["A-03", "B-04"]);
});
test("Aynı barkod stokta bir kez sayılır, çıkış ve iade son duruma yansır", () => {
  const a = scan(1, "KAM-001"),
    b = scan(2, "KAM-002");
  const log = [a, b, b];
  assert.equal(currentStock(log).total, 2);
  log.push(scan(3, a.code, { kind: "out", version: 2 }));
  assert.equal(currentStock(log).total, 1);
  log.push(scan(4, a.code, { version: 3 }));
  assert.equal(currentStock(log).total, 2);
});
test("Aynı marka farklı modeller ayrı tutulur, düzeltme toplamı değiştirmez", () => {
  const events = [scan(1, "A"), scan(2, "B", { model: "DS-2" })];
  assert.equal(currentStock(events).list.length, 2);
  events.push(scan(3, "B", { version: 2, kind: "edit" }));
  const result = currentStock(events);
  assert.equal(result.list.length, 1);
  assert.equal(result.total, 2);
});
test("Barkod metindir, farklı baştaki sıfırlar korunur", () => {
  assert.equal(currentStock([scan(1, "01"), scan(2, "1")]).total, 2);
  assert(!validCode(""));
  assert(!validCode("abc\n123"));
});
test("Kayıtlı ürün barkoduna ikinci ürün eklenir ve tek tek çıkış yapılır", () => {
  const code = "6935364085476";
  const legacy = scan(1, code);
  assert.equal(stockQuantity(legacy), 1);
  assert(isSharedBarcode(legacy));
  assert(!isRetailBarcode("6935364085475"));
  assert(!isSharedBarcode({ ...legacy, sharedBarcode: false }));
  const events = [legacy, scan(2, code, { version: 2, quantity: 2 })];
  const total = () => currentStock(events).list[0].count;
  assert.equal(total(), 2);
  assert.equal(currentStock(events).list[0].devices.length, 1);
  events.push(scan(3, code, { version: 3, kind: "out", quantity: 1 }));
  assert.equal(total(), 1);
  events.push(scan(4, code, { version: 4, kind: "out", quantity: 0 }));
  assert.equal(total(), 0);
  assert.deepEqual([...countBarcodes([code, "SN-01", code])], [[code, 2], ["SN-01", 1]]);
});

test("Eski stoklar Sekizde Sekiz'de, aynı ürün kodu iki firmada ayrı sayılır", () => {
  const events = [
    scan(1, "ORTAK", { quantity: 2 }),
    scan(2, "ORTAK", { company: "logos", quantity: 5 }),
    scan(3, "ORTAK", { company: "logos", kind: "out", version: 2, quantity: 4 }),
  ];
  assert.equal(currentStock(companyMovements(events, "sekizde-sekiz")).total, 2);
  assert.equal(currentStock(companyMovements(events, "logos")).total, 4);
});

test("Kategoriler yalnızca güncel cihazları ve kategoriye ait stok miktarını gösterir", () => {
  const events = [
    scan(1, "A", { shelf: "Modem", quantity: 3 }),
    scan(2, "B", { shelf: " modem ", quantity: 2 }),
    scan(3, "C", { shelf: "Kamera" }),
    scan(4, "C", { shelf: "Modem", kind: "edit", version: 2 }),
    scan(5, "D", { shelf: "Switch" }),
    scan(6, "E", { shelf: "" }),
  ];
  const stock = currentStock(events);
  const categories = shelfCategories(stock.units.values());
  assert.equal(categories.at(-1).label, "Kategori belirtilmedi");
  assert.deepEqual(categories.map(({ key, quantity }) => [key, quantity]),
    [["MODEM", 6], ["SWITCH", 1], ["", 1]]);
  const [modems] = groupsForShelf(stock.list, "MODEM");
  assert.equal(modems.count, 6);
  assert.deepEqual(modems.devices.map((m) => m.code).sort(), ["A", "B", "C"]);
  assert.equal(groupsForShelf(stock.list, "KAMERA").length, 0);
});

test("Tedarikçiler giriş geçmişinden tekilleştirilir ve firmalar arasında karışmaz", () => {
  const log = [
    scan(1, "001", { supplier: "İleri Elektrik" }),
    scan(2, "001", { supplier: "Örnek Ticaret", sharedBarcode: true, quantity: 2 }),
    scan(3, "001", { kind: "out", quantity: 1 }),
    scan(4, "002", { supplier: "  ileri   elektrik  " }),
    scan(5, "003", { supplier: null }),
    scan(6, "004", { supplier: "Bilişim", company: "logos" }),
  ];
  const stock = currentStock(companyMovements(log, "sekizde-sekiz"));
  assert.deepEqual(stock.suppliers.map(([, name]) => name), ["İleri Elektrik", "Örnek Ticaret"]);
  assert.equal(stock.total, 3);
  assert.deepEqual(currentStock(companyMovements(log, "logos")).suppliers, [["BILIŞIM", "Bilişim"]]);
  assert.equal(currentStock([scan(7, "005")]).suppliers.length, 0);
});
test("Oluşturulan barkodlar geçerli ve ayrı seri numaralarıdır", () => {
  const codes = Array.from({ length: 50 }, () => createBarcode());
  assert.equal(new Set(codes).size, codes.length);
  for (const code of codes) {
    assert(isGeneratedBarcode(code));
    assert(validCode(code));
    assert(!isRetailBarcode(code));
  }
});

test("Kategori filtresi ve arama stok satır numaralarını değiştirmez", () => {
  const stock = currentStock([
    scan(1, "A", { model: "A", shelf: "Modem" }),
    scan(2, "B", { model: "B", shelf: "Switch" }),
    scan(3, "C", { model: "C", shelf: "Modem" }),
  ]);
  const numbers = rowNumbers(stock.list, (g) => g.key);
  const modems = groupsForShelf(stock.list, "MODEM");
  assert.deepEqual(modems.map((g) => numbers.get(g.key)), [1, 3]);
  assert.equal(numbers.get(stock.list[1].key), 2);
});

test("Filtrelenmiş stok listesi geçerli XLSX paketi üretir", async () => {
  const stock = currentStock([
    scan(1, "001", { model: "A", shelf: "Modem" }),
    scan(2, "002", { model: "B", shelf: "Switch" }),
  ]);
  const file = await stockWorkbook(
    groupsForShelf(stock.list, "MODEM"),
    rowNumbers(stock.list, (g) => g.key),
  );
  assert.equal(file.type, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  const bytes = new Uint8Array(await file.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
});

test("Görsel yüklenemediğinde stok aktarımı sürer ve aynı fotoğraf bir kez bildirilir", async () => {
  const stock = currentStock([
    scan(1, "001", { model: "A", photoId: "unavailable" }),
    scan(2, "002", { model: "A", photoId: "unavailable" }),
    scan(3, "003", { model: "B", photoId: "" }),
  ]);
  const warnings = [];
  const file = await stockWorkbook(
    stock.list,
    rowNumbers(stock.list, (g) => g.key),
    (count) => warnings.push(count),
  );
  assert.deepEqual(warnings, [1]);
  assert.ok(file.size > 0);
});

import {
  sqliteTable,
  integer,
  text,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";

// Append-only. One unique next version per barcode, even with simultaneous scans.
export const movements = sqliteTable(
  "movements",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    owner: text("owner").notNull(),
    code: text("code").notNull(),
    version: integer("version").notNull(),
    kind: text("kind", { enum: ["in", "out", "edit"] }).notNull(),
    brand: text("brand").notNull(),
    model: text("model").notNull(),
    shelf: text("shelf").notNull(),
    // Optional metadata updates. The latest supplied value belongs to the whole model.
    productName: text("product_name"),
    photoId: text("photo_id"),
    // Null fields preserve the original single-unit movement format.
    quantity: integer("quantity"),
    sharedBarcode: integer("shared_barcode", { mode: "boolean" }),
    time: integer("time").notNull(),
  },
  (t) => [
    uniqueIndex("unit_version").on(t.owner, t.code, t.version),
    index("owner_log").on(t.owner, t.id),
  ],
);

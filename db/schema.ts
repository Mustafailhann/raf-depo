import {
  sqliteTable,
  integer,
  text,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";

// Append-only. One unique next version per physical unit, even with simultaneous scans.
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
    time: integer("time").notNull(),
  },
  (t) => [
    uniqueIndex("unit_version").on(t.owner, t.code, t.version),
    index("owner_log").on(t.owner, t.id),
  ],
);

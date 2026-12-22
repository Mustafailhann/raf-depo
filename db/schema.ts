import type { Company } from "@/lib/companies";

export type MovementRow = {
  id: number;
  owner: string;
  company: Company;
  code: string;
  version: number;
  kind: "in" | "out" | "edit";
  brand: string;
  model: string;
  shelf: string;
  supplier: string | null;
  product_name: string | null;
  photo_id: string | null;
  quantity: number | null;
  shared_barcode: boolean | null;
  time: number;
};

export type Movement = Omit<MovementRow, "owner" | "product_name" | "photo_id" | "shared_barcode"> & {
  productName: string | null;
  photoId: string | null;
  sharedBarcode: boolean | null;
};

export function readMovement(row: MovementRow): Movement {
  const { owner, product_name, photo_id, shared_barcode, ...movement } = row;
  return { ...movement, productName: product_name, photoId: photo_id, sharedBarcode: shared_barcode };
}

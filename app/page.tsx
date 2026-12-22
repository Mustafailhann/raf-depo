import { requireWarehouseSession } from "./auth";
import Warehouse from "./warehouse";
export const dynamic = "force-dynamic";
export default async function Page() {
  const session = await requireWarehouseSession();
  return <Warehouse publicAccess={session.publicAccess} />;
}

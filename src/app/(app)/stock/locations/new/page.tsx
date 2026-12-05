import { requirePermission } from "@/lib/session";
import { StockLocationForm } from "../location-form";

export default async function NewStockLocationPage() {
  await requirePermission("devices:write");

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Add stock location</h1>
      <div className="mt-4">
        <StockLocationForm />
      </div>
    </div>
  );
}

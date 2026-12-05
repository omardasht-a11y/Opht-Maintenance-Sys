import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { stockLocations } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { StockLocationForm } from "../../location-form";

export default async function EditStockLocationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;

  const [location] = await db
    .select()
    .from(stockLocations)
    .where(eq(stockLocations.id, id))
    .limit(1);
  if (!location) notFound();

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Edit stock location</h1>
      <p className="mt-1 text-sm text-gray-600">
        Changes are audit-logged. Locations are never deleted; deactivate one
        instead.
      </p>
      <div className="mt-4">
        <StockLocationForm
          location={{
            id: location.id,
            name: location.name,
            type: location.type,
            active: location.active,
          }}
        />
      </div>
    </div>
  );
}

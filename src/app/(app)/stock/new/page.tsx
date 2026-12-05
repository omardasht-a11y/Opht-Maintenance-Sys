import Link from "next/link";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { parts, stockLocations } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { MovementForm } from "../movement-form";

export default async function NewMovementPage() {
  await requirePermission("devices:write");

  const [partRows, locationRows] = await Promise.all([
    db
      .select({ id: parts.id, name: parts.name, partNumber: parts.partNumber })
      .from(parts)
      .orderBy(asc(parts.name)),
    db
      .select({
        id: stockLocations.id,
        name: stockLocations.name,
        type: stockLocations.type,
      })
      .from(stockLocations)
      .where(eq(stockLocations.active, true))
      .orderBy(asc(stockLocations.name)),
  ]);

  if (partRows.length === 0) redirect("/parts/new");
  if (locationRows.length === 0) redirect("/stock/locations/new");

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Record movement</h1>
      <p className="mt-1 text-sm text-gray-600">
        Receipts add stock, consumptions remove it, adjustments correct the
        level with a signed delta. The ledger row and the stock level update
        together. Need a new part first?{" "}
        <Link href="/parts/new" className="underline hover:text-gray-600">
          Add one to the catalog
        </Link>
        .
      </p>
      <div className="mt-4">
        <MovementForm parts={partRows} locations={locationRows} />
      </div>
    </div>
  );
}

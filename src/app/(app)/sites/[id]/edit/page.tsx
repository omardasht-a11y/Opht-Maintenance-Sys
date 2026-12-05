import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { SiteForm } from "../../site-form";

export default async function EditSitePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("sites:write");
  const { id } = await params;

  const [site] = await db.select().from(sites).where(eq(sites.id, id)).limit(1);
  if (!site) notFound();

  const clientOptions = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .orderBy(clients.name);

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Edit site: {site.name}</h1>
      <div className="mt-4">
        <SiteForm site={site} clientOptions={clientOptions} />
      </div>
    </div>
  );
}

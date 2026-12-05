import { redirect } from "next/navigation";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { SiteForm } from "../site-form";

export default async function NewSitePage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string }>;
}) {
  await requirePermission("sites:write");
  const { client: lockedClientId } = await searchParams;

  const clientOptions = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .orderBy(clients.name);

  if (clientOptions.length === 0) {
    redirect("/clients/new");
  }

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">New site</h1>
      <div className="mt-4">
        <SiteForm clientOptions={clientOptions} lockedClientId={lockedClientId} />
      </div>
    </div>
  );
}

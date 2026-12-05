import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { ClientForm } from "../../client-form";

export default async function EditClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("clients:write");
  const { id } = await params;

  const [client] = await db
    .select()
    .from(clients)
    .where(eq(clients.id, id))
    .limit(1);

  if (!client) notFound();

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">
        Edit client: {client.name}
      </h1>
      <div className="mt-4">
        <ClientForm client={client} />
      </div>
    </div>
  );
}

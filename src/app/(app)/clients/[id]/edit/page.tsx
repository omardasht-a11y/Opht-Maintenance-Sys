import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { ClientForm } from "../../client-form";

export default async function EditClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("clients:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[client], { t }] = await Promise.all([
    db.select().from(clients).where(eq(clients.id, id)).limit(1),
    getI18n(),
  ]);

  if (!client) notFound();

  return (
    <FormPageShell
      backHref="/clients"
      backLabel={t("nav.clients")}
      title={`${t("page.clients.edit")}: ${client.name}`}
    >
      <ClientForm client={client} />
    </FormPageShell>
  );
}

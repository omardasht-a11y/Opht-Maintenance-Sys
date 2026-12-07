import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { SiteForm } from "../../site-form";

export default async function EditSitePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("sites:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[site], clientOptions, { t }] = await Promise.all([
    db.select().from(sites).where(eq(sites.id, id)).limit(1),
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .orderBy(clients.name),
    getI18n(),
  ]);
  if (!site) notFound();

  return (
    <FormPageShell
      backHref="/sites"
      backLabel={t("nav.sites")}
      title={`${t("page.sites.edit")}: ${site.name}`}
    >
      <SiteForm site={site} clientOptions={clientOptions} />
    </FormPageShell>
  );
}

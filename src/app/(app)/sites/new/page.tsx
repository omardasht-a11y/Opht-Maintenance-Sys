import { redirect } from "next/navigation";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { SiteForm } from "../site-form";

export default async function NewSitePage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string }>;
}) {
  await requirePermission("sites:write");
  const [{ client: lockedClientId }, clientOptions, { t }] = await Promise.all([
    searchParams,
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .orderBy(clients.name),
    getI18n(),
  ]);

  if (clientOptions.length === 0) {
    redirect("/clients/new");
  }

  return (
    <FormPageShell
      backHref="/sites"
      backLabel={t("nav.sites")}
      title={t("page.sites.new")}
    >
      <SiteForm clientOptions={clientOptions} lockedClientId={lockedClientId} />
    </FormPageShell>
  );
}

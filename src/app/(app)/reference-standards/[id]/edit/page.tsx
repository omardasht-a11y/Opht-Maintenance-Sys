import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { referenceStandards } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { ReferenceStandardForm } from "../../standard-form";

export default async function EditReferenceStandardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[standard], { t }] = await Promise.all([
    db
      .select()
      .from(referenceStandards)
      .where(eq(referenceStandards.id, id))
      .limit(1),
    getI18n(),
  ]);

  if (!standard) notFound();

  return (
    <FormPageShell
      backHref="/reference-standards"
      backLabel={t("nav.referenceStandards")}
      title={`${t("page.referenceStandards.edit")}: ${standard.name}`}
    >
      <ReferenceStandardForm
        standard={{
          id: standard.id,
          name: standard.name,
          serialNumber: standard.serialNumber,
          certificateNumber: standard.certificateNumber,
          certificateExpiry: standard.certificateExpiry,
          notes: standard.notes,
        }}
      />
    </FormPageShell>
  );
}

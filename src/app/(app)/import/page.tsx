import { Upload } from "lucide-react";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ImportForm } from "./import-form";

export default async function ImportPage() {
  await requirePermission("clients:write");
  const { t } = await getI18n();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <PageHeader
        title={t("page.import.title")}
        subtitle={t("page.import.subtitle")}
        badge={
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-[#0F766E] ring-1 ring-inset ring-teal-200">
            <Upload className="h-3 w-3" />
            CSV
          </span>
        }
      />

      <Card className="p-6 sm:p-8 [&>form]:max-w-none">
        <ImportForm />
      </Card>
    </div>
  );
}

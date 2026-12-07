import { Settings } from "lucide-react";
import { requirePermission } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { SettingsForm } from "./settings-form";

export default async function SettingsPage() {
  await requirePermission("users:manage");
  const [settings, { t }] = await Promise.all([getSettings(), getI18n()]);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <PageHeader
        title={t("page.settings.title")}
        subtitle={t("page.settings.subtitle")}
        badge={
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            <Settings className="h-3 w-3" />
            VAT {settings.taxRatePercent}%
          </span>
        }
      />

      <Card className="p-6 sm:p-8 [&>form]:max-w-none">
        <SettingsForm settings={settings} />
      </Card>
    </div>
  );
}

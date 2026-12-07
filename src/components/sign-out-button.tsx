"use client";

import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";
import { clearOfflineData } from "@/lib/offline/db";
import { useLocale } from "@/lib/i18n/client";

export default function SignOutButton() {
  const { t } = useLocale();

  async function handleSignOut() {
    try {
      await clearOfflineData();
      if (typeof caches !== "undefined") {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch {
      // Best-effort cleanup; always proceed with sign-out.
    }
    await signOut({ callbackUrl: "/login" });
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      title={t("shell.signOut")}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
    >
      <LogOut className="h-3.5 w-3.5 rtl:rotate-180" />
      <span className="hidden sm:inline">{t("shell.signOut")}</span>
    </button>
  );
}

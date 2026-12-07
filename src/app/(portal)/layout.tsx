import { asc } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { AppShell, type ShellNavGroup } from "@/components/app-shell";
import { PortalPreviewBar } from "@/components/portal-preview-bar";
import { getI18n } from "@/lib/i18n/server";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, { locale, t }] = await Promise.all([requirePortalUser(), getI18n()]);

  const previewClients = user.isStaffPreview
    ? await db
        .select({ id: clients.id, name: clients.name })
        .from(clients)
        .orderBy(asc(clients.name))
    : [];

  const groups: ShellNavGroup[] = [
    {
      label: t("nav.portal.overview"),
      icon: "dashboard",
      links: [
        { href: "/portal", label: t("nav.portal.overview"), icon: "dashboard" },
      ],
    },
    {
      label: t("nav.portal.devices"),
      icon: "devices",
      links: [
        {
          href: "/portal/devices",
          label: t("nav.portal.devices"),
          icon: "devices",
        },
      ],
    },
    {
      label: t("nav.portal.workOrders"),
      icon: "work_orders",
      links: [
        {
          href: "/portal/work-orders",
          label: t("nav.portal.workOrders"),
          icon: "work_orders",
        },
      ],
    },
    {
      label: t("nav.portal.tickets"),
      icon: "tickets",
      links: [
        {
          href: "/portal/tickets",
          label: t("nav.portal.tickets"),
          icon: "tickets",
        },
      ],
    },
    {
      label: locale === "ar" ? "عروض الأسعار" : "Repair quotes",
      icon: "contracts",
      links: [
        {
          href: "/portal/quotes",
          label: locale === "ar" ? "عروض الأسعار" : "Repair quotes",
          icon: "contracts",
        },
      ],
    },
    {
      label: t("nav.portal.invoices"),
      icon: "invoices",
      links: [
        {
          href: "/portal/invoices",
          label: t("nav.portal.invoices"),
          icon: "invoices",
        },
      ],
    },
  ];

  return (
    <AppShell
      groups={groups}
      user={{ name: user.name, email: user.email }}
      roleLabel={t("brand.portalRole")}
      brandSubtitle={t("brand.portalSubtitle")}
      homeHref="/portal"
      theme="light"
      quickAction={{
        href: "/portal/tickets/new",
        label: t("shell.reportIssue"),
      }}
    >
      {user.isStaffPreview && (
        <PortalPreviewBar
          clients={previewClients}
          activeClientId={user.clientId}
        />
      )}
      {children}
    </AppShell>
  );
}

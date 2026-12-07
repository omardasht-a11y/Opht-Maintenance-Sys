import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { can, ROLE_LABELS } from "@/lib/rbac";
import { AppShell, type ShellNavGroup } from "@/components/app-shell";
import { getI18n } from "@/lib/i18n/server";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  // Client portal users live in their own app under /portal.
  if (user.role === "client") redirect("/portal");

  const { locale, t } = await getI18n();

  const groups: ShellNavGroup[] = [
    {
      label: t("nav.group.dashboard"),
      icon: "dashboard",
      links: [{ href: "/", label: t("nav.dashboard"), icon: "dashboard" }],
    },
    {
      label: t("nav.group.operations"),
      icon: "work_orders",
      links: [
        { href: "/calendar", label: t("nav.calendar"), icon: "pm" },
        { href: "/work-orders", label: t("nav.workOrders"), icon: "work_orders" },
        { href: "/tickets", label: t("nav.tickets"), icon: "tickets" },
        { href: "/reports", label: t("nav.reports"), icon: "pm_templates" },
      ],
    },
    {
      label: t("nav.group.registry"),
      icon: "devices",
      links: [
        { href: "/clients", label: t("nav.clients"), icon: "clients" },
        { href: "/sites", label: t("nav.sites"), icon: "sites" },
        { href: "/device-models", label: t("nav.deviceModels"), icon: "models" },
        { href: "/devices", label: t("nav.devices"), icon: "devices" },
        { href: "/import", label: t("nav.import"), icon: "import" },
      ],
    },
    {
      label: t("nav.group.maintenance"),
      icon: "calibrations",
      links: [
        { href: "/pm", label: t("nav.pm"), icon: "pm" },
        { href: "/pm-plans", label: t("nav.pmPlans"), icon: "pm_plans" },
        { href: "/pm-templates", label: t("nav.pmTemplates"), icon: "pm_templates" },
        { href: "/calibrations", label: t("nav.calibrations"), icon: "calibrations" },
        {
          href: "/reference-standards",
          label: t("nav.referenceStandards"),
          icon: "standards",
        },
      ],
    },
    {
      label: t("nav.group.spareParts"),
      icon: "parts",
      links: [
        { href: "/parts", label: t("nav.parts"), icon: "parts" },
        { href: "/stock", label: t("nav.stock"), icon: "stock" },
        { href: "/stock/locations", label: t("nav.locations"), icon: "locations" },
      ],
    },
  ];

  if (can(user.role, "billing:read")) {
    groups.push({
      label: t("nav.group.billing"),
      icon: "invoices",
      links: [
        { href: "/contracts", label: t("nav.contracts"), icon: "contracts" },
        {
          href: "/quotes",
          label: locale === "ar" ? "عروض الأسعار" : "Repair quotes",
          icon: "contracts",
        },
        { href: "/invoices", label: t("nav.invoices"), icon: "invoices" },
        { href: "/labor-rates", label: t("nav.laborRates"), icon: "labor_rates" },
      ],
    });
  }

  const adminLinks = [
    ...(can(user.role, "users:manage")
      ? [
          { href: "/users", label: t("nav.staffUsers"), icon: "staff_users" as const },
          {
            href: "/portal-users",
            label: t("nav.portalUsers"),
            icon: "portal_users" as const,
          },
          {
            href: "/portal",
            label: t("brand.portalRole"),
            icon: "dashboard" as const,
          },
          { href: "/settings", label: t("nav.settings"), icon: "settings" as const },
        ]
      : []),
    ...(can(user.role, "audit:read")
      ? [{ href: "/audit-log", label: t("nav.auditLog"), icon: "audit" as const }]
      : []),
  ];
  if (adminLinks.length > 0) {
    groups.push({
      label: t("nav.group.admin"),
      icon: "settings",
      links: adminLinks,
    });
  }

  return (
    <AppShell
      groups={groups}
      user={{ name: user.name, email: user.email }}
      roleLabel={t(`role.${user.role}`, ROLE_LABELS[user.role])}
      brandSubtitle={t("brand.staffSubtitle")}
      homeHref="/"
      theme="navy"
      showSync
      quickAction={
        can(user.role, "devices:write")
          ? { href: "/work-orders/new", label: t("shell.newWorkOrder") }
          : undefined
      }
    >
      {children}
    </AppShell>
  );
}

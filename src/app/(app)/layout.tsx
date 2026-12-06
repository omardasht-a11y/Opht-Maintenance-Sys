import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { can, ROLE_LABELS } from "@/lib/rbac";
import { AppShell, type ShellNavGroup } from "@/components/app-shell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  // Client portal users live in their own app under /portal.
  if (user.role === "client") redirect("/portal");

  const groups: ShellNavGroup[] = [
    {
      label: "Dashboard",
      icon: "dashboard",
      links: [{ href: "/", label: "Dashboard", icon: "dashboard" }],
    },
    {
      label: "Operations",
      icon: "work_orders",
      links: [
        { href: "/work-orders", label: "Work orders", icon: "work_orders" },
        { href: "/tickets", label: "Client tickets", icon: "tickets" },
      ],
    },
    {
      label: "Registry",
      icon: "devices",
      links: [
        { href: "/clients", label: "Clients", icon: "clients" },
        { href: "/sites", label: "Sites", icon: "sites" },
        { href: "/device-models", label: "Device models", icon: "models" },
        { href: "/devices", label: "Devices", icon: "devices" },
        { href: "/import", label: "CSV import", icon: "import" },
      ],
    },
    {
      label: "Maintenance",
      icon: "calibrations",
      links: [
        { href: "/pm", label: "PM schedule", icon: "pm" },
        { href: "/pm-plans", label: "PM plans", icon: "pm_plans" },
        { href: "/pm-templates", label: "PM templates", icon: "pm_templates" },
        { href: "/calibrations", label: "Calibrations", icon: "calibrations" },
        {
          href: "/reference-standards",
          label: "Reference standards",
          icon: "standards",
        },
      ],
    },
    {
      label: "Spare Parts",
      icon: "parts",
      links: [
        { href: "/parts", label: "Parts catalog", icon: "parts" },
        { href: "/stock", label: "Stock & movements", icon: "stock" },
        { href: "/stock/locations", label: "Locations", icon: "locations" },
      ],
    },
  ];

  if (can(user.role, "billing:read")) {
    groups.push({
      label: "Billing",
      icon: "invoices",
      links: [
        { href: "/contracts", label: "Contracts", icon: "contracts" },
        { href: "/invoices", label: "Invoices", icon: "invoices" },
        { href: "/labor-rates", label: "Labor rates", icon: "labor_rates" },
      ],
    });
  }

  const adminLinks = [
    ...(can(user.role, "users:manage")
      ? [
          { href: "/users", label: "Staff users", icon: "staff_users" as const },
          {
            href: "/portal-users",
            label: "Portal users",
            icon: "portal_users" as const,
          },
          { href: "/settings", label: "Settings", icon: "settings" as const },
        ]
      : []),
    ...(can(user.role, "audit:read")
      ? [{ href: "/audit-log", label: "Audit log", icon: "audit" as const }]
      : []),
  ];
  if (adminLinks.length > 0) {
    groups.push({ label: "Admin", icon: "settings", links: adminLinks });
  }

  return (
    <AppShell
      groups={groups}
      user={{ name: user.name, email: user.email }}
      roleLabel={ROLE_LABELS[user.role]}
      brandSubtitle="Ophthalmic Clinical Engineering"
      homeHref="/"
      theme="navy"
      showSync
      quickAction={
        can(user.role, "devices:write")
          ? { href: "/work-orders/new", label: "New work order" }
          : undefined
      }
    >
      {children}
    </AppShell>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { can, ROLE_LABELS } from "@/lib/rbac";
import SignOutButton from "@/components/sign-out-button";
import { SyncIndicator } from "@/components/sync-indicator";
import { AppNav, type NavItem } from "@/components/app-nav";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  // Client portal users live in their own app under /portal.
  if (user.role === "client") redirect("/portal");

  const items: NavItem[] = [
    { href: "/", label: "Dashboard" },
    { href: "/work-orders", label: "Work orders" },
    { href: "/tickets", label: "Tickets" },
    {
      label: "Registry",
      links: [
        { href: "/clients", label: "Clients" },
        { href: "/sites", label: "Sites" },
        { href: "/device-models", label: "Device models" },
        { href: "/devices", label: "Devices" },
        { href: "/import", label: "CSV import" },
      ],
    },
    {
      label: "Maintenance",
      links: [
        { href: "/pm", label: "PM schedule" },
        { href: "/pm-plans", label: "PM plans" },
        { href: "/pm-templates", label: "PM templates" },
        { href: "/calibrations", label: "Calibrations" },
        { href: "/reference-standards", label: "Reference standards" },
      ],
    },
    {
      label: "Inventory",
      links: [
        { href: "/parts", label: "Parts" },
        { href: "/stock", label: "Stock" },
        { href: "/stock/locations", label: "Stock locations" },
      ],
    },
  ];

  if (can(user.role, "billing:read")) {
    items.push({
      label: "Billing",
      links: [
        { href: "/contracts", label: "Contracts" },
        { href: "/invoices", label: "Invoices" },
        { href: "/labor-rates", label: "Labor rates" },
      ],
    });
  }

  const adminLinks = [
    ...(can(user.role, "users:manage")
      ? [
          { href: "/users", label: "Staff users" },
          { href: "/portal-users", label: "Portal users" },
          { href: "/settings", label: "Settings" },
        ]
      : []),
    ...(can(user.role, "audit:read")
      ? [{ href: "/audit-log", label: "Audit log" }]
      : []),
  ];
  if (adminLinks.length > 0) {
    items.push({ label: "Admin", links: adminLinks });
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-4">
            <Link href="/" className="text-sm font-semibold text-gray-900">
              Opht Maintenance Pro
            </Link>
            <AppNav items={items} />
          </div>
          <div className="flex items-center gap-3 text-sm">
            <SyncIndicator />
            <span className="hidden text-gray-600 sm:inline">
              {user.name}
              <span className="ml-2 rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                {ROLE_LABELS[user.role]}
              </span>
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}

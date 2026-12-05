import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { can, ROLE_LABELS } from "@/lib/rbac";
import SignOutButton from "@/components/sign-out-button";
import { SyncIndicator } from "@/components/sync-indicator";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  // Client portal users live in their own app under /portal.
  if (user.role === "client") redirect("/portal");

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <span className="text-sm font-semibold text-gray-900">
            Opht Maintenance Pro
          </span>
          <nav className="hidden items-center gap-4 text-sm md:flex">
            <Link href="/clients" className="text-gray-600 hover:text-gray-900">
              Clients
            </Link>
            <Link href="/sites" className="text-gray-600 hover:text-gray-900">
              Sites
            </Link>
            <Link href="/device-models" className="text-gray-600 hover:text-gray-900">
              Models
            </Link>
            <Link href="/devices" className="text-gray-600 hover:text-gray-900">
              Devices
            </Link>
            <Link href="/work-orders" className="text-gray-600 hover:text-gray-900">
              Work orders
            </Link>
            <Link href="/tickets" className="text-gray-600 hover:text-gray-900">
              Tickets
            </Link>
            <Link href="/pm" className="text-gray-600 hover:text-gray-900">
              PM schedule
            </Link>
            <Link href="/pm-plans" className="text-gray-600 hover:text-gray-900">
              PM plans
            </Link>
            <Link href="/pm-templates" className="text-gray-600 hover:text-gray-900">
              PM templates
            </Link>
            <Link href="/calibrations" className="text-gray-600 hover:text-gray-900">
              Calibrations
            </Link>
            <Link href="/reference-standards" className="text-gray-600 hover:text-gray-900">
              Standards
            </Link>
            <Link href="/parts" className="text-gray-600 hover:text-gray-900">
              Parts
            </Link>
            <Link href="/stock" className="text-gray-600 hover:text-gray-900">
              Inventory
            </Link>
            {can(user.role, "billing:read") && (
              <>
                <Link href="/contracts" className="text-gray-600 hover:text-gray-900">
                  Contracts
                </Link>
                <Link href="/invoices" className="text-gray-600 hover:text-gray-900">
                  Invoices
                </Link>
                <Link href="/labor-rates" className="text-gray-600 hover:text-gray-900">
                  Labor rates
                </Link>
              </>
            )}
            <Link href="/import" className="text-gray-600 hover:text-gray-900">
              Import
            </Link>
            {can(user.role, "users:manage") && (
              <>
                <Link href="/users" className="text-gray-600 hover:text-gray-900">
                  Staff users
                </Link>
                <Link href="/portal-users" className="text-gray-600 hover:text-gray-900">
                  Portal users
                </Link>
                <Link href="/settings" className="text-gray-600 hover:text-gray-900">
                  Settings
                </Link>
              </>
            )}
            {can(user.role, "audit:read") && (
              <Link href="/audit-log" className="text-gray-600 hover:text-gray-900">
                Audit log
              </Link>
            )}
          </nav>
          <div className="flex items-center gap-4 text-sm">
            <SyncIndicator />
            <span className="text-gray-600">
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

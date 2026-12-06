import Link from "next/link";
import { requirePortalUser } from "@/lib/session";
import SignOutButton from "@/components/sign-out-button";
import { AppNav, type NavItem } from "@/components/app-nav";

const ITEMS: NavItem[] = [
  { href: "/portal", label: "Overview" },
  { href: "/portal/devices", label: "Devices" },
  { href: "/portal/work-orders", label: "Work orders" },
  { href: "/portal/tickets", label: "Tickets" },
  { href: "/portal/invoices", label: "Invoices" },
];

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePortalUser();

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-4">
            <Link href="/portal" className="text-sm font-semibold text-gray-900">
              Opht Maintenance Pro{" "}
              <span className="hidden text-gray-400 sm:inline">· Client portal</span>
            </Link>
            <AppNav items={ITEMS} />
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-gray-600 sm:inline">{user.name}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}

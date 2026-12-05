import Link from "next/link";
import { requirePortalUser } from "@/lib/session";
import SignOutButton from "@/components/sign-out-button";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePortalUser();

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <span className="text-sm font-semibold text-gray-900">
            Opht Maintenance Pro <span className="text-gray-400">· Client portal</span>
          </span>
          <nav className="hidden items-center gap-4 text-sm md:flex">
            <Link href="/portal" className="text-gray-600 hover:text-gray-900">
              Overview
            </Link>
            <Link href="/portal/devices" className="text-gray-600 hover:text-gray-900">
              Devices
            </Link>
            <Link href="/portal/work-orders" className="text-gray-600 hover:text-gray-900">
              Work orders
            </Link>
            <Link href="/portal/tickets" className="text-gray-600 hover:text-gray-900">
              Tickets
            </Link>
            <Link href="/portal/invoices" className="text-gray-600 hover:text-gray-900">
              Invoices
            </Link>
          </nav>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-gray-600">{user.name}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}

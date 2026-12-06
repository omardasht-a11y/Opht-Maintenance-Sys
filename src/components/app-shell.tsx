"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Wrench,
  LifeBuoy,
  Building2,
  MapPin,
  Cpu,
  Microscope,
  Upload,
  CalendarClock,
  ClipboardList,
  FileCheck2,
  Gauge,
  Award,
  Package,
  Boxes,
  Warehouse,
  FileSignature,
  Receipt,
  Clock,
  Users,
  UserCheck,
  Settings,
  ScrollText,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Plus,
} from "lucide-react";
import { BrandMark } from "@/components/ui/brand-mark";
import { DirectionToggle } from "@/components/ui/direction-toggle";
import SignOutButton from "@/components/sign-out-button";
import { SyncIndicator } from "@/components/sync-indicator";

export type NavIconName =
  | "dashboard"
  | "work_orders"
  | "tickets"
  | "clients"
  | "sites"
  | "models"
  | "devices"
  | "import"
  | "pm"
  | "pm_plans"
  | "pm_templates"
  | "calibrations"
  | "standards"
  | "parts"
  | "stock"
  | "locations"
  | "contracts"
  | "invoices"
  | "labor_rates"
  | "staff_users"
  | "portal_users"
  | "settings"
  | "audit";

const ICONS: Record<NavIconName, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  work_orders: Wrench,
  tickets: LifeBuoy,
  clients: Building2,
  sites: MapPin,
  models: Cpu,
  devices: Microscope,
  import: Upload,
  pm: CalendarClock,
  pm_plans: ClipboardList,
  pm_templates: FileCheck2,
  calibrations: Gauge,
  standards: Award,
  parts: Package,
  stock: Boxes,
  locations: Warehouse,
  contracts: FileSignature,
  invoices: Receipt,
  labor_rates: Clock,
  staff_users: Users,
  portal_users: UserCheck,
  settings: Settings,
  audit: ScrollText,
};

export type ShellNavLink = {
  href: string;
  label: string;
  icon: NavIconName;
};

export type ShellNavGroup = {
  label: string;
  links: ShellNavLink[];
};

const COLLAPSE_KEY = "opht-sidebar-collapsed";

function isActive(pathname: string, href: string): boolean {
  if (href === "/" || href === "/portal") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "OP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppShell({
  groups,
  user,
  roleLabel,
  brandSubtitle,
  homeHref,
  theme = "navy",
  showSync = false,
  quickAction,
  children,
}: {
  groups: ShellNavGroup[];
  user: { name: string; email: string };
  roleLabel: string;
  brandSubtitle: string;
  homeHref: string;
  theme?: "navy" | "light";
  showSync?: boolean;
  quickAction?: { href: string; label: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(COLLAPSE_KEY);
    if (saved === "1") setCollapsed(true);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      return next;
    });
  }

  // Derive current page label for top bar breadcrumb
  const activeLink = groups
    .flatMap((g) => g.links)
    .find((l) => isActive(pathname, l.href));

  const isNavy = theme === "navy";

  const sidebarClasses = isNavy
    ? "bg-[#0B2545] text-slate-200 border-e border-[#13315C]"
    : "bg-white text-slate-700 border-e border-slate-200";

  function renderNavContent(isCompact: boolean) {
    return (
      <div className="flex h-full flex-col">
        {/* Brand header */}
        <div
          className={`flex h-16 shrink-0 items-center gap-3 px-4 ${
            isNavy ? "border-b border-white/10" : "border-b border-slate-200/80"
          } ${isCompact ? "justify-center px-2" : ""}`}
        >
          <Link
            href={homeHref}
            className="flex min-w-0 items-center gap-2.5 focus-visible:outline-none"
          >
            <BrandMark
              variant={isNavy ? "light" : "dark"}
              className="h-8 w-8 shrink-0"
            />
            {!isCompact && (
              <div className="min-w-0">
                <div
                  className={`truncate text-sm font-semibold tracking-tight ${
                    isNavy ? "text-white" : "text-slate-900"
                  }`}
                >
                  Opht Maintenance
                </div>
                <div
                  className={`truncate text-[11px] font-medium ${
                    isNavy ? "text-teal-300/90" : "text-[#0F766E]"
                  }`}
                >
                  {brandSubtitle}
                </div>
              </div>
            )}
          </Link>
        </div>

        {/* Optional quick action CTA */}
        {quickAction && (
          <div className={`px-3 pt-4 ${isCompact ? "px-2" : ""}`}>
            <Link
              href={quickAction.href}
              title={quickAction.label}
              className={`flex min-h-[40px] items-center justify-center gap-2 rounded-lg text-sm font-medium transition active:scale-[0.99] ${
                isNavy
                  ? "bg-[#0F766E] text-white hover:bg-[#115E59]"
                  : "bg-[#0B2545] text-white hover:bg-[#13315C]"
              } ${isCompact ? "px-0" : "px-3"}`}
            >
              <Plus className="h-4 w-4 shrink-0" />
              {!isCompact && <span className="truncate">{quickAction.label}</span>}
            </Link>
          </div>
        )}

        {/* Grouped navigation */}
        <nav
          aria-label="Sidebar navigation"
          className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        >
          {groups.map((group) => (
            <div key={group.label}>
              {!isCompact && (
                <p
                  className={`mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider ${
                    isNavy ? "text-slate-400" : "text-slate-400"
                  }`}
                >
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {group.links.map((link) => {
                  const Icon = ICONS[link.icon];
                  const active = isActive(pathname, link.href);
                  return (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        title={isCompact ? link.label : undefined}
                        className={`group relative flex min-h-[38px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                          isCompact ? "justify-center px-0" : ""
                        } ${
                          active
                            ? isNavy
                              ? "bg-[#13315C] text-white"
                              : "bg-teal-50/90 text-[#0B2545]"
                            : isNavy
                              ? "text-slate-300 hover:bg-white/5 hover:text-white"
                              : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                        }`}
                      >
                        {active && (
                          <span
                            className={`absolute inset-y-1.5 start-0 w-[3px] rounded-full ${
                              isNavy ? "bg-[#2DD4BF]" : "bg-[#0F766E]"
                            }`}
                          />
                        )}
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active
                              ? isNavy
                                ? "text-[#2DD4BF]"
                                : "text-[#0F766E]"
                              : isNavy
                                ? "text-slate-400 group-hover:text-slate-200"
                                : "text-slate-400 group-hover:text-slate-700"
                          }`}
                        />
                        {!isCompact && (
                          <span className="truncate">{link.label}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Collapse toggle (desktop only) */}
        <div
          className={`hidden shrink-0 p-3 lg:block ${
            isNavy ? "border-t border-white/10" : "border-t border-slate-200/80"
          }`}
        >
          <button
            type="button"
            onClick={toggleCollapsed}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition ${
              isCompact ? "justify-center px-0" : ""
            } ${
              isNavy
                ? "text-slate-300 hover:bg-white/5 hover:text-white"
                : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            }`}
            title={isCompact ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCompact ? (
              <PanelLeftOpen className="h-4 w-4 rtl:rotate-180" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 rtl:rotate-180" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] bg-[var(--bg-canvas)]">
      {/* Desktop Sidebar */}
      <aside
        className={`sticky top-0 hidden h-[100dvh] shrink-0 transition-[width] duration-200 lg:block ${sidebarClasses} ${
          collapsed ? "w-[72px]" : "w-[260px]"
        }`}
      >
        {renderNavContent(collapsed)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            className={`relative z-10 flex h-full w-72 max-w-[85vw] flex-col shadow-xl ${sidebarClasses}`}
          >
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className={`absolute end-3 top-3.5 flex h-9 w-9 items-center justify-center rounded-lg ${
                isNavy
                  ? "text-slate-300 hover:bg-white/10 hover:text-white"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <X className="h-5 w-5" />
            </button>
            {renderNavContent(false)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Utility Bar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900">
                {activeLink?.label ?? "Opht Maintenance Pro"}
              </div>
              <div className="hidden truncate text-[11px] text-slate-500 sm:block">
                {brandSubtitle}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            {showSync && <SyncIndicator />}
            <DirectionToggle />
            <div className="hidden items-center gap-2.5 border-s border-slate-200 ps-3 sm:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B2545] text-xs font-semibold text-white">
                {initials(user.name)}
              </div>
              <div className="leading-tight">
                <div className="max-w-[140px] truncate text-xs font-semibold text-slate-900">
                  {user.name}
                </div>
                <div className="text-[11px] text-slate-500">{roleLabel}</div>
              </div>
            </div>
            <SignOutButton />
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

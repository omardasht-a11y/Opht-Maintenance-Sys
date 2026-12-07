"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import { BrandMark } from "@/components/ui/brand-mark";
import { CommandPalette } from "@/components/ui/command-palette";
import { DirectionToggle } from "@/components/ui/direction-toggle";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import SignOutButton from "@/components/sign-out-button";
import { SyncIndicator } from "@/components/sync-indicator";
import { useLocale } from "@/lib/i18n/client";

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
  icon?: NavIconName;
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
  const { dir, t } = useLocale();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [expandedMobileGroup, setExpandedMobileGroup] = useState<string | null>(
    null,
  );
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(COLLAPSE_KEY);
    if (saved === "1") setCollapsed(true);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setOpenGroup(null);
  }, [pathname]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenGroup(null);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenGroup(null);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  function cancelClose() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function handleGroupEnter(label: string) {
    cancelClose();
    setOpenGroup(label);
  }

  function handleGroupLeave() {
    cancelClose();
    closeTimerRef.current = setTimeout(() => {
      setOpenGroup(null);
    }, 200);
  }

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      return next;
    });
  }

  const activeLink = groups
    .flatMap((g) => g.links)
    .find((l) => isActive(pathname, l.href));

  const isNavy = theme === "navy";

  const sidebarClasses = isNavy
    ? "bg-[#0B2545] text-slate-200 border-e border-[#13315C]"
    : "bg-white text-slate-700 border-e border-slate-200";

  // Explicit horizontal flyout positioning for both LTR and RTL
  const flyoutPositionClass =
    dir === "rtl" ? "right-full pr-2" : "left-full pl-2";

  function renderDesktopSidebar(isCompact: boolean) {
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
                  {t("brand.name")}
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
              {!isCompact && (
                <span className="truncate">{quickAction.label}</span>
              )}
            </Link>
          </div>
        )}

        {/* Compact Category Navigation with Hover & Click Sub-Category Flyouts */}
        <nav
          ref={navRef}
          aria-label="Sidebar navigation"
          className="flex-1 space-y-1 px-3 py-4"
        >
          {groups.map((group) => {
            const singleLink = group.links.length === 1 ? group.links[0] : null;
            const groupIconName =
              group.icon ?? group.links[0]?.icon ?? "dashboard";
            const GroupIcon = ICONS[groupIconName];
            const groupActive = group.links.some((l) =>
              isActive(pathname, l.href),
            );
            const isOpen = openGroup === group.label;

            if (singleLink) {
              return (
                <div key={group.label} className="relative">
                  <Link
                    href={singleLink.href}
                    title={isCompact ? singleLink.label : undefined}
                    className={`group relative flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      isCompact ? "justify-center px-0" : ""
                    } ${
                      groupActive
                        ? isNavy
                          ? "bg-[#13315C] text-white"
                          : "bg-teal-50/90 text-[#0B2545] dark:bg-[#13315C] dark:text-white"
                        : isNavy
                          ? "text-slate-300 hover:bg-white/5 hover:text-white"
                          : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white"
                    }`}
                  >
                    {groupActive && (
                      <span
                        className={`absolute inset-y-2 start-0 w-[3px] rounded-full ${
                          isNavy ? "bg-[#2DD4BF]" : "bg-[#0F766E]"
                        }`}
                      />
                    )}
                    <GroupIcon
                      className={`h-4 w-4 shrink-0 ${
                        groupActive
                          ? isNavy
                            ? "text-[#2DD4BF]"
                            : "text-[#0F766E]"
                          : isNavy
                            ? "text-slate-400 group-hover:text-slate-200"
                            : "text-slate-400 group-hover:text-slate-700"
                      }`}
                    />
                    {!isCompact && (
                      <span className="truncate">{singleLink.label}</span>
                    )}
                  </Link>
                </div>
              );
            }

            return (
              <div
                key={group.label}
                className="relative"
                onMouseEnter={() => handleGroupEnter(group.label)}
                onMouseLeave={handleGroupLeave}
              >
                <button
                  type="button"
                  aria-haspopup="true"
                  aria-expanded={isOpen}
                  onClick={() => {
                    cancelClose();
                    setOpenGroup(group.label);
                  }}
                  title={isCompact ? group.label : undefined}
                  className={`group relative flex min-h-[42px] w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isCompact ? "justify-center px-0" : "justify-between"
                  } ${
                    groupActive || isOpen
                      ? isNavy
                        ? "bg-[#13315C] text-white"
                        : "bg-teal-50/90 text-[#0B2545] dark:bg-[#13315C] dark:text-white"
                      : isNavy
                        ? "text-slate-300 hover:bg-white/5 hover:text-white"
                        : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white"
                  }`}
                >
                  {groupActive && (
                    <span
                      className={`absolute inset-y-2 start-0 w-[3px] rounded-full ${
                        isNavy ? "bg-[#2DD4BF]" : "bg-[#0F766E]"
                      }`}
                    />
                  )}
                  <span className="flex min-w-0 items-center gap-3">
                    <GroupIcon
                      className={`h-4 w-4 shrink-0 ${
                        groupActive || isOpen
                          ? isNavy
                            ? "text-[#2DD4BF]"
                            : "text-[#0F766E]"
                          : isNavy
                            ? "text-slate-400 group-hover:text-slate-200"
                            : "text-slate-400 group-hover:text-slate-700"
                      }`}
                    />
                    {!isCompact && (
                      <span className="truncate">{group.label}</span>
                    )}
                  </span>
                  {!isCompact && (
                    <ChevronRight
                      className={`h-3.5 w-3.5 shrink-0 transition-transform rtl:rotate-180 ${
                        isOpen
                          ? isNavy
                            ? "text-teal-300"
                            : "text-[#0F766E]"
                          : "text-slate-400/80"
                      }`}
                    />
                  )}
                </button>

                {/* Hover Flyout Sub-Category Panel */}
                {isOpen && (
                  <div
                    onMouseEnter={() => handleGroupEnter(group.label)}
                    onMouseLeave={handleGroupLeave}
                    className={`absolute top-0 z-[60] w-60 ${flyoutPositionClass}`}
                  >
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl ring-1 ring-slate-900/10">
                      <div className="border-b border-slate-100 px-3.5 py-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {group.label}
                        </p>
                      </div>
                      <ul className="space-y-0.5 p-1.5">
                        {group.links.map((link) => {
                          const SubIcon = ICONS[link.icon];
                          const active = isActive(pathname, link.href);
                          return (
                            <li key={link.href}>
                              <Link
                                href={link.href}
                                onClick={() => setOpenGroup(null)}
                                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                                  active
                                    ? "bg-teal-50 text-[#0B2545]"
                                    : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                                }`}
                              >
                                <SubIcon
                                  className={`h-4 w-4 shrink-0 ${
                                    active ? "text-[#0F766E]" : "text-slate-400"
                                  }`}
                                />
                                <span className="truncate">{link.label}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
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
            title={isCompact ? t("shell.expand") : t("shell.minimize")}
          >
            {isCompact ? (
              <PanelLeftOpen className="h-4 w-4 rtl:rotate-180" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 rtl:rotate-180" />
                <span>{t("shell.minimize")}</span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  function renderMobileDrawerContent() {
    return (
      <div className="flex h-full flex-col">
        <div
          className={`flex h-16 shrink-0 items-center gap-3 px-4 ${
            isNavy ? "border-b border-white/10" : "border-b border-slate-200/80"
          }`}
        >
          <BrandMark
            variant={isNavy ? "light" : "dark"}
            className="h-8 w-8 shrink-0"
          />
          <div className="min-w-0">
            <div
              className={`truncate text-sm font-semibold ${
                isNavy ? "text-white" : "text-slate-900"
              }`}
            >
              {t("brand.name")}
            </div>
            <div
              className={`truncate text-[11px] font-medium ${
                isNavy ? "text-teal-300/90" : "text-[#0F766E]"
              }`}
            >
              {brandSubtitle}
            </div>
          </div>
        </div>

        {quickAction && (
          <div className="px-3 pt-4">
            <Link
              href={quickAction.href}
              className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium ${
                isNavy
                  ? "bg-[#0F766E] text-white hover:bg-[#115E59]"
                  : "bg-[#0B2545] text-white hover:bg-[#13315C]"
              }`}
            >
              <Plus className="h-4 w-4" />
              <span>{quickAction.label}</span>
            </Link>
          </div>
        )}

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {groups.map((group) => {
            const singleLink = group.links.length === 1 ? group.links[0] : null;
            const GroupIcon =
              ICONS[group.icon ?? group.links[0]?.icon ?? "dashboard"];
            const groupActive = group.links.some((l) =>
              isActive(pathname, l.href),
            );
            const open = expandedMobileGroup === group.label || groupActive;

            if (singleLink) {
              return (
                <Link
                  key={group.label}
                  href={singleLink.href}
                  className={`flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                    groupActive
                      ? isNavy
                        ? "bg-[#13315C] text-white"
                        : "bg-teal-50 text-[#0B2545]"
                      : isNavy
                        ? "text-slate-200 hover:bg-white/5"
                        : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <GroupIcon className="h-4 w-4 shrink-0 text-[#2DD4BF]" />
                  <span>{singleLink.label}</span>
                </Link>
              );
            }

            return (
              <div key={group.label}>
                <button
                  type="button"
                  onClick={() =>
                    setExpandedMobileGroup((prev) =>
                      prev === group.label ? null : group.label,
                    )
                  }
                  className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                    groupActive
                      ? isNavy
                        ? "bg-[#13315C] text-white"
                        : "bg-teal-50 text-[#0B2545]"
                      : isNavy
                        ? "text-slate-200 hover:bg-white/5"
                        : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <GroupIcon className="h-4 w-4 shrink-0 text-teal-400" />
                    <span>{group.label}</span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      open ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {open && (
                  <ul className="mt-1 space-y-0.5 ps-7">
                    {group.links.map((link) => {
                      const active = isActive(pathname, link.href);
                      return (
                        <li key={link.href}>
                          <Link
                            href={link.href}
                            className={`block rounded-lg px-3 py-2 text-sm ${
                              active
                                ? isNavy
                                  ? "font-medium text-teal-300"
                                  : "font-medium text-[#0F766E]"
                                : isNavy
                                  ? "text-slate-300 hover:text-white"
                                  : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            {link.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] bg-[var(--bg-canvas)]">
      {/* Desktop Sidebar (overflow-visible so hover flyouts render cleanly) */}
      <aside
        className={`sticky top-0 z-40 hidden h-[100dvh] shrink-0 overflow-visible transition-[width] duration-200 lg:block ${sidebarClasses} ${
          collapsed ? "w-[72px]" : "w-[236px]"
        }`}
      >
        {renderDesktopSidebar(collapsed)}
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
              aria-label={t("shell.closeMenu")}
              className={`absolute end-3 top-3.5 flex h-9 w-9 items-center justify-center rounded-lg ${
                isNavy
                  ? "text-slate-300 hover:bg-white/10 hover:text-white"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <X className="h-5 w-5" />
            </button>
            {renderMobileDrawerContent()}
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
              aria-label={t("shell.openMenu")}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900">
                {activeLink?.label ?? t("brand.fullName")}
              </div>
              <div className="hidden truncate text-[11px] text-slate-500 sm:block">
                {brandSubtitle}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            {homeHref === "/" && <CommandPalette />}
            {showSync && <SyncIndicator />}
            <ThemeToggle />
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

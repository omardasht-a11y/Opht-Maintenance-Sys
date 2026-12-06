"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export type NavLink = { href: string; label: string };
export type NavGroup = { label: string; links: NavLink[] };
export type NavItem = NavLink | NavGroup;

function isGroup(item: NavItem): item is NavGroup {
  return (item as NavGroup).links !== undefined;
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/" || href === "/portal") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Responsive navigation: grouped dropdowns on desktop (lg+), and a
 * slide-down drawer behind a menu button on smaller screens (tablets and
 * phones used by field technicians).
 */
export function AppNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  // Close menus on navigation.
  useEffect(() => {
    setMobileOpen(false);
    setOpenGroup(null);
  }, [pathname]);

  // Close desktop dropdown on outside click / Escape.
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenGroup(null);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenGroup(null);
        setMobileOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const linkClass = (href: string) =>
    isActive(pathname, href)
      ? "font-medium text-gray-900"
      : "text-gray-600 hover:text-gray-900";

  return (
    <div ref={navRef} className="flex items-center">
      {/* Desktop */}
      <nav className="hidden items-center gap-1 text-sm lg:flex" aria-label="Main">
        {items.map((item) =>
          isGroup(item) ? (
            <div key={item.label} className="relative">
              <button
                type="button"
                aria-haspopup="true"
                aria-expanded={openGroup === item.label}
                onClick={() =>
                  setOpenGroup((g) => (g === item.label ? null : item.label))
                }
                className={`rounded px-2.5 py-1.5 ${
                  item.links.some((l) => isActive(pathname, l.href))
                    ? "font-medium text-gray-900"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                {item.label} <span aria-hidden="true">▾</span>
              </button>
              {openGroup === item.label && (
                <div className="absolute left-0 top-full z-50 mt-1 min-w-48 rounded-md border border-gray-200 bg-white py-1 shadow-lg">
                  {item.links.map((l) => (
                    <Link
                      key={l.href}
                      href={l.href}
                      className={`block px-3 py-1.5 text-sm hover:bg-gray-50 ${linkClass(l.href)}`}
                    >
                      {l.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded px-2.5 py-1.5 ${linkClass(item.href)}`}
            >
              {item.label}
            </Link>
          ),
        )}
      </nav>

      {/* Mobile / tablet */}
      <button
        type="button"
        className="rounded-md border border-gray-300 px-2.5 py-1.5 text-sm text-gray-700 lg:hidden"
        aria-expanded={mobileOpen}
        aria-controls="mobile-nav"
        onClick={() => setMobileOpen((v) => !v)}
      >
        {mobileOpen ? "Close" : "Menu"}
      </button>

      {mobileOpen && (
        <nav
          id="mobile-nav"
          aria-label="Main"
          className="fixed inset-x-0 top-14 bottom-0 z-50 overflow-y-auto border-t border-gray-200 bg-white px-4 py-4 lg:hidden"
        >
          <ul className="space-y-4">
            {items.map((item) =>
              isGroup(item) ? (
                <li key={item.label}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                    {item.label}
                  </p>
                  <ul className="mt-1">
                    {item.links.map((l) => (
                      <li key={l.href}>
                        <Link
                          href={l.href}
                          className={`block rounded px-2 py-2.5 text-base ${linkClass(l.href)}`}
                        >
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ) : (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`block rounded px-2 py-2.5 text-base ${linkClass(item.href)}`}
                  >
                    {item.label}
                  </Link>
                </li>
              ),
            )}
          </ul>
        </nav>
      )}
    </div>
  );
}

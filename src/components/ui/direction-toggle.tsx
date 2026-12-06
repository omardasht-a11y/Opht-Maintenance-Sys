"use client";

import { useEffect, useState } from "react";
import { Languages } from "lucide-react";

const STORAGE_KEY = "opht-dir";

/**
 * Toggles document direction between LTR and RTL (persisted in localStorage)
 * so bilingual English/Arabic teams can verify and work in either layout.
 */
export function DirectionToggle() {
  const [dir, setDir] = useState<"ltr" | "rtl">("ltr");

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "rtl" || saved === "ltr") {
      setDir(saved);
      document.documentElement.dir = saved;
    }
  }, []);

  function toggle() {
    const next = dir === "ltr" ? "rtl" : "ltr";
    setDir(next);
    document.documentElement.dir = next;
    window.localStorage.setItem(STORAGE_KEY, next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      title={`Switch layout direction (currently ${dir.toUpperCase()})`}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
    >
      <Languages className="h-3.5 w-3.5 text-[#0F766E]" />
      <span className="font-mono uppercase">{dir}</span>
    </button>
  );
}

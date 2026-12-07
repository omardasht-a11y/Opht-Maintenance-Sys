import Link from "next/link";
import { TranslatedText } from "@/components/ui/translated-text";

export const DEFAULT_PAGE_SIZE = 50;

/** Parses a 1-based ?page= query param safely. */
export function parsePage(raw: string | undefined): number {
  const n = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 10_000) : 1;
}

export function pageOffset(page: number, pageSize = DEFAULT_PAGE_SIZE): number {
  return (page - 1) * pageSize;
}

/**
 * Prev/next pager. `params` are the current filter params (page excluded);
 * `hasMore` comes from fetching pageSize + 1 rows.
 */
export function Pagination({
  basePath,
  params,
  page,
  hasMore,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  hasMore: boolean;
}) {
  if (page <= 1 && !hasMore) return null;

  const href = (p: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) qs.set(k, v);
    }
    if (p > 1) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `${basePath}?${s}` : basePath;
  };

  return (
    <nav
      className="mt-4 flex items-center justify-between text-sm text-slate-600"
      aria-label="Pagination"
    >
      <span className="font-mono text-xs text-slate-500">
        <TranslatedText text="Page" /> {page}
      </span>
      <div className="flex gap-2">
        {page > 1 && (
          <Link
            href={href(page - 1)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <TranslatedText text="Previous" />
          </Link>
        )}
        {hasMore && (
          <Link
            href={href(page + 1)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <TranslatedText text="Next" />
          </Link>
        )}
      </div>
    </nav>
  );
}

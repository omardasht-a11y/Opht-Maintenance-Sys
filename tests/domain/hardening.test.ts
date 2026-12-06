import { describe, expect, it } from "vitest";
import { computeDuePeriods, computeInvoiceTotals } from "@/lib/billing";
import { can } from "@/lib/rbac";
import { escapeCsvCell, parseCsv } from "@/lib/csv";
import { nextDueDate } from "@/lib/pm";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  DomainError,
  isValidIsoDate,
  mapActionError,
  safeDispositionFilename,
  StockError,
} from "@/lib/db-errors";

describe("billing: computeDuePeriods", () => {
  it("generates drift-free monthly billing periods", () => {
    const periods = computeDuePeriods({
      startDate: "2026-01-01",
      endDate: null,
      intervalMonths: 1,
      lastBilledEnd: null,
      today: "2026-04-05",
    });

    expect(periods).toEqual([
      { periodStart: "2026-01-01", periodEnd: "2026-01-31" },
      { periodStart: "2026-02-01", periodEnd: "2026-02-28" },
      { periodStart: "2026-03-01", periodEnd: "2026-03-31" },
    ]);
  });

  it("starts from the day after lastBilledEnd and stops at contract endDate", () => {
    const periods = computeDuePeriods({
      startDate: "2026-01-01",
      endDate: "2026-03-31",
      intervalMonths: 1,
      lastBilledEnd: "2026-01-31",
      today: "2026-12-31",
    });

    expect(periods).toEqual([
      { periodStart: "2026-02-01", periodEnd: "2026-02-28" },
      { periodStart: "2026-03-01", periodEnd: "2026-03-31" },
    ]);
  });
});

describe("billing: computeInvoiceTotals", () => {
  it("maintains exact subtotalUsd + taxUsd === totalUsd in integer cents", () => {
    const totals = computeInvoiceTotals([3333, 1667, 999], 14.5);
    expect(totals.subtotalCents).toBe(5999);
    expect(totals.subtotalCents + totals.taxCents).toBe(totals.totalCents);
    expect(
      Math.round((Number(totals.subtotalUsd) + Number(totals.taxUsd)) * 100),
    ).toBe(Math.round(Number(totals.totalUsd) * 100));
  });
});

describe("rbac matrix", () => {
  it("grants technicians clients/sites/devices write while keeping billing and admin restricted", () => {
    expect(can("technician", "clients:write")).toBe(true);
    expect(can("technician", "sites:write")).toBe(true);
    expect(can("technician", "devices:write")).toBe(true);
    expect(can("technician", "billing:read")).toBe(false);
    expect(can("technician", "users:manage")).toBe(false);
    expect(can("technician", "audit:read")).toBe(false);
  });

  it("restricts client portal users strictly to portal:access", () => {
    expect(can("client", "portal:access")).toBe(true);
    expect(can("client", "devices:read")).toBe(false);
    expect(can("client", "devices:write")).toBe(false);
    expect(can("client", "billing:read")).toBe(false);
  });
});

describe("db-errors & validation helpers", () => {
  it("rejects impossible calendar dates", () => {
    expect(isValidIsoDate("2026-02-28")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-02-31")).toBe(false);
    expect(isValidIsoDate("not-a-date")).toBe(false);
  });

  it("maps DomainError/StockError messages safely and masks unknown DB errors", () => {
    expect(mapActionError(new StockError("Not enough stock"))).toBe(
      "Not enough stock",
    );
    expect(mapActionError(new DomainError("Already claimed"))).toBe(
      "Already claimed",
    );
    expect(
      mapActionError({ cause: { code: "23505" } }, { unique: "Duplicate!" }),
    ).toBe("Duplicate!");
    expect(mapActionError(new Error("password authentication failed for user"))).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("sanitizes Content-Disposition filenames", () => {
    expect(safeDispositionFilename('INV-001"\r\nX-Injected: 1')).toBe(
      "INV-001___X-Injected__1",
    );
  });
});

describe("csv parser and formula escaping", () => {
  it("treats mid-field quotes as literal characters instead of swallowing commas", () => {
    const rows = parseCsv('name,notes\r\n24" Monitor,OK\r\n"Quoted, ""item""",Done');
    expect(rows).toEqual([
      ["name", "notes"],
      ['24" Monitor', "OK"],
      ['Quoted, "item"', "Done"],
    ]);
  });

  it("neutralizes spreadsheet formula prefixes and escapes commas/quotes", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+2")).toBe("'+1+2");
    expect(escapeCsvCell("-10")).toBe("'-10");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCsvCell('hello, "world"')).toBe('"hello, ""world"""');
  });
});

describe("pm: nextDueDate (UTC-safe)", () => {
  it("adds interval days in UTC across month and year boundaries", () => {
    expect(nextDueDate(new Date("2026-12-30T23:30:00Z"), 5)).toBe("2027-01-04");
  });
});

describe("rate-limit", () => {
  it("allows up to limit requests in window and blocks excess", () => {
    const key = `test:${crypto.randomUUID()}`;
    expect(checkRateLimit(key, { limit: 2, windowMs: 60_000 }).allowed).toBe(true);
    expect(checkRateLimit(key, { limit: 2, windowMs: 60_000 }).allowed).toBe(true);
    const third = checkRateLimit(key, { limit: 2, windowMs: 60_000 });
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSec).toBeGreaterThan(0);
  });
});

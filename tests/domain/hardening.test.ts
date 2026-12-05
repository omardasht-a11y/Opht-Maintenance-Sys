import { describe, expect, it } from "vitest";
import { computeDuePeriods, computeInvoiceTotals } from "@/lib/billing";
import { can } from "@/lib/rbac";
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

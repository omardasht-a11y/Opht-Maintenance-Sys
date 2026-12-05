import { and, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  contractDevices,
  contracts,
  invoiceLines,
  invoices,
  laborRates,
  workOrderEvents,
  workOrderParts,
  workOrders,
  devices,
  deviceModels,
  sites,
} from "@/db/schema";
import { todayIso } from "@/lib/pm";

/**
 * Billing engine: what can be billed right now.
 *
 * Everything here is derived, never stored: billable work orders are resolved
 * or closed ones without a live invoice; contract fee periods are computed
 * from the contract start date and the fee lines of non-void invoices. Voiding
 * an invoice therefore automatically makes its periods and work orders
 * billable again.
 */

export type BillableWorkOrder = {
  id: string;
  number: string;
  deviceLabel: string;
  faultReport: string;
  laborMinutes: number;
  laborHours: number;
  partsUsd: number;
  contractLaborRateUsd: string | null;
};

export type DueContractFee = {
  contractId: string;
  contractNumber: string;
  contractTitle: string;
  deviceId: string;
  deviceLabel: string;
  periodicFeeUsd: string;
  periodStart: string;
  periodEnd: string;
};

export type BillableData = {
  workOrders: BillableWorkOrder[];
  contractFees: DueContractFee[];
  defaultLaborRateUsd: string | null;
};

export function addMonths(iso: string, months: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  // Clamp to the last valid day when the target month is shorter.
  if (d.getUTCDate() < day) d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

export function nextDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function prevDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Pure period generator for a single covered device.
 *
 * A cycle starting on `periodStart` runs until `prevDay(addMonths(periodStart, n))`,
 * so consecutive cycles align cleanly (e.g. Jan 1–Jan 31, Feb 1–Feb 28, Mar 1–Mar 31)
 * with zero calendar drift. Periods past `contractEndDate` or not yet elapsed
 * as of `today` are excluded.
 */
export function computeDuePeriods(input: {
  startDate: string;
  endDate: string | null;
  intervalMonths: number;
  lastBilledEnd: string | null;
  today: string;
  maxPeriods?: number;
}): { periodStart: string; periodEnd: string }[] {
  const { startDate, endDate, intervalMonths, lastBilledEnd, today } = input;
  const maxPeriods = input.maxPeriods ?? 60;
  if (intervalMonths <= 0) return [];

  const cutoff = endDate && endDate < today ? endDate : today;
  let periodStart =
    lastBilledEnd && lastBilledEnd >= startDate
      ? nextDay(lastBilledEnd)
      : startDate;

  const periods: { periodStart: string; periodEnd: string }[] = [];
  let guard = 0;
  while (guard < maxPeriods) {
    if (periodStart > cutoff) break;
    const nextCycleStart = addMonths(periodStart, intervalMonths);
    const periodEnd = prevDay(nextCycleStart);
    if (periodEnd > cutoff) break;

    periods.push({ periodStart, periodEnd });
    periodStart = nextCycleStart;
    guard += 1;
  }
  return periods;
}

/**
 * Integer-cent invoice total calculator so subtotalUsd + taxUsd === totalUsd
 * always holds with zero floating-point drift.
 */
export function computeInvoiceTotals(
  lineAmountsCents: number[],
  taxRatePercent: number,
): {
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  subtotalUsd: string;
  taxUsd: string;
  totalUsd: string;
} {
  const subtotalCents = lineAmountsCents.reduce((sum, c) => sum + c, 0);
  const taxCents = Math.round((subtotalCents * taxRatePercent) / 100);
  const totalCents = subtotalCents + taxCents;
  return {
    subtotalCents,
    taxCents,
    totalCents,
    subtotalUsd: (subtotalCents / 100).toFixed(2),
    taxUsd: (taxCents / 100).toFixed(2),
    totalUsd: (totalCents / 100).toFixed(2),
  };
}

/**
 * Unbilled fee periods for a contract: consecutive intervals from the start
 * date (or the day after each device's last billed period) up to today (or the
 * contract end date), one per covered device.
 */
export async function dueContractFees(
  contractId: string,
): Promise<DueContractFee[]> {
  const [contract] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, contractId))
    .limit(1);
  if (!contract || contract.status !== "active") return [];

  const covered = await db
    .select({
      deviceId: contractDevices.deviceId,
      fee: contractDevices.periodicFeeUsd,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
    })
    .from(contractDevices)
    .innerJoin(devices, eq(contractDevices.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .where(eq(contractDevices.contractId, contractId));
  if (covered.length === 0) return [];

  const coveredIds = covered.map((d) => d.deviceId);

  // Last billed period end PER DEVICE (non-void invoices only).
  const lastBilledRows = await db
    .select({
      deviceId: invoiceLines.deviceId,
      maxEnd: sql<string | null>`max(${invoiceLines.periodEnd})`,
    })
    .from(invoiceLines)
    .innerJoin(invoices, eq(invoiceLines.invoiceId, invoices.id))
    .where(
      and(
        eq(invoiceLines.kind, "contract_fee"),
        ne(invoices.status, "void"),
        inArray(invoiceLines.deviceId, coveredIds),
        or(eq(invoices.contractId, contractId), isNull(invoices.contractId)),
      ),
    )
    .groupBy(invoiceLines.deviceId);

  const lastEndByDevice = new Map<string, string | null>(
    lastBilledRows
      .filter((r) => r.deviceId !== null)
      .map((r) => [r.deviceId as string, r.maxEnd]),
  );

  const today = todayIso();
  const fees: DueContractFee[] = [];
  for (const device of covered) {
    const deviceLabel = `${device.manufacturer} ${device.model} (S/N ${device.serialNumber})`;
    const periods = computeDuePeriods({
      startDate: contract.startDate,
      endDate: contract.endDate,
      intervalMonths: contract.billingIntervalMonths,
      lastBilledEnd: lastEndByDevice.get(device.deviceId) ?? null,
      today,
    });
    for (const p of periods) {
      fees.push({
        contractId,
        contractNumber: contract.number,
        contractTitle: contract.title,
        deviceId: device.deviceId,
        deviceLabel,
        periodicFeeUsd: device.fee,
        periodStart: p.periodStart,
        periodEnd: p.periodEnd,
      });
    }
  }
  return fees;
}

/** Active-contract labor rate per device for a client, if one overrides. */
async function contractRatesByDevice(
  clientId: string,
): Promise<Map<string, string>> {
  const rates = await db
    .select({
      deviceId: contractDevices.deviceId,
      rate: contracts.laborRateUsd,
    })
    .from(contracts)
    .innerJoin(contractDevices, eq(contractDevices.contractId, contracts.id))
    .where(
      and(eq(contracts.clientId, clientId), eq(contracts.status, "active")),
    );
  return new Map(
    rates
      .filter((r) => r.rate !== null)
      .map((r) => [r.deviceId, r.rate as string]),
  );
}

/** Resolved/closed work orders of a client that no live invoice covers. */
export async function billableWorkOrders(
  clientId: string,
): Promise<BillableWorkOrder[]> {
  const rows = await db
    .select({
      id: workOrders.id,
      number: workOrders.number,
      faultReport: workOrders.faultReport,
      deviceId: workOrders.deviceId,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
    })
    .from(workOrders)
    .innerJoin(devices, eq(workOrders.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(
      and(
        eq(sites.clientId, clientId),
        inArray(workOrders.status, ["resolved", "closed"]),
        isNull(workOrders.invoiceId),
      ),
    )
    .orderBy(workOrders.number);
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);

  const [laborRows, partRows, rateByDevice] = await Promise.all([
    db
      .select({
        workOrderId: workOrderEvents.workOrderId,
        minutes: workOrderEvents.minutes,
      })
      .from(workOrderEvents)
      .where(
        and(
          inArray(workOrderEvents.workOrderId, ids),
          eq(workOrderEvents.eventType, "time_entry"),
        ),
      ),
    db
      .select({
        workOrderId: workOrderParts.workOrderId,
        amount: sql<string>`sum(${workOrderParts.quantity} * ${workOrderParts.unitCostUsd})`,
      })
      .from(workOrderParts)
      .where(inArray(workOrderParts.workOrderId, ids))
      .groupBy(workOrderParts.workOrderId),
    contractRatesByDevice(clientId),
  ]);

  const laborByWo = new Map<string, number>();
  for (const row of laborRows) {
    laborByWo.set(
      row.workOrderId,
      (laborByWo.get(row.workOrderId) ?? 0) + (row.minutes ?? 0),
    );
  }

  const partsByWo = new Map(
    partRows.map((r) => [r.workOrderId, Number(r.amount)]),
  );

  return rows.map((row) => {
    const minutes = laborByWo.get(row.id) ?? 0;
    return {
      id: row.id,
      number: row.number,
      deviceLabel: `${row.manufacturer} ${row.model} (S/N ${row.serialNumber})`,
      faultReport: row.faultReport,
      laborMinutes: minutes,
      laborHours: Math.round((minutes / 60) * 100) / 100,
      partsUsd: Math.round((partsByWo.get(row.id) ?? 0) * 100) / 100,
      contractLaborRateUsd: rateByDevice.get(row.deviceId) ?? null,
    };
  });
}

/** Full billable picture for the invoice builder. */
export async function billableData(clientId: string): Promise<BillableData> {
  const [wos, fees, defaultRateRows] = await Promise.all([
    billableWorkOrders(clientId),
    (async () => {
      const clientContracts = await db
        .select({ id: contracts.id })
        .from(contracts)
        .where(
          and(eq(contracts.clientId, clientId), eq(contracts.status, "active")),
        );
      const nested = await Promise.all(
        clientContracts.map((c) => dueContractFees(c.id)),
      );
      return nested.flat();
    })(),
    db
      .select({ rate: laborRates.hourlyRateUsd })
      .from(laborRates)
      .where(and(eq(laborRates.isDefault, true), eq(laborRates.active, true)))
      .limit(1),
  ]);

  return {
    workOrders: wos,
    contractFees: fees,
    defaultLaborRateUsd: defaultRateRows[0]?.rate ?? null,
  };
}

export function money(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2);
}

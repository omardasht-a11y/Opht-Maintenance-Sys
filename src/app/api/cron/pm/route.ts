import { timingSafeEqual } from "crypto";
import { and, asc, eq, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  pmSchedules,
  pmPlans,
  pmTemplates,
  devices,
  deviceModels,
  sites,
  clients,
  users,
  workOrders,
  calibrationRecords,
  parts,
  stockLevels,
} from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { nextWorkOrderNumber } from "@/lib/wo-number";
import { todayIso } from "@/lib/pm";
import { sendEmail } from "@/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Daily PM sweep (Vercel Cron, see vercel.json):
 * 1. Generates a preventive work order for every occurrence that is due or
 *    overdue and does not have one yet.
 * 2. Sends one digest email to active admins and service managers listing
 *    what is due, what is overdue, and what was generated.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json(
      { error: "CRON_SECRET is not configured; the PM sweep refuses to run." },
      { status: 500 },
    );
  }
  const authHeader = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const today = todayIso();

  const due = await db
    .select({
      scheduleId: pmSchedules.id,
      dueDate: pmSchedules.dueDate,
      deviceId: pmSchedules.deviceId,
      templateName: pmTemplates.name,
      templateVersion: pmTemplates.version,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
      siteName: sites.name,
      clientName: clients.name,
    })
    .from(pmSchedules)
    .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
    .innerJoin(pmTemplates, eq(pmPlans.templateId, pmTemplates.id))
    .innerJoin(devices, eq(pmSchedules.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .where(
      and(
        isNull(pmSchedules.workOrderId),
        isNull(pmSchedules.completedAt),
        lte(pmSchedules.dueDate, today),
        eq(pmPlans.active, true),
        eq(devices.status, "in_service"),
      ),
    )
    .orderBy(pmSchedules.dueDate);

  const generated: { number: string; device: string; dueDate: string }[] = [];
  for (const row of due) {
    const result = await db.transaction(async (tx) => {
      // Optimistic claim: only proceed if no other cron run or user already
      // linked a work order to this schedule.
      const number = await nextWorkOrderNumber(tx);
      const [created] = await tx
        .insert(workOrders)
        .values({
          number,
          deviceId: row.deviceId,
          type: "preventive",
          faultReport: `Preventive maintenance: ${row.templateName} (v${row.templateVersion}) for ${row.manufacturer} ${row.model}, due ${row.dueDate}.`,
          priority: "normal",
          status: "open",
        })
        .returning({ id: workOrders.id });

      const claimed = await tx
        .update(pmSchedules)
        .set({ workOrderId: created.id, updatedAt: new Date() })
        .where(
          and(
            eq(pmSchedules.id, row.scheduleId),
            isNull(pmSchedules.workOrderId),
          ),
        )
        .returning({ id: pmSchedules.id });

      if (claimed.length === 0) {
        // Another concurrent sweep already generated this WO — rollback tx.
        throw new Error("SCHEDULE_ALREADY_CLAIMED");
      }
      return { id: created.id, number };
    }).catch((err) => {
      if (err instanceof Error && err.message === "SCHEDULE_ALREADY_CLAIMED") {
        return null;
      }
      throw err;
    });

    if (!result) continue;

    await recordAudit({
      actor: null,
      action: "create",
      entity: "work_orders",
      entityId: result.id,
      newValues: {
        number: result.number,
        type: "preventive",
        scheduleId: row.scheduleId,
        origin: "cron",
      },
      source: "system",
    });

    generated.push({
      number: result.number,
      device: `${row.manufacturer} ${row.model} (S/N ${row.serialNumber})`,
      dueDate: row.dueDate,
    });
  }

  // Digest of everything still open for attention: overdue occurrences
  // without a work order (skipped above because the device or plan was not
  // actionable) plus what was just generated.
  const stillOpen = await db
    .select({
      dueDate: pmSchedules.dueDate,
      clientName: clients.name,
      siteName: sites.name,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
    })
    .from(pmSchedules)
    .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
    .innerJoin(devices, eq(pmSchedules.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .where(
      and(
        isNull(pmSchedules.workOrderId),
        isNull(pmSchedules.completedAt),
        lte(pmSchedules.dueDate, today),
        eq(pmPlans.active, true),
      ),
    );

  // Calibrations due or overdue: find the latest calibration record per
  // in-service device FIRST, then filter to those whose nextDueDate <= today
  // so recalibrated devices are never falsely flagged by older records.
  const allCalibrations = await db
    .select({
      deviceId: calibrationRecords.deviceId,
      nextDueDate: calibrationRecords.nextDueDate,
      performedAt: calibrationRecords.performedAt,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
      clientName: clients.name,
      siteName: sites.name,
    })
    .from(calibrationRecords)
    .innerJoin(devices, eq(calibrationRecords.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .where(eq(devices.status, "in_service"))
    .orderBy(calibrationRecords.performedAt);

  const latestPerDevice = new Map<
    string,
    (typeof allCalibrations)[number]
  >();
  for (const row of allCalibrations) {
    const existing = latestPerDevice.get(row.deviceId);
    if (!existing || row.performedAt >= existing.performedAt) {
      latestPerDevice.set(row.deviceId, row);
    }
  }
  const calibrationsOverdue = [...latestPerDevice.values()].filter(
    (row) => row.nextDueDate !== null && row.nextDueDate <= today,
  );

  // Low stock: parts whose total on-hand across all locations has fallen to
  // or below their reorder point.
  const lowStock = await db
    .select({
      name: parts.name,
      partNumber: parts.partNumber,
      minStock: parts.minStock,
      totalOnHand:
        sql<number>`coalesce((select sum(${stockLevels.quantity})::int from ${stockLevels} where ${stockLevels.partId} = ${parts.id}), 0)`,
    })
    .from(parts)
    .orderBy(asc(parts.name));
  const lowStockParts = lowStock.filter((p) => p.totalOnHand <= p.minStock);

  const recipients = await db
    .select({ email: users.email })
    .from(users)
    .where(
      and(
        eq(users.active, true),
        sql`${users.role} in ('admin', 'service_manager')`,
      ),
    );

  if (recipients.length > 0) {
    const lines: string[] = [];
    if (generated.length > 0) {
      lines.push(
        `Generated ${generated.length} preventive work order(s):`,
        ...generated.map(
          (g) => `- ${g.number}: ${g.device}, due ${g.dueDate}`,
        ),
      );
    }
    if (stillOpen.length > 0) {
      lines.push(
        `${stillOpen.length} occurrence(s) due or overdue without a work order (device not in service or plan inactive):`,
        ...stillOpen.map(
          (s) =>
            `- ${s.clientName} / ${s.siteName}: ${s.manufacturer} ${s.model} (S/N ${s.serialNumber}), due ${s.dueDate}`,
        ),
      );
    }
    if (calibrationsOverdue.length > 0) {
      lines.push(
        `${calibrationsOverdue.length} calibration(s) due or overdue:`,
        ...calibrationsOverdue.map(
          (c) =>
            `- ${c.clientName} / ${c.siteName}: ${c.manufacturer} ${c.model} (S/N ${c.serialNumber}), due ${c.nextDueDate}`,
        ),
      );
    }
    if (lowStockParts.length > 0) {
      lines.push(
        `${lowStockParts.length} part(s) at or below minimum stock:`,
        ...lowStockParts.map(
          (p) =>
            `- ${p.name} (${p.partNumber}): ${p.totalOnHand} on hand, minimum ${p.minStock}`,
        ),
      );
    }
    if (lines.length > 0) {
      const text = `PM daily summary for ${today}:\n\n${lines.join("\n")}`;
      await Promise.all(
        recipients.map((r) =>
          sendEmail({
            to: r.email,
            subject: `PM summary ${today}: ${generated.length} generated, ${stillOpen.length} blocked`,
            text,
          }),
        ),
      );
    }
  }

  return Response.json({
    ok: true,
    generated: generated.length,
    blocked: stillOpen.length,
    calibrationsDue: calibrationsOverdue.length,
    lowStock: lowStockParts.length,
  });
}

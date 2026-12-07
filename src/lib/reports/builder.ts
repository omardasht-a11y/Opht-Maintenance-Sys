import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  calibrationRecords,
  clients,
  contractDevices,
  contracts,
  deviceModels,
  devices,
  invoices,
  parts,
  pmPlans,
  pmSchedules,
  pmTemplates,
  referenceStandards,
  sites,
  stockLocations,
  stockMovements,
  ticketEvents,
  tickets,
  users,
  workOrderEvents,
  workOrders,
} from "@/db/schema";
import { isUuid } from "@/lib/db-errors";
import { deriveScheduleStatus } from "@/lib/pm";
import { translatePhrase, type Locale } from "@/lib/i18n/messages";

export type ReportType =
  | "dispatch"
  | "devices"
  | "pm-compliance"
  | "calibrations"
  | "inventory"
  | "billing"
  | "technician-activity";

export type ReportColumn = { label: string; width: string };

export type ReportData = {
  type: ReportType;
  filename: string;
  title: string;
  subtitle: string;
  supportsDateRange: boolean;
  summary: { label: string; value: string }[];
  columns: ReportColumn[];
  rows: string[][];
};

export function isIsoDate(v: string | null | undefined): v is string {
  return Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
}

export async function buildReport(
  type: string,
  today: string,
  locale: Locale,
  fromDate?: string | null,
  toDate?: string | null,
  technicianId?: string | null,
): Promise<ReportData | null> {
  const isAr = locale === "ar";
  const tr = (text: string) => translatePhrase(locale, text);
  const hasRange =
    isIsoDate(fromDate) && isIsoDate(toDate) && fromDate <= toDate;
  const fromTs = hasRange ? new Date(`${fromDate}T00:00:00Z`) : null;
  const toTs = hasRange ? new Date(`${toDate}T23:59:59Z`) : null;
  const rangeLabel = hasRange ? `${fromDate} → ${toDate}` : today;

  if (type === "dispatch") {
    const [openWos, openTks, duePms] = await Promise.all([
      db
        .select({
          number: workOrders.number,
          priority: workOrders.priority,
          status: workOrders.status,
          openedAt: workOrders.openedAt,
          manufacturer: deviceModels.manufacturer,
          model: deviceModels.model,
          serial: devices.serialNumber,
          client: clients.name,
          site: sites.name,
          tech: users.name,
        })
        .from(workOrders)
        .innerJoin(devices, eq(workOrders.deviceId, devices.id))
        .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
        .innerJoin(sites, eq(devices.siteId, sites.id))
        .innerJoin(clients, eq(sites.clientId, clients.id))
        .leftJoin(users, eq(workOrders.assignedTechnicianId, users.id))
        .where(
          hasRange
            ? and(gte(workOrders.openedAt, fromTs!), lte(workOrders.openedAt, toTs!))
            : inArray(workOrders.status, [
                "open",
                "assigned",
                "in_progress",
                "awaiting_parts",
              ]),
        )
        .orderBy(desc(workOrders.openedAt))
        .limit(300),
      db
        .select({
          number: tickets.number,
          title: tickets.title,
          priority: tickets.priority,
          status: tickets.status,
          createdAt: tickets.createdAt,
          client: clients.name,
        })
        .from(tickets)
        .innerJoin(clients, eq(tickets.clientId, clients.id))
        .where(
          hasRange
            ? and(gte(tickets.createdAt, fromTs!), lte(tickets.createdAt, toTs!))
            : inArray(tickets.status, ["open", "in_progress"]),
        )
        .orderBy(desc(tickets.createdAt))
        .limit(300),
      db
        .select({
          dueDate: pmSchedules.dueDate,
          manufacturer: deviceModels.manufacturer,
          model: deviceModels.model,
          serial: devices.serialNumber,
          client: clients.name,
          site: sites.name,
        })
        .from(pmSchedules)
        .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
        .innerJoin(devices, eq(pmSchedules.deviceId, devices.id))
        .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
        .innerJoin(sites, eq(devices.siteId, sites.id))
        .innerJoin(clients, eq(sites.clientId, clients.id))
        .where(
          hasRange
            ? and(
                gte(pmSchedules.dueDate, fromDate!),
                lte(pmSchedules.dueDate, toDate!),
              )
            : and(
                isNull(pmSchedules.completedAt),
                lte(pmSchedules.dueDate, today),
                eq(pmPlans.active, true),
              ),
        )
        .limit(300),
    ]);

    const rows: string[][] = [
      ...openTks.map((t) => [
        isAr ? "تذكرة" : "Ticket",
        t.number,
        t.client,
        t.title,
        tr(t.priority),
        tr(t.status.replace("_", " ")),
        t.createdAt.toISOString().slice(0, 10),
      ]),
      ...openWos.map((w) => [
        isAr ? "أمر عمل" : "Work Order",
        w.number,
        `${w.client} (${w.site})`,
        `${w.manufacturer} ${w.model} [${w.serial}]`,
        tr(w.priority),
        `${tr(w.status.replace("_", " "))} · ${w.tech ?? tr("Unassigned")}`,
        w.openedAt.toISOString().slice(0, 10),
      ]),
      ...duePms.map((p) => [
        isAr ? "صيانة وقائية" : "PM Due",
        "PM",
        `${p.client} (${p.site})`,
        `${p.manufacturer} ${p.model} [${p.serial}]`,
        tr("high"),
        tr(p.dueDate < today ? "overdue" : "due"),
        p.dueDate,
      ]),
    ];

    return {
      type: "dispatch",
      supportsDateRange: true,
      filename: hasRange
        ? `dispatch-${fromDate}-to-${toDate}`
        : `daily-dispatch-${today}`,
      title: isAr
        ? "تقرير العمل الميداني وتذاكر العملاء"
        : "Daily Field Dispatch & Tickets Report",
      subtitle: isAr
        ? `التذاكر وأوامر العمل والصيانة الوقائية للفترة: ${rangeLabel}`
        : `Tickets, work orders, and PM schedule for: ${rangeLabel}`,
      summary: [
        { label: isAr ? "التذاكر" : "Tickets", value: String(openTks.length) },
        {
          label: isAr ? "أوامر العمل" : "Work Orders",
          value: String(openWos.length),
        },
        {
          label: isAr ? "صيانة وقائية" : "PM Scheduled",
          value: String(duePms.length),
        },
        {
          label: isAr ? "إجمالي المهام" : "Total Action Items",
          value: String(rows.length),
        },
      ],
      columns: [
        { label: tr("Type"), width: "10%" },
        { label: tr("Number"), width: "11%" },
        { label: tr("Client / site"), width: "20%" },
        { label: isAr ? "الجهاز / البلاغ" : "Equipment / Issue", width: "27%" },
        { label: tr("Priority"), width: "8%" },
        { label: tr("Status"), width: "14%" },
        { label: isAr ? "التاريخ" : "Date", width: "10%" },
      ],
      rows,
    };
  }

  if (type === "devices") {
    const list = await db
      .select({
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        category: deviceModels.category,
        serial: devices.serialNumber,
        assetTag: devices.assetTag,
        riskClass: devices.riskClass,
        status: devices.status,
        department: devices.department,
        warranty: devices.warrantyUntil,
        client: clients.name,
        site: sites.name,
      })
      .from(devices)
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .orderBy(asc(clients.name), asc(deviceModels.manufacturer))
      .limit(1000);

    const inService = list.filter((d) => d.status === "in_service").length;
    const underRepair = list.filter((d) => d.status === "under_repair").length;

    return {
      type: "devices",
      supportsDateRange: false,
      filename: `equipment-register-${today}`,
      title: isAr
        ? "سجل الأصول وأجهزة طب العيون"
        : "Ophthalmic Equipment Asset Register",
      subtitle: isAr
        ? `الجرد الإكلينيكي الشامل بتاريخ ${today}`
        : `Master clinical inventory as of ${today}`,
      summary: [
        { label: isAr ? "إجمالي الأجهزة" : "Total Devices", value: String(list.length) },
        { label: tr("In service"), value: String(inService) },
        { label: tr("Under repair"), value: String(underRepair) },
      ],
      columns: [
        { label: tr("Client / site"), width: "20%" },
        { label: tr("Device"), width: "20%" },
        { label: tr("Serial number"), width: "16%" },
        { label: tr("Category"), width: "12%" },
        { label: tr("Department"), width: "12%" },
        { label: tr("Status"), width: "10%" },
        { label: tr("Warranty until"), width: "10%" },
      ],
      rows: list.map((d) => [
        `${d.client} — ${d.site}`,
        `${d.manufacturer} ${d.model}`,
        d.assetTag ? `${d.serial} (${d.assetTag})` : d.serial,
        tr(d.category.replace(/_/g, " ")),
        [d.department, d.riskClass].filter(Boolean).join(" · ") || "—",
        tr(d.status.replace(/_/g, " ")),
        d.warranty ?? "—",
      ]),
    };
  }

  if (type === "pm-compliance") {
    const list = await db
      .select({
        dueDate: pmSchedules.dueDate,
        completedAt: pmSchedules.completedAt,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        serial: devices.serialNumber,
        client: clients.name,
        site: sites.name,
        template: pmTemplates.name,
        woNumber: workOrders.number,
        woStatus: workOrders.status,
      })
      .from(pmSchedules)
      .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
      .innerJoin(pmTemplates, eq(pmPlans.templateId, pmTemplates.id))
      .innerJoin(devices, eq(pmSchedules.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .leftJoin(workOrders, eq(pmSchedules.workOrderId, workOrders.id))
      .where(
        hasRange
          ? and(
              gte(pmSchedules.dueDate, fromDate!),
              lte(pmSchedules.dueDate, toDate!),
            )
          : undefined,
      )
      .orderBy(desc(pmSchedules.dueDate))
      .limit(500);

    const enriched = list.map((r) => ({
      ...r,
      derived: deriveScheduleStatus({
        dueDate: r.dueDate,
        workOrderStatus: r.woStatus,
      }),
    }));
    const completed = enriched.filter((r) => r.derived === "completed").length;
    const overdue = enriched.filter((r) => r.derived === "overdue").length;
    const rate =
      enriched.length > 0
        ? `${Math.round((completed / enriched.length) * 100)}%`
        : "100%";

    return {
      type: "pm-compliance",
      supportsDateRange: true,
      filename: hasRange
        ? `pm-compliance-${fromDate}-to-${toDate}`
        : `pm-compliance-${today}`,
      title: isAr
        ? "تقرير الالتزام بالصيانة الوقائية (ISO 13485)"
        : "Preventive Maintenance Compliance Report",
      subtitle: isAr
        ? `تدقيق جدول الصيانة الوقائية للفترة: ${rangeLabel}`
        : `ISO 13485 / Joint Commission PM audit for: ${rangeLabel}`,
      summary: [
        { label: isAr ? "إجمالي المجدول" : "Total Scheduled", value: String(enriched.length) },
        { label: tr("Completed"), value: String(completed) },
        { label: tr("Overdue"), value: String(overdue) },
        { label: isAr ? "نسبة الالتزام" : "Completion Rate", value: rate },
      ],
      columns: [
        { label: tr("Due"), width: "11%" },
        { label: tr("Client / site"), width: "20%" },
        { label: tr("Device"), width: "24%" },
        { label: tr("Template"), width: "19%" },
        { label: tr("Status"), width: "13%" },
        { label: tr("Work order"), width: "13%" },
      ],
      rows: enriched.map((r) => [
        r.dueDate,
        `${r.client} — ${r.site}`,
        `${r.manufacturer} ${r.model} (${r.serial})`,
        r.template,
        tr(r.derived.replace(/_/g, " ")),
        r.woNumber ?? "—",
      ]),
    };
  }

  if (type === "calibrations") {
    const list = await db
      .select({
        performedAt: calibrationRecords.performedAt,
        nextDueDate: calibrationRecords.nextDueDate,
        result: calibrationRecords.result,
        certNo: calibrationRecords.standardCertificateNumber,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        serial: devices.serialNumber,
        standard: referenceStandards.name,
        client: clients.name,
      })
      .from(calibrationRecords)
      .innerJoin(devices, eq(calibrationRecords.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .innerJoin(
        referenceStandards,
        eq(calibrationRecords.referenceStandardId, referenceStandards.id),
      )
      .where(
        hasRange
          ? and(
              gte(calibrationRecords.performedAt, fromDate!),
              lte(calibrationRecords.performedAt, toDate!),
            )
          : undefined,
      )
      .orderBy(desc(calibrationRecords.performedAt))
      .limit(500);

    const passed = list.filter((c) => c.result === "pass").length;
    const failed = list.filter((c) => c.result === "fail").length;

    return {
      type: "calibrations",
      supportsDateRange: true,
      filename: hasRange
        ? `calibration-traceability-${fromDate}-to-${toDate}`
        : `calibration-traceability-${today}`,
      title: isAr ? "سجل تتبع المعايرات والشهادات" : "Calibration Traceability Report",
      subtitle: isAr
        ? `سجل المعايرات وفق ISO 13485 للفترة: ${rangeLabel}`
        : `ISO 13485 metrology register for: ${rangeLabel}`,
      summary: [
        { label: isAr ? "إجمالي السجلات" : "Total Records", value: String(list.length) },
        { label: tr("Pass"), value: String(passed) },
        { label: tr("Fail"), value: String(failed) },
      ],
      columns: [
        { label: tr("Performed"), width: "11%" },
        { label: tr("Client"), width: "17%" },
        { label: tr("Device"), width: "24%" },
        { label: tr("Reference standard"), width: "18%" },
        { label: tr("Certificate"), width: "12%" },
        { label: tr("Result"), width: "8%" },
        { label: tr("Next due"), width: "10%" },
      ],
      rows: list.map((c) => [
        c.performedAt,
        c.client,
        `${c.manufacturer} ${c.model} (${c.serial})`,
        c.standard,
        c.certNo,
        tr(c.result),
        c.nextDueDate ?? "—",
      ]),
    };
  }

  if (type === "inventory") {
    const list = await db
      .select({
        name: parts.name,
        partNumber: parts.partNumber,
        manufacturer: parts.manufacturer,
        unitCostUsd: parts.unitCostUsd,
        minStock: parts.minStock,
        onHand: sql<number>`coalesce((select sum("stock_levels"."quantity")::int from "stock_levels" where "stock_levels"."part_id" = "parts"."id"), 0)`,
      })
      .from(parts)
      .orderBy(asc(parts.name))
      .limit(1000);

    const lowCount = list.filter((p) => p.onHand <= p.minStock).length;
    const totalValue = list.reduce(
      (sum, p) => sum + Number(p.unitCostUsd ?? 0) * p.onHand,
      0,
    );

    return {
      type: "inventory",
      supportsDateRange: false,
      filename: `spare-parts-inventory-${today}`,
      title: isAr
        ? "تقرير تقييم مخزون قطع الغيار والنقص"
        : "Spare Parts Valuation & Reorder Report",
      subtitle: isAr
        ? `أرصدة المخزون وتنبيهات إعادة الطلب بتاريخ ${today}`
        : `Stock on hand, reorder alerts, and inventory valuation as of ${today}`,
      summary: [
        { label: isAr ? "أصناف الكتالوج" : "Catalog SKUs", value: String(list.length) },
        { label: tr("Low stock"), value: String(lowCount) },
        {
          label: isAr ? "إجمالي القيمة" : "Total Valuation",
          value: `${totalValue.toFixed(2)} USD`,
        },
      ],
      columns: [
        { label: tr("Part"), width: "26%" },
        { label: tr("Part number"), width: "16%" },
        { label: tr("Manufacturer"), width: "16%" },
        { label: tr("On hand"), width: "9%" },
        { label: tr("Min"), width: "9%" },
        { label: tr("Unit cost"), width: "12%" },
        { label: tr("Total"), width: "12%" },
      ],
      rows: list.map((p) => {
        const val = Number(p.unitCostUsd ?? 0) * p.onHand;
        return [
          p.onHand <= p.minStock ? `${p.name} [${tr("Low stock")}]` : p.name,
          p.partNumber,
          p.manufacturer ?? "—",
          String(p.onHand),
          String(p.minStock),
          p.unitCostUsd ? `${p.unitCostUsd} USD` : "—",
          `${val.toFixed(2)} USD`,
        ];
      }),
    };
  }

  if (type === "billing") {
    const list = await db
      .select({
        number: invoices.number,
        status: invoices.status,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
        subtotalUsd: invoices.subtotalUsd,
        taxUsd: invoices.taxUsd,
        totalUsd: invoices.totalUsd,
        client: clients.name,
      })
      .from(invoices)
      .innerJoin(clients, eq(invoices.clientId, clients.id))
      .where(
        hasRange
          ? and(
              gte(invoices.createdAt, fromTs!),
              lte(invoices.createdAt, toTs!),
            )
          : undefined,
      )
      .orderBy(desc(invoices.createdAt))
      .limit(500);

    const totalPaid = list
      .filter((i) => i.status === "paid")
      .reduce((s, i) => s + Number(i.totalUsd), 0);
    const totalOpen = list
      .filter((i) => i.status === "issued")
      .reduce((s, i) => s + Number(i.totalUsd), 0);
    const overdueCount = list.filter(
      (i) => i.status === "issued" && i.dueDate && i.dueDate < today,
    ).length;

    return {
      type: "billing",
      supportsDateRange: true,
      filename: hasRange
        ? `billing-revenue-${fromDate}-to-${toDate}`
        : `billing-revenue-${today}`,
      title: isAr
        ? "تقرير الفواتير والإيرادات والمتأخرات"
        : "Billing, Revenue & Invoices Report",
      subtitle: isAr
        ? `سجل الفواتير والمستحقات للفترة: ${rangeLabel}`
        : `Invoice register and receivables summary for: ${rangeLabel}`,
      summary: [
        { label: isAr ? "إجمالي الفواتير" : "Total Invoices", value: String(list.length) },
        {
          label: isAr ? "المحصل (مدفوعة)" : "Collected (Paid)",
          value: `${totalPaid.toFixed(2)} USD`,
        },
        {
          label: isAr ? "المستحق" : "Outstanding",
          value: `${totalOpen.toFixed(2)} USD`,
        },
        { label: tr("Overdue"), value: String(overdueCount) },
      ],
      columns: [
        { label: tr("Number"), width: "14%" },
        { label: tr("Client"), width: "24%" },
        { label: tr("Issued"), width: "12%" },
        { label: tr("Due"), width: "12%" },
        { label: tr("Status"), width: "11%" },
        { label: isAr ? "الضريبة" : "Tax", width: "12%" },
        { label: tr("Total"), width: "15%" },
      ],
      rows: list.map((i) => [
        i.number ?? tr("Draft"),
        i.client,
        i.issueDate ?? "—",
        i.dueDate ?? "—",
        tr(i.status),
        `${i.taxUsd} USD`,
        `${i.totalUsd} USD`,
      ]),
    };
  }

  if (type === "technician-activity") {
    const validTechId = technicianId && isUuid(technicianId) ? technicianId : null;
    let techLabel = isAr ? "جميع الفنيين (الفريق بالكامل)" : "All Technicians (Team)";
    if (validTechId) {
      const [u] = await db
        .select({ name: users.name, email: users.email })
        .from(users)
        .where(eq(users.id, validTechId))
        .limit(1);
      if (u) techLabel = `${u.name} (${u.email})`;
    }

    const [
      woRows,
      woEventRows,
      calRows,
      ticketEventRows,
      stockRows,
      activeContractSlaRows,
    ] = await Promise.all([
        db
          .select({
            id: workOrders.id,
            deviceId: workOrders.deviceId,
            number: workOrders.number,
            type: workOrders.type,
            priority: workOrders.priority,
            status: workOrders.status,
            openedAt: workOrders.openedAt,
            closedAt: workOrders.closedAt,
            faultReport: workOrders.faultReport,
            client: clients.name,
            manufacturer: deviceModels.manufacturer,
            model: deviceModels.model,
            serial: devices.serialNumber,
            techName: users.name,
          })
          .from(workOrders)
          .innerJoin(devices, eq(workOrders.deviceId, devices.id))
          .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
          .innerJoin(sites, eq(devices.siteId, sites.id))
          .innerJoin(clients, eq(sites.clientId, clients.id))
          .innerJoin(users, eq(workOrders.assignedTechnicianId, users.id))
          .where(
            and(
              validTechId ? eq(workOrders.assignedTechnicianId, validTechId) : undefined,
              hasRange ? gte(workOrders.openedAt, fromTs!) : undefined,
              hasRange ? lte(workOrders.openedAt, toTs!) : undefined,
            ),
          )
          .orderBy(desc(workOrders.openedAt))
          .limit(200),
        db
          .select({
            workOrderId: workOrderEvents.workOrderId,
            createdAt: workOrderEvents.createdAt,
            eventType: workOrderEvents.eventType,
            fromStatus: workOrderEvents.fromStatus,
            toStatus: workOrderEvents.toStatus,
            minutes: workOrderEvents.minutes,
            note: workOrderEvents.note,
            woNumber: workOrders.number,
            client: clients.name,
            manufacturer: deviceModels.manufacturer,
            model: deviceModels.model,
            actorName: users.name,
          })
          .from(workOrderEvents)
          .innerJoin(workOrders, eq(workOrderEvents.workOrderId, workOrders.id))
          .innerJoin(devices, eq(workOrders.deviceId, devices.id))
          .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
          .innerJoin(sites, eq(devices.siteId, sites.id))
          .innerJoin(clients, eq(sites.clientId, clients.id))
          .innerJoin(users, eq(workOrderEvents.actorUserId, users.id))
          .where(
            and(
              validTechId ? eq(workOrderEvents.actorUserId, validTechId) : undefined,
              hasRange ? gte(workOrderEvents.createdAt, fromTs!) : undefined,
              hasRange ? lte(workOrderEvents.createdAt, toTs!) : undefined,
            ),
          )
          .orderBy(desc(workOrderEvents.createdAt))
          .limit(300),
        db
          .select({
            performedAt: calibrationRecords.performedAt,
            createdAt: calibrationRecords.createdAt,
            result: calibrationRecords.result,
            certNo: calibrationRecords.standardCertificateNumber,
            client: clients.name,
            manufacturer: deviceModels.manufacturer,
            model: deviceModels.model,
            serial: devices.serialNumber,
            techName: users.name,
          })
          .from(calibrationRecords)
          .innerJoin(devices, eq(calibrationRecords.deviceId, devices.id))
          .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
          .innerJoin(sites, eq(devices.siteId, sites.id))
          .innerJoin(clients, eq(sites.clientId, clients.id))
          .innerJoin(users, eq(calibrationRecords.performedByUserId, users.id))
          .where(
            and(
              validTechId ? eq(calibrationRecords.performedByUserId, validTechId) : undefined,
              hasRange ? gte(calibrationRecords.performedAt, fromDate!) : undefined,
              hasRange ? lte(calibrationRecords.performedAt, toDate!) : undefined,
            ),
          )
          .orderBy(desc(calibrationRecords.performedAt))
          .limit(200),
        db
          .select({
            createdAt: ticketEvents.createdAt,
            eventType: ticketEvents.eventType,
            body: ticketEvents.body,
            newStatus: ticketEvents.newStatus,
            ticketNumber: tickets.number,
            client: clients.name,
            authorName: users.name,
            authorRole: users.role,
          })
          .from(ticketEvents)
          .innerJoin(tickets, eq(ticketEvents.ticketId, tickets.id))
          .innerJoin(clients, eq(tickets.clientId, clients.id))
          .innerJoin(users, eq(ticketEvents.authorUserId, users.id))
          .where(
            and(
              validTechId
                ? eq(ticketEvents.authorUserId, validTechId)
                : inArray(users.role, ["technician", "service_manager", "admin"]),
              hasRange ? gte(ticketEvents.createdAt, fromTs!) : undefined,
              hasRange ? lte(ticketEvents.createdAt, toTs!) : undefined,
            ),
          )
          .orderBy(desc(ticketEvents.createdAt))
          .limit(200),
        db
          .select({
            createdAt: stockMovements.createdAt,
            type: stockMovements.type,
            quantityDelta: stockMovements.quantityDelta,
            note: stockMovements.note,
            partName: parts.name,
            partNumber: parts.partNumber,
            locationName: stockLocations.name,
            actorName: users.name,
          })
          .from(stockMovements)
          .innerJoin(parts, eq(stockMovements.partId, parts.id))
          .innerJoin(stockLocations, eq(stockMovements.locationId, stockLocations.id))
          .innerJoin(users, eq(stockMovements.actorUserId, users.id))
          .where(
            and(
              validTechId ? eq(stockMovements.actorUserId, validTechId) : undefined,
              hasRange ? gte(stockMovements.createdAt, fromTs!) : undefined,
              hasRange ? lte(stockMovements.createdAt, toTs!) : undefined,
            ),
          )
          .orderBy(desc(stockMovements.createdAt))
          .limit(200),
        db
          .select({
            deviceId: contractDevices.deviceId,
            slaResponseHours: contracts.slaResponseHours,
            slaResolutionHours: contracts.slaResolutionHours,
          })
          .from(contractDevices)
          .innerJoin(contracts, eq(contractDevices.contractId, contracts.id))
          .where(eq(contracts.status, "active")),
      ]);

    const slaByDevice = new Map<
      string,
      { responseHours: number; resolutionHours: number }
    >();
    for (const row of activeContractSlaRows) {
      if (!slaByDevice.has(row.deviceId)) {
        slaByDevice.set(row.deviceId, {
          responseHours: row.slaResponseHours,
          resolutionHours: row.slaResolutionHours,
        });
      }
    }

    const firstEventByWo = new Map<string, Date>();
    for (const ev of woEventRows) {
      const existing = firstEventByWo.get(ev.workOrderId);
      if (!existing || ev.createdAt < existing) {
        firstEventByWo.set(ev.workOrderId, ev.createdAt);
      }
    }

    const responseHoursList: number[] = [];
    for (const w of woRows) {
      const firstEv = firstEventByWo.get(w.id);
      if (firstEv) {
        responseHoursList.push(
          Math.max(0, firstEv.getTime() - w.openedAt.getTime()) /
            (1000 * 60 * 60),
        );
      }
    }
    const avgResponseHrs =
      responseHoursList.length > 0
        ? (
            responseHoursList.reduce((a, b) => a + b, 0) /
            responseHoursList.length
          ).toFixed(1)
        : "—";

    const completedWos = woRows.filter(
      (w) =>
        w.status === "resolved" ||
        w.status === "closed" ||
        w.status === "invoiced",
    );
    const completionPct =
      woRows.length > 0
        ? Math.round((completedWos.length / woRows.length) * 100)
        : 0;
    const closedWithTime = completedWos.filter((w) => w.closedAt);
    const mttrHoursList = closedWithTime.map(
      (w) =>
        Math.max(0, w.closedAt!.getTime() - w.openedAt.getTime()) /
        (1000 * 60 * 60),
    );
    const slaMetCount = closedWithTime.filter((w) => {
      const targetHrs = slaByDevice.get(w.deviceId)?.resolutionHours ?? 72;
      const elapsedHrs =
        Math.max(0, w.closedAt!.getTime() - w.openedAt.getTime()) /
        (1000 * 60 * 60);
      return elapsedHrs <= targetHrs;
    }).length;
    const slaComplianceLabel =
      closedWithTime.length > 0
        ? `${Math.round((slaMetCount / closedWithTime.length) * 100)}% (${slaMetCount}/${closedWithTime.length})`
        : "—";
    const mttrAvg =
      mttrHoursList.length > 0
        ? (
            mttrHoursList.reduce((a, b) => a + b, 0) / mttrHoursList.length
          ).toFixed(1)
        : "—";
    const totalMinutes = woEventRows.reduce((s, e) => s + (e.minutes ?? 0), 0);
    const laborLabel = isAr
      ? `${Math.floor(totalMinutes / 60)}س ${totalMinutes % 60}د`
      : `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`;
    const calPass = calRows.filter((c) => c.result === "pass").length;

    type UnifiedActivity = { sortKey: number; row: string[] };
    const timeline: UnifiedActivity[] = [
      ...woEventRows.map((e) => {
        const dt = e.createdAt.toISOString().slice(0, 16).replace("T", " ");
        const kindLabel =
          e.eventType === "time_entry"
            ? isAr
              ? "تسجيل وقت"
              : "Labor Logged"
            : e.eventType === "status_change"
              ? isAr
                ? "تحديث أمر عمل"
                : "WO Status"
              : e.eventType === "part_added"
                ? isAr
                  ? "صرف قطعة"
                  : "Part Used"
                : e.eventType === "checklist"
                  ? isAr
                    ? "قائمة فحص PM"
                    : "PM Checklist"
                  : isAr
                    ? "ملاحظة أمر عمل"
                    : "WO Note";
        const detail =
          e.eventType === "time_entry"
            ? `${e.minutes ?? 0} ${isAr ? "دقيقة" : "min"}${e.note ? ` — ${e.note}` : ""}`
            : e.eventType === "status_change"
              ? `${tr(e.fromStatus ?? "—")} → ${tr(e.toStatus ?? "—")}${e.note ? ` (${e.note})` : ""}`
              : (e.note ?? kindLabel);
        return {
          sortKey: e.createdAt.getTime(),
          row: [
            dt,
            e.actorName,
            kindLabel,
            e.woNumber,
            `${e.client} — ${e.manufacturer} ${e.model}`,
            detail.slice(0, 90),
          ],
        };
      }),
      ...calRows.map((c) => ({
        sortKey: c.createdAt.getTime(),
        row: [
          c.performedAt,
          c.techName,
          isAr ? "معايرة جهاز" : "Calibration",
          c.certNo,
          `${c.client} — ${c.manufacturer} ${c.model} (${c.serial})`,
          c.result === "pass" ? (isAr ? "ناجح" : "PASS") : isAr ? "فاشل" : "FAIL",
        ],
      })),
      ...ticketEventRows.map((te) => ({
        sortKey: te.createdAt.getTime(),
        row: [
          te.createdAt.toISOString().slice(0, 16).replace("T", " "),
          te.authorName,
          isAr ? "نشاط تذكرة" : "Ticket Action",
          te.ticketNumber,
          te.client,
          (te.body ?? (te.newStatus ? tr(te.newStatus) : te.eventType)).slice(0, 90),
        ],
      })),
      ...stockRows.map((sm) => ({
        sortKey: sm.createdAt.getTime(),
        row: [
          sm.createdAt.toISOString().slice(0, 16).replace("T", " "),
          sm.actorName,
          isAr ? "حركة مخزون" : "Stock Movement",
          sm.partNumber,
          `${sm.partName} (${sm.locationName})`,
          `${sm.quantityDelta > 0 ? `+${sm.quantityDelta}` : sm.quantityDelta} · ${tr(sm.type)}${sm.note ? ` — ${sm.note}` : ""}`.slice(0, 90),
        ],
      })),
    ].sort((a, b) => b.sortKey - a.sortKey);

    return {
      type: "technician-activity",
      supportsDateRange: true,
      filename: hasRange
        ? `technician-activity-${fromDate}-to-${toDate}`
        : `technician-activity-${today}`,
      title: isAr
        ? "تقرير نشاط وأداء الفنيين"
        : "Technician Performance & Activity Report",
      subtitle: isAr
        ? `${techLabel} · الفترة: ${rangeLabel}`
        : `${techLabel} · Period: ${rangeLabel}`,
      summary: [
        {
          label: isAr ? "أوامر العمل (مكتمل / مسند)" : "WOs (Done / Assigned)",
          value: `${completedWos.length} / ${woRows.length} (${completionPct}%)`,
        },
        {
          label: isAr ? "سرعة الرد الأولى" : "Avg First Response",
          value:
            avgResponseHrs === "—"
              ? "—"
              : isAr
                ? `${avgResponseHrs} س`
                : `${avgResponseHrs}h`,
        },
        {
          label: isAr ? "الالتزام بالـ SLA" : "SLA Compliance",
          value: slaComplianceLabel,
        },
        {
          label: isAr ? "متوسط زمن الإصلاح (MTTR)" : "MTTR",
          value: mttrAvg === "—" ? "—" : isAr ? `${mttrAvg} س` : `${mttrAvg}h`,
        },
        {
          label: isAr ? "ساعات العمل / المعايرات" : "Labor / Calibrations",
          value: `${laborLabel} · ${calPass}/${calRows.length}`,
        },
      ],
      columns: [
        { label: isAr ? "التاريخ والوقت" : "Date / Time", width: "14%" },
        { label: isAr ? "الفني" : "Technician", width: "15%" },
        { label: isAr ? "نوع النشاط" : "Activity", width: "13%" },
        { label: isAr ? "المرجع" : "Ref #", width: "12%" },
        { label: isAr ? "العميل / الجهاز" : "Client / Device", width: "22%" },
        { label: isAr ? "التفاصيل والنتيجة" : "Details & Outcome", width: "24%" },
      ],
      rows: timeline.slice(0, 400).map((t) => t.row),
    };
  }

  return null;
}

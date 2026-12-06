import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  clients,
  deviceModels,
  devices,
  sites,
  users,
  workOrderEvents,
  workOrderParts,
  workOrders,
  pmSchedules,
  pmPlans,
  pmTemplates,
  pmTemplateItems,
  pmChecklistResults,
  calibrationRecords,
  referenceStandards,
  parts as partsCatalog,
  stockLocations,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { nextStatuses, WORK_ORDER_PRIORITY_LABELS, WORK_ORDER_STATUS_LABELS } from "@/lib/work-orders";
import {
  AssignForm,
  StatusForm,
  NoteForm,
  TimeForm,
  PartForm,
  ResolutionForm,
} from "./detail-forms";
import { PmChecklistForm, PmChecklistReadonly } from "./checklist-form";

function formatUsd(value: string | null): string {
  if (!value) return "—";
  return `${Number(value).toFixed(2)} USD`;
}

export default async function WorkOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:read");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [wo] = await db
    .select({
      wo: workOrders,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      category: deviceModels.category,
      serialNumber: devices.serialNumber,
      siteName: sites.name,
      clientName: clients.name,
      technicianName: users.name,
    })
    .from(workOrders)
    .innerJoin(devices, eq(workOrders.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .leftJoin(users, eq(workOrders.assignedTechnicianId, users.id))
    .where(eq(workOrders.id, id))
    .limit(1);

  if (!wo) notFound();

  const events = await db
    .select({
      event: workOrderEvents,
      actorName: users.name,
    })
    .from(workOrderEvents)
    .leftJoin(users, eq(workOrderEvents.actorUserId, users.id))
    .where(eq(workOrderEvents.workOrderId, id))
    .orderBy(desc(workOrderEvents.createdAt));

  const parts = await db
    .select()
    .from(workOrderParts)
    .where(eq(workOrderParts.workOrderId, id))
    .orderBy(asc(workOrderParts.createdAt));

  const technicians = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.role, "technician"));

  const [catalogParts, activeLocations] = await Promise.all([
    db
      .select({
        id: partsCatalog.id,
        name: partsCatalog.name,
        partNumber: partsCatalog.partNumber,
        unitCostUsd: partsCatalog.unitCostUsd,
      })
      .from(partsCatalog)
      .orderBy(asc(partsCatalog.name)),
    db
      .select({ id: stockLocations.id, name: stockLocations.name })
      .from(stockLocations)
      .where(eq(stockLocations.active, true))
      .orderBy(asc(stockLocations.name)),
  ]);

  const partsTotal = parts.reduce(
    (sum, p) => sum + Number(p.unitCostUsd) * p.quantity,
    0,
  );
  const minutesTotal = events.reduce(
    (sum, e) => sum + (e.event.minutes ?? 0),
    0,
  );

  const canManage = await (async () => {
    const user = await requirePermission("devices:read");
    return user.role === "admin" || user.role === "service_manager";
  })();

  const woCalibrations = await db
    .select({
      id: calibrationRecords.id,
      result: calibrationRecords.result,
      performedAt: calibrationRecords.performedAt,
      standardName: referenceStandards.name,
      standardCertificateNumber: calibrationRecords.standardCertificateNumber,
    })
    .from(calibrationRecords)
    .innerJoin(
      referenceStandards,
      eq(calibrationRecords.referenceStandardId, referenceStandards.id),
    )
    .where(eq(calibrationRecords.workOrderId, id))
    .orderBy(desc(calibrationRecords.performedAt));

  // Preventive work orders carry their PM checklist: template items plus any
  // recorded results, editable until the work order closes.
  let pm: {
    templateName: string;
    templateVersion: number;
    items: { itemText: string; required: boolean }[];
    results: { itemText: string; result: "pass" | "fail" | "na"; note: string | null }[];
    editable: boolean;
  } | null = null;
  if (wo.wo.type === "preventive") {
    const [row] = await db
      .select({
        templateName: pmTemplates.name,
        templateVersion: pmTemplates.version,
        templateId: pmTemplates.id,
      })
      .from(pmSchedules)
      .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
      .innerJoin(pmTemplates, eq(pmPlans.templateId, pmTemplates.id))
      .where(eq(pmSchedules.workOrderId, id))
      .limit(1);
    if (row) {
      const [items, results] = await Promise.all([
        db
          .select({
            itemText: pmTemplateItems.itemText,
            required: pmTemplateItems.required,
          })
          .from(pmTemplateItems)
          .where(eq(pmTemplateItems.templateId, row.templateId))
          .orderBy(asc(pmTemplateItems.position)),
        db
          .select({
            itemText: pmChecklistResults.itemText,
            result: pmChecklistResults.result,
            note: pmChecklistResults.note,
          })
          .from(pmChecklistResults)
          .where(eq(pmChecklistResults.workOrderId, id)),
      ]);
      pm = {
        templateName: row.templateName,
        templateVersion: row.templateVersion,
        items,
        results,
        editable: wo.wo.status !== "closed" && wo.wo.status !== "invoiced",
      };
    }
  }

  const eventLabel = (e: typeof events[number]) => {
    switch (e.event.eventType) {
      case "status_change":
        return `Status: ${e.event.fromStatus ? WORK_ORDER_STATUS_LABELS[e.event.fromStatus] : "?"} → ${e.event.toStatus ? WORK_ORDER_STATUS_LABELS[e.event.toStatus] : "?"}`;
      case "note":
        return e.event.note ?? "";
      case "time_entry":
        return `Time: ${e.event.minutes} min${e.event.note ? ` — ${e.event.note}` : ""}`;
      case "part_added":
        return `Part: ${e.event.note ?? ""}`;
      case "assignment":
        return e.event.note ?? "Assignment";
      case "checklist":
        return e.event.note ?? "Checklist recorded";
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold text-gray-900">
          {wo.wo.number}
          <span className="ml-3 rounded bg-gray-100 px-2 py-0.5 text-sm font-normal text-gray-700">
            {WORK_ORDER_STATUS_LABELS[wo.wo.status]}
          </span>
          <span
            className={
              wo.wo.type === "preventive"
                ? "ml-2 rounded bg-indigo-50 px-2 py-0.5 text-sm font-normal text-indigo-700"
                : "ml-2 rounded bg-gray-100 px-2 py-0.5 text-sm font-normal text-gray-700"
            }
          >
            {wo.wo.type === "preventive" ? "Preventive" : "Corrective"}
          </span>
          <span className="ml-2 text-sm font-normal text-gray-500">
            Priority: {WORK_ORDER_PRIORITY_LABELS[wo.wo.priority]}
          </span>
        </h1>
        <Link
          href={`/work-orders/${id}/report`}
          target="_blank"
          className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Service report (PDF)
        </Link>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* Left: facts */}
        <div className="space-y-4 lg:col-span-1">
          <section className="rounded-lg border border-gray-200 bg-white p-4 text-sm">
            <h2 className="font-semibold text-gray-900">Device</h2>
            <p className="mt-2 text-gray-700">
              {wo.manufacturer} {wo.model}
            </p>
            <p className="text-gray-600">Serial: {wo.serialNumber}</p>
            <p className="text-gray-600">
              {wo.clientName} — {wo.siteName}
            </p>
            <h2 className="mt-4 font-semibold text-gray-900">Fault report</h2>
            <p className="mt-1 whitespace-pre-wrap text-gray-700">
              {wo.wo.faultReport}
            </p>
            <p className="mt-4 text-gray-600">
              Opened: {wo.wo.openedAt.toISOString().slice(0, 16).replace("T", " ")}
            </p>
            <p className="text-gray-600">
              Technician: {wo.technicianName ?? "Unassigned"}
            </p>
            {wo.wo.invoiceId && (
              <p className="mt-1 text-gray-600">
                Invoiced:{" "}
                <Link
                  href={`/invoices/${wo.wo.invoiceId}`}
                  className="underline hover:text-gray-900"
                >
                  view invoice
                </Link>
              </p>
            )}
          </section>

          {canManage && (
            <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-4">
              <AssignForm
                workOrderId={id}
                technicians={technicians}
                currentTechnicianId={wo.wo.assignedTechnicianId}
              />
              <StatusForm
                workOrderId={id}
                nextStatuses={nextStatuses(wo.wo.status)}
              />
            </section>
          )}

          <section className="rounded-lg border border-gray-200 bg-white p-4">
            <ResolutionForm
              workOrderId={id}
              currentNotes={wo.wo.resolutionNotes}
            />
          </section>

          {pm && (
            <section className="rounded-lg border border-gray-200 bg-white p-4">
              <h2 className="font-semibold text-gray-900">
                PM checklist: {pm.templateName} (v{pm.templateVersion})
              </h2>
              <div className="mt-3">
                {pm.editable ? (
                  <PmChecklistForm
                    workOrderId={id}
                    items={pm.items}
                    existing={pm.results}
                  />
                ) : (
                  <PmChecklistReadonly items={pm.items} results={pm.results} />
                )}
              </div>
            </section>
          )}

          {woCalibrations.length > 0 && (
            <section className="rounded-lg border border-gray-200 bg-white p-4">
              <h2 className="font-semibold text-gray-900">
                Calibrations recorded on this work order
              </h2>
              <ul className="mt-2 space-y-1 text-sm">
                {woCalibrations.map((cal) => (
                  <li key={cal.id} className="flex items-center justify-between gap-2">
                    <span className="text-gray-700">
                      {cal.performedAt} —{" "}
                      <span
                        className={
                          cal.result === "pass"
                            ? "font-medium text-green-700"
                            : "font-medium text-red-600"
                        }
                      >
                        {cal.result === "pass" ? "Pass" : "Fail"}
                      </span>
                      <span className="ml-2 text-xs text-gray-400">
                        standard {cal.standardName}, cert {cal.standardCertificateNumber}
                      </span>
                    </span>
                    <Link
                      href={`/calibrations/${cal.id}/certificate`}
                      className="text-gray-900 underline hover:text-gray-600"
                    >
                      Certificate
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {canManage && (
            <section className="rounded-lg border border-gray-200 bg-white p-4">
              <h2 className="font-semibold text-gray-900">Calibration</h2>
              <p className="mt-1 text-sm text-gray-600">
                Record a calibration performed on this device during this work
                order.
              </p>
              <Link
                href={`/calibrations/new?workOrderId=${id}`}
                className="mt-2 inline-block text-sm text-gray-900 underline hover:text-gray-600"
              >
                Record calibration for this work order
              </Link>
            </section>
          )}

          <section className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="font-semibold text-gray-900">Parts used</h2>
            {parts.length > 0 ? (
              <ul className="mt-2 text-sm text-gray-700">
                {parts.map((p) => (
                  <li key={p.id} className="flex justify-between border-b border-gray-100 py-1 last:border-0">
                    <span>
                      {p.quantity} × {p.partName}
                    </span>
                    <span>
                      {formatUsd(
                        (Number(p.unitCostUsd) * p.quantity).toFixed(2),
                      )}
                    </span>
                  </li>
                ))}
                <li className="flex justify-between pt-2 font-medium">
                  <span>Parts total</span>
                  <span>{formatUsd(partsTotal.toFixed(2))}</span>
                </li>
              </ul>
            ) : (
              <p className="mt-2 text-sm text-gray-500">No parts recorded.</p>
            )}
            {canManage && wo.wo.status !== "closed" && wo.wo.status !== "invoiced" && (
              <div className="mt-3 border-t border-gray-100 pt-3">
                <PartForm workOrderId={id} catalogParts={catalogParts} locations={activeLocations} />
              </div>
            )}
            <p className="mt-3 text-sm text-gray-600">
              Labor: {Math.floor(minutesTotal / 60)}h {minutesTotal % 60}m
            </p>
          </section>
        </div>

        {/* Right: timeline */}
        <div className="space-y-4 lg:col-span-2">
          <section className="rounded-lg border border-gray-200 bg-white p-4">
            <NoteForm workOrderId={id} />
            <div className="mt-3 border-t border-gray-100 pt-3">
              <TimeForm workOrderId={id} />
            </div>
          </section>

          <section className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="font-semibold text-gray-900">History</h2>
            <ul className="mt-3 space-y-3">
              {events.map((e) => (
                <li key={e.event.id} className="border-l-2 border-gray-200 pl-3">
                  <p className="text-sm text-gray-800">{eventLabel(e)}</p>
                  <p className="text-xs text-gray-500">
                    {e.actorName ?? "System"} ·{" "}
                    {e.event.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                  </p>
                </li>
              ))}
              {events.length === 0 && (
                <li className="text-sm text-gray-500">No events yet.</li>
              )}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

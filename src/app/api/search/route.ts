import { NextResponse } from "next/server";
import { desc, eq, ilike, or } from "drizzle-orm";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { db } from "@/db";
import {
  clients,
  deviceModels,
  devices,
  invoices,
  sites,
  tickets,
  workOrders,
} from "@/db/schema";

export type SearchResultItem = {
  id: string;
  kind: "device" | "work_order" | "ticket" | "client" | "invoice";
  title: string;
  subtitle: string;
  href: string;
};

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "client") {
    return NextResponse.json({ results: [] }, { status: 401 });
  }

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const role = session.user.role;
  const canBilling = can(role, "billing:read");

  const [deviceRows, woRows, ticketRows, clientRows, invoiceRows] =
    await Promise.all([
      db
        .select({
          id: devices.id,
          serialNumber: devices.serialNumber,
          assetTag: devices.assetTag,
          manufacturer: deviceModels.manufacturer,
          model: deviceModels.model,
          clientName: clients.name,
        })
        .from(devices)
        .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
        .innerJoin(sites, eq(devices.siteId, sites.id))
        .innerJoin(clients, eq(sites.clientId, clients.id))
        .where(
          or(
            ilike(devices.serialNumber, pattern),
            ilike(devices.assetTag, pattern),
            ilike(devices.udi, pattern),
            ilike(deviceModels.manufacturer, pattern),
            ilike(deviceModels.model, pattern),
            ilike(clients.name, pattern),
          ),
        )
        .limit(5),
      db
        .select({
          id: workOrders.id,
          number: workOrders.number,
          faultReport: workOrders.faultReport,
          status: workOrders.status,
          clientName: clients.name,
        })
        .from(workOrders)
        .innerJoin(devices, eq(workOrders.deviceId, devices.id))
        .innerJoin(sites, eq(devices.siteId, sites.id))
        .innerJoin(clients, eq(sites.clientId, clients.id))
        .where(
          or(
            ilike(workOrders.number, pattern),
            ilike(workOrders.faultReport, pattern),
            ilike(clients.name, pattern),
          ),
        )
        .orderBy(desc(workOrders.openedAt))
        .limit(5),
      db
        .select({
          id: tickets.id,
          number: tickets.number,
          title: tickets.title,
          clientName: clients.name,
        })
        .from(tickets)
        .innerJoin(clients, eq(tickets.clientId, clients.id))
        .where(
          or(
            ilike(tickets.number, pattern),
            ilike(tickets.title, pattern),
            ilike(clients.name, pattern),
          ),
        )
        .orderBy(desc(tickets.createdAt))
        .limit(5),
      db
        .select({
          id: clients.id,
          name: clients.name,
          phone: clients.phone,
        })
        .from(clients)
        .where(ilike(clients.name, pattern))
        .limit(5),
      canBilling
        ? db
            .select({
              id: invoices.id,
              number: invoices.number,
              totalUsd: invoices.totalUsd,
              clientName: clients.name,
            })
            .from(invoices)
            .innerJoin(clients, eq(invoices.clientId, clients.id))
            .where(
              or(
                ilike(invoices.number, pattern),
                ilike(clients.name, pattern),
              ),
            )
            .orderBy(desc(invoices.createdAt))
            .limit(5)
        : Promise.resolve([]),
    ]);

  const results: SearchResultItem[] = [
    ...deviceRows.map((d) => ({
      id: d.id,
      kind: "device" as const,
      title: `${d.manufacturer} ${d.model}`,
      subtitle: `S/N ${d.serialNumber}${d.assetTag ? ` · ${d.assetTag}` : ""} · ${d.clientName}`,
      href: `/devices/${d.id}`,
    })),
    ...woRows.map((w) => ({
      id: w.id,
      kind: "work_order" as const,
      title: `${w.number} — ${w.clientName}`,
      subtitle: w.faultReport.slice(0, 80),
      href: `/work-orders/${w.id}`,
    })),
    ...ticketRows.map((t) => ({
      id: t.id,
      kind: "ticket" as const,
      title: `${t.number} — ${t.title}`,
      subtitle: t.clientName,
      href: `/tickets/${t.id}`,
    })),
    ...clientRows.map((c) => ({
      id: c.id,
      kind: "client" as const,
      title: c.name,
      subtitle: c.phone ?? "",
      href: `/clients/${c.id}/edit`,
    })),
    ...invoiceRows.map((inv) => ({
      id: inv.id,
      kind: "invoice" as const,
      title: `${inv.number ?? "Draft"} — ${inv.clientName}`,
      subtitle: `${inv.totalUsd} USD`,
      href: `/invoices/${inv.id}`,
    })),
  ];

  return NextResponse.json({ results });
}

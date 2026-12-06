import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  clients,
  contractDevices,
  contracts,
  deviceModels,
  devices,
  sites,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { can } from "@/lib/rbac";
import { dueContractFees } from "@/lib/billing";
import { ContractActions } from "./contract-actions";
import { AddDeviceForm } from "./add-device-form";
import { RemoveDeviceButton } from "./remove-device-button";

export default async function ContractDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("billing:read");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [contract] = await db
    .select({
      id: contracts.id,
      clientId: contracts.clientId,
      number: contracts.number,
      title: contracts.title,
      status: contracts.status,
      startDate: contracts.startDate,
      endDate: contracts.endDate,
      billingIntervalMonths: contracts.billingIntervalMonths,
      defaultPeriodicFeeUsd: contracts.defaultPeriodicFeeUsd,
      laborRateUsd: contracts.laborRateUsd,
      notes: contracts.notes,
      clientName: clients.name,
    })
    .from(contracts)
    .innerJoin(clients, eq(contracts.clientId, clients.id))
    .where(eq(contracts.id, id))
    .limit(1);
  if (!contract) notFound();

  const covered = await db
    .select({
      id: contractDevices.id,
      deviceId: contractDevices.deviceId,
      periodicFeeUsd: contractDevices.periodicFeeUsd,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
      siteName: sites.name,
    })
    .from(contractDevices)
    .innerJoin(devices, eq(contractDevices.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(eq(contractDevices.contractId, id))
    .orderBy(asc(devices.serialNumber));

  const editable = can(user.role, "billing:write") && contract.status !== "terminated";

  const [availableDevices, dueFees] = await Promise.all([
    editable
      ? db
          .select({
            id: devices.id,
            manufacturer: deviceModels.manufacturer,
            model: deviceModels.model,
            serialNumber: devices.serialNumber,
            siteName: sites.name,
          })
          .from(devices)
          .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
          .innerJoin(sites, eq(devices.siteId, sites.id))
          .where(
            and(
              eq(sites.clientId, contract.clientId),
            ),
          )
      : Promise.resolve([]),
    contract.status === "active" ? dueContractFees(id) : Promise.resolve([]),
  ]);

  const coveredIds = new Set(covered.map((c) => c.deviceId));
  const addable = availableDevices
    .filter((d) => !coveredIds.has(d.id))
    .map((d) => ({
      id: d.id,
      label: `${d.manufacturer} ${d.model} (S/N ${d.serialNumber}) — ${d.siteName}`,
    }));

  const totalPerInterval = covered.reduce(
    (sum, c) => sum + Number(c.periodicFeeUsd),
    0,
  );

  return (
    <div>
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">
            {contract.number} — {contract.title}
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            {contract.clientName} · {contract.status} ·{" "}
            {contract.startDate}
            {contract.endDate ? ` → ${contract.endDate}` : " → open"} · billed
            every {contract.billingIntervalMonths} months
          </p>
        </div>
        <div className="flex gap-2">
          {editable && (
            <Link
              href={`/contracts/${id}/edit`}
              className="self-center text-sm text-gray-900 underline hover:text-gray-600"
            >
              Edit
            </Link>
          )}
          {can(user.role, "billing:write") && (
            <ContractActions contractId={id} status={contract.status} />
          )}
        </div>
      </div>

      <dl className="mt-4 grid max-w-2xl grid-cols-2 gap-x-8 gap-y-2 text-sm">
        <div>
          <dt className="text-gray-500">Default periodic fee</dt>
          <dd className="text-gray-900">{contract.defaultPeriodicFeeUsd} USD</dd>
        </div>
        <div>
          <dt className="text-gray-500">Labor rate override</dt>
          <dd className="text-gray-900">
            {contract.laborRateUsd
              ? `${contract.laborRateUsd} USD/hour`
              : "Default labor rate"}
          </dd>
        </div>
        <div>
          <dt className="text-gray-500">Total per interval</dt>
          <dd className="text-gray-900">{totalPerInterval.toFixed(2)} USD</dd>
        </div>
        <div>
          <dt className="text-gray-500">Covered devices</dt>
          <dd className="text-gray-900">{covered.length}</dd>
        </div>
      </dl>
      {contract.notes && (
        <p className="mt-3 max-w-2xl whitespace-pre-line text-sm text-gray-600">
          {contract.notes}
        </p>
      )}

      <h2 className="mt-6 text-sm font-semibold text-gray-900">
        Covered devices
      </h2>
      <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Device</th>
              <th className="px-4 py-3 font-medium">Site</th>
              <th className="px-4 py-3 font-medium">Fee / interval</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {covered.map((row) => (
              <tr
                key={row.id}
                className="border-b border-gray-100 last:border-0"
              >
                <td className="px-4 py-3 text-gray-900">
                  <Link
                    href={`/devices/${row.deviceId}`}
                    className="underline hover:text-gray-600"
                  >
                    {row.manufacturer} {row.model} (S/N {row.serialNumber})
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-600">{row.siteName}</td>
                <td className="px-4 py-3 text-gray-600">
                  {row.periodicFeeUsd} USD
                </td>
                <td className="px-4 py-3 text-right">
                  {editable && <RemoveDeviceButton id={row.id} />}
                </td>
              </tr>
            ))}
            {covered.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-gray-500">
                  No devices covered yet. Add at least one before activating.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editable && (
        <div className="mt-4">
          <AddDeviceForm
            contractId={id}
            devices={addable}
            defaultFee={contract.defaultPeriodicFeeUsd}
          />
        </div>
      )}

      {contract.status === "active" && (
        <>
          <h2 className="mt-6 text-sm font-semibold text-gray-900">
            Unbilled fee periods
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Fully elapsed intervals not yet covered by a non-void invoice.
            These appear in the invoice builder for {contract.clientName}.
          </p>
          <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                  <th className="px-4 py-3 font-medium">Device</th>
                  <th className="px-4 py-3 font-medium">Period</th>
                  <th className="px-4 py-3 font-medium">Fee</th>
                </tr>
              </thead>
              <tbody>
                {dueFees.map((fee, i) => (
                  <tr
                    key={`${fee.deviceId}-${fee.periodStart}-${i}`}
                    className="border-b border-gray-100 last:border-0"
                  >
                    <td className="px-4 py-3 text-gray-900">{fee.deviceLabel}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {fee.periodStart} → {fee.periodEnd}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {fee.periodicFeeUsd} USD
                    </td>
                  </tr>
                ))}
                {dueFees.length === 0 && (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-4 py-6 text-center text-gray-500"
                    >
                      Nothing due right now.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

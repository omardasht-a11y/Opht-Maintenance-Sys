import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, portalInvites, users } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { ApproveButton, InviteForm, RevokeButton } from "./portal-user-forms";

export default async function PortalUsersPage() {
  await requirePermission("users:manage");

  const clientUsers = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      clientId: users.clientId,
      approvalStatus: users.approvalStatus,
      active: users.active,
      createdAt: users.createdAt,
      clientName: clients.name,
    })
    .from(users)
    .innerJoin(clients, eq(users.clientId, clients.id))
    .where(eq(users.role, "client"))
    .orderBy(desc(users.createdAt));

  const invites = await db
    .select({
      id: portalInvites.id,
      token: portalInvites.token,
      email: portalInvites.email,
      expiresAt: portalInvites.expiresAt,
      usedAt: portalInvites.usedAt,
      clientName: clients.name,
    })
    .from(portalInvites)
    .innerJoin(clients, eq(portalInvites.clientId, clients.id))
    .orderBy(desc(portalInvites.createdAt));

  const clientOptions = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .orderBy(clients.name);

  const pending = clientUsers.filter((u) => u.approvalStatus === "pending");
  const active = clientUsers.filter((u) => u.approvalStatus === "approved");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-lg font-semibold text-gray-900">Portal users</h1>
        <p className="mt-1 text-sm text-gray-600">
          Client portal accounts. Self-registrations without an invite start as
          pending and cannot sign in until approved. Invited sign-ups (via an
          invite link) are approved automatically.
        </p>
      </div>

      <section>
        <h2 className="text-sm font-medium text-gray-900">
          Pending approval ({pending.length})
        </h2>
        <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Registered</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {pending.map((u) => (
                <tr key={u.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-3 text-gray-900">{u.name}</td>
                  <td className="px-4 py-3 text-gray-600">{u.email}</td>
                  <td className="px-4 py-3 text-gray-600">{u.clientName}</td>
                  <td className="px-4 py-3 text-gray-600">
                    {u.createdAt.toISOString().slice(0, 10)}
                  </td>
                  <td className="px-4 py-3">
                    <ApproveButton
                      userId={u.id}
                      needsClient={!u.clientId}
                      clientOptions={clientOptions}
                    />
                  </td>
                </tr>
              ))}
              {pending.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                    Nothing waiting for approval.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-sm font-medium text-gray-900">
          Approved portal users ({active.length})
        </h2>
        <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {active.map((u) => (
                <tr key={u.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-3 text-gray-900">{u.name}</td>
                  <td className="px-4 py-3 text-gray-600">{u.email}</td>
                  <td className="px-4 py-3 text-gray-600">{u.clientName}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded px-2 py-0.5 text-xs ${u.active ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}
                    >
                      {u.active ? "Active" : "Deactivated"}
                    </span>
                  </td>
                </tr>
              ))}
              {active.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-gray-500">
                    No portal users yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="text-sm font-medium text-gray-900">Create invite</h2>
          <p className="mt-1 text-xs text-gray-500">
            Send the generated link to the client. Anyone registering through it
            joins that client organization and is approved immediately.
          </p>
          <InviteForm clientOptions={clientOptions} />
        </div>
        <div>
          <h2 className="text-sm font-medium text-gray-900">Invites</h2>
          <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                  <th className="px-4 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {invites.map((i) => {
                  const used = i.usedAt !== null;
                  const expired = !used && i.expiresAt.getTime() < Date.now();
                  return (
                    <tr key={i.id} className="border-b border-gray-100 last:border-0">
                      <td className="px-4 py-3 text-gray-600">{i.clientName}</td>
                      <td className="px-4 py-3 text-gray-600">{i.email ?? "—"}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded px-2 py-0.5 text-xs ${
                            used
                              ? "bg-gray-100 text-gray-600"
                              : expired
                                ? "bg-red-50 text-red-700"
                                : "bg-green-50 text-green-700"
                          }`}
                        >
                          {used ? "Used" : expired ? "Expired" : "Open"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {!used && !expired && <RevokeButton inviteId={i.id} />}
                      </td>
                    </tr>
                  );
                })}
                {invites.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-gray-500">
                      No invites yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

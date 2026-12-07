import { desc, ne } from "drizzle-orm";
import { Users } from "lucide-react";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  CreateStaffUserForm,
  ResetPasswordInline,
  StaffPhoneInput,
  StaffRoleSelect,
  ToggleActiveButton,
} from "./user-forms";

export default async function StaffUsersPage() {
  const [actor, { locale, tr }] = await Promise.all([
    requirePermission("users:manage"),
    getI18n(),
  ]);
  const isAr = locale === "ar";

  const staff = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      role: users.role,
      active: users.active,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(ne(users.role, "client"))
    .orderBy(desc(users.createdAt));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff users"
        description="Manage internal accounts (Admins, Service Managers, and Biomedical Technicians)."
      />

      <CreateStaffUserForm />

      <Card>
        {staff.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Name")}</th>
                  <th className="px-5 py-3 text-start">{tr("Email")}</th>
                  <th className="px-5 py-3 text-start">
                    {isAr ? "واتساب / الهاتف" : "WhatsApp / Phone"}
                  </th>
                  <th className="px-5 py-3 text-start">{tr("Role")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-start">{tr("Created")}</th>
                  <th className="px-5 py-3 text-start">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((u) => (
                  <tr key={u.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {u.name}
                      {u.id === actor.id && (
                        <StatusBadge
                          label="You"
                          tone="teal"
                          dot={false}
                          className="ms-2"
                        />
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{u.email}</td>
                    <td className="px-5 py-3.5">
                      <StaffPhoneInput userId={u.id} currentPhone={u.phone} />
                    </td>
                    <td className="px-5 py-3.5">
                      <StaffRoleSelect
                        userId={u.id}
                        currentRole={
                          u.role as "admin" | "service_manager" | "technician"
                        }
                      />
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={u.active ? "Active" : "Inactive"}
                        tone={u.active ? "success" : "danger"}
                      />
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-500">
                      {u.createdAt.toISOString().slice(0, 10)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <ToggleActiveButton
                          userId={u.id}
                          active={u.active}
                          disabled={u.id === actor.id}
                        />
                        <ResetPasswordInline userId={u.id} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No staff users found"
          />
        )}
      </Card>
    </div>
  );
}

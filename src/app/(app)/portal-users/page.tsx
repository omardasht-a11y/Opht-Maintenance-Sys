import { desc, eq } from "drizzle-orm";
import { UserCheck, MailPlus, ShieldAlert } from "lucide-react";
import { db } from "@/db";
import { clients, portalInvites, users } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  ApproveButton,
  CopyInviteButton,
  InviteForm,
  RevokeButton,
} from "./portal-user-forms";

function resolveAppBaseUrl(): string {
  const configured = process.env.AUTH_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return "https://opht-maintenance-sys.vercel.app";
}

export default async function PortalUsersPage() {
  await requirePermission("users:manage");
  const { locale, t } = await getI18n();
  const isAr = locale === "ar";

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
    .leftJoin(clients, eq(users.clientId, clients.id))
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
    <div className="space-y-6">
      <PageHeader
        title={t("page.portalUsers.title")}
        subtitle={t("page.portalUsers.subtitle")}
        badge={
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-600">
            {active.length} {isAr ? "نشط" : "approved"}
          </span>
        }
      />

      {/* Pending approvals */}
      <Card>
        <CardHeader
          title={
            isAr
              ? `بانتظار الموافقة (${pending.length})`
              : `Pending approval (${pending.length})`
          }
          description={
            isAr
              ? "حسابات التسجيل الذاتي تتطلب الموافقة قبل تسجيل الدخول."
              : "Self-registered portal accounts require approval before signing in."
          }
        />
        {pending.length === 0 ? (
          <EmptyState
            icon={<ShieldAlert className="h-5 w-5" />}
            title={
              isAr ? "لا توجد طلبات بانتظار الموافقة" : "Nothing waiting for approval"
            }
            description={
              isAr
                ? "جميع طلبات التسجيل الحالية تمت مراجعتها."
                : "All client registration requests have been reviewed."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-start text-xs font-medium uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 text-start">{isAr ? "الاسم" : "Name"}</th>
                  <th className="px-4 py-3 text-start">{isAr ? "البريد الإلكتروني" : "Email"}</th>
                  <th className="px-4 py-3 text-start">{isAr ? "العميل" : "Client"}</th>
                  <th className="px-4 py-3 text-start">{isAr ? "تاريخ التسجيل" : "Registered"}</th>
                  <th className="px-4 py-3 text-end">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pending.map((u) => (
                  <tr key={u.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {u.name}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {u.email}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {u.clientName ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {u.createdAt.toISOString().slice(0, 10)}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <ApproveButton
                        userId={u.id}
                        needsClient={!u.clientId}
                        clientOptions={clientOptions}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Approved portal users */}
      <Card>
        <CardHeader
          title={
            isAr
              ? `مستخدمو البوابة المعتمدون (${active.length})`
              : `Approved portal users (${active.length})`
          }
        />
        {active.length === 0 ? (
          <EmptyState
            icon={<UserCheck className="h-5 w-5" />}
            title={isAr ? "لا يوجد مستخدمون بعد" : "No portal users yet"}
            description={
              isAr
                ? "أنشئ رمز دعوة أدناه لإضافة مستخدمي العيادات والمستشفيات."
                : "Generate an invite link below to onboard clinic and hospital contacts."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-start text-xs font-medium uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 text-start">{isAr ? "الاسم" : "Name"}</th>
                  <th className="px-4 py-3 text-start">{isAr ? "البريد الإلكتروني" : "Email"}</th>
                  <th className="px-4 py-3 text-start">{isAr ? "العميل" : "Client"}</th>
                  <th className="px-4 py-3 text-start">{t("common.status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {active.map((u) => (
                  <tr key={u.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {u.name}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {u.email}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {u.clientName ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={
                          u.active
                            ? t("common.active")
                            : isAr
                              ? "معطّل"
                              : "Deactivated"
                        }
                        tone={u.active ? "success" : "danger"}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Invites */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <div className="mb-4 flex items-center gap-2">
            <MailPlus className="h-4 w-4 text-[#0F766E]" />
            <h2 className="text-sm font-semibold text-slate-900">
              {isAr ? "إنشاء رابط دعوة" : "Create invite"}
            </h2>
          </div>
          <p className="mb-4 text-xs text-slate-500">
            {isAr
              ? "أرسل الرابط للعميل؛ أي شخص يسجل من خلاله ينضم لمؤسسة العميل ويُعتمد تلقائياً."
              : "Send the generated link to the client. Anyone registering through it joins that client organization and is approved immediately."}
          </p>
          <InviteForm clientOptions={clientOptions} />
        </Card>

        <Card>
          <CardHeader
            title={isAr ? `الدعوات (${invites.length})` : `Invites (${invites.length})`}
          />
          {invites.length === 0 ? (
            <EmptyState
              icon={<MailPlus className="h-5 w-5" />}
              title={isAr ? "لا توجد دعوات بعد" : "No invites yet"}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-start text-xs font-medium uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 text-start">{isAr ? "العميل" : "Client"}</th>
                    <th className="px-4 py-3 text-start">{isAr ? "البريد الإلكتروني" : "Email"}</th>
                    <th className="px-4 py-3 text-start">{t("common.status")}</th>
                    <th className="px-4 py-3 text-end">{t("common.actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invites.map((i) => {
                    const used = i.usedAt !== null;
                    const expired = !used && i.expiresAt.getTime() < Date.now();
                    return (
                      <tr key={i.id} className="transition hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {i.clientName}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {i.email ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            label={
                              used
                                ? isAr
                                  ? "مستخدم"
                                  : "Used"
                                : expired
                                  ? t("status.expired")
                                  : t("status.open")
                            }
                            tone={used ? "neutral" : expired ? "danger" : "success"}
                          />
                        </td>
                        <td className="px-4 py-3 text-end">
                          {!used && !expired && (
                            <div className="inline-flex items-center gap-2">
                              <CopyInviteButton
                                inviteUrl={`${resolveAppBaseUrl()}/register?invite=${i.token}`}
                              />
                              <RevokeButton inviteId={i.id} />
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

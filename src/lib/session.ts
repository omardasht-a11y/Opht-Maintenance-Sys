import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { clients, type UserRole } from "@/db/schema";
import { isUuid } from "@/lib/db-errors";
import { assertCan, type Permission } from "@/lib/rbac";

export const PORTAL_PREVIEW_CLIENT_COOKIE = "opht-portal-client-id";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  clientId: string | null;
};

export type PortalSessionUser = SessionUser & {
  clientId: string;
  isStaffPreview: boolean;
};

/** For server components and actions: returns the user or redirects to login. */
export async function requireUser(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return {
    id: session.user.id,
    name: session.user.name ?? "",
    email: session.user.email ?? "",
    role: session.user.role as UserRole,
    clientId: session.user.clientId ?? null,
  };
}

/** For server actions: throws instead of redirecting so callers can handle it. */
export async function requirePermission(
  permission: Permission,
): Promise<SessionUser> {
  const user = await requireUser();
  assertCan(user.role, permission);
  return user;
}

/**
 * For staff-only pages and actions (tickets, admin): any role except the
 * client portal role. Client users are redirected to their portal.
 */
export async function requireStaffUser(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role === "client") redirect("/portal");
  return user;
}

/**
 * For client portal pages and actions:
 * - Client users are strictly locked to their own organization (`user.clientId`).
 * - Admins and Service Managers can open and preview the Client Portal for any
 *   registered client organization (selected via cookie, defaulting to the first client).
 */
export async function requirePortalUser(): Promise<PortalSessionUser> {
  const user = await requireUser();

  if (user.role === "client") {
    if (!user.clientId) redirect("/");
    return { ...user, clientId: user.clientId, isStaffPreview: false };
  }

  if (user.role === "admin" || user.role === "service_manager") {
    const store = await cookies();
    const preferredId = store.get(PORTAL_PREVIEW_CLIENT_COOKIE)?.value;

    if (preferredId && isUuid(preferredId)) {
      const [match] = await db
        .select({ id: clients.id })
        .from(clients)
        .where(eq(clients.id, preferredId))
        .limit(1);
      if (match) {
        return { ...user, clientId: match.id, isStaffPreview: true };
      }
    }

    const [firstClient] = await db
      .select({ id: clients.id })
      .from(clients)
      .orderBy(asc(clients.name))
      .limit(1);

    if (!firstClient) redirect("/clients/new");
    return { ...user, clientId: firstClient.id, isStaffPreview: true };
  }

  redirect("/");
}

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { assertCan, type Permission } from "@/lib/rbac";
import type { UserRole } from "@/db/schema";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  clientId: string | null;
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
export async function requirePermission(permission: Permission): Promise<SessionUser> {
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
 * For client portal pages and actions: requires a signed-in client user
 * whose organization is known. Staff are redirected to the staff app.
 */
export async function requirePortalUser(): Promise<SessionUser & { clientId: string }> {
  const user = await requireUser();
  if (user.role !== "client" || !user.clientId) redirect("/");
  return user as SessionUser & { clientId: string };
}

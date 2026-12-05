import type { UserRole } from "@/db/schema";

/**
 * Role-based access control. Every server action re-checks permissions here;
 * middleware only gates routes. Deny by default.
 */

export type Permission =
  | "clients:read"
  | "clients:write"
  | "sites:read"
  | "sites:write"
  | "devices:read"
  | "devices:write"
  | "billing:read"
  | "billing:write"
  | "portal:access"
  | "users:manage"
  | "audit:read";

const MATRIX: Record<UserRole, Permission[]> = {
  admin: [
    "clients:read",
    "clients:write",
    "sites:read",
    "sites:write",
    "devices:read",
    "devices:write",
    "billing:read",
    "billing:write",
    "users:manage",
    "audit:read",
  ],
  service_manager: [
    "clients:read",
    "clients:write",
    "sites:read",
    "sites:write",
    "devices:read",
    "devices:write",
    "billing:read",
    "billing:write",
  ],
  technician: [
    "clients:read",
    "clients:write",
    "sites:read",
    "sites:write",
    "devices:read",
    "devices:write",
  ],
  // Client portal users: the portal only, always scoped to their own
  // client organization (enforced by clientId filters in every portal query).
  client: ["portal:access"],
};

export function can(role: UserRole, permission: Permission): boolean {
  return MATRIX[role]?.includes(permission) ?? false;
}

export function assertCan(role: UserRole, permission: Permission): void {
  if (!can(role, permission)) {
    throw new Error(`Forbidden: role "${role}" lacks permission "${permission}"`);
  }
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  service_manager: "Service Manager",
  technician: "Technician",
  client: "Client",
};

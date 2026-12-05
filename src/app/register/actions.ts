"use server";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { portalInvites, users } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().email("A valid email is required").max(255),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  invite: z.string().trim().max(64).optional(),
});

export async function registerPortalUser(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { name, email, password, invite } = parsed.data;

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);
  if (existing) {
    return { error: "An account with this email already exists." };
  }

  // Resolve the invite, if any. A valid invite places the user in the
  // invited organization and approves them immediately; without one the
  // account starts pending with no organization until an admin assigns one.
  let inviteRow: typeof portalInvites.$inferSelect | null = null;
  if (invite && invite.length > 0) {
    const [row] = await db
      .select()
      .from(portalInvites)
      .where(and(eq(portalInvites.token, invite), isNull(portalInvites.usedAt)))
      .limit(1);
    if (!row) {
      return { error: "This invite link is invalid or has already been used." };
    }
    if (row.expiresAt.getTime() < Date.now()) {
      return { error: "This invite link has expired. Ask for a new one." };
    }
    if (row.email && row.email.toLowerCase() !== email.toLowerCase()) {
      return {
        error: "This invite is restricted to a different email address.",
      };
    }
    inviteRow = row;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const [created] = await db
    .insert(users)
    .values({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: "client",
      clientId: inviteRow?.clientId ?? null,
      approvalStatus: inviteRow ? "approved" : "pending",
    })
    .returning({ id: users.id });

  if (inviteRow) {
    await db
      .update(portalInvites)
      .set({ usedAt: new Date() })
      .where(eq(portalInvites.id, inviteRow.id));
  }

  await recordAudit({
    actor: null,
    action: "create",
    entity: "users",
    entityId: created.id,
    newValues: scrub({
      role: "client",
      selfRegistered: true,
      invited: Boolean(inviteRow),
      approvalStatus: inviteRow ? "approved" : "pending",
    }),
    ipAddress: await clientIp(),
  });

  return {
    success: inviteRow
      ? "Account created. You can sign in to the client portal now."
      : "Account created. An administrator must approve it before you can sign in.",
  };
}

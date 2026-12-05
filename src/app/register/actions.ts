"use server";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { portalInvites, users } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { DomainError, getPgErrorCode, mapActionError } from "@/lib/db-errors";
import { checkRateLimit } from "@/lib/rate-limit";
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
  const ip = await clientIp();
  const ipLimit = checkRateLimit(`register:ip:${ip ?? "unknown"}`, {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!ipLimit.allowed) {
    return {
      error: `Too many registration attempts. Try again in ${ipLimit.retryAfterSec}s.`,
    };
  }

  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { name, email, password, invite } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  // Pre-validate invite before spending CPU on bcrypt.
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
    if (row.email && row.email.toLowerCase() !== normalizedEmail) {
      return {
        error: "This invite is restricted to a different email address.",
      };
    }
  }

  const passwordHash = await bcrypt.hash(password, 12);

  let created: { id: string; invited: boolean };
  try {
    created = await db.transaction(async (tx) => {
      let claimedClientId: string | null = null;
      let invited = false;

      if (invite && invite.length > 0) {
        // Atomically claim the single-use invite inside the transaction so
        // concurrent requests with the same token can never both succeed.
        const [claimed] = await tx
          .update(portalInvites)
          .set({ usedAt: new Date() })
          .where(
            and(
              eq(portalInvites.token, invite),
              isNull(portalInvites.usedAt),
              gt(portalInvites.expiresAt, new Date()),
            ),
          )
          .returning({
            id: portalInvites.id,
            clientId: portalInvites.clientId,
            email: portalInvites.email,
          });

        if (!claimed) {
          throw new DomainError(
            "This invite link is invalid, expired, or has already been used.",
          );
        }
        if (claimed.email && claimed.email.toLowerCase() !== normalizedEmail) {
          throw new DomainError(
            "This invite is restricted to a different email address.",
          );
        }
        claimedClientId = claimed.clientId;
        invited = true;
      }

      const [user] = await tx
        .insert(users)
        .values({
          name,
          email: normalizedEmail,
          passwordHash,
          role: "client",
          clientId: claimedClientId,
          approvalStatus: invited ? "approved" : "pending",
        })
        .returning({ id: users.id });

      return { id: user.id, invited };
    });
  } catch (error) {
    // Avoid disclosing whether an email is already registered on open signup.
    if (getPgErrorCode(error) === "23505") {
      return {
        error:
          "Unable to create an account with those details. If you already have an account, sign in instead.",
      };
    }
    return { error: mapActionError(error) };
  }

  await recordAudit({
    actor: null,
    action: "create",
    entity: "users",
    entityId: created.id,
    newValues: scrub({
      role: "client",
      selfRegistered: true,
      invited: created.invited,
      approvalStatus: created.invited ? "approved" : "pending",
    }),
    ipAddress: ip,
  });

  return {
    success: created.invited
      ? "Account created. You can sign in to the client portal now."
      : "Account created. An administrator must approve it before you can sign in.",
  };
}

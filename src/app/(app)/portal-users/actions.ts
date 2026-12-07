"use server";

import { z } from "zod";
import { randomBytes } from "crypto";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { portalInvites, users } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { sendEmail } from "@/lib/email";
import type { ActionState } from "@/lib/form-state";

function resolveAppBaseUrl(): string {
  const configured = process.env.AUTH_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return "https://opht-maintenance-sys.vercel.app";
}

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

export async function approvePortalUser(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("users:manage");

  const userId = z.string().uuid().safeParse(formData.get("userId"));
  if (!userId.success) return { error: "Invalid user." };

  const [target] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId.data))
    .limit(1);
  if (!target) return { error: "User not found." };
  if (target.role !== "client") {
    return { error: "Only client portal users need approval." };
  }

  // Self-registrations without an invite have no organization yet; the admin
  // picks one at approval time.
  let clientId = target.clientId;
  if (!clientId) {
    const parsedClientId = z.string().uuid().safeParse(formData.get("clientId"));
    if (!parsedClientId.success) {
      return { error: "Choose the client organization for this user." };
    }
    clientId = parsedClientId.data;
  }

  await db
    .update(users)
    .set({ clientId, approvalStatus: "approved", updatedAt: new Date() })
    .where(eq(users.id, target.id));

  await recordAudit({
    actor: user,
    action: "activate",
    entity: "users",
    entityId: target.id,
    oldValues: { approvalStatus: target.approvalStatus },
    newValues: { approvalStatus: "approved" },
    ipAddress: await clientIp(),
  });

  revalidatePath("/portal-users");
  return { success: `${target.email} can now sign in to the portal.` };
}

const inviteSchema = z.object({
  clientId: z.string().uuid("Client is required"),
  email: z
    .string()
    .trim()
    .email()
    .optional()
    .or(z.literal("")),
  expires_in_days: z.coerce.number().int().min(1).max(90).default(14),
});

export async function createPortalInvite(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("users:manage");

  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(
    Date.now() + parsed.data.expires_in_days * 24 * 60 * 60 * 1000,
  );

  const [invite] = await db
    .insert(portalInvites)
    .values({
      token,
      clientId: parsed.data.clientId,
      email: parsed.data.email || null,
      createdBy: user.id,
      expiresAt,
    })
    .returning({ id: portalInvites.id });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "portal_invites",
    entityId: invite.id,
    newValues: scrub({
      clientId: parsed.data.clientId,
      email: parsed.data.email || null,
      expiresAt: expiresAt.toISOString(),
    }),
    ipAddress: await clientIp(),
  });

  const inviteUrl = `${resolveAppBaseUrl()}/register?invite=${token}`;

  if (parsed.data.email) {
    await sendEmail({
      to: parsed.data.email,
      subject: "Client Portal Invitation — دعوة لبوابة العملاء",
      text: [
        "You have been invited to join the Opht Maintenance Sys Client Portal.",
        `Complete your registration here (valid for ${parsed.data.expires_in_days} days):`,
        inviteUrl,
        "",
        "----------------------------------------",
        "",
        "تمت دعوتك للانضمام إلى بوابة عملاء نظام صيانة أجهزة العيون.",
        `أكمل التسجيل عبر الرابط التالي (صالح لمدة ${parsed.data.expires_in_days} يوم):`,
        inviteUrl,
      ].join("\n"),
    });
  }

  revalidatePath("/portal-users");
  return {
    success: `Invite created: ${inviteUrl} (valid for ${parsed.data.expires_in_days} days)`,
  };
}

export async function revokePortalInvite(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("users:manage");

  const inviteId = z.string().uuid().safeParse(formData.get("inviteId"));
  if (!inviteId.success) return { error: "Invalid invite." };

  const [invite] = await db
    .select()
    .from(portalInvites)
    .where(eq(portalInvites.id, inviteId.data))
    .limit(1);
  if (!invite) return { error: "Invite not found." };
  if (invite.usedAt) return { error: "Invite was already used." };

  await db
    .update(portalInvites)
    .set({ expiresAt: new Date() })
    .where(eq(portalInvites.id, invite.id));

  await recordAudit({
    actor: user,
    action: "update",
    entity: "portal_invites",
    entityId: invite.id,
    newValues: { revoked: true },
    ipAddress: await clientIp(),
  });

  revalidatePath("/portal-users");
  return { success: "Invite revoked." };
}

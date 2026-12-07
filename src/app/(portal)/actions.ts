"use server";

import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  attachments,
  devices,
  sites,
  ticketEvents,
  ticketStatusEnum,
  tickets,
} from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePortalUser } from "@/lib/session";
import { canTransition, TICKET_STATUS_LABELS } from "@/lib/tickets";
import {
  emailClientTicketConfirmation,
  emailStaffNewTicket,
} from "@/lib/ticket-emails";
import { nextTicketNumber } from "@/lib/wo-number";
import {
  buildObjectKey,
  headObject,
  isAllowedMediaType,
  MAX_PHOTOS_PER_TICKET,
  MAX_VIDEO_UPLOAD_BYTES,
  maxBytesForType,
  presignUpload,
  storageConfigured,
} from "@/lib/storage";
import { mapActionError } from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

// ---------------------------------------------------------------------------
// Photo upload: two-step presigned flow. Step 1 asks the server for a
// short-lived presigned PUT URL; the browser uploads the bytes straight to
// B2. Step 2 (createPortalTicket / addPortalComment) records the metadata
// only after the server confirms the object really exists in the bucket.
// ---------------------------------------------------------------------------

const uploadRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z.string().trim().min(1).max(100),
  sizeBytes: z.coerce.number().int().min(1).max(MAX_VIDEO_UPLOAD_BYTES),
});

export async function requestPhotoUpload(
  fileName: string,
  contentType: string,
  sizeBytes: number,
): Promise<{ objectKey: string; uploadUrl: string } | { error: string }> {
  const user = await requirePortalUser();

  if (!storageConfigured()) {
    return { error: "Media uploads are not configured on this server." };
  }

  const parsed = uploadRequestSchema.safeParse({
    fileName,
    contentType,
    sizeBytes,
  });
  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        `File exceeds the maximum allowed upload size.`,
    };
  }
  const cleanType = parsed.data.contentType.split(";")[0]?.trim() ?? "";
  if (!isAllowedMediaType(cleanType)) {
    return {
      error:
        "Only JPEG, PNG, WebP, HEIC images or MP4, WebM, MOV videos are allowed.",
    };
  }
  const limit = maxBytesForType(cleanType);
  if (parsed.data.sizeBytes > limit) {
    return {
      error: `File exceeds the ${Math.round(limit / 1024 / 1024)} MB limit for this media type.`,
    };
  }

  const objectKey = buildObjectKey(`tickets/${user.clientId}`, parsed.data.fileName);
  const uploadUrl = await presignUpload(
    objectKey,
    cleanType,
    parsed.data.sizeBytes,
  );
  return { objectKey, uploadUrl };
}

type PhotoMeta = {
  fileName: string;
  objectKey: string;
  contentType: string;
  sizeBytes: number;
};

function parsePhotos(raw: FormDataEntryValue | null): PhotoMeta[] | null {
  if (typeof raw !== "string" || raw.length === 0) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const photos: PhotoMeta[] = [];
    for (const item of parsed) {
      if (
        typeof item !== "object" ||
        item === null ||
        typeof (item as PhotoMeta).fileName !== "string" ||
        typeof (item as PhotoMeta).objectKey !== "string" ||
        typeof (item as PhotoMeta).contentType !== "string" ||
        typeof (item as PhotoMeta).sizeBytes !== "number"
      ) {
        return null;
      }
      photos.push(item as PhotoMeta);
    }
    return photos;
  } catch {
    return null;
  }
}

async function verifyAndRecordPhotos(
  ticketId: string,
  clientId: string,
  uploadedBy: string,
  photos: PhotoMeta[],
): Promise<string | null> {
  if (photos.length === 0) return null;
  if (!storageConfigured()) {
    return "Photo uploads are not configured on this server.";
  }
  if (photos.length > MAX_PHOTOS_PER_TICKET) {
    return `A ticket can carry at most ${MAX_PHOTOS_PER_TICKET} photos.`;
  }
  const expectedPrefix = `tickets/${clientId}/`;
  for (const photo of photos) {
    // Only keys generated for THIS client organization are accepted.
    if (!photo.objectKey.startsWith(expectedPrefix) || photo.objectKey.includes("..")) {
      return "Invalid upload reference.";
    }
    const [alreadyUsed] = await db
      .select({ id: attachments.id })
      .from(attachments)
      .where(eq(attachments.objectKey, photo.objectKey))
      .limit(1);
    if (alreadyUsed) {
      return "Upload reference was already attached to another record.";
    }

    const head = await headObject(photo.objectKey);
    if (!head.exists) {
      return `"${photo.fileName}" did not reach storage. Please try again.`;
    }
    const verifiedType = head.contentType?.split(";")[0]?.trim() ?? "";
    if (!isAllowedMediaType(verifiedType)) {
      return `"${photo.fileName}" is not an allowed image or video type.`;
    }
    const maxBytes = maxBytesForType(verifiedType);
    if (head.contentLength <= 0 || head.contentLength > maxBytes) {
      return `"${photo.fileName}" is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`;
    }

    await db.insert(attachments).values({
      kind: "ticket",
      entityId: ticketId,
      fileName: photo.fileName.slice(0, 255),
      objectKey: photo.objectKey,
      contentType: verifiedType,
      sizeBytes: head.contentLength,
      uploadedBy,
    });
  }
  return null;
}

// ---------------------------------------------------------------------------
// Ticket creation
// ---------------------------------------------------------------------------

const createTicketSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string().trim().min(1, "Description is required").max(5000),
  deviceId: z.string().uuid("Please select the affected device"),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
});

export async function createPortalTicket(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePortalUser();

  const parsed = createTicketSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const photos = parsePhotos(formData.get("photos"));
  if (photos === null) {
    return { error: "Invalid photo data. Please try again." };
  }

  // Device is required and must belong to the client organization's own sites.
  const [device] = await db
    .select({ id: devices.id })
    .from(devices)
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(
      and(eq(devices.id, parsed.data.deviceId), eq(sites.clientId, user.clientId)),
    )
    .limit(1);
  if (!device) return { error: "Device not found in your organization." };
  const deviceId = device.id;

  let ticket: { id: string; number: string };
  try {
    ticket = await db.transaction(async (tx) => {
      const number = await nextTicketNumber(tx);
      const [created] = await tx
        .insert(tickets)
        .values({
          number,
          clientId: user.clientId,
          clientUserId: user.id,
          deviceId,
          title: parsed.data.title,
          description: parsed.data.description,
          priority: parsed.data.priority,
          status: "open",
        })
        .returning({ id: tickets.id, number: tickets.number });

      await tx.insert(ticketEvents).values({
        ticketId: created.id,
        authorUserId: user.id,
        eventType: "created",
        body: "Ticket submitted through the client portal.",
      });

      return created;
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

  const photoError = await verifyAndRecordPhotos(
    ticket.id,
    user.clientId,
    user.id,
    photos,
  );
  if (photoError) {
    // The ticket exists; surface the photo problem but keep the ticket.
    await db.insert(ticketEvents).values({
      ticketId: ticket.id,
      authorUserId: user.id,
      eventType: "comment",
      body: `Photo upload problem: ${photoError}`,
    });
  }

  await recordAudit({
    actor: user,
    action: "create",
    entity: "tickets",
    entityId: ticket.id,
    newValues: scrub({
      number: ticket.number,
      title: parsed.data.title,
      priority: parsed.data.priority,
      photos: photos.length,
    }),
    ipAddress: await clientIp(),
  });

  // Notifications (best-effort, never block the ticket).
  await emailStaffNewTicket({
    ticketNumber: ticket.number,
    clientName: user.name,
    title: parsed.data.title,
    priority: parsed.data.priority,
  });
  await emailClientTicketConfirmation({
    to: user.email,
    ticketNumber: ticket.number,
    title: parsed.data.title,
  });

  revalidatePath("/portal/tickets");
  return { success: ticket.number };
}

// ---------------------------------------------------------------------------
// Comments and status changes from the portal
// ---------------------------------------------------------------------------

const portalCommentSchema = z.object({
  ticketId: z.string().uuid(),
  body: z.string().trim().min(1, "Comment cannot be empty").max(5000),
});

export async function addPortalTicketComment(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePortalUser();

  const parsed = portalCommentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const [ticket] = await db
    .select()
    .from(tickets)
    .where(
      and(eq(tickets.id, parsed.data.ticketId), eq(tickets.clientId, user.clientId)),
    )
    .limit(1);
  if (!ticket) return { error: "Ticket not found." };

  await db.insert(ticketEvents).values({
    ticketId: ticket.id,
    authorUserId: user.id,
    eventType: "comment",
    body: parsed.data.body,
  });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "ticket_event",
    entityId: ticket.id,
    newValues: scrub({ eventType: "comment", via: "portal" }),
    ipAddress: await clientIp(),
  });

  revalidatePath(`/portal/tickets/${ticket.id}`);
  return { success: "Comment added." };
}

const portalStatusSchema = z.object({
  ticketId: z.string().uuid(),
  status: z.enum(ticketStatusEnum.enumValues),
});

export async function changePortalTicketStatus(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePortalUser();

  const parsed = portalStatusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const [ticket] = await db
    .select()
    .from(tickets)
    .where(
      and(eq(tickets.id, parsed.data.ticketId), eq(tickets.clientId, user.clientId)),
    )
    .limit(1);
  if (!ticket) return { error: "Ticket not found." };

  const to = parsed.data.status;
  if (to === ticket.status) {
    return { error: "Ticket is already in that status." };
  }
  // Clients may only close their own tickets or reopen resolved/closed ones.
  const clientAllowed =
    to === "closed" || (to === "open" && ticket.status === "resolved") ||
    (to === "open" && ticket.status === "closed");
  if (!clientAllowed || !canTransition(ticket.status, to)) {
    return { error: "You cannot move the ticket to that status." };
  }

  await db
    .update(tickets)
    .set({ status: to, updatedAt: new Date() })
    .where(eq(tickets.id, ticket.id));

  await db.insert(ticketEvents).values({
    ticketId: ticket.id,
    authorUserId: user.id,
    eventType: "status_change",
    body: `Client moved the ticket to ${TICKET_STATUS_LABELS[to]}.`,
    oldStatus: ticket.status,
    newStatus: to,
  });

  await recordAudit({
    actor: user,
    action: "status_change",
    entity: "ticket",
    entityId: ticket.id,
    oldValues: { status: ticket.status },
    newValues: { status: to, via: "portal" },
    ipAddress: await clientIp(),
  });

  revalidatePath(`/portal/tickets/${ticket.id}`);
  return { success: `Ticket moved to ${TICKET_STATUS_LABELS[to]}.` };
}

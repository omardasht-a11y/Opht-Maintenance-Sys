import { z } from "zod";

/**
 * The offline sync contract, shared by the browser engine and the server
 * replay endpoint. One source of truth for op types and payload shapes, so a
 * queued op validated on the phone is the same op the server validates.
 *
 * Idempotency: every op carries a client-generated UUID. The server records
 * each applied id in sync_log; a retry that arrives after a flaky response
 * comes back as "duplicate" instead of being applied twice.
 */

export const SYNC_OP_TYPES = [
  "wo_status",
  "wo_note",
  "wo_time",
  "wo_part",
  "wo_checklist",
] as const;

export type SyncOpType = (typeof SYNC_OP_TYPES)[number];

export const woStatusOpSchema = z.object({
  workOrderId: z.string().uuid(),
  status: z.enum([
    "open",
    "assigned",
    "in_progress",
    "awaiting_parts",
    "resolved",
    "closed",
    "invoiced",
  ]),
  note: z.string().trim().max(2000).optional(),
});

export const woNoteOpSchema = z.object({
  workOrderId: z.string().uuid(),
  note: z.string().trim().min(1, "Note is required").max(2000),
});

export const woTimeOpSchema = z.object({
  workOrderId: z.string().uuid(),
  minutes: z.coerce.number().int().min(1, "Minutes at least 1").max(10_080),
  note: z.string().trim().max(2000).optional(),
});

export const woPartOpSchema = z.object({
  workOrderId: z.string().uuid(),
  partName: z.string().trim().min(1).max(200),
  quantity: z.coerce.number().int().min(1).max(10_000),
  unitCost: z.coerce.number().min(0).max(1_000_000),
  partId: z.string().uuid().optional().or(z.literal("")),
  locationId: z.string().uuid().optional().or(z.literal("")),
});

export const woChecklistOpSchema = z.object({
  workOrderId: z.string().uuid(),
  results: z.string().min(1), // JSON array of {itemText, result, note?}
});

const opPayloadSchemas: Record<SyncOpType, z.ZodTypeAny> = {
  wo_status: woStatusOpSchema,
  wo_note: woNoteOpSchema,
  wo_time: woTimeOpSchema,
  wo_part: woPartOpSchema,
  wo_checklist: woChecklistOpSchema,
};

export const syncOpSchema = z.object({
  clientOpId: z.string().uuid(),
  type: z.enum(SYNC_OP_TYPES),
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.string().datetime(),
});

export type SyncOp = z.infer<typeof syncOpSchema>;

export const syncRequestSchema = z.object({
  ops: z.array(syncOpSchema).min(1).max(100),
});

export type SyncRequest = z.infer<typeof syncRequestSchema>;

export const syncResultSchema = z.object({
  clientOpId: z.string().uuid(),
  status: z.enum(["applied", "rejected", "duplicate"]),
  error: z.string().max(2000).optional(),
});

export type SyncResult = z.infer<typeof syncResultSchema>;

export const syncResponseSchema = z.object({
  results: z.array(syncResultSchema),
  failedAt: z.string().nullable().optional(),
  serverTime: z.string().datetime(),
});

export type SyncResponse = z.infer<typeof syncResponseSchema>;

/** Validate one op's payload against its type. Used by the server replay. */
export function validateOpPayload(
  type: SyncOpType,
  payload: Record<string, unknown>,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const parsed = opPayloadSchemas[type].safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid operation payload",
    };
  }
  return { ok: true, data: parsed.data as Record<string, unknown> };
}

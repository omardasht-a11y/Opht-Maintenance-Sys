"use server";

import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { repairQuotes } from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { requirePortalUser } from "@/lib/session";
import type { ActionState } from "@/lib/form-state";

const decisionSchema = z.object({
  quoteId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(1000).optional(),
});

export async function decideRepairQuote(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePortalUser();
  const parsed = decisionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Invalid request." };
  }

  const [quote] = await db
    .select()
    .from(repairQuotes)
    .where(
      and(
        eq(repairQuotes.id, parsed.data.quoteId),
        eq(repairQuotes.clientId, user.clientId),
      ),
    )
    .limit(1);
  if (!quote) return { error: "Quote not found." };
  if (quote.status !== "sent") {
    return { error: "This quote has already been decided." };
  }

  const now = new Date();
  await db
    .update(repairQuotes)
    .set({
      status: parsed.data.decision,
      clientDecisionNote: parsed.data.note || null,
      decidedByUserId: user.id,
      decidedAt: now,
      updatedAt: now,
    })
    .where(eq(repairQuotes.id, quote.id));

  await recordAudit({
    actor: user,
    action: "status_change",
    entity: "repair_quotes",
    entityId: quote.id,
    oldValues: { status: quote.status },
    newValues: {
      status: parsed.data.decision,
      note: parsed.data.note || null,
    },
  });

  revalidatePath("/portal/quotes");
  revalidatePath("/quotes");
  return {
    success:
      parsed.data.decision === "approved"
        ? "Quote approved."
        : "Quote rejected.",
  };
}

import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { sendEmail } from "@/lib/email";

/**
 * Ticket notification emails. Every send is best-effort: a failed email is
 * logged and never blocks the ticket action itself.
 */

async function staffRecipients(): Promise<string[]> {
  const rows = await db
    .select({ email: users.email })
    .from(users)
    .where(
      and(
        eq(users.active, true),
        eq(users.approvalStatus, "approved"),
        inArray(users.role, ["admin", "service_manager"]),
      ),
    );
  return rows.map((r) => r.email);
}

export async function emailStaffNewTicket(input: {
  ticketNumber: string;
  clientName: string;
  title: string;
  priority: string;
}): Promise<void> {
  const recipients = await staffRecipients();
  for (const to of recipients) {
    await sendEmail({
      to,
      subject: `New ticket ${input.ticketNumber} — ${input.clientName}`,
      text: `A new maintenance ticket was submitted through the client portal.\n\nTicket: ${input.ticketNumber}\nClient: ${input.clientName}\nPriority: ${input.priority}\nTitle: ${input.title}\n\nOpen the Tickets module to triage it.`,
    });
  }
}

export async function emailClientTicketConfirmation(input: {
  to: string;
  ticketNumber: string;
  title: string;
}): Promise<void> {
  await sendEmail({
    to: input.to,
    subject: `Ticket ${input.ticketNumber} received — ${input.title}`,
    text: `We received your maintenance ticket ${input.ticketNumber} ("${input.title}") and our service team has been notified. You will get an update as soon as it is triaged. You can follow it in the client portal.`,
  });
}

export async function emailClientTicketStatus(input: {
  to: string;
  ticketNumber: string;
  title: string;
  newStatus: string;
  note?: string | null;
}): Promise<void> {
  await sendEmail({
    to: input.to,
    subject: `Ticket ${input.ticketNumber} update — ${input.newStatus}`,
    text: `Your ticket ${input.ticketNumber} ("${input.title}") moved to "${input.newStatus}".${input.note ? `\n\nNote: ${input.note}` : ""}\n\nYou can follow it in the client portal.`,
  });
}

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, portalInvites } from "@/db/schema";
import { RegisterForm } from "./register-form";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  const { invite } = await searchParams;
  const rawInvite = invite?.trim() ?? "";

  let inviteClientName: string | null = null;
  let inviteEmail: string | null = null;
  let inviteError: string | null = null;

  if (rawInvite.length > 0) {
    const [row] = await db
      .select({
        email: portalInvites.email,
        expiresAt: portalInvites.expiresAt,
        usedAt: portalInvites.usedAt,
        clientName: clients.name,
      })
      .from(portalInvites)
      .innerJoin(clients, eq(portalInvites.clientId, clients.id))
      .where(eq(portalInvites.token, rawInvite))
      .limit(1);

    if (!row || row.usedAt !== null) {
      inviteError = "This invite link is invalid or has already been used.";
    } else if (row.expiresAt.getTime() < Date.now()) {
      inviteError = "This invite link has expired. Ask for a new one.";
    } else {
      inviteClientName = row.clientName;
      inviteEmail = row.email ?? null;
    }
  }

  return (
    <RegisterForm
      invite={rawInvite}
      inviteClientName={inviteClientName}
      inviteEmail={inviteEmail}
      inviteError={inviteError}
    />
  );
}

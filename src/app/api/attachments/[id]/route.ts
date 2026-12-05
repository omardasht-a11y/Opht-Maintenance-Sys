import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { attachments, tickets } from "@/db/schema";
import { auth } from "@/auth";
import { objectExists, presignDownload } from "@/lib/storage";
import { isUuid } from "@/lib/db-errors";

/**
 * Private download endpoint for stored files. Permission rules:
 *   - staff (any non-client role): any attachment
 *   - client users: only attachments on tickets of their own organization
 * The bucket itself stays private; access is granted through a 5-minute
 * presigned GET URL this route redirects to.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const role = session.user.role as string;
  const clientId = (session.user.clientId as string | null) ?? null;
  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [attachment] = await db
    .select()
    .from(attachments)
    .where(eq(attachments.id, id))
    .limit(1);
  if (!attachment) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (role === "client") {
    if (!clientId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (attachment.kind === "ticket") {
      const [ticket] = await db
        .select({ clientId: tickets.clientId })
        .from(tickets)
        .where(
          and(eq(tickets.id, attachment.entityId), eq(tickets.clientId, clientId)),
        )
        .limit(1);
      if (!ticket) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else {
      // Other attachment kinds are staff-facing for now.
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  if (!(await objectExists(attachment.objectKey))) {
    return NextResponse.json(
      { error: "File missing from storage" },
      { status: 404 },
    );
  }

  const url = await presignDownload(attachment.objectKey, attachment.fileName);
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

import { NextResponse } from "next/server";
import { Readable } from "stream";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { attachments, devices, sites, tickets, workOrders } from "@/db/schema";
import { auth } from "@/auth";
import {
  headObject,
  isAllowedMediaType,
  isLocalStorageMode,
  objectExists,
  openLocalReadStream,
  presignDownload,
} from "@/lib/storage";
import { isUuid, safeDispositionFilename } from "@/lib/db-errors";

/**
 * Private download & inline media streaming endpoint. Permission rules:
 *   - staff (any non-client role): any attachment
 *   - client users: only attachments on tickets of their own organization
 *
 * In production (B2): redirects to a 5-minute presigned GET URL.
 * In local dev (when B2 is not configured): streams directly from `.uploads/`
 * with full HTTP Range (`206 Partial Content`) support for HTML5 video seeking.
 */
export async function GET(
  request: Request,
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
          and(
            eq(tickets.id, attachment.entityId),
            eq(tickets.clientId, clientId),
          ),
        )
        .limit(1);
      if (!ticket) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else if (attachment.kind === "work_order") {
      const [wo] = await db
        .select({ clientId: sites.clientId })
        .from(workOrders)
        .innerJoin(devices, eq(workOrders.deviceId, devices.id))
        .innerJoin(sites, eq(devices.siteId, sites.id))
        .where(
          and(
            eq(workOrders.id, attachment.entityId),
            eq(sites.clientId, clientId),
          ),
        )
        .limit(1);
      if (!wo) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const wantsInline =
    new URL(request.url).searchParams.get("inline") === "1" &&
    isAllowedMediaType(attachment.contentType);

  if (isLocalStorageMode()) {
    const head = await headObject(attachment.objectKey);
    if (!head.exists) {
      return NextResponse.json(
        { error: "File missing from storage" },
        { status: 404 },
      );
    }

    const total = head.contentLength;
    const contentType = attachment.contentType || head.contentType || "application/octet-stream";
    const disposition = `${wantsInline ? "inline" : "attachment"}; filename="${safeDispositionFilename(attachment.fileName)}"`;
    const rangeHeader = request.headers.get("range");

    if (rangeHeader && rangeHeader.startsWith("bytes=")) {
      const [rawStart, rawEnd] = rangeHeader.replace(/^bytes=/, "").split("-");
      const start = rawStart ? Number.parseInt(rawStart, 10) : 0;
      const end = rawEnd
        ? Math.min(Number.parseInt(rawEnd, 10), total - 1)
        : total - 1;

      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start < 0 ||
        start > end ||
        start >= total
      ) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${total}` },
        });
      }

      const chunkSize = end - start + 1;
      const nodeStream = openLocalReadStream(attachment.objectKey, {
        start,
        end,
      });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      return new NextResponse(webStream, {
        status: 206,
        headers: {
          "Content-Type": contentType,
          "Content-Length": String(chunkSize),
          "Content-Range": `bytes ${start}-${end}/${total}`,
          "Accept-Ranges": "bytes",
          "Content-Disposition": disposition,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const nodeStream = openLocalReadStream(attachment.objectKey);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;
    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(total),
        "Accept-Ranges": "bytes",
        "Content-Disposition": disposition,
        "Cache-Control": "private, no-store",
      },
    });
  }

  if (!(await objectExists(attachment.objectKey))) {
    return NextResponse.json(
      { error: "File missing from storage" },
      { status: 404 },
    );
  }

  const url = await presignDownload(attachment.objectKey, attachment.fileName, {
    inline: wantsInline,
  });
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

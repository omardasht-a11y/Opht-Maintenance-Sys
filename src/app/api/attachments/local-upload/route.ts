import { NextResponse } from "next/server";
import fsp from "fs/promises";
import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { auth } from "@/auth";
import {
  isAllowedMediaType,
  isLocalStorageMode,
  maxBytesForType,
  resolveLocalPath,
  verifyLocalUploadSignature,
} from "@/lib/storage";

/**
 * Local development PUT target for presigned media uploads when Backblaze B2
 * is not configured. Completely disabled (404) in production or when B2 is set.
 */
export async function PUT(request: Request) {
  if (!isLocalStorageMode()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const key = url.searchParams.get("key") ?? "";
  const contentType = (url.searchParams.get("type") ?? "").split(";")[0]?.trim() ?? "";
  const contentLength = Number(url.searchParams.get("len") ?? "0");
  const exp = Number(url.searchParams.get("exp") ?? "0");
  const sig = url.searchParams.get("sig") ?? "";

  if (
    !key ||
    !contentType ||
    !Number.isInteger(contentLength) ||
    contentLength <= 0 ||
    !verifyLocalUploadSignature({ key, contentType, contentLength, exp, sig })
  ) {
    return NextResponse.json({ error: "Invalid or expired upload URL" }, { status: 403 });
  }

  if (!isAllowedMediaType(contentType)) {
    return NextResponse.json({ error: "Unsupported media type" }, { status: 400 });
  }

  if (contentLength > maxBytesForType(contentType)) {
    return NextResponse.json({ error: "File too large" }, { status: 413 });
  }

  if (!request.body) {
    return NextResponse.json({ error: "Empty body" }, { status: 400 });
  }

  let fullPath: string;
  try {
    fullPath = resolveLocalPath(key);
  } catch {
    return NextResponse.json({ error: "Invalid key" }, { status: 400 });
  }

  await fsp.mkdir(path.dirname(fullPath), { recursive: true });

  // Stream directly to disk so 100 MB videos never spike Node memory.
  const nodeStream = Readable.fromWeb(
    request.body as unknown as import("stream/web").ReadableStream,
  );
  await pipeline(nodeStream, fs.createWriteStream(fullPath));

  const stat = await fsp.stat(fullPath);
  if (stat.size <= 0 || stat.size > maxBytesForType(contentType)) {
    await fsp.unlink(fullPath).catch(() => {});
    return NextResponse.json({ error: "Uploaded size out of bounds" }, { status: 400 });
  }

  await fsp.writeFile(
    `${fullPath}.meta.json`,
    JSON.stringify({ contentType, sizeBytes: stat.size }),
    "utf8",
  );

  return new NextResponse(null, { status: 200 });
}

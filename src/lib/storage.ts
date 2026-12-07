import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DomainError, safeDispositionFilename } from "@/lib/db-errors";

/**
 * File storage on Backblaze B2 via its S3-compatible API, with an automatic
 * local-disk fallback (`.uploads/`) when B2 credentials are not set in local
 * development so photo & video uploads work out of the box locally.
 *
 * The browser uploads directly via a short-lived presigned PUT URL (to B2 in
 * production or `/api/attachments/local-upload` in local dev) bound to exact
 * ContentType and ContentLength. Downloads & inline media playback go through
 * `/api/attachments/[id]`, which enforces auth and supports HTTP Range requests
 * for smooth HTML5 video seeking.
 */

function envConfig() {
  // Primary: Backblaze B2 env vars when explicitly configured.
  if (
    process.env.B2_KEY_ID &&
    process.env.B2_APP_KEY &&
    process.env.B2_BUCKET &&
    process.env.B2_ENDPOINT
  ) {
    return {
      accessKeyId: process.env.B2_KEY_ID,
      secretAccessKey: process.env.B2_APP_KEY,
      bucket: process.env.B2_BUCKET,
      endpoint: process.env.B2_ENDPOINT,
      region: process.env.B2_REGION ?? "us-east-1",
      forcePathStyle: false,
    };
  }
  // Secondary: Neon / AWS S3-compatible object storage (provisioned on Vercel).
  if (
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY &&
    process.env.AWS_ENDPOINT_URL_S3
  ) {
    return {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      bucket: process.env.S3_BUCKET || "opht-media",
      endpoint: process.env.AWS_ENDPOINT_URL_S3,
      region: process.env.AWS_REGION ?? "us-east-1",
      forcePathStyle: true,
    };
  }
  return {
    accessKeyId: undefined,
    secretAccessKey: undefined,
    bucket: undefined,
    endpoint: undefined,
    region: "us-east-1",
    forcePathStyle: false,
  };
}

let client: S3Client | null = null;

export function b2Configured(): boolean {
  const cfg = envConfig();
  return Boolean(
    cfg.accessKeyId && cfg.secretAccessKey && cfg.bucket && cfg.endpoint,
  );
}

/** True when B2 is not configured and we are in local development. */
export function isLocalStorageMode(): boolean {
  return !b2Configured() && process.env.NODE_ENV !== "production";
}

export function storageConfigured(): boolean {
  return b2Configured() || isLocalStorageMode();
}

const LOCAL_UPLOAD_ROOT = path.resolve(process.cwd(), ".uploads");

/** Resolves an objectKey inside `.uploads/` and rejects path traversal. */
export function resolveLocalPath(key: string): string {
  const clean = key.replace(/^\/+/, "");
  if (!clean || clean.includes("..") || clean.includes("\\")) {
    throw new DomainError("Invalid storage key.");
  }
  const full = path.resolve(LOCAL_UPLOAD_ROOT, clean);
  if (!full.startsWith(LOCAL_UPLOAD_ROOT + path.sep)) {
    throw new DomainError("Invalid storage key.");
  }
  return full;
}

function localSigningSecret(): string {
  return process.env.AUTH_SECRET || "opht-local-dev-upload-secret";
}

export function signLocalUpload(params: {
  key: string;
  contentType: string;
  contentLength: number;
  exp: number;
}): string {
  const payload = `${params.key}|${params.contentType}|${params.contentLength}|${params.exp}`;
  return createHmac("sha256", localSigningSecret())
    .update(payload)
    .digest("hex");
}

export function verifyLocalUploadSignature(params: {
  key: string;
  contentType: string;
  contentLength: number;
  exp: number;
  sig: string;
}): boolean {
  if (!Number.isFinite(params.exp) || Date.now() > params.exp) return false;
  const expected = signLocalUpload(params);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(params.sig, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function s3(): { client: S3Client; bucket: string } {
  const cfg = envConfig();
  if (
    !cfg.accessKeyId ||
    !cfg.secretAccessKey ||
    !cfg.bucket ||
    !cfg.endpoint
  ) {
    throw new DomainError("File storage is not configured on this server.");
  }
  if (!client) {
    client = new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint,
      forcePathStyle: cfg.forcePathStyle,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
  }
  return { client, bucket: cfg.bucket };
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB per photo
export const MAX_VIDEO_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB per video
export const MAX_PHOTOS_PER_TICKET = 6; // photos + videos combined

export const ALLOWED_PHOTO_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
] as const;

export const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
] as const;

export function isAllowedPhotoType(contentType: string): boolean {
  return (ALLOWED_PHOTO_TYPES as readonly string[]).includes(contentType);
}

export function isAllowedVideoType(contentType: string): boolean {
  return (ALLOWED_VIDEO_TYPES as readonly string[]).includes(contentType);
}

export function isAllowedMediaType(contentType: string): boolean {
  return isAllowedPhotoType(contentType) || isAllowedVideoType(contentType);
}

export function maxBytesForType(contentType: string): number {
  return isAllowedVideoType(contentType)
    ? MAX_VIDEO_UPLOAD_BYTES
    : MAX_UPLOAD_BYTES;
}

/** Sanitized, collision-free object key under a folder (e.g. `tickets/<clientId>`). */
export function buildObjectKey(folder: string, fileName: string): string {
  const safe = fileName
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  return `${folder}/${randomUUID()}-${safe || "file"}`;
}

/** Short-lived presigned URL bound to ContentType and ContentLength. */
export async function presignUpload(
  key: string,
  contentType: string,
  contentLength: number,
): Promise<string> {
  if (isLocalStorageMode()) {
    const exp = Date.now() + 10 * 60 * 1000; // 10 minutes
    const sig = signLocalUpload({ key, contentType, contentLength, exp });
    const qs = new URLSearchParams({
      key,
      type: contentType,
      len: String(contentLength),
      exp: String(exp),
      sig,
    });
    return `/api/attachments/local-upload?${qs.toString()}`;
  }

  const { client: c, bucket } = s3();
  return getSignedUrl(
    c,
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
      ContentLength: contentLength,
    }),
    { expiresIn: 600 },
  );
}

export type HeadObjectResult =
  | { exists: true; contentLength: number; contentType: string | null }
  | { exists: false };

/** Verifies an object exists in storage and returns its actual size & MIME type. */
export async function headObject(key: string): Promise<HeadObjectResult> {
  if (isLocalStorageMode()) {
    try {
      const fullPath = resolveLocalPath(key);
      const stat = await fsp.stat(fullPath);
      if (!stat.isFile()) return { exists: false };
      let contentType: string | null = null;
      try {
        const metaRaw = await fsp.readFile(`${fullPath}.meta.json`, "utf8");
        const meta = JSON.parse(metaRaw) as { contentType?: string };
        contentType = meta.contentType ?? null;
      } catch {
        contentType = null;
      }
      return {
        exists: true,
        contentLength: stat.size,
        contentType,
      };
    } catch {
      return { exists: false };
    }
  }

  const { client: c, bucket } = s3();
  try {
    const res = await c.send(
      new HeadObjectCommand({ Bucket: bucket, Key: key }),
    );
    return {
      exists: true,
      contentLength: res.ContentLength ?? 0,
      contentType: res.ContentType ?? null,
    };
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } })
      ?.$metadata?.httpStatusCode;
    const name = (error as { name?: string })?.name;
    if (status === 404 || name === "NotFound" || name === "NoSuchKey") {
      return { exists: false };
    }
    throw error;
  }
}

/** True when the object actually exists in the bucket (or local dev disk). */
export async function objectExists(key: string): Promise<boolean> {
  const res = await headObject(key);
  return res.exists;
}

/** Short-lived presigned URL for downloading or inline-streaming the object with safe headers. */
export async function presignDownload(
  key: string,
  fileName?: string,
  options?: { inline?: boolean },
): Promise<string> {
  const { client: c, bucket } = s3();
  const mode = options?.inline ? "inline" : "attachment";
  return getSignedUrl(
    c,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition: fileName
        ? `${mode}; filename="${safeDispositionFilename(fileName)}"`
        : mode,
    }),
    { expiresIn: 300 },
  );
}

/** Opens a Node Readable stream for a local-dev stored file (optionally byte-ranged). */
export function openLocalReadStream(
  key: string,
  range?: { start: number; end: number },
): fs.ReadStream {
  const fullPath = resolveLocalPath(key);
  return fs.createReadStream(fullPath, range);
}

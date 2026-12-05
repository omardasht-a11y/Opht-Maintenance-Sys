import { randomUUID } from "crypto";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DomainError, safeDispositionFilename } from "@/lib/db-errors";

/**
 * File storage on Backblaze B2 via its S3-compatible API.
 *
 * The browser uploads directly to B2 with a short-lived presigned PUT URL
 * bound to exact ContentType and ContentLength. Downloads go through
 * /api/attachments/[id], which checks permission and redirects to a
 * short-lived presigned GET URL with attachment Content-Disposition.
 *
 * Required environment variables:
 *   B2_KEY_ID      - B2 application key ID (S3 access key)
 *   B2_APP_KEY     - the application key itself
 *   B2_BUCKET      - bucket name (private)
 *   B2_ENDPOINT    - S3 endpoint, e.g. https://s3.eu-central-003.backblazeb2.com
 *   B2_REGION      - the bucket's region, e.g. eu-central-003
 */

function envConfig() {
  return {
    accessKeyId: process.env.B2_KEY_ID,
    secretAccessKey: process.env.B2_APP_KEY,
    bucket: process.env.B2_BUCKET,
    endpoint: process.env.B2_ENDPOINT,
    region: process.env.B2_REGION ?? "us-east-1",
  };
}

let client: S3Client | null = null;

export function storageConfigured(): boolean {
  const cfg = envConfig();
  return Boolean(cfg.accessKeyId && cfg.secretAccessKey && cfg.bucket && cfg.endpoint);
}

function s3(): { client: S3Client; bucket: string } {
  const cfg = envConfig();
  if (!cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucket || !cfg.endpoint) {
    throw new DomainError("File storage is not configured on this server.");
  }
  if (!client) {
    client = new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
  }
  return { client, bucket: cfg.bucket };
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB per photo
export const MAX_PHOTOS_PER_TICKET = 5;

export const ALLOWED_PHOTO_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
] as const;

export function isAllowedPhotoType(contentType: string): boolean {
  return (ALLOWED_PHOTO_TYPES as readonly string[]).includes(contentType);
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
  const { client: c, bucket } = s3();
  try {
    const res = await c.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return {
      exists: true,
      contentLength: res.ContentLength ?? 0,
      contentType: res.ContentType ?? null,
    };
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata
      ?.httpStatusCode;
    const name = (error as { name?: string })?.name;
    if (status === 404 || name === "NotFound" || name === "NoSuchKey") {
      return { exists: false };
    }
    throw error;
  }
}

/** True when the object actually exists in the bucket. */
export async function objectExists(key: string): Promise<boolean> {
  const res = await headObject(key);
  return res.exists;
}

/** Short-lived presigned URL for downloading the object with safe headers. */
export async function presignDownload(
  key: string,
  fileName?: string,
): Promise<string> {
  const { client: c, bucket } = s3();
  return getSignedUrl(
    c,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition: fileName
        ? `attachment; filename="${safeDispositionFilename(fileName)}"`
        : "attachment",
    }),
    { expiresIn: 300 },
  );
}

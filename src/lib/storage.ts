import { randomUUID } from "crypto";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * File storage on Backblaze B2 via its S3-compatible API.
 *
 * The browser uploads directly to B2 with a short-lived presigned PUT URL;
 * the server never proxies the bytes. Downloads go through
 * /api/attachments/[id], which checks permission and redirects to a
 * short-lived presigned GET URL, so the bucket stays private.
 *
 * Required environment variables:
 *   B2_KEY_ID      - B2 application key ID (S3 access key)
 *   B2_APP_KEY     - the application key itself
 *   B2_BUCKET      - bucket name (private)
 *   B2_ENDPOINT    - S3 endpoint, e.g. https://s3.eu-central-003.backblazeb2.com
 *   B2_REGION      - the bucket's region, e.g. eu-central-003
 */

const accessKeyId = process.env.B2_KEY_ID;
const secretAccessKey = process.env.B2_APP_KEY;
const bucket = process.env.B2_BUCKET;
const endpoint = process.env.B2_ENDPOINT;
const region = process.env.B2_REGION;

let client: S3Client | null = null;

function s3(): S3Client {
  if (!client) {
    client = new S3Client({
      region: region ?? "us-east-1",
      endpoint,
      credentials: { accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! },
    });
  }
  return client;
}

export function storageConfigured(): boolean {
  return Boolean(accessKeyId && secretAccessKey && bucket && endpoint);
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

/** Sanitized, collision-free object key under a folder. */
export function buildObjectKey(folder: string, fileName: string): string {
  const safe = fileName
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  return `${folder}/${randomUUID()}-${safe || "file"}`;
}

/** Short-lived presigned URL the browser PUTs the file to. */
export async function presignUpload(
  key: string,
  contentType: string,
): Promise<string> {
  return getSignedUrl(
    s3(),
    new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
    { expiresIn: 600 },
  );
}

/** True when the object actually exists in the bucket. */
export async function objectExists(key: string): Promise<boolean> {
  try {
    await s3().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

/** Short-lived presigned URL for reading the object (never public). */
export async function presignDownload(key: string): Promise<string> {
  return getSignedUrl(
    s3(),
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn: 300 },
  );
}

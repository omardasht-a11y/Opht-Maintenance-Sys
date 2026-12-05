import { z } from "zod";

/**
 * Safe user-facing domain error. Messages on DomainError are explicitly meant
 * to be shown in the UI; all other Error instances are treated as internal
 * errors and mapped to generic messages so SQL/driver details never leak.
 */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainError";
  }
}

export class StockError extends DomainError {
  constructor(message: string) {
    super(message);
    this.name = "StockError";
  }
}

const UUID_SCHEMA = z.string().uuid();

export function isUuid(value: unknown): value is string {
  return UUID_SCHEMA.safeParse(value).success;
}

/**
 * Validates a real calendar date in YYYY-MM-DD format (rejecting impossible
 * dates like 2026-02-31 that pass simple regex checks and crash Postgres).
 */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export const isoDateSchema = z
  .string()
  .refine(isValidIsoDate, "Enter a valid calendar date (YYYY-MM-DD).");

export const optionalIsoDateSchema = z
  .string()
  .optional()
  .transform((v) => v?.trim() || "")
  .refine((v) => v === "" || isValidIsoDate(v), "Enter a valid calendar date (YYYY-MM-DD).");

/**
 * Extracts a PostgreSQL SQLSTATE error code from Drizzle / pg / Neon errors.
 */
export function getPgErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const direct = (error as { code?: unknown }).code;
  if (typeof direct === "string") return direct;
  const cause = (error as { cause?: unknown }).cause;
  if (cause && typeof cause === "object") {
    const causeCode = (cause as { code?: unknown }).code;
    if (typeof causeCode === "string") return causeCode;
  }
  return null;
}

/**
 * Maps unknown database / domain errors to a safe user-facing message.
 */
export function mapActionError(
  error: unknown,
  overrides: {
    unique?: string;
    foreignKey?: string;
    check?: string;
    fallback?: string;
  } = {},
): string {
  if (error instanceof DomainError) {
    return error.message;
  }

  const code = getPgErrorCode(error);
  if (code === "23505") {
    return overrides.unique ?? "A record with those details already exists.";
  }
  if (code === "23503") {
    return (
      overrides.foreignKey ??
      "Referenced record does not exist or cannot be removed while in use."
    );
  }
  if (code === "23514") {
    return overrides.check ?? "The submitted values violate a data constraint.";
  }
  if (code === "22P02") {
    return "Invalid identifier or value format.";
  }
  if (code === "22008" || code === "22007") {
    return "Invalid date or timestamp value.";
  }

  console.error("[action] unexpected error", error);
  return overrides.fallback ?? "Something went wrong. Please try again.";
}

/**
 * Sanitizes a filename for safe use in HTTP Content-Disposition headers.
 */
export function safeDispositionFilename(name: string): string {
  return (
    name
      .replace(/[\r\n"\\\/]/g, "_")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 120) || "download"
  );
}

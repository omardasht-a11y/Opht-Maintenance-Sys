import { drizzle } from "drizzle-orm/neon-serverless";
import { Pool } from "@neondatabase/serverless";
import * as schema from "./schema";

/**
 * Neon serverless WebSocket pool driver: supports interactive SQL transactions
 * (db.transaction) while remaining serverless-friendly on Vercel.
 * Initialized lazily so builds and imports never require a database;
 * the error surfaces on first actual query with a clear message.
 */
let _pool: Pool | null = null;
let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb() {
  if (!_db) {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error(
        "DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.",
      );
    }
    _pool = new Pool({ connectionString: databaseUrl });
    _db = drizzle(_pool, { schema });
  }
  return _db;
}

// Convenience export: same instance, created on first use.
export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(_target, prop, receiver) {
    return Reflect.get(getDb(), prop, receiver);
  },
});

export type Db = ReturnType<typeof drizzle<typeof schema>>;
export type DbTransaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbClient = Db | DbTransaction;

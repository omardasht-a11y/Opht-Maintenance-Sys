import { sql } from "drizzle-orm";
import { db } from "@/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Liveness & Neon PostgreSQL readiness probe.
 */
export async function GET() {
  const timestamp = new Date().toISOString();
  try {
    await db.execute(sql`select 1`);
    return Response.json(
      { ok: true, db: "ok", timestamp },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[health] database probe failed", error);
    return Response.json(
      { ok: false, db: "error", timestamp },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

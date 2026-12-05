import { auth } from "@/auth";
import { syncRequestSchema } from "@/lib/offline/ops";
import { replayOps } from "@/lib/offline/sync-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Offline sync endpoint. The technician's device posts its outbox here when
 * connectivity returns; each op is replayed through the regular server
 * actions (see sync-server.ts) with idempotency keyed on the client op id.
 */
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  if (session.user.role === "client") {
    return Response.json({ error: "Forbidden." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = syncRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid sync request.",
      },
      { status: 400 },
    );
  }

  const { results, failedAt } = await replayOps(
    parsed.data.ops,
    session.user.id,
  );

  return Response.json({
    results,
    failedAt,
    serverTime: new Date().toISOString(),
  });
}

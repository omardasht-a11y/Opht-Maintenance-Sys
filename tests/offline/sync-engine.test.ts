import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { offlineDb } from "@/lib/offline/db";
import { enqueueOp, flushOutbox } from "@/lib/offline/sync";

const workOrderId = "22222222-2222-4222-8222-222222222222";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(async () => {
  await Promise.all([
    offlineDb.outbox.clear(),
    offlineDb.rejected.clear(),
  ]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("flushOutbox", () => {
  it("is idle when the outbox is empty", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const outcome = await flushOutbox();
    expect(outcome).toEqual({ kind: "idle" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("applies ops in queue order and clears them", async () => {
    await enqueueOp("wo_status", { workOrderId, status: "in_progress" });
    await enqueueOp("wo_note", { workOrderId, note: "arrived" });

    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        results: [
          {
            clientOpId: (await offlineDb.outbox.toArray())[0].clientOpId,
            status: "applied",
          },
          {
            clientOpId: (await offlineDb.outbox.toArray())[1].clientOpId,
            status: "applied",
          },
        ],
        serverTime: new Date().toISOString(),
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const outcome = await flushOutbox();
    expect(outcome).toEqual({ kind: "synced", applied: 2, duplicates: 0, rejected: 0 });
    expect(await offlineDb.outbox.count()).toBe(0);

    const sent = fetchMock.mock.calls[0][1].body as string;
    const body = JSON.parse(sent);
    expect(body.ops[0].type).toBe("wo_status");
    expect(body.ops[1].type).toBe("wo_note");
  });

  it("moves rejected ops to the rejected table with the server reason", async () => {
    const id = await enqueueOp("wo_part", {
      workOrderId,
      partName: "Phaco tip",
      quantity: 5,
      unitCost: 10,
      locationId: crypto.randomUUID(),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          results: [
            { clientOpId: id, status: "rejected", error: "Not enough stock" },
          ],
          serverTime: new Date().toISOString(),
        }),
      ),
    );

    const outcome = await flushOutbox();
    expect(outcome).toEqual({ kind: "synced", applied: 0, duplicates: 0, rejected: 1 });
    expect(await offlineDb.outbox.count()).toBe(0);
    const rejected = await offlineDb.rejected.toArray();
    expect(rejected).toHaveLength(1);
    expect(rejected[0].error).toBe("Not enough stock");
  });

  it("treats duplicates as done (the earlier flush landed)", async () => {
    const id = await enqueueOp("wo_note", { workOrderId, note: "x" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          results: [{ clientOpId: id, status: "duplicate" }],
          serverTime: new Date().toISOString(),
        }),
      ),
    );

    const outcome = await flushOutbox();
    expect(outcome).toEqual({ kind: "synced", applied: 0, duplicates: 1, rejected: 0 });
    expect(await offlineDb.outbox.count()).toBe(0);
  });

  it("keeps the queue and counts an attempt when the network fails", async () => {
    await enqueueOp("wo_note", { workOrderId, note: "x" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );

    const outcome = await flushOutbox();
    expect(outcome).toEqual({ kind: "offline" });
    const queued = await offlineDb.outbox.toArray();
    expect(queued).toHaveLength(1);
    expect(queued[0].attempts).toBe(1);
    expect(queued[0].lastError).toBe("Network unreachable");
  });

  it("keeps the queue on a server error", async () => {
    const id = await enqueueOp("wo_note", { workOrderId, note: "x" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({}, 500)));

    const outcome = await flushOutbox();
    expect(outcome).toEqual({ kind: "failed", error: "Sync request failed (500)" });
    expect((await offlineDb.outbox.get(id))?.attempts).toBe(1);
  });

  it("reports unauthenticated instead of losing the queue", async () => {
    const id = await enqueueOp("wo_note", { workOrderId, note: "x" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({}, 401)));

    const outcome = await flushOutbox();
    expect(outcome).toEqual({ kind: "unauthenticated" });
    expect(await offlineDb.outbox.get(id)).not.toBeNull();
  });

  it("leaves ops the server did not account for queued", async () => {
    await enqueueOp("wo_note", { workOrderId, note: "x" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          results: [],
          serverTime: new Date().toISOString(),
        }),
      ),
    );

    const outcome = await flushOutbox();
    expect(outcome).toEqual({ kind: "synced", applied: 0, duplicates: 0, rejected: 0 });
    expect(await offlineDb.outbox.count()).toBe(1);
  });
});

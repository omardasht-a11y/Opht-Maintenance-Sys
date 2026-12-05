import { beforeEach, describe, expect, it, vi } from "vitest";

// The replay module pulls in the real database client and the real server
// actions; both are replaced here so the idempotency logic itself is under
// test, without a database.
vi.mock("@/db", () => ({
  db: {
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue([]),
    insert: vi.fn().mockReturnValue({ values: vi.fn().mockResolvedValue([]) }),
  },
}));

vi.mock("@/app/(app)/work-orders/actions", () => ({
  changeWorkOrderStatus: vi.fn().mockResolvedValue({ success: "Status updated." }),
  addWorkOrderNote: vi.fn().mockResolvedValue({ success: "Note added." }),
  addWorkOrderTime: vi.fn().mockResolvedValue({ success: "Time logged." }),
  addWorkOrderPart: vi.fn().mockResolvedValue({ success: "Part added." }),
  submitPmChecklist: vi.fn().mockResolvedValue({ success: "Checklist recorded." }),
}));

import { replayOps } from "@/lib/offline/sync-server";
import {
  addWorkOrderNote,
  changeWorkOrderStatus,
} from "@/app/(app)/work-orders/actions";
import { db } from "@/db";
import type { SyncOp } from "@/lib/offline/ops";

const actor = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  vi.clearAllMocks();
});

function op(
  type: SyncOp["type"],
  payload: Record<string, unknown>,
): SyncOp {
  return {
    clientOpId: crypto.randomUUID(),
    type,
    payload,
    createdAt: new Date().toISOString(),
  };
}

const workOrderId = "22222222-2222-4222-8222-222222222222";

describe("replayOps", () => {
  it("applies ops through the regular server actions, in order", async () => {
    const ops = [
      op("wo_status", { workOrderId, status: "in_progress" }),
      op("wo_note", { workOrderId, note: "arrived" }),
    ];

    const { results } = await replayOps(ops, actor);

    expect(results).toHaveLength(2);
    expect(results.every((r) => r.status === "applied")).toBe(true);
    expect(changeWorkOrderStatus).toHaveBeenCalled();
    expect(addWorkOrderNote).toHaveBeenCalled();
  });

  it("returns duplicate for an op id already recorded, without re-applying", async () => {
    const alreadyApplied = op("wo_note", { workOrderId, note: "x" });
    (db.select as ReturnType<typeof vi.fn>)
      .mockReturnThis()
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  clientOpId: alreadyApplied.clientOpId,
                  opType: "wo_note",
                  result: "applied",
                  error: null,
                },
              ]),
          }),
        }),
      });

    const { results } = await replayOps([alreadyApplied], actor);

    expect(results).toEqual([
      { clientOpId: alreadyApplied.clientOpId, status: "duplicate" },
    ]);
    expect(addWorkOrderNote).not.toHaveBeenCalled();
  });

  it("re-reports a previously rejected op with its reason", async () => {
    const previouslyRejected = op("wo_part", {
      workOrderId,
      partName: "Tip",
      quantity: 99,
      unitCost: 1,
    });
    (db.select as ReturnType<typeof vi.fn>)
      .mockReturnThis()
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  clientOpId: previouslyRejected.clientOpId,
                  opType: "wo_part",
                  result: "rejected",
                  error: "Not enough stock",
                },
              ]),
          }),
        }),
      });

    const { results } = await replayOps([previouslyRejected], actor);

    expect(results).toEqual([
      {
        clientOpId: previouslyRejected.clientOpId,
        status: "rejected",
        error: "Not enough stock",
      },
    ]);
  });

  it("surfaces a business rejection from the action and records it", async () => {
    vi.mocked(changeWorkOrderStatus).mockResolvedValueOnce({
      error: "Cannot move from closed to open.",
    });
    const insertValues = vi.fn().mockResolvedValue([]);
    (db.insert as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      values: insertValues,
    });

    const { results } = await replayOps(
      [op("wo_status", { workOrderId, status: "open" })],
      actor,
    );

    expect(results[0].status).toBe("rejected");
    expect(results[0].error).toBe("Cannot move from closed to open.");
    expect(insertValues).toHaveBeenCalledWith(
      expect.objectContaining({ result: "rejected" }),
    );
  });

  it("rejects an op whose payload fails validation without calling any action", async () => {
    const bad = op("wo_time", { workOrderId, minutes: 0 });
    const { results } = await replayOps([bad], actor);

    expect(results[0].status).toBe("rejected");
    expect(addWorkOrderNote).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const insertReturning = vi.fn();
const updateWhere = vi.fn().mockResolvedValue([]);
const updateSet = vi.fn().mockReturnValue({ where: updateWhere });
const deleteWhere = vi.fn().mockResolvedValue([]);
const selectLimit = vi.fn().mockResolvedValue([]);

vi.mock("@/db", () => ({
  db: {
    select: vi.fn(() => ({
      from: () => ({
        where: () => ({
          limit: selectLimit,
        }),
      }),
    })),
    insert: vi.fn(() => ({
      values: () => ({
        onConflictDoNothing: () => ({
          returning: insertReturning,
        }),
      }),
    })),
    update: vi.fn(() => ({
      set: updateSet,
    })),
    delete: vi.fn(() => ({
      where: deleteWhere,
    })),
  },
}));

vi.mock("@/app/(app)/work-orders/actions", () => ({
  changeWorkOrderStatus: vi.fn().mockResolvedValue({ success: "Status updated." }),
  addWorkOrderNote: vi.fn().mockResolvedValue({ success: "Note added." }),
  addWorkOrderTime: vi.fn().mockResolvedValue({ success: "Time logged." }),
  addWorkOrderPart: vi.fn().mockResolvedValue({ success: "Part added." }),
  submitPmChecklist: vi.fn().mockResolvedValue({ success: "Checklist recorded." }),
}));

import { replayOps, toFormData } from "@/lib/offline/sync-server";
import {
  addWorkOrderNote,
  changeWorkOrderStatus,
} from "@/app/(app)/work-orders/actions";
import type { SyncOp } from "@/lib/offline/ops";

const actor = "33333333-3333-4333-8333-333333333333";
const workOrderId = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.clearAllMocks();
  insertReturning.mockResolvedValue([{ clientOpId: "claimed" }]);
  selectLimit.mockResolvedValue([]);
  updateWhere.mockResolvedValue([]);
  deleteWhere.mockResolvedValue([]);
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

describe("toFormData", () => {
  it("maps workOrderId to id for work-order server actions", () => {
    const fd = toFormData({ workOrderId, note: "checked optics" });
    expect(fd.get("id")).toBe(workOrderId);
    expect(fd.get("workOrderId")).toBeNull();
    expect(fd.get("note")).toBe("checked optics");
  });
});

describe("replayOps", () => {
  it("applies ops through the regular server actions, in order, with id mapped", async () => {
    const ops = [
      op("wo_status", { workOrderId, status: "in_progress" }),
      op("wo_note", { workOrderId, note: "arrived" }),
    ];

    const { results, failedAt } = await replayOps(ops, actor);

    expect(failedAt).toBeNull();
    expect(results).toHaveLength(2);
    expect(results.every((r) => r.status === "applied")).toBe(true);
    expect(changeWorkOrderStatus).toHaveBeenCalledTimes(1);
    const [, statusFd] = vi.mocked(changeWorkOrderStatus).mock.calls[0];
    expect(statusFd.get("id")).toBe(workOrderId);
    expect(addWorkOrderNote).toHaveBeenCalledTimes(1);
  });

  it("returns duplicate for an op id already recorded, without re-applying", async () => {
    const alreadyApplied = op("wo_note", { workOrderId, note: "x" });
    insertReturning.mockResolvedValueOnce([]);
    selectLimit.mockResolvedValueOnce([
      {
        clientOpId: alreadyApplied.clientOpId,
        opType: "wo_note",
        result: "applied",
        error: null,
      },
    ]);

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
    insertReturning.mockResolvedValueOnce([]);
    selectLimit.mockResolvedValueOnce([
      {
        clientOpId: previouslyRejected.clientOpId,
        opType: "wo_part",
        result: "rejected",
        error: "Not enough stock",
      },
    ]);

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

    const { results } = await replayOps(
      [op("wo_status", { workOrderId, status: "open" })],
      actor,
    );

    expect(results[0].status).toBe("rejected");
    expect(results[0].error).toBe("Cannot move from closed to open.");
    expect(updateSet).toHaveBeenCalledWith(
      expect.objectContaining({ result: "rejected" }),
    );
  });

  it("records Forbidden errors as terminal rejections instead of infinite retries", async () => {
    vi.mocked(changeWorkOrderStatus).mockRejectedValueOnce(
      new Error('Forbidden: role "client" lacks permission "devices:write"'),
    );

    const { results, failedAt } = await replayOps(
      [op("wo_status", { workOrderId, status: "in_progress" })],
      actor,
    );

    expect(failedAt).toBeNull();
    expect(results[0].status).toBe("rejected");
    expect(results[0].error).toContain("Forbidden");
  });

  it("releases pending claim and stops batch on unexpected transient failure", async () => {
    vi.mocked(changeWorkOrderStatus).mockRejectedValueOnce(
      new Error("connection reset"),
    );
    const first = op("wo_status", { workOrderId, status: "in_progress" });

    const { results, failedAt } = await replayOps([first], actor);

    expect(results).toHaveLength(0);
    expect(failedAt).toBe(first.clientOpId);
    expect(deleteWhere).toHaveBeenCalledTimes(1);
  });

  it("rejects an op whose payload fails validation without calling any action", async () => {
    const bad = op("wo_time", { workOrderId, minutes: 0 });
    const { results } = await replayOps([bad], actor);

    expect(results[0].status).toBe("rejected");
    expect(addWorkOrderNote).not.toHaveBeenCalled();
  });
});

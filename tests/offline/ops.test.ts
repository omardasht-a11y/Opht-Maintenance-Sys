import { describe, expect, it } from "vitest";
import {
  syncRequestSchema,
  validateOpPayload,
  type SyncOp,
} from "@/lib/offline/ops";

const baseOp = {
  clientOpId: "11111111-1111-4111-8111-111111111111",
  createdAt: new Date().toISOString(),
};

function op(type: SyncOp["type"], payload: Record<string, unknown>): SyncOp {
  return { ...baseOp, type, payload };
}

describe("sync request schema", () => {
  it("accepts a valid batch", () => {
    const parsed = syncRequestSchema.safeParse({
      ops: [op("wo_note", { workOrderId: crypto.randomUUID(), note: "ok" })],
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects an empty batch and an unknown op type", () => {
    expect(syncRequestSchema.safeParse({ ops: [] }).success).toBe(false);
    expect(
      syncRequestSchema.safeParse({
        ops: [{ ...baseOp, type: "wo_delete", payload: {} }],
      }).success,
    ).toBe(false);
  });

  it("rejects a non-uuid client op id", () => {
    expect(
      syncRequestSchema.safeParse({
        ops: [{ ...baseOp, clientOpId: "not-a-uuid", type: "wo_note", payload: {} }],
      }).success,
    ).toBe(false);
  });
});

describe("validateOpPayload", () => {
  it("accepts a valid status change", () => {
    const result = validateOpPayload("wo_status", {
      workOrderId: crypto.randomUUID(),
      status: "in_progress",
      note: "on site",
    });
    expect(result.ok).toBe(true);
  });

  it("rejects an invalid status value", () => {
    const result = validateOpPayload("wo_status", {
      workOrderId: crypto.randomUUID(),
      status: "teleported",
    });
    expect(result.ok).toBe(false);
  });

  it("rejects a time entry below one minute", () => {
    const result = validateOpPayload("wo_time", {
      workOrderId: crypto.randomUUID(),
      minutes: 0,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects a part line without a name", () => {
    const result = validateOpPayload("wo_part", {
      workOrderId: crypto.randomUUID(),
      partName: "",
      quantity: 1,
      unitCost: 10,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects checklist results that are empty", () => {
    const result = validateOpPayload("wo_checklist", {
      workOrderId: crypto.randomUUID(),
      results: "",
    });
    expect(result.ok).toBe(false);
  });

  it("rejects a note payload without a work order id", () => {
    const result = validateOpPayload("wo_note", { note: "hello" });
    expect(result.ok).toBe(false);
  });
});

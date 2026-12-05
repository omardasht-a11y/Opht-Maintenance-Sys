"use client";

import { useState, useTransition } from "react";
import { activateContract, terminateContract } from "../actions";
import { buttonSecondaryClass } from "@/lib/form-state";

export function ContractActions({
  contractId,
  status,
}: {
  contractId: string;
  status: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(
    action: (id: string) => Promise<{ error?: string; success?: string }>,
  ) {
    setError(null);
    startTransition(async () => {
      const result = await action(contractId);
      if (result.error) setError(result.error);
    });
  }

  return (
    <div className="flex items-center gap-3">
      {status === "draft" && (
        <button
          type="button"
          disabled={pending}
          className={buttonSecondaryClass}
          onClick={() => run(activateContract)}
        >
          {pending ? "Working…" : "Activate contract"}
        </button>
      )}
      {status === "active" && (
        <button
          type="button"
          disabled={pending}
          className={buttonSecondaryClass}
          onClick={() => run(terminateContract)}
        >
          {pending ? "Working…" : "Terminate contract"}
        </button>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

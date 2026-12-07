"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  offlineDb,
  OP_TYPE_LABELS,
  pendingOpCount,
  rejectedOpCount,
} from "@/lib/offline/db";
import {
  dismissRejectedOp,
  flushOutbox,
  retryRejectedOp,
} from "@/lib/offline/sync";
import { useLocale } from "@/lib/i18n/client";

export function SyncIndicator() {
  const router = useRouter();
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [pending, setPending] = useState(0);
  const [rejected, setRejected] = useState(0);
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [showRejected, setShowRejected] = useState(false);
  const busyRef = useRef(false);

  const refreshCounts = useCallback(async () => {
    setPending(await pendingOpCount());
    setRejected(await rejectedOpCount());
  }, []);

  const sync = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const outcome = await flushOutbox();
      if (outcome.kind === "synced") {
        const parts: string[] = [];
        if (outcome.applied > 0)
          parts.push(
            isAr ? `تمت مزامنة ${outcome.applied}` : `${outcome.applied} synced`,
          );
        if (outcome.rejected > 0)
          parts.push(
            isAr ? `مرفوض ${outcome.rejected}` : `${outcome.rejected} rejected`,
          );
        setMessage(
          parts.join(", ") || (isAr ? "لا توجد تحديثات" : "Nothing to sync"),
        );
        if (outcome.applied > 0) router.refresh();
      } else if (outcome.kind === "offline") {
        setMessage(
          isAr
            ? "غير متصل — ستتم المحاولة عند الاتصال"
            : "Offline — will retry when connected",
        );
      } else if (outcome.kind === "unauthenticated") {
        setMessage(
          isAr
            ? "تم تسجيل الخروج — أعد الدخول للمزامنة"
            : "Signed out — sign in again to sync",
        );
      } else if (outcome.kind === "failed") {
        setMessage(outcome.error);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
      await refreshCounts();
    }
  }, [isAr, refreshCounts, router]);

  useEffect(() => {
    setOnline(navigator.onLine);
    void refreshCounts();

    const onOnline = () => {
      setOnline(true);
      void sync();
    };
    const onOffline = () => setOnline(false);
    const onQueued = () => {
      void refreshCounts();
      void sync();
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("opht:op-queued", onQueued);
    const interval = setInterval(() => {
      if (navigator.onLine) void sync();
    }, 30_000);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("opht:op-queued", onQueued);
      clearInterval(interval);
    };
  }, [refreshCounts, sync]);

  return (
    <div className="relative flex items-center gap-2 text-xs">
      <span
        className={
          online
            ? "h-2 w-2 rounded-full bg-emerald-500"
            : "h-2 w-2 rounded-full bg-amber-500"
        }
        title={
          online
            ? isAr
              ? "متصل"
              : "Online"
            : isAr
              ? "غير متصل"
              : "Offline"
        }
      />
      {pending > 0 && (
        <button
          type="button"
          onClick={() => void sync()}
          disabled={busy}
          className="rounded bg-amber-50 px-2 py-0.5 text-amber-700 hover:bg-amber-100 disabled:opacity-60"
        >
          {busy
            ? isAr
              ? "جارٍ المزامنة…"
              : "Syncing…"
            : isAr
              ? `${pending} بانتظار المزامنة`
              : `${pending} queued — sync now`}
        </button>
      )}
      {rejected > 0 && (
        <button
          type="button"
          onClick={() => setShowRejected((v) => !v)}
          className="rounded bg-rose-50 px-2 py-0.5 text-rose-700 hover:bg-rose-100"
        >
          {isAr ? `${rejected} مرفوض` : `${rejected} rejected`}
        </button>
      )}
      {message && <span className="text-slate-500">{message}</span>}

      {showRejected && rejected > 0 && (
        <div className="absolute end-0 top-6 z-50 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
          <p className="text-xs font-medium text-slate-900">
            {isAr ? "مرفوض من الخادم" : "Rejected by the server"}
          </p>
          <RejectedList onDone={() => void refreshCounts()} isAr={isAr} />
        </div>
      )}
    </div>
  );
}

function RejectedList({
  onDone,
  isAr,
}: {
  onDone: () => void;
  isAr: boolean;
}) {
  const [items, setItems] = useState<
    { clientOpId: string; type: string; error: string }[]
  >([]);

  useEffect(() => {
    offlineDb.rejected.toArray().then((rows) =>
      setItems(
        rows.map((r) => ({
          clientOpId: r.clientOpId,
          type: OP_TYPE_LABELS[r.type],
          error: r.error,
        })),
      ),
    );
  }, []);

  if (items.length === 0) {
    return (
      <p className="mt-2 text-xs text-slate-500">
        {isAr ? "لا توجد عمليات مرفوضة." : "Nothing rejected."}
      </p>
    );
  }

  return (
    <ul className="mt-2 space-y-2">
      {items.map((item) => (
        <li
          key={item.clientOpId}
          className="rounded-lg border border-slate-100 p-2"
        >
          <p className="text-xs font-medium text-slate-800">{item.type}</p>
          <p className="text-xs text-rose-600">{item.error}</p>
          <div className="mt-1 flex gap-2">
            <button
              type="button"
              className="text-xs text-slate-900 underline hover:text-slate-600"
              onClick={async () => {
                await retryRejectedOp(item.clientOpId);
                onDone();
              }}
            >
              {isAr ? "إعادة المحاولة" : "Queue again"}
            </button>
            <button
              type="button"
              className="text-xs text-slate-500 underline hover:text-slate-800"
              onClick={async () => {
                await dismissRejectedOp(item.clientOpId);
                onDone();
              }}
            >
              {isAr ? "تجاهل" : "Discard"}
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

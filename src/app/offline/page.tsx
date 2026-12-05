import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-lg font-semibold text-gray-900">You are offline</h1>
      <p className="mt-2 text-sm text-gray-600">
        Pages you opened recently are still available from the last time you
        were connected. Anything you submit while offline (status changes,
        notes, time, parts, PM checklists) is queued on this device and syncs
        automatically when the connection returns.
      </p>
      <p className="mt-2 text-sm text-gray-600">
        Nothing is lost by closing the app: the queue lives on this device
        until it syncs.
      </p>
    </main>
  );
}

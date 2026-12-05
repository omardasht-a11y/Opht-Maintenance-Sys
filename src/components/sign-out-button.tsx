"use client";

import { signOut } from "next-auth/react";
import { clearOfflineData } from "@/lib/offline/db";

export default function SignOutButton() {
  async function handleSignOut() {
    try {
      await clearOfflineData();
      if (typeof caches !== "undefined") {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch {
      // Best-effort cleanup; always proceed with sign-out.
    }
    await signOut({ callbackUrl: "/login" });
  }

  return (
    <button
      onClick={handleSignOut}
      className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
    >
      Sign out
    </button>
  );
}

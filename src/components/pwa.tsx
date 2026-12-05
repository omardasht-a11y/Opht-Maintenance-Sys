"use client";

import { useEffect } from "react";

/** Registers the service worker once on the client. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Registration is a progressive enhancement; the app works without it.
      });
    }
  }, []);

  return null;
}

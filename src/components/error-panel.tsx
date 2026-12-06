"use client";

import Link from "next/link";
import { useEffect } from "react";

export function ErrorPanel({
  error,
  reset,
  homeHref,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  homeHref: string;
}) {
  useEffect(() => {
    console.error("[ui] route error", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg rounded-lg border border-red-200 bg-white p-6 text-center">
      <h1 className="text-lg font-semibold text-gray-900">
        This page could not be loaded
      </h1>
      <p className="mt-2 text-sm text-gray-600">
        An unexpected error occurred. You can retry, or go back to the start
        page.
      </p>
      {error.digest && (
        <p className="mt-2 font-mono text-xs text-gray-400">
          Reference: {error.digest}
        </p>
      )}
      <div className="mt-6 flex justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          Try again
        </button>
        <Link
          href={homeHref}
          className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}

export function NotFoundPanel({ homeHref }: { homeHref: string }) {
  return (
    <div className="mx-auto max-w-lg rounded-lg border border-gray-200 bg-white p-6 text-center">
      <h1 className="text-lg font-semibold text-gray-900">Not found</h1>
      <p className="mt-2 text-sm text-gray-600">
        The record you are looking for does not exist or you do not have
        access to it.
      </p>
      <Link
        href={homeHref}
        className="mt-6 inline-block rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
      >
        Go home
      </Link>
    </div>
  );
}

export function LoadingPanel() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-6 w-48 rounded bg-gray-200" />
      <div className="h-4 w-80 rounded bg-gray-100" />
      <div className="space-y-2 rounded-lg border border-gray-200 bg-white p-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-4 rounded bg-gray-100" />
        ))}
      </div>
    </div>
  );
}

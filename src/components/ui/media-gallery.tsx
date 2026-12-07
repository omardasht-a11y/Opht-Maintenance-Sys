"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Image as ImageIcon,
  Maximize2,
  X,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/client";

export type MediaAttachment = {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
};

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function MediaGallery({ items }: { items: MediaAttachment[] }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const imageItems = items.filter((i) => i.contentType.startsWith("image/"));

  useEffect(() => {
    if (lightboxIndex === null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setLightboxIndex(null);
      if (e.key === "ArrowRight") {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % imageItems.length,
        );
      }
      if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + imageItems.length) % imageItems.length,
        );
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIndex, imageItems.length]);

  if (items.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        {isAr ? "لا توجد صور أو فيديوهات مرفقة." : "No photos or videos attached."}
      </p>
    );
  }

  const activeImage =
    lightboxIndex !== null ? imageItems[lightboxIndex] ?? null : null;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((item) => {
          const isVideo = item.contentType.startsWith("video/");
          const isImage = item.contentType.startsWith("image/");
          const inlineUrl = `/api/attachments/${item.id}?inline=1`;
          const downloadUrl = `/api/attachments/${item.id}`;
          const imgIdx = isImage
            ? imageItems.findIndex((x) => x.id === item.id)
            : -1;

          return (
            <div
              key={item.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-[#0B1526]"
            >
              <div className="relative aspect-video bg-slate-950">
                {isVideo ? (
                  <video
                    src={inlineUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-contain"
                  />
                ) : isImage ? (
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(imgIdx)}
                    className="group relative block h-full w-full cursor-zoom-in"
                    aria-label={isAr ? "تكبير الصورة" : "View full image"}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={inlineUrl}
                      alt={item.fileName}
                      className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-slate-950/0 transition group-hover:bg-slate-950/35">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/85 px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition group-hover:opacity-100">
                        <Maximize2 className="h-3.5 w-3.5 text-teal-400" />
                        {isAr ? "عرض بالحجم الكامل" : "View full size"}
                      </span>
                    </span>
                  </button>
                ) : null}

                <span className="pointer-events-none absolute start-2 top-2 inline-flex items-center gap-1 rounded-md bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                  {isVideo ? (
                    <>
                      <Film className="h-3 w-3 text-teal-400" />
                      {isAr ? "فيديو" : "Video"}
                    </>
                  ) : (
                    <>
                      <ImageIcon className="h-3 w-3 text-teal-400" />
                      {isAr ? "صورة" : "Photo"}
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {item.fileName}
                  </p>
                  <p className="font-mono text-[11px] text-slate-400">
                    {formatSize(item.sizeBytes)}
                  </p>
                </div>
                <a
                  href={downloadUrl}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 transition hover:border-teal-500 hover:text-[#0F766E] dark:border-slate-700 dark:bg-[#0D1A2D] dark:text-slate-200 dark:hover:border-teal-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isAr ? "تنزيل" : "Download"}
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Fullscreen Image Lightbox */}
      {activeImage && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[92vh] max-w-5xl flex-col items-center gap-3"
          >
            <div className="flex w-full items-center justify-between gap-4 text-white">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {activeImage.fileName}
                </p>
                <p className="font-mono text-xs text-slate-400">
                  {formatSize(activeImage.sizeBytes)}
                  {imageItems.length > 1
                    ? ` · ${(lightboxIndex ?? 0) + 1} / ${imageItems.length}`
                    : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/attachments/${activeImage.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isAr ? "تنزيل" : "Download"}
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  aria-label={isAr ? "إغلاق" : "Close"}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white transition hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative flex items-center justify-center">
              {imageItems.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((prev) =>
                      prev === null
                        ? null
                        : (prev - 1 + imageItems.length) % imageItems.length,
                    )
                  }
                  aria-label={isAr ? "السابق" : "Previous"}
                  className="me-3 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/25"
                >
                  <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
                </button>
              )}

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/attachments/${activeImage.id}?inline=1`}
                alt={activeImage.fileName}
                className="max-h-[80vh] max-w-[82vw] rounded-xl object-contain shadow-2xl"
              />

              {imageItems.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((prev) =>
                      prev === null ? null : (prev + 1) % imageItems.length,
                    )
                  }
                  aria-label={isAr ? "التالي" : "Next"}
                  className="ms-3 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/25"
                >
                  <ChevronRight className="h-5 w-5 rtl:rotate-180" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

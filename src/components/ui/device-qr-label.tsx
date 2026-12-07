"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Printer, QrCode, ExternalLink } from "lucide-react";
import { useLocale } from "@/lib/i18n/client";

export function DeviceQrLabel({
  deviceId,
  deviceName,
  serialNumber,
  assetTag,
  clientName,
  siteName,
}: {
  deviceId: string;
  deviceName: string;
  serialNumber: string;
  assetTag: string | null;
  clientName: string;
  siteName: string;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [target, setTarget] = useState<"portal" | "staff">("portal");
  const [dataUrl, setDataUrl] = useState<string>("");
  const [fullUrl, setFullUrl] = useState<string>("");

  useEffect(() => {
    const origin = window.location.origin;
    const path =
      target === "portal"
        ? `/portal/tickets/new?deviceId=${deviceId}`
        : `/devices/${deviceId}`;
    const url = `${origin}${path}`;
    setFullUrl(url);
    QRCode.toDataURL(url, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0B2545", light: "#FFFFFF" },
    })
      .then(setDataUrl)
      .catch(() => {});
  }, [deviceId, target]);

  function handlePrint() {
    if (!dataUrl) return;
    const w = window.open("", "_blank", "width=420,height=520");
    if (!w) return;
    const heading =
      target === "portal"
        ? isAr
          ? "امسح الرمز للإبلاغ عن عطل"
          : "Scan to Report Fault"
        : isAr
          ? "بطاقة أصل طبي — ملف الجهاز"
          : "Medical Asset Tag — Device Profile";
    const safe = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    w.document.write(`<!doctype html>
<html dir="${isAr ? "rtl" : "ltr"}">
<head>
  <meta charset="utf-8" />
  <title>QR — ${safe(serialNumber)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 16px; display: flex; justify-content: center; }
    .sticker { width: 320px; border: 2px solid #0B2545; border-radius: 10px; padding: 14px; text-align: center; }
    .brand { font-size: 11px; font-weight: 700; color: #0F766E; letter-spacing: 0.04em; text-transform: uppercase; }
    .title { font-size: 14px; font-weight: 700; color: #0B2545; margin-top: 4px; }
    .meta { font-size: 11px; color: #334155; margin-top: 2px; }
    .qr { margin: 10px auto; width: 170px; height: 170px; display: block; }
    .sn { font-family: ui-monospace, monospace; font-size: 12px; font-weight: 700; color: #0F172A; }
    .cta { margin-top: 6px; font-size: 11px; font-weight: 600; color: #0F766E; border-top: 1px dashed #CBD5E1; padding-top: 6px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="sticker">
    <div class="brand">OPHT MAINTENANCE PRO</div>
    <div class="title">${safe(deviceName)}</div>
    <div class="meta">${safe(clientName)} · ${safe(siteName)}</div>
    <img class="qr" src="${dataUrl}" alt="QR" />
    <div class="sn">SN: ${safe(serialNumber)}${assetTag ? ` · ${safe(assetTag)}` : ""}</div>
    <div class="cta">${safe(heading)}</div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    w.document.close();
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1A2D]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="h-4 w-4 text-[#0F766E]" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {isAr ? "ملصق رمز الاستجابة السريعة (QR)" : "QR Asset Sticker"}
          </h3>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-[#0B1526]">
          <button
            type="button"
            onClick={() => setTarget("portal")}
            className={`rounded-md px-2 py-1 font-medium transition ${
              target === "portal"
                ? "bg-[#0B2545] text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            {isAr ? "بلاغ عطل" : "Report Fault"}
          </button>
          <button
            type="button"
            onClick={() => setTarget("staff")}
            className={`rounded-md px-2 py-1 font-medium transition ${
              target === "staff"
                ? "bg-[#0B2545] text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            {isAr ? "ملف الجهاز" : "Asset Profile"}
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
        <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
          {dataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={dataUrl}
              alt={`QR ${serialNumber}`}
              className="h-full w-full"
            />
          ) : (
            <div className="h-28 w-28 animate-pulse rounded bg-slate-100" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            {target === "portal"
              ? isAr
                ? "اطبع هذا الملصق وألصقه على الجهاز ليتمكن الطاقم الطبي من مسحه وفتح بلاغ عطل فوري لهذا الجهاز بالتحديد."
                : "Print and affix this sticker on the device so clinical staff can scan it to open a pre-filled fault ticket for this exact unit."
              : isAr
                ? "يمسح مهندس الصيانة هذا الرمز لفتح ملف الجهاز الكامل وسجل الصيانة والمعايرة مباشرة."
                : "Biomedical engineers scan this sticker to jump straight to the 360° asset profile, service history, and calibrations."}
          </p>
          <p className="truncate font-mono text-[11px] text-slate-400">
            {fullUrl}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handlePrint}
              disabled={!dataUrl}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#133560] disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              {isAr ? "طباعة الملصق" : "Print sticker"}
            </button>
            {fullUrl && (
              <a
                href={fullUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-teal-500 hover:text-[#0F766E] dark:border-slate-700 dark:text-slate-300"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {isAr ? "اختبار الرابط" : "Open link"}
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

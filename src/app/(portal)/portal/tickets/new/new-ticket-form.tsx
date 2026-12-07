"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Microscope,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  Wrench,
} from "lucide-react";
import { createPortalTicket, requestPhotoUpload } from "../../../actions";
import type { ActionState } from "@/lib/form-state";
import { buttonClass, inputClass, labelClass } from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";
import {
  DEVICE_CATEGORY_LABELS,
  DEVICE_OWNERSHIP_LABELS,
  DEVICE_RISK_CLASS_LABELS,
  DEVICE_STATUS_LABELS,
} from "@/lib/labels";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import type { DeviceCategory } from "@/db/schema";

type DeviceStatusKey = keyof typeof DEVICE_STATUS_LABELS;
type DeviceRiskClassKey = keyof typeof DEVICE_RISK_CLASS_LABELS;
type DeviceOwnershipKey = keyof typeof DEVICE_OWNERSHIP_LABELS;

const MAX_FILES = 6;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
];
const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
];
const ACCEPT_ALL = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES].join(",");

export type PortalTicketDevice = {
  id: string;
  label: string;
  serialNumber: string;
  status: DeviceStatusKey;
  assetTag: string | null;
  udi: string | null;
  softwareVersion: string | null;
  department: string | null;
  roomLocation: string | null;
  riskClass: DeviceRiskClassKey | null;
  ownershipType: DeviceOwnershipKey | null;
  supplierVendor: string | null;
  installationDate: string | null;
  purchaseDate: string | null;
  warrantyUntil: string | null;
  endOfSupportDate: string | null;
  notes: string | null;
  siteName: string;
  manufacturer: string;
  model: string;
  category: DeviceCategory;
  gmdnCode: string | null;
  recommendedPmIntervalDays: number | null;
  calibrationIntervalDays: number | null;
  electricalSafetyStandard: string | null;
  expectedLifespanYears: number | null;
  modelNotes: string | null;
};

type LocalMedia = {
  id: string;
  file: File;
  kind: "image" | "video";
  previewUrl: string;
};

const SYMPTOM_PRESETS: Array<{ en: string; ar: string }> = [
  { en: "Device won't power on", ar: "الجهاز لا يعمل / لا يستجيب للطاقة" },
  { en: "Error code on display", ar: "ظهور رمز خطأ على الشاشة" },
  { en: "Optical / laser misalignment", ar: "خلل في المحاذاة البصرية أو الليزر" },
  { en: "Fluidics / aspiration fault", ar: "مشكلة في السوائل أو الشفط" },
  { en: "Touchscreen / display frozen", ar: "توقف الشاشة أو اللمس عن الاستجابة" },
  { en: "Calibration drift / inaccurate readings", ar: "انحراف المعايرة أو قراءات غير دقيقة" },
];

const PRIORITY_OPTIONS: Array<{
  value: "low" | "normal" | "high" | "urgent";
  en: string;
  ar: string;
  enDesc: string;
  arDesc: string;
  ring: string;
}> = [
  {
    value: "low",
    en: "Low",
    ar: "منخفضة",
    enDesc: "Minor cosmetic or routine check",
    arDesc: "ملاحظة بسيطة أو فحص روتيني",
    ring: "border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/40",
  },
  {
    value: "normal",
    en: "Normal",
    ar: "عادية",
    enDesc: "Standard service turnaround",
    arDesc: "أولوية صيانة قياسية",
    ring: "border-sky-400/60 bg-sky-500/10 dark:border-sky-400/50",
  },
  {
    value: "high",
    en: "High",
    ar: "مرتفعة",
    enDesc: "Degraded performance, needs prompt visit",
    arDesc: "تراجع بالأداء ويتطلب زيارة سريعة",
    ring: "border-amber-400/70 bg-amber-500/10 dark:border-amber-400/50",
  },
  {
    value: "urgent",
    en: "Urgent",
    ar: "عاجلة",
    enDesc: "Device down — patient care impacted",
    arDesc: "توقف الجهاز وتأثر رعاية المرضى",
    ring: "border-rose-500/70 bg-rose-500/10 dark:border-rose-500/50",
  },
];

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function NewTicketForm({
  deviceOptions,
  initialDeviceId,
}: {
  deviceOptions: PortalTicketDevice[];
  initialDeviceId?: string;
}) {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";

  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    initialDeviceId ?? (deviceOptions.length === 1 ? deviceOptions[0].id : ""),
  );
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">(
    "normal",
  );
  const [media, setMedia] = useState<LocalMedia[]>([]);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const anyInputRef = useRef<HTMLInputElement>(null);

  const selectedDevice = useMemo(
    () => deviceOptions.find((d) => d.id === selectedDeviceId) ?? null,
    [deviceOptions, selectedDeviceId],
  );

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      for (const m of media) URL.revokeObjectURL(m.previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [state, action, pending] = useActionState(
    async (_prev: ActionState, formData: FormData) => {
      if (!selectedDeviceId) {
        return {
          error: isAr
            ? "يرجى اختيار الجهاز المتأثر قبل إرسال البلاغ."
            : "Please select the affected device before submitting.",
        };
      }

      const uploadedMeta: {
        fileName: string;
        objectKey: string;
        contentType: string;
        sizeBytes: number;
      }[] = [];

      for (let i = 0; i < media.length; i++) {
        const item = media[i];
        setUploadStatus(
          isAr
            ? `جارٍ رفع المرفق ${i + 1} من ${media.length}...`
            : `Uploading attachment ${i + 1} of ${media.length}...`,
        );
        const result = await requestPhotoUpload(
          item.file.name,
          item.file.type,
          item.file.size,
        );
        if ("error" in result) {
          setUploadStatus(null);
          setMediaError(result.error);
          return { error: result.error };
        }
        const res = await fetch(result.uploadUrl, {
          method: "PUT",
          body: item.file,
          headers: { "Content-Type": item.file.type },
        });
        if (!res.ok) {
          const msg = isAr
            ? `فشل رفع الملف "${item.file.name}". يرجى المحاولة مجدداً.`
            : `File "${item.file.name}" failed to upload. Please try again.`;
          setUploadStatus(null);
          setMediaError(msg);
          return { error: msg };
        }
        uploadedMeta.push({
          fileName: item.file.name,
          objectKey: result.objectKey,
          contentType: item.file.type,
          sizeBytes: item.file.size,
        });
      }

      setUploadStatus(null);
      formData.set("deviceId", selectedDeviceId);
      formData.set("priority", priority);
      formData.set("photos", JSON.stringify(uploadedMeta));
      return createPortalTicket(_prev, formData);
    },
    {} as ActionState,
  );

  function addFiles(files: FileList | null) {
    if (!files) return;
    setMediaError(null);
    const next: LocalMedia[] = [...media];
    for (const file of Array.from(files)) {
      if (next.length >= MAX_FILES) {
        setMediaError(
          isAr
            ? `الحد الأقصى ${MAX_FILES} ملفات (صور وفيديو) لكل بلاغ.`
            : `At most ${MAX_FILES} files (photos & videos) per ticket.`,
        );
        break;
      }
      const isImage = ALLOWED_IMAGE_TYPES.includes(file.type);
      const isVideo = ALLOWED_VIDEO_TYPES.includes(file.type);
      if (!isImage && !isVideo) {
        setMediaError(
          isAr
            ? `الملف "${file.name}" غير مدعوم. الأنواع المسموحة: صور (JPEG, PNG, WebP, HEIC) أو فيديو (MP4, WebM, MOV).`
            : `"${file.name}" is not supported. Allowed: images (JPEG, PNG, WebP, HEIC) or videos (MP4, WebM, MOV).`,
        );
        continue;
      }
      const limit = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (file.size > limit) {
        const mb = Math.round(limit / (1024 * 1024));
        setMediaError(
          isAr
            ? `حجم "${file.name}" أكبر من الحد المسموح (${mb} ميجابايت).`
            : `"${file.name}" exceeds the ${mb} MB limit.`,
        );
        continue;
      }
      next.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
        file,
        kind: isVideo ? "video" : "image",
        previewUrl: URL.createObjectURL(file),
      });
    }
    setMedia(next);
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (videoInputRef.current) videoInputRef.current.value = "";
    if (anyInputRef.current) anyInputRef.current.value = "";
  }

  function removeMedia(id: string) {
    setMedia((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  }

  if (state.success) {
    return (
      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <p className="mt-3 text-base font-semibold text-emerald-700 dark:text-emerald-300">
          {isAr
            ? `تم إرسال التذكرة ${state.success} بنجاح`
            : `Ticket ${state.success} submitted`}
        </p>
        <p className="mt-1 text-sm text-emerald-700/80 dark:text-emerald-200/80">
          {isAr
            ? "تم إشعار فريق الصيانة فوراً ويمكنك متابعة حالة البلاغ من قسم تذاكر الدعم."
            : "Our service team has been notified immediately and you can follow progress under Support Tickets."}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <Link href="/portal/tickets" className={buttonClass}>
            {isAr ? "عرض التذاكر" : "View tickets"}
          </Link>
          <Link
            href="/portal"
            className="text-sm font-medium text-slate-600 underline hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            {isAr ? "العودة إلى النظرة العامة" : "Back to overview"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-6">
      {/* 1. REQUIRED DEVICE SELECTOR + FULL DEVICE SPECIFICATIONS CARD */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Microscope className="h-4 w-4 text-[#0F766E]" />
          <label htmlFor="deviceId" className={`${labelClass} mb-0`}>
            {isAr ? "الجهاز المتأثر *" : "Affected device *"}
          </label>
        </div>

        <select
          id="deviceId"
          name="deviceId"
          required
          value={selectedDeviceId}
          onChange={(e) => setSelectedDeviceId(e.target.value)}
          className={inputClass}
        >
          <option value="" disabled>
            {isAr
              ? "اختر الجهاز المصاب بالعطل (مطلوب)..."
              : "Select the affected device (required)..."}
          </option>
          {deviceOptions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>

        {/* Full Device + Model Data Panel */}
        {selectedDevice && (
          <div className="rounded-xl border border-teal-500/30 bg-teal-50/40 p-4 dark:border-teal-500/25 dark:bg-[#0B1526]">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-teal-500/20 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-teal-400">
                  {isAr
                    ? "بيانات الجهاز الكاملة ومواصفات الطراز"
                    : "Complete device record & model specifications"}
                </p>
                <h3 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                  {selectedDevice.manufacturer} {selectedDevice.model}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge
                  label={tr(DEVICE_STATUS_LABELS[selectedDevice.status])}
                  tone={statusTone(selectedDevice.status)}
                />
                <StatusBadge
                  label={tr(DEVICE_CATEGORY_LABELS[selectedDevice.category])}
                  tone="teal"
                  dot={false}
                />
                {selectedDevice.riskClass && (
                  <StatusBadge
                    label={tr(DEVICE_RISK_CLASS_LABELS[selectedDevice.riskClass])}
                    tone={
                      selectedDevice.riskClass === "class_iii"
                        ? "danger"
                        : selectedDevice.riskClass === "class_iib"
                          ? "warning"
                          : "neutral"
                    }
                    dot={false}
                  />
                )}
              </div>
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs sm:grid-cols-3 lg:grid-cols-4">
              <SpecCell
                label={isAr ? "الرقم التسلسلي" : "Serial number"}
                value={selectedDevice.serialNumber}
                mono
              />
              <SpecCell
                label={isAr ? "الموقع / الفرع" : "Site"}
                value={selectedDevice.siteName}
              />
              <SpecCell
                label={isAr ? "القسم" : "Department"}
                value={selectedDevice.department}
              />
              <SpecCell
                label={isAr ? "الغرفة / الجناح" : "Room / location"}
                value={selectedDevice.roomLocation}
              />
              <SpecCell
                label={isAr ? "رمز الأصل (Asset Tag)" : "Asset tag"}
                value={selectedDevice.assetTag}
                mono
              />
              <SpecCell
                label={isAr ? "المعرف الفريد (UDI)" : "UDI"}
                value={selectedDevice.udi}
                mono
              />
              <SpecCell
                label={isAr ? "إصدار البرنامج" : "Software / firmware"}
                value={selectedDevice.softwareVersion}
                mono
              />
              <SpecCell
                label={isAr ? "نوع الملكية" : "Ownership"}
                value={
                  selectedDevice.ownershipType
                    ? tr(DEVICE_OWNERSHIP_LABELS[selectedDevice.ownershipType])
                    : null
                }
              />
              <SpecCell
                label={isAr ? "المورد / الوكيل" : "Supplier / vendor"}
                value={selectedDevice.supplierVendor}
              />
              <SpecCell
                label={isAr ? "تاريخ التركيب" : "Install date"}
                value={selectedDevice.installationDate}
                mono
              />
              <SpecCell
                label={isAr ? "تاريخ الشراء" : "Purchase date"}
                value={selectedDevice.purchaseDate}
                mono
              />
              <SpecCell
                label={isAr ? "الضمان حتى" : "Warranty until"}
                value={selectedDevice.warrantyUntil}
                mono
              />
              <SpecCell
                label={isAr ? "نهاية الدعم (EOS)" : "End of support"}
                value={selectedDevice.endOfSupportDate}
                mono
              />
              <SpecCell
                label={isAr ? "رمز GMDN" : "GMDN code"}
                value={selectedDevice.gmdnCode}
                mono
              />
              <SpecCell
                label={isAr ? "دورية الصيانة الوقائية" : "Recommended PM"}
                value={
                  selectedDevice.recommendedPmIntervalDays
                    ? isAr
                      ? `كل ${selectedDevice.recommendedPmIntervalDays} يوم`
                      : `Every ${selectedDevice.recommendedPmIntervalDays} days`
                    : null
                }
              />
              <SpecCell
                label={isAr ? "دورية المعايرة" : "Calibration interval"}
                value={
                  selectedDevice.calibrationIntervalDays
                    ? isAr
                      ? `كل ${selectedDevice.calibrationIntervalDays} يوم`
                      : `Every ${selectedDevice.calibrationIntervalDays} days`
                    : null
                }
              />
              <SpecCell
                label={isAr ? "معيار السلامة الكهربائية" : "Electrical safety"}
                value={selectedDevice.electricalSafetyStandard}
              />
              <SpecCell
                label={isAr ? "العمر الافتراضي" : "Expected lifespan"}
                value={
                  selectedDevice.expectedLifespanYears
                    ? isAr
                      ? `${selectedDevice.expectedLifespanYears} سنوات`
                      : `${selectedDevice.expectedLifespanYears} years`
                    : null
                }
              />
            </dl>

            {(selectedDevice.notes || selectedDevice.modelNotes) && (
              <div className="mt-3 space-y-1 border-t border-teal-500/20 pt-2.5 text-xs text-slate-600 dark:text-slate-300">
                {selectedDevice.notes && (
                  <p>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {isAr ? "ملاحظات الجهاز: " : "Device notes: "}
                    </span>
                    {selectedDevice.notes}
                  </p>
                )}
                {selectedDevice.modelNotes && (
                  <p>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {isAr ? "ملاحظات الطراز: " : "Model notes: "}
                    </span>
                    {selectedDevice.modelNotes}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. ISSUE TITLE + QUICK SYMPTOM CHIPS */}
      <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-[#0F766E]" />
          <label htmlFor="title" className={`${labelClass} mb-0`}>
            {isAr ? "عنوان البلاغ *" : "Issue summary *"}
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-[#0F766E]" />
            {isAr ? "أعطال شائعة:" : "Common faults:"}
          </span>
          {SYMPTOM_PRESETS.map((s) => (
            <button
              key={s.en}
              type="button"
              onClick={() => setTitle(isAr ? s.ar : s.en)}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-500 hover:text-[#0F766E] dark:border-slate-700 dark:bg-[#0B1526] dark:text-slate-300 dark:hover:border-teal-400 dark:hover:text-teal-300"
            >
              {isAr ? s.ar : s.en}
            </button>
          ))}
        </div>

        <input
          id="title"
          name="title"
          type="text"
          required
          maxLength={200}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputClass}
          placeholder={
            isAr
              ? "ملخص قصير، مثال: جهاز الفاكو لا يعمل أو يظهر رمز خطأ E-42"
              : "Short summary, e.g. Phaco machine won't power on or shows error E-42"
          }
        />

        <div>
          <label htmlFor="description" className={labelClass}>
            {isAr ? "وصف المشكلة بالتفصيل *" : "Detailed fault description *"}
          </label>
          <textarea
            id="description"
            name="description"
            required
            rows={4}
            maxLength={5000}
            className={inputClass}
            placeholder={
              isAr
                ? "ماذا حدث، متى بدأت المشكلة، أي رموز خطأ أو أصوات غير طبيعية، وما الخطوات التي جربتها بالفعل..."
                : "What happened, when it started, any error codes or unusual sounds, and what troubleshooting steps you already tried..."
            }
          />
        </div>
      </section>

      {/* 3. VISUAL CLINICAL PRIORITY SELECTOR */}
      <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-[#0F766E]" />
          <span className={`${labelClass} mb-0`}>
            {isAr ? "درجة الأولوية *" : "Clinical priority *"}
          </span>
        </div>
        <input type="hidden" name="priority" value={priority} />
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {PRIORITY_OPTIONS.map((opt) => {
            const active = priority === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPriority(opt.value)}
                className={`rounded-xl border p-3 text-start transition ${
                  active
                    ? `${opt.ring} ring-2 ring-[#0F766E]`
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B1526] dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {isAr ? opt.ar : opt.en}
                  </span>
                  {active && (
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F766E]" />
                  )}
                </div>
                <p className="mt-1 text-xs leading-snug text-slate-500 dark:text-slate-400">
                  {isAr ? opt.arDesc : opt.enDesc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. PHOTOS & VIDEO UPLOAD DROPZONE */}
      <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`${labelClass} mb-0`}>
            {isAr
              ? `الصور والفيديو المرفقة (${media.length} / ${MAX_FILES})`
              : `Photos & video attachments (${media.length} / ${MAX_FILES})`}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? "صور حتى 10 ميجابايت · فيديو (MP4 / WebM / MOV) حتى 100 ميجابايت"
              : "Photos up to 10 MB · Videos (MP4 / WebM / MOV) up to 100 MB"}
          </span>
        </div>

        {/* Hidden native inputs */}
        <input
          ref={imageInputRef}
          type="file"
          accept={ALLOWED_IMAGE_TYPES.join(",")}
          multiple
          onChange={(e) => addFiles(e.target.files)}
          className="hidden"
        />
        <input
          ref={videoInputRef}
          type="file"
          accept={ALLOWED_VIDEO_TYPES.join(",")}
          multiple
          onChange={(e) => addFiles(e.target.files)}
          className="hidden"
        />
        <input
          ref={anyInputRef}
          type="file"
          accept={ACCEPT_ALL}
          multiple
          onChange={(e) => addFiles(e.target.files)}
          className="hidden"
        />

        {/* Custom bilingual dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            addFiles(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
            isDragging
              ? "border-[#0F766E] bg-teal-500/10"
              : "border-slate-300 bg-slate-50/50 dark:border-slate-700 dark:bg-[#0B1526]"
          }`}
        >
          <UploadCloud className="h-8 w-8 text-[#0F766E]" />
          <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
            {isAr
              ? "اسحب وأفلت الصور أو مقاطع الفيديو هنا، أو اختر من جهازك"
              : "Drag & drop photos or videos here, or choose from your device"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? "تساعد الصور الواضحة ومقاطع الفيديو القصيرة للعطل فريق الهندسة على تشخيص المشكلة وإحضار قطع الغيار المناسبة."
              : "Clear photos or a short video of the fault help biomedical engineers diagnose the issue and bring the right spare parts."}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={media.length >= MAX_FILES}
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 hover:text-[#0F766E] disabled:opacity-40 dark:border-slate-700 dark:bg-[#0D1A2D] dark:text-slate-200 dark:hover:border-teal-400"
            >
              <ImageIcon className="h-4 w-4 text-[#0F766E]" />
              {isAr ? "رفع صور" : "Upload photos"}
            </button>
            <button
              type="button"
              disabled={media.length >= MAX_FILES}
              onClick={() => videoInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 hover:text-[#0F766E] disabled:opacity-40 dark:border-slate-700 dark:bg-[#0D1A2D] dark:text-slate-200 dark:hover:border-teal-400"
            >
              <Film className="h-4 w-4 text-[#0F766E]" />
              {isAr ? "رفع فيديو" : "Upload video"}
            </button>
          </div>
        </div>

        {/* Live Previews */}
        {media.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {media.map((m) => (
              <div
                key={m.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B1526]"
              >
                <div className="relative aspect-video bg-slate-950/90">
                  {m.kind === "video" ? (
                    <video
                      src={m.previewUrl}
                      controls
                      preload="metadata"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={m.previewUrl}
                      alt={m.file.name}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-md bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                    {m.kind === "video" ? (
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
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {m.file.name}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {formatBytes(m.file.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMedia(m.id)}
                    title={isAr ? "إزالة" : "Remove"}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-500 transition hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {mediaError && (
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300">
            {mediaError}
          </p>
        )}
      </section>

      {state.error && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-600 dark:text-rose-300">
          {state.error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {uploadStatus ??
            (isAr
              ? "سيتم إنشاء رقم تذكرة وإشعار فريق الصيانة فور الإرسال."
              : "A ticket number will be created and our service team notified immediately.")}
        </p>
        <button
          type="submit"
          disabled={pending || !selectedDeviceId}
          className={buttonClass}
        >
          {pending
            ? isAr
              ? "جارٍ إرسال البلاغ..."
              : "Submitting ticket..."
            : isAr
              ? "إرسال بلاغ العطل"
              : "Submit fault report"}
        </button>
      </div>
    </form>
  );
}

function SpecCell({
  label,
  value,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-[11px] text-slate-500 dark:text-slate-400">{label}</dt>
      <dd
        className={`mt-0.5 font-medium text-slate-900 dark:text-slate-100 ${
          mono ? "font-mono text-[11px]" : ""
        }`}
      >
        {value && value.trim() !== "" ? value : "—"}
      </dd>
    </div>
  );
}

"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eraser,
  Film,
  Image as ImageIcon,
  PenTool,
  ShieldCheck,
  UploadCloud,
  Zap,
} from "lucide-react";
import {
  attachWorkOrderMedia,
  requestWorkOrderMediaUpload,
  saveCustomerSignature,
  saveWorkOrderCompliance,
} from "../actions";
import {
  ACTION_CODE_LABELS,
  EST_RESULT_LABELS,
  FAILURE_CODE_LABELS,
} from "@/lib/work-orders";
import {
  buttonClass,
  buttonSecondaryClass,
  inputClass,
  labelClass,
  type ActionState,
} from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

const INITIAL: ActionState = {};

// ---------------------------------------------------------------------------
// 1. Failure/Action Codes + IEC 62353 Electrical Safety Test (EST)
// ---------------------------------------------------------------------------

export function ComplianceEstForm({
  workOrderId,
  failureCode,
  actionCode,
  estPerformed,
  estResult,
  estEarthResistanceOhm,
  estLeakageCurrentUa,
}: {
  workOrderId: string;
  failureCode: string | null;
  actionCode: string | null;
  estPerformed: boolean;
  estResult: string | null;
  estEarthResistanceOhm: string | null;
  estLeakageCurrentUa: string | null;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, action, pending] = useActionState(
    saveWorkOrderCompliance,
    INITIAL,
  );
  const [estChecked, setEstChecked] = useState(estPerformed);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={workOrderId} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="failureCode" className={labelClass}>
            {isAr ? "رمز العطل (Failure Code)" : "Failure / root-cause code"}
          </label>
          <select
            id="failureCode"
            name="failureCode"
            defaultValue={failureCode ?? ""}
            className={inputClass}
          >
            <option value="">{isAr ? "— غير محدد —" : "— Select —"}</option>
            {Object.entries(FAILURE_CODE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {isAr ? v.ar : v.en}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="actionCode" className={labelClass}>
            {isAr ? "الإجراء المتخذ (Action Code)" : "Action taken code"}
          </label>
          <select
            id="actionCode"
            name="actionCode"
            defaultValue={actionCode ?? ""}
            className={inputClass}
          >
            <option value="">{isAr ? "— غير محدد —" : "— Select —"}</option>
            {Object.entries(ACTION_CODE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {isAr ? v.ar : v.en}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* IEC 62353 Electrical Safety Test */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B1526]">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <input
            type="checkbox"
            name="estPerformed"
            checked={estChecked}
            onChange={(e) => setEstChecked(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
          />
          <Zap className="h-4 w-4 text-amber-500" />
          {isAr
            ? "تم إجراء اختبار السلامة الكهربائية (IEC 62353)"
            : "Electrical Safety Test (IEC 62353) performed"}
        </label>

        {estChecked && (
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="estResult" className={labelClass}>
                {isAr ? "نتيجة الاختبار" : "EST Result"}
              </label>
              <select
                id="estResult"
                name="estResult"
                defaultValue={estResult ?? "pass"}
                className={inputClass}
              >
                {Object.entries(EST_RESULT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {isAr ? v.ar : v.en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="estEarthResistanceOhm" className={labelClass}>
                {isAr ? "مقاومة التأريض (Ω)" : "Earth resistance (Ω)"}
              </label>
              <input
                id="estEarthResistanceOhm"
                name="estEarthResistanceOhm"
                type="number"
                step="0.001"
                min={0}
                defaultValue={estEarthResistanceOhm ?? ""}
                placeholder="0.120"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="estLeakageCurrentUa" className={labelClass}>
                {isAr ? "تيار التسريب (µA)" : "Leakage current (µA)"}
              </label>
              <input
                id="estLeakageCurrentUa"
                name="estLeakageCurrentUa"
                type="number"
                step="0.01"
                min={0}
                defaultValue={estLeakageCurrentUa ?? ""}
                placeholder="45.00"
                className={inputClass}
              />
            </div>
          </div>
        )}
      </div>

      {state.error && <p className="text-xs text-rose-600">{state.error}</p>}
      {state.success && (
        <p className="text-xs text-emerald-600 dark:text-emerald-400">
          {isAr ? "تم حفظ بيانات المطابقة واختبار السلامة." : state.success}
        </p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        <ShieldCheck className="h-4 w-4" />
        {pending
          ? isAr
            ? "جارٍ الحفظ..."
            : "Saving..."
          : isAr
            ? "حفظ رموز العطل واختبار السلامة"
            : "Save codes & EST"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 2. Customer Digital Signature Pad (Touch + Mouse Canvas)
// ---------------------------------------------------------------------------

export function CustomerSignaturePad({
  workOrderId,
  existingName,
  existingSignature,
  existingSignedAt,
}: {
  workOrderId: string;
  existingName: string | null;
  existingSignature: string | null;
  existingSignedAt: string | null;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [signerName, setSignerName] = useState(existingName ?? "");
  const [signatureData, setSignatureData] = useState(existingSignature ?? "");
  const [state, action, pending] = useActionState(saveCustomerSignature, INITIAL);

  function getPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.strokeStyle = "#0B2545";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    drawingRef.current = true;
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    setHasStroke(true);
  }

  function onPointerUp() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      setSignatureData(canvas.toDataURL("image/png"));
    }
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    setSignatureData("");
  }

  return (
    <div className="space-y-4">
      {existingSignature && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            {isAr
              ? `تم التوقيع بواسطة: ${existingName ?? "العميل"}`
              : `Signed by ${existingName ?? "Client"}`}
            {existingSignedAt && (
              <span className="font-mono text-[11px] opacity-80">
                · {existingSignedAt}
              </span>
            )}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={existingSignature}
            alt="Customer signature"
            className="mt-2 max-h-24 rounded-lg border border-slate-200 bg-white p-2"
          />
        </div>
      )}

      <form action={action} className="space-y-3">
        <input type="hidden" name="id" value={workOrderId} />
        <input type="hidden" name="signatureData" value={signatureData} />

        <div>
          <label htmlFor="signerName" className={labelClass}>
            {isAr
              ? "اسم المستلم / الطبيب الموقّع *"
              : "Client representative / doctor name *"}
          </label>
          <input
            id="signerName"
            name="signerName"
            required
            maxLength={120}
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
            placeholder={isAr ? "مثال: د. أحمد علي" : "e.g. Dr. Ahmed Ali"}
            className={inputClass}
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {isAr
                ? "وقّع داخل الإطار (باللمس أو الفأرة):"
                : "Sign inside the box (touch or mouse):"}
            </span>
            <button
              type="button"
              onClick={clearCanvas}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400"
            >
              <Eraser className="h-3.5 w-3.5" />
              {isAr ? "مسح" : "Clear"}
            </button>
          </div>
          <canvas
            ref={canvasRef}
            width={560}
            height={160}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="h-36 w-full touch-none rounded-xl border-2 border-dashed border-slate-300 bg-white cursor-crosshair dark:border-slate-700"
          />
        </div>

        {state.error && <p className="text-xs text-rose-600">{state.error}</p>}
        {state.success && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400">
            {isAr
              ? "تم حفظ توقيع العميل وسيظهر في تقرير الخدمة PDF."
              : state.success}
          </p>
        )}

        <button
          type="submit"
          disabled={pending || !hasStroke || signerName.trim().length < 2}
          className={buttonClass}
        >
          <PenTool className="h-4 w-4" />
          {pending
            ? isAr
              ? "جارٍ الحفظ..."
              : "Saving..."
            : isAr
              ? "اعتماد التوقيع الرقمي"
              : "Save digital signature"}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Work Order Photo & Video Uploader
// ---------------------------------------------------------------------------

export function WorkOrderMediaUploader({
  workOrderId,
}: {
  workOrderId: string;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const router = useRouter();
  const imgRef = useRef<HTMLInputElement>(null);
  const vidRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const req = await requestWorkOrderMediaUpload(
          workOrderId,
          file.name,
          file.type,
          file.size,
        );
        if ("error" in req) {
          setError(req.error);
          break;
        }
        const put = await fetch(req.uploadUrl, {
          method: "PUT",
          body: file,
          headers: { "Content-Type": file.type },
        });
        if (!put.ok) {
          setError(
            isAr
              ? `فشل رفع "${file.name}".`
              : `Upload failed for "${file.name}".`,
          );
          break;
        }
        const attached = await attachWorkOrderMedia(
          workOrderId,
          file.name,
          req.objectKey,
        );
        if ("error" in attached) {
          setError(attached.error);
          break;
        }
      }
      router.refresh();
    } finally {
      setBusy(false);
      if (imgRef.current) imgRef.current.value = "";
      if (vidRef.current) vidRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2.5">
      <input
        ref={imgRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple
        onChange={(e) => handleFiles(e.target.files)}
        className="hidden"
      />
      <input
        ref={vidRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
        multiple
        onChange={(e) => handleFiles(e.target.files)}
        className="hidden"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => imgRef.current?.click()}
          className={buttonSecondaryClass}
        >
          <ImageIcon className="h-4 w-4 text-[#0F766E]" />
          {isAr ? "رفع صور قبل/بعد" : "Upload photos"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => vidRef.current?.click()}
          className={buttonSecondaryClass}
        >
          <Film className="h-4 w-4 text-[#0F766E]" />
          {isAr ? "رفع فيديو (حتى 100 ميجابايت)" : "Upload video (up to 100 MB)"}
        </button>
        {busy && (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <UploadCloud className="h-3.5 w-3.5 animate-pulse text-[#0F766E]" />
            {isAr ? "جارٍ الرفع..." : "Uploading..."}
          </span>
        )}
      </div>
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}

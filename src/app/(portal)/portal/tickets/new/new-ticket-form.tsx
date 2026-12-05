"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { createPortalTicket, requestPhotoUpload } from "../../../actions";
import type { ActionState } from "@/lib/form-state";
import { buttonClass, inputClass, labelClass } from "@/lib/form-state";

const MAX_PHOTOS = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

type LocalPhoto = {
  id: string;
  file: File;
  status: "ready" | "uploading" | "uploaded" | "error";
  error?: string;
};

export function NewTicketForm({
  deviceOptions,
}: {
  deviceOptions: { id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState(
    async (_prev: ActionState, formData: FormData) => {
      // Upload the selected photos to B2 before submitting the ticket.
      const uploadedMeta: { fileName: string; objectKey: string; contentType: string; sizeBytes: number }[] = [];
      for (const photo of photos) {
        const result = await requestPhotoUpload(
          photo.file.name,
          photo.file.type,
          photo.file.size,
        );
        if ("error" in result) {
          setPhotoError(result.error);
          return { error: result.error };
        }
        const res = await fetch(result.uploadUrl, {
          method: "PUT",
          body: photo.file,
          headers: { "Content-Type": photo.file.type },
        });
        if (!res.ok) {
          const msg = `Photo "${photo.file.name}" failed to upload. Please try again.`;
          setPhotoError(msg);
          return { error: msg };
        }
        uploadedMeta.push({
          fileName: photo.file.name,
          objectKey: result.objectKey,
          contentType: photo.file.type,
          sizeBytes: photo.file.size,
        });
      }
      formData.set("photos", JSON.stringify(uploadedMeta));
      return createPortalTicket(_prev, formData);
    },
    {} as ActionState,
  );

  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function addFiles(files: FileList | null) {
    if (!files) return;
    setPhotoError(null);
    const next: LocalPhoto[] = [...photos];
    for (const file of Array.from(files)) {
      if (next.length >= MAX_PHOTOS) {
        setPhotoError(`At most ${MAX_PHOTOS} photos per ticket.`);
        break;
      }
      if (!ALLOWED_TYPES.includes(file.type)) {
        setPhotoError(`"${file.name}" is not a supported image (JPEG, PNG, WebP or HEIC).`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        setPhotoError(`"${file.name}" is larger than 10 MB.`);
        continue;
      }
      next.push({
        id: `${file.name}-${file.size}-${Date.now()}`,
        file,
        status: "ready",
      });
    }
    setPhotos(next);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removePhoto(id: string) {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  }

  if (state.success) {
    return (
      <div className="rounded-lg border border-green-200 bg-green-50 p-6 text-center">
        <p className="text-sm font-medium text-green-800">
          Ticket {state.success} submitted.
        </p>
        <p className="mt-1 text-sm text-green-700">
          You will receive a confirmation email and can follow it under Tickets.
        </p>
        <div className="mt-4 flex justify-center gap-3">
          <Link href="/portal/tickets" className={buttonClass}>
            View tickets
          </Link>
          <Link href="/portal" className="text-sm text-gray-600 underline">
            Back to overview
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4 rounded-lg border border-gray-200 bg-white p-4">
      <div>
        <label htmlFor="title" className={labelClass}>
          Title
        </label>
        <input
          id="title"
          name="title"
          type="text"
          required
          maxLength={200}
          className={inputClass}
          placeholder="Short summary, e.g. Phaco machine won't power on"
        />
      </div>

      <div>
        <label htmlFor="deviceId" className={labelClass}>
          Device (optional)
        </label>
        <select id="deviceId" name="deviceId" className={inputClass}>
          <option value="">Not device-specific</option>
          {deviceOptions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="priority" className={labelClass}>
          Priority
        </label>
        <select id="priority" name="priority" defaultValue="normal" className={inputClass}>
          <option value="low">Low</option>
          <option value="normal">Normal</option>
          <option value="high">High</option>
          <option value="urgent">Urgent — device down, patient care affected</option>
        </select>
      </div>

      <div>
        <label htmlFor="description" className={labelClass}>
          Description
        </label>
        <textarea
          id="description"
          name="description"
          required
          rows={5}
          maxLength={5000}
          className={inputClass}
          placeholder="What happened, when it started, any error messages, what you have already tried"
        />
      </div>

      <div>
        <span className={labelClass}>Photos (up to {MAX_PHOTOS})</span>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          multiple
          onChange={(e) => addFiles(e.target.files)}
          className="mt-1 block w-full text-sm text-gray-700 file:mr-3 file:rounded-md file:border-0 file:bg-gray-100 file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-gray-200"
        />
        {photos.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm">
            {photos.map((p) => (
              <li key={p.id} className="flex items-center justify-between">
                <span className="text-gray-700">
                  {p.file.name}
                  <span className="ml-2 text-xs text-gray-400">
                    {Math.round(p.file.size / 1024)} KB
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => removePhoto(p.id)}
                  className="text-xs text-red-600 underline"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {photoError && <p className="mt-1 text-sm text-red-600">{photoError}</p>}
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Submitting…" : "Submit ticket"}
      </button>
    </form>
  );
}

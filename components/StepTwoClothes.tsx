"use client";

import { useRef, useState } from "react";
import {
  Upload,
  Link2,
  X,
  Loader2,
  Sparkles,
  Globe,
  HardDrive,
  Lock,
  Layers,
  Columns2,
  Bookmark,
  Check,
} from "lucide-react";
import type {
  GarmentSlot,
  GarmentSlotId,
  OccasionType,
  SavedGarment,
  TryOnMode,
} from "@/lib/types";
import { extractDominantColors } from "@/lib/colors";

interface StepTwoClothesProps {
  hasPersonPhoto: boolean;
  consent: boolean;
  customApiKey: string;
  mode: TryOnMode;
  occasion: OccasionType;
  slots: Record<GarmentSlotId, GarmentSlot | null>;
  savedGarments: SavedGarment[];
  isTesting: boolean;
  onModeChange: (mode: TryOnMode) => void;
  onOccasionChange: (occasion: OccasionType) => void;
  onSetSlot: (slotId: GarmentSlotId, slot: GarmentSlot | null) => void;
  onSaveGarment: (slot: GarmentSlot) => void;
  onRemoveSavedGarment: (id: string) => void;
  onStartTesting: () => void;
}

const SLOT_IDS: GarmentSlotId[] = ["A", "B", "C", "D"];

function extractShopLabel(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "External Shop";
  }
}

export function StepTwoClothes({
  hasPersonPhoto,
  consent,
  customApiKey,
  mode,
  occasion,
  slots,
  savedGarments,
  isTesting,
  onModeChange,
  onOccasionChange,
  onSetSlot,
  onSaveGarment,
  onRemoveSavedGarment,
  onStartTesting,
}: StepTwoClothesProps) {
  const [slotModes, setSlotModes] = useState<Record<GarmentSlotId, "local" | "url">>({
    A: "local",
    B: "local",
    C: "url",
    D: "url",
  });
  const [urlInputs, setUrlInputs] = useState<Record<GarmentSlotId, string>>({
    A: "",
    B: "",
    C: "",
    D: "",
  });
  const [uploadingSlot, setUploadingSlot] = useState<GarmentSlotId | null>(null);
  const [extractingSlot, setExtractingSlot] = useState<GarmentSlotId | null>(null);
  const [slotErrors, setSlotErrors] = useState<Partial<Record<GarmentSlotId, string>>>({});
  const fileRefs = useRef<Partial<Record<GarmentSlotId, HTMLInputElement | null>>>({});

  const filledCount = SLOT_IDS.filter((id) => slots[id] !== null).length;

  async function handleLocalUpload(slotId: GarmentSlotId, file: File | undefined) {
    if (!file) return;
    setSlotErrors((prev) => ({ ...prev, [slotId]: undefined }));
    setUploadingSlot(slotId);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("consent", "true");

      const res = await fetch("/api/upload", {
        method: "POST",
        headers: customApiKey ? { "x-clothsy-api-key": customApiKey } : undefined,
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      const previewUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const maxW = 360;
            const scale = img.width > maxW ? maxW / img.width : 1;
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              resolve(String(reader.result));
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL("image/jpeg", 0.72));
          };
          img.onerror = () => resolve(String(reader.result));
          img.src = String(reader.result);
        };
        reader.onerror = () => resolve(URL.createObjectURL(file));
        reader.readAsDataURL(file);
      });

      const colorSwatches = await extractDominantColors(previewUrl);

      onSetSlot(slotId, {
        slotId,
        sourceType: "local",
        sourceLabel: "Local Machine",
        previewUrl,
        imageId: data.imageId,
        colorSwatches,
      });
    } catch (err) {
      setSlotErrors((prev) => ({
        ...prev,
        [slotId]: err instanceof Error ? err.message : "Upload failed",
      }));
    } finally {
      setUploadingSlot(null);
      const input = fileRefs.current[slotId];
      if (input) input.value = "";
    }
  }

  async function handleApplyUrl(slotId: GarmentSlotId) {
    const raw = urlInputs[slotId].trim();
    if (!raw.startsWith("https://")) {
      setSlotErrors((prev) => ({
        ...prev,
        [slotId]: "Please enter a valid HTTPS product or image URL (https://...).",
      }));
      return;
    }

    setSlotErrors((prev) => ({ ...prev, [slotId]: undefined }));
    setExtractingSlot(slotId);

    try {
      const res = await fetch("/api/extract-garment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: raw }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not extract garment from URL");
      }

      const colorSwatches = await extractDominantColors(data.imageUrl);

      onSetSlot(slotId, {
        slotId,
        sourceType: "url",
        sourceLabel: data.storeDomain || extractShopLabel(raw),
        previewUrl: data.imageUrl,
        externalUrl: data.imageUrl,
        originalUrl: raw,
        productTitle: data.title,
        productPrice: data.price,
        colorSwatches,
      });
    } catch (err) {
      setSlotErrors((prev) => ({
        ...prev,
        [slotId]: err instanceof Error ? err.message : "Failed to load URL",
      }));
    } finally {
      setExtractingSlot(null);
    }
  }

  async function handleLoadSavedIntoSlot(saved: SavedGarment) {
    const targetId = SLOT_IDS.find((id) => slots[id] === null) ?? "A";
    if (saved.sourceType === "url" && saved.externalUrl) {
      onSetSlot(targetId, {
        slotId: targetId,
        sourceType: "url",
        sourceLabel: saved.sourceLabel,
        previewUrl: saved.previewUrl,
        externalUrl: saved.externalUrl,
        originalUrl: saved.originalUrl,
        productTitle: saved.productTitle,
      });
      return;
    }

    // Local saved garment: re-upload Data URL to Clothsy (0 credits) so imageId is fresh
    setUploadingSlot(targetId);
    try {
      const blob = await (await fetch(saved.previewUrl)).blob();
      const fd = new FormData();
      fd.append("file", new File([blob], `saved-${saved.id}.jpg`, { type: "image/jpeg" }));
      fd.append("consent", "true");
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: customApiKey ? { "x-clothsy-api-key": customApiKey } : undefined,
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      onSetSlot(targetId, {
        slotId: targetId,
        sourceType: "local",
        sourceLabel: saved.sourceLabel,
        previewUrl: saved.previewUrl,
        imageId: data.imageId,
      });
    } catch (err) {
      setSlotErrors((prev) => ({
        ...prev,
        [targetId]: err instanceof Error ? err.message : "Failed to load saved garment",
      }));
    } finally {
      setUploadingSlot(null);
    }
  }

  return (
    <section
      className={`rounded-2xl border bg-white p-5 shadow-xs transition ${
        hasPersonPhoto ? "border-gray-200" : "border-gray-200 opacity-75"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white ${
              hasPersonPhoto ? "bg-[#6D28D9]" : "bg-gray-400"
            }`}
          >
            2
          </span>
          <div>
            <h2 className="text-base font-bold text-gray-900">
              Add Clothes to Test (Max 4: A, B, C, D)
            </h2>
            <p className="text-xs text-gray-500">
              {mode === "layer"
                ? "Full-Outfit Layering: wears A first, then layers B, C, D on top of each other."
                : "Compare Separately: tests each garment A–D independently on your photo."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-gray-200 bg-gray-50 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onModeChange("compare")}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition ${
                mode === "compare"
                  ? "bg-white text-[#6D28D9] shadow-xs"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              Compare A–D
            </button>
            <button
              type="button"
              onClick={() => onModeChange("layer")}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition ${
                mode === "layer"
                  ? "bg-[#6D28D9] text-white shadow-xs"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Layer Full Outfit
            </button>
          </div>

          {!hasPersonPhoto && (
            <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
              <Lock className="h-3.5 w-3.5" />
              Upload photo in Step 1 first
            </span>
          )}
        </div>
      </div>

      {/* Occasion Selector */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-gray-50/70 px-3.5 py-2.5">
        <span className="text-xs font-semibold text-gray-700">
          Target Occasion:
        </span>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "everyday", label: "Everyday" },
              { id: "interview", label: "Interview / Office" },
              { id: "wedding", label: "Wedding / Formal" },
              { id: "trip", label: "Trip / Travel" },
            ] as const
          ).map((occ) => (
            <button
              key={occ.id}
              type="button"
              onClick={() => onOccasionChange(occ.id)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                occasion === occ.id
                  ? "bg-[#6D28D9] text-white shadow-2xs"
                  : "bg-white text-gray-600 border border-gray-200 hover:border-violet-300"
              }`}
            >
              {occ.label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Saved Clothes Strip (hidden when empty) */}
      {savedGarments.length > 0 && (
        <div className="mt-3 flex items-center gap-2.5 overflow-x-auto rounded-xl border border-violet-200 bg-violet-50/40 px-3 py-2 studio-scroll">
          <span className="shrink-0 text-[11px] font-bold text-[#6D28D9]">
            Saved Clothes ({savedGarments.length}):
          </span>
          {savedGarments.map((item) => (
            <div
              key={item.id}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-white p-1 pr-1.5 shadow-2xs"
            >
              <button
                type="button"
                disabled={!hasPersonPhoto}
                onClick={() => handleLoadSavedIntoSlot(item)}
                className="flex items-center gap-1.5 text-left disabled:opacity-50"
                title={`Load into next empty slot (${item.sourceLabel})`}
              >
                <img
                  src={item.previewUrl}
                  alt={item.productTitle || item.sourceLabel}
                  className="h-7 w-7 rounded object-cover"
                />
                <span className="max-w-[80px] truncate text-[10px] font-semibold text-gray-700 hover:text-[#6D28D9]">
                  + {item.productTitle || item.sourceLabel}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveSavedGarment(item.id)}
                className="text-gray-400 hover:text-rose-600"
                title="Remove from saved clothes"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 4 Separate Inputs: A, B, C, D */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SLOT_IDS.map((slotId) => {
          const slot = slots[slotId];
          const mode = slotModes[slotId];
          const isUploading = uploadingSlot === slotId;
          const isExtracting = extractingSlot === slotId;
          const err = slotErrors[slotId];

          return (
            <div
              key={slotId}
              className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                slot
                  ? "border-violet-300 bg-violet-50/20"
                  : "border-gray-200 bg-gray-50/40"
              }`}
            >
              {/* Slot Header */}
              <div className="flex items-center justify-between">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-gray-900 text-xs font-bold text-white">
                  {slotId}
                </span>

                {slot ? (
                  <div className="flex items-center gap-1">
                    {(() => {
                      const alreadySaved = savedGarments.some(
                        (sg) => sg.previewUrl === slot.previewUrl
                      );
                      return (
                        <button
                          type="button"
                          onClick={() => onSaveGarment(slot)}
                          disabled={alreadySaved}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                            alreadySaved
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-violet-50 text-[#6D28D9] hover:bg-violet-100"
                          }`}
                          title={alreadySaved ? "Saved to Clothes" : "Save garment for reuse"}
                        >
                          {alreadySaved ? (
                            <>
                              <Check className="h-3 w-3" />
                              <span>Saved</span>
                            </>
                          ) : (
                            <>
                              <Bookmark className="h-3 w-3" />
                              <span>Save</span>
                            </>
                          )}
                        </button>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => onSetSlot(slotId, null)}
                      className="rounded-lg p-1 text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                      title={`Clear garment ${slotId}`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex rounded-lg border border-gray-200 bg-white p-0.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      disabled={!hasPersonPhoto}
                      onClick={() =>
                        setSlotModes((prev) => ({ ...prev, [slotId]: "local" }))
                      }
                      className={`rounded-md px-2 py-0.5 ${
                        mode === "local"
                          ? "bg-[#6D28D9] text-white"
                          : "text-gray-600"
                      }`}
                    >
                      Upload
                    </button>
                    <button
                      type="button"
                      disabled={!hasPersonPhoto}
                      onClick={() =>
                        setSlotModes((prev) => ({ ...prev, [slotId]: "url" }))
                      }
                      className={`rounded-md px-2 py-0.5 ${
                        mode === "url"
                          ? "bg-[#6D28D9] text-white"
                          : "text-gray-600"
                      }`}
                    >
                      URL
                    </button>
                  </div>
                )}
              </div>

              {/* Slot Body */}
              {slot ? (
                <div className="mt-3 space-y-2">
                  <div className="aspect-square w-full overflow-hidden rounded-lg border border-gray-200 bg-white">
                    <img
                      src={slot.previewUrl}
                      alt={slot.productTitle || `Garment ${slotId}`}
                      className="h-full w-full object-contain p-1.5"
                    />
                  </div>
                  {slot.productTitle && (
                    <p className="truncate text-[11px] font-semibold text-gray-900" title={slot.productTitle}>
                      {slot.productTitle}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-gray-700">
                    <span className="flex min-w-0 items-center gap-1.5">
                      {slot.sourceType === "url" ? (
                        <Globe className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                      ) : (
                        <HardDrive className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      )}
                      <span className="truncate">{slot.sourceLabel}</span>
                    </span>
                    {slot.productPrice && (
                      <span className="shrink-0 font-bold text-[#6D28D9]">
                        {slot.productPrice}
                      </span>
                    )}
                  </div>
                </div>
              ) : mode === "local" ? (
                <div
                  onClick={() => {
                    if (hasPersonPhoto && !isUploading) {
                      fileRefs.current[slotId]?.click();
                    }
                  }}
                  className={`mt-3 flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-3 py-6 text-center ${
                    hasPersonPhoto
                      ? "cursor-pointer border-violet-200 bg-white hover:border-[#6D28D9]"
                      : "cursor-not-allowed border-gray-200 bg-gray-100/60"
                  }`}
                >
                  <input
                    ref={(el) => {
                      fileRefs.current[slotId] = el;
                    }}
                    type="file"
                    accept="image/jpeg,image/png"
                    disabled={!hasPersonPhoto}
                    className="hidden"
                    onChange={(e) => handleLocalUpload(slotId, e.target.files?.[0])}
                  />
                  {isUploading ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[#6D28D9]" />
                  ) : (
                    <Upload className="h-5 w-5 text-[#6D28D9]" />
                  )}
                  <p className="text-xs font-semibold text-gray-800">
                    {isUploading ? "Uploading..." : `Upload Garment ${slotId}`}
                  </p>
                  <p className="text-[10px] text-gray-500">From Local Machine</p>
                </div>
              ) : (
                <div className="mt-3 flex flex-1 flex-col justify-center gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-700">
                    <Link2 className="h-3.5 w-3.5 text-[#6D28D9]" />
                    <span>Product or Image URL</span>
                  </div>
                  <input
                    type="url"
                    disabled={!hasPersonPhoto || isExtracting}
                    value={urlInputs[slotId]}
                    onChange={(e) =>
                      setUrlInputs((prev) => ({
                        ...prev,
                        [slotId]: e.target.value,
                      }))
                    }
                    placeholder="https://x-shop.com/product/..."
                    className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#6D28D9] disabled:bg-gray-100"
                  />
                  <button
                    type="button"
                    disabled={!hasPersonPhoto || !urlInputs[slotId].trim() || isExtracting}
                    onClick={() => handleApplyUrl(slotId)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#6D28D9] py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:bg-gray-300"
                  >
                    {isExtracting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{isExtracting ? "Extracting..." : `Load Garment ${slotId}`}</span>
                  </button>
                </div>
              )}

              {err && (
                <p className="mt-2 text-[11px] text-rose-600">{err}</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Primary Action */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
        <p className="text-xs text-gray-500">
          {filledCount} of 4 slots ready • Each tested garment uses 1 Clothsy AI credit.
        </p>

        <button
          type="button"
          disabled={!hasPersonPhoto || !consent || filledCount === 0 || isTesting}
          onClick={onStartTesting}
          className="inline-flex items-center gap-2 rounded-xl bg-[#6D28D9] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          {isTesting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Running Clothsy AI Try-On...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>
                Test Clothes on Me ({filledCount}{" "}
                {filledCount === 1 ? "Credit" : "Credits"})
              </span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}

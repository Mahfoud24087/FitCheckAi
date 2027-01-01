"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Upload,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Video,
  X,
  AlertTriangle,
  ShieldCheck,
  SwitchCamera,
} from "lucide-react";
import type { ShopperPhoto } from "@/lib/types";
import { checkPhotoQuality, type PhotoQualityReport } from "@/lib/photoQuality";

interface StepOnePhotoProps {
  photo: ShopperPhoto | null;
  consent: boolean;
  customApiKey: string;
  onConsentChange: (checked: boolean) => void;
  onPhotoUploaded: (photo: ShopperPhoto) => void;
  onClearPhoto: () => void;
}

export function StepOnePhoto({
  photo,
  consent,
  customApiKey,
  onConsentChange,
  onPhotoUploaded,
  onClearPhoto,
}: StepOnePhotoProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [qualityReport, setQualityReport] = useState<PhotoQualityReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  async function processAndUploadFile(file: File) {
    if (!consent) {
      setError("Please check the consent box below before uploading your photo.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    setError(null);
    setIsUploading(true);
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

      const persistentUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const maxW = 380;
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

      const report = await checkPhotoQuality(persistentUrl);
      setQualityReport(report);

      onPhotoUploaded({
        previewUrl: persistentUrl,
        imageId: data.imageId,
        expiresAt: data.expiresAt,
        filename: file.name,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload photo");
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function startStream(targetFacing: "user" | "environment") {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: targetFacing, width: { ideal: 960 }, height: { ideal: 1280 } },
      audio: false,
    });
    streamRef.current = stream;
    setIsCameraOpen(true);
    setTimeout(() => {
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    }, 50);
  }

  async function openCamera() {
    if (!consent) {
      setError("Please check the consent box below before opening your camera.");
      return;
    }
    setError(null);
    try {
      await startStream(facingMode);
    } catch {
      setError("Could not access camera. Please allow camera permissions or upload a photo.");
    }
  }

  async function handleFlipCamera() {
    const nextFacing = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextFacing);
    try {
      await startStream(nextFacing);
    } catch {
      setError("Could not switch camera on this device.");
    }
  }

  async function captureFromCamera() {
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 720;
    canvas.height = video.videoHeight || 960;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stopCamera();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", 0.9)
    );
    if (!blob) return;

    const capturedFile = new File([blob], `camera-capture-${Date.now()}.jpg`, {
      type: "image/jpeg",
    });
    await processAndUploadFile(capturedFile);
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#6D28D9] text-xs font-bold text-white">
            1
          </span>
          <div>
            <h2 className="text-base font-bold text-gray-900">
              Upload Your Photo or Use Camera
            </h2>
            <p className="text-xs text-gray-500">
              Includes free Pre-Flight Quality Check before spending any Clothsy credits.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!photo && !isCameraOpen && (
            <button
              type="button"
              onClick={openCamera}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-violet-100"
            >
              <Video className="h-3.5 w-3.5" />
              Use Camera
            </button>
          )}
          {photo && (
            <button
              type="button"
              onClick={() => {
                setQualityReport(null);
                onClearPhoto();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Change Photo
            </button>
          )}
        </div>
      </div>

      {/* Mandatory Consent (12+ / Parent or Guardian Permission under 18) */}
      <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-violet-200 bg-violet-50/50 p-3 text-xs leading-relaxed text-gray-700">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => {
            onConsentChange(e.target.checked);
            if (e.target.checked) setError(null);
          }}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 accent-[#6D28D9]"
        />
        <span>
          I confirm the person in this photo is <strong>12 or older</strong> and agreed to AI virtual try-on (with a <strong>parent&apos;s or guardian&apos;s permission if under 18</strong>). I understand Clothsy AI keeps photos and results for <strong>90 days</strong> to check quality and improve their AI.{" "}
          <a
            href="https://clothsyai.fabricvton.com/photos-and-ai"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#6D28D9] underline"
          >
            Learn more
          </a>
        </span>
      </label>

      {error && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Live Webcam View */}
      {isCameraOpen && (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-violet-200 bg-gray-950 p-4">
          <div className="relative w-full max-w-sm overflow-hidden rounded-xl bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="aspect-[3/4] w-full object-cover"
            />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={captureFromCamera}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-5 py-2 text-xs font-semibold text-white hover:bg-violet-700"
            >
              <Camera className="h-4 w-4" />
              Capture Photo
            </button>
            <button
              type="button"
              onClick={handleFlipCamera}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25"
              title="Switch between Front and Back camera"
            >
              <SwitchCamera className="h-4 w-4" />
              {facingMode === "user" ? "Back Camera" : "Front Camera"}
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
            >
              <X className="h-4 w-4" />
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Upload Dropzone */}
      {!photo && !isCameraOpen && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) processAndUploadFile(f);
          }}
          onClick={() => inputRef.current?.click()}
          className="mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-violet-200 bg-violet-50/30 px-6 py-10 text-center transition hover:border-[#6D28D9] hover:bg-violet-50/60"
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) processAndUploadFile(f);
            }}
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#6D28D9] shadow-sm">
            {isUploading ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <Upload className="h-6 w-6" />
            )}
          </div>
          <p className="text-sm font-semibold text-gray-900">
            {isUploading
              ? "Uploading & checking photo quality..."
              : "Click or drag & drop your photo here"}
          </p>
          <p className="text-xs text-gray-500">
            Free upload • Quality checked automatically before spending credits
          </p>
        </div>
      )}

      {/* Uploaded Photo + Pre-Flight Quality Report */}
      {photo && (
        <div className="mt-4 flex flex-col justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <div className="aspect-[3/4] w-24 shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xs">
              <img
                src={photo.previewUrl}
                alt="Your uploaded photo"
                className="h-full w-full object-cover object-top"
              />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Photo Uploaded & Ready
              </div>
              <p className="text-xs font-medium text-gray-800">
                File: <span className="font-semibold">{photo.filename}</span>
              </p>
              <p className="flex items-center gap-1 text-[11px] text-gray-500">
                <Camera className="h-3.5 w-3.5" />
                Now add 1 or 2 clothes (A &amp; B) in Step 2 below.
              </p>
            </div>
          </div>

          {qualityReport && (
            <div className="rounded-xl border border-gray-200 bg-white p-3 text-xs md:min-w-[260px]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-bold text-gray-900">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#6D28D9]" />
                  Pre-Flight Quality Check
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    qualityReport.status === "optimal"
                      ? "bg-emerald-100 text-emerald-800"
                      : qualityReport.status === "fair"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {qualityReport.score}% Ready
                </span>
              </div>
              <div className="mt-2 space-y-1">
                {qualityReport.checks.map((c) => (
                  <div
                    key={c.label}
                    className={`flex items-center justify-between text-[11px] ${
                      c.ok ? "text-emerald-700" : "text-amber-700"
                    }`}
                  >
                    <span className="flex items-center gap-1 font-medium">
                      {c.ok ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {c.label}
                    </span>
                    <span>{c.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

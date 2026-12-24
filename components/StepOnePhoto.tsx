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
  Rotate3d,
  User,
} from "lucide-react";
import type { PersonAngle, PhotoCaptureMode, ShopperPhoto } from "@/lib/types";
import { checkPhotoQuality, type PhotoQualityReport } from "@/lib/photoQuality";

interface StepOnePhotoProps {
  photo: ShopperPhoto | null;
  photoMode: PhotoCaptureMode;
  anglePhotos: Partial<Record<PersonAngle, ShopperPhoto>>;
  consent: boolean;
  customApiKey: string;
  onConsentChange: (checked: boolean) => void;
  onPhotoModeChange: (mode: PhotoCaptureMode) => void;
  onPhotoUploaded: (photo: ShopperPhoto) => void;
  onClearPhoto: () => void;
  onAnglePhotoUploaded: (angle: PersonAngle, photo: ShopperPhoto) => void;
  onClearAnglePhoto: (angle: PersonAngle) => void;
}

const ANGLE_META: {
  id: PersonAngle;
  title: string;
  degree: string;
  hint: string;
  required: boolean;
}[] = [
  {
    id: "front",
    title: "Front View",
    degree: "0°",
    hint: "Facing camera upright",
    required: true,
  },
  {
    id: "side",
    title: "Right Side View",
    degree: "+90°",
    hint: "Turned right (face profile visible)",
    required: true,
  },
  {
    id: "back",
    title: "Left Side View",
    degree: "-90°",
    hint: "Turned left (face profile visible)",
    required: false,
  },
];

export function StepOnePhoto({
  photo,
  photoMode,
  anglePhotos,
  consent,
  customApiKey,
  onConsentChange,
  onPhotoModeChange,
  onPhotoUploaded,
  onClearPhoto,
  onAnglePhotoUploaded,
  onClearAnglePhoto,
}: StepOnePhotoProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const angleInputRefs = useRef<Partial<Record<PersonAngle, HTMLInputElement | null>>>({});
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [uploadingTarget, setUploadingTarget] = useState<"single" | PersonAngle | null>(null);
  const [cameraTarget, setCameraTarget] = useState<"single" | PersonAngle | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [qualityReport, setQualityReport] = useState<PhotoQualityReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isCameraOpen = cameraTarget !== null;
  const uploadedAngleCount = (["front", "side", "back"] as PersonAngle[]).filter(
    (a) => Boolean(anglePhotos[a])
  ).length;

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraTarget(null);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  async function processAndUploadFile(file: File, target: "single" | PersonAngle) {
    if (!consent) {
      setError("Please check the 18+ consent box below before uploading your photo.");
      return;
    }

    setError(null);
    setUploadingTarget(target);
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

      const uploaded: ShopperPhoto = {
        previewUrl: persistentUrl,
        imageId: data.imageId,
        expiresAt: data.expiresAt,
        filename: file.name,
      };

      if (target === "single" || target === "front") {
        const report = await checkPhotoQuality(persistentUrl);
        setQualityReport(report);
      }

      if (target === "single") {
        onPhotoUploaded(uploaded);
      } else {
        onAnglePhotoUploaded(target, uploaded);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload photo");
    } finally {
      setUploadingTarget(null);
      if (target === "single" && inputRef.current) {
        inputRef.current.value = "";
      } else if (target !== "single" && angleInputRefs.current[target]) {
        angleInputRefs.current[target]!.value = "";
      }
    }
  }

  async function startStream(targetFacing: "user" | "environment", target: "single" | PersonAngle) {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: targetFacing, width: { ideal: 960 }, height: { ideal: 1280 } },
      audio: false,
    });
    streamRef.current = stream;
    setCameraTarget(target);
    setTimeout(() => {
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    }, 50);
  }

  async function openCamera(target: "single" | PersonAngle) {
    if (!consent) {
      setError("Please check the 18+ consent box below before opening your camera.");
      return;
    }
    setError(null);
    try {
      await startStream(facingMode, target);
    } catch {
      setError("Could not access camera. Please allow camera permissions or upload a photo.");
    }
  }

  async function handleFlipCamera() {
    if (!cameraTarget) return;
    const nextFacing = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextFacing);
    try {
      await startStream(nextFacing, cameraTarget);
    } catch {
      setError("Could not switch camera on this device.");
    }
  }

  async function captureFromCamera() {
    const video = videoRef.current;
    const activeTarget = cameraTarget;
    if (!video || !activeTarget) return;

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

    const capturedFile = new File([blob], `camera-${activeTarget}-${Date.now()}.jpg`, {
      type: "image/jpeg",
    });
    await processAndUploadFile(capturedFile, activeTarget);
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
              {photoMode === "multi360"
                ? "Upload 2 or 3 angles (Front 0°, Right +90°, Left -90° with face visible) to unlock interactive outfit rotation."
                : "Includes free Pre-Flight Quality Check before spending any Clothsy credits."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Single Photo vs 360° Multi-Angle Toggle */}
          <div className="flex rounded-xl border border-gray-200 bg-gray-50 p-1">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onPhotoModeChange("single");
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                photoMode === "single"
                  ? "bg-white text-[#6D28D9] shadow-xs"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Single Photo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onPhotoModeChange("multi360");
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                photoMode === "multi360"
                  ? "bg-[#6D28D9] text-white shadow-xs"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <Rotate3d className="h-3.5 w-3.5" />
              <span>360° Multi-Angle</span>
            </button>
          </div>

          {photoMode === "single" && !photo && !isCameraOpen && (
            <button
              type="button"
              onClick={() => openCamera("single")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-violet-100"
            >
              <Video className="h-3.5 w-3.5" />
              Use Camera
            </button>
          )}
          {photoMode === "single" && photo && (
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

      {/* Mandatory 18+ Consent */}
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
          I confirm the person in {photoMode === "multi360" ? "these photos" : "this photo"} is{" "}
          <strong>18+</strong> and has explicitly consented to AI virtual try-on processing with
          Clothsy AI.
        </span>
      </label>

      {error && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Live Webcam View (shared for Single & Multi-Angle) */}
      {isCameraOpen && (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-violet-200 bg-gray-950 p-4">
          <p className="text-xs font-semibold text-violet-200">
            {cameraTarget === "single"
              ? "Live Camera Capture"
              : `Capturing ${ANGLE_META.find((a) => a.id === cameraTarget)?.title ?? "Angle"}`}
          </p>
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

      {/* SINGLE PHOTO MODE */}
      {photoMode === "single" && !photo && !isCameraOpen && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) processAndUploadFile(f, "single");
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
              if (f) processAndUploadFile(f, "single");
            }}
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#6D28D9] shadow-sm">
            {uploadingTarget === "single" ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <Upload className="h-6 w-6" />
            )}
          </div>
          <p className="text-sm font-semibold text-gray-900">
            {uploadingTarget === "single"
              ? "Uploading & checking photo quality..."
              : "Click or drag & drop your photo here"}
          </p>
          <p className="text-xs text-gray-500">
            Free upload • Quality checked automatically before spending credits
          </p>
        </div>
      )}

      {photoMode === "single" && photo && (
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
                Now add 1 to 4 clothes (A, B, C, D) in Step 2 below.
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

      {/* 360° MULTI-ANGLE MODE */}
      {photoMode === "multi360" && !isCameraOpen && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200 bg-violet-50/50 px-3.5 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#6D28D9]">
              <Rotate3d className="h-4 w-4" />
              360° Multi-Angle Studio ({uploadedAngleCount}/3 angles uploaded)
            </span>
            <span className="text-[11px] text-gray-600">
              {uploadedAngleCount >= 2
                ? "Ready! Drag-to-rotate 360° viewer will unlock in Step 3."
                : "Upload at least 2 angles (Front + Side) with your face visible in each view."}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {ANGLE_META.map((meta) => {
              const anglePhoto = anglePhotos[meta.id];
              const isUploadingThis = uploadingTarget === meta.id;

              return (
                <div
                  key={meta.id}
                  className={`flex flex-col rounded-2xl border p-3 transition ${
                    anglePhoto
                      ? "border-emerald-200 bg-emerald-50/30"
                      : "border-gray-200 bg-gray-50/40"
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-md bg-[#6D28D9] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {meta.degree}
                      </span>
                      <span className="text-xs font-bold text-gray-900">{meta.title}</span>
                    </div>
                    {anglePhoto ? (
                      <button
                        type="button"
                        onClick={() => onClearAnglePhoto(meta.id)}
                        className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                        title={`Remove ${meta.title}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span className="text-[10px] font-medium text-gray-400">
                        {meta.required ? "Required" : "Optional"}
                      </span>
                    )}
                  </div>

                  {anglePhoto ? (
                    <div className="space-y-2">
                      <div className="aspect-[3/4] w-full overflow-hidden rounded-xl border border-gray-200 bg-white">
                        <img
                          src={anglePhoto.previewUrl}
                          alt={meta.title}
                          className="h-full w-full object-cover object-top"
                        />
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Ready for 360°
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-violet-200 bg-white/80 p-4 text-center">
                      <input
                        ref={(el) => {
                          angleInputRefs.current[meta.id] = el;
                        }}
                        type="file"
                        accept="image/jpeg,image/png"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) processAndUploadFile(f, meta.id);
                        }}
                      />
                      <button
                        type="button"
                        disabled={isUploadingThis}
                        onClick={() => angleInputRefs.current[meta.id]?.click()}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-50 px-3 py-2 text-xs font-semibold text-[#6D28D9] transition hover:bg-violet-100 disabled:opacity-50"
                      >
                        {isUploadingThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        <span>{isUploadingThis ? "Uploading..." : "Upload Photo"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openCamera(meta.id)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        <Video className="h-3.5 w-3.5" />
                        <span>Use Camera</span>
                      </button>
                      <p className="text-[10px] text-gray-500">{meta.hint}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

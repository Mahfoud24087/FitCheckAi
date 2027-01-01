"use client";

import { CheckCircle2, Loader2, Sparkles, Wand2, ScanLine, Cpu } from "lucide-react";

interface TryOnLiveLoaderProps {
  personPreviewUrl: string;
  elapsedSec: number;
}

const PIPELINE_STEPS = [
  {
    id: 0,
    label: "Aligning portrait & garment geometry",
    startAt: 0,
    icon: ScanLine,
  },
  {
    id: 1,
    label: "Tailoring fabric drape via Clothsy AI",
    startAt: 3,
    icon: Wand2,
  },
  {
    id: 2,
    label: "Blending studio lighting & shadows",
    startAt: 10,
    icon: Sparkles,
  },
  {
    id: 3,
    label: "Preparing Computer-Vision match check",
    startAt: 17,
    icon: Cpu,
  },
];

const TIPS = [
  "Tip: Switch occasions after rendering to re-rank outfits for 0 credits.",
  "Clothsy AI preserves your face, pose, and natural lighting automatically.",
  "Tip: Use the Before / After slider to inspect shoulder & sleeve fit.",
  "Tip: Every finished look is cached locally in your browser so it never expires.",
];

export function TryOnLiveLoader({
  personPreviewUrl,
  elapsedSec,
}: TryOnLiveLoaderProps) {
  // Smooth asymptotic curve: feels lively immediately, never falsely hits 100% before completion
  const progress = Math.min(96, Math.round(96 * (1 - Math.exp(-elapsedSec / 9.5))));
  const activeStage = PIPELINE_STEPS.reduce(
    (acc, step, idx) => (elapsedSec >= step.startAt ? idx : acc),
    0
  );
  const tip = TIPS[Math.floor(elapsedSec / 5.5) % TIPS.length];

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress / 100);

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50/70 via-white to-emerald-50/40 p-5 shadow-xs sm:p-6">
      <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
        {/* Left: Live Scanning Preview of Shopper Photo */}
        <div className="mx-auto w-full max-w-[190px] md:col-span-4 md:max-w-[210px]">
          <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl border border-violet-300/70 bg-gray-900 shadow-lg">
            {personPreviewUrl ? (
              <div
                aria-hidden="true"
                className="absolute inset-0 scale-105 bg-cover bg-top opacity-75 blur-[1px] transition-all duration-700"
                style={{ backgroundImage: `url("${personPreviewUrl}")` }}
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-b from-violet-950 via-gray-900 to-emerald-950" />
            )}

            {/* Soft dark scrim for high-contrast HUD */}
            <div className="absolute inset-0 bg-gradient-to-t from-gray-950/70 via-transparent to-gray-950/40" />

            {/* Corner Reticle Brackets */}
            <span className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 rounded-tl-md border-l-2 border-t-2 border-violet-300" />
            <span className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 rounded-tr-md border-r-2 border-t-2 border-violet-300" />
            <span className="pointer-events-none absolute bottom-2.5 left-2.5 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-emerald-300" />
            <span className="pointer-events-none absolute bottom-2.5 right-2.5 h-4 w-4 rounded-br-md border-b-2 border-r-2 border-emerald-300" />

            {/* Sweeping Laser Scan Line */}
            <div className="animate-fitcheck-scan pointer-events-none absolute inset-x-0">
              <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-violet-300 to-transparent shadow-[0_0_16px_4px_rgba(139,92,246,0.9)]" />
              <div className="h-10 w-full bg-gradient-to-b from-violet-500/35 to-transparent" />
            </div>

            {/* Live Badge */}
            <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white backdrop-blur-xs">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              SCANNING
            </div>

            {/* Stage Indicator Pill at Bottom */}
            <div className="absolute inset-x-2.5 bottom-2.5 rounded-lg bg-black/65 px-2.5 py-1.5 text-center text-[10px] font-semibold text-violet-100 backdrop-blur-xs">
              Stage {activeStage + 1} of {PIPELINE_STEPS.length} • {progress}%
            </div>
          </div>
        </div>

        {/* Right: Radial SVG Ring Timer + Pipeline Stages */}
        <div className="space-y-4 md:col-span-8">
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
            {/* Radial Progress Ring + Live Monospace Counter */}
            <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
              <div className="absolute inset-2 rounded-full bg-violet-500/10 blur-md" />
              <svg className="h-32 w-32 -rotate-90" viewBox="0 0 124 124">
                <defs>
                  <linearGradient id="fitcheckRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#6D28D9" />
                    <stop offset="55%" stopColor="#8B5CF6" />
                    <stop offset="100%" stopColor="#10B981" />
                  </linearGradient>
                </defs>
                <circle
                  cx="62"
                  cy="62"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className="text-violet-100"
                />
                <circle
                  cx="62"
                  cy="62"
                  r={radius}
                  fill="none"
                  stroke="url(#fitcheckRingGrad)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-150 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-2xl font-extrabold tabular-nums tracking-tight text-gray-900">
                  {elapsedSec.toFixed(1)}
                  <span className="text-xs font-bold text-[#6D28D9]">s</span>
                </span>
                <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-600">
                  Live AI
                </span>
              </div>
            </div>

            {/* Heading + Shimmer Progress Bar */}
            <div className="flex-1 space-y-2 text-center sm:text-left">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6D28D9]">
                <Sparkles className="h-3 w-3" />
                Virtual Fitting Room Active
              </div>
              <h3 className="text-base font-extrabold text-gray-900">
                Dressing your photo &amp; analyzing fit...
              </h3>
              <p className="text-xs text-gray-500">
                Typical render takes ~16–22s • Running Clothsy AI &amp; CV scoring.
              </p>

              {/* Shimmer Track */}
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-violet-100">
                <div
                  className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-[#6D28D9] via-violet-500 to-emerald-500 transition-all duration-200"
                  style={{ width: `${Math.max(8, progress)}%` }}
                >
                  <div className="animate-fitcheck-shimmer absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
                </div>
              </div>
            </div>
          </div>

          {/* 4-Stage Pipeline */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PIPELINE_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isDone = idx < activeStage;
              const isActive = idx === activeStage;
              return (
                <div
                  key={step.id}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition-all duration-300 ${
                    isDone
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-800"
                      : isActive
                      ? "border-violet-300 bg-violet-50 text-[#6D28D9] shadow-xs"
                      : "border-gray-200 bg-white/70 text-gray-400"
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : isActive ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#6D28D9]" />
                  ) : (
                    <Icon className="h-4 w-4 shrink-0 text-gray-400" />
                  )}
                  <span className={isDone || isActive ? "font-semibold" : "font-medium"}>
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Rotating Tip Footer */}
          <p className="rounded-xl border border-gray-200 bg-white/80 px-3 py-2 text-[11px] font-medium text-gray-600">
            {tip}
          </p>
        </div>
      </div>
    </div>
  );
}

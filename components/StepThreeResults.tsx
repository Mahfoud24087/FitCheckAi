"use client";

import { useEffect, useState } from "react";
import {
  Columns2,
  SlidersHorizontal,
  Trophy,
  Download,
  Globe,
  HardDrive,
  Clock,
  ExternalLink,
  Loader2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Share2,
} from "lucide-react";
import type { GarmentSlotId, OccasionType, TryOnSlotResult } from "@/lib/types";
import { OCCASION_LABELS, type ComparisonAnalysis } from "@/lib/analyze";
import { exportComparisonCard } from "@/lib/exportCard";
import { TryOnLiveLoader } from "./TryOnLiveLoader";

interface StepThreeResultsProps {
  personPreviewUrl: string;
  results: TryOnSlotResult[];
  localImageMap?: Record<string, string>;
  analysis: ComparisonAnalysis | null;
  occasion: OccasionType;
  winnerSlotId?: GarmentSlotId;
  isTesting: boolean;
  isAnalyzing?: boolean;
  error: string | null;
  onOccasionChange: (occasion: OccasionType) => void;
  onSelectWinner: (slotId: GarmentSlotId | undefined) => void;
}

export function StepThreeResults({
  personPreviewUrl,
  results,
  localImageMap = {},
  analysis,
  occasion,
  winnerSlotId,
  isTesting,
  isAnalyzing = false,
  error,
  onOccasionChange,
  onSelectWinner,
}: StepThreeResultsProps) {
  const [viewMode, setViewMode] = useState<"side" | "slider">("side");
  const [sliderSlotId, setSliderSlotId] = useState<GarmentSlotId>("A");
  const [sliderPos, setSliderPos] = useState(50);
  const [isExporting, setIsExporting] = useState(false);
  const [downloadingSlot, setDownloadingSlot] = useState<GarmentSlotId | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!isTesting) return;
    const started = Date.now();
    const id = setInterval(() => {
      setElapsedSec((Date.now() - started) / 1000);
    }, 100);
    return () => {
      clearInterval(id);
      setElapsedSec(0);
    };
  }, [isTesting]);

  async function handleExportCard() {
    setIsExporting(true);
    try {
      const resolved = results.map((r) => {
        const cached = r.localImageKey ? localImageMap[r.localImageKey] : undefined;
        return cached ? { ...r, resultUrl: cached } : r;
      });
      await exportComparisonCard(resolved, analysis, winnerSlotId);
    } finally {
      setIsExporting(false);
    }
  }

  async function handleDirectDownload(res: TryOnSlotResult) {
    setDownloadingSlot(res.slotId);
    try {
      const fetchUrl = res.resultUrl.startsWith("https://")
        ? `/api/image-proxy?url=${encodeURIComponent(res.resultUrl)}`
        : res.resultUrl;
      let response = await fetch(fetchUrl);
      if (!response.ok && res.localImageKey && localImageMap[res.localImageKey]) {
        response = await fetch(localImageMap[res.localImageKey]);
      }
      if (!response.ok) return;
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `fitcheck-${res.slotId.toLowerCase()}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } finally {
      setDownloadingSlot(null);
    }
  }

  if (!isTesting && results.length === 0 && !error) {
    return null;
  }

  const activeSliderResult =
    results.find((r) => r.slotId === sliderSlotId) ?? results[0];

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
            3
          </span>
          <div>
            <h2 className="text-base font-bold text-gray-900">
              Try-On Results & AI Comparison
            </h2>
            <p className="text-xs text-gray-500">
              Compare your outfits, review AI scores & pros/cons, and pick your favorite anytime.
            </p>
          </div>
        </div>

        {results.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportCard}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-[#6D28D9] transition hover:bg-violet-100 disabled:opacity-50"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
              <span>{isExporting ? "Exporting..." : "Export Card"}</span>
            </button>

            {winnerSlotId && (
              <button
                type="button"
                onClick={() => onSelectWinner(undefined)}
                className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Change Choice
              </button>
            )}

            <div className="flex rounded-xl border border-gray-200 bg-gray-50 p-1">
              <button
                type="button"
                onClick={() => setViewMode("side")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === "side"
                    ? "bg-[#6D28D9] text-white"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span>Side-by-Side</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("slider")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === "slider"
                    ? "bg-[#6D28D9] text-white"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Before / After</span>
              </button>
            </div>

            {viewMode === "slider" && results.length > 1 && (
              <div className="flex gap-1">
                {results.map((r) => (
                  <button
                    key={r.slotId}
                    type="button"
                    onClick={() => setSliderSlotId(r.slotId)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      activeSliderResult?.slotId === r.slotId
                        ? "bg-violet-100 text-[#6D28D9]"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {r.slotId}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <strong>Clothsy AI Error:</strong> {error}
        </div>
      )}

      {isTesting && (
        <TryOnLiveLoader
          personPreviewUrl={personPreviewUrl}
          elapsedSec={elapsedSec}
        />
      )}

      {!isTesting && results.length > 0 && (
        <div className="mt-4 grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Main Comparison Area (8 cols) */}
          <div className="lg:col-span-8">
            {viewMode === "side" ? (
              <div
                className={`grid gap-4 ${
                  results.length === 1
                    ? "grid-cols-1 max-w-sm"
                    : "grid-cols-1 sm:grid-cols-2"
                }`}
              >
                {results.map((res) => {
                  const isUserChoice = winnerSlotId === res.slotId;
                  const isAiSuggested = analysis?.suggestedWinnerId === res.slotId;
                  const slotStats = analysis?.slotAnalyses[res.slotId];

                  return (
                    <div
                      key={res.slotId}
                      className={`flex flex-col overflow-hidden rounded-2xl border bg-white transition ${
                        isUserChoice
                          ? "border-emerald-500 ring-2 ring-emerald-100"
                          : isAiSuggested
                          ? "border-violet-400 ring-2 ring-violet-100"
                          : "border-gray-200"
                      }`}
                    >
                      <div className="relative aspect-[3/4] w-full bg-gray-100">
                        <img
                          src={res.resultUrl}
                          alt={`Outfit ${res.slotId}`}
                          onError={(e) => {
                            const fallback = res.localImageKey
                              ? localImageMap[res.localImageKey]
                              : undefined;
                            if (fallback && e.currentTarget.src !== fallback) {
                              e.currentTarget.src = fallback;
                            }
                          }}
                          className="h-full w-full object-cover object-top"
                        />
                        <span className="absolute left-2.5 top-2.5 rounded-lg bg-black/80 px-2.5 py-1 text-xs font-bold text-white">
                          {res.layerLabel ? res.layerLabel : res.slotId}
                          {slotStats ? ` • ${slotStats.matchScore}%` : ""}
                        </span>

                        {isUserChoice ? (
                          <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow">
                            <Trophy className="h-3 w-3" />
                            Your Pick
                          </span>
                        ) : isAiSuggested ? (
                          <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[#6D28D9] px-2.5 py-1 text-[11px] font-bold text-white shadow">
                            <Sparkles className="h-3 w-3" />
                            AI Suggested
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                        <div className="space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 font-semibold text-gray-800">
                              {res.sourceType === "url" ? (
                                <Globe className="h-3.5 w-3.5 text-[#6D28D9]" />
                              ) : (
                                <HardDrive className="h-3.5 w-3.5 text-emerald-600" />
                              )}
                              <span className="truncate max-w-[140px]">
                                {res.sourceLabel}
                              </span>
                            </span>

                            {res.originalUrl && (
                              <a
                                href={res.originalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#6D28D9] hover:underline"
                                title="Open garment source URL"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>

                          <div className="flex items-center gap-1 text-[11px] text-gray-500">
                            <Clock className="h-3 w-3" />
                            <span>
                              Rendered in {(res.processingMs / 1000).toFixed(1)}s
                            </span>
                          </div>
                        </div>

                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onSelectWinner(isUserChoice ? undefined : res.slotId)
                            }
                            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                              isUserChoice
                                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                : "border border-violet-200 bg-violet-50 text-[#6D28D9] hover:bg-[#6D28D9] hover:text-white"
                            }`}
                          >
                            <Trophy className="h-3.5 w-3.5" />
                            <span>
                              {isUserChoice ? "Selected (Undo)" : "Choose This"}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={downloadingSlot === res.slotId}
                            onClick={() => handleDirectDownload(res)}
                            className="flex items-center justify-center rounded-xl border border-gray-200 px-3 py-2 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            title="Download image"
                          >
                            {downloadingSlot === res.slotId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              activeSliderResult && (
                <div className="mx-auto w-full max-w-md space-y-2">
                  <div className="relative aspect-[3/4] w-full select-none overflow-hidden rounded-2xl border border-gray-200 bg-gray-100">
                    <img
                      src={activeSliderResult.resultUrl}
                      alt={`After ${activeSliderResult.slotId}`}
                      onError={(e) => {
                        const fallback = activeSliderResult.localImageKey
                          ? localImageMap[activeSliderResult.localImageKey]
                          : undefined;
                        if (fallback && e.currentTarget.src !== fallback) {
                          e.currentTarget.src = fallback;
                        }
                      }}
                      className="h-full w-full object-cover object-top"
                    />
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                    >
                      {personPreviewUrl ? (
                        <img
                          src={personPreviewUrl}
                          alt="Before Original"
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gray-100 p-4 text-center text-xs text-gray-500">
                          Original photo from an older session expired. Upload your photo in Step 1 for new Before/After comparisons.
                        </div>
                      )}
                    </div>

                    <div
                      className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.4)]"
                      style={{ left: `${sliderPos}%` }}
                    >
                      <div className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white text-[#6D28D9] shadow-md">
                        <SlidersHorizontal className="h-4 w-4" />
                      </div>
                    </div>

                    <span className="absolute left-3 top-3 rounded-full bg-black/75 px-2.5 py-1 text-[10px] font-bold text-white">
                      BEFORE
                    </span>
                    <span className="absolute right-3 top-3 rounded-full bg-[#6D28D9] px-2.5 py-1 text-[10px] font-bold text-white">
                      AFTER ({activeSliderResult.slotId})
                    </span>

                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={sliderPos}
                      onChange={(e) => setSliderPos(Number(e.target.value))}
                      aria-label="Before and After slider"
                      className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                    />
                  </div>
                  <p className="text-center text-[11px] text-gray-500">
                    Drag left or right to compare your original photo with Outfit{" "}
                    {activeSliderResult.slotId} ({activeSliderResult.sourceLabel})
                  </p>
                </div>
              )
            )}
          </div>

          {/* Right Side Panel: AI Percentages, Suggested Winner & Pros/Cons (4 cols) */}
          <aside className="space-y-4 rounded-2xl border border-gray-200 bg-gray-50/70 p-4 lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#6D28D9]" />
                <h3 className="text-sm font-bold text-gray-900">
                  AI Comparison & Statistics
                </h3>
              </div>
              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                {OCCASION_LABELS[occasion]}
              </span>
            </div>
            {analysis?.engine === "gemini" && (
              <div className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                <Sparkles className="h-3 w-3" />
                Powered by Gemini Vision AI
              </div>
            )}

            {/* Live Occasion Switcher (0 Credits) */}
            <div className="flex flex-wrap gap-1">
              {(Object.keys(OCCASION_LABELS) as OccasionType[]).map((occ) => (
                <button
                  key={occ}
                  type="button"
                  onClick={() => onOccasionChange(occ)}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                    occasion === occ
                      ? "bg-[#6D28D9] text-white"
                      : "border border-gray-200 bg-white text-gray-600 hover:border-violet-300"
                  }`}
                >
                  {OCCASION_LABELS[occ]}
                </button>
              ))}
            </div>

            {isAnalyzing && (
              <div className="flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-2 text-xs font-medium text-[#6D28D9]">
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                <span>Analyzing all 4 occasions with Gemini Vision AI...</span>
              </div>
            )}
            {analysis && !isAnalyzing ? (
              <>
                {/* Suggested Winner Box */}
                <div className="rounded-xl border border-violet-200 bg-violet-50/80 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#6D28D9]">
                      AI Suggested Best: Outfit {analysis.suggestedWinnerId}
                    </span>
                    <span className="rounded-full bg-[#6D28D9] px-2 py-0.5 text-[11px] font-bold text-white">
                      {analysis.slotAnalyses[analysis.suggestedWinnerId]?.matchScore}% Match
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-gray-700">
                    {analysis.whyWinner}
                  </p>
                </div>

                {/* Per-Outfit Percentages + Strong & Weak Points */}
                <div className="space-y-3">
                  {results.map((res) => {
                    const stats = analysis.slotAnalyses[res.slotId];
                    if (!stats) return null;
                    const isBest = analysis.suggestedWinnerId === res.slotId;

                    return (
                      <div
                        key={res.slotId}
                        className="rounded-xl border border-gray-200 bg-white p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-gray-900">
                            Outfit {res.slotId}{" "}
                            <span className="font-normal text-gray-500">
                              ({res.sourceLabel})
                            </span>
                          </span>
                          <span
                            className={`text-xs font-bold ${
                              isBest ? "text-emerald-600" : "text-[#6D28D9]"
                            }`}
                          >
                            {stats.matchScore}%
                          </span>
                        </div>

                        {/* Percentage Bar */}
                        <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                          <div
                            className={`h-full rounded-full ${
                              isBest ? "bg-emerald-500" : "bg-[#6D28D9]"
                            }`}
                            style={{ width: `${stats.matchScore}%` }}
                          />
                        </div>

                        {/* Dominant Color Swatches */}
                        {stats.colorSwatches.length > 0 && (
                          <div className="flex items-center justify-between pt-0.5">
                            <span className="text-[10px] font-medium text-gray-500">
                              Palette
                            </span>
                            <div className="flex items-center gap-1.5">
                              {stats.colorSwatches.map((hex) => (
                                <span
                                  key={hex}
                                  className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[9px] font-mono text-gray-700"
                                >
                                  <span
                                    className="h-2.5 w-2.5 rounded-full border border-gray-300"
                                    style={{ backgroundColor: hex }}
                                  />
                                  {hex}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Strong Points */}
                        <div className="space-y-1 pt-1">
                          {stats.strongPoints.map((pt) => (
                            <p
                              key={pt}
                              className="flex items-start gap-1.5 text-[11px] text-emerald-700"
                            >
                              <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
                              <span>{pt}</span>
                            </p>
                          ))}
                        </div>

                        {/* Weak Points */}
                        <div className="space-y-1">
                          {stats.weakPoints.map((pt) => (
                            <p
                              key={pt}
                              className="flex items-start gap-1.5 text-[11px] text-amber-700"
                            >
                              <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                              <span>{pt}</span>
                            </p>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : !isAnalyzing ? (
              <p className="text-xs text-gray-500">
                Calculating visual statistics...
              </p>
            ) : null}
          </aside>
        </div>
      )}
    </section>
  );
}

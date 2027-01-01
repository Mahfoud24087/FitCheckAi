"use client";

import { useState } from "react";
import {
  BarChart3,
  Globe,
  HardDrive,
  Trash2,
  Trophy,
  Sparkles,
  Coins,
  Clock,
  ExternalLink,
  Leaf,
  Bookmark,
  ImageOff,
} from "lucide-react";
import type { SavedGarment, SavedTestSession } from "@/lib/types";

interface RealHistoryViewProps {
  sessions: SavedTestSession[];
  savedGarments: SavedGarment[];
  localImageMap?: Record<string, string>;
  credits: number | null;
  onReopenSession: (session: SavedTestSession) => void;
  onDeleteSession: (id: string) => void;
  onLoadGarmentIntoStudio: (garment: SavedGarment) => void;
  onRemoveSavedGarment: (id: string) => void;
  onGoToStudio: () => void;
}

export function RealHistoryView({
  sessions,
  savedGarments,
  localImageMap = {},
  credits,
  onReopenSession,
  onDeleteSession,
  onLoadGarmentIntoStudio,
  onRemoveSavedGarment,
  onGoToStudio,
}: RealHistoryViewProps) {
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const totalSessions = sessions.length;
  const totalClothesTested = sessions.reduce((s, sess) => s + sess.results.length, 0);
  const totalCreditsUsed = sessions.reduce((s, sess) => s + sess.creditsUsed, 0);
  // Real sustainability metric: items avoided buying blindly when picking 1 winner out of 2+ options
  const blindBuysAvoided = sessions.reduce((sum, sess) => {
    if (sess.winnerSlotId && sess.results.length > 1) {
      return sum + (sess.results.length - 1);
    }
    return sum;
  }, 0);

  // Real source breakdown across all tested garments
  const sourceCounts = new Map<string, { count: number; type: "local" | "url" }>();
  let totalMs = 0;

  for (const sess of sessions) {
    for (const res of sess.results) {
      totalMs += res.processingMs;
      const existing = sourceCounts.get(res.sourceLabel);
      if (existing) {
        existing.count += 1;
      } else {
        sourceCounts.set(res.sourceLabel, { count: 1, type: res.sourceType });
      }
    }
  }

  const avgSeconds =
    totalClothesTested > 0
      ? (totalMs / totalClothesTested / 1000).toFixed(1)
      : "0.0";

  const sortedSources = Array.from(sourceCounts.entries()).sort(
    (a, b) => b[1].count - a[1].count
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">
          Saved History & Real Statistics
        </h1>
        <p className="text-xs text-gray-500">
          100% real data from your actual Clothsy AI tests — zero mock or placeholder numbers.
        </p>
      </div>

      {/* Real KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Real Tests Run</span>
            <Sparkles className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{totalSessions}</p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Clothes Tested (A &amp; B)</span>
            <BarChart3 className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {totalClothesTested}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-800">
            <span>Returns Avoided</span>
            <Leaf className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-900">
            {blindBuysAvoided}
          </p>
          <p className="mt-0.5 text-[10px] text-emerald-700">
            Blind buys skipped via A/B picks
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Credits Used / Remaining</span>
            <Coins className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {totalCreditsUsed}{" "}
            <span className="text-sm font-medium text-gray-500">
              / {credits ?? "—"} left
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500">
            <span>Avg Clothsy Speed</span>
            <Clock className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{avgSeconds}s</p>
        </div>
      </div>

      {/* Real Clothes Source Breakdown */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-bold text-gray-900">
          Where Your Tested Clothes Came From
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Tracks every shop website URL or local machine upload you tested.
        </p>

        {sortedSources.length === 0 ? (
          <p className="mt-4 text-xs text-gray-400">
            No clothes tested yet. Run a test in Try-On Studio to see real source stats.
          </p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {sortedSources.map(([label, info]) => {
              const pct = Math.round((info.count / totalClothesTested) * 100);
              return (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-gray-800">
                      {info.type === "url" ? (
                        <Globe className="h-3.5 w-3.5 text-[#6D28D9]" />
                      ) : (
                        <HardDrive className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                      {label}
                    </span>
                    <span className="text-gray-600">
                      {info.count} {info.count === 1 ? "item" : "items"} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="h-full rounded-full bg-[#6D28D9]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Dedicated Saved Clothes Closet Section */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-[#6D28D9]" />
            <h2 className="text-sm font-bold text-gray-900">
              Saved Clothes ({savedGarments.length})
            </h2>
          </div>
          <span className="text-[11px] text-gray-500">
            Re-use saved garments in Try-On Studio anytime
          </span>
        </div>

        {savedGarments.length === 0 ? (
          <p className="mt-3 text-xs text-gray-400">
            No saved clothes yet. Click &quot;Save&quot; on any garment in Step 2 to keep it here.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {savedGarments.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-gray-200 bg-white p-2"
              >
                <div>
                  <div className="aspect-square w-full overflow-hidden rounded-lg bg-gray-50">
                    <img
                      src={item.previewUrl}
                      alt={item.productTitle || item.sourceLabel}
                      className="h-full w-full object-contain p-1"
                    />
                  </div>
                  <p className="mt-1.5 truncate text-[11px] font-semibold text-gray-800">
                    {item.productTitle || item.sourceLabel}
                  </p>
                </div>

                <div className="mt-2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onLoadGarmentIntoStudio(item)}
                    className="flex-1 rounded-lg bg-[#6D28D9] py-1 text-[10px] font-semibold text-white hover:bg-violet-700"
                  >
                    Try in Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveSavedGarment(item.id)}
                    className="rounded-lg border border-gray-200 p-1 text-gray-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete saved garment"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Saved Sessions */}
      {sessions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <p className="text-sm font-bold text-gray-900">
            No saved tests yet
          </p>
          <p className="max-w-sm text-xs text-gray-500">
            Upload your photo and test clothes (A &amp; B) in Try-On Studio. Every test is automatically saved here with its real source.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
          >
            Go to Try-On Studio
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {sessions.map((sess) => (
            <div
              key={sess.id}
              className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
                  <strong className="text-gray-900">
                    {new Date(sess.createdAt).toLocaleString()}
                  </strong>
                  <span>• {sess.results.length} outfits tested</span>
                  <span>
                    • {sess.creditsUsed}{" "}
                    {sess.creditsUsed === 1 ? "credit" : "credits"}
                  </span>
                  {sess.mode === "layer" && (
                    <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                      Full-Outfit Layering
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onReopenSession(sess)}
                    className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-[#6D28D9] hover:bg-violet-100"
                  >
                    <Sparkles className="h-3 w-3" />
                    View & Compare (0 Credits)
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSession(sess.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-gray-500 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {sess.personPreviewUrl && !sess.personPreviewUrl.startsWith("blob:") && (
                  <div className="overflow-hidden rounded-xl border border-dashed border-gray-300 bg-gray-50">
                    <div className="relative aspect-[3/4] bg-gray-100">
                      <img
                        src={sess.personPreviewUrl}
                        alt="Original Shopper"
                        className="h-full w-full object-cover object-top"
                      />
                      <span className="absolute left-2 top-2 rounded bg-gray-900/85 px-2 py-0.5 text-[10px] font-bold text-white">
                        ORIGINAL
                      </span>
                    </div>
                    <div className="bg-white px-2.5 py-2 text-[11px] font-medium text-gray-600">
                      Base Photo
                    </div>
                  </div>
                )}

                {sess.results.map((res) => {
                  const isWinner = sess.winnerSlotId === res.slotId;
                  const imgKey = res.localImageKey ?? `${sess.id}:${res.slotId}`;
                  const imgSrc =
                    (res.localImageKey && localImageMap[res.localImageKey]) ||
                    res.resultUrl;
                  const isBroken = Boolean(brokenImages[imgKey]);
                  return (
                    <div
                      key={res.slotId}
                      className={`overflow-hidden rounded-xl border ${
                        isWinner ? "border-emerald-500" : "border-gray-200"
                      }`}
                    >
                      <div className="relative aspect-[3/4] bg-gray-100">
                        {isBroken ? (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-center text-gray-400">
                            <ImageOff className="h-6 w-6" />
                            <span className="text-[11px] font-medium leading-snug">
                              Preview expired
                              <br />
                              <span className="text-[10px] font-normal">
                                (New tests are cached locally)
                              </span>
                            </span>
                          </div>
                        ) : (
                          <img
                            src={imgSrc}
                            alt={`Saved ${res.slotId}`}
                            onError={() =>
                              setBrokenImages((prev) => ({
                                ...prev,
                                [imgKey]: true,
                              }))
                            }
                            className="h-full w-full object-cover object-top"
                          />
                        )}
                        <span className="absolute left-2 top-2 rounded bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white">
                          {res.layerLabel ? res.layerLabel : res.slotId}
                        </span>
                        {isWinner && (
                          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            <Trophy className="h-3 w-3" />
                            Best
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1 bg-white px-2.5 py-2 text-[11px] text-gray-700">
                        <span className="truncate font-medium">
                          {res.sourceLabel}
                        </span>
                        {res.originalUrl && (
                          <a
                            href={res.originalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#6D28D9]"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

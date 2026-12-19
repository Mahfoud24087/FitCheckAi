"use client";

import {
  Shirt,
  Sparkles,
  BarChart3,
  ShieldCheck,
  Coins,
  BookmarkPlus,
  KeyRound,
  Moon,
  Sun,
} from "lucide-react";

export type ActiveTab = "studio" | "history";

interface TopNavProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  credits: number | null;
  usingCustomKey: boolean;
  savedCount: number;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenPrivacy: () => void;
  onOpenShopAnywhere: () => void;
  onOpenApiKey: () => void;
}

export function TopNav({
  activeTab,
  onTabChange,
  credits,
  usingCustomKey,
  savedCount,
  isDark,
  onToggleTheme,
  onOpenPrivacy,
  onOpenShopAnywhere,
  onOpenApiKey,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6D28D9] text-white shadow-sm">
            <Shirt className="h-5 w-5" />
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-lg font-bold tracking-tight text-gray-900">
              FitCheck AI
            </span>
            <span className="hidden items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-medium text-[#6D28D9] sm:inline-flex">
              <Sparkles className="h-3 w-3" />
              Powered by Clothsy AI
            </span>
          </div>
        </div>

        {/* Center Tabs */}
        <nav className="flex items-center gap-1 rounded-xl border border-gray-200 bg-gray-50/80 p-1">
          <button
            type="button"
            onClick={() => onTabChange("studio")}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all ${
              activeTab === "studio"
                ? "bg-white text-[#6D28D9] shadow-sm ring-1 ring-violet-200"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>Try-On Studio</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange("history")}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all ${
              activeTab === "history"
                ? "bg-white text-[#6D28D9] shadow-sm ring-1 ring-violet-200"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Saved History & Real Stats</span>
            {savedCount > 0 && (
              <span className="rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                {savedCount}
              </span>
            )}
          </button>
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenApiKey}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              usingCustomKey
                ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                : "border-violet-200 bg-violet-50 text-[#6D28D9] hover:bg-violet-100"
            }`}
            title="Click to use your own Clothsy API key (BYOK)"
          >
            <Coins className="h-3.5 w-3.5" />
            <span>
              {credits !== null ? `${credits} Credits Remaining` : "Loading credits..."}
            </span>
            <KeyRound className="h-3 w-3 opacity-75" />
          </button>

          <button
            type="button"
            onClick={onOpenShopAnywhere}
            className="flex items-center gap-1.5 rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#6D28D9] transition hover:bg-violet-50"
          >
            <BookmarkPlus className="h-4 w-4" />
            <span className="hidden md:inline">Shop Anywhere</span>
          </button>

          <button
            type="button"
            onClick={onOpenPrivacy}
            className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:border-violet-300 hover:text-[#6D28D9]"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span className="hidden md:inline">Rules & Policies</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 transition hover:border-violet-300 hover:text-[#6D28D9]"
            title={isDark ? "Switch to Light Mode" : "Switch to Night Mode"}
            aria-label={isDark ? "Switch to Light Mode" : "Switch to Night Mode"}
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}

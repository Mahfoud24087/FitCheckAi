"use client";

import { useState } from "react";
import { X, KeyRound, ExternalLink, CheckCircle2, Loader2, RotateCcw } from "lucide-react";

interface ApiKeyModalProps {
  isOpen: boolean;
  currentKey: string;
  onClose: () => void;
  onSaveKey: (key: string, credits: number) => void;
  onResetKey: () => void;
}

export function ApiKeyModal({
  isOpen,
  currentKey,
  onClose,
  onSaveKey,
  onResetKey,
}: ApiKeyModalProps) {
  const [inputKey, setInputKey] = useState(currentKey);
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleVerifyAndSave() {
    const trimmed = inputKey.trim();
    if (!trimmed.startsWith("clothsy_")) {
      setError("A Clothsy API key must start with clothsy_ (e.g., clothsy_live_...).");
      return;
    }

    setError(null);
    setIsChecking(true);
    try {
      const res = await fetch("/api/credits", {
        headers: { "x-clothsy-api-key": trimmed },
      });
      const data = await res.json();
      if (!res.ok || typeof data.credits !== "number") {
        throw new Error(data.error || "Invalid Clothsy API key");
      }

      onSaveKey(trimmed, data.credits);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify key");
    } finally {
      setIsChecking(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#6D28D9]" />
            <div>
              <h3 className="text-base font-bold text-gray-900">
                Bring Your Own Clothsy API Key (Optional)
              </h3>
              <p className="text-xs text-gray-500">
                Use your own Clothsy account credits anytime.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clear Explanation + Direct URL */}
        <div className="mt-4 space-y-2.5 rounded-xl border border-violet-200 bg-violet-50/50 p-3.5 text-xs leading-relaxed text-gray-700">
          <p>
            <strong>What is this?</strong> By default, FitCheck AI uses the app&apos;s shared demo credits. If shared credits run out—or if you want to run unlimited try-ons on your own account—you can connect your personal Clothsy AI key here.
          </p>
          <div className="space-y-1">
            <p className="font-semibold text-gray-900">
              How to get your free key (20 free credits):
            </p>
            <ol className="list-decimal space-y-1 pl-4">
              <li>
                Open the Clothsy AI API Keys page:{" "}
                <a
                  href="https://app.clothsyai.fabricvton.com/api-keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#6D28D9] underline"
                >
                  app.clothsyai.fabricvton.com/api-keys
                  <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>Sign in with Google and go to <strong>Developer API</strong>.</li>
              <li>Create or copy your key (<code className="rounded bg-white px-1">clothsy_live_...</code>) and paste it below.</li>
            </ol>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <label className="block text-xs font-semibold text-gray-800">
            Your Clothsy API Key
          </label>
          <input
            type="password"
            value={inputKey}
            onChange={(e) => setInputKey(e.target.value)}
            placeholder="clothsy_live_..."
            className="w-full rounded-xl border border-gray-200 px-3 py-2 font-mono text-xs outline-none focus:border-[#6D28D9]"
          />
          <p className="text-[11px] text-gray-500">
            Saved locally in your browser only and sent securely via request headers.
          </p>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          {currentKey ? (
            <button
              type="button"
              onClick={() => {
                setInputKey("");
                onResetKey();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to App Default
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            disabled={isChecking || !inputKey.trim()}
            onClick={handleVerifyAndSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:bg-gray-300"
          >
            {isChecking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            <span>{isChecking ? "Verifying..." : "Verify & Save Key"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

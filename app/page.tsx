"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import type {
  GarmentSlot,
  GarmentSlotId,
  OccasionType,
  PersonAngle,
  PhotoCaptureMode,
  SavedGarment,
  SavedTestSession,
  ShopperPhoto,
  TryOnMode,
  TryOnSlotResult,
} from "@/lib/types";
import { analyzeTryOnResults, type ComparisonAnalysis } from "@/lib/analyze";
import { TopNav, type ActiveTab } from "@/components/TopNav";
import { StepOnePhoto } from "@/components/StepOnePhoto";
import { StepTwoClothes } from "@/components/StepTwoClothes";
import { StepThreeResults } from "@/components/StepThreeResults";
import { RealHistoryView } from "@/components/RealHistoryView";
import { PrivacyModal } from "@/components/PrivacyModal";
import { ShopAnywhereModal } from "@/components/ShopAnywhereModal";
import { ApiKeyModal } from "@/components/ApiKeyModal";

const STORAGE_KEY = "fitcheck_real_history_v1";
const SAVED_GARMENTS_KEY = "fitcheck_saved_garments_v1";
const CUSTOM_KEY_STORAGE = "fitcheck_custom_clothsy_key";
const THEME_STORAGE_KEY = "fitcheck_theme";

export default function Home() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("studio");
  const [credits, setCredits] = useState<number | null>(null);
  const [customApiKey, setCustomApiKey] = useState("");
  const [isDark, setIsDark] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [isShopAnywhereOpen, setIsShopAnywhereOpen] = useState(false);
  const [isApiKeyOpen, setIsApiKeyOpen] = useState(false);
  const [importedBanner, setImportedBanner] = useState<string | null>(null);

  // Step 1: Shopper Photo(s) + 360° Multi-Angle Mode + 18+ Consent
  const [photoMode, setPhotoMode] = useState<PhotoCaptureMode>("single");
  const [personPhoto, setPersonPhoto] = useState<ShopperPhoto | null>(null);
  const [anglePhotos, setAnglePhotos] = useState<Partial<Record<PersonAngle, ShopperPhoto>>>({});
  const [consent, setConsent] = useState(false);

  const orderedAngleList = (
    [
      { angle: "front" as PersonAngle, label: "Front 0°" },
      { angle: "side" as PersonAngle, label: "Right +90°" },
      { angle: "back" as PersonAngle, label: "Left -90°" },
    ]
  )
    .filter((item) => Boolean(anglePhotos[item.angle]))
    .map((item) => ({ ...item, photo: anglePhotos[item.angle]! }));

  const hasValidPerson =
    photoMode === "single" ? personPhoto !== null : orderedAngleList.length >= 2;
  const activeAngleCount = photoMode === "multi360" ? Math.max(1, orderedAngleList.length) : 1;
  const primaryPersonPreview =
    photoMode === "multi360"
      ? orderedAngleList[0]?.photo.previewUrl ?? ""
      : personPhoto?.previewUrl ?? "";

  // Step 2: 4 Separate Garment Slots (A, B, C, D) + Mode + Occasion
  const [tryOnMode, setTryOnMode] = useState<TryOnMode>("compare");
  const [occasion, setOccasion] = useState<OccasionType>("everyday");
  const [slots, setSlots] = useState<Record<GarmentSlotId, GarmentSlot | null>>({
    A: null,
    B: null,
    C: null,
    D: null,
  });

  // Step 3: Real Try-On Results & AI Visual Analysis
  const [results, setResults] = useState<TryOnSlotResult[]>([]);
  const [reopenedPersonUrl, setReopenedPersonUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<ComparisonAnalysis | null>(null);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [winnerSlotId, setWinnerSlotId] = useState<GarmentSlotId | undefined>();
  const [isTesting, setIsTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Saved Real History & Saved Garments (localStorage)
  const [savedSessions, setSavedSessions] = useState<SavedTestSession[]>([]);
  const [savedGarments, setSavedGarments] = useState<SavedGarment[]>([]);

  useEffect(() => {
    let savedKey = "";
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as SavedTestSession[];
          if (Array.isArray(parsed)) setSavedSessions(parsed);
        }
        const rawGarments = localStorage.getItem(SAVED_GARMENTS_KEY);
        if (rawGarments) {
          const parsedG = JSON.parse(rawGarments) as SavedGarment[];
          if (Array.isArray(parsedG)) setSavedGarments(parsedG);
        }
        const k = localStorage.getItem(CUSTOM_KEY_STORAGE) || "";
        if (k.startsWith("clothsy_")) {
          setCustomApiKey(k);
        }
        const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
        if (savedTheme === "dark") {
          setIsDark(true);
          document.documentElement.classList.add("dark");
        }
      } catch {
        // Ignore invalid localStorage
      }
    });

    try {
      savedKey = localStorage.getItem(CUSTOM_KEY_STORAGE) || "";
    } catch {
      // Ignore
    }

    fetch("/api/credits", {
      headers: savedKey.startsWith("clothsy_")
        ? { "x-clothsy-api-key": savedKey }
        : undefined,
    })
      .then((r) => r.json())
      .then((data) => {
        if (typeof data.credits === "number") setCredits(data.credits);
      })
      .catch(() => {});

    // Auto-import garment from ?garmentUrl=... (Bookmarklet / Retailer Embed)
    const params = new URLSearchParams(window.location.search);
    const garmentUrl = params.get("garmentUrl");
    if (garmentUrl && garmentUrl.startsWith("https://")) {
      window.history.replaceState({}, "", window.location.pathname);
      fetch("/api/extract-garment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: garmentUrl }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.imageUrl) {
            setSlots((prev) => ({
              ...prev,
              A: {
                slotId: "A",
                sourceType: "url",
                sourceLabel: data.storeDomain || "External Shop",
                previewUrl: data.imageUrl,
                externalUrl: data.imageUrl,
                originalUrl: garmentUrl,
                productTitle: data.title,
                productPrice: data.price,
              },
            }));
            setImportedBanner(
              `Imported garment from ${data.storeDomain || "store"} into Slot A! Upload your photo in Step 1 to test it on you.`
            );
          }
        })
        .catch(() => {});
    }
  }, []);

  function persistSessions(next: SavedTestSession[]) {
    setSavedSessions(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }

  function handleToggleTheme() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // Ignore
    }
  }

  function persistSavedGarments(next: SavedGarment[]) {
    setSavedGarments(next);
    try {
      localStorage.setItem(SAVED_GARMENTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }

  function handleSaveGarment(slot: GarmentSlot) {
    if (savedGarments.some((g) => g.previewUrl === slot.previewUrl)) return;
    const item: SavedGarment = {
      id: `garment-${Date.now()}`,
      sourceType: slot.sourceType,
      sourceLabel: slot.sourceLabel,
      previewUrl: slot.previewUrl,
      externalUrl: slot.externalUrl,
      originalUrl: slot.originalUrl,
      productTitle: slot.productTitle,
    };
    persistSavedGarments([item, ...savedGarments]);
  }

  async function handleLoadSavedGarmentIntoStudio(saved: SavedGarment) {
    const slotIds: GarmentSlotId[] = ["A", "B", "C", "D"];
    const targetId = slotIds.find((id) => slots[id] === null) ?? "A";
    setActiveTab("studio");

    if (saved.sourceType === "url" && saved.externalUrl) {
      handleSetSlot(targetId, {
        slotId: targetId,
        sourceType: "url",
        sourceLabel: saved.sourceLabel,
        previewUrl: saved.previewUrl,
        externalUrl: saved.externalUrl,
        originalUrl: saved.originalUrl,
        productTitle: saved.productTitle,
      });
      setImportedBanner(`Loaded saved garment into Slot ${targetId}!`);
      return;
    }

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

      handleSetSlot(targetId, {
        slotId: targetId,
        sourceType: "local",
        sourceLabel: saved.sourceLabel,
        previewUrl: saved.previewUrl,
        imageId: data.imageId,
      });
      setImportedBanner(`Loaded saved garment into Slot ${targetId}!`);
    } catch {
      setImportedBanner("Could not re-upload saved garment. Please try uploading again.");
    }
  }

  function handleSetSlot(slotId: GarmentSlotId, slot: GarmentSlot | null) {
    setSlots((prev) => ({ ...prev, [slotId]: slot }));
  }

  async function handleStartTesting() {
    if (!hasValidPerson || !consent) return;

    const activeSlots = (["A", "B", "C", "D"] as GarmentSlotId[])
      .map((id) => slots[id])
      .filter((s): s is GarmentSlot => s !== null);

    if (activeSlots.length === 0) return;

    const primaryPhoto =
      photoMode === "multi360" ? orderedAngleList[0]?.photo : personPhoto;
    if (!primaryPhoto) return;

    setError(null);
    setIsTesting(true);
    setWinnerSlotId(undefined);
    setAnalysis(null);

    try {
      const isMulti360 = photoMode === "multi360" && orderedAngleList.length >= 2;
      const newResults: TryOnSlotResult[] = [];
      const allWarnings: string[] = [];
      let totalCreditsUsed = 0;
      let latestRemainingCredits: number | null = null;

      // In 360° Multi-Angle mode, process 1 outfit slot per request so we never hit
      // Vercel's 60s timeout or Clothsy AI's concurrent-job rate limit.
      const slotBatches: GarmentSlot[][] = isMulti360
        ? activeSlots.map((s) => [s])
        : [activeSlots];

      for (const batch of slotBatches) {
        const res = await fetch("/api/tryon", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(customApiKey ? { "x-clothsy-api-key": customApiKey } : {}),
          },
          body: JSON.stringify({
            person: { imageId: primaryPhoto.imageId },
            personAngles: isMulti360
              ? orderedAngleList.map((a) => ({
                  angle: a.angle,
                  label: a.label,
                  imageId: a.photo.imageId,
                }))
              : undefined,
            mode: tryOnMode,
            slots: batch.map((s) => ({
              slotId: s.slotId,
              sourceType: s.sourceType,
              sourceLabel: s.sourceLabel,
              imageId: s.imageId,
              externalUrl: s.externalUrl,
              originalUrl: s.originalUrl,
            })),
            consent: true,
          }),
        });

        const rawText = await res.text();
        let data: {
          results?: TryOnSlotResult[];
          warnings?: string[];
          remainingCredits?: number;
          creditsUsed?: number;
          error?: string;
        };
        try {
          data = JSON.parse(rawText);
        } catch {
          throw new Error(
            res.status === 504
              ? "Request timed out while processing try-ons. Please try again."
              : "The server returned an unexpected response. Please try again."
          );
        }

        if (!res.ok) {
          if (isMulti360 && slotBatches.length > 1) {
            allWarnings.push(data.error || `Slot ${batch[0].slotId} failed`);
            continue;
          }
          throw new Error(data.error || "Clothsy AI try-on failed");
        }

        if (Array.isArray(data.results)) {
          newResults.push(...data.results);
          setResults([...newResults]);
        }
        if (Array.isArray(data.warnings) && data.warnings.length > 0) {
          allWarnings.push(...data.warnings);
        }
        totalCreditsUsed += data.creditsUsed ?? (data.results?.length ?? 0);
        if (typeof data.remainingCredits === "number") {
          latestRemainingCredits = data.remainingCredits;
          setCredits(data.remainingCredits);
        }
      }

      if (newResults.length === 0 && allWarnings.length > 0) {
        throw new Error(allWarnings.join(" • "));
      }

      setResults(newResults);
      if (allWarnings.length > 0) {
        setError(
          `Some slots could not be processed (no credit used for failed slots): ${allWarnings.join(" • ")}`
        );
      }
      if (latestRemainingCredits !== null) {
        setCredits(latestRemainingCredits);
      }

      const computedAnalysis = await analyzeTryOnResults(newResults, occasion);
      setAnalysis(computedAnalysis);

      const sessionId = `test-${Date.now()}`;
      setCurrentSessionId(sessionId);

      const newSession: SavedTestSession = {
        id: sessionId,
        createdAt: new Date().toISOString(),
        personPreviewUrl: primaryPhoto.previewUrl,
        results: newResults,
        creditsUsed: totalCreditsUsed || newResults.length,
        mode: tryOnMode,
        occasion,
      };

      persistSessions([newSession, ...savedSessions]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Virtual try-on failed");
    } finally {
      setIsTesting(false);
    }
  }

  function handleSelectWinner(slotId: GarmentSlotId | undefined) {
    setWinnerSlotId(slotId);
    if (!currentSessionId) return;

    const updated = savedSessions.map((s) =>
      s.id === currentSessionId ? { ...s, winnerSlotId: slotId } : s
    );
    persistSessions(updated);
  }

  async function handleReopenSession(sess: SavedTestSession) {
    const sessOccasion = sess.occasion ?? occasion;
    setOccasion(sessOccasion);
    setResults(sess.results);
    setReopenedPersonUrl(
      sess.personPreviewUrl && !sess.personPreviewUrl.startsWith("blob:")
        ? sess.personPreviewUrl
        : null
    );
    setCurrentSessionId(sess.id);
    setWinnerSlotId(sess.winnerSlotId);
    setError(null);
    setActiveTab("studio");
    const computedAnalysis = await analyzeTryOnResults(sess.results, sessOccasion);
    setAnalysis(computedAnalysis);
  }

  async function handleOccasionChange(nextOccasion: OccasionType) {
    setOccasion(nextOccasion);
    if (results.length > 0) {
      const updated = await analyzeTryOnResults(results, nextOccasion);
      setAnalysis(updated);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA]">
      <TopNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        credits={credits}
        usingCustomKey={Boolean(customApiKey)}
        savedCount={savedSessions.length}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        onOpenPrivacy={() => setIsPrivacyOpen(true)}
        onOpenShopAnywhere={() => setIsShopAnywhereOpen(true)}
        onOpenApiKey={() => setIsApiKeyOpen(true)}
      />

      <main className="flex-1">
        {activeTab === "studio" ? (
          <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
            {importedBanner && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-xs font-medium text-[#6D28D9]">
                <span>{importedBanner}</span>
                <button
                  type="button"
                  onClick={() => setImportedBanner(null)}
                  className="font-bold hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}
            {savedSessions.length > 0 && results.length === 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
                <span>
                  You have <strong>{savedSessions.length}</strong> saved real{" "}
                  {savedSessions.length === 1 ? "test" : "tests"} in your history.
                </span>
                <button
                  type="button"
                  onClick={() => handleReopenSession(savedSessions[0])}
                  className="rounded-lg bg-emerald-600 px-3 py-1 font-semibold text-white hover:bg-emerald-700"
                >
                  Replay Last Real Test (0 Credits)
                </button>
              </div>
            )}

            <StepOnePhoto
              photo={personPhoto}
              photoMode={photoMode}
              anglePhotos={anglePhotos}
              consent={consent}
              customApiKey={customApiKey}
              onConsentChange={setConsent}
              onPhotoModeChange={(m) => {
                setPhotoMode(m);
                setError(null);
              }}
              onPhotoUploaded={(p) => {
                setPersonPhoto(p);
                setResults([]);
                setAnalysis(null);
                setError(null);
              }}
              onClearPhoto={() => {
                setPersonPhoto(null);
                setResults([]);
                setAnalysis(null);
              }}
              onAnglePhotoUploaded={(angle, p) => {
                setAnglePhotos((prev) => ({ ...prev, [angle]: p }));
                setResults([]);
                setAnalysis(null);
                setError(null);
              }}
              onClearAnglePhoto={(angle) => {
                setAnglePhotos((prev) => {
                  const next = { ...prev };
                  delete next[angle];
                  return next;
                });
              }}
            />

            <StepTwoClothes
              hasPersonPhoto={hasValidPerson}
              angleCount={activeAngleCount}
              consent={consent}
              customApiKey={customApiKey}
              mode={tryOnMode}
              occasion={occasion}
              slots={slots}
              savedGarments={savedGarments}
              isTesting={isTesting}
              onModeChange={setTryOnMode}
              onOccasionChange={handleOccasionChange}
              onSetSlot={handleSetSlot}
              onSaveGarment={handleSaveGarment}
              onStartTesting={handleStartTesting}
            />

            {(hasValidPerson || results.length > 0) && (
              <StepThreeResults
                personPreviewUrl={primaryPersonPreview || reopenedPersonUrl || ""}
                results={results}
                analysis={analysis}
                occasion={occasion}
                winnerSlotId={winnerSlotId}
                isTesting={isTesting}
                error={error}
                onOccasionChange={handleOccasionChange}
                onSelectWinner={handleSelectWinner}
              />
            )}
          </div>
        ) : (
          <RealHistoryView
            sessions={savedSessions}
            savedGarments={savedGarments}
            credits={credits}
            onReopenSession={handleReopenSession}
            onDeleteSession={(id) =>
              persistSessions(savedSessions.filter((s) => s.id !== id))
            }
            onLoadGarmentIntoStudio={handleLoadSavedGarmentIntoStudio}
            onRemoveSavedGarment={(id) =>
              persistSavedGarments(savedGarments.filter((g) => g.id !== id))
            }
            onGoToStudio={() => setActiveTab("studio")}
          />
        )}
      </main>

      {/* Footer with Rules & Policies link */}
      <footer className="border-t border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-gray-500 sm:px-6">
          <span>FitCheck AI • Powered by Clothsy AI Virtual Try-On API</span>
          <button
            type="button"
            onClick={() => setIsPrivacyOpen(true)}
            className="inline-flex items-center gap-1.5 font-semibold text-[#6D28D9] hover:underline"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>View Rules & Policies</span>
          </button>
        </div>
      </footer>

      <PrivacyModal
        isOpen={isPrivacyOpen}
        onClose={() => setIsPrivacyOpen(false)}
      />

      <ShopAnywhereModal
        isOpen={isShopAnywhereOpen}
        onClose={() => setIsShopAnywhereOpen(false)}
      />

      <ApiKeyModal
        isOpen={isApiKeyOpen}
        currentKey={customApiKey}
        onClose={() => setIsApiKeyOpen(false)}
        onSaveKey={(key, newCredits) => {
          setCustomApiKey(key);
          setCredits(newCredits);
          // Clear imageIds uploaded under the previous account (Clothsy imageIds are account-scoped)
          if (personPhoto) {
            setPersonPhoto(null);
            setImportedBanner(
              "Switched to your Clothsy API key! Please re-upload your photo in Step 1 so it belongs to this account."
            );
          }
          setSlots((prev) => ({
            A: prev.A?.sourceType === "local" ? null : prev.A,
            B: prev.B?.sourceType === "local" ? null : prev.B,
            C: prev.C?.sourceType === "local" ? null : prev.C,
            D: prev.D?.sourceType === "local" ? null : prev.D,
          }));
          try {
            localStorage.setItem(CUSTOM_KEY_STORAGE, key);
          } catch {
            // Ignore
          }
        }}
        onResetKey={() => {
          setCustomApiKey("");
          if (personPhoto) {
            setPersonPhoto(null);
            setImportedBanner(
              "Reset to default Clothsy API key. Please re-upload your photo in Step 1."
            );
          }
          setSlots((prev) => ({
            A: prev.A?.sourceType === "local" ? null : prev.A,
            B: prev.B?.sourceType === "local" ? null : prev.B,
            C: prev.C?.sourceType === "local" ? null : prev.C,
            D: prev.D?.sourceType === "local" ? null : prev.D,
          }));
          try {
            localStorage.removeItem(CUSTOM_KEY_STORAGE);
          } catch {
            // Ignore
          }
          fetch("/api/credits")
            .then((r) => r.json())
            .then((data) => {
              if (typeof data.credits === "number") setCredits(data.credits);
            })
            .catch(() => {});
        }}
      />
    </div>
  );
}

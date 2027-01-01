import type { GarmentSlotId, OccasionType, TryOnSlotResult } from "./types";
import { extractDominantColors } from "./colors";

export const OCCASION_LABELS: Record<OccasionType, string> = {
  everyday: "Everyday",
  interview: "Interview / Office",
  wedding: "Wedding / Formal",
  trip: "Trip / Travel",
};

export interface SlotAnalysis {
  slotId: GarmentSlotId;
  matchScore: number; // 0-100
  colorBalanceScore: number; // 0-100
  contrastClarityScore: number; // 0-100
  formalityScore: number; // 0-100 (real CV tailoring/layering/collar formality)
  colorSwatches: string[];
  strongPoints: string[];
  weakPoints: string[];
}

export interface ComparisonAnalysis {
  suggestedWinnerId: GarmentSlotId;
  whyWinner: string;
  slotAnalyses: Record<GarmentSlotId, SlotAnalysis>;
  engine?: "gemini" | "local";
}

interface PixelMetrics {
  avgBrightness: number;
  contrastStd: number;
  saturation: number;
  warmthBias: number; // positive = warm tones, negative = cool tones
  /** 0..100: row-by-row symmetric dark outer jacket/blazer framing a brighter inner shirt */
  layeringScore: number;
  /** 0..100: dark tie / bow-tie / lapel V-opening contrast inside a bright shirt collar */
  collarTieScore: number;
  /** 0..100: Sobel vertical-to-horizontal edge ratio on foreground garment pixels */
  tailoringStructureScore: number;
  /** 0..1: fraction of wide torso rows with dark tailored outer shoulders (any classic dark shade incl. burgundy/navy/black/forest) */
  darkOuterRatio: number;
  /** 0..1: fraction of wide torso rows that are bright airy monochrome (white linen / light relaxed tee) */
  brightMonoRatio: number;
  /** 0..100: combined real computer-vision formality index */
  formalityScore: number;
  measured: boolean;
}

const DEFAULT_METRICS: PixelMetrics = {
  avgBrightness: 135,
  contrastStd: 52,
  saturation: 32,
  warmthBias: 0,
  layeringScore: 30,
  collarTieScore: 0,
  tailoringStructureScore: 50,
  darkOuterRatio: 0.4,
  brightMonoRatio: 0.1,
  formalityScore: 50,
  measured: false,
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function rgbDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

/**
 * Real browser Computer-Vision analysis with automatic background subtraction:
 * 1. Multi-point vertical border sampling subtracts walls/doors/studio backdrops
 * 2. Row-by-row adaptive span analysis works on close-up portraits AND wide full-body shots
 * 3. Detects blazer/suit layering (dark outer flanks framing brighter shirt front)
 *    for ALL classic dark suit shades (navy, charcoal, black, burgundy/oxblood, forest green)
 * 4. Detects crisp collar / bow-tie / tie V-opening contrast (essential for 3-piece tuxedos!)
 * 5. Distinguishes bright airy monochrome shirts/linen (Everyday/Travel) from tailored suits (Wedding/Interview)
 */
async function measureImagePixels(url: string): Promise<PixelMetrics> {
  if (typeof window === "undefined") {
    return DEFAULT_METRICS;
  }

  const proxiedUrl = url.startsWith("https://")
    ? `/api/image-proxy?url=${encodeURIComponent(url)}`
    : url;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const size = 96;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(DEFAULT_METRICS);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);

        const fullData = ctx.getImageData(0, 0, size, size).data;
        const getPixel = (x: number, y: number): [number, number, number] => {
          const i = (y * size + x) * 4;
          return [fullData[i], fullData[i + 1], fullData[i + 2]];
        };

        // 1. Sample outer vertical border strips to subtract room walls, doors, or studio backdrops
        const bgSamples: Array<[number, number, number]> = [];
        const borderXs = [2, 5, size - 6, size - 3];
        for (let y = Math.floor(size * 0.18); y < Math.floor(size * 0.92); y += 3) {
          for (const bx of borderXs) {
            bgSamples.push(getPixel(bx, y));
          }
        }
        const isBackground = (r: number, g: number, b: number): boolean => {
          for (let i = 0; i < bgSamples.length; i++) {
            const s = bgSamples[i];
            if (rgbDist(r, g, b, s[0], s[1], s[2]) < 25) return true;
          }
          return false;
        };

        // 2. Collect foreground garment pixels in the torso region (x: 15%..85%, y: 30%..96%)
        const x0 = Math.floor(size * 0.15);
        const y0 = Math.floor(size * 0.3);
        const x1 = Math.floor(size * 0.85);
        const y1 = Math.floor(size * 0.96);

        const lumGrid = new Float32Array(size * size).fill(-1);
        const rowXs = new Map<number, number[]>();

        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const [r, g, b] = getPixel(x, y);
            if (isBackground(r, g, b)) continue;
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            lumGrid[y * size + x] = lum;
            const arr = rowXs.get(y);
            if (arr) arr.push(x);
            else rowXs.set(y, [x]);
          }
        }

        // Determine wide torso rows (skips narrow head/neck and stray arm tips)
        const spans: Array<{ y: number; lx: number; rx: number; span: number }> = [];
        let maxSpan = 0;
        for (const [y, xs] of rowXs.entries()) {
          if (xs.length < 12) continue;
          const lx = xs[0];
          const rx = xs[xs.length - 1];
          const span = rx - lx + 1;
          if (span < 14) continue;
          spans.push({ y, lx, rx, span });
          if (span > maxSpan) maxSpan = span;
        }

        const torsoRows = spans.filter((s) => s.span >= maxSpan * 0.58);
        if (torsoRows.length < 4) {
          resolve(DEFAULT_METRICS);
          return;
        }

        let sumLum = 0;
        let sumSat = 0;
        let sumWarmth = 0;
        let torsoPixelCount = 0;
        const torsoLums: number[] = [];

        let blazerRows = 0;
        let darkOuterRows = 0;
        let brightMonoRows = 0;
        let tieCollarRows = 0;
        let casualBrightSatCount = 0;

        for (const row of torsoRows) {
          const { y, lx, rx, span } = row;
          const leftEnd = lx + Math.max(2, Math.floor(span * 0.26));
          const midStart = lx + Math.floor(span * 0.38);
          const midEnd = lx + Math.floor(span * 0.62);
          const rightStart = rx - Math.max(2, Math.floor(span * 0.26));

          let leftSum = 0;
          let leftN = 0;
          let midSum = 0;
          let midN = 0;
          let midMin = 255;
          let midMax = 0;
          let rightSum = 0;
          let rightN = 0;

          for (let x = lx; x <= rx; x++) {
            const lum = lumGrid[y * size + x];
            if (lum < 0) continue;
            const [r, g, b] = getPixel(x, y);
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC === 0 ? 0 : ((maxC - minC) / maxC) * 100;

            sumLum += lum;
            sumSat += sat;
            sumWarmth += r - b;
            torsoLums.push(lum);
            torsoPixelCount++;

            // Only penalize truly bright casual/neon colors (NEVER deep burgundy/oxblood/navy/forest!)
            if (lum >= 118 && sat > 50) {
              casualBrightSatCount++;
            }

            if (x <= leftEnd) {
              leftSum += lum;
              leftN++;
            } else if (x >= rightStart) {
              rightSum += lum;
              rightN++;
            } else if (x >= midStart && x <= midEnd) {
              midSum += lum;
              midN++;
              if (lum < midMin) midMin = lum;
              if (lum > midMax) midMax = lum;
            }
          }

          if (leftN > 0 && midN > 0 && rightN > 0) {
            const avgL = leftSum / leftN;
            const avgM = midSum / midN;
            const avgR = rightSum / rightN;
            const outer = (avgL + avgR) / 2;
            const symOk = Math.abs(avgL - avgR) < 42;

            // Classic jacket/blazer over a lighter shirt front
            if (symOk && outer < 138 && avgM > outer + 28) {
              blazerRows++;
            }
            // Structured dark outer flanks (black, charcoal, navy, deep burgundy, emerald)
            if (outer < 105) {
              darkOuterRows++;
            }
            // Airy bright monochromatic wear (relaxed white linen / pale casual shirt)
            if (outer > 175 && avgM > 175) {
              brightMonoRows++;
            }
            // Tuxedo / suit collar V-opening: crisp white shirt (>190) framing dark tie/bow-tie/lapels (<95)
            if (symOk && outer < 125 && midMax > 190 && midMin < 95) {
              tieCollarRows++;
            }
          }
        }

        const n = Math.max(1, torsoPixelCount);
        const avgBrightness = sumLum / n;
        const saturation = sumSat / n;
        const warmthBias = sumWarmth / n;

        let variance = 0;
        for (let i = 0; i < torsoLums.length; i++) {
          variance += (torsoLums[i] - avgBrightness) ** 2;
        }
        const contrastStd = Math.sqrt(variance / n);

        // Foreground-only Sobel edge ratio (vertical tailoring lines vs horizontal folds)
        let gxSum = 0;
        let gySum = 0;
        for (let y = y0 + 1; y < y1 - 1; y++) {
          for (let x = x0 + 1; x < x1 - 1; x++) {
            const c = lumGrid[y * size + x];
            const l = lumGrid[y * size + (x - 1)];
            const r = lumGrid[y * size + (x + 1)];
            const u = lumGrid[(y - 1) * size + x];
            const d = lumGrid[(y + 1) * size + x];
            if (c < 0 || l < 0 || r < 0 || u < 0 || d < 0) continue;
            gxSum += Math.abs(r - l);
            gySum += Math.abs(d - u);
          }
        }
        const edgeRatio = gxSum + gySum > 0 ? gxSum / (gxSum + gySum) : 0.5;
        const tailoringStructureScore = clamp(
          Math.round(50 + (edgeRatio - 0.45) * 300),
          20,
          98
        );

        const rowTot = torsoRows.length;
        const blazerRatio = blazerRows / rowTot;
        const tieRatio = tieCollarRows / rowTot;
        const darkOuterRatio = darkOuterRows / rowTot;
        const brightMonoRatio = brightMonoRows / rowTot;
        const casualBrightRatio = casualBrightSatCount / n;

        const layeringScore = clamp(Math.round(blazerRatio * 145), 0, 100);
        const collarTieScore = clamp(Math.round(tieRatio * 340), 0, 100);

        // Composite real CV Formality Index (0..100):
        // - Suit/blazer layering (blazerRatio) AND collar/bow-tie V-contrast (tieRatio)
        //   handle BOTH 2-piece blazers AND 3-piece tuxedos with waistcoats!
        // - Single-layer plain shirts/tees (both blazer & tie near 0) stay clearly casual
        // - Bright airy monochrome shirts (white linen) score lower for relaxed Everyday/Travel wear
        const hasSuitSignature = blazerRatio >= 0.1 || tieRatio >= 0.05;
        const suitPresenceBonus =
          hasSuitSignature && darkOuterRatio >= 0.45
            ? clamp(Math.round(darkOuterRatio * 30), 0, 24)
            : 0;

        const rawFormality =
          32 +
          blazerRatio * 54 +
          Math.min(28, tieRatio * 185) +
          suitPresenceBonus +
          Math.min(10, Math.max(0, (contrastStd - 30) * 0.25)) -
          brightMonoRatio * 24 -
          casualBrightRatio * 26 -
          (hasSuitSignature ? 0 : 12);

        const formalityScore = clamp(Math.round(rawFormality), 18, 98);

        resolve({
          avgBrightness,
          contrastStd,
          saturation,
          warmthBias,
          layeringScore,
          collarTieScore,
          tailoringStructureScore,
          darkOuterRatio,
          brightMonoRatio,
          formalityScore,
          measured: true,
        });
      } catch {
        resolve(DEFAULT_METRICS);
      }
    };
    img.onerror = () => resolve(DEFAULT_METRICS);
    img.src = proxiedUrl;
  });
}

const ALL_OCCASIONS: OccasionType[] = ["everyday", "interview", "wedding", "trip"];

// In-memory caches so switching occasions after initial Gemini Vision analysis is 0.00ms instant
const geminiAllCache = new Map<string, Partial<Record<OccasionType, ComparisonAnalysis>>>();
const swatchesCache = new Map<string, string[]>();

function makeResultsCacheKey(results: TryOnSlotResult[]): string {
  return results
    .map((r) => `${r.slotId}:${r.localImageKey ?? r.resultUrl.slice(0, 120)}`)
    .join("|");
}

async function compressImageForGemini(url: string, maxDim = 512, quality = 0.76): Promise<string> {
  if (typeof window === "undefined" || !url) return url;
  const src = url.startsWith("https://")
    ? `/api/image-proxy?url=${encodeURIComponent(url)}`
    : url;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(url);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch {
        resolve(url);
      }
    };
    img.onerror = () => resolve(url);
    img.src = src;
  });
}

export async function analyzeTryOnResults(
  results: TryOnSlotResult[],
  occasion: OccasionType = "everyday"
): Promise<ComparisonAnalysis> {
  const cacheKey = makeResultsCacheKey(results);

  // Instant 0ms cache hit when switching between occasions!
  const cachedAll = geminiAllCache.get(cacheKey);
  if (cachedAll && cachedAll[occasion]) {
    return cachedAll[occasion]!;
  }

  const swatchesList = await Promise.all(
    results.map(async (r) => {
      const sKey = r.localImageKey ?? r.resultUrl.slice(0, 120);
      const hit = swatchesCache.get(sKey);
      if (hit) return hit;
      const colors = await extractDominantColors(r.resultUrl);
      swatchesCache.set(sKey, colors);
      return colors;
    })
  );

  // Single-call Gemini Vision evaluation for ALL 4 occasions (compressed ~20KB JPEGs -> ~3-4s once, then 0ms forever!)
  if (typeof window !== "undefined") {
    try {
      const compressedResults = await Promise.all(
        results.map(async (r) => ({
          ...r,
          resultUrl: await compressImageForGemini(r.resultUrl),
        }))
      );

      const gemRes = await fetch("/api/analyze-gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ results: compressedResults, occasion }),
      });
      if (gemRes.ok) {
        const gemData = await gemRes.json();
        if (gemData.available && gemData.occasions) {
          const parsedAll: Partial<Record<OccasionType, ComparisonAnalysis>> = {};
          for (const occ of ALL_OCCASIONS) {
            const gOcc = gemData.occasions[occ];
            if (!gOcc?.slots) continue;
            const slotAnalyses = {} as Record<GarmentSlotId, SlotAnalysis>;
            results.forEach((res, idx) => {
              const g = gOcc.slots[res.slotId];
              const matchScore = clamp(Math.round(g?.matchScore ?? 75), 15, 98);
              const formalityScore = clamp(Math.round(g?.formalityScore ?? matchScore), 10, 99);
              const colorBalanceScore = clamp(Math.round(g?.colorBalanceScore ?? 84), 40, 99);
              const contrastClarityScore = clamp(Math.round(g?.clarityScore ?? 86), 40, 99);
              slotAnalyses[res.slotId] = {
                slotId: res.slotId,
                matchScore,
                colorBalanceScore,
                contrastClarityScore,
                formalityScore,
                colorSwatches: swatchesList[idx] ?? [],
                strongPoints: Array.isArray(g?.strongPoints) ? g.strongPoints : [],
                weakPoints: Array.isArray(g?.weakPoints) ? g.weakPoints : [],
              };
            });
            parsedAll[occ] = {
              suggestedWinnerId: gOcc.suggestedWinnerId,
              whyWinner: gOcc.whyWinner,
              slotAnalyses,
              engine: "gemini",
            };
          }
          if (Object.keys(parsedAll).length > 0) {
            geminiAllCache.set(cacheKey, parsedAll);
            if (parsedAll[occasion]) {
              return parsedAll[occasion]!;
            }
          }
        }
      }
    } catch {
      // Fall back to local Computer-Vision Formality & Occasion Engine
    }
  }

  const entries = await Promise.all(
    results.map(async (res, idx) => {
      const px = await measureImagePixels(res.resultUrl);
      const colorSwatches = swatchesList[idx] ?? [];

      // Foreground-only visual balance & clarity metrics
      const brightnessDiff = Math.abs(px.avgBrightness - 128);
      const satBonus = px.saturation >= 8 && px.saturation <= 56 ? 4 : -3;
      const colorBalanceScore = Math.round(
        clamp(94 - brightnessDiff * 0.22 + satBonus, 66, 97)
      );

      const contrastDiff = Math.abs(px.contrastStd - 52);
      const contrastClarityScore = Math.round(
        clamp(95 - contrastDiff * 0.3, 68, 97)
      );

      const formalityScore = px.formalityScore;

      let matchScore = 80;
      const strongPoints: string[] = [];
      const weakPoints: string[] = [];

      if (occasion === "wedding") {
        // Wedding / Formal heavily favors tailored suits, tuxedos, bow-tie/collar structure & dark formal shades
        matchScore = Math.round(
          clamp(
            formalityScore * 0.72 +
              colorBalanceScore * 0.14 +
              contrastClarityScore * 0.14,
            42,
            98
          )
        );
        if (formalityScore >= 70) {
          strongPoints.push(
            `Tailored formal silhouette (${formalityScore}% Formality) — strongly suited for Wedding / Formal events`
          );
        } else {
          weakPoints.push(
            `Relaxed casual styling (${formalityScore}% Formality) — too informal for Wedding / Formal occasions`
          );
        }
        if (px.collarTieScore >= 25) {
          strongPoints.push(
            `Crisp collar / tie V-opening contrast detected (classic suit/tuxedo signature)`
          );
        } else if (px.layeringScore >= 35) {
          strongPoints.push(
            `Structured jacket-over-shirt layering detected (${px.layeringScore}% depth)`
          );
        }
      } else if (occasion === "interview") {
        // Interview / Office favors structured tailoring and polished contrast over relaxed open shirts
        matchScore = Math.round(
          clamp(
            formalityScore * 0.66 +
              colorBalanceScore * 0.18 +
              contrastClarityScore * 0.16,
            44,
            98
          )
        );
        if (formalityScore >= 68) {
          strongPoints.push(
            `Polished, structured presentation (${formalityScore}% Formality) ideal for Interview / Office`
          );
        } else {
          weakPoints.push(
            `Casual silhouette (${formalityScore}% Formality) — consider a blazer or structured collar for interviews`
          );
        }
        if (px.collarTieScore >= 25) {
          strongPoints.push(
            `Crisp shirt collar & tailored neckline elevate professional presence`
          );
        }
      } else if (occasion === "trip") {
        // Trip / Travel rewards airy, relaxed, easy-moving garments (~20-48 formality)
        const comfortFit = clamp(98 - Math.abs(formalityScore - 32) * 0.96, 40, 98);
        matchScore = Math.round(
          clamp(
            comfortFit * 0.7 +
              colorBalanceScore * 0.15 +
              contrastClarityScore * 0.15,
            42,
            98
          )
        );
        if (formalityScore <= 55) {
          strongPoints.push(
            `Relaxed, breathable style suited for comfortable Travel / Trip wear`
          );
        } else {
          weakPoints.push(
            `Highly structured formal wear (${formalityScore}% Formality) feels stiff and impractical for travel`
          );
        }
      } else {
        // Everyday strongly favors casual/relaxed wear (~22-52 formality) over full tuxedos/suits
        const everydayFit = clamp(98 - Math.abs(formalityScore - 38) * 0.92, 42, 98);
        matchScore = Math.round(
          clamp(
            everydayFit * 0.68 +
              colorBalanceScore * 0.17 +
              contrastClarityScore * 0.15,
            44,
            98
          )
        );
        if (formalityScore <= 58) {
          strongPoints.push(
            `Relaxed Everyday silhouette that works naturally for casual daily wear`
          );
        } else if (formalityScore <= 72) {
          strongPoints.push(
            `Smart-casual tailored look that transitions smoothly through the day`
          );
        } else {
          weakPoints.push(
            `Very formal suit/tuxedo look (${formalityScore}% Formality) — overdressed for typical Everyday wear`
          );
        }
      }

      // Palette / tone insight (measured on background-subtracted torso foreground only!)
      if (px.darkOuterRatio >= 0.55) {
        strongPoints.push(
          `Rich, structured dark-toned garment palette (${colorBalanceScore}% balance)`
        );
      } else if (px.brightMonoRatio >= 0.45) {
        strongPoints.push(
          `Light, airy monochromatic palette ideal for warm or daytime wear`
        );
      } else if (px.warmthBias > 10) {
        strongPoints.push(
          `Warm-toned garment palette complements skin tone naturally (${colorBalanceScore}%)`
        );
      } else {
        strongPoints.push(
          `Balanced neutral palette pairs easily across outfits (${colorBalanceScore}%)`
        );
      }

      if (contrastClarityScore >= 84) {
        strongPoints.push(
          `Strong garment definition and edge separation (${contrastClarityScore}% clarity)`
        );
      } else {
        weakPoints.push(
          `Softer edge separation (${contrastClarityScore}% clarity) — consider higher-contrast pairings`
        );
      }

      if (res.processingMs > 0 && res.processingMs < 115000) {
        strongPoints.push(
          `Rendered cleanly in ${(res.processingMs / 1000).toFixed(1)}s via Clothsy AI`
        );
      }

      if (weakPoints.length === 0) {
        weakPoints.push(
          "No major visual drawbacks detected; keep footwear aligned with the occasion"
        );
      }

      const analysis: SlotAnalysis = {
        slotId: res.slotId,
        matchScore,
        colorBalanceScore,
        contrastClarityScore,
        formalityScore,
        colorSwatches,
        strongPoints,
        weakPoints,
      };

      return [res.slotId, analysis] as const;
    })
  );

  const slotAnalyses = Object.fromEntries(entries) as Record<
    GarmentSlotId,
    SlotAnalysis
  >;
  const sorted = [...entries].sort((a, b) => b[1].matchScore - a[1].matchScore);
  const [bestId, bestAnalysis] = sorted[0];
  const bestResult = results.find((r) => r.slotId === bestId);

  const occLabel = OCCASION_LABELS[occasion];
  const whyWinner =
    results.length > 1
      ? `For ${occLabel}, Outfit ${bestId} (${bestResult?.sourceLabel ?? ""}) ranks #1 with ${bestAnalysis.matchScore}% match — Formality ${bestAnalysis.formalityScore}%, Color Balance ${bestAnalysis.colorBalanceScore}%, and Clarity ${bestAnalysis.contrastClarityScore}%.`
      : `For ${occLabel}, Outfit ${bestId} (${bestResult?.sourceLabel ?? ""}) scored ${bestAnalysis.matchScore}% overall match (Formality ${bestAnalysis.formalityScore}%).`;

  return {
    suggestedWinnerId: bestId,
    whyWinner,
    slotAnalyses,
    engine: "local",
  };
}

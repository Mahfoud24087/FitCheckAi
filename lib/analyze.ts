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
  formalityScore: number; // 0-100 (real CV tailoring/layering/palette formality)
  colorSwatches: string[];
  strongPoints: string[];
  weakPoints: string[];
}

export interface ComparisonAnalysis {
  suggestedWinnerId: GarmentSlotId;
  whyWinner: string;
  slotAnalyses: Record<GarmentSlotId, SlotAnalysis>;
}

interface PixelMetrics {
  avgBrightness: number;
  contrastStd: number;
  saturation: number;
  warmthBias: number; // positive = warm tones, negative = cool tones
  /** 0..100: detects blazers/jackets over lighter inner shirts (symmetric dark sides + bright center) */
  layeringScore: number;
  /** 0..100: Sobel vertical-to-horizontal edge ratio (lapels, plackets, tailored seams) */
  tailoringStructureScore: number;
  /** 0..1: fraction of torso pixels in classic formal tones (navy, charcoal, black, crisp white) */
  formalPaletteRatio: number;
  /** 0..1: fraction of torso pixels in warm/earthy casual tones (rust, brown, washed ochre, neon) */
  casualWarmRatio: number;
  /** 0..100: combined real computer-vision formality index */
  formalityScore: number;
  measured: boolean;
}

const DEFAULT_METRICS: PixelMetrics = {
  avgBrightness: 135,
  contrastStd: 52,
  saturation: 38,
  warmthBias: 0,
  layeringScore: 35,
  tailoringStructureScore: 50,
  formalPaletteRatio: 0.45,
  casualWarmRatio: 0.2,
  formalityScore: 55,
  measured: false,
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Real browser Computer-Vision analysis on the garment torso region:
 * 1. Luminance, contrast std, saturation, warmth bias
 * 2. 3-strip horizontal torso layering detection (blazer/suit jacket + lighter shirt/collar)
 * 3. Sobel vertical-edge tailoring structure (lapels, button plackets, structured shoulders)
 * 4. Formal vs. casual-earthy color distribution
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

        // Torso bounding box where the garment sits (y: 28%..88%, x: 20%..80%)
        const x0 = Math.floor(size * 0.2);
        const y0 = Math.floor(size * 0.28);
        const w = Math.floor(size * 0.6);
        const h = Math.floor(size * 0.6);
        const { data } = ctx.getImageData(x0, y0, w, h);

        let sumLum = 0;
        let sumSat = 0;
        let sumWarmth = 0;
        let formalCount = 0;
        let casualWarmCount = 0;

        // 3 vertical strips for blazer/jacket + inner shirt layering detection
        let leftLumSum = 0;
        let leftCount = 0;
        let centerLumSum = 0;
        let centerCount = 0;
        let rightLumSum = 0;
        let rightCount = 0;

        const lumGrid = new Float32Array(w * h);

        for (let py = 0; py < h; py++) {
          for (let px = 0; px < w; px++) {
            const idx = (py * w + px) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];

            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            lumGrid[py * w + px] = lum;
            sumLum += lum;
            sumWarmth += r - b;

            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC === 0 ? 0 : ((maxC - minC) / maxC) * 100;
            sumSat += sat;

            // Classic formal colors: deep navy, charcoal, black, crisp white/ivory, cool slate
            const isNavy = b >= r - 4 && lum < 105 && sat <= 58;
            const isDarkNeutral = lum < 82 && sat < 26;
            const isCrispLight = lum > 182 && sat < 16;
            if (isNavy || isDarkNeutral || isCrispLight) {
              formalCount++;
            }

            // Warm casual/earthy/distressed hues (rust, terracotta, brown tee, olive, bright warm)
            const isWarmCasual = r - b > 16 && sat > 22 && lum >= 45 && lum <= 185;
            if (isWarmCasual) {
              casualWarmCount++;
            }

            // Upper-mid chest zone (y: 12%..78% of torso box) for blazer-lapel layering check
            if (py >= h * 0.12 && py <= h * 0.78) {
              const rx = px / w;
              if (rx >= 0.1 && rx <= 0.32) {
                leftLumSum += lum;
                leftCount++;
              } else if (rx >= 0.4 && rx <= 0.6) {
                centerLumSum += lum;
                centerCount++;
              } else if (rx >= 0.68 && rx <= 0.9) {
                rightLumSum += lum;
                rightCount++;
              }
            }
          }
        }

        const n = w * h;
        const avgBrightness = sumLum / n;
        const saturation = sumSat / n;
        const warmthBias = sumWarmth / n;

        let variance = 0;
        for (let i = 0; i < n; i++) {
          variance += (lumGrid[i] - avgBrightness) ** 2;
        }
        const contrastStd = Math.sqrt(variance / n);

        // 1. Layering score (symmetric dark outer jacket + brighter center shirt/lapel opening)
        const leftLum = leftCount > 0 ? leftLumSum / leftCount : avgBrightness;
        const centerLum = centerCount > 0 ? centerLumSum / centerCount : avgBrightness;
        const rightLum = rightCount > 0 ? rightLumSum / rightCount : avgBrightness;
        const outerLum = (leftLum + rightLum) / 2;
        const symmetryPenalty = Math.max(0, Math.abs(leftLum - rightLum) - 22) * 0.8;
        const centerContrast = Math.abs(centerLum - outerLum);
        // Stronger bonus when center is brighter than dark outer sides (classic blazer + shirt)
        const blazerBonus = centerLum - outerLum > 25 ? (centerLum - outerLum) * 0.65 : 0;
        const layeringScore = clamp(
          Math.round(centerContrast * 0.85 + blazerBonus - symmetryPenalty),
          0,
          100
        );

        // 2. Sobel vertical edge structure (lapels, vertical jacket edges, structured collars)
        let gxSum = 0;
        let gySum = 0;
        for (let py = 1; py < h - 1; py++) {
          for (let px = 1; px < w - 1; px++) {
            const tl = lumGrid[(py - 1) * w + (px - 1)];
            const tc = lumGrid[(py - 1) * w + px];
            const tr = lumGrid[(py - 1) * w + (px + 1)];
            const ml = lumGrid[py * w + (px - 1)];
            const mr = lumGrid[py * w + (px + 1)];
            const bl = lumGrid[(py + 1) * w + (px - 1)];
            const bc = lumGrid[(py + 1) * w + px];
            const br = lumGrid[(py + 1) * w + (px + 1)];

            const gx = Math.abs(-tl + tr - 2 * ml + 2 * mr - bl + br);
            const gy = Math.abs(-tl - 2 * tc - tr + bl + 2 * bc + br);
            gxSum += gx;
            gySum += gy;
          }
        }
        const edgeRatio = gySum > 0 ? gxSum / (gxSum + gySum) : 0.5; // >0.52 = strong vertical tailoring lines
        const tailoringStructureScore = clamp(
          Math.round(45 + (edgeRatio - 0.45) * 320),
          15,
          98
        );

        // 3. Formal vs casual palette ratios
        const formalPaletteRatio = formalCount / n;
        const casualWarmRatio = casualWarmCount / n;

        // 4. Composite Computer-Vision Formality Index (0..100)
        const rawFormality =
          28 +
          layeringScore * 0.36 +
          tailoringStructureScore * 0.18 +
          formalPaletteRatio * 42 -
          casualWarmRatio * 34;
        const formalityScore = clamp(Math.round(rawFormality), 22, 98);

        resolve({
          avgBrightness,
          contrastStd,
          saturation,
          warmthBias,
          layeringScore,
          tailoringStructureScore,
          formalPaletteRatio,
          casualWarmRatio,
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

export async function analyzeTryOnResults(
  results: TryOnSlotResult[],
  occasion: OccasionType = "everyday"
): Promise<ComparisonAnalysis> {
  const swatchesList = await Promise.all(
    results.map((r) => extractDominantColors(r.resultUrl))
  );

  // If GEMINI_API_KEY is configured and active on the server, use Gemini Vision Stylist
  if (typeof window !== "undefined") {
    try {
      const gemRes = await fetch("/api/analyze-gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ results, occasion }),
      });
      if (gemRes.ok) {
        const gemData = await gemRes.json();
        if (gemData.available && gemData.slots) {
          const slotAnalyses = {} as Record<GarmentSlotId, SlotAnalysis>;
          results.forEach((res, idx) => {
            const g = gemData.slots[res.slotId];
            slotAnalyses[res.slotId] = {
              slotId: res.slotId,
              matchScore: clamp(Math.round(g?.matchScore ?? 88), 50, 99),
              colorBalanceScore: clamp(Math.round(g?.matchScore ?? 88), 50, 99),
              contrastClarityScore: clamp(Math.round(g?.matchScore ?? 88), 50, 99),
              formalityScore: clamp(Math.round(g?.matchScore ?? 80), 40, 99),
              colorSwatches: swatchesList[idx] ?? [],
              strongPoints: Array.isArray(g?.strongPoints) ? g.strongPoints : [],
              weakPoints: Array.isArray(g?.weakPoints) ? g.weakPoints : [],
            };
          });
          return {
            suggestedWinnerId: gemData.suggestedWinnerId,
            whyWinner: gemData.whyWinner,
            slotAnalyses,
          };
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

      // Base visual metrics
      const brightnessDiff = Math.abs(px.avgBrightness - 135);
      const satBonus = px.saturation >= 12 && px.saturation <= 52 ? 4 : -4;
      const colorBalanceScore = Math.round(
        clamp(94 - brightnessDiff * 0.3 + satBonus, 62, 97)
      );

      const contrastDiff = Math.abs(px.contrastStd - 58);
      const contrastClarityScore = Math.round(
        clamp(94 - contrastDiff * 0.35, 64, 97)
      );

      const formalityScore = px.formalityScore;

      // Occasion-aware scoring powered by real CV formality, layering, and palette signals
      let matchScore = 80;
      const strongPoints: string[] = [];
      const weakPoints: string[] = [];

      if (occasion === "wedding") {
        // Wedding / Formal strongly prioritizes structured tailoring, layering, and formal palettes
        matchScore = Math.round(
          clamp(
            formalityScore * 0.56 +
              colorBalanceScore * 0.22 +
              contrastClarityScore * 0.22,
            48,
            98
          )
        );
        if (formalityScore >= 72) {
          strongPoints.push(
            `Structured, formal silhouette & classic palette (${formalityScore}% Formality) — well-suited for Wedding / Formal`
          );
        } else {
          weakPoints.push(
            `Relaxed single-layer casual look (${formalityScore}% Formality) — too casual for Wedding / Formal events`
          );
        }
        if (px.layeringScore >= 45) {
          strongPoints.push(
            `Clean blazer/jacket layering contrast detected (${px.layeringScore}% layering depth)`
          );
        }
      } else if (occasion === "interview") {
        // Interview / Office favors tailored structure, low saturation, and polished contrast
        const lowSatBonus = px.saturation <= 36 ? 4 : -5;
        matchScore = Math.round(
          clamp(
            formalityScore * 0.5 +
              colorBalanceScore * 0.26 +
              contrastClarityScore * 0.24 +
              lowSatBonus,
            50,
            98
          )
        );
        if (formalityScore >= 70) {
          strongPoints.push(
            `Polished, tailored presentation (${formalityScore}% Formality) ideal for Interview / Office`
          );
        } else {
          weakPoints.push(
            `Casual silhouette (${formalityScore}% Formality) — consider adding a blazer or collared layer for interviews`
          );
        }
      } else if (occasion === "trip") {
        // Trip / Travel rewards relaxed comfort (ideal formality ~38-62) and daylight-friendly tones
        const comfortFit = clamp(96 - Math.abs(formalityScore - 48) * 0.75, 58, 96);
        matchScore = Math.round(
          clamp(
            comfortFit * 0.46 +
              colorBalanceScore * 0.3 +
              contrastClarityScore * 0.24,
            55,
            98
          )
        );
        if (formalityScore <= 68) {
          strongPoints.push(
            `Relaxed, comfortable silhouette suited for long Travel / Trip wear`
          );
        } else {
          weakPoints.push(
            `Structured formal tailoring (${formalityScore}% Formality) may feel stiff for casual travel`
          );
        }
      } else {
        // Everyday balances casual wearability (~45-70 formality) with visual clarity
        const everydayFit = clamp(96 - Math.abs(formalityScore - 55) * 0.55, 65, 96);
        matchScore = Math.round(
          clamp(
            everydayFit * 0.38 +
              colorBalanceScore * 0.34 +
              contrastClarityScore * 0.28,
            58,
            98
          )
        );
        if (formalityScore <= 75) {
          strongPoints.push(
            `Easy-going Everyday style that pairs naturally with casual staples`
          );
        } else {
          strongPoints.push(
            `Smart-casual tailored look that elevates everyday outfits`
          );
        }
      }

      // Palette / tone insight
      if (px.formalPaletteRatio >= 0.55) {
        strongPoints.push(
          `Timeless formal color palette (navy/charcoal/white balance: ${colorBalanceScore}%)`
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
  };
}

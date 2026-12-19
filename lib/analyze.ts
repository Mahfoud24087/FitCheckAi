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
  measured: boolean;
}

/**
 * Measures real pixel brightness, saturation, warmth, and contrast from an image URL
 * using our same-origin /api/image-proxy so CORS never blocks pixel reading.
 */
async function measureImagePixels(url: string): Promise<PixelMetrics> {
  if (typeof window === "undefined") {
    return {
      avgBrightness: 135,
      contrastStd: 52,
      saturation: 42,
      warmthBias: 0,
      measured: false,
    };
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
          resolve({
            avgBrightness: 135,
            contrastStd: 52,
            saturation: 42,
            warmthBias: 0,
            measured: false,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        // Focus on center-lower torso region where the garment sits (y: 25%..95%, x: 15%..85%)
        const x0 = Math.floor(size * 0.15);
        const y0 = Math.floor(size * 0.25);
        const w = Math.floor(size * 0.7);
        const h = Math.floor(size * 0.7);
        const { data } = ctx.getImageData(x0, y0, w, h);

        let sumLum = 0;
        let sumSat = 0;
        let sumWarmth = 0;
        const lums: number[] = [];

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          lums.push(lum);
          sumLum += lum;
          sumWarmth += r - b;

          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : ((max - min) / max) * 100;
          sumSat += sat;
        }

        const n = lums.length;
        const avgBrightness = sumLum / n;
        const saturation = sumSat / n;
        const warmthBias = sumWarmth / n;
        let variance = 0;
        for (const l of lums) {
          variance += (l - avgBrightness) ** 2;
        }
        const contrastStd = Math.sqrt(variance / n);

        resolve({
          avgBrightness,
          contrastStd,
          saturation,
          warmthBias,
          measured: true,
        });
      } catch {
        resolve({
          avgBrightness: 135,
          contrastStd: 52,
          saturation: 42,
          warmthBias: 0,
          measured: false,
        });
      }
    };
    img.onerror = () => {
      resolve({
        avgBrightness: 135,
        contrastStd: 52,
        saturation: 42,
        warmthBias: 0,
        measured: false,
      });
    };
    img.src = proxiedUrl;
  });
}

export async function analyzeTryOnResults(
  results: TryOnSlotResult[],
  occasion: OccasionType = "everyday"
): Promise<ComparisonAnalysis> {
  // Always extract real dominant color swatches from the images
  const swatchesList = await Promise.all(
    results.map((r) => extractDominantColors(r.resultUrl))
  );

  // If GEMINI_API_KEY is configured on the server, use real Gemini Vision Stylist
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
              matchScore: Math.min(99, Math.max(50, Math.round(g?.matchScore ?? 88))),
              colorBalanceScore: Math.min(99, Math.max(50, Math.round(g?.matchScore ?? 88))),
              contrastClarityScore: Math.min(99, Math.max(50, Math.round(g?.matchScore ?? 88))),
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
      // Fall back to local pixel + color-swatch analysis
    }
  }

  const entries = await Promise.all(
    results.map(async (res, idx) => {
      const px = await measureImagePixels(res.resultUrl);
      const colorSwatches = swatchesList[idx] ?? [];

      // Score brightness & tone balance (ideal ~115-160 out of 255)
      const brightnessDiff = Math.abs(px.avgBrightness - 138);
      const satBonus = px.saturation >= 14 && px.saturation <= 55 ? 4 : -4;
      const colorBalanceScore = Math.round(
        Math.max(62, Math.min(97, 94 - brightnessDiff * 0.32 + satBonus))
      );

      // Score contrast & silhouette clarity (ideal std ~46-68)
      const contrastDiff = Math.abs(px.contrastStd - 56);
      const contrastClarityScore = Math.round(
        Math.max(64, Math.min(97, 94 - contrastDiff * 0.38))
      );

      // Occasion-specific adjustment based on real color saturation, brightness, and contrast
      let occasionBonus = 0;
      let occasionStrong = "";
      let occasionWeak = "";

      if (occasion === "interview") {
        if (px.saturation <= 38 && px.contrastStd >= 42) {
          occasionBonus = 3;
          occasionStrong = "Restrained, professional palette suited for Interview / Office";
        } else {
          occasionBonus = -5;
          occasionWeak = "High color saturation may feel too casual for a formal interview";
        }
      } else if (occasion === "wedding") {
        if (px.contrastStd >= 48) {
          occasionBonus = 3;
          occasionStrong = "Refined contrast & visual presence suited for Wedding / Formal events";
        } else {
          occasionBonus = -4;
          occasionWeak = "Soft contrast may look understated for formal evening photography";
        }
      } else if (occasion === "trip") {
        if (px.avgBrightness >= 110 && px.avgBrightness <= 185) {
          occasionBonus = 3;
          occasionStrong = "Versatile daylight-friendly tone ideal for Travel / Trip wear";
        } else {
          occasionBonus = -3;
          occasionWeak = "Very dark or bright fabric may show dust/creases more during travel";
        }
      } else {
        if (px.saturation >= 15 && px.saturation <= 55) {
          occasionBonus = 2;
          occasionStrong = "Easy-going Everyday palette that pairs with casual staples";
        }
      }

      const matchScore = Math.round(
        Math.max(60, Math.min(98, colorBalanceScore * 0.52 + contrastClarityScore * 0.48 + occasionBonus))
      );

      const strongPoints: string[] = [];
      const weakPoints: string[] = [];

      if (occasionStrong) strongPoints.push(occasionStrong);
      if (occasionWeak) weakPoints.push(occasionWeak);

      // Specific color/warmth observation
      if (px.warmthBias > 10) {
        strongPoints.push(
          `Warm-toned garment palette complements skin tone naturally (Tone Balance ${colorBalanceScore}%)`
        );
      } else if (px.warmthBias < -6) {
        strongPoints.push(
          `Clean cool-toned contrast gives a sharp, structured look (${colorBalanceScore}%)`
        );
      } else {
        strongPoints.push(
          `Balanced neutral palette pairs easily across occasions (${colorBalanceScore}%)`
        );
      }

      // Specific contrast/silhouette observation
      if (contrastClarityScore >= 84) {
        strongPoints.push(
          `Strong garment definition and edge separation (${contrastClarityScore}% clarity)`
        );
      } else {
        weakPoints.push(
          `Lower tonal separation (${contrastClarityScore}% clarity) — high contrast can wash out details`
        );
      }

      // Specific brightness / saturation observation
      if (px.avgBrightness > 175) {
        weakPoints.push(
          `Bright/light garment fabric (${Math.round(px.avgBrightness)}/255) can crease or show wrinkles more visibly`
        );
      } else if (px.avgBrightness < 95) {
        weakPoints.push(
          `Dark fabric (${Math.round(px.avgBrightness)}/255) absorbs light — pair with a lighter layer for contrast`
        );
      } else if (px.saturation < 14) {
        weakPoints.push(
          `Very low color saturation (${Math.round(px.saturation)}%) — add a textured accessory for depth`
        );
      }

      if (res.processingMs > 0 && res.processingMs < 115000) {
        strongPoints.push(
          `Rendered cleanly in ${(res.processingMs / 1000).toFixed(1)}s via Clothsy AI`
        );
      }

      if (weakPoints.length === 0) {
        weakPoints.push(
          "No major visual drawbacks detected; keep footwear neutral to let the outfit stand out"
        );
      }

      const analysis: SlotAnalysis = {
        slotId: res.slotId,
        matchScore,
        colorBalanceScore,
        contrastClarityScore,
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
      ? `For ${occLabel}, Outfit ${bestId} (${bestResult?.sourceLabel ?? ""}) ranks #1 with ${bestAnalysis.matchScore}% match — best balance of color harmony (${bestAnalysis.colorBalanceScore}%) and garment clarity (${bestAnalysis.contrastClarityScore}%).`
      : `For ${occLabel}, Outfit ${bestId} (${bestResult?.sourceLabel ?? ""}) scored ${bestAnalysis.matchScore}% overall visual match.`;

  return {
    suggestedWinnerId: bestId,
    whyWinner,
    slotAnalyses,
  };
}

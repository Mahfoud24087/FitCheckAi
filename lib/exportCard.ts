import type { GarmentSlotId, TryOnSlotResult } from "./types";
import type { ComparisonAnalysis } from "./analyze";

function loadProxiedImage(url: string): Promise<HTMLImageElement | null> {
  const src = url.startsWith("https://")
    ? `/api/image-proxy?url=${encodeURIComponent(url)}`
    : url;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Generates and downloads a shareable PNG Comparison Card with all tested
 * outfits (A–D), their Match %, sources, and the AI Suggested / User Pick winner.
 */
export async function exportComparisonCard(
  results: TryOnSlotResult[],
  analysis: ComparisonAnalysis | null,
  winnerSlotId?: GarmentSlotId
): Promise<void> {
  if (typeof window === "undefined" || results.length === 0) return;

  const count = results.length;
  const cardW = 280;
  const gap = 20;
  const pad = 32;
  const width = Math.max(620, pad * 2 + count * cardW + (count - 1) * gap);
  const height = 560;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Background
  ctx.fillStyle = "#FAFAFA";
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.fillStyle = "#6D28D9";
  ctx.fillRect(0, 0, width, 68);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.fillText("FitCheck AI — Outfit Comparison", pad, 42);
  ctx.font = "13px system-ui, sans-serif";
  ctx.fillStyle = "#EDE9FE";
  ctx.fillText("Powered by Clothsy AI", width - pad - 145, 41);

  const images = await Promise.all(results.map((r) => loadProxiedImage(r.resultUrl)));

  results.forEach((res, idx) => {
    const x = pad + idx * (cardW + gap);
    const y = 92;
    const imgH = 340;

    // Card box
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle =
      winnerSlotId === res.slotId
        ? "#059669"
        : analysis?.suggestedWinnerId === res.slotId
        ? "#6D28D9"
        : "#E5E7EB";
    ctx.lineWidth = winnerSlotId === res.slotId || analysis?.suggestedWinnerId === res.slotId ? 3 : 1;
    ctx.fillRect(x, y, cardW, 398);
    ctx.strokeRect(x, y, cardW, 398);

    const img = images[idx];
    if (img) {
      // Cover-crop into cardW x imgH
      const scale = Math.max(cardW / img.width, imgH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = x + (cardW - dw) / 2;
      const dy = y;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, cardW, imgH);
      ctx.clip();
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    }

    // Slot + Score pill
    const score = analysis?.slotAnalyses[res.slotId]?.matchScore;
    ctx.fillStyle = "rgba(17, 24, 39, 0.85)";
    ctx.fillRect(x + 10, y + 10, score ? 88 : 34, 26);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.fillText(score ? `${res.slotId} • ${score}%` : res.slotId, x + 18, y + 27);

    // Winner / AI Suggested pill
    if (winnerSlotId === res.slotId) {
      ctx.fillStyle = "#059669";
      ctx.fillRect(x + cardW - 96, y + 10, 86, 26);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("Your Pick", x + cardW - 82, y + 27);
    } else if (analysis?.suggestedWinnerId === res.slotId) {
      ctx.fillStyle = "#6D28D9";
      ctx.fillRect(x + cardW - 108, y + 10, 98, 26);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("AI Suggested", x + cardW - 98, y + 27);
    }

    // Footer text in card
    ctx.fillStyle = "#111827";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.fillText(`Source: ${res.sourceLabel}`.slice(0, 32), x + 12, y + imgH + 24);
    ctx.fillStyle = "#6B7280";
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillText(`Rendered in ${(res.processingMs / 1000).toFixed(1)}s`, x + 12, y + imgH + 44);
  });

  // Bottom verdict banner
  if (analysis) {
    ctx.fillStyle = "#F5F3FF";
    ctx.fillRect(pad, 506, width - pad * 2, 38);
    ctx.fillStyle = "#6D28D9";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.fillText(
      `AI Verdict: ${analysis.whyWinner}`.slice(0, 105),
      pad + 14,
      529
    );
  }

  const link = document.createElement("a");
  link.download = `fitcheck-comparison-${Date.now()}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

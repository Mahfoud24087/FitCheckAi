function hexDist(hex1: string, hex2: string): number {
  const n1 = Number.parseInt(hex1.replace("#", ""), 16);
  const n2 = Number.parseInt(hex2.replace("#", ""), 16);
  return Math.sqrt(
    (((n1 >> 16) & 255) - ((n2 >> 16) & 255)) ** 2 +
      (((n1 >> 8) & 255) - ((n2 >> 8) & 255)) ** 2 +
      ((n1 & 255) - (n2 & 255)) ** 2
  );
}

/**
 * Extracts up to 3 distinct dominant garment colors (Hex) from an image URL,
 * skipping the corner studio background color.
 */
export async function extractDominantColors(url: string): Promise<string[]> {
  if (typeof window === "undefined" || !url) return [];

  const src = url.startsWith("https://")
    ? `/api/image-proxy?url=${encodeURIComponent(url)}`
    : url;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const size = 48;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve([]);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const full = ctx.getImageData(0, 0, size, size).data;

        // Sample top-left corner background
        const bgR = full[0];
        const bgG = full[1];
        const bgB = full[2];

        const x0 = Math.floor(size * 0.2);
        const y0 = Math.floor(size * 0.28);
        const w = Math.floor(size * 0.6);
        const h = Math.floor(size * 0.6);
        const { data } = ctx.getImageData(x0, y0, w, h);

        const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          const bgDist = Math.sqrt((r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2);
          if (bgDist < 38) continue;
          if (r > 235 && g > 235 && b > 235) continue;

          const qr = Math.round(r / 32) * 32;
          const qg = Math.round(g / 32) * 32;
          const qb = Math.round(b / 32) * 32;
          const key = `${qr},${qg},${qb}`;

          const existing = buckets.get(key);
          if (existing) {
            existing.r += r;
            existing.g += g;
            existing.b += b;
            existing.count += 1;
          } else {
            buckets.set(key, { r, g, b, count: 1 });
          }
        }

        const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
        const distinct: string[] = [];

        for (const c of sorted) {
          const ar = Math.min(255, Math.round(c.r / c.count));
          const ag = Math.min(255, Math.round(c.g / c.count));
          const ab = Math.min(255, Math.round(c.b / c.count));
          const hex =
            "#" +
            [ar, ag, ab]
              .map((v) => v.toString(16).padStart(2, "0"))
              .join("")
              .toUpperCase();

          if (distinct.every((prev) => hexDist(prev, hex) > 45)) {
            distinct.push(hex);
          }
          if (distinct.length >= 3) break;
        }

        resolve(distinct);
      } catch {
        resolve([]);
      }
    };
    img.onerror = () => resolve([]);
    img.src = src;
  });
}

const POPULAR_COLORWAYS = [
  "#6E1F2A", // Burgundy
  "#1F3552", // Navy
  "#2B2D30", // Charcoal
  "#354F3E", // Forest Green
  "#B58D63", // Warm Camel
];

/**
 * Returns 3 distinct colorway options that contrast clearly with the garment's current color.
 */
export function getSuggestedColorVariants(detectedHexes: string[]): string[] {
  const primary = detectedHexes[0];
  if (!primary) return POPULAR_COLORWAYS.slice(0, 3);
  return POPULAR_COLORWAYS.filter((hex) => hexDist(hex, primary) > 55).slice(0, 3);
}


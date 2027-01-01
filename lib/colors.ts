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

        // Sample multi-point vertical border strips so room walls, doors, and studio backdrops are excluded
        const bgSamples: Array<[number, number, number]> = [];
        const borderXs = [2, 4, size - 5, size - 3];
        for (let y = Math.floor(size * 0.18); y < Math.floor(size * 0.92); y += 3) {
          for (const bx of borderXs) {
            const bi = (y * size + bx) * 4;
            bgSamples.push([full[bi], full[bi + 1], full[bi + 2]]);
          }
        }
        const isBackground = (r: number, g: number, b: number): boolean => {
          for (let j = 0; j < bgSamples.length; j++) {
            const s = bgSamples[j];
            const d = Math.sqrt((r - s[0]) ** 2 + (g - s[1]) ** 2 + (b - s[2]) ** 2);
            if (d < 28) return true;
          }
          return false;
        };

        const x0 = Math.floor(size * 0.18);
        const y0 = Math.floor(size * 0.32);
        const w = Math.floor(size * 0.64);
        const h = Math.floor(size * 0.64);
        const { data } = ctx.getImageData(x0, y0, w, h);

        const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          if (isBackground(r, g, b)) continue;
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


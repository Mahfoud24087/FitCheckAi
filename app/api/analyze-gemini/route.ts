import { NextResponse } from "next/server";
import type { GarmentSlotId, OccasionType, TryOnSlotResult } from "@/lib/types";

interface GeminiRequestBody {
  results: TryOnSlotResult[];
  occasion?: OccasionType;
}

const OCCASION_GUIDANCE: Record<OccasionType, string> = {
  everyday:
    'Everyday casual wear — reward comfortable, stylish casual/smart-casual outfits (78-96). Penalize stiff formal tuxedos/suits with ties as overdressed (35-65) and pure gym/compression wear as too sporty unless styled casually.',
  interview:
    'Interview / Office — strongly reward tailored suits, blazers, dress shirts, and crisp polished silhouettes (80-96). Heavily penalize gym/athletic wear, hoodies, graphic tees, or unbuttoned casual shirts (15-48).',
  wedding:
    'Wedding / Formal — strongly reward tuxedos, tailored 2- or 3-piece suits, ties/bow ties, blazers, and formal dresses (82-97). Heavily penalize casual t-shirts, unbuttoned beach linen, hoodies, and athletic/gym wear (15-45).',
  trip:
    'Trip / Travel — reward breathable, relaxed, comfortable, versatile clothing suitable for walking and transit (80-96). Penalize stiff full suits, tuxedos, and restrictive formal wear (20-50).',
};

const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

async function toInlineImagePart(url: string): Promise<{ mimeType: string; data: string }> {
  if (url.startsWith("data:")) {
    const parsed = parseDataUrl(url);
    if (!parsed) throw new Error("Invalid data URL");
    return parsed;
  }
  const imgRes = await fetch(url);
  if (!imgRes.ok) throw new Error("Failed to fetch result image");
  const buf = Buffer.from(await imgRes.arrayBuffer());
  const mimeType = imgRes.headers.get("content-type")?.split(";")[0] || "image/jpeg";
  return { mimeType, data: buf.toString("base64") };
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ available: false });
  }

  try {
    const { results, occasion = "everyday" } = (await request.json()) as GeminiRequestBody;
    if (!results || results.length === 0) {
      return NextResponse.json({ available: false });
    }

    const imageParts = await Promise.all(
      results.map(async (res) => ({
        slotId: res.slotId,
        sourceLabel: res.sourceLabel,
        inlineData: await toInlineImagePart(res.resultUrl),
      }))
    );

    const slotList = imageParts
      .map((p, idx) => `Image ${idx + 1} = Outfit ${p.slotId} (from ${p.sourceLabel})`)
      .join("\n");

    const prompt = `You are a senior fashion stylist evaluating virtual try-on photos of the same person for the occasion: "${occasion}".
Occasion scoring rule: ${OCCASION_GUIDANCE[occasion]}

${slotList}

Critical rules:
- COMPLETELY IGNORE background scenery (walls, doors, mountains, trees, sky, room lighting). Judge ONLY the clothing, tailoring, formality, fit, garment rendering quality, and color harmony with the person.
- Name the exact garment types you see (e.g., "navy tailored suit with tie", "burgundy 3-piece tuxedo with bow tie", "black athletic compression shirt", "unbuttoned white linen shirt").
- Be realistic and honest with scores across the FULL range (15 to 97). Do NOT inflate inappropriate outfits.
- Keep points concise, crisp, and actionable.

Return ONLY valid JSON with this exact shape:
{
  "suggestedWinnerId": "A",
  "whyWinner": "1-2 clear sentences explaining which outfit wins for this occasion and why (naming the garments directly).",
  "slots": {
    "A": {
      "matchScore": 88,
      "formalityScore": 90,
      "colorBalanceScore": 89,
      "clarityScore": 91,
      "strongPoints": ["specific point 1", "specific point 2"],
      "weakPoints": ["specific point 1"]
    }
  }
}
Include every slot ID (${results.map((r) => r.slotId).join(", ")}) in "slots".`;

    for (const model of GEMINI_MODELS) {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(25_000),
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  ...imageParts.map((p) => ({ inlineData: p.inlineData })),
                  { text: prompt },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.25,
            },
          }),
        }
      );

      if (!geminiRes.ok) {
        continue;
      }

      const geminiJson = await geminiRes.json();
      const rawText =
        geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      if (!rawText) continue;

      const parsed = JSON.parse(extractJsonText(rawText)) as {
        suggestedWinnerId: GarmentSlotId;
        whyWinner: string;
        slots: Record<
          string,
          {
            matchScore: number;
            formalityScore?: number;
            colorBalanceScore?: number;
            clarityScore?: number;
            strongPoints: string[];
            weakPoints: string[];
          }
        >;
      };

      if (!parsed.slots || !parsed.suggestedWinnerId) continue;

      return NextResponse.json({
        available: true,
        model,
        suggestedWinnerId: parsed.suggestedWinnerId,
        whyWinner: parsed.whyWinner,
        slots: parsed.slots,
      });
    }

    return NextResponse.json({ available: false });
  } catch {
    return NextResponse.json({ available: false });
  }
}

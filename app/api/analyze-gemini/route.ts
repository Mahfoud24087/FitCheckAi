import { NextResponse } from "next/server";
import type { GarmentSlotId, OccasionType, TryOnSlotResult } from "@/lib/types";

interface GeminiRequestBody {
  results: TryOnSlotResult[];
  occasion?: OccasionType;
}

interface SlotScorePayload {
  matchScore: number;
  formalityScore?: number;
  colorBalanceScore?: number;
  clarityScore?: number;
  strongPoints: string[];
  weakPoints: string[];
}

interface OccasionEvaluation {
  suggestedWinnerId: GarmentSlotId;
  whyWinner: string;
  slots: Record<string, SlotScorePayload>;
}

const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const ALL_OCCASIONS: OccasionType[] = ["everyday", "interview", "wedding", "trip"];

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
    const slotIds = results.map((r) => r.slotId).join(", ");

    const prompt = `You are a senior fashion stylist evaluating virtual try-on photos of the same person.
${slotList}

Critical rules:
- COMPLETELY IGNORE background scenery (walls, doors, mountains, trees, sky). Judge ONLY clothing, tailoring, formality, fit, rendering quality, and color harmony with the person.
- Name exact garment types you see (e.g., "navy tailored suit with tie", "burgundy 3-piece tuxedo with bow tie", "black athletic compression shirt", "unbuttoned white linen shirt").
- Be honest and realistic with scores across 15 to 97. Do NOT inflate inappropriate outfits.
- Keep points crisp, concise, and garment-specific (max 2 strongPoints, 1-2 weakPoints per slot).

Evaluate ALL 4 occasions in ONE single JSON response:
- everyday: casual/smart-casual/comfortable wear wins (78-96); stiff full suits with ties are overdressed (35-65).
- interview: tailored suits, blazers, and dress shirts win (80-96); athletic/gym/casual wear heavily penalized (15-48).
- wedding: tuxedos, tailored suits, ties/bow ties, and formal dresses win (82-97); athletic/casual tees heavily penalized (15-45).
- trip: breathable, relaxed, flexible wear wins (80-96); stiff full suits/tuxedos heavily penalized (20-50).

Return ONLY valid JSON with this exact shape:
{
  "occasions": {
    "everyday": {
      "suggestedWinnerId": "A",
      "whyWinner": "1 crisp sentence naming the garments.",
      "slots": {
        "A": { "matchScore": 85, "formalityScore": 25, "colorBalanceScore": 86, "clarityScore": 88, "strongPoints": ["..."], "weakPoints": ["..."] }
      }
    },
    "interview": { ... },
    "wedding": { ... },
    "trip": { ... }
  }
}
Include every slot ID (${slotIds}) inside every occasion's "slots" object.`;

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
              temperature: 0.2,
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
        occasions?: Partial<Record<OccasionType, OccasionEvaluation>>;
      };

      const occs = parsed.occasions;
      if (!occs || !ALL_OCCASIONS.some((o) => occs[o]?.slots)) {
        continue;
      }

      const fallbackOcc = occs[occasion] ?? ALL_OCCASIONS.map((o) => occs[o]).find(Boolean);
      return NextResponse.json({
        available: true,
        model,
        occasions: occs,
        suggestedWinnerId: fallbackOcc?.suggestedWinnerId,
        whyWinner: fallbackOcc?.whyWinner,
        slots: fallbackOcc?.slots,
      });
    }

    return NextResponse.json({ available: false });
  } catch {
    return NextResponse.json({ available: false });
  }
}

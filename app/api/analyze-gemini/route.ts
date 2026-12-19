import { NextResponse } from "next/server";
import type { GarmentSlotId, OccasionType, TryOnSlotResult } from "@/lib/types";

interface GeminiRequestBody {
  results: TryOnSlotResult[];
  occasion?: OccasionType;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ available: false });
  }

  try {
    const { results, occasion = "everyday" } = (await request.json()) as GeminiRequestBody;
    if (!results || results.length === 0) {
      return NextResponse.json({ available: false });
    }

    const imageParts = await Promise.all(
      results.map(async (res) => {
        const imgRes = await fetch(res.resultUrl);
        if (!imgRes.ok) throw new Error(`Failed to fetch ${res.slotId}`);
        const buf = Buffer.from(await imgRes.arrayBuffer());
        const mimeType = imgRes.headers.get("content-type") || "image/jpeg";
        return {
          slotId: res.slotId,
          sourceLabel: res.sourceLabel,
          inlineData: {
            mimeType,
            data: buf.toString("base64"),
          },
        };
      })
    );

    const slotList = imageParts
      .map((p, idx) => `Image ${idx + 1} = Outfit ${p.slotId} (from ${p.sourceLabel})`)
      .join("\n");

    const prompt = `You are a professional fashion stylist. Compare these virtual try-on images of the same person for the occasion: "${occasion}".
${slotList}

Return ONLY valid JSON with this exact shape:
{
  "suggestedWinnerId": "A",
  "whyWinner": "2-sentence explanation of why that outfit looks best on this person.",
  "slots": {
    "A": {
      "matchScore": 91,
      "strongPoints": ["point 1", "point 2"],
      "weakPoints": ["point 1"]
    }
  }
}
Include every slot ID (${results.map((r) => r.slotId).join(", ")}) in "slots". Be specific about fit, color harmony with skin tone, proportions, and styling.`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
            temperature: 0.4,
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      return NextResponse.json({ available: false });
    }

    const geminiJson = await geminiRes.json();
    const rawText =
      geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const parsed = JSON.parse(rawText) as {
      suggestedWinnerId: GarmentSlotId;
      whyWinner: string;
      slots: Record<
        string,
        { matchScore: number; strongPoints: string[]; weakPoints: string[] }
      >;
    };

    return NextResponse.json({
      available: true,
      suggestedWinnerId: parsed.suggestedWinnerId,
      whyWinner: parsed.whyWinner,
      slots: parsed.slots,
    });
  } catch {
    return NextResponse.json({ available: false });
  }
}

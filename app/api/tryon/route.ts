import { NextResponse } from "next/server";
import { ClothsyError, type ImageSource } from "clothsy-ai";
import {
  extractOverrideKey,
  getClothsyClient,
  resolveClothsyImage,
  type RawImageRef,
} from "@/lib/clothsy";
import type {
  GarmentSlotId,
  GarmentSourceType,
  TryOnMode,
  TryOnSlotResult,
} from "@/lib/types";

export const maxDuration = 120;

interface SlotPayload {
  slotId: GarmentSlotId;
  sourceType: GarmentSourceType;
  sourceLabel: string;
  imageId?: string;
  externalUrl?: string;
  originalUrl?: string;
}

interface TryOnRequestBody {
  person: RawImageRef;
  slots: SlotPayload[];
  consent: boolean;
  mode?: TryOnMode;
}

async function runTryOnWithRetry(
  clothsy: ReturnType<typeof getClothsyClient>,
  params: { person: ImageSource; garment: ImageSource; title: string }
) {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await clothsy.tryons.run({
        person: params.person,
        garment: params.garment,
        title: params.title,
        consent: true,
      });
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      if (attempt === 0 && msg.includes("could not be started")) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TryOnRequestBody;

    if (body.consent !== true) {
      return NextResponse.json(
        { error: "Explicit consent is required (person must be 12+ and agree, with parent/guardian permission if under 18)." },
        { status: 400 }
      );
    }

    if (!body.slots || body.slots.length === 0 || body.slots.length > 2) {
      return NextResponse.json(
        { error: "Please provide 1 or 2 clothes (A & B) to test." },
        { status: 400 }
      );
    }

    const overrideKey = extractOverrideKey(request);
    const clothsy = getClothsyClient(overrideKey);
    const personSource = await resolveClothsyImage(body.person, overrideKey);
    const mode: TryOnMode = body.mode === "layer" ? "layer" : "compare";

    const results: TryOnSlotResult[] = [];
    const warnings: string[] = [];

    if (mode === "layer") {
      let currentPerson: ImageSource = personSource;
      const appliedIds: string[] = [];

      for (const slot of body.slots) {
        const startedAt = Date.now();
        const garmentSource = await resolveClothsyImage(
          {
            imageId: slot.imageId,
            url: slot.externalUrl,
          },
          overrideKey
        );

        appliedIds.push(slot.slotId);
        const layerLabel =
          appliedIds.length === 1
            ? `Layer 1 (${slot.slotId})`
            : `Layer ${appliedIds.length} (${appliedIds.join(" + ")})`;

        try {
          const completed = await clothsy.tryons.run({
            person: currentPerson,
            garment: garmentSource,
            title: `${layerLabel} (${slot.sourceLabel})`.slice(0, 120),
            consent: true,
          });

          results.push({
            slotId: slot.slotId,
            resultUrl: completed.resultUrl,
            sourceType: slot.sourceType,
            sourceLabel: slot.sourceLabel,
            originalUrl: slot.originalUrl,
            processingMs: Date.now() - startedAt,
            layerLabel,
          });

          currentPerson = { url: completed.resultUrl };
        } catch (slotErr) {
          const msg =
            slotErr instanceof Error ? slotErr.message : "Try-on failed";
          warnings.push(`Slot ${slot.slotId} (${slot.sourceLabel}): ${msg}`);
          break;
        }
      }
    } else {
      const settled = await Promise.allSettled(
        body.slots.map(async (slot) => {
          const startedAt = Date.now();
          const garmentSource = await resolveClothsyImage(
            {
              imageId: slot.imageId,
              url: slot.externalUrl,
            },
            overrideKey
          );

          const completed = await runTryOnWithRetry(clothsy, {
            person: personSource,
            garment: garmentSource,
            title: `Outfit ${slot.slotId} (${slot.sourceLabel})`.slice(0, 120),
          });

          return {
            slotId: slot.slotId,
            resultUrl: completed.resultUrl,
            sourceType: slot.sourceType,
            sourceLabel: slot.sourceLabel,
            originalUrl: slot.originalUrl,
            processingMs: Date.now() - startedAt,
          } satisfies TryOnSlotResult;
        })
      );

      settled.forEach((outcome, idx) => {
        const slot = body.slots[idx];
        if (outcome.status === "fulfilled") {
          results.push(outcome.value);
        } else {
          const msg =
            outcome.reason instanceof Error
              ? outcome.reason.message
              : "Try-on failed";
          warnings.push(`Slot ${slot.slotId} (${slot.sourceLabel}): ${msg}`);
        }
      });
    }

    if (results.length === 0 && warnings.length > 0) {
      return NextResponse.json({ error: warnings.join(" | ") }, { status: 400 });
    }

    let remainingCredits: number | null = null;
    try {
      remainingCredits = await clothsy.account.credits();
    } catch {
      // Non-fatal
    }

    return NextResponse.json({
      results,
      warnings,
      creditsUsed: results.length,
      remainingCredits,
      mode,
    });
  } catch (error) {
    if (error instanceof ClothsyError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status ?? 400 }
      );
    }
    const message = error instanceof Error ? error.message : "Virtual try-on failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

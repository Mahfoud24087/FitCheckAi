import { NextResponse } from "next/server";
import { ClothsyError, type ImageSource } from "clothsy-ai";
import {
  extractOverrideKey,
  getClothsyClient,
  resolveClothsyImage,
  type RawImageRef,
} from "@/lib/clothsy";
import type {
  AngleTryOnResult,
  GarmentSlotId,
  GarmentSourceType,
  PersonAngle,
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

interface PersonAnglePayload extends RawImageRef {
  angle: PersonAngle;
  label: string;
}

interface TryOnRequestBody {
  person: RawImageRef;
  personAngles?: PersonAnglePayload[];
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
        { error: "Explicit 18+ consent is required to run virtual try-on." },
        { status: 400 }
      );
    }

    if (!body.slots || body.slots.length === 0 || body.slots.length > 4) {
      return NextResponse.json(
        { error: "Please provide between 1 and 4 clothes (A–D) to test." },
        { status: 400 }
      );
    }

    const overrideKey = extractOverrideKey(request);
    const clothsy = getClothsyClient(overrideKey);
    const personSource = await resolveClothsyImage(body.person, overrideKey);
    const mode: TryOnMode = body.mode === "layer" ? "layer" : "compare";

    const results: TryOnSlotResult[] = [];
    const warnings: string[] = [];
    let totalCreditsUsed = 0;

    if (Array.isArray(body.personAngles) && body.personAngles.length >= 2) {
      const resolvedAngles = await Promise.all(
        body.personAngles.map(async (pa) => ({
          angle: pa.angle,
          label: pa.label,
          source: await resolveClothsyImage(
            { imageId: pa.imageId, url: pa.url },
            overrideKey
          ),
        }))
      );

      const slotTasks = await Promise.all(
        body.slots.map(async (slot) => {
          const garmentSource = await resolveClothsyImage(
            {
              imageId: slot.imageId,
              url: slot.externalUrl,
            },
            overrideKey
          );

          // Run up to 2 angles concurrently to respect Clothsy AI concurrency limits
          const angleOutcomes: PromiseSettledResult<AngleTryOnResult>[] = [];
          for (let i = 0; i < resolvedAngles.length; i += 2) {
            const batch = resolvedAngles.slice(i, i + 2);
            const batchResults = await Promise.allSettled(
              batch.map(async (ang) => {
                const startedAt = Date.now();
                const completed = await runTryOnWithRetry(clothsy, {
                  person: ang.source,
                  garment: garmentSource,
                  title: `Outfit ${slot.slotId} • ${ang.label} (${slot.sourceLabel})`.slice(0, 120),
                });
                return {
                  angle: ang.angle,
                  label: ang.label,
                  resultUrl: completed.resultUrl,
                  processingMs: Date.now() - startedAt,
                } satisfies AngleTryOnResult;
              })
            );
            angleOutcomes.push(...batchResults);
          }

          const succeededAngles: AngleTryOnResult[] = [];
          const slotWarnings: string[] = [];
          angleOutcomes.forEach((outcome, idx) => {
            const ang = resolvedAngles[idx];
            if (outcome.status === "fulfilled") {
              succeededAngles.push(outcome.value);
            } else {
              const msg =
                outcome.reason instanceof Error
                  ? outcome.reason.message
                  : "Try-on failed";
              slotWarnings.push(`Slot ${slot.slotId} (${ang.label}): ${msg}`);
            }
          });

          if (succeededAngles.length === 0) {
            return { result: null, credits: 0, slotWarnings };
          }

          const avgMs = Math.round(
            succeededAngles.reduce((acc, a) => acc + a.processingMs, 0) /
              succeededAngles.length
          );
          const result: TryOnSlotResult = {
            slotId: slot.slotId,
            resultUrl: succeededAngles[0].resultUrl,
            sourceType: slot.sourceType,
            sourceLabel: slot.sourceLabel,
            originalUrl: slot.originalUrl,
            processingMs: avgMs,
            angleResults: succeededAngles,
          };
          return { result, credits: succeededAngles.length, slotWarnings };
        })
      );

      for (const task of slotTasks) {
        warnings.push(...task.slotWarnings);
        if (task.result) {
          results.push(task.result);
          totalCreditsUsed += task.credits;
        }
      }
    } else if (mode === "layer") {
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

    if (totalCreditsUsed === 0) {
      totalCreditsUsed = results.length;
    }

    return NextResponse.json({
      results,
      warnings,
      creditsUsed: totalCreditsUsed,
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

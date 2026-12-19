import fs from "node:fs/promises";
import path from "node:path";
import { Clothsy, type ImageSource } from "clothsy-ai";

let client: Clothsy | null = null;
const sampleUploadCache = new Map<string, string>();

export function extractOverrideKey(request: Request): string | undefined {
  const header = request.headers.get("x-clothsy-api-key")?.trim();
  if (header && header.startsWith("clothsy_")) {
    return header;
  }
  return undefined;
}

export function getClothsyClient(overrideApiKey?: string): Clothsy {
  if (overrideApiKey) {
    return new Clothsy({
      apiKey: overrideApiKey,
      timeoutMs: 90_000,
      maxRetries: 2,
    });
  }
  if (!process.env.CLOTHSY_API_KEY) {
    throw new Error("CLOTHSY_API_KEY is not configured in .env.local");
  }
  if (!client) {
    client = new Clothsy({
      apiKey: process.env.CLOTHSY_API_KEY,
      timeoutMs: 90_000,
      maxRetries: 2,
    });
  }
  return client;
}

export interface RawImageRef {
  imageId?: string;
  url?: string;
  localPath?: string;
}

/**
 * Resolves a browser/catalog image reference into a Clothsy ImageSource.
 */
export async function resolveClothsyImage(
  ref: RawImageRef,
  overrideApiKey?: string
): Promise<ImageSource> {
  if (ref.imageId) {
    return { imageId: ref.imageId };
  }

  if (ref.url && ref.url.startsWith("https://")) {
    return { url: ref.url };
  }

  if (ref.localPath) {
    const cacheKey = `${overrideApiKey ? "custom" : "default"}:${ref.localPath}`;
    const cached = sampleUploadCache.get(cacheKey);
    if (cached && !overrideApiKey) {
      return { imageId: cached };
    }

    const publicDir = path.resolve(process.cwd(), "public");
    const cleanRel = ref.localPath.replace(/^\/+/, "");
    const absPath = path.resolve(publicDir, cleanRel);

    if (!absPath.startsWith(publicDir + path.sep)) {
      throw new Error("Invalid local image path");
    }

    const buffer = await fs.readFile(absPath);
    const ext = path.extname(absPath).toLowerCase();
    const contentType = ext === ".png" ? "image/png" : "image/jpeg";

    const clothsy = getClothsyClient(overrideApiKey);
    const uploaded = await clothsy.images.upload(buffer, {
      filename: path.basename(absPath),
      contentType,
    });

    if (!overrideApiKey) {
      sampleUploadCache.set(cacheKey, uploaded.id);
    }
    return { imageId: uploaded.id };
  }

  throw new Error("No valid imageId, HTTPS url, or localPath provided");
}

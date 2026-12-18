import fs from "node:fs/promises";
import path from "node:path";
import { Clothsy, type ImageSource } from "clothsy-ai";

let client: Clothsy | null = null;
const sampleUploadCache = new Map<string, string>();

export function getClothsyClient(): Clothsy {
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
 * Local sample files under /public are safely read and uploaded once per session.
 */
export async function resolveClothsyImage(
  ref: RawImageRef
): Promise<ImageSource> {
  if (ref.imageId) {
    return { imageId: ref.imageId };
  }

  if (ref.url && ref.url.startsWith("https://")) {
    return { url: ref.url };
  }

  if (ref.localPath) {
    const cached = sampleUploadCache.get(ref.localPath);
    if (cached) {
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

    const clothsy = getClothsyClient();
    const uploaded = await clothsy.images.upload(buffer, {
      filename: path.basename(absPath),
      contentType,
    });

    sampleUploadCache.set(ref.localPath, uploaded.id);
    return { imageId: uploaded.id };
  }

  throw new Error("No valid imageId, HTTPS url, or localPath provided");
}

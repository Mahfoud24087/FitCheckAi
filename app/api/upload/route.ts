import { NextResponse } from "next/server";
import { ClothsyError } from "clothsy-ai";
import { extractOverrideKey, getClothsyClient } from "@/lib/clothsy";

export async function POST(request: Request) {
  try {
    const overrideKey = extractOverrideKey(request);
    const formData = await request.formData();
    const consent = formData.get("consent");
    const file = formData.get("file");

    if (consent !== "true") {
      return NextResponse.json(
        { error: "Explicit consent is required (person must be 12+ and agree, with parent/guardian permission if under 18)." },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please provide a valid JPEG or PNG image file." },
        { status: 400 }
      );
    }

    if (file.size > 4 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Image must be 4 MB or smaller." },
        { status: 413 }
      );
    }

    const contentType =
      file.type === "image/png" ? "image/png" : "image/jpeg";
    const buffer = Buffer.from(await file.arrayBuffer());

    const clothsy = getClothsyClient(overrideKey);
    const uploaded = await clothsy.images.upload(buffer, {
      filename: file.name || "upload.jpg",
      contentType,
    });

    return NextResponse.json({
      imageId: uploaded.id,
      expiresAt: uploaded.expiresAt,
    });
  } catch (error) {
    if (error instanceof ClothsyError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status ?? 400 }
      );
    }
    const message = error instanceof Error ? error.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

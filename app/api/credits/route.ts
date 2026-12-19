import { NextResponse } from "next/server";
import { ClothsyError } from "clothsy-ai";
import { extractOverrideKey, getClothsyClient } from "@/lib/clothsy";

export async function GET(request: Request) {
  try {
    const overrideKey = extractOverrideKey(request);
    const clothsy = getClothsyClient(overrideKey);
    const credits = await clothsy.account.credits();
    return NextResponse.json({ credits, usingCustomKey: Boolean(overrideKey) });
  } catch (error) {
    if (error instanceof ClothsyError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status ?? 500 }
      );
    }
    const message = error instanceof Error ? error.message : "Failed to fetch credits";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

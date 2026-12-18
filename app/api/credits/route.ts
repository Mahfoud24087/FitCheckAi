import { NextResponse } from "next/server";
import { ClothsyError } from "clothsy-ai";
import { getClothsyClient } from "@/lib/clothsy";

export async function GET() {
  try {
    const clothsy = getClothsyClient();
    const credits = await clothsy.account.credits();
    return NextResponse.json({ credits });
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

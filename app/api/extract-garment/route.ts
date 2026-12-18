import { NextResponse } from "next/server";

function extractMeta(html: string, keys: string[]): string | undefined {
  for (const key of keys) {
    // property="og:image" content="..." or content="..." property="og:image"
    const r1 = new RegExp(
      `<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`,
      "i"
    );
    const m1 = html.match(r1);
    if (m1?.[1]) return m1[1];

    const r2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`,
      "i"
    );
    const m2 = html.match(r2);
    if (m2?.[1]) return m2[1];
  }
  return undefined;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

export async function POST(request: Request) {
  try {
    const { url } = (await request.json()) as { url?: string };
    if (!url || !url.startsWith("https://")) {
      return NextResponse.json(
        { error: "Please enter a valid HTTPS URL (https://...)." },
        { status: 400 }
      );
    }

    const parsed = new URL(url);
    const storeDomain = parsed.hostname.replace(/^www\./, "");

    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,image/*",
      },
      redirect: "follow",
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          error: `Store returned HTTP ${res.status}. Try pasting the direct image URL or uploading a screenshot.`,
        },
        { status: 400 }
      );
    }

    const contentType = res.headers.get("content-type") || "";

    // Direct image URL
    if (contentType.startsWith("image/")) {
      return NextResponse.json({
        imageUrl: res.url || url,
        storeDomain,
        title: undefined,
        price: undefined,
      });
    }

    const html = await res.text();
    let imageUrl = extractMeta(html, [
      "og:image",
      "og:image:secure_url",
      "twitter:image",
      "twitter:image:src",
    ]);

    // Fallback to JSON-LD image if meta tags are missing
    if (!imageUrl) {
      const jsonLdImg = html.match(/"image"\s*:\s*"(https?:\/\/[^"]+)"/i);
      if (jsonLdImg?.[1]) imageUrl = jsonLdImg[1];
    }

    if (!imageUrl) {
      return NextResponse.json(
        {
          error:
            "Could not auto-detect product image from that page. Paste the direct image URL or upload a screenshot.",
        },
        { status: 422 }
      );
    }

    // Resolve relative URLs if needed
    if (imageUrl.startsWith("//")) {
      imageUrl = `https:${imageUrl}`;
    } else if (imageUrl.startsWith("/")) {
      imageUrl = `${parsed.origin}${imageUrl}`;
    } else {
      imageUrl = decodeHtmlEntities(imageUrl);
    }

    const rawTitle =
      extractMeta(html, ["og:title", "twitter:title"]) ??
      html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
    const title = rawTitle ? decodeHtmlEntities(rawTitle).slice(0, 70) : undefined;

    const amount =
      extractMeta(html, ["product:price:amount", "og:price:amount"]) ??
      html.match(/"price"\s*:\s*"?([0-9]+(?:\.[0-9]{1,2})?)"?/i)?.[1];
    const currency =
      extractMeta(html, ["product:price:currency", "og:price:currency"]) ??
      html.match(/"priceCurrency"\s*:\s*"([A-Z]{3})"/i)?.[1];
    const price = amount ? (currency ? `${amount} ${currency}` : `$${amount}`) : undefined;

    return NextResponse.json({
      imageUrl,
      storeDomain,
      title,
      price,
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "Failed to read that store link. Paste the direct image URL or upload a screenshot instead.",
      },
      { status: 500 }
    );
  }
}

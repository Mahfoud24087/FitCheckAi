"use client";

import { useState } from "react";
import { X, BookmarkPlus, Store, Copy, Check, ExternalLink } from "lucide-react";

interface ShopAnywhereModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ShopAnywhereModal({ isOpen, onClose }: ShopAnywhereModalProps) {
  const [tab, setTab] = useState<"shopper" | "retailer">("shopper");
  const [copied, setCopied] = useState(false);
  const [sampleProductImg, setSampleProductImg] = useState(
    "https://xcdn.next.co.uk/common/items/default/default/itemimages/3_4Ratio/product/lge/g28509s.jpg"
  );

  if (!isOpen) return null;

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  // Bookmarklet grabs og:image or the largest visible product image on any store page
  const bookmarkletCode = `javascript:(function(){var m=document.querySelector('meta[property="og:image"]');var u=m&&m.content?m.content:'';if(!u||u.indexOf('http')!==0){var imgs=[].slice.call(document.querySelectorAll('img')).filter(function(i){return i.naturalWidth>250&&i.naturalHeight>250&&i.src.indexOf('http')===0;});imgs.sort(function(a,b){return(b.naturalWidth*b.naturalHeight)-(a.naturalWidth*a.naturalHeight);});u=imgs[0]?imgs[0].src:'';}if(!u){alert('No product image found on this page.');return;}window.open('${origin}/?garmentUrl='+encodeURIComponent(u),'_blank');})();`;

  const rawBookmarkletHtml = `<a href="${bookmarkletCode.replace(/"/g, "&quot;")}" onclick="return false;" draggable="true" style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;background:#6D28D9;color:#fff;border-radius:12px;font-weight:700;font-size:12px;text-decoration:none;cursor:grab;box-shadow:0 1px 3px rgba(0,0,0,0.12);">+ Try on FitCheck AI</a>`;

  const retailerHtmlSnippet = `<a href="${origin}/?garmentUrl=${encodeURIComponent(sampleProductImg)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;background:#6D28D9;color:#fff;border-radius:10px;font-weight:600;text-decoration:none;font-family:sans-serif;">Try On with FitCheck AI</a>`;

  function handleCopy(text: string) {
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-xl studio-scroll">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-gray-900">
              Shop Anywhere & Retailer Embed Kit
            </h3>
            <p className="mt-0.5 text-xs text-gray-500">
              Import clothes from any online store in 1 click, or embed FitCheck AI on your own store.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Switch */}
        <div className="mt-4 flex gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setTab("shopper");
              setCopied(false);
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
              tab === "shopper"
                ? "bg-white text-[#6D28D9] shadow-xs"
                : "text-gray-600"
            }`}
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            For Shoppers (1-Click Bookmarklet)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("retailer");
              setCopied(false);
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 transition ${
              tab === "retailer"
                ? "bg-white text-[#6D28D9] shadow-xs"
                : "text-gray-600"
            }`}
          >
            <Store className="h-3.5 w-3.5" />
            For Retailers (Embed Button)
          </button>
        </div>

        {tab === "shopper" ? (
          <div className="mt-4 space-y-4 text-xs text-gray-600">
            <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-4 text-center">
              <p className="font-semibold text-gray-900">
                Drag this button to your browser&apos;s Bookmarks Bar:
              </p>
              <div
                className="mt-3 flex justify-center"
                dangerouslySetInnerHTML={{ __html: rawBookmarkletHtml }}
              />
              <p className="mt-2 text-[11px] text-gray-500">
                Tip: Press <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] shadow-2xs">Ctrl+Shift+B</kbd> in Chrome if your Bookmarks Bar is hidden.
              </p>
            </div>

            <ol className="list-decimal space-y-1.5 pl-4 leading-relaxed">
              <li>Drag <strong>Try on FitCheck AI</strong> above to your Bookmarks Bar.</li>
              <li>Browse any fashion website (Next, Zara, H&amp;M, or any online shop).</li>
              <li>Click the bookmark — it grabs the product image and opens FitCheck AI with the garment pre-loaded!</li>
            </ol>

            <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
              <span className="text-[11px] text-gray-500">
                Or copy the bookmarklet URL manually:
              </span>
              <button
                type="button"
                onClick={() => handleCopy(bookmarkletCode)}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9] shadow-2xs hover:bg-violet-50"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied!" : "Copy Code"}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3 text-xs text-gray-600">
            <p>
              Any online store can add virtual try-on to their product pages in seconds with this 1-line button:
            </p>

            <div>
              <label className="mb-1 block font-semibold text-gray-800">
                Your Product Image URL
              </label>
              <input
                type="url"
                value={sampleProductImg}
                onChange={(e) => setSampleProductImg(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-xs outline-none focus:border-[#6D28D9]"
              />
            </div>

            <div className="rounded-xl border border-gray-200 bg-gray-900 p-3 font-mono text-[11px] text-violet-200 overflow-x-auto">
              {retailerHtmlSnippet}
            </div>

            <div className="flex items-center justify-between gap-2">
              <a
                href={`/?garmentUrl=${encodeURIComponent(sampleProductImg)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-[#6D28D9] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Test Retailer Link Now
              </a>
              <button
                type="button"
                onClick={() => handleCopy(retailerHtmlSnippet)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-3.5 py-2 font-semibold text-white hover:bg-violet-700"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied Snippet!" : "Copy HTML Snippet"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

# FitCheck AI — Virtual Try-On Studio & Outfit Comparison

Built for **HackTheFashion Global '26** using the official **Clothsy AI** TypeScript SDK (`clothsy-ai`) and Next.js App Router.

## What FitCheck AI Does

Instead of a single-garment demo, **FitCheck AI** gives shoppers and online retailers a complete, zero-fake-data virtual fitting room:

1. **Step 1 — Photo Upload, Webcam Capture & Pre-Flight Quality Check**
   - Upload a photo or capture one directly via webcam (`Use Camera`).
   - Enforces explicit **18+ Adult Consent** before any upload or AI processing.
   - Runs a free client-side **Pre-Flight Quality Check** (resolution, lighting balance, and edge sharpness) before spending any Clothsy credits.

2. **Step 2 — 4-Slot Garment Comparison (`A, B, C, D`) & Full-Outfit Layering**
   - Upload garments from your local machine (`Local Machine`) or paste a product/image URL from any online store (`Smart Store Extractor`).
   - Switch between **`Compare A–D`** (test up to 4 outfits independently) and **`Layer Full Outfit`** (sequentially layer garments `A → B → C → D` on the same photo).
   - Select a target **Occasion Mode**: `Everyday`, `Interview / Office`, `Wedding / Formal`, or `Trip / Travel`.

3. **Step 3 — Interactive Results, Visual Comparison & Shareable Export**
   - **Side-by-Side** view and interactive **Before / After** drag slider.
   - **AI Comparison & Statistics** panel with real measured color harmony, silhouette clarity, extracted dominant color palettes, strong/weak points tailored to the selected occasion, and switchable winner selection.
   - **Export Card**: download a shareable PNG comparison card (`0 Credits`).

4. **Shop Anywhere & Retailer Embed Kit**
   - **1-Click Bookmarklet** for shoppers to send product images from any fashion website straight into FitCheck AI (`?garmentUrl=...`).
   - **1-Line HTML Embed Snippet** for online retailers to add a *"Try On with FitCheck AI"* button to their product pages.

5. **Bring Your Own Clothsy Key (BYOK) & Real Saved History**
   - Optional BYOK modal allowing any user or judge to connect their own `clothsy_live_...` API key via request headers, or reset back to the app default anytime.
   - **Saved History & Real Stats** persists every real test in `localStorage` with source tracking (`Local Machine` vs. store domain), processing times, and `0-Credit` replay.

## Tech Stack

- **Framework:** Next.js `16.5.3` (App Router, TypeScript, Turbopack)
- **Virtual Try-On SDK:** `clothsy-ai` (`images.upload`, `tryons.run`, `account.credits`)
- **Styling & Icons:** Tailwind CSS v4, `lucide-react`

## Local Setup

1. Install dependencies:
   ```bash
   pnpm install
   ```

2. Create `.env.local` in the project root:
   ```env
   CLOTHSY_API_KEY=clothsy_live_your_key_here
   # Optional: GEMINI_API_KEY=your_gemini_key_here
   ```

3. Run the development server:
   ```bash
   pnpm dev
   ```

4. Open `http://localhost:3000`.

## Privacy & Responsible AI

- Explicit **18+ consent** is required before uploading or processing any image.
- `CLOTHSY_API_KEY` stays strictly server-side in Next.js Route Handlers (`/api/credits`, `/api/upload`, `/api/tryon`).
- Uploaded images use Clothsy's 24-hour ephemeral IDs.

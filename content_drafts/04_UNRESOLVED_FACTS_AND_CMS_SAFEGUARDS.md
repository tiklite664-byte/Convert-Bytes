# ZeloConvert Editorial Safeguards, CMS Architecture & Unresolved Facts Log
**Document Version:** 1.1  
**Audit Date:** November 24, 2026  
**Auditor:** Senior SEO Content Strategist & Lead Technical Researcher  
**Status:** Pre-Publication Administrative Audit

---

## 1. Brand Identity Resolution & Disambiguation Protocol

### A. Context & Finding
An inspection of the repository revealed a brand inconsistency: the production domain is `zeloconvert.ai.studio`, while several legacy pages/boilerplates previously referenced "CloudConvert." Additionally, early draft notes assumed client-side WebAssembly browser-only execution with unlimited file size, whereas inspecting `server.ts`, `src/server/settings.ts`, and `src/components/DedicatedPages.tsx` confirms ZeloConvert executes conversions on isolated per-job ephemeral server directories (`cc-jobs`) with a **150 MB per-file upload cap** and **15-minute automatic file deletion**.

### B. Confirmed Brand Decision & Technical Truth
- **Official Brand Name:** **ZeloConvert**
- **Canonical Web Domain:** `https://zeloconvert.ai.studio/`
- **Legal & Operational Status:** Independent, 100% free conversion platform running bundled open-source Node/WASM packages (`Sharp/libvips`, `PDF-Lib`, `PDF.js`, `SheetJS`, `Mammoth`, `Fonteditor`, `Archiver`) and a bundled static `FFmpeg` binary inside isolated per-job server sandboxes (99 live conversion engines, 211 unique formats, 218 cataloged entries across 11 categories, 150 MB upload cap, 15-minute auto-deletion).
- **Compliance & Security Boundary:** ZeloConvert has **not** undergone an external ISO 27001 audit and does **not** offer a commercial Data Processing Agreement (DPA) or SLA.
- **Competitor Stance:** ZeloConvert is completely unaffiliated with, unendorsed by, and independent from Lunaweb GmbH (CloudConvert), Softo Ltd (Convertio), TRM Group Inc. (FreeConvert), Zamzar Ltd, and all other reviewed platforms.
- **Content Mandate:** In all 50 articles, "CloudConvert" is treated strictly as an external commercial third-party competitor based in Germany. ZeloConvert is never portrayed as CloudConvert or a Lunaweb affiliate, and ZeloConvert is never falsely described as zero-upload client-side software.

---

## 2. CMS Architecture & Publication Safeguards

### A. Non-Destructive Draft Policy
All drafts and editorial assets are created strictly in `/content_drafts/` and `/content_drafts/drafts/`. Nothing is published, scheduled, or written to `src/utils/blogData.ts` or Firestore as live articles.

### B. Internal Link Verification Rule
Only verified, live routes defined in `src/utils/seo.ts` may appear in drafts and metadata sheets (e.g., `/`, `/pricing`, `/security`, `/privacy`, `/about`, `/status`, `/blog`, `/apis/file-conversion`, `/docs`, `/job-builder`, `/integrations`, `/document-converter`, `/image-converter`, `/video-converter`, `/audio-converter`, `/spreadsheet-converter`, `/presentation-converter`, `/ebook-converter`, `/archive-converter`, `/vector-converter`, `/cad-converter`, `/font-converter`, `/compress-pdf`, `/merge-pdf`, `/pdf-ocr`, `/compress-png`, `/compress-jpg`, `/compress-video`, `/create-zip-archive`, `/extract-zip-archive`, and the 10 live guide slugs under `/blog/`).

---

## 3. List of Unresolved Facts & Platform Nuances (Marked for Pre-Publish Re-Check)

1. **Convertio Dynamic Queue Throttling:** Free non-registered users encounter a 10-minute/day allowance and 100 MB ceiling, while peak server load can throttle concurrent slots dynamically. Exact algorithmic thresholds are not publicly documented (`Not verified`).
2. **FreeConvert Pro Plan Fair-Use Thresholds:** Pro Tier ($25.99/mo) advertises 5 GB file size and up to 50 concurrent jobs subject to fair-use server resource checks; exact timeout ceilings per codec are `Not verified`.
3. **Zamzar Downgrade Storage Retention:** Active paid plans include 5 GB–100 GB cloud inbox storage; exact grace period before deletion after subscription cancellation is `Not verified`.
4. **Online-Convert Enterprise API Pricing:** Self-serve consumer passes (€5.99/24h, €7.99/mo) are verified, whereas commercial API volume tiers require custom sales quotes (`Not verified`).
5. **AnyConv Data Center Locations:** Confirming 1-hour file deletion is documented, while exact server regions/jurisdictions are `Not verified`.
6. **TinyPNG Web Pro Exact Current Price:** Free tier (20 images / 5 MB each; 500 API compressions/mo) and API overage rates ($0.009/image then $0.002/image) are verified, while Web Pro annual subscription rate fluctuations should be re-checked on `tinypng.com` prior to publishing.
7. **Smallpdf Exact Free File Cap per Tool:** The 2-task daily free ceiling (resetting CET) and 1-hour retention are verified; per-tool free file weight caps vary by operation and should be re-checked before publishing.
8. **iLovePDF Exact Tool-by-Tool Size Thresholds:** Compression (~200 MB free), Merge (~100 MB / 25 files), and PDF-to-Office (~15–40 MB free) vary across tools; exact Premium 4 GB cap applies across major desktop/web tasks.

---

## 4. Pre-Publication Editorial Checklist for Site Owner

Before transitioning any draft from `/content_drafts/drafts/` into live production code:
- [ ] Re-verify volatile competitor pricing, daily quotas, and free file caps.
- [ ] Generate/place the matching 1200x675 `.webp` lead images into `/public/blog-cover/`.
- [ ] Verify all internal links return HTTP 200 on the live build.
- [ ] Validate Schema.org `BlogPosting` JSON-LD before deployment.
- [ ] Confirm zero unverifiable claims, zero fake hands-on test wording, and zero SEO ranking guarantees.

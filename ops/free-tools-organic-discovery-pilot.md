# Free Tools — first organic discovery pilot

**Status:** Prepared, not published externally. No paid campaigns, affiliate scripts, or unsolicited outreach.
**Goal:** Find genuine user problems and measure search clicks and successfully completed tasks, not HTTP requests from YorpHives watchdogs.

## Measurement contract
- **Operational traffic:** Cloudflare edge Requests/Visitors includes user-agent activity from YorpHives's own watchdog, SEO auditor, synthetic browsers, and external crawlers. It cannot be treated as verified human demand.
- **First-party activity:** Consent-gated browser events at `/api/insights/growth` measure only tracked main-site routes. No person or unique-visitor estimates can be inferred from this endpoint.
- **Search performance:** Not connected. Google Search Console clicks, impressions, CTR, position and query/page breakdown must be obtained from the verified property or a connected read-only connector. Do not invent values.
- **Tool completions:** Successful UI events are tested without sending synthetic analytics to production; recorded browser completions require permission and may undercount.
- **Business outcome:** Verified customers, referral enquiries or paid conversions; none may be assumed from pageviews.

## Five-page editorial pilot (source commits prepared; production release independently gated)

| Page | Reader problem | Evidence-safe demo to share | Meaningful measure |
| --- | --- | --- | --- |
| /tools/image-resizer/ | Fit photos to a target width without upload | 2400×1600 image to 1200×800 while retaining proportions; compare JPEG/WebP output | GSC page clicks and completed conversions |
| /tools/word-counter/ | Check draft length and estimate reading time | Count a short draft; explain why reading-time and sentence estimates differ by language | Search clicks and real counters completed |
| /tools/batch-find-replace/ | Make consistent literal edits to multiple text files | Replace 'CLIENT' with 'Customer' in two plain-text files and verify ZIP copies | Search clicks and generated ZIP completion |
| /tools/pdf-compressor/ | Reduce a scanned PDF locally | Show a scanned PDF before/after, explain image-based limitations; no claimed guaranteed reduction | Search clicks and downloaded valid outputs |
| /tools/json-formatter/ | Read or validate nested JSON locally | Format a nested object then minify; explain difference between valid JSON and schema validation | Search clicks and successful format events |

## Distribution controls
1. Prioritize the two pages with highest **genuine Search Console search clicks** once permissioned data is available, not whichever pages bots request most.
2. Publish a concise how-to demonstration in an owned channel first. Do not post to Reddit, Stack Overflow, forums or other communities without checking posting rules and having a genuinely relevant discussion.
3. Provide a short non-promotional utility answer when requested; link to a YorpHives tool only when the link directly helps the question.
4. Maintain accessible, direct-entry pages. Preserve browser-local processing, transparent limits, no intrusive ads, and no new trackers.
5. Reassess after 28 days: indexed pages, organic clicks, real tool completions, engaged feedback. If data remains insufficient, fix the measurement gaps and product positioning before expanding.

## Public copy concepts for editorial review — not yet posted

**Image Resizer:** Need a smaller website image? Set a target width, keep the proportions, choose a format, and inspect the result before saving. YorpHives Image Resizer processes the file in your browser. JPEG can remove transparency; compare output quality before replacing originals.

**Word Counter:** Paste a headline or draft to review its word count, character count and estimated reading time in one place. Sentence and reading-time estimates have limitations, especially for abbreviations and multilingual text.

**JSON Formatter:** Inspect deeply nested JSON with whitespace that helps you read it, then minify when you need compact valid JSON. Formatting does not validate a business application's schema.

**PDF Compressor:** A scanned PDF may become smaller when its pages are re-encoded as images. Check text legibility and preserve your original: searchable text, form fields and signatures may not survive this method.

**Batch Find & Replace:** Update an exact text token across several UTF-8 files, download the edited copies as a ZIP, and review the output. Matching is literal and case-sensitive; originals remain unchanged.

**Gate:** Founder reviews any external publication or partnership contact. No bulk messaging, paid placements, or automatic social posting.

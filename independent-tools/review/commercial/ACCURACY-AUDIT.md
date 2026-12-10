# Business tools accuracy audit

Baseline: first-party private preview v9, source commit `e1ffd37ea90907466c036fedff0da50ed2068739`. The audit used synthetic, independently calculated inputs and read the downloaded CSV/ZIP contents with Python's standard library. Test results establish behavior for the covered cases, not real merchant data, platform approval, authenticity of evidence, or accuracy on arbitrary input formats.

| Tool | Finding and verified result |
| --- | --- |
| Shopify Payout Auditor | v9 could suggest that a credit whose explicit bank reference conflicted with payout A belonged to reference-less payout B. Those credits now remain unassigned when the reference cannot be resolved. The optional Shopify transaction details also excluded an important source check: a row with Amount 100, Fee 5, Net 62 could attach to a 62 payout. Now it stays visible as a source issue (arithmetic Net 95) and its group is not used to explain the payout; the bank-match outcome is independent. Positive-credit status, duplicate references, multiple currencies, exact decimals, refunds, and calendar windows were checked. |
| Google Shopping Feed Change Auditor | v9 flagged blank required dates but missed invalid nonblank dates and fabricated three-letter price currencies. Now it validates calendar/time/offset and current ISO 4217 currency-code membership. Checks cover leap rules, malformed dates and offsets, valid date-only, price/currency equivalence, ambiguous and leading-zero IDs, TSV and quoted fields, and 80 invalid GTIN check-digit mutations. Valid code syntax does not guarantee eligibility in a Google destination, product-category approval, or identifier assignment. |
| Chargeback Evidence Pack | v9 accepted a user-entered response deadline before the payment date without warning. Now that combination is flagged in the browser and in the exported checklist and draft, while preserving both dates. Attachments were verified byte-for-byte; timelines and user-entered details were preserved. The tool cannot verify evidence, calculate processor deadlines, or submit a dispute. |
| Shipping Bill Auditor | No calculation defect found in the tested scope. A charge of USD 20.01 against USD 18.50 yielded a USD 1.51 difference, and a USD −2.10 credit remained signed. Rate-tier endpoints, overlaps, missing rates, duplicate pairs, exact decimal tolerances, weight comparisons and separate currency totals were independently checked. Contract assumptions and supplied references are not proof of carrier billing or refund eligibility. |
| Stock Reorder Planner | No arithmetic defect found in the tested model. A USD 60 budget funded the highest-priority 12 units at 2.00 and 30 other units at 1.15, totaling USD 58.50 and leaving USD 1.50. MOQ, case packs, on-order stock, zero budget and JPY units were checked. This is a greedy estimate using supplied assumptions, not a forecast or an optimized purchase order. |
| Flooring Plan-to-Quote | v9 rounded measured area before quantity and labor calculations. A 24.992499 ft² room with 24.992 ft² per box took one box rather than two, and labor at USD 20/ft² was one cent low. The corrected version determines boxes and cost from more precise area, rounds only reported display values and currency at their proper stages, and exposes the calculation area in the CSV. Non-square/diagonal calibration, polygons, waste, and rejection of invalid geometry were checked. Overlapping rooms are counted as separate areas, as disclosed. |

Primary references: [Shopify payout transaction columns](https://help.shopify.com/en/manual/payments/shopify-payments/payouts/view-details), [Google availability dates](https://support.google.com/merchants/answer/6324470), [Google price format](https://support.google.com/merchants/answer/6324371), [SIX ISO 4217 List One (2026-09-17 snapshot)](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml), and [Stripe dispute responses](https://docs.stripe.com/disputes/responding).

Verification from the review directory:

```sh
node --test commercial/*.test.mjs
node build.mjs
# Serve review-dist using serve.py. Browser tests use Playwright Chromium;
# Python stdlib reads outputs; ReportLab creates a synthetic PDF receipt.
ACCURACY_FIXED=1 node commercial/accuracy-browser.test.cjs
node commercial/suite-browser.test.cjs
```

The browser audit runs each tool against new custom inputs and checks file contents, not only its built-in examples. The audit browser script can also be aimed at a v9 artifact without `ACCURACY_FIXED=1` to reproduce the prior feed/date/flooring behaviors. No tests or personal files ship in the app artifact.

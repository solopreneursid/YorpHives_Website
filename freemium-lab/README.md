# Freemium source acquisition lab

Isolated source qualification, not a customer-facing release. `upstreams.json` pins four public repositories. `acquire.py` obtains their exact Git revisions without running upstream code and produces source archives and SHA-256 provenance in GitHub Actions. GitHub artifacts expire after 30 days; the pinned manifest permits reproduction. No production files, payment systems, Cloudflare settings or paid services are changed.

## Commercial gates

- BentoPDF and VERT: AGPL compliance including corresponding source availability, third-party notices and derivative-work review, or a separately approved commercial license where available. Never present open-source licensing as permission to restrict recipients' AGPL rights.
- 24Picture and Squoosh: preserve MIT / Apache notices; audit all third-party code, assets, trademark usage and external requests.
- Do not publish upstream branding as YorpHives, bundle unreviewed commercial dependencies, or route user files to upstream services.
- Qualify original builds and real browser output before UI integration. Disable telemetry and remote processing unless explicitly approved; keep source-disclosure links for applicable deployments.
- Prioritize PDF compression, organization and OCR, image compression and batch processing. Conversion expansion follows local capability and cost tests. Premium entitlements and payments are separate, unimplemented work.
- No tool is claimed competitive until benchmarked on representative inputs. No new recurring jobs, production activation or paid license purchase.

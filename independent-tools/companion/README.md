# Local companion (development preview)
Requires Node 22 or newer; image conversion uses an independently installed FFmpeg executable on PATH. Nothing is bundled or downloaded. Only JPEG/PNG/WebP and SHA-256 are implemented; no Office, HEIC, audio/video, watch folders or installer. Files remain local; output is next to input (or existing output directory) and never replaces an existing file. FFmpeg output quality is not identical to browser engines. Export a v1 preset in the web converter.
```
node independent-tools/companion/yhconvert.mjs formats
node independent-tools/companion/yhconvert.mjs checksum file.png
node independent-tools/companion/yhconvert.mjs convert --preset preset.json -- file.png
```
On Windows, run desktop.ps1 from PowerShell with the local execution policy unchanged; choose files and preset. This is a development launcher, not an installed Explorer extension. No installer, signature, commercial distribution clearance or native UI acceptance is claimed. No ads or checkout.

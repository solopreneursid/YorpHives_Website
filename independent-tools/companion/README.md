# Local companion (development preview)
Requires Node 22 or newer; image conversion uses an independently installed FFmpeg executable on PATH. Nothing is bundled or downloaded. Only JPEG/PNG/WebP and SHA-256 are implemented; no Office, HEIC, audio/video, watch folders or standalone installer. Files remain local; output is next to input (or existing output directory) and never replaces an existing file. FFmpeg output quality is not identical to browser engines. Export a v1 preset in the web converter.
```
node independent-tools/companion/yhconvert.mjs formats
node independent-tools/companion/yhconvert.mjs checksum file.png
node independent-tools/companion/yhconvert.mjs convert --preset preset.json -- file.png
```
On Windows, run desktop.ps1 from PowerShell with the local execution policy unchanged; choose files and preset. This is a development launcher, not an installed Explorer extension. No installer, signature, commercial distribution clearance or native UI acceptance is claimed. No ads or checkout.

## Recursive folders and optional Windows Send To
```
node independent-tools/companion/yhconvert.mjs convert --recursive --preset preset.json --output-dir ./existing-output -- ./photos
```
Traversal skips symbolic links, unsupported nested files and generated -converted image files, is limited to 20 directory levels, 10,000 visited entries and 100 input images. Existing output files are never overwritten; same-basename collisions report errors.

Windows only, after reviewing the script and placing the companion in a stable folder:
```powershell
.\independent-tools\companion\sendto.ps1 -Action Install
.\independent-tools\companion\sendto.ps1 -Action Uninstall
```
The shortcut is optional and per-user. It preserves the user's PowerShell execution policy, does not require administrator access and refuses to overwrite unrelated shortcuts. A signed standalone installer, automatic updates, watch-folder automation and native Explorer acceptance remain outstanding. Do not distribute the companion as a completed desktop app.

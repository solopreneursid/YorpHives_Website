#!/usr/bin/env bash
# Qualification only. Compile OpenCV with static bindings rather than weakening CSP.
set -euo pipefail
test "$#" -eq 1
recipe="$(realpath "$0")"
out="$(realpath -m "$1")"
mkdir -p "$out"
test -z "$(ls -A "$out")" || { echo 'Use an empty OpenCV build output directory' >&2; exit 1; }
work="$(mktemp -d)"
cleanup(){ status=$?; if [ "$status" -ne 0 ]; then
  for f in "$work/build/CMakeFiles/CMakeConfigureLog.yaml" "$work/build/CMakeFiles/CMakeError.log" "$work/build/CMakeCache.txt"; do
    if [ -f "$f" ]; then cp "$f" "$out/"; fi
  done
  if [ -f "$out/CMakeConfigureLog.yaml" ]; then grep -E -m 12 'error:|emcc: error|fatal error:' "$out/CMakeConfigureLog.yaml" || true; fi
fi; rm -rf "$work"; exit "$status"; }
trap cleanup EXIT
export EMSDK_QUIET=1
git clone --filter=blob:none --no-checkout https://github.com/emscripten-core/emsdk.git "$work/emsdk"
git -C "$work/emsdk" checkout --detach b2436aafa7351ee1b581f15841f1b45ed716a279
"$work/emsdk/emsdk" install 4.0.21
"$work/emsdk/emsdk" activate 4.0.21
source "$work/emsdk/emsdk_env.sh"
git clone --filter=blob:none --no-checkout https://github.com/opencv/opencv.git "$work/opencv"
git -C "$work/opencv" checkout --detach 40738fb16ceddb5fb3fea747585f7ce6abb0605b
# Upstream 5.0.0 core_bindings.cpp unconditionally imports cv::segmentation,
# which is unavailable when only the scanner's core/imgproc modules are built.
# Remove only that unused namespace directive in this reduced build.
python3 - "$work/opencv/modules/js/src/core_bindings.cpp" <<'PY'
import pathlib,sys
p=pathlib.Path(sys.argv[1])
s=p.read_text()
old="using namespace cv::segmentation;  // FIXIT"
if s.count(old)!=1:raise SystemExit("Upstream binding source changed")
p.write_text(s.replace(old,"// YorpHives reduced core/imgproc build: unused segmentation namespace omitted."))
PY
git -C "$work/opencv" diff -- modules/js/src/core_bindings.cpp > "$out/source.patch"
# Use only the scanner functions from the upstream binding configuration.
cat > "$work/scanner.config.py" <<'PY'
white_list = makeWhiteList([{'': ['cvtColor','GaussianBlur','Canny','findContours','approxPolyDP','arcLength','contourArea','isContourConvex','adaptiveThreshold','getStructuringElement','morphologyEx','getPerspectiveTransform','warpPerspective']}])
PY
printf 'int main(){return 0;}\n' > "$work/check.cpp"
em++ "$work/check.cpp" -sDYNAMIC_EXECUTION=0 -o "$work/check.js"
emcmake python3 "$work/opencv/platforms/js/build_js.py" "$work/build" --build_wasm --disable_single_file --config_only \
  --config "$work/scanner.config.py" --build_flags="-sDYNAMIC_EXECUTION=0" \
  --cmake_option=-DBUILD_LIST=core,imgproc,js \
  --cmake_option=-DBUILD_TESTS=OFF --cmake_option=-DBUILD_PERF_TESTS=OFF \
  --cmake_option=-DBUILD_opencv_dnn=OFF --cmake_option=-DBUILD_opencv_photo=OFF \
  --cmake_option=-DBUILD_opencv_3d=OFF --cmake_option=-DBUILD_opencv_features=OFF
cmake --build "$work/build" --target opencv.js --parallel 2
find "$work/build" -name 'opencv.js' -type f -print
js="$work/build/bin/opencv.js"
test -s "$js"
cp "$js" "$out/opencv.js"
find "$work/build/bin" -maxdepth 1 -name '*.wasm' -type f -exec cp {} "$out/" \;
test "$(find "$out" -maxdepth 1 -name '*.wasm' | wc -l)" -ge 1
cp "$work/opencv/LICENSE" "$out/LICENSE"
cp "$work/build/CMakeCache.txt" "$out/CMakeCache.txt"
# Capture actual link inputs rather than assuming BUILD_LIST is the linked module set.
mkdir -p "$out/link-evidence" "$out/component-notices"
python3 - "$work/build" "$out/link-evidence" <<'PY'
import pathlib,sys,json
build,dest=map(pathlib.Path,sys.argv[1:])
files=[]
for p in sorted(x for x in build.rglob("*") if x.is_file() and (x.name=="link.txt" or x.suffix==".rsp")):
    # Keep target-specific linker records including intermediate static archives.
    if "CMakeFiles" not in p.parts: continue
    rel=p.relative_to(build)
    if not any(part.startswith(("opencv_","zlib.")) for part in rel.parts):continue
    target=dest/rel;target.parent.mkdir(parents=True,exist_ok=True)
    target.write_bytes(p.read_bytes());files.append(str(rel))
if not files:raise SystemExit("No actual linker records found")
(dest/"index.json").write_text(json.dumps(files,indent=2))
PY
# Preserve the upstream component notices that accompany the reduced build.
python3 - "$work/opencv" "$work/emsdk/upstream/emscripten" "$out/component-notices" <<'PY'
import pathlib,sys,shutil,re
cv,em,dest=map(pathlib.Path,sys.argv[1:])
for name,root,subdirs in [("opencv",cv,["modules/core","modules/imgproc","modules/flann","modules/geometry","modules/js","3rdparty/zlib"]),("emscripten",em,["system/lib","system/include"])]:
    paths=[root/"LICENSE",root/"NOTICE"]
    for sub in subdirs:
        p=root/sub
        if p.is_dir():paths.extend(x for x in p.rglob("*") if x.is_file() and re.match(r"^(license|copying|notice|copyright)([._-]|$)",x.name,re.I))
    for p in set(paths):
        if not p.is_file() or p.stat().st_size>2*1024*1024:continue
        target=dest/name/p.relative_to(root);target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,target)
PY

emcc --version > "$out/compiler.txt"
(cd "$out"; sha256sum opencv.js *.wasm LICENSE > SHA256SUMS)
python3 - "$out" "$recipe" "$(git -C "$work/opencv" rev-parse HEAD)" "$(git -C "$work/emsdk" rev-parse HEAD)" <<'PY'
import hashlib,json,pathlib,sys
out,recipe=map(pathlib.Path,sys.argv[1:3])
data={"sourceRevision":sys.argv[3],"emsdkRevision":sys.argv[4],"emscriptenVersion":"4.0.21","dynamicExecution":0,"requestedModules":["core","imgproc","js"],"linkEvidence":"link-evidence/index.json","componentNotices":"component-notices/","recipeSha256":hashlib.sha256(recipe.read_bytes()).hexdigest(),"sourcePatchSha256":hashlib.sha256((out/"source.patch").read_bytes()).hexdigest(),"compilerSha256":hashlib.sha256((out/"compiler.txt").read_bytes()).hexdigest(),"releaseApproved":False}
(out/"build-provenance.json").write_text(json.dumps(data,indent=2))
PY
echo "Source-built OpenCV candidate created; strict-CSP browser validation mandatory."

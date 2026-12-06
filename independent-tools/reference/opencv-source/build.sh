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
emcc --version > "$out/compiler.txt"
(cd "$out"; sha256sum opencv.js *.wasm LICENSE > SHA256SUMS)
python3 - "$out" "$recipe" "$(git -C "$work/opencv" rev-parse HEAD)" "$(git -C "$work/emsdk" rev-parse HEAD)" <<'PY'
import hashlib,json,pathlib,sys
out,recipe=map(pathlib.Path,sys.argv[1:3])
data={"sourceRevision":sys.argv[3],"emsdkRevision":sys.argv[4],"emscriptenVersion":"4.0.21","dynamicExecution":0,"modules":["core","imgproc","js"],"recipeSha256":hashlib.sha256(recipe.read_bytes()).hexdigest(),"sourcePatchSha256":hashlib.sha256((out/"source.patch").read_bytes()).hexdigest(),"compilerSha256":hashlib.sha256((out/"compiler.txt").read_bytes()).hexdigest(),"releaseApproved":False}
(out/"build-provenance.json").write_text(json.dumps(data,indent=2))
PY
echo "Source-built OpenCV candidate created; strict-CSP browser validation mandatory."

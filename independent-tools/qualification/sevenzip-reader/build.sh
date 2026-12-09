#!/usr/bin/env bash
set -euo pipefail
out="$(realpath -m "$1")"
here="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$out" "$work/prefix"
# Verify the actual cross-compiler byte order before providing it to CMake.
printf '#if __BYTE_ORDER__ != __ORDER_LITTLE_ENDIAN__\n#error Unexpected target byte order\n#endif\n' | emcc -x c -E - >/dev/null
printf 'set(CMAKE_C_BYTE_ORDER LITTLE_ENDIAN)\nset(CMAKE_CXX_BYTE_ORDER LITTLE_ENDIAN)\n' > "$work/wasm-byte-order.cmake"
checkout(){ local url="$1" rev="$2" dir="$3"; git init -q "$dir"; git -C "$dir" remote add origin "$url"; git -C "$dir" fetch -q --depth 1 origin "$rev"; git -C "$dir" checkout -q --detach FETCH_HEAD; test "$(git -C "$dir" rev-parse HEAD)" = "$rev"; }
checkout https://github.com/libarchive/libarchive.git dd897a78c662a2c7a003e7ec158cea7909557bee "$work/libarchive"
checkout https://github.com/tukaani-project/xz.git a522a226545730551f7e7c2685fab27cf567746c "$work/xz"
emcmake cmake -S "$work/xz" -B "$work/xz-build" -G Ninja -DCMAKE_PROJECT_INCLUDE="$work/wasm-byte-order.cmake" -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$work/prefix" -DBUILD_SHARED_LIBS=OFF -DBUILD_TESTING=OFF -DXZ_THREADS=no -DXZ_NLS=OFF -DXZ_TOOL_XZ=OFF -DXZ_TOOL_XZDEC=OFF -DXZ_TOOL_LZMADEC=OFF -DXZ_TOOL_LZMAINFO=OFF -DXZ_TOOL_SCRIPTS=OFF -DXZ_DOC=OFF
cmake --build "$work/xz-build" --parallel 2
cmake --install "$work/xz-build"
lzma="$(find "$work/prefix" -name liblzma.a -type f -print -quit)"
test -n "$lzma"
emcmake cmake -S "$work/libarchive" -B "$work/archive-build" -G Ninja -DCMAKE_PROJECT_INCLUDE="$work/wasm-byte-order.cmake" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DENABLE_TEST=OFF -DENABLE_TAR=OFF -DENABLE_CPIO=OFF -DENABLE_CAT=OFF -DENABLE_UNZIP=OFF -DENABLE_OPENSSL=OFF -DENABLE_LIBB2=OFF -DENABLE_LZ4=OFF -DENABLE_LZO=OFF -DENABLE_ZSTD=OFF -DENABLE_ZLIB=OFF -DENABLE_BZip2=OFF -DENABLE_LIBXML2=OFF -DENABLE_EXPAT=OFF -DENABLE_PCREPOSIX=OFF -DENABLE_PCRE2POSIX=OFF -DENABLE_XATTR=OFF -DENABLE_ACL=OFF -DENABLE_ICONV=OFF -DENABLE_LZMA=ON -DCMAKE_TRY_COMPILE_TARGET_TYPE=EXECUTABLE -DCMAKE_EXE_LINKER_FLAGS="-sERROR_ON_UNDEFINED_SYMBOLS=1" -DHAVE_ARC4RANDOM_BUF=OFF -DHAVE__FSEEKI64=OFF -DHAVE__GET_TIMEZONE=OFF -DHAVE_STRNCPY_S=OFF -DHAVE_CYGWIN_CONV_PATH=OFF -DHAVE_READPASSPHRASE=OFF -DHAVE_FORK=OFF -DHAVE_VFORK=OFF -DHAVE_POSIX_SPAWN=OFF -DHAVE_POSIX_SPAWNP=OFF -DHAVE_FSEEKO=ON -DLIBLZMA_INCLUDE_DIR="$work/prefix/include" -DLIBLZMA_LIBRARY="$lzma" -DLIBLZMA_LIBRARY_RELEASE="$lzma"
grep -q '^LIBLZMA_LIBRARY.*liblzma.a' "$work/archive-build/CMakeCache.txt"
# Validate the actual target headers and generated configuration before compiling.
cat > "$work/probe.c" <<'C'
#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <sys/types.h>
#include "config.h"
#if HAVE__FSEEKI64 || HAVE__GET_TIMEZONE || HAVE_STRNCPY_S || HAVE_CYGWIN_CONV_PATH || HAVE_ARC4RANDOM_BUF || HAVE_FORK || HAVE_VFORK || HAVE_POSIX_SPAWN || HAVE_POSIX_SPAWNP
#error Incompatible host-only APIs selected for the browser target
#endif
#if !HAVE_FSEEKO
#error POSIX file seeking must be selected
#endif
int main(void){FILE *f=tmpfile();if(!f)return 1;int result=fseeko(f,0,SEEK_SET);off_t pos=ftello(f);fclose(f);return result!=0||pos!=0;}
C
# Emscripten 3.1.6 predates Node's global fetch; its async loader treats an
# absolute local filename as an HTTP URL. Only this Node-only verification
# executable embeds its WASM and initializes synchronously. The actual browser
# worker remains a separate module and WASM file with the existing memory cap.
emcc "$work/probe.c" -I"$work/archive-build" -Werror=implicit-function-declaration -sERROR_ON_UNDEFINED_SYMBOLS=1 -sENVIRONMENT=node -sSINGLE_FILE=1 -sWASM_ASYNC_COMPILATION=0 -sEXIT_RUNTIME=1 -o "$work/probe.cjs"
node "$work/probe.cjs"
echo 'WASM POSIX CONFIGURATION AND NODE RUNTIME PROBE PASSED'
# Keep compiling independent objects after an error to expose every remaining
# target incompatibility in one CI run; Ninja still exits nonzero on failure.
cmake --build "$work/archive-build" --target archive_static --parallel 2 -- -k 0
archive="$(find "$work/archive-build" -name libarchive.a -type f -print -quit)"
test -n "$archive"
emcc "$here/reader.c" -I"$work/libarchive/libarchive" "$archive" "$lzma" -O2 -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=worker -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=33554432 -sMAXIMUM_MEMORY=134217728 -sTOTAL_STACK=1048576 -sABORTING_MALLOC=0 -sEXPORTED_FUNCTIONS='["_malloc","_free","_yh_open","_yh_next","_yh_path","_yh_size","_yh_read","_yh_close","_yh_error"]' -sEXPORTED_RUNTIME_METHODS='["UTF8ToString"]' --no-entry -o "$out/reader.mjs"
mkdir -p "$out/notices"
cp "$work/libarchive/COPYING" "$out/notices/libarchive-COPYING"
for f in COPYING COPYING.0BSD COPYING.LGPLv2.1 COPYING.GPLv2 COPYING.GPLv3; do if [ -f "$work/xz/$f" ]; then cp "$work/xz/$f" "$out/notices/xz-$f"; fi; done
test -f "$out/notices/xz-COPYING"
emcc --version > "$out/compiler.txt"
printf '%s\n' 'libarchive dd897a78c662a2c7a003e7ec158cea7909557bee' 'xz a522a226545730551f7e7c2685fab27cf567746c' 'maximum wasm memory 134217728 bytes' 'internal qualification only' > "$out/source-identity.txt"
(cd "$out" && sha256sum reader.mjs reader.wasm > SHA256SUMS)

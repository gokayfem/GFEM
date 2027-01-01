#!/bin/sh
# Linux and macOS: Blood 0.0.28, Clang, wasm-ld and Node on PATH.
# --wasm-only rebuilds gfem.wasm, its manifest and the web bundle.
set -eu
wasm_only=0
case "$#:${1:-}" in
  0:) ;;
  1:--wasm-only) wasm_only=1 ;;
  *) echo "Usage: sh native/build.sh [--wasm-only]" >&2; exit 2 ;;
esac
CDPATH= cd -- "$(dirname "$0")"
export BLOOD_CPU=generic
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$(command -v wasm-ld)}"
: "${BLOOD_WASM_LD:?Install wasm-ld or set BLOOD_WASM_LD}"
if [ "$wasm_only" = 0 ]; then
  case "$(uname -s)" in
    Darwin) lib=libgfem.dylib; rpath=@loader_path ;;
    *) lib=libgfem.so; rpath='$ORIGIN' ;;
  esac
  blood --db .gfem-cache build --release --emit cdylib --emit-header gfem.h -o "$lib"
  clang -std=c11 -O2 main.c -L. -lgfem -Wl,-rpath,"$rpath" -lm -o gfem
fi
blood --db .gfem-cache build --target wasm32-unknown-unknown --release --opt 1 --emit cdylib -o gfem.wasm
node wasm-manifest.js --write
cd ..
node scripts/build-web.js
if [ "$wasm_only" = 0 ]; then node tests/native/test-cli.js; fi

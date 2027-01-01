#!/bin/sh
# Linux: Blood 0.0.28, Clang, wasm-ld and Node on PATH.
set -eu
CDPATH= cd -- "$(dirname "$0")"
export BLOOD_CPU=generic
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$(command -v wasm-ld)}"
: "${BLOOD_WASM_LD:?Install wasm-ld or set BLOOD_WASM_LD}"
blood --db .gfem-cache build --release --emit cdylib --emit-header gfem.h -o libgfem.so
clang -std=c11 -O2 main.c -L. -lgfem -Wl,-rpath,'$ORIGIN' -lm -o gfem
blood --db .gfem-cache build --target wasm32-unknown-unknown --release --opt 1 --emit cdylib -o gfem.wasm
cd ..
node scripts/build-web.js
node tests/native/test-cli.js

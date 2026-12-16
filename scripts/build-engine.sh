#!/usr/bin/env bash
# Build the moageul engine yourself: rhwp v0.9.2 + engine/rhwp-0.9.2.patch -> WASM.
# Needs Rust (wasm32-unknown-unknown target) and wasm-bindgen-cli 0.2.127.
# Uses RHWP_SOURCE if it points at an rhwp checkout, otherwise clones rhwp into a temp folder.
# The result is a candidate folder; it never replaces pkg/ automatically.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
rev=c5208776a4d6c53eb228ad240a5253f79934eb19
bindgen=${WASM_BINDGEN:-wasm-bindgen}
test "$("$bindgen" --version)" = "wasm-bindgen 0.2.127"
mkdir -p "$root/output"
if [ -z "${RHWP_SOURCE:-}" ]; then
  RHWP_SOURCE=$(mktemp -d "$root/output/rhwp-src.XXXXXX")
  git clone --filter=blob:none https://github.com/edwardkim/rhwp.git "$RHWP_SOURCE"
fi
git -C "$RHWP_SOURCE" cat-file -e "$rev^{commit}"
build=$(mktemp -d "$root/output/rhwp-build.XXXXXX")
git -C "$RHWP_SOURCE" archive "$rev" Cargo.toml Cargo.lock build.rs src crates vendor assets/fonts assets/font-rules assets/native-skia data/font-metrics saved/blank2010.hwp LICENSE README.md README_EN.md THIRD_PARTY_LICENSES.md tools/rhwp-subsecond bindings/Native tools/batch-convert tools/llm_verifier/{verdict_protocol,claim_bind,criteria_decomp} | tar xf - -C "$build"
cd "$build"
git apply --check "$root/engine/rhwp-0.9.2.patch"
git apply "$root/engine/rhwp-0.9.2.patch"
export CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=$HOME=/build"
export CARGO_PROFILE_RELEASE_LTO=thin CARGO_PROFILE_RELEASE_CODEGEN_UNITS=24
cargo build --locked --target wasm32-unknown-unknown -p rhwp --lib --release
"$bindgen" --target web --out-dir "$build/pkg" target/wasm32-unknown-unknown/release/rhwp.wasm
printf 'Candidate in %s/pkg (copy rhwp_bg.wasm and rhwp.js into pkg/ to use it)\n' "$build"

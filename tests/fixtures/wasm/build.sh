#!/usr/bin/env sh
# Rebuilds the committed wasm fixtures. Needs the wasm32-unknown-unknown target.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
cargo build --manifest-path "$here/telemetry_envelope/Cargo.toml" --release --target wasm32-unknown-unknown --target-dir "$here/telemetry_envelope/target"
cp "$here/telemetry_envelope/target/wasm32-unknown-unknown/release/telemetry_envelope.wasm" "$here/telemetry_envelope.wasm"

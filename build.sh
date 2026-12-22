#!/usr/bin/env bash
# Cross-compile C_A Launcher single-file binaries (runtime embedded).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist
bun build --compile --minify --target=bun-windows-x64 native/launcher.ts --outfile dist/C_A-Launcher-windows-x64.exe
bun build --compile --minify --target=bun-linux-x64 native/launcher.ts --outfile dist/C_A-Launcher-linux-x64
bun build --compile --minify --target=bun-darwin-arm64 native/launcher.ts --outfile dist/C_A-Launcher-macos-arm64
bun build --compile --minify --target=bun-darwin-x64 native/launcher.ts --outfile dist/C_A-Launcher-macos-x64
(cd dist && sha256sum C_A-Launcher-* > SHA256SUMS.txt)
ls -lh dist

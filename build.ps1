# Cross-compile C_A Launcher single-file binaries (runtime embedded).
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force dist | Out-Null
bun build --compile --minify --target=bun-windows-x64 native/launcher.ts --outfile dist/C_A-Launcher-windows-x64.exe
bun build --compile --minify --target=bun-linux-x64 native/launcher.ts --outfile dist/C_A-Launcher-linux-x64
bun build --compile --minify --target=bun-darwin-arm64 native/launcher.ts --outfile dist/C_A-Launcher-macos-arm64
bun build --compile --minify --target=bun-darwin-x64 native/launcher.ts --outfile dist/C_A-Launcher-macos-x64
Get-ChildItem dist

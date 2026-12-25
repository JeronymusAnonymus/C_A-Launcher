#!/bin/sh
# Regenera native/python-win-*.ts: Python portatil Windows x64 com Tkinter,
# embutido no .exe do Launcher. Sem isto, o amigo precisava de ter Python
# instalado (ou o Launcher instalava-o) so para abrir a janela.
#
# Fonte: astral-sh/python-build-standalone, release 20261215,
# cpython-3.13.18 install_only_stripped (inclui pythonw.exe, _tkinter,
# tcl86t/tk86t e os ficheiros de suporte Tcl/Tk). SHA-256 verificado.
# Poda: so o que a janela (gui.py) nao usa — pip/site-packages, idle,
# ensurepip, venv, ssl/sqlite e modulos grandes da stdlib. A licenca do
# Python (LICENSE.txt) fica dentro do zip embutido.
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
URL="https://github.com/astral-sh/python-build-standalone/releases/download/20261215/cpython-3.13.18+20261215-x86_64-pc-windows-msvc-install_only_stripped.tar.gz"
SHA="8eeb270d51cc9cd544cb6c314719f170b251859b61016ec7915494d016ef5932"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
curl -sL -o "$TMP/py.tar.gz" "$URL"
echo "$SHA  $TMP/py.tar.gz" | sha256sum -c -
mkdir "$TMP/x" && tar xzf "$TMP/py.tar.gz" -C "$TMP/x"
cd "$TMP/x/python"
rm -rf include libs Scripts Lib/site-packages Lib/ensurepip Lib/idlelib \
  Lib/venv Lib/pydoc_data Lib/asyncio Lib/email Lib/http Lib/xml \
  Lib/unittest Lib/multiprocessing Lib/lib2to3 Lib/turtledemo \
  DLLs/_test*.pyd DLLs/libcrypto-3-x64.dll DLLs/libssl-3-x64.dll \
  DLLs/_ssl.pyd DLLs/_hashlib.pyd DLLs/sqlite3.dll DLLs/_sqlite3.pyd \
  tcl/tix8.4.3 tcl/nmake tcl/*.lib
find . -name __pycache__ -type d -prune -exec rm -rf {} +
find tcl/tcl8.6/encoding -type f ! -name 'cp1252.enc' \
  ! -name 'iso8859-1.enc' ! -name 'ascii.enc' ! -name 'cp437.enc' -delete
zip -qr -9 "$TMP/python-windows.zip" .
sha256sum "$TMP/python-windows.zip"
python3 - "$TMP/python-windows.zip" "$ROOT/native" <<'PY'
import base64, pathlib, sys
b64 = base64.b64encode(pathlib.Path(sys.argv[1]).read_bytes()).decode()
n = 4
chunk = (len(b64) + n - 1) // n
out = pathlib.Path(sys.argv[2])
for i in range(n):
    part = b64[i * chunk:(i + 1) * chunk]
    lines = [part[j:j + 200] for j in range(0, len(part), 200)]
    body = " +\n  ".join(f'"{l}"' for l in lines)
    (out / f"python-win-{i + 1}.ts").write_text(
        f"// Python 3.13.18 portatil (Windows x64, com Tkinter) embutido, parte {i + 1}/{n}.\n"
        "// Gerado por native/embed-python-windows.sh — nao editar a mao.\n"
        f"export const PY_WIN_B64_{i + 1} =\n  {body};\n")
print("ok", len(b64))
PY

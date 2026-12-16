#!/bin/sh
# Junta a interface do app do tablet em $1 (padrão: android/app/src/main/assets/www).
# Uso: android/montar-www.sh [destino] [zip do pdf.js já baixado]
set -e
W=${1:-android/app/src/main/assets/www}
PDFJS_VER=4.10.38
rm -rf "$W"; mkdir -p "$W"
cp android/www/index.html android/www/setup.html android/www/android.js "$W"/
cp app.js styles.css web.css "$W"/
cp -r fonts "$W"/
cp assets/icon-192.png "$W"/icon-192.png
# leitor de PDF (pdf.js, Mozilla, licença Apache 2.0)
Z=${2:-/tmp/pdfjs.zip}
[ -f "$Z" ] || curl -sSL -o "$Z" "https://github.com/mozilla/pdf.js/releases/download/v$PDFJS_VER/pdfjs-$PDFJS_VER-legacy-dist.zip"
T=$(mktemp -d); unzip -q "$Z" -d "$T"
mkdir -p "$W/pdfjs"
cp -r "$T/build" "$T/web" "$T/LICENSE" "$W/pdfjs/"
rm -f "$W"/pdfjs/build/*.map "$W"/pdfjs/web/*.map "$W"/pdfjs/web/compressed.tracemonkey-pldi-09.pdf "$W"/pdfjs/web/debugger.*
find "$W/pdfjs/web/locale" -mindepth 1 -maxdepth 1 -type d ! -name pt-BR ! -name en-US -exec rm -rf {} +
cp android/www/livro.js "$W/pdfjs/web/livro.js"
sed -i 's#<script src="viewer.mjs" type="module"></script>#<script src="livro.js"></script>\n    <script src="viewer.mjs" type="module"></script>#' "$W/pdfjs/web/viewer.html"
grep -q 'livro.js' "$W/pdfjs/web/viewer.html"
rm -rf "$T"
echo "interface pronta em $W ($(du -sh "$W" | cut -f1))"

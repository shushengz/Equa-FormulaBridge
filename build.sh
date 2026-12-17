#!/bin/bash
# Build Equa.app and the browser page build/Equa.html.
# Usage: ./build.sh [path/to/Equa.app]
set -euo pipefail
cd "$(dirname "$0")"
bundle="${1:-build/Equa.app}"
case "$bundle" in *.app) ;; *) echo "bundle path must end with .app" >&2; exit 1;; esac
# The Command Line Tools SDK matches the Command Line Tools compiler; set SDK= to override.
sdk="${SDK:-/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk}"
[ -d "$sdk" ] || sdk="$(xcrun --sdk macosx --show-sdk-path)"
app="$bundle/Contents"
rm -rf "$bundle"
mkdir -p "$app/MacOS" "$app/Resources/zh-Hans.lproj" "$app/Resources/en.lproj" build
html=build/Equa.html
{
 sed '/<!--scripts-->/,$d' src/index.html
 for file in config mml-svg jszip.min mtef math doc encode wmf roundtrip clipboard ui palette single history cli; do
    echo '<script>'
    cat "src/$file.js"
    echo
    echo '</script>'
 done
 echo '</html>'
} > "$html"
cp "$html" "$app/Resources/index.html"
cp src/MathJax-LICENSE.txt src/JSZip-LICENSE.md LICENSE skills/equa/SKILL.md "$app/Resources/"
cp src/Info.plist "$app/"
cp src/zh-Hans.InfoPlist.strings "$app/Resources/zh-Hans.lproj/InfoPlist.strings"
printf '"CFBundleName" = "Equa";\n"CFBundleDisplayName" = "Equa";\n' > "$app/Resources/en.lproj/InfoPlist.strings"
work=$(mktemp -d "${TMPDIR:-/tmp}/Equa.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
swiftc -sdk "$sdk" packaging/Artwork.swift -o "$work/artwork"
"$work/artwork" "$work" "$(plutil -extract CFBundleShortVersionString raw src/Info.plist)"
iconutil -c icns "$work/AppIcon.iconset" -o "$app/Resources/AppIcon.icns"
swiftc -sdk "$sdk" -O -target arm64-apple-macosx13.0 src/main.swift src/Pasteboard.swift src/Headless.swift -o "$app/MacOS/Equa"
codesign -s - --force "$bundle"

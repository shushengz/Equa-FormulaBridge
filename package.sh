#!/bin/bash
# Build dist/Equa-<version>.dmg. Needs Python with dmgbuild (1.6.7 on Python 3.10, or 2.0.0 on 3.11+).
set -euo pipefail
cd "$(dirname "$0")"
python="${PYTHON:-python3}"
"$python" -c 'import dmgbuild'
sdk="${SDK:-/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk}"
[ -d "$sdk" ] || sdk="$(xcrun --sdk macosx --show-sdk-path)"
work=$(mktemp -d "${TMPDIR:-/tmp}/Equa.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
./build.sh "$work/Equa.app"
version=$(plutil -extract CFBundleShortVersionString raw src/Info.plist)
swiftc -sdk "$sdk" packaging/Artwork.swift -o "$work/artwork"
"$work/artwork" "$work" "$version"
codesign --verify --deep --strict "$work/Equa.app"
"$python" -m dmgbuild -s packaging/dmg.py -D "root=$work" "Equa $version" "$work/Equa.dmg"
hdiutil verify "$work/Equa.dmg"
mkdir -p dist
mv "$work/Equa.dmg" "dist/Equa-$version.dmg"
echo "dist/Equa-$version.dmg"

#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
run() { build/ridgeline -o "$out/$1" $2; }

run terrain.tif "grid tiff examples/spur.asc --projected 32632"
tiffinfo -D "$out/terrain.tif" | grep -q "Image Width: 9 Image Length: 7"

run relief.png "draw relief examples/spur.asc"
run relief.ppm "draw ppm examples/spur.asc"
test "$(magick identify -format '%m %wx%h' "$out/relief.png")" = "PNG 9x7"
test "$(magick compare -metric AE "$out/relief.png" "$out/relief.ppm" null: 2>&1 | cut -d' ' -f1)" = 0

run sheet.svg "draw island"
run sky.svg "sun chart examples/knoll.asc 3,3 --eye 1.7 --latitude 55"
for drawing in sheet sky; do
    xmllint --noout "$out/$drawing.svg"
    rsvg-convert "$out/$drawing.svg" -o "$out/$drawing.png"
done
test "$(magick identify -format '%wx%h' "$out/sheet.png")" = 1200x1004
test "$(magick identify -format '%wx%h' "$out/sky.png")" = 1120x800

echo "libtiff, ImageMagick, libxml2 and librsvg read every exported file."

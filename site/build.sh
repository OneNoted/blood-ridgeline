#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=build/site
rm -rf "$out"
mkdir -p "$out/map" "$out/expedition"
cp build/ridgeline.wasm web/ridgeline.js site/*.html site/*.css site/*.js site/*.svg site/*.png site/*.jpg site/*.webp site/*.woff2 site/sitemap.xml "$out/"
build/ridgeline island grid bed -o "$out/gannet.asc"
build/ridgeline island places -o "$out/places.json"

home='<a href="../" title="About Ridgeline" aria-label="About Ridgeline" style="color: inherit">'
publish() {
    build/ridgeline atlas "$1" | sed \
        -e "s|img-src data: blob:|img-src 'self' data: blob:|" \
        -e "s|<title>Terrain survey</title>|$(sed 's/[&|\\]/\\&/g' "site/$2.head")|" \
        -e 's|>Terrain survey</h1>|>Gannet Reach</h1>|' \
        -e "/<div class=\"identity\">/ s|\$|$home|" \
        -e "/<div class=\"heading\">/ s|\$|$home|" \
        -e '/class="seal"/,/<\/svg>/ s|</svg>|&</a>|' \
        -e '/class="mountains"/,/<\/svg>/ s|</svg>|&</a>|' > "$out/$2/index.html"
}
publish island map
publish expedition expedition
chmod -R a+rX "$out"

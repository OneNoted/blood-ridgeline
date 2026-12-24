#!/bin/sh
set -eu
cd "$(dirname "$0")"
echo "namespace atlas"
for file in panel.html field.css model.js atlas.js workbench.js scene.html scene.css project.js renderer.js scene.js; do
    name=$(echo "$file" | tr 'a-z.' 'A-Z_')
    printf '\npriv const %s: str = r###"%s"###\n' "$name" "$(cat "$file")"
done

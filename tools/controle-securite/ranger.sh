#!/bin/sh
# Range les preuves de ce passage dans une branche à part, avec des images seulement. Jamais fusionnée.
set -e
cd "$1"; [ -n "$(ls -A .)" ] || { echo "rien à ranger"; exit 0; }
git init -q -b "$2"; git config user.name "github-actions[bot]"; git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add -A; git commit -q -m "Preuves de contrôle : $2"
git push "https://x-access-token:${JETON}@github.com/${GITHUB_REPOSITORY}.git" "$2"

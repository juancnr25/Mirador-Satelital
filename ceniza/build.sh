#!/bin/sh
# Arma dist/: la página, los íconos y el juego empaquetado con Three.js (funciona sin conexión).
set -e
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist
npx esbuild src/game.js --bundle --minify --format=iife --target=es2020,safari15 --outfile=dist/game.js --legal-comments=none
cp -r web/* dist/

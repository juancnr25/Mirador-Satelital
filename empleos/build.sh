#!/bin/sh
# Arma dist/: la página, los íconos y app.js empaquetado (funciona sin conexión).
set -e
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist
npx esbuild src/main.js --bundle --minify --format=iife --target=es2020,safari15 --outfile=dist/app.js --legal-comments=none
cp -r web/* dist/

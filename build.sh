#!/bin/sh
set -e
rm -rf dist && mkdir -p dist
npx esbuild src/main.js --bundle --minify --format=iife --target=es2020,safari15 --outfile=dist/app.js --legal-comments=none
cp -r public/* dist/

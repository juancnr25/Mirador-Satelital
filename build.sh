#!/bin/sh
set -e
rm -rf dist && mkdir -p dist
npx esbuild src/main.js --bundle --minify --format=iife --target=es2020,safari15 --outfile=dist/app.js --legal-comments=none
cp -r public/* dist/
# Motor de IA (ONNX Runtime Web, solo WebAssembly). El .mjs se copia como .js
# para que el WebView de Android lo sirva con tipo JavaScript.
mkdir -p dist/ort
cp node_modules/onnxruntime-web/dist/ort.wasm.min.js dist/ort/
cp node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm dist/ort/
cp node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs dist/ort/ort-wasm-simd-threaded.js
rm -f dist/models/sen2sr_test_*.bin dist/models/export.log

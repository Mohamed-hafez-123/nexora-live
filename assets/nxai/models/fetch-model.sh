#!/usr/bin/env bash
# يحمّل ملفات التمثيل العصبي إلى assets/nxai/ (محليًا، بلا CDN وقت التشغيل)
# التشغيل من جذر المستودع: bash assets/nxai/models/fetch-model.sh
set -e
BASE="$(cd "$(dirname "$0")" && pwd)"
VENDOR="$BASE/vendor"; MODELS="$BASE/models/minilm"
mkdir -p "$VENDOR" "$MODELS"

echo "== transformers.js (0.65MB)"
curl -fL -o "$VENDOR/transformers.min.js" \
  https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0/dist/transformers.min.js
curl -fL -o "$VENDOR/ort-wasm-simd-threaded.jsep.mjs" \
  https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0/dist/ort-wasm-simd-threaded.jsep.mjs

echo "== onnxruntime wasm (asyncify، اللي embed.js بيستخدمه)"
curl -fL -o "$VENDOR/ort-wasm-simd-threaded.asyncify.mjs" \
  https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0/dist/ort-wasm-simd-threaded.asyncify.mjs
curl -fL -o "$VENDOR/ort-wasm-simd-threaded.asyncify.wasm" \
  https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0/dist/ort-wasm-simd-threaded.asyncify.wasm

echo "== MiniLM-L6 q8 (22.97MB) + tokenizer"
M=https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main
curl -fL -o "$MODELS/model_quantized.onnx" "$M/onnx/model_quantized.onnx"
curl -fL -o "$MODELS/tokenizer.json"      "$M/tokenizer.json"
curl -fL -o "$MODELS/config.json"         "$M/config.json"

echo "== تم. الحجم الكلي:"
du -sh "$VENDOR" "$MODELS"

# النموذج العصبي (اختياري)

غير مضمّن افتراضيًا. الحجم الكلي المحسوب:

| الملف | الحجم |
|---|---|
| transformers.min.js | 0.65 MB |
| ort-wasm-simd-threaded.jsep.mjs | 0.05 MB |
| ort-wasm-simd-threaded.wasm (بدون WebGPU) | 14.85 MB |
| model_quantized.onnx (MiniLM-L6 q8) | 22.97 MB |
| tokenizer.json + config.json | 0.71 MB |
| **الإجمالي** | **≈ 39.2 MB** |

بدائل أخف:
- paraphrase-MiniLM-L3-v2 q8 (17.45 MB) → إجمالي ≈ 33.7 MB.
- نسخة ORT مع WebGPU (jsep wasm 29.5 MB) → إجمالي ≈ 53.9 MB، أسرع على الأجهزة القوية.

بدون هذه الملفات يعمل التمثيل اللفظي (TF-IDF) كما هو، والواجهة تقول ذلك صراحة.

للتضمين: `bash assets/nxai/models/fetch-model.sh` ثم أعد النشر.

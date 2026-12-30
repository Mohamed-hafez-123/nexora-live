# مجلد الموديلات

**مفيش موديل مضمّن في هذه النسخة.** القرار مبني على قياس: قاموس المصطلحات العربي↔الإنجليزي
(`../glossary.js`، 5.7 كيلوبايت) حقّق 6/6 على أسئلة عربية وكود إنجليزي، بينما موديل
multilingual بحجم 156 ميجا حقّق 3/6. فالموديل مش مستخدم ومش محمول.

## لو حبيت تضيف موديل عصبي محليًا

> **مفيش محرك ORT مضمّن كمان**: مجلد `vendor/` (transformers.js + ORT wasm، 29 ميجا) اتشال مع الموديل.
> لو رجّعت الموديل، لازم ترجّع معاه من `fetch-model.sh` الملفات دي في `vendor/`:
> `transformers.min.js`، `ort-wasm-simd-threaded.asyncify.mjs`، `ort-wasm-simd-threaded.asyncify.wasm`.
> وبعدها غيّر `NBUNDLED = false` في `embed.js` إلى `true`.

1. شغّل: `bash assets/nxai/models/fetch-model.sh` (بينزّل ملفات MiniLM الإنجليزية في `models/minilm/`).
2. الملفات المطلوبة: `config.json`، `tokenizer.json`، `tokenizer_config.json`،
   `special_tokens_map.json`، `vocab.txt`، و`onnx/model_quantized.onnx`.
3. المسار لازم يكون نسبيًا: `assets/nxai/models/` (embed.js بيضبطه).
4. الكود بيحمّل عند أول استخدام فقط ويحفظ في Cache Storage باسم `nxai-models-v1`.
5. من غير الملفات دي: المسار العصبي بيقول «غير مضمّن» والممشى اللفظي + القاموس شغالين عادي.

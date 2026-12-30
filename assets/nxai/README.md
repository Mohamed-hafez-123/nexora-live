# nxai — مساحة AI Engineering داخل نيكسورا

## التركيب
أضف سطرًا واحدًا قبل `</body>` في `index.html`:
```html
<script src="assets/nxai/core.js" defer></script>
```
ثم انشر مجلد `assets/nxai/` كما هو.

## البنية
- `core.js` نواة: سجل، أحداث، تخزين، سياسة، تدقيق، تحميل كسول.
- `ui.js` زر الدخول، اللوحة، التنقل بين 17 قسمًا.
- `ui/nxai.css` أنماط مقيّدة ببادئة `.nxai-`.
- محركات: `llm.js`، `tokenizer.js`، `dataset.js`، `embed.js`، `vector.js`، `train.js`، `eval.js`، `agents.js`، `security.js`، `remote.js`، `mcp.js`.
- أقسام الواجهة: `sections-a.js`، `sections-b.js`، `sections-c.js`.
- `mlp-worker.js` تدريب الشبكة العصبية في Worker معزول.
- `models/` ملفات النموذج العصبي الاختياري (غير مضمّنة) + `fetch-model.sh`.

## ما يعمل فعليًا بلا خدمة خارجية
Tokenizer BPE، تقطيع، TF-IDF embeddings، فهرس متجهات في IndexedDB، تدريب انحدار/تصنيف/K-Means، **شبكة عصبية MLP عبر TF.js في Worker**، كمّية int8، تقييم، فحص أسرار، تدقيق، تحليل صور، وكيل بأدوات (يحتاج مزوّد LLM)، **مساعد ببث SSE وزر إيقاف وإدخال الرد في الكود**، والإدخال يكتب في محرر Monaco الفعّال لو شغال وإلا في `#ta`، ويستخرج الكود من الكتلة المسوّرة تلقائيًا.

## ما يحتاج خدمة أو مفتاحًا (معلن بصراحة في الواجهة)
LLM سحابي (مفتاح أو الخدمة المجانية)، Hugging Face (شبكة)، PyTorch/JAX/ONNX، Fine-tuning/LoRA، Serving، MCP/A2A، Remote Runtime.

## التخزين
`localStorage` ببادئة `nxai:`، وIndexedDB باسم `nxai-store` (مخزنان: kv و vectors).

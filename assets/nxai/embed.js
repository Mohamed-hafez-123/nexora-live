/* Nexora AI Engineering — تمثيل نصي محلي (TF-IDF hashing) */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  var DIM = 256;

  function words(text) {
    var s = String(text || "");
    s = s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-./\\:(){}\[\],;=+*<>|!?"'`]/g, " ");
    var m = s.toLowerCase().match(/[\u0600-\u06FF]{2,}|[a-z0-9]{2,}/g) || [];
    return m;
  }

  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h) % DIM;
  }

  function buildIDF(texts) {
    var df = new Map(), N = texts.length || 1;
    texts.forEach(function (t) {
      var seen = new Set(words(t));
      seen.forEach(function (w) { df.set(w, (df.get(w) || 0) + 1); });
    });
    var idf = {};
    df.forEach(function (n, w) { idf[w] = Math.log((1 + N) / (1 + n)) + 1; });
    return idf;
  }

  function encodeWith(text, idf) {
    var tf = new Map();
    words(text).forEach(function (w) { tf.set(w, (tf.get(w) || 0) + 1); });
    var v = new Float32Array(DIM);
    tf.forEach(function (n, w) {
      var weight = (1 + Math.log(n)) * (idf && idf[w] ? idf[w] : 1);
      v[hash(w)] += weight;
    });
    var norm = 0;
    for (var i = 0; i < DIM; i++) norm += v[i] * v[i];
    norm = Math.sqrt(norm) || 1;
    for (var j = 0; j < DIM; j++) v[j] /= norm;
    return v;
  }

  function cosine(a, b) {
    var s = 0, na = 0, nb = 0;
    for (var i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
    var d = Math.sqrt(na) * Math.sqrt(nb);
    return d ? s / d : 0;
  }

  function chunk(text, opts) {
    opts = opts || {};
    var size = opts.chunkSize || 900, overlap = opts.overlap || 120;
    var src = String(text || "");
    if (!src.trim()) return [];
    var out = [], start = 0, guard = 0;
    while (start < src.length && guard++ < 20000) {
      var end = Math.min(src.length, start + size);
      if (end < src.length) {
        var nl = src.lastIndexOf("\n", end);
        if (nl > start + size * 0.5) end = nl;
      }
      var piece = src.slice(start, end);
      out.push({ start: start, end: end, text: piece });
      if (end >= src.length) break;
      start = Math.max(end - overlap, start + 1);
    }
    return out;
  }

  /* ---------- المسار العصبي: تنزيل كسول + كاش محلي + تقدّم ---------- */
  var NMODEL = "minilm", NDIM = 384, NCACHE = "nxai-models-v1";
  /* مفيش موديل ولا محرك ORT مضمّن في هذه النسخة (قرار مبني على قياس: القاموس 6/6 بلا تنزيل) */
  var NBUNDLED = false;
  var nState = { status: "unknown", pipe: null, mod: null, error: "", progress: 0, label: "", bytes: 0 };
  function nBase() { return new URL(NX.base + "models/minilm/", location.href).href; }
  function vBase() { return new URL(NX.base + "vendor/", location.href).href; }

  function nFiles() {
    return [
      { u: nBase() + "config.json", size: 650, label: "config" },
      { u: nBase() + "tokenizer_config.json", size: 1256, label: "tokenizer_config" },
      { u: nBase() + "special_tokens_map.json", size: 125, label: "tokens_map" },
      { u: nBase() + "vocab.txt", size: 232240, label: "vocab" },
      { u: nBase() + "tokenizer.json", size: 711661, label: "tokenizer" },
      { u: nBase() + "onnx/model_quantized.onnx", size: 22972370, label: "model" },
      { u: vBase() + "ort-wasm-simd-threaded.asyncify.wasm", size: 28747738, label: "engine" }
    ];
  }
  function nTotal() { return nFiles().reduce(function (a, f) { return a + f.size; }, 0); }

  function nProbe() {
    if (!NBUNDLED) { nState.status = "missing"; return Promise.resolve(false); }
    return fetch(nBase() + "config.json", { method: "GET", cache: "no-store" })
      .then(function (r) { nState.status = r.ok ? "ready" : "missing"; return r.ok; })
      .catch(function () { nState.status = "missing"; return false; });
  }

  function nCached() {
    if (!NBUNDLED) return Promise.resolve(0);
    if (!window.caches) return Promise.resolve(0);
    return caches.open(NCACHE).then(function (c) {
      return Promise.all(nFiles().map(function (f) {
        return c.match(f.u).then(function (m) { return m ? f.size : 0; });
      })).then(function (a) { return a.reduce(function (x, y) { return x + y; }, 0); });
    }).catch(function () { return 0; });
  }

  function nEnsure(onProgress) {
    var files = nFiles(), total = nTotal(), done = 0;
    if (!window.caches) return Promise.reject(new Error("Cache Storage غير متاح في هذا المتصفح"));
    return caches.open(NCACHE).then(function (c) {
      var chain = Promise.resolve();
      files.forEach(function (f) {
        chain = chain.then(function () {
          return c.match(f.u).then(function (hit) {
            if (hit) { done += f.size; nState.progress = done / total; if (onProgress) onProgress({ label: f.label, cached: true, done: done, total: total }); return; }
            return fetch(f.u).then(function (res) {
              if (!res.ok) throw new Error("تعذر تنزيل " + f.label + " (HTTP " + res.status + ")");
              var len = Number(res.headers.get("content-length")) || f.size;
              if (!res.body || !res.body.getReader) {
                return res.blob().then(function (b) { return c.put(f.u, new Response(b)); }).then(function () {
                  done += f.size; nState.progress = done / total;
                  if (onProgress) onProgress({ label: f.label, done: done, total: total, got: f.size, part: f.size });
                });
              }
              var reader = res.body.getReader(), chunks = [], got = 0;
              function pump() {
                return reader.read().then(function (r) {
                  if (r.done) {
                    var blob = new Blob(chunks, { type: "application/octet-stream" });
                    return c.put(f.u, new Response(blob)).then(function () {
                      done += f.size; nState.progress = done / total;
                      if (onProgress) onProgress({ label: f.label, done: done, total: total, got: f.size, part: f.size });
                    });
                  }
                  chunks.push(r.value); got += r.value.length;
                  nState.progress = (done + got) / total; nState.label = f.label;
                  if (onProgress) onProgress({ label: f.label, done: done + got, total: total, got: got, part: len });
                  return pump();
                });
              }
              return pump();
            });
          });
        });
      });
      return chain;
    });
  }

  function nLoad(onProgress) {
    if (!NBUNDLED) {
      nState.status = "missing";
      return Promise.reject(new Error("الموديل العصبي غير مضمّن في هذه النسخة. العربي مغطّى بقاموس المصطلحات؛ ولو حبيت تضيف موديلًا اتبع models/README.md"));
    }
    if (nState.pipe) return Promise.resolve(nState.pipe);
    if (nState.loading) return nState.loading;
    nState.status = "loading";
    nState.loading = nEnsure(onProgress).then(function () {
      return import(vBase() + "transformers.min.js");   /* غير قابل للوصول: NBUNDLED=false */
    }).then(function (mod) {
      nState.mod = mod;
      mod.env.allowRemoteModels = false;
      mod.env.allowLocalModels = true;
      // لازم مسار نسبي: pathJoin في المكتبة بيكسر الروابط المطلقة
      mod.env.localModelPath = "assets/nxai/models/";
      if (mod.env.backends && mod.env.backends.onnx && mod.env.backends.onnx.wasm) {
        mod.env.backends.onnx.wasm.wasmPaths = vBase();   // مطلق: ORT بيعمل import() للمسار
      }
      // يخدم من Cache Storage أولًا (تنزيل مرة واحدة)
      mod.env.fetch = function (u, opts) {
        var abs;
        try { abs = new URL(String(u), location.href).href; } catch (e) { return fetch(u, opts); }
        return caches.open(NCACHE).then(function (c) {
          return c.match(abs);
        }).then(function (hit) {
          if (hit) return hit;
          return fetch(u, opts);
        }).catch(function () { return fetch(u, opts); });
      };
      return mod.pipeline("feature-extraction", NMODEL, { dtype: "q8" });
    }).then(function (pipe) {
      nState.pipe = pipe; nState.status = "ready"; nState.progress = 1;
      NX.emit("embed:neural-ready", { model: NMODEL });
      return pipe;
    }).catch(function (e) {
      nState.status = "error"; nState.error = String((e && e.message) || e);
      nState.loading = null;
      throw new Error("تعذر تحميل النموذج العصبي — " + nState.error);
    });
    return nState.loading;
  }

  function nEncode(texts) {
    return nLoad().then(function (pipe) {
      return pipe(texts, { pooling: "mean", normalize: true });
    }).then(function (out) {
      var dim = out.dims[out.dims.length - 1];
      var data = out.data, vecs = [];
      for (var i = 0; i < texts.length; i++) vecs.push(data.slice(i * dim, (i + 1) * dim));
      return vecs;
    });
  }

  NX.embed = {
    DIM: DIM,
    words: words,
    buildIDF: buildIDF,
    encode: function (text, idf) { return encodeWith(text, idf || null); },
    encodeMany: function (texts, idf) { return texts.map(function (t) { return encodeWith(t, idf); }); },
    cosine: cosine,
    chunk: chunk,
    modelName: "nxai-tfidf-hash-256",
    /* وصف صادق: ليس نموذجًا عصبيًا */
    describe: function () {
      return "تمثيل لفظي محلي TF-IDF مع Hashing إلى 256 بُعد. يشتغل بلا إنترنت وبلا تنزيل نموذج، " +
             "ودقته جيدة للبحث في الكود والنصوص، لكنه ليس Embedding عصبيًا. المسار العصبي (ONNX) موثّق في التقرير كمرحلة تالية.";
    }
  };
  NX.embed.neural = {
    model: NMODEL, dim: NDIM,
    state: function () { return { status: nState.status, error: nState.error, model: NMODEL, dim: NDIM }; },
    probe: nProbe, load: nLoad, encode: nEncode
  };

  NX.embed.mode = function () { return NX.ls.get("embedMode", "lexical"); };
  NX.embed.setMode = function (m) { NX.ls.set("embedMode", m); NX.emit("embed:mode", m); return m; };
  NX.embed.encodeAsync = function (texts, idf, model) {
    if (model === "neural") return nEncode(texts);
    return Promise.resolve(texts.map(function (t) { return encodeWith(t, idf || null); }));
  };

  NX.embed.neural = {
    model: NMODEL, dim: NDIM,
    state: function () {
      return { status: nState.status, error: nState.error, progress: nState.progress,
               label: nState.label, bytes: nTotal(), model: NMODEL, dim: NDIM };
    },
    totalBytes: nTotal,
    cachedBytes: nCached,
    probe: nProbe, load: nLoad, encode: nEncode,
    clearCache: function () {
      return (window.caches ? caches.delete(NCACHE) : Promise.resolve(false)).then(function () {
        nState.pipe = null; nState.loading = null; nState.status = "unknown"; nState.progress = 0;
        return true;
      });
    }
  };
  NX.embed.mode = function () { return NX.ls.get("embedMode", "lexical"); };
  NX.embed.setMode = function (m) { NX.ls.set("embedMode", m); NX.emit("embed:mode", m); return m; };
  NX.embed.encodeAsync = function (texts, idf, model) {
    if (model === "neural") return nEncode(texts);
    return Promise.resolve(texts.map(function (t) { return encodeWith(t, idf || null); }));
  };

  NX.define("embed", NX.embed);
})();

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

  /* ---------- المسار العصبي (اختياري، ملفات محلية فقط، بلا CDN) ---------- */
  var NMODEL = "minilm", NDIM = 384;
  var nState = { status: "unknown", pipe: null, mod: null, error: "" };
  function nBase() { return new URL(NX.base + "models/minilm/", location.href).href; }
  function vBase() { return new URL(NX.base + "vendor/", location.href).href; }

  function nProbe() {
    return fetch(nBase() + "config.json", { method: "GET", cache: "no-store" })
      .then(function (r) { nState.status = r.ok ? "ready" : "missing"; return r.ok; })
      .catch(function () { nState.status = "missing"; return false; });
  }

  function nLoad() {
    if (nState.pipe) return Promise.resolve(nState.pipe);
    if (nState.loading) return nState.loading;
    nState.loading = import(vBase() + "transformers.min.js").then(function (mod) {
      nState.mod = mod;
      mod.env.allowRemoteModels = false;
      mod.env.allowLocalModels = true;
      mod.env.localModelPath = new URL(NX.base + "models/", location.href).href;
      if (mod.env.backends && mod.env.backends.onnx && mod.env.backends.onnx.wasm) {
        mod.env.backends.onnx.wasm.wasmPaths = vBase();
      }
      return mod.pipeline("feature-extraction", NMODEL, { dtype: "q8" });
    }).then(function (pipe) {
      nState.pipe = pipe; nState.status = "ready";
      NX.emit("embed:neural-ready", { model: NMODEL });
      return pipe;
    }).catch(function (e) {
      nState.status = "error"; nState.error = String((e && e.message) || e);
      nState.loading = null;
      throw new Error("تعذر تحميل النموذج العصبي: " + nState.error);
    });
    return nState.loading;
  }

  function nEncode(texts) {
    return nLoad().then(function (pipe) {
      return pipe(texts, { pooling: "mean", normalize: true });
    }).then(function (out) {
      var dim = out.dims[out.dims.length - 1];
      var data = out.data;
      var vecs = [];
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

  NX.define("embed", NX.embed);
})();

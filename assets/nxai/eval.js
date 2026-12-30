/* Nexora AI Engineering — تقييم وقياس */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  function normalize(s) {
    return String(s || "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
  }
  function similar(a, b) {
    a = normalize(a); b = normalize(b);
    if (!a || !b) return 0;
    if (a === b) return 1;
    var A = new Set(a.split(" ")), B = new Set(b.split(" "));
    var inter = 0; A.forEach(function (w) { if (B.has(w)) inter++; });
    return inter / (A.size + B.size - inter || 1);
  }

  function save(name, result) {
    var all = NX.ls.get("evals", []);
    all.unshift({ name: name, at: Date.now(), result: result });
    if (all.length > 50) all.length = 50;
    NX.ls.set("evals", all);
    NX.emit("eval", { name: name });
    return all[0];
  }

  /* تقييم نموذج تصنيف/انحدار محفوظ على مجموعة بيانات */
  function modelEval(modelName, ds, opts) {
    return Promise.all([NX.train.getModel(modelName), NX.dataset.get(ds)]).then(function (r) {
      var rec = r[0], data = r[1];
      if (!rec) throw new Error("النموذج غير موجود");
      if (!data) throw new Error("البيانات غير موجودة");
      opts = opts || {};
      var target = opts.target || data.header[data.header.length - 1];
      var mat = NX.dataset.toMatrix(data, opts.features, target);
      if (!mat.X.length) throw new Error("لا توجد صفوف صالحة");
      var p = rec.params;
      var pred, met;
      if (rec.kind === "linreg") {
        var sc = p.scaler || { mean: [], std: [] };
        pred = mat.X.map(function (row) {
          var v = p.b || 0;
          for (var j = 0; j < row.length; j++) v += (p.w[j] || 0) * ((row[j] - sc.mean[j]) / (sc.std[j] || 1));
          return v;
        });
        met = NX.train.metricsReg(mat.y, pred);
      } else if (rec.kind === "logreg") {
        var sc2 = p.scaler || { mean: [], std: [] };
        pred = mat.X.map(function (row) {
          var z = p.b || 0;
          for (var j = 0; j < row.length; j++) z += (p.w[j] || 0) * ((row[j] - sc2.mean[j]) / (sc2.std[j] || 1));
          return 1 / (1 + Math.exp(-z)) >= 0.5 ? 1 : 0;
        });
        met = NX.train.metricsCls(mat.y.map(function (v) { return v > 0 ? 1 : 0; }), pred);
      } else {
        throw new Error("نوع النموذج غير مدعوم في التقييم المباشر");
      }
      return save("model:" + modelName, { kind: "model", model: modelName, dataset: ds, metrics: met });
    });
  }

  /* تقييم LLM على أزواج سؤال/إجابة متوقعة */
  function llmEval(cases, opts) {
    opts = opts || {};
    var out = [], i = 0;
    function next() {
      if (i >= cases.length) {
        var scores = out.map(function (o) { return o.score; });
        var avg = scores.reduce(function (a, b) { return a + b; }, 0) / (scores.length || 1);
        var res = { kind: "llm", n: out.length, avg: +avg.toFixed(4),
          exact: out.filter(function (o) { return o.score === 1; }).length,
          errors: out.filter(function (o) { return /^ERR:/.test(String(o.got)); }).length,
          avgMs: Math.round(out.reduce(function (a, o) { return a + o.ms; }, 0) / (out.length || 1)),
          items: out };
        var rec = save(opts.name || "llm-eval", res);
        res.savedAt = rec && rec.at;
        return res;
      }
      var c = cases[i++], t0 = Date.now();
      return NX.llm.chat({
        messages: [{ role: "system", content: opts.system || "أجب بإجابة قصيرة ومباشرة." },
                   { role: "user", content: c.q }],
        provider: opts.provider, model: opts.model, maxTokens: 300, temperature: 0
      }).then(function (r) {
        out.push({ q: c.q, expected: c.a, got: r.text, score: +similar(r.text, c.a).toFixed(3), ms: Date.now() - t0 });
        return next();
      }).catch(function (e) {
        out.push({ q: c.q, expected: c.a, got: "ERR: " + e.message, score: 0, ms: Date.now() - t0 });
        return next();
      });
    }
    return next();
  }

  NX.eval = {
    similar: similar, save: save, modelEval: modelEval, llmEval: llmEval,
    list: function () { return NX.ls.get("evals", []); },
    clear: function () { NX.ls.set("evals", []); },
    parseCases: function (text) {
      return String(text || "").split(/\n/).map(function (l) {
        var p = l.split("|");
        if (p.length < 2) return null;
        return { q: p[0].trim(), a: p.slice(1).join("|").trim() };
      }).filter(Boolean);
    }
  };
  NX.define("eval", NX.eval);
})();

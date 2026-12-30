/* Nexora AI Engineering — فهرس متجهات محلي في IndexedDB */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  function key(name) { return "vec:" + name; }

  function create(name) {
    return NX.idb.put("vectors", key(name), { name: name, dim: NX.embed.DIM, idf: {}, items: [], createdAt: Date.now() })
      .then(function () { return true; });
  }

  function load(name) { return NX.idb.get("vectors", key(name)); }

  function upsert(name, items, idf) {
    return load(name).then(function (idx) {
      if (!idx) idx = { name: name, dim: NX.embed.DIM, idf: {}, items: [], createdAt: Date.now() };
      if (idf) idx.idf = idf;
      var map = new Map(idx.items.map(function (it) { return [it.id, it]; }));
      items.forEach(function (it) { map.set(it.id, it); });
      idx.items = Array.from(map.values());
      idx.updatedAt = Date.now();
      return NX.idb.put("vectors", key(name), idx).then(function () {
        return { count: idx.items.length, dim: idx.dim };
      });
    });
  }

  function query(name, text, k) {
    return load(name).then(function (idx) {
      if (!idx || !idx.items.length) return [];
      var q = NX.embed.encode(text, idx.idf);
      var scored = idx.items.map(function (it) {
        var v = it.vec;
        if (!(v instanceof Float32Array)) v = new Float32Array(v);
        return { id: it.id, score: NX.embed.cosine(q, v), meta: it.meta || {} };
      });
      scored.sort(function (a, b) { return b.score - a.score; });
      return scored.slice(0, k || 8);
    });
  }

  function build(name, docs, opts) {
    return NX.need(["embed"]).then(function () { return build2(name, docs, opts); });
  }
  function build2(name, docs, opts) {
    opts = opts || {};
    var model = opts.model || "lexical";
    var texts = docs.map(function (d) {
      if (!opts.augment) return d.text;
      var extra = [(d.meta && d.meta.file) || "", d.id || ""].filter(Boolean).join(" ");
      return extra ? (d.text + "\n" + extra) : d.text;
    });
    var idf = model === "neural" ? {} : NX.embed.buildIDF(texts);
    return NX.embed.encodeAsync(texts, idf, model).then(function (vecs) {
      var items = docs.map(function (d, i) { return { id: d.id, vec: vecs[i], meta: d.meta || {} }; });
      return NX.idb.put("vectors", key(name), {
        name: name, dim: model === "neural" ? NX.embed.neural.dim : NX.embed.DIM,
        idf: idf, model: model, items: items, createdAt: Date.now(), updatedAt: Date.now()
      }).then(function () { return { count: items.length, dim: model === "neural" ? NX.embed.neural.dim : NX.embed.DIM, model: model }; });
    });
  }

  function query2(name, text, k) {
    return NX.need(["embed"]).then(function () { return load(name); }).then(function (idx) {
      if (!idx || !idx.items.length) return [];
      var model = idx.model || "lexical";
      return NX.embed.encodeAsync([text], idx.idf, model).then(function (vecs) {
        var q = vecs[0];
        var scored = idx.items.map(function (it) {
          var v = it.vec;
          if (!(v instanceof Float32Array)) v = new Float32Array(v);
          return { id: it.id, score: NX.embed.cosine(q, v), meta: it.meta || {} };
        });
        scored.sort(function (a, b) { return b.score - a.score; });
        return scored.slice(0, k || 8);
      });
    });
  }

  /* استعلام موسّع بقاموس المصطلحات العربي↔الإنجليزي (بلا أي تنزيل) */
  function querySmart(name, text, k) {
    return NX.need(["glossary", "embed"]).then(function () { return load(name); }).then(function (idx) {
      if (!idx || !idx.items.length) return [];
      var g = NX.glossary.expand(text);
      var model = idx.model || "lexical";
      return NX.embed.encodeAsync([g.text], idx.idf, model).then(function (vecs) {
        var q = vecs[0];
        var scored = idx.items.map(function (it) {
          var v = it.vec;
          if (!(v instanceof Float32Array)) v = new Float32Array(v);
          return { id: it.id, score: NX.embed.cosine(q, v), meta: it.meta || {}, expanded: g.terms };
        });
        scored.sort(function (a, b) { return b.score - a.score; });
        return scored.slice(0, k || 8);
      });
    });
  }

  NX.vector = {
    create: create, load: load, upsert: upsert, query: query2, build: build, querySmart: querySmart,
    list: function () {
      return NX.idb.keys("vectors").then(function (ks) {
        return Promise.all(ks.map(function (k) {
          return NX.idb.get("vectors", k).then(function (v) {
            return v ? { name: v.name, count: (v.items || []).length, dim: v.dim, updatedAt: v.updatedAt || v.createdAt } : null;
          });
        })).then(function (a) { return a.filter(Boolean); });
      });
    },
    drop: function (name) { return NX.idb.del("vectors", key(name)); },
  };
  NX.define("vector", NX.vector);
})();

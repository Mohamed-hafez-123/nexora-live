/* Nexora AI Engineering — Tokenizer BPE محلي (تدريب وتقطيع حقيقي) */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  var WORD = /[\u0600-\u06FF]+|[A-Za-z]+|[0-9]+|[^\s]/g;

  function pretok(text) {
    return String(text || "").match(WORD) || [];
  }

  function train(text, opts) {
    opts = opts || {};
    var vocabSize = Math.max(64, Math.min(8000, opts.vocabSize || 512));
    var sample = String(text || "").slice(0, opts.maxChars || 400000);
    var words = pretok(sample);
    if (!words.length) throw new Error("لا يوجد نص للتدريب");

    var vocab = {};
    var seqs = [];
    words.forEach(function (w) {
      var chars = Array.from(w);
      chars.forEach(function (c) { vocab[c] = (vocab[c] || 0) + 1; });
      chars.push("</w>");
      vocab["</w>"] = (vocab["</w>"] || 0) + 1;
      seqs.push(chars);
    });

    var merges = [];
    var target = vocabSize - Object.keys(vocab).length;
    for (var step = 0; step < target; step++) {
      var pairs = new Map();
      for (var s = 0; s < seqs.length; s++) {
        var q = seqs[s];
        for (var i = 0; i < q.length - 1; i++) {
          var k = q[i] + "\u0000" + q[i + 1];
          pairs.set(k, (pairs.get(k) || 0) + 1);
        }
      }
      var best = null, bestN = 1;
      pairs.forEach(function (n, k) { if (n > bestN) { bestN = n; best = k; } });
      if (!best) break;
      var parts = best.split("\u0000");
      var merged = parts[0] + parts[1];
      merges.push(parts);
      vocab[merged] = (vocab[merged] || 0) + bestN;
      for (var t = 0; t < seqs.length; t++) {
        var r = seqs[t], out = [];
        for (var j = 0; j < r.length; j++) {
          if (j < r.length - 1 && r[j] === parts[0] && r[j + 1] === parts[1]) { out.push(merged); j++; }
          else out.push(r[j]);
        }
        seqs[t] = out;
      }
    }
    var tk = {
      version: 1, vocabSize: Object.keys(vocab).length,
      merges: merges, chars: Object.keys(vocab).filter(function (k) { return k.length <= 2 && k !== "</w>"; }),
      trainedOn: Math.min(sample.length, text.length), createdAt: Date.now()
    };
    return tk;
  }

  function ranks(tk) {
    var m = {};
    (tk.merges || []).forEach(function (p, i) { m[p[0] + "\u0000" + p[1]] = i; });
    return m;
  }

  function encode(tk, text) {
    var rk = ranks(tk);
    var words = pretok(text);
    var ids = [], tokens = [];
    words.forEach(function (w) {
      var sym = Array.from(w); sym.push("</w>");
      while (sym.length > 1) {
        var bi = -1, bv = 1e9;
        for (var i = 0; i < sym.length - 1; i++) {
          var r = rk[sym[i] + "\u0000" + sym[i + 1]];
          if (r != null && r < bv) { bv = r; bi = i; }
        }
        if (bi < 0) break;
        sym.splice(bi, 2, sym[bi] + sym[bi + 1]);
      }
      sym.forEach(function (t) {
        tokens.push(t);
        ids.push(hash(t) % 100000);
      });
    });
    return { tokens: tokens, ids: ids, count: tokens.length };
  }

  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  }

  NX.tokenizer = {
    train: train, encode: encode, pretok: pretok,
    save: function (name, tk) { NX.ls.set("tk:" + name, tk); return true; },
    list: function () { return NX.ls.get("tk:list", []); },
    get: function (name) { return NX.ls.get("tk:" + name, null); },
    add: function (name) { var l = NX.ls.get("tk:list", []); if (l.indexOf(name) < 0) l.push(name); NX.ls.set("tk:list", l); },
    remove: function (name) {
      NX.ls.del("tk:" + name);
      NX.ls.set("tk:list", NX.ls.get("tk:list", []).filter(function (x) { return x !== name; }));
    }
  };
  NX.define("tokenizer", NX.tokenizer);
})();

/* Nexora AI Engineering — مجموعات البيانات (CSV / JSONL / نص) */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  function parseCSV(text) {
    var rows = [], cur = [], cell = "", q = false;
    text = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else {
        if (ch === '"') q = true;
        else if (ch === ",") { cur.push(cell); cell = ""; }
        else if (ch === "\n") { cur.push(cell); rows.push(cur); cur = []; cell = ""; }
        else cell += ch;
      }
    }
    if (cell.length || cur.length) { cur.push(cell); rows.push(cur); }
    rows = rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ""; }); });
    if (!rows.length) return { header: [], rows: [] };
    var header = rows.shift().map(function (h) { return String(h).trim(); });
    return { header: header, rows: rows };
  }

  function parseJSONL(text) {
    var out = [];
    String(text || "").split(/\n/).forEach(function (line) {
      line = line.trim(); if (!line) return;
      try { out.push(JSON.parse(line)); } catch (e) {}
    });
    return out;
  }

  function inferTypes(header, rows) {
    return header.map(function (h, i) {
      var nums = 0, nonEmpty = 0;
      rows.slice(0, 200).forEach(function (r) {
        var v = String(r[i] == null ? "" : r[i]).trim();
        if (!v) return;
        nonEmpty++;
        if (!isNaN(Number(v))) nums++;
      });
      return { name: h, type: (nonEmpty && nums / nonEmpty > 0.9) ? "number" : "text" };
    });
  }

  function stats(values) {
    var nums = values.map(Number).filter(function (n) { return !isNaN(n); });
    if (!nums.length) return null;
    var sum = nums.reduce(function (a, b) { return a + b; }, 0);
    var mean = sum / nums.length;
    var varr = nums.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / nums.length;
    var sorted = nums.slice().sort(function (a, b) { return a - b; });
    return {
      n: nums.length, min: sorted[0], max: sorted[sorted.length - 1],
      mean: +mean.toFixed(4), std: +Math.sqrt(varr).toFixed(4),
      median: +sorted[Math.floor(sorted.length / 2)].toFixed(4)
    };
  }

  function put(name, ds) {
    ds.meta = ds.meta || {};
    ds.meta.name = name; ds.meta.updatedAt = Date.now();
    return NX.idb.put("kv", "ds:" + name, ds).then(function () {
      var l = NX.ls.get("ds:list", []);
      if (l.indexOf(name) < 0) { l.push(name); NX.ls.set("ds:list", l); }
      NX.emit("dataset", { name: name, rows: (ds.rows || []).length });
      return { name: name, rows: (ds.rows || []).length, cols: (ds.header || []).length };
    });
  }

  NX.dataset = {
    parseCSV: parseCSV, parseJSONL: parseJSONL, inferTypes: inferTypes, stats: stats, put: put,
    fromCSV: function (name, text) {
      var p = parseCSV(text);
      if (!p.header.length) throw new Error("CSV فاضي أو غير صالح");
      return put(name, { kind: "table", header: p.header, rows: p.rows, types: inferTypes(p.header, p.rows), text: "" });
    },
    fromText: function (name, text) {
      return put(name, { kind: "text", header: [], rows: [], types: [], text: String(text || "") });
    },
    fromJSONL: function (name, text) {
      var rows = parseJSONL(text);
      if (!rows.length) throw new Error("JSONL فاضي أو غير صالح");
      var header = Object.keys(rows[0]);
      var table = rows.map(function (o) { return header.map(function (k) { return o[k]; }); });
      return put(name, { kind: "table", header: header, rows: table, types: inferTypes(header, table), text: "" });
    },
    list: function () { return NX.ls.get("ds:list", []); },
    get: function (name) { return NX.idb.get("kv", "ds:" + name); },
    remove: function (name) {
      return NX.idb.del("kv", "ds:" + name).then(function () {
        NX.ls.set("ds:list", NX.ls.get("ds:list", []).filter(function (x) { return x !== name; }));
        return true;
      });
    },
    toMatrix: function (ds, featureCols, targetCol) {
      var idx = {};
      (ds.header || []).forEach(function (h, i) { idx[h] = i; });
      var fi = (featureCols && featureCols.length ? featureCols : ds.header.filter(function (h) { return h !== targetCol; })).map(function (h) { return idx[h]; });
      var ti = idx[targetCol];
      var X = [], y = [];
      (ds.rows || []).forEach(function (r) {
        var row = fi.map(function (i) { var v = Number(r[i]); return isNaN(v) ? 0 : v; });
        var t = Number(r[ti]);
        if (isNaN(t)) return;
        X.push(row); y.push(t);
      });
      return { X: X, y: y, features: Object.keys(idx).filter(function (h) { return fi.indexOf(idx[h]) > -1; }) };
    }
  };
  NX.define("dataset", NX.dataset);
})();

/* Nexora AI Engineering — تدريب حقيقي في المتصفح (بدون مكتبات خارجية) */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, seed) {
    var r = rng(seed || 42), a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function split(X, y, ratio, seed) {
    var idx = shuffle(X.map(function (_, i) { return i; }), seed);
    var cut = Math.floor(idx.length * (ratio || 0.8));
    var tr = idx.slice(0, cut), te = idx.slice(cut);
    return {
      Xtr: tr.map(function (i) { return X[i]; }), ytr: tr.map(function (i) { return y[i]; }),
      Xte: te.map(function (i) { return X[i]; }), yte: te.map(function (i) { return y[i]; }),
      trIdx: tr, teIdx: te
    };
  }

  function standardize(X) {
    var n = X.length, m = X[0] ? X[0].length : 0;
    var mean = new Array(m).fill(0), std = new Array(m).fill(0);
    for (var i = 0; i < n; i++) for (var j = 0; j < m; j++) mean[j] += X[i][j];
    for (var j2 = 0; j2 < m; j2++) mean[j2] /= (n || 1);
    for (var i2 = 0; i2 < n; i2++) for (var j3 = 0; j3 < m; j3++) std[j3] += Math.pow(X[i2][j3] - mean[j3], 2);
    for (var j4 = 0; j4 < m; j4++) std[j4] = Math.sqrt(std[j4] / (n || 1)) || 1;
    return {
      mean: mean, std: std,
      apply: function (M) { return M.map(function (row) { return row.map(function (v, j) { return (v - mean[j]) / std[j]; }); }); }
    };
  }

  function linreg(X, y, opts) {
    opts = opts || {};
    var lr = opts.lr || 0.05, epochs = opts.epochs || 300;
    var sc = standardize(X), Xs = sc.apply(X);
    var m = Xs[0] ? Xs[0].length : 0;
    var w = new Array(m).fill(0), b = 0, hist = [];
    for (var e = 0; e < epochs; e++) {
      var gw = new Array(m).fill(0), gb = 0, loss = 0;
      for (var i = 0; i < Xs.length; i++) {
        var p = b;
        for (var j = 0; j < m; j++) p += w[j] * Xs[i][j];
        var err = p - y[i];
        loss += err * err;
        gb += err;
        for (var k = 0; k < m; k++) gw[k] += err * Xs[i][k];
      }
      var n = Xs.length || 1;
      for (var j2 = 0; j2 < m; j2++) w[j2] -= lr * gw[j2] / n;
      b -= lr * gb / n;
      hist.push(+(loss / n).toFixed(6));
    }
    return {
      kind: "linreg", w: w, b: b, scaler: { mean: sc.mean, std: sc.std }, hist: hist,
      predict: function (Xq) {
        return Xq.map(function (row) {
          var p = b;
          for (var j = 0; j < m; j++) p += w[j] * ((row[j] - sc.mean[j]) / sc.std[j]);
          return p;
        });
      }
    };
  }

  function sigmoid(z) { return 1 / (1 + Math.exp(-z)); }

  function logreg(X, y, opts) {
    opts = opts || {};
    var lr = opts.lr || 0.15, epochs = opts.epochs || 400;
    var sc = standardize(X), Xs = sc.apply(X);
    var m = Xs[0] ? Xs[0].length : 0;
    var w = new Array(m).fill(0), b = 0, hist = [];
    for (var e = 0; e < epochs; e++) {
      var gw = new Array(m).fill(0), gb = 0, loss = 0;
      for (var i = 0; i < Xs.length; i++) {
        var z = b;
        for (var j = 0; j < m; j++) z += w[j] * Xs[i][j];
        var p = sigmoid(z);
        var err = p - y[i];
        loss += -(y[i] * Math.log(p + 1e-9) + (1 - y[i]) * Math.log(1 - p + 1e-9));
        gb += err;
        for (var k = 0; k < m; k++) gw[k] += err * Xs[i][k];
      }
      var n = Xs.length || 1;
      for (var j2 = 0; j2 < m; j2++) w[j2] -= lr * gw[j2] / n;
      b -= lr * gb / n;
      hist.push(+(loss / n).toFixed(6));
    }
    return {
      kind: "logreg", w: w, b: b, scaler: { mean: sc.mean, std: sc.std }, hist: hist,
      proba: function (Xq) {
        return Xq.map(function (row) {
          var z = b;
          for (var j = 0; j < m; j++) z += w[j] * ((row[j] - sc.mean[j]) / sc.std[j]);
          return sigmoid(z);
        });
      }
    };
  }

  function kmeans(X, k, opts) {
    opts = opts || {};
    var iters = opts.iters || 40, seed = opts.seed || 42, r = rng(seed);
    var cents = [];
    for (var c = 0; c < k; c++) cents.push(X[Math.floor(r() * X.length)].slice());
    var assign = new Array(X.length).fill(0), hist = [];
    for (var it = 0; it < iters; it++) {
      var inertia = 0, changed = 0;
      for (var i = 0; i < X.length; i++) {
        var best = 0, bd = Infinity;
        for (var c2 = 0; c2 < k; c2++) {
          var d = 0;
          for (var j = 0; j < X[i].length; j++) d += Math.pow(X[i][j] - cents[c2][j], 2);
          if (d < bd) { bd = d; best = c2; }
        }
        inertia += bd;
        if (assign[i] !== best) changed++;
        assign[i] = best;
      }
      var sums = [], counts = new Array(k).fill(0);
      for (var c3 = 0; c3 < k; c3++) sums.push(new Array(X[0].length).fill(0));
      for (var i2 = 0; i2 < X.length; i2++) {
        counts[assign[i2]]++;
        for (var j2 = 0; j2 < X[i2].length; j2++) sums[assign[i2]][j2] += X[i2][j2];
      }
      for (var c4 = 0; c4 < k; c4++) {
        if (!counts[c4]) continue;
        for (var j3 = 0; j3 < sums[c4].length; j3++) cents[c4][j3] = sums[c4][j3] / counts[c4];
      }
      hist.push(+inertia.toFixed(4));
      if (!changed) break;
    }
    return { kind: "kmeans", centroids: cents, assign: assign, hist: hist, k: k };
  }

  function metricsReg(yTrue, yPred) {
    var n = yTrue.length, mean = yTrue.reduce(function (a, b) { return a + b; }, 0) / (n || 1);
    var sse = 0, sst = 0, sae = 0;
    for (var i = 0; i < n; i++) {
      sse += Math.pow(yTrue[i] - yPred[i], 2);
      sst += Math.pow(yTrue[i] - mean, 2);
      sae += Math.abs(yTrue[i] - yPred[i]);
    }
    return { n: n, rmse: +Math.sqrt(sse / (n || 1)).toFixed(4), mae: +(sae / (n || 1)).toFixed(4),
             r2: +(1 - sse / (sst || 1)).toFixed(4) };
  }

  function metricsCls(yTrue, yPred) {
    var tp = 0, tn = 0, fp = 0, fn = 0;
    for (var i = 0; i < yTrue.length; i++) {
      if (yTrue[i] === 1 && yPred[i] === 1) tp++;
      else if (yTrue[i] === 0 && yPred[i] === 0) tn++;
      else if (yTrue[i] === 0 && yPred[i] === 1) fp++;
      else fn++;
    }
    var prec = tp / (tp + fp || 1), rec = tp / (tp + fn || 1);
    return { n: yTrue.length, tp: tp, tn: tn, fp: fp, fn: fn,
      accuracy: +((tp + tn) / (yTrue.length || 1)).toFixed(4),
      precision: +prec.toFixed(4), recall: +rec.toFixed(4),
      f1: +(2 * prec * rec / (prec + rec || 1)).toFixed(4) };
  }

  var tfLoading = null;

  function quantizeInt8(arr) {
    var max = 0;
    arr.forEach(function (v) { max = Math.max(max, Math.abs(v)); });
    var scale = max / 127 || 1;
    var q = arr.map(function (v) { return Math.max(-127, Math.min(127, Math.round(v / scale))); });
    var deq = q.map(function (v) { return v * scale; });
    var err = 0;
    arr.forEach(function (v, i) { err = Math.max(err, Math.abs(v - deq[i])); });
    return { scale: scale, q: q, deq: deq, maxErr: err,
      bytesBefore: arr.length * 4, bytesAfter: arr.length + 4,
      ratio: +(arr.length * 4 / (arr.length + 4)).toFixed(2) };
  }

  function saveModel(name, model, meta) {
    var rec = { name: name, kind: model.kind, params: serialize(model), meta: meta || {}, createdAt: Date.now() };
    return NX.idb.put("kv", "model:" + name, rec).then(function () {
      var l = NX.ls.get("model:list", []);
      if (l.indexOf(name) < 0) { l.push(name); NX.ls.set("model:list", l); }
      NX.emit("model", { name: name });
      return rec;
    });
  }

  function serialize(m) {
    var o = { kind: m.kind, w: m.w, b: m.b, scaler: m.scaler, hist: m.hist, centroids: m.centroids, k: m.k };
    return o;
  }

  NX.train = {
    rng: rng, shuffle: shuffle, split: split, standardize: standardize,
    linreg: linreg, logreg: logreg, kmeans: kmeans,
    metricsReg: metricsReg, metricsCls: metricsCls,
    quantizeInt8: quantizeInt8, saveModel: saveModel, serialize: serialize,
    models: function () { return NX.ls.get("model:list", []); },
    getModel: function (n) { return NX.idb.get("kv", "model:" + n); },
    removeModel: function (n) {
      return NX.idb.del("kv", "model:" + n).then(function () {
        NX.ls.set("model:list", NX.ls.get("model:list", []).filter(function (x) { return x !== n; }));
      });
    },
    /* TF.js اختياري: يستخدم assets/tf.min.js الموجود أصلًا، ولا يحمّل أي CDN */
    loadTF: function () {
      if (window.tf) return Promise.resolve(window.tf);
      if (tfLoading) return tfLoading;
      /* ملاحظة: السكربت العادي بيتصادم مع AMD loader بتاع Monaco
         ("Can only have one anonymous define call per script file") فمش بيحط window.tf.
         الحل: نجيب النص ونشغّله بدالة مستقلة فيها define/module/exports = undefined
         فيروح المسار الثالث في UMD ويكتب على globalThis.tf. */
      tfLoading = fetch("assets/tf.min.js").then(function (r) {
        if (!r.ok) throw new Error("تعذر تحميل assets/tf.min.js (HTTP " + r.status + ")");
        return r.text();
      }).then(function (src) {
        try {
          var fn = new Function("define", "module", "exports", "require", src + "\n;return (typeof tf!=='undefined')?tf:(typeof globalThis!=='undefined'?globalThis.tf:undefined);");
          var got = fn.call(window, undefined, undefined, undefined, undefined);
          if (got && got.tensor2d) { window.tf = got; return got; }
          if (window.tf && window.tf.tensor2d) return window.tf;
          throw new Error("tf.min.js اتحمّل لكن مفيش tf");
        } catch (e) {
          /* خطة بديلة: سكربت مع تعطيل define مؤقتًا */
          return new Promise(function (res, rej) {
            var saved = window.define;
            try { window.define = undefined; } catch (x) {}
            var s = document.createElement("script");
            s.src = "assets/tf.min.js";
            s.onload = function () {
              try { window.define = saved; } catch (x) {}
              window.tf && window.tf.tensor2d ? res(window.tf) : rej(new Error("tf غير متاح بعد التحميل البديل"));
            };
            s.onerror = function () { try { window.define = saved; } catch (x) {} rej(new Error("تعذر تحميل assets/tf.min.js")); };
            document.head.appendChild(s);
          });
        }
      }).catch(function (e) { tfLoading = null; throw e; });
      return tfLoading;
    },
    tfMLP: function (X, y, opts) {
      opts = opts || {};
      return NX.train.loadTF().then(function (tf) {
        var xs = tf.tensor2d(X), ys = tf.tensor2d(y.map(function (v) { return [v]; }));
        var model = tf.sequential();
        model.add(tf.layers.dense({ units: opts.units || 16, activation: "relu", inputShape: [X[0].length] }));
        model.add(tf.layers.dense({ units: 1 }));
        model.compile({ optimizer: tf.train.adam(opts.lr || 0.01), loss: "meanSquaredError" });
        return model.fit(xs, ys, { epochs: opts.epochs || 60, verbose: 0, shuffle: false })
          .then(function (h) {
            var pred = model.predict(xs).dataSync();
            return { kind: "tfmlp", version: tf.version ? tf.version.tfjs : "?", loss: h.history.loss.slice(-1)[0],
                     pred: Array.from(pred), model: model };
          });
      });
    }
  };
  NX.define("train", NX.train);
})();

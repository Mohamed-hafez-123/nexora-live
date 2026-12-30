/* nxai — تدريب MLP في Worker معزول (TF.js من assets المحلي) */
"use strict";
var tfReady = false, model = null;

function loadTF() {
  if (tfReady) return;
  importScripts("../tf.min.js");
  tfReady = true;
}

self.onmessage = function (e) {
  var d = e.data || {};
  if (d.cmd === "train") return train(d);
  if (d.cmd === "predict") return predict(d);
};

function train(d) {
  try {
    loadTF();
    var tf = self.tf;
    var X = d.X, y = d.y, task = d.task === "cls" ? "cls" : "reg";
    var xs = tf.tensor2d(X), ys = tf.tensor2d(y.map(function (v) { return [v]; }));
    model = tf.sequential();
    model.add(tf.layers.dense({ units: d.units || 16, activation: "relu", inputShape: [X[0].length] }));
    model.add(tf.layers.dense({ units: 8, activation: "relu" }));
    model.add(tf.layers.dense({ units: 1, activation: task === "cls" ? "sigmoid" : "linear" }));
    model.compile({
      optimizer: tf.train.adam(d.lr || 0.01),
      loss: task === "cls" ? "binaryCrossentropy" : "meanSquaredError",
      metrics: task === "cls" ? ["accuracy"] : []
    });
    var t0 = Date.now();
    model.fit(xs, ys, {
      epochs: d.epochs || 40,
      batchSize: Math.min(32, Math.max(1, X.length)),
      shuffle: false, verbose: 0,
      callbacks: {
        onEpochEnd: function (ep, logs) {
          self.postMessage({ type: "epoch", epoch: ep + 1, loss: logs.loss, acc: logs.acc == null ? null : logs.acc });
        }
      }
    }).then(function (h) {
      var pred = Array.from(model.predict(xs).dataSync());
      var predTest = null;
      if (d.Xte && d.Xte.length) {
        var xt = tf.tensor2d(d.Xte);
        predTest = Array.from(model.predict(xt).dataSync());
        xt.dispose();
      }
      self.postMessage({
        type: "done", pred: pred, predTest: predTest, version: (tf.version && tf.version.tfjs) || "?",
        loss: h.history.loss.slice(-1)[0], ms: Date.now() - t0, params: model.countParams()
      });
      xs.dispose(); ys.dispose();
    }).catch(function (err) {
      self.postMessage({ type: "error", message: String((err && err.message) || err) });
    });
  } catch (err) {
    self.postMessage({ type: "error", message: String((err && err.message) || err) });
  }
}

function predict(d) {
  try {
    if (!model) return self.postMessage({ type: "error", message: "لا يوجد نموذج مدرّب" });
    var tf = self.tf;
    var xs = tf.tensor2d(d.X);
    var out = Array.from(model.predict(xs).dataSync());
    xs.dispose();
    self.postMessage({ type: "pred", pred: out });
  } catch (err) {
    self.postMessage({ type: "error", message: String((err && err.message) || err) });
  }
}

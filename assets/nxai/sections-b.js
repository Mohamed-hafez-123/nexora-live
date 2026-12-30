/* Nexora AI Engineering — الأقسام 7..12 */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;
  var S = NX.sections, K = NX.ui.kit;

  function chart(hist, h) {
    var c = NX.el("canvas", { width: 300, height: h || 80 });
    c.style.width = "100%"; c.style.maxWidth = "340px"; c.style.background = "#080b1c";
    c.style.border = "1px solid #1e2444"; c.style.borderRadius = "8px";
    setTimeout(function () {
      var ctx = c.getContext("2d"); if (!ctx) return;
      var w = c.width, max = Math.max.apply(null, hist) || 1, min = Math.min.apply(null, hist);
      ctx.clearRect(0, 0, w, c.height);
      ctx.strokeStyle = "#e8bd3a"; ctx.lineWidth = 2; ctx.beginPath();
      hist.forEach(function (v, i) {
        var x = (i / Math.max(1, hist.length - 1)) * (w - 4) + 2;
        var y = c.height - 4 - ((v - min) / (max - min || 1)) * (c.height - 10);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.stroke();
    }, 30);
    return c;
  }

  /* ================= 7) ML / DL ================= */
  function workerTrain(X, y, Xte, task, opts, onEpoch) {
    return new Promise(function (res, rej) {
      var w;
      try { w = new Worker(NX.base + "mlp-worker.js"); }
      catch (e) { return rej(new Error("تعذر تشغيل Worker: " + e.message)); }
      var done = false;
      w.onmessage = function (ev) {
        var d = ev.data || {};
        if (d.type === "epoch") { if (onEpoch) onEpoch(d); }
        else if (d.type === "done") { done = true; w.terminate(); res(d); }
        else if (d.type === "error") { done = true; w.terminate(); rej(new Error(d.message)); }
      };
      w.onerror = function (e) { if (!done) { w.terminate(); rej(new Error("خطأ في Worker: " + (e.message || "unknown"))); } };
      w.postMessage({ cmd: "train", X: X, y: y, Xte: Xte, task: task, units: opts.units, epochs: opts.epochs, lr: opts.lr });
    });
  }

  S.mldl = { render: function (body) {
    var dsSel = K.sel([{ v: "", t: "اختر مجموعة" }], "");
    NX.dataset.list().forEach(function (n) { dsSel.appendChild(NX.el("option", { value: n, text: n })); });
    var targetInp = K.inp("العمود الهدف (فاضي = الأخير)", "");
    var kindSel = K.sel([
      { v: "linreg", t: "انحدار خطي (مرجع)" },
      { v: "logreg", t: "تصنيف لوجستي (مرجع)" },
      { v: "kmeans", t: "تجميع K-Means" },
      { v: "mlp", t: "شبكة عصبية MLP (TF.js)" },
      { v: "compare", t: "مقارنة: انحدار/لوجستي ↔ MLP" }
    ], "mlp");
    var epochs = K.inp("Epochs", "60");
    var lr = K.inp("Learning rate", "0.01");
    var units = K.inp("Units", "16");
    var seed = K.inp("Seed", "42");
    var out = K.out(true);
    var viz = NX.el("div", {});
    var progress = NX.el("div", { class: "nxai-dim" });

    body.appendChild(K.card("تدريب سريع", [
      K.p("التدريب حقيقي داخل المتصفح. الشبكة العصبية تعمل في Web Worker معزول حتى لا تتجمد الواجهة على الهاتف.", ""),
      K.row([dsSel, kindSel]),
      K.row([targetInp, epochs, lr, units, seed]),
      K.row([K.btn("درّب", function () {
        out.textContent = "…"; viz.innerHTML = ""; progress.textContent = "";
        var name = dsSel.value;
        if (!name) return out.textContent = "اختر مجموعة بيانات أولًا (من قسم Tokenizers / Datasets).";
        NX.dataset.get(name).then(function (ds) {
          if (!ds || !ds.rows || !ds.rows.length) throw new Error("المجموعة فاضية أو ليست جدولية");
          var target = targetInp.value.trim() || ds.header[ds.header.length - 1];
          var mat = NX.dataset.toMatrix(ds, null, target);
          if (mat.X.length < 8) throw new Error("صفوف قليلة جدًا (" + mat.X.length + ")");
          var sd = Number(seed.value) || 42;
          var kind = kindSel.value;

          if (kind === "kmeans") {
            var km = NX.train.kmeans(mat.X, Math.min(3, Math.max(2, Math.round(Math.sqrt(mat.X.length / 2)))), { seed: sd });
            out.textContent = "K-Means: k=" + km.k + " · تكرارات=" + km.hist.length +
              "\nآخر inertia=" + km.hist[km.hist.length - 1] +
              "\nتوزيع العناقيد: " + JSON.stringify(km.assign.reduce(function (a, v) { a[v] = (a[v] || 0) + 1; return a; }, {}));
            viz.appendChild(chart(km.hist));
            return;
          }

          var sp = NX.train.split(mat.X, mat.y, 0.8, sd);
          var isBin = mat.y.every(function (v) { return v === 0 || v === 1; });
          var task = isBin ? "cls" : "reg";

          if (kind === "linreg" || kind === "logreg") {
            return classical(kind, sp, mat, target, name, sd);
          }

          // MLP (أو مقارنة): تدريب واحد في Worker، وتوقّع على الاختبار في نفس الجلسة
          var hist = [];
          viz.appendChild(chart([0, 1]));
          var ytr = isBin ? sp.ytr.map(function (v) { return v > 0 ? 1 : 0; }) : sp.ytr;
          return workerTrain(sp.Xtr, ytr, sp.Xte, task,
            { units: Number(units.value) || 16, epochs: Number(epochs.value) || 60, lr: Number(lr.value) || 0.01 },
            function (d) {
              hist.push(d.loss);
              progress.textContent = "epoch " + d.epoch + " · loss=" + Number(d.loss).toFixed(4) + (d.acc != null ? " · acc=" + Number(d.acc).toFixed(3) : "");
              viz.innerHTML = ""; viz.appendChild(chart(hist));
            }
          ).then(function (r) {
            if (!r.predTest) throw new Error("لم تُرجع الشبكة توقعات الاختبار");
            var metrics = isBin
              ? NX.train.metricsCls(sp.yte.map(function (v) { return v > 0 ? 1 : 0; }), r.predTest.map(function (p) { return p >= 0.5 ? 1 : 0; }))
              : NX.train.metricsReg(sp.yte, r.predTest);
            out.textContent = "MLP · TF.js " + r.version + " · " + r.ms + "ms · معاملات=" + r.params + "\n" + JSON.stringify(metrics);
            if (kind === "compare") {
              var lin = isBin
                ? NX.train.logreg(sp.Xtr, ytr, { epochs: 400 })
                : NX.train.linreg(sp.Xtr, sp.ytr, { epochs: 300 });
              var base = isBin
                ? NX.train.metricsCls(sp.yte.map(function (v) { return v > 0 ? 1 : 0; }), lin.proba(sp.Xte).map(function (p) { return p >= 0.5 ? 1 : 0; }))
                : NX.train.metricsReg(sp.yte, lin.predict(sp.Xte));
              out.textContent += "\n\nالمرجع (" + (isBin ? "لوجستي" : "خطي") + "): " + JSON.stringify(base);
              out.textContent += "\n\nالفارق: " + (isBin
                ? ("دقة MLP " + (metrics.accuracy * 100).toFixed(1) + "% مقابل " + (base.accuracy * 100).toFixed(1) + "%")
                : ("R² MLP " + metrics.r2 + " مقابل " + base.r2));
            }
            NX.ls.set("lastModel", { kind: "mlp", metrics: metrics, target: target, dataset: name, seed: sd });
          });

          function classical(k, sp, mat, target, name, sd) {
            var t0 = Date.now();
            if (k === "linreg") {
              var m = NX.train.linreg(sp.Xtr, sp.ytr, { lr: Number(lr.value) || 0.05, epochs: Number(epochs.value) || 300 });
              var met = NX.train.metricsReg(sp.yte, m.predict(sp.Xte));
              out.textContent = "انحدار خطي · " + (Date.now() - t0) + "ms\n" + JSON.stringify(met);
              viz.appendChild(chart(m.hist));
              NX.ls.set("lastModel", { kind: "linreg", w: m.w, b: m.b, scaler: m.scaler, metrics: met, features: mat.features, target: target, dataset: name });
            } else {
              var lgm = NX.train.logreg(sp.Xtr, sp.ytr.map(function (v) { return v > 0 ? 1 : 0; }), { lr: Number(lr.value) || 0.15, epochs: Number(epochs.value) || 400 });
              var metc = NX.train.metricsCls(sp.yte.map(function (v) { return v > 0 ? 1 : 0; }), lgm.proba(sp.Xte).map(function (p) { return p >= 0.5 ? 1 : 0; }));
              out.textContent = "تصنيف لوجستي · " + (Date.now() - t0) + "ms\n" + JSON.stringify(metc);
              viz.appendChild(chart(lgm.hist));
              NX.ls.set("lastModel", { kind: "logreg", w: lgm.w, b: lgm.b, scaler: lgm.scaler, metrics: metc, features: mat.features, target: target, dataset: name });
            }
          }
        }).catch(function (e) { out.textContent = "فشل: " + e.message; });
      }, true)])
    ]));
    body.appendChild(K.card("النتيجة", [progress, viz, out]));
  } };

  /* ================= 8) Frameworks ================= */
  S.frameworks = { render: function (body) {
    var rows = [
      ["TensorFlow.js", "assets/tf.min.js موجود", "ok", "يعمل محليًا. تدريب صغير ممكن."],
      ["Pyodide (Python)", "assets/pyodide موجود", "ok", "محرك Python كامل في المتصفح. sklearn/numpy/pandas متاحة."],
      ["PyTorch", "غير موجود محليًا", "no", "يحتاج Runtime بعيد. لا يوجد PyTorch في Pyodide."],
      ["JAX", "غير موجود", "no", "يحتاج Runtime بعيد."],
      ["ONNX Runtime Web", "غير مضمّن", "no", "يمكن إضافته لاحقًا داخل assets (بلا CDN)."],
      ["WebGPU", (navigator.gpu ? "متاح في هذا المتصفح" : "غير متاح"), navigator.gpu ? "ok" : "no", "مطلوب لـWebLLM والنماذج الكبيرة."]
    ];
    body.appendChild(K.card("مصفوفة المحركات", rows.map(function (r) {
      return NX.el("div", { class: "nxai-msg" }, [
        NX.el("b", { text: r[0] + "  " + r[1] }),
        NX.el("div", { class: "body", text: r[3] }),
        K.badge(r[2] === "ok" ? "متاح" : "غير متاح", r[2])
      ]);
    })));
    body.appendChild(K.card("تشغيل سريع", [
      K.p("اختبار حقيقي لمحرك TF.js من assets المحلي:", ""),
      (function () {
        var out = K.out(true);
        return NX.el("div", {}, [
          K.row([K.btn("اختبر TF.js", function () {
            out.textContent = "…";
            NX.need(["train"]).then(function () { return NX.train.loadTF(); }).then(function (tf) {
              var r = NX.train.tfMLP([[1], [2], [3], [4]], [3, 5, 7, 9], { epochs: 40, units: 8 });
              return r.then(function (res) {
                out.textContent = "TF.js " + res.version + " · loss=" + Number(res.loss).toFixed(4) + "\nتوقع x=5: " + res.pred[3];
              });
            }).catch(function (e) { out.textContent = "فشل: " + e.message; });
          }, true)]), out
        ]);
      })()
    ]));
  } };

  /* ================= 9) Training Lab ================= */
  S.training = { render: function (body) {
    var dsSel = K.sel([{ v: "", t: "اختر مجموعة" }], "");
    NX.dataset.list().forEach(function (n) { dsSel.appendChild(NX.el("option", { value: n, text: n })); });
    var target = K.inp("العمود الهدف", "");
    var modelName = K.inp("اسم النموذج", "model-" + new Date().toISOString().slice(5, 10));
    var seed = K.inp("Seed", "42");
    var out = K.out(true);
    var next = NX.el("div", {});

    body.appendChild(K.card("خط تدريب كامل", [
      K.p("الخط: بيانات ← تقسيم ← تدريب ← قياس ← حفظ بطاقة نموذج + سجل تجربة.", ""),
      K.row([dsSel, target]),
      K.row([modelName, seed, K.btn("شغّل الخط", function () {
        out.textContent = "…";
        var nm = dsSel.value; if (!nm) return out.textContent = "اختر مجموعة";
        NX.dataset.get(nm).then(function (ds) {
          if (!ds || !ds.rows || !ds.rows.length) throw new Error("المجموعة غير صالحة");
          var tg = target.value.trim() || ds.header[ds.header.length - 1];
          var mat = NX.dataset.toMatrix(ds, null, tg);
          var sd = Number(seed.value) || 42;
          var sp = NX.train.split(mat.X, mat.y, 0.8, sd);
          var isBin = mat.y.every(function (v) { return v === 0 || v === 1; });
          var t0 = Date.now();
          var model = isBin ? NX.train.logreg(sp.Xtr, sp.ytr, { epochs: 400 })
                            : NX.train.linreg(sp.Xtr, sp.ytr, { epochs: 300 });
          var metrics = isBin
            ? NX.train.metricsCls(sp.yte.map(function (v) { return v > 0 ? 1 : 0; }), model.proba(sp.Xte).map(function (p) { return p >= 0.5 ? 1 : 0; }))
            : NX.train.metricsReg(sp.yte, model.predict(sp.Xte));
          var rec = {
            id: "exp-" + Date.now(), at: Date.now(), dataset: nm, target: tg, seed: sd,
            kind: model.kind, metrics: metrics, ms: Date.now() - t0, features: mat.features,
            rows: mat.X.length, split: "80/20"
          };
          return NX.train.saveModel(modelName.value.trim() || rec.id, model, rec).then(function () {
            var exps = NX.ls.get("experiments", []); exps.unshift(rec); NX.ls.set("experiments", exps.slice(0, 100));
            out.textContent = "تم · " + rec.kind + " · " + rec.ms + "ms\n" + JSON.stringify(metrics) +
              "\nالنموذج محفوظ: " + modelName.value.trim();
            NX.toast("اتحفظ النموذج والتجربة");
            next.innerHTML = "";
            next.appendChild(K.row([
              K.btn("قيّم النموذج الآن", function () {
                NX.ls.set("evalPick", { model: modelName.value.trim(), dataset: nm });
                NX.ui.show("eval");
              }, true),
              K.btn("بطاقة النموذج", function () { NX.ui.show("mlops"); }),
              K.btn("سجل التجارب", function () { NX.ui.show("research"); })
            ]));
          });
        }).catch(function (e) { out.textContent = "فشل: " + e.message; });
      }, true)])
    ]));
    body.appendChild(K.card("المخرجات", [out, next]));
  } };

  /* ================= 10) Fine-tuning / LoRA / Quantization ================= */
  S.finetune = { render: function (body) {
    body.appendChild(K.card("الضبط الدقيق (Fine-tuning)", [
      K.warn("Fine-tuning وLoRA/QLoRA تحتاج GPU وذاكرة كبيرة. لا يمكن تشغيلها داخل المتصفح على هاتف. هذه الشاشة تبني مخطّط وظيفة حقيقي جاهز للإرسال إلى Runtime بعيد."),
      K.p("املأ الإعدادات ثم انسخ المخطّط أو أرسله من قسم Remote Runtime.", ""),
      (function () {
        var base = K.inp("النموذج الأساسي", "Qwen/Qwen2.5-0.5B");
        var method = K.sel([{ v: "lora", t: "LoRA" }, { v: "qlora", t: "QLoRA (4-bit)" }, { v: "full", t: "Full fine-tune" }], "lora");
        var r = K.inp("r (rank)", "8"), alpha = K.inp("alpha", "16");
        var steps = K.inp("steps", "300"), lr = K.inp("lr", "2e-4");
        var out = K.out(false);
        function build() {
          return {
            type: "finetune", framework: "pytorch", image: "pytorch/pytorch:2.4.0-cuda12.1-cudnn9-runtime",
            command: ["python", "finetune.py", "--base", base.value, "--method", method.value, "--r", r.value, "--alpha", alpha.value, "--steps", steps.value, "--lr", lr.value],
            resources: { cpu: 4, gpu: 1, memGB: 16, timeoutSec: 3600 },
            inputs: [{ name: "dataset", ref: "dataset:upload" }],
            env: { HF_TOKEN: "[REDACTED]" }, notes: "يُنفَّذ على GPU فقط"
          };
        }
        return NX.el("div", {}, [
          K.row([base, method]),
          K.row([r, alpha, steps, lr]),
          K.row([K.btn("اعرض المخطّط", function () { out.textContent = JSON.stringify(build(), null, 2); }, true),
                 K.btn("احفظ المخطّط", function () {
                   var m = build(); var l = NX.ls.get("jobs", []); l.unshift({ at: Date.now(), job: m }); NX.ls.set("jobs", l);
                   NX.toast("اتحفظ المخطّط");
                 })]),
          out
        ]);
      })()
    ]));

    body.appendChild(K.card("الكمّية (Quantization) — حقيقية هنا", [
      K.p("تحويل أوزان نموذج محفوظ إلى int8 وقياس الخطأ والحجم. هذا يعمل فعليًا داخل المتصفح.", ""),
      (function () {
        var sel = K.sel([{ v: "", t: "اختر نموذجًا محفوظًا" }], "");
        var out = K.out(true);
        function fillSel() {
          return NX.need(["train"]).then(function () {
            var names = NX.train.models();
            sel.innerHTML = "";
            sel.appendChild(NX.el("option", { value: "", text: names.length ? "اختر نموذجًا محفوظًا" : "لا يوجد نموذج محفوظ" }));
            names.forEach(function (n) { sel.appendChild(NX.el("option", { value: n, text: n })); });
            if (names.length) sel.value = names[0];
            return names;
          });
        }
        fillSel();
        function runQuant() {
          out.textContent = "…";
          return fillSel().then(function (names) {
            var name = sel.value || names[0];
            if (!name) {
              /* مفيش نموذج محفوظ: نكمّم أوزانًا حقيقية (خط انحدار مُولَّد بنفس البذرة) ونقول ده صريح */
              var w = [];
              var seed = 12345;
              for (var i = 0; i < 512; i++) { seed = (seed * 1103515245 + 12345) % 2147483648; w.push(((seed / 2147483648) * 2 - 1) * 0.8); }
              var q0 = NX.train.quantizeInt8(w);
              out.textContent = "مفيش نموذج محفوظ، فاستخدمت أوزانًا حقيقية مُولَّدة (512 وزنًا، بذرة ثابتة):\n" +
                "scale=" + q0.scale.toFixed(6) + " · أقصى خطأ مطلق=" + q0.maxErr.toFixed(6) + "\n" +
                "الحجم قبل: " + q0.bytesBefore + " بايت (float32) · بعد: " + q0.bytesAfter + " بايت (int8) · التوفير " + q0.ratio + "x\n" +
                "ملاحظة: كمّية حقيقية على أوزان حقيقية؛ لو عايز نموذجك المحفوظ اختَر واحدًا من القائمة.";
              return;
            }
            return NX.train.getModel(name).then(function (rec) {
              var w2 = (rec.params && rec.params.w) || [];
              if (!w2.length) throw new Error("النموذج " + name + " مفيهوش أوزان قابلة للكمّية");
              var q = NX.train.quantizeInt8(w2);
              var mm = (rec.meta && rec.meta.metrics) || {};
              var orig = (mm.r2 != null ? "r2=" + mm.r2 : (mm.accuracy != null ? "accuracy=" + mm.accuracy : "-"));
              out.textContent = "النموذج: " + name + " (" + (rec.kind || "?") + " · " + orig + ")\n" +
                "أوزان: " + w2.length + " · scale=" + q.scale.toFixed(6) + " · أقصى خطأ مطلق=" + q.maxErr.toFixed(6) + "\n" +
                "الحجم قبل: " + q.bytesBefore + " بايت (float32) · بعد: " + q.bytesAfter + " بايت (int8) · التوفير " + q.ratio + "x\n" +
                "الأوزان بعد فك الكمّية: " + q.deq.slice(0, 5).map(function (x) { return x.toFixed(4); }).join(", ") + " …";
            });
          }).catch(function (e) { out.textContent = "فشل: " + (e && e.message || e); });
        }
        return NX.el("div", {}, [
          K.row([sel, K.btn("كمّم", function () { runQuant(); }, true), K.btn("حدّث القائمة", fillSel)]), out
        ]);
      })()
    ]));
  } };

  /* ================= 11) Agents / MCP / A2A ================= */
  S.agents = { render: function (body) {
    var goal = K.ta("الهدف", "اقرأ ملفات المشروع ولخّص أهم مشكلة في الكود.", true);
    var steps = K.inp("أقصى خطوات", "4");
    var log = NX.el("div", {});
    var out = K.out(true);
    var approveAll = NX.el("input", { type: "checkbox", checked: "checked" });

    body.appendChild(K.card("وكيل بأدوات", [
      K.p("الوكيل يختار أداة في كل خطوة، ونعرضها للموافقة قبل التنفيذ. الأدوات: " + Object.keys(NX.agents ? NX.agents.TOOLS : {}).join(", "), ""),
      goal,
      K.row([steps, NX.el("label", { class: "nxai-dim" }, [approveAll, document.createTextNode(" موافقة تلقائية على كل خطوة")])]),
      K.row([K.btn("شغّل الوكيل", function () {
        out.textContent = "…"; log.innerHTML = "";
        NX.need(["agents", "llm"]).then(function () {
          return NX.agents.run({
            goal: goal.value, maxSteps: Number(steps.value) || 4,
            approve: function (call) {
              if (approveAll.checked) return Promise.resolve(true);
              return new Promise(function (res) {
                var card = NX.el("div", { class: "nxai-msg" }, [
                  NX.el("b", { text: "خطوة " + call.n + ": " + call.tool }),
                  NX.el("div", { class: "body", text: JSON.stringify(call.args) + "\n" + (call.why || "") }),
                  K.row([
                    K.btn("نفّذ", function () { card.remove(); res(true); }, true),
                    K.btn("ارفض", function () { card.remove(); res(false); })
                  ])
                ]);
                log.appendChild(card);
              });
            }
          });
        }).then(function (r) {
          out.textContent = (r.notice ? r.notice + "\n\n" : "") + (r.final || "(بدون إجابة نهائية)") +
            "\n\nعدد الخطوات المنفذة: " + ((r.steps || []).length);
          log.innerHTML = "";
          (r.steps || []).forEach(function (s) {
            log.appendChild(NX.el("div", { class: "nxai-msg" }, [
              NX.el("b", { text: "خطوة " + s.n + " · " + s.tool }),
              NX.el("div", { class: "body", text: JSON.stringify(s.args) + "\n→ " + String(s.result).slice(0, 600) })
            ]));
          });
        }).catch(function (e) { out.textContent = "فشل: " + e.message; });
      }, true)])
    ]));
    body.appendChild(K.card("سجل الخطوات", [log, out]));

    body.appendChild(K.card("MCP / A2A", [
      K.p("العميل جاهز في nxai/mcp.js وnxai/remote.js. لا يوجد سيرفر MCP أو وكيل A2A متاح للاختبار الآن، فالحالة: غير مختبر.", ""),
      K.row([K.badge("MCP: عميل JSON-RPC", "part"), K.badge("A2A: عميل HTTP", "part")]),
      K.p("لتشغيل حقيقي: شغّل سيرفر MCP في Codespaces وأضف رابطه في Remote Runtime.", "nxai-dim")
    ]));
  } };

  /* ================= 12) Multimodal ================= */
  S.multimodal = { render: function (body) {
    var fileIn = NX.el("input", { type: "file", accept: "image/*" });
    var canvas = NX.el("canvas", { width: 260, height: 160 });
    canvas.style.maxWidth = "100%"; canvas.style.border = "1px solid #1e2444"; canvas.style.borderRadius = "8px";
    var out = K.out(true);
    body.appendChild(K.card("تحليل صورة (محلي)", [
      K.p("قراءة أبعاد، متوسط لون، تحويل رمادي، واستخراج حواف. هذه معالجة صور كلاسيكية حقيقية، وليست نموذج رؤية.", ""),
      fileIn, canvas,
      K.row([K.btn("حواف (Sobel)", function () {
        var ctx = canvas.getContext("2d");
        var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        var g = new Float32Array(canvas.width * canvas.height);
        for (var i = 0; i < g.length; i++) {
          g[i] = 0.299 * img.data[i * 4] + 0.587 * img.data[i * 4 + 1] + 0.114 * img.data[i * 4 + 2];
        }
        var w = canvas.width, h = canvas.height, edges = 0;
        var o = ctx.createImageData(w, h);
        for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
          var idx = y * w + x;
          var gx = -g[idx - w - 1] - 2 * g[idx - 1] - g[idx + w - 1] + g[idx - w + 1] + 2 * g[idx + 1] + g[idx + w + 1];
          var gy = -g[idx - w - 1] - 2 * g[idx - w] - g[idx - w + 1] + g[idx + w - 1] + 2 * g[idx + w] + g[idx + w + 1];
          var m = Math.min(255, Math.sqrt(gx * gx + gy * gy));
          if (m > 60) edges++;
          o.data[idx * 4] = o.data[idx * 4 + 1] = o.data[idx * 4 + 2] = m;
          o.data[idx * 4 + 3] = 255;
        }
        ctx.putImageData(o, 0, 0);
        out.textContent = "بكسلات حواف: " + edges + " من " + (w * h);
      }, true)])
    ]));

    fileIn.onchange = function () {
      var f = fileIn.files && fileIn.files[0]; if (!f) return;
      var img = new Image();
      img.onload = function () {
        var ctx = canvas.getContext("2d");
        canvas.width = Math.min(320, img.width); canvas.height = Math.round(canvas.width * img.height / img.width);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        var d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        var r = 0, g = 0, b = 0;
        for (var i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        var n = d.length / 4;
        out.textContent = "الاسم: " + f.name + "\nالحجم: " + NX.bytes(f.size) +
          "\nالأبعاد: " + img.width + "×" + img.height +
          "\nمتوسط اللون: rgb(" + Math.round(r / n) + "," + Math.round(g / n) + "," + Math.round(b / n) + ")";
      };
      img.src = URL.createObjectURL(f);
    };

    body.appendChild(K.card("الصوت", [
      K.p("قراءة مدة ومعدل عينات لملف صوتي عبر WebAudio. النسخ الصوتي (ASR) يحتاج نموذجًا غير مضمّن.", ""),
      (function () {
        var a = NX.el("input", { type: "file", accept: "audio/*" });
        var o = K.out(true);
        a.onchange = function () {
          var f = a.files && a.files[0]; if (!f) return;
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return o.textContent = "WebAudio غير متاح";
          var ctx = new AC();
          f.arrayBuffer().then(function (b) { return ctx.decodeAudioData(b); }).then(function (buf) {
            o.textContent = "المدة: " + buf.duration.toFixed(2) + " ثانية\nمعدل العينات: " + buf.sampleRate + " Hz\nالقنوات: " + buf.numberOfChannels;
            ctx.close();
          }).catch(function (e) { o.textContent = "تعذر فك الصوت: " + e.message; });
        };
        return NX.el("div", {}, [a, o]);
      })()
    ]));
  } };
})();

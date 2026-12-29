/* Nexora AI Engineering — الأقسام 13..17 */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;
  var S = NX.sections, K = NX.ui.kit;

  /* ================= 13) Evaluation ================= */
  S.eval = { render: function (body) {
    var mode = K.sel([{ v: "llm", t: "تقييم LLM (سؤال | إجابة متوقعة)" }, { v: "model", t: "تقييم نموذج محفوظ" }], "llm");
    var cases = K.ta("سؤال | إجابة متوقعة\nمثال:\nما هي عاصمة مصر؟ | القاهرة", "ما هي عاصمة مصر؟ | القاهرة", true);
    var mSel = K.sel([{ v: "", t: "اختر نموذجًا" }], "");
    var dSel = K.sel([{ v: "", t: "اختر مجموعة" }], "");
    NX.dataset.list().forEach(function (n) { dSel.appendChild(NX.el("option", { value: n, text: n })); });
    var out = K.out(true);
    var list = NX.el("div", {});

    function paint() {
      list.innerHTML = "";
      var all = NX.eval.list();
      if (!all.length) { list.appendChild(K.p("لا يوجد تقييم محفوظ.", "nxai-dim")); return; }
      all.slice(0, 8).forEach(function (e) {
        list.appendChild(NX.el("div", { class: "nxai-msg" }, [
          NX.el("b", { text: e.name + " · " + new Date(e.at).toLocaleString("ar-EG") }),
          NX.el("div", { class: "body", text: JSON.stringify(e.result.metrics || { n: e.result.n, avg: e.result.avg, exact: e.result.exact }) })
        ]));
      });
    }
    paint();

    body.appendChild(K.card("تشغيل تقييم", [
      K.row([mode]),
      K.row([mSel, dSel]),
      cases,
      K.row([K.btn("شغّل", function () {
        out.textContent = "…";
        if (mode.value === "llm") {
          var cs = NX.eval.parseCases(cases.value);
          if (!cs.length) return out.textContent = "الصيغة: سؤال | إجابة";
          NX.need(["eval", "llm"]).then(function () { return NX.eval.llmEval(cs, {}); }).then(function (r) {
            out.textContent = "متوسط التشابه: " + r.avg + "\nمطابق تمامًا: " + r.exact + "/" + r.n + "\nمتوسط الزمن: " + r.avgMs + "ms\n" +
              r.items.map(function (i) { return i.score + " | " + i.q + " → " + String(i.got).slice(0, 60); }).join("\n");
            paint();
          }).catch(function (e) { out.textContent = "فشل: " + e.message; });
        } else {
          if (!mSel.value || !dSel.value) return out.textContent = "اختر نموذجًا ومجموعة";
          NX.need(["eval"]).then(function () { return NX.eval.modelEval(mSel.value, dSel.value, {}); })
            .then(function (r) { out.textContent = JSON.stringify(r.result.metrics, null, 2); paint(); })
            .catch(function (e) { out.textContent = "فشل: " + e.message; });
        }
      }, true)]),
      out
    ]));
    body.appendChild(K.card("آخر التقييمات", [list]));

    NX.need(["train"]).then(function () {
      NX.train.models().forEach(function (n) { mSel.appendChild(NX.el("option", { value: n, text: n })); });
    });
  } };

  /* ================= 14) MLOps / Serving ================= */
  S.mlops = { render: function (body) {
    var list = NX.el("div", {});
    var out = K.out(false);
    function paint() {
      list.innerHTML = "";
      NX.need(["train"]).then(function () {
        var ms = NX.train.models();
        if (!ms.length) { list.appendChild(K.p("لا يوجد نموذج محفوظ. درّب من Training Lab أو ML/DL.", "nxai-dim")); return; }
        ms.forEach(function (n) {
          NX.train.getModel(n).then(function (rec) {
            var card = NX.el("div", { class: "nxai-msg" }, [
              NX.el("b", { text: n + " · " + (rec.kind || "?") }),
              NX.el("div", { class: "body", text: "أُنشئ: " + new Date(rec.createdAt).toLocaleString("ar-EG") +
                "\nالمقاييس: " + JSON.stringify((rec.meta && rec.meta.metrics) || {}) }),
              K.row([
                K.btn("بطاقة النموذج", function () {
                  out.textContent = JSON.stringify({
                    name: n, kind: rec.kind, createdAt: rec.createdAt, meta: rec.meta,
                    params: { w: rec.params && rec.params.w, b: rec.params && rec.params.b },
                    hash: hash(JSON.stringify(rec.params))
                  }, null, 2);
                }),
                K.btn("صدّر JSON", function () { NX.download(n + ".model.json", JSON.stringify(rec, null, 2)); }),
                K.btn("احذف", function () { NX.train.removeModel(n).then(paint); })
              ])
            ]);
            list.appendChild(card);
          });
        });
      });
    }
    function hash(s) {
      var h = 2166136261;
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      return (h >>> 0).toString(16);
    }
    paint();

    body.appendChild(K.card("سجل النماذج", [list, out]));
    body.appendChild(K.card("النشر (Serving)", [
      K.warn("لا يوجد خادم استدلال في نيكسورا الآن. نشر النموذج يحتاج Remote Runtime أو خدمة خارجية."),
      K.p("ما هو جاهز فعلًا: تصدير النموذج كملف، بطاقة نموذج، وبصمة hash. وما هو ناقص: نقطة نهاية HTTP تخدم النموذج.", ""),
      K.row([K.badge("تصدير: جاهز", "ok"), K.badge("Serving: غير متاح", "no")])
    ]));
  } };

  /* ================= 15) AI Research ================= */
  S.research = { render: function (body) {
    var list = NX.el("div", {});
    function paint() {
      list.innerHTML = "";
      var exps = NX.ls.get("experiments", []);
      if (!exps.length) { list.appendChild(K.p("لا توجد تجارب مسجلة. شغّل خط تدريب من Training Lab.", "nxai-dim")); return; }
      exps.slice(0, 12).forEach(function (e) {
        list.appendChild(NX.el("div", { class: "nxai-msg" }, [
          NX.el("b", { text: e.id + " · " + e.kind }),
          NX.el("div", { class: "body", text: "بيانات: " + e.dataset + " · هدف: " + e.target + " · seed: " + e.seed +
            "\nصفوف: " + e.rows + " · تقسيم: " + e.split + " · زمن: " + e.ms + "ms\n" + JSON.stringify(e.metrics) })
        ]));
      });
    }
    paint();

    body.appendChild(K.card("سجل التجارب", [
      K.p("كل تجربة تسجّل البذرة والتقسيم والبيانات والمقاييس، فإعادة تشغيلها بنفس البذرة تعطي نفس النتيجة.", ""),
      list,
      K.row([
        K.btn("صدّر التقرير", function () {
          var exps = NX.ls.get("experiments", []);
          var md = "# تقرير تجارب nxai\n\n" + exps.map(function (e) {
            return "## " + e.id + "\n- البيانات: " + e.dataset + "\n- الهدف: " + e.target +
              "\n- النوع: " + e.kind + "\n- Seed: " + e.seed + "\n- الصفوف: " + e.rows +
              "\n- المقاييس: `" + JSON.stringify(e.metrics) + "`\n";
          }).join("\n");
          NX.download("nxai-experiments.md", md, "text/markdown;charset=utf-8");
        }),
        K.btn("مسح", function () { NX.ls.set("experiments", []); paint(); })
      ])
    ]));

    body.appendChild(K.card("إعادة الإنتاج", [
      K.p("شرط إعادة الإنتاج المحقق هنا: نفس البيانات + نفس البذرة + نفس التقسيم = نفس النتيجة. جرّب تشغيل نفس الخط مرتين وقارن المقاييس.", ""),
      K.row([K.badge("seed ثابت", "ok"), K.badge("تقسيم ثابت", "ok"), K.badge("سجل مقاييس", "ok")])
    ]));
  } };

  /* ================= 16) Security / Privacy ================= */
  S.security = { render: function (body) {
    var pol = NX.policy.get();
    var out = K.out(true);

    function toggle(label, key) {
      var cb = NX.el("input", { type: "checkbox" });
      cb.checked = !!pol[key];
      cb.onchange = function () { NX.policy.set({ [key]: cb.checked }); pol = NX.policy.get(); NX.toast("اتحدثت السياسة"); };
      return NX.el("label", { class: "nxai-dim" }, [cb, document.createTextNode(" " + label)]);
    }

    body.appendChild(K.card("السياسة", [
      K.row([toggle("السماح بالإرسال السحابي", "allowCloud"), toggle("تنقيح الأسرار قبل الإرسال", "redactSecrets"), toggle("سجل تدقيق", "audit")]),
      K.p("السقف الحالي للسياق: " + pol.maxContextBytes + " بايت · " + pol.maxFiles + " ملفات.", "nxai-dim")
    ]));

    body.appendChild(K.card("فحص الأسرار", [
      K.row([K.btn("افحص المشروع", function () {
        NX.need(["security"]).then(function () {
          var f = NX.security.scanProject();
          if (!f.length) return out.textContent = "لم يتم العثور على أسرار معروفة.";
          out.textContent = f.map(function (x) { return x.file + ":" + x.line + " · " + x.kind + " · " + x.value; }).join("\n");
        });
      }, true), K.btn("افحص التحديد", function () {
        var s = NX.ctx.selection();
        if (!s) return NX.toast("لا يوجد تحديد");
        NX.need(["security"]).then(function () {
          var f = NX.security.scan(s, { pii: true });
          out.textContent = f.length ? f.map(function (x) { return "سطر " + x.line + " · " + x.kind + " · " + x.value; }).join("\n") : "نظيف.";
        });
      })]),
      out
    ]));

    var auditBox = NX.el("div", {});
    function paintAudit() {
      auditBox.innerHTML = "";
      var a = NX.audit.list();
      if (!a.length) { auditBox.appendChild(K.p("السجل فاضي.", "nxai-dim")); return; }
      a.slice(0, 15).forEach(function (x) {
        auditBox.appendChild(NX.el("div", { class: "nxai-dim", text: new Date(x.t).toLocaleTimeString("ar-EG") + " · " + x.kind + " · " + JSON.stringify(x).slice(0, 160) }));
      });
    }
    paintAudit();
    body.appendChild(K.card("سجل التدقيق", [auditBox, K.row([K.btn("حدّث", paintAudit), K.btn("امسح", function () { NX.audit.clear(); paintAudit(); })])]));
  } };

  /* ================= 17) Remote Runtime ================= */
  S.remote = { render: function (body) {
    var c = NX.remote.cfg();
    var url = K.inp("https://xxxx-8080.app.github.dev", c.url || "");
    var tok = NX.el("input", { class: "nxai-inp", type: "password", placeholder: "توكن (اختياري)", value: c.token || "" });
    var out = K.out(true);

    body.appendChild(K.card("الاتصال", [
      K.warn("التنفيذ البعيد يحتاج خدمة تشتغل عندك (Codespaces). من غيرها كل الوظائف هنا ستقول غير متاح بصراحة."),
      K.row([url, tok]),
      K.row([K.btn("احفظ", function () { NX.remote.setCfg({ url: url.value.trim(), token: tok.value.trim() }); NX.toast("اتحفظ"); }),
             K.btn("اختبر /health", function () {
               out.textContent = "…";
               NX.need(["remote"]).then(function () { return NX.remote.health(); })
                 .then(function (r) { out.textContent = "OK\n" + JSON.stringify(r, null, 2); })
                 .catch(function (e) { out.textContent = "غير متاح: " + e.message; });
             }, true)])
    ]));

    var job = NX.remote.manifest({ type: "train", cpu: 2, gpu: 0, memGB: 4, notes: "تجربة" });
    var jobOut = K.out(false);
    body.appendChild(K.card("إرسال وظيفة", [
      K.p("مخطّط وظيفة جاهز. عدّله كما تريد ثم أرسله.", ""),
      K.row([K.btn("اعرض المخطّط", function () { jobOut.textContent = JSON.stringify(job, null, 2); }),
             K.btn("أرسل", function () {
               jobOut.textContent = "…";
               NX.need(["remote"]).then(function () { return NX.remote.submit(job); })
                 .then(function (r) { jobOut.textContent = JSON.stringify(r, null, 2); })
                 .catch(function (e) { jobOut.textContent = "فشل: " + e.message; });
             }, true)]),
      jobOut, out
    ]));
  } };
})();

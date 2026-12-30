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
            r = r || {};
            var items = r.items || [];
            out.textContent = "متوسط التشابه: " + (r.avg == null ? "-" : r.avg) +
              "\nمطابق تمامًا: " + (r.exact || 0) + "/" + (r.n || items.length) +
              "\nمتوسط الزمن: " + (r.avgMs || 0) + "ms" +
              (r.errors ? "\nفشل نداءات: " + r.errors + " من " + (r.n || items.length) + " (المزوّد مش متاح أو السقف خلص — الأخطاء ظاهرة تحت)" : "") +
              "\n" + items.map(function (i) { return (i.score == null ? "-" : i.score) + " | " + i.q + " → " + String(i.got || "").slice(0, 60); }).join("\n");
            paint();
          }).catch(function (e) { out.textContent = "فشل: " + (e && e.message || e); });
        } else {
          if (!mSel.value || !dSel.value) return out.textContent = "اختر نموذجًا ومجموعة";
          NX.need(["eval"]).then(function () { return NX.eval.modelEval(mSel.value, dSel.value, {}); })
            .then(function (r) {
              out.textContent = JSON.stringify(r.result.metrics, null, 2);
              NX.ls.set("evalPick", { model: mSel.value, dataset: dSel.value });
              if (!document.getElementById("nxaiToCard")) {
                out.appendChild(NX.el("div", { id: "nxaiToCard", style: "margin-top:8px" }, [
                  K.btn("افتح بطاقة النموذج في MLOps", function () { NX.ui.show("mlops"); }),
                  K.btn("قيّم نموذجًا آخر", function () { mSel.value = ""; out.textContent = ""; })
                ]));
              }
              paint();
            })
            .catch(function (e) { out.textContent = "فشل: " + e.message; });
        }
      }, true)]),
      out
    ]));
    body.appendChild(K.card("آخر التقييمات", [list]));

    NX.need(["train"]).then(function () {
      NX.train.models().forEach(function (n) { mSel.appendChild(NX.el("option", { value: n, text: n })); });
      var pick = NX.ls.get("evalPick", null);
      if (pick) {
        if (pick.model) { mSel.value = pick.model; mode.value = "model"; }
        if (pick.dataset) dSel.value = pick.dataset;
        NX.ls.del("evalPick");
        NX.toast("جاهز للتقييم: " + (pick.model || ""));
      }
    });
  } };

  function servingSnippet(name, rec) {
    var w = (rec.params && rec.params.w) || [], b = (rec.params && rec.params.b) || 0;
    var sc = (rec.params && rec.params.scaler) || { mean: [], std: [] };
    return [
      "# خدمة النموذج " + name + " (" + rec.kind + ") — شغّلها في Runtime بعيد",
      "from fastapi import FastAPI",
      "from pydantic import BaseModel",
      "app = FastAPI()",
      "W = " + JSON.stringify(w),
      "B = " + JSON.stringify(b),
      "MEAN = " + JSON.stringify(sc.mean || []),
      "STD = " + JSON.stringify(sc.std || []),
      "",
      "class Row(BaseModel):",
      "    x: list[float]",
      "",
      "@app.post('/predict')",
      "def predict(r: Row):",
      "    z = B + sum(w * ((v - m) / (s or 1)) for w, v, m, s in zip(W, r.x, MEAN, STD))",
      "    return {'pred': z}",
      "",
      "# التشغيل: uvicorn main:app --host 0.0.0.0 --port 8000",
      "# ثم أرسل الوظيفة من قسم Remote Runtime."
    ].join("\n");
  }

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
                  var ev = (NX.eval.list() || []).filter(function (e) { return e.name === "model:" + n; })[0];
                  out.textContent = JSON.stringify({
                    name: n, kind: rec.kind, createdAt: rec.createdAt, meta: rec.meta,
                    lastEval: ev ? ev.result.metrics : null,
                    params: { w: rec.params && rec.params.w, b: rec.params && rec.params.b },
                    hash: hash(JSON.stringify(rec.params))
                  }, null, 2);
                }),
                K.btn("كود خدمة", function () {
                  out.textContent = servingSnippet(n, rec);
                }),
                K.btn("صدّر JSON", function () {
                  var js = JSON.stringify(rec, null, 2);
                  out.textContent = js;                    /* يظهر في الصفحة */
                  NX.download(n + ".model.json", js, "application/json");  /* وينزل كمان */
                  NX.toast("اتصدّر " + n + ".model.json (" + js.length + " حرف)");
                }),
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
    var reportOut = K.out(true);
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
      reportOut,
      K.row([
        K.btn("صدّر التقرير", function () {
          var exps = NX.ls.get("experiments", []);
          var now = new Date().toLocaleString("ar-EG");
          var head = "# تقرير تجارب nxai\n\n- تاريخ التصدير: " + now + "\n- عدد التجارب: " + exps.length +
            "\n- عدد النماذج المحفوظة: " + (NX.ls.get("model:list", []) || []).length + "\n\n";
          var body = exps.length ? exps.map(function (e) {
            return "## " + e.id + "\n- البيانات: " + e.dataset + "\n- الهدف: " + e.target +
              "\n- النوع: " + e.kind + "\n- Seed: " + e.seed + "\n- الصفوف: " + e.rows +
              "\n- التقسيم: " + e.split + "\n- الزمن: " + e.ms + "ms" +
              "\n- المقاييس: `" + JSON.stringify(e.metrics) + "`\n";
          }).join("\n") : "لا توجد تجارب مسجلة حتى الآن. شغّل خط تدريب من Training Lab ثم أعد التصدير.\n";
          var md = head + body + "\n---\nشرط إعادة الإنتاج: نفس البيانات + نفس البذرة + نفس التقسيم = نفس النتيجة.\n";
          reportOut.textContent = md;
          NX.download("nxai-experiments.md", md, "text/markdown;charset=utf-8");
          NX.toast("اتصدّر التقرير (" + exps.length + " تجربة)");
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
    var url = K.inp("https://xxxx-8787.app.github.dev", c.url || "");
    var tok = NX.el("input", { class: "nxai-inp", type: "password", placeholder: "توكن (اختياري)", value: c.token || "" });
    var health = K.out(false);
    var cmd = NX.el("input", { class: "nxai-inp", placeholder: "الأمر، مثال: node -e console.log(42)", value: "node -e \"console.log(42)\"" });
    var logs = K.out(false);
    var status = NX.el("div", { class: "nxai-dim" });
    var currentJob = null, poll = null;

    function stopPoll() { if (poll) { clearInterval(poll); poll = null; } }

    body.appendChild(K.card("الاتصال", [
      K.warn("التنفيذ البعيد يحتاج خدمة تشتغل عندك. السيرفر جاهز في assets/nxai/runtime/server.mjs (Node، بلا اعتماديات)."),
      K.row([url, tok]),
      K.row([
        K.btn("احفظ", function () { NX.remote.setCfg({ url: url.value.trim(), token: tok.value.trim() }); NX.toast("اتحفظ"); }),
        K.btn("اختبر /health", function () {
          health.textContent = "…";
          NX.need(["remote"]).then(function () { return NX.remote.health(); })
            .then(function (r) { health.textContent = "OK\n" + JSON.stringify(r, null, 2); })
            .catch(function (e) { health.textContent = "غير متاح: " + e.message; });
        }, true)
      ]),
      health,
      K.p("التشغيل عندك: node assets/nxai/runtime/server.mjs — ثم ضع الرابط هنا (من Codespaces: تبويب Ports → Public URL).", "nxai-dim")
    ]));

    /* ---- Runtime محلي: شغال فورًا بلا سيرفر ---- */
    var lout = K.out(false);
    var lcmd = NX.el("input", { class: "nxai-inp", placeholder: "كود JavaScript، مثال: console.log(6*7)", value: "console.log(6*7)" });
    body.appendChild(K.card("Runtime محلي (داخل المتصفح) — شغال من غير سيرفر", [
      K.p("محرك تنفيذ JavaScript في Worker معزول. بيشتغل فورًا وبيدّيك نفس شكل الرد (health + وظيفة + سجل + exit code) من غير أي خدمة خارجية.", ""),
      K.row([
        K.btn("اختبر /health المحلي", function () {
          lout.textContent = "…";
          NX.need(["remote"]).then(function () { return NX.remote.localHealth(); }).then(function (h) {
            lout.textContent = JSON.stringify(h, null, 2);
          }).catch(function (e) { lout.textContent = "فشل: " + e.message; });
        }, true),
        K.btn("شغّل وظيفة محليًا", function () {
          lout.textContent = "…";
          NX.need(["remote"]).then(function () { return NX.remote.localRun(lcmd.value, 8000); }).then(function (r) {
            lout.textContent = "[" + r.state + "] exit=" + r.exitCode + " · " + (r.ms || 0) + "ms\n" + (r.logs || []).join("\n");
          }).catch(function (e) { lout.textContent = "فشل: " + e.message; });
        }, true)
      ]),
      lcmd,
      K.p("الحد: JavaScript بس (مش Node، ومفيش وصول لملفات أو شبكة). لو محتاج Python/GPU استخدم Runtime البعيد تحت.", "nxai-dim"),
      lout
    ]));

    body.appendChild(K.card("خطوات التشغيل في Codespace (5 خطوات)", [
      K.p("1) افتح المستودع في GitHub → Code → Codespaces → Create codespace.", ""),
      K.p("2) في الترمنال: node assets/nxai/runtime/server.mjs — لازم تشوف: nxai-runtime on http://0.0.0.0:8787", ""),
      K.p("3) تبويب PORTS تحت → لاقي المنفذ 8787 → كليك يمين → Port Visibility → Public.", ""),
      K.p("4) انسخ رابط الـForwarded Address (بيقى بالشكل https://xxx-8787.app.github.dev) وحطه فوق في خانة الرابط.", ""),
      K.p("5) اضغط «اختبر /health». لو رجع JSON فيه ok:true يبقى الاتصال شغال.", ""),
      K.p("الرابط لازم https — سياسة CSP في الصفحة بتمنع http. ولو حطيت NXAI_TOKEN في البيئة، حط نفس التوكن في خانة التوكن.", "nxai-dim")
    ]));

    body.appendChild(K.card("تشغيل وظيفة", [
      K.row([cmd]),
      K.row([
        K.btn("أرسل", function () {
          stopPoll(); logs.textContent = "…"; status.textContent = "";
          var parts = [];
          try { parts = JSON.parse("[" + cmd.value + "]"); } catch (e) { parts = cmd.value.split(/\s+/); }
          var job = NX.remote.manifest({ type: "run", command: parts, timeoutSec: 120, notes: "من واجهة nxai" });
          NX.need(["remote"]).then(function () { return NX.remote.submit(job); }).then(function (r) {
            currentJob = r.id;
            status.textContent = "وظيفة " + r.id + " · " + r.state;
            var seen = 0;
            poll = setInterval(function () {
              NX.remote.status(currentJob).then(function (st) {
                status.textContent = "وظيفة " + currentJob + " · " + st.state + (st.exitCode != null ? " · exit=" + st.exitCode : "") + " · " + st.ms + "ms";
                return NX.remote.logs(currentJob).then(function (l) {
                  var lines = (l.lines || []).slice(seen);
                  seen = l.next || seen;
                  if (lines.length) logs.textContent += (logs.textContent === "…" ? "" : "") + lines.join("");
                  if (st.state === "done" || st.state === "failed" || st.state === "canceled") stopPoll();
                });
              }).catch(function (e) { status.textContent = "خطأ: " + e.message; stopPoll(); });
            }, 1500);
          }).catch(function (e) { logs.textContent = "فشل الإرسال: " + e.message; });
        }, true),
        K.btn("ألغِ", function () {
          if (!currentJob) return;
          NX.remote.cancel(currentJob).then(function (r) { status.textContent = "أُلغيت: " + r.state; stopPoll(); })
            .catch(function (e) { status.textContent = "تعذر الإلغاء: " + e.message; });
        })
      ]),
      status, logs
    ]));

    body.appendChild(K.card("الوظائف الثقيلة (GPU / تدريب)", [
      K.p("نفس الـAPI بيشغّل تدريبًا أو Fine-tuning لو السيرفر شغّال على جهاز فيه GPU. المخطّط جاهز في قسم Fine-tuning.", ""),
      K.row([K.badge("CPU: جاهز", "ok"), K.badge("GPU: حسب السيرفر", "part")])
    ]));
  } };
})();

/* Nexora AI Engineering — الأقسام 1..3: Assistant / Models Lab / LLM-HF */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;
  var S = NX.sections;

  /* ---------- عدة بناء مشتركة ---------- */
  var K = NX.ui.kit = {
    card: function (title, kids) {
      return NX.el("div", { class: "nxai-card" }, [NX.el("h3", { text: title })].concat(kids || []));
    },
    p: function (t, cls) { return NX.el("p", { class: cls || "", text: t }); },
    row: function (kids) { return NX.el("div", { class: "nxai-row" }, kids); },
    inp: function (ph, val) { return NX.el("input", { class: "nxai-inp", placeholder: ph || "", value: val || "" }); },
    ta: function (ph, val, rtl) { return NX.el("textarea", { class: "nxai-ta" + (rtl ? " rtl" : ""), placeholder: ph || "", rows: 4 }, [document.createTextNode(val || "")]); },
    sel: function (opts, val) {
      var s = NX.el("select", { class: "nxai-sel" });
      (opts || []).forEach(function (o) {
        var op = NX.el("option", { value: o.v, text: o.t });
        if (String(o.v) === String(val)) op.selected = true;
        s.appendChild(op);
      });
      return s;
    },
    btn: function (label, fn, primary) {
      return NX.el("button", { class: "nxai-btn" + (primary ? " primary" : ""), type: "button", onclick: fn, text: label });
    },
    out: function (rtl) { return NX.el("div", { class: "nxai-out" + (rtl ? " rtl" : "") }); },
    badge: function (t, kind) { return NX.el("span", { class: "nxai-badge " + (kind || ""), text: t }); },
    kv: function (pairs) {
      return NX.el("div", { class: "nxai-kv" }, pairs.map(function (p) {
        return NX.el("div", {}, [NX.el("b", { text: String(p[1]) }), NX.el("span", { text: p[0] })]);
      }));
    },
    warn: function (t) { return NX.el("div", { class: "nxai-warn", text: t }); }
  };

  /* ================= 1) Assistant ================= */
  S.assistant = { render: function (body) {
    var chat = NX.ls.get("chat", []);
    var box = NX.el("div", { class: "nxai-chat", id: "nxChat" });
    function paint() {
      box.innerHTML = "";
      if (!chat.length) box.appendChild(K.p("المحادثة فاضية. اكتب سؤالك، وحدد كود في المحرر لو عايز تسأل عنه.", "nxai-dim"));
      chat.slice(-40).forEach(function (m) {
        box.appendChild(NX.el("div", { class: "nxai-msg " + (m.role === "user" ? "me" : "") }, [
          NX.el("b", { text: m.role === "user" ? "أنت" : "AI" }),
          NX.el("div", { class: "body", text: m.content })
        ]));
      });
      box.scrollTop = box.scrollHeight;
    }
    paint();

    var ctxSel = K.sel([
      { v: "sel", t: "التحديد الحالي" },
      { v: "file", t: "الملف الحالي" },
      { v: "project", t: "المشروع (بحد أقصى)" },
      { v: "none", t: "بدون سياق" }
    ], NX.ls.get("ctxMode", "sel"));
    var provSel = K.sel(NX.need(["llm"]).then ? [] : [], "");
    var provWrap = K.sel([{ v: "", t: "…" }], "");
    NX.need(["llm"]).then(function () {
      provWrap.innerHTML = "";
      NX.llm.providers().forEach(function (p) {
        var o = NX.el("option", { value: p.id, text: (p.id === "free" ? "مجاني" : p.label.split(" ")[0]) + (p.hasKey ? " ✓" : "") });
        if (p.id === (NX.llm.cfg().provider || "free")) o.selected = true;
        provWrap.appendChild(o);
      });
    });

    var idxSel = K.sel([{ v: "", t: "بدون فهرس" }], "");
    NX.need(["vector"]).then(function () {
      return NX.vector.list();
    }).then(function (l) {
      l.forEach(function (x) { idxSel.appendChild(NX.el("option", { value: x.name, text: x.name + " (" + x.count + ")" })); });
    }).catch(function () {});

    var input = K.ta("اكتب سؤالك…", "", true);
    input.style.minHeight = "70px";

    function contextText() {
      var mode = ctxSel.value, pol = NX.policy.get(), out = [];
      if (mode === "sel") { var s = NX.ctx.selection(); if (s) out.push("الكود المحدد:\n```\n" + s.slice(0, pol.maxContextBytes) + "\n```"); }
      else if (mode === "file") out.push("الملف " + NX.ctx.activeName() + ":\n```\n" + NX.ctx.code().slice(0, pol.maxContextBytes) + "\n```");
      else if (mode === "project") {
        var files = NX.ctx.files().slice(0, pol.maxFiles), used = 0;
        files.forEach(function (f) {
          var piece = f.code.slice(0, Math.max(400, Math.floor(pol.maxContextBytes / files.length)));
          used += piece.length;
          out.push("--- " + f.name + " ---\n" + piece);
        });
      }
      return out.join("\n\n");
    }

    function send() {
      var text = input.value.trim();
      if (!text) return;
      input.value = "";
      chat.push({ role: "user", content: text });
      paint(); NX.ls.set("chat", chat);
      var pending = NX.el("div", { class: "nxai-msg" }, [NX.el("b", { text: "AI" }), NX.el("div", { class: "body", text: "…" })]);
      box.appendChild(pending); box.scrollTop = box.scrollHeight;

      var msgs = [{ role: "system", content: "أنت مساعد هندسة ذكاء اصطناعي داخل محرر أكواد اسمه Nexora. أجب بالعربية البسيطة، وكن محددًا وعمليًا." }];
      var ctx = contextText();
      var rag = "";
      var pIdx = idxSel.value;
      var chain = pIdx ? NX.vector.query(pIdx, text, 5).then(function (r) {
        rag = r.map(function (x, i) { return "[" + (i + 1) + "] " + String(x.meta.text || "").slice(0, 400); }).join("\n");
      }).catch(function () {}) : Promise.resolve();

      chain.then(function () {
        if (rag) msgs.push({ role: "system", content: "مقتطفات من فهرس المشروع (استخدمها وأشر لأرقامها):\n" + rag });
        if (ctx) msgs.push({ role: "system", content: "سياق الكود:\n" + ctx });
        msgs.push({ role: "user", content: text });
        return NX.need(["llm"]).then(function () {
          return NX.llm.chat({ messages: msgs, provider: provWrap.value || undefined, maxTokens: 900 });
        });
      }).then(function (r) {
        pending.remove();
        chat.push({ role: "assistant", content: r.text + "\n\n(" + r.provider + " · " + r.ms + "ms)" });
        NX.ls.set("chat", chat); paint();
      }).catch(function (e) {
        pending.remove();
        chat.push({ role: "assistant", content: "تعذر: " + e.message });
        NX.ls.set("chat", chat); paint();
      });
    }

    body.appendChild(K.card("Assistant", [
      K.row([provWrap, ctxSel, idxSel]),
      box,
      input,
      K.row([
        K.btn("إرسال", send, true),
        K.btn("أضف التحديد للرسالة", function () {
          var s = NX.ctx.selection();
          if (!s) return NX.toast("مفيش تحديد في المحرر");
          input.value += (input.value ? "\n\n" : "") + s.slice(0, 2000);
        }),
        K.btn("مسح المحادثة", function () { chat = []; NX.ls.set("chat", []); paint(); })
      ]),
      K.p("كل إرسال يمر على سياسة nxai (تنقيح الأسرار + سجل تدقيق).", "nxai-dim")
    ]));
  } };

  /* ================= 2) Models Lab ================= */
  S.modelslab = { render: function (body) {
    var wrap = NX.el("div", {});
    body.appendChild(wrap);
    NX.need(["llm"]).then(function () {
      var provs = NX.llm.providers();
      var u = NX.llm.usage();
      wrap.appendChild(K.kv([["نداءات", u.calls], ["توكن داخل", u.inTok], ["توكن خارج", u.outTok], ["متوسط ms", u.calls ? Math.round(u.ms / u.calls) : 0]]));
      provs.forEach(function (p) {
        var keyInp = NX.el("input", { class: "nxai-inp", type: "password", placeholder: "المفتاح (يُخزَّن على جهازك فقط)", value: NX.llm.keyFor(p.id) });
        var modelInp = NX.el("input", { class: "nxai-inp", placeholder: "اسم النموذج", value: (NX.llm.cfg().models || {})[p.id] || p.model });
        var out = K.out(true);
        var card = K.card(p.label + (p.hasKey ? " ✓" : ""), [
          K.p(p.note + " · الطبقة: " + p.tier, "nxai-dim"),
          K.row([keyInp, K.btn("احفظ المفتاح", function () {
            var c = NX.llm.cfg(); c.keys = c.keys || {}; c.keys[p.id] = keyInp.value.trim();
            NX.llm.setCfg({ keys: c.keys, provider: p.id });
            NX.toast("اتحفظ المفتاح على جهازك"); NX.ui.show("modelslab");
          })]),
          K.row([modelInp, K.btn("اختبر النداء", function () {
            out.textContent = "…";
            var c = NX.llm.cfg(); c.models = c.models || {}; c.models[p.id] = modelInp.value.trim();
            NX.llm.setCfg({ models: c.models });
            var t0 = Date.now();
            NX.llm.chat({ messages: [{ role: "user", content: "اكتب جملة واحدة تقول إن الاتصال شغال." }],
              provider: p.id, model: modelInp.value.trim(), maxTokens: 60 }).then(function (r) {
              out.textContent = "OK " + (Date.now() - t0) + "ms\n" + r.text.slice(0, 300);
            }).catch(function (e) { out.textContent = "فشل: " + e.message; });
          })])
        ]);
        if (p.id !== "free") card.appendChild(K.p("ملاحظة: المفتاح يُحفظ في localStorage على جهازك، وأي سكربت على نفس النطاق يمكنه قراءته.", "nxai-dim"));
        card.appendChild(out);
        wrap.appendChild(card);
      });
      wrap.appendChild(K.card("الاستهلاك", [
        K.row([K.btn("تصفير العدّاد", function () { NX.llm.resetUsage(); NX.ui.show("modelslab"); })]),
        K.p("العدّاد تقديري (توكن = تقدير من عدد الحروف)، وليس فاتورة المزوّد.", "nxai-dim")
      ]));
    });
  } };

  /* ================= 3) LLM / Hugging Face ================= */
  S.llm = { render: function (body) {
    var q = K.inp("ابحث في نماذج Hugging Face، مثال: arabic embeddings", "");
    var out = K.out(true);
    var meta = NX.el("div", { class: "nxai-dim" });
    body.appendChild(K.card("كتالوج Hugging Face", [
      K.row([q, K.btn("ابحث", function () {
        var term = q.value.trim(); if (!term) return;
        out.textContent = "…"; meta.textContent = "";
        var url = "https://huggingface.co/api/models?search=" + encodeURIComponent(term) + "&limit=12&full=false";
        fetch(url).then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.json();
        }).then(function (list) {
          out.textContent = "";
          if (!list.length) { out.textContent = "لا نتائج"; return; }
          list.forEach(function (m) {
            out.appendChild(NX.el("div", { class: "nxai-msg" }, [
              NX.el("b", { text: m.id }),
              NX.el("div", { class: "body", text: "⬇ " + (m.downloads || 0) + " · ♥ " + (m.likes || 0) + " · " + (m.pipeline_tag || "-") + (m.tags ? "\n" + m.tags.slice(0, 8).join(", ") : "") })
            ]));
          });
          meta.textContent = "النتائج من huggingface.co مباشرة. تشغيل النموذج نفسه يحتاج ONNX Runtime (غير مضمّن بعد).";
        }).catch(function (e) {
          out.textContent = "تعذر الوصول لـHugging Face: " + e.message + "\nقد يكون الشبكة أو CORS.";
        });
      })])
    ]));
    body.appendChild(K.card("حالة LLM داخل نيكسورا", [
      K.p("المسار الحالي: استدعاء عبر HTTP لمزوّد خارجي. لا يوجد نموذج LLM يعمل داخل التطبيق.", ""),
      K.p("WebLLM ممكن تقنيًا لكنه يحتاج WebGPU وذاكرة كبيرة، وغير واقعي على الهاتف. مسجّل كخيار اختياري في التقرير.", "nxai-dim"),
      meta, out
    ]));
  } };

  /* ================= 4) Tokenizers / Datasets ================= */
  S.tok = { render: function (body) {
    var src = K.ta("حط نصًا للتدريب (أو استخدم ملف المشروع الحالي)", "", true);
    src.value = NX.ctx.code().slice(0, 60000);
    var vocab = K.inp("حجم المفردات", "512");
    var out = K.out(true);
    var saved = NX.el("div", {});

    function paintSaved() {
      saved.innerHTML = "";
      var l = NX.tokenizer.list();
      if (!l.length) { saved.appendChild(K.p("لا يوجد tokenizer محفوظ بعد.", "nxai-dim")); return; }
      l.forEach(function (n) {
        var tk = NX.tokenizer.get(n);
        saved.appendChild(K.row([
          NX.el("span", { class: "nxai-chip", html: "<b>" + NX.esc(n) + "</b>مفردات: " + (tk ? tk.vocabSize : "?") }),
          K.btn("احذف", function () { NX.tokenizer.remove(n); paintSaved(); })
        ]));
      });
    }

    body.appendChild(K.card("تدريب Tokenizer (BPE محلي)", [
      K.p("التدريب يحدث داخل المتصفح على النص اللي تحدده. لا يُرسل أي شيء لأي خدمة.", ""),
      src,
      K.row([vocab, K.btn("درّب", function () {
        out.textContent = "…";
        try {
          var t0 = Date.now();
          var tk = NX.tokenizer.train(src.value, { vocabSize: Number(vocab.value) || 512 });
          var sample = NX.tokenizer.encode(tk, src.value.slice(0, 4000));
          var ratio = (src.value.slice(0, 4000).length / (sample.count || 1)).toFixed(2);
          out.textContent = "خلص في " + (Date.now() - t0) + "ms\nمفردات: " + tk.vocabSize +
            "\nرموز النص التجريبي: " + sample.count + "\nضغط: " + ratio + " حرف/رمز" +
            "\nأول 24 رمز: " + sample.tokens.slice(0, 24).join(" · ");
          NX.ls.set("tk:tmp", tk);
          NX.toast("تم التدريب");
        } catch (e) { out.textContent = "فشل: " + e.message; }
      }, true)])
    ]));

    var nameInp = K.inp("اسم الحفظ", "tk-" + new Date().toISOString().slice(5, 16).replace(/[:T]/g, ""));
    body.appendChild(K.card("حفظ واستخدام", [
      K.row([nameInp, K.btn("احفظ", function () {
        var tk = NX.ls.get("tk:tmp", null);
        if (!tk) return NX.toast("درّب أولًا");
        var n = nameInp.value.trim() || "tk";
        NX.tokenizer.save(n, tk); NX.tokenizer.add(n); paintSaved(); NX.toast("اتحفظ: " + n);
      })]),
      saved, out
    ]));

    var encIn = K.ta("نص للتقطيع", "print('hello')", false);
    var encOut = K.out(false);
    var pick = K.sel([{ v: "", t: "اختر tokenizer" }], "");
    NX.tokenizer.list().forEach(function (n) { pick.appendChild(NX.el("option", { value: n, text: n })); });
    body.appendChild(K.card("تقطيع نص", [
      K.row([pick, K.btn("قطّع", function () {
        var tk = NX.tokenizer.get(pick.value);
        if (!tk) return NX.toast("اختر tokenizer محفوظ");
        var r = NX.tokenizer.encode(tk, encIn.value);
        encOut.textContent = "عدد الرموز: " + r.count + "\n" + r.tokens.slice(0, 60).join(" · ");
      })]),
      encIn, encOut
    ]));

    var dsName = K.inp("اسم المجموعة", "ds1");
    var dsText = K.ta("CSV أو JSONL أو نص", "a,b\n1,2\n3,4", false);
    var dsKind = K.sel([{ v: "csv", t: "CSV" }, { v: "jsonl", t: "JSONL" }, { v: "text", t: "نص" }], "csv");
    var dsOut = K.out(true);
    body.appendChild(K.card("مجموعات البيانات", [
      K.row([dsKind, dsName]),
      dsText,
      K.row([K.btn("استورد", function () {
        try {
          var n = dsName.value.trim() || "ds";
          var pr = dsKind.value === "csv" ? NX.dataset.fromCSV(n, dsText.value)
                 : dsKind.value === "jsonl" ? NX.dataset.fromJSONL(n, dsText.value)
                 : NX.dataset.fromText(n, dsText.value);
          pr.then(function (r) {
            dsOut.textContent = "تم: " + r.name + " · صفوف: " + r.rows + " · أعمدة: " + r.cols;
            NX.toast("اتحفظت المجموعة");
          });
        } catch (e) { dsOut.textContent = "فشل: " + e.message; }
      }, true), K.btn("اعرض القائمة", function () {
        dsOut.textContent = NX.dataset.list().join("\n") || "لا توجد مجموعات";
      })]),
      dsOut
    ]));
    paintSaved();
  } };

  /* ================= 5) Embeddings ================= */
  S.embed = { render: function (body) {
    body.appendChild(K.card("نموذج التمثيل الحالي", [
      K.p(NX.embed.describe(), ""),
      K.row([K.badge(NX.embed.modelName, "part"), K.badge(NX.embed.DIM + " بُعد", "ok")])
    ]));

    var t1 = K.ta("النص الأول", "", true);
    var t2 = K.ta("النص الثاني", "", true);
    var out = K.out(false);
    body.appendChild(K.card("تشابه نصّين", [
      t1, t2,
      K.row([K.btn("احسب التشابه", function () {
        var a = NX.embed.encode(t1.value), b = NX.embed.encode(t2.value);
        out.textContent = "cosine = " + NX.embed.cosine(a, b).toFixed(4) +
          "\nأول 8 أبعاد للنص الأول: " + Array.from(a.slice(0, 8)).map(function (x) { return x.toFixed(3); }).join(", ");
      }, true)]),
      out
    ]));

    var q = K.ta("استعلام للبحث في المشروع", "", true);
    var res = K.out(true);
    body.appendChild(K.card("بحث سريع في المشروع", [
      q,
      K.row([K.btn("ابحث", function () {
        var files = NX.ctx.files();
        if (!files.length) return NX.toast("لا يوجد مشروع مفتوح");
        var docs = [];
        files.forEach(function (f) {
          NX.embed.chunk(f.code, { chunkSize: 700, overlap: 100 }).forEach(function (c, i) {
            docs.push({ id: f.name + "#" + i, text: c.text, meta: { file: f.name, start: c.start } });
          });
        });
        var idf = NX.embed.buildIDF(docs.map(function (d) { return d.text; }));
        var qv = NX.embed.encode(q.value, idf);
        var scored = docs.map(function (d) { return { d: d, s: NX.embed.cosine(qv, NX.embed.encode(d.text, idf)) }; })
          .sort(function (a, b) { return b.s - a.s; }).slice(0, 6);
        res.innerHTML = "";
        scored.forEach(function (x) {
          res.appendChild(NX.el("div", { class: "nxai-msg" }, [
            NX.el("b", { text: x.d.meta.file + " @" + x.d.meta.start + " · " + x.s.toFixed(3) }),
            NX.el("div", { class: "body", text: x.d.text.slice(0, 260) })
          ]));
        });
        if (!scored.length) res.textContent = "لا نتائج";
      }, true)]),
      res
    ]));
  } };

  /* ================= 6) RAG / Vector DB ================= */
  S.rag = { render: function (body) {
    var srcSel = K.sel([{ v: "project", t: "ملفات المشروع" }, { v: "paste", t: "نص ألصقه" }], "project");
    var nameInp = K.inp("اسم الفهرس", "proj");
    var sizeInp = K.inp("حجم القطعة", "900");
    var paste = K.ta("النص", "", true);
    paste.style.display = "none";
    var out = K.out(true);
    var list = NX.el("div", {});
    srcSel.onchange = function () { paste.style.display = srcSel.value === "paste" ? "" : "none"; };

    function paintList() {
      NX.need(["vector"]).then(function () { return NX.vector.list(); }).then(function (l) {
        list.innerHTML = "";
        if (!l.length) { list.appendChild(K.p("لا يوجد فهرس بعد.", "nxai-dim")); return; }
        l.forEach(function (x) {
          list.appendChild(K.row([
            NX.el("span", { class: "nxai-chip", html: "<b>" + NX.esc(x.name) + "</b>" + x.count + " قطعة · " + x.dim + " بُعد" }),
            K.btn("احذف", function () { NX.vector.drop(x.name).then(paintList); })
          ]));
        });
      }).catch(function (e) { list.textContent = "تعذر قراءة الفهارس: " + e.message; });
    }
    paintList();

    body.appendChild(K.card("بناء فهرس", [
      K.row([srcSel, nameInp, sizeInp]),
      paste,
      K.row([K.btn("ابنِ الفهرس", function () {
        out.textContent = "…";
        NX.need(["vector"]).then(function () {
          var docs = [];
          if (srcSel.value === "paste") {
            NX.embed.chunk(paste.value, { chunkSize: Number(sizeInp.value) || 900 }).forEach(function (c, i) {
              docs.push({ id: "p#" + i, text: c.text, meta: { file: "paste", start: c.start } });
            });
          } else {
            var files = NX.ctx.files();
            if (!files.length) throw new Error("لا يوجد مشروع مفتوح");
            files.forEach(function (f) {
              NX.embed.chunk(f.code, { chunkSize: Number(sizeInp.value) || 900 }).forEach(function (c, i) {
                docs.push({ id: f.name + "#" + i, text: c.text, meta: { file: f.name, start: c.start, end: c.end } });
              });
            });
          }
          if (!docs.length) throw new Error("لا يوجد نص للفهرسة");
          var t0 = Date.now();
          return NX.vector.build(nameInp.value.trim() || "proj", docs).then(function (r) {
            out.textContent = "تم بناء " + r.count + " قطعة في " + (Date.now() - t0) + "ms";
            paintList();
          });
        }).catch(function (e) { out.textContent = "فشل: " + e.message; });
      }, true), K.btn("تحديث القائمة", paintList)]),
      out
    ]));

    body.appendChild(K.card("الفهارس", [list]));

    var idxSel = K.sel([{ v: "", t: "اختر فهرس" }], "");
    NX.need(["vector"]).then(function () { return NX.vector.list(); }).then(function (l) {
      l.forEach(function (x) { idxSel.appendChild(NX.el("option", { value: x.name, text: x.name })); });
    });
    var q = K.inp("سؤالك", "");
    var res = K.out(true);
    body.appendChild(K.card("استرجاع", [
      K.row([idxSel, q, K.btn("ابحث", function () {
        if (!idxSel.value) return NX.toast("اختر فهرس");
        res.textContent = "…";
        NX.vector.query(idxSel.value, q.value, 6).then(function (r) {
          res.innerHTML = "";
          if (!r.length) { res.textContent = "لا نتائج"; return; }
          r.forEach(function (x) {
            res.appendChild(NX.el("div", { class: "nxai-msg" }, [
              NX.el("b", { text: (x.meta.file || x.id) + " · " + x.score.toFixed(3) }),
              NX.el("div", { class: "body", text: String(x.meta.text || "").slice(0, 300) })
            ]));
          });
          NX.ls.set("lastRag", { index: idxSel.value, query: q.value, hits: r.length });
        });
      }, true)]),
      res,
      K.p("الفهرس يشتغل محليًا بالكامل. المساعد يستخدمه لو اخترته من قسم Assistant.", "nxai-dim"),
      K.p("تنبيه صادق: التمثيل الحالي لفظي (TF-IDF)، فالبحث يطابق الكلمات. اسأل بنفس لغة المحتوى: سؤال عربي على كود إنجليزي لن يجد شيئًا.", "nxai-warn")
    ]));
  } };

})();

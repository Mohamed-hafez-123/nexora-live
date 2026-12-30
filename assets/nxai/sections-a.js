/* Nexora AI Engineering — الأقسام 1..3: Assistant / Models Lab / LLM-HF */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;
  var S = NX.sections;

  var K = NX.ui.kit;   // يُعرَّف في ui.js قبل تحميل أي قسم

  /* استخراج الكود من رد فيه كتلة مسوّرة، وإلا النص كما هو */
  function extractCode(text) {
    var re = /```[a-zA-Z0-9_+\-]*\n([\s\S]*?)```/g, best = null, m;
    while ((m = re.exec(String(text || "")))) {
      if (!best || m[1].length > best.length) best = m[1];
    }
    if (best && best.trim().length > 0) return { isCode: true, text: best.replace(/\s+$/, "") + "\n" };
    return { isCode: false, text: String(text || "") };
  }

  /* ================= 1) Assistant ================= */
  S.assistant = { render: function (body) {
    var chat = NX.ls.get("chat", []);
    var box = NX.el("div", { class: "nxai-chat", id: "nxChat" });
    var stopBtn = null, ctrl = null;

    function msgEl(m, idx) {
      var el = NX.el("div", { class: "nxai-msg " + (m.role === "user" ? "me" : "") }, [
        NX.el("b", { text: m.role === "user" ? "أنت" : "AI" }),
        NX.el("div", { class: "body", text: m.content })
      ]);
      if (m.role === "assistant" && m.content && !/^تعذر/.test(m.content)) {
        var codeOnly = extractCode(m.content);
        el.appendChild(NX.el("div", { class: "nxai-row" }, [
          K.btn(codeOnly.isCode ? "أدخل الكود" : "أدخل في الكود", function () {
            var r = NX.ctx.insert(codeOnly.text);
            NX.toast(r.ok ? ("اتكتب في المحرر (" + (r.via === "monaco" ? "Monaco" : "المحرر") + ")") : ("فشل الإدخال: " + r.why), r.ok ? "" : "warn");
          }),
          K.btn("انسخ", function () {
            try { navigator.clipboard.writeText(m.content); NX.toast("اتنسخ"); } catch (e) { NX.toast("تعذر النسخ"); }
          })
        ]));
      }
      return el;
    }
    function paint() {
      box.innerHTML = "";
      if (!chat.length) box.appendChild(K.p("المحادثة فاضية. حدد كودًا في المحرر واسأل عنه.", "nxai-dim"));
      chat.slice(-40).forEach(function (m, i) { box.appendChild(msgEl(m, i)); });
      box.scrollTop = box.scrollHeight;
    }
    paint();

    var ctxSel = K.sel([
      { v: "sel", t: "التحديد الحالي" },
      { v: "file", t: "الملف الحالي" },
      { v: "project", t: "المشروع" },
      { v: "none", t: "بدون سياق" }
    ], NX.ls.get("ctxMode", "sel"));
    ctxSel.onchange = function () { NX.ls.set("ctxMode", ctxSel.value); refreshCtx(); };

    var provWrap = K.sel([{ v: "", t: "…" }], "");
    var idxSel = K.sel([{ v: "", t: "بدون فهرس" }], "");
    var ctxInfo = NX.el("div", { class: "nxai-dim", id: "nxCtxInfo" });
    function refreshCtx() {
      var n = 0;
      if (ctxSel.value === "sel") n = NX.ctx.selection().length;
      else if (ctxSel.value === "file") n = NX.ctx.code().length;
      else if (ctxSel.value === "project") n = NX.ctx.files().reduce(function (a, f) { return a + f.code.length; }, 0);
      ctxInfo.textContent = ctxSel.value === "none" ? "بدون سياق" :
        "السياق المتاح: " + n.toLocaleString("ar-EG") + " حرف" + (n ? "" : " (لا يوجد تحديد، جرّب تحديد كود)");
    }
    refreshCtx();

    NX.need(["llm"]).then(function () {
      provWrap.innerHTML = "";
      NX.llm.providers().forEach(function (p) {
        var o = NX.el("option", { value: p.id, text: (p.id === "free" ? "مجاني" : p.label.split(" ")[0]) + (p.hasKey ? " ✓" : "") });
        if (p.id === (NX.llm.cfg().provider || "free")) o.selected = true;
        provWrap.appendChild(o);
      });
    });
    NX.need(["vector"]).then(function () { return NX.vector.list(); }).then(function (l) {
      l.forEach(function (x) { idxSel.appendChild(NX.el("option", { value: x.name, text: x.name })); });
    }).catch(function () {});

    var input = K.ta("اكتب سؤالك…", "", true);
    input.style.minHeight = "64px";

    function contextText() {
      var mode = ctxSel.value, pol = NX.policy.get(), out = [];
      if (mode === "sel") { var sel = NX.ctx.selection(); if (sel) out.push("الكود المحدد:\n```\n" + sel.slice(0, pol.maxContextBytes) + "\n```"); }
      else if (mode === "file") out.push("الملف " + NX.ctx.activeName() + ":\n```\n" + NX.ctx.code().slice(0, pol.maxContextBytes) + "\n```");
      else if (mode === "project") {
        var files = NX.ctx.files().slice(0, pol.maxFiles);
        files.forEach(function (f) {
          out.push("--- " + f.name + " ---\n" + f.code.slice(0, Math.max(400, Math.floor(pol.maxContextBytes / files.length))));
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

      var live = NX.el("div", { class: "nxai-msg" }, [
        NX.el("b", { text: "AI" }),
        NX.el("div", { class: "body", text: "…" })
      ]);
      box.appendChild(live); box.scrollTop = box.scrollHeight;
      var liveBody = live.querySelector(".body");

      ctrl = new AbortController();
      stopBtn.disabled = false;

      var msgs = [{ role: "system", content: "أنت مساعد هندسة ذكاء اصطناعي داخل محرر أكواد اسمه Nexora. أجب بالعربية البسيطة، وكن محددًا وعمليًا. لو أعطيت كودًا فاذكره في كتلة كود واحدة." }];
      var sources = [];
      var chain = idxSel.value
        ? (NX.vector.querySmart ? NX.vector.querySmart(idxSel.value, text, 5) : NX.vector.query(idxSel.value, text, 5)).then(function (r) {
            if (!r.length) return;
            sources = r.map(function (x, i) {
              return { n: i + 1, file: (x.meta && x.meta.file) || x.id, score: x.score,
                       text: String((x.meta && x.meta.text) || "").slice(0, 300) };
            });
            msgs.push({ role: "system", content: "مقتطفات من فهرس المشروع:\n" + r.map(function (x, i) {
              return "[" + (i + 1) + "] " + String(x.meta.text || "").slice(0, 400); }).join("\n") });
          }).catch(function () {})
        : Promise.resolve();

      chain.then(function () {
        var ctx = contextText();
        if (ctx) msgs.push({ role: "system", content: "سياق الكود:\n" + ctx });
        msgs.push({ role: "user", content: text });
        return NX.need(["llm"]).then(function () {
          return NX.llm.chatStream({
            messages: msgs, provider: provWrap.value || undefined,
            maxTokens: 1000, signal: ctrl.signal,
            onDelta: function (piece, all) { liveBody.textContent = all; box.scrollTop = box.scrollHeight; }
          });
        });
      }).then(function (r) {
        live.remove();
        var body2 = r.text;
        if (sources.length) {
          body2 += "\n\nالمصادر: " + sources.map(function (s) { return "[" + s.n + "] " + s.file + " (" + s.score.toFixed(2) + ")"; }).join(" · ");
        }
        chat.push({ role: "assistant", content: body2, provider: r.provider, ms: r.ms, sources: sources });
        NX.ls.set("chat", chat); paint();
        NX.toast("رد في " + r.ms + "ms");
      }).catch(function (e) {
        live.remove();
        if (e && e.aborted) {
          chat.push({ role: "assistant", content: "تم إيقاف الرد." });
          NX.ls.set("chat", chat); paint();
          return;
        }
        /* مسار محلي بلا مزوّد: إجابة من الفهرس + سياق الكود + قاموس المصطلحات */
        var local = "";
        var terms = [];
        try { terms = NX.glossary ? NX.glossary.terms(text) : []; } catch (x) {}
        if (sources.length) {
          local = "مفيش مزوّد متاح دلوقتي، فدي إجابة محلية من فهرس المشروع:\n" +
            sources.map(function (s) {
              return "[" + s.n + "] " + s.file + " (" + s.score.toFixed(2) + ")\n" + (s.text || "").slice(0, 240);
            }).join("\n\n");
        } else if (NX.ctx.code()) {
          var code = NX.ctx.code();
          local = "مفيش مزوّد متاح دلوقتي، فدي قراءة محلية للكود:\n" +
            "الملف: " + NX.ctx.activeName() + " · " + code.split("\n").length + " سطر · " + code.length + " حرف\n" +
            "أول 300 حرف:\n" + code.slice(0, 300);
        } else {
          local = "مفيش مزوّد متاح ومفيش فهرس مختار، فمش قادر أجاوب. اختَر فهرسًا من قسم RAG أو احفظ مفتاح مزوّد في Models Lab.";
        }
        if (terms.length) local += "\n\nمصطلحات من القاموس: " + terms.join(", ");
        local += "\n\n(رد محلي — سبب تعذّر المزوّد: " + (e && e.message || e) + ")";
        chat.push({ role: "assistant", content: local, provider: "local", local: true, sources: sources });
        NX.ls.set("chat", chat); paint();
      }).then(function () {
        ctrl = null; stopBtn.disabled = true;
      });
    }

    stopBtn = K.btn("إيقاف", function () { if (ctrl) { try { ctrl.abort(); } catch (e) {} } });
    stopBtn.disabled = true;

    body.appendChild(K.card("Assistant", [
      K.row([provWrap, ctxSel, idxSel]),
      ctxInfo,
      box,
      input,
      K.row([
        K.btn("إرسال", send, true),
        stopBtn,
        K.btn("أدخل التحديد", function () {
          var s = NX.ctx.selection();
          if (!s) return NX.toast("مفيش تحديد في المحرر");
          input.value += (input.value ? "\n\n" : "") + s.slice(0, 2000);
        }),
        K.btn("مسح", function () { chat = []; NX.ls.set("chat", []); paint(); })
      ]),
      K.p("كل إرسال يمر على سياسة nxai (تنقيح الأسرار + سجل تدقيق). البث يعمل مع المزوّدات المتوافقة مع OpenAI؛ Gemini وClaude يردّان كاملين بلا بث.", "nxai-dim")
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

      /* كل الموديلات من كل المزوّدين اللي عندهم مفتاح + المجاني */
      var allOut = K.out(true);
      var allList = NX.el("div", {});
      wrap.appendChild(K.card("كل الموديلات المتاحة", [
        K.p("بنجيب القوائم من كل مزوّد عنده مفتاح محفوظ + المزوّد المجاني، ونعرضها كلها. اختَر موديل يتحفظ فورًا.", ""),
        K.row([K.btn("اجلب كل الموديلات", function () {
          allOut.textContent = "… بنجيب من كل المزوّدين";
          allList.innerHTML = "";
          NX.need(["llm"]).then(function () { return NX.llm.listAllModels(); }).then(function (r) {
            allOut.textContent = "إجمالي الموديلات: " + r.total + " من " + r.rows.filter(function (x) { return x.ok; }).length + " مزوّد";
            r.rows.forEach(function (row) {
              var box = NX.el("div", { class: "nxai-msg" }, [
                NX.el("b", { text: row.label + " · " + (row.ok ? row.models.length + " موديل" : "فشل") }),
                NX.el("div", { class: "body", text: row.ok ? "" : (row.error || "") })
              ]);
              if (row.ok) {
                var wrapChips = NX.el("div", {});
                row.models.slice(0, 60).forEach(function (id) {
                  var b = K.btn(id, function () {
                    NX.llm.setCfg({ provider: row.provider });
                    NX.llm.setModel(row.provider, id);
                    NX.toast("اتحدد: " + row.provider + " / " + id);
                  });
                  b.style.margin = "2px";
                  wrapChips.appendChild(b);
                });
                box.appendChild(wrapChips);
              }
              allList.appendChild(box);
            });
          }).catch(function (e) { allOut.textContent = "فشل: " + (e && e.message || e); });
        }, true)]),
        allList,
        allOut
      ]));
      provs.forEach(function (p) {
        var keyInp = NX.el("input", { class: "nxai-inp", type: "password", placeholder: "المفتاح (يُخزَّن على جهازك فقط)", value: NX.llm.keyFor(p.id) });
        var modelInp = NX.el("input", { class: "nxai-inp", placeholder: "اسم النموذج (سيبه فاضي = أول موديل متاح من القائمة)", value: NX.llm.chosenModel(p.id) });
        var modelSel = NX.el("select", { class: "nxai-inp" });
        modelSel.style.display = "none";
        modelSel.addEventListener("change", function () {
          modelInp.value = modelSel.value;
          NX.llm.setModel(p.id, modelSel.value);
          NX.toast("الموديل اتحدد: " + modelSel.value);
        });
        var out = K.out(true);
        var card = K.card(p.label + (p.hasKey ? " ✓" : ""), [
          K.p(p.note + " · الطبقة: " + p.tier, "nxai-dim"),
          K.row([keyInp, K.btn("احفظ المفتاح", function () {
            var c = NX.llm.cfg(); c.keys = c.keys || {}; c.keys[p.id] = keyInp.value.trim();
            NX.llm.setCfg({ keys: c.keys, provider: p.id });
            NX.toast("اتحفظ المفتاح على جهازك"); NX.ui.show("modelslab");
          })]),
          K.row([K.btn("اجلب الموديلات", function () {
            out.textContent = "… بنجيب قائمة الموديلات من " + p.label;
            NX.need(["llm"]).then(function () { return NX.llm.listModels(p.id); }).then(function (ids) {
              modelSel.innerHTML = "";
              ids.forEach(function (id) { modelSel.appendChild(NX.el("option", { value: id, text: id })); });
              var cur = NX.llm.chosenModel(p.id);
              if (cur && ids.indexOf(cur) >= 0) modelSel.value = cur;
              modelSel.style.display = "";
              modelInp.value = modelSel.value;
              NX.llm.setModel(p.id, modelSel.value);
              out.textContent = "الموديلات المتاحة (" + ids.length + "):\n" + ids.slice(0, 40).join("\n") + (ids.length > 40 ? "\n…" : "");
            }).catch(function (e) { out.textContent = e.message; });
          }), modelSel]),
          K.row([modelInp, K.btn("اختبر النداء", function () {
            out.textContent = "…";
            var mv = modelInp.value.trim();
            if (mv) NX.llm.setModel(p.id, mv);
            var t0 = Date.now();
            NX.llm.chat({ messages: [{ role: "user", content: "اكتب جملة واحدة تقول إن الاتصال شغال." }],
              provider: p.id, model: mv || undefined, maxTokens: 60 }).then(function (r) {
              out.textContent = "OK " + (Date.now() - t0) + "ms\n" + r.text.slice(0, 300);
            }).catch(function (e) { out.textContent = "فشل: " + e.message; });
          })])
        ]);
        if (p.id !== "free") card.appendChild(K.p("ملاحظة: المفتاح يُحفظ في localStorage على جهازك، وأي سكربت على نفس النطاق يمكنه قراءته.", "nxai-dim"));
        if (p.id === "free") card.appendChild(K.p("المزوّد المجاني له سقف يومي (30 رد لكل شبكة، وبعده HTTP 402 لحد 00:00 UTC). لو خلص، البرنامج بيجرّب تلقائيًا أي مزوّد عندك مفتاحه محفوظ، وإلا بيقولك السقف خلص.", "nxai-warn"));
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

    body.appendChild(K.card("المسار العصبي (MiniLM)", [
      (function () {
        var st = NX.el("div", { class: "nxai-dim", text: "جاري الفحص…" });
        var bar = NX.el("div", { class: "nxai-bar" }, [NX.el("i", { style: "width:0%" })]);
        var fill = bar.firstChild;
        var out2 = K.out(true);
        var btn = K.btn("حمّل النموذج وابدأ", null, true);
        function refresh() {
          NX.embed.neural.probe().then(function (ok) {
            if (!ok) { btn.disabled = true; }
            NX.embed.neural.cachedBytes().then(function (c) {
              var tot = NX.embed.neural.totalBytes();
              st.textContent = !ok ? "الموديل العصبي غير مضمّن في هذه النسخة. العربي مغطّى بقاموس المصطلحات (6/6 في القياس، 5.7 كيلوبايت)." :
                (c >= tot ? "محفوظ محليًا بالكامل (" + NX.bytes(c) + ") — مش هيتنزّل تاني."
                          : "جاهز للتنزيل: " + NX.bytes(tot) + " (المحفوظ حاليًا " + NX.bytes(c) + ")");
            });
          });
        }
        refresh();
        btn.onclick = function () {
          btn.disabled = true; out2.textContent = "";
          var t0 = Date.now();
          NX.embed.neural.load(function (p) {
            var pct = Math.round((p.done / p.total) * 100);
            fill.style.width = pct + "%";
            out2.textContent = "تنزيل " + p.label + " · " + pct + "% · " + NX.bytes(p.done) + " من " + NX.bytes(p.total);
          }).then(function () {
            fill.style.width = "100%";
            out2.textContent = "تم التحميل والتهيئة في " + ((Date.now() - t0) / 1000).toFixed(1) + " ثانية. جرّب فهرسًا بتمثيل عصبي من قسم RAG.";
            refresh();
          }).catch(function (e) {
            out2.textContent = "فشل التحميل: " + e.message + "\nالمسار اللفظي شغال زي ما هو.";
          }).then(function () { btn.disabled = false; });
        };
        return NX.el("div", {}, [
          st, bar,
          K.row([btn, K.btn("امسح الكاش", function () {
            NX.embed.neural.clearCache().then(function () { fill.style.width = "0%"; out2.textContent = "اتمسح."; refresh(); });
          }), K.btn("حدّث", refresh)]),
          K.p("التنزيل يبدأ عند أول استخدام فقط (" + NX.bytes(NX.embed.neural.totalBytes()) + ")، ويُحفظ في Cache Storage فيرجع فورًا بعد إعادة تحميل الصفحة.", "nxai-dim"),
          out2
        ]);
      })()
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
    var neuralBox = NX.el("input", { type: "checkbox" });
    var neuralLbl = NX.el("label", { class: "nxai-dim" }, [neuralBox, document.createTextNode(" تمثيل عصبي (إن كان مضمّنًا)")]);
    NX.embed.neural.probe().then(function (ok) {
      if (!ok) { neuralBox.disabled = true; neuralLbl.title = "الملفات غير مضمّنة"; }
      else { neuralLbl.title = "أول استخدام ينزّل " + NX.bytes(NX.embed.neural.totalBytes()); }
    });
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
      K.row([neuralLbl]),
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
          return NX.vector.build(nameInp.value.trim() || "proj", docs, { model: (neuralBox.checked ? "neural" : "lexical"), augment: true }).then(function (r) {
            var nm = nameInp.value.trim() || "proj";
            out.textContent = "تم بناء " + r.count + " قطعة (" + (r.model || "lexical") + ") في " + (Date.now() - t0) + "ms" +
              "\nالفهرس جاهز للاستعلام: " + nm;
            paintList();
            paintIdx(nm);
          });
        }).catch(function (e) { out.textContent = "فشل: " + e.message; });
      }, true), K.btn("تحديث القائمة", function () { paintList(); paintIdx(); })]),
      out
    ]));

    body.appendChild(K.card("الفهارس", [list]));

    var idxSel = K.sel([{ v: "", t: "اختر فهرس" }], "");
    function paintIdx(selectName) {
      return NX.need(["vector"]).then(function () { return NX.vector.list(); }).then(function (l) {
        var keep = selectName || idxSel.value;
        idxSel.innerHTML = "";
        idxSel.appendChild(NX.el("option", { value: "", text: l.length ? "اختر فهرس" : "لا يوجد فهرس بعد" }));
        l.forEach(function (x) { idxSel.appendChild(NX.el("option", { value: x.name, text: x.name + " (" + x.count + ")" })); });
        if (keep && l.some(function (x) { return x.name === keep; })) idxSel.value = keep;
        return l.length;
      });
    }
    paintIdx();
    var q = K.inp("سؤالك", "");
    var res = K.out(true);
    var trBox = NX.el("input", { type: "checkbox" });
    trBox.checked = true;
    var trLbl = NX.el("label", { class: "nxai-dim" }, [trBox, document.createTextNode(" ترجمة السؤال للإنجليزية قبل البحث (للموديل العصبي)")]);
    var glBox = NX.el("input", { type: "checkbox" });
    glBox.checked = true;
    var glLbl = NX.el("label", { class: "nxai-dim" }, [glBox, document.createTextNode(" توسيع السؤال بقاموس مصطلحات برمجية عربي↔إنجليزي (بلا تنزيل)")]);
    body.appendChild(K.card("استرجاع", [
      K.row([idxSel, q]),
      K.row([glLbl]),
      K.row([trLbl]),
      K.row([K.btn("ابحث", function () {
        if (!idxSel.value) { res.textContent = "اختر فهرسًا أولًا (ابنِ فهرسًا أو اضغط تحديث القائمة)."; return; }
        res.textContent = "…";
        NX.need(["vector"]).then(function () { return NX.vector.load(idxSel.value); }).then(function (idx) {
          var neural = idx && idx.model === "neural";
          if (!neural || !trBox.checked) return q.value;
          res.textContent = "بترجم السؤال…";
          return NX.need(["llm"]).then(function () {
            function once(n) {
              return NX.llm.chat({
                messages: [{ role: "system", content: "Translate the user's question into English. Reply with the translation only, no quotes." },
                           { role: "user", content: q.value }],
                maxTokens: 80, temperature: 0
              }).then(function (r) {
                var t = (r.text || "").trim().replace(/^["']|["']$/g, "");
                if (!t || /[\u0600-\u06FF]/.test(t)) throw new Error("ترجمة غير صالحة");
                return t;
              }).catch(function (e) {
                if (n >= 2) throw e;
                return new Promise(function (res) { setTimeout(res, 1200); }).then(function () { return once(n + 1); });
              });
            }
            return once(0).catch(function () { return q.value; });
          });
        }).then(function (text) {
          var run = glBox.checked ? NX.vector.querySmart(idxSel.value, text, 6) : NX.vector.query(idxSel.value, text, 6);
          return run.then(function (r) {
          res.innerHTML = "";
          if (!r.length) { res.textContent = "لا نتائج"; return; }
          var terms = (r[0] && r[0].expanded) || [];
          if (terms.length) res.appendChild(K.p("اتوسّع السؤال إلى: " + terms.join(", "), "nxai-dim"));
          r.forEach(function (x) {
            res.appendChild(NX.el("div", { class: "nxai-msg" }, [
              NX.el("b", { text: (x.meta.file || x.id) + " · " + x.score.toFixed(3) }),
              NX.el("div", { class: "body", text: String(x.meta.text || "").slice(0, 300) })
            ]));
          });
          NX.ls.set("lastRag", { index: idxSel.value, query: q.value, used: text, expanded: terms, hits: r.length });
        });
        });
      }, true)]),
      res,
      K.p("الفهرس يشتغل محليًا بالكامل. المساعد يستخدمه لو اخترته من قسم Assistant.", "nxai-dim"),
      K.p("قياس فعلي (٦ أسئلة عربية × كود إنجليزي، أعلى نتيجة واحدة): لفظي خام 0/6 · لفظي + قاموس المصطلحات 6/6 · موديل متعدد اللغات 3/6 (156 ميجا، غير مضمّن) · سؤال إنجليزي على كود إنجليزي 6/6.", "nxai-dim"),
      K.p("تنبيه صادق: التمثيل الحالي لفظي (TF-IDF) + قاموس مصطلحات. سؤال عربي على كود إنجليزي من غير القاموس = 0/6 في القياس.", "nxai-warn")
    ]));
  } };

})();

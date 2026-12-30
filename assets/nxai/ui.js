/* Nexora AI Engineering — إعادة تصميم بصرية (IDE داخل IDE)
   ملكية Muse: العرض والتنقل فقط. منطق الأقسام والمحركات لInstinct كما هو.
   يحافظ على عقد NX.ui.kit وUI.mount/open/close/show وNX.sectionList. */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  var GROUPS = [
    { id: "workspace", ar: "مساحة العمل", n: "Workspace" },
    { id: "development", ar: "التطوير", n: "Development" },
    { id: "ml", ar: "تعلم الآلة", n: "Machine Learning" },
    { id: "systems", ar: "أنظمة الذكاء الاصطناعي", n: "AI Systems" },
    { id: "research", ar: "البحث", n: "Research" },
    { id: "infra", ar: "البنية التحتية", n: "Infrastructure" }
  ];
  var SECTIONS = [
    { id: "assistant",  n: "Assistant",                  g: "sections-a", grp: "workspace",   d: "محادثة بالسياق", deps:["llm","vector"] },
    { id: "modelslab",  n: "Models Lab",                 g: "sections-a", grp: "workspace",   d: "المزوّدون والنماذج", deps:["llm"] },
    { id: "tok",        n: "Tokenizers / Datasets",      g: "sections-a", grp: "development", d: "تقطيع وبيانات", deps:["tokenizer","dataset"] },
    { id: "embed",      n: "Embeddings",                 g: "sections-a", grp: "development", d: "تمثيل نصي", deps:["embed"] },
    { id: "rag",        n: "RAG / Vector DB",            g: "sections-a", grp: "development", d: "فهرس واسترجاع", deps:["vector","embed"] },
    { id: "agents",     n: "Agents / MCP / A2A",         g: "sections-b", grp: "development", d: "وكلاء وأدوات", deps:["agents","llm"] },
    { id: "mldl",       n: "ML / DL",                    g: "sections-b", grp: "ml",          d: "تدريب تفاعلي", deps:["train","dataset"] },
    { id: "training",   n: "Training Lab",               g: "sections-b", grp: "ml",          d: "خط تدريب كامل", deps:["train","dataset"] },
    { id: "finetune",   n: "Fine-tuning / LoRA",         g: "sections-b", grp: "ml",          d: "ضبط وكمّية", deps:["train"] },
    { id: "eval",       n: "Evaluation",                 g: "sections-c", grp: "ml",          d: "قياس ومقارنة", deps:["eval","train","dataset"] },
    { id: "llm",        n: "LLM / HF",                   g: "sections-a", grp: "systems",     d: "كتالوج Hugging Face", deps:[] },
    { id: "frameworks", n: "PyTorch / TF / JAX / ONNX",  g: "sections-b", grp: "systems",     d: "حالة المحركات", deps:["train"] },
    { id: "multimodal", n: "Multimodal",                 g: "sections-b", grp: "systems",     d: "صورة وصوت", deps:[] },
    { id: "research",   n: "AI Research",                g: "sections-c", grp: "research",    d: "تجارب قابلة للتكرار", deps:[] },
    { id: "mlops",      n: "MLOps / Serving",            g: "sections-c", grp: "infra",       d: "سجل النماذج", deps:["train"] },
    { id: "security",   n: "Security / Privacy",         g: "sections-c", grp: "infra",       d: "أسرار وسياسة", deps:["security"] },
    { id: "remote",     n: "Remote Runtime",             g: "sections-c", grp: "infra",       d: "GPU بعيد", deps:["remote"] }
  ];
  /* هوية بصرية لكل قسم من الـ17 (أيقونة + لون + عنوان عربي) — عرض فقط */
  var META = {
    assistant:  { i: "✦", c: "#7b5cff", ar: "المساعد الذكي",     tag: "ده بيعمل إيه؟ تكلمه بالعربي فيساعدك في الكود ويشرح ويصلّح معاك." },
    modelslab:  { i: "⬢", c: "#38bdf8", ar: "مختبر النماذج",     tag: "ده بيعمل إيه؟ تختار منه نموذج الذكاء اللي هيشتغل معاك." },
    tok:        { i: "✂", c: "#f472b6", ar: "التقطيع والبيانات", tag: "ده بيعمل إيه؟ يوريك إزاي الكلام بيتقسم حتت صغيرة، وبياناتك شكلها إيه." },
    embed:      { i: "◉", c: "#34d399", ar: "التضمينات",         tag: "ده بيعمل إيه؟ يحوّل الكلام لأرقام عشان الكمبيوتر يفهم المعنى والتشابه." },
    rag:        { i: "▤", c: "#22d3ee", ar: "الاسترجاع",         tag: "ده بيعمل إيه؟ تديله ملفاتك، فيدور فيها ويجاوبك منها." },
    agents:     { i: "⬡", c: "#a78bfa", ar: "الوكلاء",           tag: "ده بيعمل إيه؟ مساعدين بينفذوا مهام خطوة خطوة بأدوات." },
    mldl:       { i: "◈", c: "#60a5fa", ar: "تعلم الآلة والعميق", tag: "ده بيعمل إيه؟ تعلّم الكمبيوتر من أمثلة، وتشوف الشبكة وهي بتتعلم." },
    training:   { i: "⚗", c: "#818cf8", ar: "مختبر التدريب",     tag: "ده بيعمل إيه؟ تدرب نموذج على بياناتك وتشوف نتيجته." },
    finetune:   { i: "⚙", c: "#fb923c", ar: "الضبط الدقيق",      tag: "ده بيعمل إيه؟ تظبط نموذج جاهز على شغلك أنت بالذات." },
    eval:       { i: "◎", c: "#e8bd3a", ar: "التقييم",           tag: "ده بيعمل إيه؟ يقيس النموذج شاطر قد إيه ويقارنه بغيره." },
    llm:        { i: "◆", c: "#c084fc", ar: "النماذج اللغوية",   tag: "ده بيعمل إيه؟ نماذج كلام كبيرة جاهزة تختار منها وتجربها." },
    frameworks: { i: "⬣", c: "#f87171", ar: "المحركات",          tag: "ده بيعمل إيه؟ يوريك أدوات التدريب شغالة ولا لأ." },
    multimodal: { i: "◐", c: "#e879f9", ar: "متعدد الوسائط",     tag: "ده بيعمل إيه؟ يتعامل مع الصور والصوت والكلام مع بعض." },
    research:   { i: "✧", c: "#93c5fd", ar: "البحث",             tag: "ده بيعمل إيه؟ تجاربك ونتائجها محفوظة وتقدر تقارنها." },
    mlops:      { i: "⇪", c: "#2dd4bf", ar: "التشغيل والنشر",    tag: "ده بيعمل إيه؟ ينشر النموذج ويراقبه بعد ما يشتغل." },
    security:   { i: "⛨", c: "#fb7185", ar: "الأمان والخصوصية",  tag: "ده بيعمل إيه؟ يحمي مفاتيحك وبياناتك وينبهك لأي خطر." },
    remote:     { i: "☁", c: "#7dd3fc", ar: "التشغيل البعيد",    tag: "ده بيعمل إيه؟ يشغّل الشغل التقيل على جهاز بعيد أقوى." }
  };
  var loadedGroups = {};
  var UI = NX.ui = { root: null, body: null, mounted: false, current: null };

  /* عدة بناء مشتركة — نفس العقد الذي تعتمد عليه أقسام Instinct */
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

  function injectCss() {
    if (document.getElementById("nxai-css")) return;
    var l = document.createElement("link");
    l.id = "nxai-css"; l.rel = "stylesheet"; l.href = NX.base + "ui/nxai.css?v=20261230g";
    document.head.appendChild(l);
  }

  function setRail(open) {
    if (!UI.root) return;
    UI.root.setAttribute("data-rail", open ? "open" : "closed");
    var b = document.getElementById("nxaiMenu");
    if (b) { b.setAttribute("aria-expanded", open ? "true" : "false"); b.textContent = open ? "✕" : "☰"; }
  }
  UI.setRail = setRail;

  function build() {
    var root = NX.el("div", { id: "nxai-root", class: "nxai-root", "data-open": "0", "data-rail": "closed" });
    var head = NX.el("div", { class: "nxai-head" }, [
      NX.el("button", { class: "nxai-icon nxai-menu", id: "nxaiMenu", title: "الأقسام", "aria-label": "فتح أو إغلاق قائمة الأقسام", "aria-expanded": "false", text: "☰" }),
      NX.el("div", { class: "nxai-brand" }, [
        NX.el("span", { class: "nxai-logo", text: "N" }),
        NX.el("span", { class: "nxai-brand-txt" }, [
          NX.el("span", { class: "nxai-title", text: "Nexora Lab" }),
          NX.el("span", { class: "nxai-subtitle", text: "AI ENGINEERING" })
        ]),
        NX.el("span", { class: "nxai-current", id: "nxaiCurrent", text: "" })
      ]),
      NX.el("div", { class: "nxai-head-actions" }, [
        NX.el("button", { class: "nxai-back", id: "nxaiBack", title: "رجوع للمحرر", text: "‹ Back to Code" })
      ])
    ]);
    var rail = NX.el("nav", { class: "nxai-rail", id: "nxaiRail", "aria-label": "أقسام AI Engineering" });
    var railSearch = NX.el("input", { class: "nxai-rail-search", type: "search", placeholder: "Search workspace…  ابحث في مساحة العمل", "aria-label": "Search sections" });
    railSearch.addEventListener("input", function () {
      var q = railSearch.value.trim().toLowerCase();
      Array.prototype.forEach.call(rail.querySelectorAll(".nxai-nav"), function (b) {
        b.style.display = (!q || b.textContent.toLowerCase().indexOf(q) > -1) ? "" : "none";
      });
      Array.prototype.forEach.call(rail.querySelectorAll(".nxai-group"), function (g) {
        var any = Array.prototype.some.call(g.querySelectorAll(".nxai-nav"), function (b) { return b.style.display !== "none"; });
        g.style.display = any ? "" : "none";
      });
    });
    rail.appendChild(railSearch);
    GROUPS.forEach(function (grp) {
      var box = NX.el("div", { class: "nxai-group", "data-group": grp.id }, [
        NX.el("div", { class: "nxai-group-title" }, [NX.el("span", { text: grp.n }), NX.el("span", { class: "nxai-group-ar", text: grp.ar || "" })])
      ]);
      SECTIONS.filter(function (s) { return s.grp === grp.id; }).forEach(function (s) {
        box.appendChild(NX.el("button", {
          class: "nxai-nav", "data-sec": s.id, type: "button",
          onclick: function () { open(s.id); if (window.innerWidth < 700) setRail(false); }
        }, [NX.el("span", { class: "nxai-nav-dot", text: (META[s.id] || {}).i || "✦", style: "--nx-acc:" + ((META[s.id] || {}).c || "#7b5cff") }), NX.el("span", { class: "nxai-nav-txt" }, [NX.el("b", { class: "nxai-nav-en", text: s.n }), NX.el("i", { text: ((META[s.id]||{}).ar || s.d) })]), NX.el("span", { class: "nxai-nav-chev", text: "‹" })]));
      });
      rail.appendChild(box);
    });
    var scrim = NX.el("div", { class: "nxai-scrim", id: "nxaiScrim" });
    var body = NX.el("div", { class: "nxai-body", id: "nxaiBody" });
    var quick = NX.el("nav", { class: "nxai-quick", "aria-label": "تنقل سريع" });
    [["assistant","✦","Assistant"],["modelslab","⬢","Models"],["training","⚗","Training"],["rag","▤","RAG"]].forEach(function (q) {
      quick.appendChild(NX.el("button", { class: "nxai-quick-btn", "data-sec": q[0], type: "button",
        onclick: function () { setRail(false); open(q[0]); } },
        [NX.el("span", { class: "nxai-quick-ico", text: q[1] }), NX.el("span", { text: q[2] })]));
    });
    quick.appendChild(NX.el("button", { class: "nxai-quick-btn", type: "button",
      onclick: function () { setRail(true); } },
      [NX.el("span", { class: "nxai-quick-ico", text: "•••" }), NX.el("span", { text: "More" })]));
    root.appendChild(head);
    root.appendChild(NX.el("div", { class: "nxai-main" }, [rail, scrim, body]));
    root.appendChild(quick);
    document.body.appendChild(root);
    UI.root = root; UI.body = body;
    document.getElementById("nxaiBack").onclick = close;
    document.getElementById("nxaiMenu").onclick = function () {
      setRail(root.getAttribute("data-rail") !== "open");
    };
    scrim.onclick = function () { setRail(false); };
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && root.getAttribute("data-open") === "1") close();
    });
  }

  function entryButton() {
    var bar = document.getElementById("symBar") || document.querySelector(".symBar");
    var btn = NX.el("button", {
      id: "nxai-entry", class: "nxai-entry", type: "button",
      title: "AI Engineering", "aria-label": "AI Engineering",
      onclick: function () { open(NX.ls.get("lastSection", "assistant")); }
    }, [NX.el("span", { class: "nxai-entry-dot", text: "✦" }), NX.el("span", { text: "AI" })]);
    if (bar) {
      if (bar.firstChild) bar.insertBefore(btn, bar.firstChild);
      else bar.appendChild(btn);
      btn.classList.add("nxai-entry-sticky");
      UI.ensureVisible = function () {
        var b = document.getElementById("nxai-entry");
        if (!b) return;
        var r = b.getBoundingClientRect();
        var covered = false;
        try { covered = document.elementFromPoint(Math.min(r.left + r.width / 2, window.innerWidth - 2), Math.min(r.top + r.height / 2, window.innerHeight - 2)) !== b; } catch (e) {}
        var hidden = r.width === 0 || r.height === 0 || b.offsetParent === null;
        if (hidden || covered || r.right < 4 || r.left > (window.innerWidth - 4)) {
          b.classList.remove("nxai-entry-sticky");
          b.classList.add("nxai-entry-float");
          if (b.parentElement !== document.body) { try { document.body.appendChild(b); } catch (e) {} }
        }
      };
      setTimeout(UI.ensureVisible, 400);
      setTimeout(UI.ensureVisible, 1500);
      setInterval(UI.ensureVisible, 2500);
      try {
        new MutationObserver(function () { UI.ensureVisible(); })
          .observe(document.body, { attributes: true, attributeFilter: ["class"] });
      } catch (e) {}
      return "symbar-first";
    }
    btn.classList.add("nxai-entry-float");
    document.body.appendChild(btn);
    return "float";
  }

  function open(id) {
    if (!UI.root) return;
    id = id || "assistant";
    UI.root.setAttribute("data-open", "1");
    document.documentElement.classList.add("nxai-open");
    show(id);
  }
  function close() {
    if (!UI.root) return;
    UI.root.setAttribute("data-open", "0");
    setRail(false);
    document.documentElement.classList.remove("nxai-open");
  }
  UI.open = open; UI.close = close;

  /* خطوات سير عمل كل قسم كما في صور المعاينة — عناوين فقط، بلا بيانات */
  var STEPS = {
    training: [["Data","البيانات"],["Preprocess","المعالجة"],["Train","التدريب"],["Evaluate","التقييم"]],
    mldl: [["Data","البيانات"],["Model","النموذج"],["Train","التدريب"],["Compare","المقارنة"]],
    finetune: [["Base Model","النموذج"],["Dataset","البيانات"],["LoRA","الضبط"],["Evaluate","التقييم"]],
    rag: [["Sources","المصادر"],["Index","الفهرسة"],["Search","البحث"],["Answer","الإجابة"]],
    eval: [["Models","النماذج"],["Metrics","المقاييس"],["Compare","المقارنة"],["Report","التقرير"]],
    agents: [["Goal","الهدف"],["Plan","الخطة"],["Tools","الأدوات"],["Result","النتيجة"]],
    tok: [["Text","النص"],["Tokens","الحتت"],["Count","العدّ"],["Compare","المقارنة"]],
    embed: [["Text","النص"],["Vectors","الأرقام"],["Similarity","التشابه"],["Map","الخريطة"]]
  };

  /* إعادة تشكيل عرض محتوى القسم حول عناصره الوظيفية الموجودة، دون حذف أو تعطيل أي عنصر */
  function decorate(body, secId) {
    try {
      body.querySelectorAll(".nxai-row").forEach(function (row) {
        var hasField = row.querySelector("input,select,textarea");
        var btns = row.querySelectorAll(".nxai-btn,button");
        if (hasField) row.classList.add("nxai-fields");
        if (btns.length && !hasField) row.classList.add("nxai-actions");
        if (btns.length === 1 && btns[0].classList.contains("primary")) row.classList.add("nxai-cta");
      });
      body.querySelectorAll(".nxai-card").forEach(function (card, i) {
        card.classList.add("nxai-panel");
        card.style.setProperty("--nx-i", i);
        var h = card.querySelector(":scope > h3");
        if (h && !h.querySelector(".nxai-panel-ico")) {
          var ico = document.createElement("span");
          ico.className = "nxai-panel-ico";
          ico.textContent = (META[secId] || {}).i || "✦";
          h.insertBefore(ico, h.firstChild);
        }
      });
      body.querySelectorAll("table").forEach(function (t) {
        if (t.parentElement.classList.contains("nxai-tablewrap")) return;
        var w = document.createElement("div"); w.className = "nxai-tablewrap";
        t.parentElement.insertBefore(w, t); w.appendChild(t);
      });
      body.querySelectorAll(".nxai-out").forEach(function (o) { o.classList.add("nxai-result"); });
      body.querySelectorAll(".nxai-kv").forEach(function (k) { k.classList.add("nxai-metrics"); });
      body.querySelectorAll(".nxai-grid").forEach(function (g) { g.classList.add("nxai-catalog"); });
      body.querySelectorAll("label").forEach(function (l) { l.classList.add("nxai-label"); });
    } catch (e) {}
  }

  function show(id) {
    var sec = SECTIONS.filter(function (s) { return s.id === id; })[0] || SECTIONS[0];
    UI.current = sec.id;
    NX.ls.set("lastSection", sec.id);
    Array.prototype.forEach.call(document.querySelectorAll(".nxai-nav,.nxai-quick-btn[data-sec]"), function (b) {
      var on = b.getAttribute("data-sec") === sec.id;
      b.classList.toggle("on", on);
      if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    var cur = document.getElementById("nxaiCurrent");
    if (cur) cur.textContent = sec.n;
    UI.body.setAttribute("data-sec", sec.id);
    UI.body.innerHTML = '<div class="nxai-loading">بنحمّل القسم…</div>';
    loadGroup(sec.g).then(function () {
      return NX.need(sec.deps || []);
    }).then(function () {
      var def = (NX.sections || {})[sec.id];
      UI.body.innerHTML = "";
      if (!def) {
        UI.body.appendChild(NX.el("div", { class: "nxai-card", html: "<h3>القسم غير مسجل</h3><p>الوحدة " + NX.esc(sec.id) + " لم تُحمّل.</p>" }));
        return;
      }
      var meta = META[sec.id] || { i: "✦", c: "#7b5cff", ar: sec.d, tag: sec.d };
      var num = SECTIONS.indexOf(sec) + 1;
      UI.body.style.setProperty("--nx-acc", meta.c);
      UI.body.appendChild(NX.el("div", { class: "nxai-crumb" }, [
        NX.el("span", { text: "workspace  /  nexora-project  /  " + sec.n }),
        NX.el("span", { class: "nxai-ready", text: "● Ready  جاهز" })
      ]));
      UI.body.appendChild(NX.el("div", { class: "nxai-hero" }, [
        NX.el("span", { class: "nxai-hero-ico", text: meta.i }),
        NX.el("span", { class: "nxai-hero-txt" }, [
          NX.el("b", { class: "nxai-hero-en", text: sec.n }),
          NX.el("i", { text: meta.ar + " — " + meta.tag })
        ]),
        NX.el("span", { class: "nxai-hero-num", text: String(num) + " / 17" })
      ]));
      var steps = STEPS[sec.id];
      if (steps) {
        UI.body.appendChild(NX.el("div", { class: "nxai-steps" }, steps.map(function (s, i) {
          return NX.el("span", { class: "nxai-step" + (i === 0 ? " done" : i === 1 ? " now" : "") }, [
            NX.el("b", { text: i === 0 ? "✓" : String(i + 1) }),
            NX.el("i", { text: s[0] }),
            NX.el("em", { text: s[1] })
          ]);
        })));
      }
      try { def.render(UI.body); decorate(UI.body, sec.id); renderDemo(sec.id); glossary(sec.id); }
      catch (e) { NX.log("render:" + sec.id, e); UI.body.innerHTML = '<div class="nxai-card"><h3>خطأ في العرض</h3><p>' + NX.esc(e.message) + "</p></div>"; }
    }).catch(function (e) {
      NX.log("group:" + sec.g, e);
      UI.body.innerHTML = '<div class="nxai-card"><h3>تعذر تحميل القسم</h3><p>' + NX.esc(e.message) + '</p><p class="nxai-dim">تأكد أن ملفات assets/nxai موجودة كاملة.</p></div>';
    });
  }
  UI.show = show;

  /* عربي أولاً: ترجمة أزرار وحقول الواجهة، دون لمس الكود أو النتائج */
  var TR = [
    ["Run Training","ابدأ التدريب"],["Start Training","ابدأ التدريب"],["Run","تشغيل"],["Train","تدريب"],
    ["Stop","إيقاف"],["Search","بحث"],["Send","إرسال"],["Ask","اسأل"],["Save","حفظ"],["Load","تحميل"],
    ["Download","تنزيل"],["Upload","رفع"],["Delete","حذف"],["Clear","مسح"],["Reset","تصفير"],
    ["Refresh","تحديث"],["Settings","الإعدادات"],["Dataset","مجموعة البيانات"],["Model","النموذج"],
    ["Target","الهدف"],["Seed","رقم البداية"],["Epochs","عدد مرات التدريب"],["Epoch","مرة تدريب"],
    ["Batch","حجم الدفعة"],["Learning Rate","سرعة التعلم"],["Accuracy","الدقة"],["Loss","الخطأ"],
    ["Ready","جاهز"],["Loading","بيحمّل"],["Error","خطأ"],["Result","النتيجة"],["Results","النتائج"],
    ["Output","المخرجات"],["Input","المدخلات"],["Text","النص"],["Name","الاسم"],["Type","النوع"],
    ["Size","الحجم"],["Status","الحالة"],["Provider","المزوّد"],["Providers","المزوّدون"],
    ["Source","المصدر"],["Sources","المصادر"],["Index","فهرسة"],["Query","سؤال البحث"],
    ["Score","الدرجة"],["Compare","قارن"],["Evaluate","قيّم"],["Generate","ولّد"],["Create","أنشئ"],
    ["Add","أضف"],["Remove","شيل"],["Check","افحص"],["Test","اختبر"],["View","عرض"],["All","الكل"],
    ["Local","على الجهاز"],["Remote","بعيد"],["Online","متصل"],["Offline","غير متصل"]
  ];
  function arabize(root) {
    try {
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
      var nodes = [], n;
      while ((n = walker.nextNode())) nodes.push(n);
      nodes.forEach(function (node) {
        var el = node.parentElement;
        if (!el || el.closest("pre,code,.nxai-out,.nxai-chat,.nxai-hero,textarea")) return;
        var t = node.nodeValue;
        if (!t || !/[A-Za-z]/.test(t)) return;
        TR.forEach(function (pair) {
          t = t.replace(new RegExp("\\b" + pair[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "g"),
            pair[1] + " (" + pair[0] + ")");
        });
        node.nodeValue = t;
      });
      root.querySelectorAll("input[placeholder],textarea[placeholder]").forEach(function (el) {
        TR.forEach(function (pair) {
          if (el.placeholder && el.placeholder.indexOf(pair[0]) > -1 && el.placeholder.indexOf(pair[1]) === -1)
            el.placeholder = el.placeholder.replace(pair[0], pair[1] + " (" + pair[0] + ")");
        });
      });
    } catch (e) {}
  }
  var GLOSS = {
    tok: "يعني إيه Token؟ حتة صغيرة من الكلام، النموذج بيقرأ الكلام حتت حتت كده.",
    embed: "يعني إيه Embedding؟ تحويل الكلام لأرقام، والكلام اللي معناه قريب أرقامه قريبة.",
    rag: "يعني إيه RAG؟ النموذج يدور في ملفاتك الأول، وبعدين يجاوب من اللي لقاه.",
    finetune: "يعني إيه LoRA؟ طريقة خفيفة تظبط بيها نموذج كبير من غير ما تعيد تدريبه كله.",
    training: "يعني إيه Epoch؟ مرة واحدة النموذج يشوف فيها كل بيانات التدريب.",
    agents: "يعني إيه Agent؟ مساعد بيخطط وينفذ خطوات بنفسه بأدوات، مش بيجاوب بس.",
    mlops: "يعني إيه MLOps؟ نشر النموذج ومراقبته بعد ما يشتغل عشان يفضل شغال صح.",
    remote: "يعني إيه Runtime؟ المكان والجهاز اللي الشغل بيتنفذ عليهم فعلياً."
  };
  function glossary(id) {
    if (!GLOSS[id]) return;
    UI.body.appendChild(NX.el("div", { class: "nxai-gloss", text: GLOSS[id] }));
  }

  /* بيانات Demo موسومة بوضوح — عرض فقط، لا تلمس بيانات محمد ولا منطق Instinct.
     تختفي بزر واضح، وتتراجع تلقائياً عند وجود بيانات/نتائج حقيقية في القسم. */
  function demoOn() { try { return localStorage.getItem("nxai-demo") !== "off"; } catch (e) { return true; } }
  function setDemo(on) { try { localStorage.setItem("nxai-demo", on ? "on" : "off"); } catch (e) {} }
  function hasRealData(body) {
    try {
      var outs = body.querySelectorAll(".nxai-out,.nxai-result");
      for (var i = 0; i < outs.length; i++) if (outs[i].textContent.trim().length > 3) return true;
      var rows = body.querySelectorAll("table tr");
      if (rows.length > 2) return true;
      var msgs = body.querySelectorAll(".nxai-msg");
      if (msgs.length > 0) return true;
      var kvs = body.querySelectorAll(".nxai-kv b,.nxai-metrics b");
      for (var j = 0; j < kvs.length; j++) {
        var v = kvs[j].textContent.trim();
        if (v && v !== "0" && v !== "—" && v !== "-") return true;
      }
    } catch (e) {}
    return false;
  }
  function dm(label, value) { return '<div class="nxai-demo-metric"><b>' + value + '</b><span>' + label + '</span></div>'; }
  function dbar(label, pct) { return '<div class="nxai-demo-bar"><span>' + label + '</span><div class="nxai-demo-track"><i style="width:' + pct + '%"></i></div><b>' + pct + '%</b></div>'; }
  function drow(icon, title, sub, badge) { return '<div class="nxai-demo-row"><span class="nxai-demo-row-ico">' + icon + '</span><span class="nxai-demo-row-txt"><b>' + title + '</b><i>' + sub + '</i></span>' + (badge ? '<span class="nxai-demo-badge">' + badge + '</span>' : '') + '</div>'; }
  var DEMO = {
    assistant: '<div class="nxai-demo-chat"><div class="nxai-demo-msg me">Demo: Explain this Python error</div><div class="nxai-demo-msg">Demo answer: IndexError means the list index is out of range. Check len(items) before items[5]. <i>يعني الرقم أكبر من حجم القائمة.</i></div></div>' + dbar("Context used", 42),
    modelslab: drow("⬢", "Demo Model A", "Fast · Arabic + English", "Ready") + drow("⬢", "Demo Model B", "Strong reasoning", "Ready") + drow("⬢", "Demo Model C", "Small · on-device", "Local"),
    llm: dm("Demo model", "nexora-demo-7b") + dm("Temperature", "0.7") + dm("Max tokens", "512") + '<div class="nxai-demo-out">Demo output: Nexora Lab helps you learn AI step by step.</div>',
    tok: '<div class="nxai-demo-tokens"><span>Nex</span><span>ora</span><span> Lab</span><span> is</span><span> fun</span></div>' + dm("Tokens", "5") + dm("Characters", "17") + dm("Words", "3"),
    embed: dbar("cat ↔ kitten", 91) + dbar("cat ↔ dog", 64) + dbar("cat ↔ car", 12) + '<div class="nxai-demo-map"><i style="left:18%;top:30%"></i><i style="left:28%;top:42%"></i><i style="left:70%;top:65%"></i><i style="left:80%;top:25%"></i></div>',
    rag: drow("▤", "demo-notes.pdf", "24 chunks indexed", "Indexed") + drow("▤", "demo-guide.md", "12 chunks indexed", "Indexed") + '<div class="nxai-demo-out">Demo retrieved chunk: “Run the training after checking the dataset.” · score 0.92</div>',
    agents: drow("⬡", "Demo Research Agent", "Search → Summarize → Report", "Idle") + drow("⬡", "Demo Code Agent", "Read → Edit → Test", "Idle") + dbar("Demo task progress", 60),
    mldl: dm("Demo accuracy", "0.91") + dm("Demo loss", "0.24") + dbar("Neural network", 91) + dbar("Regression", 78),
    training: dm("Demo accuracy", "0.924") + dm("Demo F1", "0.901") + dm("Demo loss", "0.187") + dm("Demo epoch", "12 / 20") + dbar("Training progress", 60) + '<div class="nxai-demo-out">Demo log: epoch 12 · loss 0.187 · accuracy 0.924</div>',
    finetune: dm("Demo base", "nexora-demo-7b") + dm("LoRA rank", "16") + dm("Demo epoch", "2 / 3") + dbar("Fine-tuning progress", 66),
    eval: dbar("Demo Model A", 92) + dbar("Demo Model B", 86) + dbar("Demo Model C", 79) + dm("Best demo F1", "0.90"),
    frameworks: drow("⬣", "TensorFlow.js", "Demo status", "Ready") + drow("⬣", "ONNX Runtime", "Demo status", "Ready") + drow("⬣", "PyTorch / JAX", "Demo status", "Remote"),
    multimodal: drow("◐", "Demo image", "Cat on a desk", "Captioned") + drow("◐", "Demo audio", "0:12 voice note", "Transcribed") + '<div class="nxai-demo-out">Demo caption: A cat sitting beside a laptop.</div>',
    research: drow("✧", "Demo Experiment 1", "Accuracy 0.91", "Done") + drow("✧", "Demo Experiment 2", "Accuracy 0.88", "Done") + dbar("Best demo run", 91),
    mlops: drow("⇪", "demo-model v3", "Serving · healthy", "Live") + dm("Demo latency", "120 ms") + dm("Demo drift", "Low"),
    security: dm("Demo safety score", "96") + drow("⛨", "Secret scan", "No demo secrets found", "Clean") + drow("⛨", "Permissions", "Demo policy", "OK"),
    remote: dm("Demo GPU", "A10G") + dm("Demo memory", "6.2 / 16 GB") + dbar("Demo compute", 68) + dbar("Demo memory use", 39)
  };
  /* tok قسم واحد يجمع Tokenizers/Datasets، فتظهر له بيانات الاثنين */
  DEMO.tok += '<div class="nxai-demo-tablewrap"><table class="nxai-demo-table"><tr><th>name</th><th>score</th><th>label</th></tr><tr><td>demo-1</td><td>91</td><td>pass</td></tr><tr><td>demo-2</td><td>74</td><td>pass</td></tr><tr><td>demo-3</td><td>42</td><td>retry</td></tr></table></div>' + dm("Demo rows", "1,240") + dm("Demo quality", "98%");
  function renderDemo(secId) {
    try {
      var real = hasRealData(UI.body);
      var wrap = NX.el("div", { class: "nxai-demo", id: "nxaiDemo" });
      function paint() {
        var on = demoOn() && !real;
        wrap.innerHTML = "";
        if (!on) {
          wrap.appendChild(NX.el("button", { class: "nxai-demo-show", type: "button",
            text: real ? "Demo hidden — real data shown · التجريبي مخفي عشان بياناتك الحقيقية ظاهرة" : "Show Demo data · إظهار البيانات التجريبية",
            onclick: function () { real = false; setDemo(true); paint(); } }));
          return;
        }
        var head = NX.el("div", { class: "nxai-demo-head" }, [
          NX.el("span", { class: "nxai-demo-tag", text: "Demo · تجريبي" }),
          NX.el("span", { class: "nxai-demo-note", text: "Example data only — not your project · دي أمثلة للشكل بس، مش مشروعك" }),
          NX.el("button", { class: "nxai-demo-hide", type: "button", text: "Hide Demo · إخفاء التجريبي",
            onclick: function () { setDemo(false); paint(); } })
        ]);
        var content = NX.el("div", { class: "nxai-demo-content", html: DEMO[secId] || dm("Demo", "—") });
        wrap.appendChild(head); wrap.appendChild(content);
      }
      paint();
      UI.body.appendChild(wrap);
    } catch (e) {}
  }

  function loadGroup(g) {
    if (loadedGroups[g]) return loadedGroups[g];
    loadedGroups[g] = NX.need([g]);
    return loadedGroups[g];
  }

  UI.mount = function () {
    if (UI.mounted) return;
    injectCss();
    build();
    UI.where = entryButton();
    UI.mounted = true;
    NX.ready = true;
    NX.emit("ready", { version: NX.version, where: UI.where });
    if (/[?&]nxai=/.test(location.search)) {
      var m = location.search.match(/[?&]nxai=([a-z]+)/);
      setTimeout(function () { open(m ? m[1] : "assistant"); }, 200);
    }
  };

  NX.sections = NX.sections || {};
  NX.sectionList = SECTIONS;
  NX.sectionGroups = GROUPS;
})();

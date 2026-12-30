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
    l.id = "nxai-css"; l.rel = "stylesheet"; l.href = NX.base + "ui/nxai.css?v=20261230h";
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
      NX.el("span", { class: "nxai-pill", id: "nxaiPill" }, [NX.el("b", { id: "nxaiPillNum", text: "1" }), NX.el("span", { id: "nxaiPillName", text: "Assistant" }), NX.el("i", { id: "nxaiPillAr", text: "المساعد" })]),
      NX.el("div", { class: "nxai-head-actions" }, [
        NX.el("button", { class: "nxai-back", id: "nxaiBack", title: "رجوع للمحرر", html: "&lt;/&gt; Back to Code<small>العودة للكود</small>" })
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
    [["assistant","✦","Assistant","المساعد"],["modelslab","⬢","Models","النماذج"],["training","⚗","Training","التدريب"],["rag","▤","RAG","الاسترجاع"]].forEach(function (q) {
      quick.appendChild(NX.el("button", { class: "nxai-quick-btn", "data-sec": q[0], type: "button",
        onclick: function () { setRail(false); open(q[0]); } },
        [NX.el("span", { class: "nxai-quick-ico", text: q[1] }), NX.el("span", { text: q[2] }), NX.el("span", { class: "nxai-quick-ar", text: q[3] })]));
    });
    quick.appendChild(NX.el("button", { class: "nxai-quick-btn", type: "button",
      onclick: function () { setRail(true); } },
      [NX.el("span", { class: "nxai-quick-ico", text: "•••" }), NX.el("span", { text: "More" }), NX.el("span", { class: "nxai-quick-ar", text: "المزيد" })]));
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


  /* مشاهد مطابقة لصور المعاينة الـ17 — Demo موسوم بالشريحة الصغيرة فوقها، والوظائف الحقيقية تحتها */
  var SCENES = {
assistant:`<div dir="ltr" style="font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#f2f0ff;background:radial-gradient(700px 420px at 85% -5%,rgba(124,58,237,.38),transparent 60%),radial-gradient(600px 500px at 0% 45%,rgba(37,99,235,.22),transparent 60%),linear-gradient(180deg,#07031d,#050214 55%,#03010f);padding:14px 14px 10px;box-sizing:border-box;min-height:100%">
<div style="display:flex;align-items:center;gap:10px;padding:2px 2px 12px;border-bottom:1px solid rgba(139,92,246,.25)">
<span style="width:9px;height:9px;border-radius:50%;background:#22ff88;box-shadow:0 0 12px #22ff88;flex:none"></span>
<div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:600">Online</div><div style="font-size:11.5px;color:#a9a3d6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">GPT-Engineer v4 • Claude Code</div></div>
<div style="display:flex;align-items:center;gap:7px;border:1px solid rgba(167,139,250,.65);background:rgba(76,29,149,.35);border-radius:11px;padding:8px 11px;font-size:13px;font-weight:600;box-shadow:0 0 16px rgba(124,58,237,.35)"><span style="color:#c084fc">🧠</span> Nexora-4o <span style="color:#a78bfa">⌄</span></div>
<div style="border:1px solid rgba(99,102,241,.55);background:rgba(30,27,75,.6);border-radius:11px;padding:8px 10px;color:#c4b5fd;font-size:15px">⚙</div>
</div>

<div style="display:flex;gap:10px;align-items:flex-start;margin:16px 0 14px 44px">
<div style="flex:1;background:linear-gradient(145deg,rgba(88,28,135,.85),rgba(49,10,101,.75) 55%,rgba(30,27,75,.8));border:1px solid rgba(192,132,252,.75);border-radius:18px;padding:15px 16px 12px;box-shadow:0 0 26px rgba(147,51,234,.45),inset 0 1px 0 rgba(255,255,255,.14)">
<div dir="rtl" style="font-size:16.5px;line-height:1.75;font-weight:600;text-align:right">ساعدني في تحسين كود تدريب نموذج لمعالجة اللغات الطبيعية (NLP) وجعله أسرع وأكثر كفاءة.</div>
<div style="font-size:14.5px;line-height:1.55;color:#ddd6fe;margin-top:10px">Help me optimize my NLP training code to make it faster and more efficient.</div>
<div style="display:flex;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap">
<span style="border:1px solid rgba(196,181,253,.55);background:rgba(76,29,149,.55);border-radius:8px;padding:4px 9px;font-size:12px">▤&nbsp; train_nlp.py</span>
<span style="border:1px solid rgba(148,163,255,.4);background:rgba(15,23,64,.55);border-radius:8px;padding:4px 9px;font-size:12px;color:#c7d2fe">Python • PyTorch</span>
<span style="margin-left:auto;font-size:11.5px;color:#a5b4fc">09:41 <span style="color:#38bdf8;font-weight:700">✓✓</span></span>
</div></div>
<div style="width:46px;height:46px;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:700;background:radial-gradient(circle at 30% 25%,#a855f7,#4c1d95 70%);border:2px solid #c084fc;box-shadow:0 0 18px rgba(168,85,247,.8)">U</div>
</div>

<div style="border:1px solid rgba(129,140,248,.6);background:linear-gradient(180deg,rgba(23,16,64,.92),rgba(10,6,38,.95));border-radius:20px;padding:15px 15px 13px;box-shadow:0 0 28px rgba(79,70,229,.35),inset 0 1px 0 rgba(255,255,255,.08)">
<div style="display:flex;align-items:center;gap:10px">
<div style="width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:900;font-style:italic;background:radial-gradient(circle at 30% 25%,#312e81,#0b0626 75%);border:2px solid #818cf8;box-shadow:0 0 16px rgba(99,102,241,.85);color:#e0e7ff">N</div>
<div style="font-size:16px;font-weight:700">Nexora AI</div>
<span style="font-size:11px;color:#ddd6fe;background:rgba(109,40,217,.55);border:1px solid rgba(167,139,250,.6);border-radius:7px;padding:3px 8px">Assistant</span>
<span style="margin-left:auto;font-size:12px;color:#a5b4fc">09:41</span><span style="color:#a5b4fc;font-size:15px">⌘</span><span style="color:#a5b4fc;letter-spacing:2px">•••</span>
</div>
<div dir="rtl" style="font-size:16px;line-height:1.8;font-weight:600;text-align:right;margin-top:13px">بالتأكيد! إليك نسخة محسّنة من كودك مع تحسينات في الأداء واستهلاك الذاكرة:</div>
<div style="font-size:14.5px;line-height:1.55;color:#93c5fd;margin-top:9px">Here’s an optimized version with mixed precision, gradient accumulation, and dataloader tuning.</div>

<div style="margin-top:13px;border:1px solid rgba(124,58,237,.55);border-radius:13px;background:rgba(5,3,24,.88);overflow:hidden">
<div style="display:flex;align-items:center;gap:7px;padding:9px 12px;border-bottom:1px solid rgba(99,102,241,.3);background:rgba(30,27,75,.45)">
<span style="width:10px;height:10px;border-radius:50%;background:#f87171"></span><span style="width:10px;height:10px;border-radius:50%;background:#facc15"></span><span style="width:10px;height:10px;border-radius:50%;background:#4ade80"></span>
<span style="font-size:12.5px;color:#e0e7ff;margin-left:8px;font-family:ui-monospace,Menlo,Consolas,monospace">train_nlp.py</span>
<span style="margin-left:auto;font-size:12px;color:#60a5fa">Python</span><span style="color:#a5b4fc">⧉</span>
</div>
<div style="padding:11px 12px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.3px;line-height:1.75;white-space:nowrap;overflow:hidden">
<div><span style="color:#5b5f8f">1&nbsp;&nbsp;</span><span style="color:#f472b6">import</span> <span style="color:#e0e7ff">torch</span></div>
<div><span style="color:#5b5f8f">2&nbsp;&nbsp;</span><span style="color:#f472b6">from</span> <span style="color:#c4b5fd">torch.cuda.amp</span> <span style="color:#f472b6">import</span> <span style="color:#e0e7ff">autocast, GradScaler</span></div>
<div><span style="color:#5b5f8f">3</span></div>
<div><span style="color:#5b5f8f">4&nbsp;&nbsp;</span><span style="color:#4ade80"># Optimized training loop</span></div>
<div><span style="color:#5b5f8f">5&nbsp;&nbsp;</span><span style="color:#93c5fd">scaler</span> <span style="color:#e0e7ff">= GradScaler()</span></div>
<div><span style="color:#5b5f8f">6&nbsp;&nbsp;</span><span style="color:#f472b6">for</span> <span style="color:#e0e7ff">batch</span> <span style="color:#f472b6">in</span> <span style="color:#93c5fd">train_loader</span><span style="color:#e0e7ff">:</span></div>
<div><span style="color:#5b5f8f">7&nbsp;&nbsp;</span><span style="color:#e0e7ff">&nbsp;&nbsp;&nbsp;&nbsp;inputs, labels = batch.</span><span style="color:#67e8f9">to</span><span style="color:#e0e7ff">(device)</span></div>
<div><span style="color:#5b5f8f">8&nbsp;&nbsp;</span><span style="color:#e0e7ff">&nbsp;&nbsp;&nbsp;&nbsp;</span><span style="color:#f472b6">with</span> <span style="color:#67e8f9">autocast</span><span style="color:#e0e7ff">():</span></div>
<div><span style="color:#5b5f8f">8&nbsp;&nbsp;</span><span style="color:#e0e7ff">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;outputs = </span><span style="color:#93c5fd">model</span><span style="color:#e0e7ff">(inputs)</span></div>
<div><span style="color:#5b5f8f">9&nbsp;&nbsp;</span><span style="color:#e0e7ff">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;loss = </span><span style="color:#67e8f9">criterion</span><span style="color:#e0e7ff">(outputs, labels)</span></div>
<div><span style="color:#5b5f8f">8&nbsp;&nbsp;</span><span style="color:#e0e7ff">&nbsp;&nbsp;&nbsp;&nbsp;scaler.</span><span style="color:#67e8f9">scale</span><span style="color:#e0e7ff">(loss).</span><span style="color:#67e8f9">backward</span><span style="color:#e0e7ff">()</span></div>
<div><span style="color:#5b5f8f">8&nbsp;&nbsp;</span><span style="color:#e0e7ff">&nbsp;&nbsp;&nbsp;&nbsp;scaler.</span><span style="color:#67e8f9">step</span><span style="color:#e0e7ff">(optimizer)</span></div>
<div><span style="color:#5b5f8f">9&nbsp;&nbsp;</span><span style="color:#e0e7ff">&nbsp;&nbsp;&nbsp;&nbsp;scaler.</span><span style="color:#67e8f9">update</span><span style="color:#e0e7ff">()</span></div>
</div></div>

<div style="display:grid;grid-template-columns:1fr 1fr 1.25fr;gap:9px;margin-top:12px">
<div style="border:1px solid rgba(74,222,128,.4);background:rgba(6,40,28,.45);border-radius:12px;padding:9px 12px"><div style="color:#4ade80;font-size:17px;font-weight:800">↑ 38%</div><div style="font-size:11.5px;color:#bbf7d0">Faster</div></div>
<div style="border:1px solid rgba(96,165,250,.45);background:rgba(10,25,64,.55);border-radius:12px;padding:9px 12px"><div style="color:#60a5fa;font-size:17px;font-weight:800">↓ 42%</div><div style="font-size:11.5px;color:#bfdbfe">Memory</div></div>
<div style="border:1px solid rgba(192,132,252,.5);background:rgba(46,16,101,.5);border-radius:12px;padding:9px 12px"><div style="color:#c084fc;font-size:16px;font-weight:800">✳ AMP</div><div style="font-size:11.5px;color:#e9d5ff">Mixed Precision</div></div>
</div>

<div style="display:flex;align-items:center;gap:10px;margin-top:13px;border:1px solid rgba(99,102,241,.35);background:rgba(15,12,48,.7);border-radius:13px;padding:10px 12px">
<span style="color:#a855f7;font-size:15px">●</span><span style="color:#6366f1;font-size:13px">●</span><span style="color:#2563eb;font-size:11px">●</span>
<span style="font-size:13.5px;color:#c7d2fe">Nexora is thinking...</span>
<span style="margin-left:auto;border:1.5px solid #fb7185;background:rgba(136,19,55,.5);color:#fda4af;border-radius:11px;padding:8px 14px;font-size:14px;font-weight:700;box-shadow:0 0 18px rgba(244,63,94,.45)">■&nbsp; Stop / إيقاف</span>
</div>

<div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:9px;margin-top:12px">
<div style="text-align:center;border:1px solid rgba(192,132,252,.75);background:rgba(88,28,135,.55);border-radius:12px;padding:10px 4px;font-size:13.5px;font-weight:600;box-shadow:0 0 14px rgba(147,51,234,.4)"><span style="color:#c084fc">&lt;/&gt;</span> Code</div>
<div style="text-align:center;border:1px solid rgba(96,165,250,.5);background:rgba(15,23,64,.6);border-radius:12px;padding:10px 4px;font-size:13.5px"><span style="color:#60a5fa">▱</span> Files</div>
<div style="text-align:center;border:1px solid rgba(56,189,248,.5);background:rgba(8,47,73,.5);border-radius:12px;padding:10px 4px;font-size:13.5px"><span style="color:#38bdf8">⌕</span> Search</div>
<div style="text-align:center;border:1px solid rgba(74,222,128,.55);background:rgba(6,40,28,.5);border-radius:12px;padding:10px 4px;font-size:13.5px"><span style="color:#4ade80">▷</span> Run</div>
</div>
<div style="display:flex;justify-content:flex-end;gap:18px;color:#818cf8;font-size:15px;margin-top:10px;padding-right:4px"><span>⧉</span><span>♡</span><span>♡</span><span>↻</span></div>
</div>

<div style="display:flex;align-items:center;gap:9px;margin:17px 2px 11px">
<span style="color:#c084fc">✦</span><span style="font-size:14.5px;font-weight:700">Suggested prompts</span><span style="font-size:13px;color:#a78bfa">اقتراحات</span>
<span style="margin-left:auto;font-size:13px;color:#c084fc;font-weight:600">View all &nbsp;›</span>
</div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
<div style="display:flex;gap:11px;align-items:center;border:1px solid rgba(139,92,246,.5);background:linear-gradient(145deg,rgba(49,10,101,.65),rgba(12,8,44,.9));border-radius:15px;padding:13px"><div style="width:42px;height:42px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;color:#c084fc;font-weight:800;border:1px solid rgba(192,132,252,.6);background:rgba(88,28,135,.6);box-shadow:0 0 14px rgba(147,51,234,.45)">&lt;/&gt;</div><div><div style="font-size:14px;font-weight:700">Explain this code</div><div style="font-size:12px;color:#c4b5fd;margin-top:3px">اشرح هذا الكود</div></div></div>
<div style="display:flex;gap:11px;align-items:center;border:1px solid rgba(139,92,246,.5);background:linear-gradient(145deg,rgba(49,10,101,.65),rgba(12,8,44,.9));border-radius:15px;padding:13px"><div style="width:42px;height:42px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;color:#e879f9;font-size:20px;border:1px solid rgba(232,121,249,.55);background:rgba(112,26,117,.55);box-shadow:0 0 14px rgba(217,70,239,.4)">ϟ</div><div><div style="font-size:14px;font-weight:700">Optimize my model</div><div style="font-size:12px;color:#c4b5fd;margin-top:3px">حسّن النموذج</div></div></div>
<div style="display:flex;gap:11px;align-items:center;border:1px solid rgba(59,130,246,.5);background:linear-gradient(145deg,rgba(23,37,84,.7),rgba(8,10,44,.9));border-radius:15px;padding:13px"><div style="width:42px;height:42px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;color:#60a5fa;font-size:20px;border:1px solid rgba(96,165,250,.6);background:rgba(30,58,138,.55);box-shadow:0 0 14px rgba(59,130,246,.4)">⛁</div><div><div style="font-size:14px;font-weight:700">Create RAG pipeline</div><div style="font-size:12px;color:#bfdbfe;margin-top:3px">إنشاء نظام RAG</div></div></div>
<div style="display:flex;gap:11px;align-items:center;border:1px solid rgba(244,114,182,.45);background:linear-gradient(145deg,rgba(80,7,36,.55),rgba(20,6,40,.9));border-radius:15px;padding:13px"><div style="width:42px;height:42px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;color:#fb7185;font-size:20px;border:1px solid rgba(251,113,133,.55);background:rgba(136,19,55,.5);box-shadow:0 0 14px rgba(244,63,94,.35)">🐞</div><div><div style="font-size:14px;font-weight:700">Debug error</div><div style="font-size:12px;color:#fecdd3;margin-top:3px">إصلاح الخطأ</div></div></div>
</div>

<div style="display:flex;align-items:center;gap:9px;margin-top:15px">
<div style="flex:1;display:flex;align-items:center;gap:14px;border:1.5px solid rgba(129,140,248,.75);background:rgba(15,12,52,.9);border-radius:17px;padding:15px 16px;box-shadow:0 0 20px rgba(99,102,241,.35)">
<span style="color:#a5b4fc;font-size:17px">📎</span><span style="color:#a5b4fc;font-size:16px">🎙</span>
<span style="margin-left:auto;font-size:14px;color:#c7d2fe">Ask anything <span style="color:#a5b4fc">...اسأل المساعد</span></span>
</div>
<div style="width:52px;height:52px;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:22px;color:#fff;background:linear-gradient(135deg,#a855f7,#4f46e5 60%,#2563eb);box-shadow:0 0 24px rgba(124,58,237,.85)">➤</div>
</div>
<div style="display:flex;align-items:center;gap:8px;margin-top:9px;font-size:11px;color:#8f8ac4">
<span>Enter to send • Shift + Enter for new line</span>
<span style="margin-left:auto">0 / 4000</span>
<span style="border:1px solid rgba(167,139,250,.55);background:rgba(76,29,149,.5);color:#ddd6fe;border-radius:8px;padding:3px 8px">✦ Nexora-4o</span>
</div>

<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-top:14px;padding-top:10px;border-top:1px solid rgba(99,102,241,.3);text-align:center">
<div style="border:1px solid rgba(192,132,252,.8);background:linear-gradient(180deg,rgba(109,40,217,.75),rgba(49,10,101,.8));border-radius:15px;padding:8px 2px;box-shadow:0 0 18px rgba(147,51,234,.55)"><div style="font-size:17px">💬</div><div style="font-size:11.5px;font-weight:700">Assistant</div><div style="font-size:10.5px;color:#ddd6fe">المساعد</div></div>
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">▦</div><div style="font-size:11.5px">Models</div><div style="font-size:10.5px">النماذج</div></div>
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">🎓</div><div style="font-size:11.5px">Training</div><div style="font-size:10.5px">التدريب</div></div>
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">⛁</div><div style="font-size:11.5px">RAG</div><div style="font-size:10.5px">البحث</div></div>
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">•••</div><div style="font-size:11.5px">More</div><div style="font-size:10.5px">المزيد</div></div>
</div>
</div>`,
modelslab:`<div dir="ltr" style="font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#f2f0ff;background:radial-gradient(700px 420px at 90% -5%,rgba(124,58,237,.4),transparent 60%),radial-gradient(600px 520px at 0% 40%,rgba(37,99,235,.22),transparent 60%),linear-gradient(180deg,#07031d,#050214 55%,#03010f);padding:14px 14px 10px;box-sizing:border-box;min-height:100%">
<div style="display:flex;align-items:center;gap:10px">
<span style="font-size:11px;letter-spacing:3px;color:#c084fc;font-weight:700">SECTION 2</span>
<span style="flex:0 0 54px;height:1px;background:linear-gradient(90deg,#a855f7,transparent)"></span>
</div>
<div style="display:flex;gap:12px;align-items:flex-start;margin-top:7px">
<div style="flex:1;min-width:0">
<div style="font-size:31px;font-weight:900;line-height:1.15;white-space:nowrap">Models <span style="background:linear-gradient(90deg,#c084fc,#818cf8,#38bdf8);-webkit-background-clip:text;background-clip:text;color:transparent">Lab</span> <span style="color:#5b5f8f;font-weight:300">|</span> <span style="font-size:26px">مختبر النماذج</span></div>
<div style="font-size:14.5px;color:#93c5fd;margin-top:9px">Browse, download &amp; deploy AI models</div>
<div style="font-size:13.5px;color:#c4b5fd;margin-top:4px">تصفح وحمّل وانشر نماذج الذكاء الاصطناعي</div>
</div>
<div style="flex:none;display:flex;gap:0;border:1px solid rgba(129,140,248,.6);background:linear-gradient(150deg,rgba(49,10,101,.7),rgba(12,8,48,.92));border-radius:16px;padding:11px 13px;box-shadow:0 0 22px rgba(99,102,241,.35)">
<div style="display:flex;gap:9px;align-items:center;padding-right:13px;border-right:1px solid rgba(129,140,248,.35)"><span style="color:#a78bfa;font-size:24px">⛁</span><div><div style="font-size:19px;font-weight:800;line-height:1">24</div><div style="font-size:10.5px;color:#a5b4fc;margin-top:3px">Models</div></div></div>
<div style="padding-left:13px"><div style="display:flex;gap:12px"><div><div style="font-size:17px;font-weight:800;line-height:1">18</div><div style="font-size:10px;color:#a5b4fc">Ready</div></div></div><div style="font-size:15px;font-weight:800;margin-top:8px;line-height:1">4.2 GB</div><div style="font-size:10px;color:#a5b4fc">Local</div></div>
</div>
</div>

<div style="display:flex;gap:10px;margin-top:16px">
<div style="flex:1;display:flex;align-items:center;gap:11px;border:1.5px solid rgba(129,140,248,.7);background:rgba(13,10,48,.9);border-radius:15px;padding:14px 15px;box-shadow:0 0 18px rgba(99,102,241,.3)">
<span style="color:#a78bfa;font-size:18px">⌕</span><span style="font-size:14px;color:#9d97d8">...ابحث عن نموذج&nbsp; Search models</span>
</div>
<div style="width:52px;flex:none;display:flex;align-items:center;justify-content:center;border:1px solid rgba(129,140,248,.6);background:rgba(30,27,75,.75);border-radius:15px;color:#c4b5fd;font-size:19px">⚙</div>
</div>

<div style="display:flex;gap:8px;margin-top:13px;overflow:hidden">
<span style="flex:none;border:1px solid rgba(192,132,252,.9);background:linear-gradient(135deg,#8b5cf6,#4f46e5);border-radius:12px;padding:10px 17px;font-size:13.5px;font-weight:700;box-shadow:0 0 18px rgba(139,92,246,.65)">▦&nbsp; All</span>
<span style="flex:none;border:1px solid rgba(99,102,241,.5);background:rgba(17,13,56,.85);border-radius:12px;padding:10px 15px;font-size:13.5px;color:#ddd6fe">💬&nbsp; LLM</span>
<span style="flex:none;border:1px solid rgba(99,102,241,.5);background:rgba(17,13,56,.85);border-radius:12px;padding:10px 15px;font-size:13.5px;color:#ddd6fe">👁&nbsp; Vision</span>
<span style="flex:none;border:1px solid rgba(99,102,241,.5);background:rgba(17,13,56,.85);border-radius:12px;padding:10px 15px;font-size:13.5px;color:#ddd6fe">🎵&nbsp; Audio</span>
<span style="flex:none;border:1px solid rgba(99,102,241,.5);background:rgba(17,13,56,.85);border-radius:12px;padding:10px 15px;font-size:13.5px;color:#ddd6fe">▯&nbsp; Local</span>
<span style="flex:none;border:1px solid rgba(99,102,241,.5);background:rgba(17,13,56,.85);border-radius:12px;padding:10px 15px;font-size:13.5px;color:#ddd6fe">☁&nbsp; API</span>
</div>

<div style="display:flex;align-items:center;gap:9px;margin:18px 2px 11px">
<span style="font-size:16px;font-weight:800">Providers</span><span style="font-size:14px;color:#a78bfa">المزودون</span>
<span style="margin-left:auto;font-size:13px;color:#c084fc;font-weight:600">عرض الكل &nbsp;›</span>
</div>
<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px;text-align:center">
<div style="border:1px solid rgba(99,102,241,.45);background:rgba(17,13,56,.85);border-radius:14px;padding:12px 2px 9px"><div style="font-size:21px;color:#a78bfa;line-height:1">▦</div><div style="font-size:11.5px;margin-top:7px;color:#ddd6fe">الكل</div></div>
<div style="border:1.5px solid rgba(192,132,252,.9);background:linear-gradient(160deg,rgba(88,28,135,.75),rgba(20,10,60,.92));border-radius:14px;padding:12px 2px 9px;box-shadow:0 0 18px rgba(147,51,234,.55)"><div style="font-size:21px;line-height:1">✿</div><div style="font-size:11.5px;margin-top:7px;font-weight:700">OpenAI</div></div>
<div style="border:1px solid rgba(59,130,246,.45);background:rgba(10,16,56,.88);border-radius:14px;padding:12px 2px 9px"><div style="font-size:22px;line-height:1;color:#3b82f6;font-weight:900">∞</div><div style="font-size:11.5px;margin-top:7px;color:#bfdbfe">Meta</div></div>
<div style="border:1px solid rgba(99,102,241,.45);background:rgba(17,13,56,.85);border-radius:14px;padding:12px 2px 9px"><div style="font-size:21px;line-height:1;font-weight:900"><span style="color:#4285f4">G</span></div><div style="font-size:11.5px;margin-top:7px;color:#ddd6fe">Google</div></div>
<div style="border:1px solid rgba(249,115,22,.4);background:rgba(40,14,8,.7);border-radius:14px;padding:12px 2px 9px"><div style="font-size:21px;line-height:1;color:#f97316;font-weight:900">M</div><div style="font-size:11.5px;margin-top:7px;color:#fed7aa">Mistral</div></div>
<div style="border:1px solid rgba(217,119,6,.4);background:rgba(38,24,8,.65);border-radius:14px;padding:12px 2px 9px"><div style="font-size:21px;line-height:1;color:#fbbf24">✳</div><div style="font-size:11px;margin-top:7px;color:#fde68a">Anthropic</div></div>
<div style="border:1px solid rgba(168,85,247,.5);background:rgba(35,10,66,.8);border-radius:14px;padding:12px 2px 9px"><div style="font-size:21px;line-height:1;color:#a855f7">🌀</div><div style="font-size:11.5px;margin-top:7px;color:#e9d5ff">Stability</div></div>
</div>

<div style="display:flex;flex-direction:column;gap:11px;margin-top:15px">

<div style="border:1px solid rgba(129,140,248,.55);background:linear-gradient(160deg,rgba(23,16,64,.92),rgba(8,5,34,.95));border-radius:17px;padding:14px 15px;box-shadow:0 0 20px rgba(79,70,229,.28)">
<div style="display:flex;gap:13px;align-items:flex-start">
<div style="width:52px;height:52px;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px;background:radial-gradient(circle at 32% 28%,#1f2937,#000 78%);border:1.5px solid rgba(226,232,240,.65)">✿</div>
<div style="flex:1;min-width:0"><div style="font-size:17.5px;font-weight:800">GPT-4o</div><div style="font-size:12.5px;color:#a5b4fc;margin-top:2px">OpenAI • LLM • Multimodal</div>
<div style="display:flex;gap:26px;margin-top:11px">
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#818cf8">▣</span> 8.2 GB</div><div style="font-size:10.5px;color:#8f8ac4">Size</div></div>
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#c084fc">ϟ</span> 78 tok/s</div><div style="font-size:10.5px;color:#8f8ac4">Speed</div></div>
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#818cf8">▥</span> 128K</div><div style="font-size:10.5px;color:#8f8ac4">Context</div></div>
</div></div>
<div style="text-align:right;flex:none"><span style="display:inline-block;border:1px solid rgba(74,222,128,.7);background:rgba(6,60,36,.65);color:#4ade80;border-radius:9px;padding:5px 12px;font-size:12.5px;font-weight:700;box-shadow:0 0 13px rgba(34,197,94,.4)">✓ Ready</span><div style="font-size:12px;color:#4ade80;margin-top:5px">جاهز</div></div>
</div>
<div style="display:flex;align-items:center;gap:8px;margin-top:12px">
<span style="border:1px solid rgba(192,132,252,.6);background:rgba(88,28,135,.5);color:#e9d5ff;border-radius:8px;padding:4px 11px;font-size:11.5px">☁ API</span>
<span style="border:1px solid rgba(96,165,250,.5);background:rgba(15,23,64,.6);color:#bfdbfe;border-radius:8px;padding:4px 11px;font-size:11.5px">☁ Cloud</span>
<span style="margin-left:auto;width:32px;height:32px;border:1px solid rgba(192,132,252,.65);border-radius:10px;display:flex;align-items:center;justify-content:center;color:#c084fc;font-size:16px">＋</span>
<span style="width:32px;height:32px;border:1px solid rgba(192,132,252,.65);border-radius:10px;display:flex;align-items:center;justify-content:center;color:#c084fc;font-size:15px">↓</span>
</div></div>

<div style="border:1.5px solid rgba(56,189,248,.65);background:linear-gradient(160deg,rgba(12,30,72,.92),rgba(8,5,34,.95));border-radius:17px;padding:14px 15px;box-shadow:0 0 22px rgba(14,165,233,.3)">
<div style="display:flex;gap:13px;align-items:flex-start">
<div style="width:52px;height:52px;flex:none;border-radius:15px;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:900;color:#38bdf8;background:rgba(8,47,73,.75);border:1.5px solid rgba(56,189,248,.7);box-shadow:0 0 15px rgba(14,165,233,.45)">∞</div>
<div style="flex:1;min-width:0"><div style="font-size:17.5px;font-weight:800">Llama 3.1 8B</div><div style="font-size:12.5px;color:#a5b4fc;margin-top:2px">Meta • LLM • Open</div>
<div style="display:flex;gap:26px;margin-top:11px">
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#818cf8">▣</span> 4.7 GB</div><div style="font-size:10.5px;color:#8f8ac4">Size</div></div>
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#c084fc">ϟ</span> 52 tok/s</div><div style="font-size:10.5px;color:#8f8ac4">Speed</div></div>
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#818cf8">▥</span> 128K</div><div style="font-size:10.5px;color:#8f8ac4">Context</div></div>
</div></div>
<div style="text-align:right;flex:none"><span style="display:inline-block;border:1px solid rgba(45,212,191,.75);background:rgba(4,60,55,.65);color:#2dd4bf;border-radius:9px;padding:5px 12px;font-size:12.5px;font-weight:700;box-shadow:0 0 13px rgba(20,184,166,.4)">↓ Downloaded</span><div style="font-size:12px;color:#5eead4;margin-top:5px">تم التنزيل</div></div>
</div>
<div style="display:flex;align-items:center;gap:10px;margin-top:13px"><span style="font-size:12px;color:#38bdf8;font-weight:800">100%</span><div style="flex:1;height:7px;border-radius:99px;background:rgba(30,41,82,.9);overflow:hidden"><div style="width:100%;height:100%;border-radius:99px;background:linear-gradient(90deg,#22d3ee,#818cf8,#e879f9);box-shadow:0 0 12px rgba(56,189,248,.8)"></div></div><span style="font-size:12px;color:#e879f9;font-weight:800">100%</span></div>
<div style="text-align:right;font-size:11px;color:#a5b4fc;margin-top:6px">Downloaded • Ready to use&nbsp; <span style="color:#c4b5fd">جاهز للاستخدام</span></div>
<div style="display:flex;align-items:center;gap:8px;margin-top:9px">
<span style="border:1px solid rgba(45,212,191,.65);background:rgba(4,60,55,.55);color:#5eead4;border-radius:8px;padding:4px 11px;font-size:11.5px">▣ Local</span>
<span style="border:1px solid rgba(129,140,248,.5);background:rgba(17,13,56,.7);color:#c7d2fe;border-radius:8px;padding:4px 11px;font-size:11.5px">GGUF Q4</span>
<span style="margin-left:auto;width:34px;height:34px;border:1.5px solid rgba(232,121,249,.8);background:rgba(112,26,117,.55);border-radius:11px;display:flex;align-items:center;justify-content:center;color:#f0abfc;font-size:14px;box-shadow:0 0 15px rgba(217,70,239,.5)">▶</span>
</div></div>

<div style="border:1px solid rgba(129,140,248,.55);background:linear-gradient(160deg,rgba(23,16,64,.92),rgba(8,5,34,.95));border-radius:17px;padding:14px 15px;box-shadow:0 0 20px rgba(79,70,229,.28)">
<div style="display:flex;gap:13px;align-items:flex-start">
<div style="width:52px;height:52px;flex:none;border-radius:15px;display:flex;align-items:center;justify-content:center;font-size:28px;background:rgba(17,13,56,.9);border:1.5px solid rgba(129,140,248,.55)"><span style="background:linear-gradient(135deg,#f472b6,#818cf8,#38bdf8);-webkit-background-clip:text;background-clip:text;color:transparent">✦</span></div>
<div style="flex:1;min-width:0"><div style="font-size:17.5px;font-weight:800">Gemini 1.5 Pro</div><div style="font-size:12.5px;color:#a5b4fc;margin-top:2px">Google • LLM • Vision</div>
<div style="display:flex;gap:26px;margin-top:11px">
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#818cf8">☁</span> API</div><div style="font-size:10.5px;color:#8f8ac4">Size</div></div>
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#c084fc">ϟ</span> 65 tok/s</div><div style="font-size:10.5px;color:#8f8ac4">Speed</div></div>
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#818cf8">▥</span> 1M</div><div style="font-size:10.5px;color:#8f8ac4">Context</div></div>
</div></div>
<div style="text-align:right;flex:none"><span style="display:inline-block;border:1px solid rgba(192,132,252,.75);background:rgba(88,28,135,.6);color:#e9d5ff;border-radius:9px;padding:5px 12px;font-size:12.5px;font-weight:700;box-shadow:0 0 13px rgba(147,51,234,.45)">🔌 API</span><div style="font-size:12px;color:#c4b5fd;margin-top:5px">واجهة برمجة</div></div>
</div>
<div style="display:flex;align-items:center;gap:8px;margin-top:12px">
<span style="border:1px solid rgba(192,132,252,.6);background:rgba(88,28,135,.5);color:#e9d5ff;border-radius:8px;padding:4px 11px;font-size:11.5px">☁ API</span>
<span style="border:1px solid rgba(129,140,248,.5);background:rgba(17,13,56,.7);color:#c7d2fe;border-radius:8px;padding:4px 11px;font-size:11.5px">1M Context</span>
<span style="margin-left:auto;width:32px;height:32px;border:1px solid rgba(192,132,252,.65);border-radius:10px;display:flex;align-items:center;justify-content:center;color:#c084fc;font-size:15px">↓</span>
</div></div>

<div style="border:1.5px solid rgba(249,115,22,.6);background:linear-gradient(160deg,rgba(52,22,10,.85),rgba(12,6,36,.95));border-radius:17px;padding:14px 15px;box-shadow:0 0 22px rgba(234,88,12,.28)">
<div style="display:flex;gap:13px;align-items:flex-start">
<div style="width:52px;height:52px;flex:none;border-radius:15px;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:900;color:#fb923c;background:rgba(67,20,7,.8);border:1.5px solid rgba(249,115,22,.7);box-shadow:0 0 15px rgba(234,88,12,.45)">M</div>
<div style="flex:1;min-width:0"><div style="font-size:17.5px;font-weight:800">Mistral 7B Instruct</div><div style="font-size:12.5px;color:#a5b4fc;margin-top:2px">Mistral • LLM • Local</div>
<div style="display:flex;gap:26px;margin-top:11px">
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#818cf8">▣</span> 4.1 GB</div><div style="font-size:10.5px;color:#8f8ac4">Size</div></div>
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#c084fc">ϟ</span> 61 tok/s</div><div style="font-size:10.5px;color:#8f8ac4">Speed</div></div>
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#818cf8">▥</span> 32K</div><div style="font-size:10.5px;color:#8f8ac4">Context</div></div>
</div></div>
<div style="text-align:right;flex:none"><span style="display:inline-block;border:1px solid rgba(251,191,36,.75);background:rgba(69,45,4,.7);color:#fbbf24;border-radius:9px;padding:5px 12px;font-size:12.5px;font-weight:700;box-shadow:0 0 13px rgba(245,158,11,.4)">• Downloading</span><div style="font-size:12px;color:#fcd34d;margin-top:5px">جارٍ التحميل •</div></div>
</div>
<div style="display:flex;align-items:center;gap:10px;margin-top:13px"><span style="font-size:12.5px;color:#fbbf24;font-weight:800">68%</span><div style="flex:1;height:7px;border-radius:99px;background:rgba(30,41,82,.9);overflow:hidden"><div style="width:68%;height:100%;border-radius:99px;background:linear-gradient(90deg,#f59e0b,#f472b6,#818cf8);box-shadow:0 0 12px rgba(245,158,11,.8)"></div></div><span style="font-size:12px;color:#fcd34d">جار التحميل...</span></div>
<div style="text-align:right;font-size:11px;color:#a5b4fc;margin-top:6px">2.8 / 4.1 GB • 12 MB/s</div>
<div style="display:flex;align-items:center;gap:8px;margin-top:9px">
<span style="border:1px solid rgba(251,191,36,.65);background:rgba(69,45,4,.55);color:#fcd34d;border-radius:8px;padding:4px 11px;font-size:11.5px">▣ Local</span>
<span style="border:1px solid rgba(129,140,248,.5);background:rgba(17,13,56,.7);color:#c7d2fe;border-radius:8px;padding:4px 11px;font-size:11.5px">GGUF Q4_K_M</span>
<span style="margin-left:auto;width:34px;height:34px;border:1.5px solid rgba(251,191,36,.8);background:rgba(69,45,4,.6);border-radius:11px;display:flex;align-items:center;justify-content:center;color:#fcd34d;font-size:13px;box-shadow:0 0 15px rgba(245,158,11,.45)">❚❚</span>
</div></div>

<div style="border:1px solid rgba(129,140,248,.55);background:linear-gradient(160deg,rgba(23,16,64,.92),rgba(8,5,34,.95));border-radius:17px;padding:14px 15px;box-shadow:0 0 20px rgba(79,70,229,.28)">
<div style="display:flex;gap:13px;align-items:flex-start">
<div style="width:52px;height:52px;flex:none;border-radius:15px;display:flex;align-items:center;justify-content:center;font-size:27px;background:rgba(35,10,66,.9);border:1.5px solid rgba(168,85,247,.65);box-shadow:0 0 15px rgba(147,51,234,.4)">🌀</div>
<div style="flex:1;min-width:0"><div style="font-size:17.5px;font-weight:800">SDXL Turbo</div><div style="font-size:12.5px;color:#a5b4fc;margin-top:2px">Stability AI • Vision</div>
<div style="display:flex;gap:24px;margin-top:11px">
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#818cf8">▣</span> 6.5 GB</div><div style="font-size:10.5px;color:#8f8ac4">Size</div></div>
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#c084fc">◐</span> 1.2s / img</div><div style="font-size:10.5px;color:#8f8ac4">Speed</div></div>
<div><div style="font-size:13.5px;font-weight:700"><span style="color:#818cf8">▥</span> 1024px</div><div style="font-size:10.5px;color:#8f8ac4">Resolution</div></div>
</div></div>
<div style="text-align:right;flex:none"><span style="display:inline-block;border:1px solid rgba(74,222,128,.7);background:rgba(6,60,36,.65);color:#4ade80;border-radius:9px;padding:5px 12px;font-size:12.5px;font-weight:700;box-shadow:0 0 13px rgba(34,197,94,.4)">✓ Ready</span><div style="font-size:12px;color:#4ade80;margin-top:5px">جاهز</div></div>
</div>
<div style="display:flex;align-items:center;gap:8px;margin-top:12px">
<span style="border:1px solid rgba(45,212,191,.65);background:rgba(4,60,55,.55);color:#5eead4;border-radius:8px;padding:4px 11px;font-size:11.5px">▣ Local</span>
<span style="border:1px solid rgba(129,140,248,.5);background:rgba(17,13,56,.7);color:#c7d2fe;border-radius:8px;padding:4px 11px;font-size:11.5px">Diffusion</span>
<span style="margin-left:auto;width:32px;height:32px;border:1px solid rgba(192,132,252,.65);border-radius:10px;display:flex;align-items:center;justify-content:center;color:#c084fc;font-size:15px">↓</span>
</div></div>

<div style="border:1px solid rgba(129,140,248,.55);background:linear-gradient(160deg,rgba(23,16,64,.92),rgba(8,5,34,.95));border-radius:17px;padding:14px 15px;box-shadow:0 0 20px rgba(79,70,229,.28)">
<div style="display:flex;gap:13px;align-items:flex-start">
<div style="width:52px;height:52px;flex:none;border-radius:15px;display:flex;align-items:center;justify-content:center;font-size:22px;color:#2dd4bf;background:rgba(4,47,46,.85);border:1.5px solid rgba(45,212,191,.6);box-shadow:0 0 15px rgba(20,184,166,.4)">∿∿</div>
<div style="flex:1;min-width:0"><div style="font-size:17.5px;font-weight:800">Whisper Large v3</div><div style="font-size:12.5px;color:#a5b4fc;margin-top:2px">OpenAI • Audio • STT</div>
<div style="display:flex;gap:20px;margin-top:11px;flex-wrap:wrap">
<div><div style="font-size:13px;font-weight:700"><span style="color:#818cf8">▣</span> 1.5 GB</div><div style="font-size:10.5px;color:#8f8ac4">Size</div></div>
<div><div style="font-size:13px;font-weight:700"><span style="color:#c084fc">ϟ</span> Real-time</div><div style="font-size:10.5px;color:#8f8ac4">Speed</div></div>
<div><div style="font-size:13px;font-weight:700"><span style="color:#818cf8">▥</span> 99 Lang</div><div style="font-size:10.5px;color:#8f8ac4">Languages</div></div>
</div></div>
<div style="text-align:right;flex:none"><span style="display:inline-block;border:1px solid rgba(74,222,128,.7);background:rgba(6,60,36,.65);color:#4ade80;border-radius:9px;padding:5px 12px;font-size:12.5px;font-weight:700;box-shadow:0 0 13px rgba(34,197,94,.4)">✓ Ready</span><div style="font-size:12px;color:#4ade80;margin-top:5px">جاهز</div></div>
</div>
<div style="display:flex;align-items:center;gap:8px;margin-top:12px">
<span style="border:1px solid rgba(192,132,252,.6);background:rgba(88,28,135,.5);color:#e9d5ff;border-radius:8px;padding:4px 11px;font-size:11.5px">☁ Local</span>
<span style="border:1px solid rgba(129,140,248,.5);background:rgba(17,13,56,.7);color:#c7d2fe;border-radius:8px;padding:4px 11px;font-size:11.5px">Multilingual</span>
<span style="margin-left:auto;width:32px;height:32px;border:1px solid rgba(192,132,252,.65);border-radius:10px;display:flex;align-items:center;justify-content:center;color:#c084fc;font-size:16px">＋</span>
</div></div>

</div>

<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-top:15px;padding-top:10px;border-top:1px solid rgba(99,102,241,.3);text-align:center">
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">✦</div><div style="font-size:11.5px">Assistant</div><div style="font-size:10.5px">المساعد</div></div>
<div style="border:1px solid rgba(192,132,252,.8);background:linear-gradient(180deg,rgba(109,40,217,.75),rgba(49,10,101,.8));border-radius:15px;padding:8px 2px;box-shadow:0 0 18px rgba(147,51,234,.55)"><div style="font-size:17px">⬡</div><div style="font-size:11.5px;font-weight:700">Models</div><div style="font-size:10.5px;color:#ddd6fe">النماذج</div></div>
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">▥</div><div style="font-size:11.5px">Training</div><div style="font-size:10.5px">التدريب</div></div>
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">⛁</div><div style="font-size:11.5px">RAG</div><div style="font-size:10.5px">المعرفة</div></div>
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">•••</div><div style="font-size:11.5px">More</div><div style="font-size:10.5px">المزيد</div></div>
</div>
</div>`,
llm:`<div dir="ltr" style="font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#f2f0ff;background:radial-gradient(700px 420px at 90% -5%,rgba(124,58,237,.42),transparent 60%),radial-gradient(600px 520px at 0% 42%,rgba(37,99,235,.22),transparent 60%),linear-gradient(180deg,#07031d,#050214 55%,#03010f);padding:14px 14px 10px;box-sizing:border-box;min-height:100%">
<div style="display:flex;gap:14px;align-items:center">
<div style="width:66px;height:66px;flex:none;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:34px;color:#c084fc;background:linear-gradient(150deg,rgba(88,28,135,.85),rgba(20,10,66,.95));border:1.5px solid rgba(192,132,252,.85);box-shadow:0 0 26px rgba(147,51,234,.65),inset 0 1px 0 rgba(255,255,255,.18)">▦</div>
<div style="flex:1;min-width:0">
<div style="font-size:27px;font-weight:900;line-height:1.2;white-space:nowrap">LLM <span style="color:#a78bfa">/</span> النماذج اللغوية</div>
<div style="font-size:12.5px;color:#a5b4fc;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Large Language Models • اختر النموذج واضبط التوليد</div>
</div>
<div style="flex:none;text-align:center;border:1px solid rgba(192,132,252,.65);background:rgba(76,29,149,.45);border-radius:14px;padding:9px 14px;box-shadow:0 0 16px rgba(147,51,234,.4)">
<div style="font-size:13px;font-weight:700;color:#e9d5ff"><span style="color:#c084fc">●</span> Section 3</div>
<div style="font-size:11.5px;color:#c4b5fd;margin-top:2px">القسم 3</div>
</div>
</div>

<div style="border:1px solid rgba(129,140,248,.55);background:linear-gradient(160deg,rgba(23,16,64,.92),rgba(8,5,34,.95));border-radius:18px;padding:14px 15px;margin-top:16px;box-shadow:0 0 22px rgba(79,70,229,.3)">
<div style="display:flex;align-items:center;gap:12px">
<div style="width:50px;height:50px;flex:none;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:27px;background:rgba(69,45,4,.55);border:1px solid rgba(251,191,36,.5)">🤗</div>
<div style="flex:1;min-width:0"><div style="font-size:16.5px;font-weight:800">Hugging Face Model</div><div style="font-size:12.5px;color:#a5b4fc;margin-top:2px">اختيار النموذج</div></div>
<span style="flex:none;border:1px solid rgba(251,191,36,.45);background:rgba(38,28,6,.6);border-radius:11px;padding:8px 12px;font-size:13px;font-weight:600">🤗 Hugging Face <span style="color:#fbbf24">↗</span></span>
</div>
<div style="display:flex;align-items:center;gap:13px;margin-top:13px;border:1.5px solid rgba(167,139,250,.85);background:linear-gradient(145deg,rgba(76,29,149,.7),rgba(24,12,70,.92));border-radius:15px;padding:13px 15px;box-shadow:0 0 22px rgba(124,58,237,.5)">
<span style="font-size:29px;color:#c084fc;line-height:1">⬡</span>
<div style="flex:1;min-width:0"><div style="font-size:17px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Qwen2.5-7B-Instruct</div><div style="font-size:12px;color:#c4b5fd;margin-top:2px;font-family:ui-monospace,Menlo,Consolas,monospace">qwen/Qwen2.5-7B-Instruct <span style="color:#38bdf8">✔</span></div></div>
<span style="flex:none;border:1px solid rgba(192,132,252,.65);background:rgba(88,28,135,.65);color:#e9d5ff;border-radius:9px;padding:6px 13px;font-size:12.5px;font-weight:700">Instruct</span>
<span style="color:#c4b5fd;font-size:16px">⌄</span>
</div>
<div style="display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:0;margin-top:14px">
<div style="display:flex;gap:10px;align-items:center;padding-right:12px;border-right:1px solid rgba(99,102,241,.35)"><span style="width:40px;height:40px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;color:#a78bfa;font-size:19px;border:1px solid rgba(139,92,246,.55);background:rgba(49,10,101,.6)">▦</span><div><div style="font-size:11px;color:#a5b4fc">Parameters</div><div style="font-size:18px;font-weight:800;line-height:1.15">7B</div><div style="font-size:10.5px;color:#8f8ac4">مليار معامل</div></div></div>
<div style="display:flex;gap:10px;align-items:center;padding:0 12px;border-right:1px solid rgba(99,102,241,.35)"><span style="width:40px;height:40px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;color:#818cf8;font-size:18px;border:1px solid rgba(99,102,241,.55);background:rgba(30,27,75,.65)">▤</span><div><div style="font-size:11px;color:#a5b4fc">Context</div><div style="font-size:18px;font-weight:800;line-height:1.15">32K</div><div style="font-size:10.5px;color:#8f8ac4">نافذة سياق</div></div></div>
<div style="display:flex;gap:10px;align-items:center;padding-left:12px"><span style="width:40px;height:40px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;color:#c084fc;font-size:18px;border:1px solid rgba(168,85,247,.55);background:rgba(59,7,100,.6)">▦</span><div><div style="font-size:11px;color:#a5b4fc">Quantization</div><div style="font-size:17px;font-weight:800;line-height:1.15;white-space:nowrap">AWQ 4-bit</div><div style="font-size:10.5px;color:#8f8ac4">دقة التكميم</div></div></div>
</div>
</div>

<div style="border:1px solid rgba(129,140,248,.55);background:linear-gradient(160deg,rgba(23,16,64,.92),rgba(8,5,34,.95));border-radius:18px;padding:15px;margin-top:13px;box-shadow:0 0 22px rgba(79,70,229,.3)">
<div style="display:flex;align-items:center;gap:12px">
<span style="width:44px;height:44px;flex:none;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#c084fc;font-size:20px;border:1px solid rgba(168,85,247,.6);background:rgba(76,29,149,.6);box-shadow:0 0 15px rgba(147,51,234,.45)">⚙</span>
<div style="flex:1"><div style="font-size:16.5px;font-weight:800">Generation Parameters</div><div style="font-size:12.5px;color:#a5b4fc;margin-top:2px">معاملات التوليد</div></div>
<div style="text-align:right;color:#c4b5fd"><div style="font-size:13px;font-weight:600">↻ Reset</div><div style="font-size:11.5px;color:#8f8ac4">إعادة</div></div>
</div>

<div style="margin-top:17px">
<div style="display:flex;align-items:flex-start;gap:10px"><div style="flex:1"><div style="font-size:14.5px;font-weight:700">Temperature</div><div style="font-size:11.5px;color:#8f8ac4;margin-top:2px">درجة الحرارة</div></div><span style="border:1px solid rgba(192,132,252,.7);background:rgba(76,29,149,.55);color:#e9d5ff;border-radius:10px;padding:6px 16px;font-size:16px;font-weight:800;box-shadow:0 0 13px rgba(147,51,234,.4)">0.70</span></div>
<div style="position:relative;height:6px;border-radius:99px;background:rgba(30,41,82,.95);margin-top:13px"><div style="width:78%;height:100%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#818cf8,#c084fc);box-shadow:0 0 12px rgba(129,140,248,.85)"></div><span style="position:absolute;left:78%;top:50%;transform:translate(-50%,-50%);width:17px;height:17px;border-radius:50%;background:#fff;border:3px solid #a78bfa;box-shadow:0 0 14px rgba(167,139,250,.95);box-sizing:border-box"></span></div>
<div style="display:flex;margin-top:7px;font-size:11px;color:#8f8ac4"><span>0</span><span style="margin-left:52%">2.0</span><span style="margin-left:auto;color:#a5b4fc">✦ Creativity • الإبداع</span></div>
</div>

<div style="margin-top:16px">
<div style="display:flex;align-items:flex-start;gap:10px"><div style="flex:1"><div style="font-size:14.5px;font-weight:700">Max Tokens</div><div style="font-size:11.5px;color:#8f8ac4;margin-top:2px">أقصى عدد للرموز</div></div><span style="border:1px solid rgba(96,165,250,.7);background:rgba(15,35,90,.6);color:#bfdbfe;border-radius:10px;padding:6px 16px;font-size:16px;font-weight:800;box-shadow:0 0 13px rgba(59,130,246,.4)">1024</span></div>
<div style="position:relative;height:6px;border-radius:99px;background:rgba(30,41,82,.95);margin-top:13px"><div style="width:58%;height:100%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#818cf8,#c084fc);box-shadow:0 0 12px rgba(129,140,248,.85)"></div><span style="position:absolute;left:58%;top:50%;transform:translate(-50%,-50%);width:17px;height:17px;border-radius:50%;background:#fff;border:3px solid #a78bfa;box-shadow:0 0 14px rgba(167,139,250,.95);box-sizing:border-box"></span></div>
<div style="display:flex;margin-top:7px;font-size:11px;color:#8f8ac4"><span>256</span><span style="margin-left:38%">4096</span><span style="margin-left:auto;color:#a5b4fc">✦ Length • الطول</span></div>
</div>

<div style="margin-top:16px">
<div style="display:flex;align-items:flex-start;gap:10px"><div style="flex:1"><div style="font-size:14.5px;font-weight:700">Top P</div><div style="font-size:11.5px;color:#8f8ac4;margin-top:2px">أعلى احتمال تراكمي</div></div><span style="border:1px solid rgba(96,165,250,.7);background:rgba(15,35,90,.6);color:#bfdbfe;border-radius:10px;padding:6px 16px;font-size:16px;font-weight:800;box-shadow:0 0 13px rgba(59,130,246,.4)">0.90</span></div>
<div style="position:relative;height:6px;border-radius:99px;background:rgba(30,41,82,.95);margin-top:13px"><div style="width:88%;height:100%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#818cf8,#c084fc);box-shadow:0 0 12px rgba(129,140,248,.85)"></div><span style="position:absolute;left:88%;top:50%;transform:translate(-50%,-50%);width:17px;height:17px;border-radius:50%;background:#fff;border:3px solid #a78bfa;box-shadow:0 0 14px rgba(167,139,250,.95);box-sizing:border-box"></span></div>
<div style="display:flex;margin-top:7px;font-size:11px;color:#8f8ac4"><span>0.0</span><span style="margin-left:62%">1.0</span><span style="margin-left:auto;color:#a5b4fc">Diversity • التنوع</span></div>
</div>

<div style="margin-top:16px">
<div style="display:flex;align-items:flex-start;gap:10px"><div style="flex:1"><div style="font-size:14.5px;font-weight:700">Repetition Penalty</div><div style="font-size:11.5px;color:#8f8ac4;margin-top:2px">عقوبة التكرار</div></div><span style="border:1px solid rgba(96,165,250,.7);background:rgba(15,35,90,.6);color:#bfdbfe;border-radius:10px;padding:6px 16px;font-size:16px;font-weight:800;box-shadow:0 0 13px rgba(59,130,246,.4)">1.10</span></div>
<div style="position:relative;height:6px;border-radius:99px;background:rgba(30,41,82,.95);margin-top:13px"><div style="width:42%;height:100%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#818cf8,#c084fc);box-shadow:0 0 12px rgba(129,140,248,.85)"></div><span style="position:absolute;left:42%;top:50%;transform:translate(-50%,-50%);width:17px;height:17px;border-radius:50%;background:#fff;border:3px solid #a78bfa;box-shadow:0 0 14px rgba(167,139,250,.95);box-sizing:border-box"></span></div>
<div style="display:flex;margin-top:7px;font-size:11px;color:#8f8ac4"><span>1.0</span><span style="margin-left:27%">1.0</span><span style="margin-left:20%">2.0</span><span style="margin-left:auto;color:#a5b4fc">✦ Avoid repetition • تقليل التكرار</span></div>
</div>
</div>

<div style="border:1px solid rgba(129,140,248,.55);background:linear-gradient(160deg,rgba(23,16,64,.92),rgba(8,5,34,.95));border-radius:18px;padding:15px;margin-top:13px;box-shadow:0 0 22px rgba(79,70,229,.3)">
<div style="display:flex;align-items:center;gap:9px">
<span style="font-size:15.5px;font-weight:800">Prompt</span><span style="font-size:12.5px;color:#a5b4fc">المدخلات</span>
<span style="margin-left:auto;border:1px solid rgba(129,140,248,.55);background:rgba(17,13,56,.8);color:#c7d2fe;border-radius:9px;padding:5px 11px;font-size:11.5px">EN / عربي</span>
<span style="color:#e9d5ff;font-size:16px">✦</span>
</div>
<div style="border:1px solid rgba(99,102,241,.5);background:rgba(6,4,28,.88);border-radius:14px;padding:14px 15px 10px;margin-top:12px">
<div dir="rtl" style="font-size:15px;line-height:1.85;text-align:right">اشرح الفرق بين RAG و Fine-tuning مع مثال عملي قصير لتطبيق دعم فني باللغة العربية.</div>
<div style="display:flex;align-items:center;gap:15px;margin-top:11px;color:#8f8ac4;font-size:11.5px"><span style="margin-left:auto">142 / 2000</span><span style="font-size:14px">🎙</span><span style="font-size:14px">🗑</span></div>
</div>
<div style="display:flex;align-items:center;margin-top:14px;border:1.5px solid rgba(192,132,252,.9);background:linear-gradient(90deg,#7c3aed,#4f46e5 60%,#2563eb);border-radius:16px;padding:13px 18px;box-shadow:0 0 28px rgba(124,58,237,.75),inset 0 1px 0 rgba(255,255,255,.3)">
<span style="font-size:21px">✦</span>
<span style="flex:1;text-align:center"><span style="display:block;font-size:17px;font-weight:800;line-height:1.2">Generate</span><span style="display:block;font-size:12.5px;color:#e0e7ff">توليد</span></span>
<span style="font-size:21px">→</span>
</div>
</div>

<div style="border:1px solid rgba(129,140,248,.55);background:linear-gradient(160deg,rgba(23,16,64,.92),rgba(8,5,34,.95));border-radius:18px;padding:15px;margin-top:13px;box-shadow:0 0 22px rgba(79,70,229,.3)">
<div style="display:flex;align-items:center;gap:9px">
<span style="color:#a78bfa;font-size:17px">▤</span><span style="font-size:15.5px;font-weight:800">Output Preview</span><span style="font-size:12.5px;color:#a5b4fc">معاينة الناتج</span>
<span style="margin-left:auto;border:1px solid rgba(74,222,128,.65);background:rgba(6,60,36,.6);color:#4ade80;border-radius:9px;padding:5px 11px;font-size:11.5px;font-weight:700;box-shadow:0 0 12px rgba(34,197,94,.35)">((•)) Done&nbsp; اكتمل</span>
<span style="color:#a5b4fc">⧉</span><span style="color:#a5b4fc">↻</span>
</div>
<div dir="rtl" style="font-size:14px;line-height:1.85;text-align:right;margin-top:13px;color:#ede9fe"><span dir="ltr" style="font-weight:700">RAG vs Fine-tuning: RAG (Retrieval-Augmented Generation)</span> يستخدم خارجية للبحث ثم التوليد، مناسب للمعرفة المحدّثة، بينما يعدّل <span dir="ltr">Fine-tuning</span> أوزان النموذج ليتخصص في أسلوب أو مهمة معينة.</div>
<div style="border:1px solid rgba(167,139,250,.6);background:rgba(49,10,101,.45);border-radius:11px;padding:11px 13px;margin-top:12px">
<div dir="rtl" style="font-size:13.5px;line-height:1.8;text-align:right;color:#e9d5ff"><span dir="ltr" style="font-weight:700">Example:</span> ← دعم فني RAG يبحث في قاعدة المعرفة أولاً، Fine-tuning يتعلم من محادثات سابقة.<span style="color:#c084fc;font-weight:900">▎</span></div>
</div>
<div style="display:flex;align-items:center;gap:22px;margin-top:14px;padding-top:12px;border-top:1px solid rgba(99,102,241,.3)">
<div><div style="font-size:10.5px;color:#8f8ac4"><span style="color:#c084fc">ϟ</span> Time</div><div style="font-size:14px;font-weight:800">1.24s</div><div style="font-size:10px;color:#8f8ac4">الوقت</div></div>
<div><div style="font-size:10.5px;color:#8f8ac4"><span style="color:#818cf8">◎</span> Tokens</div><div style="font-size:14px;font-weight:800">286 / 1024</div><div style="font-size:10px;color:#8f8ac4">الرموز</div></div>
<div><div style="font-size:10.5px;color:#8f8ac4"><span style="color:#818cf8">▥</span> Model</div><div style="font-size:14px;font-weight:800">Qwen2.5-7B</div><div style="font-size:10px;color:#8f8ac4">النموذج</div></div>
<span style="margin-left:auto;border:1px solid rgba(129,140,248,.6);background:rgba(17,13,56,.85);color:#ddd6fe;border-radius:10px;padding:8px 13px;font-size:12.5px;font-weight:600">⧉ Copy نسخ</span>
<span style="width:36px;height:36px;border:1px solid rgba(129,140,248,.6);background:rgba(17,13,56,.85);border-radius:10px;display:flex;align-items:center;justify-content:center;color:#c4b5fd">⌘</span>
</div>
</div>

<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-top:15px;padding-top:10px;border-top:1px solid rgba(99,102,241,.3);text-align:center">
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">💬</div><div style="font-size:11.5px">Assistant</div><div style="font-size:10.5px">المساعد</div></div>
<div style="border:1px solid rgba(192,132,252,.8);background:linear-gradient(180deg,rgba(109,40,217,.75),rgba(49,10,101,.8));border-radius:15px;padding:8px 2px;box-shadow:0 0 18px rgba(147,51,234,.55)"><div style="font-size:17px">▦</div><div style="font-size:11.5px;font-weight:700">Models</div><div style="font-size:10.5px;color:#ddd6fe">النماذج</div></div>
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">▥</div><div style="font-size:11.5px">Training</div><div style="font-size:10.5px">التدريب</div></div>
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">⛁</div><div style="font-size:11.5px">RAG</div><div style="font-size:10.5px">الاسترجاع</div></div>
<div style="padding:8px 2px;color:#a5b4fc"><div style="font-size:17px">•••</div><div style="font-size:11.5px">More</div><div style="font-size:10.5px">المزيد</div></div>
</div>
</div>`,
tok:`<div style="font-family:'Segoe UI',system-ui,Arial,sans-serif;color:#f1efff;background:radial-gradient(600px 300px at 85% -5%,rgba(124,58,237,.35),transparent 60%),radial-gradient(500px 300px at 0% 40%,rgba(37,99,235,.22),transparent 60%),linear-gradient(180deg,#07031f,#040118 70%);padding:14px;display:flex;flex-direction:column;gap:14px;box-sizing:border-box">
<div style="display:flex;align-items:center;gap:10px;padding:2px 2px 0">
<div style="width:56px;height:56px;flex:0 0 56px;border-radius:15px;background:linear-gradient(150deg,rgba(124,58,237,.65),rgba(17,12,70,.9));border:1.5px solid #8b5cf6;box-shadow:0 0 18px rgba(139,92,246,.6);display:flex;flex-direction:column;align-items:center;justify-content:center"><span style="font-size:25px;font-weight:900;color:#e9d5ff;line-height:1">T<sub style="font-size:14px;color:#c4b5fd">o</sub></span><span style="font-size:9px;letter-spacing:3px"><span style="color:#f472b6">●</span><span style="color:#22d3ee">●</span><span style="color:#818cf8">●</span></span></div>
<div><div style="font-size:27px;font-weight:900">Tokenizers <span style="color:#6366f1;font-weight:300">|</span> <span style="color:#a78bfa;font-size:22px">المحللات اللفظية</span></div>
<div style="color:#a5b4fc;font-size:14px;margin-top:3px"><span style="color:#a855f7">●</span> Section 4 • How text becomes tokens <span style="border:1px solid rgba(139,92,246,.6);border-radius:6px;padding:1px 6px;color:#c4b5fd;font-size:12px">&lt;/&gt;</span></div></div>
</div>

<div style="background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25)">
<div style="display:flex;align-items:center;gap:10px"><div style="width:38px;height:38px;flex:0 0 38px;display:flex;align-items:center;justify-content:center;border-radius:11px;background:linear-gradient(145deg,rgba(124,58,237,.5),rgba(30,27,120,.6));border:1px solid rgba(167,139,250,.7);color:#c4b5fd;font-size:19px;box-shadow:0 0 14px rgba(139,92,246,.45)">▤</div><div style="font-size:19px;font-weight:800;letter-spacing:.2px">Text Input</div>
<div style="margin-left:auto;display:flex;align-items:center;gap:10px"><span style="color:#a78bfa;font-size:14px;font-weight:600">النص المدخل</span><span style="padding:4px 11px;border-radius:9px;border:1px solid rgba(167,139,250,.7);color:#ddd6fe;font-size:13px;font-weight:700;background:rgba(76,29,149,.45)">EN / AR</span></div></div>
<div style="margin-top:14px;border:1.5px solid rgba(99,102,241,.65);border-radius:14px;padding:16px 18px;background:linear-gradient(170deg,rgba(23,16,80,.75),rgba(6,4,36,.95));box-shadow:inset 0 0 24px rgba(79,70,229,.25);font-size:20px;line-height:1.55">
AI makes learning <span style="color:#38bdf8;font-weight:700">easier.</span> <span style="color:#818cf8">"</span><br>
<span dir="rtl" style="display:block;text-align:left">الذكاء الاصطناعي يجعل<br>التعلم أسهل!</span>
<div style="display:flex;justify-content:flex-end;gap:9px;margin-top:10px">
<span style="display:inline-flex;gap:7px;align-items:center;padding:7px 16px;border-radius:10px;border:1px solid rgba(148,163,255,.55);background:rgba(30,27,90,.7);font-size:14px;color:#e0e7ff">🗑 Clear</span>
<span style="padding:7px 13px;border-radius:10px;border:1px solid rgba(148,163,255,.55);background:rgba(30,27,90,.7);font-size:15px;color:#c7d2fe">⧉</span></div></div>
<div style="color:#8b93c9;font-size:13.5px;margin-top:11px">Mixed Arabic + English • 42 characters</div>
</div>

<div style="background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25)">
<div style="display:flex;align-items:center;gap:10px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:3px;width:30px"><span style="height:13px;border-radius:4px;background:#f472b6;box-shadow:0 0 8px #ec4899"></span><span style="height:13px;border-radius:4px;background:#818cf8;box-shadow:0 0 8px #6366f1"></span><span style="height:13px;border-radius:4px;background:#a855f7;box-shadow:0 0 8px #a855f7"></span><span style="height:13px;border-radius:4px;background:#22d3ee;box-shadow:0 0 8px #06b6d4"></span></div>
<div style="font-size:19px;font-weight:800;letter-spacing:.2px">Tokens <span style="color:#a78bfa;font-size:14px;font-weight:600;margin-left:6px">الرموز</span></div><div style="margin-left:auto;padding:5px 12px;border-radius:999px;border:1px solid rgba(34,211,238,.6);color:#67e8f9;background:rgba(8,47,73,.55);font-size:13px;font-weight:700;box-shadow:0 0 12px rgba(34,211,238,.25)">18 tokens</div></div>
<div style="display:flex;gap:9px;margin-top:15px;flex-wrap:wrap">
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #a855f7;background:linear-gradient(160deg,rgba(88,28,175,.75),rgba(30,16,80,.9));box-shadow:0 0 13px #a855f755,inset 0 0 14px #a855f733'><div style='font-size:19px;font-weight:800;color:#fff'>AI</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #a855f766;padding-top:3px'>ID 464</div></div>
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #38bdf8;background:linear-gradient(160deg,rgba(7,59,110,.8),rgba(10,20,70,.9));box-shadow:0 0 13px #38bdf855,inset 0 0 14px #38bdf833'><div style='font-size:19px;font-weight:800;color:#fff'>makes</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #38bdf866;padding-top:3px'>ID 1212</div></div>
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #2dd4bf;background:linear-gradient(160deg,rgba(6,78,84,.8),rgba(8,30,60,.9));box-shadow:0 0 13px #2dd4bf55,inset 0 0 14px #2dd4bf33'><div style='font-size:19px;font-weight:800;color:#fff'>learning</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #2dd4bf66;padding-top:3px'>ID 3674</div></div>
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #f472b6;background:linear-gradient(160deg,rgba(112,26,80,.75),rgba(40,14,70,.9));box-shadow:0 0 13px #f472b655,inset 0 0 14px #f472b633'><div style='font-size:19px;font-weight:800;color:#fff'>easier</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #f472b666;padding-top:3px'>ID 2451</div></div>
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #8b5cf6;background:linear-gradient(160deg,rgba(76,29,149,.8),rgba(24,14,70,.9));box-shadow:0 0 13px #8b5cf655,inset 0 0 14px #8b5cf633'><div style='font-size:19px;font-weight:800;color:#fff'>.</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #8b5cf666;padding-top:3px'>ID 13</div></div>
</div>
<div style="display:flex;gap:9px;margin-top:10px;flex-wrap:wrap">
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #38bdf8;background:linear-gradient(160deg,rgba(7,59,110,.8),rgba(10,20,70,.9));box-shadow:0 0 13px #38bdf855,inset 0 0 14px #38bdf833'><div style='font-size:19px;font-weight:800;color:#fff'>ال</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #38bdf866;padding-top:3px'>ID 8231</div></div>
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #2dd4bf;background:linear-gradient(160deg,rgba(6,78,84,.8),rgba(8,30,60,.9));box-shadow:0 0 13px #2dd4bf55,inset 0 0 14px #2dd4bf33'><div style='font-size:19px;font-weight:800;color:#fff'>ذكاء</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #2dd4bf66;padding-top:3px'>ID 7710</div></div>
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #f472b6;background:linear-gradient(160deg,rgba(112,26,80,.75),rgba(40,14,70,.9));box-shadow:0 0 13px #f472b655,inset 0 0 14px #f472b633'><div style='font-size:19px;font-weight:800;color:#fff'>الاصطناعي</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #f472b666;padding-top:3px'>ID 9024</div></div>
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #a855f7;background:linear-gradient(160deg,rgba(88,28,175,.75),rgba(30,16,80,.9));box-shadow:0 0 13px #a855f755,inset 0 0 14px #a855f733'><div style='font-size:19px;font-weight:800;color:#fff'>يجعل</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #a855f766;padding-top:3px'>ID 11087</div></div>
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #38bdf8;background:linear-gradient(160deg,rgba(7,59,110,.8),rgba(10,20,70,.9));box-shadow:0 0 13px #38bdf855,inset 0 0 14px #38bdf833'><div style='font-size:19px;font-weight:800;color:#fff'>التعلم</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #38bdf866;padding-top:3px'>ID 6432</div></div>
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #2dd4bf;background:linear-gradient(160deg,rgba(6,78,84,.8),rgba(8,30,60,.9));box-shadow:0 0 13px #2dd4bf55,inset 0 0 14px #2dd4bf33'><div style='font-size:19px;font-weight:800;color:#fff'>أسهل</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #2dd4bf66;padding-top:3px'>ID 9881</div></div>
<div style='flex:1 1 auto;text-align:center;padding:9px 10px 7px;border-radius:12px;border:1.5px solid #f472b6;background:linear-gradient(160deg,rgba(112,26,80,.8),rgba(40,14,70,.9));box-shadow:0 0 13px #f472b655,inset 0 0 14px #f472b633'><div style='font-size:19px;font-weight:800;color:#fff'>!</div><div style='font-size:11px;color:#c7d2fe;margin-top:3px;border-top:1px solid #f472b666;padding-top:3px'>ID 0</div></div>
</div>
<div style="display:flex;gap:20px;flex-wrap:wrap;margin-top:15px;font-size:13px;color:#c7d2fe">
<span><span style="color:#a855f7">●</span> BPE</span><span><span style="color:#3b82f6">●</span> WordPiece</span><span><span style="color:#2dd4bf">●</span> Arabic subword</span><span><span style="color:#f472b6">●</span> Punctuation</span></div>
</div>

<div style="display:flex;gap:11px">
<div style='flex:1;text-align:center;padding:16px 4px 13px;border-radius:16px;background:linear-gradient(170deg,rgba(49,24,120,.6),rgba(10,8,52,.95));border:1px solid rgba(139,92,246,.55);box-shadow:0 0 16px rgba(124,58,237,.25)'><div style='font-size:27px;color:#c084fc;text-shadow:0 0 12px #c084fc'>⧉</div><div style='font-size:31px;font-weight:900;margin-top:5px'>18</div><div style='font-size:13px;color:#e0e7ff'>Tokens</div><div style='font-size:12px;color:#a5b4fc'>الرموز</div></div>
<div style='flex:1;text-align:center;padding:16px 4px 13px;border-radius:16px;background:linear-gradient(170deg,rgba(49,24,120,.6),rgba(10,8,52,.95));border:1px solid rgba(139,92,246,.55);box-shadow:0 0 16px rgba(124,58,237,.25)'><div style='font-size:27px;color:#38bdf8;text-shadow:0 0 12px #38bdf8'>▤</div><div style='font-size:31px;font-weight:900;margin-top:5px'>42</div><div style='font-size:13px;color:#e0e7ff'>Characters</div><div style='font-size:12px;color:#a5b4fc'>الأحرف</div></div>
<div style='flex:1;text-align:center;padding:16px 4px 13px;border-radius:16px;background:linear-gradient(170deg,rgba(49,24,120,.6),rgba(10,8,52,.95));border:1px solid rgba(139,92,246,.55);box-shadow:0 0 16px rgba(124,58,237,.25)'><div style='font-size:27px;color:#60a5fa;text-shadow:0 0 12px #60a5fa'>t:F</div><div style='font-size:31px;font-weight:900;margin-top:5px'>7</div><div style='font-size:13px;color:#e0e7ff'>Words</div><div style='font-size:12px;color:#a5b4fc'>الكلمات</div></div>
<div style='flex:1;text-align:center;padding:16px 4px 13px;border-radius:16px;background:linear-gradient(170deg,rgba(49,24,120,.6),rgba(10,8,52,.95));border:1px solid rgba(139,92,246,.55);box-shadow:0 0 16px rgba(124,58,237,.25)'><div style='font-size:27px;color:#e879f9;text-shadow:0 0 12px #e879f9'>⛁</div><div style='font-size:31px;font-weight:900;margin-top:5px'>68</div><div style='font-size:13px;color:#e0e7ff'>Bytes</div><div style='font-size:12px;color:#a5b4fc'>البايت</div></div>
</div>

<div style="background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25)">
<div style="display:flex;align-items:center;gap:10px"><span style="font-size:22px;color:#a855f7;text-shadow:0 0 10px #a855f7">▥</span><div style="font-size:19px;font-weight:800;letter-spacing:.2px">Tokenizer Comparison</div><div style="margin-left:auto;color:#a78bfa;font-size:14px;font-weight:600">مقارنة المحللات</div></div>
<div style="display:flex;gap:12px;margin-top:15px">
<div style="flex:1;border:1.5px solid #6366f1;border-radius:15px;padding:15px;background:linear-gradient(165deg,rgba(55,48,180,.55),rgba(14,12,70,.95));box-shadow:0 0 18px rgba(99,102,241,.45)">
<span style="display:inline-block;padding:4px 12px;border-radius:8px;background:linear-gradient(90deg,#6d28d9,#4f46e5);font-size:13.5px;font-weight:800">✓ Nexora BPE</span>
<div style="color:#a5b4fc;font-size:13px;margin-top:8px">50K vocab • Selected</div>
<div style="font-size:38px;font-weight:900;margin-top:6px;line-height:1">18</div><div style="color:#c7d2fe;font-size:14px">tokens</div>
<div style="margin-top:11px"><div style='height:9px;border-radius:99px;background:rgba(76,29,149,.55);overflow:hidden'><div style='width:92%;height:100%;border-radius:99px;background:linear-gradient(90deg,#d946ef,#8b5cf6,#38bdf8);box-shadow:0 0 12px rgba(139,92,246,.8)'></div></div></div>
<div style="display:flex;justify-content:space-between;margin-top:9px;font-size:13.5px"><span>Efficiency</span><b>92%</b></div>
<div style="color:#8b93c9;font-size:12.5px;margin-top:3px">Best for AR + EN</div></div>
<div style="flex:1;border:1px solid rgba(100,116,220,.5);border-radius:15px;padding:15px;background:linear-gradient(165deg,rgba(30,27,90,.5),rgba(10,8,48,.95))">
<div style="font-size:17px;font-weight:800;padding-top:3px">tiktoken</div>
<div style="color:#a5b4fc;font-size:13px;margin-top:8px">cl100k_base • GPT</div>
<div style="font-size:38px;font-weight:900;margin-top:6px;line-height:1">21</div><div style="color:#c7d2fe;font-size:14px">tokens</div>
<div style="margin-top:11px"><div style='height:9px;border-radius:99px;background:rgba(76,29,149,.55);overflow:hidden'><div style='width:78%;height:100%;border-radius:99px;background:linear-gradient(90deg,#7c3aed,#3b82f6);box-shadow:0 0 12px rgba(139,92,246,.8)'></div></div></div>
<div style="display:flex;justify-content:space-between;margin-top:9px;font-size:13.5px"><span>Efficiency</span><b>78%</b></div>
<div style="color:#8b93c9;font-size:12.5px;margin-top:3px">English-optimized</div></div>
</div>
<div style="display:flex;gap:9px;align-items:center;margin-top:14px;color:#c7d2fe;font-size:13.5px;border-top:1px solid rgba(99,102,241,.35);padding-top:12px"><span style="color:#a5b4fc">ⓘ</span><span>Fewer tokens = lower cost &amp; faster inference</span><span style="margin-left:auto;color:#a78bfa">رموز أقل = تكلفة أقل واستدلال أسرع</span></div>
</div>

<div style="background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25);padding:14px 16px">
<div style="display:flex;align-items:center;gap:10px"><div style="width:38px;height:38px;flex:0 0 38px;display:flex;align-items:center;justify-content:center;border-radius:11px;background:linear-gradient(145deg,rgba(124,58,237,.5),rgba(30,27,120,.6));border:1px solid rgba(167,139,250,.7);color:#c4b5fd;font-size:19px;box-shadow:0 0 14px rgba(139,92,246,.45);width:34px;height:34px;flex-basis:34px">⌄</div><div style="font-size:19px;font-weight:800;letter-spacing:.2px">Tokenizer</div><div style="margin-left:auto;color:#a78bfa;font-size:14px;font-weight:600">اختيار المحلل</div></div>
<div style="display:flex;align-items:center;gap:13px;margin-top:13px;border:1.5px solid rgba(139,92,246,.7);border-radius:14px;padding:13px 15px;background:linear-gradient(160deg,rgba(60,30,140,.55),rgba(12,9,55,.95));box-shadow:0 0 15px rgba(124,58,237,.35)">
<div style="width:42px;height:42px;flex:0 0 42px;border-radius:11px;border:1.5px solid #8b5cf6;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:900;color:#c4b5fd;background:rgba(76,29,149,.5);box-shadow:0 0 13px rgba(139,92,246,.6)">N</div>
<div><div style="font-size:17.5px;font-weight:800">Nexora BPE (50k)</div><div style="color:#a5b4fc;font-size:13px;margin-top:2px">Arabic + English • Fast • Production</div></div>
<span style="margin-left:auto;padding:6px 15px;border-radius:9px;background:linear-gradient(90deg,#6d28d9,#5b21b6);font-weight:700;font-size:13.5px;box-shadow:0 0 12px rgba(124,58,237,.6)">Default</span><span style="color:#c4b5fd;font-size:17px">⌄</span></div>
</div>
<div style='display:flex;gap:6px;padding:10px 6px 4px;border-top:1px solid rgba(139,92,246,.4);background:linear-gradient(180deg,rgba(30,16,80,.35),rgba(5,2,25,.9));border-radius:18px 18px 0 0'><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>✦</div><div style='font-size:12.5px;font-weight:700'>Assistant</div><div style='font-size:11px;opacity:.85'>المساعد</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>▦</div><div style='font-size:12.5px;font-weight:700'>Models</div><div style='font-size:11px;opacity:.85'>النماذج</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>🎓</div><div style='font-size:12.5px;font-weight:700'>Training</div><div style='font-size:11px;opacity:.85'>التدريب</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>⛁</div><div style='font-size:12.5px;font-weight:700'>RAG</div><div style='font-size:11px;opacity:.85'>الاسترجاع</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#fff;background:linear-gradient(150deg,#6d28d9,#2563eb);border:1px solid #a78bfa;box-shadow:0 0 18px rgba(124,58,237,.75)'><div style='font-size:19px'>•••</div><div style='font-size:12.5px;font-weight:700'>More</div><div style='font-size:11px;opacity:.85'>المزيد</div></div></div>
</div>`,
datasets:`<div style="font-family:'Segoe UI',system-ui,Arial,sans-serif;color:#f1efff;background:radial-gradient(600px 300px at 85% -5%,rgba(124,58,237,.35),transparent 60%),radial-gradient(500px 300px at 0% 40%,rgba(37,99,235,.22),transparent 60%),linear-gradient(180deg,#07031f,#040118 70%);padding:14px;display:flex;flex-direction:column;gap:14px;box-sizing:border-box">
<div style="background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25);position:relative;overflow:hidden">
<div style="position:absolute;right:-30px;top:0;width:300px;height:100%;background:radial-gradient(circle at 70% 60%,rgba(59,130,246,.28),transparent 65%);pointer-events:none"></div>
<div style="display:flex;gap:16px;position:relative">
<div style="width:104px;height:104px;flex:0 0 104px;border-radius:18px;border:2px solid #6366f1;background:linear-gradient(160deg,rgba(49,46,160,.65),rgba(10,10,60,.95));box-shadow:0 0 24px rgba(99,102,241,.65),inset 0 0 22px rgba(56,189,248,.25);display:flex;align-items:center;justify-content:center">
<svg width="62" height="70" viewBox="0 0 62 70"><path d="M10 3h30l13 13v51H10z" fill="rgba(30,27,110,.7)" stroke="#a5b4fc" stroke-width="2.5"/><path d="M40 3v13h13" fill="none" stroke="#67e8f9" stroke-width="2.5"/><g fill="#67e8f9"><rect x="17" y="27" width="12" height="6" rx="2"/><rect x="33" y="27" width="13" height="6" rx="2" fill="#a78bfa"/><rect x="17" y="39" width="12" height="6" rx="2" fill="#a78bfa"/><rect x="33" y="39" width="13" height="6" rx="2"/><rect x="17" y="51" width="12" height="6" rx="2"/><rect x="33" y="51" width="13" height="6" rx="2" fill="#a78bfa"/></g></svg></div>
<div style="flex:1;min-width:0">
<div style="display:flex;align-items:center;gap:12px"><span style="font-size:31px;font-weight:900">students.csv</span>
<span style="padding:4px 12px;border-radius:999px;border:1px solid rgba(52,211,153,.65);background:rgba(6,60,45,.6);color:#6ee7b7;font-size:13px;font-weight:800"><span style="color:#34d399">●</span> Ready</span>
<span style="margin-left:auto;color:#a5b4fc;font-size:19px">⋮</span></div>
<div style="color:#a5b4fc;font-size:14.5px;margin-top:5px">▤ Dataset • <span style="color:#a78bfa">بيانات · مجموعة البيانات</span></div>
<div style="display:flex;gap:11px;margin-top:14px">
<div style='flex:1;border:1px solid rgba(99,102,241,.55);border-radius:13px;padding:11px 13px;background:linear-gradient(165deg,rgba(30,27,100,.55),rgba(9,7,48,.92))'><div style='display:flex;gap:8px;align-items:center;color:#a5b4fc;font-size:13.5px'><span style='color:#22d3ee;font-size:17px;text-shadow:0 0 9px #22d3ee'>⛁</span>Rows</div><div style='font-size:22px;font-weight:900;margin-top:3px'>12,480</div><div style='color:#22d3ee;font-size:12.5px'>صف</div></div>
<div style='flex:1;border:1px solid rgba(99,102,241,.55);border-radius:13px;padding:11px 13px;background:linear-gradient(165deg,rgba(30,27,100,.55),rgba(9,7,48,.92))'><div style='display:flex;gap:8px;align-items:center;color:#a5b4fc;font-size:13.5px'><span style='color:#c084fc;font-size:17px;text-shadow:0 0 9px #c084fc'>▥</span>Columns</div><div style='font-size:22px;font-weight:900;margin-top:3px'>14</div><div style='color:#c084fc;font-size:12.5px'>عمود</div></div>
<div style='flex:1;border:1px solid rgba(99,102,241,.55);border-radius:13px;padding:11px 13px;background:linear-gradient(165deg,rgba(30,27,100,.55),rgba(9,7,48,.92))'><div style='display:flex;gap:8px;align-items:center;color:#a5b4fc;font-size:13.5px'><span style='color:#60a5fa;font-size:17px;text-shadow:0 0 9px #60a5fa'>▭</span>Size</div><div style='font-size:22px;font-weight:900;margin-top:3px'>8.2 MB</div><div style='color:#60a5fa;font-size:12.5px'>الحجم</div></div>
<div style="flex:0 0 74px;display:flex;align-items:center;justify-content:center;color:#7c3aed;font-size:52px;text-shadow:0 0 20px #7c3aed">⛁</div>
</div></div></div>
</div>

<div style="background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25)">
<div style="display:flex;align-items:center;gap:10px"><div style="width:38px;height:38px;flex:0 0 38px;display:flex;align-items:center;justify-content:center;border-radius:11px;background:linear-gradient(145deg,rgba(124,58,237,.5),rgba(30,27,120,.6));border:1px solid rgba(167,139,250,.7);color:#c4b5fd;font-size:19px;box-shadow:0 0 14px rgba(139,92,246,.45)">▦</div><div style="font-size:19px;font-weight:800;letter-spacing:.2px">معاينة البيانات <span style="color:#6366f1;font-weight:300">·</span> <span style="color:#a5b4fc;font-size:17px">Preview</span></div>
<div style="margin-left:auto;display:flex;gap:9px;align-items:center"><span style="padding:6px 14px;border-radius:10px;border:1px solid rgba(99,102,241,.6);color:#c7d2fe;font-size:13.5px;background:rgba(25,22,85,.65)">👁 4 / 12,480 rows</span><span style="color:#a5b4fc;font-size:16px">⛶</span></div></div>
<div style="margin-top:15px;border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:8px;background:rgba(7,5,40,.65);display:flex;flex-direction:column;gap:7px">
<div style="display:grid;grid-template-columns:.55fr 1.7fr .7fr .9fr 1.35fr;padding:9px 14px;border-radius:10px;background:linear-gradient(90deg,rgba(55,48,180,.65),rgba(30,27,110,.55));font-size:15px;font-weight:700">
<span style="color:#22d3ee"># id</span><span style="color:#c7d2fe">👤 name</span><span style="text-align:center;color:#a5b4fc">▦ age</span><span style="text-align:center;color:#c084fc">▥ score</span><span style="text-align:center;color:#38bdf8">⌖ city</span></div>
<div style='display:grid;grid-template-columns:.55fr 1.7fr .7fr .9fr 1.35fr;align-items:center;padding:11px 14px;border-radius:11px;background:linear-gradient(90deg,rgba(35,28,105,.55),rgba(12,10,55,.85));border:1px solid rgba(99,102,241,.32);font-size:15.5px'><span style='color:#60a5fa;font-weight:800;background:rgba(37,58,160,.45);border-radius:8px;text-align:center;padding:7px 0;margin-right:14px'>1</span><span>Sara Ahmed</span><span style='text-align:center'>19</span><span style='text-align:center'><span style='padding:3px 13px;border-radius:8px;border:1px solid rgba(52,211,153,.7);background:rgba(6,60,45,.65);color:#6ee7b7;font-weight:800;box-shadow:0 0 10px rgba(52,211,153,.3)'>92</span></span><span style='text-align:center'><span style='color:#38bdf8'>⌖</span> Riyadh</span></div>
<div style='display:grid;grid-template-columns:.55fr 1.7fr .7fr .9fr 1.35fr;align-items:center;padding:11px 14px;border-radius:11px;background:linear-gradient(90deg,rgba(35,28,105,.55),rgba(12,10,55,.85));border:1px solid rgba(99,102,241,.32);font-size:15.5px'><span style='color:#60a5fa;font-weight:800;background:rgba(37,58,160,.45);border-radius:8px;text-align:center;padding:7px 0;margin-right:14px'>2</span><span>Omar Khalid</span><span style='text-align:center'>21</span><span style='text-align:center'>76</span><span style='text-align:center'>Jeddah</span></div>
<div style='display:grid;grid-template-columns:.55fr 1.7fr .7fr .9fr 1.35fr;align-items:center;padding:11px 14px;border-radius:11px;background:linear-gradient(90deg,rgba(35,28,105,.55),rgba(12,10,55,.85));border:1px solid rgba(99,102,241,.32);font-size:15.5px'><span style='color:#60a5fa;font-weight:800;background:rgba(37,58,160,.45);border-radius:8px;text-align:center;padding:7px 0;margin-right:14px'>3</span><span>Lina Hassan</span><span style='text-align:center'>20</span><span style='text-align:center'><span style='padding:3px 13px;border-radius:8px;border:1px solid rgba(52,211,153,.7);background:rgba(6,60,45,.65);color:#6ee7b7;font-weight:800;box-shadow:0 0 10px rgba(52,211,153,.3)'>88</span></span><span style='text-align:center'><span style='display:inline-block;width:88%;padding:6px 0;text-align:center;border:1.5px dashed rgba(245,158,11,.85);border-radius:9px;background:rgba(90,50,5,.45);color:#fbbf24;font-weight:800;box-shadow:0 0 13px rgba(245,158,11,.35)'>⚠ —</span></span></div>
<div style='display:grid;grid-template-columns:.55fr 1.7fr .7fr .9fr 1.35fr;align-items:center;padding:11px 14px;border-radius:11px;background:linear-gradient(90deg,rgba(35,28,105,.55),rgba(12,10,55,.85));border:1px solid rgba(99,102,241,.32);font-size:15.5px'><span style='color:#60a5fa;font-weight:800;background:rgba(37,58,160,.45);border-radius:8px;text-align:center;padding:7px 0;margin-right:14px'>4</span><span>Yousef Ali</span><span style='text-align:center'>22</span><span style='text-align:center'>85</span><span style='text-align:center'>Dammam</span></div>
</div>
<div style="display:flex;align-items:center;gap:15px;margin-top:14px;color:#a5b4fc;font-size:15px">
<span>‹</span><span style="padding:5px 13px;border-radius:9px;background:linear-gradient(150deg,#6d28d9,#4338ca);color:#fff;font-weight:800;border:1px solid #a78bfa;box-shadow:0 0 13px rgba(124,58,237,.65)">1</span><span>2</span><span>3</span><span>…</span><span>3,120</span><span>›</span>
<span style="margin-left:auto;font-size:13.5px">▦ Showing 4 of 12,480 &nbsp;›</span></div>
</div>

<div style="background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25)">
<div style="display:flex;align-items:center;gap:10px"><div style="width:38px;height:38px;flex:0 0 38px;display:flex;align-items:center;justify-content:center;border-radius:11px;background:linear-gradient(145deg,rgba(124,58,237,.5),rgba(30,27,120,.6));border:1px solid rgba(167,139,250,.7);color:#c4b5fd;font-size:19px;box-shadow:0 0 14px rgba(139,92,246,.45)">⛨</div><div style="font-size:19px;font-weight:800;letter-spacing:.2px">جودة البيانات <span style="color:#6366f1;font-weight:300">·</span> <span style="color:#a5b4fc;font-size:17px">Quality</span></div>
<div style="margin-left:auto;padding:6px 15px;border-radius:999px;border:1px solid rgba(52,211,153,.6);background:rgba(6,60,45,.55);color:#6ee7b7;font-weight:800;font-size:14px">● Good <span style="color:#a7f3d0">جيد</span></div></div>
<div style="display:flex;gap:22px;align-items:center;margin-top:6px">
<div style="flex:1.55;min-width:0">
<div style='margin-top:17px'><div style='display:flex;align-items:center;gap:9px;font-size:15.5px'><span style='color:#22d3ee;font-size:18px;text-shadow:0 0 9px #22d3ee'>✓</span>Completeness <span style='color:#a78bfa;font-size:13.5px'>اكتمال</span><b style='margin-left:auto;color:#22d3ee;font-size:19px'>96%</b></div><div style='margin-top:8px'><div style='height:9px;border-radius:99px;background:rgba(76,29,149,.55);overflow:hidden'><div style='width:96%;height:100%;border-radius:99px;background:linear-gradient(90deg,#22d3ee,#818cf8,#c084fc);box-shadow:0 0 12px rgba(139,92,246,.8)'></div></div></div></div>
<div style='margin-top:17px'><div style='display:flex;align-items:center;gap:9px;font-size:15.5px'><span style='color:#c084fc;font-size:18px;text-shadow:0 0 9px #c084fc'>⧉</span>Duplicates <span style='color:#a78bfa;font-size:13.5px'>تكرار</span><b style='margin-left:auto;color:#c084fc;font-size:19px'>1.2%</b></div><div style='margin-top:8px'><div style='height:9px;border-radius:99px;background:rgba(76,29,149,.55);overflow:hidden'><div style='width:12%;height:100%;border-radius:99px;background:linear-gradient(90deg,#7c3aed,#c084fc);box-shadow:0 0 12px rgba(139,92,246,.8)'></div></div></div></div>
<div style='margin-top:17px'><div style='display:flex;align-items:center;gap:9px;font-size:15.5px'><span style='color:#f59e0b;font-size:18px;text-shadow:0 0 9px #f59e0b'>⚠</span>Missing values <span style='color:#a78bfa;font-size:13.5px'>قيم مفقودة</span><b style='margin-left:auto;color:#f59e0b;font-size:19px'>3.8%</b></div><div style='margin-top:8px'><div style='height:9px;border-radius:99px;background:rgba(76,29,149,.55);overflow:hidden'><div style='width:22%;height:100%;border-radius:99px;background:linear-gradient(90deg,#d97706,#fbbf24);box-shadow:0 0 12px rgba(139,92,246,.8)'></div></div></div></div>
</div>
<div style="flex:1;text-align:center">
<div style="width:172px;height:172px;margin:0 auto;border-radius:50%;background:conic-gradient(from 210deg,#22d3ee 0deg,#6366f1 200deg,#c084fc 330deg,#f59e0b 345deg,rgba(76,29,149,.5) 346deg);box-shadow:0 0 30px rgba(99,102,241,.65);display:flex;align-items:center;justify-content:center">
<div style="width:132px;height:132px;border-radius:50%;background:radial-gradient(circle at 50% 35%,#1b1450,#07042a 75%);display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px solid rgba(139,92,246,.5)">
<div style="font-size:39px;font-weight:900;line-height:1">96%</div><div style="color:#67e8f9;font-size:14px;margin-top:4px">Complete</div><div style="color:#a5b4fc;font-size:13px">مكتمل</div></div></div>
<div style="display:flex;gap:18px;justify-content:center;margin-top:13px;font-size:13px;color:#c7d2fe"><span><span style="color:#38bdf8">●</span> Valid صالح</span><span><span style="color:#f59e0b">●</span> Missing مفقود</span></div>
</div></div>
</div>

<div style="display:flex;gap:11px">
<div style="flex:1;background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25);padding:14px">
<div style="display:flex;align-items:center;gap:8px"><span style="color:#c084fc">▥</span><b style="font-size:16.5px">score</b><span style="margin-left:auto;padding:3px 10px;border-radius:8px;border:1px solid rgba(167,139,250,.6);color:#c4b5fd;font-size:12px"># numeric</span></div>
<svg viewBox="0 0 200 78" style="width:100%;height:78px;margin-top:10px"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a855f7" stop-opacity=".55"/><stop offset="1" stop-color="#a855f7" stop-opacity="0"/></linearGradient></defs><path d="M4 66 L34 52 L58 60 L86 38 L112 46 L140 26 L168 32 L196 10 L196 78 L4 78 Z" fill="url(#sg)"/><polyline points="4,66 34,52 58,60 86,38 112,46 140,26 168,32 196,10" fill="none" stroke="#c084fc" stroke-width="2.5"/><g fill="#e9d5ff"><circle cx="34" cy="52" r="3.2"/><circle cx="86" cy="38" r="3.2"/><circle cx="140" cy="26" r="3.2"/><circle cx="196" cy="10" r="3.6"/></g></svg>
<div style="color:#a5b4fc;font-size:13.5px;border-top:1px solid rgba(99,102,241,.35);padding-top:9px">Avg <b style="color:#fff">82.4</b> <span style="color:#34d399;font-weight:800;margin-left:12px">▲ 4.1%</span></div></div>
<div style="flex:1;background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25);padding:14px">
<div style="display:flex;align-items:center;gap:8px"><span style="color:#22d3ee">◇</span><b style="font-size:16.5px">city</b><span style="margin-left:auto;padding:3px 10px;border-radius:8px;border:1px solid rgba(34,211,238,.55);color:#67e8f9;font-size:12px">▦ category</span></div>
<div style="display:flex;align-items:flex-end;gap:13px;height:78px;margin-top:10px;padding:0 8px;border-bottom:1px solid rgba(99,102,241,.4)">
<span style="flex:1;height:34px;border-radius:5px 5px 0 0;background:linear-gradient(180deg,#38bdf8,#1d4ed8);box-shadow:0 0 13px rgba(56,189,248,.55)"></span>
<span style="flex:1;height:52px;border-radius:5px 5px 0 0;background:linear-gradient(180deg,#38bdf8,#2563eb);box-shadow:0 0 13px rgba(56,189,248,.55)"></span>
<span style="flex:1;height:72px;border-radius:5px 5px 0 0;background:linear-gradient(180deg,#67e8f9,#0284c7);box-shadow:0 0 16px rgba(103,232,249,.7)"></span>
<span style="flex:1;height:42px;border-radius:5px 5px 0 0;background:linear-gradient(180deg,#818cf8,#4338ca);box-shadow:0 0 13px rgba(129,140,248,.55)"></span></div>
<div style="color:#a5b4fc;font-size:13px;border-top:1px solid rgba(99,102,241,.35);padding-top:9px"><span style="color:#818cf8">●</span> 12 unique &nbsp;<span style="color:#6366f1">●</span> unique values</div></div>
<div style="flex:1;background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25);padding:14px">
<div style="display:flex;align-items:center;gap:8px"><span style="color:#38bdf8">▥</span><b style="font-size:16.5px">age</b><span style="margin-left:auto;padding:3px 10px;border-radius:8px;border:1px solid rgba(56,189,248,.55);color:#7dd3fc;font-size:12px"># numeric</span></div>
<svg viewBox="0 0 200 78" style="width:100%;height:78px;margin-top:10px"><defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0ea5e9" stop-opacity=".5"/><stop offset="1" stop-color="#0ea5e9" stop-opacity="0"/></linearGradient></defs><path d="M4 58 C40 58 55 30 92 30 C128 30 140 48 168 42 C182 39 192 30 196 28 L196 78 L4 78 Z" fill="url(#ag)"/><path d="M4 58 C40 58 55 30 92 30 C128 30 140 48 168 42 C182 39 192 30 196 28" fill="none" stroke="#38bdf8" stroke-width="2.5"/></svg>
<div style="color:#a5b4fc;font-size:13.5px;border-top:1px solid rgba(99,102,241,.35);padding-top:9px">Avg <b style="color:#fff">20.6</b> <span style="color:#34d399;font-weight:800;margin-left:12px">▲ 1.2%</span></div></div>
</div>

<div style="display:flex;gap:13px">
<div style="flex:1.15;display:flex;align-items:center;gap:15px;padding:17px 19px;border-radius:17px;background:linear-gradient(120deg,#7c3aed,#5b21b6 60%,#4338ca);border:1.5px solid #a78bfa;box-shadow:0 0 24px rgba(124,58,237,.75)">
<span style="width:48px;height:48px;flex:0 0 48px;border-radius:50%;border:1.5px solid rgba(233,213,255,.8);display:flex;align-items:center;justify-content:center;font-size:22px;background:rgba(76,29,149,.55)">✦</span>
<div><div style="font-size:21px;font-weight:900">Clean Data</div><div style="color:#ddd6fe;font-size:14px">تنظيف</div></div><span style="margin-left:auto;font-size:21px">›</span></div>
<div style="flex:1;display:flex;align-items:center;gap:15px;padding:17px 19px;border-radius:17px;background:linear-gradient(160deg,rgba(14,40,90,.75),rgba(8,8,48,.95));border:1.5px solid rgba(56,189,248,.75);box-shadow:0 0 20px rgba(14,165,233,.4)">
<span style="font-size:31px;color:#38bdf8;text-shadow:0 0 13px #0ea5e9">⇩</span>
<div><div style="font-size:21px;font-weight:900">Export</div><div style="color:#7dd3fc;font-size:14px">تصدير</div></div><span style="margin-left:auto;font-size:21px;color:#7dd3fc">›</span></div>
</div>
<div style='display:flex;gap:6px;padding:10px 6px 4px;border-top:1px solid rgba(139,92,246,.4);background:linear-gradient(180deg,rgba(30,16,80,.35),rgba(5,2,25,.9));border-radius:18px 18px 0 0'><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>✦</div><div style='font-size:12.5px;font-weight:700'>Assistant</div><div style='font-size:11px;opacity:.85'>المساعد</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>▦</div><div style='font-size:12.5px;font-weight:700'>Models</div><div style='font-size:11px;opacity:.85'>النماذج</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>🎓</div><div style='font-size:12.5px;font-weight:700'>Training</div><div style='font-size:11px;opacity:.85'>التدريب</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>⛁</div><div style='font-size:12.5px;font-weight:700'>RAG</div><div style='font-size:11px;opacity:.85'>الاسترجاع</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>•••</div><div style='font-size:12.5px;font-weight:700'>More</div><div style='font-size:11px;opacity:.85'>المزيد</div></div></div>
</div>`,
embed:`<div style="font-family:'Segoe UI',system-ui,Arial,sans-serif;color:#f1efff;background:radial-gradient(600px 300px at 85% -5%,rgba(124,58,237,.35),transparent 60%),radial-gradient(500px 300px at 0% 40%,rgba(37,99,235,.22),transparent 60%),linear-gradient(180deg,#07031f,#040118 70%);padding:14px;display:flex;flex-direction:column;gap:14px;box-sizing:border-box">
<div style="background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25)">
<div style="display:flex;align-items:center;gap:10px"><div style="width:38px;height:38px;flex:0 0 38px;display:flex;align-items:center;justify-content:center;border-radius:11px;background:linear-gradient(145deg,rgba(124,58,237,.5),rgba(30,27,120,.6));border:1px solid rgba(167,139,250,.7);color:#c4b5fd;font-size:19px;box-shadow:0 0 14px rgba(139,92,246,.45);width:52px;height:52px;flex-basis:52px;font-size:23px;border-radius:14px">⧉</div>
<div><div style="font-size:23px;font-weight:900">تحويل النص إلى متجه</div><div style="font-size:19px;color:#e0e7ff;margin-top:2px">Text to Vector</div></div>
<div style="margin-left:auto;display:flex;gap:8px"><span style="padding:5px 12px;border-radius:9px;border:1px solid rgba(139,92,246,.6);color:#c4b5fd">•••</span><span style="padding:5px 12px;border-radius:9px;border:1px solid rgba(56,189,248,.6);color:#7dd3fc">&lt;/&gt;</span></div></div>
<div style="display:flex;align-items:center;gap:14px;margin-top:16px;border:1.5px solid rgba(99,102,241,.65);border-radius:13px;padding:15px 17px;background:linear-gradient(160deg,rgba(28,22,95,.7),rgba(7,5,42,.95));box-shadow:inset 0 0 20px rgba(79,70,229,.25)">
<span style="color:#38bdf8;font-size:18px;border-right:1px solid rgba(99,102,241,.5);padding-right:14px">⧉</span>
<span style="margin-left:auto;font-size:18.5px;text-align:right"><span style="color:#818cf8;font-size:21px">❝</span> <span style="color:#a5b4fc">🎙</span> الذكاء الاصطناعي يفهم اللغة ويتعلم من البيانات</span></div>
<div style="display:flex;align-items:center;justify-content:center;gap:16px;margin:9px 0 4px;color:#818cf8">
<span style="flex:1;border-top:1px solid rgba(99,102,241,.45)"></span><span>‹</span>
<span style="width:42px;height:42px;border-radius:50%;border:1.5px solid #8b5cf6;background:radial-gradient(circle,rgba(124,58,237,.75),rgba(30,16,90,.95));display:flex;align-items:center;justify-content:center;color:#fff;font-size:20px;box-shadow:0 0 18px rgba(139,92,246,.8)">↓</span>
<span>›</span><span style="flex:1;border-top:1px solid rgba(99,102,241,.45)"></span></div>
<div style="display:flex;gap:9px;margin-top:8px">
<span style='flex:1;text-align:center;padding:11px 4px;border-radius:11px;border:1.5px solid #7dd3fc;background:linear-gradient(160deg,rgba(25,20,90,.8),rgba(8,6,44,.95));color:#7dd3fc;font-size:19px;font-weight:800;box-shadow:0 0 13px #7dd3fc44,inset 0 0 13px #7dd3fc22'>[ 0.42 <span style='color:#8b93c9;font-weight:400'>,</span></span><span style='flex:1;text-align:center;padding:11px 4px;border-radius:11px;border:1.5px solid #f472b6;background:linear-gradient(160deg,rgba(25,20,90,.8),rgba(8,6,44,.95));color:#f472b6;font-size:19px;font-weight:800;box-shadow:0 0 13px #f472b644,inset 0 0 13px #f472b622'>-0.18 <span style='color:#8b93c9;font-weight:400'>,</span></span><span style='flex:1;text-align:center;padding:11px 4px;border-radius:11px;border:1.5px solid #22d3ee;background:linear-gradient(160deg,rgba(25,20,90,.8),rgba(8,6,44,.95));color:#22d3ee;font-size:19px;font-weight:800;box-shadow:0 0 13px #22d3ee44,inset 0 0 13px #22d3ee22'>0.91 <span style='color:#8b93c9;font-weight:400'>,</span></span><span style='flex:1;text-align:center;padding:11px 4px;border-radius:11px;border:1.5px solid #c084fc;background:linear-gradient(160deg,rgba(25,20,90,.8),rgba(8,6,44,.95));color:#c084fc;font-size:19px;font-weight:800;box-shadow:0 0 13px #c084fc44,inset 0 0 13px #c084fc22'>0.07 <span style='color:#8b93c9;font-weight:400'>,</span></span><span style='flex:1;text-align:center;padding:11px 4px;border-radius:11px;border:1.5px solid #2dd4bf;background:linear-gradient(160deg,rgba(25,20,90,.8),rgba(8,6,44,.95));color:#2dd4bf;font-size:19px;font-weight:800;box-shadow:0 0 13px #2dd4bf44,inset 0 0 13px #2dd4bf22'>-0.56 <span style='color:#8b93c9;font-weight:400'>,</span></span><span style='flex:1;text-align:center;padding:11px 4px;border-radius:11px;border:1.5px solid #f472b6;background:linear-gradient(160deg,rgba(25,20,90,.8),rgba(8,6,44,.95));color:#f472b6;font-size:19px;font-weight:800;box-shadow:0 0 13px #f472b644,inset 0 0 13px #f472b622'>0.33 <span style='color:#8b93c9;font-weight:400'>,</span></span>
<span style="flex:1;text-align:center;padding:11px 4px;border-radius:11px;border:1.5px solid rgba(148,163,255,.55);background:rgba(20,18,70,.9);color:#c7d2fe;font-size:19px;font-weight:800">… ]</span></div>
<div style="display:flex;gap:11px;align-items:center;margin-top:14px">
<span style="display:inline-flex;gap:10px;align-items:center;padding:9px 16px;border-radius:11px;border:1px solid rgba(167,139,250,.6);background:rgba(40,24,110,.55)"><span style="color:#c084fc;font-size:19px">⬡</span><span><span style="display:block;color:#a5b4fc;font-size:12px">Model:</span><b style="font-size:16px">embed-v2</b></span></span>
<span style="display:inline-flex;gap:10px;align-items:center;padding:9px 16px;border-radius:11px;border:1px solid rgba(56,189,248,.55);background:rgba(12,35,85,.55)"><span style="color:#38bdf8;font-size:18px">▦</span><span><span style="display:block;color:#a5b4fc;font-size:12px">Dims:</span><b style="font-size:16px">384</b></span></span>
<span style="margin-left:auto;color:#a5b4fc;font-size:15px">→ Float32 Vector</span></div>
</div>

<div style="background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25)">
<div style="display:flex;align-items:center;gap:10px"><div style="width:38px;height:38px;flex:0 0 38px;display:flex;align-items:center;justify-content:center;border-radius:11px;background:linear-gradient(145deg,rgba(124,58,237,.5),rgba(30,27,120,.6));border:1px solid rgba(167,139,250,.7);color:#c4b5fd;font-size:19px;box-shadow:0 0 14px rgba(139,92,246,.45);width:48px;height:48px;flex-basis:48px;color:#67e8f9;border-color:rgba(34,211,238,.7)">⚖</div>
<div><div style="font-size:22px;font-weight:900">التشابه</div><div style="color:#e0e7ff;font-size:16.5px">Cosine Similarity</div></div>
<span style="margin-left:auto;padding:8px 15px;border-radius:10px;border:1px solid rgba(167,139,250,.65);background:rgba(40,24,110,.5);color:#ddd6fe;font-size:14.5px;font-family:monospace">cos(a,b) = a·b / ||a|| ||b||</span></div>
<div style="display:flex;gap:20px;align-items:center;margin-top:17px">
<div style="flex:1.5;min-width:0;position:relative;padding-left:22px">
<span style="position:absolute;left:5px;top:22px;bottom:58px;border-left:2px dotted rgba(129,140,248,.65)"></span>
<div style="position:relative;display:flex;align-items:center;gap:12px;border:1.5px solid rgba(139,92,246,.75);border-radius:12px;padding:13px 15px;background:linear-gradient(90deg,rgba(50,28,130,.6),rgba(12,9,55,.95));box-shadow:0 0 14px rgba(124,58,237,.35)">
<span style="position:absolute;left:-23px;width:11px;height:11px;border-radius:50%;background:#a855f7;box-shadow:0 0 11px #a855f7"></span>
<span style="margin-left:auto;font-size:17px">الذكاء الاصطناعي يفهم اللغة</span><span style="padding:4px 12px;border-radius:8px;background:rgba(109,40,217,.65);border:1px solid #a78bfa;font-weight:900">A</span></div>
<div style="position:relative;display:flex;align-items:center;gap:12px;border:1.5px solid rgba(56,189,248,.65);border-radius:12px;padding:13px 15px;margin-top:13px;background:linear-gradient(90deg,rgba(16,45,105,.6),rgba(10,10,52,.95));box-shadow:0 0 14px rgba(14,165,233,.3)">
<span style="position:absolute;left:-23px;width:11px;height:11px;border-radius:50%;background:#38bdf8;box-shadow:0 0 11px #38bdf8"></span>
<span style="margin-left:auto;font-size:17px">الآلة تتعلم فهم اللغة</span><span style="padding:4px 12px;border-radius:8px;background:rgba(8,80,120,.65);border:1px solid #38bdf8;font-weight:900;color:#bae6fd">B</span></div>
<div style="text-align:center;margin:11px 0 2px"><span style="padding:3px 13px;border-radius:999px;border:1px solid rgba(139,92,246,.65);color:#c4b5fd;font-size:12.5px;background:rgba(40,24,110,.55)">vs</span></div>
<div style="border:1px solid rgba(99,102,241,.45);border-radius:13px;padding:14px 16px;background:rgba(9,7,46,.75)">
<div style="display:flex;align-items:center;gap:11px;font-size:14px"><span style="color:#c7d2fe;white-space:nowrap">A ↔ paraphrase</span><span style="color:#a78bfa;font-size:12.5px;white-space:nowrap">إعادة صياغة</span><span style="flex:1"><div style='height:9px;border-radius:99px;background:rgba(76,29,149,.55);overflow:hidden'><div style='width:87%;height:100%;border-radius:99px;background:linear-gradient(90deg,#7c3aed,#38bdf8,#67e8f9);box-shadow:0 0 12px rgba(139,92,246,.8)'></div></div></span><b style="color:#67e8f9;font-size:17px">0.87</b></div>
<div style="display:flex;align-items:center;gap:11px;font-size:14px;margin-top:15px"><span style="color:#c7d2fe;white-space:nowrap">A ↔ unrelated</span><span style="color:#a78bfa;font-size:12.5px;white-space:nowrap">غير مرتبط</span><span style="flex:1"><div style='height:9px;border-radius:99px;background:rgba(76,29,149,.55);overflow:hidden'><div style='width:64%;height:100%;border-radius:99px;background:linear-gradient(90deg,#a21caf,#ec4899,#f9a8d4);box-shadow:0 0 12px rgba(139,92,246,.8)'></div></div></span><b style="color:#f472b6;font-size:17px">0.64</b></div>
</div></div>
<div style="flex:1;text-align:center">
<div style="width:198px;height:198px;margin:0 auto;border-radius:50%;background:conic-gradient(from 215deg,#22d3ee 0deg,#6366f1 190deg,#c084fc 300deg,rgba(76,29,149,.45) 301deg);box-shadow:0 0 34px rgba(99,102,241,.7);display:flex;align-items:center;justify-content:center">
<div style="width:156px;height:156px;border-radius:50%;background:radial-gradient(circle at 50% 32%,#1d1658,#07042c 78%);border:1px solid rgba(139,92,246,.55);display:flex;flex-direction:column;align-items:center;justify-content:center">
<div style="font-size:50px;font-weight:900;line-height:1">0.92</div><div style="color:#67e8f9;font-size:16px;margin-top:5px">cosine</div><div style="color:#a5b4fc;font-size:13.5px;margin-top:3px">↗ تشابه عالٍ</div></div></div>
</div></div>
</div>

<div style="background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25)">
<div style="display:flex;align-items:center;gap:10px"><div style="width:38px;height:38px;flex:0 0 38px;display:flex;align-items:center;justify-content:center;border-radius:11px;background:linear-gradient(145deg,rgba(124,58,237,.5),rgba(30,27,120,.6));border:1px solid rgba(167,139,250,.7);color:#c4b5fd;font-size:19px;box-shadow:0 0 14px rgba(139,92,246,.45);width:48px;height:48px;flex-basis:48px;color:#f9a8d4;border-color:rgba(244,114,182,.65)">⠿</div>
<div><div style="font-size:22px;font-weight:900">خريطة النقاط</div><div style="color:#e0e7ff;font-size:16.5px">Clusters</div></div>
<div style="margin-left:auto;display:flex;gap:17px;font-size:13.5px;color:#c7d2fe"><span><span style="color:#a855f7">●</span> تقنية Tech</span><span><span style="color:#22d3ee">●</span> Learning</span><span><span style="color:#f472b6">●</span> Medical</span></div></div>
<div style="position:relative;height:330px;margin-top:15px;border:1px solid rgba(99,102,241,.5);border-radius:14px;overflow:hidden;background:linear-gradient(rgba(99,102,241,.13) 1px,transparent 1px),linear-gradient(90deg,rgba(99,102,241,.13) 1px,transparent 1px),radial-gradient(500px 260px at 30% 40%,rgba(124,58,237,.22),transparent 65%),rgba(6,4,36,.85);background-size:44px 44px,44px 44px,100% 100%,100% 100%">
<span style="position:absolute;left:9px;top:8px;color:#818cf8">↑</span>
<span style="position:absolute;left:4px;top:46%;transform:rotate(-90deg);color:#8b93c9;font-size:12px;white-space:nowrap">↑ Dimension 2</span>
<span style="position:absolute;left:34px;bottom:9px;color:#8b93c9;font-size:12.5px">← Dimension 1 →</span>
<div style="position:absolute;left:7%;top:9%;width:37%;height:62%;border-radius:50%;transform:rotate(-32deg);border:1.5px dashed rgba(167,139,250,.75);background:radial-gradient(ellipse at center,rgba(124,58,237,.5),rgba(76,29,149,.18) 70%,transparent);box-shadow:0 0 34px rgba(124,58,237,.55),inset 0 0 34px rgba(139,92,246,.5)"><div style="position:absolute;inset:9% 12%;border-radius:50%;background-image:radial-gradient(circle,#c4b5fd 2.2px,transparent 3.2px),radial-gradient(circle,#c4b5fd 1.6px,transparent 2.6px);background-size:21px 21px,28px 28px;background-position:0 0,9px 13px;opacity:0.95"></div></div>
<div style="position:absolute;right:5%;top:8%;width:29%;height:44%;border-radius:50%;transform:rotate(-18deg);border:1.5px dashed rgba(244,114,182,.8);background:radial-gradient(ellipse at center,rgba(219,39,119,.48),rgba(131,24,93,.16) 70%,transparent);box-shadow:0 0 30px rgba(236,72,153,.5),inset 0 0 30px rgba(244,114,182,.45)"><div style="position:absolute;inset:10% 13%;border-radius:50%;background-image:radial-gradient(circle,#f9a8d4 2.2px,transparent 3.2px),radial-gradient(circle,#f9a8d4 1.6px,transparent 2.6px);background-size:19px 19px,26px 26px;background-position:0 0,9px 13px;opacity:0.95"></div></div>
<div style="position:absolute;left:43%;bottom:7%;width:33%;height:52%;border-radius:50%;border:1.5px dashed rgba(34,211,238,.8);background:radial-gradient(ellipse at center,rgba(8,145,178,.5),rgba(8,74,110,.16) 70%,transparent);box-shadow:0 0 30px rgba(6,182,212,.5),inset 0 0 30px rgba(34,211,238,.45)"><div style="position:absolute;inset:10% 12%;border-radius:50%;background-image:radial-gradient(circle,#67e8f9 2.2px,transparent 3.2px),radial-gradient(circle,#67e8f9 1.6px,transparent 2.6px);background-size:20px 20px,27px 27px;background-position:0 0,9px 13px;opacity:0.95"></div></div>
<span style="position:absolute;left:15%;bottom:15%;padding:5px 15px;border-radius:9px;border:1px solid rgba(167,139,250,.75);background:rgba(30,16,85,.88);font-size:13.5px;box-shadow:0 0 13px rgba(124,58,237,.55)">تقنية · Tech</span>
<span style="position:absolute;right:10%;top:47%;padding:5px 15px;border-radius:9px;border:1px solid rgba(244,114,182,.8);background:rgba(70,14,55,.88);font-size:13.5px;box-shadow:0 0 13px rgba(236,72,153,.5)">طب · Medical</span>
<span style="position:absolute;left:52%;bottom:3.5%;padding:5px 15px;border-radius:9px;border:1px solid rgba(34,211,238,.8);background:rgba(7,45,70,.9);font-size:13.5px;box-shadow:0 0 13px rgba(6,182,212,.5)">تعلم · Learning</span>
</div>
</div>

<div style="background:linear-gradient(160deg,rgba(52,24,125,.55),rgba(9,7,48,.94) 60%);border:1px solid rgba(139,92,246,.55);border-radius:18px;padding:16px;box-shadow:0 0 22px rgba(124,58,237,.22),inset 0 1px 0 rgba(196,181,253,.25)">
<div style="display:flex;align-items:center;gap:10px"><div style="width:38px;height:38px;flex:0 0 38px;display:flex;align-items:center;justify-content:center;border-radius:11px;background:linear-gradient(145deg,rgba(124,58,237,.5),rgba(30,27,120,.6));border:1px solid rgba(167,139,250,.7);color:#c4b5fd;font-size:19px;box-shadow:0 0 14px rgba(139,92,246,.45);width:48px;height:48px;flex-basis:48px;color:#7dd3fc">☰</div>
<div><div style="font-size:22px;font-weight:900">أقرب الجيران</div><div style="color:#e0e7ff;font-size:16.5px">Nearest Neighbours</div></div>
<span style="margin-left:auto;padding:7px 16px;border-radius:10px;border:1px solid rgba(167,139,250,.65);background:rgba(40,24,110,.5);color:#ddd6fe;font-size:14px;font-weight:700">Top-K = 3</span></div>
<div style="display:flex;flex-direction:column;gap:11px;margin-top:15px">
<div style='display:flex;align-items:center;gap:14px;padding:13px 15px;border-radius:14px;border:1px solid rgba(99,102,241,.45);background:linear-gradient(90deg,rgba(35,28,105,.5),rgba(10,8,50,.9))'><span style='width:42px;height:42px;flex:0 0 42px;border-radius:50%;border:1.5px solid #a78bfa;color:#a78bfa;display:flex;align-items:center;justify-content:center;font-size:18px;background:rgba(30,20,90,.65);box-shadow:0 0 13px #a78bfa66'>▤</span><div><div style='font-size:16.5px;font-weight:700'>الذكاء الاصطناعي يتعلم اللغة</div><div style='color:#a5b4fc;font-size:13px;margin-top:2px'>AI learns language</div></div><span style='margin-left:auto;padding:7px 20px;border-radius:11px;border:1.5px solid #a78bfa;color:#a78bfa;font-size:19px;font-weight:900;background:rgba(12,10,55,.9);box-shadow:0 0 14px #a78bfa55'>0.95</span></div>
<div style='display:flex;align-items:center;gap:14px;padding:13px 15px;border-radius:14px;border:1px solid rgba(99,102,241,.45);background:linear-gradient(90deg,rgba(35,28,105,.5),rgba(10,8,50,.9))'><span style='width:42px;height:42px;flex:0 0 42px;border-radius:50%;border:1.5px solid #38bdf8;color:#38bdf8;display:flex;align-items:center;justify-content:center;font-size:18px;background:rgba(30,20,90,.65);box-shadow:0 0 13px #38bdf866'>✎</span><div><div style='font-size:16.5px;font-weight:700'>تعلم الآلة من اللغة</div><div style='color:#a5b4fc;font-size:13px;margin-top:2px'>Machine learns from language</div></div><span style='margin-left:auto;padding:7px 20px;border-radius:11px;border:1.5px solid #38bdf8;color:#38bdf8;font-size:19px;font-weight:900;background:rgba(12,10,55,.9);box-shadow:0 0 14px #38bdf855'>0.91</span></div>
<div style='display:flex;align-items:center;gap:14px;padding:13px 15px;border-radius:14px;border:1px solid rgba(99,102,241,.45);background:linear-gradient(90deg,rgba(35,28,105,.5),rgba(10,8,50,.9))'><span style='width:42px;height:42px;flex:0 0 42px;border-radius:50%;border:1.5px solid #f472b6;color:#f472b6;display:flex;align-items:center;justify-content:center;font-size:18px;background:rgba(30,20,90,.65);box-shadow:0 0 13px #f472b666'>✦</span><div><div style='font-size:16.5px;font-weight:700'>نماذج اللغة الذكية</div><div style='color:#a5b4fc;font-size:13px;margin-top:2px'>Smart language models</div></div><span style='margin-left:auto;padding:7px 20px;border-radius:11px;border:1.5px solid #f472b6;color:#f472b6;font-size:19px;font-weight:900;background:rgba(12,10,55,.9);box-shadow:0 0 14px #f472b655'>0.88</span></div>
</div>
</div>
<div style='display:flex;gap:6px;padding:10px 6px 4px;border-top:1px solid rgba(139,92,246,.4);background:linear-gradient(180deg,rgba(30,16,80,.35),rgba(5,2,25,.9));border-radius:18px 18px 0 0'><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#fff;background:linear-gradient(150deg,#6d28d9,#2563eb);border:1px solid #a78bfa;box-shadow:0 0 18px rgba(124,58,237,.75)'><div style='font-size:19px'>✦</div><div style='font-size:12.5px;font-weight:700'>Assistant</div><div style='font-size:11px;opacity:.85'>المساعد</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>▦</div><div style='font-size:12.5px;font-weight:700'>Models</div><div style='font-size:11px;opacity:.85'>النماذج</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>🎓</div><div style='font-size:12.5px;font-weight:700'>Training</div><div style='font-size:11px;opacity:.85'>التدريب</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>⛁</div><div style='font-size:12.5px;font-weight:700'>RAG</div><div style='font-size:11px;opacity:.85'>الاسترجاع</div></div><div style='flex:1;text-align:center;padding:9px 2px;border-radius:14px;color:#a5b4fc'><div style='font-size:19px'>•••</div><div style='font-size:12.5px;font-weight:700'>More</div><div style='font-size:11px;opacity:.85'>المزيد</div></div></div>
</div>`,
rag:`<div style="font-family:Inter,system-ui,'Segoe UI',Tahoma,Arial,sans-serif;color:#f2f0ff;background:radial-gradient(900px 500px at 85% -5%,rgba(124,58,237,.38),transparent 60%),radial-gradient(700px 420px at 0% 35%,rgba(14,116,233,.22),transparent 60%),linear-gradient(180deg,#07031d,#0a0528 55%,#050214);min-height:100%;padding:16px;box-sizing:border-box">
<div style="max-width:980px;margin:0 auto;display:flex;flex-direction:column;gap:16px">

<section style="background:linear-gradient(145deg,rgba(30,18,80,.88),rgba(10,7,38,.94));border:1px solid rgba(139,92,246,.65);border-radius:20px;padding:18px;box-shadow:0 0 28px rgba(124,58,237,.28),inset 0 1px 0 rgba(255,255,255,.08)">
<div style="display:flex;align-items:center;gap:14px;margin-bottom:16px">
<div style="width:58px;height:58px;flex:0 0 58px;display:grid;place-items:center;font-size:30px;color:#c4b5fd;background:linear-gradient(145deg,#2e1065,#11113d);border:1px solid #7c3aed;border-radius:14px;box-shadow:0 0 18px rgba(124,58,237,.55)">▤</div>
<div style="flex:1;min-width:0"><div style="font-size:28px;font-weight:800;letter-spacing:.2px">Knowledge Sources <span style="font-size:15px;font-weight:600;color:#c4b5fd">مصادر المعرفة</span></div><div style="color:#93c5fd;font-size:14px;margin-top:2px">● Sources · 3 connected</div></div>
<span style="border:1px solid rgba(56,189,248,.7);color:#bae6fd;background:rgba(14,116,233,.14);border-radius:10px;padding:7px 12px;font-size:14px;white-space:nowrap">3 مصادر</span>
</div>
<div style="display:flex;flex-direction:column;gap:12px">
<div style="display:flex;align-items:center;gap:16px;background:rgba(16,12,52,.82);border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:14px 16px">
<div style="width:46px;height:54px;flex:0 0 46px;display:grid;place-items:center;background:linear-gradient(160deg,#f43f5e,#be123c);border-radius:7px 7px 10px 10px;font-weight:900;font-size:14px;box-shadow:0 0 16px rgba(244,63,94,.4)">PDF</div>
<div style="flex:1;min-width:0"><div style="font-size:21px;font-weight:700">notes.pdf</div><div style="color:#a5b4fc;font-size:14px;margin-top:3px">248 pages · 6.2 MB · PDF Document</div></div>
<span style="color:#4ade80;border:1px solid rgba(74,222,128,.65);background:rgba(22,163,74,.13);border-radius:10px;padding:9px 14px;font-size:15px;white-space:nowrap">● Indexed · <span style="font-size:12px">مفهرس</span></span></div>
<div style="display:flex;align-items:center;gap:16px;background:rgba(16,12,52,.82);border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:14px 16px">
<div style="width:46px;height:54px;flex:0 0 46px;display:grid;place-items:center;background:linear-gradient(160deg,#2563eb,#1e40af);border-radius:7px 7px 10px 10px;font-weight:900;font-size:14px;box-shadow:0 0 16px rgba(37,99,235,.45)">DOC</div>
<div style="flex:1;min-width:0"><div style="font-size:21px;font-weight:700">lessons.docx</div><div style="color:#a5b4fc;font-size:14px;margin-top:3px">86 pages · 1.8 MB · Word Document</div></div>
<span style="color:#4ade80;border:1px solid rgba(74,222,128,.65);background:rgba(22,163,74,.13);border-radius:10px;padding:9px 14px;font-size:15px;white-space:nowrap">● Indexed · <span style="font-size:12px">مفهرس</span></span></div>
<div style="display:flex;align-items:center;gap:16px;background:rgba(16,12,52,.82);border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:14px 16px">
<div style="width:52px;height:52px;flex:0 0 52px;display:grid;place-items:center;font-size:30px;color:#38bdf8;background:rgba(14,116,233,.14);border:1px solid rgba(56,189,248,.75);border-radius:12px;box-shadow:0 0 16px rgba(56,189,248,.35)">◎</div>
<div style="flex:1;min-width:0"><div style="font-size:21px;font-weight:700">docs.site</div><div style="color:#a5b4fc;font-size:14px;margin-top:3px">https://docs.site · 142 pages · Web</div></div>
<span style="color:#4ade80;border:1px solid rgba(74,222,128,.65);background:rgba(22,163,74,.13);border-radius:10px;padding:9px 14px;font-size:15px;white-space:nowrap">● Indexed · <span style="font-size:12px">مفهرس</span></span></div>
</div></section>

<section style="background:linear-gradient(145deg,rgba(30,18,80,.88),rgba(10,7,38,.94));border:1px solid rgba(139,92,246,.65);border-radius:20px;padding:18px;box-shadow:0 0 28px rgba(124,58,237,.25)">
<div style="display:flex;align-items:center;gap:14px">
<div style="font-size:42px;color:#818cf8;text-shadow:0 0 18px rgba(129,140,248,.8);line-height:1">⬡</div>
<div style="flex:1"><div style="font-size:27px;font-weight:800">Indexing <span style="font-size:15px;color:#c4b5fd;font-weight:600">الفهرسة</span></div><div style="color:#a5b4fc;font-size:14px">Embedding &amp; vector store</div></div>
<div style="text-align:right"><div style="font-size:38px;font-weight:900;color:#22d3ee;text-shadow:0 0 18px rgba(34,211,238,.65);line-height:1">82% ✦</div><div style="color:#c4b5fd;font-size:12px;margin-top:5px">مكتمل تقريباً <span style="color:#4ade80;border:1px solid #4ade80;border-radius:50%;padding:1px 5px">✓</span></div></div></div>
<div style="height:20px;margin:20px 0 6px;background:rgba(30,27,75,.9);border:1px solid rgba(99,102,241,.5);border-radius:99px;overflow:hidden;box-shadow:inset 0 0 12px rgba(0,0,0,.6)"><div style="width:82%;height:100%;border-radius:99px;background:linear-gradient(90deg,#0284c7,#2563eb,#7c3aed,#c084fc,#fff);box-shadow:0 0 22px rgba(168,85,247,.9)"></div></div>
<div style="text-align:right;color:#a5b4fc;font-size:13px;margin-bottom:14px">82%</div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:13px">
<div style="display:flex;gap:14px;align-items:center;background:rgba(17,13,55,.85);border:1px solid rgba(99,102,241,.5);border-radius:14px;padding:15px"><span style="font-size:34px;color:#818cf8">▦</span><span><span style="display:block;color:#c7d2fe;font-size:15px">Chunks</span><b style="font-size:28px">1,240</b></span></div>
<div style="display:flex;gap:14px;align-items:center;background:rgba(17,13,55,.85);border:1px solid rgba(99,102,241,.5);border-radius:14px;padding:15px"><span style="font-size:34px;color:#a855f7">✂</span><span><span style="display:block;color:#c7d2fe;font-size:15px">Chunk size</span><b style="font-size:28px">512</b></span></div>
<div style="display:flex;gap:14px;align-items:center;background:rgba(17,13,55,.85);border:1px solid rgba(99,102,241,.5);border-radius:14px;padding:15px"><span style="font-size:34px;color:#818cf8">▤</span><span><span style="display:block;color:#c7d2fe;font-size:15px">Overlap</span><b style="font-size:28px">64</b></span></div>
</div>
<div style="text-align:right;color:#a5b4fc;font-size:13px;margin-top:13px">◷ آخر تحديث: قبل 12 دقيقة</div>
</section>

<section style="background:linear-gradient(145deg,rgba(30,18,80,.9),rgba(10,7,38,.95));border:1px solid rgba(139,92,246,.7);border-radius:20px;padding:16px;box-shadow:0 0 28px rgba(124,58,237,.3)">
<div style="display:flex;gap:14px;flex-wrap:wrap">
<div style="flex:1 1 340px;display:flex;align-items:center;gap:13px;background:#0b0730;border:1.5px solid #38bdf8;border-radius:15px;padding:15px 17px;box-shadow:0 0 18px rgba(56,189,248,.35),inset 0 0 18px rgba(37,99,235,.18)"><span style="font-size:28px;color:#22d3ee">⌕</span><span dir="rtl" style="flex:1;font-size:19px;text-align:right">ما هي آلية عمل البحث الدلالي في RAG؟</span><span style="color:#c4b5fd;border:1px solid rgba(196,181,253,.5);border-radius:50%;width:27px;height:27px;display:grid;place-items:center">×</span></div>
<button style="flex:0 1 190px;min-width:150px;border:1px solid #a78bfa;border-radius:15px;background:linear-gradient(145deg,#7c3aed,#4f46e5);color:#fff;font:inherit;padding:12px 18px;box-shadow:0 0 24px rgba(124,58,237,.65);cursor:pointer"><span style="font-size:24px">⌕</span> <b style="font-size:22px">Search</b><span style="display:block;font-size:12px;color:#ddd6fe">بحث</span></button>
</div>
<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:14px">
<span style="border:1px solid rgba(56,189,248,.6);background:rgba(14,116,233,.13);color:#bae6fd;border-radius:10px;padding:8px 13px">⚙ Top-K = 3</span>
<span style="border:1px solid rgba(139,92,246,.65);background:rgba(124,58,237,.14);border-radius:10px;padding:8px 13px">◎ Hybrid</span>
<span style="border:1px solid rgba(139,92,246,.65);background:rgba(124,58,237,.14);border-radius:10px;padding:8px 13px">Semantic + Keyword</span>
<span style="margin-inline-start:auto;color:#c4b5fd;font-size:12px">✦ مدعوم بنموذج التضمين</span>
</div></section>

<section style="background:linear-gradient(145deg,rgba(30,18,80,.88),rgba(10,7,38,.94));border:1px solid rgba(139,92,246,.65);border-radius:20px;padding:18px;box-shadow:0 0 28px rgba(124,58,237,.25)">
<div style="display:flex;align-items:center;gap:13px;margin-bottom:15px">
<div style="width:52px;height:52px;display:grid;place-items:center;font-size:27px;color:#c4b5fd;background:linear-gradient(145deg,#2e1065,#11113d);border:1px solid #7c3aed;border-radius:13px">▤</div>
<div style="flex:1;font-size:26px;font-weight:800">Retrieved Chunks <span style="font-size:14px;color:#c4b5fd;font-weight:600">المقاطع المسترجعة</span></div>
<span style="border:1px solid rgba(139,92,246,.7);border-radius:11px;padding:8px 12px;color:#ddd6fe">3 نتائج <span style="color:#818cf8">▥</span></span></div>

<div style="display:flex;flex-direction:column;gap:12px">
<article style="display:flex;gap:15px;align-items:center;background:rgba(16,12,52,.85);border:1px solid rgba(99,102,241,.5);border-radius:15px;padding:15px">
<div style="width:58px;height:58px;flex:0 0 58px;display:grid;place-items:center;font-size:22px;font-weight:900;color:#e0e7ff;background:radial-gradient(circle at 35% 30%,#7c3aed,#1e1b4b 72%);border:1.5px solid #a78bfa;border-radius:50%;box-shadow:0 0 18px rgba(124,58,237,.65)">#1</div>
<div style="flex:1;min-width:220px"><p dir="rtl" style="margin:0;text-align:right;font-size:16px;line-height:1.75">يستخدم البحث الدلالي نماذج التضمين لتحويل النصوص إلى متجهات، مما يتيح العثور على مقاطع ذات صلة بالمعنى وليس بالكلمات فقط...</p><div style="color:#a5b4fc;font-size:13px;margin-top:8px"><span style="color:#fb7185">▣</span> <span style="color:#7dd3fc">notes.pdf</span> · Chunk 342 · p. 18</div></div>
<div style="flex:0 0 118px;text-align:center;border:1px solid rgba(34,211,238,.75);background:rgba(8,47,73,.45);border-radius:13px;padding:9px;box-shadow:0 0 16px rgba(34,211,238,.25)"><div style="color:#a5b4fc;font-size:12px">Score</div><b style="font-size:30px;color:#22d3ee">0.94</b><div style="height:6px;background:#1e1b4b;border-radius:99px;margin-top:6px;overflow:hidden"><div style="width:94%;height:100%;background:linear-gradient(90deg,#0891b2,#22d3ee)"></div></div></div></article>

<article style="display:flex;gap:15px;align-items:center;background:rgba(16,12,52,.85);border:1px solid rgba(99,102,241,.5);border-radius:15px;padding:15px">
<div style="width:58px;height:58px;flex:0 0 58px;display:grid;place-items:center;font-size:22px;font-weight:900;color:#e0e7ff;background:radial-gradient(circle at 35% 30%,#7c3aed,#1e1b4b 72%);border:1.5px solid #a78bfa;border-radius:50%;box-shadow:0 0 18px rgba(124,58,237,.65)">#2</div>
<div style="flex:1;min-width:220px"><p dir="rtl" style="margin:0;text-align:right;font-size:16px;line-height:1.75">في أنظمة RAG يتم تقسيم المستندات إلى Chunks متداخلة للحفاظ على السياق وتحسين دقة الاسترجاع عند الإجابة...</p><div style="color:#a5b4fc;font-size:13px;margin-top:8px"><span style="color:#38bdf8">◎</span> <span style="color:#7dd3fc">lessons.docx</span> · Chunk 118 · p. 7</div></div>
<div style="flex:0 0 118px;text-align:center;border:1px solid rgba(34,211,238,.75);background:rgba(8,47,73,.45);border-radius:13px;padding:9px;box-shadow:0 0 16px rgba(34,211,238,.25)"><div style="color:#a5b4fc;font-size:12px">Score</div><b style="font-size:30px;color:#22d3ee">0.89</b><div style="height:6px;background:#1e1b4b;border-radius:99px;margin-top:6px;overflow:hidden"><div style="width:89%;height:100%;background:linear-gradient(90deg,#0891b2,#22d3ee)"></div></div></div></article>

<article style="display:flex;gap:15px;align-items:center;background:rgba(16,12,52,.85);border:1px solid rgba(99,102,241,.5);border-radius:15px;padding:15px">
<div style="width:58px;height:58px;flex:0 0 58px;display:grid;place-items:center;font-size:22px;font-weight:900;color:#e0e7ff;background:radial-gradient(circle at 35% 30%,#7c3aed,#1e1b4b 72%);border:1.5px solid #a78bfa;border-radius:50%;box-shadow:0 0 18px rgba(124,58,237,.65)">#3</div>
<div style="flex:1;min-width:220px"><p dir="rtl" style="margin:0;text-align:right;font-size:16px;line-height:1.75">يجمع الاسترجاع الهجين بين البحث الدلالي والبحث بالكلمات المفتاحية BM25 لتحقيق أفضل توازن بين الدقة والشمول...</p><div style="color:#a5b4fc;font-size:13px;margin-top:8px"><span style="color:#38bdf8">◎</span> <span style="color:#7dd3fc">docs.site</span> · Chunk 57 · /rag/retrieval</div></div>
<div style="flex:0 0 118px;text-align:center;border:1px solid rgba(168,85,247,.8);background:rgba(59,7,100,.4);border-radius:13px;padding:9px;box-shadow:0 0 16px rgba(168,85,247,.3)"><div style="color:#c4b5fd;font-size:12px">Score</div><b style="font-size:30px;color:#c084fc">0.83</b><div style="height:6px;background:#1e1b4b;border-radius:99px;margin-top:6px;overflow:hidden"><div style="width:83%;height:100%;background:linear-gradient(90deg,#7c3aed,#c084fc)"></div></div></div></article>
</div></section>
</div></div>`,
training:`<div style="font-family:Inter,system-ui,'Segoe UI',Tahoma,Arial,sans-serif;color:#f2f0ff;background:radial-gradient(900px 500px at 85% -5%,rgba(124,58,237,.38),transparent 60%),radial-gradient(700px 420px at 0% 35%,rgba(14,116,233,.2),transparent 60%),linear-gradient(180deg,#07031d,#0a0528 55%,#050214);min-height:100%;padding:16px;box-sizing:border-box">
<div style="max-width:980px;margin:0 auto;display:flex;flex-direction:column;gap:16px">

<section style="position:relative;background:linear-gradient(145deg,rgba(30,18,80,.9),rgba(10,7,38,.95));border:1px solid rgba(139,92,246,.7);border-radius:20px;padding:30px 18px 18px;box-shadow:0 0 28px rgba(124,58,237,.3)">
<div style="position:absolute;top:-14px;left:58%;transform:translateX(-50%);background:linear-gradient(90deg,#4c1d95,#6d28d9);border:1px solid #a78bfa;border-radius:99px;padding:5px 16px;font-size:14px;box-shadow:0 0 18px rgba(124,58,237,.7);white-space:nowrap">Current · <span style="font-size:11px">الحالي</span></div>
<div style="display:grid;grid-template-columns:repeat(4,1fr);align-items:start;text-align:center;position:relative">
<div style="position:absolute;top:42px;left:13%;right:63%;height:3px;background:linear-gradient(90deg,#2563eb,#a855f7);box-shadow:0 0 14px #7c3aed"></div>
<div style="position:absolute;top:42px;left:38%;right:38%;height:3px;background:linear-gradient(90deg,#a855f7,#e879f9);box-shadow:0 0 16px #a855f7"></div>
<div style="position:absolute;top:42px;left:63%;right:13%;height:0;border-top:3px dashed rgba(129,140,248,.55)"></div>
<div style="position:relative;z-index:1"><div style="width:84px;height:84px;margin:0 auto;display:grid;place-items:center;font-size:38px;color:#7dd3fc;background:radial-gradient(circle at 35% 30%,#1e3a8a,#0b0730 72%);border:1.5px solid #38bdf8;border-radius:50%;box-shadow:0 0 22px rgba(56,189,248,.45)">▤<span style="position:absolute;top:-4px;right:calc(50% - 48px);width:27px;height:27px;display:grid;place-items:center;font-size:15px;color:#fff;background:#6d28d9;border:1px solid #c4b5fd;border-radius:50%">✓</span></div><div style="font-size:21px;font-weight:800;margin-top:12px">Data</div><div style="color:#a5b4fc;font-size:12px;margin-top:2px">البيانات</div></div>
<div style="position:relative;z-index:1"><div style="width:84px;height:84px;margin:0 auto;display:grid;place-items:center;font-size:36px;color:#c4b5fd;background:radial-gradient(circle at 35% 30%,#4c1d95,#0b0730 72%);border:1.5px solid #8b5cf6;border-radius:50%;box-shadow:0 0 22px rgba(139,92,246,.5)">⚙<span style="position:absolute;top:-4px;right:calc(50% - 48px);width:27px;height:27px;display:grid;place-items:center;font-size:15px;color:#fff;background:#6d28d9;border:1px solid #c4b5fd;border-radius:50%">✓</span></div><div style="font-size:21px;font-weight:800;margin-top:12px">Preprocess</div><div style="color:#a5b4fc;font-size:12px;margin-top:2px">تجهيز</div></div>
<div style="position:relative;z-index:1"><div style="width:96px;height:96px;margin:-6px auto 0;display:grid;place-items:center;font-size:42px;color:#f0abfc;background:radial-gradient(circle at 35% 30%,#86198f,#2e1065 70%);border:2px solid #e879f9;border-radius:50%;box-shadow:0 0 34px rgba(217,70,239,.75),0 0 0 7px rgba(168,85,247,.14)">▥</div><div style="font-size:25px;font-weight:900;margin-top:10px;text-shadow:0 0 16px rgba(217,70,239,.7)">Train</div><div style="color:#e9d5ff;font-size:13px;margin-top:2px">تدريب</div></div>
<div style="position:relative;z-index:1;opacity:.82"><div style="width:84px;height:84px;margin:0 auto;display:grid;place-items:center;font-size:38px;color:#a5b4fc;background:radial-gradient(circle at 35% 30%,#312e81,#0b0730 72%);border:1.5px solid rgba(129,140,248,.75);border-radius:50%">◎</div><div style="font-size:21px;font-weight:800;margin-top:12px">Evaluate</div><div style="color:#a5b4fc;font-size:12px;margin-top:2px">تقييم</div></div>
</div></section>

<section style="background:linear-gradient(145deg,rgba(30,18,80,.88),rgba(10,7,38,.94));border:1px solid rgba(139,92,246,.65);border-radius:20px;padding:18px;box-shadow:0 0 28px rgba(124,58,237,.25)">
<div style="display:flex;align-items:center;gap:13px;margin-bottom:16px">
<div style="width:50px;height:50px;display:grid;place-items:center;font-size:27px;color:#c4b5fd;background:linear-gradient(145deg,#2e1065,#11113d);border:1px solid #7c3aed;border-radius:13px">⚙</div>
<div style="flex:1;font-size:26px;font-weight:800">Setup <span style="font-size:14px;color:#c4b5fd;font-weight:600">الإعدادات</span></div>
<span style="color:#4ade80;border:1px solid rgba(74,222,128,.65);background:rgba(22,163,74,.12);border-radius:11px;padding:8px 13px">● Ready · <span style="font-size:12px">جاهز</span></span></div>

<div style="display:flex;align-items:center;gap:9px;color:#e0e7ff;font-size:17px;margin:4px 2px 9px"><span style="color:#818cf8">▦</span><b>Dataset</b><span style="color:#a5b4fc;font-size:12px">مجموعة البيانات</span><span style="margin-inline-start:auto;color:#7dd3fc;background:rgba(14,116,233,.16);border:1px solid rgba(56,189,248,.45);border-radius:8px;padding:3px 10px;font-size:13px">CSV</span></div>
<div style="display:flex;align-items:center;gap:13px;background:#0d0936;border:1px solid rgba(99,102,241,.6);border-radius:13px;padding:15px 16px"><span style="font-size:25px;color:#22d3ee">▦</span><b style="font-size:19px;flex:1">students.csv</b><span style="color:#a5b4fc;font-size:14px">12.4 KB · 1,250 rows</span><span style="color:#c4b5fd">⌄</span></div>

<div style="display:flex;align-items:center;gap:9px;color:#e0e7ff;font-size:17px;margin:17px 2px 9px"><span style="color:#818cf8">◎</span><b>Target</b><span style="color:#a5b4fc;font-size:12px">الهدف</span><span style="margin-inline-start:auto;color:#7dd3fc;background:rgba(14,116,233,.16);border:1px solid rgba(56,189,248,.45);border-radius:8px;padding:3px 10px;font-size:13px">CSV</span></div>
<div style="display:flex;align-items:center;gap:13px;background:#0d0936;border:1px solid rgba(99,102,241,.6);border-radius:13px;padding:15px 16px"><span style="font-size:25px;color:#22d3ee">◎</span><b style="font-size:19px;flex:1">score</b><span style="color:#c4b5fd;font-size:15px">Regression</span><span style="color:#c4b5fd">⌄</span></div>

<div style="display:flex;align-items:center;gap:9px;color:#e0e7ff;font-size:17px;margin:17px 2px 9px"><span style="color:#818cf8">▦</span><b>Seed</b><span style="color:#a5b4fc;font-size:12px">البذرة العشوائية</span><span style="margin-inline-start:auto;color:#7dd3fc;background:rgba(14,116,233,.16);border:1px solid rgba(56,189,248,.45);border-radius:8px;padding:3px 10px;font-size:13px">CSV</span></div>
<div style="display:flex;align-items:center;gap:16px;background:#0d0936;border:1px solid rgba(99,102,241,.6);border-radius:13px;padding:13px 18px"><b style="font-size:21px;flex:1">42</b><span style="color:#a5b4fc;font-size:22px">−</span><span style="color:#c084fc;font-size:23px">↻</span></div>

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-top:16px">
<div style="display:flex;align-items:center;gap:14px;background:rgba(17,13,55,.9);border:1px solid rgba(99,102,241,.6);border-radius:14px;padding:14px 16px"><span style="width:52px;height:52px;display:grid;place-items:center;font-size:27px;color:#c4b5fd;background:rgba(124,58,237,.18);border:1px solid rgba(167,139,250,.65);border-radius:50%">▦</span><span style="flex:1"><b style="display:block;font-size:18px">Epochs</b><span style="color:#a5b4fc;font-size:12px">عدد الحقب</span></span><b style="font-size:36px">20</b><span style="color:#a5b4fc;line-height:.8">⌃<br>⌄</span></div>
<div style="display:flex;align-items:center;gap:14px;background:rgba(17,13,55,.9);border:1px solid rgba(99,102,241,.6);border-radius:14px;padding:14px 16px"><span style="width:52px;height:52px;display:grid;place-items:center;font-size:27px;color:#7dd3fc;background:rgba(14,116,233,.16);border:1px solid rgba(56,189,248,.6);border-radius:13px">▣</span><span style="flex:1"><b style="display:block;font-size:18px">Batch</b><span style="color:#a5b4fc;font-size:12px">حجم الدفعة</span></span><b style="font-size:36px">32</b><span style="color:#a5b4fc;line-height:.8">⌃<br>⌄</span></div>
</div></section>

<section style="background:linear-gradient(145deg,rgba(30,18,80,.88),rgba(10,7,38,.94));border:1px solid rgba(139,92,246,.65);border-radius:20px;padding:18px;box-shadow:0 0 28px rgba(124,58,237,.25)">
<div style="display:flex;align-items:center;gap:13px;margin-bottom:15px;flex-wrap:wrap">
<div style="width:50px;height:50px;display:grid;place-items:center;font-size:27px;color:#7dd3fc;background:linear-gradient(145deg,#172554,#11113d);border:1px solid #2563eb;border-radius:13px">⌁</div>
<div style="flex:1;font-size:26px;font-weight:800">Metrics <span style="font-size:14px;color:#c4b5fd;font-weight:600">المؤشرات</span></div>
<span style="border:1px solid rgba(139,92,246,.65);background:rgba(124,58,237,.12);border-radius:11px;padding:9px 13px;color:#e0e7ff;font-size:14px">Last 20 epochs · <span style="font-size:11px;color:#c4b5fd">آخر 20 حقبة</span> ⌄</span></div>

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px">
<div style="background:linear-gradient(145deg,rgba(8,47,73,.78),rgba(12,10,48,.92));border:1px solid rgba(34,211,238,.75);border-radius:16px;padding:16px;box-shadow:0 0 22px rgba(34,211,238,.22)"><div style="display:flex;gap:11px;align-items:center"><span style="font-size:27px;color:#22d3ee">⬡</span><span><b style="font-size:19px;display:block">Accuracy</b><span style="color:#a5b4fc;font-size:12px">الدقة</span></span></div><div style="display:flex;align-items:end;gap:14px;flex-wrap:wrap;margin-top:8px"><b style="font-size:52px;line-height:1;color:#e0f2fe;text-shadow:0 0 22px rgba(34,211,238,.75)">94.2%</b><span style="color:#4ade80;background:rgba(22,163,74,.16);border:1px solid rgba(74,222,128,.55);border-radius:9px;padding:6px 10px;font-weight:800">▲ 2.1% ↑</span></div></div>
<div style="background:linear-gradient(145deg,rgba(80,7,36,.72),rgba(35,8,55,.92));border:1px solid rgba(244,114,182,.75);border-radius:16px;padding:16px;box-shadow:0 0 22px rgba(236,72,153,.22)"><div style="display:flex;gap:11px;align-items:center"><span style="font-size:27px;color:#f472b6">▥</span><span><b style="font-size:19px;display:block">Loss</b><span style="color:#f9a8d4;font-size:12px">الخسارة</span></span></div><div style="display:flex;align-items:end;gap:14px;flex-wrap:wrap;margin-top:8px"><b style="font-size:52px;line-height:1;color:#fce7f3;text-shadow:0 0 22px rgba(236,72,153,.75)">0.18</b><span style="color:#f9a8d4;background:rgba(190,24,93,.18);border:1px solid rgba(244,114,182,.55);border-radius:9px;padding:6px 10px;font-weight:800">▼ 0.06 ↓</span></div></div>
</div>

<div style="margin-top:15px;background:rgba(8,6,34,.88);border:1px solid rgba(99,102,241,.5);border-radius:15px;padding:12px 14px 6px">
<svg viewBox="0 0 900 300" width="100%" height="240" role="img" aria-label="Accuracy rising and loss falling over 20 epochs" style="display:block">
<defs><linearGradient id="nxpAcc" x1="0" x2="1"><stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#22d3ee"/></linearGradient><linearGradient id="nxpLoss" x1="0" x2="1"><stop offset="0" stop-color="#ec4899"/><stop offset="1" stop-color="#f472b6"/></linearGradient></defs>
<g stroke="rgba(129,140,248,.22)" stroke-width="1"><line x1="70" y1="35" x2="870" y2="35"/><line x1="70" y1="85" x2="870" y2="85"/><line x1="70" y1="135" x2="870" y2="135"/><line x1="70" y1="185" x2="870" y2="185"/><line x1="70" y1="235" x2="870" y2="235"/><line x1="70" y1="35" x2="70" y2="235"/><line x1="270" y1="35" x2="270" y2="235"/><line x1="470" y1="35" x2="470" y2="235"/><line x1="670" y1="35" x2="670" y2="235"/><line x1="870" y1="35" x2="870" y2="235"/></g>
<g fill="#a5b4fc" font-size="15" font-family="Arial"><text x="28" y="40">1.0</text><text x="28" y="90">0.8</text><text x="28" y="140">0.6</text><text x="28" y="190">0.4</text><text x="28" y="240">0.2</text><text x="62" y="272">0</text><text x="262" y="272">5</text><text x="458" y="272">10</text><text x="658" y="272">15</text><text x="855" y="272">20</text></g>
<g font-size="16" font-family="Arial"><line x1="590" y1="24" x2="625" y2="24" stroke="#22d3ee" stroke-width="3"/><text x="633" y="30" fill="#bae6fd">Accuracy</text><line x1="740" y1="24" x2="775" y2="24" stroke="#f472b6" stroke-width="3"/><text x="783" y="30" fill="#fbcfe8">Loss</text></g>
<polyline fill="none" stroke="url(#nxpLoss)" stroke-width="4" stroke-linecap="round" points="70,82 150,105 230,132 310,158 390,178 470,196 550,211 630,224 710,234 790,241 870,246"/>
<polyline fill="none" stroke="url(#nxpAcc)" stroke-width="4" stroke-linecap="round" points="70,225 150,218 230,205 310,188 390,168 470,145 550,122 630,100 710,78 790,55 870,38"/>
<g fill="#f9a8d4"><circle cx="70" cy="82" r="5"/><circle cx="230" cy="132" r="5"/><circle cx="390" cy="178" r="5"/><circle cx="550" cy="211" r="5"/><circle cx="710" cy="234" r="5"/><circle cx="870" cy="246" r="5"/></g>
<g fill="#67e8f9"><circle cx="70" cy="225" r="5"/><circle cx="230" cy="205" r="5"/><circle cx="390" cy="168" r="5"/><circle cx="550" cy="122" r="5"/><circle cx="710" cy="78" r="5"/><circle cx="870" cy="38" r="7"/></g>
</svg></div></section>

<section style="background:linear-gradient(145deg,rgba(30,18,80,.88),rgba(10,7,38,.94));border:1px solid rgba(139,92,246,.65);border-radius:20px;padding:18px;box-shadow:0 0 28px rgba(124,58,237,.25)">
<div style="display:flex;align-items:center;gap:13px;margin-bottom:14px">
<div style="width:50px;height:50px;display:grid;place-items:center;font-size:24px;color:#c4b5fd;background:linear-gradient(145deg,#2e1065,#11113d);border:1px solid #7c3aed;border-radius:13px">&gt;_</div>
<div style="flex:1;font-size:26px;font-weight:800">Training Log <span style="font-size:14px;color:#c4b5fd;font-weight:600">سجل التدريب</span></div>
<span style="color:#4ade80;border:1px solid rgba(74,222,128,.65);background:rgba(22,163,74,.12);border-radius:11px;padding:8px 13px">● LIVE · <span style="font-size:12px">مباشر</span> <b style="color:#7dd3fc">Ⅱ</b></span></div>
<div style="background:#07042a;border:1px solid rgba(99,102,241,.5);border-radius:14px;padding:15px 17px;font-family:'JetBrains Mono',Consolas,monospace;font-size:15px;line-height:2;overflow-x:auto;white-space:nowrap">
<div><span style="color:#22d3ee">✓</span> <span style="color:#a5b4fc">[12:04:31]</span> epoch 12/20 · loss <span style="color:#f9a8d4">0.21</span> · acc <span style="color:#67e8f9">0.93</span></div>
<div><span style="color:#22d3ee">✓</span> <span style="color:#a5b4fc">[12:04:36]</span> epoch 13/20 · loss <span style="color:#f9a8d4">0.20</span> · acc <span style="color:#67e8f9">0.94</span></div>
<div><span style="color:#e879f9">✦</span> <span style="color:#a5b4fc">[12:04:42]</span> epoch 14/20 · loss <span style="color:#f9a8d4">0.19</span> · acc <span style="color:#67e8f9">0.94</span></div>
<div style="color:#818cf8">Ⅱ <span style="color:#a5b4fc">[12:04:47]</span> epoch 15/20 · loss — · acc — · <span style="color:#c084fc">▰▰▰▰▰▱▱▱</span> ···</div>
</div></section>

<button style="width:100%;border:1.5px solid #a78bfa;border-radius:17px;background:linear-gradient(90deg,#4c1d95,#7c3aed 55%,#5b21b6);color:#fff;font:inherit;padding:19px 24px;display:flex;align-items:center;gap:18px;box-shadow:0 0 32px rgba(124,58,237,.7),inset 0 1px 0 rgba(255,255,255,.35);cursor:pointer">
<span style="width:48px;height:48px;flex:0 0 48px;display:grid;place-items:center;border:2px solid rgba(255,255,255,.85);border-radius:50%;font-size:22px">▶</span>
<span style="flex:1;text-align:center"><b style="font-size:27px">Start Training</b> <span style="font-size:15px;color:#ede9fe">ابدأ التدريب</span></span>
<span style="font-size:30px">→</span></button>
</div></div>`,
mldl:`<div style="font-family:Inter,system-ui,sans-serif;color:#f1f5ff;background:radial-gradient(600px 300px at 80% 0%,rgba(168,85,247,.22),transparent),radial-gradient(500px 260px at 0% 30%,rgba(34,211,238,.14),transparent),#05061a;padding:12px;display:grid;gap:12px">
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><span style="font-size:13px;color:#c7d2fe">⬡ Section 09 &nbsp;•&nbsp; Module 9 of 12</span><span style="display:flex;gap:7px;flex-wrap:wrap"><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45);color:#6ee7b7">● Live Preview</span><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45)">&lt;/&gt; Python 3.11</span><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45)">⚗ PyTorch</span></span></div>
<section style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06)">
<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap"><div style="display:flex;gap:11px;align-items:center"><span style="width:44px;height:44px;border:1px solid #22d3ee;border-radius:12px;display:grid;place-items:center;color:#22d3ee;font-size:22px;box-shadow:0 0 14px rgba(34,211,238,.5)">⬡</span><span><b style="font-size:21px">Neural Network Architecture</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400;font-size:13px">بنية الشبكة العصبية</span></span></div><span style="display:flex;gap:8px"><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45)">✦ Example Only • مثال توضيحي</span><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45)">•••⌄</span></span></div>
<div style="display:flex;justify-content:space-around;margin-top:14px"><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45);color:#67e8f9">Input</span><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45);color:#d8b4fe">Hidden</span><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45);color:#f9a8d4">Output</span></div>
<svg viewBox="0 0 535 272" style="width:100%;height:auto;display:block"><line x1="70" y1="42" x2="205" y2="28" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="42" x2="205" y2="82" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="42" x2="205" y2="136" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="42" x2="205" y2="190" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="42" x2="205" y2="244" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="102" x2="205" y2="28" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="102" x2="205" y2="82" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="102" x2="205" y2="136" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="102" x2="205" y2="190" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="102" x2="205" y2="244" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="162" x2="205" y2="28" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="162" x2="205" y2="82" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="162" x2="205" y2="136" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="162" x2="205" y2="190" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="162" x2="205" y2="244" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="222" x2="205" y2="28" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="222" x2="205" y2="82" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="222" x2="205" y2="136" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="222" x2="205" y2="190" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="70" y1="222" x2="205" y2="244" stroke="#818cf8" stroke-width="1" opacity="0.38"/><line x1="205" y1="28" x2="335" y2="28" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="28" x2="335" y2="82" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="28" x2="335" y2="136" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="28" x2="335" y2="190" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="28" x2="335" y2="244" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="82" x2="335" y2="28" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="82" x2="335" y2="82" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="82" x2="335" y2="136" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="82" x2="335" y2="190" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="82" x2="335" y2="244" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="136" x2="335" y2="28" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="136" x2="335" y2="82" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="136" x2="335" y2="136" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="136" x2="335" y2="190" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="136" x2="335" y2="244" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="190" x2="335" y2="28" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="190" x2="335" y2="82" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="190" x2="335" y2="136" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="190" x2="335" y2="190" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="190" x2="335" y2="244" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="244" x2="335" y2="28" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="244" x2="335" y2="82" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="244" x2="335" y2="136" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="244" x2="335" y2="190" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="205" y1="244" x2="335" y2="244" stroke="#c084fc" stroke-width="1" opacity="0.38"/><line x1="335" y1="28" x2="465" y2="92" stroke="#f472b6" stroke-width="1" opacity="0.38"/><line x1="335" y1="28" x2="465" y2="182" stroke="#f472b6" stroke-width="1" opacity="0.38"/><line x1="335" y1="82" x2="465" y2="92" stroke="#f472b6" stroke-width="1" opacity="0.38"/><line x1="335" y1="82" x2="465" y2="182" stroke="#f472b6" stroke-width="1" opacity="0.38"/><line x1="335" y1="136" x2="465" y2="92" stroke="#f472b6" stroke-width="1" opacity="0.38"/><line x1="335" y1="136" x2="465" y2="182" stroke="#f472b6" stroke-width="1" opacity="0.38"/><line x1="335" y1="190" x2="465" y2="92" stroke="#f472b6" stroke-width="1" opacity="0.38"/><line x1="335" y1="190" x2="465" y2="182" stroke="#f472b6" stroke-width="1" opacity="0.38"/><line x1="335" y1="244" x2="465" y2="92" stroke="#f472b6" stroke-width="1" opacity="0.38"/><line x1="335" y1="244" x2="465" y2="182" stroke="#f472b6" stroke-width="1" opacity="0.38"/><circle cx="70" cy="42" r="17" fill="rgba(10,10,40,.85)" stroke="#22d3ee" stroke-width="2" style="filter:drop-shadow(0 0 7px #22d3ee)"/><circle cx="70" cy="42" r="9" fill="none" stroke="#22d3ee" opacity=".65"/><circle cx="70" cy="42" r="3.5" fill="#fff"/><circle cx="70" cy="102" r="17" fill="rgba(10,10,40,.85)" stroke="#22d3ee" stroke-width="2" style="filter:drop-shadow(0 0 7px #22d3ee)"/><circle cx="70" cy="102" r="9" fill="none" stroke="#22d3ee" opacity=".65"/><circle cx="70" cy="102" r="3.5" fill="#fff"/><circle cx="70" cy="162" r="17" fill="rgba(10,10,40,.85)" stroke="#22d3ee" stroke-width="2" style="filter:drop-shadow(0 0 7px #22d3ee)"/><circle cx="70" cy="162" r="9" fill="none" stroke="#22d3ee" opacity=".65"/><circle cx="70" cy="162" r="3.5" fill="#fff"/><circle cx="70" cy="222" r="17" fill="rgba(10,10,40,.85)" stroke="#22d3ee" stroke-width="2" style="filter:drop-shadow(0 0 7px #22d3ee)"/><circle cx="70" cy="222" r="9" fill="none" stroke="#22d3ee" opacity=".65"/><circle cx="70" cy="222" r="3.5" fill="#fff"/><circle cx="205" cy="28" r="17" fill="rgba(10,10,40,.85)" stroke="#818cf8" stroke-width="2" style="filter:drop-shadow(0 0 7px #818cf8)"/><circle cx="205" cy="28" r="9" fill="none" stroke="#818cf8" opacity=".65"/><circle cx="205" cy="28" r="3.5" fill="#fff"/><circle cx="205" cy="82" r="17" fill="rgba(10,10,40,.85)" stroke="#818cf8" stroke-width="2" style="filter:drop-shadow(0 0 7px #818cf8)"/><circle cx="205" cy="82" r="9" fill="none" stroke="#818cf8" opacity=".65"/><circle cx="205" cy="82" r="3.5" fill="#fff"/><circle cx="205" cy="136" r="17" fill="rgba(10,10,40,.85)" stroke="#818cf8" stroke-width="2" style="filter:drop-shadow(0 0 7px #818cf8)"/><circle cx="205" cy="136" r="9" fill="none" stroke="#818cf8" opacity=".65"/><circle cx="205" cy="136" r="3.5" fill="#fff"/><circle cx="205" cy="190" r="17" fill="rgba(10,10,40,.85)" stroke="#818cf8" stroke-width="2" style="filter:drop-shadow(0 0 7px #818cf8)"/><circle cx="205" cy="190" r="9" fill="none" stroke="#818cf8" opacity=".65"/><circle cx="205" cy="190" r="3.5" fill="#fff"/><circle cx="205" cy="244" r="17" fill="rgba(10,10,40,.85)" stroke="#818cf8" stroke-width="2" style="filter:drop-shadow(0 0 7px #818cf8)"/><circle cx="205" cy="244" r="9" fill="none" stroke="#818cf8" opacity=".65"/><circle cx="205" cy="244" r="3.5" fill="#fff"/><circle cx="335" cy="28" r="17" fill="rgba(10,10,40,.85)" stroke="#c084fc" stroke-width="2" style="filter:drop-shadow(0 0 7px #c084fc)"/><circle cx="335" cy="28" r="9" fill="none" stroke="#c084fc" opacity=".65"/><circle cx="335" cy="28" r="3.5" fill="#fff"/><circle cx="335" cy="82" r="17" fill="rgba(10,10,40,.85)" stroke="#c084fc" stroke-width="2" style="filter:drop-shadow(0 0 7px #c084fc)"/><circle cx="335" cy="82" r="9" fill="none" stroke="#c084fc" opacity=".65"/><circle cx="335" cy="82" r="3.5" fill="#fff"/><circle cx="335" cy="136" r="17" fill="rgba(10,10,40,.85)" stroke="#c084fc" stroke-width="2" style="filter:drop-shadow(0 0 7px #c084fc)"/><circle cx="335" cy="136" r="9" fill="none" stroke="#c084fc" opacity=".65"/><circle cx="335" cy="136" r="3.5" fill="#fff"/><circle cx="335" cy="190" r="17" fill="rgba(10,10,40,.85)" stroke="#c084fc" stroke-width="2" style="filter:drop-shadow(0 0 7px #c084fc)"/><circle cx="335" cy="190" r="9" fill="none" stroke="#c084fc" opacity=".65"/><circle cx="335" cy="190" r="3.5" fill="#fff"/><circle cx="335" cy="244" r="17" fill="rgba(10,10,40,.85)" stroke="#c084fc" stroke-width="2" style="filter:drop-shadow(0 0 7px #c084fc)"/><circle cx="335" cy="244" r="9" fill="none" stroke="#c084fc" opacity=".65"/><circle cx="335" cy="244" r="3.5" fill="#fff"/><circle cx="465" cy="92" r="17" fill="rgba(10,10,40,.85)" stroke="#f472b6" stroke-width="2" style="filter:drop-shadow(0 0 7px #f472b6)"/><circle cx="465" cy="92" r="9" fill="none" stroke="#f472b6" opacity=".65"/><circle cx="465" cy="92" r="3.5" fill="#fff"/><circle cx="465" cy="182" r="17" fill="rgba(10,10,40,.85)" stroke="#f472b6" stroke-width="2" style="filter:drop-shadow(0 0 7px #f472b6)"/><circle cx="465" cy="182" r="9" fill="none" stroke="#f472b6" opacity=".65"/><circle cx="465" cy="182" r="3.5" fill="#fff"/></svg>
<div style="display:flex;justify-content:space-around;text-align:center"><span><b style="color:#22d3ee;font-size:17px">Input</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">المدخلات</span></span><span><b style="color:#c084fc;font-size:17px">Hidden</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">الطبقات المخفية</span></span><span><b style="color:#f472b6;font-size:17px">Output</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">المخرجات</span></span></div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;border-top:1px solid rgba(129,140,248,.3);margin-top:13px;padding-top:12px;align-items:center">
<span style="font-size:13px">▦ <b>Input Layer</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">4 Features • 4 مدخلات</span></span>
<span style="font-size:13px">≋ <b>2 Hidden Layers • 9 Neurons</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">طبقتان مخفيتان</span></span>
<span style="font-size:13px">◎ <b>Output Layer</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">2 Classes • مخرجان</span></span>
<button style="background:linear-gradient(90deg,rgba(37,99,235,.35),rgba(168,85,247,.35));border:1px solid #38bdf8;color:#e0f2fe;border-radius:11px;padding:11px;font-weight:700;box-shadow:0 0 14px rgba(56,189,248,.45)">▥ Forward Pass →</button></div>
</section>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
<section style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06);border-color:rgba(34,211,238,.55)"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:20px"><span style="background:linear-gradient(135deg,#0891b2,#2563eb);border-radius:8px;padding:3px 10px">A</span> Model A</b><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45);color:#6ee7b7;border-color:rgba(52,211,153,.6)">🏆 Best • الأفضل</span></div><div style="margin-top:12px"><b style="font-size:16px">Random Forest</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">نموذج A</span></div>
<div style="display:grid;grid-template-columns:104px 1fr 52px;align-items:center;gap:8px;margin:13px 0"><span style="font-size:12px">Accuracy <span style="font-size:11px;color:#a5b4fc;font-weight:400">الدقة</span></span><span style="height:7px;border-radius:99px;background:rgba(255,255,255,.09);overflow:hidden"><span style="display:block;height:100%;width:92%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#22d3ee);box-shadow:0 0 9px #22d3ee"></span></span><b style="font-size:13px;text-align:right;color:#22d3ee">92.4%</b></div><div style="display:grid;grid-template-columns:104px 1fr 52px;align-items:center;gap:8px;margin:13px 0"><span style="font-size:12px">F1 Score <span style="font-size:11px;color:#a5b4fc;font-weight:400"></span></span><span style="height:7px;border-radius:99px;background:rgba(255,255,255,.09);overflow:hidden"><span style="display:block;height:100%;width:91%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#22d3ee);box-shadow:0 0 9px #22d3ee"></span></span><b style="font-size:13px;text-align:right;color:#22d3ee">0.91</b></div><div style="display:grid;grid-template-columns:104px 1fr 52px;align-items:center;gap:8px;margin:13px 0"><span style="font-size:12px">Recall <span style="font-size:11px;color:#a5b4fc;font-weight:400"></span></span><span style="height:7px;border-radius:99px;background:rgba(255,255,255,.09);overflow:hidden"><span style="display:block;height:100%;width:90%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#22d3ee);box-shadow:0 0 9px #22d3ee"></span></span><b style="font-size:13px;text-align:right;color:#22d3ee">0.90</b></div><div style="display:grid;grid-template-columns:104px 1fr 52px;align-items:center;gap:8px;margin:13px 0"><span style="font-size:12px">Precision <span style="font-size:11px;color:#a5b4fc;font-weight:400"></span></span><span style="height:7px;border-radius:99px;background:rgba(255,255,255,.09);overflow:hidden"><span style="display:block;height:100%;width:92%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#22d3ee);box-shadow:0 0 9px #22d3ee"></span></span><b style="font-size:13px;text-align:right;color:#22d3ee">0.92</b></div>
<div style="text-align:center;border:1px solid rgba(52,211,153,.35);border-radius:10px;padding:8px;color:#6ee7b7;font-size:13px">✓ Stable • مستقر</div></section>
<section style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06);border-color:rgba(217,70,239,.55)"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:20px"><span style="background:linear-gradient(135deg,#7c3aed,#db2777);border-radius:8px;padding:3px 10px">B</span> Model B</b><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45)">⬡ Neural Net<br>شبكة عصبية</span></div><div style="margin-top:12px"><b style="font-size:16px">MLP Classifier</b></div>
<div style="display:grid;grid-template-columns:104px 1fr 52px;align-items:center;gap:8px;margin:13px 0"><span style="font-size:12px">Accuracy <span style="font-size:11px;color:#a5b4fc;font-weight:400">الدقة</span></span><span style="height:7px;border-radius:99px;background:rgba(255,255,255,.09);overflow:hidden"><span style="display:block;height:100%;width:94%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#e879f9);box-shadow:0 0 9px #e879f9"></span></span><b style="font-size:13px;text-align:right;color:#e879f9">94.1%</b></div><div style="display:grid;grid-template-columns:104px 1fr 52px;align-items:center;gap:8px;margin:13px 0"><span style="font-size:12px">F1 Score <span style="font-size:11px;color:#a5b4fc;font-weight:400"></span></span><span style="height:7px;border-radius:99px;background:rgba(255,255,255,.09);overflow:hidden"><span style="display:block;height:100%;width:93%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#e879f9);box-shadow:0 0 9px #e879f9"></span></span><b style="font-size:13px;text-align:right;color:#e879f9">0.93</b></div><div style="display:grid;grid-template-columns:104px 1fr 52px;align-items:center;gap:8px;margin:13px 0"><span style="font-size:12px">Recall <span style="font-size:11px;color:#a5b4fc;font-weight:400"></span></span><span style="height:7px;border-radius:99px;background:rgba(255,255,255,.09);overflow:hidden"><span style="display:block;height:100%;width:93%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#e879f9);box-shadow:0 0 9px #e879f9"></span></span><b style="font-size:13px;text-align:right;color:#e879f9">0.93</b></div><div style="display:grid;grid-template-columns:104px 1fr 52px;align-items:center;gap:8px;margin:13px 0"><span style="font-size:12px">Precision <span style="font-size:11px;color:#a5b4fc;font-weight:400"></span></span><span style="height:7px;border-radius:99px;background:rgba(255,255,255,.09);overflow:hidden"><span style="display:block;height:100%;width:94%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#e879f9);box-shadow:0 0 9px #e879f9"></span></span><b style="font-size:13px;text-align:right;color:#e879f9">0.94</b></div>
<div style="text-align:center;border:1px solid rgba(217,70,239,.4);border-radius:10px;padding:8px;color:#f0abfc;font-size:13px">🔥 Higher • أعلى أداء</div></section>
</div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:11px">
<div style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06);padding:12px"><div style="width:34px;height:34px;border:1px solid rgba(34,211,238,.6);border-radius:10px;display:grid;place-items:center;color:#22d3ee;font-size:17px;box-shadow:0 0 12px rgba(34,211,238,.35)">◎</div><div style="font-size:25px;font-weight:800;margin-top:9px">92.4% <span style="font-size:13px;color:#34d399">↑ 2.1%</span></div><div style="font-size:12px;color:#cbd5e1">Accuracy</div><div style="font-size:11px;color:#a5b4fc;font-weight:400">الدقة</div></div>
<div style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06);padding:12px"><div style="width:34px;height:34px;border:1px solid rgba(34,211,238,.6);border-radius:10px;display:grid;place-items:center;color:#22d3ee;font-size:17px;box-shadow:0 0 12px rgba(34,211,238,.35)">📉</div><div style="font-size:25px;font-weight:800;margin-top:9px">0.18 <span style="font-size:13px;color:#34d399">↓ 0.04</span></div><div style="font-size:12px;color:#cbd5e1">Loss</div><div style="font-size:11px;color:#a5b4fc;font-weight:400">الخسارة</div></div>
<div style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06);padding:12px"><div style="width:34px;height:34px;border:1px solid rgba(34,211,238,.6);border-radius:10px;display:grid;place-items:center;color:#22d3ee;font-size:17px;box-shadow:0 0 12px rgba(34,211,238,.35)">▣</div><div style="font-size:25px;font-weight:800;margin-top:9px">12.6M <span style="font-size:13px;color:#34d399"><span style="color:#c084fc">↑ 1.2M</span></span></div><div style="font-size:12px;color:#cbd5e1">Parameters</div><div style="font-size:11px;color:#a5b4fc;font-weight:400">المعاملات</div></div>
<div style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06);padding:12px"><div style="width:34px;height:34px;border:1px solid rgba(34,211,238,.6);border-radius:10px;display:grid;place-items:center;color:#22d3ee;font-size:17px;box-shadow:0 0 12px rgba(34,211,238,.35)">🗓</div><div style="font-size:25px;font-weight:800;margin-top:9px">24 / 30 <span style="font-size:13px;color:#34d399"></span></div><div style="font-size:12px;color:#cbd5e1">Epochs</div><div style="font-size:11px;color:#a5b4fc;font-weight:400">العصور / الحقب</div><div style="height:6px;background:rgba(255,255,255,.1);border-radius:99px;margin-top:7px"><div style="height:100%;width:80%;border-radius:99px;background:linear-gradient(90deg,#22d3ee,#e879f9)"></div></div><div style="text-align:right;font-size:11px;color:#a5b4fc">80%</div></div>
</div>
<section style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06)">
<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><b style="font-size:19px">📈 Training Curve <span style="font-size:11px;color:#a5b4fc;font-weight:400;font-size:13px">منحنى التدريب</span></b><span style="font-size:12px;color:#c7d2fe">— <span style="color:#22d3ee">Accuracy الدقة</span> &nbsp; — <span style="color:#f472b6">Loss الخسارة</span></span><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45)">▥ Epoch 0 → 30</span></div>
<svg viewBox="0 0 640 230" style="width:100%;height:auto;display:block;margin-top:8px">
<g stroke="rgba(129,140,248,.22)"><line x1="45" y1="20" x2="620" y2="20"/><line x1="45" y1="65" x2="620" y2="65"/><line x1="45" y1="110" x2="620" y2="110"/><line x1="45" y1="155" x2="620" y2="155"/><line x1="45" y1="200" x2="620" y2="200"/></g>
<g fill="#94a3b8" font-size="11"><text x="8" y="24">1.0</text><text x="8" y="69">0.8</text><text x="8" y="114">0.6</text><text x="8" y="159">0.4</text><text x="8" y="204">0.2</text><text x="45" y="220">0</text><text x="140" y="220">5</text><text x="235" y="220">10</text><text x="330" y="220">15</text><text x="425" y="220">20</text><text x="520" y="220">25</text><text x="605" y="220">30</text></g>
<polyline points="45,118 140,98 235,80 330,66 425,54 520,44 605,36" fill="none" stroke="#22d3ee" stroke-width="3" style="filter:drop-shadow(0 0 6px #22d3ee)"/>
<polyline points="45,38 140,58 235,82 330,108 425,140 520,168 605,188" fill="none" stroke="#f472b6" stroke-width="3" style="filter:drop-shadow(0 0 6px #f472b6)"/>
<circle cx="605" cy="36" r="5" fill="#fff" stroke="#22d3ee" stroke-width="3"/><circle cx="605" cy="188" r="5" fill="#fff" stroke="#f472b6" stroke-width="3"/>
<g font-size="13" font-weight="700"><rect x="545" y="8" width="68" height="26" rx="7" fill="#0b1030" stroke="#22d3ee"/><text x="556" y="26" fill="#a5f3fc">92.4%</text><rect x="552" y="150" width="60" height="26" rx="7" fill="#0b1030" stroke="#f472b6"/><text x="568" y="168" fill="#fbcfe8">0.18</text></g></svg>
<div style="text-align:center;font-size:12px;color:#94a3b8">Epoch</div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;border-top:1px solid rgba(129,140,248,.3);padding-top:11px;margin-top:8px">
<span style="font-size:12px;color:#a5b4fc">🏆 Best Epoch<br><b style="color:#fff;font-size:16px">18</b><br>أفضل حقبة</span>
<span style="font-size:12px;color:#a5b4fc">◐ Learning Rate<br><b style="color:#fff;font-size:16px">0.001</b><br>معدل التعلم</span>
<span style="font-size:12px;color:#a5b4fc">≋ Batch Size<br><b style="color:#fff;font-size:16px">32</b><br>حجم الدفعة</span></div>
</section>
<div style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06);padding:11px 14px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center">
<span style="font-family:ui-monospace,monospace;font-size:13px"><span style="color:#22d3ee">&lt;/&gt;</span> <span style="color:#67e8f9">model.fit</span>(X_train, y_train, epochs=30)<br><span style="color:#94a3b8">next: evaluate(model) →</span></span>
<span style="display:grid;gap:8px;justify-items:end"><span style="font-size:11px;color:#94a3b8">Numbers are design examples • الأرقام أمثلة تصميمية فقط ⓘ</span><span style="display:flex;gap:8px"><button style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45);background:rgba(37,99,235,.25)">▶ Run تشغيل</button><button style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45)">▤ Logs السجلات</button></span></span></div>
</div>`,
finetune:`<div style="font-family:Inter,system-ui,sans-serif;color:#f1f5ff;background:radial-gradient(600px 300px at 85% 0%,rgba(168,85,247,.22),transparent),radial-gradient(500px 260px at 0% 35%,rgba(34,211,238,.13),transparent),#05061a;padding:12px;display:grid;gap:12px">
<div style="display:flex;gap:13px;align-items:center"><span style="width:58px;height:58px;flex:none;border:2px solid #a855f7;border-radius:50%;display:grid;place-items:center;font-size:26px;color:#c084fc;box-shadow:0 0 20px rgba(168,85,247,.65)">⚙</span><span><b style="font-size:26px">10 Fine-tuning – الضبط الدقيق</b><br><span style="font-size:13px;color:#a5b4fc">Train • Adapt • Improve &nbsp;|&nbsp; تدريب النموذج على بياناتك</span></span></div>
<section style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
<span style="display:flex;gap:12px;align-items:center"><span style="width:48px;height:48px;border:1px solid #a855f7;border-radius:12px;display:grid;place-items:center;font-size:23px;color:#c084fc;box-shadow:0 0 14px rgba(168,85,247,.5)">⬡</span><span><span style="font-size:12px;color:#94a3b8">Base Model</span><br><b style="font-size:20px">Llama 3.1 8B</b> <span style="color:#a5b4fc">⌄</span><br><span style="font-size:12px;color:#34d399">● Ready</span></span></span>
<span style="display:flex;gap:8px"><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45)">🗄 v2.4</span><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45);color:#d8b4fe;border-color:#a855f7">🛡 LoRA</span></span></section>
<section style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06)">
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:20px"><span style="color:#a855f7">≋</span> LoRA Settings <span style="font-size:11px;color:#a5b4fc;font-weight:400;font-size:13px">إعدادات LoRA</span></b><span style="display:flex;align-items:center;gap:9px"><span style="width:52px;height:27px;border-radius:99px;background:linear-gradient(90deg,#2563eb,#7c3aed);position:relative;box-shadow:0 0 13px rgba(99,102,241,.8)"><span style="position:absolute;right:3px;top:3px;width:21px;height:21px;border-radius:50%;background:#fff"></span></span><b style="color:#34d399;font-size:14px">Enabled</b></span></div>
<div style="margin:15px 0"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><span><b style="font-size:16px">LoRA Rank</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">رتبة LoRA</span></span><span style="display:flex;border:1px solid rgba(129,140,248,.55);border-radius:11px;overflow:hidden"><button style="background:transparent;border:0;color:#c7d2fe;padding:8px 14px;font-size:16px">−</button><b style="background:rgba(37,99,235,.28);color:#67e8f9;padding:8px 20px;font-size:17px;min-width:44px;text-align:center">16</b><button style="background:transparent;border:0;color:#c7d2fe;padding:8px 14px;font-size:16px">+</button></span></div>
<div style="position:relative;height:6px;border-radius:99px;background:rgba(255,255,255,.1);margin:13px 2px 5px"><div style="height:100%;width:38%;border-radius:99px;background:linear-gradient(90deg,#22d3ee,#818cf8,#e879f9);box-shadow:0 0 10px rgba(129,140,248,.8)"></div><span style="position:absolute;left:calc(38% - 10px);top:-7px;width:20px;height:20px;border-radius:50%;background:#e0f2fe;border:3px solid #818cf8;box-shadow:0 0 14px #818cf8"></span></div>
<div style="display:flex;justify-content:space-between;font-size:11px;color:#94a3b8"><span>4</span><span>64</span></div></div>
<div style="margin:15px 0"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><span><b style="font-size:16px">Alpha</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">قيمة Alpha</span></span><span style="display:flex;border:1px solid rgba(129,140,248,.55);border-radius:11px;overflow:hidden"><button style="background:transparent;border:0;color:#c7d2fe;padding:8px 14px;font-size:16px">−</button><b style="background:rgba(37,99,235,.28);color:#67e8f9;padding:8px 20px;font-size:17px;min-width:44px;text-align:center">32</b><button style="background:transparent;border:0;color:#c7d2fe;padding:8px 14px;font-size:16px">+</button></span></div>
<div style="position:relative;height:6px;border-radius:99px;background:rgba(255,255,255,.1);margin:13px 2px 5px"><div style="height:100%;width:42%;border-radius:99px;background:linear-gradient(90deg,#22d3ee,#818cf8,#e879f9);box-shadow:0 0 10px rgba(129,140,248,.8)"></div><span style="position:absolute;left:calc(42% - 10px);top:-7px;width:20px;height:20px;border-radius:50%;background:#e0f2fe;border:3px solid #818cf8;box-shadow:0 0 14px #818cf8"></span></div>
<div style="display:flex;justify-content:space-between;font-size:11px;color:#94a3b8"><span>8</span><span>128</span></div></div>
<div style="margin:15px 0"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><span><b style="font-size:16px">Dropout</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">نسبة التسرب</span></span><span style="display:flex;border:1px solid rgba(129,140,248,.55);border-radius:11px;overflow:hidden"><button style="background:transparent;border:0;color:#c7d2fe;padding:8px 14px;font-size:16px">−</button><b style="background:rgba(37,99,235,.28);color:#67e8f9;padding:8px 20px;font-size:17px;min-width:44px;text-align:center">0.05</b><button style="background:transparent;border:0;color:#c7d2fe;padding:8px 14px;font-size:16px">+</button></span></div>
<div style="position:relative;height:6px;border-radius:99px;background:rgba(255,255,255,.1);margin:13px 2px 5px"><div style="height:100%;width:18%;border-radius:99px;background:linear-gradient(90deg,#22d3ee,#818cf8,#e879f9);box-shadow:0 0 10px rgba(129,140,248,.8)"></div><span style="position:absolute;left:calc(18% - 10px);top:-7px;width:20px;height:20px;border-radius:50%;background:#e0f2fe;border:3px solid #818cf8;box-shadow:0 0 14px #818cf8"></span></div>
<div style="display:flex;justify-content:space-between;font-size:11px;color:#94a3b8"><span>0.0</span><span>0.3</span></div></div>
</section>
<section style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06)">
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><b style="font-size:20px"><span style="color:#38bdf8">🗄</span> Training Data <span style="font-size:11px;color:#a5b4fc;font-weight:400;font-size:13px">بيانات التدريب</span></b><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45);color:#67e8f9">12,480 rows صف</span></div>
<div style="display:flex;gap:16px;flex-wrap:wrap;font-size:13px;margin:13px 0 4px"><span><span style="color:#2dd4bf">●</span> Train <b>10,000</b></span><span><span style="color:#a855f7">●</span> Valid <b>1,980</b></span><span><span style="color:#38bdf8">●</span> Test <b>500</b></span><span style="margin-left:auto;color:#94a3b8">JSONL • UTF-8</span></div>
<div style="display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid rgba(129,140,248,.18)"><span style="width:38px;height:38px;border:1px solid #22d3ee;border-radius:10px;display:grid;place-items:center;color:#22d3ee;font-size:17px">&lt;/&gt;</span><span style="flex:1"><b style="font-size:15px">train.jsonl</b><br><span style="font-size:12px;color:#94a3b8">8.2 MB • 10,000 rows</span></span><span style="color:#34d399;border:1.5px solid #34d399;border-radius:50%;width:24px;height:24px;display:grid;place-items:center;font-size:13px">✓</span></div>
<div style="display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid rgba(129,140,248,.18)"><span style="width:38px;height:38px;border:1px solid #c084fc;border-radius:10px;display:grid;place-items:center;color:#c084fc;font-size:17px">▤</span><span style="flex:1"><b style="font-size:15px">validation.jsonl</b><br><span style="font-size:12px;color:#94a3b8">1.6 MB • 1,980 rows</span></span><span style="color:#34d399;border:1.5px solid #34d399;border-radius:50%;width:24px;height:24px;display:grid;place-items:center;font-size:13px">✓</span></div>
<div style="display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid rgba(129,140,248,.18)"><span style="width:38px;height:38px;border:1px solid #38bdf8;border-radius:10px;display:grid;place-items:center;color:#38bdf8;font-size:17px">▤</span><span style="flex:1"><b style="font-size:15px">instructions_ar.jsonl</b><br><span style="font-size:12px;color:#94a3b8">1.1 MB • 500 rows</span></span><span style="color:#34d399;border:1.5px solid #34d399;border-radius:50%;width:24px;height:24px;display:grid;place-items:center;font-size:13px">✓</span></div>
<div style="display:flex;justify-content:space-between;margin-top:12px;font-size:14px"><a style="color:#38bdf8">⊕ Add Dataset / إضافة ملف</a><a style="color:#a5b4fc">Manage →</a></div>
</section>
<section style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06)">
<b style="font-size:20px"><span style="color:#818cf8">⚙</span> Training Controls <span style="font-size:11px;color:#a5b4fc;font-weight:400;font-size:13px">إعدادات التدريب</span></b>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-top:14px">
<div style="border:1px solid rgba(129,140,248,.35);border-radius:13px;padding:12px"><b>Epochs</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">عدد الحقب</span><div style="display:flex;justify-content:space-between;align-items:center;border:1px solid rgba(129,140,248,.45);border-radius:10px;margin-top:11px;padding:7px 13px"><span>−</span><b style="font-size:17px">3</b><span style="color:#818cf8">+</span></div></div>
<div style="border:1px solid rgba(129,140,248,.35);border-radius:13px;padding:12px"><div style="display:flex;justify-content:space-between;gap:8px"><span><b>Learning Rate</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">معدل التعلم</span></span><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45);color:#67e8f9;font-size:15px">2e-4 ⌄</span></div><div style="position:relative;height:6px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:18px"><div style="height:100%;width:34%;border-radius:99px;background:linear-gradient(90deg,#22d3ee,#818cf8)"></div><span style="position:absolute;left:calc(34% - 9px);top:-6px;width:18px;height:18px;border-radius:50%;background:#e0f2fe;border:3px solid #818cf8;box-shadow:0 0 12px #818cf8"></span></div></div>
<div style="border:1px solid rgba(129,140,248,.35);border-radius:13px;padding:12px"><b>Batch Size</b><br><span style="font-size:11px;color:#a5b4fc;font-weight:400">حجم الدفعة</span><div style="display:flex;justify-content:space-between;align-items:center;border:1px solid rgba(129,140,248,.45);border-radius:10px;margin-top:11px;padding:7px 13px"><span>−</span><b style="font-size:17px;color:#67e8f9">8</b><span style="color:#818cf8">+</span></div></div>
</div></section>
<section style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06);border-color:rgba(168,85,247,.7);box-shadow:0 0 22px rgba(168,85,247,.35)">
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:20px"><span style="color:#38bdf8">▶</span> Training Progress <span style="font-size:11px;color:#a5b4fc;font-weight:400;font-size:13px">شريط تقدم التدريب</span></b><b style="font-size:34px;background:linear-gradient(90deg,#38bdf8,#e879f9);-webkit-background-clip:text;background-clip:text;color:transparent">68%</b></div>
<div style="position:relative;height:13px;border-radius:99px;background:rgba(255,255,255,.09);margin:12px 0"><div style="height:100%;width:68%;border-radius:99px;background:linear-gradient(90deg,#22d3ee,#818cf8,#e879f9);box-shadow:0 0 16px rgba(168,85,247,.85)"></div><span style="position:absolute;left:calc(68% - 10px);top:-4px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 0 16px #e879f9"></span></div>
<div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13px;color:#a5b4fc"><span>⛓ Step<br><b style="color:#fff;font-size:15px">340 / 500</b></span><span>⬡ Epoch<br><b style="color:#fff;font-size:15px">2 / 3</b></span><span>◷ Elapsed<br><b style="color:#fff;font-size:15px">00:18:42</b></span><span>▤ ETA<br><b style="color:#fff;font-size:15px">00:08:17</b></span><span style="margin-left:auto;color:#34d399;align-self:center">● Training</span></div>
</section>
<section style="background:linear-gradient(160deg,rgba(30,27,75,.55),rgba(7,8,28,.92));border:1px solid rgba(129,140,248,.45);border-radius:16px;padding:14px;box-shadow:0 0 18px rgba(99,102,241,.18),inset 0 1px 0 rgba(255,255,255,.06)">
<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><b style="font-size:19px"><span style="color:#a855f7">📈</span> Loss Curve <span style="font-size:11px;color:#a5b4fc;font-weight:400;font-size:13px">منحنى الخسارة</span></b><span style="font-size:12px;color:#c7d2fe"><span style="color:#22d3ee">●</span> Train &nbsp; <span style="color:#a855f7">●</span> Eval</span><span style="display:inline-flex;align-items:center;gap:5px;border:1px solid rgba(129,140,248,.5);border-radius:9px;padding:5px 10px;font-size:11px;color:#c7d2fe;background:rgba(30,27,75,.45);color:#6ee7b7">Loss: 0.284 ↓</span></div>
<svg viewBox="0 0 640 225" style="width:100%;height:auto;display:block;margin-top:8px">
<defs><linearGradient id="ftfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2563eb" stop-opacity=".45"/><stop offset="1" stop-color="#2563eb" stop-opacity="0"/></linearGradient></defs>
<g stroke="rgba(129,140,248,.22)"><line x1="45" y1="25" x2="620" y2="25"/><line x1="45" y1="65" x2="620" y2="65"/><line x1="45" y1="105" x2="620" y2="105"/><line x1="45" y1="145" x2="620" y2="145"/><line x1="45" y1="185" x2="620" y2="185"/></g>
<g fill="#94a3b8" font-size="11"><text x="8" y="29">2.5</text><text x="8" y="69">2.0</text><text x="8" y="109">1.5</text><text x="8" y="149">1.0</text><text x="8" y="189">0.5</text><text x="45" y="208">0</text><text x="160" y="208">100</text><text x="275" y="208">200</text><text x="390" y="208">300</text><text x="505" y="208">400</text><text x="590" y="208">500</text></g>
<path d="M45,38 C160,62 250,105 360,140 C460,168 540,182 605,190 L605,196 L45,196 Z" fill="url(#ftfill)"/>
<polyline points="45,38 160,66 275,108 390,142 505,170 605,190" fill="none" stroke="#22d3ee" stroke-width="3" style="filter:drop-shadow(0 0 6px #22d3ee)"/>
<polyline points="45,30 160,58 275,94 390,128 505,158 605,184" fill="none" stroke="#a855f7" stroke-width="2.5" stroke-dasharray="7 6"/>
<circle cx="605" cy="190" r="5" fill="#fff" stroke="#e879f9" stroke-width="3"/>
<g font-size="13"><rect x="535" y="118" width="62" height="44" rx="8" fill="#0b1030" stroke="#818cf8"/><text x="552" y="137" fill="#fff" font-weight="700">340</text><text x="548" y="155" fill="#a5b4fc">0.284</text></g></svg>
<div style="text-align:right;font-size:12px;color:#94a3b8">Steps</div>
</section>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
<button style="border:1px solid #818cf8;border-radius:15px;padding:15px;color:#fff;background:linear-gradient(90deg,#6d28d9,#2563eb);box-shadow:0 0 22px rgba(99,102,241,.75);font-size:18px;font-weight:800">▶ Start Training<br><span style="font-size:13px;font-weight:400">بدء التدريب</span></button>
<button style="border:1px solid rgba(129,140,248,.55);border-radius:15px;padding:15px;color:#e0e7ff;background:rgba(30,27,75,.5);font-size:18px;font-weight:700"><span style="color:#38bdf8">❚❚</span> Pause<br><span style="font-size:13px;font-weight:400;color:#a5b4fc">إيقاف مؤقت</span></button>
</div>
<div style="text-align:center;font-size:12px;color:#94a3b8">⟳ Auto-save checkpoint • كل 100 خطوة</div>
</div>`,
agents:`<div style="box-sizing:border-box;width:100%;padding:10px;background:radial-gradient(600px 300px at 15% 0%,rgba(124,58,237,.28),transparent 60%),radial-gradient(600px 320px at 90% 12%,rgba(37,99,235,.25),transparent 60%),linear-gradient(180deg,#05071a,#03040f);color:#f4f6ff;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;overflow:hidden">
<div style="display:grid;grid-template-columns:.72fr .72fr .9fr .72fr 1.7fr;gap:6px;align-items:center;background:linear-gradient(180deg,rgba(20,24,58,.92),rgba(8,10,32,.96));border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:12px 12px 10px;box-shadow:0 0 22px rgba(79,70,229,.22),inset 0 1px 0 rgba(255,255,255,.06)">
<div><div style="font-size:26px;font-weight:800;line-height:1;color:#38bdf8;text-shadow:0 0 14px rgba(56,189,248,.8)">11</div><div style="font-size:11px;margin-top:5px;color:#e7eaff">Total Agents</div><div style="font-size:10px;color:#9aa7d8">إجمالي الوكلاء</div></div>
<div><div style="font-size:26px;font-weight:800;line-height:1;color:#22c55e;text-shadow:0 0 14px rgba(34,197,94,.8)">3</div><div style="font-size:11px;margin-top:5px;color:#e7eaff">Active الآن</div><div style="font-size:10px;color:#9aa7d8">نشط</div></div>
<div><div style="font-size:26px;font-weight:800;line-height:1;color:#a855f7;text-shadow:0 0 14px rgba(168,85,247,.85)">6</div><div style="font-size:11px;margin-top:5px;color:#e7eaff">Tasks Done</div><div style="font-size:10px;color:#9aa7d8">مهام مكتملة</div></div>
<div><div style="font-size:26px;font-weight:800;line-height:1;color:#f59e0b;text-shadow:0 0 14px rgba(245,158,11,.8)">2</div><div style="font-size:11px;margin-top:5px;color:#e7eaff">In Queue</div><div style="font-size:10px;color:#9aa7d8">في الانتظار</div></div>
<div style="padding-left:8px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px"><span style="font-size:10px;color:#c7cdf5">التقدم العام</span><b style="font-size:13px;color:#fff">68%</b></div><div style="height:8px;border-radius:99px;background:rgba(100,116,199,.28);margin:7px 0 6px;overflow:hidden"><div style="width:68%;height:100%;border-radius:99px;background:linear-gradient(90deg,#7c3aed,#6366f1,#38bdf8);box-shadow:0 0 14px rgba(99,102,241,.95)"></div></div><div style="font-size:11px;color:#dbe2ff;text-align:right">Overall Progress</div></div>
</div>

<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:9px;margin-top:10px">
<div style="position:relative;text-align:center;border-radius:16px;padding:16px 8px 14px;background:radial-gradient(180px 120px at 50% 0%,rgba(168,85,247,.34),transparent 70%),linear-gradient(180deg,rgba(30,20,72,.96),rgba(9,10,34,.98));border:1px solid rgba(168,85,247,.75);box-shadow:0 0 20px rgba(147,51,234,.38),inset 0 1px 0 rgba(255,255,255,.08)"><span style="position:absolute;right:10px;top:8px;color:#a5b4fc;font-size:14px">⌄</span><div style="position:relative;width:66px;height:66px;margin:0 auto;border-radius:50%;display:grid;place-items:center;font-size:30px;color:#e9d5ff;background:radial-gradient(circle at 35% 30%,#c084fc,#7e22ce 58%,#3b0764);border:2px solid #c084fc;box-shadow:0 0 24px rgba(192,132,252,.85)">▦<span style="position:absolute;right:1px;bottom:3px;width:13px;height:13px;border-radius:50%;background:#22c55e;border:2px solid #160b33;box-shadow:0 0 10px #22c55e"></span></div><div style="font-size:19px;font-weight:800;margin-top:11px">Planner</div><div style="font-size:12px;color:#c7cdf5;margin-top:1px">المخطط</div><div style="display:inline-flex;align-items:center;gap:5px;margin-top:9px;padding:4px 11px;border-radius:99px;background:rgba(34,197,94,.13);border:1px solid rgba(34,197,94,.55);color:#86efac;font-size:11px"><span style="width:7px;height:7px;border-radius:50%;background:#22c55e;box-shadow:0 0 8px #22c55e"></span>Active نشط</div><div style="height:1px;background:linear-gradient(90deg,transparent,rgba(148,163,255,.45),transparent);margin:13px 2px 10px"></div><div style="font-size:12px;color:#eef1ff">Plan • Break down</div><div style="font-size:11px;color:#9aa7d8;margin-top:3px">يخطط ويقسم المهام</div></div>

<div style="position:relative;text-align:center;border-radius:16px;padding:16px 8px 14px;background:radial-gradient(180px 120px at 50% 0%,rgba(34,211,238,.28),transparent 70%),linear-gradient(180deg,rgba(10,42,72,.96),rgba(7,12,38,.98));border:1px solid rgba(56,189,248,.7);box-shadow:0 0 20px rgba(14,165,233,.34),inset 0 1px 0 rgba(255,255,255,.08)"><span style="position:absolute;right:10px;top:8px;color:#a5b4fc;font-size:14px">⌄</span><div style="position:relative;width:66px;height:66px;margin:0 auto;border-radius:50%;display:grid;place-items:center;font-size:23px;font-weight:800;color:#ecfeff;background:radial-gradient(circle at 35% 30%,#67e8f9,#0891b2 58%,#164e63);border:2px solid #67e8f9;box-shadow:0 0 24px rgba(103,232,249,.8)">&lt;/&gt;<span style="position:absolute;right:1px;bottom:3px;width:13px;height:13px;border-radius:50%;background:#22c55e;border:2px solid #082f3a;box-shadow:0 0 10px #22c55e"></span></div><div style="font-size:19px;font-weight:800;margin-top:11px">Coder</div><div style="font-size:12px;color:#c7cdf5;margin-top:1px">المبرمج</div><div style="display:inline-flex;align-items:center;gap:5px;margin-top:9px;padding:4px 11px;border-radius:99px;background:rgba(34,197,94,.13);border:1px solid rgba(34,197,94,.55);color:#86efac;font-size:11px"><span style="width:7px;height:7px;border-radius:50%;background:#22c55e;box-shadow:0 0 8px #22c55e"></span>Active نشط</div><div style="height:1px;background:linear-gradient(90deg,transparent,rgba(148,163,255,.45),transparent);margin:13px 2px 10px"></div><div style="font-size:12px;color:#eef1ff">Code • Build • Debug</div><div style="font-size:11px;color:#9aa7d8;margin-top:3px">يكتب ويبني الكود</div></div>

<div style="position:relative;text-align:center;border-radius:16px;padding:16px 8px 14px;background:radial-gradient(180px 120px at 50% 0%,rgba(59,130,246,.34),transparent 70%),linear-gradient(180deg,rgba(18,28,78,.96),rgba(8,10,36,.98));border:1px solid rgba(96,165,250,.72);box-shadow:0 0 20px rgba(59,130,246,.38),inset 0 1px 0 rgba(255,255,255,.08)"><span style="position:absolute;right:10px;top:8px;color:#a5b4fc;font-size:14px">⌄</span><div style="position:relative;width:66px;height:66px;margin:0 auto;border-radius:50%;display:grid;place-items:center;font-size:36px;color:#dbeafe;background:radial-gradient(circle at 35% 30%,#93c5fd,#2563eb 58%,#172554);border:2px solid #93c5fd;box-shadow:0 0 24px rgba(147,197,253,.85)">⌕<span style="position:absolute;right:1px;bottom:3px;width:13px;height:13px;border-radius:50%;background:#38bdf8;border:2px solid #101a44;box-shadow:0 0 10px #38bdf8"></span></div><div style="font-size:19px;font-weight:800;margin-top:11px">Researcher</div><div style="font-size:12px;color:#c7cdf5;margin-top:1px">الباحث</div><div style="display:inline-flex;align-items:center;gap:5px;margin-top:9px;padding:4px 11px;border-radius:99px;background:rgba(56,189,248,.13);border:1px solid rgba(56,189,248,.6);color:#7dd3fc;font-size:11px"><span style="width:7px;height:7px;border-radius:50%;background:#38bdf8;box-shadow:0 0 8px #38bdf8"></span>Running يعمل</div><div style="height:1px;background:linear-gradient(90deg,transparent,rgba(148,163,255,.45),transparent);margin:13px 2px 10px"></div><div style="font-size:12px;color:#eef1ff">Search • Analyze</div><div style="font-size:11px;color:#9aa7d8;margin-top:3px">يبحث ويحلل البيانات</div></div>
</div>

<div style="margin-top:10px;border-radius:16px;padding:13px 13px 14px;background:linear-gradient(180deg,rgba(18,21,54,.94),rgba(7,9,30,.97));border:1px solid rgba(99,102,241,.48);box-shadow:0 0 18px rgba(79,70,229,.2)">
<div style="display:flex;align-items:center;gap:10px"><span style="width:36px;height:36px;border-radius:10px;display:grid;place-items:center;font-size:19px;color:#e9d5ff;background:linear-gradient(145deg,#7c3aed,#312e81);border:1px solid rgba(196,181,253,.7);box-shadow:0 0 15px rgba(147,51,234,.65)">⚒</span><b style="font-size:18px">Tools</b><span style="font-size:13px;color:#c7cdf5">الأدوات</span><span style="margin-left:auto;font-size:12px;color:#7dd3fc">Manage إدارة &nbsp;›</span></div>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr 40px;gap:8px;margin-top:12px">
<div style="display:flex;align-items:center;gap:9px;padding:10px 11px;border-radius:12px;background:linear-gradient(145deg,rgba(37,99,235,.34),rgba(15,23,64,.9));border:1px solid #60a5fa;box-shadow:0 0 14px rgba(59,130,246,.45)"><span style="font-size:25px;color:#93c5fd">⌕</span><span><span style="display:block;font-size:15px;font-weight:700">Search</span><span style="display:block;font-size:10px;color:#aeb9e8">بحث</span></span></div>
<div style="display:flex;align-items:center;gap:9px;padding:10px 11px;border-radius:12px;background:rgba(13,18,48,.9);border:1px solid rgba(103,232,249,.55)"><span style="font-size:17px;font-weight:800;color:#67e8f9">&lt;/&gt;</span><span><span style="display:block;font-size:15px;font-weight:700">Code</span><span style="display:block;font-size:10px;color:#aeb9e8">كود</span></span></div>
<div style="display:flex;align-items:center;gap:9px;padding:10px 11px;border-radius:12px;background:rgba(13,18,48,.9);border:1px solid rgba(192,132,252,.55)"><span style="font-size:22px;color:#c084fc">▰</span><span><span style="display:block;font-size:15px;font-weight:700">Files</span><span style="display:block;font-size:10px;color:#aeb9e8">ملفات</span></span></div>
<div style="display:flex;align-items:center;gap:9px;padding:10px 11px;border-radius:12px;background:rgba(13,18,48,.9);border:1px solid rgba(96,165,250,.55)"><span style="font-size:23px;color:#60a5fa">◎</span><span><span style="display:block;font-size:15px;font-weight:700">Web</span><span style="display:block;font-size:10px;color:#aeb9e8">ويب</span></span></div>
<div style="display:grid;place-items:center;border-radius:12px;border:1px dashed rgba(165,180,252,.65);color:#c7d2fe;font-size:22px;background:rgba(20,24,58,.55)">+</div>
</div></div>

<div style="margin-top:10px;border-radius:16px;padding:14px 14px 8px;background:linear-gradient(180deg,rgba(17,20,54,.95),rgba(6,8,28,.98));border:1px solid rgba(99,102,241,.5);box-shadow:0 0 20px rgba(79,70,229,.22)">
<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="width:36px;height:36px;border-radius:10px;display:grid;place-items:center;font-size:18px;color:#dbeafe;background:linear-gradient(145deg,#4f46e5,#1e1b4b);border:1px solid rgba(165,180,252,.7);box-shadow:0 0 15px rgba(99,102,241,.65)">☰</span><b style="font-size:18px">Execution Timeline</b><span style="font-size:13px;color:#c7cdf5">خطوات التنفيذ</span><span style="margin-left:auto;padding:6px 11px;border-radius:10px;border:1px solid rgba(129,140,248,.55);background:rgba(30,27,75,.55);font-size:11px;color:#dbe2ff">5 Steps خطوات &nbsp;◷</span></div>

<div style="display:flex;gap:11px;align-items:stretch;padding:9px 2px"><div style="width:30px;display:flex;flex-direction:column;align-items:center"><span style="width:28px;height:28px;border-radius:50%;display:grid;place-items:center;color:#052e16;background:#22c55e;font-weight:900;box-shadow:0 0 14px rgba(34,197,94,.8)">✓</span><span style="width:2px;flex:1;min-height:34px;background:linear-gradient(#22c55e,#22c55e);box-shadow:0 0 8px rgba(34,197,94,.8)"></span></div><span style="width:50px;height:50px;flex:none;border-radius:12px;display:grid;place-items:center;font-size:23px;color:#86efac;background:rgba(20,83,45,.42);border:1px solid rgba(74,222,128,.65)">▤</span><div style="flex:1;min-width:0"><div style="font-size:16px;font-weight:750">Understand Goal</div><div style="font-size:12px;color:#d7dcff">فهم الهدف</div><div style="font-size:11px;color:#8f9bd0;margin-top:2px">Analyze user request • تحليل طلب المستخدم</div></div><span style="align-self:center;padding:7px 13px;border-radius:10px;color:#86efac;background:rgba(34,197,94,.12);border:1px solid rgba(74,222,128,.65);font-size:12px;white-space:nowrap">✓ Done تم</span></div>

<div style="display:flex;gap:11px;align-items:stretch;padding:9px 2px"><div style="width:30px;display:flex;flex-direction:column;align-items:center"><span style="width:28px;height:28px;border-radius:50%;display:grid;place-items:center;color:#052e16;background:#22c55e;font-weight:900;box-shadow:0 0 14px rgba(34,197,94,.8)">✓</span><span style="width:2px;flex:1;min-height:34px;background:linear-gradient(#22c55e,#818cf8);box-shadow:0 0 8px rgba(99,102,241,.8)"></span></div><span style="width:50px;height:50px;flex:none;border-radius:12px;display:grid;place-items:center;font-size:23px;color:#c4b5fd;background:rgba(76,29,149,.42);border:1px solid rgba(167,139,250,.7)">◇</span><div style="flex:1;min-width:0"><div style="font-size:16px;font-weight:750">Create Plan</div><div style="font-size:12px;color:#d7dcff">إنشاء الخطة</div><div style="font-size:11px;color:#8f9bd0;margin-top:2px">Planner • 6 subtasks • المخطط • 6 مهام فرعية</div></div><span style="align-self:center;padding:7px 13px;border-radius:10px;color:#86efac;background:rgba(34,197,94,.12);border:1px solid rgba(74,222,128,.65);font-size:12px;white-space:nowrap">✓ Done تم</span></div>

<div style="display:flex;gap:11px;align-items:stretch;padding:11px 10px;margin:2px -4px;border-radius:14px;background:linear-gradient(90deg,rgba(76,29,149,.48),rgba(30,58,138,.42));border:1px solid #818cf8;box-shadow:0 0 20px rgba(99,102,241,.65),inset 0 0 24px rgba(79,70,229,.22)"><div style="width:30px;display:flex;flex-direction:column;align-items:center"><span style="width:30px;height:30px;border-radius:50%;display:grid;place-items:center;color:#fff;font-size:19px;background:radial-gradient(circle,#a855f7,#4c1d95);border:2px solid #c4b5fd;box-shadow:0 0 18px rgba(192,132,252,.95)">✦</span><span style="width:2px;flex:1;min-height:34px;background:linear-gradient(#a855f7,rgba(99,102,241,.35));box-shadow:0 0 8px rgba(168,85,247,.8)"></span></div><span style="width:52px;height:52px;flex:none;border-radius:13px;display:grid;place-items:center;font-size:30px;color:#bfdbfe;background:linear-gradient(145deg,#2563eb,#172554);border:1px solid #93c5fd;box-shadow:0 0 18px rgba(96,165,250,.8)">⌕</span><div style="flex:1;min-width:0"><div style="font-size:17px;font-weight:800">Research &amp; Gather</div><div style="font-size:12px;color:#e0e7ff">البحث والجمع</div><div style="font-size:11px;color:#aeb9e8;margin-top:2px">Researcher • Sources: 8 • الباحث • 8 مصادر</div></div><span style="align-self:center;padding:9px 15px;border-radius:12px;color:#e0f2fe;background:linear-gradient(145deg,rgba(124,58,237,.65),rgba(37,99,235,.55));border:1px solid #a5b4fc;box-shadow:0 0 16px rgba(129,140,248,.75);font-size:13px;white-space:nowrap">✦ Running يعمل الآن</span></div>

<div style="display:flex;gap:11px;align-items:stretch;padding:10px 2px"><div style="width:30px;display:flex;flex-direction:column;align-items:center"><span style="width:28px;height:28px;border-radius:50%;display:grid;place-items:center;color:#aeb9e8;border:1px solid rgba(148,163,255,.55);background:rgba(20,24,58,.8);font-size:13px">4</span><span style="width:2px;flex:1;min-height:32px;background:rgba(100,116,199,.4)"></span></div><span style="width:50px;height:50px;flex:none;border-radius:12px;display:grid;place-items:center;font-size:18px;font-weight:800;color:#c4b5fd;background:rgba(46,16,101,.42);border:1px solid rgba(167,139,250,.55)">&lt;/&gt;</span><div style="flex:1;min-width:0"><div style="font-size:16px;font-weight:750">Write Code</div><div style="font-size:12px;color:#d7dcff">كتابة الكود</div><div style="font-size:11px;color:#8f9bd0;margin-top:2px">Coder • Generate files • المبرمج • إنشاء الملفات</div></div><span style="align-self:center;padding:7px 13px;border-radius:10px;color:#c7cdf5;background:rgba(30,34,72,.55);border:1px solid rgba(129,140,248,.45);font-size:12px;white-space:nowrap">◷ Waiting في الانتظار</span></div>

<div style="display:flex;gap:11px;align-items:stretch;padding:10px 2px 12px"><div style="width:30px;display:flex;flex-direction:column;align-items:center"><span style="width:28px;height:28px;border-radius:50%;display:grid;place-items:center;color:#aeb9e8;border:1px solid rgba(148,163,255,.55);background:rgba(20,24,58,.8);font-size:13px">5</span></div><span style="width:50px;height:50px;flex:none;border-radius:12px;display:grid;place-items:center;font-size:23px;color:#a5b4fc;background:rgba(30,27,75,.5);border:1px solid rgba(129,140,248,.55)">✓</span><div style="flex:1;min-width:0"><div style="font-size:16px;font-weight:750">Test &amp; Review</div><div style="font-size:12px;color:#d7dcff">الاختبار والمراجعة</div><div style="font-size:11px;color:#8f9bd0;margin-top:2px">Validate output • التحقق من النتائج</div></div><span style="align-self:center;padding:7px 13px;border-radius:10px;color:#c7cdf5;background:rgba(30,34,72,.55);border:1px solid rgba(129,140,248,.45);font-size:12px;white-space:nowrap">▦ Waiting في الانتظار</span></div>
</div>

<div style="margin-top:10px;border-radius:16px;padding:13px 14px 7px;background:linear-gradient(180deg,rgba(17,20,54,.95),rgba(6,8,28,.98));border:1px solid rgba(99,102,241,.5);box-shadow:0 0 20px rgba(79,70,229,.2)">
<div style="display:flex;align-items:center;gap:10px"><span style="width:36px;height:36px;border-radius:10px;display:grid;place-items:center;font-size:19px;color:#e9d5ff;background:linear-gradient(145deg,#7c3aed,#312e81);border:1px solid rgba(196,181,253,.7);box-shadow:0 0 15px rgba(147,51,234,.6)">☑</span><b style="font-size:18px">Tasks</b><span style="font-size:13px;color:#c7cdf5">المهام</span><span style="margin-left:auto;font-size:13px;color:#7dd3fc">3 / 5</span><span style="width:72px;height:7px;border-radius:99px;background:rgba(100,116,199,.3);overflow:hidden;display:inline-block"><span style="display:block;width:60%;height:100%;background:linear-gradient(90deg,#7c3aed,#38bdf8);box-shadow:0 0 10px rgba(99,102,241,.9)"></span></span><span style="font-size:12px;color:#7dd3fc">View All عرض الكل ›</span></div>
<div style="display:flex;align-items:center;gap:11px;padding:11px 2px;border-bottom:1px solid rgba(100,116,199,.24)"><span style="width:23px;height:23px;border-radius:6px;display:grid;place-items:center;background:#16a34a;color:#fff;font-weight:900;box-shadow:0 0 11px rgba(34,197,94,.65)">✓</span><div style="flex:1"><div style="font-size:14px">Design API structure</div><div style="font-size:11px;color:#8f9bd0">تصميم هيكل الـ API</div></div><span style="padding:4px 10px;border-radius:8px;font-size:11px;color:#d8b4fe;background:rgba(126,34,206,.22);border:1px solid rgba(192,132,252,.55)">Planner</span><span style="width:27px;height:27px;border-radius:8px;display:grid;place-items:center;color:#86efac;background:rgba(34,197,94,.14);border:1px solid rgba(74,222,128,.55)">✓</span></div>
<div style="display:flex;align-items:center;gap:11px;padding:11px 2px;border-bottom:1px solid rgba(100,116,199,.24)"><span style="width:23px;height:23px;display:grid;place-items:center;color:#38bdf8;font-size:20px;text-shadow:0 0 11px rgba(56,189,248,.9)">✦</span><div style="flex:1"><div style="font-size:14px">Implement login module</div><div style="font-size:11px;color:#8f9bd0">تنفيذ وحدة تسجيل الدخول</div></div><span style="padding:4px 10px;border-radius:8px;font-size:11px;color:#7dd3fc;background:rgba(2,132,199,.2);border:1px solid rgba(56,189,248,.55)">Coder</span><span style="padding:5px 11px;border-radius:8px;font-size:11px;color:#67e8f9;background:rgba(8,145,178,.16);border:1px solid rgba(103,232,249,.55)">In Progress قيد التنفيذ</span></div>
<div style="display:flex;align-items:center;gap:11px;padding:11px 2px;border-bottom:1px solid rgba(100,116,199,.24)"><span style="width:21px;height:21px;border-radius:50%;border:1.5px solid rgba(165,180,252,.65)"></span><div style="flex:1"><div style="font-size:14px">Collect research sources</div><div style="font-size:11px;color:#8f9bd0">جمع مصادر البحث</div></div><span style="padding:4px 10px;border-radius:8px;font-size:11px;color:#d8b4fe;background:rgba(126,34,206,.22);border:1px solid rgba(192,132,252,.55)">Researcher</span><span style="padding:5px 11px;border-radius:8px;font-size:11px;color:#c7cdf5;background:rgba(30,34,72,.55);border:1px solid rgba(129,140,248,.45)">Pending معلق</span></div>
<div style="display:flex;align-items:center;gap:11px;padding:11px 2px 12px"><span style="width:21px;height:21px;border-radius:6px;border:1.5px solid rgba(165,180,252,.5)"></span><div style="flex:1"><div style="font-size:14px;color:#dbe2ff">Write unit tests</div><div style="font-size:11px;color:#8f9bd0">كتابة اختبارات الوحدة</div></div><span style="padding:4px 10px;border-radius:8px;font-size:11px;color:#7dd3fc;background:rgba(2,132,199,.2);border:1px solid rgba(56,189,248,.55)">Coder</span><span style="padding:5px 11px;border-radius:8px;font-size:11px;color:#c7cdf5;background:rgba(30,34,72,.55);border:1px solid rgba(129,140,248,.45)">Pending معلق</span></div>
</div>
</div>`,
eval:`<div style="box-sizing:border-box;width:100%;padding:10px;background:radial-gradient(620px 300px at 12% 0%,rgba(124,58,237,.3),transparent 60%),radial-gradient(620px 340px at 92% 10%,rgba(37,99,235,.26),transparent 60%),linear-gradient(180deg,#05071a,#03040f);color:#f4f6ff;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;overflow:hidden">
<div style="display:grid;grid-template-columns:1.25fr .95fr 1.05fr 1.15fr;gap:8px">
<div style="display:flex;gap:10px;align-items:center;padding:11px 12px;border-radius:13px;background:linear-gradient(180deg,rgba(20,24,58,.94),rgba(8,10,32,.97));border:1px solid rgba(99,102,241,.5)"><span style="font-size:27px;color:#38bdf8;text-shadow:0 0 13px rgba(56,189,248,.8)">▦</span><span><span style="display:block;font-size:11px;color:#9aa7d8">Dataset</span><b style="font-size:15px">MMLU-Ar v2</b></span></div>
<div style="display:flex;gap:10px;align-items:center;padding:11px 12px;border-radius:13px;background:linear-gradient(180deg,rgba(20,24,58,.94),rgba(8,10,32,.97));border:1px solid rgba(99,102,241,.5)"><span style="font-size:25px;color:#818cf8">▤</span><span><span style="display:block;font-size:11px;color:#9aa7d8">Samples</span><b style="font-size:16px">1,200</b></span></div>
<div style="display:flex;gap:10px;align-items:center;padding:11px 12px;border-radius:13px;background:linear-gradient(180deg,rgba(20,24,58,.94),rgba(8,10,32,.97));border:1px solid rgba(99,102,241,.5)"><span style="font-size:25px;color:#60a5fa">▦</span><span><span style="display:block;font-size:11px;color:#9aa7d8">Date</span><b style="font-size:15px">2025-05-18</b></span></div>
<div style="display:flex;gap:10px;align-items:center;padding:11px 12px;border-radius:13px;background:linear-gradient(180deg,rgba(12,38,44,.94),rgba(7,18,34,.97));border:1px solid rgba(34,197,94,.55);box-shadow:0 0 15px rgba(34,197,94,.18)"><span style="font-size:27px;color:#22c55e;text-shadow:0 0 13px rgba(34,197,94,.85)">⛨</span><span><span style="display:block;font-size:11px;color:#9aa7d8">Status</span><b style="font-size:15px;color:#4ade80">Completed</b> <span style="color:#22c55e">●</span></span></div>
</div>

<div style="margin-top:10px;border-radius:16px;padding:14px;background:linear-gradient(180deg,rgba(18,21,56,.96),rgba(7,9,30,.98));border:1px solid rgba(99,102,241,.55);box-shadow:0 0 20px rgba(79,70,229,.24)">
<div style="display:flex;align-items:center;gap:11px"><span style="width:42px;height:42px;border-radius:12px;display:grid;place-items:center;font-size:22px;color:#e9d5ff;background:linear-gradient(145deg,#7c3aed,#312e81);border:1px solid rgba(196,181,253,.75);box-shadow:0 0 16px rgba(147,51,234,.7)">▥</span><div><div style="font-size:19px;font-weight:800;line-height:1.15">Model Results Comparison</div><div style="font-size:12px;color:#aeb9e8">مقارنة نتائج النماذج</div></div><span style="margin-left:auto;padding:8px 12px;border-radius:10px;border:1px solid rgba(129,140,248,.55);background:rgba(30,27,75,.55);font-size:12px;color:#dbe2ff;white-space:nowrap">Sort: Accuracy &nbsp;⌄</span></div>
<div style="margin-top:13px;border:1px solid rgba(100,116,199,.4);border-radius:13px;overflow:hidden">
<div style="display:grid;grid-template-columns:2.15fr 1fr .72fr .95fr .48fr;gap:8px;align-items:center;padding:10px 13px;background:rgba(13,17,46,.85);color:#dbe2ff"><span style="font-size:13px">Model<br><span style="font-size:11px;color:#9aa7d8">النموذج</span></span><span style="font-size:13px;text-align:center">Accuracy<br><span style="font-size:11px;color:#9aa7d8">الدقة</span></span><span style="font-size:13px;text-align:center">F1<br><span style="font-size:11px;color:#9aa7d8">F1</span></span><span style="font-size:13px;text-align:center">Latency<br><span style="font-size:11px;color:#9aa7d8">زمن الاستجابة</span></span><span></span></div>
<div style="display:grid;grid-template-columns:2.15fr 1fr .72fr .95fr .48fr;gap:8px;align-items:center;padding:12px 13px;background:linear-gradient(90deg,rgba(124,58,237,.5),rgba(37,99,235,.34));border-top:1px solid #818cf8;border-bottom:1px solid #818cf8;box-shadow:inset 0 0 26px rgba(99,102,241,.35),0 0 16px rgba(99,102,241,.45)"><span style="display:flex;align-items:center;gap:9px;min-width:0"><span style="width:38px;height:38px;flex:none;border-radius:10px;display:grid;place-items:center;font-size:23px;font-weight:900;color:#fff;background:linear-gradient(145deg,#a855f7,#4c1d95);border:1px solid #c4b5fd;box-shadow:0 0 15px rgba(168,85,247,.8)">N</span><b style="font-size:16px;white-space:nowrap">Nexora-1.5-7B</b><span style="padding:2px 7px;border-radius:99px;font-size:10px;color:#7dd3fc;border:1px solid rgba(56,189,248,.65);background:rgba(2,132,199,.2)">ours ♛</span></span><b style="text-align:center;font-size:23px;color:#22d3ee;text-shadow:0 0 14px rgba(34,211,238,.8)">92.4% <span style="font-size:12px;color:#4ade80">▲</span></b><span style="text-align:center;font-size:16px">0.924</span><span style="text-align:center;font-size:16px">0.84s <span style="color:#4ade80;font-size:11px">●</span></span><span style="justify-self:center;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font-size:19px;background:radial-gradient(circle at 35% 30%,#fde68a,#b45309 65%,#451a03);border:1px solid #fbbf24;box-shadow:0 0 16px rgba(245,158,11,.75)">🏆</span></div>
<div style="display:grid;grid-template-columns:2.15fr 1fr .72fr .95fr .48fr;gap:8px;align-items:center;padding:11px 13px;background:rgba(10,14,40,.78);border-top:1px solid rgba(100,116,199,.28)"><span style="display:flex;align-items:center;gap:9px"><span style="width:38px;height:38px;flex:none;border-radius:10px;display:grid;place-items:center;font-size:22px;font-weight:900;color:#fff;background:linear-gradient(145deg,#38bdf8,#1d4ed8);border:1px solid rgba(147,197,253,.7)">L</span><b style="font-size:16px">Llama-3-8B</b></span><b style="text-align:center;font-size:19px">88.1%</b><span style="text-align:center;font-size:15px;color:#dbe2ff">0.881</span><span style="text-align:center;font-size:15px">1.12s</span><span style="text-align:center;color:#7dd3fc;font-weight:700">#2</span></div>
<div style="display:grid;grid-template-columns:2.15fr 1fr .72fr .95fr .48fr;gap:8px;align-items:center;padding:11px 13px;background:rgba(10,14,40,.62);border-top:1px solid rgba(100,116,199,.28)"><span style="display:flex;align-items:center;gap:9px"><span style="width:38px;height:38px;flex:none;border-radius:10px;display:grid;place-items:center;font-size:21px;font-weight:900;color:#fdba74;background:linear-gradient(145deg,#431407,#7c2d12);border:1px solid rgba(251,146,60,.65)">M</span><b style="font-size:16px">Mistral-7B</b></span><b style="text-align:center;font-size:19px">85.6%</b><span style="text-align:center;font-size:15px;color:#dbe2ff">0.856</span><span style="text-align:center;font-size:15px">0.97s</span><span style="text-align:center;color:#7dd3fc;font-weight:700">#3</span></div>
</div></div>

<div style="margin-top:10px;border-radius:16px;padding:14px;background:linear-gradient(180deg,rgba(18,21,56,.96),rgba(7,9,30,.98));border:1px solid rgba(99,102,241,.55);box-shadow:0 0 20px rgba(79,70,229,.22)">
<div style="display:flex;align-items:center;gap:11px"><span style="width:42px;height:42px;border-radius:12px;display:grid;place-items:center;font-size:22px;color:#a5f3fc;background:linear-gradient(145deg,#155e75,#172554);border:1px solid rgba(103,232,249,.7);box-shadow:0 0 16px rgba(34,211,238,.5)">◉</span><div><div style="font-size:19px;font-weight:800;line-height:1.15">Quality Metrics</div><div style="font-size:12px;color:#aeb9e8">مقاييس الجودة</div></div><span style="margin-left:auto;padding:8px 12px;border-radius:10px;border:1px solid rgba(129,140,248,.55);background:rgba(30,27,75,.55);font-size:12px;color:#7dd3fc;white-space:nowrap">Nexora-1.5-7B &nbsp;⌄</span></div>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:9px;margin-top:13px">
<div style="text-align:center;padding:13px 6px 12px;border-radius:14px;background:radial-gradient(150px 110px at 50% 45%,rgba(34,211,238,.18),transparent 70%),rgba(10,14,40,.85);border:1px solid rgba(56,189,248,.5)"><div style="font-size:15px;font-weight:750">Accuracy</div><div style="font-size:11px;color:#9aa7d8">الدقة</div><div style="width:96px;height:96px;margin:11px auto 9px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(#22d3ee 0 92.4%,rgba(71,85,160,.32) 92.4% 100%);box-shadow:0 0 20px rgba(34,211,238,.55)"><div style="width:76px;height:76px;border-radius:50%;display:grid;place-items:center;background:#070b22;font-size:21px;font-weight:850">92.4%</div></div><div style="font-size:11px;color:#4ade80">▲ +3.1% <span style="color:#9aa7d8">vs base</span></div></div>
<div style="text-align:center;padding:13px 6px 12px;border-radius:14px;background:radial-gradient(150px 110px at 50% 45%,rgba(168,85,247,.2),transparent 70%),rgba(10,14,40,.85);border:1px solid rgba(192,132,252,.5)"><div style="font-size:15px;font-weight:750">Precision</div><div style="font-size:11px;color:#9aa7d8">الدقة الدقيقة</div><div style="width:96px;height:96px;margin:11px auto 9px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(#a855f7 0 90.1%,rgba(71,85,160,.32) 90.1% 100%);box-shadow:0 0 20px rgba(168,85,247,.55)"><div style="width:76px;height:76px;border-radius:50%;display:grid;place-items:center;background:#070b22;font-size:21px;font-weight:850">90.1%</div></div><div style="font-size:11px;color:#4ade80">▲ +2.4%</div></div>
<div style="text-align:center;padding:13px 6px 12px;border-radius:14px;background:radial-gradient(150px 110px at 50% 45%,rgba(59,130,246,.2),transparent 70%),rgba(10,14,40,.85);border:1px solid rgba(96,165,250,.5)"><div style="font-size:15px;font-weight:750">Recall</div><div style="font-size:11px;color:#9aa7d8">الاستدعاء</div><div style="width:96px;height:96px;margin:11px auto 9px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(#38bdf8 0 89.6%,rgba(71,85,160,.32) 89.6% 100%);box-shadow:0 0 20px rgba(56,189,248,.55)"><div style="width:76px;height:76px;border-radius:50%;display:grid;place-items:center;background:#070b22;font-size:21px;font-weight:850">89.6%</div></div><div style="font-size:11px;color:#4ade80">▲ +2.8%</div></div>
<div style="text-align:center;padding:13px 6px 12px;border-radius:14px;background:radial-gradient(150px 110px at 50% 45%,rgba(217,70,239,.2),transparent 70%),rgba(10,14,40,.85);border:1px solid rgba(232,121,249,.5)"><div style="font-size:15px;font-weight:750">F1 Score</div><div style="font-size:11px;color:#9aa7d8">درجة F1</div><div style="width:96px;height:96px;margin:11px auto 9px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(#d946ef 0 92.4%,rgba(71,85,160,.32) 92.4% 100%);box-shadow:0 0 20px rgba(217,70,239,.55)"><div style="width:76px;height:76px;border-radius:50%;display:grid;place-items:center;background:#070b22;font-size:21px;font-weight:850">0.924</div></div><div style="font-size:11px;color:#4ade80">▲ +3.0%</div></div>
</div></div>

<div style="margin-top:10px;border-radius:16px;padding:14px 14px 12px;background:linear-gradient(180deg,rgba(18,21,56,.96),rgba(7,9,30,.98));border:1px solid rgba(99,102,241,.55);box-shadow:0 0 20px rgba(79,70,229,.22)">
<div style="display:flex;align-items:center;gap:11px"><span style="width:42px;height:42px;border-radius:12px;display:grid;place-items:center;font-size:22px;color:#bfdbfe;background:linear-gradient(145deg,#2563eb,#312e81);border:1px solid rgba(147,197,253,.7);box-shadow:0 0 16px rgba(59,130,246,.55)">▥</span><div><div style="font-size:19px;font-weight:800;line-height:1.15">Comparison Chart</div><div style="font-size:12px;color:#aeb9e8">رسوم أعمدة</div></div><span style="margin-left:auto;font-size:12px;color:#dbe2ff;white-space:nowrap"><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:#22d3ee;box-shadow:0 0 9px rgba(34,211,238,.8)"></span> Accuracy الدقة &nbsp;&nbsp;<span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:#a855f7;box-shadow:0 0 9px rgba(168,85,247,.8)"></span> F1 &nbsp; ⛶</span></div>
<div style="display:flex;gap:8px;margin-top:14px">
<div style="width:34px;height:178px;display:flex;flex-direction:column;justify-content:space-between;text-align:right;font-size:10px;color:#8f9bd0;padding:2px 0 18px"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div>
<div style="flex:1;position:relative;height:196px;border-bottom:1px solid rgba(129,140,248,.55);background:repeating-linear-gradient(180deg,rgba(100,116,199,.2) 0 1px,transparent 1px 40px)">
<div style="position:absolute;left:4%;bottom:18px;width:27%;display:flex;gap:7px;align-items:flex-end;justify-content:center"><span style="width:42%;text-align:center"><b style="display:block;font-size:12px;color:#e0f2fe;margin-bottom:4px">92.4%</b><span style="display:block;height:142px;border-radius:7px 7px 0 0;background:linear-gradient(180deg,#67e8f9,#0284c7);box-shadow:0 0 17px rgba(34,211,238,.65)"></span></span><span style="width:42%;text-align:center"><b style="display:block;font-size:12px;color:#f3e8ff;margin-bottom:4px">0.924</b><span style="display:block;height:142px;border-radius:7px 7px 0 0;background:linear-gradient(180deg,#c084fc,#7e22ce);box-shadow:0 0 17px rgba(168,85,247,.65)"></span></span></div>
<div style="position:absolute;left:36.5%;bottom:18px;width:27%;display:flex;gap:7px;align-items:flex-end;justify-content:center"><span style="width:42%;text-align:center"><b style="display:block;font-size:12px;color:#e0f2fe;margin-bottom:4px">88.1%</b><span style="display:block;height:135px;border-radius:7px 7px 0 0;background:linear-gradient(180deg,#67e8f9,#0284c7);box-shadow:0 0 15px rgba(34,211,238,.5)"></span></span><span style="width:42%;text-align:center"><b style="display:block;font-size:12px;color:#f3e8ff;margin-bottom:4px">0.881</b><span style="display:block;height:135px;border-radius:7px 7px 0 0;background:linear-gradient(180deg,#c084fc,#7e22ce);box-shadow:0 0 15px rgba(168,85,247,.5)"></span></span></div>
<div style="position:absolute;left:69%;bottom:18px;width:27%;display:flex;gap:7px;align-items:flex-end;justify-content:center"><span style="width:42%;text-align:center"><b style="display:block;font-size:12px;color:#e0f2fe;margin-bottom:4px">85.6%</b><span style="display:block;height:131px;border-radius:7px 7px 0 0;background:linear-gradient(180deg,#67e8f9,#0284c7);box-shadow:0 0 15px rgba(34,211,238,.5)"></span></span><span style="width:42%;text-align:center"><b style="display:block;font-size:12px;color:#f3e8ff;margin-bottom:4px">0.856</b><span style="display:block;height:131px;border-radius:7px 7px 0 0;background:linear-gradient(180deg,#c084fc,#7e22ce);box-shadow:0 0 15px rgba(168,85,247,.5)"></span></span></div>
</div></div>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr;margin-left:42px;margin-top:7px;text-align:center;font-size:12px;color:#dbe2ff"><span>Nexora-1.5-7B</span><span>Llama-3-8B</span><span>Mistral-7B</span></div>
</div>

<div style="margin-top:10px;display:flex;align-items:center;gap:16px;border-radius:16px;padding:16px;background:radial-gradient(260px 150px at 8% 50%,rgba(245,158,11,.3),transparent 65%),linear-gradient(90deg,rgba(49,24,82,.96),rgba(12,20,64,.97));border:1px solid rgba(245,158,11,.75);box-shadow:0 0 24px rgba(245,158,11,.28),0 0 22px rgba(99,102,241,.35)">
<div style="width:92px;height:92px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:46px;background:radial-gradient(circle at 38% 30%,#fef3c7,#f59e0b 48%,#92400e 78%,#451a03);border:3px solid #fbbf24;box-shadow:0 0 30px rgba(245,158,11,.85),inset 0 0 22px rgba(255,255,255,.35)">🏆</div>
<div style="flex:1;min-width:0"><div style="font-size:17px;font-weight:800;color:#fbbf24">Best Model <span style="font-size:14px">أفضل نموذج</span></div><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:4px"><b style="font-size:29px;letter-spacing:-.4px">Nexora-1.5-7B</b><span style="padding:4px 10px;border-radius:99px;font-size:11px;color:#7dd3fc;border:1px solid rgba(56,189,248,.65);background:rgba(2,132,199,.18)">✓ Recommended موصى به</span></div><div style="font-size:13px;color:#dbe2ff;margin-top:6px">Highest Accuracy &amp; F1 with lowest latency.</div><div style="font-size:11px;color:#9aa7d8;margin-top:2px">الأعلى دقة مع أقل زمن استجابة F1.</div></div>
<div style="flex:none;text-align:left;padding-left:15px;border-left:1px solid rgba(245,158,11,.35)"><div style="font-size:21px;font-weight:850;color:#22d3ee">92.4%</div><div style="font-size:10px;color:#9aa7d8">Accuracy</div><div style="font-size:19px;font-weight:850;color:#e879f9;margin-top:7px">0.924</div><div style="font-size:10px;color:#9aa7d8">F1 Score</div><div style="font-size:18px;font-weight:800;margin-top:7px">0.84s</div><div style="font-size:10px;color:#9aa7d8">Latency</div></div>
<span style="width:30px;height:30px;flex:none;border-radius:50%;display:grid;place-items:center;color:#fbbf24;border:1px solid rgba(245,158,11,.65);background:rgba(69,26,3,.45)">›</span>
</div>

<div style="margin-top:10px;display:grid;grid-template-columns:1.25fr 1fr;gap:0;border-radius:14px;overflow:hidden;background:linear-gradient(180deg,rgba(18,21,56,.96),rgba(7,9,30,.98));border:1px solid rgba(99,102,241,.55)">
<div style="display:flex;gap:11px;align-items:center;padding:12px 14px;border-right:1px solid rgba(100,116,199,.35)"><span style="width:38px;height:38px;flex:none;border-radius:11px;display:grid;place-items:center;font-size:20px;color:#fde68a;background:rgba(120,53,15,.42);border:1px solid rgba(251,191,36,.6);box-shadow:0 0 14px rgba(245,158,11,.45)">💡</span><div><div style="font-size:11px;color:#7dd3fc;font-weight:700">Insight</div><div style="font-size:13px">Strongest on reasoning &amp; Arabic tasks.</div><div style="font-size:11px;color:#9aa7d8">الأقوى في الاستدلال والمهام العربية.</div></div></div>
<div style="display:flex;gap:11px;align-items:center;padding:12px 14px"><span style="width:38px;height:38px;flex:none;border-radius:11px;display:grid;place-items:center;font-size:20px;color:#93c5fd;background:rgba(30,58,138,.45);border:1px solid rgba(96,165,250,.65);box-shadow:0 0 14px rgba(59,130,246,.5)">⛨</span><div style="flex:1"><div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:12px">Reliability <span style="font-size:10px;color:#9aa7d8">موثوقية</span></span><b style="font-size:15px">9.2 / 10</b></div><div style="height:7px;border-radius:99px;background:rgba(100,116,199,.3);margin-top:7px;overflow:hidden"><div style="width:92%;height:100%;border-radius:99px;background:linear-gradient(90deg,#7c3aed,#38bdf8);box-shadow:0 0 12px rgba(99,102,241,.9)"></div></div></div></div>
</div>
</div>`,
mlops: `<div style="--c:linear-gradient(145deg,rgba(24,18,66,.97),rgba(5,8,30,.98));--b:rgba(124,92,255,.48);--m:#aaa0d8;font-family:Inter,system-ui,Arial,sans-serif;color:#f2f0ff;background:radial-gradient(600px 300px at 90% 0,rgba(124,58,237,.35),transparent 60%),radial-gradient(500px 260px at 0 40%,rgba(37,99,235,.22),transparent 60%),#04051a;padding:14px;display:grid;gap:12px;box-sizing:border-box">
<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:18px;box-shadow:0 0 28px rgba(124,58,237,.25)">
<div style="display:flex;gap:14px;align-items:flex-start"><div style="width:64px;height:64px;flex:0 0 64px;border-radius:16px;background:linear-gradient(145deg,#4c1d95,#1d4ed8);border:1px solid #8b5cf6;display:grid;place-items:center;font-size:32px;box-shadow:0 0 22px rgba(139,92,246,.65)">🚀</div>
<div style="flex:1;min-width:0"><div style="font-size:30px;font-weight:800;line-height:1.1">Model Deployment</div><div style="color:#c4b5fd;font-size:15px;margin-top:2px">نشر النماذج</div><div style="color:var(--m);font-size:13px;margin-top:7px">Production • prod-us-east • Kubernetes</div></div>
<div style="border:1px solid #22c55e;color:#4ade80;background:rgba(34,197,94,.12);border-radius:10px;padding:7px 12px;font-weight:700;white-space:nowrap">● Live <span style="font-size:12px">مباشر</span></div></div>
<div style="margin-top:16px;border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:13px 15px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:rgba(10,12,42,.65)">
<span style="width:38px;height:38px;border-radius:10px;border:1px solid #2563eb;display:grid;place-items:center;color:#38bdf8;font-size:19px">◉</span>
<b style="font-size:19px">vision-model</b><span style="background:#312e81;border:1px solid #6366f1;color:#c7d2fe;border-radius:8px;padding:3px 9px;font-weight:700">v2.4</span>
<span style="margin-left:auto;text-align:right;color:var(--m);font-size:12px">◷ Updated 2 min ago<br>آخر تحديث قبل دقيقتين</span>
<span style="color:#dbeafe;font-weight:600">◎ us-east-1</span></div>
<div style="margin-top:13px;background:linear-gradient(90deg,#6d28d9,#2563eb);border-radius:14px;padding:16px;text-align:center;font-size:21px;font-weight:800;box-shadow:0 0 24px rgba(99,102,241,.55);position:relative">☁ Deploy <span style="font-size:16px">نشر</span><span style="position:absolute;right:18px;opacity:.8">›</span></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px;margin-bottom:13px"><span style="width:38px;height:38px;border-radius:11px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center;color:#c4b5fd">▦</span><b style="font-size:22px">Versions</b><span style="color:#c4b5fd">النسخ</span><span style="margin-left:auto;color:#a5b4fc;font-size:13px">View all &nbsp; عرض الكل ›</span></div>
<div style="border:1px solid #6d28d9;border-left:4px solid #a78bfa;border-radius:14px;padding:13px 15px;background:linear-gradient(90deg,rgba(76,29,149,.55),rgba(30,27,75,.35))">
<div style="display:flex;align-items:center;gap:10px"><b style="border:1px solid #6366f1;border-radius:8px;padding:3px 10px">v2.4</b><span style="margin-left:auto;border:1px solid #22c55e;color:#4ade80;border-radius:9px;padding:5px 11px;font-weight:700;background:rgba(34,197,94,.1)">● Live مباشر</span><span style="color:var(--m)">•••</span></div>
<div style="color:var(--m);font-size:13px;margin:7px 0 9px">Apr 28, 2026 • 96% traffic</div>
<div style="height:8px;border-radius:99px;background:#1e1b4b"><div style="width:96%;height:100%;border-radius:99px;background:linear-gradient(90deg,#7c3aed,#38bdf8);box-shadow:0 0 12px #38bdf8"></div></div></div>
<div style="border:1px solid rgba(99,102,241,.35);border-radius:14px;padding:13px 15px;margin-top:10px">
<div style="display:flex;align-items:center;gap:10px"><b style="border:1px solid #475569;border-radius:8px;padding:3px 10px">v2.3</b><span style="margin-left:auto;border:1px solid #475569;color:#cbd5e1;border-radius:9px;padding:5px 11px">Standby احتياطي</span><span style="color:var(--m)">•••</span></div>
<div style="color:var(--m);font-size:13px;margin:7px 0 9px">Apr 12, 2026 • 4% traffic</div>
<div style="height:8px;border-radius:99px;background:#1e1b4b"><div style="width:22%;height:100%;border-radius:99px;background:#2563eb"></div></div></div>
<div style="border:1px solid rgba(99,102,241,.35);border-radius:14px;padding:13px 15px;margin-top:10px">
<div style="display:flex;align-items:center;gap:10px"><b style="border:1px solid #475569;border-radius:8px;padding:3px 10px">v2.2</b><span style="margin-left:auto;border:1px solid #475569;color:#cbd5e1;border-radius:9px;padding:5px 11px">Archived مؤرشف</span><span style="color:var(--m)">•••</span></div>
<div style="color:var(--m);font-size:13px;margin:7px 0 9px">Mar 30, 2026 • 0% traffic</div>
<div style="height:8px;border-radius:99px;background:#1e1b4b"></div></div></div>

<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px;min-width:0">
<div style="display:flex;gap:10px;align-items:flex-start"><span style="width:38px;height:38px;border-radius:11px;background:#172554;border:1px solid #2563eb;display:grid;place-items:center;color:#38bdf8">∿</span>
<div><b style="font-size:19px">Latency</b><div style="color:var(--m);font-size:12px">زمن الاستجابة</div></div>
<span style="margin-left:auto;border:1px solid #475569;border-radius:9px;padding:5px 10px;color:#cbd5e1;font-size:13px">24h ⌄</span></div>
<div style="margin-top:14px;display:flex;align-items:center;gap:9px"><span style="font-size:36px;font-weight:800">128</span><span style="color:#cbd5e1;font-size:18px">ms</span><span style="background:rgba(34,197,94,.16);color:#4ade80;border-radius:8px;padding:4px 8px;font-weight:700;font-size:13px">↓ -12%</span></div>
<div style="color:var(--m);font-size:12px">P95 • 24h Avg<br>متوسط ٢٤ ساعة <span style="float:right;color:#38bdf8">● P95</span></div>
<svg viewBox="0 0 300 110" style="width:100%;height:105px;margin-top:6px"><defs><linearGradient id="mlg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c3aed" stop-opacity=".55"/><stop offset="1" stop-color="#7c3aed" stop-opacity="0"/></linearGradient></defs>
<g stroke="#312e81" stroke-dasharray="3 4"><line x1="28" y1="18" x2="300" y2="18"/><line x1="28" y1="52" x2="300" y2="52"/><line x1="28" y1="86" x2="300" y2="86"/></g>
<g fill="#8f86c2" font-size="10"><text x="0" y="21">200</text><text x="4" y="55">150</text><text x="4" y="89">100</text></g>
<path d="M28,72 C55,38 72,66 95,42 C118,20 132,58 155,50 C178,42 190,66 212,44 C235,24 250,58 272,40 L296,34 L296,100 L28,100 Z" fill="url(#mlg)"/>
<path d="M28,72 C55,38 72,66 95,42 C118,20 132,58 155,50 C178,42 190,66 212,44 C235,24 250,58 272,40 L296,34" fill="none" stroke="#38bdf8" stroke-width="2.5"/>
<circle cx="296" cy="34" r="4" fill="#67e8f9"/></svg>
<div style="display:flex;justify-content:space-between;color:var(--m);font-size:11px;padding-left:26px"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>Now</span></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px;min-width:0">
<div style="display:flex;gap:10px;align-items:flex-start"><span style="width:38px;height:38px;border-radius:11px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center;color:#c4b5fd">▥</span>
<div><b style="font-size:19px">Data Drift</b><div style="color:var(--m);font-size:12px">انحراف البيانات</div></div>
<span style="margin-left:auto;color:var(--m);border:1px solid #475569;border-radius:50%;width:24px;height:24px;display:grid;place-items:center">i</span></div>
<div style="position:relative;width:190px;max-width:90%;margin:8px auto 0">
<svg viewBox="0 0 200 118" style="width:100%"><defs><linearGradient id="mdg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#38bdf8"/><stop offset=".55" stop-color="#a855f7"/><stop offset="1" stop-color="#22c55e"/></linearGradient></defs>
<path d="M18,108 A86,86 0 0 1 182,108" fill="none" stroke="#1e1b4b" stroke-width="15" stroke-linecap="round"/>
<path d="M18,108 A86,86 0 0 1 182,108" fill="none" stroke="url(#mdg)" stroke-width="15" stroke-linecap="round" stroke-dasharray="270" stroke-dashoffset="58"/>
<line x1="100" y1="104" x2="148" y2="48" stroke="#67e8f9" stroke-width="3" stroke-linecap="round"/></svg>
<div style="position:absolute;inset:44px 0 auto;text-align:center"><div style="font-size:36px;font-weight:800">0.12</div><div style="color:var(--m);font-size:12px">Score</div>
<div style="display:inline-block;margin-top:5px;border:1px solid #22c55e;color:#4ade80;background:rgba(34,197,94,.12);border-radius:9px;padding:4px 11px;font-weight:700">● Stable مستقر</div></div></div>
<div style="display:flex;justify-content:space-between;color:#cbd5e1;font-size:12px;margin-top:8px"><span><span style="color:#38bdf8">●</span> Threshold &lt; 0.20<br><span style="color:var(--m)">الحد &lt; 0.20</span></span><span>0.12 / 0.20</span></div>
<div style="height:8px;border-radius:99px;background:#1e1b4b;margin-top:9px;position:relative"><div style="width:60%;height:100%;border-radius:99px;background:linear-gradient(90deg,#22c55e,#4ade80)"></div><span style="position:absolute;left:60%;top:-4px;width:7px;height:16px;border-radius:4px;background:#0ea5e9;border:1px solid #bae6fd"></span></div>
<div style="display:flex;justify-content:space-between;color:var(--m);font-size:11px;margin-top:6px"><span>Low منخفض</span><span>High مرتفع</span></div></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px;margin-bottom:12px"><span style="width:38px;height:38px;border-radius:11px;background:#451a03;border:1px solid #d97706;display:grid;place-items:center">🔔</span><b style="font-size:22px">Alerts</b><span style="color:#c4b5fd">تنبيهات</span>
<span style="margin-left:auto;border:1px solid #7f1d1d;border-radius:10px;padding:5px 11px"><b style="background:#7f1d1d;color:#fecaca;border-radius:6px;padding:1px 7px">2</b> New جديد</span></div>
<div style="border:1px solid rgba(99,102,241,.4);border-radius:14px;padding:13px 15px;display:flex;gap:13px;align-items:center"><span style="font-size:26px;color:#f59e0b">⚠</span>
<div style="flex:1"><b>High latency spike</b><div style="color:var(--m);font-size:12px;margin-top:3px">vision-model v2.4 • 3 min ago<br>ارتفاع زمن الاستجابة • قبل 3 دقائق</div></div>
<div style="text-align:right"><span style="background:rgba(245,158,11,.16);color:#fbbf24;border:1px solid #92400e;border-radius:8px;padding:4px 10px;font-weight:700">Warning</span><div style="color:var(--m);font-size:11px;margin-top:4px">تحذير</div></div><span style="color:var(--m)">›</span></div>
<div style="border:1px solid rgba(99,102,241,.4);border-radius:14px;padding:13px 15px;display:flex;gap:13px;align-items:center;margin-top:10px"><span style="font-size:24px;color:#a78bfa">🗄</span>
<div style="flex:1"><b>Drift warning: images</b><div style="color:var(--m);font-size:12px;margin-top:3px">PSI 0.18 • Last hour<br>تحذير انحراف: صور • آخر ساعة</div></div>
<div style="text-align:right"><span style="background:#312e81;color:#c4b5fd;border:1px solid #6366f1;border-radius:8px;padding:4px 12px;font-weight:700">Info</span><div style="color:var(--m);font-size:11px;margin-top:4px">معلومة</div></div><span style="color:var(--m)">›</span></div></div>
</div>`,

remote: `<div style="--c:linear-gradient(145deg,rgba(24,18,66,.97),rgba(5,8,30,.98));--b:rgba(124,92,255,.48);--m:#aaa0d8;font-family:Inter,system-ui,Arial,sans-serif;color:#f2f0ff;background:radial-gradient(600px 300px at 90% 0,rgba(124,58,237,.35),transparent 60%),radial-gradient(500px 260px at 0 45%,rgba(37,99,235,.2),transparent 60%),#04051a;padding:14px;display:grid;gap:12px;box-sizing:border-box">
<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:18px;box-shadow:0 0 28px rgba(124,58,237,.25)">
<div style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap"><div style="width:64px;height:64px;border-radius:16px;background:linear-gradient(145deg,#4c1d95,#1e3a8a);border:1px solid #8b5cf6;display:grid;place-items:center;font-size:25px;font-weight:800;color:#c4b5fd;box-shadow:0 0 22px rgba(139,92,246,.6)">&lt;/&gt;</div>
<div style="flex:1;min-width:170px"><div style="font-size:30px;font-weight:800;line-height:1.1">Runtime</div><div style="color:#c4b5fd;font-size:15px;margin-top:2px">بيئة التشغيل</div><div style="color:var(--m);font-size:13px;margin-top:7px">Python • WebGPU • Isolation</div></div>
<div style="text-align:right"><span style="border:1px solid #22c55e;color:#4ade80;background:rgba(34,197,94,.12);border-radius:10px;padding:7px 13px;font-weight:800">● Ready جاهز</span>
<div style="margin-top:11px;display:flex;gap:8px"><span style="border:1px solid #475569;border-radius:10px;padding:7px 11px;background:rgba(15,23,42,.7)">🐍 <b>Python 3.12</b></span><span style="border:1px solid #475569;border-radius:10px;padding:7px 11px;background:rgba(15,23,42,.7)">▦ <b>WebGPU</b></span></div></div></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:13px;margin-top:17px">
<div style="background:linear-gradient(90deg,#16a34a,#14b8a6);border-radius:14px;padding:13px;text-align:center;box-shadow:0 0 22px rgba(20,184,166,.45)"><span style="font-size:24px">▶</span> <b style="font-size:20px">Start</b><div style="font-size:13px">تشغيل</div></div>
<div style="border:1px solid #f43f5e;background:rgba(76,5,25,.35);border-radius:14px;padding:13px;text-align:center;color:#fda4af"><span style="font-size:20px">■</span> <b style="font-size:20px">Stop</b><div style="font-size:13px">إيقاف</div></div></div>
<div style="display:flex;justify-content:space-around;gap:10px;flex-wrap:wrap;color:#a5b4fc;font-size:13px;margin-top:15px;padding-top:13px;border-top:1px solid rgba(99,102,241,.3)"><span>◷ Uptime <b style="color:#e0e7ff">02:14:37</b></span><span>🛡 Sandboxed • Secure</span><span>◎ Local / Cloud</span></div></div>

<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px;min-width:0">
<div style="display:flex;gap:10px"><span style="width:38px;height:38px;border-radius:11px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center">▦</span><div><b style="font-size:19px">CPU</b><div style="color:var(--m);font-size:12px">المعالج</div></div>
<div style="margin-left:auto;text-align:right"><b style="font-size:24px">32%</b><div style="color:#4ade80;font-size:12px">Normal</div></div></div>
<div style="display:flex;gap:12px;align-items:center;margin-top:10px">
<div style="position:relative;width:112px;height:112px;flex:0 0 112px"><svg viewBox="0 0 120 120" style="width:100%"><defs><linearGradient id="rcg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a855f7"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>
<circle cx="60" cy="60" r="50" fill="none" stroke="#1e1b4b" stroke-width="11"/><circle cx="60" cy="60" r="50" fill="none" stroke="url(#rcg)" stroke-width="11" stroke-linecap="round" stroke-dasharray="314" stroke-dashoffset="214" transform="rotate(130 60 60)"/></svg>
<div style="position:absolute;inset:34px 0 auto;text-align:center"><b style="font-size:25px">32%</b><div style="color:var(--m);font-size:11px">4 Cores</div></div></div>
<div style="flex:1;border:1px solid rgba(99,102,241,.35);border-radius:12px;padding:11px;min-width:0"><div style="color:var(--m);font-size:12px">Usage <span style="float:right;letter-spacing:2px;color:#818cf8">▮▮▮▯▯</span></div>
<div style="margin-top:9px;color:#cbd5e1;font-size:13px">🌡 Temp <b style="float:right;color:#fff">46°C</b></div>
<svg viewBox="0 0 160 36" style="width:100%;height:34px;margin-top:7px"><path d="M0,26 C20,18 32,28 50,20 C68,12 82,26 100,18 C118,10 134,22 160,14" fill="none" stroke="#6366f1" stroke-width="2"/></svg></div></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px;min-width:0">
<div style="display:flex;gap:10px"><span style="width:38px;height:38px;border-radius:11px;background:#172554;border:1px solid #2563eb;display:grid;place-items:center;color:#7dd3fc;font-size:10px;font-weight:800">RAM</span><div><b style="font-size:19px">RAM</b><div style="color:var(--m);font-size:12px">الذاكرة</div></div>
<div style="margin-left:auto;text-align:right"><b style="font-size:23px">5.8</b> <span style="color:#cbd5e1">/ 16 GB</span><div style="color:#22d3ee;font-weight:700">36%</div></div></div>
<div style="margin-top:22px;border:1px solid rgba(99,102,241,.35);border-radius:12px;padding:12px;background:repeating-linear-gradient(90deg,transparent 0 24px,rgba(99,102,241,.14) 24px 25px)">
<div style="height:30px;border-radius:8px;background:#1e1b4b;position:relative"><div style="width:52%;height:100%;border-radius:8px;background:linear-gradient(90deg,#0ea5e9,#8b5cf6);box-shadow:0 0 16px rgba(99,102,241,.7)"></div><b style="position:absolute;right:42px;top:5px">36%</b><span style="position:absolute;right:9px;top:5px;color:#a5b4fc">▦</span></div></div>
<div style="display:flex;justify-content:space-between;color:var(--m);font-size:12px;margin-top:12px"><span>Used<br><b style="color:#e2e8f0;font-size:14px">5.8 GB</b></span><span style="text-align:right">Free<br><b style="color:#e2e8f0;font-size:14px">10.2 GB</b></span></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px;min-width:0">
<div style="display:flex;gap:10px"><span style="width:38px;height:38px;border-radius:11px;background:#042f2e;border:1px solid #14b8a6;display:grid;place-items:center;color:#5eead4;font-size:10px;font-weight:800">GPU</span><div><b style="font-size:18px">GPU / WebGPU</b><div style="color:var(--m);font-size:12px">المعالج الرسومي</div></div>
<div style="margin-left:auto;text-align:right"><b style="font-size:24px">18%</b><div style="color:#4ade80;font-size:12px">Active</div></div></div>
<svg viewBox="0 0 320 78" style="width:100%;height:72px;margin-top:8px"><defs><linearGradient id="rgg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2563eb" stop-opacity=".5"/><stop offset="1" stop-color="#2563eb" stop-opacity="0"/></linearGradient></defs>
<path d="M0,58 L24,30 L42,62 L66,18 L88,54 L112,34 L136,66 L160,12 L184,52 L208,38 L232,60 L258,26 L284,44 L320,36 L320,78 L0,78Z" fill="url(#rgg)"/>
<path d="M0,58 L24,30 L42,62 L66,18 L88,54 L112,34 L136,66 L160,12 L184,52 L208,38 L232,60 L258,26 L284,44 L320,36" fill="none" stroke="#38bdf8" stroke-width="2.5"/></svg>
<div style="display:flex;justify-content:space-between;align-items:center"><span style="border:1px solid #334155;border-radius:99px;padding:4px 10px;font-size:12px;color:#cbd5e1"><span style="color:#4ade80">●</span> WebGPU Ready</span><span style="color:var(--m);font-size:12px">Vulkan / WASM</span></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px;min-width:0">
<div style="display:flex;gap:10px"><span style="width:38px;height:38px;border-radius:11px;background:#500724;border:1px solid #db2777;display:grid;place-items:center;color:#f9a8d4">🗄</span><div><b style="font-size:19px">Storage</b><div style="color:var(--m);font-size:12px">التخزين</div></div>
<div style="margin-left:auto;text-align:right"><b style="font-size:23px">42.6</b> <span style="color:#cbd5e1">/ 100 GB</span><div style="color:#e879f9;font-weight:700">43%</div></div></div>
<div style="height:30px;border-radius:9px;background:#1e1b4b;margin-top:24px"><div style="width:43%;height:100%;border-radius:9px;background:linear-gradient(90deg,#7c3aed,#ec4899);box-shadow:0 0 16px rgba(236,72,153,.55)"></div></div>
<div style="display:flex;justify-content:space-between;color:var(--m);font-size:12px;margin-top:12px"><span>Used<br><b style="color:#e2e8f0;font-size:14px">42.6 GB</b></span><span style="text-align:right">Free<br><b style="color:#e2e8f0;font-size:14px">57.4 GB</b> 📁</span></div></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px"><span style="width:38px;height:38px;border-radius:11px;background:#431407;border:1px solid #ea580c;display:grid;place-items:center;color:#fdba74">⚙</span><b style="font-size:22px">Limits</b><span style="color:#c4b5fd">الحدود</span>
<span style="margin-left:auto;border:1px solid #475569;border-radius:10px;padding:6px 12px;color:#cbd5e1;font-size:13px">⚙ Adjust تعديل</span></div>
<div style="display:flex;gap:12px;align-items:center;margin-top:16px"><span style="width:38px;height:38px;border-radius:11px;border:1px solid #334155;display:grid;place-items:center;color:#a5b4fc">◷</span>
<div style="flex:1"><b>Time Limit</b><div style="color:var(--m);font-size:12px">الحد الزمني</div></div>
<span style="border:1px solid #6366f1;border-radius:10px;padding:8px 22px;font-size:18px;font-weight:700;background:rgba(30,27,75,.6)">60s</span></div>
<div style="height:7px;border-radius:99px;background:#1e1b4b;margin:13px 4px 5px;position:relative"><div style="width:62%;height:100%;border-radius:99px;background:linear-gradient(90deg,#7c3aed,#38bdf8)"></div><span style="position:absolute;left:62%;top:-6px;width:19px;height:19px;border-radius:50%;background:#fff;box-shadow:0 0 14px #818cf8"></span></div>
<div style="display:flex;justify-content:space-between;color:var(--m);font-size:11px"><span>5s</span><span>300s</span></div>
<div style="display:flex;gap:12px;align-items:center;margin-top:15px"><span style="width:38px;height:38px;border-radius:11px;border:1px solid #334155;display:grid;place-items:center;color:#7dd3fc">▦</span>
<div style="flex:1"><b>Memory Limit</b><div style="color:var(--m);font-size:12px">حد الذاكرة</div></div>
<span style="border:1px solid #6366f1;border-radius:10px;padding:8px 20px;font-size:18px;font-weight:700;background:rgba(30,27,75,.6)">4 GB</span></div>
<div style="height:7px;border-radius:99px;background:#1e1b4b;margin:13px 4px 5px;position:relative"><div style="width:48%;height:100%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#22d3ee)"></div><span style="position:absolute;left:48%;top:-6px;width:19px;height:19px;border-radius:50%;background:#fff;box-shadow:0 0 14px #22d3ee"></span></div>
<div style="display:flex;justify-content:space-between;color:var(--m);font-size:11px"><span>512 MB</span><span>16 GB</span></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px;margin-bottom:6px"><span style="width:38px;height:38px;border-radius:11px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center;color:#c4b5fd">▤</span><b style="font-size:22px">Services</b><span style="color:#c4b5fd">الخدمات</span>
<span style="margin-left:auto;color:#4ade80;font-size:13px;font-weight:700">● 4 / 4 Running</span></div>
<div style="display:grid">
<div style="display:flex;gap:12px;align-items:center;padding:11px 2px;border-bottom:1px solid rgba(99,102,241,.25)"><span style="width:36px;height:36px;border-radius:10px;background:#172554;display:grid;place-items:center">🐍</span><div style="flex:1"><b>Python Kernel</b><div style="color:var(--m);font-size:12px">v3.12.4 • IPYKernel</div></div><span style="color:#4ade80;font-weight:700">● Running</span><span style="color:var(--m)">›</span></div>
<div style="display:flex;gap:12px;align-items:center;padding:11px 2px;border-bottom:1px solid rgba(99,102,241,.25)"><span style="width:36px;height:36px;border-radius:10px;background:#042f2e;display:grid;place-items:center;color:#5eead4">▦</span><div style="flex:1"><b>WebGPU</b><div style="color:var(--m);font-size:12px">Adapter • WASM</div></div><span style="color:#4ade80;font-weight:700">● Running</span><span style="color:var(--m)">›</span></div>
<div style="display:flex;gap:12px;align-items:center;padding:11px 2px;border-bottom:1px solid rgba(99,102,241,.25)"><span style="width:36px;height:36px;border-radius:10px;background:#2e1065;display:grid;place-items:center;color:#c4b5fd">&gt;_</span><div style="flex:1"><b>Terminal</b><div style="color:var(--m);font-size:12px">bash • zsh</div></div><span style="color:#4ade80;font-weight:700">● Running</span><span style="color:var(--m)">›</span></div>
<div style="display:flex;gap:12px;align-items:center;padding:11px 2px"><span style="width:36px;height:36px;border-radius:10px;background:#500724;display:grid;place-items:center">📦</span><div style="flex:1"><b>Packages</b><div style="color:var(--m);font-size:12px">pip • 128 installed</div></div><span style="color:#4ade80;font-weight:700">● Running</span><span style="color:var(--m)">›</span></div></div></div>

<div style="background:#050816;border:1px solid #2563eb;border-radius:16px;padding:12px 15px;box-shadow:0 0 18px rgba(37,99,235,.3)">
<div style="display:flex;align-items:center;gap:7px;color:#94a3b8;font-size:12px;font-family:ui-monospace,monospace"><span style="color:#f87171">●</span><span style="color:#fbbf24">●</span><span style="color:#4ade80">●</span><span style="margin-left:6px">terminal — nexora@runtime: ~/workspace</span><span style="margin-left:auto">⧉ &nbsp;⛶</span></div>
<div style="margin-top:10px;border:1px solid rgba(99,102,241,.4);border-radius:10px;padding:11px 13px;font-family:ui-monospace,monospace;display:flex;align-items:center"><span style="color:#4ade80">&gt;</span>&nbsp; python ready <span style="display:inline-block;width:9px;height:18px;border:2px solid #2dd4bf;margin-left:7px"></span>
<span style="margin-left:auto;text-align:right;color:#94a3b8;font-size:11px">14:22:08<br><span style="color:#4ade80">✓ OK</span></span></div></div>
</div>`,

multimodal: `<div style="--c:linear-gradient(145deg,rgba(24,18,66,.97),rgba(5,8,30,.98));--b:rgba(124,92,255,.48);--m:#aaa0d8;font-family:Inter,system-ui,Arial,sans-serif;color:#f2f0ff;background:radial-gradient(600px 300px at 90% 0,rgba(124,58,237,.35),transparent 60%),radial-gradient(500px 260px at 0 50%,rgba(219,39,119,.16),transparent 60%),#04051a;padding:14px;display:grid;gap:12px;box-sizing:border-box">
<div style="display:grid;grid-template-columns:1fr 1fr 1fr;border:1px solid var(--b);border-radius:16px;overflow:hidden;background:rgba(10,12,42,.8);text-align:center">
<div style="background:linear-gradient(90deg,#6d28d9,#2563eb);padding:15px 6px;font-size:18px;font-weight:800;box-shadow:0 0 22px rgba(99,102,241,.55)">🖼 Image <span style="font-size:14px">صورة</span></div>
<div style="padding:15px 6px;font-size:18px;color:#cbd5e1;border-left:1px solid rgba(99,102,241,.35)">𝄜 Audio <span style="font-size:14px;color:var(--m)">صوت</span></div>
<div style="padding:15px 6px;font-size:18px;color:#cbd5e1;border-left:1px solid rgba(99,102,241,.35)">▤ Text <span style="font-size:14px;color:var(--m)">نص</span></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:14px">
<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px"><span style="width:36px;height:36px;border-radius:10px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center">🖼</span>
<b style="font-size:19px">Media Preview</b><span style="color:#c4b5fd;font-size:13px">معاينة الوسائط</span>
<span style="margin-left:auto;background:rgba(34,197,94,.13);color:#d1fae5;border-radius:8px;padding:4px 10px;font-size:12px"><span style="color:#4ade80">●</span> Processed</span>
<span style="color:#cbd5e1;font-size:13px;font-family:ui-monospace,monospace">cat_city_neon.png</span><span style="color:var(--m)">••• ⤢</span></div>

<div style="position:relative;height:330px;border-radius:14px;overflow:hidden;background:radial-gradient(90px 90px at 68% 24%,#f5d0fe 0 34px,rgba(232,121,249,.35) 36px,transparent 70px),radial-gradient(500px 220px at 75% 10%,rgba(219,39,119,.45),transparent 60%),linear-gradient(180deg,#1e1b4b 0,#4c1d95 42%,#831843 68%,#0f172a 100%)">
<div style="position:absolute;inset:auto 0 0;height:62%;background:repeating-linear-gradient(90deg,rgba(2,6,23,.92) 0 34px,transparent 34px 48px,rgba(15,23,42,.95) 48px 92px,transparent 92px 108px);opacity:.9"></div>
<div style="position:absolute;inset:auto 0 0;height:58%;background:radial-gradient(3px 3px at 12% 30%,#67e8f9 98%,transparent),radial-gradient(3px 3px at 30% 55%,#f0abfc 98%,transparent),radial-gradient(3px 3px at 52% 25%,#93c5fd 98%,transparent),radial-gradient(3px 3px at 72% 48%,#fda4af 98%,transparent),radial-gradient(3px 3px at 88% 32%,#67e8f9 98%,transparent),radial-gradient(3px 3px at 64% 70%,#c4b5fd 98%,transparent);background-size:120px 90px"></div>
<div style="position:absolute;left:0;right:0;bottom:0;height:64px;background:linear-gradient(180deg,transparent,rgba(2,6,23,.92));border-top:2px solid rgba(103,232,249,.35)"></div>
<div style="position:absolute;left:7%;bottom:34px;font-size:128px;line-height:1;filter:drop-shadow(0 0 18px rgba(56,189,248,.75))">🐈</div>
<div style="position:absolute;left:6%;top:17%;width:27%;height:72%;border:2px solid #22d3ee;border-radius:4px;box-shadow:0 0 16px rgba(34,211,238,.7)"><span style="position:absolute;top:-24px;left:-2px;background:#164e63;border:1px solid #22d3ee;color:#cffafe;border-radius:6px;padding:2px 8px;font-size:12px;font-weight:700">🐾 cat 98.7%</span></div>
<div style="position:absolute;left:46%;top:22%;width:13%;height:52%;border:2px solid #a855f7;border-radius:4px;box-shadow:0 0 14px rgba(168,85,247,.7)"><span style="position:absolute;top:-24px;left:-2px;background:#581c87;border:1px solid #a855f7;color:#f3e8ff;border-radius:6px;padding:2px 8px;font-size:12px;font-weight:700;white-space:nowrap">city 96.2%</span></div>
<div style="position:absolute;left:62%;top:20%;width:15%;height:54%;border:2px solid #f472b6;border-radius:4px;box-shadow:0 0 14px rgba(244,114,182,.7)"><span style="position:absolute;top:-24px;left:-2px;background:#831843;border:1px solid #f472b6;color:#fce7f3;border-radius:6px;padding:2px 8px;font-size:12px;font-weight:700;white-space:nowrap">night sky 94.8%</span></div>
<div style="position:absolute;left:81%;top:38%;width:14%;height:36%;border:2px solid #22d3ee;border-radius:4px;box-shadow:0 0 14px rgba(34,211,238,.7)"><span style="position:absolute;top:-24px;right:-2px;background:#164e63;border:1px solid #22d3ee;color:#cffafe;border-radius:6px;padding:2px 8px;font-size:12px;font-weight:700;white-space:nowrap">neon sign 91.5%</span></div>
<div style="position:absolute;left:12px;bottom:12px;display:flex;gap:7px;font-size:12px"><span style="background:rgba(2,6,23,.78);border:1px solid #475569;border-radius:8px;padding:5px 9px">⛶ 1024 × 1024</span><span style="background:rgba(2,6,23,.78);border:1px solid #475569;border-radius:8px;padding:5px 9px">PNG</span><span style="background:rgba(2,6,23,.78);border:1px solid #475569;border-radius:8px;padding:5px 9px">1.2 MB</span></div>
<div style="position:absolute;right:12px;bottom:12px;background:rgba(2,6,23,.82);border:1px solid #475569;border-radius:10px;padding:8px 11px;font-size:12px">◎ Object Detection • 4 objects<br><span style="color:var(--m)">YOLOv8x • 0.42s</span> <span style="float:right;margin-left:12px">⛶</span></div></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span style="width:36px;height:36px;border-radius:10px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center;color:#c4b5fd">𝄜</span>
<b style="font-size:20px">Audio</b><span style="color:#c4b5fd">صوت</span>
<span style="margin-left:auto;border:1px solid #475569;border-radius:9px;padding:5px 11px;color:#cbd5e1;font-size:13px">audio.mp3 • 0:12</span>
<span style="border:1px solid #475569;border-radius:9px;padding:5px 11px;color:#cbd5e1;font-size:13px">EN / AR</span></div>
<div style="display:flex;gap:16px;align-items:center;margin-top:16px">
<div style="width:72px;height:72px;flex:0 0 72px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#8b5cf6,#1d4ed8 70%);border:2px solid #818cf8;display:grid;place-items:center;font-size:28px;box-shadow:0 0 24px rgba(99,102,241,.65)">▶</div>
<div style="flex:1;min-width:0"><div style="height:62px;background:repeating-linear-gradient(90deg,#8b5cf6 0 3px,transparent 3px 8px);-webkit-mask-image:linear-gradient(90deg,#000,#000);clip-path:polygon(0 42%,4% 20%,8% 65%,12% 8%,16% 78%,20% 30%,24% 88%,28% 18%,32% 60%,36% 5%,40% 72%,44% 35%,48% 92%,52% 15%,56% 58%,60% 25%,64% 80%,68% 10%,72% 66%,76% 32%,80% 85%,84% 20%,88% 55%,92% 38%,96% 70%,100% 45%,100% 58%,96% 78%,92% 62%,88% 82%,84% 48%,80% 95%,76% 55%,72% 90%,68% 42%,64% 96%,60% 50%,56% 86%,52% 38%,48% 100%,44% 58%,40% 94%,36% 30%,32% 84%,28% 45%,24% 98%,20% 52%,16% 92%,12% 35%,8% 80%,4% 48%,0 60%)"></div>
<div style="height:5px;border-radius:99px;background:#312e81;margin-top:10px;position:relative"><div style="width:33%;height:100%;border-radius:99px;background:#8b5cf6"></div><span style="position:absolute;left:33%;top:-5px;width:15px;height:15px;border-radius:50%;background:#a78bfa;box-shadow:0 0 10px #a78bfa"></span></div>
<div style="text-align:right;color:#c4b5fd;font-size:13px;margin-top:6px"><b>0:04</b> &nbsp;<span style="color:var(--m)">0:12</span></div></div></div>
<div style="margin-top:8px;border:1px solid rgba(99,102,241,.4);border-radius:14px;padding:13px 15px;display:flex;gap:13px;align-items:center;background:rgba(10,12,42,.55)">
<span style="width:34px;height:34px;border-radius:9px;background:#1e1b4b;display:grid;place-items:center;color:#a5b4fc;font-size:19px">❝</span>
<div style="flex:1"><div style="font-size:16px">“City lights at night, with a cat watching quietly.”</div><div style="color:#c4b5fd;font-size:13px;margin-top:4px">«أضواء المدينة ليلاً، مع قطة تشاهد بهدوء.»</div></div>
<span style="color:#a5b4fc">𝄜 &nbsp;⧉</span></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:10px"><span style="width:36px;height:36px;border-radius:10px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center;color:#c4b5fd">✦</span>
<b style="font-size:21px">Results</b><span style="color:#c4b5fd">النتائج</span>
<span style="margin-left:auto;text-align:right"><span style="border:1px solid #22c55e;color:#4ade80;background:rgba(34,197,94,.1);border-radius:9px;padding:5px 11px;font-weight:700">✓ Completed</span><div style="color:var(--m);font-size:11px;margin-top:3px">0.42s</div></span></div>
<div style="border:1px solid rgba(99,102,241,.4);border-radius:14px;padding:14px 15px;margin-top:12px;background:rgba(10,12,42,.55)">
<div style="display:flex;align-items:center;gap:9px"><span style="color:#a5b4fc">▤</span><b>Image Description</b><span style="color:#c4b5fd;font-size:13px">وصف الصورة</span>
<span style="margin-left:auto;border:1px solid #475569;border-radius:8px;overflow:hidden;font-size:12px"><b style="background:#4338ca;padding:4px 10px;display:inline-block">EN</b><span style="padding:4px 10px;color:#cbd5e1">عربي</span></span></div>
<p style="margin:11px 0 0;line-height:1.55;color:#e7e5ff">A fluffy cat sits on a rooftop overlooking a vibrant neon city at night, illuminated by pink and blue lights under a full moon.</p>
<p style="margin:8px 0 0;line-height:1.7;color:#c4b5fd;font-size:14px;text-align:right" dir="rtl">تجلس قطة رقيقة على سطح مبنى تطل على مدينة نيون نابضة بالحياة ليلاً، مضاءة بأضواء وردية وزرقاء تحت قمر مكتمل.</p></div>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:11px">
<div style="border:1px solid rgba(99,102,241,.4);border-radius:13px;padding:11px 13px"><div style="display:flex;gap:7px;align-items:center"><span>🐾</span><b>Cat</b><span style="color:var(--m);font-size:12px">قطة</span><b style="margin-left:auto;color:#38bdf8">98%</b></div><div style="height:7px;border-radius:99px;background:#1e1b4b;margin-top:9px"><div style="width:98%;height:100%;border-radius:99px;background:linear-gradient(90deg,#0ea5e9,#a855f7)"></div></div></div>
<div style="border:1px solid rgba(99,102,241,.4);border-radius:13px;padding:11px 13px"><div style="display:flex;gap:7px;align-items:center"><span>🏙</span><b>City</b><span style="color:var(--m);font-size:12px">مدينة</span><b style="margin-left:auto;color:#818cf8">96%</b></div><div style="height:7px;border-radius:99px;background:#1e1b4b;margin-top:9px"><div style="width:96%;height:100%;border-radius:99px;background:linear-gradient(90deg,#6366f1,#c084fc)"></div></div></div>
<div style="border:1px solid rgba(99,102,241,.4);border-radius:13px;padding:11px 13px"><div style="display:flex;gap:7px;align-items:center"><span>🌙</span><b>Night</b><span style="color:var(--m);font-size:12px">ليل</span><b style="margin-left:auto;color:#e879f9">92%</b></div><div style="height:7px;border-radius:99px;background:#1e1b4b;margin-top:9px"><div style="width:92%;height:100%;border-radius:99px;background:linear-gradient(90deg,#a855f7,#ec4899)"></div></div></div></div></div>

<div style="display:flex;gap:11px;align-items:center">
<div style="flex:1;border:1px solid var(--b);border-radius:16px;padding:12px 15px;display:flex;gap:12px;align-items:center;background:rgba(10,12,42,.85)"><span style="color:#a5b4fc;font-size:21px">🖼</span>
<div style="flex:1"><div style="color:#cbd5e1">Ask about this media</div><div style="color:var(--m);font-size:12px;margin-top:2px">اسأل عن الوسائط</div></div><span style="color:#cbd5e1;font-size:19px">🎙 &nbsp;📎</span></div>
<div style="width:58px;height:58px;border-radius:50%;background:linear-gradient(145deg,#7c3aed,#2563eb);display:grid;place-items:center;font-size:24px;box-shadow:0 0 22px rgba(99,102,241,.65)">➤</div></div>
</div>`,

research: `<div style="--c:linear-gradient(145deg,rgba(24,18,66,.97),rgba(5,8,30,.98));--b:rgba(124,92,255,.48);--m:#aaa0d8;font-family:Inter,system-ui,Arial,sans-serif;color:#f2f0ff;background:radial-gradient(600px 300px at 92% 0,rgba(124,58,237,.38),transparent 60%),radial-gradient(500px 260px at 0 55%,rgba(37,99,235,.2),transparent 60%),#04051a;padding:14px;display:grid;gap:12px;box-sizing:border-box">
<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:18px;position:relative;overflow:hidden;box-shadow:0 0 28px rgba(124,58,237,.25)">
<svg viewBox="0 0 320 180" style="position:absolute;right:-30px;top:-18px;width:330px;opacity:.75"><g stroke="#6366f1" stroke-width="1"><path d="M40,150 L90,80 L150,105 L205,45 L270,80 L300,30 M90,80 L150,35 L205,45 M150,105 L190,150 L270,80 M40,150 L120,165 L190,150"/></g><g fill="#67e8f9"><circle cx="40" cy="150" r="3"/><circle cx="90" cy="80" r="3"/><circle cx="150" cy="105" r="3"/><circle cx="205" cy="45" r="3"/><circle cx="270" cy="80" r="3"/><circle cx="150" cy="35" r="3"/><circle cx="190" cy="150" r="3"/></g>
<path d="M35,168 L60,145 L82,156 L108,128 L132,140" fill="none" stroke="#38bdf8" stroke-width="2"/></svg>
<div style="display:flex;gap:15px;position:relative"><div style="width:68px;height:68px;flex:0 0 68px;border-radius:17px;background:linear-gradient(145deg,#4c1d95,#1e3a8a);border:1px solid #8b5cf6;display:grid;place-items:center;font-size:34px;box-shadow:0 0 22px rgba(139,92,246,.6)">🧠</div>
<div><div style="font-size:32px;font-weight:800;line-height:1.1"><span style="color:#38bdf8">AI</span> Research</div>
<div style="color:#c4b5fd;font-size:16px;margin-top:3px">بحث الذكاء الاصطناعي</div>
<div style="color:#dbeafe;margin-top:11px;font-size:14px">Explore papers, run experiments &amp; compare results</div>
<div style="color:var(--m);font-size:13px;margin-top:3px">استكشف الأوراق، نفّذ التجارب وقارن النتائج</div></div></div></div>

<div style="display:flex;gap:10px"><div style="flex:1;border:1px solid var(--b);border-radius:14px;padding:14px 16px;background:rgba(10,12,42,.85);color:#cbd5e1;display:flex;gap:11px;align-items:center"><span style="color:#38bdf8;font-size:19px">⌕</span><span>Search papers</span><span style="color:#475569">|</span><span style="color:var(--m)">ابحث في الأوراق</span></div>
<div style="width:62px;border-radius:14px;background:linear-gradient(145deg,#7c3aed,#2563eb);display:grid;place-items:center;font-size:21px;box-shadow:0 0 18px rgba(99,102,241,.55)">⚙</div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px;margin-bottom:12px"><span style="width:38px;height:38px;border-radius:11px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center">🧪</span><b style="font-size:22px">Experiments</b><span style="color:#c4b5fd">التجارب</span>
<span style="margin-left:auto;color:#a5b4fc;font-size:13px">View all &nbsp; عرض الكل ›</span></div>
<div style="display:grid;gap:10px">
<div style="border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:13px 15px;display:flex;gap:13px;align-items:center;flex-wrap:wrap"><span style="border:1px solid #0ea5e9;color:#7dd3fc;border-radius:9px;padding:8px 10px;font-weight:800;background:rgba(14,165,233,.1)">Exp-01</span>
<div style="min-width:150px"><b style="font-size:17px">Baseline Model</b><div style="color:var(--m);font-size:12px;margin-top:3px">GPT-Small • نموذج الأساس</div></div>
<div style="flex:1;min-width:180px"><div style="display:flex;align-items:center;gap:10px"><span style="color:var(--m);font-size:12px">Accuracy الدقة</span><div style="flex:1;height:8px;border-radius:99px;background:#1e1b4b"><div style="width:92%;height:100%;border-radius:99px;background:linear-gradient(90deg,#2563eb,#22d3ee)"></div></div><b style="color:#67e8f9">92.4%</b></div></div>
<span style="border:1px solid #22c55e;color:#4ade80;background:rgba(34,197,94,.1);border-radius:9px;padding:5px 11px;font-weight:700">● Completed مكتمل</span><span style="color:var(--m)">›</span></div>
<div style="border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:13px 15px;display:flex;gap:13px;align-items:center;flex-wrap:wrap"><span style="border:1px solid #8b5cf6;color:#c4b5fd;border-radius:9px;padding:8px 10px;font-weight:800;background:rgba(139,92,246,.1)">Exp-02</span>
<div style="min-width:150px"><b style="font-size:17px">Fine-tuning LoRA</b><div style="color:var(--m);font-size:12px;margin-top:3px">LoRA r=16 • ضبط دقيق</div></div>
<div style="flex:1;min-width:180px"><div style="display:flex;align-items:center;gap:10px"><span style="color:var(--m);font-size:12px">Accuracy الدقة</span><div style="flex:1;height:8px;border-radius:99px;background:#1e1b4b"><div style="width:74%;height:100%;border-radius:99px;background:linear-gradient(90deg,#7c3aed,#c084fc)"></div></div><b style="color:#c084fc">87.1%</b></div></div>
<span style="border:1px solid #92400e;color:#fbbf24;background:rgba(245,158,11,.12);border-radius:9px;padding:5px 11px;font-weight:700">◷ Running قيد التشغيل</span><span style="color:var(--m)">›</span></div>
<div style="border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:13px 15px;display:flex;gap:13px;align-items:center;flex-wrap:wrap"><span style="border:1px solid #db2777;color:#f9a8d4;border-radius:9px;padding:8px 10px;font-weight:800;background:rgba(219,39,119,.1)">Exp-03</span>
<div style="min-width:150px"><b style="font-size:17px">RAG Pipeline</b><div style="color:var(--m);font-size:12px;margin-top:3px">Hybrid Search • خط أنابيب</div></div>
<div style="flex:1;min-width:180px"><div style="display:flex;align-items:center;gap:10px"><span style="color:var(--m);font-size:12px">Accuracy الدقة</span><div style="flex:1;height:8px;border-radius:99px;background:#1e1b4b"><div style="width:9%;height:100%;border-radius:99px;background:#a855f7"></div></div><b style="color:var(--m)">—</b></div></div>
<span style="border:1px solid #155e75;color:#7dd3fc;background:rgba(14,116,144,.16);border-radius:9px;padding:5px 11px;font-weight:700">◷ Queued في الانتظار</span><span style="color:var(--m)">›</span></div></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px;flex-wrap:wrap"><span style="width:38px;height:38px;border-radius:11px;background:#172554;border:1px solid #2563eb;display:grid;place-items:center;color:#7dd3fc">▥</span><b style="font-size:22px">Comparison</b><span style="color:#c4b5fd">المقارنة</span>
<span style="margin-left:auto;border:1px solid #475569;border-radius:11px;overflow:hidden"><b style="display:inline-block;background:linear-gradient(90deg,#4338ca,#2563eb);padding:8px 20px">Accuracy</b><span style="padding:8px 20px;color:#cbd5e1">Loss</span></span></div>
<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:18px;margin-top:16px">
<div><div style="display:flex;align-items:flex-end;gap:7px;height:165px;border-bottom:1px solid #334155;padding:0 4px">
<div style="flex:1;text-align:center"><div style="color:#67e8f9;font-size:11px;font-weight:700">92.4%</div><div style="height:132px;border-radius:6px 6px 0 0;background:linear-gradient(180deg,#38bdf8,#2563eb);margin-top:4px"></div></div>
<div style="flex:1;text-align:center"><div style="color:#c084fc;font-size:11px;font-weight:700">89.1%</div><div style="height:126px;border-radius:6px 6px 0 0;background:linear-gradient(180deg,#c084fc,#7c3aed);margin-top:4px"></div></div>
<div style="flex:1;text-align:center"><div style="color:#67e8f9;font-size:11px;font-weight:700">87.1%</div><div style="height:122px;border-radius:6px 6px 0 0;background:linear-gradient(180deg,#38bdf8,#2563eb);margin-top:4px"></div></div>
<div style="flex:1;text-align:center"><div style="color:#c084fc;font-size:11px;font-weight:700">90.3%</div><div style="height:128px;border-radius:6px 6px 0 0;background:linear-gradient(180deg,#c084fc,#7c3aed);margin-top:4px"></div></div>
<div style="flex:1;text-align:center"><div style="color:#67e8f9;font-size:11px;font-weight:700">74.6%</div><div style="height:102px;border-radius:6px 6px 0 0;background:linear-gradient(180deg,#38bdf8,#2563eb);margin-top:4px"></div></div>
<div style="flex:1;text-align:center"><div style="color:#c084fc;font-size:11px;font-weight:700">81.2%</div><div style="height:114px;border-radius:6px 6px 0 0;background:linear-gradient(180deg,#c084fc,#7c3aed);margin-top:4px"></div></div>
<div style="flex:1;text-align:center"><div style="color:#67e8f9;font-size:11px;font-weight:700">92.4%</div><div style="height:132px;border-radius:6px 6px 0 0;background:linear-gradient(180deg,#38bdf8,#2563eb);margin-top:4px"></div></div>
<div style="flex:1;text-align:center"><div style="color:#c084fc;font-size:11px;font-weight:700">90.3%</div><div style="height:128px;border-radius:6px 6px 0 0;background:linear-gradient(180deg,#c084fc,#7c3aed);margin-top:4px"></div></div></div>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;text-align:center;color:#cbd5e1;font-size:12px;margin-top:7px"><span>Exp-01</span><span>Exp-02</span><span>Exp-03</span><span>Best</span></div>
<div style="display:flex;gap:20px;justify-content:center;color:#cbd5e1;font-size:12px;margin-top:10px"><span><span style="color:#38bdf8">●</span> Model A النموذج A</span><span><span style="color:#a855f7">●</span> Model B النموذج B</span></div></div>
<div style="border:1px solid rgba(99,102,241,.45);border-radius:14px;overflow:hidden;align-self:start">
<div style="display:grid;grid-template-columns:1.4fr 1fr 1fr;padding:12px 14px;color:var(--m);font-size:13px;border-bottom:1px solid rgba(99,102,241,.35)"><span>Metric المؤشر</span><span style="text-align:center">A</span><span style="text-align:center">B</span></div>
<div style="display:grid;grid-template-columns:1.4fr 1fr 1fr;padding:14px;border-bottom:1px solid rgba(99,102,241,.3)"><span>Accuracy الدقة</span><b style="text-align:center;color:#2dd4bf">92.4%</b><b style="text-align:center;color:#c084fc">90.3%</b></div>
<div style="display:grid;grid-template-columns:1.4fr 1fr 1fr;padding:14px;border-bottom:1px solid rgba(99,102,241,.3)"><span>Loss الخسارة</span><b style="text-align:center;color:#2dd4bf">0.21</b><b style="text-align:center;color:#c084fc">0.24</b></div>
<div style="display:grid;grid-template-columns:1.4fr 1fr 1fr;padding:14px"><span>Speed السرعة</span><b style="text-align:center;color:#2dd4bf">1.2x</b><b style="text-align:center;color:#c084fc">1.5x</b></div></div></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px;margin-bottom:12px"><span style="width:38px;height:38px;border-radius:11px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center">▤</span><b style="font-size:22px">Papers</b><span style="color:#c4b5fd">أوراق بحثية</span>
<span style="margin-left:auto;color:#a5b4fc;font-size:13px">View all &nbsp; عرض الكل ›</span></div>
<div style="border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:13px 15px;display:flex;gap:13px;align-items:center"><span style="font-size:30px">📘</span>
<div style="flex:1"><b style="font-size:17px">Attention Models ↗</b><div style="color:#cbd5e1;font-size:13px;margin-top:3px">Transformer Architectures &amp; Advances</div><div style="color:var(--m);font-size:12px">نماذج الانتباه وبنى المحوّلات</div></div>
<span style="border:1px solid #155e75;color:#7dd3fc;background:rgba(14,116,144,.18);border-radius:9px;padding:6px 14px;font-weight:800">2024</span><span style="color:var(--m)">›</span></div>
<div style="border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:13px 15px;display:flex;gap:13px;align-items:center;margin-top:10px"><span style="font-size:30px">📕</span>
<div style="flex:1"><b style="font-size:17px">Efficient Training</b><div style="color:#cbd5e1;font-size:13px;margin-top:3px">Mixed Precision &amp; Optimization</div><div style="color:var(--m);font-size:12px">التدريب الفعّال والدقة المختلطة</div></div>
<span style="border:1px solid #6d28d9;color:#c4b5fd;background:rgba(109,40,217,.18);border-radius:9px;padding:6px 14px;font-weight:800">2023</span><span style="color:var(--m)">›</span></div></div>

<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:11px">
<div style="background:var(--c);border:1px solid #2563eb;border-radius:16px;padding:14px;display:flex;gap:11px;align-items:center"><span style="font-size:30px;color:#38bdf8">◎</span><div><div style="color:#cbd5e1;font-size:13px">Accuracy</div><div><b style="font-size:26px;color:#38bdf8">92.4%</b> <span style="color:#4ade80;font-weight:700;font-size:13px">▲ +2.1%</span></div><div style="color:var(--m);font-size:11px;text-align:right">الدقة</div></div></div>
<div style="background:var(--c);border:1px solid #be123c;border-radius:16px;padding:14px;display:flex;gap:11px;align-items:center"><span style="font-size:30px">🔥</span><div><div style="color:#cbd5e1;font-size:13px">Loss</div><div><b style="font-size:26px;color:#fb7185">0.21</b> <span style="color:#4ade80;font-weight:700;font-size:13px">↓ -0.08</span></div><div style="color:var(--m);font-size:11px;text-align:right">الخسارة</div></div></div>
<div style="background:var(--c);border:1px solid #16a34a;border-radius:16px;padding:14px;display:flex;gap:11px;align-items:center"><span style="font-size:30px;color:#4ade80">⚡</span><div><div style="color:#cbd5e1;font-size:13px">Speed</div><div><b style="font-size:26px;color:#4ade80">1.5x</b> <span style="color:#4ade80;font-weight:700;font-size:13px">↑ +18%</span></div><div style="color:var(--m);font-size:11px;text-align:right">السرعة</div></div></div></div>
</div>`,

security: `<div style="--c:linear-gradient(145deg,rgba(24,18,66,.97),rgba(5,8,30,.98));--b:rgba(124,92,255,.48);--m:#aaa0d8;font-family:Inter,system-ui,Arial,sans-serif;color:#f2f0ff;background:radial-gradient(600px 300px at 92% 0,rgba(124,58,237,.35),transparent 60%),radial-gradient(500px 260px at 0 50%,rgba(37,99,235,.2),transparent 60%),#04051a;padding:14px;display:grid;gap:12px;box-sizing:border-box">
<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:18px;box-shadow:0 0 28px rgba(124,58,237,.25);position:relative;overflow:hidden">
<div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">
<div style="position:relative;width:158px;height:158px;flex:0 0 158px"><svg viewBox="0 0 160 160" style="width:100%"><defs><linearGradient id="ssg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#a855f7"/><stop offset=".55" stop-color="#38bdf8"/><stop offset="1" stop-color="#22c55e"/></linearGradient></defs>
<circle cx="80" cy="80" r="68" fill="none" stroke="#1e1b4b" stroke-width="10"/><circle cx="80" cy="80" r="68" fill="none" stroke="url(#ssg)" stroke-width="10" stroke-linecap="round" stroke-dasharray="427" stroke-dashoffset="62" transform="rotate(115 80 80)"/></svg>
<div style="position:absolute;inset:34px 0 auto;text-align:center;font-size:62px;line-height:1;filter:drop-shadow(0 0 16px rgba(56,189,248,.8))">🛡</div>
<div style="position:absolute;left:0;right:0;bottom:-4px;text-align:center;color:#cbd5e1;font-size:12px;font-family:ui-monospace,monospace">🔒 SHA-256</div></div>
<div style="flex:1;min-width:220px"><div style="font-size:26px;font-weight:800">Security Score</div><div style="color:#c4b5fd;font-size:14px;margin-top:2px">درجة الأمان</div>
<div style="margin-top:8px"><b style="font-size:64px;line-height:1">86</b><span style="color:var(--m);font-size:24px"> /100</span></div>
<div style="height:13px;border-radius:99px;background:#1e1b4b;margin-top:13px;overflow:hidden"><div style="width:86%;height:100%;background:repeating-linear-gradient(90deg,#7c3aed 0 26px,#312e81 26px 29px,#38bdf8 29px 55px,#312e81 55px 58px,#22c55e 58px 84px,#312e81 84px 87px);box-shadow:0 0 14px rgba(56,189,248,.6)"></div></div></div>
<div style="min-width:180px"><div style="color:#64748b;font-family:ui-monospace,monospace;font-size:12px;line-height:1.6">if (secure) {<br>&nbsp;&nbsp;scan();<br>}<br>&nbsp;&nbsp;shield.verify()</div>
<div style="margin-top:10px;border:1px solid #22c55e;color:#4ade80;background:rgba(34,197,94,.12);border-radius:11px;padding:9px 14px;font-weight:800;font-size:18px;text-align:center">● Good جيد</div>
<div style="color:#cbd5e1;font-size:13px;margin-top:11px;text-align:right">Updated just now<br><span style="color:var(--m)">تم التحديث الآن ◷ ›</span></div></div></div>
<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-top:20px;padding-top:16px;border-top:1px solid rgba(99,102,241,.3)">
<div style="display:flex;gap:10px;align-items:flex-start"><span style="color:#4ade80;font-size:22px;font-weight:800">↑ 12</span><div><div style="color:#e2e8f0;font-size:13px">Checks Passed</div><div style="color:var(--m);font-size:12px">فحوصات ناجحة</div></div></div>
<div style="display:flex;gap:10px;align-items:flex-start;border-left:1px solid rgba(99,102,241,.3);padding-left:16px"><span style="color:#a78bfa;font-size:20px">🛡 <b>2</b></span><div><div style="color:#e2e8f0;font-size:13px">Warnings</div><div style="color:var(--m);font-size:12px">تحذيرات</div></div></div>
<div style="display:flex;gap:10px;align-items:flex-start;border-left:1px solid rgba(99,102,241,.3);padding-left:16px"><span style="color:#fb7185;font-size:20px">🛡 <b>0</b></span><div><div style="color:#e2e8f0;font-size:13px">Critical</div><div style="color:var(--m);font-size:12px">حرجة</div></div></div></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><span style="width:46px;height:46px;border-radius:13px;background:linear-gradient(145deg,#881337,#4c1d95);border:1px solid #db2777;display:grid;place-items:center;font-size:23px">🔑</span>
<div><b style="font-size:23px">Secret Scan</b><div style="color:#c4b5fd;font-size:13px">فحص الأسرار</div></div>
<div style="margin-left:auto;background:linear-gradient(90deg,#6d28d9,#2563eb);border-radius:13px;padding:9px 20px;text-align:center;box-shadow:0 0 20px rgba(99,102,241,.55)"><b style="font-size:17px">⌗ Scan Now</b><div style="font-size:12px">افحص الآن</div></div></div>
<div style="margin-top:15px;border:1px solid rgba(244,63,94,.55);border-left:4px solid #f43f5e;border-radius:13px;padding:14px 16px;display:flex;gap:13px;align-items:center;background:rgba(76,5,25,.22)">
<span style="color:#fb7185">●</span><div style="flex:1;font-family:ui-monospace,monospace"><span style="color:#38bdf8;font-size:18px">API_KEY</span> <span style="color:#cbd5e1">= ••••••••</span>
<div style="color:#cbd5e1;font-size:13px;margin-top:6px">config/.env<br>:12</div></div>
<div style="text-align:center"><span style="border:1px solid #f43f5e;color:#fda4af;background:rgba(244,63,94,.14);border-radius:9px;padding:6px 18px;font-weight:800">High</span><div style="color:var(--m);font-size:12px;margin-top:5px">عالي</div></div></div>
<div style="margin-top:11px;border:1px solid rgba(245,158,11,.5);border-left:4px solid #f59e0b;border-radius:13px;padding:14px 16px;display:flex;gap:13px;align-items:center;background:rgba(69,26,3,.2)">
<span style="color:#fbbf24">●</span><div style="flex:1;font-family:ui-monospace,monospace"><span style="color:#38bdf8;font-size:18px">token:</span> <span style="color:#cbd5e1">••••••</span>
<div style="color:#cbd5e1;font-size:13px;margin-top:6px">app/auth.ts<br>:47</div></div>
<div style="text-align:center"><span style="border:1px solid #f59e0b;color:#fcd34d;background:rgba(245,158,11,.13);border-radius:9px;padding:6px 14px;font-weight:800">Medium</span><div style="color:var(--m);font-size:12px;margin-top:5px">متوسط</div></div></div>
<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:14px;font-size:13px">
<div><span style="color:#4ade80">✓</span> 3 files scanned • No real secrets exposed<div style="color:var(--m);font-size:12px;margin-top:3px">تم فحص 3 ملفات • لا توجد أسرار حقيقية</div></div>
<div style="text-align:right;color:#cbd5e1">Last scan: 2m ago ⟳<div style="color:var(--m);font-size:12px;margin-top:3px">آخر فحص: قبل دقيقتين</div></div></div></div>

<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px;min-width:0">
<div style="display:flex;align-items:center;gap:11px;margin-bottom:12px"><span style="width:40px;height:40px;border-radius:12px;background:#431407;border:1px solid #ea580c;display:grid;place-items:center;color:#fdba74;font-size:20px">⚠</span>
<div><b style="font-size:21px">Risks</b><div style="color:#c4b5fd;font-size:12px">المخاطر</div></div>
<span style="margin-left:auto;background:rgba(244,63,94,.16);border:1px solid #9f1239;color:#fda4af;border-radius:9px;padding:3px 11px;font-weight:800">3</span></div>
<div style="display:grid;gap:10px">
<div style="border:1px solid rgba(99,102,241,.4);border-radius:13px;padding:12px;display:flex;gap:10px;align-items:center"><span style="color:#fb7185">●</span><span style="width:36px;height:36px;border-radius:10px;background:#1e1b4b;display:grid;place-items:center;color:#c4b5fd">&lt;/&gt;</span>
<div style="flex:1;min-width:0"><b style="font-size:14px">Prompt Injection</b><div style="color:var(--m);font-size:11px">حقن الأوامر</div></div>
<div style="text-align:center"><span style="border:1px solid #f43f5e;color:#fda4af;border-radius:8px;padding:3px 11px;font-weight:700;font-size:13px">High</span><div style="color:var(--m);font-size:11px;margin-top:3px">عالي</div></div></div>
<div style="border:1px solid rgba(99,102,241,.4);border-radius:13px;padding:12px;display:flex;gap:10px;align-items:center"><span style="color:#fbbf24">●</span><span style="width:36px;height:36px;border-radius:10px;background:#172554;display:grid;place-items:center">🗄</span>
<div style="flex:1;min-width:0"><b style="font-size:14px">Data Leakage</b><div style="color:var(--m);font-size:11px">تسرب البيانات</div></div>
<div style="text-align:center"><span style="border:1px solid #f59e0b;color:#fcd34d;border-radius:8px;padding:3px 9px;font-weight:700;font-size:13px">Medium</span><div style="color:var(--m);font-size:11px;margin-top:3px">متوسط</div></div></div>
<div style="border:1px solid rgba(99,102,241,.4);border-radius:13px;padding:12px;display:flex;gap:10px;align-items:center"><span style="color:#a78bfa">●</span><span style="width:36px;height:36px;border-radius:10px;background:#2e1065;display:grid;place-items:center">🔧</span>
<div style="flex:1;min-width:0"><b style="font-size:14px">Unsafe Tool Access</b><div style="color:var(--m);font-size:11px">وصول غير آمن للأدوات</div></div>
<div style="text-align:center"><span style="border:1px solid #8b5cf6;color:#c4b5fd;border-radius:8px;padding:3px 9px;font-weight:700;font-size:13px">Medium</span><div style="color:var(--m);font-size:11px;margin-top:3px">متوسط</div></div></div></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px;min-width:0">
<div style="display:flex;align-items:center;gap:11px;margin-bottom:8px"><span style="width:40px;height:40px;border-radius:12px;background:#042f2e;border:1px solid #14b8a6;display:grid;place-items:center;color:#5eead4">⚙</span>
<div><b style="font-size:21px">Permissions</b><div style="color:#c4b5fd;font-size:12px">الصلاحيات</div></div>
<span style="margin-left:auto;color:#a5b4fc;font-size:13px;text-align:right">Manage<br><span style="color:var(--m);font-size:11px">إدارة</span> ›</span></div>
<div style="display:grid">
<div style="display:flex;gap:12px;align-items:center;padding:12px 2px;border-bottom:1px solid rgba(99,102,241,.28)"><span style="font-size:24px">📁</span><div style="flex:1"><b>Files</b><div style="color:var(--m);font-size:12px">الملفات</div></div>
<span style="width:56px;height:30px;border-radius:99px;background:linear-gradient(90deg,#0ea5e9,#22d3ee);position:relative;box-shadow:0 0 14px rgba(34,211,238,.55)"><span style="position:absolute;right:3px;top:3px;width:24px;height:24px;border-radius:50%;background:#fff"></span></span></div>
<div style="display:flex;gap:12px;align-items:center;padding:12px 2px;border-bottom:1px solid rgba(99,102,241,.28)"><span style="font-size:24px;color:#22d3ee">◎</span><div style="flex:1"><b>Network</b><div style="color:var(--m);font-size:12px">الشبكة</div></div>
<span style="width:56px;height:30px;border-radius:99px;background:linear-gradient(90deg,#0ea5e9,#22d3ee);position:relative;box-shadow:0 0 14px rgba(34,211,238,.55)"><span style="position:absolute;right:3px;top:3px;width:24px;height:24px;border-radius:50%;background:#fff"></span></span></div>
<div style="display:flex;gap:12px;align-items:center;padding:12px 2px;border-bottom:1px solid rgba(99,102,241,.28)"><span style="width:34px;height:34px;border-radius:9px;background:#2e1065;display:grid;place-items:center;color:#c4b5fd">&gt;_</span><div style="flex:1"><b>Terminal</b><div style="color:var(--m);font-size:12px">الطرفية</div></div>
<span style="width:56px;height:30px;border-radius:99px;background:#334155;position:relative"><span style="position:absolute;left:3px;top:3px;width:24px;height:24px;border-radius:50%;background:#f8fafc"></span></span></div>
<div style="display:flex;gap:12px;align-items:center;padding:12px 2px"><span style="font-size:24px">📷</span><div style="flex:1"><b>Camera</b><div style="color:var(--m);font-size:12px">الكاميرا</div></div>
<span style="width:56px;height:30px;border-radius:99px;background:#334155;position:relative"><span style="position:absolute;left:3px;top:3px;width:24px;height:24px;border-radius:50%;background:#f8fafc"></span></span></div></div></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px;margin-bottom:12px"><span style="width:40px;height:40px;border-radius:12px;background:#451a03;border:1px solid #d97706;display:grid;place-items:center">🔔</span>
<div><b style="font-size:22px">Alerts</b><div style="color:#c4b5fd;font-size:12px">التنبيهات</div></div>
<span style="margin-left:auto;color:#a5b4fc;font-size:13px">View All &nbsp; عرض الكل ›</span></div>
<div style="border:1px solid rgba(245,158,11,.5);border-radius:14px;padding:13px 15px;display:flex;gap:13px;align-items:center;background:rgba(69,26,3,.18)"><span style="width:42px;height:42px;border-radius:11px;background:#451a03;border:1px solid #d97706;display:grid;place-items:center;color:#fbbf24;font-size:20px">⚠</span>
<div style="flex:1"><b>Potential secret detected in .env</b><div style="color:var(--m);font-size:12px;margin-top:4px">تم اكتشاف سر محتمل في .env.</div></div>
<div style="text-align:center"><span style="border:1px solid #f43f5e;color:#fda4af;border-radius:8px;padding:4px 13px;font-weight:700">High</span><div style="color:var(--m);font-size:11px;margin-top:4px">عالي</div></div>
<div style="text-align:right;color:#cbd5e1;font-size:13px">2m<div style="color:var(--m);font-size:11px;margin-top:4px">قبل دقيقتين ◷</div></div></div>
<div style="border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:13px 15px;display:flex;gap:13px;align-items:center;margin-top:10px"><span style="width:42px;height:42px;border-radius:11px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center;color:#c4b5fd;font-size:20px">i</span>
<div style="flex:1"><b>Tool access blocked: Terminal</b><div style="color:var(--m);font-size:12px;margin-top:4px">تم حظر الوصول إلى الأداة: الطرفية</div></div>
<div style="text-align:center"><span style="border:1px solid #8b5cf6;color:#c4b5fd;border-radius:8px;padding:4px 11px;font-weight:700">Medium</span><div style="color:var(--m);font-size:11px;margin-top:4px">متوسط</div></div>
<div style="text-align:right;color:#cbd5e1;font-size:13px">18m<div style="color:var(--m);font-size:11px;margin-top:4px">قبل 18 دقيقة ◷</div></div></div></div>
</div>`,

frameworks: `<div style="--c:linear-gradient(145deg,rgba(24,18,66,.97),rgba(5,8,30,.98));--b:rgba(124,92,255,.48);--m:#aaa0d8;font-family:Inter,system-ui,Arial,sans-serif;color:#f2f0ff;background:radial-gradient(600px 300px at 92% 0,rgba(124,58,237,.38),transparent 60%),radial-gradient(500px 260px at 0 55%,rgba(37,99,235,.2),transparent 60%),#04051a;padding:14px;display:grid;gap:12px;box-sizing:border-box">
<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:18px;box-shadow:0 0 28px rgba(124,58,237,.25);position:relative;overflow:hidden">
<svg viewBox="0 0 300 170" style="position:absolute;right:-25px;top:-15px;width:310px;opacity:.65"><g stroke="#6366f1"><path d="M30,140 L85,70 L145,95 L200,35 L265,70 L290,20 M85,70 L145,25 L200,35 M145,95 L185,140 L265,70"/></g><g fill="#67e8f9"><circle cx="30" cy="140" r="3"/><circle cx="85" cy="70" r="3"/><circle cx="145" cy="95" r="3"/><circle cx="200" cy="35" r="3"/><circle cx="265" cy="70" r="3"/><circle cx="185" cy="140" r="3"/></g></svg>
<div style="display:flex;gap:15px;align-items:flex-start;position:relative;flex-wrap:wrap"><div style="width:68px;height:68px;border-radius:17px;background:linear-gradient(145deg,#4c1d95,#1e3a8a);border:1px solid #8b5cf6;display:grid;place-items:center;font-size:32px;box-shadow:0 0 22px rgba(139,92,246,.6)">⚙</div>
<div style="flex:1;min-width:200px"><div style="font-size:31px;font-weight:800;line-height:1.1">AI Frameworks</div>
<div style="color:#c4b5fd;font-size:15px;margin-top:3px">محركات وأطر الذكاء الاصطناعي</div>
<div style="color:var(--m);font-size:13px;margin-top:8px">Train • Export • Run anywhere &nbsp;•&nbsp; درّب • صدّر • شغّل في أي مكان</div></div>
<span style="border:1px solid #22c55e;color:#4ade80;background:rgba(34,197,94,.12);border-radius:10px;padding:7px 13px;font-weight:800">● 4 Ready جاهزة</span></div>
<div style="margin-top:16px;border:1px solid rgba(99,102,241,.45);border-radius:14px;padding:13px 15px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;background:rgba(10,12,42,.65);position:relative">
<span style="font-size:28px">🔥</span><div><div style="color:var(--m);font-size:12px">Active Engine • المحرك النشط</div><b style="font-size:19px">PyTorch</b> <span style="background:#431407;border:1px solid #ea580c;color:#fdba74;border-radius:8px;padding:2px 9px;font-weight:700">v2.5</span></div>
<span style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap"><span style="border:1px solid #475569;border-radius:9px;padding:6px 11px;color:#cbd5e1;font-size:13px">▦ CUDA GPU</span><span style="border:1px solid #475569;border-radius:9px;padding:6px 11px;color:#cbd5e1;font-size:13px">🐍 Python 3.12</span><span style="border:1px solid #475569;border-radius:9px;padding:6px 11px;color:#cbd5e1;font-size:13px">⇄ ONNX Export</span></span></div></div>

<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
<div style="background:linear-gradient(145deg,rgba(67,20,7,.75),rgba(10,10,38,.98));border:1px solid #ea580c;border-radius:20px;padding:16px;box-shadow:0 0 20px rgba(234,88,12,.22);min-width:0">
<div style="display:flex;gap:11px;align-items:center"><span style="width:48px;height:48px;border-radius:13px;background:linear-gradient(145deg,#9a3412,#431407);border:1px solid #f97316;display:grid;place-items:center;font-size:26px">🔥</span>
<div><b style="font-size:21px">PyTorch</b><div style="color:#fdba74;font-size:12px">التدريب والبحث</div></div>
<span style="margin-left:auto;border:1px solid #22c55e;color:#4ade80;background:rgba(34,197,94,.1);border-radius:9px;padding:4px 10px;font-weight:700;font-size:12px">● Active نشط</span></div>
<div style="display:flex;justify-content:space-between;color:#cbd5e1;font-size:13px;margin-top:15px"><span>Version <b style="color:#fff">2.5.1</b></span><span>Backend <b style="color:#fff">CUDA</b></span></div>
<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--m);margin-top:13px"><span>Performance الأداء</span><b style="color:#fdba74">94%</b></div>
<div style="height:8px;border-radius:99px;background:#1e1b4b;margin-top:6px"><div style="width:94%;height:100%;border-radius:99px;background:linear-gradient(90deg,#ea580c,#fbbf24)"></div></div>
<div style="color:var(--m);font-size:12px;margin-top:11px;font-family:ui-monospace,monospace">torch • torchvision • torchaudio</div></div>

<div style="background:linear-gradient(145deg,rgba(69,26,3,.7),rgba(10,10,38,.98));border:1px solid #d97706;border-radius:20px;padding:16px;min-width:0">
<div style="display:flex;gap:11px;align-items:center"><span style="width:48px;height:48px;border-radius:13px;background:linear-gradient(145deg,#92400e,#451a03);border:1px solid #f59e0b;display:grid;place-items:center;font-size:25px;color:#fcd34d;font-weight:800">TF</span>
<div><b style="font-size:21px">TensorFlow</b><div style="color:#fcd34d;font-size:12px">الإنتاج والنشر</div></div>
<span style="margin-left:auto;border:1px solid #475569;color:#cbd5e1;border-radius:9px;padding:4px 10px;font-weight:700;font-size:12px">Ready جاهز</span></div>
<div style="display:flex;justify-content:space-between;color:#cbd5e1;font-size:13px;margin-top:15px"><span>Version <b style="color:#fff">2.18</b></span><span>Backend <b style="color:#fff">XLA</b></span></div>
<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--m);margin-top:13px"><span>Performance الأداء</span><b style="color:#fcd34d">88%</b></div>
<div style="height:8px;border-radius:99px;background:#1e1b4b;margin-top:6px"><div style="width:88%;height:100%;border-radius:99px;background:linear-gradient(90deg,#d97706,#fbbf24)"></div></div>
<div style="color:var(--m);font-size:12px;margin-top:11px;font-family:ui-monospace,monospace">tensorflow • keras • tflite</div></div>

<div style="background:linear-gradient(145deg,rgba(8,47,73,.75),rgba(10,10,38,.98));border:1px solid #0284c7;border-radius:20px;padding:16px;min-width:0">
<div style="display:flex;gap:11px;align-items:center"><span style="width:48px;height:48px;border-radius:13px;background:linear-gradient(145deg,#075985,#082f49);border:1px solid #38bdf8;display:grid;place-items:center;font-size:24px">⚡</span>
<div><b style="font-size:21px">JAX</b><div style="color:#7dd3fc;font-size:12px">السرعة والبحث</div></div>
<span style="margin-left:auto;border:1px solid #475569;color:#cbd5e1;border-radius:9px;padding:4px 10px;font-weight:700;font-size:12px">Ready جاهز</span></div>
<div style="display:flex;justify-content:space-between;color:#cbd5e1;font-size:13px;margin-top:15px"><span>Version <b style="color:#fff">0.4.35</b></span><span>Backend <b style="color:#fff">XLA</b></span></div>
<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--m);margin-top:13px"><span>Performance الأداء</span><b style="color:#7dd3fc">91%</b></div>
<div style="height:8px;border-radius:99px;background:#1e1b4b;margin-top:6px"><div style="width:91%;height:100%;border-radius:99px;background:linear-gradient(90deg,#0284c7,#22d3ee)"></div></div>
<div style="color:var(--m);font-size:12px;margin-top:11px;font-family:ui-monospace,monospace">jax • flax • optax</div></div>

<div style="background:linear-gradient(145deg,rgba(46,16,101,.8),rgba(10,10,38,.98));border:1px solid #7c3aed;border-radius:20px;padding:16px;min-width:0">
<div style="display:flex;gap:11px;align-items:center"><span style="width:48px;height:48px;border-radius:13px;background:linear-gradient(145deg,#5b21b6,#2e1065);border:1px solid #a78bfa;display:grid;place-items:center;font-size:24px;color:#c4b5fd">⇄</span>
<div><b style="font-size:21px">ONNX</b><div style="color:#c4b5fd;font-size:12px">التشغيل في أي مكان</div></div>
<span style="margin-left:auto;border:1px solid #475569;color:#cbd5e1;border-radius:9px;padding:4px 10px;font-weight:700;font-size:12px">Ready جاهز</span></div>
<div style="display:flex;justify-content:space-between;color:#cbd5e1;font-size:13px;margin-top:15px"><span>Version <b style="color:#fff">1.17</b></span><span>Runtime <b style="color:#fff">ORT</b></span></div>
<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--m);margin-top:13px"><span>Performance الأداء</span><b style="color:#c4b5fd">96%</b></div>
<div style="height:8px;border-radius:99px;background:#1e1b4b;margin-top:6px"><div style="width:96%;height:100%;border-radius:99px;background:linear-gradient(90deg,#7c3aed,#e879f9)"></div></div>
<div style="color:var(--m);font-size:12px;margin-top:11px;font-family:ui-monospace,monospace">onnx • onnxruntime • webgpu</div></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px;flex-wrap:wrap"><span style="width:38px;height:38px;border-radius:11px;background:#172554;border:1px solid #2563eb;display:grid;place-items:center;color:#7dd3fc">▥</span>
<b style="font-size:22px">Benchmark</b><span style="color:#c4b5fd">قياس الأداء</span>
<span style="margin-left:auto;border:1px solid #475569;border-radius:11px;overflow:hidden;font-size:13px"><b style="display:inline-block;background:linear-gradient(90deg,#4338ca,#2563eb);padding:7px 16px">Inference</b><span style="padding:7px 16px;color:#cbd5e1">Training</span></span></div>
<div style="display:grid;gap:12px;margin-top:16px">
<div style="display:flex;align-items:center;gap:12px"><span style="width:92px;font-weight:700">🔥 PyTorch</span><div style="flex:1;height:22px;border-radius:7px;background:#1e1b4b"><div style="width:72%;height:100%;border-radius:7px;background:linear-gradient(90deg,#ea580c,#f59e0b)"></div></div><b style="width:74px;text-align:right">18.4 ms</b></div>
<div style="display:flex;align-items:center;gap:12px"><span style="width:92px;font-weight:700">TF TensorFlow</span><div style="flex:1;height:22px;border-radius:7px;background:#1e1b4b"><div style="width:82%;height:100%;border-radius:7px;background:linear-gradient(90deg,#d97706,#fbbf24)"></div></div><b style="width:74px;text-align:right">21.0 ms</b></div>
<div style="display:flex;align-items:center;gap:12px"><span style="width:92px;font-weight:700">⚡ JAX</span><div style="flex:1;height:22px;border-radius:7px;background:#1e1b4b"><div style="width:64%;height:100%;border-radius:7px;background:linear-gradient(90deg,#0284c7,#22d3ee)"></div></div><b style="width:74px;text-align:right">16.2 ms</b></div>
<div style="display:flex;align-items:center;gap:12px"><span style="width:92px;font-weight:700">⇄ ONNX</span><div style="flex:1;height:22px;border-radius:7px;background:#1e1b4b"><div style="width:52%;height:100%;border-radius:7px;background:linear-gradient(90deg,#7c3aed,#e879f9);box-shadow:0 0 14px rgba(168,85,247,.6)"></div></div><b style="width:74px;text-align:right;color:#e879f9">12.8 ms</b></div></div>
<div style="color:var(--m);font-size:12px;margin-top:11px">ResNet-50 • Batch 32 • GPU &nbsp;•&nbsp; الأقل أسرع — lower is faster</div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px;margin-bottom:13px"><span style="width:38px;height:38px;border-radius:11px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center;color:#c4b5fd">▦</span>
<b style="font-size:22px">Compare Engines</b><span style="color:#c4b5fd">مقارنة المحركات</span></div>
<div style="border:1px solid rgba(99,102,241,.45);border-radius:14px;overflow:hidden">
<div style="display:grid;grid-template-columns:1.3fr .8fr .8fr 1.3fr;padding:12px 14px;color:var(--m);font-size:12px;border-bottom:1px solid rgba(99,102,241,.35)"><span>Framework الإطار</span><span>Speed السرعة</span><span>Memory الذاكرة</span><span>Best For الأفضل لـ</span></div>
<div style="display:grid;grid-template-columns:1.3fr .8fr .8fr 1.3fr;padding:13px 14px;border-bottom:1px solid rgba(99,102,241,.28);align-items:center"><b>🔥 PyTorch</b><span style="color:#fdba74;font-weight:700">Fast</span><span>2.1 GB</span><span style="color:#cbd5e1">Research &amp; Training</span></div>
<div style="display:grid;grid-template-columns:1.3fr .8fr .8fr 1.3fr;padding:13px 14px;border-bottom:1px solid rgba(99,102,241,.28);align-items:center"><b>TF TensorFlow</b><span style="color:#fcd34d;font-weight:700">Fast</span><span>2.4 GB</span><span style="color:#cbd5e1">Production &amp; Mobile</span></div>
<div style="display:grid;grid-template-columns:1.3fr .8fr .8fr 1.3fr;padding:13px 14px;border-bottom:1px solid rgba(99,102,241,.28);align-items:center"><b>⚡ JAX</b><span style="color:#7dd3fc;font-weight:700">Very Fast</span><span>1.8 GB</span><span style="color:#cbd5e1">TPU &amp; Research</span></div>
<div style="display:grid;grid-template-columns:1.3fr .8fr .8fr 1.3fr;padding:13px 14px;align-items:center"><b>⇄ ONNX</b><span style="color:#e879f9;font-weight:700">Fastest</span><span>0.9 GB</span><span style="color:#cbd5e1">Deploy Everywhere</span></div></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px;flex-wrap:wrap"><span style="width:38px;height:38px;border-radius:11px;background:#500724;border:1px solid #db2777;display:grid;place-items:center">⇄</span>
<div><b style="font-size:22px">Export Pipeline</b><div style="color:#c4b5fd;font-size:12px">خط تصدير النموذج</div></div>
<span style="margin-left:auto;border:1px solid #22c55e;color:#4ade80;background:rgba(34,197,94,.1);border-radius:9px;padding:5px 11px;font-weight:700">✓ model.onnx • 42 MB</span></div>
<div style="display:flex;align-items:center;gap:8px;margin-top:16px;text-align:center;flex-wrap:wrap">
<div style="flex:1;min-width:104px;border:1px solid #ea580c;border-radius:13px;padding:12px 6px;background:rgba(67,20,7,.45)"><div style="font-size:24px">🔥</div><b>PyTorch</b><div style="color:var(--m);font-size:11px">model.pt</div></div><span style="color:#818cf8;font-size:20px">→</span>
<div style="flex:1;min-width:104px;border:1px solid #7c3aed;border-radius:13px;padding:12px 6px;background:rgba(46,16,101,.5)"><div style="font-size:24px;color:#c4b5fd">⇄</div><b>ONNX</b><div style="color:var(--m);font-size:11px">model.onnx</div></div><span style="color:#818cf8;font-size:20px">→</span>
<div style="flex:1;min-width:104px;border:1px solid #0284c7;border-radius:13px;padding:12px 6px;background:rgba(8,47,73,.5)"><div style="font-size:24px">▦</div><b>WebGPU</b><div style="color:var(--m);font-size:11px">Browser</div></div><span style="color:#818cf8;font-size:20px">→</span>
<div style="flex:1;min-width:104px;border:1px solid #16a34a;border-radius:13px;padding:12px 6px;background:rgba(5,46,22,.45)"><div style="font-size:24px">🚀</div><b>Deploy</b><div style="color:var(--m);font-size:11px">Production</div></div></div>
<div style="margin-top:14px;background:linear-gradient(90deg,#6d28d9,#2563eb);border-radius:14px;padding:15px;text-align:center;font-size:19px;font-weight:800;box-shadow:0 0 22px rgba(99,102,241,.5)">⇄ Convert Model <span style="font-size:14px">تحويل النموذج</span></div></div>

<div style="background:var(--c);border:1px solid var(--b);border-radius:20px;padding:16px">
<div style="display:flex;align-items:center;gap:11px;margin-bottom:6px"><span style="width:38px;height:38px;border-radius:11px;background:#2e1065;border:1px solid #7c3aed;display:grid;place-items:center">📦</span>
<b style="font-size:22px">Installed Packages</b><span style="color:#c4b5fd">الحزم المثبتة</span>
<span style="margin-left:auto;color:#4ade80;font-size:13px;font-weight:700">● All Updated محدثة</span></div>
<div style="display:grid;font-family:ui-monospace,monospace">
<div style="display:flex;gap:11px;align-items:center;padding:11px 2px;border-bottom:1px solid rgba(99,102,241,.28)"><span>🔥</span><b style="flex:1">torch</b><span style="color:var(--m)">2.5.1+cu124</span><span style="color:#4ade80">✓</span></div>
<div style="display:flex;gap:11px;align-items:center;padding:11px 2px;border-bottom:1px solid rgba(99,102,241,.28)"><span style="color:#f59e0b;font-weight:800">TF</span><b style="flex:1">tensorflow</b><span style="color:var(--m)">2.18.0</span><span style="color:#4ade80">✓</span></div>
<div style="display:flex;gap:11px;align-items:center;padding:11px 2px;border-bottom:1px solid rgba(99,102,241,.28)"><span>⚡</span><b style="flex:1">jax</b><span style="color:var(--m)">0.4.35</span><span style="color:#4ade80">✓</span></div>
<div style="display:flex;gap:11px;align-items:center;padding:11px 2px"><span style="color:#c4b5fd">⇄</span><b style="flex:1">onnxruntime</b><span style="color:var(--m)">1.19.2</span><span style="color:#4ade80">✓</span></div></div></div>
</div>`,
  };
  SCENES.tok += SCENES.datasets;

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
      var PILL = { assistant:["1","Assistant","المساعد"], modelslab:["2","Models Lab","مختبر النماذج"], llm:["3","LLM","النماذج اللغوية"], tok:["4·5","Tokenizers / Datasets","المحللات / البيانات"], embed:["6","Embeddings","المتجهات"], rag:["7","RAG","الاسترجاع"], training:["8","Training Lab","مختبر التدريب"], mldl:["9","ML / DL","تعلم الآلة"], finetune:["10","Fine-tuning","الضبط الدقيق"], agents:["11","Agents","الوكلاء"], eval:["12","Evaluation","التقييم"], frameworks:["✦","Frameworks","المحركات"], mlops:["13","MLOps","النشر والمراقبة"], remote:["14","Runtime","بيئة التشغيل"], multimodal:["15","Multimodal","متعدد الوسائط"], research:["16","AI Research","البحث"], security:["17","AI Security","الأمان"] };
      var pill = PILL[sec.id] || [String(SECTIONS.indexOf(sec) + 1), sec.n, meta.ar];
      UI.body.style.setProperty("--nx-acc", meta.c);
      var pn=document.getElementById("nxaiPillNum"), pm=document.getElementById("nxaiPillName"), pa=document.getElementById("nxaiPillAr");
      if(pn)pn.textContent=pill[0]; if(pm)pm.textContent=pill[1]; if(pa)pa.textContent=pill[2];
      try {
        var scene = NX.el("div", { class: "nxp-scene", id: "nxpScene" });
        var chip = NX.el("span", { class: "nxp-demo-chip", id: "nxpDemoChip" }, [
          NX.el("span", { text: "Demo · تجريبي — أمثلة من الصور، مش مشروعك" }),
          NX.el("button", { type: "button", id: "nxpDemoToggle", text: demoOn() ? "Hide" : "Show" })
        ]);
        scene.appendChild(chip);
        var sceneBody = NX.el("div", { class: "nxp-scene-body", html: SCENES[sec.id] || "" });
        if (!demoOn()) sceneBody.style.display = "none";
        scene.appendChild(sceneBody);
        chip.querySelector("#nxpDemoToggle").onclick = function () {
          var on = sceneBody.style.display === "none";
          sceneBody.style.display = on ? "" : "none";
          setDemo(on);
          this.textContent = on ? "Hide" : "Show";
        };
        UI.body.appendChild(scene);
        var live = NX.el("div", { class: "nxp-live", id: "nxpLive" }, [
          NX.el("div", { class: "nxp-live-h" }, [NX.el("span", { text: "Live Tools" }), NX.el("i", { text: "أدواتك الحقيقية — شغالة زي ما هي" })])
        ]);
        UI.body.appendChild(live);
        def.render(live); decorate(live, sec.id);
        sceneBody.querySelectorAll("button").forEach(function (b) {
          b.title = "Demo · تجريبي — الأدوات الحقيقية تحت";
          b.onclick = function () { live.scrollIntoView({ behavior: "smooth", block: "start" }); };
        });
        sceneBody.querySelectorAll("input,textarea").forEach(function (f) { f.readOnly = true; f.title = "Demo · تجريبي"; });
        sceneBody.querySelectorAll("select").forEach(function (f) { f.disabled = true; f.title = "Demo · تجريبي"; });
      }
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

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
    l.id = "nxai-css"; l.rel = "stylesheet"; l.href = NX.base + "ui/nxai.css?v=20261230-pro1";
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
          NX.el("span", { class: "nxai-subtitle", text: "AI ENGINEERING WORKSPACE" })
        ]),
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
    [["assistant","✦","Assistant","المساعد"],["modelslab","⬢","Models","النماذج"],["training","▥","Training","التدريب"],["rag","▤","RAG","الاسترجاع"]].forEach(function (q) {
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



  /* عنوان قسم رفيع كما الصور: SECTION n + اسم كبير + عربي صغير، بلا Hero */
  function sectionTitle(body, pill, meta) {
    var t = NX.el("div", { class: "nxai-sectitle" }, [
      NX.el("span", { class: "nxai-secnum", text: "SECTION " + pill[0] }),
      NX.el("div", { class: "nxai-sectitle-row" }, [
        NX.el("b", { text: pill[1] }),
        NX.el("i", { text: pill[2] })
      ])
    ]);
    body.insertBefore(t, body.firstChild);
  }

  /* Assistant كما صورته: سطر حالة، محادثة، أدوات، اقتراحات، حقل إرسال — كلها حقيقية */
  function assistantLayout(body) {
    try {
      var card = body.querySelector(".nxai-card"); if (!card) return;
      card.classList.add("nxai-assistant");
      var h = card.querySelector(":scope > h3"); if (h) h.remove();
      var chat = card.querySelector(".nxai-chat");
      var input = card.querySelector("textarea");
      var selects = card.querySelectorAll("select");
      var btns = Array.prototype.slice.call(card.querySelectorAll(":scope > .nxai-row button, :scope button.nxai-btn"));
      var sendBtn = btns.filter(function(b){return /إرسال/.test(b.textContent);})[0];
      var stopBtn = btns.filter(function(b){return /إيقاف/.test(b.textContent);})[0];
      var others = btns.filter(function(b){return b!==sendBtn && b!==stopBtn;});
      if (input) { input.placeholder = "Ask anything … اسأل المساعد"; input.style.minHeight = "44px"; }
      if (sendBtn) { sendBtn.textContent = "➤"; sendBtn.classList.add("nxai-send"); sendBtn.title = "Send · إرسال"; }
      if (stopBtn) { stopBtn.textContent = "■ Stop / إيقاف"; stopBtn.classList.add("nxai-stop"); }
      /* سطر الحالة: حالة شبكة حقيقية من navigator.onLine + أحداث online/offline */
      var onlineBadge = NX.el("span", { class: "nxai-online", role: "status", "aria-live": "polite" });
      function paintOnline() {
        var on = navigator.onLine !== false;
        onlineBadge.classList.toggle("off", !on);
        onlineBadge.innerHTML = "<i></i> " + (on ? "Online · متصل" : "Offline · غير متصل");
        onlineBadge.title = on ? "الجهاز متصل بالشبكة دلوقتي" : "مفيش شبكة — الردود السحابية مش هتشتغل، والمحلي بس هو المتاح";
      }
      paintOnline();
      window.addEventListener("online", paintOnline);
      window.addEventListener("offline", paintOnline);
      var status = NX.el("div", { class: "nxai-statusline" }, [onlineBadge]);
      Array.prototype.forEach.call(selects, function(sel){ status.appendChild(sel); });
      card.insertBefore(status, card.firstChild);
      /* أدوات صادقة: كل زر يعمل فعلاً ومسمى بما يفعله بالضبط */
      function goEditor(panelName) {
        close();
        try { if (typeof window.showPage === "function") window.showPage("editor"); } catch (e) {}
        if (panelName) {
          try {
            if (window.state) window.state.panel = panelName;
            if (typeof window.renderRail === "function") window.renderRail();
            if (typeof window.renderPanel === "function") window.renderPanel();
          } catch (e) {}
        }
      }
      var tools = NX.el("div", { class: "nxai-tools" });
      [["</> Code","رجوع للمحرر والكود الحالي",function(){goEditor(null);}],
       ["▤ Files","فتح ملفات المشروع في المحرر",function(){goEditor("files");}],
       ["⌕ Search","بحث في ملفاتك (RAG)",function(){open("rag");}],
       ["▶ Run Code","تشغيل ملفك الحالي في المحرر",function(){
          goEditor(null);
          setTimeout(function(){
            var rb = document.getElementById("runBtn");
            if (rb) rb.click();
          }, 120);
        }]].forEach(function(t){
        tools.appendChild(NX.el("button",{type:"button",class:"nxai-tool",title:t[1],"aria-label":t[1],onclick:t[2]},[NX.el("span",{text:t[0]}),NX.el("small",{text:t[1]})]));
      });
      if (chat && chat.nextSibling) card.insertBefore(tools, chat.nextSibling); else card.appendChild(tools);
      /* اقتراحات تملأ الحقل فعلياً */
      var sugg = NX.el("div", { class: "nxai-sugg" }, [NX.el("div",{class:"nxai-sugg-title",text:"✦ Suggested prompts · اقتراحات"})]);
      var grid = NX.el("div",{class:"nxai-sugg-grid"});
      [["Explain this code","اشرح هذا الكود"],["Optimize my model","حسّن النموذج"],["Create RAG pipeline","إنشاء نظام RAG"],["Debug error","إصلاح الخطأ"]].forEach(function(p){
        grid.appendChild(NX.el("button",{type:"button",class:"nxai-sugg-btn",onclick:function(){ if(input){input.value=p[0]; input.focus();} }},
          [NX.el("b",{text:p[0]}),NX.el("i",{text:p[1]})]));
      });
      sugg.appendChild(grid);
      card.insertBefore(sugg, input || null);
      /* حقل الإرسال: textarea + زر إرسال في صف واحد، والإيقاف والأزرار الأخرى بجانبه */
      var composer = NX.el("div",{class:"nxai-composer"});
      if (input) composer.appendChild(input);
      if (sendBtn) composer.appendChild(sendBtn);
      card.appendChild(composer);
      var extra = NX.el("div",{class:"nxai-extra"});
      if (stopBtn) extra.appendChild(stopBtn);
      others.forEach(function(b){ extra.appendChild(b); });
      card.appendChild(extra);
      card.querySelectorAll(":scope > .nxai-row").forEach(function(r){ if(!r.children.length) r.remove(); });
    } catch(e) {}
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
      var PILL = { assistant:["1","Assistant","المساعد"], modelslab:["2","Models Lab","مختبر النماذج"], llm:["3","LLM","النماذج اللغوية"], tok:["4·5","Tokenizers / Datasets","المحللات / البيانات"], embed:["6","Embeddings","المتجهات"], rag:["7","RAG","الاسترجاع"], training:["8","Training Lab","مختبر التدريب"], mldl:["9","ML / DL","تعلم الآلة"], finetune:["10","Fine-tuning","الضبط الدقيق"], agents:["11","Agents","الوكلاء"], eval:["12","Evaluation","التقييم"], frameworks:["✦","Frameworks","المحركات"], mlops:["13","MLOps","النشر والمراقبة"], remote:["14","Runtime","بيئة التشغيل"], multimodal:["15","Multimodal","متعدد الوسائط"], research:["16","AI Research","البحث"], security:["17","AI Security","الأمان"] };
      var pill = PILL[sec.id] || [String(SECTIONS.indexOf(sec) + 1), sec.n, meta.ar];
      UI.body.style.setProperty("--nx-acc", meta.c);
      var pn=document.getElementById("nxaiPillNum"), pm=document.getElementById("nxaiPillName"), pa=document.getElementById("nxaiPillAr");
      if(pn)pn.textContent=pill[0]; if(pm)pm.textContent=pill[1]; if(pa)pa.textContent=pill[2];
      try {
        if (STEPS[sec.id]) {
          var steps = NX.el("div", { class: "nxai-steps" });
          STEPS[sec.id].forEach(function (st, i) {
            steps.appendChild(NX.el("button", { type: "button", class: "nxai-step" + (i === 0 ? " now" : ""),
              title: st[0] + " · " + st[1],
              onclick: function () {
                var cards = UI.body.querySelectorAll(".nxai-card,.nxai-panel");
                var target = cards[Math.min(i, cards.length - 1)] || UI.body.querySelector("input,select,textarea,button.nxai-btn");
                if (target) { target.scrollIntoView({ behavior: "smooth", block: "start" }); var f = target.querySelector && target.querySelector("input,select,textarea"); if (f) setTimeout(function(){ try{f.focus();}catch(e){} }, 350); }
                steps.querySelectorAll(".nxai-step").forEach(function(x){x.classList.remove("now");}); this.classList.add("now");
              } }, [
              NX.el("b", { text: String(i + 1) }),
              NX.el("span", {}, [NX.el("strong", { text: st[0] }), NX.el("i", { text: st[1] })])
            ]));
          });
          UI.body.appendChild(steps);
        }
        /* مسار موجّه في طبقة العرض فقط: يربط الأقسام الحالية عبر NX.ui.show
           دون أي محرك بديل — خطوات Instinct كما هي. */
        var PATH = ["tok","embed","rag","training","eval","mlops"];
        if (PATH.indexOf(sec.id) > -1) {
          var pathBar = NX.el("nav", { class: "nxai-path", "aria-label": "مسار موجّه: من البيانات للنشر" });
          pathBar.appendChild(NX.el("span", { class: "nxai-path-title", text: "المسار الموجّه" }));
          PATH.forEach(function (pid, pi) {
            var psec = SECTIONS.filter(function (x) { return x.id === pid; })[0];
            var pmeta = META[pid] || {};
            if (pi > 0) pathBar.appendChild(NX.el("span", { class: "nxai-path-arrow", text: "←", "aria-hidden": "true" }));
            pathBar.appendChild(NX.el("button", {
              type: "button",
              class: "nxai-path-step" + (pid === sec.id ? " now" : ""),
              "aria-current": pid === sec.id ? "step" : null,
              title: (psec ? psec.n : pid) + " · " + (pmeta.ar || ""),
              onclick: function () { open(pid); }
            }, [NX.el("b", { text: String(pi + 1) }), NX.el("span", { text: pmeta.ar || pid })]));
          });
          UI.body.appendChild(pathBar);
        }
        def.render(UI.body);
        decorate(UI.body, sec.id);
        if (sec.id === "assistant") assistantLayout(UI.body);
        sectionTitle(UI.body, pill, meta);
        if (!UI.body.querySelector("button,input,select,textarea")) {
          var NEXT = { mlops:["training","▶ Train a Model · درّب نموذج الأول"], research:["training","▶ Run Training · شغّل تدريب"], eval:["training","▶ Train First · درّب الأول"] };
          var nx = NEXT[sec.id] || ["assistant","▶ Open Assistant · افتح المساعد"];
          UI.body.appendChild(NX.el("div",{class:"nxai-card nxai-emptycard"},[
            NX.el("p",{text:"Nothing here yet · لسه فاضي — دي أول خطوة حقيقية:"}),
            NX.el("button",{type:"button",class:"nxai-btn primary",text:nx[1],onclick:function(){open(nx[0]);}})
          ]));
        }
        glossary(sec.id);
        if (!UI.body.querySelector("button,input,select,textarea,.nxai-card")) {
          UI.body.appendChild(NX.el("div", { class: "nxai-empty" }, [
            NX.el("b", { text: "Nothing here yet" }),
            NX.el("i", { text: "لسه فاضي — ابدأ من الأدوات اللي هتظهر هنا لما تشتغل." })
          ]));
        }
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

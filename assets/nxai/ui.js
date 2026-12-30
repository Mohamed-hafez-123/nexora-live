/* Nexora AI Engineering — واجهة المساحة (mount + تنقل 16 قسم) */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  var SECTIONS = [
    { id: "assistant",  n: "Assistant",                  g: "sections-a", d: "محادثة بالسياق", deps:["llm","vector"] },
    { id: "modelslab",  n: "Models Lab",                 g: "sections-a", d: "المزوّدون والنماذج", deps:["llm"] },
    { id: "llm",        n: "LLM / HF",                   g: "sections-a", d: "كتالوج Hugging Face", deps:[] },
    { id: "tok",        n: "Tokenizers / Datasets",      g: "sections-a", d: "تقطيع وبيانات", deps:["tokenizer","dataset"] },
    { id: "embed",      n: "Embeddings",                 g: "sections-a", d: "تمثيل نصي", deps:["embed"] },
    { id: "rag",        n: "RAG / Vector DB",            g: "sections-a", d: "فهرس واسترجاع", deps:["vector","embed"] },
    { id: "mldl",       n: "ML / DL",                    g: "sections-b", d: "تدريب تفاعلي", deps:["train","dataset"] },
    { id: "frameworks", n: "PyTorch / TF / JAX / ONNX",  g: "sections-b", d: "حالة المحركات", deps:["train"] },
    { id: "training",   n: "Training Lab",               g: "sections-b", d: "خط تدريب كامل", deps:["train","dataset"] },
    { id: "finetune",   n: "Fine-tuning / LoRA",         g: "sections-b", d: "ضبط وكمّية", deps:["train"] },
    { id: "agents",     n: "Agents / MCP / A2A",         g: "sections-b", d: "وكلاء وأدوات", deps:["agents","llm"] },
    { id: "multimodal", n: "Multimodal",                 g: "sections-b", d: "صورة وصوت", deps:[] },
    { id: "eval",       n: "Evaluation",                 g: "sections-c", d: "قياس ومقارنة", deps:["eval","train","dataset"] },
    { id: "mlops",      n: "MLOps / Serving",            g: "sections-c", d: "سجل النماذج", deps:["train"] },
    { id: "research",   n: "AI Research",                g: "sections-c", d: "تجارب قابلة للتكرار", deps:[] },
    { id: "security",   n: "Security / Privacy",         g: "sections-c", d: "أسرار وسياسة", deps:["security"] },
    { id: "remote",     n: "Remote Runtime",             g: "sections-c", d: "GPU بعيد", deps:["remote"] }
  ];
  var loadedGroups = {};

  var UI = NX.ui = { root: null, body: null, mounted: false, current: null };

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



  function injectCss() {
    if (document.getElementById("nxai-css")) return;
    var l = document.createElement("link");
    l.id = "nxai-css"; l.rel = "stylesheet"; l.href = NX.base + "ui/nxai.css";
    document.head.appendChild(l);
  }

  function build() {
    var root = NX.el("div", { id: "nxai-root", class: "nxai-root", "data-open": "0" });
    var head = NX.el("div", { class: "nxai-head" }, [
      NX.el("div", { class: "nxai-brand" }, [
        NX.el("span", { class: "nxai-logo", text: "AI" }),
        NX.el("span", { class: "nxai-title", text: "AI Engineering" })
      ]),
      NX.el("div", { class: "nxai-head-actions" }, [
        NX.el("button", { class: "nxai-icon", id: "nxaiBack", title: "رجوع للكود", text: "‹" }),
        NX.el("button", { class: "nxai-icon", id: "nxaiClose", title: "إغلاق", text: "×" })
      ])
    ]);
    var rail = NX.el("nav", { class: "nxai-rail", id: "nxaiRail" });
    SECTIONS.forEach(function (s) {
      rail.appendChild(NX.el("button", {
        class: "nxai-nav", "data-sec": s.id,
        onclick: function () { open(s.id); }
      }, [
        NX.el("b", { text: s.n }),
        NX.el("i", { text: s.d })
      ]));
    });
    var body = NX.el("div", { class: "nxai-body", id: "nxaiBody" });
    root.appendChild(head);
    root.appendChild(NX.el("div", { class: "nxai-main" }, [rail, body]));
    document.body.appendChild(root);
    UI.root = root; UI.body = body;
    document.getElementById("nxaiClose").onclick = close;
    document.getElementById("nxaiBack").onclick = close;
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
      // أول الشريط (يمين في RTL) حتى يظهر بلا سحب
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
          // نخرجه من الشريط: Core بيخفي .symBar لما Monaco يشتغل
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
      return "sumbar-first";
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
    document.documentElement.classList.remove("nxai-open");
  }
  UI.open = open; UI.close = close;

  function show(id) {
    var sec = SECTIONS.filter(function (s) { return s.id === id; })[0] || SECTIONS[0];
    UI.current = sec.id;
    NX.ls.set("lastSection", sec.id);
    Array.prototype.forEach.call(document.querySelectorAll(".nxai-nav"), function (b) {
      b.classList.toggle("on", b.getAttribute("data-sec") === sec.id);
    });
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
      try { def.render(UI.body); }
      catch (e) { NX.log("render:" + sec.id, e); UI.body.innerHTML = '<div class="nxai-card"><h3>خطأ في العرض</h3><p>' + NX.esc(e.message) + "</p></div>"; }
    }).catch(function (e) {
      NX.log("group:" + sec.g, e);
      UI.body.innerHTML = '<div class="nxai-card"><h3>تعذر تحميل القسم</h3><p>' + NX.esc(e.message) + '</p><p class="nxai-dim">تأكد أن ملفات assets/nxai موجودة كاملة.</p></div>';
    });
  }
  UI.show = show;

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
})();

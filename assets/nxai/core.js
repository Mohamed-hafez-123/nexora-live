/* Nexora AI Engineering — core
   ملكية: مسار AI. لا يعدل أي ملف من Core IDE.
   كل شيء داخل #nxai-root، وبادئة nxai، وتخزين nxai:
*/
(function () {
  "use strict";
  if (window.__NXAI && window.__NXAI.version) return;

  var VERSION = "1.0.0";
  var BASE = (function () {
    try {
      var s = document.currentScript && document.currentScript.src;
      if (s) return s.replace(/core\.js.*$/, "");
    } catch (e) {}
    return "assets/nxai/";
  })();

  var NX = {
    version: VERSION,
    base: BASE,
    modules: {},
    ready: false,
    _events: {},
    _store: {},
    _lsPrefix: "nxai:"
  };

  /* ---------- أحداث ---------- */
  NX.on = function (name, fn) {
    (NX._events[name] || (NX._events[name] = [])).push(fn);
    return function () { NX.off(name, fn); };
  };
  NX.off = function (name, fn) {
    var a = NX._events[name] || [];
    var i = a.indexOf(fn); if (i > -1) a.splice(i, 1);
  };
  NX.emit = function (name, detail) {
    var ev;
    try { ev = new CustomEvent("nxai:" + name, { detail: detail }); }
    catch (e) { ev = document.createEvent("CustomEvent"); ev.initCustomEvent("nxai:" + name, true, true, detail); }
    try { document.dispatchEvent(ev); } catch (e) {}
    (NX._events[name] || []).slice().forEach(function (f) {
      try { f(detail); } catch (e) { NX.log("event:" + name, e); }
    });
  };

  /* ---------- سجل أخطاء صامت ---------- */
  NX.log = function (where, err) {
    try {
      NX._logs = NX._logs || [];
      NX._logs.push({ t: Date.now(), where: String(where), msg: String((err && err.message) || err || "") });
      if (NX._logs.length > 300) NX._logs.shift();
    } catch (e) {}
  };

  /* ---------- تخزين ---------- */
  NX.ls = {
    get: function (k, d) {
      try { var v = localStorage.getItem(NX._lsPrefix + k); return v == null ? d : JSON.parse(v); }
      catch (e) { return d; }
    },
    set: function (k, v) {
      try { localStorage.setItem(NX._lsPrefix + k, JSON.stringify(v)); return true; }
      catch (e) { NX.log("ls.set", e); return false; }
    },
    del: function (k) { try { localStorage.removeItem(NX._lsPrefix + k); } catch (e) {} }
  };

  var dbp = null;
  function openDB() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error("no indexedDB"));
      var r = indexedDB.open("nxai-store", 1);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
        if (!db.objectStoreNames.contains("vectors")) db.createObjectStore("vectors");
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  NX.idb = {
    get: function (store, key) {
      return openDB().then(function (db) {
        return new Promise(function (res, rej) {
          var q = db.transaction(store, "readonly").objectStore(store).get(key);
          q.onsuccess = function () { res(q.result); };
          q.onerror = function () { rej(q.error); };
        });
      });
    },
    put: function (store, key, val) {
      return openDB().then(function (db) {
        return new Promise(function (res, rej) {
          var q = db.transaction(store, "readwrite").objectStore(store).put(val, key);
          q.onsuccess = function () { res(true); };
          q.onerror = function () { rej(q.error); };
        });
      });
    },
    del: function (store, key) {
      return openDB().then(function (db) {
        return new Promise(function (res, rej) {
          var q = db.transaction(store, "readwrite").objectStore(store).delete(key);
          q.onsuccess = function () { res(true); };
          q.onerror = function () { rej(q.error); };
        });
      });
    },
    keys: function (store) {
      return openDB().then(function (db) {
        return new Promise(function (res, rej) {
          var q = db.transaction(store, "readonly").objectStore(store).getAllKeys();
          q.onsuccess = function () { res(q.result || []); };
          q.onerror = function () { rej(q.error); };
        });
      });
    }
  };

  /* ---------- أدوات DOM ---------- */
  NX.el = function (tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "class") e.className = attrs[k];
      else if (k === "html") e.innerHTML = attrs[k];
      else if (k === "text") e.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) {
      if (c == null) return;
      e.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return e;
  };
  NX.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  NX.bytes = function (n) {
    n = Number(n) || 0;
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(1) + " MB";
  };
  NX.download = function (name, text, mime) {
    try {
      var b = new Blob([text], { type: mime || "application/json;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      return true;
    } catch (e) { NX.log("download", e); return false; }
  };

  /* ---------- لوحة الإشعار ---------- */
  NX.toast = function (msg, kind) {
    var host = NX.ui && NX.ui.root;
    if (!host) { NX.log("toast", msg); return; }
    var t = NX.el("div", { class: "nxai-toast " + (kind || ""), text: String(msg) });
    host.appendChild(t);
    setTimeout(function () { t.classList.add("out"); }, 2200);
    setTimeout(function () { t.remove(); }, 2800);
  };

  /* ---------- حالة السياسة ---------- */
  var policyDefault = { allowCloud: true, redactSecrets: true, audit: true, maxContextBytes: 32768, maxFiles: 8 };
  NX.policy = {
    get: function () {
      var p = NX.ls.get("policy", null) || {};
      var out = {};
      Object.keys(policyDefault).forEach(function (k) {
        out[k] = (k in p) ? p[k] : policyDefault[k];
      });
      return out;
    },
    set: function (patch) {
      var p = NX.policy.get();
      Object.keys(patch || {}).forEach(function (k) { p[k] = patch[k]; });
      NX.ls.set("policy", p);
      NX.emit("policy", p);
      return p;
    }
  };

  /* ---------- سجل التدقيق ---------- */
  NX.audit = {
    add: function (entry) {
      if (!NX.policy.get().audit) return;
      var a = NX.ls.get("audit", []);
      a.unshift(Object.assign({ t: Date.now() }, entry));
      if (a.length > 200) a.length = 200;
      NX.ls.set("audit", a);
    },
    list: function () { return NX.ls.get("audit", []); },
    clear: function () { NX.ls.set("audit", []); }
  };

  /* ---------- قراءة سياق المحرر (قراءة فقط) ---------- */
  NX.ctx = {
    ta: function () { return document.getElementById("ta"); },
    code: function () { var t = NX.ctx.ta(); return t ? t.value : ""; },
    selection: function () {
      var t = NX.ctx.ta();
      if (!t) return "";
      try {
        var s = t.value.slice(t.selectionStart, t.selectionEnd);
        return s || "";
      } catch (e) { return ""; }
    },
    project: function () {
      try { if (typeof window.proj === "function") return window.proj(); } catch (e) {}
      return null;
    },
    files: function () {
      var p = NX.ctx.project();
      if (!p || !p.files) return [];
      return p.files.map(function (f) {
        return { name: f.name || "file", code: String(f.code || "") };
      });
    },
    activeName: function () {
      try { if (typeof window.file === "function") { var f = window.file(); if (f && f.name) return f.name; } } catch (e) {}
      var p = NX.ctx.project();
      return p && p.files && p.files.length ? (p.files[0].name || "main") : "main";
    },
    lang: function () {
      try { if (typeof window.lang === "function") return window.lang().id; } catch (e) {}
      return "python";
    },
    /* المحرر الفعّال: Monaco لو شغال، وإلا #ta */
    editor: function () {
      try {
        if (document.body.classList.contains("monacoOn") && window.__proMonaco &&
            window.__proMonaco.editor && window.__proMonaco.editor.getModel())
          return window.__proMonaco.editor;
      } catch (e) {}
      return null;
    },
    /* قراءة الكود من المحرر الفعّال */
    read: function () {
      var ed = NX.ctx.editor();
      if (ed) { try { return ed.getModel().getValue(); } catch (e) {} }
      var ta = NX.ctx.ta();
      return ta ? ta.value : "";
    },
    /* إدخال نص عند المؤشر (لا يحذف تحديدًا)، مع تحديث التطبيق */
    insert: function (text) {
      text = String(text == null ? "" : text);
      if (!text) return { ok: false, why: "نص فاضي" };
      var ed = NX.ctx.editor();
      if (ed) {
        try {
          var model = ed.getModel();
          var sel = ed.getSelection();
          var pos = sel ? { lineNumber: sel.endLineNumber, column: sel.endColumn } : (ed.getPosition() || { lineNumber: 1, column: 1 });
          var R = (window.monaco && window.monaco.Range) || null;
          var range = R ? new R(pos.lineNumber, pos.column, pos.lineNumber, pos.column) : null;
          if (range) {
            ed.executeEdits("nxai", [{ range: range, text: text, forceMoveMarkers: true }]);
          } else {
            ed.setPosition(pos);
            ed.trigger("nxai", "type", { text: text });
          }
          ed.focus();
          var after = model.getValue();
          var ok = after.indexOf(text) > -1;
          // مزامنة احتياطية لو التطبيق ما زامنش
          var ta0 = NX.ctx.ta();
          if (ok && ta0 && ta0.value !== after) {
            ta0.value = after;
            try { ta0.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
          }
          return { ok: ok, via: "monaco", chars: text.length };
        } catch (e) {
          return { ok: false, why: "Monaco: " + (e.message || e) };
        }
      }
      var ta = NX.ctx.ta();
      if (!ta) return { ok: false, why: "لا يوجد محرر" };
      var s0 = ta.selectionStart, e0 = ta.selectionEnd;
      var at = e0 == null ? (ta.value || "").length : e0;   // إدراج عند نهاية التحديد بلا حذف
      ta.focus();
      try { ta.setSelectionRange(at, at); } catch (x) {}
      var ok2 = false;
      try { ok2 = document.execCommand("insertText", false, text); } catch (x) {}
      if (!ok2 || ta.value.slice(at, at + text.length) !== text) {
        ta.value = ta.value.slice(0, at) + text + ta.value.slice(at);
        try { ta.dispatchEvent(new Event("input", { bubbles: true })); } catch (x) {}
        try { ta.setSelectionRange(at + text.length, at + text.length); } catch (x) {}
      }
      var landed = ta.value.indexOf(text) > -1;
      return { ok: landed, via: "textarea", chars: text.length };
    },
    diagnostics: function () {
      try {
        if (window.NexoraPhases && typeof window.NexoraPhases.diagnoseAll === "function") {
          var p = NX.ctx.project();
          if (p) return window.NexoraPhases.diagnoseAll(p) || [];
        }
      } catch (e) {}
      return [];
    }
  };

  /* ---------- تحميل وحدات عند الطلب ---------- */
  var loading = {};
  NX.need = function (names) {
    names = [].concat(names);
    var out = [];
    names.forEach(function (n) {
      if (NX.modules[n]) return;
      if (loading[n]) { out.push(loading[n]); return; }
      loading[n] = new Promise(function (res, rej) {
        var s = document.createElement("script");
        s.src = BASE + n + ".js";
        s.async = false;
        s.onload = function () { res(true); };
        s.onerror = function () { rej(new Error("تعذر تحميل " + n)); };
        document.head.appendChild(s);
      });
      out.push(loading[n]);
    });
    return Promise.all(out);
  };
  NX.define = function (name, obj) { NX.modules[name] = obj; };

  window.__NXAI = NX;

  /* ---------- الإقلاع: زر الشريط السفلي ---------- */
  function boot() {
    if (NX.ui && NX.ui.mounted) return;
    NX.need(["ui"]).then(function () {
      try { NX.ui.mount(); } catch (e) { NX.log("mount", e); }
    }).catch(function (e) { NX.log("need:ui", e); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  setTimeout(boot, 1200);
  setTimeout(boot, 3500);

  NX.selfTest = function () {
    var r = [];
    function t(name, fn) {
      try { var v = fn(); r.push({ name: name, ok: v !== false, info: v === true ? "" : String(v) }); }
      catch (e) { r.push({ name: name, ok: false, info: String(e.message || e) }); }
    }
    t("version", function () { return NX.version === VERSION ? true : "mismatch"; });
    t("base", function () { return BASE ? true : "no base"; });
    t("ctx.code", function () { return typeof NX.ctx.code() === "string"; });
    t("policy", function () { return typeof NX.policy.get().allowCloud === "boolean"; });
    t("ls", function () { NX.ls.set("__t", 1); var v = NX.ls.get("__t"); NX.ls.del("__t"); return v === 1; });
    t("el", function () { return NX.el("div", { text: "x" }).textContent === "x"; });
    t("esc", function () { return NX.esc("<a>") === "&lt;a&gt;"; });
    return r;
  };
})();

/* Nexora AI Engineering — عميل Runtime بعيد (Codespaces / GPU) */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  function cfg() { return NX.ls.get("remote", { url: "", token: "" }); }
  function setCfg(p) { var c = cfg(); Object.keys(p).forEach(function (k) { c[k] = p[k]; }); NX.ls.set("remote", c); return c; }

  function call(path, opts) {
    var c = cfg();
    if (!c.url) return Promise.reject(new Error("لم تحدد رابط Runtime بعد"));
    if (!/^https:\/\//i.test(c.url)) {
      return Promise.reject(new Error("الرابط لازم يبدأ بـhttps:// — سياسة أمان الصفحة (CSP) بتسمح بـhttps وsame-origin بس، فأي http هيتحجب. استخدم رابط Codespaces أو أي خدمة https."));
    }
    var url = c.url.replace(/\/$/, "") + path;
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, (opts && opts.timeout) || 20000);
    var headers = { "Content-Type": "application/json" };
    if (c.token) headers.Authorization = "Bearer " + c.token;
    return fetch(url, {
      method: (opts && opts.method) || "GET",
      headers: headers,
      body: opts && opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal
    }).then(function (r) {
      clearTimeout(t);
      if (!r.ok) throw new Error("Runtime رد بـHTTP " + r.status);
      return r.json();
    }, function (e) {
      clearTimeout(t);
      throw new Error(e.name === "AbortError" ? "Runtime لم يرد في الوقت المحدد" : "تعذر الوصول إلى Runtime — تأكد إن الرابط شغّال وفيه /health، وإن الخدمة بتسمح بـCORS");
    });
  }

  NX.remote = {
    cfg: cfg, setCfg: setCfg,
    health: function () { return call("/health"); },
    submit: function (job) {
      NX.audit.add({ kind: "remote.submit", job: job && job.type });
      return call("/jobs", { method: "POST", body: job });
    },
    status: function (id) { return call("/jobs/" + encodeURIComponent(id)); },
    logs: function (id) { return call("/jobs/" + encodeURIComponent(id) + "/logs"); },
    cancel: function (id) { return call("/jobs/" + encodeURIComponent(id), { method: "DELETE" }); },
    /* مخطّط وظيفة تدريب/ضبط جاهز للإرسال */
    manifest: function (o) {
      return {
        type: o.type || "train",
        framework: o.framework || "pytorch",
        image: o.image || "python:3.12-slim",
        command: o.command || ["python", "train.py"],
        resources: { cpu: o.cpu || 2, gpu: o.gpu || 0, memGB: o.memGB || 4, timeoutSec: o.timeoutSec || 1800 },
        inputs: o.inputs || [],
        env: o.env || {},
        notes: o.notes || ""
      };
    }
  };
  NX.define("remote", NX.remote);
})();

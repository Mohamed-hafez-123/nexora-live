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

  /* ---------- Runtime محلي داخل المتصفح (بلا سيرفر) ---------- */
  var LOCAL_WORKER = null, localJobs = {}, localSeq = 0;

  function workerMain() {
    self.onmessage = function (ev) {
      var d = ev.data || {}, logs = [], t0 = Date.now();
      function fmt(args) { return Array.prototype.slice.call(args).map(function (x) { return typeof x === "object" ? JSON.stringify(x) : String(x); }).join(" "); }
      var console = {
        log: function () { logs.push(fmt(arguments)); },
        warn: function () { logs.push(fmt(arguments)); },
        error: function () { logs.push("ERR " + fmt(arguments)); }
      };
      try {
        var fn = new Function("console", "return (function(){\n" + d.code + "\n})();");
        var out = fn(console);
        if (out !== undefined) logs.push(String(out));
        self.postMessage({ ok: true, logs: logs, ms: Date.now() - t0 });
      } catch (e) {
        logs.push("ERR " + ((e && e.message) || e));
        self.postMessage({ ok: false, logs: logs, ms: Date.now() - t0 });
      }
    };
  }

  function getWorker() {
    if (LOCAL_WORKER) return LOCAL_WORKER;
    var src = "(" + workerMain.toString() + ")();";
    var url = URL.createObjectURL(new Blob([src], { type: "application/javascript" }));
    LOCAL_WORKER = new Worker(url);
    return LOCAL_WORKER;
  }

  function localHealth() {
    var ok = false;
    try { ok = typeof Worker !== "undefined" && typeof Blob !== "undefined"; } catch (e) { ok = false; }
    return Promise.resolve({
      ok: ok, mode: "local", service: "nxai-runtime-local",
      engine: "browser-worker", node: null,
      platform: navigator.platform || "browser",
      cpus: navigator.hardwareConcurrency || 1,
      memMB: navigator.deviceMemory ? Math.round(navigator.deviceMemory * 1024) : null,
      jobs: Object.keys(localJobs).length, uptimeSec: Math.round(performance.now() / 1000),
      note: "تنفيذ JavaScript داخل Worker معزول — مش Node، ومفيش وصول لملفات النظام."
    });
  }

  /* يقبل "node -e \"console.log(42)\"" أو كود JS مباشرة */
  function localCode(cmd) {
    var c = String(cmd || "").trim();
    var m = c.match(/^node\s+-e\s+([\s\S]+)$/);
    if (m) c = m[1];
    c = c.replace(/^["']|["']$/g, "");
    return c;
  }

  function localRun(cmd, ms) {
    var id = "local-" + (++localSeq);
    var code = localCode(cmd);
    var job = { id: id, state: "running", logs: [], startedAt: Date.now(), code: code };
    localJobs[id] = job;
    return new Promise(function (res) {
      var w = getWorker(), done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        job.state = "failed"; job.logs.push("ERR انتهى الوقت (" + (ms || 8000) + "ms)");
        try { w.terminate(); } catch (e) {}
        LOCAL_WORKER = null;
        res({ id: id, state: job.state, logs: job.logs, exitCode: 1, ms: Date.now() - job.startedAt, mode: "local" });
      }, ms || 8000);
      w.onmessage = function (ev) {
        if (done) return;
        done = true; clearTimeout(timer);
        var d = ev.data || {};
        job.logs = d.logs || [];
        job.state = d.ok ? "done" : "failed";
        job.exitCode = d.ok ? 0 : 1;
        job.ms = d.ms;
        res({ id: id, state: job.state, logs: job.logs, exitCode: job.exitCode, ms: d.ms, mode: "local" });
      };
      w.onerror = function (e) {
        if (done) return;
        done = true; clearTimeout(timer);
        job.state = "failed"; job.logs = ["ERR " + (e.message || "worker error")];
        res({ id: id, state: job.state, logs: job.logs, exitCode: 1, mode: "local" });
      };
      w.postMessage({ code: code });
    });
  }

  NX.remote = {
    cfg: cfg, setCfg: setCfg,
    health: function () { return call("/health"); },
    localHealth: localHealth, localRun: localRun,
    jobsLocal: function () { return Object.keys(localJobs).map(function (k) { return localJobs[k]; }); },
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

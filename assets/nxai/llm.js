/* Nexora AI Engineering — طبقة النماذج والمزوّدين */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  var PROVIDERS = {
    free:      { label: "مجاني (Pollinations)", model: "openai", tier: "api", needsKey: false,
                 base: "https://text.pollinations.ai/openai", note: "خدمة عامة مجانية بلا ضمان" },
    gemini:    { label: "Google Gemini", model: "gemini-2.0-flash", tier: "api", needsKey: true,
                 note: "مفتاح من aistudio.google.com" },
    openrouter:{ label: "OpenRouter", model: "openai/gpt-4o-mini", tier: "api", needsKey: true,
                 note: "مفتاح من openrouter.ai" },
    anthropic: { label: "Anthropic Claude", model: "claude-sonnet-4-5", tier: "api", needsKey: true,
                 note: "مفتاح من console.anthropic.com" },
    custom:    { label: "متوافق مع OpenAI", model: "", tier: "api", needsKey: true,
                 note: "أي خدمة بصيغة Chat Completions" }
  };

  function cfg() {
    var c = NX.ls.get("llm", null) || {};
    // نقرأ إعدادات التطبيق الحالية إن وُجدت، ولا نكتب فيها
    try {
      if (window.NX && window.NX.ai && window.NX.ai.provider) {
        c.provider = c.provider || window.NX.ai.provider;
        if (!c.model && window.NX.ai.model) c.model = window.NX.ai.model;
      }
    } catch (e) {}
    return c;
  }
  function setCfg(p) { var c = cfg(); Object.keys(p).forEach(function (k) { c[k] = p[k]; }); NX.ls.set("llm", c); return c; }

  function keyFor(id) {
    var c = cfg();
    if (c.keys && c.keys[id]) return c.keys[id];
    try { if (window.NX && window.NX.ai && window.NX.ai.key && (window.NX.ai.provider === id)) return window.NX.ai.key; } catch (e) {}
    return "";
  }

  function estimateTokens(s) {
    s = String(s || "");
    var ar = (s.match(/[\u0600-\u06FF]/g) || []).length;
    var other = s.length - ar;
    return Math.max(1, Math.round(ar / 2.2 + other / 4));
  }

  function usage() { return NX.ls.get("usage", { calls: 0, inTok: 0, outTok: 0, ms: 0 }); }
  function addUsage(u) {
    var t = usage();
    t.calls += 1; t.inTok += u.inTok || 0; t.outTok += u.outTok || 0; t.ms += u.ms || 0;
    NX.ls.set("usage", t); NX.emit("usage", t); return t;
  }

  function timeout(ms, ctrl) {
    var t = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, ms);
    return function () { clearTimeout(t); };
  }

  function clean(t) {
    if (!t || typeof t !== "string") return "";
    t = t.trim();
    if (/^(Free limit|SERVICE_UNAVAILABLE|Payment Required|enter\.pollinations)/i.test(t)) return "";
    return t;
  }

  function redact(text) {
    try { if (NX.security && NX.security.redact) return NX.security.redact(text).text; } catch (e) {}
    return text;
  }

  function post(url, opts, ms) {
    var ctrl = new AbortController();
    var done = timeout(ms || 60000, ctrl);
    opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (r) {
      done();
      if (!r.ok) {
        var e = new Error("HTTP " + r.status);
        e.status = r.status;
        throw e;
      }
      return r.text();
    }, function (e) { done(); throw e; });
  }

  function chat(req) {
    req = req || {};
    var c = cfg();
    var pid = req.provider || c.provider || "free";
    var p = PROVIDERS[pid] || PROVIDERS.free;
    var model = req.model || c.model || p.model;
    var msgs = (req.messages || []).slice();
    if (!msgs.length) return Promise.reject(new Error("لا توجد رسائل"));
    var maxTokens = req.maxTokens || 1200;
    var temp = (req.temperature == null) ? 0.4 : req.temperature;
    var pol = NX.policy.get();

    if (!pol.allowCloud) return Promise.reject(new Error("الذكاء السحابي مقفول من سياسة nxai"));
    if (p.needsKey && !keyFor(pid)) return Promise.reject(new Error("مفتاح " + p.label + " غير محفوظ"));
    if (navigator && navigator.onLine === false) return Promise.reject(new Error("لا يوجد اتصال بالإنترنت"));

    if (pol.redactSecrets) {
      msgs = msgs.map(function (m) { return { role: m.role, content: redact(String(m.content || "")) }; });
    }

    var inTok = msgs.reduce(function (a, m) { return a + estimateTokens(m.content); }, 0);
    var t0 = Date.now();
    NX.audit.add({ kind: "llm.chat", provider: pid, model: model, bytes: msgs.reduce(function (a, m) { return a + m.content.length; }, 0) });

    var sys = msgs.filter(function (m) { return m.role === "system"; }).map(function (m) { return m.content; }).join("\n");
    var rest = msgs.filter(function (m) { return m.role !== "system"; });

    var pr;
    if (pid === "gemini") {
      pr = post("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": keyFor("gemini") },
        body: JSON.stringify({
          systemInstruction: sys ? { parts: [{ text: sys }] } : undefined,
          contents: rest.map(function (m) { return { role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }; }),
          generationConfig: { temperature: temp, maxOutputTokens: maxTokens }
        })
      }).then(function (raw) {
        var j = JSON.parse(raw);
        var parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
        return parts.map(function (x) { return x.text || ""; }).join("");
      });
    } else if (pid === "anthropic") {
      pr = post("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": keyFor("anthropic"),
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true"
        },
        body: JSON.stringify({ model: model, max_tokens: maxTokens, system: sys || undefined,
          messages: rest.map(function (m) { return { role: m.role === "assistant" ? "assistant" : "user", content: m.content }; }) })
      }).then(function (raw) {
        var j = JSON.parse(raw);
        return (j.content || []).map(function (b) { return b.text || ""; }).join("");
      });
    } else {
      var base = pid === "openrouter" ? "https://openrouter.ai/api/v1" : (pid === "free" ? p.base : (c.base || "").replace(/\/$/, ""));
      if (!base) return Promise.reject(new Error("رابط الخدمة غير محدد"));
      var url = pid === "free" ? base : base + "/chat/completions";
      var headers = { "Content-Type": "application/json" };
      if (p.needsKey) headers.Authorization = "Bearer " + keyFor(pid);
      pr = post(url, {
        method: "POST", headers: headers,
        body: JSON.stringify({ model: model, messages: msgs, temperature: temp, max_tokens: maxTokens })
      }, 55000).then(function (raw) {
        var t = clean(raw);
        if (t) return t;
        var j = JSON.parse(raw);
        return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
      });
    }

    return pr.then(function (text) {
      text = clean(text);
      if (!text) throw new Error("رد فارغ من الخدمة");
      var ms = Date.now() - t0;
      addUsage({ inTok: inTok, outTok: estimateTokens(text), ms: ms });
      NX.emit("llm:done", { provider: pid, model: model, ms: ms });
      return { text: text, provider: pid, model: model, ms: ms,
               usage: { inTok: inTok, outTok: estimateTokens(text) } };
    }).catch(function (e) {
      var msg = e && e.message || "فشل";
      if (e && e.name === "AbortError") msg = "الخدمة أخذت وقتًا طويلًا ولم ترد";
      else if (/HTTP 429/.test(msg)) msg = "الخدمة وصلت حدها المؤقت (429)";
      else if (/HTTP 401|HTTP 403/.test(msg)) msg = "المفتاح مرفوض (" + msg + ")";
      NX.audit.add({ kind: "llm.error", provider: pid, error: msg });
      throw new Error(msg);
    });
  }

  /* ---------- بث (SSE) للمزوّدات المتوافقة مع OpenAI ---------- */
  function chatStream(req) {
    req = req || {};
    var c = cfg();
    var pid = req.provider || c.provider || "free";
    var p = PROVIDERS[pid] || PROVIDERS.free;
    var model = req.model || c.model || p.model;
    var msgs = (req.messages || []).slice();
    if (!msgs.length) return Promise.reject(new Error("لا توجد رسائل"));
    if (!NX.policy.get().allowCloud) return Promise.reject(new Error("الذكاء السحابي مقفول من سياسة nxai"));
    if (p.needsKey && !keyFor(pid)) return Promise.reject(new Error("مفتاح " + p.label + " غير محفوظ"));
    if (pid === "gemini" || pid === "anthropic") {
      // لا يوجد بث موحّد لهما هنا: نرجع للنداء العادي
      return chat(req).then(function (r) {
        if (req.onDelta) req.onDelta(r.text);
        return r;
      });
    }
    if (NX.policy.get().redactSecrets) {
      msgs = msgs.map(function (m) { return { role: m.role, content: redact(String(m.content || "")) }; });
    }
    var base = pid === "openrouter" ? "https://openrouter.ai/api/v1" : (pid === "free" ? p.base : (c.base || "").replace(/\/$/, ""));
    if (!base) return Promise.reject(new Error("رابط الخدمة غير محدد"));
    var url = pid === "free" ? base : base + "/chat/completions";
    var headers = { "Content-Type": "application/json" };
    if (p.needsKey) headers.Authorization = "Bearer " + keyFor(pid);

    var ctrl = req.signal ? null : new AbortController();
    var signal = req.signal || (ctrl && ctrl.signal);
    var t0 = Date.now(), out = "";
    NX.audit.add({ kind: "llm.stream", provider: pid, model: model });

    return fetch(url, {
      method: "POST", headers: headers, signal: signal,
      body: JSON.stringify({ model: model, messages: msgs, stream: true, temperature: req.temperature == null ? 0.4 : req.temperature, max_tokens: req.maxTokens || 1200 })
    }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      if (!r.body || !r.body.getReader) throw new Error("المتصفح لا يدعم البث");
      var reader = r.body.getReader(), dec = new TextDecoder(), buf = "";
      function pump() {
        return reader.read().then(function (res) {
          if (res.done) {
            var ms = Date.now() - t0;
            addUsage({ inTok: estimateTokens(msgs.map(function (m) { return m.content; }).join(" ")), outTok: estimateTokens(out), ms: ms });
            return { text: out, provider: pid, model: model, ms: ms, streamed: true };
          }
          buf += dec.decode(res.value, { stream: true });
          var lines = buf.split("\n");
          buf = lines.pop() || "";
          lines.forEach(function (line) {
            line = line.trim();
            if (!line || line.indexOf("data:") !== 0) return;
            var payload = line.slice(5).trim();
            if (payload === "[DONE]") return;
            try {
              var j = JSON.parse(payload);
              var d = j.choices && j.choices[0] && j.choices[0].delta;
              var piece = (d && (d.content || "")) || "";
              if (piece) { out += piece; if (req.onDelta) { try { req.onDelta(piece, out); } catch (e) {} } }
            } catch (e) {}
          });
          return pump();
        });
      }
      return pump();
    }).then(function (r) {
      if (!r.text.trim()) throw new Error("رد فارغ من الخدمة");
      return r;
    }).catch(function (e) {
      if (e && e.name === "AbortError") { var err = new Error("تم إيقاف الرد"); err.aborted = true; throw err; }
      throw new Error(/HTTP 429/.test(e.message) ? "الخدمة وصلت حدها المؤقت (429)" : e.message);
    });
  }

  NX.llm = {
    PROVIDERS: PROVIDERS,
    cfg: cfg, setCfg: setCfg, keyFor: keyFor,
    providers: function () {
      return Object.keys(PROVIDERS).map(function (id) {
        var p = PROVIDERS[id];
        return { id: id, label: p.label, model: p.model, tier: p.tier, note: p.note, hasKey: !!keyFor(id) };
      });
    },
    chat: chat, chatStream: chatStream, estimateTokens: estimateTokens,
    usage: usage, resetUsage: function () { NX.ls.set("usage", { calls: 0, inTok: 0, outTok: 0, ms: 0 }); }
  };
  NX.define("llm", NX.llm);
})();

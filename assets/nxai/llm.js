/* Nexora AI Engineering — طبقة النماذج والمزوّدين */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  var PROVIDERS = {
    free:      { label: "مجاني (Pollinations)", model: "openai", tier: "api", needsKey: false,
                 base: "https://text.pollinations.ai/openai", note: "خدمة عامة مجانية بلا ضمان" },
    gemini:    { label: "Google Gemini", model: "", tier: "api", needsKey: true,
                 note: "مفتاح من aistudio.google.com" },
    openrouter:{ label: "OpenRouter", model: "", tier: "api", needsKey: true,
                 note: "مفتاح من openrouter.ai" },
    anthropic: { label: "Anthropic Claude", model: "", tier: "api", needsKey: true,
                 note: "مفتاح من console.anthropic.com" },
    custom:    { label: "متوافق مع OpenAI", model: "", tier: "api", needsKey: true,
                 note: "أي خدمة بصيغة Chat Completions" }
  };

  var adopted = false;
  /* لو فيه مفتاح محفوظ في مكان قديم على نفس الجهاز، نتبنّاه في نفس الـstore (من غير أي تخزين جديد) */
  function adoptKeys(c) {
    if (adopted || (c.keys && Object.keys(c.keys).some(function (k) { return c.keys[k]; }))) { adopted = true; return c; }
    adopted = true;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k === "llm") continue;
        var raw = localStorage.getItem(k);
        if (!raw || raw.charAt(0) !== "{") continue;
        var v = JSON.parse(raw);
        var src = (v && (v.keys || (v.ai && v.ai.keys))) || null;
        if (!src) continue;
        Object.keys(src).forEach(function (pid) {
          if (PROVIDERS[pid] && src[pid] && String(src[pid]).length > 8) {
            c.keys = c.keys || {};
            if (!c.keys[pid]) { c.keys[pid] = src[pid]; c.adoptedFrom = k; }
          }
        });
      }
      if (c.adoptedFrom) NX.ls.set("llm", c);
    } catch (e) {}
    return c;
  }

  function cfg() {
    var c = adoptKeys(NX.ls.get("llm", null) || {});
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

  function parseBody(raw) {
    var t = String(raw == null ? "" : raw).trim();
    if (!t) return "";
    if (t.charAt(0) === "{") {
      try {
        var j = JSON.parse(t);
        var c = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
        if (typeof c === "string" && c.trim()) return c.trim();
        if (j && j.error) return "";
        return "";
      } catch (e) { return t; }
    }
    return t;
  }

  function redact(text) {
    try { if (NX.security && NX.security.redact) return NX.security.redact(text).text; } catch (e) {}
    return text;
  }

  /* نص رسالة المزوّد كما هي، مع كود HTTP — مفيش تلخيص ولا كلمة "تعذر" لوحدها */
  function errText(status, raw) {
    var t = String(raw == null ? "" : raw).trim(), msg = "";
    if (t) {
      try {
        var j = JSON.parse(t);
        msg = (j && j.error && (j.error.message || j.error.status || (typeof j.error === "string" ? j.error : "")))
           || (j && (j.message || j.detail || j.msg)) || "";
        if (msg && typeof msg !== "string") msg = JSON.stringify(msg);
      } catch (e) { msg = t; }
    }
    if (!msg) msg = t;
    msg = String(msg || "").replace(/\s+/g, " ").trim().slice(0, 500);
    return "HTTP " + status + (msg ? " — " + msg : "");
  }

  function post(url, opts, ms) {
    var ctrl = new AbortController();
    var done = timeout(ms || 60000, ctrl);
    opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (r) {
      done();
      if (!r.ok) {
        return r.text().then(function (raw) {
          var e = new Error(errText(r.status, raw));
          e.status = r.status; e.body = raw;
          throw e;
        }, function () {
          var e2 = new Error("HTTP " + r.status);
          e2.status = r.status;
          throw e2;
        });
      }
      return r.text();
    }, function (e) { done(); throw e; });
  }

  function getJson(url, headers, ms) {
    var ctrl = new AbortController();
    var done = timeout(ms || 20000, ctrl);
    return fetch(url, { method: "GET", headers: headers || {}, signal: ctrl.signal }).then(function (r) {
      done();
      if (!r.ok) {
        return r.text().then(function (raw) {
          var e = new Error(errText(r.status, raw));
          e.status = r.status; e.body = raw;
          throw e;
        });
      }
      return r.json();
    }, function (e) {
      done();
      if (e && e.name === "AbortError") throw new Error("الخدمة لم ترد في الوقت المحدد");
      throw new Error("تعذر الوصول للخدمة — " + ((e && e.message) || "شبكة"));
    });
  }

  function modelStore() { return NX.ls.get("llmModels", {}); }
  function chosenModel(pid) { return (cfg().models || {})[pid] || ""; }

  /* قائمة الموديلات من المزوّد نفسه — مفيش أسماء مثبتة في الكود */
  function listModels(pid) {
    var p = PROVIDERS[pid] || PROVIDERS.free;
    var k = keyFor(pid);
    if (p.needsKey && !k) return Promise.reject(new Error("مفتاح " + p.label + " غير محفوظ — احفظ المفتاح الأول"));
    var c = cfg(), url = "", headers = {};
    if (pid === "gemini") {
      url = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=" + encodeURIComponent(k);
    } else if (pid === "anthropic") {
      url = "https://api.anthropic.com/v1/models?limit=100";
      headers = { "x-api-key": k, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" };
    } else if (pid === "openrouter") {
      url = "https://openrouter.ai/api/v1/models";
    } else if (pid === "free") {
      url = "https://text.pollinations.ai/models";
    } else {
      var base = (c.base || "").replace(/\/$/, "");
      if (!base) return Promise.reject(new Error("رابط الخدمة غير محدد"));
      url = base + "/models";
      headers = { Authorization: "Bearer " + k };
    }
    return getJson(url, headers).then(function (j) {
      var ids = [];
      if (pid === "gemini") {
        ids = (j.models || []).filter(function (m) {
          var sg = m.supportedGenerationMethods;
          return !sg || !sg.length || sg.indexOf("generateContent") >= 0;
        }).map(function (m) { return String(m.name || "").replace(/^models\//, ""); });
      } else if (pid === "free") {
        ids = (Array.isArray(j) ? j : (j.models || j.data || [])).map(function (x) {
          return typeof x === "string" ? x : (x && (x.name || x.id)) || "";
        });
      } else {
        ids = (j.data || j.models || []).map(function (m) { return m && (m.id || m.name) || ""; });
      }
      ids = ids.map(function (x) { return String(x).replace(/^models\//, ""); }).filter(Boolean);
      if (!ids.length) throw new Error("القائمة رجعت فاضية — " + JSON.stringify(j).slice(0, 200));
      var st = modelStore(); st[pid] = ids; NX.ls.set("llmModels", st);
      return ids;
    });
  }

  /* كل الموديلات من كل المزوّدين اللي عندهم مفتاح + المجاني */
  function listAllModels() {
    var ids = Object.keys(PROVIDERS).filter(function (pid) {
      if (PROVIDERS[pid].needsKey) return !!keyFor(pid);
      return true;
    });
    return Promise.all(ids.map(function (pid) {
      return listModels(pid).then(function (list) {
        return { provider: pid, label: (PROVIDERS[pid] || {}).label || pid, models: list, ok: true };
      }, function (e) {
        return { provider: pid, label: (PROVIDERS[pid] || {}).label || pid, models: [], ok: false, error: e.message };
      });
    })).then(function (rows) {
      return { rows: rows, total: rows.reduce(function (a, r) { return a + r.models.length; }, 0) };
    });
  }

  function resolveModel(pid, explicit) {
    if (explicit) return Promise.resolve(explicit);
    var chosen = chosenModel(pid);
    if (chosen) return Promise.resolve(chosen);
    return listModels(pid).then(function (ids) { return ids[0]; });
  }

  function chat(req) {
    req = req || {};
    var c = cfg();
    var pid = req.provider || c.provider || "free";
    var p = PROVIDERS[pid] || PROVIDERS.free;
    var msgs = (req.messages || []).slice();
    if (!msgs.length) return Promise.reject(new Error("لا توجد رسائل"));
    var pol = NX.policy.get();
    if (!pol.allowCloud) return Promise.reject(new Error("الذكاء السحابي مقفول من سياسة nxai"));
    if (p.needsKey && !keyFor(pid)) return Promise.reject(new Error("مفتاح " + p.label + " غير محفوظ"));
    if (navigator && navigator.onLine === false) return Promise.reject(new Error("لا يوجد اتصال بالإنترنت"));
    if (pol.redactSecrets) {
      msgs = msgs.map(function (m) { return { role: m.role, content: redact(String(m.content || "")) }; });
    }

    return resolveModel(pid, req.model).then(function (model) {
      return run(model, 0);
    }).catch(function (e) {
      if (e && e.__handled) throw e;
      return handleError(e, null, 0);
    });

    function run(model, attempt) {
      var tms = Math.max(2000, Number(req.timeoutMs) || 60000);
      var maxTokens = req.maxTokens || 1200;
      var temp = (req.temperature == null) ? 0.4 : req.temperature;
      var inTok = msgs.reduce(function (a, m) { return a + estimateTokens(m.content); }, 0);
      var t0 = Date.now();
      NX.audit.add({ kind: "llm.chat", provider: pid, model: model, attempt: attempt,
                     bytes: msgs.reduce(function (a, m) { return a + m.content.length; }, 0) });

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
        }, tms).then(function (raw) {
          var j = JSON.parse(raw);
          var cand = (j.candidates && j.candidates[0]) || null;
          if (!cand) {
            var fr = j.promptFeedback && j.promptFeedback.blockReason;
            throw new Error("رد Gemini من غير مرشحين" + (fr ? " — " + fr : "") + " — " + JSON.stringify(j).slice(0, 300));
          }
          return ((cand.content && cand.content.parts) || []).map(function (x) { return x.text || ""; }).join("");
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
        }, tms).then(function (raw) {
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
        }, tms).then(function (raw) { return parseBody(raw); });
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
        return handleError(e, model, attempt);
      });
    }

    function handleError(e, model, attempt) {
      if (e && e.__handled) throw e;
      var msg = (e && e.message) || "فشل";
      if (e && e.name === "AbortError") msg = "الخدمة أخذت وقتًا طويلًا ولم ترد";
      if (e && e.status === 402) msg = "المزوّد المجاني وصل سقفه (HTTP 402) — " + msg;
      var modelIssue = (e && e.status === 404) || /not found|not a valid|unsupported|does not exist|invalid model|model.*not/i.test(msg);
      if (modelIssue && attempt === 0 && !req.model) {
        NX.audit.add({ kind: "llm.model-retry", provider: pid, failed: model });
        return listModels(pid).then(function (ids) {
          var next = ids.filter(function (x) { return x !== model; })[0] || ids[0];
          if (!next || next === model) { var e1 = new Error(msg); e1.__handled = true; throw e1; }
          return run(next, 1);
        }, function () { var e2 = new Error(msg); e2.__handled = true; throw e2; });
      }
      var canFailover = attempt === 0 && pid === "free" && e && (e.status === 402 || e.status === 429 || e.status === 503);
      if (canFailover) {
        var alt = ["gemini", "openrouter", "anthropic", "custom"].filter(function (x) {
          return x !== pid && keyFor(x) && (x !== "custom" || (cfg().base || ""));
        })[0];
        if (alt) {
          NX.audit.add({ kind: "llm.failover", from: pid, to: alt });
          return chat({ messages: req.messages, provider: alt, model: undefined,
                        maxTokens: req.maxTokens, temperature: req.temperature }).then(function (r) {
            r.failoverFrom = pid;
            r.notice = "المزوّد " + ((PROVIDERS[pid] || {}).label || pid) + " مش متاح — الرد من " + ((PROVIDERS[alt] || {}).label || alt);
            return r;
          }, function (e2) {
            var e3 = new Error(msg + " · والبديل " + ((PROVIDERS[alt] || {}).label || alt) + " كمان فشل: " + ((e2 && e2.message) || e2));
            e3.__handled = true; throw e3;
          });
        }
      }
      /* مزوّد بمفتاح فشل: نجرّب المجاني كبديل */
      if (attempt === 0 && pid !== "free" && e && (e.status === 401 || e.status === 403 || e.status === 429 || e.status === 402 || e.status >= 500)) {
        NX.audit.add({ kind: "llm.failover", from: pid, to: "free" });
        return chat({ messages: req.messages, provider: "free", model: undefined,
                      maxTokens: req.maxTokens, temperature: req.temperature }).then(function (r) {
          r.failoverFrom = pid;
          r.notice = "المزوّد " + ((PROVIDERS[pid] || {}).label || pid) + " رفض (" + msg + ") — الرد من المزوّد المجاني";
          return r;
        }, function (e2) {
          var e4 = new Error(msg + " · والمزوّد المجاني كمان فشل: " + ((e2 && e2.message) || e2));
          e4.__handled = true; throw e4;
        });
      }
      NX.audit.add({ kind: "llm.error", provider: pid, error: msg });
      var out = new Error(msg); out.__handled = true; throw out;
    }
  }

  /* ---------- بث (SSE) للمزوّدات المتوافقة مع OpenAI ---------- */
  function chatStream(req) {
    req = req || {};
    var c = cfg();
    var pid = req.provider || c.provider || "free";
    var p = PROVIDERS[pid] || PROVIDERS.free;
    var msgs = (req.messages || []).slice();
    if (!msgs.length) return Promise.reject(new Error("لا توجد رسائل"));
    if (!NX.policy.get().allowCloud) return Promise.reject(new Error("الذكاء السحابي مقفول من سياسة nxai"));
    if (p.needsKey && !keyFor(pid)) return Promise.reject(new Error("مفتاح " + p.label + " غير محفوظ"));
    return resolveModel(pid, req.model).then(function (model) { return runStream(model); })
      .catch(function (e) { return streamFailover(e); });

    function streamFailover(e) {
      if (e && e.name === "AbortError") { var err0 = new Error("تم إيقاف الرد"); err0.aborted = true; throw err0; }
      var bad = e && (e.status === 402 || e.status === 429 || e.status === 503 || /HTTP (402|429|503)/.test(e.message || ""));
      if (bad && pid === "free") {
        var alt = ["gemini", "openrouter", "anthropic", "custom"].filter(function (x) {
          return keyFor(x) && (x !== "custom" || (cfg().base || ""));
        })[0];
        if (alt) {
          NX.audit.add({ kind: "llm.failover", from: pid, to: alt, mode: "stream" });
          return chat({ messages: req.messages, provider: alt, model: undefined,
                        maxTokens: req.maxTokens, temperature: req.temperature, timeoutMs: 45000 }).then(function (r) {
            if (req.onDelta) { try { req.onDelta(r.text, r.text); } catch (x) {} }
            r.failoverFrom = pid;
            r.notice = "المزوّد المجاني مش متاح — الرد من " + ((PROVIDERS[alt] || {}).label || alt);
            return r;
          }, function () { throw new Error(e.message); });
        }
      }
      throw e;
    }

    function runStream(model) {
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
      if (!r.ok) return r.text().then(function (raw) {
        var e = new Error(errText(r.status, raw)); e.status = r.status; throw e;
      });
      if (!r.body || !r.body.getReader) throw new Error("المتصفح لا يدعم البث");
      var reader = r.body.getReader(), dec = new TextDecoder(), buf = "", rawAll = "";
      function pump() {
        return reader.read().then(function (res) {
          if (res.done) {
            if (!out.trim()) { var fb = parseBody(rawAll); if (fb) out = fb; }
            var ms = Date.now() - t0;
            addUsage({ inTok: estimateTokens(msgs.map(function (m) { return m.content; }).join(" ")), outTok: estimateTokens(out), ms: ms });
            return { text: out, provider: pid, model: model, ms: ms, streamed: true };
          }
          var chunkTxt = dec.decode(res.value, { stream: true });
          rawAll += chunkTxt;
          buf += chunkTxt;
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
      return streamFailover(e);
    });
    }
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
    chat: chat, chatStream: chatStream, parseBody: parseBody, estimateTokens: estimateTokens,
    listModels: listModels, listAllModels: listAllModels, resolveModel: resolveModel, errText: errText,
    models: function () { return modelStore(); }, chosenModel: chosenModel,
    setModel: function (pid, m) { var c = cfg(); c.models = c.models || {}; c.models[pid] = m; setCfg({ models: c.models }); return m; },
    usage: usage, resetUsage: function () { NX.ls.set("usage", { calls: 0, inTok: 0, outTok: 0, ms: 0 }); }
  };
  NX.define("llm", NX.llm);
})();

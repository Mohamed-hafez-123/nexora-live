/* Nexora AI Engineering — وكلاء وأدوات (حلقة حقيقية بموافقات) */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  var TOOLS = {
    list_files: {
      desc: "يعرض أسماء ملفات المشروع الحالي",
      args: {}, run: function () { return NX.ctx.files().map(function (f) { return f.name; }).join("\n") || "لا توجد ملفات"; }
    },
    read_file: {
      desc: "يقرأ محتوى ملف من المشروع",
      args: { name: "اسم الملف" },
      run: function (a) {
        var f = NX.ctx.files().filter(function (x) { return x.name === a.name; })[0];
        return f ? f.code.slice(0, 4000) : "الملف غير موجود: " + a.name;
      }
    },
    selection: {
      desc: "يعيد النص المحدد حاليًا في المحرر",
      args: {}, run: function () { return NX.ctx.selection() || "لا يوجد تحديد"; }
    },
    code_stats: {
      desc: "إحصاء أسطر ودوال ملف",
      args: { name: "اسم الملف" },
      run: function (a) {
        var f = NX.ctx.files().filter(function (x) { return x.name === a.name; })[0];
        if (!f) return "الملف غير موجود";
        var lines = f.code.split("\n").length;
        var fn = (f.code.match(/\b(def|function|=>|class)\b/g) || []).length;
        return JSON.stringify({ lines: lines, functions: fn, bytes: f.code.length });
      }
    },
    search_index: {
      desc: "بحث دلالي في فهرس RAG (بيفهم العربي عن طريق قاموس المصطلحات)",
      args: { index: "اسم الفهرس", query: "نص البحث" },
      run: function (a) {
        return NX.need(["vector"]).then(function () {
          return (NX.vector.querySmart || NX.vector.query)(a.index, a.query, 5);
        }).then(function (r) {
          if (!r.length) return "لا نتائج";
          return r.map(function (x) { return x.score.toFixed(3) + " :: " + String(x.meta.text || "").slice(0, 220); }).join("\n---\n");
        });
      }
    },
    insert_code: {
      desc: "يكتب كودًا في المحرر عند موضع المؤشر (يحتاج موافقة المستخدم)",
      args: { code: "الكود المراد إدخاله" },
      run: function (a) {
        var code = String(a.code || "");
        if (!code.trim()) return "مفيش كود";
        var r = NX.ctx.insert(code);
        return r && r.ok === false ? "فشل الإدخال: " + (r.why || "") : "اتكتب في المحرر (" + code.split("\n").length + " سطر)";
      }
    },
    replace_selection: {
      desc: "يستبدل النص المحدد في المحرر بكود جديد (يحتاج موافقة المستخدم)",
      args: { code: "الكود البديل" },
      run: function (a) {
        var sel = NX.ctx.selection();
        var ed0 = NX.ctx.editor();
        if (!sel && ed0 && window.monaco && window.monaco.Range) {
          try {
            var s0 = ed0.getSelection(), m0 = ed0.getModel();
            if (s0) sel = m0.getValueInRange(s0);
          } catch (e) {}
        }
        var ta0 = NX.ctx.ta();
        var taRange = ta0 && ta0.selectionEnd > ta0.selectionStart;
        if (!sel && taRange) sel = ta0.value.slice(ta0.selectionStart, ta0.selectionEnd);
        if (!sel) return "مفيش تحديد في المحرر";
        var code = String(a.code || "");
        var ed = NX.ctx.editor();
        if (ed && window.monaco && window.monaco.Range) {
          try {
            var s = ed.getSelection(), model = ed.getModel();
            ed.executeEdits("nxai", [{ range: new window.monaco.Range(s.startLineNumber, s.startColumn, s.endLineNumber, s.endColumn), text: code, forceMoveMarkers: true }]);
            ed.focus();
            var ta = NX.ctx.ta();
            if (ta && ta.value !== model.getValue()) { ta.value = model.getValue(); ta.dispatchEvent(new Event("input", { bubbles: true })); }
            return "اتستبدل التحديد (" + sel.length + " حرف)";
          } catch (e) { return "فشل الاستبدال: " + (e.message || e); }
        }
        var ta2 = NX.ctx.ta();
        if (!ta2) return "لا يوجد محرر";
        var a0 = ta2.selectionStart, b0 = ta2.selectionEnd;
        ta2.value = ta2.value.slice(0, a0) + code + ta2.value.slice(b0);
        ta2.dispatchEvent(new Event("input", { bubbles: true }));
        return "اتستبدل التحديد (" + (b0 - a0) + " حرف)";
      }
    },
    open_section: {
      desc: "يفتح قسمًا من أقسام AI Engineering (assistant, rag, eval, mlops, training, remote...)",
      args: { id: "معرّف القسم" },
      run: function (a) {
        var ok = NX.ui && NX.ui.show && NX.ui.show(String(a.id || ""));
        return ok === false ? "قسم غير معروف: " + a.id : "اتفتح القسم " + a.id;
      }
    },
    editor_code: {
      desc: "يقرأ كود المحرر الحالي ويرجّع عدد الأسطر والحروف وأول 300 حرف",
      args: {},
      run: function () {
        var code = String(NX.ctx.code() || "");
        if (!code.trim()) return "المحرر فاضي";
        return JSON.stringify({ lines: code.split("\n").length, chars: code.length, head: code.slice(0, 300) });
      }
    },
    compute: {
      desc: "حساب رياضي بسيط (أرقام وعمليات فقط)",
      args: { expr: "تعبير رياضي" },
      run: function (a) {
        var e = String(a.expr || "");
        if (!/^[0-9+\-*/(). %]+$/.test(e)) return "تعبير مرفوض";
        try { return String(Function("return (" + e + ")")()); } catch (x) { return "خطأ في التعبير"; }
      }
    }
  };

  function toolsSpec() {
    return Object.keys(TOOLS).map(function (k) {
      return k + ": " + TOOLS[k].desc + " | args: " + JSON.stringify(TOOLS[k].args);
    }).join("\n");
  }

  function parse(txt) {
    var m = String(txt || "").match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch (e) { return null; }
  }

  function run(opts) {
    opts = opts || {};
    var goal = opts.goal || "";
    var maxSteps = Math.max(1, Math.min(8, opts.maxSteps || 4));
    var approve = opts.approve || function () { return Promise.resolve(true); };
    var steps = [], i = 0;
    var sys = "أنت وكيل داخل محرر أكواد. اختر أداة واحدة في كل خطوة. " +
      "أجب بـJSON فقط: {\"tool\":\"اسم\",\"args\":{},\"why\":\"سبب قصير\"} أو {\"final\":\"الإجابة النهائية\"}.\n" +
      "الأدوات المتاحة:\n" + toolsSpec();

    function step() {
      if (i >= maxSteps) return Promise.resolve({ steps: steps, final: "انتهى الحد الأقصى للخطوات" });
      i++;
      var transcript = steps.map(function (s) {
        return "خطوة " + s.n + ": tool=" + s.tool + " args=" + JSON.stringify(s.args) + " => " + String(s.result).slice(0, 400);
      }).join("\n");
      return NX.need(["llm"]).then(function () {
        function once(n) {
          return NX.llm.chat({
            messages: [
              { role: "system", content: sys },
              { role: "user", content: "الهدف: " + goal + "\n" + (transcript ? "ما حدث:\n" + transcript : "") }
            ],
            maxTokens: 400, temperature: 0.1, timeoutMs: 9000
          }).catch(function (e) {
            if (n >= 1) throw e;
            return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return once(n + 1); });
          });
        }
        return once(0);
      }).then(function (r) {
        var d = parse(r.text);
        if (!d) {
          steps.push({ n: i, tool: "(رد غير صالح)", args: {}, result: r.text.slice(0, 300), why: "" });
          return { steps: steps, final: "الوكيل رد بصيغة غير مفهومة" };
        }
        if (d.final) return { steps: steps, final: String(d.final) };
        var name = d.tool, tool = TOOLS[name];
        if (!tool) {
          steps.push({ n: i, tool: name || "?", args: d.args || {}, result: "أداة غير معروفة", why: d.why || "" });
          return step();
        }
        var call = { n: i, tool: name, args: d.args || {}, why: d.why || "" };
        return approve(call).then(function (ok) {
          if (!ok) {
            call.result = "رفض المستخدم التنفيذ";
            steps.push(call);
            return { steps: steps, final: "أوقف المستخدم التنفيذ" };
          }
          NX.audit.add({ kind: "agent.tool", tool: name, args: call.args });
          return Promise.resolve().then(function () { return tool.run(call.args); }).then(function (res) {
            call.result = typeof res === "string" ? res : JSON.stringify(res);
            steps.push(call);
            NX.emit("agent:step", call);
            return step();
          });
        });
      });
    }
    return step().catch(function (e) {
      /* المزوّد فشل (سقف/شبكة): نكمّل بوكيل محلي حقيقي بدل ما نقف */
      return runLocal({ goal: goal, maxSteps: maxSteps, approve: approve }).then(function (r) {
        r.fallback = true;
        r.notice = "المزوّد مش متاح (" + (e.message || e) + ") — اشتغلت بالوكيل المحلي بأدوات حقيقية.";
        r.steps = (r.steps || []);
        return r;
      });
    });
  }

  /* وكيل محلي بلا أي مزوّد خارجي: يختار الأدوات بقواعد من نص الهدف وينفّذها فعليًا */
  function plan(goal, maxSteps) {
    var g = String(goal || "").toLowerCase();
    var seq = [];
    function has() { for (var i = 0; i < arguments.length; i++) if (g.indexOf(arguments[i]) >= 0) return true; return false; }
    var files = NX.ctx.files();
    var first = files.length ? files[0].name : null;
    if (has("أسطر", "اسطر", "lines", "عدد", "count")) {
      if (first) seq.push({ tool: "code_stats", args: { name: first } });
      else seq.push({ tool: "editor_code", args: {} });
    }
    if (has("اقرأ", "read", "محتوى", "content") && first) seq.push({ tool: "read_file", args: { name: first } });
    if (has("تحديد", "selection", "المحدد")) seq.push({ tool: "selection", args: {} });
    if (has("ملفات", "files", "قائمة")) seq.push({ tool: "list_files", args: {} });
    if (has("احسب", "compute", "=", "+")) {
      var m = String(goal).match(/[0-9+\-*/(). %]{3,}/);
      if (m) seq.push({ tool: "compute", args: { expr: m[0] } });
    }
    if (has("افتح", "open", "قسم")) {
      var sec = (String(goal).match(/(assistant|rag|eval|mlops|training|remote|security|agents)/i) || [])[1];
      if (sec) seq.push({ tool: "open_section", args: { id: sec.toLowerCase() } });
    }
    /* لو الهدف عن الملف/الكود ومفيش ملفات مشروع، نقرأ كود المحرر نفسه */
    if (!files.length && has("ملف", "كود", "code", "file", "أسطر", "lines") && seq.every(function (x) { return x.tool !== "editor_code"; })) {
      seq.push({ tool: "editor_code", args: {} });
    }
    if (!seq.length) {
      if (files.length) { seq.push({ tool: "list_files", args: {} }); seq.push({ tool: "code_stats", args: { name: first } }); }
      else seq.push({ tool: "editor_code", args: {} });
    }
    return seq.slice(0, Math.max(1, maxSteps || 4));
  }

  function runLocal(opts) {
    opts = opts || {};
    var approve = opts.approve || function () { return Promise.resolve(true); };
    var seq = plan(opts.goal, opts.maxSteps);
    var steps = [], i = 0;
    function next() {
      if (i >= seq.length) {
        return Promise.resolve({ steps: steps, final: "خلصت الخطوات المحلية (" + steps.length + ") — النتائج فوق.", mode: "local" });
      }
      var call = { n: ++i, tool: seq[i - 1].tool, args: seq[i - 1].args, why: "خطة محلية بالكلمات المفتاحية" };
      return approve(call).then(function (ok) {
        if (!ok) { call.result = "رفض المستخدم التنفيذ"; steps.push(call); return { steps: steps, final: "أوقف المستخدم التنفيذ", mode: "local" }; }
        NX.audit.add({ kind: "agent.tool.local", tool: call.tool, args: call.args });
        return Promise.resolve().then(function () { return TOOLS[call.tool].run(call.args); }).then(function (res) {
          call.result = typeof res === "string" ? res : JSON.stringify(res);
          steps.push(call);
          NX.emit("agent:step", call);
          return next();
        });
      });
    }
    return next().catch(function (e) { return { steps: steps, final: "فشل الوكيل المحلي: " + (e.message || e), mode: "local" }; });
  }

  NX.agents = { TOOLS: TOOLS, run: run, runLocal: runLocal, plan: plan, toolsSpec: toolsSpec };
  NX.define("agents", NX.agents);
})();

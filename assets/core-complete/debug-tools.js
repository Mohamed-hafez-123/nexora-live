/* Nexora Lab — Core IDE: debug-tools
 * وحدة معزولة: تصحيح وأدوات. لا تلمس وحدات AI ولا تنشر شيئاً.
 * العقد: IIFE تسجّل في window.NXComplete.modules، والدوال النقية تُصدَّر
 * عبر module.exports لاختبارات Node.
 * ctx المتوقع: project(), file(), files(), setCode(text), toast(msg),
 * openPanel(title, html), editor(), settings(), saveSettings(), storage
 * واختيارياً من المضيف: dbQuery(sql), runCell(lang, source).
 * لا أسرار في الكود؛ توكن REST لا يُحفظ إلا بطلب صريح داخل الواجهة.
 */
(function () {
  'use strict';

  /* ================= أدوات عامة نقية ================= */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function linesOf(code) { return String(code == null ? '' : code).split(/\r?\n/); }
  function extOf(name) {
    var m = /\.([A-Za-z0-9]+)$/.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function langOfFile(name) {
    var e = extOf(name);
    if (e === 'py') return 'python';
    if (e === 'js' || e === 'mjs' || e === 'cjs' || e === 'jsx') return 'javascript';
    if (e === 'ts' || e === 'tsx') return 'typescript';
    if (e === 'ipynb') return 'notebook';
    if (e === 'sql') return 'sql';
    if (e === 'json') return 'json';
    if (e === 'html' || e === 'htm') return 'html';
    if (e === 'css') return 'css';
    if (e === 'svg') return 'svg';
    return e || 'text';
  }
  // تطبيع ملفات المشروع مهما كان شكل ctx.files(): مصفوفة أو خريطة اسم→محتوى
  function normalizeFiles(raw) {
    var out = [];
    if (Array.isArray(raw)) {
      raw.forEach(function (f) {
        if (typeof f === 'string') out.push({ name: f, content: '' });
        else if (f && typeof f === 'object') {
          out.push({
            name: String(f.name || f.path || f.filename || 'untitled'),
            content: String(f.content != null ? f.content : (f.code != null ? f.code : (f.text != null ? f.text : '')))
          });
        }
      });
    } else if (isObj(raw)) {
      Object.keys(raw).forEach(function (k) {
        var v = raw[k];
        out.push({ name: k, content: typeof v === 'string' ? v : String((v && (v.content || v.code || v.text)) || '') });
      });
    }
    return out;
  }

  /* ================= تقييم تعبيرات محصور =================
   * يُقيَّم عبر Function مع متغيرات النطاق فقط، وحجب الأسماء الخطرة
   * كمعاملات undefined، ورفض رموز الهروب المعروفة. هذا حصر عملي داخل
   * صفحة المستخدم نفسه (كوده هو)، وليس Sandbox أمنياً ضد كود عدائي. */
  var BANNED_RE = /\b(constructor|__proto__|prototype|import|require|process|globalThis|window|document|fetch|XMLHttpRequest|localStorage|sessionStorage|eval|Function|setTimeout|setInterval)\b/;
  function evaluateExpression(expr, scope) {
    expr = String(expr == null ? '' : expr).trim();
    if (!expr) return { ok: false, error: 'تعبير فارغ' };
    if (BANNED_RE.test(expr)) return { ok: false, error: 'تعبير مرفوض: يحتوي اسماً محجوباً' };
    scope = isObj(scope) ? scope : {};
    var names = Object.keys(scope).filter(function (k) { return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k); });
    var shadow = ['window', 'document', 'globalThis', 'fetch', 'localStorage', 'sessionStorage', 'Function', 'require', 'process', 'self', 'top', 'parent', 'location', 'navigator']
      .filter(function (n) { return names.indexOf(n) < 0; });
    try {
      var fn = new Function(names.concat(shadow).join(','),
        '"use strict"; return (' + expr + ');');
      var args = names.map(function (n) { return scope[n]; })
        .concat(shadow.map(function () { return undefined; }));
      return { ok: true, value: fn.apply(null, args) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }
  function formatValue(v) {
    if (v === undefined) return 'undefined';
    if (typeof v === 'string') return JSON.stringify(v);
    if (typeof v === 'function') return '[function ' + (v.name || 'anonymous') + ']';
    try {
      var s = JSON.stringify(v, null, 2);
      return s == null ? String(v) : s;
    } catch (e) { return String(v); }
  }

  /* ================= Breakpoints موحدة =================
   * الأنواع: normal | conditional (تعبير) | logpoint (قالب رسالة {expr}) */
  var BP_TYPES = ['normal', 'conditional', 'logpoint'];
  function createBreakpoint(input) {
    input = input || {};
    var type = BP_TYPES.indexOf(input.type) >= 0 ? input.type : 'normal';
    return {
      id: input.id || ('bp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)),
      file: String(input.file || ''),
      line: Math.max(1, parseInt(input.line, 10) || 1),
      type: type,
      condition: type === 'conditional' ? String(input.condition || '') : '',
      message: type === 'logpoint' ? String(input.message || '') : '',
      enabled: input.enabled !== false,
      hitCount: parseInt(input.hitCount, 10) || 0
    };
  }
  function formatLogpoint(template, scope) {
    return String(template == null ? '' : template).replace(/\{([^{}]+)\}/g, function (m, expr) {
      var r = evaluateExpression(expr.trim(), scope);
      return r.ok ? (typeof r.value === 'string' ? r.value : formatValue(r.value)) : ('<خطأ: ' + r.error + '>');
    });
  }
  // يعيد {hit:boolean, log?:string, error?:string}
  function shouldBreak(bp, scope) {
    if (!bp || bp.enabled === false) return { hit: false };
    if (bp.type === 'conditional') {
      var r = evaluateExpression(bp.condition, scope);
      if (!r.ok) return { hit: false, error: r.error };
      return { hit: !!r.value };
    }
    if (bp.type === 'logpoint') {
      return { hit: false, log: formatLogpoint(bp.message, scope) };
    }
    return { hit: true };
  }
  function upsertBreakpoint(list, bp) {
    var out = (list || []).filter(function (b) {
      return !(b.file === bp.file && b.line === bp.line && b.type === bp.type);
    });
    out.push(bp);
    out.sort(function (a, b) { return a.file === b.file ? a.line - b.line : (a.file < b.file ? -1 : 1); });
    return out;
  }

  /* ================= Watch + Debug Console ================= */
  function evaluateWatch(expressions, scope) {
    return (expressions || []).map(function (expr) {
      var r = evaluateExpression(expr, scope);
      return { expr: String(expr), ok: r.ok, value: r.ok ? r.value : undefined, error: r.ok ? null : r.error, display: r.ok ? formatValue(r.value) : ('خطأ: ' + r.error) };
    });
  }
  // وحدة تحكم تصحيح: تعبير أولاً، وإلا جمل كاملة مع return اختياري.
  // النطاق معزول: المتغيرات الممررة فقط + console ملتقط.
  function debugConsoleEval(code, scope) {
    code = String(code == null ? '' : code).trim();
    if (!code) return { ok: false, error: 'إدخال فارغ', logs: [] };
    if (BANNED_RE.test(code)) return { ok: false, error: 'مرفوض: يحتوي اسماً محجوباً', logs: [] };
    scope = isObj(scope) ? scope : {};
    var logs = [];
    var fakeConsole = {
      log: function () { logs.push([].map.call(arguments, formatValue).join(' ')); },
      warn: function () { logs.push('⚠ ' + [].map.call(arguments, formatValue).join(' ')); },
      error: function () { logs.push('✖ ' + [].map.call(arguments, formatValue).join(' ')); }
    };
    var names = Object.keys(scope).filter(function (k) { return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) && k !== 'console'; });
    var shadow = ['window', 'document', 'globalThis', 'fetch', 'localStorage', 'Function', 'require', 'process']
      .filter(function (n) { return names.indexOf(n) < 0; });
    var params = names.concat(['console'], shadow);
    var args = names.map(function (n) { return scope[n]; }).concat([fakeConsole], shadow.map(function () { return undefined; }));
    try {
      var fn;
      try { fn = new Function(params.join(','), '"use strict"; return (' + code + ');'); }
      catch (syntax) { fn = new Function(params.join(','), '"use strict";\n' + code); }
      var value = fn.apply(null, args);
      return { ok: true, value: value, display: formatValue(value), logs: logs };
    } catch (e) {
      return { ok: false, error: String((e && e.name ? e.name + ': ' : '') + ((e && e.message) || e)), logs: logs };
    }
  }

  /* ================= Test Explorer ================= */
  function discoverTests(files) {
    var out = [];
    normalizeFiles(files).forEach(function (f) {
      var lang = langOfFile(f.name);
      linesOf(f.content).forEach(function (line, i) {
        var m;
        if (lang === 'python') {
          m = /^\s*(?:async\s+)?def\s+(test_[A-Za-z0-9_]*)\s*\(/.exec(line);
          if (m) out.push({ file: f.name, name: m[1], line: i + 1, lang: 'python' });
        } else if (lang === 'javascript' || lang === 'typescript') {
          m = /^\s*(test|it)\s*\(\s*(['"`])((?:\\.|(?!\2).)*)\2/.exec(line);
          if (m) out.push({ file: f.name, name: m[3], line: i + 1, lang: 'javascript' });
        }
      });
    });
    return out;
  }
  function makeExpect(actual) {
    function fail(msg) { throw new Error(msg); }
    return {
      toBe: function (e) { if (!Object.is(actual, e)) fail('توقع ' + formatValue(e) + ' لكن حصل ' + formatValue(actual)); },
      toEqual: function (e) { if (JSON.stringify(actual) !== JSON.stringify(e)) fail('توقع ' + formatValue(e) + ' لكن حصل ' + formatValue(actual)); },
      toContain: function (e) { if (actual == null || actual.indexOf(e) < 0) fail(formatValue(actual) + ' لا يحتوي ' + formatValue(e)); },
      toBeTruthy: function () { if (!actual) fail('توقع قيمة صادقة لكن حصل ' + formatValue(actual)); },
      toBeFalsy: function () { if (actual) fail('توقع قيمة كاذبة لكن حصل ' + formatValue(actual)); },
      toThrow: function () {
        if (typeof actual !== 'function') fail('toThrow يحتاج دالة');
        var threw = false; try { actual(); } catch (e) { threw = true; }
        if (!threw) fail('توقع أن ترمي الدالة خطأ');
      },
      toBeGreaterThan: function (e) { if (!(actual > e)) fail(formatValue(actual) + ' ليس أكبر من ' + formatValue(e)); },
      toBeLessThan: function (e) { if (!(actual < e)) fail(formatValue(actual) + ' ليس أصغر من ' + formatValue(e)); }
    };
  }
  // تشغيل اختبارات JS فعلياً (متزامنة فقط؛ الاختبار غير المتزامن يُوسم بصراحة)
  function runJsTests(code) {
    var results = [], prefix = [];
    function test(name, fn) {
      var full = prefix.concat([String(name)]).join(' › ');
      try {
        var r = fn();
        if (r && typeof r.then === 'function') {
          results.push({ name: full, status: 'skip', error: 'اختبار async غير مدعوم في المشغّل المحلي المتزامن' });
        } else results.push({ name: full, status: 'pass', error: null });
      } catch (e) {
        results.push({ name: full, status: 'fail', error: String((e && e.message) || e) });
      }
    }
    function describe(name, fn) { prefix.push(String(name)); try { fn(); } finally { prefix.pop(); } }
    var logs = [];
    var fakeConsole = { log: function () { logs.push([].join.call(arguments, ' ')); }, warn: function () {}, error: function () {} };
    try {
      var fn = new Function('test', 'it', 'describe', 'expect', 'console',
        '"use strict";\n' + String(code == null ? '' : code));
      fn(test, test, describe, makeExpect, fakeConsole);
    } catch (e) {
      results.push({ name: '(تحميل الملف)', status: 'fail', error: String((e && e.name ? e.name + ': ' : '') + ((e && e.message) || e)) });
    }
    var passed = results.filter(function (r) { return r.status === 'pass'; }).length;
    var failed = results.filter(function (r) { return r.status === 'fail'; }).length;
    var skipped = results.filter(function (r) { return r.status === 'skip'; }).length;
    return { results: results, passed: passed, failed: failed, skipped: skipped, total: results.length, logs: logs };
  }

  /* ================= Coverage أسطر JS =================
   * تتبع تنفيذ بسيط بعدّادات تُحقن قبل أسطر تبدأ جملة. حدود صادقة:
   * تقدير سطري heuristic — لا يفهم السلاسل متعددة الأسطر ولا الفروع
   * داخل السطر الواحد، وليس تغطية فروع (branch coverage). */
  function instrumentableLines(code) {
    var ls = linesOf(code), out = [];
    var stmtStart = /^(let|const|var|return|throw|break|continue|if|for|while|do|switch|function|class|console\.|[A-Za-z_$][\w$]*(\s*\.\s*[A-Za-z_$][\w$]*|\s*\[[^\]]*\])*\s*(\(|=|\+=|-=|\*=|\/=|\+\+|--))/;
    for (var i = 0; i < ls.length; i++) {
      var t = ls[i].trim();
      if (!t || t.indexOf('//') === 0 || t.indexOf('/*') === 0 || t.indexOf('*') === 0) continue;
      if (/^[})\].,;]/.test(t) || /^(else|catch|finally)\b/.test(t)) continue;
      var prev = i > 0 ? ls[i - 1].trim() : '';
      var prevOk = i === 0 || prev === '' || /[;{}:]$/.test(prev) || prev.indexOf('//') === 0;
      if (prevOk && stmtStart.test(t)) out.push(i + 1);
    }
    return out;
  }
  function coverageJs(code) {
    code = String(code == null ? '' : code);
    var targets = instrumentableLines(code);
    var counts = {};
    targets.forEach(function (n) { counts[n] = 0; });
    var ls = linesOf(code);
    var instrumented = ls.map(function (line, i) {
      return counts.hasOwnProperty(i + 1) ? ('__hit(' + (i + 1) + '); ' + line) : line;
    }).join('\n');
    var logs = [], error = null;
    var fakeConsole = { log: function () { logs.push([].join.call(arguments, ' ')); }, warn: function () {}, error: function () {} };
    try {
      var fn = new Function('__hit', 'console', '"use strict";\n' + instrumented);
      fn(function (n) { counts[n] = (counts[n] || 0) + 1; }, fakeConsole);
    } catch (e) { error = String((e && e.name ? e.name + ': ' : '') + ((e && e.message) || e)); }
    var covered = targets.filter(function (n) { return counts[n] > 0; });
    var uncovered = targets.filter(function (n) { return !counts[n]; });
    return {
      counts: counts, coveredLines: covered, uncoveredLines: uncovered,
      total: targets.length, covered: covered.length,
      percent: targets.length ? Math.round((covered.length / targets.length) * 1000) / 10 : 100,
      error: error, logs: logs,
      note: 'تغطية أسطر تقديرية بعدّادات محقونة؛ ليست تغطية فروع، والأسطر داخل تعبيرات متعددة الأسطر قد لا تُحسب.'
    };
  }

  /* ================= Terminal: روابط ملف:سطر:عمود + تبويبات ================= */
  var TERM_LINK_RE = /([A-Za-z0-9_\-./\\]+\.[A-Za-z0-9]{1,10}):(\d+)(?::(\d+))?/g;
  function parseTerminalLinks(text) {
    var out = [], m;
    TERM_LINK_RE.lastIndex = 0;
    text = String(text == null ? '' : text);
    while ((m = TERM_LINK_RE.exec(text)) !== null) {
      out.push({
        raw: m[0], file: m[1], line: parseInt(m[2], 10),
        column: m[3] ? parseInt(m[3], 10) : 1,
        index: m.index, length: m[0].length
      });
    }
    return out;
  }
  function linkifyTerminal(text) {
    text = String(text == null ? '' : text);
    var links = parseTerminalLinks(text), html = '', pos = 0;
    links.forEach(function (l) {
      html += esc(text.slice(pos, l.index));
      html += '<a href="#" class="nxdt-term-link" data-file="' + esc(l.file) + '" data-line="' + l.line +
        '" data-column="' + l.column + '" style="color:#7dd3fc;text-decoration:underline">' + esc(l.raw) + '</a>';
      pos = l.index + l.length;
    });
    html += esc(text.slice(pos));
    return html;
  }
  function createTerminalTabs() {
    return { tabs: [{ id: 'term-1', title: 'Terminal 1', output: '', cwd: '~' }], activeId: 'term-1', seq: 1 };
  }
  function addTerminalTab(state) {
    state = clone(state) || createTerminalTabs();
    state.seq = (state.seq || state.tabs.length) + 1;
    var tab = { id: 'term-' + state.seq, title: 'Terminal ' + state.seq, output: '', cwd: '~' };
    state.tabs.push(tab); state.activeId = tab.id;
    return state;
  }
  function closeTerminalTab(state, id) {
    state = clone(state) || createTerminalTabs();
    if (state.tabs.length <= 1) { state.tabs[0].output = ''; return state; }
    state.tabs = state.tabs.filter(function (t) { return t.id !== id; });
    if (state.activeId === id) state.activeId = state.tabs[state.tabs.length - 1].id;
    return state;
  }
  // أوامر محلية معرفة بصراحة — ليست Shell نظام تشغيل
  function runTerminalCommand(state, input, files) {
    state = clone(state) || createTerminalTabs();
    var tab = state.tabs.filter(function (t) { return t.id === state.activeId; })[0] || state.tabs[0];
    var cmd = String(input || '').trim();
    var fs = normalizeFiles(files);
    var out = '';
    if (!cmd) return { state: state, output: '' };
    var parts = cmd.split(/\s+/), head = parts[0], rest = cmd.slice(head.length).trim();
    if (head === 'help') out = 'أوامر محلية معرفة: help, ls, cat <ملف>, echo <نص>, pwd, date, clear\nليست Shell نظام — لا تنفيذ برامج خارجية من المتصفح.';
    else if (head === 'ls') out = fs.length ? fs.map(function (f) { return f.name; }).join('\n') : '(لا ملفات)';
    else if (head === 'cat') {
      var f = fs.filter(function (x) { return x.name === rest; })[0];
      out = f ? f.content : 'cat: لا يوجد ملف باسم ' + rest;
    }
    else if (head === 'echo') out = rest;
    else if (head === 'pwd') out = tab.cwd || '~';
    else if (head === 'date') out = new Date().toString();
    else if (head === 'clear') { tab.output = ''; return { state: state, output: '' }; }
    else out = head + ': أمر غير معرف محلياً — اكتب help';
    tab.output = (tab.output ? tab.output + '\n' : '') + '$ ' + cmd + '\n' + out;
    return { state: state, output: out };
  }

  /* ================= Launch presets + Tasks محلية ================= */
  function defaultTasks() {
    return [
      { id: 'run-file', title: 'تشغيل الملف الحالي', kind: 'run', description: 'JS يُشغَّل محلياً؛ Python عبر المضيف إن وفر runCell' },
      { id: 'run-tests', title: 'تشغيل اختبارات JS', kind: 'test', description: 'اكتشاف test/it وتشغيلها فعلياً' },
      { id: 'format', title: 'تنسيق الملف الحالي', kind: 'format', description: 'تنسيق أساسي محلي (مسافات/أقواس) — ليس منسقاً كاملاً' },
      { id: 'lint', title: 'فحص أمان وجودة', kind: 'lint', description: 'Security scan + تعقيد وتكرار' },
      { id: 'coverage', title: 'تغطية أسطر JS', kind: 'coverage', description: 'عدّادات تنفيذ بسيطة بحدود معلنة' }
    ];
  }
  function launchPresets() {
    return [
      { id: 'js-current', title: 'JavaScript: الملف الحالي', taskId: 'run-file', lang: 'javascript' },
      { id: 'py-current', title: 'Python: الملف الحالي (عبر المضيف)', taskId: 'run-file', lang: 'python' },
      { id: 'js-tests', title: 'JavaScript: كل الاختبارات', taskId: 'run-tests', lang: 'javascript' },
      { id: 'format-current', title: 'تنسيق: الملف الحالي', taskId: 'format', lang: 'any' }
    ];
  }
  // تنسيق أساسي صادق الحدود: إعادة إزاحة أقواس JS / تنظيف Python
  function formatCode(code, lang) {
    code = String(code == null ? '' : code);
    if (lang === 'python') {
      return linesOf(code).map(function (l) { return l.replace(/\s+$/, '').replace(/\t/g, '    '); })
        .join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n*$/, '\n');
    }
    if (lang === 'json') {
      try { return JSON.stringify(JSON.parse(code), null, 2) + '\n'; } catch (e) { return code; }
    }
    var depth = 0, out = [];
    linesOf(code).forEach(function (raw) {
      var t = raw.trim();
      if (!t) { out.push(''); return; }
      if (/^[})\]]/.test(t)) depth = Math.max(0, depth - 1);
      out.push(new Array(depth + 1).join('  ') + t);
      var opens = (t.match(/[{[(]/g) || []).length, closes = (t.match(/[})\]]/g) || []).length;
      var startedClosing = /^[})\]]/.test(t) ? 1 : 0;
      depth = Math.max(0, depth + opens - closes + startedClosing);
    });
    return out.join('\n').replace(/\n*$/, '\n');
  }

  /* ================= REST Client ================= */
  function substituteEnv(text, env) {
    env = isObj(env) ? env : {};
    return String(text == null ? '' : text).replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, function (m, k) {
      return env.hasOwnProperty(k) ? String(env[k]) : m;
    });
  }
  function parseHeaders(input, env) {
    var headers = {};
    if (isObj(input)) {
      Object.keys(input).forEach(function (k) { headers[k] = substituteEnv(input[k], env); });
    } else if (Array.isArray(input)) {
      input.forEach(function (h) { if (h && h.key) headers[h.key] = substituteEnv(h.value || '', env); });
    } else if (typeof input === 'string') {
      linesOf(input).forEach(function (line) {
        var i = line.indexOf(':');
        if (i > 0) headers[line.slice(0, i).trim()] = substituteEnv(line.slice(i + 1).trim(), env);
      });
    }
    return headers;
  }
  // بناء طلب fetch حقيقي. auth: {type:'bearer', token} محلي فقط.
  function buildRestRequest(input, env) {
    input = input || {};
    var method = String(input.method || 'GET').toUpperCase();
    var url = substituteEnv(input.url || '', env).trim();
    var headers = parseHeaders(input.headers, env);
    if (input.auth && input.auth.type === 'bearer' && input.auth.token) {
      headers['Authorization'] = 'Bearer ' + substituteEnv(input.auth.token, env);
    }
    var options = { method: method, headers: headers };
    if (method !== 'GET' && method !== 'HEAD' && input.body != null && input.body !== '') {
      if (isObj(input.body) || Array.isArray(input.body)) {
        options.body = JSON.stringify(input.body);
        if (!Object.keys(headers).some(function (k) { return k.toLowerCase() === 'content-type'; })) {
          headers['Content-Type'] = 'application/json';
        }
      } else {
        options.body = substituteEnv(input.body, env);
      }
    }
    return { url: url, options: options };
  }
  // تنفيذ حقيقي؛ فشل الشبكة/CORS يُعرض بصراحة لا كنجاح وهمي
  function executeRest(input, env, fetchFn) {
    var req = buildRestRequest(input, env);
    var doFetch = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!req.url) return Promise.resolve({ ok: false, error: 'لا يوجد URL', request: req });
    if (!doFetch) return Promise.resolve({ ok: false, error: 'fetch غير متاح في هذه البيئة', request: req });
    var started = Date.now();
    return doFetch(req.url, req.options).then(function (res) {
      return res.text().then(function (text) {
        var hdrs = {};
        try { res.headers.forEach(function (v, k) { hdrs[k] = v; }); } catch (e) { /* headers اختيارية */ }
        return {
          ok: res.ok, status: res.status, statusText: res.statusText || '',
          headers: hdrs, body: text, ms: Date.now() - started, request: req
        };
      });
    }).catch(function (e) {
      return {
        ok: false, ms: Date.now() - started, request: req,
        error: 'فشل الطلب (' + String((e && e.message) || e) + '). غالباً CORS: الخادم لم يسمح للمتصفح، أو لا شبكة، أو URL خاطئ. لا يمكن تجاوز CORS من المتصفح وحده.'
      };
    });
  }
  // حفظ collection: التوكن يُحذف افتراضياً ولا يُحفظ إلا بطلب صريح
  function sanitizeSavedRequest(input, keepTokenExplicitly) {
    var saved = clone(input) || {};
    if (!keepTokenExplicitly && saved.auth) delete saved.auth.token;
    return saved;
  }

  /* ================= Database Studio: محرك جداول محلي =================
   * فوق بيانات JSON معرفة، SQL حقيقي ضمن نطاق معلن:
   * SELECT cols|* FROM t [WHERE ..] [ORDER BY c ASC|DESC] [LIMIT n] [OFFSET n]
   * CREATE TABLE / INSERT INTO .. VALUES / UPDATE .. SET .. [WHERE] / DELETE [WHERE]
   * WHERE: مقارنات، LIKE، IS [NOT] NULL، IN (...)، AND/OR (AND أولاً). */
  function createLocalDb(tables) {
    var db = { tables: {} };
    if (isObj(tables)) {
      Object.keys(tables).forEach(function (name) {
        var rows = Array.isArray(tables[name]) ? clone(tables[name]) : [];
        var cols = [];
        rows.forEach(function (r) { Object.keys(r || {}).forEach(function (c) { if (cols.indexOf(c) < 0) cols.push(c); }); });
        db.tables[name] = { columns: cols, rows: rows };
      });
    }
    return db;
  }
  function splitTopLevel(s, sep) {
    var parts = [], depth = 0, quote = null, cur = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (quote) { cur += ch; if (ch === quote && s[i - 1] !== '\\') quote = null; continue; }
      if (ch === "'" || ch === '"') { quote = ch; cur += ch; continue; }
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === sep && depth === 0) { parts.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    if (cur.trim() !== '') parts.push(cur.trim());
    return parts;
  }
  function parseSqlValue(tok) {
    tok = String(tok == null ? '' : tok).trim();
    if (/^null$/i.test(tok)) return null;
    if (/^true$/i.test(tok)) return true;
    if (/^false$/i.test(tok)) return false;
    if (/^-?\d+(\.\d+)?$/.test(tok)) return Number(tok);
    var m = /^'((?:[^']|'')*)'$/.exec(tok) || /^"([^"]*)"$/.exec(tok);
    if (m) return m[1].replace(/''/g, "'");
    return tok;
  }
  function evalWhereCond(cond, row) {
    cond = cond.trim();
    var m = /^([A-Za-z_][\w]*)\s+IS\s+(NOT\s+)?NULL$/i.exec(cond);
    if (m) return m[2] ? row[m[1]] != null : row[m[1]] == null;
    m = /^([A-Za-z_][\w]*)\s+IN\s*\((.*)\)$/i.exec(cond);
    if (m) {
      var vals = splitTopLevel(m[2], ',').map(parseSqlValue);
      return vals.some(function (v) { return row[m[1]] === v; });
    }
    m = /^([A-Za-z_][\w]*)\s+LIKE\s+(.+)$/i.exec(cond);
    if (m) {
      var pat = String(parseSqlValue(m[2])).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/%/g, '.*').replace(/_/g, '.');
      return new RegExp('^' + pat + '$', 'i').test(String(row[m[1]] == null ? '' : row[m[1]]));
    }
    m = /^([A-Za-z_][\w]*)\s*(>=|<=|<>|!=|=|>|<)\s*(.+)$/.exec(cond);
    if (!m) throw new Error('شرط WHERE غير مفهوم: ' + cond);
    var left = row[m[1]], right = parseSqlValue(m[3]);
    switch (m[2]) {
      case '=': return left === right || String(left) === String(right);
      case '!=': case '<>': return !(left === right || String(left) === String(right));
      case '>': return left > right;
      case '<': return left < right;
      case '>=': return left >= right;
      case '<=': return left <= right;
    }
    return false;
  }
  function evalWhere(where, row) {
    if (!where) return true;
    return splitTopLevel(where.replace(/\s+OR\s+/gi, '\u0001'), '\u0001').some(function (orPart) {
      return orPart.split(/\s+AND\s+/i).every(function (c) { return evalWhereCond(c, row); });
    });
  }
  function runLocalSql(db, sql) {
    db = db && db.tables ? db : createLocalDb();
    sql = String(sql == null ? '' : sql).trim().replace(/;+\s*$/, '');
    if (!sql) return { ok: false, error: 'SQL فارغ' };
    try {
      var m;
      if ((m = /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_][\w]*)\s*\(([\s\S]*)\)$/i.exec(sql))) {
        if (db.tables[m[1]]) return { ok: false, error: 'الجدول موجود: ' + m[1] };
        var cols = splitTopLevel(m[2], ',').map(function (def) {
          return def.trim().split(/\s+/)[0].replace(/["`[\]]/g, '');
        }).filter(function (c) { return c && !/^(PRIMARY|FOREIGN|CONSTRAINT|UNIQUE|KEY|CHECK)$/i.test(c); });
        db.tables[m[1]] = { columns: cols, rows: [] };
        return { ok: true, message: 'أُنشئ جدول ' + m[1] + ' (' + cols.join(', ') + ')', columns: cols, rows: [] };
      }
      if ((m = /^INSERT\s+INTO\s+([A-Za-z_][\w]*)\s*(?:\(([^)]*)\))?\s+VALUES\s*\(([\s\S]*)\)$/i.exec(sql))) {
        var t = db.tables[m[1]];
        if (!t) return { ok: false, error: 'لا يوجد جدول: ' + m[1] };
        var cols2 = m[2] ? splitTopLevel(m[2], ',') : t.columns;
        var vals = splitTopLevel(m[3], ',').map(parseSqlValue);
        var row = {};
        t.columns.forEach(function (c) { row[c] = null; });
        cols2.forEach(function (c, i) { row[c.trim()] = vals[i]; if (t.columns.indexOf(c.trim()) < 0) t.columns.push(c.trim()); });
        t.rows.push(row);
        return { ok: true, message: 'أُدخل صف في ' + m[1], columns: t.columns, rows: [row], affected: 1 };
      }
      if ((m = /^SELECT\s+([\s\S]+?)\s+FROM\s+([A-Za-z_][\w]*)(?:\s+WHERE\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([A-Za-z_][\w]*)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?(?:\s+OFFSET\s+(\d+))?$/i.exec(sql))) {
        var tbl = db.tables[m[2]];
        if (!tbl) return { ok: false, error: 'لا يوجد جدول: ' + m[2] + ' — الجداول: ' + Object.keys(db.tables).join(', ') };
        var selCols = m[1].trim() === '*' ? tbl.columns.slice() : splitTopLevel(m[1], ',').map(function (c) {
          return c.trim().split(/\s+(?:AS\s+)?/i)[0];
        });
        var rows = tbl.rows.filter(function (r) { return evalWhere(m[3], r); });
        if (m[4]) {
          var dir = (m[5] || 'ASC').toUpperCase() === 'DESC' ? -1 : 1, key = m[4];
          rows = rows.slice().sort(function (a, b) {
            return (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * dir;
          });
        }
        var offset = parseInt(m[7], 10) || 0;
        if (offset) rows = rows.slice(offset);
        if (m[6] != null) rows = rows.slice(0, parseInt(m[6], 10));
        var projected = rows.map(function (r) {
          var o = {}; selCols.forEach(function (c) { o[c] = r[c] === undefined ? null : r[c]; }); return o;
        });
        return { ok: true, columns: selCols, rows: projected, count: projected.length };
      }
      if ((m = /^UPDATE\s+([A-Za-z_][\w]*)\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i.exec(sql))) {
        var ut = db.tables[m[1]];
        if (!ut) return { ok: false, error: 'لا يوجد جدول: ' + m[1] };
        var sets = splitTopLevel(m[2], ',').map(function (p) {
          var i = p.indexOf('='); return [p.slice(0, i).trim(), parseSqlValue(p.slice(i + 1))];
        });
        var affected = 0;
        ut.rows.forEach(function (r) {
          if (evalWhere(m[3], r)) { sets.forEach(function (s) { r[s[0]] = s[1]; }); affected++; }
        });
        return { ok: true, message: 'حُدّث ' + affected + ' صف', affected: affected, columns: ut.columns, rows: [] };
      }
      if ((m = /^DELETE\s+FROM\s+([A-Za-z_][\w]*)(?:\s+WHERE\s+([\s\S]+))?$/i.exec(sql))) {
        var dt = db.tables[m[1]];
        if (!dt) return { ok: false, error: 'لا يوجد جدول: ' + m[1] };
        var before = dt.rows.length;
        dt.rows = dt.rows.filter(function (r) { return !evalWhere(m[2], r); });
        return { ok: true, message: 'حُذف ' + (before - dt.rows.length) + ' صف', affected: before - dt.rows.length, columns: dt.columns, rows: [] };
      }
      if (/^SHOW\s+TABLES$/i.test(sql) || /^SELECT\s+name\s+FROM\s+sqlite_master/i.test(sql)) {
        var names = Object.keys(db.tables);
        return { ok: true, columns: ['name'], rows: names.map(function (n) { return { name: n }; }), count: names.length };
      }
      return { ok: false, error: 'SQL خارج النطاق المحلي المدعوم (SELECT/CREATE/INSERT/UPDATE/DELETE بسيط). للـSQLite/PGlite الحقيقي يلزم ctx.dbQuery من المضيف.' };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }
  function describeTables(db) {
    db = db && db.tables ? db : createLocalDb();
    return Object.keys(db.tables).map(function (name) {
      return { name: name, columns: db.tables[name].columns.slice(), rowCount: db.tables[name].rows.length };
    });
  }

  /* ================= Jupyter + REPL ================= */
  function parseNotebook(input) {
    var nb = input;
    if (typeof input === 'string') {
      try { nb = JSON.parse(input); } catch (e) { return { ok: false, error: 'JSON دفتر غير صالح: ' + e.message, cells: [] }; }
    }
    if (!nb || !Array.isArray(nb.cells)) return { ok: false, error: 'لا توجد cells — ليس دفتر .ipynb صالحاً', cells: [] };
    var kernelLang = ((nb.metadata && nb.metadata.kernelspec && nb.metadata.kernelspec.language) ||
      (nb.metadata && nb.metadata.language_info && nb.metadata.language_info.name) || '').toLowerCase();
    var cells = nb.cells.map(function (c, i) {
      var source = Array.isArray(c.source) ? c.source.join('') : String(c.source || '');
      return {
        index: i, type: c.cell_type || 'code', source: source,
        lang: c.cell_type === 'code' ? (kernelLang || 'python') : null,
        outputs: (c.outputs || []).map(function (o) {
          if (o.text) return Array.isArray(o.text) ? o.text.join('') : String(o.text);
          if (o.data && o.data['text/plain']) return [].concat(o.data['text/plain']).join('');
          if (o.ename) return o.ename + ': ' + (o.evalue || '');
          return '';
        }).filter(Boolean)
      };
    });
    return { ok: true, cells: cells, kernelLang: kernelLang || null };
  }
  // تشغيل خلية: JS محلياً؛ Python فقط عبر ctx.runCell من المضيف وإلا تسمية صادقة
  function runCellLocal(cell, ctx) {
    ctx = ctx || {};
    var lang = (cell && cell.lang) || 'javascript';
    if (lang === 'javascript' || lang === 'js') {
      var r = debugConsoleEval(cell.source, {});
      return Promise.resolve({ ok: r.ok, output: (r.logs || []).concat(r.ok ? [r.display] : ['خطأ: ' + r.error]).join('\n'), engine: 'JS محلي' });
    }
    if (typeof ctx.runCell === 'function') {
      return Promise.resolve(ctx.runCell(lang, cell.source)).then(function (out) {
        return { ok: true, output: typeof out === 'string' ? out : formatValue(out), engine: 'مضيف runCell' };
      }).catch(function (e) { return { ok: false, output: 'خطأ مضيف: ' + ((e && e.message) || e), engine: 'مضيف runCell' }; });
    }
    return Promise.resolve({ ok: false, output: 'خلية ' + lang + ': لا محرك في هذه الوحدة — يلزم ctx.runCell من المضيف (مثل Pyodide). لم تُشغَّل.', engine: 'غير متاح' });
  }

  /* ================= Profiler + Memory ================= */
  function profileFunction(fn, iterations) {
    iterations = Math.max(1, Math.min(100000, parseInt(iterations, 10) || 100));
    var now = (typeof performance !== 'undefined' && performance.now)
      ? function () { return performance.now(); } : function () { return Date.now(); };
    var times = [], error = null, result;
    for (var i = 0; i < iterations; i++) {
      var t0 = now();
      try { result = fn(i); } catch (e) { error = String((e && e.message) || e); break; }
      times.push(now() - t0);
    }
    if (!times.length) return { ok: false, error: error || 'لم يعمل', iterations: 0 };
    var total = times.reduce(function (a, b) { return a + b; }, 0);
    var sorted = times.slice().sort(function (a, b) { return a - b; });
    return {
      ok: !error, error: error, iterations: times.length,
      totalMs: Math.round(total * 1000) / 1000,
      avgMs: Math.round((total / times.length) * 1000) / 1000,
      minMs: Math.round(sorted[0] * 1000) / 1000,
      maxMs: Math.round(sorted[sorted.length - 1] * 1000) / 1000,
      medianMs: Math.round(sorted[Math.floor(sorted.length / 2)] * 1000) / 1000,
      lastResult: formatValue(result),
      note: 'قياس داخل المتصفح يتأثر بالجهاز والتبويب؛ قارن نسبياً لا مطلقاً.'
    };
  }
  function memoryInfo(perf) {
    perf = perf || (typeof performance !== 'undefined' ? performance : null);
    if (!perf || !perf.memory) {
      return { available: false, note: 'performance.memory غير متاح في هذا المتصفح (Chromium فقط غالباً) — لا رقم مخترع.' };
    }
    var m = perf.memory;
    return {
      available: true,
      usedJSHeapMB: Math.round((m.usedJSHeapSize / 1048576) * 10) / 10,
      totalJSHeapMB: Math.round((m.totalJSHeapSize / 1048576) * 10) / 10,
      limitMB: Math.round((m.jsHeapSizeLimit / 1048576) * 10) / 10,
      note: 'كومة JS فقط، ليست ذاكرة الجهاز ولا التبويب كله.'
    };
  }

  /* ================= Regex Tester ================= */
  function regexTest(pattern, flags, text, replacement) {
    text = String(text == null ? '' : text);
    flags = String(flags || '');
    if (flags.indexOf('g') < 0) flags += 'g';
    var re;
    try { re = new RegExp(pattern, flags); }
    catch (e) { return { ok: false, error: 'Regex غير صالح: ' + e.message, matches: [] }; }
    var matches = [], m, guard = 0;
    while ((m = re.exec(text)) !== null && guard++ < 10000) {
      matches.push({
        match: m[0], index: m.index,
        groups: Array.prototype.slice.call(m, 1).map(function (g) { return g === undefined ? null : g; }),
        named: m.groups ? clone(m.groups) : null
      });
      if (m[0] === '') re.lastIndex++;
    }
    var replaced = null;
    if (replacement != null) {
      try { replaced = text.replace(new RegExp(pattern, flags), String(replacement)); }
      catch (e) { replaced = null; }
    }
    return { ok: true, matches: matches, count: matches.length, replaced: replaced };
  }

  /* ================= Security Scan + جودة + توثيق ================= */
  var SECURITY_RULES = [
    { id: 'private-key', severity: 'critical', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, title: 'مفتاح خاص مكشوف' },
    { id: 'aws-key', severity: 'critical', re: /\bAKIA[0-9A-Z]{16}\b/, title: 'مفتاح AWS مكشوف' },
    { id: 'github-token', severity: 'critical', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/, title: 'توكن GitHub مكشوف' },
    { id: 'generic-secret', severity: 'high', re: /\b(api[_-]?key|secret|password|passwd|token)\b\s*[:=]\s*['"][^'"]{6,}['"]/i, title: 'سر مكتوب في الكود' },
    { id: 'eval', severity: 'high', re: /\beval\s*\(/, title: 'استخدام eval' },
    { id: 'innerhtml', severity: 'medium', re: /\.innerHTML\s*=/, title: 'innerHTML — خطر XSS إن جاء من إدخال مستخدم' },
    { id: 'document-write', severity: 'medium', re: /document\.write\s*\(/, title: 'document.write' },
    { id: 'sql-concat', severity: 'high', re: /(['"`])\s*(SELECT|INSERT INTO|UPDATE|DELETE FROM)\b[^'"`]*\1\s*\+/i, title: 'SQL بالتجميع النصي — خطر حقن' },
    { id: 'sql-fstring', severity: 'high', re: /\bf(['"])(SELECT|INSERT INTO|UPDATE|DELETE FROM)\b[^'"]*\{/i, title: 'SQL بـ f-string — خطر حقن' },
    { id: 'sql-format', severity: 'high', re: /\.execute\s*\([^)]*(%|\.format\s*\()/, title: 'SQL بتنسيق نصي — خطر حقن' },
    { id: 'shell-true', severity: 'medium', re: /shell\s*=\s*True|os\.system\s*\(/, title: 'تنفيذ Shell من الكود' }
  ];
  function redactSnippet(line) {
    return String(line).trim()
      .replace(/(['"])[A-Za-z0-9_\-./+=]{12,}\1/g, '$1•••محجوب•••$1')
      .slice(0, 140);
  }
  function securityScan(files) {
    var findings = [];
    normalizeFiles(files).forEach(function (f) {
      linesOf(f.content).forEach(function (line, i) {
        SECURITY_RULES.forEach(function (rule) {
          if (rule.re.test(line)) {
            findings.push({
              file: f.name, line: i + 1, rule: rule.id, severity: rule.severity,
              title: rule.title, snippet: redactSnippet(line)
            });
          }
        });
      });
    });
    var order = { critical: 0, high: 1, medium: 2, low: 3 };
    findings.sort(function (a, b) { return order[a.severity] - order[b.severity] || a.line - b.line; });
    return findings;
  }
  function codeQuality(code, lang) {
    code = String(code == null ? '' : code);
    var ls = linesOf(code);
    var nonEmpty = ls.filter(function (l) { return l.trim(); });
    var decisions = (code.match(/\b(if|elif|for|while|case|catch)\b/g) || []).length +
      (code.match(/&&|\|\|/g) || []).length +
      (code.match(/\?[^:.]/g) || []).length;
    var seen = {}, duplicates = [];
    ls.forEach(function (l, i) {
      var t = l.trim();
      if (t.length < 12 || /^[{}()[\];,]+$/.test(t)) return;
      if (seen[t]) duplicates.push({ line: i + 1, firstLine: seen[t], text: t.slice(0, 80) });
      else seen[t] = i + 1;
    });
    var longFunctions = [];
    if (lang === 'python') {
      var cur = null;
      ls.forEach(function (l, i) {
        var m = /^(\s*)def\s+([A-Za-z_]\w*)\s*\(/.exec(l);
        if (m) {
          if (cur && i - cur.start > 50) longFunctions.push({ name: cur.name, startLine: cur.start + 1, lines: i - cur.start });
          cur = { name: m[2], start: i, indent: m[1].length };
        } else if (cur && l.trim() && (l.match(/^\s*/)[0].length <= cur.indent) && i > cur.start + 1) {
          if (i - cur.start > 50) longFunctions.push({ name: cur.name, startLine: cur.start + 1, lines: i - cur.start });
          cur = null;
        }
      });
      if (cur && ls.length - cur.start > 50) longFunctions.push({ name: cur.name, startLine: cur.start + 1, lines: ls.length - cur.start });
    } else {
      var re = /function\s+([A-Za-z_$][\w$]*)\s*\(/g, mm;
      while ((mm = re.exec(code)) !== null) {
        var brace = code.indexOf('{', mm.index);
        if (brace < 0) continue;
        var depth = 0, end = brace;
        for (; end < code.length; end++) {
          if (code[end] === '{') depth++;
          if (code[end] === '}' && --depth === 0) break;
        }
        var startLine = code.slice(0, mm.index).split('\n').length;
        var fnLines = code.slice(mm.index, end).split('\n').length;
        if (fnLines > 50) longFunctions.push({ name: mm[1], startLine: startLine, lines: fnLines });
      }
    }
    return {
      totalLines: ls.length, codeLines: nonEmpty.length,
      cyclomaticApprox: 1 + decisions,
      duplicateLines: duplicates, duplicateCount: duplicates.length,
      longFunctions: longFunctions,
      note: 'تعقيد دوري تقريبي بعدّ كلمات القرار؛ ليس تحليل AST كاملاً.'
    };
  }
  function generateDocs(code, lang) {
    code = String(code == null ? '' : code);
    var entries = [];
    if (lang === 'python') {
      var ls = linesOf(code);
      for (var i = 0; i < ls.length; i++) {
        var m = /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:->\s*([^:]+))?:/.exec(ls[i]);
        var cm = /^\s*class\s+([A-Za-z_]\w*)/.exec(ls[i]);
        if (m || cm) {
          var doc = '';
          var next = (ls[i + 1] || '').trim();
          var dm = /^(?:"""|''')(.*?)(?:"""|''')?$/.exec(next);
          if (dm) {
            doc = dm[1];
            if (!/("""|''')\s*$/.test(next) || next.length < 6) {
              for (var j = i + 2; j < ls.length && !/("""|''')/.test(ls[j]); j++) doc += ' ' + ls[j].trim();
            }
          }
          entries.push({
            kind: cm ? 'class' : 'function', name: cm ? cm[1] : m[1], line: i + 1,
            signature: cm ? ('class ' + cm[1]) : (m[1] + '(' + m[2] + ')' + (m[3] ? ' -> ' + m[3].trim() : '')),
            doc: doc.trim()
          });
        }
      }
    } else {
      var re = /\/\*\*([\s\S]*?)\*\/\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/g, mm;
      var documented = {};
      while ((mm = re.exec(code)) !== null) {
        documented[mm[2]] = true;
        entries.push({
          kind: 'function', name: mm[2],
          line: code.slice(0, mm.index).split('\n').length,
          signature: mm[2] + '(' + mm[3] + ')',
          doc: mm[1].replace(/^\s*\*\s?/gm, '').trim()
        });
      }
      var re2 = /(?:^|\n)\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/g;
      while ((mm = re2.exec(code)) !== null) {
        if (!documented[mm[1]]) {
          entries.push({
            kind: 'function', name: mm[1],
            line: code.slice(0, mm.index).split('\n').length,
            signature: mm[1] + '(' + mm[2] + ')', doc: ''
          });
        }
      }
      entries.sort(function (a, b) { return a.line - b.line; });
    }
    var md = entries.map(function (e) {
      return '### `' + e.signature + '`' + (e.doc ? '\n\n' + e.doc : '\n\n_بلا توثيق._');
    }).join('\n\n');
    return { entries: entries, markdown: md || '_لا دوال/كلاسات وجدت._' };
  }

  /* ================= محولات ================= */
  function pyTypeOf(v) {
    if (v === null) return 'Optional[Any]';
    if (typeof v === 'boolean') return 'bool';
    if (typeof v === 'number') return Number.isInteger(v) ? 'int' : 'float';
    if (typeof v === 'string') return 'str';
    if (Array.isArray(v)) return 'List[' + (v.length ? pyTypeOf(v[0]) : 'Any') + ']';
    return 'Any';
  }
  function pascal(s) {
    return String(s || 'Model').replace(/[^A-Za-z0-9]+(.)/g, function (m, c) { return c.toUpperCase(); })
      .replace(/^./, function (c) { return c.toUpperCase(); }).replace(/[^A-Za-z0-9]/g, '') || 'Model';
  }
  function jsonToDataclass(input, rootName) {
    var data = typeof input === 'string' ? JSON.parse(input) : input;
    if (Array.isArray(data)) data = data[0] || {};
    if (!isObj(data)) throw new Error('JSON يجب أن يكون كائناً أو مصفوفة كائنات');
    var classes = [];
    function build(obj, name) {
      var required = [], optional = [];
      Object.keys(obj).forEach(function (k) {
        var v = obj[k], type, field = k.replace(/[^A-Za-z0-9_]/g, '_');
        if (isObj(v)) { type = pascal(k); build(v, type); }
        else if (Array.isArray(v) && v.length && isObj(v[0])) { type = 'List[' + pascal(k.replace(/s$/, '')) + ']'; build(v[0], pascal(k.replace(/s$/, ''))); }
        else type = pyTypeOf(v);
        if (v === null) optional.push('    ' + field + ': ' + type + ' = None');
        else required.push('    ' + field + ': ' + type);
      });
      classes.push('@dataclass\nclass ' + name + ':\n' +
        (required.concat(optional).join('\n') || '    pass'));
    }
    build(data, pascal(rootName || 'Root'));
    return 'from dataclasses import dataclass\nfrom typing import Any, List, Optional\n\n\n' +
      classes.join('\n\n\n') + '\n';
  }
  function parseCreateTable(sql) {
    var m = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?([A-Za-z_][\w]*)["`]?\s*\(([\s\S]*)\)/i.exec(String(sql || ''));
    if (!m) throw new Error('لا توجد CREATE TABLE صالحة');
    var columns = splitTopLevel(m[2], ',').map(function (def) {
      var parts = def.trim().split(/\s+/);
      var name = parts[0].replace(/["`[\]]/g, '');
      if (/^(PRIMARY|FOREIGN|CONSTRAINT|UNIQUE|KEY|CHECK)$/i.test(name)) return null;
      var type = (parts[1] || 'TEXT').toUpperCase().replace(/\(.*\)/, '');
      var rest = def.toUpperCase();
      return {
        name: name, sqlType: type,
        primaryKey: /PRIMARY\s+KEY/.test(rest),
        notNull: /NOT\s+NULL/.test(rest),
        unique: /UNIQUE/.test(rest)
      };
    }).filter(Boolean);
    return { table: m[1], columns: columns };
  }
  var SQL_TO_PY = { INT: 'int', INTEGER: 'int', BIGINT: 'int', SMALLINT: 'int', REAL: 'float', FLOAT: 'float', DOUBLE: 'float', DECIMAL: 'float', NUMERIC: 'float', TEXT: 'str', VARCHAR: 'str', CHAR: 'str', BOOLEAN: 'bool', BOOL: 'bool', DATE: 'date', DATETIME: 'datetime', TIMESTAMP: 'datetime', BLOB: 'bytes', JSON: 'dict' };
  var SQL_TO_SA = { INT: 'Integer', INTEGER: 'Integer', BIGINT: 'BigInteger', SMALLINT: 'SmallInteger', REAL: 'Float', FLOAT: 'Float', DOUBLE: 'Float', DECIMAL: 'Numeric', NUMERIC: 'Numeric', TEXT: 'Text', VARCHAR: 'String', CHAR: 'String', BOOLEAN: 'Boolean', BOOL: 'Boolean', DATE: 'Date', DATETIME: 'DateTime', TIMESTAMP: 'DateTime', BLOB: 'LargeBinary', JSON: 'JSON' };
  var SQL_TO_JS = { INT: 'number', INTEGER: 'number', BIGINT: 'number', SMALLINT: 'number', REAL: 'number', FLOAT: 'number', DOUBLE: 'number', DECIMAL: 'number', NUMERIC: 'number', TEXT: 'string', VARCHAR: 'string', CHAR: 'string', BOOLEAN: 'boolean', BOOL: 'boolean', DATE: 'string', DATETIME: 'string', TIMESTAMP: 'string', BLOB: 'Uint8Array', JSON: 'object' };
  function sqlToModels(sql) {
    var parsed = parseCreateTable(sql);
    var cls = pascal(parsed.table.replace(/s$/, ''));
    var needsDate = parsed.columns.some(function (c) { return SQL_TO_PY[c.sqlType] === 'date' || SQL_TO_PY[c.sqlType] === 'datetime'; });
    var pyFields = parsed.columns.map(function (c) {
      var t = SQL_TO_PY[c.sqlType] || 'str';
      return '    ' + c.name + ': ' + (c.notNull || c.primaryKey ? t : 'Optional[' + t + '] = None');
    });
    // حقول بلا قيمة افتراضية قبل ذات القيم
    pyFields.sort(function (a, b) { return (a.indexOf('=') < 0 ? 0 : 1) - (b.indexOf('=') < 0 ? 0 : 1); });
    var python = 'from dataclasses import dataclass\nfrom typing import Optional' +
      (needsDate ? '\nfrom datetime import date, datetime' : '') +
      '\n\n\n@dataclass\nclass ' + cls + ':\n' + pyFields.join('\n') + '\n';
    var saTypes = {};
    parsed.columns.forEach(function (c) { saTypes[SQL_TO_SA[c.sqlType] || 'String'] = true; });
    var sqlalchemy = 'from sqlalchemy import Column, ' + Object.keys(saTypes).join(', ') +
      '\nfrom sqlalchemy.orm import declarative_base\n\nBase = declarative_base()\n\n\nclass ' + cls + '(Base):\n' +
      '    __tablename__ = "' + parsed.table + '"\n\n' +
      parsed.columns.map(function (c) {
        var opts = [];
        if (c.primaryKey) opts.push('primary_key=True');
        if (c.notNull && !c.primaryKey) opts.push('nullable=False');
        if (c.unique) opts.push('unique=True');
        return '    ' + c.name + ' = Column(' + (SQL_TO_SA[c.sqlType] || 'String') +
          (opts.length ? ', ' + opts.join(', ') : '') + ')';
      }).join('\n') + '\n';
    var js = '/** @typedef {Object} ' + cls + '\n' +
      parsed.columns.map(function (c) {
        return ' * @property {' + (SQL_TO_JS[c.sqlType] || 'string') + '} ' + c.name;
      }).join('\n') + '\n */\n\nclass ' + cls + ' {\n  constructor(row = {}) {\n' +
      parsed.columns.map(function (c) { return '    this.' + c.name + ' = row.' + c.name + ' ?? null;'; }).join('\n') +
      '\n  }\n}\n';
    return { table: parsed.table, columns: parsed.columns, python: python, sqlalchemy: sqlalchemy, js: js };
  }

  /* ================= ألوان ================= */
  function parseColor(input) {
    var s = String(input || '').trim().toLowerCase(), m;
    if ((m = /^#?([0-9a-f]{3})$/.exec(s))) {
      return { r: parseInt(m[1][0] + m[1][0], 16), g: parseInt(m[1][1] + m[1][1], 16), b: parseInt(m[1][2] + m[1][2], 16) };
    }
    if ((m = /^#?([0-9a-f]{6})$/.exec(s))) {
      return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16) };
    }
    if ((m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(s))) {
      return { r: +m[1], g: +m[2], b: +m[3] };
    }
    if ((m = /^hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%/.exec(s))) {
      var h = (+m[1] % 360) / 360, sat = +m[2] / 100, l = +m[3] / 100;
      var c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs(((h * 6) % 2) - 1)), mm = l - c / 2;
      var rgb = h < 1 / 6 ? [c, x, 0] : h < 2 / 6 ? [x, c, 0] : h < 3 / 6 ? [0, c, x] :
        h < 4 / 6 ? [0, x, c] : h < 5 / 6 ? [x, 0, c] : [c, 0, x];
      return { r: Math.round((rgb[0] + mm) * 255), g: Math.round((rgb[1] + mm) * 255), b: Math.round((rgb[2] + mm) * 255) };
    }
    return null;
  }
  function colorConvert(input) {
    var c = parseColor(input);
    if (!c) return { ok: false, error: 'لون غير مفهوم — جرّب #7c3aed أو rgb(124,58,237) أو hsl(262,83%,58%)' };
    var hex = '#' + [c.r, c.g, c.b].map(function (v) {
      return Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0');
    }).join('');
    var r = c.r / 255, g = c.g / 255, b = c.b / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    var h = 0, s = 0;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return {
      ok: true, hex: hex,
      rgb: 'rgb(' + c.r + ', ' + c.g + ', ' + c.b + ')',
      hsl: 'hsl(' + Math.round(h * 360) + ', ' + Math.round(s * 100) + '%, ' + Math.round(l * 100) + '%)',
      r: c.r, g: c.g, b: c.b
    };
  }

  /* ================= قوالب مشاريع ================= */
  function projectTemplates() {
    return [
      {
        id: 'website', title: 'موقع ثابت', note: 'يعمل في المتصفح مباشرة بلا خادم.',
        files: [
          { name: 'index.html', content: '<!DOCTYPE html>\n<html lang="ar" dir="rtl">\n<head><meta charset="utf-8"><title>موقعي</title>\n<link rel="stylesheet" href="style.css"></head>\n<body>\n<h1>أهلاً بالعالم</h1>\n<button id="btn">اضغطني</button>\n<script src="app.js"></script>\n</body></html>\n' },
          { name: 'style.css', content: 'body { font-family: system-ui; background: #0b0620; color: #eee; text-align: center; }\nbutton { background: #7c3aed; color: #fff; border: 0; padding: 10px 22px; border-radius: 10px; }\n' },
          { name: 'app.js', content: "document.getElementById('btn').addEventListener('click', () => {\n  alert('اشتغلت!');\n});\n" }
        ]
      },
      {
        id: 'dashboard', title: 'داشبورد بيانات', note: 'بيانات تجريبية محلية؛ اربطه بـ REST لاحقاً.',
        files: [
          { name: 'index.html', content: '<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>داشبورد</title></head>\n<body style="font-family:system-ui;background:#0b0620;color:#eee">\n<h1>داشبورد</h1><div id="cards"></div>\n<script src="dashboard.js"></script></body></html>\n' },
          { name: 'dashboard.js', content: "const data = [{label:'مستخدمون',value:128},{label:'طلبات',value:42},{label:'أخطاء',value:3}];\ndocument.getElementById('cards').innerHTML = data.map(d =>\n  `<div style=\"display:inline-block;margin:8px;padding:16px;background:#1b1140;border-radius:12px\"><b>${d.value}</b><br>${d.label}</div>`).join('');\n" }
        ]
      },
      {
        id: 'api', title: 'API هيكل (Flask)', note: 'هيكل صادق: يحتاج خادماً ليعمل فعلياً — لا يُشغَّل كخادم داخل المتصفح.',
        files: [
          { name: 'app.py', content: 'from flask import Flask, jsonify, request\n\napp = Flask(__name__)\nitems = []\n\n\n@app.get("/health")\ndef health():\n    return jsonify(ok=True)\n\n\n@app.get("/items")\ndef list_items():\n    return jsonify(items)\n\n\n@app.post("/items")\ndef create_item():\n    item = request.get_json(force=True)\n    items.append(item)\n    return jsonify(item), 201\n\n\nif __name__ == "__main__":\n    app.run(debug=True)\n' },
          { name: 'requirements.txt', content: 'flask>=3.0\n' },
          { name: 'README.md', content: '# API\n\nيحتاج خادماً: `pip install -r requirements.txt` ثم `python app.py`.\n' }
        ]
      },
      {
        id: 'bot', title: 'بوت هيكل', note: 'هيكل صادق: يحتاج خادماً وتوكن بوت من المنصة — التوكن لا يُكتب في الكود.',
        files: [
          { name: 'bot.py', content: 'import os\n\n# التوكن من متغير بيئة على الخادم فقط — لا تكتبه هنا أبداً\nTOKEN = os.environ.get("BOT_TOKEN", "")\n\n\ndef handle_message(text: str) -> str:\n    if text.strip() == "/start":\n        return "أهلاً! أنا بوتك."\n    return "قلت: " + text\n\n\nif __name__ == "__main__":\n    if not TOKEN:\n        raise SystemExit("ضع BOT_TOKEN في بيئة الخادم أولاً")\n    print("هنا يُربط عميل المنصة (Telegram/Discord) على الخادم")\n' },
          { name: 'README.md', content: '# بوت\n\nيحتاج خادماً يعمل دائماً وتوكناً في متغير بيئة. لا يعمل من المتصفح وحده.\n' }
        ]
      }
    ];
  }

  /* ================= إحصائيات + إشعارات + وصولية ================= */
  function projectStats(files) {
    var fs = normalizeFiles(files);
    var byExt = {}, totalLines = 0, totalChars = 0;
    fs.forEach(function (f) {
      var e = extOf(f.name) || '(بلا امتداد)';
      byExt[e] = (byExt[e] || 0) + 1;
      totalLines += f.content ? linesOf(f.content).length : 0;
      totalChars += f.content.length;
    });
    return { fileCount: fs.length, totalLines: totalLines, totalChars: totalChars, byExt: byExt };
  }
  function computeStreak(days, today) {
    var set = {};
    (days || []).forEach(function (d) { set[d] = true; });
    var cursor = new Date(today || new Date());
    cursor.setHours(0, 0, 0, 0);
    function key(d) {
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    if (!set[key(cursor)]) cursor.setDate(cursor.getDate() - 1); // اليوم لم يُسجل بعد لا يكسر السلسلة
    var streak = 0;
    while (set[key(cursor)]) { streak++; cursor.setDate(cursor.getDate() - 1); }
    return streak;
  }
  function addNotification(list, title, body, now) {
    var out = (list || []).slice();
    out.unshift({
      id: 'n-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      title: String(title || ''), body: String(body || ''),
      at: (now || new Date()).toISOString(), read: false
    });
    return out.slice(0, 100);
  }
  function normalizeA11y(input) {
    input = input || {};
    return {
      highContrast: !!input.highContrast,
      largeFont: !!input.largeFont,
      fontScale: Math.max(1, Math.min(1.6, parseFloat(input.fontScale) || (input.largeFont ? 1.25 : 1)))
    };
  }
  function walkthroughSteps() {
    return [
      { title: 'نقاط التوقف', body: 'من «تصحيح وأدوات» افتح Breakpoints: عادية، أو شرطية بتعبير، أو Logpoint تطبع رسالة دون إيقاف.' },
      { title: 'Watch ووحدة التحكم', body: 'راقب تعبيرات متعددة على نطاق JSON تكتبه، وقيّم JS معزولاً في Debug Console.' },
      { title: 'الاختبارات والتغطية', body: 'Test Explorer يكتشف test/it و def test_ ويشغّل JS فعلياً؛ التغطية بعدّادات أسطر بحدود معلنة.' },
      { title: 'REST وقواعد البيانات', body: 'REST client كامل مع collections وenvironments، وDatabase Studio فوق جداول JSON أو ctx.dbQuery من المضيف.' },
      { title: 'الأمان والجودة', body: 'فحص أسرار مكشوفة وeval وinnerHTML وحقن SQL، مع تعقيد تقريبي وتكرار وتوليد توثيق.' },
      { title: 'التركيز والوصولية', body: 'Zen mode يخفي الواجهة، والوصولية: تباين عالٍ وخط كبير محفوظة في الإعدادات.' }
    ];
  }
  // تعقيم SVG قبل العرض: إزالة script ومعالجات الأحداث وروابط javascript:
  function sanitizeSvg(svg) {
    return String(svg == null ? '' : svg)
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '')
      .replace(/href\s*=\s*(["'])\s*javascript:[^"']*\1/gi, 'href="#"');
  }

  /* ================= طبقة ctx / الواجهة ================= */
  var SESSION_START = Date.now();
  function storeGet(ctx, key, fallback) {
    try {
      var s = ctx && ctx.storage;
      if (!s) return fallback;
      var raw = typeof s.getItem === 'function' ? s.getItem(key)
        : (typeof s.get === 'function' ? s.get(key) : s[key]);
      if (raw == null) return fallback;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (e) { return fallback; }
  }
  function storeSet(ctx, key, value) {
    try {
      var s = ctx && ctx.storage;
      if (!s) return false;
      if (typeof s.setItem === 'function') s.setItem(key, JSON.stringify(value));
      else if (typeof s.set === 'function') s.set(key, value);
      else s[key] = value;
      return true;
    } catch (e) { return false; }
  }
  function ctxFiles(ctx) {
    try { return normalizeFiles(ctx && typeof ctx.files === 'function' ? ctx.files() : []); }
    catch (e) { return []; }
  }
  function ctxCurrentFile(ctx) {
    var f = null;
    try { f = ctx && typeof ctx.file === 'function' ? ctx.file() : null; } catch (e) { f = null; }
    if (typeof f === 'string') {
      var found = ctxFiles(ctx).filter(function (x) { return x.name === f; })[0];
      return found || { name: f, content: '' };
    }
    if (f && typeof f === 'object') {
      return {
        name: String(f.name || f.path || 'untitled'),
        content: String(f.content != null ? f.content : (f.code != null ? f.code : (f.text || '')))
      };
    }
    var all = ctxFiles(ctx);
    return all[0] || { name: 'untitled.js', content: '' };
  }
  function ctxEditor(ctx) {
    try { return ctx && typeof ctx.editor === 'function' ? ctx.editor() : null; }
    catch (e) { return null; }
  }
  function ctxCode(ctx) {
    var ed = ctxEditor(ctx);
    try {
      if (ed && typeof ed.getValue === 'function') return String(ed.getValue());
      if (ed && typeof ed.getModel === 'function' && ed.getModel()) return String(ed.getModel().getValue());
    } catch (e) { /* نكمل من الملف */ }
    return ctxCurrentFile(ctx).content;
  }
  function ctxCursorLine(ctx) {
    var ed = ctxEditor(ctx);
    try {
      var pos = ed && typeof ed.getPosition === 'function' ? ed.getPosition() : null;
      if (pos && pos.lineNumber) return pos.lineNumber;
    } catch (e) { /* افتراضي */ }
    return 1;
  }
  function toast(ctx, msg) {
    try { if (ctx && typeof ctx.toast === 'function') ctx.toast(msg); } catch (e) { /* صامت */ }
  }
  function notify(ctx, title, body) {
    var list = addNotification(storeGet(ctx, 'nxdt.notifications', []), title, body);
    storeSet(ctx, 'nxdt.notifications', list);
    toast(ctx, title + (body ? ' — ' + body : ''));
  }
  function revealLine(ctx, file, line, column) {
    var ed = ctxEditor(ctx);
    var current = ctxCurrentFile(ctx);
    if (ed && (current.name === file || current.name.split('/').pop() === String(file).split('/').pop())) {
      try {
        if (ed.setPosition) ed.setPosition({ lineNumber: line, column: column || 1 });
        if (ed.revealLineInCenter) ed.revealLineInCenter(line);
        if (ed.focus) ed.focus();
        toast(ctx, file + ':' + line + ':' + (column || 1));
        return true;
      } catch (e) { /* نكمل */ }
    }
    toast(ctx, 'افتح ' + file + ' ثم اذهب للسطر ' + line + ' (المضيف لم يوفر فتح ملف من هنا)');
    return false;
  }
  var BTN = 'background:#7c3aed;color:#fff;border:0;border-radius:8px;padding:7px 14px;margin:3px;cursor:pointer;font:inherit';
  var BTN2 = 'background:#241457;color:#e9e4ff;border:1px solid #4c2a99;border-radius:8px;padding:7px 12px;margin:3px;cursor:pointer;font:inherit';
  var INP = 'width:100%;box-sizing:border-box;background:#12082e;color:#f2efff;border:1px solid #4c2a99;border-radius:8px;padding:8px;margin:4px 0;font:inherit';
  var PRE = 'white-space:pre-wrap;word-break:break-word;background:#0d0524;color:#d9f99d;border:1px solid #37206e;border-radius:10px;padding:10px;max-height:46vh;overflow:auto;direction:ltr;text-align:left';
  function panel(ctx, title, html, wire) {
    if (ctx && typeof ctx.openPanel === 'function') ctx.openPanel(title, html);
    else toast(ctx, title);
    if (wire && typeof document !== 'undefined') {
      setTimeout(function () { try { wire(); } catch (e) { toast(ctx, 'خطأ واجهة: ' + e.message); } }, 60);
    }
  }
  function el(id) { return typeof document !== 'undefined' ? document.getElementById(id) : null; }
  function val(id) { var e = el(id); return e ? e.value : ''; }
  function setHtml(id, html) { var e = el(id); if (e) e.innerHTML = html; }
  function parseScopeJson(text) {
    text = String(text || '').trim();
    if (!text) return { ok: true, scope: {} };
    try {
      var v = JSON.parse(text);
      return isObj(v) ? { ok: true, scope: v } : { ok: false, error: 'النطاق يجب أن يكون كائن JSON' };
    } catch (e) { return { ok: false, error: 'JSON النطاق غير صالح: ' + e.message }; }
  }
  function downloadText(name, text) {
    if (typeof document === 'undefined') return;
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function tableHtml(columns, rows) {
    if (!columns || !columns.length) return '<p>لا أعمدة.</p>';
    var h = '<div style="overflow:auto"><table style="border-collapse:collapse;width:100%">';
    h += '<tr>' + columns.map(function (c) {
      return '<th style="border:1px solid #4c2a99;padding:5px;background:#241457">' + esc(c) + '</th>';
    }).join('') + '</tr>';
    (rows || []).forEach(function (r) {
      h += '<tr>' + columns.map(function (c) {
        return '<td style="border:1px solid #37206e;padding:5px">' + esc(r[c] == null ? 'NULL' : r[c]) + '</td>';
      }).join('') + '</tr>';
    });
    return h + '</table></div><p>' + (rows || []).length + ' صف</p>';
  }

  var items = [
    {
      id: 'breakpoints', title: 'نقاط التوقف (Breakpoints)',
      run: function (ctx) {
        var cur = ctxCurrentFile(ctx);
        function render() {
          var bps = storeGet(ctx, 'nxdt.breakpoints', []);
          var list = bps.length ? bps.map(function (bp, i) {
            return '<div style="border:1px solid #37206e;border-radius:8px;padding:7px;margin:5px 0">' +
              (bp.enabled ? '🔴' : '⚪') + ' <b>' + esc(bp.file) + ':' + bp.line + '</b> — ' + esc(bp.type) +
              (bp.condition ? ' <code>' + esc(bp.condition) + '</code>' : '') +
              (bp.message ? ' <code>' + esc(bp.message) + '</code>' : '') +
              ' <button style="' + BTN2 + '" data-bp-toggle="' + i + '">تفعيل/إيقاف</button>' +
              '<button style="' + BTN2 + '" data-bp-test="' + i + '">اختبار على النطاق</button>' +
              '<button style="' + BTN2 + '" data-bp-del="' + i + '">حذف</button></div>';
          }).join('') : '<p>لا نقاط توقف بعد.</p>';
          setHtml('nxdt-bp-list', list);
          ['toggle', 'test', 'del'].forEach(function (action) {
            document.querySelectorAll('[data-bp-' + action + ']').forEach(function (btn) {
              btn.onclick = function () {
                var list2 = storeGet(ctx, 'nxdt.breakpoints', []);
                var idx = +btn.getAttribute('data-bp-' + action);
                if (action === 'del') list2.splice(idx, 1);
                if (action === 'toggle' && list2[idx]) list2[idx].enabled = !list2[idx].enabled;
                if (action === 'test' && list2[idx]) {
                  var parsed = parseScopeJson(val('nxdt-bp-scope'));
                  if (!parsed.ok) { setHtml('nxdt-bp-out', esc(parsed.error)); return; }
                  var r = shouldBreak(list2[idx], parsed.scope);
                  setHtml('nxdt-bp-out', esc(r.error ? 'خطأ شرط: ' + r.error
                    : r.log != null ? 'Logpoint يطبع: ' + r.log
                    : r.hit ? 'يقف هنا ✓' : 'لا يقف (الشرط كاذب أو معطلة)'));
                  return;
                }
                storeSet(ctx, 'nxdt.breakpoints', list2);
                render();
              };
            });
          });
        }
        panel(ctx, 'نقاط التوقف',
          '<p>نموذج موحد محفوظ: عادية / شرطية بتعبير / Logpoint برسالة قالب {expr}. الإيقاف الحي أثناء التشغيل يحتاج ربط المضيف بمحرك التتبع؛ هنا الحفظ والتقييم فعليان.</p>' +
          '<label>الملف<input id="nxdt-bp-file" style="' + INP + '" value="' + esc(cur.name) + '"></label>' +
          '<label>السطر<input id="nxdt-bp-line" type="number" min="1" style="' + INP + '" value="' + ctxCursorLine(ctx) + '"></label>' +
          '<label>النوع<select id="nxdt-bp-type" style="' + INP + '">' +
          '<option value="normal">عادية</option><option value="conditional">شرطية</option><option value="logpoint">Logpoint</option></select></label>' +
          '<label>الشرط (للشرطية)<input id="nxdt-bp-cond" style="' + INP + '" placeholder="x > 10"></label>' +
          '<label>رسالة Logpoint<input id="nxdt-bp-msg" style="' + INP + '" placeholder="قيمة x هي {x}"></label>' +
          '<label>نطاق الاختبار JSON<textarea id="nxdt-bp-scope" style="' + INP + '" rows="2">{"x": 42}</textarea></label>' +
          '<button id="nxdt-bp-add" style="' + BTN + '">إضافة / تحديث</button>' +
          '<div id="nxdt-bp-out" style="margin:8px 0"></div><div id="nxdt-bp-list"></div>',
          function () {
            render();
            el('nxdt-bp-add').onclick = function () {
              var bp = createBreakpoint({
                file: val('nxdt-bp-file'), line: val('nxdt-bp-line'), type: val('nxdt-bp-type'),
                condition: val('nxdt-bp-cond'), message: val('nxdt-bp-msg')
              });
              storeSet(ctx, 'nxdt.breakpoints', upsertBreakpoint(storeGet(ctx, 'nxdt.breakpoints', []), bp));
              notify(ctx, 'حُفظت نقطة توقف', bp.file + ':' + bp.line);
              render();
            };
          });
      }
    },
    {
      id: 'watch', title: 'Watch — مراقبة تعبيرات',
      run: function (ctx) {
        panel(ctx, 'Watch',
          '<p>تعبير في كل سطر، يُقيَّم على نطاق JSON (JS).</p>' +
          '<label>التعبيرات<textarea id="nxdt-watch-exprs" style="' + INP + '" rows="4">' +
          esc(storeGet(ctx, 'nxdt.watch', ['x', 'x * 2']).join('\n')) + '</textarea></label>' +
          '<label>النطاق JSON<textarea id="nxdt-watch-scope" style="' + INP + '" rows="3">{"x": 21, "name": "Nexora"}</textarea></label>' +
          '<button id="nxdt-watch-run" style="' + BTN + '">قيّم الكل</button><div id="nxdt-watch-out"></div>',
          function () {
            el('nxdt-watch-run').onclick = function () {
              var exprs = linesOf(val('nxdt-watch-exprs')).map(function (s) { return s.trim(); }).filter(Boolean);
              storeSet(ctx, 'nxdt.watch', exprs);
              var parsed = parseScopeJson(val('nxdt-watch-scope'));
              if (!parsed.ok) { setHtml('nxdt-watch-out', esc(parsed.error)); return; }
              setHtml('nxdt-watch-out', '<pre style="' + PRE + '">' + esc(
                evaluateWatch(exprs, parsed.scope).map(function (r) { return r.expr + '  =  ' + r.display; }).join('\n')
              ) + '</pre>');
            };
          });
      }
    },
    {
      id: 'debug-console', title: 'Debug Console + REPL',
      run: function (ctx) {
        var history = storeGet(ctx, 'nxdt.replHistory', []);
        panel(ctx, 'Debug Console / REPL',
          '<p>تقييم JS معزول (متغيرات النطاق + console ملتقط، أسماء خطرة محجوبة). تاريخ محفوظ.</p>' +
          '<label>النطاق JSON<textarea id="nxdt-dc-scope" style="' + INP + '" rows="2">{"x": 10}</textarea></label>' +
          '<label>الكود<textarea id="nxdt-dc-code" style="' + INP + '" rows="3" placeholder="x * 3"></textarea></label>' +
          '<button id="nxdt-dc-run" style="' + BTN + '">نفّذ</button>' +
          '<button id="nxdt-dc-clear" style="' + BTN2 + '">مسح التاريخ</button>' +
          '<pre id="nxdt-dc-out" style="' + PRE + '"></pre>',
          function () {
            function show() {
              setHtml('nxdt-dc-out', esc(history.slice(-30).join('\n') || 'اكتب تعبيراً ونفّذه…'));
            }
            show();
            el('nxdt-dc-run').onclick = function () {
              var code = val('nxdt-dc-code');
              var parsed = parseScopeJson(val('nxdt-dc-scope'));
              if (!parsed.ok) { history.push('✖ ' + parsed.error); show(); return; }
              var r = debugConsoleEval(code, parsed.scope);
              history.push('› ' + code);
              (r.logs || []).forEach(function (l) { history.push(l); });
              history.push(r.ok ? '← ' + r.display : '✖ ' + r.error);
              storeSet(ctx, 'nxdt.replHistory', history.slice(-100));
              show();
            };
            el('nxdt-dc-clear').onclick = function () {
              history = []; storeSet(ctx, 'nxdt.replHistory', []); show();
            };
          });
      }
    },
    {
      id: 'launch-tasks', title: 'تشغيل ومهام (Launch / Tasks)',
      run: function (ctx) {
        var cur = ctxCurrentFile(ctx);
        panel(ctx, 'Launch / Tasks',
          '<p>الملف الحالي: <b>' + esc(cur.name) + '</b></p>' +
          '<h4>Presets</h4>' + launchPresets().map(function (p) {
            return '<button style="' + BTN2 + '" data-task="' + p.taskId + '">' + esc(p.title) + '</button>';
          }).join('') +
          '<h4>Tasks محلية معرفة</h4>' + defaultTasks().map(function (t) {
            return '<div style="margin:5px 0"><button style="' + BTN + '" data-task="' + t.id + '">' + esc(t.title) +
              '</button> <small>' + esc(t.description) + '</small></div>';
          }).join('') + '<pre id="nxdt-task-out" style="' + PRE + '"></pre>',
          function () {
            document.querySelectorAll('[data-task]').forEach(function (btn) {
              btn.onclick = function () {
                var id = btn.getAttribute('data-task');
                var file = ctxCurrentFile(ctx), code = ctxCode(ctx), lang = langOfFile(file.name);
                function out(text) { setHtml('nxdt-task-out', esc(text)); }
                if (id === 'run-file') {
                  if (lang === 'javascript' || lang === 'typescript') {
                    var r = debugConsoleEval(code, {});
                    out((r.logs || []).join('\n') + (r.ok ? '\n✓ انتهى' + (r.value !== undefined ? ' ← ' + r.display : '') : '\n✖ ' + r.error));
                  } else if (lang === 'python') {
                    runCellLocal({ lang: 'python', source: code }, ctx).then(function (res) { out(res.output); });
                  } else out('لا مشغّل محلي لهذا النوع (' + lang + ').');
                } else if (id === 'run-tests') {
                  var jsFiles = ctxFiles(ctx).filter(function (f) { return langOfFile(f.name) === 'javascript'; });
                  var all = jsFiles.map(function (f) {
                    var res = runJsTests(f.content);
                    return f.name + ': ' + res.passed + ' ناجح، ' + res.failed + ' فاشل، ' + res.skipped + ' متخطى\n' +
                      res.results.map(function (x) { return (x.status === 'pass' ? '✓ ' : x.status === 'fail' ? '✖ ' : '○ ') + x.name + (x.error ? ' — ' + x.error : ''); }).join('\n');
                  });
                  out(all.join('\n\n') || 'لا ملفات JS.');
                } else if (id === 'format') {
                  var formatted = formatCode(code, lang);
                  if (ctx && typeof ctx.setCode === 'function') ctx.setCode(formatted);
                  out('نُسّق ' + file.name + ' (تنسيق أساسي محلي).');
                  notify(ctx, 'تم التنسيق', file.name);
                } else if (id === 'lint') {
                  var findings = securityScan(ctxFiles(ctx));
                  var q = codeQuality(code, lang);
                  out('أمان: ' + findings.length + ' ملاحظة\n' +
                    findings.map(function (f) { return '[' + f.severity + '] ' + f.file + ':' + f.line + ' ' + f.title; }).join('\n') +
                    '\n\nجودة الملف الحالي: تعقيد تقريبي ' + q.cyclomaticApprox + '، تكرار ' + q.duplicateCount + '، دوال طويلة ' + q.longFunctions.length);
                } else if (id === 'coverage') {
                  if (lang !== 'javascript') { out('التغطية المحلية لـ JS فقط؛ الملف الحالي ' + lang + '.'); return; }
                  var cov = coverageJs(code);
                  out('تغطية أسطر: ' + cov.covered + '/' + cov.total + ' = ' + cov.percent + '%' +
                    '\nغير مغطاة: ' + (cov.uncoveredLines.join(', ') || 'لا شيء') +
                    (cov.error ? '\nخطأ أثناء التشغيل: ' + cov.error : '') + '\n' + cov.note);
                }
              };
            });
          });
      }
    },
    {
      id: 'test-explorer', title: 'مستكشف الاختبارات والتغطية',
      run: function (ctx) {
        var tests = discoverTests(ctxFiles(ctx));
        panel(ctx, 'Test Explorer',
          '<p>اكتُشف ' + tests.length + ' اختباراً (Python: def test_ — اكتشاف فقط هنا؛ JS: test/it — تشغيل فعلي).</p>' +
          (tests.length ? tests.map(function (t) {
            return '<div>' + (t.lang === 'python' ? '🐍' : '🟨') + ' ' + esc(t.file) + ':' + t.line + ' — ' + esc(t.name) + '</div>';
          }).join('') : '<p>لا اختبارات مكتشفة في ملفات المشروع.</p>') +
          '<button id="nxdt-tests-run" style="' + BTN + '">تشغيل اختبارات JS فعلياً</button>' +
          '<button id="nxdt-tests-cov" style="' + BTN2 + '">تغطية الملف الحالي (JS)</button>' +
          '<pre id="nxdt-tests-out" style="' + PRE + '"></pre>',
          function () {
            el('nxdt-tests-run').onclick = function () {
              var jsFiles = ctxFiles(ctx).filter(function (f) { return langOfFile(f.name) === 'javascript'; });
              var lines = [], totalPass = 0, totalFail = 0;
              jsFiles.forEach(function (f) {
                var res = runJsTests(f.content);
                if (!res.total) return;
                totalPass += res.passed; totalFail += res.failed;
                lines.push('== ' + f.name + ' ==');
                res.results.forEach(function (x) {
                  lines.push((x.status === 'pass' ? '✓ ' : x.status === 'fail' ? '✖ ' : '○ ') + x.name + (x.error ? ' — ' + x.error : ''));
                });
              });
              var pyCount = tests.filter(function (t) { return t.lang === 'python'; }).length;
              if (pyCount) lines.push('\n🐍 ' + pyCount + ' اختبار Python مكتشف — تشغيله يحتاج محرك المضيف (Pyodide/pytest) غير الموفر في عقد هذه الوحدة.');
              setHtml('nxdt-tests-out', esc(lines.join('\n') || 'لا اختبارات JS قابلة للتشغيل.'));
              notify(ctx, 'انتهت الاختبارات', totalPass + ' ناجح، ' + totalFail + ' فاشل');
            };
            el('nxdt-tests-cov').onclick = function () {
              var file = ctxCurrentFile(ctx);
              if (langOfFile(file.name) !== 'javascript') {
                setHtml('nxdt-tests-out', esc('التغطية المحلية لـ JS فقط؛ الحالي ' + file.name));
                return;
              }
              var cov = coverageJs(ctxCode(ctx));
              setHtml('nxdt-tests-out', esc(
                file.name + ': ' + cov.covered + '/' + cov.total + ' سطر = ' + cov.percent + '%\n' +
                'غير مغطاة: ' + (cov.uncoveredLines.join(', ') || 'لا شيء') + '\n' +
                Object.keys(cov.counts).map(function (n) { return 'سطر ' + n + ': ' + cov.counts[n] + ' مرة'; }).join('\n') +
                (cov.error ? '\nخطأ: ' + cov.error : '') + '\n' + cov.note));
            };
          });
      }
    },
    {
      id: 'terminal-links', title: 'روابط Terminal (ملف:سطر:عمود)',
      run: function (ctx) {
        panel(ctx, 'روابط Terminal',
          '<p>الصق مخرجات فيها main.js:12:5 وستصبح قابلة للنقر للقفز للسطر.</p>' +
          '<textarea id="nxdt-tl-in" style="' + INP + '" rows="5" placeholder="Error at app.js:10:3"></textarea>' +
          '<button id="nxdt-tl-go" style="' + BTN + '">تحليل وجعلها روابط</button>' +
          '<pre id="nxdt-tl-out" style="' + PRE + '"></pre>',
          function () {
            el('nxdt-tl-go').onclick = function () {
              setHtml('nxdt-tl-out', linkifyTerminal(val('nxdt-tl-in')) || 'لا روابط.');
              document.querySelectorAll('.nxdt-term-link').forEach(function (a) {
                a.onclick = function (ev) {
                  ev.preventDefault();
                  revealLine(ctx, a.getAttribute('data-file'), +a.getAttribute('data-line'), +a.getAttribute('data-column'));
                };
              });
            };
          });
      }
    },
    {
      id: 'terminal-tabs', title: 'Terminal متعدد التبويبات',
      run: function (ctx) {
        panel(ctx, 'Terminal',
          '<p>تبويبات حالة محفوظة، أوامر محلية معرفة (help) — ليست Shell نظام.</p>' +
          '<div id="nxdt-term-tabs"></div>' +
          '<pre id="nxdt-term-out" style="' + PRE + '"></pre>' +
          '<input id="nxdt-term-in" style="' + INP + '" placeholder="help / ls / cat file.js / echo hi">' +
          '<button id="nxdt-term-run" style="' + BTN + '">تنفيذ</button>',
          function () {
            function state() { return storeGet(ctx, 'nxdt.terminals', createTerminalTabs()); }
            function render() {
              var st = state();
              setHtml('nxdt-term-tabs',
                st.tabs.map(function (t) {
                  return '<button style="' + (t.id === st.activeId ? BTN : BTN2) + '" data-term-tab="' + t.id + '">' +
                    esc(t.title) + '</button><button style="' + BTN2 + '" data-term-close="' + t.id + '">✕</button>';
                }).join('') + '<button id="nxdt-term-add" style="' + BTN2 + '">+ تبويب</button>');
              var active = st.tabs.filter(function (t) { return t.id === st.activeId; })[0] || st.tabs[0];
              setHtml('nxdt-term-out', linkifyTerminal(active.output || 'اكتب help'));
              document.querySelectorAll('[data-term-tab]').forEach(function (b) {
                b.onclick = function () {
                  var s2 = state(); s2.activeId = b.getAttribute('data-term-tab');
                  storeSet(ctx, 'nxdt.terminals', s2); render();
                };
              });
              document.querySelectorAll('[data-term-close]').forEach(function (b) {
                b.onclick = function () {
                  storeSet(ctx, 'nxdt.terminals', closeTerminalTab(state(), b.getAttribute('data-term-close')));
                  render();
                };
              });
              document.querySelectorAll('#nxdt-term-out .nxdt-term-link').forEach(function (a) {
                a.onclick = function (ev) {
                  ev.preventDefault();
                  revealLine(ctx, a.getAttribute('data-file'), +a.getAttribute('data-line'), +a.getAttribute('data-column'));
                };
              });
              el('nxdt-term-add').onclick = function () {
                storeSet(ctx, 'nxdt.terminals', addTerminalTab(state())); render();
              };
            }
            render();
            function exec() {
              var res = runTerminalCommand(state(), val('nxdt-term-in'), ctxFiles(ctx));
              storeSet(ctx, 'nxdt.terminals', res.state);
              el('nxdt-term-in').value = '';
              render();
            }
            el('nxdt-term-run').onclick = exec;
            el('nxdt-term-in').onkeydown = function (ev) { if (ev.key === 'Enter') exec(); };
          });
      }
    }
  ];

  items.push(
    {
      id: 'rest-client', title: 'REST Client',
      run: function (ctx) {
        panel(ctx, 'REST Client',
          '<p>طلب fetch حقيقي من المتصفح. CORS قد يمنع خوادم كثيرة — سيظهر بصراحة. التوكن لا يُحفظ إلا إن علّمت الخيار صراحة.</p>' +
          '<label>الطريقة<select id="nxdt-rest-method" style="' + INP + '">' +
          ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].map(function (m) { return '<option>' + m + '</option>'; }).join('') +
          '</select></label>' +
          '<label>URL (يدعم {{base}})<input id="nxdt-rest-url" style="' + INP + '" placeholder="https://api.example.com/items"></label>' +
          '<label>Headers (سطر لكل: Key: Value)<textarea id="nxdt-rest-headers" style="' + INP + '" rows="2" placeholder="Accept: application/json"></textarea></label>' +
          '<label>Body<textarea id="nxdt-rest-body" style="' + INP + '" rows="3" placeholder="{&quot;name&quot;:&quot;test&quot;}"></textarea></label>' +
          '<label>Bearer token (محلي، لا يُحفظ افتراضياً)<input id="nxdt-rest-token" type="password" style="' + INP + '" autocomplete="off"></label>' +
          '<label>Environment JSON<textarea id="nxdt-rest-env" style="' + INP + '" rows="2">{"base": "https://api.example.com"}</textarea></label>' +
          '<button id="nxdt-rest-send" style="' + BTN + '">إرسال</button>' +
          '<label>اسم الحفظ في Collection<input id="nxdt-rest-name" style="' + INP + '" placeholder="جلب العناصر"></label>' +
          '<label><input type="checkbox" id="nxdt-rest-keep-token"> احفظ التوكن أيضاً (طلب صريح مني)</label><br>' +
          '<button id="nxdt-rest-save" style="' + BTN2 + '">حفظ في Collection</button>' +
          '<button id="nxdt-rest-save-env" style="' + BTN2 + '">حفظ Environment</button>' +
          '<div id="nxdt-rest-collections"></div>' +
          '<pre id="nxdt-rest-out" style="' + PRE + '"></pre>',
          function () {
            function currentRequest() {
              return {
                method: val('nxdt-rest-method'), url: val('nxdt-rest-url'),
                headers: val('nxdt-rest-headers'), body: val('nxdt-rest-body'),
                auth: val('nxdt-rest-token') ? { type: 'bearer', token: val('nxdt-rest-token') } : null
              };
            }
            function env() {
              var parsed = parseScopeJson(val('nxdt-rest-env'));
              return parsed.ok ? parsed.scope : {};
            }
            function renderCollections() {
              var cols = storeGet(ctx, 'nxdt.restCollections', []);
              var envs = storeGet(ctx, 'nxdt.restEnvironments', {});
              setHtml('nxdt-rest-collections',
                '<h4>Collections (' + cols.length + ')</h4>' +
                (cols.map(function (c, i) {
                  return '<div>' + esc(c.name) + ' — ' + esc(c.request.method) + ' ' + esc(c.request.url) +
                    ' <button style="' + BTN2 + '" data-rest-load="' + i + '">تحميل</button>' +
                    '<button style="' + BTN2 + '" data-rest-del="' + i + '">حذف</button></div>';
                }).join('') || '<p>فارغة.</p>') +
                '<h4>Environments</h4>' + (Object.keys(envs).map(function (k) {
                  return '<button style="' + BTN2 + '" data-env-load="' + esc(k) + '">' + esc(k) + '</button>';
                }).join('') || '<p>لا بيئات محفوظة.</p>'));
              document.querySelectorAll('[data-rest-load]').forEach(function (b) {
                b.onclick = function () {
                  var c = storeGet(ctx, 'nxdt.restCollections', [])[+b.getAttribute('data-rest-load')];
                  if (!c) return;
                  el('nxdt-rest-method').value = c.request.method || 'GET';
                  el('nxdt-rest-url').value = c.request.url || '';
                  el('nxdt-rest-headers').value = typeof c.request.headers === 'string' ? c.request.headers : '';
                  el('nxdt-rest-body').value = typeof c.request.body === 'string' ? c.request.body : '';
                  el('nxdt-rest-token').value = (c.request.auth && c.request.auth.token) || '';
                  toast(ctx, 'حُمّل: ' + c.name);
                };
              });
              document.querySelectorAll('[data-rest-del]').forEach(function (b) {
                b.onclick = function () {
                  var cols2 = storeGet(ctx, 'nxdt.restCollections', []);
                  cols2.splice(+b.getAttribute('data-rest-del'), 1);
                  storeSet(ctx, 'nxdt.restCollections', cols2);
                  renderCollections();
                };
              });
              document.querySelectorAll('[data-env-load]').forEach(function (b) {
                b.onclick = function () {
                  var envs2 = storeGet(ctx, 'nxdt.restEnvironments', {});
                  el('nxdt-rest-env').value = JSON.stringify(envs2[b.getAttribute('data-env-load')] || {}, null, 2);
                };
              });
            }
            renderCollections();
            el('nxdt-rest-send').onclick = function () {
              setHtml('nxdt-rest-out', 'جارٍ الإرسال…');
              executeRest(currentRequest(), env()).then(function (res) {
                if (res.error && res.status == null) { setHtml('nxdt-rest-out', esc(res.error)); return; }
                var body = res.body;
                try { body = JSON.stringify(JSON.parse(body), null, 2); } catch (e) { /* نص خام */ }
                setHtml('nxdt-rest-out', esc(
                  res.status + ' ' + res.statusText + ' — ' + res.ms + 'ms\n' +
                  Object.keys(res.headers).map(function (k) { return k + ': ' + res.headers[k]; }).join('\n') +
                  '\n\n' + String(body).slice(0, 20000)));
                notify(ctx, 'REST ' + res.status, res.ms + 'ms');
              });
            };
            el('nxdt-rest-save').onclick = function () {
              var name = val('nxdt-rest-name').trim() || (val('nxdt-rest-method') + ' ' + val('nxdt-rest-url'));
              var cols = storeGet(ctx, 'nxdt.restCollections', []);
              cols.push({ name: name, request: sanitizeSavedRequest(currentRequest(), el('nxdt-rest-keep-token').checked) });
              storeSet(ctx, 'nxdt.restCollections', cols);
              toast(ctx, el('nxdt-rest-keep-token').checked ? 'حُفظ مع التوكن بطلبك الصريح' : 'حُفظ بدون التوكن');
              renderCollections();
            };
            el('nxdt-rest-save-env').onclick = function () {
              var name = val('nxdt-rest-name').trim() || 'default';
              var envs = storeGet(ctx, 'nxdt.restEnvironments', {});
              envs[name] = env();
              storeSet(ctx, 'nxdt.restEnvironments', envs);
              toast(ctx, 'حُفظت بيئة: ' + name);
              renderCollections();
            };
          });
      }
    },
    {
      id: 'database-studio', title: 'Database Studio',
      run: function (ctx) {
        var hasHost = ctx && typeof ctx.dbQuery === 'function';
        panel(ctx, 'Database Studio',
          '<p>' + (hasHost
            ? 'المضيف يوفر ctx.dbQuery — الاستعلامات تذهب لقاعدة SQLite/PGlite الحقيقية عنده.'
            : 'لا ctx.dbQuery من المضيف: محرك جداول محلي فوق JSON (SELECT/WHERE/ORDER/LIMIT/CREATE/INSERT/UPDATE/DELETE بسيط).') + '</p>' +
          '<div id="nxdt-db-tables"></div>' +
          '<label>SQL<textarea id="nxdt-db-sql" style="' + INP + '" rows="3">SELECT * FROM users ORDER BY id LIMIT 10</textarea></label>' +
          '<button id="nxdt-db-run" style="' + BTN + '">تنفيذ SQL</button>' +
          (hasHost ? '' : '<label>استيراد جداول JSON {"users":[{...}]}<textarea id="nxdt-db-import" style="' + INP + '" rows="3"></textarea></label>' +
            '<button id="nxdt-db-import-btn" style="' + BTN2 + '">استيراد واستبدال المحلي</button>') +
          '<div id="nxdt-db-out"></div>',
          function () {
            function localDb() {
              var saved = storeGet(ctx, 'nxdt.localDb', null);
              if (saved && saved.tables) return saved;
              var seed = createLocalDb({
                users: [
                  { id: 1, name: 'Mohamed', role: 'admin', score: 98 },
                  { id: 2, name: 'Sara', role: 'user', score: 87 },
                  { id: 3, name: 'Omar', role: 'user', score: 73 }
                ],
                products: [
                  { id: 1, title: 'Laptop', price: 30000 },
                  { id: 2, title: 'Mouse', price: 450 }
                ]
              });
              storeSet(ctx, 'nxdt.localDb', seed);
              return seed;
            }
            function renderTables() {
              if (hasHost) { setHtml('nxdt-db-tables', '<p>جرّب: SELECT name FROM sqlite_master WHERE type=\'table\' (SQLite) أو information_schema.tables (PGlite).</p>'); return; }
              var tables = describeTables(localDb());
              setHtml('nxdt-db-tables', tables.map(function (t) {
                return '<button style="' + BTN2 + '" data-db-table="' + esc(t.name) + '">' + esc(t.name) +
                  ' (' + t.rowCount + ' صف: ' + esc(t.columns.join(', ')) + ')</button>';
              }).join(''));
              document.querySelectorAll('[data-db-table]').forEach(function (b) {
                b.onclick = function () {
                  el('nxdt-db-sql').value = 'SELECT * FROM ' + b.getAttribute('data-db-table') + ' LIMIT 50';
                  el('nxdt-db-run').click();
                };
              });
            }
            renderTables();
            el('nxdt-db-run').onclick = function () {
              var sql = val('nxdt-db-sql');
              if (hasHost) {
                setHtml('nxdt-db-out', 'جارٍ الاستعلام عند المضيف…');
                Promise.resolve(ctx.dbQuery(sql)).then(function (res) {
                  var rows = Array.isArray(res) ? res : (res && res.rows) || [];
                  var cols = (res && res.columns) || (rows[0] ? Object.keys(rows[0]) : []);
                  setHtml('nxdt-db-out', tableHtml(cols.map(function (c) { return typeof c === 'string' ? c : c.name; }), rows));
                }).catch(function (e) {
                  setHtml('nxdt-db-out', esc('خطأ قاعدة المضيف: ' + ((e && e.message) || e)));
                });
                return;
              }
              var db = localDb();
              var res = runLocalSql(db, sql);
              storeSet(ctx, 'nxdt.localDb', db);
              if (!res.ok) { setHtml('nxdt-db-out', '<p>✖ ' + esc(res.error) + '</p>'); return; }
              setHtml('nxdt-db-out', (res.message ? '<p>' + esc(res.message) + '</p>' : '') + tableHtml(res.columns, res.rows));
              renderTables();
            };
            var importBtn = el('nxdt-db-import-btn');
            if (importBtn) importBtn.onclick = function () {
              try {
                var data = JSON.parse(val('nxdt-db-import'));
                storeSet(ctx, 'nxdt.localDb', createLocalDb(data));
                toast(ctx, 'استُوردت الجداول');
                renderTables();
              } catch (e) { setHtml('nxdt-db-out', esc('JSON غير صالح: ' + e.message)); }
            };
          });
      }
    },
    {
      id: 'jupyter', title: 'Jupyter Cells',
      run: function (ctx) {
        var files = ctxFiles(ctx);
        var nbFile = files.filter(function (f) { return extOf(f.name) === 'ipynb'; })[0];
        var cur = ctxCurrentFile(ctx);
        var source = extOf(cur.name) === 'ipynb' ? ctxCode(ctx) : (nbFile ? nbFile.content : '');
        panel(ctx, 'Jupyter',
          '<p>خلايا .ipynb: JS تُشغَّل محلياً، Python عبر ctx.runCell إن وفرها المضيف وإلا تُوسم بصراحة أنها لم تُشغَّل.</p>' +
          '<label>محتوى الدفتر JSON<textarea id="nxdt-nb-in" style="' + INP + '" rows="5">' + esc(source) + '</textarea></label>' +
          '<button id="nxdt-nb-parse" style="' + BTN + '">تقسيم الخلايا</button>' +
          '<div id="nxdt-nb-cells"></div>',
          function () {
            el('nxdt-nb-parse').onclick = function () {
              var parsed = parseNotebook(val('nxdt-nb-in'));
              if (!parsed.ok) { setHtml('nxdt-nb-cells', esc(parsed.error)); return; }
              setHtml('nxdt-nb-cells',
                '<p>kernel: ' + esc(parsed.kernelLang || 'غير معلن') + ' — ' + parsed.cells.length + ' خلية</p>' +
                parsed.cells.map(function (cell, i) {
                  return '<div style="border:1px solid #37206e;border-radius:10px;padding:8px;margin:7px 0">' +
                    '<b>[' + i + '] ' + esc(cell.type) + (cell.lang ? ' · ' + esc(cell.lang) : '') + '</b>' +
                    '<pre style="' + PRE + '">' + esc(cell.source) + '</pre>' +
                    (cell.outputs.length ? '<pre style="' + PRE + '">' + esc(cell.outputs.join('\n')) + '</pre>' : '') +
                    (cell.type === 'code'
                      ? '<button style="' + BTN + '" data-cell-run="' + i + '">تشغيل الخلية</button><pre id="nxdt-cell-out-' + i + '" style="' + PRE + '"></pre>'
                      : '') + '</div>';
                }).join(''));
              document.querySelectorAll('[data-cell-run]').forEach(function (b) {
                b.onclick = function () {
                  var cell = parsed.cells[+b.getAttribute('data-cell-run')];
                  runCellLocal(cell, ctx).then(function (res) {
                    setHtml('nxdt-cell-out-' + cell.index, esc('[' + res.engine + ']\n' + res.output));
                  });
                };
              });
            };
            if (source) el('nxdt-nb-parse').click();
          });
      }
    },
    {
      id: 'profiler-memory', title: 'Profiler وذاكرة JS',
      run: function (ctx) {
        var mem = memoryInfo();
        panel(ctx, 'Profiler / Memory',
          '<p>قياس زمن جسم دالة JS عبر تكرارات. الذاكرة: ' + esc(mem.available
            ? ('مستخدم ' + mem.usedJSHeapMB + 'MB من ' + mem.totalJSHeapMB + 'MB (حد ' + mem.limitMB + 'MB). ' + mem.note)
            : mem.note) + '</p>' +
          '<label>جسم الدالة<textarea id="nxdt-prof-code" style="' + INP + '" rows="4">let s = 0;\nfor (let i = 0; i &lt; 1000; i++) s += Math.sqrt(i);\nreturn s;</textarea></label>' +
          '<label>التكرارات<input id="nxdt-prof-iters" type="number" value="50" min="1" max="100000" style="' + INP + '"></label>' +
          '<button id="nxdt-prof-run" style="' + BTN + '">قياس</button>' +
          '<pre id="nxdt-prof-out" style="' + PRE + '"></pre>',
          function () {
            el('nxdt-prof-run').onclick = function () {
              var fn;
              try { fn = new Function(val('nxdt-prof-code')); }
              catch (e) { setHtml('nxdt-prof-out', esc('خطأ ترجمة: ' + e.message)); return; }
              var r = profileFunction(fn, +val('nxdt-prof-iters'));
              setHtml('nxdt-prof-out', esc(r.ok || r.iterations
                ? 'تكرارات: ' + r.iterations + '\nإجمالي: ' + r.totalMs + 'ms\nمتوسط: ' + r.avgMs +
                  'ms\nوسيط: ' + r.medianMs + 'ms\nأدنى: ' + r.minMs + 'ms — أقصى: ' + r.maxMs +
                  'ms\nآخر نتيجة: ' + r.lastResult + (r.error ? '\nخطأ: ' + r.error : '') + '\n' + r.note
                : 'فشل: ' + r.error));
            };
          });
      }
    },
    {
      id: 'regex-tester', title: 'Regex Tester',
      run: function (ctx) {
        panel(ctx, 'Regex Tester',
          '<label>النمط<input id="nxdt-rx-pat" style="' + INP + '" value="(\\w+)@(\\w+)\\.com"></label>' +
          '<label>Flags<input id="nxdt-rx-flags" style="' + INP + '" value="gi"></label>' +
          '<label>النص<textarea id="nxdt-rx-text" style="' + INP + '" rows="4">راسل a@test.com أو b@demo.com</textarea></label>' +
          '<label>الاستبدال (اختياري، $1 للمجموعات)<input id="nxdt-rx-rep" style="' + INP + '" value="$1 [at] $2"></label>' +
          '<button id="nxdt-rx-run" style="' + BTN + '">اختبار</button>' +
          '<pre id="nxdt-rx-out" style="' + PRE + '"></pre>',
          function () {
            el('nxdt-rx-run').onclick = function () {
              var r = regexTest(val('nxdt-rx-pat'), val('nxdt-rx-flags'), val('nxdt-rx-text'), val('nxdt-rx-rep'));
              setHtml('nxdt-rx-out', esc(!r.ok ? r.error :
                r.count + ' مطابقة\n' + r.matches.map(function (m) {
                  return '@' + m.index + ' ' + JSON.stringify(m.match) + ' مجموعات: ' + JSON.stringify(m.groups) +
                    (m.named ? ' مسماة: ' + JSON.stringify(m.named) : '');
                }).join('\n') + '\n\nبعد الاستبدال:\n' + r.replaced));
            };
          });
      }
    },
    {
      id: 'security-quality-docs', title: 'فحص أمان وجودة وتوثيق',
      run: function (ctx) {
        panel(ctx, 'أمان / جودة / توثيق',
          '<p>فحص كل ملفات المشروع: أسرار مكشوفة (محجوبة في العرض)، eval، innerHTML، حقن SQL. الجودة والتوثيق للملف الحالي.</p>' +
          '<button id="nxdt-sec-run" style="' + BTN + '">فحص الأمان</button>' +
          '<button id="nxdt-qual-run" style="' + BTN2 + '">جودة الملف الحالي</button>' +
          '<button id="nxdt-docs-run" style="' + BTN2 + '">توليد توثيق</button>' +
          '<button id="nxdt-docs-dl" style="' + BTN2 + '">تنزيل التوثيق .md</button>' +
          '<pre id="nxdt-sec-out" style="' + PRE + '"></pre>',
          function () {
            var lastDocs = '';
            el('nxdt-sec-run').onclick = function () {
              var findings = securityScan(ctxFiles(ctx));
              setHtml('nxdt-sec-out', esc(findings.length
                ? findings.map(function (f) {
                    return '[' + f.severity + '] ' + f.file + ':' + f.line + ' ' + f.title + '\n  ' + f.snippet;
                  }).join('\n')
                : '✓ لا ملاحظات أمان بالأنماط المعرفة (ليس ضماناً مطلقاً).'));
              notify(ctx, 'انتهى فحص الأمان', findings.length + ' ملاحظة');
            };
            el('nxdt-qual-run').onclick = function () {
              var file = ctxCurrentFile(ctx);
              var q = codeQuality(ctxCode(ctx), langOfFile(file.name));
              setHtml('nxdt-sec-out', esc(
                file.name + '\nأسطر: ' + q.codeLines + '/' + q.totalLines +
                '\nتعقيد دوري تقريبي: ' + q.cyclomaticApprox +
                '\nأسطر مكررة: ' + q.duplicateCount +
                (q.duplicateLines.slice(0, 10).map(function (d) { return '\n  سطر ' + d.line + ' = سطر ' + d.firstLine + ': ' + d.text; }).join('')) +
                '\nدوال طويلة (>50 سطر): ' + q.longFunctions.length +
                q.longFunctions.map(function (f) { return '\n  ' + f.name + ' من سطر ' + f.startLine + ' (' + f.lines + ' سطر)'; }).join('') +
                '\n' + q.note));
            };
            el('nxdt-docs-run').onclick = function () {
              var file = ctxCurrentFile(ctx);
              var docs = generateDocs(ctxCode(ctx), langOfFile(file.name));
              lastDocs = '# توثيق ' + file.name + '\n\n' + docs.markdown + '\n';
              setHtml('nxdt-sec-out', esc(lastDocs));
            };
            el('nxdt-docs-dl').onclick = function () {
              if (!lastDocs) el('nxdt-docs-run').click();
              downloadText('docs.md', lastDocs);
            };
          });
      }
    },
    {
      id: 'converters', title: 'محولات نماذج',
      run: function (ctx) {
        panel(ctx, 'محولات',
          '<label>النوع<select id="nxdt-conv-kind" style="' + INP + '">' +
          '<option value="json-dataclass">JSON ← Python dataclass</option>' +
          '<option value="sql-python">SQL CREATE TABLE ← Python dataclass</option>' +
          '<option value="sql-sqlalchemy">SQL ← SQLAlchemy</option>' +
          '<option value="sql-js">SQL ← JS model</option></select></label>' +
          '<label>اسم النموذج الجذري<input id="nxdt-conv-name" style="' + INP + '" value="User"></label>' +
          '<label>الإدخال<textarea id="nxdt-conv-in" style="' + INP + '" rows="6">{"id": 1, "name": "Mohamed", "tags": ["a"], "address": {"city": "Giza"}}</textarea></label>' +
          '<button id="nxdt-conv-run" style="' + BTN + '">تحويل</button>' +
          '<button id="nxdt-conv-apply" style="' + BTN2 + '">وضع الناتج في المحرر</button>' +
          '<pre id="nxdt-conv-out" style="' + PRE + '"></pre>',
          function () {
            var output = '';
            el('nxdt-conv-run').onclick = function () {
              try {
                var kind = val('nxdt-conv-kind'), input = val('nxdt-conv-in');
                if (kind === 'json-dataclass') output = jsonToDataclass(input, val('nxdt-conv-name'));
                else {
                  var models = sqlToModels(input);
                  output = kind === 'sql-python' ? models.python
                    : kind === 'sql-sqlalchemy' ? models.sqlalchemy : models.js;
                }
                setHtml('nxdt-conv-out', esc(output));
              } catch (e) { setHtml('nxdt-conv-out', esc('✖ ' + e.message)); }
            };
            el('nxdt-conv-apply').onclick = function () {
              if (!output) { toast(ctx, 'حوّل أولاً'); return; }
              if (ctx && typeof ctx.setCode === 'function') ctx.setCode(output);
              toast(ctx, 'وُضع الناتج في المحرر');
            };
          });
      }
    },
    {
      id: 'media-viewer', title: 'عارض وسائط وSVG و3D',
      run: function (ctx) {
        var cur = ctxCurrentFile(ctx);
        panel(ctx, 'عارض وسائط',
          '<label>اختر فيديو/صوت/صورة/SVG من جهازك<input id="nxdt-media-file" type="file" accept="video/*,audio/*,image/*,.svg" style="' + INP + '"></label>' +
          '<div id="nxdt-media-out"></div>' +
          (extOf(cur.name) === 'svg'
            ? '<button id="nxdt-media-svg" style="' + BTN + '">عرض SVG الحالي (معقم)</button>'
            : '<p>الملف الحالي ليس SVG (' + esc(cur.name) + ').</p>') +
          '<h4>مكعب 3D بسيط — اسحب للتدوير</h4>' +
          '<canvas id="nxdt-cube" width="300" height="220" style="background:#0d0524;border-radius:12px;touch-action:none;max-width:100%"></canvas>',
          function () {
            el('nxdt-media-file').onchange = function () {
              var file = el('nxdt-media-file').files[0];
              if (!file) return;
              var url = URL.createObjectURL(file);
              var type = file.type || '';
              var html;
              if (type.indexOf('video/') === 0) html = '<video controls style="max-width:100%" src="' + url + '"></video>';
              else if (type.indexOf('audio/') === 0) html = '<audio controls style="width:100%" src="' + url + '"></audio>';
              else if (type === 'image/svg+xml' || extOf(file.name) === 'svg') {
                file.text().then(function (text) {
                  setHtml('nxdt-media-out', '<div style="background:#fff;border-radius:10px;padding:8px">' + sanitizeSvg(text) + '</div>');
                });
                return;
              } else html = '<img style="max-width:100%" src="' + url + '" alt="">';
              setHtml('nxdt-media-out', html + '<p>' + esc(file.name) + ' — Blob محلي من جهازك، لا رفع.</p>');
            };
            var svgBtn = el('nxdt-media-svg');
            if (svgBtn) svgBtn.onclick = function () {
              setHtml('nxdt-media-out', '<div style="background:#fff;border-radius:10px;padding:8px">' + sanitizeSvg(ctxCode(ctx)) + '</div>');
            };
            // مكعب دوّار على canvas: إسقاط منظور بسيط، سحب للتدوير
            var canvas = el('nxdt-cube');
            if (!canvas || !canvas.getContext) return;
            var g = canvas.getContext('2d');
            var verts = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
            var edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
            var ax = 0.6, ay = 0.8, dragging = false, lastX = 0, lastY = 0;
            canvas.addEventListener('pointerdown', function (e) { dragging = true; lastX = e.clientX; lastY = e.clientY; });
            canvas.addEventListener('pointermove', function (e) {
              if (!dragging) return;
              ay += (e.clientX - lastX) * 0.01; ax += (e.clientY - lastY) * 0.01;
              lastX = e.clientX; lastY = e.clientY;
            });
            canvas.addEventListener('pointerup', function () { dragging = false; });
            (function draw() {
              if (!canvas.isConnected) return; // توقف عند إغلاق اللوحة
              if (!dragging) ay += 0.012;
              g.clearRect(0, 0, canvas.width, canvas.height);
              var pts = verts.map(function (v) {
                var x = v[0], y = v[1], z = v[2];
                var y1 = y * Math.cos(ax) - z * Math.sin(ax), z1 = y * Math.sin(ax) + z * Math.cos(ax);
                var x2 = x * Math.cos(ay) + z1 * Math.sin(ay), z2 = -x * Math.sin(ay) + z1 * Math.cos(ay);
                var scale = 70 / (1 + (z2 + 3) * 0.12);
                return [canvas.width / 2 + x2 * scale, canvas.height / 2 + y1 * scale];
              });
              g.strokeStyle = '#a78bfa'; g.lineWidth = 2;
              edges.forEach(function (e) {
                g.beginPath(); g.moveTo(pts[e[0]][0], pts[e[0]][1]);
                g.lineTo(pts[e[1]][0], pts[e[1]][1]); g.stroke();
              });
              g.fillStyle = '#7dd3fc';
              pts.forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 3, 0, 7); g.fill(); });
              requestAnimationFrame(draw);
            })();
          });
      }
    },
    {
      id: 'color-picker', title: 'منتقي ألوان',
      run: function (ctx) {
        panel(ctx, 'ألوان',
          '<label>اختر<input id="nxdt-color-in" type="color" value="#7c3aed" style="' + INP + '"></label>' +
          '<label>أو اكتب HEX/RGB/HSL<input id="nxdt-color-text" style="' + INP + '" value="#7c3aed"></label>' +
          '<div id="nxdt-color-out"></div>',
          function () {
            function render(value) {
              var c = colorConvert(value);
              if (!c.ok) { setHtml('nxdt-color-out', esc(c.error)); return; }
              setHtml('nxdt-color-out',
                '<div style="height:56px;border-radius:12px;background:' + c.hex + ';border:1px solid #4c2a99"></div>' +
                [c.hex, c.rgb, c.hsl].map(function (v) {
                  return '<div style="margin:6px 0"><code>' + esc(v) + '</code> ' +
                    '<button style="' + BTN2 + '" data-copy="' + esc(v) + '">نسخ</button></div>';
                }).join(''));
              document.querySelectorAll('[data-copy]').forEach(function (b) {
                b.onclick = function () {
                  var text = b.getAttribute('data-copy');
                  if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(text).then(function () { toast(ctx, 'نُسخ ' + text); });
                  } else toast(ctx, text);
                };
              });
            }
            render('#7c3aed');
            el('nxdt-color-in').oninput = function () {
              el('nxdt-color-text').value = el('nxdt-color-in').value;
              render(el('nxdt-color-in').value);
            };
            el('nxdt-color-text').oninput = function () { render(val('nxdt-color-text')); };
          });
      }
    },
    {
      id: 'project-templates', title: 'قوالب مشاريع إضافية',
      run: function (ctx) {
        panel(ctx, 'قوالب مشاريع',
          '<p>عقد ctx لا يوفر إنشاء ملفات: «تطبيق» يضع الملف الرئيسي في المحرر، وبقية الملفات تُنزَّل لتضيفها. قوالب API/بوت هياكل تحتاج خادماً بصراحة.</p>' +
          projectTemplates().map(function (t, i) {
            return '<div style="border:1px solid #37206e;border-radius:10px;padding:9px;margin:7px 0">' +
              '<b>' + esc(t.title) + '</b> — ' + esc(t.note) + '<br><small>' +
              esc(t.files.map(function (f) { return f.name; }).join(' · ')) + '</small><br>' +
              '<button style="' + BTN + '" data-tpl-apply="' + i + '">تطبيق الرئيسي في المحرر</button>' +
              '<button style="' + BTN2 + '" data-tpl-dl="' + i + '">تنزيل كل الملفات</button></div>';
          }).join(''),
          function () {
            var templates = projectTemplates();
            document.querySelectorAll('[data-tpl-apply]').forEach(function (b) {
              b.onclick = function () {
                var t = templates[+b.getAttribute('data-tpl-apply')];
                if (ctx && typeof ctx.setCode === 'function') ctx.setCode(t.files[0].content);
                notify(ctx, 'طُبق قالب ' + t.title, t.files[0].name + ' في المحرر');
              };
            });
            document.querySelectorAll('[data-tpl-dl]').forEach(function (b) {
              b.onclick = function () {
                var t = templates[+b.getAttribute('data-tpl-dl')];
                t.files.forEach(function (f, i) {
                  setTimeout(function () { downloadText(f.name, f.content); }, i * 350);
                });
              };
            });
          });
      }
    },
    {
      id: 'stats-notifications', title: 'إحصائيات ومركز إشعارات',
      run: function (ctx) {
        var stats = projectStats(ctxFiles(ctx));
        var todayKey = new Date().toISOString().slice(0, 10);
        var days = storeGet(ctx, 'nxdt.activeDays', []);
        if (days.indexOf(todayKey) < 0) { days.push(todayKey); storeSet(ctx, 'nxdt.activeDays', days.slice(-366)); }
        var sessionMin = Math.max(0, Math.round((Date.now() - SESSION_START) / 60000));
        panel(ctx, 'إحصائيات وإشعارات',
          '<p>ملفات: <b>' + stats.fileCount + '</b> · أسطر: <b>' + stats.totalLines + '</b> · أحرف: <b>' +
          stats.totalChars + '</b><br>حسب الامتداد: ' + esc(Object.keys(stats.byExt).map(function (k) {
            return k + '×' + stats.byExt[k];
          }).join('، ') || '—') +
          '<br>زمن الجلسة: ' + sessionMin + ' دقيقة · سلسلة أيام نشطة: ' + computeStreak(days) + ' يوم</p>' +
          '<h4>مركز الإشعارات المحلي</h4><div id="nxdt-notif-list"></div>' +
          '<button id="nxdt-notif-read" style="' + BTN2 + '">تعليم الكل كمقروء</button>' +
          '<button id="nxdt-notif-clear" style="' + BTN2 + '">مسح الكل</button>',
          function () {
            function render() {
              var list = storeGet(ctx, 'nxdt.notifications', []);
              setHtml('nxdt-notif-list', list.length ? list.map(function (n) {
                return '<div style="border:1px solid #37206e;border-radius:8px;padding:7px;margin:5px 0;' +
                  (n.read ? 'opacity:.55' : '') + '">' + (n.read ? '' : '● ') + '<b>' + esc(n.title) + '</b> ' +
                  esc(n.body) + '<br><small>' + esc(new Date(n.at).toLocaleString()) + '</small></div>';
              }).join('') : '<p>لا إشعارات بعد — أحداث الأدوات ستظهر هنا.</p>');
            }
            render();
            el('nxdt-notif-read').onclick = function () {
              var list = storeGet(ctx, 'nxdt.notifications', []);
              list.forEach(function (n) { n.read = true; });
              storeSet(ctx, 'nxdt.notifications', list); render();
            };
            el('nxdt-notif-clear').onclick = function () {
              storeSet(ctx, 'nxdt.notifications', []); render();
            };
          });
      }
    },
    {
      id: 'zen-walkthrough', title: 'Zen Mode وجولة تعريفية',
      run: function (ctx) {
        var steps = walkthroughSteps(), idx = 0;
        panel(ctx, 'Zen / Walkthrough',
          '<button id="nxdt-zen-toggle" style="' + BTN + '">تبديل Zen Mode (إخفاء الواجهة)</button>' +
          '<h4>جولة تعريفية</h4><div id="nxdt-walk"></div>' +
          '<button id="nxdt-walk-prev" style="' + BTN2 + '">السابق</button>' +
          '<button id="nxdt-walk-next" style="' + BTN + '">التالي</button>',
          function () {
            function renderStep() {
              setHtml('nxdt-walk', '<p><b>' + (idx + 1) + '/' + steps.length + ' — ' +
                esc(steps[idx].title) + '</b></p><p>' + esc(steps[idx].body) + '</p>');
            }
            renderStep();
            el('nxdt-walk-prev').onclick = function () { idx = Math.max(0, idx - 1); renderStep(); };
            el('nxdt-walk-next').onclick = function () { idx = Math.min(steps.length - 1, idx + 1); renderStep(); };
            el('nxdt-zen-toggle').onclick = function () {
              if (typeof document === 'undefined') return;
              var on = document.documentElement.classList.toggle('nxdt-zen');
              if (!el('nxdt-zen-style')) {
                var style = document.createElement('style');
                style.id = 'nxdt-zen-style';
                style.textContent = 'html.nxdt-zen header,html.nxdt-zen nav,html.nxdt-zen aside,' +
                  'html.nxdt-zen .sidebar,html.nxdt-zen .toolbar,html.nxdt-zen .statusbar{display:none!important}';
                document.head.appendChild(style);
              }
              storeSet(ctx, 'nxdt.zen', on);
              toast(ctx, on ? 'Zen مفعّل — أعد الضغط للإيقاف' : 'Zen متوقف');
            };
          });
      }
    },
    {
      id: 'accessibility', title: 'إمكانية الوصول',
      run: function (ctx) {
        var current = normalizeA11y(storeGet(ctx, 'nxdt.a11y', {}));
        panel(ctx, 'إمكانية الوصول',
          '<label><input type="checkbox" id="nxdt-a11y-contrast"' + (current.highContrast ? ' checked' : '') +
          '> تباين عالٍ</label><br>' +
          '<label><input type="checkbox" id="nxdt-a11y-font"' + (current.largeFont ? ' checked' : '') +
          '> خط كبير</label><br>' +
          '<button id="nxdt-a11y-apply" style="' + BTN + '">تطبيق وحفظ</button>' +
          '<p>تُحفظ في إعدادات المضيف إن وفرها، وفي التخزين المحلي دائماً.</p>',
          function () {
            function apply(a11y) {
              if (typeof document === 'undefined') return;
              document.documentElement.classList.toggle('nxdt-high-contrast', a11y.highContrast);
              document.documentElement.style.fontSize = a11y.largeFont ? (16 * a11y.fontScale) + 'px' : '';
              if (!el('nxdt-a11y-style')) {
                var style = document.createElement('style');
                style.id = 'nxdt-a11y-style';
                style.textContent = 'html.nxdt-high-contrast body{background:#000!important;color:#fff!important}' +
                  'html.nxdt-high-contrast a{color:#ffff00!important}' +
                  'html.nxdt-high-contrast button{outline:2px solid #fff}';
                document.head.appendChild(style);
              }
            }
            apply(current);
            el('nxdt-a11y-apply').onclick = function () {
              var a11y = normalizeA11y({
                highContrast: el('nxdt-a11y-contrast').checked,
                largeFont: el('nxdt-a11y-font').checked
              });
              storeSet(ctx, 'nxdt.a11y', a11y);
              try {
                if (ctx && typeof ctx.settings === 'function') {
                  var s = ctx.settings() || {};
                  s.accessibility = a11y;
                  if (typeof ctx.saveSettings === 'function') {
                    try { ctx.saveSettings(s); } catch (e) { ctx.saveSettings(); }
                  }
                }
              } catch (e) { /* التخزين المحلي يكفي */ }
              apply(a11y);
              notify(ctx, 'حُفظت إعدادات الوصولية',
                (a11y.highContrast ? 'تباين عالٍ ' : '') + (a11y.largeFont ? 'خط كبير' : ''));
            };
          });
      }
    }
  );

  /* ================= التسجيل والتصدير ================= */
  var api = {
    esc: esc, normalizeFiles: normalizeFiles, langOfFile: langOfFile,
    evaluateExpression: evaluateExpression, formatValue: formatValue,
    createBreakpoint: createBreakpoint, shouldBreak: shouldBreak,
    formatLogpoint: formatLogpoint, upsertBreakpoint: upsertBreakpoint,
    evaluateWatch: evaluateWatch, debugConsoleEval: debugConsoleEval,
    discoverTests: discoverTests, runJsTests: runJsTests,
    instrumentableLines: instrumentableLines, coverageJs: coverageJs,
    parseTerminalLinks: parseTerminalLinks, linkifyTerminal: linkifyTerminal,
    createTerminalTabs: createTerminalTabs, addTerminalTab: addTerminalTab,
    closeTerminalTab: closeTerminalTab, runTerminalCommand: runTerminalCommand,
    defaultTasks: defaultTasks, launchPresets: launchPresets, formatCode: formatCode,
    substituteEnv: substituteEnv, parseHeaders: parseHeaders,
    buildRestRequest: buildRestRequest, executeRest: executeRest,
    sanitizeSavedRequest: sanitizeSavedRequest,
    createLocalDb: createLocalDb, runLocalSql: runLocalSql, describeTables: describeTables,
    parseNotebook: parseNotebook, runCellLocal: runCellLocal,
    profileFunction: profileFunction, memoryInfo: memoryInfo,
    regexTest: regexTest, securityScan: securityScan, codeQuality: codeQuality,
    generateDocs: generateDocs, jsonToDataclass: jsonToDataclass,
    parseCreateTable: parseCreateTable, sqlToModels: sqlToModels,
    parseColor: parseColor, colorConvert: colorConvert,
    projectTemplates: projectTemplates, projectStats: projectStats,
    computeStreak: computeStreak, addNotification: addNotification,
    normalizeA11y: normalizeA11y, walkthroughSteps: walkthroughSteps,
    sanitizeSvg: sanitizeSvg, items: items
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') {
    window.NXComplete = window.NXComplete || { modules: [] };
    window.NXComplete.modules = window.NXComplete.modules || [];
    window.NXComplete.modules.push({ id: 'debug-tools', title: 'تصحيح وأدوات', items: items });
  }
})();

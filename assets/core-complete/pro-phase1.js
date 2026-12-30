/* Nexora Lab — Professional IDE Phase 1 (Core IDE track, Muse ownership).
 * Local-only bundle: unified breakpoints, Python test runner (Pyodide),
 * multi-session terminal + env, API collections/history, live performance
 * monitor, WebCrypto secrets vault, GitHub Actions YAML generator, and
 * honest dead-zip link handling. No AI modules touched, nothing published.
 * Pure logic is exported via module.exports for Node tests. */
(function () {
  'use strict';

  /* ================= pure helpers ================= */
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function nowIso() { return new Date().toISOString(); }
  function uid(p) { return (p || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }

  /* ================= 1) Unified breakpoints =================
   * One store (nxProBreakpoints) mirrored to: Monaco glyphs (via
   * NexoraPro.breakpoints/toggleBreakpoint for the current file), the
   * recorded-trace tabDebug lines (.nxide-line .bp + window.dbg.bps when
   * reachable), and the legacy nxdt.breakpoints list used by debug-tools. */
  var BP_KEY = 'nxProBreakpoints.v1', LEGACY_BP_KEY = 'nxdt.breakpoints';
  function normalizeBp(b) {
    b = b || {};
    var type = ['normal', 'conditional', 'logpoint'].indexOf(b.type) >= 0 ? b.type : 'normal';
    return {
      id: b.id || uid('bp'), file: String(b.file || ''), line: Math.max(1, parseInt(b.line, 10) || 1),
      type: type, condition: type === 'conditional' ? String(b.condition || '') : '',
      message: type === 'logpoint' ? String(b.message || '') : '',
      enabled: b.enabled !== false, hitCount: parseInt(b.hitCount, 10) || 0
    };
  }
  function sortBps(list) {
    return list.slice().sort(function (a, b) {
      return a.file === b.file ? a.line - b.line : (a.file < b.file ? -1 : 1);
    });
  }
  function mergeBreakpoints(a, b) {
    var map = {};
    (a || []).concat(b || []).forEach(function (raw) {
      var bp = normalizeBp(raw), k = bp.file + ':' + bp.line + ':' + bp.type;
      if (!map[k] || (bp.condition || bp.message)) map[k] = bp;
    });
    return sortBps(Object.keys(map).map(function (k) { return map[k]; }));
  }
  function toggleBreakpointIn(list, file, line, type) {
    type = type || 'normal';
    var found = (list || []).filter(function (b) { return b.file === file && b.line === line && b.type === type; })[0];
    if (found) return { list: sortBps(list.filter(function (b) { return b !== found; })), added: false, bp: found };
    var bp = normalizeBp({ file: file, line: line, type: type });
    return { list: mergeBreakpoints(list, [bp]), added: true, bp: bp };
  }
  function linesForFile(list, file) {
    return sortBps((list || []).filter(function (b) { return b.file === file && b.enabled !== false; }))
      .map(function (b) { return b.line; })
      .filter(function (v, i, arr) { return arr.indexOf(v) === i; });
  }
  /* diff between desired lines and Monaco lines -> toggles to apply */
  function breakpointSyncPlan(desired, actual) {
    var d = {}, a = {};
    (desired || []).forEach(function (n) { d[n] = 1; });
    (actual || []).forEach(function (n) { a[n] = 1; });
    return Object.keys(d).concat(Object.keys(a)).map(Number)
      .filter(function (n, i, arr) { return arr.indexOf(n) === i && (!!d[n] !== !!a[n]); })
      .sort(function (x, y) { return x - y; });
  }

  /* ================= 2) Python tests via Pyodide ================= */
  function discoverPythonTests(files) {
    var out = [];
    (files || []).forEach(function (f) {
      if (!/\.py$/i.test(f.name || '')) return;
      String(f.content != null ? f.content : (f.code || '')).split(/\r?\n/).forEach(function (line, i) {
        var m = /^\s*(?:async\s+)?def\s+(test_[A-Za-z0-9_]*)\s*\(/.exec(line);
        if (m) out.push({ file: f.name, name: m[1], line: i + 1 });
        var c = /^\s*class\s+(Test[A-Za-z0-9_]*)\s*[:(]/.exec(line);
        if (c) out.push({ file: f.name, name: c[1], line: i + 1, isClass: true });
      });
    });
    return out;
  }
  /* Runner executed inside Pyodide. Receives JSON via a global; writes the
   * project files to a temp dir, imports test modules, runs unittest
   * TestCase classes + plain test_ functions, returns a JSON string. */
  function pythonTestRunnerSource() {
    return [
      'import json, os, sys, io, traceback, unittest, importlib.util, inspect, asyncio',
      'def _nx_run_tests(payload_json):',
      '    payload = json.loads(payload_json)',
      '    files = payload.get("files", [])',
      '    only = payload.get("only") or None',
      '    root = "/tmp/nx_pro_tests"',
      '    os.makedirs(root, exist_ok=True)',
      '    for f in files:',
      '        name = str(f.get("name", "untitled.py")).replace("\\\\", "/")',
      '        if name.startswith("/") or ".." in name.split("/"):',
      '            continue',
      '        path = os.path.join(root, name)',
      '        os.makedirs(os.path.dirname(path) or root, exist_ok=True)',
      '        with open(path, "w", encoding="utf-8") as fh:',
      '            fh.write(str(f.get("content", "")))',
      '    if root not in sys.path:',
      '        sys.path.insert(0, root)',
      '    results = []',
      '    test_files = [f for f in files if str(f.get("name","")).endswith(".py")]',
      '    for f in test_files:',
      '        name = str(f["name"]).replace("\\\\", "/")',
      '        mod_name = "nx_test_" + "".join(c if c.isalnum() else "_" for c in name)',
      '        path = os.path.join(root, name)',
      '        buf = io.StringIO()',
      '        old_out, old_err = sys.stdout, sys.stderr',
      '        try:',
      '            spec = importlib.util.spec_from_file_location(mod_name, path)',
      '            mod = importlib.util.module_from_spec(spec)',
      '            sys.modules[mod_name] = mod',
      '            sys.stdout = sys.stderr = buf',
      '            try:',
      '                spec.loader.exec_module(mod)',
      '            finally:',
      '                sys.stdout, sys.stderr = old_out, old_err',
      '        except BaseException as e:',
      '            sys.stdout, sys.stderr = old_out, old_err',
      '            results.append({"file": name, "name": "(تحميل الملف)", "status": "fail",',
      '                            "error": "".join(traceback.format_exception(type(e), e, e.__traceback__))[-2000:]})',
      '            continue',
      '        suite = unittest.TestLoader().loadTestsFromModule(mod)',
      '        flat = []',
      '        def _collect(s):',
      '            for t in s:',
      '                if isinstance(t, unittest.TestSuite): _collect(t)',
      '                else: flat.append(t)',
      '        _collect(suite)',
      '        ran_unittest = set()',
      '        for case in flat:',
      '            label = case.id().split(".")[-2] + "." + case.id().split(".")[-1] if "." in case.id() else case.id()',
      '            if only and only not in label and only not in case.id():',
      '                continue',
      '            ran_unittest.add(case.id().split(".")[-1])',
      '            res = unittest.TestResult()',
      '            buf2 = io.StringIO(); sys.stdout = sys.stderr = buf2',
      '            try: case.run(res)',
      '            finally: sys.stdout, sys.stderr = old_out, old_err',
      '            if res.wasSuccessful() and not res.skipped:',
      '                results.append({"file": name, "name": label, "status": "pass", "error": None})',
      '            elif res.skipped:',
      '                results.append({"file": name, "name": label, "status": "skip", "error": str(res.skipped[0][1])})',
      '            else:',
      '                err = (res.failures + res.errors)',
      '                results.append({"file": name, "name": label, "status": "fail",',
      '                                "error": (err[0][1][-2000:] if err else "فشل بدون تفاصيل")})',
      '        for attr in sorted(dir(mod)):',
      '            if not attr.startswith("test_"): continue',
      '            fn = getattr(mod, attr)',
      '            if not callable(fn) or attr in ran_unittest: continue',
      '            if only and only != attr: continue',
      '            buf3 = io.StringIO(); sys.stdout = sys.stderr = buf3',
      '            try:',
      '                r = fn()',
      '                if inspect.isawaitable(r):',
      '                    asyncio.get_event_loop().run_until_complete(r) if False else asyncio.run(r)',
      '                sys.stdout, sys.stderr = old_out, old_err',
      '                results.append({"file": name, "name": attr, "status": "pass", "error": None, "output": buf3.getvalue()[-500:]})',
      '            except BaseException as e:',
      '                sys.stdout, sys.stderr = old_out, old_err',
      '                results.append({"file": name, "name": attr, "status": "fail",',
      '                                "error": "".join(traceback.format_exception(type(e), e, e.__traceback__))[-2000:], "output": buf3.getvalue()[-500:]})',
      '    passed = sum(1 for r in results if r["status"] == "pass")',
      '    failed = sum(1 for r in results if r["status"] == "fail")',
      '    skipped = sum(1 for r in results if r["status"] == "skip")',
      '    return json.dumps({"results": results, "passed": passed, "failed": failed,',
      '                       "skipped": skipped, "total": len(results)}, ensure_ascii=False)'
    ].join('\n');
  }
  function summarizeTestResults(r) {
    r = r || {};
    var results = Array.isArray(r.results) ? r.results : [];
    return {
      results: results,
      passed: results.filter(function (x) { return x.status === 'pass'; }).length,
      failed: results.filter(function (x) { return x.status === 'fail'; }).length,
      skipped: results.filter(function (x) { return x.status === 'skip'; }).length,
      total: results.length
    };
  }

  /* ================= 3) Multi-session terminal + env ================= */
  var TERM_KEY = 'nxProTerminals.v1';
  function createTerminalState() {
    return { sessions: [{ id: 'term-1', title: 'Terminal 1', cwd: '~', env: {}, history: [], output: '' }], activeId: 'term-1', seq: 1 };
  }
  function migrateTerminalState(raw, legacy) {
    if (raw && Array.isArray(raw.sessions) && raw.sessions.length) {
      raw.sessions = raw.sessions.map(function (s, i) {
        return { id: s.id || ('term-' + (i + 1)), title: s.title || ('Terminal ' + (i + 1)),
          cwd: s.cwd || '~', env: isObj(s.env) ? s.env : {}, history: Array.isArray(s.history) ? s.history : [],
          output: String(s.output || '') };
      });
      if (!raw.sessions.some(function (s) { return s.id === raw.activeId; })) raw.activeId = raw.sessions[0].id;
      raw.seq = raw.seq || raw.sessions.length;
      return raw;
    }
    var st = createTerminalState();
    if (legacy && Array.isArray(legacy.tabs) && legacy.tabs.length) {
      st.sessions = legacy.tabs.map(function (t, i) {
        return { id: t.id || ('term-' + (i + 1)), title: t.title || ('Terminal ' + (i + 1)),
          cwd: t.cwd || '~', env: {}, history: [], output: String(t.output || '') };
      });
      st.activeId = legacy.activeId || st.sessions[0].id;
      st.seq = legacy.seq || st.sessions.length;
    }
    return st;
  }
  function addSession(state) {
    state = migrateTerminalState(clone(state));
    state.seq += 1;
    var s = { id: 'term-' + state.seq, title: 'Terminal ' + state.seq, cwd: '~', env: {}, history: [], output: '' };
    state.sessions.push(s); state.activeId = s.id;
    return state;
  }
  function closeSession(state, id) {
    state = migrateTerminalState(clone(state));
    if (state.sessions.length <= 1) { state.sessions[0].output = ''; state.sessions[0].history = []; return state; }
    state.sessions = state.sessions.filter(function (s) { return s.id !== id; });
    if (state.activeId === id) state.activeId = state.sessions[state.sessions.length - 1].id;
    return state;
  }
  function splitArgs(input) {
    var out = [], cur = '', q = null;
    String(input || '').split('').forEach(function (ch) {
      if (q) { if (ch === q) q = null; else cur += ch; }
      else if (ch === '"' || ch === "'") q = ch;
      else if (/\s/.test(ch)) { if (cur) { out.push(cur); cur = ''; } }
      else cur += ch;
    });
    if (cur) out.push(cur);
    return out;
  }
  function expandEnv(text, env) {
    return String(text == null ? '' : text).replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g,
      function (m, a, b) { var k = a || b; return env && env.hasOwnProperty(k) ? String(env[k]) : ''; });
  }
  var TERM_HELP = [
    'أوامر محلية معرفة (ليست Shell نظام — لا تنفيذ برامج خارجية من المتصفح):',
    'help · ls · cat <ملف> · echo <نص> · pwd · cd <مجلد|..|~> · date · whoami',
    'env · export NAME=value · unset NAME · history · clear',
    'المتغيرات: echo $NAME أو ${NAME} — لكل جلسة بيئتها المستقلة.'
  ].join('\n');
  function runTerminal(state, input, files) {
    state = migrateTerminalState(clone(state));
    var s = state.sessions.filter(function (x) { return x.id === state.activeId; })[0] || state.sessions[0];
    var cmd = String(input || '').trim();
    if (!cmd) return { state: state, output: '' };
    s.history.push(cmd); if (s.history.length > 200) s.history = s.history.slice(-200);
    var expanded = expandEnv(cmd, s.env);
    var parts = splitArgs(expanded), head = parts[0] || '', rest = parts.slice(1);
    var fs = (files || []).map(function (f) {
      return { name: String(f.name || ''), content: String(f.content != null ? f.content : (f.code || '')) };
    });
    var out = '';
    if (head === 'help') out = TERM_HELP;
    else if (head === 'ls') out = fs.length ? fs.map(function (f) { return f.name; }).join('\n') : '(لا ملفات في المشروع)';
    else if (head === 'cat') {
      var f = fs.filter(function (x) { return x.name === rest[0]; })[0];
      out = f ? f.content : 'cat: لا يوجد ملف باسم ' + (rest[0] || '');
    }
    else if (head === 'echo') out = rest.join(' ');
    else if (head === 'pwd') out = s.cwd;
    else if (head === 'cd') {
      var target = rest[0] || '~';
      if (target === '~' || target === '/') s.cwd = '~';
      else if (target === '..') s.cwd = s.cwd === '~' ? '~' : (s.cwd.split('/').slice(0, -1).join('/') || '~');
      else s.cwd = (s.cwd === '~' ? '~/' : s.cwd + '/') + target.replace(/^\.\//, '');
      out = s.cwd;
    }
    else if (head === 'date') out = new Date().toString();
    else if (head === 'whoami') out = 'بشمهندس محمد (جلسة محلية في المتصفح)';
    else if (head === 'env') {
      var keys = Object.keys(s.env).sort();
      out = keys.length ? keys.map(function (k) { return k + '=' + s.env[k]; }).join('\n') : '(البيئة فارغة — جرّب export NAME=value)';
    }
    else if (head === 'export') {
      var m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(rest.join(' '));
      if (!m) out = 'export: الصيغة export NAME=value';
      else { s.env[m[1]] = m[2]; out = m[1] + '=' + m[2]; }
    }
    else if (head === 'unset') {
      if (rest[0] && s.env.hasOwnProperty(rest[0])) { delete s.env[rest[0]]; out = 'اتشال ' + rest[0]; }
      else out = 'unset: مفيش متغير باسم ' + (rest[0] || '');
    }
    else if (head === 'history') out = s.history.map(function (h, i) { return (i + 1) + '  ' + h; }).join('\n');
    else if (head === 'clear') { s.output = ''; return { state: state, output: '', cleared: true }; }
    else out = head + ': أمر غير معرف محلياً — اكتب help';
    s.output = (s.output ? s.output + '\n' : '') + s.cwd + ' $ ' + cmd + '\n' + out;
    if (s.output.length > 60000) s.output = s.output.slice(-60000);
    return { state: state, output: out };
  }

  /* ================= 4) API collections / history ================= */
  var API_KEY = 'nxProApi.v1';
  function emptyApiState() { return { collections: [], history: [], environments: {} }; }
  function normalizeApiState(raw) {
    var st = emptyApiState();
    if (!isObj(raw)) return st;
    if (Array.isArray(raw.collections)) st.collections = raw.collections.filter(isObj);
    if (Array.isArray(raw.history)) st.history = raw.history.filter(isObj).slice(0, 50);
    if (isObj(raw.environments)) st.environments = raw.environments;
    return st;
  }
  function substituteEnv(text, env) {
    env = isObj(env) ? env : {};
    return String(text == null ? '' : text).replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, function (m, k) {
      return env.hasOwnProperty(k) ? String(env[k]) : m;
    });
  }
  function parseHeaderLines(input, env) {
    var headers = {};
    if (isObj(input)) Object.keys(input).forEach(function (k) { headers[k] = substituteEnv(input[k], env); });
    else String(input || '').split(/\r?\n/).forEach(function (line) {
      var i = line.indexOf(':');
      if (i > 0) headers[line.slice(0, i).trim()] = substituteEnv(line.slice(i + 1).trim(), env);
    });
    return headers;
  }
  function buildApiRequest(input, env) {
    input = input || {};
    var method = String(input.method || 'GET').toUpperCase();
    var url = substituteEnv(input.url || '', env).trim();
    var headers = parseHeaderLines(input.headers, env);
    if (input.token) headers['Authorization'] = 'Bearer ' + substituteEnv(input.token, env);
    var body = (method === 'GET' || method === 'HEAD') ? undefined : substituteEnv(input.body || '', env);
    if (body && !Object.keys(headers).some(function (k) { return k.toLowerCase() === 'content-type'; })) {
      try { JSON.parse(body); headers['Content-Type'] = 'application/json'; } catch (e) { /* نص خام */ }
    }
    return { method: method, url: url, headers: headers, body: body };
  }
  function redactHeaders(headers) {
    var out = {};
    Object.keys(headers || {}).forEach(function (k) {
      out[k] = /authorization|api[-_]?key|cookie/i.test(k) ? '••• محجوب' : headers[k];
    });
    return out;
  }
  function pushApiHistory(state, entry) {
    state = normalizeApiState(clone(state));
    var e = clone(entry) || {};
    e.id = e.id || uid('req'); e.at = e.at || nowIso();
    if (e.request) { e.request = clone(e.request); e.request.headers = redactHeaders(e.request.headers); delete e.request.token; }
    state.history.unshift(e);
    state.history = state.history.slice(0, 50);
    return state;
  }
  function saveToCollection(state, name, request, keepToken) {
    state = normalizeApiState(clone(state));
    var req = clone(request) || {};
    if (!keepToken) delete req.token;
    state.collections.push({ id: uid('col'), name: String(name || (req.method + ' ' + req.url)), request: req, savedAt: nowIso() });
    return state;
  }
  function exportApiState(state) {
    var st = normalizeApiState(clone(state));
    st.collections.forEach(function (c) { if (c.request) delete c.request.token; });
    st.history = [];
    return JSON.stringify({ app: 'nexora-pro-api', version: 1, state: st }, null, 2);
  }
  function importApiState(json) {
    var parsed = JSON.parse(String(json || ''));
    var st = normalizeApiState(parsed && parsed.state ? parsed.state : parsed);
    st.collections.forEach(function (c) { if (c.request) delete c.request.token; });
    return st;
  }

  /* ================= 5) Performance monitor (pure math) ================= */
  function fpsFromFrames(timestamps) {
    var ts = (timestamps || []).filter(function (n) { return typeof n === 'number' && isFinite(n); });
    if (ts.length < 2) return { fps: 0, frames: ts.length, avgFrameMs: 0, worstFrameMs: 0, jankFrames: 0 };
    var deltas = [];
    for (var i = 1; i < ts.length; i++) deltas.push(ts[i] - ts[i - 1]);
    var span = ts[ts.length - 1] - ts[0];
    return {
      fps: span > 0 ? Math.round(((ts.length - 1) / span) * 1000 * 10) / 10 : 0,
      frames: ts.length,
      avgFrameMs: Math.round((span / deltas.length) * 100) / 100,
      worstFrameMs: Math.round(Math.max.apply(null, deltas) * 100) / 100,
      jankFrames: deltas.filter(function (d) { return d > 50; }).length
    };
  }
  function summarizeLongTasks(entries) {
    var list = (entries || []).filter(function (e) { return e && typeof e.duration === 'number'; });
    var total = list.reduce(function (a, e) { return a + e.duration; }, 0);
    return {
      count: list.length,
      totalMs: Math.round(total),
      worstMs: list.length ? Math.round(Math.max.apply(null, list.map(function (e) { return e.duration; }))) : 0
    };
  }
  function formatBytes(n) {
    if (typeof n !== 'number' || !isFinite(n) || n < 0) return 'غير متاح';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (Math.round(n / 102.4) / 10) + ' KB';
    if (n < 1024 * 1024 * 1024) return (Math.round(n / 104857.6) / 10) + ' MB';
    return (Math.round(n / 107374182.4) / 10) + ' GB';
  }

  /* ================= 6) Secrets vault (WebCrypto) =================
   * PBKDF2-SHA256 (150k) -> AES-GCM-256. Only ciphertext + salt/iv are
   * stored. The passphrase and plaintext never touch storage. */
  var VAULT_KEY = 'nxProVault.v1', VAULT_ITER = 150000;
  function b64encode(bytes) {
    var bin = ''; bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  function b64decode(str) {
    var bin = atob(String(str || '')), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function subtle() {
    var c = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto : null;
    if (!c) throw new Error('WebCrypto غير متاح في هذا السياق (يحتاج HTTPS أو localhost)');
    return c;
  }
  function deriveVaultKey(passphrase, salt) {
    var c = subtle(), enc = new TextEncoder();
    return c.subtle.importKey('raw', enc.encode(String(passphrase || '')), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return c.subtle.deriveKey(
          { name: 'PBKDF2', salt: salt, iterations: VAULT_ITER, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }
  function vaultEncrypt(passphrase, secretsObj) {
    var c = subtle();
    var salt = c.getRandomValues(new Uint8Array(16));
    var iv = c.getRandomValues(new Uint8Array(12));
    return deriveVaultKey(passphrase, salt).then(function (key) {
      return c.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key,
        new TextEncoder().encode(JSON.stringify(secretsObj || {})));
    }).then(function (cipher) {
      return { app: 'nexora-pro-vault', version: 1, kdf: 'PBKDF2-SHA256', iterations: VAULT_ITER,
        cipher: 'AES-GCM-256', salt: b64encode(salt), iv: b64encode(iv),
        data: b64encode(new Uint8Array(cipher)), updatedAt: nowIso() };
    });
  }
  function vaultDecrypt(passphrase, blob) {
    if (!isObj(blob) || blob.app !== 'nexora-pro-vault' || !blob.data) {
      return Promise.reject(new Error('ملف خزنة غير صالح'));
    }
    var c = subtle();
    return deriveVaultKey(passphrase, b64decode(blob.salt)).then(function (key) {
      return c.subtle.decrypt({ name: 'AES-GCM', iv: b64decode(blob.iv) }, key, b64decode(blob.data));
    }).then(function (plain) {
      return JSON.parse(new TextDecoder().decode(plain));
    }).catch(function () {
      throw new Error('كلمة السر غلط أو الخزنة تالفة — مفيش استرجاع من غير كلمة السر');
    });
  }
  function vaultNames(secretsObj) {
    return Object.keys(isObj(secretsObj) ? secretsObj : {}).sort();
  }

  /* ================= 7) GitHub Actions YAML ================= */
  function yamlQuote(s) { return "'" + String(s == null ? '' : s).replace(/'/g, "''") + "'"; }
  function generateActionsYaml(opts) {
    opts = opts || {};
    var lang = ['python', 'node', 'static'].indexOf(opts.lang) >= 0 ? opts.lang : 'python';
    var name = String(opts.name || 'CI').trim() || 'CI';
    var branches = (Array.isArray(opts.branches) ? opts.branches : String(opts.branches || 'main').split(','))
      .map(function (b) { return String(b).trim(); }).filter(Boolean);
    if (!branches.length) branches = ['main'];
    var lines = [
      '# مولّد محلياً في Nexora Lab — راجعه قبل الرفع، ولا تحط أسراراً هنا؛ استخدم GitHub Secrets.',
      'name: ' + yamlQuote(name),
      'on:',
      '  push:',
      '    branches: [' + branches.map(yamlQuote).join(', ') + ']',
      '  pull_request:',
      '    branches: [' + branches.map(yamlQuote).join(', ') + ']',
      'permissions:',
      '  contents: read',
      'jobs:',
      '  build:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@v4'
    ];
    if (lang === 'python') {
      var py = String(opts.pythonVersion || '3.12').trim() || '3.12';
      lines.push(
        '      - uses: actions/setup-python@v5',
        '        with:',
        '          python-version: ' + yamlQuote(py),
        '      - name: Install dependencies',
        '        run: |',
        '          python -m pip install --upgrade pip',
        '          if [ -f requirements.txt ]; then pip install -r requirements.txt; fi',
        '      - name: Run tests',
        '        run: python -m pytest -q || python -m unittest discover -v');
    } else if (lang === 'node') {
      var node = String(opts.nodeVersion || '20').trim() || '20';
      lines.push(
        '      - uses: actions/setup-node@v4',
        '        with:',
        '          node-version: ' + yamlQuote(node),
        '      - name: Install dependencies',
        '        run: npm ci || npm install',
        '      - name: Run tests',
        '        run: npm test --if-present');
    } else {
      lines.push(
        '      - name: Check static files',
        '        run: |',
        '          test -f index.html && echo "index.html موجود"',
        '          ls -la');
    }
    return lines.join('\n') + '\n';
  }
  function validateActionsYaml(yaml) {
    var text = String(yaml || ''), problems = [];
    if (!/^name:\s*\S/m.test(text)) problems.push('مفيش name');
    if (!/^on:/m.test(text)) problems.push('مفيش on (المشغّلات)');
    if (!/^jobs:/m.test(text)) problems.push('مفيش jobs');
    if (!/runs-on:/.test(text)) problems.push('مفيش runs-on');
    if (!/steps:/.test(text)) problems.push('مفيش steps');
    if (/\t/.test(text)) problems.push('فيه Tab — YAML بيكره التابات، استخدم مسافات');
    if (/(api[_-]?key|secret|password|token)\s*:\s*['"][^'"]{6,}['"]/i.test(text) &&
        !/secrets\./.test(text)) problems.push('شكل سر مكتوب صراحة — انقله لـ GitHub Secrets');
    return { ok: problems.length === 0, problems: problems };
  }

  /* ================= 8) Dead zip links (pure part) ================= */
  function isSameOriginZip(href, origin) {
    try {
      var u = new URL(href, origin || 'http://localhost/');
      return /\.zip$/i.test(u.pathname) && (!origin || u.origin === new URL(origin).origin);
    } catch (e) { return false; }
  }

  var api = {
    esc: esc, normalizeBp: normalizeBp, mergeBreakpoints: mergeBreakpoints,
    toggleBreakpointIn: toggleBreakpointIn, linesForFile: linesForFile,
    breakpointSyncPlan: breakpointSyncPlan,
    discoverPythonTests: discoverPythonTests, pythonTestRunnerSource: pythonTestRunnerSource,
    summarizeTestResults: summarizeTestResults,
    createTerminalState: createTerminalState, migrateTerminalState: migrateTerminalState,
    addSession: addSession, closeSession: closeSession, splitArgs: splitArgs,
    expandEnv: expandEnv, runTerminal: runTerminal, TERM_HELP: TERM_HELP,
    emptyApiState: emptyApiState, normalizeApiState: normalizeApiState,
    substituteEnv: substituteEnv, parseHeaderLines: parseHeaderLines,
    buildApiRequest: buildApiRequest, redactHeaders: redactHeaders,
    pushApiHistory: pushApiHistory, saveToCollection: saveToCollection,
    exportApiState: exportApiState, importApiState: importApiState,
    fpsFromFrames: fpsFromFrames, summarizeLongTasks: summarizeLongTasks, formatBytes: formatBytes,
    vaultEncrypt: vaultEncrypt, vaultDecrypt: vaultDecrypt, vaultNames: vaultNames,
    generateActionsYaml: generateActionsYaml, validateActionsYaml: validateActionsYaml,
    isSameOriginZip: isSameOriginZip,
    keys: { BP_KEY: BP_KEY, LEGACY_BP_KEY: LEGACY_BP_KEY, TERM_KEY: TERM_KEY, API_KEY: API_KEY, VAULT_KEY: VAULT_KEY }
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (typeof window === 'undefined') return;
  window.NXProPhase1 = api;

  /* ================= browser wiring ================= */
  var BTN = 'min-height:44px;padding:10px 14px;margin:6px 6px 0 0;border-radius:12px;border:1px solid #4c3fa3;background:#241a63;color:#fff;font:inherit;font-weight:700;cursor:pointer';
  var BTN2 = 'min-height:44px;padding:10px 14px;margin:6px 6px 0 0;border-radius:12px;border:1px solid #2a3468;background:#12173a;color:#dbe2ff;font:inherit;font-weight:700;cursor:pointer';
  var INP = 'display:block;width:100%;min-height:44px;margin:6px 0;padding:10px 12px;border-radius:12px;border:1px solid #2a3468;background:#070b26;color:#f4f6ff;font:inherit;font-size:14px;box-sizing:border-box';
  var PRE = 'white-space:pre-wrap;word-break:break-word;direction:ltr;text-align:left;background:#05071c;border:1px solid #202860;border-radius:13px;padding:12px;max-height:46vh;overflow:auto;font-size:12.5px;line-height:1.7';
  var NOTE = 'color:#aeb9dc;font-size:13px;line-height:1.8';

  function storeGet(key, fallback) {
    try { var v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  }
  function storeSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }
  function toast(msg) { if (typeof window.toast === 'function') window.toast(msg); }
  function panel(ctx, title, html, wire) {
    var body = ctx.openPanel(title, html);
    if (wire) wire(body);
    return body;
  }
  function el(id) { return document.getElementById(id); }
  function val(id) { var e = el(id); return e ? e.value : ''; }
  function setText(id, text) { var e = el(id); if (e) e.textContent = text; }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }
  function ctxFiles(ctx) { try { return ctx.files() || []; } catch (e) { return []; } }
  function ctxFile(ctx) { try { return ctx.file() || { name: 'main.py', content: '' }; } catch (e) { return { name: 'main.py', content: '' }; } }

  /* ---- unified breakpoints: live mirroring ---- */
  function loadBps() {
    var mine = storeGet(BP_KEY, []);
    var legacy = storeGet(LEGACY_BP_KEY, []);
    var merged = mergeBreakpoints(Array.isArray(mine) ? mine : [], Array.isArray(legacy) ? legacy : []);
    return merged;
  }
  function saveBps(list) {
    var ok1 = storeSet(BP_KEY, list), ok2 = storeSet(LEGACY_BP_KEY, list);
    return ok1 && ok2;
  }
  var bpSyncBusy = false;
  function syncBreakpoints() {
    if (bpSyncBusy) return;
    bpSyncBusy = true;
    try {
      var list = loadBps(), changed = false;
      var cur = null;
      try { cur = (typeof window.file === 'function') ? window.file() : null; } catch (e) { cur = null; }
      var curName = cur ? ((cur.dir ? cur.dir + '/' : '') + cur.name) : null;
      /* Monaco -> store (user clicked glyph margin) */
      if (curName && window.NexoraPro && typeof window.NexoraPro.breakpoints === 'function') {
        var monacoLines = window.NexoraPro.breakpoints() || [];
        var storeLines = linesForFile(list, curName);
        var key = 'nxProBpSeen:' + curName;
        var seen = storeGet(key, null);
        if (seen === null) {
          /* first sight: union, then push union back to Monaco */
          monacoLines.forEach(function (ln) {
            if (storeLines.indexOf(ln) < 0) { list = toggleBreakpointIn(list, curName, ln).list; changed = true; }
          });
          storeSet(key, linesForFile(list, curName));
        } else {
          var plan = breakpointSyncPlan(monacoLines, seen);
          plan.forEach(function (ln) { list = toggleBreakpointIn(list, curName, ln).list; changed = true; });
          if (plan.length) storeSet(key, monacoLines.slice());
        }
        /* store -> Monaco */
        var want = linesForFile(list, curName);
        var have = window.NexoraPro.breakpoints() || [];
        breakpointSyncPlan(want, have).forEach(function (ln) {
          if (typeof window.NexoraPro.toggleBreakpoint === 'function') window.NexoraPro.toggleBreakpoint(ln);
        });
        storeSet(key, linesForFile(list, curName));
      }
      /* tabDebug recorded-trace view -> store + paint */
      var dbgCode = el('nxDbgCode'), dbgFile = el('nxDbgFile');
      if (dbgCode && dbgFile && window.dbg) {
        var proj = null;
        try { proj = (typeof window.proj === 'function') ? window.proj() : null; } catch (e) { proj = null; }
        var f = proj && proj.files ? proj.files[+dbgFile.value] : null;
        if (f) {
          var fname = (f.dir ? f.dir + '/' : '') + f.name;
          var dbgLines = Object.keys(window.dbg.bps || {}).map(Number).filter(function (n) { return window.dbg.bps[n]; });
          var dbgKey = 'nxProBpDbgSeen:' + fname;
          var dbgSeen = storeGet(dbgKey, null);
          if (dbgSeen !== null) {
            breakpointSyncPlan(dbgLines, dbgSeen).forEach(function (ln) {
              list = toggleBreakpointIn(list, fname, ln).list; changed = true;
            });
          }
          var wantDbg = linesForFile(list, fname);
          window.dbg.bps = {};
          wantDbg.forEach(function (ln) { window.dbg.bps[ln] = true; });
          storeSet(dbgKey, wantDbg);
          Array.prototype.forEach.call(dbgCode.querySelectorAll('.nxide-line'), function (row) {
            var bp = row.querySelector('.bp');
            if (bp) bp.textContent = window.dbg.bps[+row.getAttribute('data-line')] ? '●' : '';
          });
        }
      }
      if (changed) saveBps(list);
    } catch (e) { /* mirroring must never break the editor */ }
    bpSyncBusy = false;
  }

  /* ---- dead zip links: verify same-origin, label honestly ---- */
  function auditZipLinks() {
    Array.prototype.forEach.call(document.querySelectorAll('a[href$=".zip"]'), function (a) {
      if (a.getAttribute('data-nx-zip-checked')) return;
      var href = a.getAttribute('href') || '';
      if (!isSameOriginZip(href, window.location.href)) return;
      a.setAttribute('data-nx-zip-checked', 'pending');
      fetch(href, { method: 'HEAD' }).then(function (res) {
        var type = (res.headers.get('content-type') || '').toLowerCase();
        var dead = !res.ok || type.indexOf('text/html') > -1;
        a.setAttribute('data-nx-zip-checked', dead ? 'dead' : 'alive');
        if (dead) {
          a.setAttribute('aria-disabled', 'true');
          a.style.opacity = '.55';
          if (a.textContent.indexOf('غير متاح') < 0) a.textContent += ' — غير متاح في هذه النسخة';
          a.title = 'الملف ده مش موجود في النسخة المنشورة حالياً (' + res.status + ')';
          a.addEventListener('click', function (ev) {
            ev.preventDefault();
            toast('الحزمة دي مش موجودة في النسخة الحالية يا بشمهندس — محتاجة نشر من Instinct');
          });
        }
      }).catch(function () {
        a.setAttribute('data-nx-zip-checked', 'unknown');
        a.title = 'تعذر التحقق من وجود الملف (شبكة؟)';
      });
    });
  }

  /* ---- items ---- */
  var items = [
    {
      id: 'pro-breakpoints', title: 'نقاط توقف موحدة (Monaco + Debugger)',
      run: function (ctx) {
        var list = loadBps(); saveBps(list);
        var cur = ctxFile(ctx);
        panel(ctx, 'نقاط التوقف الموحدة',
          '<p style="' + NOTE + '">مصدر واحد للحقيقة: اللي تحطه هنا يظهر في Monaco (الهامش) وفي Debugger التتبع المسجل، والعكس. ' +
          'الملف الحالي: <b dir="ltr">' + esc(cur.name) + '</b>. الأنواع: عادية، شرطية، Logpoint (تُحفظ وتُعرض؛ تنفيذ الشرط/الرسالة في محرك التتبع الحالي بحدوده المعلنة).</p>' +
          '<div id="nxpro-bp-list"></div>' +
          '<label>سطر<input id="nxpro-bp-line" type="number" min="1" value="1" style="' + INP + '"></label>' +
          '<label>النوع<select id="nxpro-bp-type" style="' + INP + '">' +
          '<option value="normal">عادية</option><option value="conditional">شرطية</option><option value="logpoint">Logpoint</option></select></label>' +
          '<label>شرط / رسالة<input id="nxpro-bp-extra" style="' + INP + '" placeholder="x > 3  أو  قيمة x هي {x}"></label>' +
          '<button id="nxpro-bp-add" style="' + BTN + '">إضافة / تبديل</button>' +
          '<button id="nxpro-bp-sync" style="' + BTN2 + '">مزامنة دلوقتي</button>' +
          '<pre id="nxpro-bp-out" style="' + PRE + '"></pre>',
          function () {
            function render() {
              var l = loadBps();
              el('nxpro-bp-list').innerHTML = l.length ? l.map(function (b, i) {
                return '<div style="display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap">' +
                  '<span dir="ltr">' + esc(b.file) + ':' + b.line + '</span><span>' + esc(b.type) +
                  (b.condition ? ' (' + esc(b.condition) + ')' : '') + (b.message ? ' (' + esc(b.message) + ')' : '') + '</span>' +
                  '<button data-bp-del="' + i + '" style="' + BTN2 + '">حذف</button>' +
                  '<button data-bp-open="' + i + '" style="' + BTN2 + '">افتح السطر</button></div>';
              }).join('') : '<p style="' + NOTE + '">لا نقاط توقف بعد.</p>';
              Array.prototype.forEach.call(el('nxpro-bp-list').querySelectorAll('[data-bp-del]'), function (btn) {
                btn.onclick = function () {
                  var l2 = loadBps(); l2.splice(+btn.getAttribute('data-bp-del'), 1);
                  saveBps(l2); syncBreakpoints(); render();
                };
              });
              Array.prototype.forEach.call(el('nxpro-bp-list').querySelectorAll('[data-bp-open]'), function (btn) {
                btn.onclick = function () {
                  var b = loadBps()[+btn.getAttribute('data-bp-open')];
                  if (b && ctx.openFile) ctx.openFile(b.file, b.line);
                };
              });
              setText('nxpro-bp-out', 'الإجمالي: ' + l.length + ' — في الملف الحالي: ' +
                linesForFile(l, cur.name).join(', ') + '\nMonaco دلوقتي: ' +
                ((window.NexoraPro && window.NexoraPro.breakpoints) ? window.NexoraPro.breakpoints().join(', ') : 'غير متاح'));
            }
            el('nxpro-bp-add').onclick = function () {
              var line = Math.max(1, parseInt(val('nxpro-bp-line'), 10) || 1);
              var type = val('nxpro-bp-type'), extra = val('nxpro-bp-extra').trim();
              var res = toggleBreakpointIn(loadBps(), cur.name, line, type);
              var l = res.list;
              if (res.added && extra) {
                l = l.map(function (b) {
                  if (b.file === cur.name && b.line === line && b.type === type) {
                    if (type === 'conditional') b.condition = extra;
                    if (type === 'logpoint') b.message = extra;
                  }
                  return b;
                });
              }
              var ok = saveBps(l);
              syncBreakpoints(); render();
              toast(ok ? (res.added ? 'اتضافت نقطة توقف سطر ' + line : 'اتشالت نقطة التوقف') : 'فشل الحفظ المحلي');
            };
            el('nxpro-bp-sync').onclick = function () { syncBreakpoints(); render(); };
            render();
          });
      }
    },
    {
      id: 'pro-pytests', title: 'اختبارات Python (Pyodide حقيقي)',
      run: function (ctx) {
        var files = ctxFiles(ctx);
        var found = discoverPythonTests(files);
        panel(ctx, 'اختبارات Python',
          '<p style="' + NOTE + '">اكتُشف ' + found.length + ' اختباراً (def test_ وكلاسات TestCase). التشغيل فعلي داخل Pyodide: ' +
          'ملفات المشروع تُكتب في نظام ملفات المحرك وتُستورد. أول مرة ممكن تحميل المحرك ياخد وقت؛ المهلة 120 ثانية وبعدها النتيجة تُوسم متأخرة بصراحة (المحرك نفسه ما بيتلغيش من المتصفح).</p>' +
          (found.length ? found.map(function (t) {
            return '<div dir="ltr" style="text-align:left">🐍 ' + esc(t.file) + ':' + t.line + ' — ' + esc(t.name) + '</div>';
          }).join('') : '<p style="' + NOTE + '">اكتب def test_... في ملف .py وارجع.</p>') +
          '<label>اختبار واحد فقط (اختياري)<input id="nxpro-py-only" style="' + INP + '" placeholder="test_add"></label>' +
          '<button id="nxpro-py-run" style="' + BTN + '">تشغيل اختبارات Python</button>' +
          '<pre id="nxpro-py-out" style="' + PRE + '"></pre>',
          function () {
            el('nxpro-py-run').onclick = function () {
              var btn = el('nxpro-py-run'); btn.disabled = true;
              setText('nxpro-py-out', 'بنجهز Pyodide وبنشغّل الاختبارات فعلياً…');
              var payload = JSON.stringify({
                files: ctxFiles(ctx).map(function (f) { return { name: f.name, content: f.content }; }),
                only: val('nxpro-py-only').trim() || null
              });
              var timedOut = false;
              var timer = setTimeout(function () {
                timedOut = true;
                setText('nxpro-py-out', 'عدّت 120 ثانية ولسه شغال — غالباً حلقة لا نهائية في اختبار. المحرك ما بيتلغيش؛ اقفل وافتح الصفحة لو علّق.');
                btn.disabled = false;
              }, 120000);
              var load = (typeof window.loadPyodideRuntime === 'function')
                ? window.loadPyodideRuntime()
                : Promise.reject(new Error('محرك Pyodide مش متاح في الصفحة دي'));
              load.then(function (py) {
                py.runPython(pythonTestRunnerSource());
                var runner = py.globals.get('_nx_run_tests');
                var outJson = runner(payload);
                if (runner && runner.destroy) runner.destroy();
                return JSON.parse(outJson);
              }).then(function (raw) {
                clearTimeout(timer); if (timedOut) return;
                var r = summarizeTestResults(raw);
                var lines = r.results.map(function (x) {
                  return (x.status === 'pass' ? '✓ ' : x.status === 'fail' ? '✖ ' : '○ ') +
                    x.file + ' — ' + x.name + (x.error ? '\n' + x.error : '') +
                    (x.output ? '\n[مخرجات] ' + x.output : '');
                });
                setText('nxpro-py-out', (lines.join('\n') || 'لا اختبارات اتنفذت.') +
                  '\n\nالنتيجة: ' + r.passed + ' ناجح، ' + r.failed + ' فاشل، ' + r.skipped + ' متخطى، من ' + r.total);
                toast('Python tests: ' + r.passed + '/' + r.total + ' ناجح');
              }).catch(function (e) {
                clearTimeout(timer); if (timedOut) return;
                setText('nxpro-py-out', 'فشل التشغيل: ' + (e && e.message || e));
              }).then(function () { btn.disabled = false; });
            };
          });
      }
    },
    {
      id: 'pro-terminal', title: 'Terminal متعدد الجلسات + بيئة',
      run: function (ctx) {
        function load() {
          return migrateTerminalState(storeGet(TERM_KEY, null), storeGet('nxdt.terminals', null));
        }
        panel(ctx, 'Terminal — جلسات وبيئة',
          '<p style="' + NOTE + '">جلسات مستقلة فعلاً: لكل جلسة مجلد ومتغيرات بيئة وتاريخ ومخرجات محفوظة. أوامر محلية معرفة — ليست Shell نظام.</p>' +
          '<div id="nxpro-term-tabs" style="display:flex;flex-wrap:wrap;gap:4px"></div>' +
          '<pre id="nxpro-term-out" style="' + PRE + '"></pre>' +
          '<input id="nxpro-term-in" style="' + INP + '" dir="ltr" placeholder="help / export NAME=value / echo $NAME" aria-label="أمر Terminal">' +
          '<button id="nxpro-term-run" style="' + BTN + '">تنفيذ</button>' +
          '<button id="nxpro-term-add" style="' + BTN2 + '">+ جلسة</button>',
          function () {
            function render() {
              var st = load();
              el('nxpro-term-tabs').innerHTML = st.sessions.map(function (s) {
                return '<span><button data-term-tab="' + esc(s.id) + '" style="' + (s.id === st.activeId ? BTN : BTN2) + '">' +
                  esc(s.title) + '</button><button data-term-close="' + esc(s.id) + '" aria-label="إغلاق ' + esc(s.title) + '" style="' + BTN2 + '">✕</button></span>';
              }).join('');
              var active = st.sessions.filter(function (s) { return s.id === st.activeId; })[0] || st.sessions[0];
              setText('nxpro-term-out', active.output || TERM_HELP);
              Array.prototype.forEach.call(el('nxpro-term-tabs').querySelectorAll('[data-term-tab]'), function (b) {
                b.onclick = function () { var s2 = load(); s2.activeId = b.getAttribute('data-term-tab'); storeSet(TERM_KEY, s2); render(); };
              });
              Array.prototype.forEach.call(el('nxpro-term-tabs').querySelectorAll('[data-term-close]'), function (b) {
                b.onclick = function () { storeSet(TERM_KEY, closeSession(load(), b.getAttribute('data-term-close'))); render(); };
              });
            }
            function exec() {
              var res = runTerminal(load(), val('nxpro-term-in'), ctxFiles(ctx));
              var ok = storeSet(TERM_KEY, res.state);
              el('nxpro-term-in').value = '';
              render();
              if (!ok) toast('فشل حفظ حالة Terminal محلياً');
            }
            el('nxpro-term-run').onclick = exec;
            el('nxpro-term-in').onkeydown = function (ev) { if (ev.key === 'Enter') exec(); };
            el('nxpro-term-add').onclick = function () { storeSet(TERM_KEY, addSession(load())); render(); };
            render();
          });
      }
    },
    {
      id: 'pro-api', title: 'API: Collections + History + بيئات',
      run: function (ctx) {
        function load() {
          var st = normalizeApiState(storeGet(API_KEY, null));
          if (!st.collections.length) {
            var legacy = storeGet('nxdt.restCollections', []);
            if (Array.isArray(legacy) && legacy.length) {
              st.collections = legacy.map(function (c) {
                return { id: uid('col'), name: c.name || 'طلب محفوظ', request: c.request || {}, savedAt: nowIso() };
              });
            }
          }
          return st;
        }
        function save(st) { return storeSet(API_KEY, st); }
        panel(ctx, 'API Playground — Collections وHistory',
          '<p style="' + NOTE + '">طلب fetch حقيقي من المتصفح (CORS قد يمنع خوادم — هيظهر بصراحة). ' +
          'التاريخ محفوظ محلياً بحد 50 والتوكنات محجوبة فيه دائماً. التوكن ما يتحفظش في Collection إلا بعلامة صريحة.</p>' +
          '<label>الطريقة<select id="nxpro-api-method" style="' + INP + '">' +
          ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].map(function (m) { return '<option>' + m + '</option>'; }).join('') + '</select></label>' +
          '<label>URL (يدعم {{base}})<input id="nxpro-api-url" dir="ltr" style="' + INP + '" placeholder="https://api.example.com/items"></label>' +
          '<label>Headers (سطر لكل: Key: Value)<textarea id="nxpro-api-headers" dir="ltr" rows="2" style="' + INP + '" placeholder="Accept: application/json"></textarea></label>' +
          '<label>Body<textarea id="nxpro-api-body" dir="ltr" rows="3" style="' + INP + '"></textarea></label>' +
          '<label>Bearer token (محلي)<input id="nxpro-api-token" type="password" autocomplete="off" dir="ltr" style="' + INP + '"></label>' +
          '<label>بيئة نشطة<select id="nxpro-api-envsel" style="' + INP + '"></select></label>' +
          '<label>Environment JSON<textarea id="nxpro-api-env" dir="ltr" rows="2" style="' + INP + '">{"base": "https://api.example.com"}</textarea></label>' +
          '<button id="nxpro-api-send" style="' + BTN + '">إرسال</button>' +
          '<label>اسم الحفظ<input id="nxpro-api-name" style="' + INP + '" placeholder="جلب العناصر"></label>' +
          '<label style="display:flex;gap:8px;align-items:center;min-height:44px"><input type="checkbox" id="nxpro-api-keep" style="width:20px;height:20px"> احفظ التوكن أيضاً (طلب صريح مني)</label>' +
          '<button id="nxpro-api-save" style="' + BTN2 + '">حفظ في Collection</button>' +
          '<button id="nxpro-api-saveenv" style="' + BTN2 + '">حفظ البيئة بالاسم ده</button>' +
          '<button id="nxpro-api-export" style="' + BTN2 + '">تصدير JSON (بلا توكنات)</button>' +
          '<label>استيراد JSON<textarea id="nxpro-api-import" dir="ltr" rows="2" style="' + INP + '"></textarea></label>' +
          '<button id="nxpro-api-importbtn" style="' + BTN2 + '">استيراد</button>' +
          '<div id="nxpro-api-lists"></div>' +
          '<pre id="nxpro-api-out" style="' + PRE + '"></pre>',
          function () {
            function envObj() {
              try { var p = JSON.parse(val('nxpro-api-env') || '{}'); return isObj(p) ? p : {}; }
              catch (e) { return {}; }
            }
            function current() {
              return { method: val('nxpro-api-method'), url: val('nxpro-api-url'),
                headers: val('nxpro-api-headers'), body: val('nxpro-api-body'),
                token: val('nxpro-api-token') || undefined };
            }
            function render() {
              var st = load();
              var sel = el('nxpro-api-envsel');
              sel.innerHTML = '<option value="">(من JSON تحت)</option>' + Object.keys(st.environments).map(function (k) {
                return '<option value="' + esc(k) + '">' + esc(k) + '</option>';
              }).join('');
              el('nxpro-api-lists').innerHTML =
                '<h4>Collections (' + st.collections.length + ')</h4>' +
                (st.collections.map(function (c, i) {
                  return '<div style="margin:6px 0" dir="ltr">' + esc(c.name) + ' — ' + esc(c.request.method || 'GET') + ' ' + esc(c.request.url || '') +
                    ' <button data-api-load="' + i + '" style="' + BTN2 + '">تحميل</button>' +
                    '<button data-api-del="' + i + '" style="' + BTN2 + '">حذف</button></div>';
                }).join('') || '<p style="' + NOTE + '">فارغة.</p>') +
                '<h4>History (' + st.history.length + ')</h4>' +
                (st.history.map(function (h, i) {
                  return '<div style="margin:6px 0" dir="ltr">' + esc(h.at || '') + ' — ' +
                    esc((h.request || {}).method || '') + ' ' + esc((h.request || {}).url || '') +
                    ' → ' + esc(h.status == null ? (h.error || 'خطأ') : h.status) + ' (' + esc(h.ms == null ? '?' : h.ms) + 'ms)' +
                    ' <button data-api-hload="' + i + '" style="' + BTN2 + '">تحميل</button></div>';
                }).join('') || '<p style="' + NOTE + '">لا طلبات بعد.</p>') +
                (st.history.length ? '<button id="nxpro-api-clearhist" style="' + BTN2 + '">مسح التاريخ</button>' : '');
              function fill(req) {
                el('nxpro-api-method').value = req.method || 'GET';
                el('nxpro-api-url').value = req.url || '';
                el('nxpro-api-headers').value = typeof req.headers === 'string' ? req.headers
                  : Object.keys(req.headers || {}).map(function (k) { return k + ': ' + req.headers[k]; }).join('\n');
                el('nxpro-api-body').value = req.body || '';
                el('nxpro-api-token').value = req.token || '';
              }
              Array.prototype.forEach.call(el('nxpro-api-lists').querySelectorAll('[data-api-load]'), function (b) {
                b.onclick = function () { var c = load().collections[+b.getAttribute('data-api-load')]; if (c) fill(c.request); };
              });
              Array.prototype.forEach.call(el('nxpro-api-lists').querySelectorAll('[data-api-del]'), function (b) {
                b.onclick = function () { var s2 = load(); s2.collections.splice(+b.getAttribute('data-api-del'), 1); save(s2); render(); };
              });
              Array.prototype.forEach.call(el('nxpro-api-lists').querySelectorAll('[data-api-hload]'), function (b) {
                b.onclick = function () { var h = load().history[+b.getAttribute('data-api-hload')]; if (h) fill(h.request || {}); };
              });
              var clr = el('nxpro-api-clearhist');
              if (clr) clr.onclick = function () { var s3 = load(); s3.history = []; save(s3); render(); };
            }
            el('nxpro-api-envsel').onchange = function () {
              var name = val('nxpro-api-envsel');
              if (name) el('nxpro-api-env').value = JSON.stringify(load().environments[name] || {}, null, 2);
            };
            el('nxpro-api-send').onclick = function () {
              var req = buildApiRequest(current(), envObj());
              if (!/^https?:\/\//i.test(req.url)) { setText('nxpro-api-out', 'URL لازم يبدأ بـ http:// أو https://'); return; }
              setText('nxpro-api-out', 'جارٍ الإرسال…');
              var started = performance.now();
              var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
              var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 30000) : null;
              fetch(req.url, { method: req.method, headers: req.headers, body: req.body,
                signal: ctrl ? ctrl.signal : undefined })
                .then(function (res) {
                  return res.text().then(function (text) {
                    var ms = Math.round(performance.now() - started);
                    var pretty = text;
                    try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch (e) { /* خام */ }
                    setText('nxpro-api-out', res.status + ' ' + res.statusText + ' — ' + ms + 'ms\n\n' + pretty.slice(0, 20000));
                    save(pushApiHistory(load(), { request: req, status: res.status, ms: ms }));
                    render();
                  });
                })
                .catch(function (e) {
                  var ms = Math.round(performance.now() - started);
                  var msg = (e && e.name === 'AbortError') ? 'انتهت مهلة 30 ثانية' :
                    ('فشل الطلب: ' + (e && e.message || e) + ' — غالباً CORS أو شبكة');
                  setText('nxpro-api-out', msg);
                  save(pushApiHistory(load(), { request: req, status: null, error: msg, ms: ms }));
                  render();
                })
                .then(function () { if (timer) clearTimeout(timer); });
            };
            el('nxpro-api-save').onclick = function () {
              var keep = el('nxpro-api-keep').checked;
              var ok = save(saveToCollection(load(), val('nxpro-api-name').trim(), current(), keep));
              toast(ok ? (keep ? 'اتحفظ مع التوكن بطلبك الصريح' : 'اتحفظ من غير التوكن') : 'فشل الحفظ المحلي');
              render();
            };
            el('nxpro-api-saveenv').onclick = function () {
              var st = load(), name = val('nxpro-api-name').trim() || 'default';
              st.environments[name] = envObj(); save(st); render();
              toast('اتحفظت بيئة: ' + name);
            };
            el('nxpro-api-export').onclick = function () { download('nexora-api-collections.json', exportApiState(load()), 'application/json'); };
            el('nxpro-api-importbtn').onclick = function () {
              try { save(importApiState(val('nxpro-api-import'))); render(); toast('تم الاستيراد (التوكنات اتشالت)'); }
              catch (e) { setText('nxpro-api-out', 'استيراد فاشل: ' + e.message); }
            };
            render();
          });
      }
    },
    {
      id: 'pro-perf', title: 'مراقب أداء حي (FPS / Long Tasks / ذاكرة)',
      run: function (ctx) {
        panel(ctx, 'مراقب الأداء الحي',
          '<p style="' + NOTE + '">قياس حقيقي من المتصفح: FPS من requestAnimationFrame، مهام طويلة من PerformanceObserver حيث تتوفر، ' +
          'وذاكرة JS حيث يوفرها المتصفح (Chrome غالباً). اللي مش متاح هيتقال غير متاح — مفيش أرقام متخيلة.</p>' +
          '<canvas id="nxpro-perf-canvas" width="640" height="120" style="width:100%;background:#05071c;border:1px solid #202860;border-radius:13px"></canvas>' +
          '<pre id="nxpro-perf-out" style="' + PRE + '">بنبدأ القياس…</pre>' +
          '<button id="nxpro-perf-stop" style="' + BTN2 + '">إيقاف القياس</button>',
          function () {
            var frames = [], longTasks = [], running = true, observer = null, lastPaint = 0;
            try {
              if (typeof PerformanceObserver !== 'undefined') {
                observer = new PerformanceObserver(function (list) {
                  list.getEntries().forEach(function (e) { longTasks.push({ duration: e.duration, at: e.startTime }); });
                  if (longTasks.length > 200) longTasks = longTasks.slice(-200);
                });
                observer.observe({ entryTypes: ['longtask'] });
              }
            } catch (e) { observer = null; }
            function paint(now) {
              var recent = frames.filter(function (t) { return now - t <= 2000; });
              var fps = fpsFromFrames(recent);
              var lt = summarizeLongTasks(longTasks);
              var mem = (performance && performance.memory) ? performance.memory : null;
              var lines = [
                'FPS (آخر ثانيتين): ' + fps.fps + ' — متوسط إطار ' + fps.avgFrameMs + 'ms، أسوأ ' + fps.worstFrameMs + 'ms، إطارات تقيلة (>50ms): ' + fps.jankFrames,
                'Long Tasks (>50ms): ' + (observer ? (lt.count + ' — إجمالي ' + lt.totalMs + 'ms، أسوأ ' + lt.worstMs + 'ms') : 'غير متاحة في المتصفح ده'),
                'ذاكرة JS: ' + (mem ? ('مستخدم ' + formatBytes(mem.usedJSHeapSize) + ' من ' + formatBytes(mem.totalJSHeapSize) + ' (حد ' + formatBytes(mem.jsHeapSizeLimit) + ')') : 'غير متاحة في المتصفح ده'),
                'عناصر DOM: ' + document.getElementsByTagName('*').length,
                'الشبكة: ' + (navigator.onLine ? 'متصل' : 'غير متصل') +
                  (navigator.connection && navigator.connection.effectiveType ? ' (' + navigator.connection.effectiveType + ')' : '')
              ];
              setText('nxpro-perf-out', lines.join('\n'));
              var cv = el('nxpro-perf-canvas');
              if (cv && cv.getContext) {
                var g = cv.getContext('2d');
                g.clearRect(0, 0, cv.width, cv.height);
                var deltas = [];
                for (var i = 1; i < recent.length; i++) deltas.push(recent[i] - recent[i - 1]);
                deltas = deltas.slice(-80);
                deltas.forEach(function (d, i) {
                  var h = Math.min(cv.height, d * 2);
                  g.fillStyle = d > 50 ? '#fb7185' : d > 20 ? '#e8bd3a' : '#38bdf8';
                  g.fillRect(i * 8, cv.height - h, 6, h);
                });
              }
            }
            function loop(now) {
              if (!running) return;
              frames.push(now);
              if (frames.length > 600) frames = frames.slice(-600);
              if (now - lastPaint > 500) { lastPaint = now; paint(now); }
              requestAnimationFrame(loop);
            }
            requestAnimationFrame(loop);
            el('nxpro-perf-stop').onclick = function () {
              running = false;
              if (observer) observer.disconnect();
              setText('nxpro-perf-out', el('nxpro-perf-out').textContent + '\n\nاتوقف القياس.');
            };
          });
      }
    },
    {
      id: 'pro-vault', title: 'خزنة أسرار مشفرة (WebCrypto)',
      run: function (ctx) {
        var unlocked = null, lockTimer = null;
        function blob() { return storeGet(VAULT_KEY, null); }
        panel(ctx, 'خزنة الأسرار المشفرة',
          '<p style="' + NOTE + '">تشفير حقيقي على جهازك: PBKDF2-SHA256 (150 ألف دورة) + AES-GCM-256. ' +
          'اللي بيتحفظ نص مشفر بس؛ كلمة السر ما بتتحفظش، ولو نسيتها مفيش استرجاع. القفل التلقائي بعد 5 دقائق من فتحها.</p>' +
          '<div id="nxpro-vault-state"></div>' +
          '<label>كلمة سر الخزنة<input id="nxpro-vault-pass" type="password" autocomplete="off" style="' + INP + '"></label>' +
          '<button id="nxpro-vault-unlock" style="' + BTN + '">فتح / إنشاء خزنة</button>' +
          '<button id="nxpro-vault-lock" style="' + BTN2 + '">قفل دلوقتي</button>' +
          '<div id="nxpro-vault-body" style="display:none">' +
          '<div id="nxpro-vault-list"></div>' +
          '<label>اسم السر<input id="nxpro-vault-name" dir="ltr" style="' + INP + '" placeholder="MY_API_KEY"></label>' +
          '<label>القيمة<input id="nxpro-vault-value" type="password" autocomplete="off" dir="ltr" style="' + INP + '"></label>' +
          '<button id="nxpro-vault-add" style="' + BTN + '">حفظ مشفراً</button>' +
          '<button id="nxpro-vault-export" style="' + BTN2 + '">تصدير الخزنة المشفرة</button>' +
          '</div>' +
          '<label>استيراد خزنة مشفرة (JSON)<textarea id="nxpro-vault-import" dir="ltr" rows="2" style="' + INP + '"></textarea></label>' +
          '<button id="nxpro-vault-importbtn" style="' + BTN2 + '">استيراد (يستبدل الحالية)</button>' +
          '<pre id="nxpro-vault-out" style="' + PRE + '"></pre>',
          function () {
            function renderState() {
              el('nxpro-vault-state').innerHTML = '<p style="' + NOTE + '">' +
                (blob() ? 'فيه خزنة محفوظة (آخر تحديث ' + esc(blob().updatedAt || '') + ').' : 'لسه مفيش خزنة — أول فتح هيعمل واحدة.') +
                (unlocked ? ' الحالة: مفتوحة.' : ' الحالة: مقفولة.') + '</p>';
              el('nxpro-vault-body').style.display = unlocked ? 'block' : 'none';
              if (unlocked) {
                var names = vaultNames(unlocked);
                el('nxpro-vault-list').innerHTML = names.length ? names.map(function (n) {
                  return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0">' +
                    '<b dir="ltr">' + esc(n) + '</b><span>••••••</span>' +
                    '<button data-vault-copy="' + esc(n) + '" style="' + BTN2 + '">نسخ القيمة</button>' +
                    '<button data-vault-del="' + esc(n) + '" style="' + BTN2 + '">حذف</button></div>';
                }).join('') : '<p style="' + NOTE + '">الخزنة فاضية.</p>';
                Array.prototype.forEach.call(el('nxpro-vault-list').querySelectorAll('[data-vault-copy]'), function (b) {
                  b.onclick = function () {
                    var v = unlocked[b.getAttribute('data-vault-copy')];
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                      navigator.clipboard.writeText(v).then(function () { toast('اتنسخت — الصقها بحذر وامسح الحافظة بعدها'); });
                    } else setText('nxpro-vault-out', 'الحافظة غير متاحة هنا.');
                  };
                });
                Array.prototype.forEach.call(el('nxpro-vault-list').querySelectorAll('[data-vault-del]'), function (b) {
                  b.onclick = function () {
                    delete unlocked[b.getAttribute('data-vault-del')];
                    persist().then(renderState);
                  };
                });
              }
            }
            function persist() {
              return vaultEncrypt(val('nxpro-vault-pass'), unlocked || {}).then(function (b) {
                if (!storeSet(VAULT_KEY, b)) throw new Error('فشل الحفظ المحلي');
                return b;
              });
            }
            function armAutoLock() {
              if (lockTimer) clearTimeout(lockTimer);
              lockTimer = setTimeout(function () { lock(); toast('الخزنة اتقفلت تلقائياً'); }, 5 * 60 * 1000);
            }
            function lock() {
              unlocked = null;
              if (lockTimer) clearTimeout(lockTimer);
              el('nxpro-vault-pass').value = ''; el('nxpro-vault-value').value = '';
              renderState();
            }
            el('nxpro-vault-unlock').onclick = function () {
              var pass = val('nxpro-vault-pass');
              if (pass.length < 8) { setText('nxpro-vault-out', 'كلمة السر 8 حروف على الأقل يا بشمهندس.'); return; }
              var existing = blob();
              var work = existing ? vaultDecrypt(pass, existing) : Promise.resolve({});
              work.then(function (secrets) {
                unlocked = isObj(secrets) ? secrets : {};
                return existing ? null : persist();
              }).then(function () {
                armAutoLock(); renderState();
                setText('nxpro-vault-out', existing ? 'اتفتحت الخزنة.' : 'اتعملت خزنة جديدة مشفرة.');
              }).catch(function (e) { setText('nxpro-vault-out', e.message); });
            };
            el('nxpro-vault-lock').onclick = lock;
            el('nxpro-vault-add').onclick = function () {
              if (!unlocked) return;
              var name = val('nxpro-vault-name').trim(), value = val('nxpro-vault-value');
              if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) { setText('nxpro-vault-out', 'الاسم بصيغة متغير: حروف وأرقام و_ ويبدأ بحرف.'); return; }
              if (!value) { setText('nxpro-vault-out', 'القيمة فاضية.'); return; }
              unlocked[name] = value;
              persist().then(function () {
                el('nxpro-vault-value').value = ''; armAutoLock(); renderState();
                setText('nxpro-vault-out', 'اتحفظ ' + name + ' مشفراً.');
              }).catch(function (e) { setText('nxpro-vault-out', e.message); });
            };
            el('nxpro-vault-export').onclick = function () {
              var b = blob();
              if (b) download('nexora-vault-encrypted.json', JSON.stringify(b, null, 2), 'application/json');
            };
            el('nxpro-vault-importbtn').onclick = function () {
              try {
                var parsed = JSON.parse(val('nxpro-vault-import'));
                if (!parsed || parsed.app !== 'nexora-pro-vault') throw new Error('مش ملف خزنة Nexora');
                if (!storeSet(VAULT_KEY, parsed)) throw new Error('فشل الحفظ المحلي');
                lock();
                setText('nxpro-vault-out', 'اتستوردت الخزنة المشفرة — افتحها بكلمة سرها.');
              } catch (e) { setText('nxpro-vault-out', 'استيراد فاشل: ' + e.message); }
            };
            renderState();
          });
      }
    },
    {
      id: 'pro-actions', title: 'مولّد GitHub Actions YAML',
      run: function (ctx) {
        panel(ctx, 'GitHub Actions — مولّد YAML',
          '<p style="' + NOTE + '">بيولّد ملف CI حقيقي تحطه في <b dir="ltr">.github/workflows/ci.yml</b>. ' +
          'التوليد والتحقق محليان؛ التشغيل الفعلي على GitHub بعد الرفع. الأسرار مكانها GitHub Secrets مش الملف.</p>' +
          '<label>اسم الـ workflow<input id="nxpro-act-name" dir="ltr" style="' + INP + '" value="CI"></label>' +
          '<label>النوع<select id="nxpro-act-lang" style="' + INP + '">' +
          '<option value="python">Python</option><option value="node">Node.js</option><option value="static">موقع ثابت</option></select></label>' +
          '<label>الفروع (بفواصل)<input id="nxpro-act-branches" dir="ltr" style="' + INP + '" value="main"></label>' +
          '<label>إصدار Python<input id="nxpro-act-py" dir="ltr" style="' + INP + '" value="3.12"></label>' +
          '<label>إصدار Node<input id="nxpro-act-node" dir="ltr" style="' + INP + '" value="20"></label>' +
          '<button id="nxpro-act-gen" style="' + BTN + '">توليد وتحقق</button>' +
          '<button id="nxpro-act-copy" style="' + BTN2 + '">نسخ YAML</button>' +
          '<button id="nxpro-act-dl" style="' + BTN2 + '">تنزيل ci.yml</button>' +
          '<textarea id="nxpro-act-out" dir="ltr" rows="16" style="' + INP + ';font-family:monospace;font-size:12.5px"></textarea>' +
          '<pre id="nxpro-act-check" style="' + PRE + '"></pre>',
          function () {
            function gen() {
              var yaml = generateActionsYaml({
                name: val('nxpro-act-name'), lang: val('nxpro-act-lang'),
                branches: val('nxpro-act-branches'), pythonVersion: val('nxpro-act-py'),
                nodeVersion: val('nxpro-act-node')
              });
              el('nxpro-act-out').value = yaml;
              var check = validateActionsYaml(yaml);
              setText('nxpro-act-check', check.ok ? '✓ التحقق المحلي سليم: name/on/jobs/runs-on/steps موجودة، بلا تابات ولا أسرار صريحة.'
                : 'مشاكل: ' + check.problems.join('؛ '));
              return yaml;
            }
            el('nxpro-act-gen').onclick = gen;
            el('nxpro-act-copy').onclick = function () {
              var yaml = el('nxpro-act-out').value || gen();
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(yaml).then(function () { toast('اتنسخ YAML'); });
              } else { el('nxpro-act-out').select(); toast('حدد وانسخ يدوياً'); }
            };
            el('nxpro-act-dl').onclick = function () { download('ci.yml', el('nxpro-act-out').value || gen(), 'text/yaml'); };
            gen();
          });
      }
    },
    {
      id: 'pro-zip-audit', title: 'فحص روابط الحزم (zip) بصدق',
      run: function (ctx) {
        panel(ctx, 'فحص روابط zip',
          '<p style="' + NOTE + '">بيفحص روابط .zip من نفس الأصل في الصفحة بطلب HEAD حقيقي. ' +
          'الميت منها بيتلقّب «غير متاح في هذه النسخة» وبيتعطل بدل ما ينزّل صفحة HTML على إنها حزمة.</p>' +
          '<button id="nxpro-zip-run" style="' + BTN + '">افحص دلوقتي</button>' +
          '<pre id="nxpro-zip-out" style="' + PRE + '"></pre>',
          function () {
            el('nxpro-zip-run').onclick = function () {
              var links = Array.prototype.slice.call(document.querySelectorAll('a[href$=".zip"]'));
              if (!links.length) { setText('nxpro-zip-out', 'لا روابط zip ظاهرة في الصفحة دلوقتي. افتح الشاشة اللي فيها الرابط وارجع.'); return; }
              setText('nxpro-zip-out', 'بنفحص ' + links.length + ' رابط…');
              Promise.all(links.map(function (a) {
                var href = a.getAttribute('href');
                if (!isSameOriginZip(href, window.location.href)) return href + ' — خارجي، ما اتفحصش';
                return fetch(href, { method: 'HEAD' }).then(function (res) {
                  var type = (res.headers.get('content-type') || '').toLowerCase();
                  return href + ' — ' + res.status + ' ' + (type || '') +
                    ((!res.ok || type.indexOf('text/html') > -1) ? ' → ميت، اتوسم واتعطل' : ' → حي');
                }).catch(function (e) { return href + ' — تعذر الفحص: ' + e.message; });
              })).then(function (lines) {
                auditZipLinks();
                setText('nxpro-zip-out', lines.join('\n'));
              });
            };
          });
      }
    }
  ];

  window.NXComplete = window.NXComplete || { modules: [] };
  window.NXComplete.modules.push({ id: 'pro-phase1', title: 'Professional IDE — مرحلة أولى', items: items });

  /* background mirroring + zip audit (light, guarded) */
  setInterval(syncBreakpoints, 900);
  setInterval(auditZipLinks, 4000);
  setTimeout(auditZipLinks, 1200);
})();

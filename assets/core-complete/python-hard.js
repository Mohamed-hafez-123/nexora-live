/* Nexora Lab — Core IDE: python-hard
 * مكتبات Python الجزئية + البنود الصعبة/الخارجية قدر الإمكان.
 * وحدة معزولة: لا تلمس وحدات AI (عقد Core API فقط)، لا نشر، لا دفع، لا أسرار.
 * الحقائق المفحوصة 2026-12-30:
 *  - العجلات الثقيلة (numpy/pandas/scipy/sklearn/matplotlib/Pillow/opencv)
 *    ليست في assets/pyodide محلياً؛ pyodide-lock.json يعرّفها وتُحمَّل من
 *    مرايا CDN عبر loadPackage. المحلي فعلاً: نواة Pyodide + عجلات نقية
 *    (flask/fastapi/django/redis/seaborn/plotly...) + assets/plotly.min.js
 *    وassets/opencv.js (JS لا Python).
 *  - أُضيفت محلياً ببصمة PyPI: openpyxl+et_xmlfile وxlsxwriter (نقية صغيرة).
 *  - Worker الحي /health و/config يعملان بلا حساب؛ نطاق GitHub الحالي
 *    read:user+user:email فقط، فلا Push/PR بهذا التوكن.
 *  - Codapi يتجاهل stdin (مُختبَر)، وPiston العام صار whitelist-only (401).
 * أذونات الجهاز لا تُطلب إلا عند ضغط زر صريح داخل الواجهة.
 */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uniq(a) { var o = [], s = {}; (a || []).forEach(function (x) { if (x && !s[x]) { s[x] = 1; o.push(x); } }); return o; }

  /* ================= كتالوج المكتبات =================
   * source: 'local-wheel' عجلة نقية في assets/pyodide ·
   *         'pyodide-cdn' عجلة WASM من مرايا Pyodide (ليست محلية) ·
   *         'compat' طبقة توافق DOM/canvas داخل التطبيق ·
   *         'local-js' ملف JS محلي في assets (ليس Python) ·
   *         'external' يحتاج خادماً/خدمة خارجية ·
   *         'impossible' مستحيل أصلياً في المتصفح.
   * version من pyodide-lock.json أو اسم العجلة المحلية — لا أرقام مخترعة. */
  var CDN_MIRRORS = [
    'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/',
    'https://fastly.jsdelivr.net/pyodide/v0.26.4/full/',
    'https://gcore.jsdelivr.net/pyodide/v0.26.4/full/'
  ];
  var LIBRARIES = [
    { imp: 'numpy', pkg: 'numpy', ar: 'حسابات عددية ومصفوفات', source: 'pyodide-cdn', version: '1.26.4', heavy: true },
    { imp: 'pandas', pkg: 'pandas', ar: 'جداول بيانات', source: 'pyodide-cdn', version: '2.2.0', heavy: true, deps: ['numpy'] },
    { imp: 'scipy', pkg: 'scipy', ar: 'حسابات علمية', source: 'pyodide-cdn', version: '1.12.0', heavy: true, deps: ['numpy'] },
    { imp: 'sklearn', pkg: 'scikit-learn', ar: 'تعلم آلي كلاسيكي', source: 'pyodide-cdn', version: '1.4.2', heavy: true, deps: ['scipy'] },
    { imp: 'matplotlib', pkg: 'matplotlib', ar: 'رسم بياني', source: 'pyodide-cdn', version: '3.5.2', heavy: true, deps: ['numpy', 'Pillow'] },
    { imp: 'PIL', pkg: 'Pillow', ar: 'صور', source: 'pyodide-cdn', version: '10.2.0', heavy: true },
    { imp: 'cv2', pkg: 'opencv-python', ar: 'رؤية حاسوب', source: 'pyodide-cdn', version: '4.9.0.80', heavy: true, deps: ['numpy'] },
    { imp: 'seaborn', ar: 'رسوم إحصائية', source: 'local-wheel', version: '0.13.2',
      wheels: ['seaborn-0.13.2-py3-none-any.whl'], deps: ['matplotlib', 'pandas', 'numpy', 'PIL'] },
    { imp: 'plotly', ar: 'رسوم تفاعلية', source: 'local-wheel', version: '7.3.0',
      wheels: ['plotly-7.3.0-py3-none-any.whl', 'narwhals-2.31.0-py3-none-any.whl'] },
    { imp: 'openpyxl', ar: 'ملفات Excel قراءة وكتابة', source: 'local-wheel', version: '3.1.5',
      wheels: ['openpyxl-3.1.5-py2.py3-none-any.whl', 'et_xmlfile-2.0.0-py3-none-any.whl'] },
    { imp: 'xlsxwriter', ar: 'كتابة Excel', source: 'local-wheel', version: '3.3.7',
      wheels: ['xlsxwriter-3.3.7-py3-none-any.whl'] },
    { imp: 'qrcode', ar: 'رموز QR', source: 'local-wheel', version: '8.3.1',
      wheels: ['qrcode-8.3.1-py3-none-any.whl'], deps: ['PIL'] },
    { imp: 'flask', ar: 'ويب (test_client محلياً)', source: 'local-wheel', version: '3.0.3',
      wheels: ['flask-3.0.3-py3-none-any.whl', 'werkzeug-3.0.3-py3-none-any.whl',
        'itsdangerous-2.2.0-py3-none-any.whl', 'click-8.1.7-py3-none-any.whl',
        'blinker-1.8.2-py3-none-any.whl'] },
    { imp: 'fastapi', ar: 'API (داخل العملية)', source: 'local-wheel', version: '0.111.0',
      wheels: ['fastapi-0.111.0-py3-none-any.whl', 'starlette-0.37.2-py3-none-any.whl',
        'anyio-4.4.0-py3-none-any.whl', 'idna-3.7-py3-none-any.whl',
        'sniffio-1.3.1-py3-none-any.whl'] },
    { imp: 'django', ar: 'ويب (داخل العملية)', source: 'local-wheel', version: '5.0.6',
      wheels: ['Django-5.0.6-py3-none-any.whl', 'asgiref-3.8.1-py3-none-any.whl',
        'sqlparse-0.5.0-py3-none-any.whl', 'tzdata-2024.1-py2.py3-none-any.whl'] },
    { imp: 'requests', pkg: 'requests', ar: 'طلبات HTTP', source: 'pyodide-cdn' },
    { imp: 'rich', pkg: 'rich', ar: 'تنسيق طرفية', source: 'pyodide-cdn' },
    { imp: 'tqdm', pkg: 'tqdm', ar: 'أشرطة تقدم', source: 'pyodide-cdn' },
    { imp: 'pytest', pkg: 'pytest', ar: 'اختبارات', source: 'pyodide-cdn' },
    { imp: 'jinja2', pkg: 'jinja2', ar: 'قوالب', source: 'pyodide-cdn' },
    { imp: 'click', pkg: 'click', ar: 'واجهات سطر أوامر', source: 'pyodide-cdn' },
    { imp: 'jwt', ar: 'رموز JWT', source: 'local-wheel', version: '2.15.1', wheels: ['pyjwt-2.15.1-py3-none-any.whl'] },
    { imp: 'dotenv', ar: 'متغيرات بيئة', source: 'local-wheel', version: '1.2.5', wheels: ['python_dotenv-1.2.5-py3-none-any.whl'] },
    { imp: 'colorama', ar: 'ألوان طرفية', source: 'local-wheel', version: '0.4.6', wheels: ['colorama-0.4.6-py2.py3-none-any.whl'] },
    { imp: 'tabulate', ar: 'جداول نصية', source: 'local-wheel', version: '0.10.0', wheels: ['tabulate-0.10.0-py3-none-any.whl'] },
    { imp: 'markdown', ar: 'Markdown إلى HTML', source: 'local-wheel', version: '3.11.5', wheels: ['markdown-3.11.5-py3-none-any.whl'] },
    { imp: 'humanize', ar: 'تنسيق أرقام وتواريخ', source: 'local-wheel', version: '4.17.0', wheels: ['humanize-4.17.0-py3-none-any.whl'] },
    { imp: 'more_itertools', ar: 'أدوات تكرار', source: 'local-wheel', version: '11.2.1', wheels: ['more_itertools-11.2.1-py3-none-any.whl'] },
    { imp: 'faker', ar: 'بيانات وهمية للاختبار', source: 'local-wheel', version: '40.83.0', wheels: ['faker-40.83.0-py3-none-any.whl', 'python_dateutil-4.0.0-py3-none-any.whl'] },
    { imp: 'typer', ar: 'واجهات سطر أوامر حديثة', source: 'local-wheel', version: '0.35.0', wheels: ['typer-0.35.0-py3-none-any.whl', 'shellingham-1.5.4-py2.py3-none-any.whl', 'annotated_doc-0.0.7-py3-none-any.whl'] },
    { imp: 'uvicorn', ar: 'خادم ASGI (استيراد فقط؛ التشغيل الدائم يحتاج خادماً)', source: 'local-wheel', version: '0.58.0', wheels: ['uvicorn-0.58.0-py3-none-any.whl', 'h11-0.16.0-py3-none-any.whl'] },
    { imp: 'httpx', ar: 'طلبات HTTP حديثة', source: 'local-wheel', version: '0.29.0', wheels: ['httpx-0.29.0-py3-none-any.whl', 'httpcore-1.0.9-py3-none-any.whl', 'h11-0.16.0-py3-none-any.whl', 'idna-3.22-py3-none-any.whl', 'sniffio-1.3.1-py3-none-any.whl', 'anyio-4.17.0-py3-none-any.whl'] },
    { imp: 'spacy', ar: 'معالجة لغة طبيعية أصلية؛ لا نسخة متصفح، تحتاج خادماً. البديل المحلي nltk', source: 'external' },
    { imp: 'tkinter', ar: 'واجهات (طبقة توافق DOM، ليست Tk أصلية)', source: 'compat' },
    { imp: 'customtkinter', ar: 'واجهات حديثة (طبقة توافق)', source: 'compat' },
    { imp: 'turtle', ar: 'رسم سلحفاة (canvas)', source: 'compat' },
    { imp: 'pygame', ar: 'ألعاب 2D (طبقة توافق canvas)', source: 'compat' },
    { imp: 'pgzero', ar: 'Pygame Zero فوق طبقة Pygame (وحدتنا)', source: 'compat' },
    { imp: 'streamlit', ar: 'يحتاج خادم Python دائماً', source: 'external' },
    { imp: 'gradio', ar: 'يحتاج خادم Python دائماً', source: 'external' },
    { imp: 'PyQt6', ar: 'Qt أصلية مستحيلة في المتصفح؛ محاكاة جزئية فقط', source: 'impossible' },
    { imp: 'PySide6', ar: 'Qt أصلية مستحيلة في المتصفح؛ محاكاة جزئية فقط', source: 'impossible' },
    { imp: 'wx', ar: 'wx أصلية مستحيلة في المتصفح', source: 'impossible' }
  ];
  var LIB_BY_IMPORT = {};
  LIBRARIES.forEach(function (l) { LIB_BY_IMPORT[l.imp] = l; });
  LIB_BY_IMPORT.Pillow = LIB_BY_IMPORT.PIL;
  LIB_BY_IMPORT.pgzrun = LIB_BY_IMPORT.pgzero;

  function libraryStatusAr(lib) {
    if (!lib) return 'غير معروفة';
    return {
      'local-wheel': 'محلية في التطبيق (تشتغل أوفلاين بعد أول زيارة)',
      'pyodide-cdn': 'ثقيلة: تُحمَّل أول مرة من مرايا Pyodide على النت ثم تُخزَّن',
      'compat': 'طبقة توافق داخل التطبيق (ليست المكتبة الأصلية)',
      'local-js': 'ملف JS محلي',
      'external': 'تحتاج خادماً خارجياً — لا تعمل داخل المتصفح وحده',
      'impossible': 'مستحيلة أصلية في المتصفح'
    }[lib.source] || lib.source;
  }

  /* خطة تحميل صادقة: محلي أولاً، ثم CDN، ولا إخفاء للثقيل/المستحيل. */
  function planLibraryLoad(importNames, localBase) {
    var base = localBase || 'assets/pyodide/';
    var loadPackages = [], localWheels = [], compat = [], external = [],
      impossible = [], unknown = [], warnings = [], seen = {};
    function visit(name, depth) {
      var lib = LIB_BY_IMPORT[name];
      if (!lib) { if (!seen['?' + name]) { seen['?' + name] = 1; unknown.push(name); } return; }
      if (seen[lib.imp]) return; seen[lib.imp] = 1;
      (lib.deps || []).forEach(function (d) { visit(d, depth + 1); });
      if (lib.source === 'pyodide-cdn') loadPackages.push(lib.pkg);
      else if (lib.source === 'local-wheel') (lib.wheels || []).forEach(function (w) { localWheels.push(base + w); });
      else if (lib.source === 'compat') compat.push(lib.imp);
      else if (lib.source === 'external') external.push(lib.imp);
      else if (lib.source === 'impossible') impossible.push(lib.imp);
      if (lib.heavy) warnings.push(lib.imp + ' مكتبة ثقيلة: أول تحميل يحتاج نت وقد يأخذ وقتاً على الهاتف.');
    }
    (importNames || []).forEach(function (n) { visit(String(n).split('.')[0], 0); });
    if (external.length) warnings.push(external.join('، ') + ': تحتاج خادم Python دائماً؛ البديل المحلي Flask/FastAPI داخل العملية أو نشر مجاني بحدود (انظر HARD_ITEMS).');
    if (impossible.length) warnings.push(impossible.join('، ') + ': لا توجد نسخة أصلية للمتصفح؛ المتاح محاكاة واجهة جزئية فقط، ولا ندّعي غير ذلك.');
    return {
      loadPackages: uniq(loadPackages), localWheels: uniq(localWheels),
      compat: uniq(compat), external: uniq(external), impossible: uniq(impossible),
      unknown: uniq(unknown), warningsAr: warnings,
      cdnMirrors: CDN_MIRRORS.slice()
    };
  }

  function isZipBuffer(buf) {
    if (!buf || buf.byteLength < 4) return false;
    var b = new Uint8Array(buf.slice(0, 4));
    return b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07);
  }

  /* محلي أولاً ثم مرايا CDN بالترتيب، مع التحقق أن الرد ZIP حقيقي
   * (صفحة HTML من fallback الموقع ليست عجلة). fetchFn قابلة للحقن للاختبار. */
  function resolveWheel(fileName, opts) {
    opts = opts || {};
    var fetchFn = opts.fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    var localBase = opts.localBase || 'assets/pyodide/';
    var mirrors = opts.mirrors || CDN_MIRRORS;
    var file = String(fileName || '').split(/[?#]/)[0].split('/').pop();
    if (!fetchFn) return Promise.resolve({ ok: false, file: file, errorAr: arabicLoadError(file, 'no-fetch') });
    var candidates = [{ url: localBase + file, from: 'local' }]
      .concat(mirrors.map(function (m) { return { url: m + file, from: 'cdn' }; }));
    function attempt(i, tried) {
      if (i >= candidates.length) {
        return { ok: false, file: file, tried: tried, retryable: true,
          errorAr: arabicLoadError(file, 'all-failed') };
      }
      var c = candidates[i];
      return Promise.resolve()
        .then(function () { return fetchFn(c.url, { cache: 'force-cache' }); })
        .then(function (r) {
          if (!r || !r.ok) throw new Error('HTTP ' + (r && r.status));
          return r.arrayBuffer();
        })
        .then(function (buf) {
          if (!isZipBuffer(buf)) throw new Error('not-zip');
          return { ok: true, file: file, url: c.url, from: c.from, bytes: buf.byteLength, tried: tried.concat(c.url) };
        })
        .catch(function () { return attempt(i + 1, tried.concat(c.url)); });
    }
    return attempt(0, []);
  }

  function arabicLoadError(name, cause) {
    var head = 'ما قدرناش نحمّل «' + name + '» يا بشمهندس.';
    var why = {
      'no-fetch': 'المتصفح لا يدعم التحميل هنا.',
      'all-failed': 'جرّبنا النسخة المحلية ومرايا CDN وكلها فشلت — غالباً النت مقطوع أو الخدمة واقعة مؤقتاً. كودك سليم ولم يضع منه شيء.',
      'heavy-cdn': 'دي مكتبة ثقيلة بتتحمّل من النت أول مرة؛ لو النت ضعيف أو مقطوع هتفشل. جرّب تاني وانت على واي فاي.',
      'external': 'المكتبة دي محتاجة خادم Python شغال دايماً، والمتصفح وحده ما يقدرش يشغّلها.',
      'impossible': 'المكتبة دي أصلية لسطح المكتب ومفيش نسخة حقيقية منها للمتصفح؛ المتاح محاكاة جزئية فقط.'
    }[cause] || 'حصل خطأ غير متوقع أثناء التحميل.';
    return head + ' ' + why;
  }

  /* رسالة خطأ عربية + زر إعادة حقيقي يستدعي onRetry عند الضغط فقط. */
  function renderLoadError(container, name, cause, onRetry) {
    if (!container || typeof document === 'undefined') return null;
    var box = document.createElement('div');
    box.setAttribute('role', 'alert');
    box.style.cssText = 'border:1px solid rgba(224,106,106,.55);border-radius:12px;padding:12px;margin:10px 0;line-height:1.9';
    box.innerHTML = '<b>تعذّر تحميل مكتبة</b><p style="margin:6px 0">' + esc(arabicLoadError(name, cause)) + '</p>';
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn primary'; btn.textContent = 'إعادة المحاولة';
    btn.onclick = function () { btn.disabled = true; btn.textContent = 'بنحاول تاني…'; if (onRetry) onRetry(); };
    box.appendChild(btn);
    container.appendChild(box);
    return box;
  }

  /* ================= Pygame Zero فوق طبقة Pygame =================
   * مصدر Python يُحقن قبل كود المستخدم (المدمج يوصّله بمسار GUI).
   * يدعم: WIDTH/HEIGHT/TITLE، draw()، update(dt)، on_key_down/up،
   * on_mouse_down/up/move، screen.clear/fill/blit/draw.text/filled_rect/
   * rect/circle/filled_circle/line، Actor (pos/x/y/draw/collidepoint/
   * colliderect/angle)، Rect، keyboard.*، mouse pos، clock.schedule/
   * schedule_interval/unschedule، animate بسيط (خطي)، sounds/music
   * كائنات صامتة موسومة (لا صوت حقيقي — بصدق).
   * الجدولة: PgZeroRunner.step(dt, events) خطوة واحدة قابلة للاختبار؛
   * والحلقة الحية تستخدم pygame.time.Clock الموجودة في الطبقة. */
  var PGZERO_PYTHON_SOURCE = [
    '# Nexora pgzero compat — طبقة توافق فوق pygame compat، ليست pgzero الأصلية',
    'import types as _types, time as _time',
    '',
    'class _PgRect:',
    '    def __init__(self, x=0, y=0, w=0, h=0):',
    '        if isinstance(x, (tuple, list)): x, y, w, h = x',
    '        self.x, self.y, self.width, self.height = float(x), float(y), float(w), float(h)',
    '    @property',
    '    def left(self): return self.x',
    '    @left.setter',
    '    def left(self, v): self.x = float(v)',
    '    @property',
    '    def top(self): return self.y',
    '    @top.setter',
    '    def top(self, v): self.y = float(v)',
    '    @property',
    '    def right(self): return self.x + self.width',
    '    @right.setter',
    '    def right(self, v): self.x = float(v) - self.width',
    '    @property',
    '    def bottom(self): return self.y + self.height',
    '    @bottom.setter',
    '    def bottom(self, v): self.y = float(v) - self.height',
    '    @property',
    '    def center(self): return (self.x + self.width / 2, self.y + self.height / 2)',
    '    @center.setter',
    '    def center(self, v): self.x, self.y = v[0] - self.width / 2, v[1] - self.height / 2',
    '    @property',
    '    def pos(self): return (self.x, self.y)',
    '    def collidepoint(self, p): return self.left <= p[0] <= self.right and self.top <= p[1] <= self.bottom',
    '    def colliderect(self, o): return not (self.right < o.left or self.left > o.right or self.bottom < o.top or self.top > o.bottom)',
    '    def copy(self): return _PgRect(self.x, self.y, self.width, self.height)',
    '    def move(self, dx, dy): return _PgRect(self.x + dx, self.y + dy, self.width, self.height)',
    '    def __repr__(self): return "Rect(%g,%g,%g,%g)" % (self.x, self.y, self.width, self.height)',
    '',
    'class _Keys:',
    '    def __init__(self): self._down = set()',
    '    def __getattr__(self, name): return name.lower() in self._down',
    '    def _set(self, name, down):',
    '        (self._down.add if down else self._down.discard)(str(name).lower())',
    '',
    'class _Clock:',
    '    def __init__(self): self._jobs = []  # [due, interval_or_None, fn, args]',
    '    def schedule(self, fn, delay, *args): self._jobs.append([_time.time() + delay, None, fn, args])',
    '    def schedule_interval(self, fn, interval, *args): self._jobs.append([_time.time() + interval, interval, fn, args])',
    '    def unschedule(self, fn): self._jobs = [j for j in self._jobs if j[2] is not fn]',
    '    def _tick(self, now=None):',
    '        now = _time.time() if now is None else now',
    '        for job in list(self._jobs):',
    '            if now >= job[0]:',
    '                job[2](*job[3])',
    '                if job[1]: job[0] = now + job[1]',
    '                else: self._jobs.remove(job)',
    '',
    'class _ScreenDraw:',
    '    def __init__(self, screen): self._s = screen',
    '    def text(self, text, pos=(0, 0), **kw):',
    '        self._s._cmd({"op": "text", "text": str(text), "pos": list(pos),',
    '                      "color": kw.get("color", "white"), "fontsize": kw.get("fontsize", 24)})',
    '    def filled_rect(self, rect, color): self._s._cmd({"op": "rect", "rect": _rect_data(rect), "color": color})',
    '    def rect(self, rect, color): self._s._cmd({"op": "rect", "rect": _rect_data(rect), "color": color, "width": 1})',
    '    def filled_circle(self, pos, radius, color): self._s._cmd({"op": "circle", "center": list(pos), "radius": radius, "color": color})',
    '    def circle(self, pos, radius, color): self._s._cmd({"op": "circle", "center": list(pos), "radius": radius, "color": color, "width": 1})',
    '    def line(self, start, end, color): self._s._cmd({"op": "line", "start": list(start), "end": list(end), "color": color})',
    '',
    'def _rect_data(r):',
    '    if hasattr(r, "x"): return [r.x, r.y, r.width, r.height]',
    '    return list(r)',
    '',
    'class _Screen:',
    '    def __init__(self, runner):',
    '        self._r = runner; self.draw = _ScreenDraw(self)',
    '        self.width = runner.width; self.height = runner.height',
    '    def _cmd(self, cmd): self._r.commands.append(cmd)',
    '    def clear(self): self._cmd({"op": "clear"})',
    '    def fill(self, color): self._cmd({"op": "fill", "color": color})',
    '    def blit(self, image, pos): self._cmd({"op": "blit", "image": str(image), "pos": list(pos)})',
    '',
    'class _Actor:',
    '    def __init__(self, image, pos=(0, 0), anchor=("center", "center")):',
    '        self.image = image; self._rect = _PgRect(pos[0] - 25, pos[1] - 25, 50, 50)',
    '        self.angle = 0; self._screen = None',
    '    @property',
    '    def x(self): return self._rect.center[0]',
    '    @x.setter',
    '    def x(self, v): c = self._rect.center; self._rect.center = (v, c[1])',
    '    @property',
    '    def y(self): return self._rect.center[1]',
    '    @y.setter',
    '    def y(self, v): c = self._rect.center; self._rect.center = (c[0], v)',
    '    @property',
    '    def pos(self): return self._rect.center',
    '    @pos.setter',
    '    def pos(self, v): self._rect.center = v',
    '    @property',
    '    def left(self): return self._rect.left',
    '    @left.setter',
    '    def left(self, v): self._rect.left = v',
    '    @property',
    '    def right(self): return self._rect.right',
    '    @right.setter',
    '    def right(self, v): self._rect.right = v',
    '    @property',
    '    def top(self): return self._rect.top',
    '    @top.setter',
    '    def top(self, v): self._rect.top = v',
    '    @property',
    '    def bottom(self): return self._rect.bottom',
    '    @bottom.setter',
    '    def bottom(self, v): self._rect.bottom = v',
    '    def draw(self):',
    '        if self._screen: self._screen.blit(self.image, self._rect.pos)',
    '    def collidepoint(self, p): return self._rect.collidepoint(p)',
    '    def colliderect(self, o): return self._rect.colliderect(o._rect if isinstance(o, _Actor) else o)',
    '',
    'class _SilentAudio:',
    '    """صوت pgzero غير مدعوم حقيقياً هنا — كائن صامت موسوم، لا ادعاء."""',
    '    _nx_silent = True',
    '    def __getattr__(self, name): return self',
    '    def play(self, *a, **k): return None',
    '    def stop(self, *a, **k): return None',
    '',
    'class PgZeroRunner:',
    '    def __init__(self, user_globals, width=800, height=600):',
    '        self.g = user_globals',
    '        self.width = int(user_globals.get("WIDTH", width))',
    '        self.height = int(user_globals.get("HEIGHT", height))',
    '        self.title = str(user_globals.get("TITLE", "Pygame Zero"))',
    '        self.commands = []; self.keyboard = _Keys(); self.clock = _Clock()',
    '        self.mouse_pos = (0, 0); self.running = True; self.frames = 0',
    '        self.screen = _Screen(self)',
    '        self._animations = []',
    '    def install(self):',
    '        g = self.g',
    '        g.setdefault("screen", self.screen); g["screen"] = self.screen',
    '        g["keyboard"] = self.keyboard; g["clock"] = self.clock',
    '        g["Rect"] = _PgRect; g["Actor"] = self._actor_factory()',
    '        g["sounds"] = _SilentAudio(); g["music"] = _SilentAudio()',
    '        g["animate"] = self.animate',
    '        return self',
    '    def _actor_factory(self):',
    '        runner = self',
    '        def make(image, pos=(0, 0), anchor=("center", "center")):',
    '            a = _Actor(image, pos, anchor); a._screen = runner.screen; return a',
    '        return make',
    '    def animate(self, obj, duration=1.0, **targets):',
    '        start = {k: getattr(obj, k) for k in targets}',
    '        self._animations.append([obj, _time.time(), float(duration), start, targets])',
    '    def _tick_animations(self, now):',
    '        for anim in list(self._animations):',
    '            obj, t0, dur, start, targets = anim',
    '            p = 1.0 if dur <= 0 else min(1.0, (now - t0) / dur)',
    '            for k, v in targets.items():',
    '                setattr(obj, k, start[k] + (v - start[k]) * p)',
    '            if p >= 1.0: self._animations.remove(anim)',
    '    def handle_event(self, ev):',
    '        kind = ev.get("kind")',
    '        if kind == "quit": self.running = False',
    '        elif kind in ("key_down", "key_up"):',
    '            self.keyboard._set(ev.get("key", ""), kind == "key_down")',
    '            fn = self.g.get("on_key_down" if kind == "key_down" else "on_key_up")',
    '            if fn: fn(ev.get("key"))',
    '        elif kind in ("mouse_down", "mouse_up", "mouse_move"):',
    '            self.mouse_pos = tuple(ev.get("pos", (0, 0)))',
    '            fn = self.g.get({"mouse_down": "on_mouse_down", "mouse_up": "on_mouse_up",',
    '                             "mouse_move": "on_mouse_move"}[kind])',
    '            if fn:',
    '                try: fn(self.mouse_pos, ev.get("button", 1))',
    '                except TypeError: fn(self.mouse_pos)',
    '    def step(self, dt=1 / 60, events=None, now=None):',
    '        """خطوة إطار واحدة: أحداث ← مؤقتات ← update ← draw. قابلة للاختبار."""',
    '        for ev in (events or []): self.handle_event(ev)',
    '        now = _time.time() if now is None else now',
    '        self.clock._tick(now); self._tick_animations(now)',
    '        upd = self.g.get("update")',
    '        if upd:',
    '            try: upd(dt)',
    '            except TypeError: upd()',
    '        self.commands = []',
    '        drw = self.g.get("draw")',
    '        if drw: drw()',
    '        self.frames += 1',
    '        return list(self.commands)'
  ].join('\n');

  function detectPgZero(code) {
    var s = String(code || '');
    if (/^\s*(import\s+pgzrun|from\s+pgzrun\s+import)/m.test(s)) return true;
    var hasDraw = /^\s*def\s+draw\s*\(/m.test(s);
    var hasSize = /^\s*(WIDTH|HEIGHT)\s*=/m.test(s);
    var hasUpdate = /^\s*def\s+update\s*\(/m.test(s);
    return hasDraw && hasSize && hasUpdate && !/pygame\.display\.set_mode/.test(s);
  }

  /* تحويل كود pgzero ليعمل فوق الطبقة: إزالة pgzrun.go() وإضافة حلقة
   * محدودة الإطارات يقودها pygame compat (المدمج يربط الأحداث/الرسم). */
  function wrapPgZeroCode(code) {
    var body = String(code || '')
      .replace(/^\s*import\s+pgzrun\s*$/m, '# pgzrun: طبقة توافق Nexora')
      .replace(/^\s*pgzrun\.go\(\)\s*$/m, '# pgzrun.go(): الحلقة تحت');
    return PGZERO_PYTHON_SOURCE + '\n' +
      '_nx_runner = PgZeroRunner(globals()).install()\n' +
      body + '\n' +
      '# حلقة الإطارات: المدمج يستبدل _nx_max_frames/الأحداث حسب مسار GUI\n' +
      'for _nx_i in range(globals().get("_nx_max_frames", 0)):\n' +
      '    if not _nx_runner.running: break\n' +
      '    _nx_runner.step()\n';
  }

  /* ================= فجوات CustomTkinter =================
   * الموجود فعلاً في index: CTk/Toplevel/Frame/Label/Button/Entry/CheckBox/
   * RadioButton/Switch/Slider/ProgressBar/OptionMenu/ComboBox/Textbox/
   * ScrollableFrame/Tabview/Image + Vars + appearance/theme.
   * الناقص الشائع ونسدّه هنا: CTkSegmentedButton، CTkInputDialog، CTkFont،
   * CTkScrollbar. لا ادعاء Qt/wx أصلية. */
  var CTK_PRESENT = ['CTk', 'CTkToplevel', 'CTkFrame', 'CTkLabel', 'CTkButton',
    'CTkEntry', 'CTkCheckBox', 'CTkRadioButton', 'CTkSwitch', 'CTkSlider',
    'CTkProgressBar', 'CTkOptionMenu', 'CTkComboBox', 'CTkTextbox',
    'CTkScrollableFrame', 'CTkTabview', 'CTkImage', 'StringVar', 'IntVar',
    'DoubleVar', 'BooleanVar', 'set_appearance_mode', 'set_default_color_theme'];
  var CTK_GAPS_FILLED = ['CTkSegmentedButton', 'CTkInputDialog', 'CTkFont', 'CTkScrollbar'];
  var CTK_NOT_NATIVE = ['PyQt5', 'PyQt6', 'PySide2', 'PySide6', 'wxPython'];

  var CTK_EXTRAS_PYTHON_SOURCE = [
    '# Nexora CTk extras — سد فجوات شائعة فوق طبقة CustomTkinter الموجودة',
    'def install_ctk_extras(ctk):',
    '    """يضيف الناقص فقط؛ لا يستبدل الموجود ولا يدّعي Qt/wx أصلية."""',
    '    added = []',
    '    Frame = getattr(ctk, "CTkFrame", object)',
    '    Button = getattr(ctk, "CTkButton", object)',
    '',
    '    class CTkFont:',
    '        def __init__(self, family=None, size=None, weight="normal", slant="roman",',
    '                     underline=False, overstrike=False):',
    '            self._family, self._size = family, size',
    '            self._weight, self._slant = weight, slant',
    '            self._underline, self._overstrike = underline, overstrike',
    '        def configure(self, **kw):',
    '            for k, v in kw.items(): setattr(self, "_" + k, v)',
    '        def cget(self, key): return getattr(self, "_" + key, None)',
    '        def __repr__(self): return "CTkFont(%r, %r)" % (self._family, self._size)',
    '',
    '    class CTkSegmentedButton(Frame):',
    '        def __init__(self, master=None, values=None, command=None, variable=None, **kw):',
    '            try: Frame.__init__(self, master, **kw)',
    '            except Exception: pass',
    '            self._values = list(values or []); self._command = command',
    '            self._variable = variable',
    '            self._current = self._values[0] if self._values else None',
    '            self._buttons = []',
    '            for v in self._values:',
    '                try:',
    '                    b = Button(self, text=str(v), command=lambda val=v: self.set(val))',
    '                    if hasattr(b, "pack"): b.pack(side="left")',
    '                    self._buttons.append(b)',
    '                except Exception: pass',
    '        def get(self): return self._current',
    '        def set(self, value):',
    '            if value not in self._values: raise ValueError("قيمة غير موجودة: %r" % (value,))',
    '            self._current = value',
    '            if self._variable is not None:',
    '                try: self._variable.set(value)',
    '                except Exception: pass',
    '            if self._command: self._command(value)',
    '        def configure(self, **kw):',
    '            if "values" in kw: self._values = list(kw.pop("values"))',
    '            if "command" in kw: self._command = kw.pop("command")',
    '            if kw and hasattr(Frame, "configure"):',
    '                try: Frame.configure(self, **kw)',
    '                except Exception: pass',
    '',
    '    class CTkInputDialog:',
    '        """حوار إدخال: get_input() يرجع النص أو None عند الإلغاء.',
    '        في المتصفح يعتمد على prompt المضيف إن وُجد (_nx_prompt)، وإلا None بصدق."""',
    '        def __init__(self, text="", title="Input", **kw):',
    '            self._text, self._title = text, title',
    '        def get_input(self):',
    '            import builtins',
    '            prompt = getattr(builtins, "_nx_prompt", None)',
    '            if prompt is None: return None',
    '            value = prompt(self._text, self._title)',
    '            return None if value is None else str(value)',
    '',
    '    class CTkScrollbar(Frame):',
    '        def __init__(self, master=None, command=None, orientation="vertical", **kw):',
    '            try: Frame.__init__(self, master, **kw)',
    '            except Exception: pass',
    '            self._command, self._orientation = command, orientation',
    '            self._first, self._last = 0.0, 1.0',
    '        def set(self, first, last): self._first, self._last = float(first), float(last)',
    '        def get(self): return (self._first, self._last)',
    '        def configure(self, **kw):',
    '            if "command" in kw: self._command = kw.pop("command")',
    '',
    '    for name, cls in [("CTkFont", CTkFont), ("CTkSegmentedButton", CTkSegmentedButton),',
    '                      ("CTkInputDialog", CTkInputDialog), ("CTkScrollbar", CTkScrollbar)]:',
    '        if not hasattr(ctk, name):',
    '            setattr(ctk, name, cls); added.append(name)',
    '    return added'
  ].join('\n');

  /* ================= أذونات الجهاز (عند الضغط فقط) ================= */
  var DEVICE_KINDS = [
    { id: 'camera', ar: 'الكاميرا' }, { id: 'microphone', ar: 'المايك' },
    { id: 'notifications', ar: 'الإشعارات' }, { id: 'geolocation', ar: 'الموقع' },
    { id: 'battery', ar: 'البطارية' }, { id: 'vibrate', ar: 'الاهتزاز' },
    { id: 'share', ar: 'المشاركة' }, { id: 'clipboard', ar: 'الحافظة' }
  ];
  function deviceResult(kind, ok, detailAr, data) {
    return { kind: kind, ok: !!ok, detailAr: detailAr, data: data || null };
  }
  /* env قابلة للحقن: {navigator, window, Notification}. لا تُستدعى إلا من زر. */
  function requestDevice(kind, env) {
    env = env || {};
    var nav = env.navigator || (typeof navigator !== 'undefined' ? navigator : null);
    var win = env.window || (typeof window !== 'undefined' ? window : null);
    var Notif = env.Notification || (win && win.Notification) || null;
    function unsupported(what) {
      return Promise.resolve(deviceResult(kind, false,
        what + ' غير مدعومة في هذا المتصفح/الجهاز — دي حدود الجهاز نفسه، مش عطل في كودك.'));
    }
    function denied(what, e) {
      var name = e && e.name;
      var msg = name === 'NotAllowedError'
        ? 'رفضت الإذن أو المتصفح منعه. تقدر تفعّله من إعدادات الموقع في المتصفح لو حابب.'
        : name === 'NotFoundError' ? 'الجهاز نفسه مش موجود (مفيش كاميرا/مايك متصل).'
        : 'فشل الطلب: ' + (e && e.message || e);
      return Promise.resolve(deviceResult(kind, false, what + ': ' + msg));
    }
    try {
      if (kind === 'camera' || kind === 'microphone') {
        if (!nav || !nav.mediaDevices || !nav.mediaDevices.getUserMedia) return unsupported(kind === 'camera' ? 'الكاميرا' : 'المايك');
        var constraints = kind === 'camera' ? { video: true } : { audio: true };
        return nav.mediaDevices.getUserMedia(constraints).then(function (stream) {
          var tracks = stream && stream.getTracks ? stream.getTracks() : [];
          var label = tracks.length && tracks[0].label ? tracks[0].label : '';
          tracks.forEach(function (t) { try { t.stop(); } catch (e) {} }); // فحص إذن فقط، نقفل فوراً
          return deviceResult(kind, true,
            (kind === 'camera' ? 'الكاميرا' : 'المايك') + ' اشتغلت واتقفلت بعد الفحص مباشرة.' + (label ? ' الجهاز: ' + label : ''),
            { tracks: tracks.length });
        }).catch(function (e) { return denied(kind === 'camera' ? 'الكاميرا' : 'المايك', e); });
      }
      if (kind === 'notifications') {
        if (!Notif || !Notif.requestPermission) return unsupported('الإشعارات');
        return Promise.resolve(Notif.requestPermission()).then(function (p) {
          if (p === 'granted') {
            try { new Notif('Nexora Lab', { body: 'الإشعارات شغالة يا بشمهندس' }); } catch (e) {}
            return deviceResult(kind, true, 'الإشعارات مفعّلة وبعتنا إشعار تجريبي.');
          }
          return deviceResult(kind, false, 'الإشعارات ' + (p === 'denied' ? 'مرفوضة من إعدادات المتصفح.' : 'لسه ما اتفعّلتش.'));
        }).catch(function (e) { return denied('الإشعارات', e); });
      }
      if (kind === 'geolocation') {
        if (!nav || !nav.geolocation) return unsupported('الموقع');
        return new Promise(function (resolve) {
          nav.geolocation.getCurrentPosition(function (pos) {
            resolve(deviceResult(kind, true, 'جبنا موقعك الحالي (ما اتبعتش لأي حد).',
              { lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy }));
          }, function (e) { resolve(deviceResult(kind, false, 'الموقع: ' + (e && e.message || 'مرفوض'))); },
          { timeout: 10000, maximumAge: 60000 });
        });
      }
      if (kind === 'battery') {
        if (!nav || !nav.getBattery) return unsupported('معلومات البطارية');
        return nav.getBattery().then(function (b) {
          return deviceResult(kind, true,
            'البطارية ' + Math.round(b.level * 100) + '% و' + (b.charging ? 'بتتشحن دلوقتي.' : 'مش بتتشحن.'),
            { level: b.level, charging: !!b.charging });
        }).catch(function (e) { return denied('البطارية', e); });
      }
      if (kind === 'vibrate') {
        if (!nav || typeof nav.vibrate !== 'function') return unsupported('الاهتزاز');
        var ok = nav.vibrate([80, 40, 80]);
        return Promise.resolve(deviceResult(kind, !!ok, ok ? 'اهتز الجهاز.' : 'المتصفح رفض الاهتزاز (غالباً محتاج تفاعل مباشر).'));
      }
      if (kind === 'share') {
        if (!nav || typeof nav.share !== 'function') return unsupported('المشاركة');
        return nav.share({ title: 'Nexora Lab', text: 'مشروعي على Nexora Lab' })
          .then(function () { return deviceResult(kind, true, 'اتفتحت قائمة المشاركة.'); })
          .catch(function (e) {
            return deviceResult(kind, false, e && e.name === 'AbortError' ? 'لغيت المشاركة بنفسك.' : 'المشاركة فشلت: ' + (e && e.message || e));
          });
      }
      if (kind === 'clipboard') {
        if (!nav || !nav.clipboard || !nav.clipboard.writeText) return unsupported('الحافظة');
        return nav.clipboard.writeText('Nexora Lab').then(function () {
          return deviceResult(kind, true, 'نسخنا «Nexora Lab» في الحافظة. قراءة الحافظة تحتاج إذناً منفصلاً من المتصفح.');
        }).catch(function (e) { return denied('الحافظة', e); });
      }
      return Promise.resolve(deviceResult(kind, false, 'نوع جهاز غير معروف: ' + kind));
    } catch (e) {
      return Promise.resolve(deviceResult(kind, false, 'فشل الطلب: ' + (e && e.message || e)));
    }
  }

  function storageQuota(env) {
    env = env || {};
    var nav = env.navigator || (typeof navigator !== 'undefined' ? navigator : null);
    if (!nav || !nav.storage || !nav.storage.estimate) {
      return Promise.resolve({ ok: false, detailAr: 'المتصفح لا يعرض حصة التخزين هنا.' });
    }
    return nav.storage.estimate().then(function (est) {
      var used = est.usage || 0, quota = est.quota || 0;
      var pct = quota ? Math.round(used / quota * 1000) / 10 : 0;
      return { ok: true, usage: used, quota: quota, percent: pct,
        detailAr: 'مستخدم ' + (used / 1048576).toFixed(1) + 'MB من حوالي ' +
          (quota / 1073741824).toFixed(1) + 'GB (' + pct + '%).' };
    }).catch(function (e) { return { ok: false, detailAr: 'تعذّر قراءة الحصة: ' + (e && e.message || e) }; });
  }

  /* ================= Worker health/config (بلا حساب) ================= */
  var DEFAULT_WORKER_URL = 'https://nexora-api.mohamed-mahmoud-hafez-123-2b8.workers.dev';
  function summarizeWorker(health, config) {
    health = health || {}; config = config || {};
    var limits = health.limits || config.limits || {};
    var scopes = health.githubScopes || (config.github && config.github.scopes) || [];
    return {
      ok: !!health.ok && health.database === 'ok',
      version: health.version || null,
      database: health.database || null,
      githubOAuthConfigured: !!health.githubOAuthConfigured,
      githubScopes: scopes,
      canPushOrPr: scopes.indexOf('repo') > -1 || scopes.indexOf('public_repo') > -1,
      appOrigins: config.appOrigins || [],
      limits: limits,
      detailAr: health.ok
        ? 'الخادم شغال وقاعدة البيانات سليمة. نطاق GitHub الحالي (' + (scopes.join('، ') || 'غير معروف') +
          ') للقراءة والدخول فقط — Push/PR يحتاج صلاحية كتابة يوافق عليها محمد بنفسه.'
        : 'الخادم مش بيرد بصحة سليمة دلوقتي.'
    };
  }
  function workerHealth(opts) {
    opts = opts || {};
    var fetchFn = opts.fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    var base = String(opts.url || DEFAULT_WORKER_URL).replace(/\/+$/, '');
    if (!fetchFn) return Promise.resolve({ ok: false, detailAr: 'لا يوجد fetch في هذه البيئة.' });
    function get(path) {
      return Promise.resolve(fetchFn(base + path, { headers: { Accept: 'application/json' } }))
        .then(function (r) {
          if (!r || !r.ok) throw new Error('HTTP ' + (r && r.status) + ' على ' + path);
          return r.json();
        });
    }
    return Promise.all([get('/health'), get('/config')])
      .then(function (pair) { return summarizeWorker(pair[0], pair[1]); })
      .catch(function (e) {
        return { ok: false, canPushOrPr: false,
          detailAr: 'فحص الخادم فشل: ' + (e && e.message || e) + ' — غالباً النت أو الخادم واقف مؤقتاً.' };
      });
  }

  /* حدود الخدمات الخارجية كما قِيسَت/وُثّقت، لا أرقام تسويقية. */
  var EXTERNAL_LIMITS = [
    { service: 'Nexora Worker (Cloudflare+D1)', state: 'شغال، فُحص /health و/config بلا حساب',
      limits: 'مشروع ≤1.5MB، إجمالي مستخدم ≤25MB، ≤100 مشروع، جلسة 7 أيام (من /health نفسه)' },
    { service: 'Codapi', state: 'شغال لتشغيل Kotlin/Swift وغيرها',
      limits: 'لا يدعم stdin (مُختبَر 2026-12-30: Swift قرأ nil وKotlin علّق حتى timeout)؛ حدود معدل غير معلنة رسمياً' },
    { service: 'Piston العام', state: 'whitelist-only من 2026-02-15 (رد 401 مُختبَر)',
      limits: 'Kotlin 1.8.20 وSwift 5.3.3 موجودتان لكن التنفيذ يحتاج إدراجاً في القائمة البيضاء أو استضافة ذاتية' },
    { service: 'Wandbox', state: 'متقلب من بيئة الفحص (timeout ثم HTTP 500 على list)',
      limits: 'Swift مكسور خادمياً حسب الجرد؛ لا Kotlin؛ حدود غير مضمونة' },
    { service: 'Judge0 CE العام', state: 'حجب Cloudflare لبيئة الفحص (403) ولم نكرر الطلب',
      limits: 'غير مؤكد كخدمة مجانية مستقرة بلا مفتاح' },
    { service: 'GitHub OAuth الحالي', state: 'مُهيأ على Worker',
      limits: 'النطاق read:user+user:email فقط: دخول ومزامنة، لا Push/PR' }
  ];

  /* ================= Kotlin/Swift + stdin بصدق =================
   * لا نسقط stdin بصمت أبداً: إما مزود يدعمه فعلاً أو خطأ عربي واضح.
   * المزود الوحيد المجهز هنا Piston (يدعم stdin في عقده) لكنه حالياً
   * whitelist-only؛ Codapi يعمل بلا stdin فقط. */
  function buildPistonRequest(lang, code, stdin) {
    var map = { kotlin: 'kotlin', swift: 'swift' };
    if (!map[lang]) return null;
    return {
      url: 'https://emkc.org/api/v2/piston/execute',
      body: { language: map[lang], version: '*',
        files: [{ content: String(code || '') }],
        stdin: String(stdin || ''), compile_timeout: 30000, run_timeout: 20000 }
    };
  }
  function parsePistonResponse(status, json) {
    json = json || {};
    if (status === 401 || /whitelist/i.test(String(json.message || ''))) {
      return { ok: false, provider: 'piston', reason: 'whitelist',
        errorAr: 'خدمة Piston العامة بقت للقائمة البيضاء فقط، فما قدرناش نشغّل الكود مع الإدخال. كودك ما اتبعتش لأي مكان تاني.' };
    }
    if (status < 200 || status >= 300) {
      return { ok: false, provider: 'piston', reason: 'http-' + status,
        errorAr: 'خدمة التنفيذ ردت بخطأ HTTP ' + status + '.' };
    }
    var run = json.run || {}, compile = json.compile || {};
    return { ok: run.code === 0, provider: 'piston',
      stdout: String(run.stdout || ''), stderr: String(run.stderr || ''),
      compilerError: compile.code ? String(compile.stderr || compile.output || '') : '',
      exitCode: run.code };
  }
  function runKotlinSwiftStdin(lang, code, stdin, opts) {
    opts = opts || {};
    var fetchFn = opts.fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    var req = buildPistonRequest(lang, code, stdin);
    if (!req) return Promise.resolve({ ok: false, errorAr: 'لغة غير مدعومة هنا: ' + lang });
    if (!fetchFn) return Promise.resolve({ ok: false, errorAr: 'لا يوجد fetch في هذه البيئة.' });
    return Promise.resolve(fetchFn(req.url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body)
    })).then(function (r) {
      return Promise.resolve(r.json()).catch(function () { return {}; })
        .then(function (j) { return parsePistonResponse(r.status, j); });
    }).catch(function (e) {
      return { ok: false, provider: 'piston', reason: 'network',
        errorAr: 'ما وصلناش لخدمة التنفيذ: ' + (e && e.message || e) +
          '. البديل الحالي Codapi يشغّل ' + lang + ' لكن من غير إدخال stdin.' };
    });
  }

  /* ================= عقد Core API للـAI (ليس ملكنا) =================
   * Instinct ينفذ وحدة AI؛ Core يعرّف العقد فقط ويتحقق من شكله.
   * لا مفاتيح هنا، ولا تعديل كود بلا Diff وموافقة محمد. */
  var CORE_AI_CONTRACT = {
    version: 1,
    owner: 'Instinct (AI Engineering) — Core لا ينفذها',
    requiredMethods: ['complete', 'chat', 'explainError'],
    rules: [
      'أي تعديل على كود محمد يرجع Diff ولا يُطبَّق إلا بموافقته الصريحة',
      'الإكمال عند الضغط والاختيار فقط، لا إدخال تلقائي',
      'المحلي يُوسم محلياً والسحابي يُوسم سحابياً مع حدوده المجانية بصدق',
      'لا أسرار في المتصفح؛ المفاتيح BYOK بموافقة أو عبر Worker',
      'أخطاء الشبكة/الحصة تظهر بالعربي مع زر إعادة، لا فشل صامت'
    ],
    completeSignature: 'complete({language, code, cursor, fileName}) -> Promise<{suggestions:[{text,detail,source}]}>',
    chatSignature: 'chat({messages, projectContext}) -> Promise<{text, diff?}>',
    explainErrorSignature: 'explainError({language, code, error}) -> Promise<{explanationAr, hintOnly:true}>'
  };
  function validateAiProvider(provider) {
    var missing = CORE_AI_CONTRACT.requiredMethods.filter(function (m) {
      return !provider || typeof provider[m] !== 'function';
    });
    return { ok: missing.length === 0, missing: missing,
      detailAr: missing.length
        ? 'مزود AI ناقص: ' + missing.join('، ') + ' (دي مسؤولية وحدة AI، Core جهّز العقد فقط).'
        : 'مزود AI مطابق لعقد Core.' };
  }

  /* ================= واجهة اللوحة ================= */
  function btnStyle() { return 'min-height:40px;margin:4px 4px 4px 0'; }
  function items() {
    return [
      { id: 'py-libs', title: 'مكتبات Python: ايه المحلي وايه اللي من النت', run: function (ctx) {
        var rows = LIBRARIES.map(function (l) {
          return '<tr><td dir="ltr" style="padding:6px">' + esc(l.imp) + (l.version ? ' ' + esc(l.version) : '') +
            '</td><td style="padding:6px">' + esc(l.ar) + '</td><td style="padding:6px">' +
            esc(libraryStatusAr(l)) + '</td></tr>';
        }).join('');
        var body = ctx.openPanel('مكتبات Python بصدق',
          '<p style="line-height:1.9">المحلي يشتغل أوفلاين بعد أول زيارة. الثقيل بيتحمّل أول مرة من مرايا Pyodide على النت ثم يتخزن في المتصفح. طبقة التوافق ليست المكتبة الأصلية.</p>' +
          '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">' + rows + '</table></div>' +
          '<div id="nxPyHardLibOut"></div>');
        var out = body.querySelector('#nxPyHardLibOut');
        var b = document.createElement('button');
        b.className = 'btn primary'; b.style.cssText = btnStyle();
        b.textContent = 'افحص العجلات المحلية (openpyxl/xlsxwriter/plotly)';
        b.onclick = function () {
          b.disabled = true; out.innerHTML = '<p>بنفحص…</p>';
          var files = ['openpyxl-3.1.5-py2.py3-none-any.whl', 'et_xmlfile-2.0.0-py3-none-any.whl',
            'xlsxwriter-3.3.7-py3-none-any.whl', 'plotly-7.3.0-py3-none-any.whl'];
          var base = (typeof window !== 'undefined' && window.NX_LOCAL_ASSET_BASE) || 'assets/pyodide/';
          Promise.all(files.map(function (f) { return resolveWheel(f, { localBase: base }); }))
            .then(function (res) {
              b.disabled = false;
              out.innerHTML = res.map(function (r) {
                return '<p dir="ltr" style="text-align:left">' + (r.ok ? '✓ ' : '✗ ') + esc(r.file) +
                  (r.ok ? ' — ' + r.from + '، ' + Math.round(r.bytes / 1024) + 'KB' : '') + '</p>' +
                  (r.ok ? '' : '<p>' + esc(r.errorAr) + '</p>');
              }).join('');
              res.filter(function (r) { return !r.ok; }).forEach(function (r) {
                renderLoadError(out, r.file, 'all-failed', function () { b.onclick(); });
              });
            });
        };
        out.appendChild(b);
      } },
      { id: 'py-pgzero', title: 'Pygame Zero: حوّل ملفي الحالي', run: function (ctx) {
        var f = ctx.file && ctx.file();
        var code = f ? (f.content || f.code || '') : '';
        if (!code || !detectPgZero(code)) {
          ctx.openPanel('Pygame Zero', '<p style="line-height:1.9">الملف الحالي مش شكله Pygame Zero (محتاج WIDTH/HEIGHT ودالة draw وupdate، أو import pgzrun). افتح ملف pgzero وجرّب تاني يا بشمهندس.</p>');
          return;
        }
        var wrapped = wrapPgZeroCode(code);
        var body = ctx.openPanel('Pygame Zero — طبقة توافق',
          '<p style="line-height:1.9">دي طبقة توافق فوق Pygame الموجودة: draw/update/on_key_down/on_mouse_down وActor وscreen وclock. الصوت صامت موسوم (لا صوت حقيقي). التحويل بيضيف الطبقة فوق كودك من غير ما يمس منطق لعبتك.</p>' +
          '<div id="nxPgOut"></div>');
        var out = body.querySelector('#nxPgOut');
        var b = document.createElement('button');
        b.className = 'btn primary'; b.style.cssText = btnStyle();
        b.textContent = 'طبّق التحويل على الملف الحالي';
        b.onclick = function () {
          if (ctx.setCode && ctx.setCode(wrapped)) ctx.toast('اتحوّل الملف لطبقة Pygame Zero يا بشمهندس');
          else ctx.toast('ما قدرناش نكتب في الملف الحالي');
        };
        out.appendChild(b);
      } },
      { id: 'device-perms', title: 'أذونات الجهاز (كاميرا/مايك/موقع…)', run: function (ctx) {
        var body = ctx.openPanel('أذونات الجهاز',
          '<p style="line-height:1.9">مفيش إذن بيُطلب لوحده؛ كل زر بيطلب إذنه عند ضغطك بس، والنتيجة بتظهر بصدق حتى لو الجهاز مش مدعوم. الكاميرا/المايك بيتقفلوا فوراً بعد الفحص.</p><div id="nxDevBtns"></div><div id="nxDevOut" role="status"></div>');
        var wrap = body.querySelector('#nxDevBtns'), out = body.querySelector('#nxDevOut');
        DEVICE_KINDS.forEach(function (k) {
          var b = document.createElement('button');
          b.className = 'btn'; b.style.cssText = btnStyle(); b.textContent = k.ar;
          b.onclick = function () {
            b.disabled = true; out.innerHTML = '<p>بنطلب إذن ' + esc(k.ar) + '…</p>';
            requestDevice(k.id).then(function (r) {
              b.disabled = false;
              out.innerHTML = '<p style="line-height:1.9">' + (r.ok ? '✓ ' : '✗ ') + esc(r.detailAr) + '</p>';
            });
          };
          wrap.appendChild(b);
        });
        var q = document.createElement('button');
        q.className = 'btn'; q.style.cssText = btnStyle(); q.textContent = 'حصة التخزين';
        q.onclick = function () {
          storageQuota().then(function (r) { out.innerHTML = '<p>' + esc(r.detailAr) + '</p>'; });
        };
        wrap.appendChild(q);
      } },
      { id: 'worker-quota', title: 'الخادم وحدود الخدمات الخارجية', run: function (ctx) {
        var rows = EXTERNAL_LIMITS.map(function (s) {
          return '<p style="line-height:1.9"><b>' + esc(s.service) + '</b> — ' + esc(s.state) +
            '<br><span style="opacity:.85">' + esc(s.limits) + '</span></p>';
        }).join('');
        var body = ctx.openPanel('الخادم والحدود',
          '<div id="nxWorkerOut"><p>لسه ما فحصناش الخادم في الجلسة دي.</p></div>' + rows);
        var out = body.querySelector('#nxWorkerOut');
        var b = document.createElement('button');
        b.className = 'btn primary'; b.style.cssText = btnStyle();
        b.textContent = 'افحص الخادم دلوقتي (من غير حساب)';
        b.onclick = function () {
          b.disabled = true; out.innerHTML = '<p>بنفحص /health و/config…</p>';
          workerHealth().then(function (r) {
            b.disabled = false;
            out.innerHTML = '<p style="line-height:1.9">' + (r.ok ? '✓ ' : '✗ ') + esc(r.detailAr) + '</p>' +
              (r.appOrigins && r.appOrigins.length
                ? '<p dir="ltr" style="text-align:left;font-size:12px">origins: ' + esc(r.appOrigins.join(' · ')) + '</p>' : '');
          });
        };
        out.appendChild(b);
      } },
      { id: 'kt-swift-stdin', title: 'Kotlin/Swift مع إدخال stdin — الحقيقة', run: function (ctx) {
        ctx.openPanel('Kotlin/Swift وstdin',
          '<p style="line-height:1.9">التشغيل الحالي عبر Codapi شغال لكنه <b>بيتجاهل stdin</b> (اتختبر فعلياً: Swift قرأت nil وKotlin علّقت). ' +
          'البديل المجاني Piston يدعم stdin في عقده لكنه بقى <b>للقائمة البيضاء فقط</b> من فبراير 2026 ورد علينا 401. ' +
          'عشان كده مش هنسقط إدخالك بصمت: لو كودك بيقرأ إدخال، هنقولك بصراحة بدل ما يطلع خطأ غامض. ' +
          'الحل الدائم: إدراج في قائمة Piston البيضاء أو Backend مجاني بحدود صريحة ينشره Instinct بموافقتك.</p>');
      } }
    ];
  }

  var api = {
    CDN_MIRRORS: CDN_MIRRORS, LIBRARIES: LIBRARIES,
    libraryStatusAr: libraryStatusAr, planLibraryLoad: planLibraryLoad,
    isZipBuffer: isZipBuffer, resolveWheel: resolveWheel,
    arabicLoadError: arabicLoadError, renderLoadError: renderLoadError,
    PGZERO_PYTHON_SOURCE: PGZERO_PYTHON_SOURCE, detectPgZero: detectPgZero,
    wrapPgZeroCode: wrapPgZeroCode,
    CTK_PRESENT: CTK_PRESENT, CTK_GAPS_FILLED: CTK_GAPS_FILLED,
    CTK_NOT_NATIVE: CTK_NOT_NATIVE, CTK_EXTRAS_PYTHON_SOURCE: CTK_EXTRAS_PYTHON_SOURCE,
    DEVICE_KINDS: DEVICE_KINDS, requestDevice: requestDevice,
    storageQuota: storageQuota,
    DEFAULT_WORKER_URL: DEFAULT_WORKER_URL, summarizeWorker: summarizeWorker,
    workerHealth: workerHealth, EXTERNAL_LIMITS: EXTERNAL_LIMITS,
    buildPistonRequest: buildPistonRequest, parsePistonResponse: parsePistonResponse,
    runKotlinSwiftStdin: runKotlinSwiftStdin,
    CORE_AI_CONTRACT: CORE_AI_CONTRACT, validateAiProvider: validateAiProvider,
    items: items
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') {
    window.NXComplete = window.NXComplete || { modules: [] };
    if (!Array.isArray(window.NXComplete.modules)) window.NXComplete.modules = [];
    if (!window.NXComplete.modules.some(function (m) { return m.id === 'python-hard'; })) {
      window.NXComplete.modules.push({ id: 'python-hard', title: 'مكتبات Python والبنود الصعبة', items: items() });
    }
    window.NXCompletePythonHard = api;
  }
})();

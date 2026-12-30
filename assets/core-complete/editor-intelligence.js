/*
 * Nexora Lab — Core IDE: Editor Intelligence
 * وحدة معزولة: Emmet، تنسيق، استخراج، بحث، رموز، مشاكل، Snippets، إعدادات Monaco.
 * لا شبكة، لا أسرار، لا لمس لوحدات AI. الدوال النقية مُصدَّرة للاختبار في Node.
 */
(function () {
  'use strict';

  /* ================= أدوات عامة ================= */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function langFromName(name) {
    var ext = String(name || '').split('.').pop().toLowerCase();
    var map = {
      py: 'python', js: 'javascript', mjs: 'javascript', cjs: 'javascript',
      ts: 'typescript', tsx: 'typescript', jsx: 'javascript', java: 'java',
      cpp: 'cpp', cc: 'cpp', cxx: 'cpp', hpp: 'cpp', c: 'c', h: 'c',
      cs: 'csharp', php: 'php', go: 'go', rs: 'rust', kt: 'kotlin', kts: 'kotlin',
      swift: 'swift', html: 'html', htm: 'html', css: 'css', json: 'json', md: 'markdown'
    };
    return map[ext] || ext || 'plaintext';
  }
  function normalizeLang(lang, name) {
    var l = String(lang || '').toLowerCase();
    var alias = { py: 'python', js: 'javascript', ts: 'typescript', 'c++': 'cpp', 'c#': 'csharp', rs: 'rust', kt: 'kotlin', golang: 'go' };
    if (alias[l]) return alias[l];
    if (l && l !== 'plaintext') return l;
    return langFromName(name);
  }
  var BRACE_LANGS = ['java', 'cpp', 'c', 'csharp', 'php', 'go', 'rust', 'kotlin', 'swift', 'javascript', 'typescript', 'css'];

  /* إخفاء السلاسل والتعليقات مع الحفاظ على الطول والأسطر (للتحليل الآمن) */
  function maskStringsComments(code, lang) {
    var out = String(code).split('');
    var i = 0, n = out.length;
    function blank(a, b) { for (var k = a; k < b && k < n; k++) if (out[k] !== '\n') out[k] = ' '; }
    while (i < n) {
      var c = code[i], c2 = code[i + 1] || '';
      if (lang === 'python' && c === '#') { var e = code.indexOf('\n', i); if (e < 0) e = n; blank(i, e); i = e; continue; }
      if (c === '/' && c2 === '/') { var e2 = code.indexOf('\n', i); if (e2 < 0) e2 = n; blank(i, e2); i = e2; continue; }
      if (c === '/' && c2 === '*') { var e3 = code.indexOf('*/', i + 2); e3 = e3 < 0 ? n : e3 + 2; blank(i, e3); i = e3; continue; }
      if (lang === 'python' && (code.substr(i, 3) === '"""' || code.substr(i, 3) === "'''")) {
        var q = code.substr(i, 3), e4 = code.indexOf(q, i + 3); e4 = e4 < 0 ? n : e4 + 3; blank(i, e4); i = e4; continue;
      }
      if (c === '"' || c === "'" || c === '`') {
        var j = i + 1;
        while (j < n) {
          if (code[j] === '\\') { j += 2; continue; }
          if (code[j] === c) { j++; break; }
          if (code[j] === '\n' && c !== '`') break;
          j++;
        }
        blank(i, j); i = j; continue;
      }
      i++;
    }
    return out.join('');
  }

  /* ================= Emmet ================= */
  var VOID_TAGS = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1 };
  var IMPLICIT = { ul: 'li', ol: 'li', table: 'tr', thead: 'tr', tbody: 'tr', tfoot: 'tr', tr: 'td', select: 'option', optgroup: 'option', dl: 'dt' };

  function expandEmmet(abbr) {
    var src = String(abbr || '').trim();
    if (!src) throw new Error('اختصار Emmet فارغ');
    var pos = 0;
    function peek() { return src[pos] || ''; }
    function parseNumber() {
      var m = /^\d+/.exec(src.slice(pos));
      if (!m) return null;
      pos += m[0].length; return parseInt(m[0], 10);
    }
    function parseElement() {
      var node = { tag: null, id: null, classes: [], attrs: [], text: null, children: [], repeat: 1, group: false, parent: null };
      if (peek() === '(') {
        pos++;
        node.group = true;
        node.children = parseList(')');
        if (peek() !== ')') throw new Error('قوس مجموعة غير مغلق في Emmet عند الموضع ' + pos);
        pos++;
      } else {
        var tm = /^[a-zA-Z][a-zA-Z0-9-]*/.exec(src.slice(pos));
        if (tm) { node.tag = tm[0].toLowerCase(); pos += tm[0].length; }
        var guard = 0;
        while (pos < src.length && guard++ < 100) {
          var c = peek();
          if (c === '.' || c === '#') {
            pos++;
            var nm = /^[a-zA-Z0-9_$-]+/.exec(src.slice(pos));
            if (!nm) throw new Error('اسم ' + (c === '.' ? 'كلاس' : 'id') + ' مفقود في Emmet');
            pos += nm[0].length;
            if (c === '.') node.classes.push(nm[0]); else node.id = nm[0];
          } else if (c === '[') {
            pos++;
            while (pos < src.length && peek() !== ']') {
              while (peek() === ' ') pos++;
              if (peek() === ']') break;
              var am = /^[a-zA-Z_:][a-zA-Z0-9_:.-]*/.exec(src.slice(pos));
              if (!am) throw new Error('سمة غير صالحة في Emmet عند الموضع ' + pos);
              pos += am[0].length;
              var val = '';
              if (peek() === '=') {
                pos++;
                if (peek() === '"' || peek() === "'") {
                  var q = src[pos++], start = pos;
                  while (pos < src.length && src[pos] !== q) pos++;
                  val = src.slice(start, pos); if (peek() === q) pos++;
                } else {
                  var vm = /^[^\s\]]+/.exec(src.slice(pos));
                  val = vm ? vm[0] : ''; pos += val.length;
                }
              }
              node.attrs.push([am[0], val]);
              while (peek() === ' ') pos++;
            }
            if (peek() !== ']') throw new Error('قوس سمات غير مغلق في Emmet');
            pos++;
          } else if (c === '{') {
            pos++;
            var depth = 1, tstart = pos;
            while (pos < src.length && depth > 0) {
              if (src[pos] === '{') depth++;
              else if (src[pos] === '}') { depth--; if (depth === 0) break; }
              pos++;
            }
            if (depth !== 0) throw new Error('نص {} غير مغلق في Emmet');
            node.text = src.slice(tstart, pos);
            pos++;
          } else break;
        }
        if (!node.tag && !node.id && !node.classes.length && !node.attrs.length && node.text == null) {
          throw new Error('عنصر Emmet غير صالح عند الموضع ' + pos + ': ' + src.slice(pos, pos + 12));
        }
      }
      if (peek() === '*') {
        pos++;
        var rep = parseNumber();
        if (rep == null || rep < 1 || rep > 1000) throw new Error('عدد تكرار Emmet غير صالح (1..1000)');
        node.repeat = rep;
      }
      if (peek() === '{' && !node.group) { // نص بعد التكرار: li*3{Item $}
        pos++;
        var d2 = 1, ts2 = pos;
        while (pos < src.length && d2 > 0) {
          if (src[pos] === '{') d2++;
          else if (src[pos] === '}') { d2--; if (d2 === 0) break; }
          pos++;
        }
        if (d2 !== 0) throw new Error('نص {} غير مغلق في Emmet');
        node.text = src.slice(ts2, pos);
        pos++;
      }
      return node;
    }
    function parseList(stop) {
      var root = { tag: null, children: [], group: true, repeat: 1, parent: null };
      var current = root, last = null;
      function add(node) {
        node.parent = current;
        if (!node.tag && !node.group && node.text == null) {
          node.tag = (current.tag && IMPLICIT[current.tag]) || 'div';
        }
        current.children.push(node);
        last = node;
      }
      add(parseElement());
      while (pos < src.length && peek() !== stop) {
        var op = peek();
        if (op === '>') {
          pos++;
          if (!last) throw new Error('> بلا عنصر قبلها في Emmet');
          current = last;
          add(parseElement());
        } else if (op === '+') {
          pos++;
          add(parseElement());
        } else if (op === '^') {
          var ups = 0;
          while (peek() === '^') { ups++; pos++; }
          for (var u = 0; u < ups; u++) if (current.parent) current = current.parent;
          add(parseElement());
        } else {
          throw new Error('حرف غير متوقع في Emmet عند الموضع ' + pos + ': ' + op);
        }
      }
      root.children.forEach(function (ch) { ch.parent = null; });
      return root.children;
    }
    var tree = parseList('');
    if (pos < src.length) throw new Error('بقايا غير مفهومة في Emmet: ' + src.slice(pos));

    function numberize(str, ctx) {
      return String(str).replace(/(\$+)(@(-?\d*))?/g, function (m, dollars, at, spec) {
        var idx = ctx.index, total = ctx.total;
        var val;
        if (spec != null && spec !== '') {
          var num = parseInt(spec, 10);
          val = num < 0 ? (total + num + 1 - (idx - 1)) : (num + idx - 1);
          if (spec === '-0' || spec === '-') val = total - idx + 1;
        } else if (at === '@-') val = total - idx + 1;
        else val = idx;
        var s = String(val);
        while (s.length < dollars.length) s = '0' + s;
        return s;
      });
    }
    function defaultAttrs(node) {
      var has = {};
      node.attrs.forEach(function (a) { has[a[0]] = 1; });
      var extra = [];
      if (node.tag === 'a' && !has.href) extra.push(['href', '']);
      if (node.tag === 'img') { if (!has.src) extra.push(['src', '']); if (!has.alt) extra.push(['alt', '']); }
      if (node.tag === 'input' && !has.type) extra.push(['type', 'text']);
      if (node.tag === 'link') { if (!has.rel) extra.push(['rel', 'stylesheet']); if (!has.href) extra.push(['href', '']); }
      if (node.tag === 'script' && !has.src) extra.push(['src', '']);
      if (node.tag === 'form' && !has.action) extra.push(['action', '']);
      return extra;
    }
    function render(node, depth, ctx) {
      var lines = [];
      var pad = new Array(depth + 1).join('  ');
      for (var r = 1; r <= node.repeat; r++) {
        var myCtx = node.repeat > 1 ? { index: r, total: node.repeat } : ctx;
        if (node.group) {
          node.children.forEach(function (ch) { lines = lines.concat(render(ch, depth, myCtx)); });
          continue;
        }
        if (!node.tag) { // عقدة نص فقط
          lines.push(pad + numberize(node.text || '', myCtx));
          continue;
        }
        var attrs = '';
        if (node.id) attrs += ' id="' + esc(numberize(node.id, myCtx)) + '"';
        if (node.classes.length) attrs += ' class="' + esc(node.classes.map(function (c) { return numberize(c, myCtx); }).join(' ')) + '"';
        node.attrs.concat(defaultAttrs(node)).forEach(function (a) {
          attrs += ' ' + a[0] + '="' + esc(numberize(a[1], myCtx)) + '"';
        });
        if (VOID_TAGS[node.tag]) { lines.push(pad + '<' + node.tag + attrs + '>'); continue; }
        var text = node.text != null ? numberize(node.text, myCtx) : null;
        if (!node.children.length) {
          lines.push(pad + '<' + node.tag + attrs + '>' + (text != null ? esc(text) : '') + '</' + node.tag + '>');
        } else {
          lines.push(pad + '<' + node.tag + attrs + '>');
          if (text != null && text !== '') lines.push(pad + '  ' + esc(text));
          node.children.forEach(function (ch) { lines = lines.concat(render(ch, depth + 1, myCtx)); });
          lines.push(pad + '</' + node.tag + '>');
        }
      }
      return lines;
    }
    var out = [];
    tree.forEach(function (n) { out = out.concat(render(n, 0, { index: 1, total: 1 })); });
    return out.join('\n');
  }

  /* ================= منسق الأقواس ================= */
  function tokenizeBraces(code, lang) {
    var tokens = [], i = 0, n = code.length;
    var prevSignificant = '';
    while (i < n) {
      var c = code[i], c2 = code[i + 1] || '';
      if (c === '\n' || c === ' ' || c === '\t' || c === '\r') {
        var j = i, newlines = 0;
        while (j < n && /\s/.test(code[j])) { if (code[j] === '\n') newlines++; j++; }
        tokens.push({ type: 'ws', value: code.slice(i, j), newlines: newlines });
        i = j; continue;
      }
      if (c === '/' && c2 === '/') {
        var e = code.indexOf('\n', i); if (e < 0) e = n;
        tokens.push({ type: 'comment', value: code.slice(i, e).trim() }); prevSignificant = 'comment'; i = e; continue;
      }
      if (c === '/' && c2 === '*') {
        var e2 = code.indexOf('*/', i + 2); e2 = e2 < 0 ? n : e2 + 2;
        tokens.push({ type: 'comment', value: code.slice(i, e2) }); prevSignificant = 'comment'; i = e2; continue;
      }
      if (lang === 'php' && c === '#') {
        var e3 = code.indexOf('\n', i); if (e3 < 0) e3 = n;
        tokens.push({ type: 'comment', value: code.slice(i, e3).trim() }); i = e3; continue;
      }
      if (c === '#' && (i === 0 || code[i - 1] === '\n')) { // preprocessor C/C++
        var e4 = code.indexOf('\n', i); if (e4 < 0) e4 = n;
        tokens.push({ type: 'preproc', value: code.slice(i, e4).trim() }); prevSignificant = 'preproc'; i = e4; continue;
      }
      if (c === '"' || c === "'" || c === '`') {
        // سلاسل خام في C++/Rust تقريباً: R"(...)" يعالج ككلمة + سلسلة
        var k = i + 1;
        while (k < n) {
          if (code[k] === '\\') { k += 2; continue; }
          if (code[k] === c) { k++; break; }
          if (code[k] === '\n' && c !== '`') break;
          k++;
        }
        tokens.push({ type: 'string', value: code.slice(i, k) }); prevSignificant = 'string'; i = k; continue;
      }
      if (c === '/' && (lang === 'javascript' || lang === 'typescript') &&
          ['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', ';', 'return'].indexOf(prevSignificant) >= 0) {
        var r = i + 1, inClass = false, ok = false;
        while (r < n && code[r] !== '\n') {
          if (code[r] === '\\') { r += 2; continue; }
          if (code[r] === '[') inClass = true;
          else if (code[r] === ']') inClass = false;
          else if (code[r] === '/' && !inClass) { ok = true; r++; break; }
          r++;
        }
        if (ok) {
          while (r < n && /[a-z]/i.test(code[r])) r++;
          tokens.push({ type: 'string', value: code.slice(i, r) }); prevSignificant = 'string'; i = r; continue;
        }
      }
      var wm = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(code.slice(i)) || /^[0-9][A-Za-z0-9_.]*/.exec(code.slice(i));
      if (wm) { tokens.push({ type: 'word', value: wm[0] }); prevSignificant = wm[0]; i += wm[0].length; continue; }
      var pm = /^(===|!==|==|!=|<=|>=|&&|\|\||\+\+|--|\+=|-=|\*=|\/=|%=|=>|->|::|\.\.\.|\?\.|\?\?|<<|>>)/.exec(code.slice(i));
      var val = pm ? pm[0] : c;
      tokens.push({ type: 'punct', value: val }); prevSignificant = val; i += val.length;
    }
    return tokens;
  }

  function formatBraces(code, lang, indentSize) {
    lang = normalizeLang(lang);
    if (BRACE_LANGS.indexOf(lang) < 0) return String(code);
    var unit = new Array((indentSize || 4) + 1).join(' ');
    var tokens = tokenizeBraces(String(code), lang);
    var lines = [], cur = '', indent = 0, paren = 0, bracket = 0;
    var pendingBlank = false;
    function flush() {
      if (cur.trim() !== '') lines.push(cur.replace(/\s+$/, ''));
      cur = '';
    }
    function startLine(level) {
      flush();
      if (pendingBlank && lines.length && lines[lines.length - 1] !== '') lines.push('');
      pendingBlank = false;
      var lv = Math.max(0, level == null ? indent : level);
      cur = new Array(lv + 1).join(unit);
    }
    function ensureSpace() { if (cur && !/\s$/.test(cur) && !/[(]$/.test(cur)) cur += ' '; }
    var prev = null;
    for (var ti = 0; ti < tokens.length; ti++) {
      var t = tokens[ti];
      if (t.type === 'ws') { if (t.newlines >= 2) pendingBlank = true; continue; }
      var v = t.value;
      if (t.type === 'preproc') { startLine(0); cur += v; flush(); prev = t; continue; }
      if (v === '}') {
        indent = Math.max(0, indent - 1);
        // انظر للأمام: else/catch/finally/while تلتصق
        var nxt = null;
        for (var q = ti + 1; q < tokens.length; q++) if (tokens[q].type !== 'ws') { nxt = tokens[q]; break; }
        startLine(indent); cur += '}';
        if (nxt && (nxt.value === 'else' || nxt.value === 'catch' || nxt.value === 'finally' ||
            (nxt.value === 'while' && prev && prev.value !== ';'))) {
          cur += ' ';
        } else if (nxt && (nxt.value === ';' || nxt.value === ',' || nxt.value === ')' || nxt.value === ']')) {
          // تلتصق باللاحقة
        } else flush();
        prev = t; continue;
      }
      if (v === '{') {
        if (cur.trim() === '') startLine(indent);
        else ensureSpace();
        cur += '{'; indent++; flush(); prev = t; continue;
      }
      if (cur === '') {
        var lvl = indent;
        if (/^(public|private|protected|case|default)\b/.test(v) && indent > 0 &&
            (v === 'case' || v === 'default' || lang === 'cpp' || lang === 'csharp')) lvl = indent - 1;
        startLine(lvl);
      }
      if (v === '(') paren++;
      if (v === ')') paren = Math.max(0, paren - 1);
      if (v === '[') bracket++;
      if (v === ']') bracket = Math.max(0, bracket - 1);
      var noSpaceBefore = [')', ']', ';', ',', '.', '::', '?.', '++', '--', '(', '['].indexOf(v) >= 0;
      if (v === '(' && prev && /^(if|for|while|switch|catch|return|sizeof)$/.test(prev.value)) noSpaceBefore = false;
      if (v === '[' && prev && (prev.type === 'word' || prev.value === ']' || prev.value === ')')) noSpaceBefore = true;
      else if (v === '[') noSpaceBefore = false;
      if (prev && (prev.value === '(' || prev.value === '[' || prev.value === '.' || prev.value === '::' || prev.value === '?.')) noSpaceBefore = true;
      if (!noSpaceBefore && cur.trim() !== '') ensureSpace();
      cur += v;
      if (v === ';' && paren === 0) flush();
      else if (t.type === 'comment' && v.indexOf('//') === 0) flush();
      else if (v === ':' && /^(case|default|public|private|protected)$/.test(lines.length || cur ? (cur.trim().split(/\s/)[0]) : '')) flush();
      prev = t;
    }
    flush();
    return lines.join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
  }

  /* ================= استخراج دالة/متغير ================= */
  var PY_KEYWORDS = ('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield print len range str int float bool list dict set tuple type isinstance enumerate zip map filter sum min max abs round sorted reversed open input super self cls').split(' ');
  var JS_KEYWORDS = ('break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield async await of static get set console Math JSON Object Array String Number Boolean Promise Error undefined NaN parseInt parseFloat isNaN require module process').split(' ');

  function identifiersIn(masked) {
    var ids = [], re = /[A-Za-z_$][A-Za-z0-9_$]*/g, m;
    while ((m = re.exec(masked))) {
      var before = masked.slice(Math.max(0, m.index - 1), m.index);
      if (before === '.') continue; // خاصية لا متغير حر
      ids.push(m[0]);
    }
    return ids;
  }
  function assignedNames(masked, lang) {
    var set = {}, m;
    var re1 = /(?:^|[\n;{,]\s*)(?:const|let|var)?\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*(?:\+=|-=|\*=|\/=|=(?![=>]))/gm;
    while ((m = re1.exec(masked))) set[m[1]] = 1;
    var re2 = /\b(?:def|function|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
    while ((m = re2.exec(masked))) set[m[1]] = 1;
    var re3 = /\bfor\s*\(?\s*(?:const|let|var)?\s*([A-Za-z_$][A-Za-z0-9_$]*)\s+(?:in|of)\b/g;
    while ((m = re3.exec(masked))) set[m[1]] = 1;
    var re4 = /\(([^()]*)\)\s*(?:=>|:)/g; // معاملات تقريبية
    while ((m = re4.exec(masked))) {
      m[1].split(',').forEach(function (p) {
        var pm = /([A-Za-z_$][A-Za-z0-9_$]*)/.exec(p.trim());
        if (pm && lang !== 'python') set[pm[1]] = 1;
      });
    }
    if (lang === 'python') {
      var re5 = /^\s*for\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\b/gm;
      while ((m = re5.exec(masked))) set[m[1]] = 1;
      var re6 = /\bimport\s+([A-Za-z_][A-Za-z0-9_]*)/g;
      while ((m = re6.exec(masked))) set[m[1]] = 1;
    }
    return set;
  }
  function dedentLines(lines) {
    var min = Infinity;
    lines.forEach(function (l) { if (l.trim()) min = Math.min(min, /^[ \t]*/.exec(l)[0].length); });
    if (!isFinite(min)) min = 0;
    return { indent: min, lines: lines.map(function (l) { return l.slice(min); }) };
  }

  function extractFunction(code, lang, startLine, endLine, name) {
    lang = normalizeLang(lang);
    if (lang !== 'python' && lang !== 'javascript' && lang !== 'typescript') {
      throw new Error('استخراج دالة مدعوم حالياً لـ Python وJavaScript/TypeScript فقط، لا ' + lang);
    }
    name = name || 'extracted';
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) throw new Error('اسم دالة غير صالح: ' + name);
    var lines = String(code).split('\n');
    startLine = Math.max(1, startLine); endLine = Math.min(lines.length, endLine);
    if (endLine < startLine) throw new Error('نطاق استخراج غير صالح');
    var block = lines.slice(startLine - 1, endLine);
    if (!block.join('').trim()) throw new Error('النطاق المحدد فارغ');
    var before = lines.slice(0, startLine - 1).join('\n');
    var after = lines.slice(endLine).join('\n');
    var maskedBlock = maskStringsComments(block.join('\n'), lang);
    var keywords = lang === 'python' ? PY_KEYWORDS : JS_KEYWORDS;
    var localAssigned = assignedNames(maskedBlock, lang);
    var beforeAssigned = assignedNames(maskStringsComments(before, lang), lang);
    var used = identifiersIn(maskedBlock);
    var params = [];
    used.forEach(function (id) {
      if (keywords.indexOf(id) >= 0 || id === name) return;
      if (localAssigned[id]) return;
      if (params.indexOf(id) < 0) params.push(id);
    });
    // متغيرات تُرجع: عُيّنت داخل الكتلة وتُستخدم بعدها
    var afterIds = identifiersIn(maskStringsComments(after, lang));
    var returns = Object.keys(localAssigned).filter(function (id) {
      return afterIds.indexOf(id) >= 0 && keywords.indexOf(id) < 0;
    });
    var dd = dedentLines(block);
    var pad = new Array(dd.indent + 1).join(' ');
    var bodyPad = lang === 'python' ? '    ' : '  ';
    var fnLines, callLine;
    if (lang === 'python') {
      fnLines = [pad + 'def ' + name + '(' + params.join(', ') + '):'];
      dd.lines.forEach(function (l) { fnLines.push(l.trim() ? pad + bodyPad + l : ''); });
      if (returns.length) fnLines.push(pad + bodyPad + 'return ' + returns.join(', '));
      callLine = pad + (returns.length ? returns.join(', ') + ' = ' : '') + name + '(' + params.join(', ') + ')';
    } else {
      fnLines = [pad + 'function ' + name + '(' + params.join(', ') + ') {'];
      dd.lines.forEach(function (l) { fnLines.push(l.trim() ? pad + bodyPad + l : ''); });
      if (returns.length === 1) fnLines.push(pad + bodyPad + 'return ' + returns[0] + ';');
      else if (returns.length > 1) fnLines.push(pad + bodyPad + 'return { ' + returns.join(', ') + ' };');
      fnLines.push(pad + '}');
      if (returns.length === 1) callLine = pad + 'const ' + returns[0] + ' = ' + name + '(' + params.join(', ') + ');';
      else if (returns.length > 1) callLine = pad + 'const { ' + returns.join(', ') + ' } = ' + name + '(' + params.join(', ') + ');';
      else callLine = pad + name + '(' + params.join(', ') + ');';
    }
    var newLines = lines.slice(0, startLine - 1).concat(fnLines, [callLine], lines.slice(endLine));
    return {
      code: newLines.join('\n'), functionCode: fnLines.join('\n'), call: callLine,
      params: params, returns: returns,
      note: 'تحليل أسماء حرة بسيط: المعاملات هي الأسماء المستخدمة داخل الكتلة وغير المعيّنة فيها' +
        (params.some(function (p) { return !beforeAssigned[p]; }) ? ' (بعضها غير معيّن قبل الكتلة — راجعه)' : '')
    };
  }

  function extractVariable(code, lang, expression, name) {
    lang = normalizeLang(lang);
    name = name || 'value';
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) throw new Error('اسم متغير غير صالح: ' + name);
    expression = String(expression || '').trim();
    if (!expression) throw new Error('تعبير فارغ');
    var lines = String(code).split('\n');
    var firstLine = -1, count = 0;
    lines.forEach(function (l, i) {
      var idx = l.indexOf(expression);
      while (idx >= 0) { if (firstLine < 0) firstLine = i; count++; idx = l.indexOf(expression, idx + expression.length); }
    });
    if (firstLine < 0) throw new Error('التعبير غير موجود في الكود: ' + expression);
    var indent = /^[ \t]*/.exec(lines[firstLine])[0];
    var decl = lang === 'python' ? indent + name + ' = ' + expression
      : indent + 'const ' + name + ' = ' + expression + ';';
    var out = lines.map(function (l, i) {
      return i >= firstLine ? l.split(expression).join(name) : l;
    });
    out.splice(firstLine, 0, decl);
    return { code: out.join('\n'), declaration: decl, occurrences: count };
  }

  /* ================= Linked editing (HTML) ================= */
  function linkedEditingRanges(html, offset) {
    html = String(html);
    var re = /<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
    var stack = [], pairs = [], m;
    while ((m = re.exec(html))) {
      var full = m[0], tag = m[1].toLowerCase();
      var isClose = full[1] === '/', selfClose = m[3] === '/' || VOID_TAGS[tag];
      var nameStart = m.index + (isClose ? 2 : 1);
      var entry = { tag: tag, start: nameStart, end: nameStart + m[1].length, tagStart: m.index, tagEnd: m.index + full.length };
      if (isClose) {
        for (var s = stack.length - 1; s >= 0; s--) {
          if (stack[s].tag === tag) {
            pairs.push({ tag: tag, open: stack[s], close: entry });
            stack.length = s;
            break;
          }
        }
      } else if (!selfClose) stack.push(entry);
    }
    // الأقرب: زوج يحتوي المؤشر داخل اسم أحد طرفيه، وإلا أصغر زوج يحيط بالمؤشر
    var exact = null, enclosing = null;
    pairs.forEach(function (p) {
      if ((offset >= p.open.start && offset <= p.open.end) || (offset >= p.close.start && offset <= p.close.end)) exact = p;
      if (offset >= p.open.tagStart && offset <= p.close.tagEnd) {
        if (!enclosing || (p.close.tagEnd - p.open.tagStart) < (enclosing.close.tagEnd - enclosing.open.tagStart)) enclosing = p;
      }
    });
    var chosen = exact || enclosing;
    if (!chosen) return null;
    return {
      tag: chosen.tag,
      ranges: [
        { start: chosen.open.start, end: chosen.open.end, kind: 'open' },
        { start: chosen.close.start, end: chosen.close.end, kind: 'close' }
      ]
    };
  }
  function renameLinkedTag(html, offset, newName) {
    if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(String(newName || ''))) throw new Error('اسم وسم غير صالح: ' + newName);
    var linked = linkedEditingRanges(html, offset);
    if (!linked) throw new Error('لا يوجد وسم مزدوج عند المؤشر');
    var s = String(html);
    var r = linked.ranges.slice().sort(function (a, b) { return b.start - a.start; });
    r.forEach(function (range) { s = s.slice(0, range.start) + newName + s.slice(range.end); });
    return s;
  }

  /* ================= Fuzzy quick open ================= */
  function fuzzyScore(query, target) {
    var q = String(query || '').toLowerCase(), t = String(target || '');
    var tl = t.toLowerCase();
    if (!q) return 0;
    var score = 0, ti = 0, prevMatch = -2;
    for (var qi = 0; qi < q.length; qi++) {
      var found = -1;
      for (var k = ti; k < tl.length; k++) if (tl[k] === q[qi]) { found = k; break; }
      if (found < 0) return -Infinity;
      score += 10;
      if (found === prevMatch + 1) score += 15;                 // تتابع
      if (found === 0 || /[\/_\-. ]/.test(t[found - 1] || '')) score += 20; // بداية كلمة/مسار
      if (t[found] >= 'A' && t[found] <= 'Z' && found > 0 && /[a-z]/.test(t[found - 1])) score += 12; // camelCase
      score -= Math.min(10, found - ti);                        // فجوة
      prevMatch = found; ti = found + 1;
    }
    var base = tl.split('/').pop();
    if (base === q) score += 100;
    else if (base.indexOf(q) === 0) score += 50;
    else if (tl.indexOf(q) >= 0) score += 30;
    score -= Math.max(0, t.length - q.length) * 0.1;
    return score;
  }
  function fuzzyQuickOpen(query, files, limit) {
    return (files || []).map(function (f) {
      var name = typeof f === 'string' ? f : f.name;
      return { name: name, file: f, score: fuzzyScore(query, name) };
    }).filter(function (r) { return r.score > -Infinity; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, limit || 50);
  }

  /* ================= بحث Regex عبر الملفات ================= */
  function searchRegex(files, pattern, opts) {
    opts = opts || {};
    pattern = String(pattern || '');
    if (!pattern) throw new Error('نمط بحث فارغ');
    if (pattern.length > 200) throw new Error('نمط البحث أطول من 200 حرف (حد أمان)');
    // حماية من الأنماط الكارثية الشائعة: مجموعة مكمّمة بداخلها مكمّم
    if (/\([^)]*[+*][^)]*\)\s*[+*]/.test(pattern) || /(\.\*){2,}/.test(pattern)) {
      throw new Error('نمط قد يسبب تعليقاً (تكرار متداخل) — بسّطه');
    }
    var flags = 'g' + (opts.ignoreCase ? 'i' : '') + (opts.multiline ? 'm' : '');
    var re;
    try { re = new RegExp(pattern, flags); } catch (e) { throw new Error('Regex غير صالح: ' + e.message); }
    var maxFiles = Math.min(opts.maxFiles || 200, 500);
    var maxMatches = Math.min(opts.maxMatches || 500, 2000);
    var deadline = Date.now() + (opts.budgetMs || 1000);
    var results = [], truncated = false;
    var list = (files || []).slice(0, maxFiles);
    for (var fi = 0; fi < list.length; fi++) {
      if (Date.now() > deadline) { truncated = true; break; }
      var f = list[fi];
      var content = String(f.content || '').slice(0, 200000);
      var lines = content.split('\n');
      for (var li = 0; li < lines.length; li++) {
        var line = lines[li].slice(0, 2000);
        re.lastIndex = 0;
        var m, guard = 0;
        while ((m = re.exec(line)) && guard++ < 50) {
          results.push({ file: f.name, line: li + 1, column: m.index + 1, match: m[0], text: line.trim().slice(0, 200) });
          if (results.length >= maxMatches) { truncated = true; break; }
          if (m[0] === '') re.lastIndex++;
        }
        if (truncated) break;
      }
      if (truncated) break;
    }
    return { results: results, truncated: truncated, filesSearched: list.length };
  }

  /* ================= رموز مساحة العمل والتعريف ================= */
  function symbolsInFile(file) {
    var name = file.name || '', lang = normalizeLang(file.lang, name);
    var lines = String(file.content || '').split('\n');
    var masked = maskStringsComments(String(file.content || ''), lang).split('\n');
    var symbols = [];
    function add(symName, kind, lineIdx, detail) {
      if (symName) symbols.push({ name: symName, kind: kind, file: name, line: lineIdx + 1, detail: (detail || lines[lineIdx] || '').trim().slice(0, 160), lang: lang });
    }
    masked.forEach(function (line, i) {
      var m;
      if (lang === 'python') {
        if ((m = /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/.exec(line))) add(m[1], 'function', i);
        else if ((m = /^\s*class\s+([A-Za-z_]\w*)/.exec(line))) add(m[1], 'class', i);
      } else if (lang === 'javascript' || lang === 'typescript') {
        if ((m = /\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)/.exec(line))) add(m[1], 'function', i);
        else if ((m = /\bclass\s+([A-Za-z_$][\w$]*)/.exec(line))) add(m[1], 'class', i);
        else if ((m = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/.exec(line))) add(m[1], 'function', i);
        else if ((m = /\binterface\s+([A-Za-z_$][\w$]*)/.exec(line))) add(m[1], 'interface', i);
        else if ((m = /\benum\s+([A-Za-z_$][\w$]*)/.exec(line))) add(m[1], 'enum', i);
      } else if (lang === 'go') {
        if ((m = /^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/.exec(line))) add(m[1], 'function', i);
        else if ((m = /^type\s+([A-Za-z_]\w*)\s+(struct|interface)/.exec(line))) add(m[1], m[2], i);
      } else if (lang === 'rust') {
        if ((m = /\bfn\s+([A-Za-z_]\w*)/.exec(line))) add(m[1], 'function', i);
        else if ((m = /\b(?:struct|enum|trait)\s+([A-Za-z_]\w*)/.exec(line))) add(m[1], 'type', i);
        else if ((m = /\bimpl(?:<[^>]*>)?\s+([A-Za-z_]\w*)/.exec(line))) add(m[1], 'impl', i);
      } else if (lang === 'kotlin') {
        if ((m = /\bfun\s+(?:<[^>]*>\s*)?([A-Za-z_]\w*)/.exec(line))) add(m[1], 'function', i);
        else if ((m = /\b(?:class|object|interface)\s+([A-Za-z_]\w*)/.exec(line))) add(m[1], 'class', i);
      } else if (lang === 'swift') {
        if ((m = /\bfunc\s+([A-Za-z_]\w*)/.exec(line))) add(m[1], 'function', i);
        else if ((m = /\b(?:class|struct|enum|protocol|extension)\s+([A-Za-z_]\w*)/.exec(line))) add(m[1], 'type', i);
      } else if (lang === 'php') {
        if ((m = /\bfunction\s+([A-Za-z_]\w*)/.exec(line))) add(m[1], 'function', i);
        else if ((m = /\b(?:class|interface|trait)\s+([A-Za-z_]\w*)/.exec(line))) add(m[1], 'class', i);
      } else if (['java', 'csharp', 'cpp', 'c'].indexOf(lang) >= 0) {
        if ((m = /\b(?:class|interface|enum|struct|record)\s+([A-Za-z_]\w*)/.exec(line))) add(m[1], 'class', i);
        else if ((m = /^\s*(?:public|private|protected|static|final|virtual|override|async|void|int|long|double|float|bool|boolean|char|string|String|auto|[\w:<>*&]+)\s+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*(?:const\s*)?\{?\s*$/.exec(line)) &&
                 ['if', 'for', 'while', 'switch', 'return'].indexOf(m[1]) < 0) add(m[1], 'method', i);
      }
    });
    return symbols;
  }
  function workspaceSymbols(files, query) {
    var all = [];
    (files || []).forEach(function (f) { all = all.concat(symbolsInFile(f)); });
    if (query) {
      all = all.map(function (s) { s._score = fuzzyScore(query, s.name); return s; })
        .filter(function (s) { return s._score > -Infinity; })
        .sort(function (a, b) { return b._score - a._score; });
    }
    return all;
  }
  function findDefinition(files, symbol) {
    var defs = workspaceSymbols(files).filter(function (s) { return s.name === symbol; });
    if (defs.length) return defs;
    // احتياطي: تعيين متغير
    var out = [];
    (files || []).forEach(function (f) {
      String(f.content || '').split('\n').forEach(function (line, i) {
        var re = new RegExp('(?:^|\\s)(?:const|let|var)?\\s*' + symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*(?:=|:=)');
        if (re.test(line)) out.push({ name: symbol, kind: 'variable', file: f.name, line: i + 1, detail: line.trim().slice(0, 160) });
      });
    });
    return out;
  }
  function peekDefinition(files, symbol, contextLines) {
    var defs = findDefinition(files, symbol);
    var ctx = contextLines == null ? 3 : contextLines;
    return defs.map(function (d) {
      var file = (files || []).filter(function (f) { return f.name === d.file; })[0];
      var lines = file ? String(file.content || '').split('\n') : [];
      var from = Math.max(0, d.line - 1 - ctx), to = Math.min(lines.length, d.line + ctx);
      return {
        name: d.name, kind: d.kind, file: d.file, line: d.line, detail: d.detail,
        snippet: lines.slice(from, to).map(function (l, i) { return (from + i + 1) + ': ' + l; }).join('\n')
      };
    });
  }

  /* ================= Breadcrumbs ================= */
  function symbolEndLine(lines, maskedLines, sym, lang) {
    var start = sym.line - 1;
    if (lang === 'python') {
      var indent = /^[ \t]*/.exec(lines[start])[0].length;
      for (var i = start + 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        if (/^[ \t]*/.exec(lines[i])[0].length <= indent) return i; // 1-based آخر سطر داخل
      }
      return lines.length;
    }
    var depth = 0, seen = false;
    for (var j = start; j < maskedLines.length; j++) {
      var line = maskedLines[j];
      for (var k = 0; k < line.length; k++) {
        if (line[k] === '{') { depth++; seen = true; }
        else if (line[k] === '}') { depth--; if (seen && depth <= 0) return j + 1; }
      }
      if (!seen && j > start + 3) return start + 1;
    }
    return lines.length;
  }
  function breadcrumbs(code, lang, lineNumber, fileName) {
    lang = normalizeLang(lang, fileName);
    var lines = String(code).split('\n');
    var masked = maskStringsComments(String(code), lang).split('\n');
    var syms = symbolsInFile({ name: fileName || ('file.' + lang), content: code, lang: lang });
    var chain = syms.filter(function (s) {
      return s.line <= lineNumber && symbolEndLine(lines, masked, s, lang) >= lineNumber;
    }).sort(function (a, b) { return a.line - b.line; });
    return chain.map(function (s) { return { name: s.name, kind: s.kind, line: s.line }; });
  }

  /* ================= Problems لكل الملفات ================= */
  function bracketProblems(file) {
    var lang = normalizeLang(file.lang, file.name);
    var masked = maskStringsComments(String(file.content || ''), lang);
    var pairs = { '(': ')', '[': ']', '{': '}' };
    var closers = { ')': '(', ']': '[', '}': '{' };
    var stack = [], problems = [], line = 1;
    for (var i = 0; i < masked.length; i++) {
      var c = masked[i];
      if (c === '\n') line++;
      else if (pairs[c]) stack.push({ c: c, line: line });
      else if (closers[c]) {
        if (!stack.length || stack[stack.length - 1].c !== closers[c]) {
          problems.push({ file: file.name, line: line, severity: 'error', message: 'قوس إغلاق ' + c + ' بلا مقابل مطابق', source: 'brackets' });
        } else stack.pop();
      }
    }
    stack.forEach(function (s) {
      problems.push({ file: file.name, line: s.line, severity: 'error', message: 'قوس ' + s.c + ' غير مغلق (يُنتظر ' + pairs[s.c] + ')', source: 'brackets' });
    });
    return problems;
  }
  function problemsForFiles(files) {
    var problems = [];
    (files || []).forEach(function (file) {
      var lang = normalizeLang(file.lang, file.name);
      var content = String(file.content || '');
      var lines = content.split('\n');
      if (lang === 'json') {
        try { JSON.parse(content); }
        catch (e) { problems.push({ file: file.name, line: 1, severity: 'error', message: 'JSON غير صالح: ' + e.message, source: 'json' }); }
        return;
      }
      problems = problems.concat(bracketProblems(file));
      if (lang === 'python') {
        var usesTab = false, usesSpace = false;
        lines.forEach(function (l, i) {
          if (/^\t/.test(l)) usesTab = true;
          if (/^ +/.test(l)) usesSpace = true;
          var masked = maskStringsComments(l, 'python').trim();
          if (/^(def|class|if|elif|else|for|while|try|except|finally|with)\b/.test(masked) &&
              !/:\s*$/.test(masked) && !/\\$/.test(masked) && masked.indexOf('(') === masked.lastIndexOf('(') &&
              (masked.match(/\(/g) || []).length === (masked.match(/\)/g) || []).length) {
            problems.push({ file: file.name, line: i + 1, severity: 'error', message: 'يُنتظر : في نهاية السطر', source: 'python' });
          }
          if (/^\s*print\s+[^(]/.test(l)) {
            problems.push({ file: file.name, line: i + 1, severity: 'warning', message: 'print بلا أقواس (أسلوب Python 2)', source: 'python' });
          }
        });
        if (usesTab && usesSpace) problems.push({ file: file.name, line: 1, severity: 'warning', message: 'خلط Tab ومسافات في الإزاحة', source: 'python' });
      }
      if (lang === 'javascript') {
        var stripped = content
          .replace(/^\s*import[\s\S]*?;?\s*$/gm, '')
          .replace(/^\s*export\s+default\s+/gm, '')
          .replace(/^\s*export\s+/gm, '');
        try { new Function(stripped); } // تحليل فقط، لا تنفيذ
        catch (e) {
          problems.push({ file: file.name, line: 1, severity: 'error', message: 'خطأ صياغة JavaScript: ' + e.message, source: 'javascript' });
        }
      }
      lines.forEach(function (l, i) {
        if (/\b(TODO|FIXME)\b/.test(l)) {
          problems.push({ file: file.name, line: i + 1, severity: 'info', message: l.trim().slice(0, 140), source: 'todo' });
        }
      });
    });
    return problems.sort(function (a, b) {
      var sev = { error: 0, warning: 1, info: 2 };
      return sev[a.severity] - sev[b.severity] || String(a.file).localeCompare(String(b.file)) || a.line - b.line;
    });
  }

  /* ================= Snippets للغات الـ12 ================= */
  var SNIPPETS = {
    python: [
      { prefix: 'def', title: 'دالة', body: 'def ${1:name}(${2:args}):\n    $0' },
      { prefix: 'class', title: 'كلاس', body: 'class ${1:Name}:\n    def __init__(self${2:, args}):\n        $0' },
      { prefix: 'ifmain', title: 'نقطة دخول', body: "if __name__ == '__main__':\n    $0" },
      { prefix: 'for', title: 'حلقة for', body: 'for ${1:item} in ${2:items}:\n    $0' },
      { prefix: 'try', title: 'try/except', body: 'try:\n    $1\nexcept ${2:Exception} as e:\n    $0' },
      { prefix: 'lc', title: 'List comprehension', body: '[${1:x} for ${1:x} in ${2:items}]$0' }
    ],
    javascript: [
      { prefix: 'fn', title: 'دالة', body: 'function ${1:name}(${2:args}) {\n  $0\n}' },
      { prefix: 'afn', title: 'Arrow function', body: 'const ${1:name} = (${2:args}) => {\n  $0\n};' },
      { prefix: 'class', title: 'كلاس', body: 'class ${1:Name} {\n  constructor(${2:args}) {\n    $0\n  }\n}' },
      { prefix: 'forof', title: 'for..of', body: 'for (const ${1:item} of ${2:items}) {\n  $0\n}' },
      { prefix: 'try', title: 'try/catch', body: 'try {\n  $1\n} catch (e) {\n  $0\n}' },
      { prefix: 'log', title: 'console.log', body: 'console.log($1);$0' }
    ],
    typescript: [
      { prefix: 'fn', title: 'دالة بأنواع', body: 'function ${1:name}(${2:arg}: ${3:string}): ${4:void} {\n  $0\n}' },
      { prefix: 'iface', title: 'Interface', body: 'interface ${1:Name} {\n  ${2:prop}: ${3:string};\n}$0' },
      { prefix: 'class', title: 'كلاس', body: 'class ${1:Name} {\n  constructor(private ${2:field}: ${3:string}) {}\n  $0\n}' },
      { prefix: 'enum', title: 'Enum', body: 'enum ${1:Name} {\n  ${2:Value},\n}$0' },
      { prefix: 'afn', title: 'Arrow بأنواع', body: 'const ${1:name} = (${2:arg}: ${3:number}): ${4:number} => {\n  $0\n};' }
    ],
    java: [
      { prefix: 'main', title: 'main', body: 'public static void main(String[] args) {\n    $0\n}' },
      { prefix: 'class', title: 'كلاس', body: 'public class ${1:Name} {\n    $0\n}' },
      { prefix: 'sout', title: 'طباعة', body: 'System.out.println($1);$0' },
      { prefix: 'for', title: 'for', body: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n    $0\n}' },
      { prefix: 'try', title: 'try/catch', body: 'try {\n    $1\n} catch (${2:Exception} e) {\n    $0\n}' }
    ],
    cpp: [
      { prefix: 'main', title: 'main', body: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    $0\n    return 0;\n}' },
      { prefix: 'for', title: 'for', body: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ++${1:i}) {\n    $0\n}' },
      { prefix: 'class', title: 'كلاس', body: 'class ${1:Name} {\npublic:\n    $0\n};' },
      { prefix: 'cout', title: 'طباعة', body: 'cout << $1 << "\\n";$0' },
      { prefix: 'vec', title: 'vector', body: 'vector<${1:int}> ${2:v};$0' }
    ],
    c: [
      { prefix: 'main', title: 'main', body: '#include <stdio.h>\n\nint main(void) {\n    $0\n    return 0;\n}' },
      { prefix: 'for', title: 'for', body: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n    $0\n}' },
      { prefix: 'printf', title: 'printf', body: 'printf("${1:%d}\\n", ${2:value});$0' },
      { prefix: 'struct', title: 'struct', body: 'struct ${1:Name} {\n    $0\n};' },
      { prefix: 'if', title: 'if', body: 'if (${1:cond}) {\n    $0\n}' }
    ],
    csharp: [
      { prefix: 'main', title: 'Main', body: 'static void Main(string[] args)\n{\n    $0\n}' },
      { prefix: 'class', title: 'كلاس', body: 'public class ${1:Name}\n{\n    $0\n}' },
      { prefix: 'cw', title: 'Console.WriteLine', body: 'Console.WriteLine($1);$0' },
      { prefix: 'foreach', title: 'foreach', body: 'foreach (var ${1:item} in ${2:items})\n{\n    $0\n}' },
      { prefix: 'prop', title: 'خاصية', body: 'public ${1:string} ${2:Name} { get; set; }$0' }
    ],
    php: [
      { prefix: 'fn', title: 'دالة', body: 'function ${1:name}(${2:$args}) {\n    $0\n}' },
      { prefix: 'class', title: 'كلاس', body: 'class ${1:Name} {\n    public function __construct(${2:$args}) {\n        $0\n    }\n}' },
      { prefix: 'foreach', title: 'foreach', body: 'foreach (${1:$items} as ${2:$item}) {\n    $0\n}' },
      { prefix: 'echo', title: 'echo', body: 'echo $1;$0' },
      { prefix: 'try', title: 'try/catch', body: 'try {\n    $1\n} catch (${2:Exception} $e) {\n    $0\n}' }
    ],
    go: [
      { prefix: 'main', title: 'main', body: 'package main\n\nimport "fmt"\n\nfunc main() {\n\t$0\n}' },
      { prefix: 'fn', title: 'دالة', body: 'func ${1:name}(${2:arg} ${3:int}) ${4:int} {\n\t$0\n}' },
      { prefix: 'for', title: 'for range', body: 'for ${1:i}, ${2:v} := range ${3:items} {\n\t$0\n}' },
      { prefix: 'iferr', title: 'فحص خطأ', body: 'if err != nil {\n\treturn err\n}\n$0' },
      { prefix: 'struct', title: 'struct', body: 'type ${1:Name} struct {\n\t$0\n}' }
    ],
    rust: [
      { prefix: 'main', title: 'main', body: 'fn main() {\n    $0\n}' },
      { prefix: 'fn', title: 'دالة', body: 'fn ${1:name}(${2:arg}: ${3:i32}) -> ${4:i32} {\n    $0\n}' },
      { prefix: 'struct', title: 'struct + impl', body: 'struct ${1:Name} {\n    $2\n}\n\nimpl ${1:Name} {\n    $0\n}' },
      { prefix: 'match', title: 'match', body: 'match ${1:value} {\n    ${2:_} => $0,\n}' },
      { prefix: 'println', title: 'println!', body: 'println!("${1:{}}", ${2:value});$0' }
    ],
    kotlin: [
      { prefix: 'main', title: 'main', body: 'fun main() {\n    $0\n}' },
      { prefix: 'fn', title: 'دالة', body: 'fun ${1:name}(${2:arg}: ${3:Int}): ${4:Int} {\n    $0\n}' },
      { prefix: 'class', title: 'data class', body: 'data class ${1:Name}(val ${2:field}: ${3:String})$0' },
      { prefix: 'for', title: 'for', body: 'for (${1:item} in ${2:items}) {\n    $0\n}' },
      { prefix: 'when', title: 'when', body: 'when (${1:value}) {\n    ${2:else} -> $0\n}' }
    ],
    swift: [
      { prefix: 'fn', title: 'دالة', body: 'func ${1:name}(${2:arg}: ${3:Int}) -> ${4:Int} {\n    $0\n}' },
      { prefix: 'class', title: 'كلاس', body: 'class ${1:Name} {\n    $0\n}' },
      { prefix: 'struct', title: 'struct', body: 'struct ${1:Name} {\n    $0\n}' },
      { prefix: 'for', title: 'for-in', body: 'for ${1:item} in ${2:items} {\n    $0\n}' },
      { prefix: 'guard', title: 'guard', body: 'guard let ${1:value} = ${2:optional} else { return }\n$0' }
    ]
  };
  function getSnippets(lang) {
    lang = normalizeLang(lang);
    return (SNIPPETS[lang] || []).slice();
  }
  function snippetPlainText(body) {
    return String(body)
      .replace(/\$\{\d+:([^}]*)\}/g, '$1')
      .replace(/\$\{\d+\}/g, '')
      .replace(/\$\d+/g, '');
  }

  /* ================= إعدادات Monaco ================= */
  var THEMES = {
    'nexora': { base: 'vs-dark', bg: '#0b0618', fg: '#e6e1ff' },
    'dracula': { base: 'vs-dark', bg: '#282a36', fg: '#f8f8f2' },
    'monokai': { base: 'vs-dark', bg: '#272822', fg: '#f8f8f2' },
    'nord': { base: 'vs-dark', bg: '#2e3440', fg: '#d8dee9' },
    'one-dark': { base: 'vs-dark', bg: '#282c34', fg: '#abb2bf' },
    'solarized-dark': { base: 'vs-dark', bg: '#002b36', fg: '#839496' },
    'solarized-light': { base: 'vs', bg: '#fdf6e3', fg: '#657b83' },
    'github-light': { base: 'vs', bg: '#ffffff', fg: '#24292e' },
    'high-contrast': { base: 'hc-black', bg: '#000000', fg: '#ffffff' }
  };
  var THEME_ALIASES = {
    dark: 'nexora', 'vs-dark': 'nexora', light: 'github-light', vs: 'github-light',
    hc: 'high-contrast', 'hc-black': 'high-contrast', onedark: 'one-dark', 'one_dark': 'one-dark',
    solarized: 'solarized-dark', github: 'github-light', purple: 'nexora', neon: 'nexora'
  };
  function mapTheme(theme) {
    var key = String(theme || 'nexora').toLowerCase().replace(/\s+/g, '-');
    if (THEMES[key]) return key;
    if (THEME_ALIASES[key]) return THEME_ALIASES[key];
    return 'nexora';
  }
  function monacoOptionsFromSettings(settings) {
    settings = settings || {};
    var wrap = settings.wordWrap != null ? settings.wordWrap : settings.wrap;
    var zoom = settings.zoom != null ? settings.zoom : settings.fontZoom;
    var fontSize = settings.fontSize != null ? settings.fontSize
      : (zoom != null ? Math.round(14 * (zoom > 3 ? zoom / 100 : zoom)) : 14);
    fontSize = Math.max(8, Math.min(40, fontSize || 14));
    var lig = settings.fontLigatures != null ? settings.fontLigatures : settings.ligatures;
    var bracket = settings.bracketPairColorization != null ? settings.bracketPairColorization
      : (settings.bracketColors != null ? settings.bracketColors : true);
    var sticky = settings.stickyScroll != null ? settings.stickyScroll : settings.sticky;
    var hover = settings.hover != null ? settings.hover : true;
    var inlay = settings.inlayHints != null ? settings.inlayHints : settings.inlay;
    return {
      wordWrap: wrap === true ? 'on' : wrap === false ? 'off'
        : (['on', 'off', 'bounded', 'wordWrapColumn'].indexOf(wrap) >= 0 ? wrap : 'on'),
      fontSize: fontSize,
      fontLigatures: lig == null ? true : !!lig,
      bracketPairColorization: { enabled: !!bracket },
      guides: { bracketPairs: !!bracket, indentation: true },
      stickyScroll: { enabled: sticky == null ? true : !!sticky },
      hover: { enabled: hover === false ? false : true, delay: settings.hoverDelay || 300 },
      inlayHints: { enabled: inlay === false || inlay === 'off' ? 'off' : 'on' },
      minimap: { enabled: settings.minimap == null ? false : !!settings.minimap },
      lineNumbers: settings.lineNumbers === false || settings.lineNumbers === 'off' ? 'off' : 'on',
      tabSize: Math.max(1, Math.min(8, settings.tabSize || settings.indentSize || 4)),
      renderWhitespace: settings.renderWhitespace || 'selection',
      cursorBlinking: settings.cursorBlinking || 'smooth',
      smoothScrolling: settings.smoothScrolling == null ? true : !!settings.smoothScrolling,
      automaticLayout: true
    };
  }
  function applyMonacoSettings(editor, settings, monaco) {
    var options = monacoOptionsFromSettings(settings);
    var theme = mapTheme(settings && settings.theme);
    if (monaco && monaco.editor) {
      if (typeof monaco.editor.defineTheme === 'function' && THEMES[theme]) {
        try {
          monaco.editor.defineTheme('nx-' + theme, {
            base: THEMES[theme].base, inherit: true, rules: [],
            colors: { 'editor.background': THEMES[theme].bg, 'editor.foreground': THEMES[theme].fg }
          });
        } catch (e) { /* ثيم معرف مسبقاً */ }
      }
      if (typeof monaco.editor.setTheme === 'function') monaco.editor.setTheme('nx-' + theme);
    }
    if (editor && typeof editor.updateOptions === 'function') editor.updateOptions(options);
    return { options: options, theme: theme, monacoTheme: 'nx-' + theme };
  }

  /* ================= Multi-cursor ================= */
  function computeCursorSelections(selections, action, lineCount) {
    return (selections || []).map(function (s) {
      var line = s.startLineNumber != null ? s.startLineNumber : s.line;
      var col = s.startColumn != null ? s.startColumn : s.column;
      var nl = action === 'below' ? Math.min(lineCount || line + 1, line + 1)
        : action === 'above' ? Math.max(1, line - 1) : line;
      return { startLineNumber: nl, startColumn: col, endLineNumber: nl, endColumn: col };
    });
  }
  function multiCursor(editor, action, monaco) {
    if (!editor) return { ok: false, reason: 'لا يوجد محرر Monaco نشط' };
    var actionId = action === 'below' ? 'editor.action.insertCursorBelow'
      : action === 'above' ? 'editor.action.insertCursorAbove'
      : action === 'next' ? 'editor.action.addSelectionToNextFindMatch' : null;
    if (!actionId) return { ok: false, reason: 'إجراء غير معروف: ' + action };
    if (typeof editor.trigger === 'function') {
      editor.trigger('nx-editor-intelligence', actionId, null);
      if (typeof editor.focus === 'function') editor.focus();
      return { ok: true, via: 'trigger', actionId: actionId };
    }
    if ((action === 'below' || action === 'above') &&
        typeof editor.getSelections === 'function' && typeof editor.setSelections === 'function' &&
        monaco && typeof monaco.Selection === 'function') {
      var model = typeof editor.getModel === 'function' ? editor.getModel() : null;
      var lineCount = model && model.getLineCount ? model.getLineCount() : 999999;
      var sels = computeCursorSelections(editor.getSelections(), action, lineCount);
      var existing = editor.getSelections();
      editor.setSelections(existing.concat(sels.map(function (s) {
        return new monaco.Selection(s.startLineNumber, s.startColumn, s.endLineNumber, s.endColumn);
      })));
      return { ok: true, via: 'setSelections', actionId: actionId };
    }
    return { ok: false, reason: 'Monaco API غير متاحة لهذا الإجراء' };
  }

  /* ================= إجراءات كود محلية + Diff ================= */
  function makeDiff(before, after) {
    var a = String(before).split('\n'), b = String(after).split('\n');
    if (a.length > 800 || b.length > 800) {
      var pre = 0;
      while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
      var suf = 0;
      while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
      var out = [];
      if (pre) out.push('  … ' + pre + ' سطراً بلا تغيير');
      a.slice(pre, a.length - suf).forEach(function (l) { out.push('- ' + l); });
      b.slice(pre, b.length - suf).forEach(function (l) { out.push('+ ' + l); });
      if (suf) out.push('  … ' + suf + ' سطراً بلا تغيير');
      return out.join('\n');
    }
    var dp = [];
    for (var i = 0; i <= a.length; i++) dp.push(new Array(b.length + 1).fill(0));
    for (var x = a.length - 1; x >= 0; x--) {
      for (var y = b.length - 1; y >= 0; y--) {
        dp[x][y] = a[x] === b[y] ? dp[x + 1][y + 1] + 1 : Math.max(dp[x + 1][y], dp[x][y + 1]);
      }
    }
    var lines = [], p = 0, q = 0;
    while (p < a.length && q < b.length) {
      if (a[p] === b[q]) { lines.push('  ' + a[p]); p++; q++; }
      else if (dp[p + 1][q] >= dp[p][q + 1]) { lines.push('- ' + a[p]); p++; }
      else { lines.push('+ ' + b[q]); q++; }
    }
    while (p < a.length) lines.push('- ' + a[p++]);
    while (q < b.length) lines.push('+ ' + b[q++]);
    return lines.join('\n');
  }
  function trimTrailing(code) {
    return String(code).split('\n').map(function (l) { return l.replace(/[ \t]+$/, ''); }).join('\n')
      .replace(/\n{3,}/g, '\n\n').replace(/\n*$/, '\n');
  }
  function fixIndentation(code, lang) {
    lang = normalizeLang(lang);
    if (BRACE_LANGS.indexOf(lang) >= 0) return formatBraces(code, lang);
    if (lang === 'python') {
      var out = [], prevEndsColon = false, prevIndent = 0;
      String(code).split('\n').forEach(function (raw) {
        var line = raw.replace(/\t/g, '    ');
        if (!line.trim()) { out.push(''); return; }
        var indent = /^[ ]*/.exec(line)[0].length;
        var trimmed = line.trim();
        if (/^(else|elif|except|finally)\b/.test(trimmed)) indent = Math.max(0, prevIndent - 4) === indent ? indent : Math.max(0, indent - (indent % 4));
        else if (prevEndsColon && indent <= prevIndent) indent = prevIndent + 4;
        else indent = Math.round(indent / 4) * 4;
        out.push(new Array(indent + 1).join(' ') + trimmed);
        prevEndsColon = /:\s*(#.*)?$/.test(trimmed);
        prevIndent = indent;
      });
      return out.join('\n');
    }
    return String(code).replace(/\t/g, '    ');
  }
  function closeBrackets(code, lang) {
    lang = normalizeLang(lang);
    var masked = maskStringsComments(String(code), lang);
    var pairs = { '(': ')', '[': ']', '{': '}' };
    var closers = { ')': '(', ']': '[', '}': '{' };
    var stack = [];
    for (var i = 0; i < masked.length; i++) {
      var c = masked[i];
      if (pairs[c]) stack.push(c);
      else if (closers[c]) {
        if (stack.length && stack[stack.length - 1] === closers[c]) stack.pop();
      }
    }
    if (!stack.length) return String(code);
    var suffix = '';
    var needsIndent = lang === 'python';
    while (stack.length) {
      var open = stack.pop();
      if (open === '{' && !needsIndent) suffix += '\n}';
      else suffix += pairs[open];
    }
    var base = String(code).replace(/\s*$/, '');
    return base + (suffix.indexOf('\n') === 0 ? '' : '') + suffix + '\n';
  }
  function sortPythonImports(code) {
    var lines = String(code).split('\n');
    var out = [], i = 0;
    function isImport(l) { return /^\s*(import\s+[\w.]+|from\s+[\w.]+\s+import\s+.+)\s*(#.*)?$/.test(l); }
    while (i < lines.length) {
      if (isImport(lines[i]) && !/^\s/.test(lines[i])) {
        var block = [];
        while (i < lines.length && isImport(lines[i]) && !/^\s/.test(lines[i])) block.push(lines[i++].trim());
        var seen = {}, uniq = block.filter(function (l) { if (seen[l]) return false; seen[l] = 1; return true; });
        uniq.sort(function (a, b) {
          var ka = a.replace(/^from\s+/, '').replace(/^import\s+/, '');
          var kb = b.replace(/^from\s+/, '').replace(/^import\s+/, '');
          var aFrom = a.indexOf('from ') === 0 ? 1 : 0, bFrom = b.indexOf('from ') === 0 ? 1 : 0;
          return aFrom - bFrom || ka.localeCompare(kb);
        });
        out = out.concat(uniq);
      } else out.push(lines[i++]);
    }
    return out.join('\n');
  }
  function codeActions(code, lang) {
    lang = normalizeLang(lang);
    code = String(code);
    var candidates = [
      { id: 'trim-trailing', title: 'إزالة المسافات الزائدة آخر الأسطر', after: trimTrailing(code) },
      { id: 'fix-indent', title: 'إصلاح الإزاحة / تنسيق الأقواس', after: fixIndentation(code, lang) },
      { id: 'close-brackets', title: 'إغلاق الأقواس الناقصة', after: closeBrackets(code, lang) }
    ];
    if (lang === 'python') {
      candidates.push({ id: 'sort-imports', title: 'ترتيب imports (Python)', after: sortPythonImports(code) });
    }
    return candidates.filter(function (a) { return a.after !== code; }).map(function (a) {
      return { id: a.id, title: a.title, before: code, after: a.after, diff: makeDiff(code, a.after) };
    });
  }

  /* ================= ربط ctx والعناصر ================= */
  var lastCtx = null;
  var storedActions = [];

  function panel(ctx, title, bodyHtml) {
    if (ctx && typeof ctx.openPanel === 'function') ctx.openPanel(title, bodyHtml);
  }
  function pre(text) {
    return '<pre style="white-space:pre-wrap;direction:ltr;text-align:left;font-size:13px">' + esc(text) + '</pre>';
  }
  function currentFile(ctx) {
    var f = (ctx && typeof ctx.file === 'function' && ctx.file()) || { name: 'untitled.txt', content: '', lang: 'plaintext' };
    return { name: f.name || 'untitled.txt', content: String(f.content || ''), lang: normalizeLang(f.lang, f.name) };
  }
  function allFiles(ctx) {
    var files = (ctx && typeof ctx.files === 'function' && ctx.files()) || [];
    if (!files.length) { var f = currentFile(ctx); files = [f]; }
    return files.map(function (f) {
      return { name: f.name || 'untitled', content: String(f.content || ''), lang: normalizeLang(f.lang, f.name) };
    });
  }
  function editorOf(ctx) {
    try { return (ctx && typeof ctx.editor === 'function' && ctx.editor()) || null; } catch (e) { return null; }
  }
  function cursorInfo(ctx) {
    var f = currentFile(ctx), ed = editorOf(ctx);
    var line = 1, column = 1, offset = 0, selectionText = '', selStart = 1, selEnd = 1;
    if (ed && typeof ed.getPosition === 'function') {
      var pos = ed.getPosition();
      if (pos) { line = pos.lineNumber; column = pos.column; }
      var model = typeof ed.getModel === 'function' ? ed.getModel() : null;
      if (model && pos && typeof model.getOffsetAt === 'function') offset = model.getOffsetAt(pos);
      if (typeof ed.getSelection === 'function') {
        var sel = ed.getSelection();
        if (sel) {
          selStart = sel.startLineNumber; selEnd = sel.endLineNumber;
          if (model && typeof model.getValueInRange === 'function') selectionText = model.getValueInRange(sel);
        }
      }
    }
    if (!offset) {
      var ls = f.content.split('\n');
      for (var i = 0; i < line - 1 && i < ls.length; i++) offset += ls[i].length + 1;
      offset += column - 1;
    }
    return { file: f, line: line, column: column, offset: offset, selectionText: selectionText, selStart: selStart, selEnd: selEnd };
  }
  function wordAtCursor(ctx) {
    var info = cursorInfo(ctx);
    if (info.selectionText && /^[A-Za-z_$][\w$]*$/.test(info.selectionText.trim())) return info.selectionText.trim();
    var lineText = info.file.content.split('\n')[info.line - 1] || '';
    var col = info.column - 1, start = col, end = col;
    while (start > 0 && /[\w$]/.test(lineText[start - 1])) start--;
    while (end < lineText.length && /[\w$]/.test(lineText[end])) end++;
    return lineText.slice(start, end);
  }
  function ask(ctx, message, fallback) {
    if (ctx && typeof ctx.prompt === 'function') {
      var v = ctx.prompt(message, fallback || '');
      return v == null ? null : String(v);
    }
    return fallback == null ? null : fallback;
  }
  function insertAtCursor(ctx, text, replaceSelection) {
    var ed = editorOf(ctx);
    if (ed && typeof ed.executeEdits === 'function' && typeof ed.getSelection === 'function') {
      var sel = ed.getSelection();
      var range = replaceSelection && sel ? sel
        : (sel ? { startLineNumber: sel.endLineNumber, startColumn: sel.endColumn, endLineNumber: sel.endLineNumber, endColumn: sel.endColumn } : null);
      if (range) {
        ed.executeEdits('nx-editor-intelligence', [{ range: range, text: text, forceMoveMarkers: true }]);
        if (typeof ed.focus === 'function') ed.focus();
        return true;
      }
    }
    var f = currentFile(ctx);
    ctx.setCode(f.content.replace(/\n*$/, '\n') + text + '\n');
    return false;
  }
  function toast(ctx, msg) { if (ctx && typeof ctx.toast === 'function') ctx.toast(msg); }

  function item(id, title, run) {
    return {
      id: id, title: title,
      run: function (ctx) {
        lastCtx = ctx;
        try {
          var r = run(ctx);
          if (r && typeof r.catch === 'function') {
            return r.catch(function (e) { panel(ctx, title, '<p>' + esc(e.message || e) + '</p>'); });
          }
          return r;
        } catch (e) {
          panel(ctx, title, '<p>' + esc(e.message || e) + '</p>');
          return null;
        }
      }
    };
  }

  var items = [
    item('emmet-expand', 'Emmet: توسيع اختصار', function (ctx) {
      var info = cursorInfo(ctx);
      var lineText = (info.file.content.split('\n')[info.line - 1] || '').trim();
      var abbr = info.selectionText.trim() || (/^[a-zA-Z.#\[(]/.test(lineText) && !/\s/.test(lineText) ? lineText : '');
      abbr = ask(ctx, 'اختصار Emmet', abbr || 'div.cls#id>ul>li*3');
      if (!abbr) return;
      var html = expandEmmet(abbr);
      var replacedLine = abbr === lineText && !info.selectionText;
      if (replacedLine && !editorOf(ctx)) {
        var lines = info.file.content.split('\n');
        lines.splice(info.line - 1, 1, html);
        ctx.setCode(lines.join('\n'));
      } else if (info.selectionText || replacedLine) {
        if (replacedLine && editorOf(ctx)) {
          var ed = editorOf(ctx);
          ed.executeEdits('nx-emmet', [{
            range: { startLineNumber: info.line, startColumn: 1, endLineNumber: info.line, endColumn: (info.file.content.split('\n')[info.line - 1] || '').length + 1 },
            text: html, forceMoveMarkers: true
          }]);
        } else insertAtCursor(ctx, html, true);
      } else insertAtCursor(ctx, html, false);
      toast(ctx, 'تم توسيع Emmet');
      panel(ctx, 'Emmet', pre(html));
    }),

    item('format-braces', 'تنسيق الأقواس (كل اللغات)', function (ctx) {
      var f = currentFile(ctx);
      var settings = (ctx.settings && ctx.settings()) || {};
      var formatted = BRACE_LANGS.indexOf(f.lang) >= 0
        ? formatBraces(f.content, f.lang, settings.tabSize || settings.indentSize || 4)
        : fixIndentation(f.content, f.lang);
      if (formatted === f.content) { panel(ctx, 'تنسيق الأقواس', '<p>الكود منسق بالفعل.</p>'); return; }
      ctx.setCode(formatted);
      toast(ctx, 'تم التنسيق');
      panel(ctx, 'تنسيق الأقواس', '<p>طُبّق التنسيق على ' + esc(f.name) + '.</p>' + pre(makeDiff(f.content, formatted).slice(0, 4000)));
    }),

    item('extract-function', 'استخراج دالة (Python/JS)', function (ctx) {
      var info = cursorInfo(ctx);
      if (info.selStart === info.selEnd && !info.selectionText) {
        panel(ctx, 'استخراج دالة', '<p>حدّد الأسطر المراد استخراجها أولاً ثم شغّل هذا البند.</p>');
        return;
      }
      var name = ask(ctx, 'اسم الدالة الجديدة', 'extracted');
      if (!name) return;
      var result = extractFunction(info.file.content, info.file.lang, info.selStart, info.selEnd, name);
      panel(ctx, 'استخراج دالة', '<p>' + esc(result.note) + '</p><p>المعاملات: ' +
        esc(result.params.join(', ') || 'لا شيء') + ' — تُرجع: ' + esc(result.returns.join(', ') || 'لا شيء') + '</p>' + pre(result.functionCode + '\n' + result.call));
      var confirmFn = ctx.confirm || (typeof window !== 'undefined' ? window.confirm : null);
      if (confirmFn) {
        return Promise.resolve(confirmFn('تطبيق استخراج الدالة ' + name + '؟')).then(function (ok) {
          if (ok) { ctx.setCode(result.code); toast(ctx, 'تم استخراج الدالة'); }
        });
      }
    }),

    item('extract-variable', 'استخراج متغير (Python/JS)', function (ctx) {
      var info = cursorInfo(ctx);
      var expr = info.selectionText.trim();
      if (!expr) { panel(ctx, 'استخراج متغير', '<p>حدّد التعبير أولاً ثم شغّل هذا البند.</p>'); return; }
      var name = ask(ctx, 'اسم المتغير', 'value');
      if (!name) return;
      var result = extractVariable(info.file.content, info.file.lang, expr, name);
      ctx.setCode(result.code);
      toast(ctx, 'تم استخراج المتغير (' + result.occurrences + ' موضع)');
      panel(ctx, 'استخراج متغير', pre(result.declaration));
    }),

    item('linked-editing', 'Linked editing: إعادة تسمية وسم HTML', function (ctx) {
      var info = cursorInfo(ctx);
      var linked = linkedEditingRanges(info.file.content, info.offset);
      if (!linked) { panel(ctx, 'Linked editing', '<p>ضع المؤشر داخل وسم HTML مزدوج أولاً.</p>'); return; }
      var newName = ask(ctx, 'اسم الوسم الجديد (الحالي: ' + linked.tag + ')', linked.tag);
      if (!newName || newName === linked.tag) {
        panel(ctx, 'Linked editing', '<p>الوسم: &lt;' + esc(linked.tag) + '&gt; — المواضع المرتبطة: ' +
          linked.ranges.map(function (r) { return r.kind + ' @' + r.start; }).join('، ') + '</p>');
        return;
      }
      ctx.setCode(renameLinkedTag(info.file.content, info.offset, newName));
      toast(ctx, 'أُعيدت تسمية الوسم في الطرفين');
    }),

    item('quick-open', 'فتح سريع Fuzzy', function (ctx) {
      var query = ask(ctx, 'ابحث عن ملف', wordAtCursor(ctx) || '');
      var results = fuzzyQuickOpen(query || '', allFiles(ctx), 50);
      panel(ctx, 'فتح سريع', results.length
        ? '<ul>' + results.map(function (r) {
            return '<li>' + esc(r.name) + ' <small>(' + Math.round(r.score) + ')</small></li>';
          }).join('') + '</ul>'
        : '<p>لا ملفات مطابقة.</p>');
    }),

    item('regex-search', 'بحث Regex عبر الملفات', function (ctx) {
      var pattern = ask(ctx, 'نمط Regex', wordAtCursor(ctx) || '');
      if (!pattern) return;
      var res = searchRegex(allFiles(ctx), pattern, {});
      panel(ctx, 'بحث Regex', '<p>' + res.results.length + ' نتيجة في ' + res.filesSearched + ' ملفاً' +
        (res.truncated ? ' (قُصّت النتائج بحد الأمان)' : '') + '</p>' +
        pre(res.results.map(function (r) { return r.file + ':' + r.line + ':' + r.column + '  ' + r.text; }).join('\n') || 'لا نتائج'));
    }),

    item('workspace-symbols', 'رموز مساحة العمل', function (ctx) {
      var query = ask(ctx, 'ابحث عن رمز (فارغ = الكل)', '');
      var syms = workspaceSymbols(allFiles(ctx), query || '');
      panel(ctx, 'رموز مساحة العمل', syms.length
        ? pre(syms.slice(0, 200).map(function (s) { return s.kind + ' ' + s.name + ' — ' + s.file + ':' + s.line; }).join('\n'))
        : '<p>لا رموز.</p>');
    }),

    item('goto-definition', 'الذهاب للتعريف / Peek', function (ctx) {
      var symbol = ask(ctx, 'الرمز', wordAtCursor(ctx) || '');
      if (!symbol) return;
      var peeks = peekDefinition(allFiles(ctx), symbol, 3);
      panel(ctx, 'تعريف ' + symbol, peeks.length
        ? peeks.map(function (p) {
            return '<p><b>' + esc(p.kind) + ' ' + esc(p.name) + '</b> — ' + esc(p.file) + ':' + p.line + '</p>' + pre(p.snippet);
          }).join('')
        : '<p>لم يُوجد تعريف لـ ' + esc(symbol) + ' في ملفات المشروع.</p>');
    }),

    item('breadcrumbs', 'Breadcrumbs: الرمز الحالي', function (ctx) {
      var info = cursorInfo(ctx);
      var chain = breadcrumbs(info.file.content, info.file.lang, info.line, info.file.name);
      panel(ctx, 'Breadcrumbs', '<p>' + esc(info.file.name) + (chain.length
        ? ' › ' + chain.map(function (c) { return esc(c.name) + ' <small>(' + esc(c.kind) + ' :' + c.line + ')</small>'; }).join(' › ')
        : ' — المؤشر خارج أي دالة/كلاس') + '</p>');
    }),

    item('problems-all', 'Problems: كل الملفات', function (ctx) {
      var problems = problemsForFiles(allFiles(ctx));
      panel(ctx, 'Problems', problems.length
        ? pre(problems.map(function (p) {
            return '[' + p.severity + '] ' + p.file + ':' + p.line + ' — ' + p.message;
          }).join('\n'))
        : '<p>لا مشاكل مكتشفة في أي ملف.</p>');
    }),

    item('snippets', 'Snippets اللغة الحالية', function (ctx) {
      var f = currentFile(ctx);
      var list = getSnippets(f.lang);
      if (!list.length) {
        panel(ctx, 'Snippets', '<p>لا snippets للغة ' + esc(f.lang) + '. اللغات المدعومة: ' + esc(Object.keys(SNIPPETS).join(', ')) + '</p>');
        return;
      }
      panel(ctx, 'Snippets — ' + f.lang,
        '<p>اضغط أي snippet لإدراجه عند المؤشر (لا يُدرج شيء قبل الضغط).</p>' +
        list.map(function (s, i) {
          return '<div style="margin:8px 0"><button data-nx-snippet-lang="' + esc(f.lang) + '" data-nx-snippet-index="' + i +
            '" onclick="window.NXEditorIntelligence&&window.NXEditorIntelligence.insertSnippetFromPanel(this)">' +
            esc(s.prefix) + ' — ' + esc(s.title) + '</button>' + pre(snippetPlainText(s.body)) + '</div>';
        }).join(''));
    }),

    item('monaco-settings', 'مزامنة إعدادات Monaco', function (ctx) {
      var settings = (ctx.settings && ctx.settings()) || {};
      var monaco = typeof window !== 'undefined' ? window.monaco : null;
      var result = applyMonacoSettings(editorOf(ctx), settings, monaco);
      if (typeof ctx.saveSettings === 'function') ctx.saveSettings();
      toast(ctx, 'طُبّقت إعدادات Monaco');
      panel(ctx, 'إعدادات Monaco', '<p>الثيم: ' + esc(result.theme) + ' (' + esc(result.monacoTheme) + ')</p>' + pre(JSON.stringify(result.options, null, 2)));
    }),

    item('cursor-below', 'مؤشر إضافي أسفل', function (ctx) { runMultiCursor(ctx, 'below'); }),
    item('cursor-above', 'مؤشر إضافي أعلى', function (ctx) { runMultiCursor(ctx, 'above'); }),
    item('cursor-next', 'مؤشر عند التكرار التالي', function (ctx) { runMultiCursor(ctx, 'next'); }),

    item('code-actions', 'إجراءات كود محلية (Diff + تأكيد)', function (ctx) {
      var f = currentFile(ctx);
      storedActions = codeActions(f.content, f.lang);
      if (!storedActions.length) { panel(ctx, 'إجراءات كود', '<p>لا إصلاحات محلية مقترحة لهذا الملف.</p>'); return; }
      panel(ctx, 'إجراءات كود',
        '<p>راجع الـDiff ثم اضغط تطبيق. لن يُطبَّق شيء دون تأكيد.</p>' +
        storedActions.map(function (a, i) {
          return '<div style="margin:10px 0"><b>' + esc(a.title) + '</b> ' +
            '<button onclick="window.NXEditorIntelligence&&window.NXEditorIntelligence.applyStoredAction(' + i + ')">تطبيق</button>' +
            pre(a.diff.slice(0, 3000)) + '</div>';
        }).join(''));
    })
  ];
  function runMultiCursor(ctx, action) {
    var monaco = typeof window !== 'undefined' ? window.monaco : null;
    var result = multiCursor(editorOf(ctx), action, monaco);
    if (result.ok) toast(ctx, 'أُضيف مؤشر');
    else panel(ctx, 'Multi-cursor', '<p>' + esc(result.reason) + '</p>');
  }

  /* معالجات أزرار اللوحة */
  function insertSnippetFromPanel(btn) {
    if (!lastCtx || !btn) return;
    var lang = btn.getAttribute('data-nx-snippet-lang');
    var idx = parseInt(btn.getAttribute('data-nx-snippet-index'), 10);
    var snip = getSnippets(lang)[idx];
    if (!snip) return;
    var ed = editorOf(lastCtx);
    var controller = ed && typeof ed.getContribution === 'function' ? ed.getContribution('snippetController2') : null;
    if (controller && typeof controller.insert === 'function') {
      controller.insert(snip.body);
      if (typeof ed.focus === 'function') ed.focus();
    } else {
      insertAtCursor(lastCtx, snippetPlainText(snip.body), false);
    }
    toast(lastCtx, 'أُدرج snippet: ' + snip.prefix);
  }
  function applyStoredAction(index) {
    var action = storedActions[index];
    if (!action || !lastCtx) return Promise.resolve(false);
    if (typeof lastCtx.confirm !== 'function') {
      panel(lastCtx, 'إجراءات كود', '<p>لا يوجد تأكيد متاح (ctx.confirm) — لم يُطبَّق شيء.</p>' + pre(action.diff.slice(0, 3000)));
      return Promise.resolve(false);
    }
    return Promise.resolve(lastCtx.confirm('تطبيق: ' + action.title + '؟')).then(function (ok) {
      if (ok) { lastCtx.setCode(action.after); toast(lastCtx, 'طُبّق: ' + action.title); }
      return !!ok;
    });
  }

  var api = {
    expandEmmet: expandEmmet,
    formatBraces: formatBraces,
    tokenizeBraces: tokenizeBraces,
    maskStringsComments: maskStringsComments,
    extractFunction: extractFunction,
    extractVariable: extractVariable,
    linkedEditingRanges: linkedEditingRanges,
    renameLinkedTag: renameLinkedTag,
    fuzzyScore: fuzzyScore,
    fuzzyQuickOpen: fuzzyQuickOpen,
    searchRegex: searchRegex,
    symbolsInFile: symbolsInFile,
    workspaceSymbols: workspaceSymbols,
    findDefinition: findDefinition,
    peekDefinition: peekDefinition,
    breadcrumbs: breadcrumbs,
    problemsForFiles: problemsForFiles,
    bracketProblems: bracketProblems,
    SNIPPETS: SNIPPETS,
    getSnippets: getSnippets,
    snippetPlainText: snippetPlainText,
    THEMES: THEMES,
    mapTheme: mapTheme,
    monacoOptionsFromSettings: monacoOptionsFromSettings,
    applyMonacoSettings: applyMonacoSettings,
    computeCursorSelections: computeCursorSelections,
    multiCursor: multiCursor,
    makeDiff: makeDiff,
    trimTrailing: trimTrailing,
    fixIndentation: fixIndentation,
    closeBrackets: closeBrackets,
    sortPythonImports: sortPythonImports,
    codeActions: codeActions,
    insertSnippetFromPanel: insertSnippetFromPanel,
    applyStoredAction: applyStoredAction,
    items: items
  };

  if (typeof window !== 'undefined') {
    window.NXComplete = window.NXComplete || { modules: [] };
    if (!Array.isArray(window.NXComplete.modules)) window.NXComplete.modules = [];
    window.NXComplete.modules.push({ id: 'editor-intelligence', title: 'ذكاء المحرر', items: items });
    window.NXEditorIntelligence = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})();

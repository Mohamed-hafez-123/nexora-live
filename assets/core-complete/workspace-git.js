/* Nexora Lab — Core IDE: مساحة العمل وGit (وحدة معزولة، بلا شبكة وبلا أسرار)
   العقد: IIFE تسجّل نفسها في window.NXComplete.modules، والدوال النقية
   تُصدَّر عبر module.exports عند وجوده (اختبارات Node).
   ctx المتوقع: project(), file(), files(), setCode(text), toast(msg),
   openPanel(title, html), editor(), settings(), saveSettings(),
   storage (localStorage-like: getItem/setItem). */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window
    : (typeof globalThis !== 'undefined' ? globalThis : this);

  /* ================= أدوات أساسية نقية ================= */
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function hashStr(s) {
    var h = 5381, i;
    s = String(s);
    for (i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  function fileName(f) {
    if (!f) return '';
    return String(f.path || f.name || f.filename || f.id || '');
  }
  function fileContent(f) {
    if (!f) return '';
    if (typeof f === 'string') return f;
    var c = f.code != null ? f.code : (f.content != null ? f.content : f.text);
    return c == null ? '' : String(c);
  }
  function setFileContent(f, text) {
    if (!f || typeof f !== 'object') return false;
    if ('code' in f || !('content' in f)) f.code = text; else f.content = text;
    return true;
  }
  function projectKey(p) {
    if (!p) return 'default';
    return String(p.id || p.name || 'default');
  }
  function extOf(name) {
    var m = /\.([A-Za-z0-9]+)$/.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }

  /* ================= التابات: تثبيت وترتيب ================= */
  function normalizeTabState(state) {
    state = state && typeof state === 'object' ? state : {};
    return {
      pinned: Array.isArray(state.pinned) ? state.pinned.slice() : [],
      order: Array.isArray(state.order) ? state.order.slice() : []
    };
  }
  /* pinned أولاً (بترتيب التثبيت)، ثم الباقي بترتيب order ثم ترتيب الملفات */
  function sortTabs(files, state) {
    state = normalizeTabState(state);
    var names = (files || []).map(fileName).filter(Boolean);
    var seen = {}, out = [];
    function take(n) { if (names.indexOf(n) >= 0 && !seen[n]) { seen[n] = 1; out.push(n); } }
    state.pinned.forEach(take);
    state.order.forEach(take);
    names.forEach(take);
    return out.map(function (n) {
      return { name: n, pinned: state.pinned.indexOf(n) >= 0 };
    });
  }
  function togglePin(state, name) {
    state = normalizeTabState(state);
    var i = state.pinned.indexOf(name);
    if (i >= 0) state.pinned.splice(i, 1); else state.pinned.push(name);
    return state;
  }
  /* تحريك تاب داخل مجموعته (المثبتة أو العادية) خطوة واحدة */
  function moveTab(state, files, name, dir) {
    state = normalizeTabState(state);
    var sorted = sortTabs(files, state).map(function (t) { return t.name; });
    var i = sorted.indexOf(name), j = i + (dir < 0 ? -1 : 1);
    if (i < 0 || j < 0 || j >= sorted.length) return state;
    var namePinned = state.pinned.indexOf(name) >= 0;
    var otherPinned = state.pinned.indexOf(sorted[j]) >= 0;
    if (namePinned !== otherPinned) return state; /* لا يعبر حد المثبتة */
    var tmp = sorted[i]; sorted[i] = sorted[j]; sorted[j] = tmp;
    state.order = sorted.filter(function (n) { return state.pinned.indexOf(n) < 0; });
    state.pinned = sorted.filter(function (n) { return state.pinned.indexOf(n) >= 0; });
    return state;
  }

  /* ================= Outline هرمي ================= */
  function outlineNode(name, kind, line, indent) {
    return { name: name, kind: kind, line: line, indent: indent, children: [] };
  }
  function buildTree(flat) {
    var roots = [], stack = [];
    flat.forEach(function (n) {
      while (stack.length && stack[stack.length - 1].indent >= n.indent) stack.pop();
      if (stack.length) stack[stack.length - 1].children.push(n); else roots.push(n);
      stack.push(n);
    });
    (function strip(nodes) {
      nodes.forEach(function (n) { delete n.indent; strip(n.children); });
    })(roots);
    return roots;
  }
  function parseOutline(code, filename) {
    var ext = extOf(filename);
    var lines = String(code || '').split('\n'), flat = [], i, line, m, indent;
    function ind(s) {
      var n = 0;
      for (var k = 0; k < s.length; k++) {
        if (s[k] === ' ') n++; else if (s[k] === '\t') n += 4; else break;
      }
      return n;
    }
    if (ext === 'py') {
      for (i = 0; i < lines.length; i++) {
        line = lines[i];
        m = /^(\s*)(?:async\s+)?(class|def)\s+([A-Za-z_]\w*)/.exec(line);
        if (m) flat.push(outlineNode(m[3], m[2] === 'class' ? 'class' : 'function', i + 1, ind(m[1])));
      }
      /* الدوال داخل class تصبح methods في العرض */
      var tree = buildTree(flat);
      (function mark(nodes, inClass) {
        nodes.forEach(function (n) {
          if (inClass && n.kind === 'function') n.kind = 'method';
          mark(n.children, n.kind === 'class');
        });
      })(tree, false);
      return tree;
    }
    if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx'].indexOf(ext) >= 0) {
      for (i = 0; i < lines.length; i++) {
        line = lines[i]; indent = ind(line);
        if ((m = /^(\s*)(?:export\s+)?(?:default\s+)?class\s+([A-Za-z_$][\w$]*)/.exec(line)))
          flat.push(outlineNode(m[2], 'class', i + 1, indent));
        else if ((m = /^(\s*)(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/.exec(line)))
          flat.push(outlineNode(m[2], 'function', i + 1, indent));
        else if ((m = /^(\s*)(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/.exec(line)))
          flat.push(outlineNode(m[2], 'function', i + 1, indent));
        else if (indent > 0 && (m = /^(\s*)(?:static\s+)?(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/.exec(line)) &&
                 ['if', 'for', 'while', 'switch', 'catch', 'return'].indexOf(m[2]) < 0)
          flat.push(outlineNode(m[2], 'method', i + 1, indent));
      }
      return buildTree(flat);
    }
    if (['java', 'cpp', 'cc', 'cxx', 'c', 'h', 'hpp', 'cs', 'kt', 'swift', 'php', 'go', 'rs'].indexOf(ext) >= 0) {
      for (i = 0; i < lines.length; i++) {
        line = lines[i]; indent = ind(line);
        if ((m = /\b(class|struct|interface|enum|namespace|trait)\s+([A-Za-z_]\w*)/.exec(line)) &&
            !/;\s*$/.test(line))
          flat.push(outlineNode(m[2], m[1], i + 1, indent));
        else if ((m = /^\s*(?:func|fn)\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*\(/.exec(line)))
          flat.push(outlineNode(m[1], 'function', i + 1, indent));
        else if ((m = /^\s*(?:public|private|protected|static|final|virtual|override|inline|async|void|int|long|double|float|bool|boolean|char|String|string|auto|var|fun)\b[\w\s<>\[\],*&:]*?\b([A-Za-z_]\w*)\s*\([^;{}]*\)\s*(?:const\s*)?(?:throws\s+[\w,\s]+)?\{/.exec(line)) &&
                 ['if', 'for', 'while', 'switch', 'catch', 'return', 'new'].indexOf(m[1]) < 0)
          flat.push(outlineNode(m[1], indent > 0 ? 'method' : 'function', i + 1, indent));
        else if (ext === 'cpp' || ext === 'cc' || ext === 'cxx') {
          if ((m = /^\s*[\w:<>*&]+\s+([A-Za-z_]\w*(?:::[A-Za-z_]\w*)?)\s*\([^;{}]*\)\s*(?:const\s*)?\{/.exec(line)) &&
              ['if', 'for', 'while', 'switch', 'catch', 'return'].indexOf(m[1]) < 0)
            flat.push(outlineNode(m[1], 'function', i + 1, indent));
        }
      }
      return buildTree(flat);
    }
    return [];
  }

  /* ================= اللقطات (commits) ================= */
  /* snapshot قد تكون: خريطة {path: code}، أو JSON string لها، أو مصفوفة ملفات */
  function normalizeSnapshot(snap) {
    var out = {};
    if (!snap) return out;
    if (typeof snap === 'string') {
      try { snap = JSON.parse(snap); } catch (e) { return out; }
    }
    if (Array.isArray(snap)) {
      snap.forEach(function (f) { var n = fileName(f); if (n) out[n] = fileContent(f); });
      return out;
    }
    if (typeof snap === 'object') {
      Object.keys(snap).forEach(function (k) {
        var v = snap[k];
        out[k] = typeof v === 'string' ? v : fileContent(v);
      });
    }
    return out;
  }
  function normalizeCommits(list) {
    var arr = (Array.isArray(list) ? list : []).map(function (c, i) {
      c = c || {};
      return {
        id: String(c.id || c.sha || ('c' + i + '-' + (c.ts || 0))),
        msg: String(c.msg || c.message || 'لقطة'),
        ts: +c.ts || +c.time || 0,
        parent: c.parent != null ? String(c.parent) : null,
        snapshot: normalizeSnapshot(c.snapshot != null ? c.snapshot : c.files)
      };
    });
    arr.sort(function (a, b) { return a.ts - b.ts; });
    arr.forEach(function (c, i) {
      if (c.parent == null && i > 0) c.parent = arr[i - 1].id;
    });
    return arr;
  }
  function snapshotOfFiles(files) {
    var out = {};
    (files || []).forEach(function (f) {
      var n = fileName(f); if (n) out[n] = fileContent(f);
    });
    return out;
  }
  function makeSnapshot(files, msg, parent, ts) {
    ts = ts || Date.now();
    var snap = snapshotOfFiles(files);
    return {
      id: 's' + ts.toString(36) + '-' + hashStr(JSON.stringify(snap) + ts),
      msg: String(msg || 'لقطة يدوية'), ts: ts,
      parent: parent || null, snapshot: snap
    };
  }
  function timelineForFile(commits, path) {
    var rows = [], prev = null;
    normalizeCommits(commits).forEach(function (c) {
      var has = Object.prototype.hasOwnProperty.call(c.snapshot, path);
      var content = has ? c.snapshot[path] : null;
      if (content !== prev) {
        rows.push({
          id: c.id, msg: c.msg, ts: c.ts,
          status: prev == null && has ? 'أُنشئ' : (!has ? 'حُذف' : 'عُدّل'),
          lines: has ? content.split('\n').length : 0
        });
      }
      prev = content;
    });
    return rows.reverse(); /* الأحدث أولاً */
  }

  /* LCS: خريطة فهرس في a -> فهرس في b للأسطر المتطابقة */
  function lcsMatches(a, b) {
    var n = a.length, m = b.length, map = {};
    if (!n || !m) return map;
    if (n * m > 4000000) { /* ملفات ضخمة: مطابقة موضعية تقريبية */
      for (var k = 0; k < Math.min(n, m); k++) if (a[k] === b[k]) map[k] = k;
      return map;
    }
    var dp = [], i, j;
    for (i = 0; i <= n; i++) { dp.push(new Array(m + 1).fill(0)); }
    for (i = n - 1; i >= 0; i--)
      for (j = m - 1; j >= 0; j--)
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    i = 0; j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { map[i] = j; i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
    }
    return map;
  }

  /* Blame: كل سطر منسوب لآخر لقطة غيّرته (بمطابقة LCS بين اللقطات المتتالية) */
  function blameLines(commits, path, currentCode) {
    var list = normalizeCommits(commits).filter(function (c) {
      return Object.prototype.hasOwnProperty.call(c.snapshot, path);
    });
    var attributed = []; /* [{text, id, msg, ts}] */
    list.forEach(function (c) {
      var lines = c.snapshot[path].split('\n');
      if (!attributed.length) {
        attributed = lines.map(function (t) {
          return { text: t, id: c.id, msg: c.msg, ts: c.ts };
        });
        return;
      }
      var prevTexts = attributed.map(function (r) { return r.text; });
      var match = lcsMatches(prevTexts, lines); /* prevIdx -> newIdx */
      var byNew = {};
      Object.keys(match).forEach(function (k) { byNew[match[k]] = attributed[+k]; });
      attributed = lines.map(function (t, idx) {
        return byNew[idx] || { text: t, id: c.id, msg: c.msg, ts: c.ts };
      });
    });
    if (currentCode != null && String(currentCode) !==
        (list.length ? list[list.length - 1].snapshot[path] : null)) {
      var cur = String(currentCode).split('\n');
      var prevTexts2 = attributed.map(function (r) { return r.text; });
      var match2 = lcsMatches(prevTexts2, cur), byNew2 = {};
      Object.keys(match2).forEach(function (k) { byNew2[match2[k]] = attributed[+k]; });
      attributed = cur.map(function (t, idx) {
        return byNew2[idx] || { text: t, id: 'working', msg: 'غير محفوظ في لقطة', ts: 0 };
      });
    }
    return attributed.map(function (r, i) {
      return { line: i + 1, text: r.text, commitId: r.id, msg: r.msg, ts: r.ts };
    });
  }

  function graphText(commits) {
    var list = normalizeCommits(commits).slice().reverse(); /* الأحدث أولاً */
    if (!list.length) return '(لا توجد لقطات بعد)';
    var ids = {};
    list.forEach(function (c) { ids[c.id] = 1; });
    return list.map(function (c, i) {
      var when = c.ts ? new Date(c.ts).toLocaleString('ar-EG') : 'بدون وقت';
      var parent = c.parent && ids[c.parent] ? c.parent : (c.parent || '—');
      var rail = i === list.length - 1 ? '●' : '●';
      return rail + ' ' + c.id + '  ' + c.msg + '\n│    ' + when + ' · الأب: ' + parent +
        ' · ' + Object.keys(c.snapshot).length + ' ملف';
    }).join('\n');
  }

  /* ================= دمج ثلاثي حقيقي ================= */
  function splitLines(s) { return String(s == null ? '' : s).split('\n'); }
  function eqLines(a, b) {
    return a.length === b.length && a.every(function (x, i) { return x === b[i]; });
  }
  function merge3(base, ours, theirs) {
    var B = splitLines(base), O = splitLines(ours), T = splitLines(theirs);
    var mO = lcsMatches(B, O), mT = lcsMatches(B, T);
    var parts = [], conflicts = [];
    var bi = 0, oi = 0, ti = 0;
    function pushText(lines) {
      if (!lines.length) return;
      var last = parts[parts.length - 1];
      if (last && last.type === 'text') last.lines = last.lines.concat(lines);
      else parts.push({ type: 'text', lines: lines.slice() });
    }
    function chunk(bEnd, oEnd, tEnd) {
      var b = B.slice(bi, bEnd), o = O.slice(oi, oEnd), t = T.slice(ti, tEnd);
      if (eqLines(o, b)) pushText(t);
      else if (eqLines(t, b)) pushText(o);
      else if (eqLines(o, t)) pushText(o);
      else {
        var c = { type: 'conflict', index: conflicts.length, base: b, ours: o, theirs: t };
        conflicts.push(c); parts.push(c);
      }
      bi = bEnd; oi = oEnd; ti = tEnd;
    }
    var i = 0;
    while (i < B.length) {
      if (mO[i] != null && mT[i] != null) {
        /* بداية منطقة مستقرة: ادمج ما قبلها ثم اجمع الأسطر المستقرة */
        chunk(i, mO[i], mT[i]);
        var stable = [];
        while (i < B.length && mO[i] === oi && mT[i] === ti) {
          stable.push(B[i]); i++; oi++; ti++;
        }
        bi = i;
        pushText(stable);
      } else i++;
    }
    chunk(B.length, O.length, T.length);
    return { parts: parts, conflicts: conflicts, clean: conflicts.length === 0,
             text: resolveMerge(parts, []) };
  }
  /* choices[i]: 'ours' | 'theirs' | 'base' — وغيابها يُبقي علامات التعارض */
  function resolveMerge(parts, choices) {
    choices = choices || [];
    var out = [];
    (parts || []).forEach(function (p) {
      if (p.type === 'text') { out = out.concat(p.lines); return; }
      var ch = choices[p.index];
      if (ch === 'ours') out = out.concat(p.ours);
      else if (ch === 'theirs') out = out.concat(p.theirs);
      else if (ch === 'base') out = out.concat(p.base);
      else {
        out.push('<<<<<<< ours'); out = out.concat(p.ours);
        out.push('||||||| base'); out = out.concat(p.base);
        out.push('======='); out = out.concat(p.theirs);
        out.push('>>>>>>> theirs');
      }
    });
    return out.join('\n');
  }

  /* ================= Markdown آمن ================= */
  function mdInline(escaped) {
    var codes = [];
    var s = escaped.replace(/`([^`]+)`/g, function (_, c) {
      codes.push(c); return '\u0001' + (codes.length - 1) + '\u0002';
    });
    /* صور وروابط http/https فقط؛ غيرها يبقى نصاً */
    s = s.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g,
      '<img alt="$1" src="$2" style="max-width:100%">');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/\u0001(\d+)\u0002/g, function (_, n) {
      return '<code>' + codes[+n] + '</code>';
    });
    return s;
  }
  function markdownToHtml(md) {
    var lines = String(md == null ? '' : md).split('\n');
    var html = [], i = 0, line;
    function isTableSep(s) { return /^\s*\|?[\s:|-]+\|?\s*$/.test(s) && s.indexOf('-') >= 0; }
    function cells(s) {
      return s.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
    }
    while (i < lines.length) {
      line = lines[i];
      if (/^\s*```/.test(line)) { /* كود مسيّج: يُهرَّب ولا يُفسَّر */
        var buf = []; i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(lines[i]); i++; }
        i++;
        html.push('<pre dir="ltr" style="overflow:auto"><code>' +
          escapeHtml(buf.join('\n')) + '</code></pre>');
        continue;
      }
      if (/^\s*$/.test(line)) { i++; continue; }
      var h = /^(#{1,6})\s+(.*)$/.exec(line);
      if (h) {
        html.push('<h' + h[1].length + '>' + mdInline(escapeHtml(h[2])) +
          '</h' + h[1].length + '>');
        i++; continue;
      }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { html.push('<hr>'); i++; continue; }
      if (line.indexOf('|') >= 0 && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        var head = cells(line); i += 2;
        var rows = [];
        while (i < lines.length && lines[i].indexOf('|') >= 0 && lines[i].trim()) {
          rows.push(cells(lines[i])); i++;
        }
        html.push('<table border="1" cellspacing="0" cellpadding="4"><thead><tr>' +
          head.map(function (c) { return '<th>' + mdInline(escapeHtml(c)) + '</th>'; }).join('') +
          '</tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr>' + head.map(function (_, k) {
              return '<td>' + mdInline(escapeHtml(r[k] || '')) + '</td>';
            }).join('') + '</tr>';
          }).join('') + '</tbody></table>');
        continue;
      }
      if (/^\s*>\s?/.test(line)) {
        var q = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          q.push(lines[i].replace(/^\s*>\s?/, '')); i++;
        }
        html.push('<blockquote>' + mdInline(escapeHtml(q.join(' '))) + '</blockquote>');
        continue;
      }
      if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
        var ordered = /^\s*\d+[.)]\s+/.test(line), items = [];
        while (i < lines.length &&
               (ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/).test(lines[i])) {
          items.push(lines[i].replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')); i++;
        }
        var tag = ordered ? 'ol' : 'ul';
        html.push('<' + tag + '>' + items.map(function (t) {
          var task = /^\[([ xX])\]\s+(.*)$/.exec(t);
          if (task) return '<li><input type="checkbox" disabled' +
            (task[1].toLowerCase() === 'x' ? ' checked' : '') + '> ' +
            mdInline(escapeHtml(task[2])) + '</li>';
          return '<li>' + mdInline(escapeHtml(t)) + '</li>';
        }).join('') + '</' + tag + '>');
        continue;
      }
      var para = [line]; i++;
      while (i < lines.length && lines[i].trim() &&
             !/^(#{1,6})\s/.test(lines[i]) && !/^\s*```/.test(lines[i]) &&
             !/^\s*[-*+]\s+/.test(lines[i]) && !/^\s*\d+[.)]\s+/.test(lines[i]) &&
             !/^\s*>/.test(lines[i])) { para.push(lines[i]); i++; }
      html.push('<p>' + mdInline(escapeHtml(para.join(' '))) + '</p>');
    }
    return html.join('\n');
  }

  /* ================= معاينة وسائط ================= */
  var MEDIA_MIME = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
    webp: 'image/webp', bmp: 'image/bmp', ico: 'image/x-icon',
    svg: 'image/svg+xml', pdf: 'application/pdf'
  };
  function base64ToBytes(b64) {
    var clean = String(b64 || '').replace(/\s+/g, '');
    if (!clean || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return null;
    try {
      if (typeof Buffer !== 'undefined')
        return new Uint8Array(Buffer.from(clean, 'base64'));
      var bin = atob(clean), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } catch (e) { return null; }
  }
  /* يرجع {kind:'image'|'pdf'|'svg', mime, bytes} أو null */
  function mediaPreview(file) {
    var name = fileName(file), ext = extOf(name), content = fileContent(file);
    var mime = MEDIA_MIME[ext];
    if (!mime) return null;
    var kind = ext === 'pdf' ? 'pdf' : (ext === 'svg' ? 'svg' : 'image');
    var dataUrl = /^data:([^;,]+)(;base64)?,([\s\S]*)$/.exec(content.trim());
    if (dataUrl) {
      if (dataUrl[2]) {
        var b = base64ToBytes(dataUrl[3]);
        return b ? { kind: kind, mime: mime, bytes: b } : null;
      }
      var txt = dataUrl[3];
      try { txt = decodeURIComponent(txt); } catch (e) { /* كما هو */ }
      return { kind: kind, mime: mime, bytes: new TextEncoder().encode(txt) };
    }
    if (ext === 'svg' && /<svg[\s>]/i.test(content))
      return { kind: kind, mime: mime, bytes: new TextEncoder().encode(content) };
    var bytes = base64ToBytes(content);
    return bytes ? { kind: kind, mime: mime, bytes: bytes } : null;
  }

  /* ================= Git stage ================= */
  function toggleStaged(staged, name) {
    var list = Array.isArray(staged) ? staged.slice() : [];
    var i = list.indexOf(name);
    if (i >= 0) list.splice(i, 1); else list.push(name);
    return list;
  }

  /* ================= Stash متعدد ================= */
  function stashPush(list, entry) {
    var out = Array.isArray(list) ? list.slice() : [];
    out.unshift({
      id: entry.id || ('stash-' + (entry.ts || Date.now()).toString(36) + '-' +
        hashStr(JSON.stringify(entry.snapshot || {}))),
      msg: String(entry.msg || 'stash'), ts: entry.ts || Date.now(),
      snapshot: normalizeSnapshot(entry.snapshot)
    });
    return out;
  }
  function stashFind(list, id) {
    return (Array.isArray(list) ? list : []).filter(function (s) { return s.id === id; })[0] || null;
  }
  function stashApply(list, id) { /* يبقي العنصر */
    var entry = stashFind(list, id);
    return entry ? { entry: entry, list: (list || []).slice() } : null;
  }
  function stashPop(list, id) { /* يطبق ويحذف */
    var entry = stashFind(list, id);
    if (!entry) return null;
    return { entry: entry, list: (list || []).filter(function (s) { return s.id !== id; }) };
  }
  function stashDrop(list, id) {
    return (Array.isArray(list) ? list : []).filter(function (s) { return s.id !== id; });
  }

  /* ================= كتالوج إضافات محلي آمن ================= */
  /* كل إضافة صفحة محلية ثابتة تعمل داخل iframe معزول (sandbox بلا
     allow-same-origin) وبلا أي وصول لملفاتك أو الشبكة؛ الصلاحيات معلنة. */
  function miniTool(bodyJs, placeholder) {
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
      '<style>body{font-family:sans-serif;background:#14101f;color:#eee;margin:8px}' +
      'textarea{width:100%;height:90px;background:#1e1830;color:#eee;border:1px solid #443a66}' +
      'button{background:#6d4bd8;color:#fff;border:0;padding:6px 14px;border-radius:6px}' +
      'pre{white-space:pre-wrap;direction:ltr;text-align:left}</style></head><body>' +
      '<textarea id="t" placeholder="' + placeholder + '"></textarea>' +
      '<p><button id="b">تنفيذ</button></p><pre id="o"></pre>' +
      '<script>document.getElementById("b").onclick=function(){' +
      'var t=document.getElementById("t").value,o=document.getElementById("o");' +
      bodyJs + '};<\/script></body></html>';
  }
  var EXTENSIONS = [
    { id: 'word-count', title: 'عدّاد الكلمات والحروف',
      desc: 'يحسب الكلمات والأسطر والحروف لنص تلصقه بنفسك.',
      permissions: ['عرض فقط داخل إطار معزول', 'لا قراءة لملفاتك', 'لا شبكة'],
      html: miniTool('o.textContent="words: "+(t.trim()?t.trim().split(/\\s+/).length:0)' +
        '+"\\nlines: "+t.split("\\n").length+"\\nchars: "+t.length;', 'الصق النص هنا') },
    { id: 'json-format', title: 'منسّق JSON',
      desc: 'ينسّق JSON ويتحقق من سلامته داخل الإطار المعزول.',
      permissions: ['عرض فقط داخل إطار معزول', 'لا قراءة لملفاتك', 'لا شبكة'],
      html: miniTool('try{o.textContent=JSON.stringify(JSON.parse(t),null,2)}' +
        'catch(e){o.textContent="JSON غير صالح: "+e.message}', '{"a":1}') },
    { id: 'color-convert', title: 'محوّل ألوان HEX/RGB',
      desc: 'يحوّل بين صيغ الألوان الشائعة.',
      permissions: ['عرض فقط داخل إطار معزول', 'لا قراءة لملفاتك', 'لا شبكة'],
      html: miniTool('var m=/^#?([0-9a-f]{6})$/i.exec(t.trim());' +
        'if(m){var n=parseInt(m[1],16);o.textContent="rgb("+(n>>16)+", "+((n>>8)&255)+", "+(n&255)+")"}' +
        'else{var r=/rgb\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)\\s*\\)/.exec(t);' +
        'o.textContent=r?"#"+[r[1],r[2],r[3]].map(function(x){return (+x).toString(16).padStart(2,"0")}).join("")' +
        ':"اكتب #RRGGBB أو rgb(r,g,b)"}', '#6d4bd8') },
    { id: 'uuid-gen', title: 'مولّد UUID',
      desc: 'يولّد معرّفات UUID عشوائية محلياً.',
      permissions: ['عرض فقط داخل إطار معزول', 'لا قراءة لملفاتك', 'لا شبكة'],
      html: miniTool('var a=new Uint8Array(16);crypto.getRandomValues(a);' +
        'a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;' +
        'var h=[...a].map(function(x){return x.toString(16).padStart(2,"0")}).join("");' +
        'o.textContent=h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);',
        'اضغط تنفيذ') }
  ];
  function toggleExtension(enabled, id) {
    var out = {};
    Object.keys(enabled || {}).forEach(function (k) { out[k] = !!enabled[k]; });
    out[id] = !out[id];
    return out;
  }

  /* ================= بحث الإعدادات ================= */
  var SETTINGS_CATALOG = [
    { key: 'fontSize', title: 'حجم خط المحرر', desc: 'حجم خط كتابة الكود بالبكسل' },
    { key: 'lineHeight', title: 'ارتفاع السطر', desc: 'المسافة الرأسية بين الأسطر' },
    { key: 'theme', title: 'السمة', desc: 'ألوان المحرر والواجهة' },
    { key: 'wordWrap', title: 'لفّ الأسطر الطويلة', desc: 'كسر الأسطر الطويلة بصرياً' },
    { key: 'tabSize', title: 'حجم المسافة البادئة', desc: 'عدد المسافات في Tab' },
    { key: 'minimap', title: 'الخريطة المصغرة', desc: 'إظهار minimap بجانب الكود' },
    { key: 'lineNumbers', title: 'أرقام الأسطر', desc: 'إظهار أرقام الأسطر' },
    { key: 'autoSave', title: 'الحفظ التلقائي', desc: 'حفظ الملفات تلقائياً' },
    { key: 'formatOnSave', title: 'تنسيق عند الحفظ', desc: 'تنسيق الكود قبل الحفظ' },
    { key: 'language', title: 'لغة الواجهة', desc: 'عربي / English' }
  ];
  function flattenSettings(obj, prefix, out) {
    out = out || []; prefix = prefix || '';
    if (!obj || typeof obj !== 'object') return out;
    Object.keys(obj).forEach(function (k) {
      var v = obj[k], path = prefix ? prefix + '.' + k : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) flattenSettings(v, path, out);
      else out.push({ key: path, value: v });
    });
    return out;
  }
  function settingsIndex(settings) {
    var flat = flattenSettings(settings || {});
    var byKey = {};
    flat.forEach(function (r) { byKey[r.key] = r.value; });
    var rows = SETTINGS_CATALOG.map(function (c) {
      return { key: c.key, title: c.title, desc: c.desc,
               value: byKey[c.key], known: true };
    });
    flat.forEach(function (r) {
      if (!SETTINGS_CATALOG.some(function (c) { return c.key === r.key; }))
        rows.push({ key: r.key, title: r.key, desc: '', value: r.value, known: false });
    });
    return rows;
  }
  function searchSettings(query, settings) {
    var q = String(query || '').trim().toLowerCase();
    var rows = settingsIndex(settings);
    if (!q) return rows;
    return rows.filter(function (r) {
      return (r.key + ' ' + r.title + ' ' + r.desc).toLowerCase().indexOf(q) >= 0;
    });
  }
  function setSettingPath(settings, path, value) {
    var parts = String(path).split('.'), cur = settings;
    for (var i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
    return settings;
  }

  /* ================= اختصارات قابلة لإعادة التعيين ================= */
  var DEFAULT_BINDINGS = {
    'snapshot': { title: 'تسجيل لقطة يدوية', keys: 'Ctrl+Shift+S' },
    'outline': { title: 'مخطط الملف (Outline)', keys: 'Ctrl+Shift+O' },
    'markdown-preview': { title: 'معاينة Markdown', keys: 'Ctrl+Shift+V' },
    'toggle-pin': { title: 'تثبيت/إلغاء تثبيت التاب الحالي', keys: 'Ctrl+Shift+P' },
    'stage-current': { title: 'Stage/إلغاء للملف الحالي', keys: 'Ctrl+Shift+G' },
    'settings-search': { title: 'بحث الإعدادات', keys: 'Ctrl+,' }
  };
  function normalizeCombo(ev) {
    if (!ev) return '';
    if (typeof ev === 'string') {
      var parts = ev.split('+').map(function (p) { return p.trim(); }).filter(Boolean);
      var mods = [], key = '';
      parts.forEach(function (p) {
        var l = p.toLowerCase();
        if (l === 'ctrl' || l === 'control') mods.push('Ctrl');
        else if (l === 'alt') mods.push('Alt');
        else if (l === 'shift') mods.push('Shift');
        else if (l === 'meta' || l === 'cmd' || l === 'command') mods.push('Meta');
        else key = p.length === 1 ? p.toUpperCase() : p;
      });
      var order = ['Ctrl', 'Alt', 'Shift', 'Meta'];
      mods = order.filter(function (m) { return mods.indexOf(m) >= 0; });
      return key ? mods.concat([key]).join('+') : '';
    }
    var mods2 = [];
    if (ev.ctrlKey) mods2.push('Ctrl');
    if (ev.altKey) mods2.push('Alt');
    if (ev.shiftKey) mods2.push('Shift');
    if (ev.metaKey) mods2.push('Meta');
    var k = String(ev.key || '');
    if (['Control', 'Alt', 'Shift', 'Meta'].indexOf(k) >= 0) return '';
    if (k === ' ') k = 'Space';
    else if (k.length === 1) k = k.toUpperCase();
    return k ? mods2.concat([k]).join('+') : '';
  }
  function mergeBindings(saved) {
    var out = clone(DEFAULT_BINDINGS);
    Object.keys(saved || {}).forEach(function (cmd) {
      if (out[cmd] && typeof saved[cmd] === 'string') out[cmd].keys = saved[cmd];
      else if (out[cmd] && saved[cmd] && saved[cmd].keys) out[cmd].keys = saved[cmd].keys;
    });
    return out;
  }
  /* يرجع {bindings} أو {error} عند تعارض مع أمر آخر أو تركيبة غير آمنة */
  function rebind(bindings, command, combo) {
    var normalized = normalizeCombo(combo);
    if (!normalized) return { error: 'تركيبة فارغة' };
    if (!/^(Ctrl|Alt|Meta)\+/.test(normalized) && !/^F\d{1,2}$/.test(normalized))
      return { error: 'لازم Ctrl أو Alt أو Meta (أو مفتاح F) حتى لا نسرق الكتابة' };
    var out = clone(bindings);
    if (!out[command]) return { error: 'أمر غير معروف' };
    var clash = Object.keys(out).filter(function (c) {
      return c !== command && normalizeCombo(out[c].keys) === normalized;
    })[0];
    if (clash) return { error: 'مستخدمة في: ' + out[clash].title };
    out[command].keys = normalized;
    return { bindings: out };
  }
  function matchBinding(bindings, combo) {
    var n = normalizeCombo(combo);
    if (!n) return null;
    var found = Object.keys(bindings || {}).filter(function (c) {
      return normalizeCombo(bindings[c].keys) === n;
    })[0];
    return found || null;
  }

  /* ================= Profiles ================= */
  function saveProfile(profiles, name, settings, ts) {
    var out = clone(profiles || {});
    out[String(name)] = { settings: clone(settings || {}), ts: ts || Date.now() };
    return out;
  }
  function applyProfile(profiles, name) {
    var p = (profiles || {})[name];
    return p ? clone(p.settings || {}) : null;
  }
  function deleteProfile(profiles, name) {
    var out = clone(profiles || {});
    delete out[name];
    return out;
  }

  /* ================= CSS مخصص آمن (متغيرات بيضاء فقط) ================= */
  var CSS_VAR_WHITELIST = ['--accent', '--bg', '--surface', '--surface-muted',
    '--text', '--muted', '--border', '--code-font-size', '--editor-font-size',
    '--radius'];
  function safeCssValue(v) {
    v = String(v || '').trim();
    if (!v || v.length > 60) return null;
    if (/url\s*\(|expression|javascript:|[<>{};@\\]/.test(v)) return null;
    if (/^#[0-9a-fA-F]{3,8}$/.test(v)) return v;
    if (/^(rgb|rgba|hsl|hsla)\(\s*[\d.,%\s/]+\)$/.test(v)) return v;
    if (/^\d+(\.\d+)?(px|rem|em|%)$/.test(v)) return v;
    if (/^[a-zA-Z]+$/.test(v)) return v; /* اسم لون بسيط */
    return null;
  }
  /* يقبل أسطر --var: value; فقط، ويرفض أي شيء آخر */
  function sanitizeCssVars(text) {
    var vars = {}, rejected = [];
    String(text || '').split('\n').forEach(function (raw) {
      var line = raw.trim();
      if (!line || line.indexOf('/*') === 0) return;
      var m = /^(--[a-zA-Z][\w-]*)\s*:\s*([^;]+);?$/.exec(line);
      if (!m) { rejected.push(line); return; }
      if (CSS_VAR_WHITELIST.indexOf(m[1]) < 0) { rejected.push(line); return; }
      var v = safeCssValue(m[2]);
      if (!v) { rejected.push(line); return; }
      vars[m[1]] = v;
    });
    var css = Object.keys(vars).length
      ? ':root{' + Object.keys(vars).map(function (k) {
          return k + ':' + vars[k];
        }).join(';') + '}'
      : '';
    return { vars: vars, css: css, rejected: rejected };
  }

  /* ================= طبقة ctx والتخزين ================= */
  var lastCtx = null, mergeState = null, captureCommand = null, mediaUrl = null;
  var memoryStore = {};
  function store(ctx) {
    if (ctx && ctx.storage && ctx.storage.getItem) return ctx.storage;
    try { if (typeof localStorage !== 'undefined') return localStorage; } catch (e) { /* ignore */ }
    return {
      getItem: function (k) { return k in memoryStore ? memoryStore[k] : null; },
      setItem: function (k, v) { memoryStore[k] = String(v); }
    };
  }
  function key(ctx, kind, perProject) {
    return 'nxcomplete:wg:' + kind +
      (perProject ? ':' + projectKey(ctx && ctx.project && ctx.project()) : '');
  }
  function readJSON(ctx, kind, perProject, fallback) {
    try {
      var raw = store(ctx).getItem(key(ctx, kind, perProject));
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(ctx, kind, perProject, value) {
    try { store(ctx).setItem(key(ctx, kind, perProject), JSON.stringify(value)); }
    catch (e) { if (ctx && ctx.toast) ctx.toast('تعذر الحفظ محلياً: ' + e.message); }
  }
  function allCommits(ctx) {
    var proj = ctx.project && ctx.project();
    var fromProject = proj && Array.isArray(proj.commits) ? proj.commits : [];
    var stored = readJSON(ctx, 'snapshots', true, []);
    var seen = {}, merged = [];
    normalizeCommits(fromProject.concat(stored)).forEach(function (c) {
      if (!seen[c.id]) { seen[c.id] = 1; merged.push(c); }
    });
    return merged;
  }
  function saveManualSnapshot(ctx, msg) {
    var commits = allCommits(ctx);
    var parent = commits.length ? commits[commits.length - 1].id : null;
    var snap = makeSnapshot(ctx.files ? ctx.files() : [], msg, parent);
    var stored = readJSON(ctx, 'snapshots', true, []);
    stored.push(snap);
    if (stored.length > 50) stored = stored.slice(stored.length - 50);
    writeJSON(ctx, 'snapshots', true, stored);
    return snap;
  }
  /* تطبيق خريطة ملفات على ملفات المشروع الحالية + المحرر للملف الحالي */
  function applySnapshot(ctx, snapMap) {
    var files = ctx.files ? ctx.files() : [];
    var applied = 0, missing = [];
    files.forEach(function (f) {
      var n = fileName(f);
      if (Object.prototype.hasOwnProperty.call(snapMap, n)) {
        setFileContent(f, snapMap[n]); applied++;
      }
    });
    Object.keys(snapMap).forEach(function (n) {
      if (!files.some(function (f) { return fileName(f) === n; })) missing.push(n);
    });
    var cur = ctx.file && ctx.file();
    if (cur && Object.prototype.hasOwnProperty.call(snapMap, fileName(cur)) && ctx.setCode)
      ctx.setCode(snapMap[fileName(cur)]);
    return { applied: applied, missing: missing };
  }
  function askConfirm(msg) {
    return typeof confirm === 'function' ? confirm(msg) : false;
  }
  function askPrompt(msg, def) {
    return typeof prompt === 'function' ? prompt(msg, def || '') : null;
  }
  function gotoLine(ctx, line) {
    try {
      var ed = ctx.editor && ctx.editor();
      if (!ed) return;
      if (ed.setPosition) ed.setPosition({ lineNumber: line, column: 1 });
      if (ed.revealLineInCenter) ed.revealLineInCenter(line);
      if (ed.focus) ed.focus();
    } catch (e) { /* المحرر غير جاهز */ }
  }

  /* ================= واجهة اللوحات ================= */
  var BTN = 'style="margin:2px;padding:4px 10px;border-radius:6px;cursor:pointer"';
  function btn(action, value, label) {
    return '<button ' + BTN + ' data-v="' + escapeHtml(encodeURIComponent(value == null ? '' : value)) +
      '" onclick="NXCompleteWorkspaceGit.action(\'' + action + '\',this.dataset.v)">' +
      escapeHtml(label) + '</button>';
  }
  function panel(ctx, title, html) { if (ctx.openPanel) ctx.openPanel(title, html); }
  function when(ts) { return ts ? new Date(ts).toLocaleString('ar-EG') : 'بدون وقت'; }

  function renderTabs(ctx) {
    var state = normalizeTabState(readJSON(ctx, 'tabs', true, {}));
    var tabs = sortTabs(ctx.files ? ctx.files() : [], state);
    var cur = fileName(ctx.file && ctx.file());
    panel(ctx, 'تابات مساحة العمل',
      '<p>المثبتة أولاً. الترتيب محفوظ لهذا المشروع.</p>' +
      (tabs.length ? tabs.map(function (t) {
        return '<div dir="ltr" style="text-align:left;padding:4px 0">' +
          (t.pinned ? '📌 ' : '') + '<b>' + escapeHtml(t.name) + '</b>' +
          (t.name === cur ? ' (الحالي)' : '') +
          btn('tab-pin', t.name, t.pinned ? 'إلغاء التثبيت' : 'تثبيت') +
          btn('tab-up', t.name, '↑') + btn('tab-down', t.name, '↓') + '</div>';
      }).join('') : '<p>لا توجد ملفات.</p>'));
  }
  function renderSplit(ctx) {
    var state = readJSON(ctx, 'split', true, {});
    var files = ctx.files ? ctx.files() : [];
    var cur = ctx.file && ctx.file();
    var secondary = files.filter(function (f) {
      return fileName(f) === state.secondary;
    })[0];
    var shown = state.swapped ? cur : secondary;
    panel(ctx, 'محرر مقسوم (Split)',
      '<p>اختر ملفاً ثانياً للعرض والمقارنة بجانب «' + escapeHtml(fileName(cur)) + '»:</p>' +
      files.map(function (f) {
        return btn('split-choose', fileName(f), fileName(f));
      }).join('') +
      (shown
        ? '<h4 dir="ltr" style="text-align:left">' + escapeHtml(fileName(shown)) +
          (state.swapped ? ' (الأساسي بعد التبديل)' : ' (الثانوي)') + '</h4>' +
          btn('split-swap', '', '⇄ تبديل العرض') +
          (secondary ? btn('split-load', '', 'تحميل الثانوي في المحرر (يحل محل الحالي)') : '') +
          '<pre dir="ltr" style="overflow:auto;max-height:50vh;text-align:left">' +
          escapeHtml(fileContent(shown)) + '</pre>'
        : '<p>لم يُختر ملف ثانٍ بعد.</p>'));
  }
  function renderOutline(ctx) {
    var cur = ctx.file && ctx.file();
    var tree = parseOutline(fileContent(cur), fileName(cur));
    function render(nodes) {
      if (!nodes.length) return '';
      return '<ul style="margin:2px 0;padding-inline-start:18px">' + nodes.map(function (n) {
        return '<li><button ' + BTN + ' data-v="' + n.line +
          '" onclick="NXCompleteWorkspaceGit.action(\'goto\',this.dataset.v)">' +
          escapeHtml(n.kind) + ' · ' + escapeHtml(n.name) + ' :' + n.line + '</button>' +
          render(n.children) + '</li>';
      }).join('') + '</ul>';
    }
    panel(ctx, 'Outline — ' + fileName(cur),
      tree.length ? render(tree)
        : '<p>لا رموز معروفة في هذا الملف (يدعم Python وJS/TS وC++/Java وأقاربها).</p>');
  }
  function renderTimeline(ctx) {
    var cur = fileName(ctx.file && ctx.file());
    var rows = timelineForFile(allCommits(ctx), cur);
    panel(ctx, 'Timeline — ' + cur,
      btn('snapshot', '', '＋ تسجيل لقطة يدوية الآن') +
      (rows.length ? rows.map(function (r) {
        return '<div style="padding:4px 0">● <b>' + escapeHtml(r.msg) + '</b> · ' +
          escapeHtml(r.status) + ' · ' + r.lines + ' سطر · ' + when(r.ts) +
          btn('timeline-restore', r.id, 'استرجاع هذا الملف من اللقطة') + '</div>';
      }).join('') : '<p>لا لقطات لهذا الملف بعد. سجّل لقطة يدوية لتبدأ السجل.</p>'));
  }
  function renderStage(ctx) {
    var staged = readJSON(ctx, 'staged', true, []);
    var files = ctx.files ? ctx.files() : [];
    panel(ctx, 'Git Stage',
      '<p>المُجهّزة (staged): <b>' + staged.length + '</b> من ' + files.length + '</p>' +
      btn('stage-all', '', 'Stage الكل') + btn('unstage-all', '', 'إلغاء الكل') +
      files.map(function (f) {
        var n = fileName(f), on = staged.indexOf(n) >= 0;
        return '<div dir="ltr" style="text-align:left;padding:3px 0">' +
          (on ? '☑ ' : '☐ ') + escapeHtml(n) +
          btn('stage-toggle', n, on ? 'Unstage' : 'Stage') + '</div>';
      }).join(''));
  }
  function renderStash(ctx) {
    var list = readJSON(ctx, 'stashes', true, []);
    panel(ctx, 'Stash',
      btn('stash-push', '', '＋ Stash لشغلي الحالي') +
      (list.length ? list.map(function (s) {
        return '<div style="padding:4px 0">🗄 <b>' + escapeHtml(s.msg) + '</b> · ' +
          when(s.ts) + ' · ' + Object.keys(s.snapshot || {}).length + ' ملف' +
          btn('stash-apply', s.id, 'Apply') + btn('stash-pop', s.id, 'Pop') +
          btn('stash-drop', s.id, 'Drop') + '</div>';
      }).join('') : '<p>لا Stash محفوظ.</p>'));
  }
  function renderExtensions(ctx) {
    var enabled = readJSON(ctx, 'extensions', false, {});
    panel(ctx, 'الإضافات المحلية',
      '<p>كتالوج محلي مفحوص: كل إضافة تعمل في إطار معزول بلا شبكة وبلا وصول لملفاتك.</p>' +
      EXTENSIONS.map(function (ext) {
        var on = !!enabled[ext.id];
        return '<div style="border:1px solid #443a66;border-radius:8px;padding:8px;margin:6px 0">' +
          '<b>' + escapeHtml(ext.title) + '</b>' + btn('ext-toggle', ext.id, on ? 'تعطيل' : 'تفعيل') +
          '<div>' + escapeHtml(ext.desc) + '</div>' +
          '<div style="opacity:.8">الصلاحيات: ' + escapeHtml(ext.permissions.join(' · ')) + '</div>' +
          (on ? '<iframe sandbox="allow-scripts" title="' + escapeHtml(ext.title) +
            '" style="width:100%;height:240px;border:0" srcdoc="' +
            escapeHtml(ext.html) + '"></iframe>' : '') + '</div>';
      }).join(''));
  }
  function renderSettings(ctx) {
    var rows = settingsIndex(ctx.settings ? ctx.settings() : {});
    panel(ctx, 'بحث الإعدادات',
      '<input style="width:100%;padding:8px" placeholder="ابحث: خط، سمة، fontSize…" ' +
      'oninput="NXCompleteWorkspaceGit.action(\'settings-filter\',this.value)">' +
      rows.map(function (r) {
        return '<div data-setting-row="' + escapeHtml((r.key + ' ' + r.title + ' ' + r.desc).toLowerCase()) +
          '" style="padding:4px 0"><b>' + escapeHtml(r.title) + '</b> ' +
          '<span dir="ltr">(' + escapeHtml(r.key) + ' = ' +
          escapeHtml(r.value === undefined ? 'غير مضبوط' : JSON.stringify(r.value)) + ')</span>' +
          (r.desc ? '<div style="opacity:.8">' + escapeHtml(r.desc) + '</div>' : '') +
          btn('setting-edit', r.key, typeof r.value === 'boolean' ? 'تبديل' : 'تعديل') + '</div>';
      }).join(''));
  }
  function renderBindings(ctx) {
    var bindings = mergeBindings(readJSON(ctx, 'bindings', false, {}));
    panel(ctx, 'اختصارات لوحة المفاتيح',
      '<p>اضغط «إعادة تعيين» ثم اضغط التركيبة الجديدة. الحفظ فوري والتنفيذ يعمل داخل المحرر.</p>' +
      Object.keys(bindings).map(function (cmd) {
        return '<div style="padding:4px 0"><b>' + escapeHtml(bindings[cmd].title) + '</b> ' +
          '<span dir="ltr">' + escapeHtml(bindings[cmd].keys) + '</span>' +
          btn('binding-capture', cmd, captureCommand === cmd ? '…اضغط التركيبة الآن' : 'إعادة تعيين') +
          btn('binding-run', cmd, 'تنفيذ الآن') + '</div>';
      }).join('') + btn('binding-reset', '', 'استرجاع الافتراضية'));
  }
  function renderProfiles(ctx) {
    var profiles = readJSON(ctx, 'profiles', false, {});
    var names = Object.keys(profiles);
    panel(ctx, 'Profiles الإعدادات',
      btn('profile-save', '', '＋ حفظ الإعدادات الحالية كـProfile') +
      (names.length ? names.map(function (n) {
        return '<div style="padding:4px 0"><b>' + escapeHtml(n) + '</b> · ' +
          when(profiles[n].ts) + btn('profile-apply', n, 'تبديل إليه') +
          btn('profile-delete', n, 'حذف') + '</div>';
      }).join('') : '<p>لا Profiles محفوظة.</p>'));
  }
  function applyCustomCss(css) {
    if (typeof document === 'undefined') return;
    var el = document.getElementById('nxcomplete-custom-css');
    if (!css) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('style');
      el.id = 'nxcomplete-custom-css';
      document.head.appendChild(el);
    }
    el.textContent = css;
  }
  function renderCss(ctx) {
    var saved = readJSON(ctx, 'custom-css', false, { raw: '', css: '' });
    panel(ctx, 'CSS مخصص آمن',
      '<p>متغيرات CSS فقط من قائمة بيضاء (' +
      escapeHtml(CSS_VAR_WHITELIST.join('، ')) +
      ') وبقيم ألوان/مقاسات آمنة. أي شيء آخر يُرفض ويُعرض لك.</p>' +
      '<textarea id="nxwg-css" dir="ltr" style="width:100%;height:120px;text-align:left" ' +
      'placeholder="--accent: #8b5cf6;">' + escapeHtml(saved.raw || '') + '</textarea>' +
      '<button ' + BTN + ' onclick="NXCompleteWorkspaceGit.action(\'css-apply\',' +
      'document.getElementById(\'nxwg-css\').value)">تطبيق وحفظ</button>' +
      btn('css-restore', '', 'استرجاع (إزالة المخصص)'));
  }
  function renderMerge(ctx) {
    var commits = allCommits(ctx);
    var cur = fileName(ctx.file && ctx.file());
    if (!mergeState || !mergeState.parts) {
      panel(ctx, 'دمج ثلاثي — ' + cur,
        '<p>الدمج: <b>ours</b> = ملفك الحالي، <b>base</b> و<b>theirs</b> من لقطتين تختارهما.</p>' +
        '<h4>1) اختر base</h4>' + commits.map(function (c) {
          return btn('merge-base', c.id, c.msg + ' (' + when(c.ts) + ')');
        }).join('') +
        (mergeState && mergeState.baseId
          ? '<h4>2) اختر theirs</h4>' + commits.filter(function (c) {
              return c.id !== mergeState.baseId;
            }).map(function (c) {
              return btn('merge-theirs', c.id, c.msg + ' (' + when(c.ts) + ')');
            }).join('')
          : '') +
        (commits.length < 2 ? '<p>تحتاج لقطتين على الأقل — سجّل لقطات من Timeline.</p>' : ''));
      return;
    }
    var r = mergeState.result;
    panel(ctx, 'نتيجة الدمج — ' + cur,
      (r.clean ? '<p>✅ دمج نظيف بلا تعارض.</p>'
               : '<p>⚠️ ' + r.conflicts.length + ' تعارض — اختر لكل واحد:</p>') +
      r.conflicts.map(function (c) {
        var ch = mergeState.choices[c.index];
        return '<div style="border:1px solid #664;border-radius:8px;padding:6px;margin:6px 0">' +
          '<b>تعارض ' + (c.index + 1) + '</b>' +
          btn('merge-choose', c.index + ':ours', (ch === 'ours' ? '✓ ' : '') + 'ours (الحالي)') +
          btn('merge-choose', c.index + ':theirs', (ch === 'theirs' ? '✓ ' : '') + 'theirs') +
          btn('merge-choose', c.index + ':base', (ch === 'base' ? '✓ ' : '') + 'base') +
          '<pre dir="ltr" style="overflow:auto;text-align:left">ours:\n' +
          escapeHtml(c.ours.join('\n')) + '\ntheirs:\n' +
          escapeHtml(c.theirs.join('\n')) + '</pre></div>';
      }).join('') +
      '<h4>المعاينة</h4><pre dir="ltr" style="overflow:auto;max-height:40vh;text-align:left">' +
      escapeHtml(resolveMerge(r.parts, mergeState.choices)) + '</pre>' +
      btn('merge-apply', '', 'تطبيق على الملف الحالي') +
      btn('merge-reset', '', 'بدء من جديد'));
  }

  /* ================= أفعال أزرار اللوحات ================= */
  function dec(v) { try { return decodeURIComponent(v || ''); } catch (e) { return v || ''; } }
  function toast(ctx, msg) { if (ctx && ctx.toast) ctx.toast(msg); }

  var COMMAND_TO_ITEM = {
    'snapshot': 'snapshot', 'outline': 'outline',
    'markdown-preview': 'markdown-preview', 'toggle-pin': 'tabs',
    'stage-current': 'git-stage', 'settings-search': 'settings-search'
  };
  var items = []; /* تُملأ أسفل، وتستخدمها الاختصارات */

  function runCommand(ctx, command) {
    if (!ctx) return;
    if (command === 'toggle-pin') {
      var name = fileName(ctx.file && ctx.file());
      var state = togglePin(readJSON(ctx, 'tabs', true, {}), name);
      writeJSON(ctx, 'tabs', true, state);
      toast(ctx, (state.pinned.indexOf(name) >= 0 ? '📌 ثُبّت ' : 'أُلغي تثبيت ') + name);
      return;
    }
    if (command === 'stage-current') {
      var n = fileName(ctx.file && ctx.file());
      var staged = toggleStaged(readJSON(ctx, 'staged', true, []), n);
      writeJSON(ctx, 'staged', true, staged);
      toast(ctx, (staged.indexOf(n) >= 0 ? '☑ Staged ' : '☐ Unstaged ') + n);
      return;
    }
    var item = items.filter(function (i) { return i.id === COMMAND_TO_ITEM[command]; })[0];
    if (item) item.run(ctx);
  }

  function action(name, rawValue) {
    var ctx = lastCtx;
    if (!ctx) return;
    var value = dec(rawValue);
    var state, list, commits, entry, res;
    switch (name) {
      case 'tab-pin':
        state = togglePin(readJSON(ctx, 'tabs', true, {}), value);
        writeJSON(ctx, 'tabs', true, state); renderTabs(ctx); break;
      case 'tab-up': case 'tab-down':
        state = moveTab(readJSON(ctx, 'tabs', true, {}),
          ctx.files ? ctx.files() : [], value, name === 'tab-up' ? -1 : 1);
        writeJSON(ctx, 'tabs', true, state); renderTabs(ctx); break;
      case 'split-choose':
        state = readJSON(ctx, 'split', true, {});
        state.secondary = value; state.swapped = false;
        writeJSON(ctx, 'split', true, state); renderSplit(ctx); break;
      case 'split-swap':
        state = readJSON(ctx, 'split', true, {});
        state.swapped = !state.swapped;
        writeJSON(ctx, 'split', true, state); renderSplit(ctx); break;
      case 'split-load':
        state = readJSON(ctx, 'split', true, {});
        entry = (ctx.files ? ctx.files() : []).filter(function (f) {
          return fileName(f) === state.secondary;
        })[0];
        if (entry && askConfirm('سيحل محتوى «' + state.secondary +
            '» محل محتوى الملف الحالي في المحرر. متأكد؟')) {
          ctx.setCode(fileContent(entry));
          toast(ctx, 'حُمّل ' + state.secondary + ' في المحرر');
        }
        break;
      case 'goto': gotoLine(ctx, +value || 1); break;
      case 'snapshot': {
        var msg = askPrompt('رسالة اللقطة:', 'لقطة يدوية');
        if (msg == null) break;
        var snap = saveManualSnapshot(ctx, msg || 'لقطة يدوية');
        toast(ctx, '📸 سُجّلت لقطة ' + snap.id);
        renderTimeline(ctx);
        break;
      }
      case 'timeline-restore': {
        commits = allCommits(ctx);
        entry = commits.filter(function (c) { return c.id === value; })[0];
        var curName = fileName(ctx.file && ctx.file());
        if (entry && Object.prototype.hasOwnProperty.call(entry.snapshot, curName) &&
            askConfirm('استرجاع «' + curName + '» من لقطة «' + entry.msg + '»؟')) {
          ctx.setCode(entry.snapshot[curName]);
          toast(ctx, 'استرُجع ' + curName);
        } else if (entry) toast(ctx, 'الملف غير موجود في هذه اللقطة');
        break;
      }
      case 'stage-toggle':
        list = toggleStaged(readJSON(ctx, 'staged', true, []), value);
        writeJSON(ctx, 'staged', true, list); renderStage(ctx); break;
      case 'stage-all':
        writeJSON(ctx, 'staged', true,
          (ctx.files ? ctx.files() : []).map(fileName).filter(Boolean));
        renderStage(ctx); break;
      case 'unstage-all':
        writeJSON(ctx, 'staged', true, []); renderStage(ctx); break;
      case 'cherry-pick': {
        commits = allCommits(ctx);
        entry = commits.filter(function (c) { return c.id === value; })[0];
        if (!entry) break;
        if (!askConfirm('Cherry-pick لقطة «' + entry.msg + '»: سيُطبَّق محتوى ' +
            Object.keys(entry.snapshot).length + ' ملف على ملفات المشروع الحالية. متأكد؟'))
          break;
        res = applySnapshot(ctx, entry.snapshot);
        toast(ctx, '🍒 طُبّق على ' + res.applied + ' ملف' +
          (res.missing.length ? ' (غير موجودة حالياً: ' + res.missing.join('، ') + ')' : ''));
        break;
      }
      case 'stash-push': {
        var smsg = askPrompt('رسالة الـStash:', 'شغل قيد التقدم');
        if (smsg == null) break;
        list = stashPush(readJSON(ctx, 'stashes', true, []), {
          msg: smsg || 'stash', snapshot: snapshotOfFiles(ctx.files ? ctx.files() : [])
        });
        writeJSON(ctx, 'stashes', true, list);
        toast(ctx, '🗄 حُفظ Stash'); renderStash(ctx);
        break;
      }
      case 'stash-apply': case 'stash-pop': {
        list = readJSON(ctx, 'stashes', true, []);
        res = name === 'stash-pop' ? stashPop(list, value) : stashApply(list, value);
        if (!res) { toast(ctx, 'الـStash غير موجود'); break; }
        if (!askConfirm('تطبيق Stash «' + res.entry.msg + '» على ملفات المشروع؟')) break;
        var applied = applySnapshot(ctx, res.entry.snapshot);
        writeJSON(ctx, 'stashes', true, res.list);
        toast(ctx, 'طُبّق على ' + applied.applied + ' ملف');
        renderStash(ctx);
        break;
      }
      case 'stash-drop':
        if (askConfirm('حذف هذا الـStash نهائياً؟')) {
          writeJSON(ctx, 'stashes', true,
            stashDrop(readJSON(ctx, 'stashes', true, []), value));
          renderStash(ctx);
        }
        break;
      case 'ext-toggle':
        writeJSON(ctx, 'extensions', false,
          toggleExtension(readJSON(ctx, 'extensions', false, {}), value));
        renderExtensions(ctx); break;
      case 'settings-filter': {
        if (typeof document === 'undefined') break;
        var q = String(rawValue || '').toLowerCase();
        document.querySelectorAll('[data-setting-row]').forEach(function (el) {
          el.style.display =
            el.getAttribute('data-setting-row').indexOf(q) >= 0 ? '' : 'none';
        });
        break;
      }
      case 'setting-edit': {
        var settings = ctx.settings ? ctx.settings() : {};
        var row = settingsIndex(settings).filter(function (r) {
          return r.key === value;
        })[0];
        if (!row) break;
        var next;
        if (typeof row.value === 'boolean') next = !row.value;
        else {
          var input = askPrompt('قيمة «' + row.title + '» (' + row.key + '):',
            row.value === undefined ? '' : String(row.value));
          if (input == null) break;
          next = /^-?\d+(\.\d+)?$/.test(input.trim()) ? +input
            : (input.trim() === 'true' ? true
            : (input.trim() === 'false' ? false : input));
        }
        setSettingPath(settings, value, next);
        if (ctx.saveSettings) ctx.saveSettings();
        toast(ctx, 'حُفظ ' + value + ' = ' + JSON.stringify(next));
        renderSettings(ctx);
        break;
      }
      case 'binding-capture':
        captureCommand = value;
        toast(ctx, 'اضغط التركيبة الجديدة الآن (Esc للإلغاء)');
        renderBindings(ctx); break;
      case 'binding-run': runCommand(ctx, value); break;
      case 'binding-reset':
        writeJSON(ctx, 'bindings', false, {});
        toast(ctx, 'استرُجعت الاختصارات الافتراضية'); renderBindings(ctx); break;
      case 'profile-save': {
        var pname = askPrompt('اسم الـProfile:', '');
        if (!pname) break;
        writeJSON(ctx, 'profiles', false, saveProfile(
          readJSON(ctx, 'profiles', false, {}), pname,
          ctx.settings ? ctx.settings() : {}));
        toast(ctx, 'حُفظ Profile «' + pname + '»'); renderProfiles(ctx);
        break;
      }
      case 'profile-apply': {
        var prof = applyProfile(readJSON(ctx, 'profiles', false, {}), value);
        if (!prof) { toast(ctx, 'الـProfile غير موجود'); break; }
        if (!askConfirm('التبديل إلى Profile «' + value + '»؟ ستُستبدل الإعدادات الحالية.'))
          break;
        var target = ctx.settings ? ctx.settings() : {};
        Object.keys(target).forEach(function (k) { delete target[k]; });
        Object.keys(prof).forEach(function (k) { target[k] = prof[k]; });
        if (ctx.saveSettings) ctx.saveSettings();
        toast(ctx, 'بُدّل إلى «' + value + '»'); renderProfiles(ctx);
        break;
      }
      case 'profile-delete':
        if (askConfirm('حذف Profile «' + value + '»؟')) {
          writeJSON(ctx, 'profiles', false,
            deleteProfile(readJSON(ctx, 'profiles', false, {}), value));
          renderProfiles(ctx);
        }
        break;
      case 'css-apply': {
        var rawCss = String(rawValue || '');
        var clean = sanitizeCssVars(rawCss);
        writeJSON(ctx, 'custom-css', false, { raw: rawCss, css: clean.css });
        applyCustomCss(clean.css);
        toast(ctx, clean.rejected.length
          ? 'طُبّق الآمن ورُفض: ' + clean.rejected.join(' | ')
          : 'طُبّق CSS المخصص ✓');
        break;
      }
      case 'css-restore':
        writeJSON(ctx, 'custom-css', false, { raw: '', css: '' });
        applyCustomCss('');
        toast(ctx, 'أُزيل CSS المخصص'); renderCss(ctx); break;
      case 'merge-base':
        mergeState = { baseId: value, choices: [] }; renderMerge(ctx); break;
      case 'merge-theirs': {
        commits = allCommits(ctx);
        var cur2 = fileName(ctx.file && ctx.file());
        var baseC = commits.filter(function (c) {
          return c.id === mergeState.baseId;
        })[0];
        var theirsC = commits.filter(function (c) { return c.id === value; })[0];
        if (!baseC || !theirsC) break;
        var result = merge3(baseC.snapshot[cur2] || '',
          fileContent(ctx.file && ctx.file()), theirsC.snapshot[cur2] || '');
        mergeState = { baseId: mergeState.baseId, theirsId: value,
          result: result, parts: result.parts, choices: [] };
        renderMerge(ctx);
        break;
      }
      case 'merge-choose': {
        var seg = value.split(':');
        mergeState.choices[+seg[0]] = seg[1];
        renderMerge(ctx); break;
      }
      case 'merge-apply': {
        if (!mergeState || !mergeState.result) break;
        var unresolved = mergeState.result.conflicts.some(function (c) {
          return !mergeState.choices[c.index];
        });
        if (unresolved && !askConfirm(
            'فيه تعارضات لم تُحسم وستبقى بعلامات <<<<<<<. تطبيق رغم ذلك؟')) break;
        ctx.setCode(resolveMerge(mergeState.result.parts, mergeState.choices));
        toast(ctx, 'طُبّق الدمج على الملف الحالي');
        mergeState = null;
        break;
      }
      case 'merge-reset': mergeState = null; renderMerge(ctx); break;
    }
  }

  /* مستمع الاختصارات: يعمل بعد أول تشغيل لأي عنصر (lastCtx) */
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('keydown', function (ev) {
      if (!lastCtx) return;
      if (captureCommand) {
        ev.preventDefault();
        if (ev.key === 'Escape') { captureCommand = null; renderBindings(lastCtx); return; }
        var combo = normalizeCombo(ev);
        if (!combo) return;
        var current = mergeBindings(readJSON(lastCtx, 'bindings', false, {}));
        var res = rebind(current, captureCommand, combo);
        if (res.error) { toast(lastCtx, '⚠️ ' + res.error); return; }
        var saved = {};
        Object.keys(res.bindings).forEach(function (c) { saved[c] = res.bindings[c].keys; });
        writeJSON(lastCtx, 'bindings', false, saved);
        captureCommand = null;
        toast(lastCtx, 'حُفظ الاختصار ' + combo);
        renderBindings(lastCtx);
        return;
      }
      var bindings = mergeBindings(readJSON(lastCtx, 'bindings', false, {}));
      var command = matchBinding(bindings, ev);
      if (command) { ev.preventDefault(); runCommand(lastCtx, command); }
    });
    /* استرجاع CSS المخصص المحفوظ عند التحميل */
    try {
      var savedCss = JSON.parse(store(null).getItem('nxcomplete:wg:custom-css') || '{}');
      if (savedCss.css) applyCustomCss(savedCss.css);
    } catch (e) { /* لا شيء محفوظ */ }
  }

  /* ================= العناصر ================= */
  function def(id, title, fn) {
    return { id: id, title: title, run: function (ctx) { lastCtx = ctx; fn(ctx); } };
  }
  items = [
    def('tabs', 'تثبيت وترتيب التابات', renderTabs),
    def('split-editor', 'محرر مقسوم (Split)', renderSplit),
    def('outline', 'Outline هرمي للملف', renderOutline),
    def('timeline', 'Timeline الملف واللقطات', renderTimeline),
    def('snapshot', 'تسجيل لقطة يدوية', function (ctx) { action('snapshot'); }),
    def('markdown-preview', 'معاينة Markdown', function (ctx) {
      var cur = ctx.file && ctx.file();
      panel(ctx, 'معاينة Markdown — ' + fileName(cur),
        '<div dir="auto">' + markdownToHtml(fileContent(cur)) + '</div>');
    }),
    def('media-preview', 'معاينة صورة/PDF/SVG', function (ctx) {
      var cur = ctx.file && ctx.file();
      var media = mediaPreview(cur);
      if (!media) {
        toast(ctx, 'الملف الحالي ليس صورة/PDF/SVG بمحتوى base64 أو نص SVG');
        panel(ctx, 'معاينة وسائط', '<p>افتح ملف png/jpg/gif/webp/svg/pdf محتواه base64 أو data URL أو نص SVG، ثم شغّل المعاينة.</p>');
        return;
      }
      if (typeof URL === 'undefined' || !URL.createObjectURL) {
        toast(ctx, 'Blob URL غير متاح في هذه البيئة'); return;
      }
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
      mediaUrl = URL.createObjectURL(new Blob([media.bytes], { type: media.mime }));
      panel(ctx, 'معاينة — ' + fileName(cur),
        media.kind === 'pdf'
          ? '<iframe title="PDF" style="width:100%;height:70vh;border:0" src="' + mediaUrl + '"></iframe>'
          : '<img alt="' + escapeHtml(fileName(cur)) + '" style="max-width:100%" src="' + mediaUrl + '">');
    }),
    def('git-stage', 'Git Stage', renderStage),
    def('blame', 'Git Blame من اللقطات', function (ctx) {
      var cur = ctx.file && ctx.file();
      var rows = blameLines(allCommits(ctx), fileName(cur), fileContent(cur));
      panel(ctx, 'Blame — ' + fileName(cur),
        rows.length ? '<table dir="ltr" style="border-collapse:collapse;text-align:left">' +
          rows.map(function (r) {
            return '<tr><td style="opacity:.6;padding:0 6px">' + r.line + '</td>' +
              '<td style="opacity:.8;padding:0 6px" title="' + escapeHtml(when(r.ts)) + '">' +
              escapeHtml(r.msg) + '</td><td><code>' + escapeHtml(r.text) + '</code></td></tr>';
          }).join('') + '</table>'
        : '<p>لا لقطات بعد — سجّل لقطة أولاً.</p>');
    }),
    def('cherry-pick', 'Cherry-pick لقطة', function (ctx) {
      var commits = allCommits(ctx).slice().reverse();
      panel(ctx, 'Cherry-pick',
        '<p>تطبيق محتوى ملفات لقطة على المشروع الحالي (مع تأكيد قبل التنفيذ).</p>' +
        (commits.length ? commits.map(function (c) {
          return '<div style="padding:4px 0">● <b>' + escapeHtml(c.msg) + '</b> · ' +
            when(c.ts) + ' · ' + Object.keys(c.snapshot).length + ' ملف' +
            btn('cherry-pick', c.id, 'Cherry-pick') + '</div>';
        }).join('') : '<p>لا لقطات بعد.</p>'));
    }),
    def('git-graph', 'رسم اللقطات (Graph)', function (ctx) {
      panel(ctx, 'Git Graph',
        '<pre dir="ltr" style="overflow:auto;text-align:left">' +
        escapeHtml(graphText(allCommits(ctx))) + '</pre>');
    }),
    def('merge3', 'دمج ثلاثي وحل التعارض', function (ctx) {
      mergeState = null; renderMerge(ctx);
    }),
    def('stash', 'Stash متعدد', renderStash),
    def('extensions', 'كتالوج الإضافات المحلية', renderExtensions),
    def('settings-search', 'بحث الإعدادات', renderSettings),
    def('keybindings', 'اختصارات قابلة لإعادة التعيين', renderBindings),
    def('profiles', 'Profiles الإعدادات', renderProfiles),
    def('custom-css', 'CSS مخصص آمن', renderCss)
  ];

  var api = {
    escapeHtml: escapeHtml, fileName: fileName, fileContent: fileContent,
    normalizeTabState: normalizeTabState, sortTabs: sortTabs,
    togglePin: togglePin, moveTab: moveTab, parseOutline: parseOutline,
    normalizeSnapshot: normalizeSnapshot, normalizeCommits: normalizeCommits,
    snapshotOfFiles: snapshotOfFiles, makeSnapshot: makeSnapshot,
    timelineForFile: timelineForFile, blameLines: blameLines,
    graphText: graphText, merge3: merge3, resolveMerge: resolveMerge,
    markdownToHtml: markdownToHtml, mediaPreview: mediaPreview,
    base64ToBytes: base64ToBytes, toggleStaged: toggleStaged,
    stashPush: stashPush, stashApply: stashApply, stashPop: stashPop,
    stashDrop: stashDrop, EXTENSIONS: EXTENSIONS,
    toggleExtension: toggleExtension, SETTINGS_CATALOG: SETTINGS_CATALOG,
    flattenSettings: flattenSettings, settingsIndex: settingsIndex,
    searchSettings: searchSettings, setSettingPath: setSettingPath,
    DEFAULT_BINDINGS: DEFAULT_BINDINGS, normalizeCombo: normalizeCombo,
    mergeBindings: mergeBindings, rebind: rebind, matchBinding: matchBinding,
    saveProfile: saveProfile, applyProfile: applyProfile,
    deleteProfile: deleteProfile, CSS_VAR_WHITELIST: CSS_VAR_WHITELIST,
    sanitizeCssVars: sanitizeCssVars, action: action, items: items
  };

  root.NXCompleteWorkspaceGit = api;
  root.NXComplete = root.NXComplete || { modules: [] };
  if (!Array.isArray(root.NXComplete.modules)) root.NXComplete.modules = [];
  if (!root.NXComplete.modules.some(function (m) { return m.id === 'workspace-git'; })) {
    root.NXComplete.modules.push({
      id: 'workspace-git', title: 'مساحة العمل وGit', items: items
    });
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

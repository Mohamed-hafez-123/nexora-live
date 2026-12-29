/* Nexora AI Engineering — أمن وخصوصية (فحص أسرار، تنقيح، تدقيق) */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  var RULES = [
    { k: "openai_key",  re: /\bsk-[A-Za-z0-9_\-]{16,}\b/g },
    { k: "anthropic",   re: /\bsk-ant-[A-Za-z0-9_\-]{16,}\b/g },
    { k: "google_key",  re: /\bAIza[0-9A-Za-z_\-]{30,}\b/g },
    { k: "github_pat",  re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
    { k: "aws_key",     re: /\bAKIA[0-9A-Z]{16}\b/g },
    { k: "slack",       re: /\bxox[baprs]-[A-Za-z0-9\-]{10,}\b/g },
    { k: "bearer",      re: /\bBearer\s+[A-Za-z0-9._\-]{20,}/g },
    { k: "private_key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]{0,400}?-----END [A-Z ]*PRIVATE KEY-----/g },
    { k: "password",    re: /(?:password|passwd|pwd|secret|token)\s*[:=]\s*["'][^"'\s]{6,}["']/gi },
    { k: "jwt",         re: /\beyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\b/g }
  ];
  var PII = [
    { k: "email", re: /\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g },
    { k: "phone_eg", re: /(?:\+?20|0)?1[0125]\d{8}\b/g },
    { k: "ipv4", re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g }
  ];

  function entropy(s) {
    var f = {}, n = s.length;
    for (var i = 0; i < n; i++) f[s[i]] = (f[s[i]] || 0) + 1;
    var e = 0;
    for (var c in f) { var p = f[c] / n; e -= p * Math.log2(p); }
    return e;
  }

  function lineOf(text, idx) {
    var upto = text.slice(0, idx);
    var lines = upto.split("\n");
    return { line: lines.length, col: lines[lines.length - 1].length + 1 };
  }

  function scan(text, opts) {
    opts = opts || {};
    var s = String(text || ""), out = [];
    RULES.forEach(function (r) {
      r.re.lastIndex = 0;
      var m;
      while ((m = r.re.exec(s)) && out.length < 200) {
        var pos = lineOf(s, m.index);
        out.push({ kind: r.k, value: m[0].slice(0, 8) + "…", len: m[0].length,
                   line: pos.line, col: pos.col, entropy: +entropy(m[0]).toFixed(2) });
      }
    });
    if (opts.pii) {
      PII.forEach(function (r) {
        r.re.lastIndex = 0;
        var m;
        while ((m = r.re.exec(s)) && out.length < 400) {
          var pos = lineOf(s, m.index);
          out.push({ kind: "pii:" + r.k, value: m[0].slice(0, 6) + "…", len: m[0].length, line: pos.line, col: pos.col, entropy: 0 });
        }
      });
    }
    return out;
  }

  function redact(text, opts) {
    var s = String(text || ""), n = 0;
    RULES.forEach(function (r) { s = s.replace(r.re, function () { n++; return "[REDACTED:" + r.k + "]"; }); });
    if (opts && opts.pii) {
      PII.forEach(function (r) { s = s.replace(r.re, function () { n++; return "[REDACTED:" + r.k + "]"; }); });
    }
    return { text: s, count: n };
  }

  NX.security = {
    scan: scan, redact: redact, entropy: entropy,
    scanProject: function () {
      var files = NX.ctx.files(), out = [];
      files.forEach(function (f) {
        scan(f.code).forEach(function (x) { x.file = f.name; out.push(x); });
      });
      return out;
    },
    audit: NX.audit
  };
  NX.define("security", NX.security);
})();

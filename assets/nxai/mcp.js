/* Nexora AI Engineering — عميل MCP (JSON-RPC 2.0 عبر HTTP) */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  var servers = {};   // id -> {url, headers, sessionId, tools, info}

  function rpc(id, url, headers, body, timeoutMs) {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, timeoutMs || 15000);
    return fetch(url, {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json", "Accept": "application/json, text/event-stream" }, headers || {}),
      body: JSON.stringify(body),
      signal: ctrl.signal
    }).then(function (r) {
      clearTimeout(t);
      var sid = r.headers.get("mcp-session-id");
      if (!r.ok) throw new Error("MCP HTTP " + r.status);
      var ct = (r.headers.get("content-type") || "");
      if (ct.indexOf("text/event-stream") > -1) {
        return r.text().then(function (txt) {
          var line = txt.split(/\n/).filter(function (l) { return l.indexOf("data:") === 0; }).pop();
          if (!line) throw new Error("رد SSE بلا بيانات");
          return { msg: JSON.parse(line.slice(5).trim()), sid: sid };
        });
      }
      return r.json().then(function (j) { return { msg: j, sid: sid }; });
    }, function (e) {
      clearTimeout(t);
      throw new Error(e.name === "AbortError" ? "MCP لم يرد في الوقت المحدد" : "تعذر الوصول إلى سيرفر MCP");
    });
  }

  function connect(opts) {
    var id = opts.id || ("mcp-" + Date.now());
    var url = opts.url;
    if (!url) return Promise.reject(new Error("رابط السيرفر مطلوب"));
    var headers = opts.headers || {};
    if (opts.token) headers.Authorization = "Bearer " + opts.token;
    var st = { id: id, url: url, headers: headers, tools: [], info: null, sessionId: null };
    return rpc(1, url, headers, {
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: { protocolVersion: "2026-07-28", capabilities: {}, clientInfo: { name: "nxai", version: NX.version } }
    }).then(function (r) {
      st.info = r.msg && r.msg.result;
      if (r.sid) { st.sessionId = r.sid; st.headers["mcp-session-id"] = r.sid; }
      return rpc(2, url, st.headers, { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
    }).then(function (r) {
      st.tools = (r.msg && r.msg.result && r.msg.result.tools) || [];
      servers[id] = st;
      NX.emit("mcp:connect", { id: id, tools: st.tools.length });
      return st;
    });
  }

  function call(id, tool, args) {
    var st = servers[id];
    if (!st) return Promise.reject(new Error("سيرفر غير متصل: " + id));
    return rpc(3, st.url, st.headers, {
      jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: tool, arguments: args || {} }
    }).then(function (r) {
      NX.audit.add({ kind: "mcp.call", server: id, tool: tool });
      return r.msg && r.msg.result;
    });
  }

  NX.mcp = {
    connect: connect, call: call,
    list: function () { return Object.keys(servers).map(function (k) { return { id: k, url: servers[k].url, tools: servers[k].tools }; }); },
    disconnect: function (id) { delete servers[id]; }
  };
  NX.define("mcp", NX.mcp);
})();

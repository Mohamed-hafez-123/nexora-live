"use strict";
/* Nexora Lab — service worker.
   مكانه الصح الجذر جنب index.html (sw.js) فيتحكم في الصفحة كلها.
   النسخة اللي في assets/ نفس الملف ومساراتها محسوبة من مكانها.
   - HTML: شبكة أولاً، والكاش بديل لو الشبكة وقعت (فتح أوفلاين بعد أول زيارة).
   - الأصول الثابتة والمحركات المحلية: كاش أولاً مع تحديث خلفي،
     فاللي اتحمّل مرة (Monaco/Pyodide/TypeScript/PGlite) يشتغل أوفلاين.
   - ممنوع رد HTML يتخزن أو يتقدم كأنه ملف أصول. */
var CACHE = "nexora-lab-pwa-v32-drawings-cycle2";
var ROOT = self.location.pathname.replace(/assets\/sw\.js$/, "").replace(/sw\.js$/, "");
var CORE = [
  ROOT + "index.html",
  ROOT + "screen.html",
  ROOT + "assets/manifest.webmanifest",
  ROOT + "assets/manifest.json",
  ROOT + "assets/icon-192.png",
  ROOT + "assets/icon-512.png",
  ROOT + "favicon.ico",
  ROOT + "assets/core-complete/editor-intelligence.js",
  ROOT + "assets/core-complete/workspace-git.js",
  ROOT + "assets/core-complete/debug-tools.js",
  ROOT + "assets/core-complete/python-hard.js",
  ROOT + "assets/core-complete/python-compat-a.js",
  ROOT + "assets/core-complete/python-compat-os.js",
  ROOT + "assets/core-complete/integrator.js",
  ROOT + "assets/core-complete/pro-phase1.js",
  ROOT + "assets/nxai/core.js",
  ROOT + "assets/nxai/ui.js",
  ROOT + "assets/nxai/ui/nxai.css",
  ROOT + "assets/pyodide/pyodide.js",
  ROOT + "assets/pyodide/pyodide.asm.js",
  ROOT + "assets/pyodide/pyodide.asm.wasm",
  ROOT + "assets/pyodide/python_stdlib.zip",
  ROOT + "assets/pyodide/pyodide-lock.json",
  ROOT + "assets/pyodide/annotated_doc-0.0.7-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/anyio-4.17.0-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/colorama-0.4.6-py2.py3-none-any.whl.b64",
  ROOT + "assets/pyodide/faker-40.83.0-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/h11-0.16.0-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/httpcore-1.0.9-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/httpx-0.29.0-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/humanize-4.17.0-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/idna-3.22-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/markdown-3.11.5-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/more_itertools-11.2.1-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/pyjwt-2.15.1-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/python_dateutil-4.0.0-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/python_dotenv-1.2.5-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/qrcode-8.3.1-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/shellingham-1.5.4-py2.py3-none-any.whl.b64",
  ROOT + "assets/pyodide/sniffio-1.3.1-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/tabulate-0.10.0-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/typer-0.35.0-py3-none-any.whl.b64",
  ROOT + "assets/pyodide/uvicorn-0.58.0-py3-none-any.whl.b64",
];
var SHELL = ROOT + "shell.html";

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(CORE.map(function (url) {
        return cache.add(url).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return (key !== CACHE && /^nexora/i.test(key))
          ? caches.delete(key) : null;
      }));
    }).then(function () {
      return self.clients.claim();
    }).then(function () {
      return self.clients.matchAll({ type: "window", includeUncontrolled: true })
        .then(function (list) {
          list.forEach(function (c) {
            try { c.postMessage({ type: "NEXORA_SW_UPDATED", cache: CACHE }); } catch (e) {}
          });
        });
    })
  );
});

function nxIsHtml(res){
  try{ return String((res&&res.headers&&res.headers.get("content-type"))||"").toLowerCase().indexOf("text/html")>-1; }
  catch(e){ return false; }
}

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req, { cache: "reload" }).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put(SHELL, copy).catch(function () {});
          });
        }
        return res;
      }).catch(function () {
        return caches.match(SHELL).then(function (hit) {
          return hit || caches.match(ROOT + "index.html").then(function (idx) {
            return idx || new Response(
              "<!doctype html><html lang=\"ar\" dir=\"rtl\">" +
              "<meta charset=\"utf-8\">" +
              "<title>Nexora Lab</title>" +
              "<body style=\"font-family:sans-serif;background:#070812;" +
              "color:#eef0ff;text-align:center;padding:48px 20px\">" +
              "<h1>Nexora Lab</h1>" +
              "<p>مفيش نت دلوقتي يا بشمهندس، ولسه مفيش نسخة " +
              "محفوظة على الجهاز. وصّل النت وافتح تاني.</p>",
              { headers: { "Content-Type": "text/html; charset=utf-8" } }
            );
          });
        });
      })
    );
    return;
  }

  var looksHtml = req.destination === "document" ||
    /\/$|\.html?$/i.test(url.pathname);
  if (looksHtml) {
    event.respondWith(
      fetch(req, { cache: "reload" }).catch(function () {
        return caches.match(SHELL).then(function (hit) {
          return hit || caches.match(ROOT + "index.html").then(function (idx) {
            return idx || new Response("", { status: 504, statusText: "offline" });
          });
        });
      })
    );
    return;
  }


  /* العجلات الجديدة منشورة كنص base64 لأن أداة النشر نصية، وmicropip
     لا يقبل رابط blob. نفك النص ونقدّم العجلة الحقيقية على رابط .whl. */
  if (/\/assets\/pyodide\/[^/]+\.whl$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req.url + ".b64").then(function (hit) {
        return hit || fetch(req.url + ".b64", { cache: "force-cache" });
      }).then(function (res) {
        if (!res || !res.ok) return fetch(req);
        return res.text().then(function (t) {
          var bin = atob(t.replace(/\s+/g, ""));
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          return new Response(bytes, { status: 200, headers: { "Content-Type": "application/zip" } });
        });
      }).catch(function () { return fetch(req); })
    );
    return;
  }

  /* أصول ثابتة ومحركات محلية: كاش أولاً + تحديث في الخلفية.
     Range requests (ويلات/فيديو) بتعدي للشبكة عشان ما نكسرش الرد الجزئي. */
  if (req.headers.get("range")) return;
  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached && nxIsHtml(cached)) {
        caches.open(CACHE).then(function (cache) { cache.delete(req).catch(function () {}); });
        cached = null;
      }
      var network = fetch(req).then(function (res) {
        if (res && res.status === 200 && !nxIsHtml(res)) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put(req, copy).catch(function () {});
          });
        }
        return res;
      }).catch(function () {
        return cached || new Response("", { status: 504, statusText: "offline" });
      });
      return cached || network;
    })
  );
});

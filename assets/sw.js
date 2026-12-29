"use strict";
/* Nexora Lab — service worker التثبيت والفتح السريع.
   على رابط النشر بيتحط في الجذر جنب index.html (sw.js)
   فيتحكم في الصفحة كلها، وجوه الكارت بيشتغل من assets/.

   r17.20 — استراتيجية جديدة ضد الكاش القديم:
   - الصفحة (HTML) شبكة أولاً دايماً، وبطلب بيتعدّى كاش المتصفح نفسه
     (cache: "reload")، والكاش بديل بس لو الشبكة وقعت فعلاً.
   - الـHTML ما بيتخزنش ولا بيتقدّم كأنه ملف أصول أبداً.
   - كاش جديد v6، وكل كاشات nexora القديمة بتتمسح في activate.
   - ملفات المحركات (Pyodide/Monaco/TypeScript/pglite) شبكة على طول.
*/
var CACHE = "nexora-lab-pwa-v6"; /* r17.20 — v5 كان فيه نسخة قديمة من index.html */
var CORE = [
  "./assets/manifest.webmanifest",
  "./assets/manifest.json",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./favicon.ico"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      /* كل ملف لوحده: غياب ملف واحد ما يوقعش التثبيت كله */
      return Promise.all(CORE.map(function (url) {
        return cache.add(url).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      /* كل كاشات Nexora القديمة بتتمسح — مفيش استثناء.
         أي كاش مش بتاعنا (مثلاً بتاع إضافة تانية على نفس الأصل) بيتمسك. */
      return Promise.all(keys.map(function (key) {
        return (key !== CACHE && /^nexora/i.test(key))
          ? caches.delete(key) : null;
      }));
    }).then(function () {
      return self.clients.claim();
    }).then(function () {
      /* نقول لأي صفحة مفتوحة إن فيه نسخة جديدة اتثبتت */
      return self.clients.matchAll({ type: "window", includeUncontrolled: true })
        .then(function (list) {
          list.forEach(function (c) {
            try { c.postMessage({ type: "NEXORA_SW_UPDATED", cache: CACHE }); } catch (e) {}
          });
        });
    })
  );
});

/* الحماية: ممنوع أي رد HTML يتخزن أو يتقدّم كأنه ملف أصول. */
var ENGINE_ASSET = /\/assets\/(pyodide|monaco|typescript|pglite)\//;
function nxIsHtml(res){
  try{ return String((res&&res.headers&&res.headers.get("content-type"))||"").toLowerCase().indexOf("text/html")>-1; }
  catch(e){ return false; }
}

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  /* المزامنة وPyodide والخطوط وكل الخارجي: شبكة على طول */
  if (url.origin !== self.location.origin) return;

  /* التنقّل (فتح الصفحة): شبكة أولاً، وبطلب بيتعدّى كاش المتصفح.
     الكاش بديل بس لو الشبكة فشلت فعلاً. */
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req, { cache: "reload" }).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put("shell.html", copy).catch(function () {});
          });
        }
        return res;
      }).catch(function () {
        return caches.match("shell.html").then(function (hit) {
          return hit || new Response(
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
      })
    );
    return;
  }

  /* ملفات المحركات: شبكة على طول، لا قراءة من كاش ولا كتابة فيه. */
  if (ENGINE_ASSET.test(url.pathname)) {
    event.respondWith(fetch(req).catch(function () {
      return new Response("", { status: 504, statusText: "offline" });
    }));
    return;
  }

  /* أي HTML بيتطلب بأي شكل تاني: شبكة أولاً برضه، ومش بيتخزن. */
  var looksHtml = req.destination === "document" ||
    /\/$|\.html?$/i.test(url.pathname);

  if (looksHtml) {
    event.respondWith(
      fetch(req, { cache: "reload" }).catch(function () {
        return caches.match("shell.html").then(function (hit) {
          return hit || new Response("", { status: 504, statusText: "offline" });
        });
      })
    );
    return;
  }

  /* أصول ثابتة (JS/CSS/صور): كاش أولاً مع تحديث في الخلفية. */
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
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});

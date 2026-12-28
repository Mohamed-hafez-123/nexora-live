"use strict";
/* Nexora Lab — service worker التثبيت والفتح السريع.
   على رابط النشر بيتحط في الجذر جنب index.html (sw.js)
   فيتحكم في الصفحة كلها، وجوه الكارت بيشتغل من assets/.
   الصفحة نفسها شبكة أولاً عشان أي نسخة جديدة منشورة
   توصل على طول، والكاش بديل بس لو النت قطع.
   كاش Pyodide ومحركات التشغيل ما بيتمسش هنا أبداً. */
var CACHE = "nexora-lab-pwa-v5"; /* r17.19 — نسخة جديدة عشان كاش v4 الملوّث يتمسح */
var CORE = [
  "../index.html",
  "./manifest.webmanifest",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./favicon.svg",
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
      return Promise.all(keys.map(function (key) {
        /* بنمسح كاشاتنا القديمة بس، وكاش Pyodide يفضل زي ما هو */
        return (key.indexOf("nexora-lab-pwa-") === 0 && key !== CACHE)
          ? caches.delete(key) : null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* r17.19 — الحماية: ممنوع أي رد HTML يتخزن أو يتقدّم كأنه ملف أصول.
   ده اللي سمّم الكاش قبل كده: صفحات Pages بترجّع index.html بـ200 على
   أي مسار مش موجود، والـworker كان بيخزنه ويقدّمه للأبد. */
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

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put("../index.html", copy).catch(function () {});
          });
        }
        return res;
      }).catch(function () {
        return caches.match("../index.html").then(function (hit) {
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

  /* ملفات المحركات (Pyodide/Monaco/TypeScript/pglite): شبكة على طول،
     لا قراءة من كاش ولا كتابة فيه — دي أكتر حاجة اتسممت قبل كده. */
  if (ENGINE_ASSET.test(url.pathname)) {
    event.respondWith(fetch(req).catch(function () {
      return new Response("", { status: 504, statusText: "offline" });
    }));
    return;
  }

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

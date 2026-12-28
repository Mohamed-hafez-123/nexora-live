/* ==========================================================================
   Nexora Lab — root service-worker shim  (/sw.js)
   وظيفته الوحيدة: إزالة الـservice worker القديم المسجّل على الجذر
   وتنظيف كاشات النسخة القديمة، ثم تسجيل إزالة نفسه.
   - لا يخزّن أي طلب (مفيش fetch handler: كل حاجة بتروح للشبكة مباشرة).
   - لا يسجّل نفسه كـworker دائم: بيشتغل مرة واحدة وبعدين unregister.
   - مش بيلمس assets/sw.js ولا كاشه (nexora-lab-pwa-v3).
   ========================================================================== */
(function () {
  "use strict";

  var KEEP = "nexora-lab-pwa-v3";
  var OLD = [/^nexora-shell-/, /^nexora-vendor-/, /^nexora-.*-v\d+$/];

  function isOld(key) {
    if (key === KEEP) return false;
    if (key.indexOf("nexora-lab-pwa-") === 0) return false;
    for (var i = 0; i < OLD.length; i++) {
      if (OLD[i].test(key)) return true;
    }
    return /^nexora/i.test(key);
  }

  self.addEventListener("install", function (event) {
    self.skipWaiting();
  });

  self.addEventListener("activate", function (event) {
    event.waitUntil(
      (async function () {
        try {
          var keys = await caches.keys();
          var doomed = keys.filter(isOld);
          await Promise.all(
            doomed.map(function (k) {
              return caches.delete(k);
            })
          );
        } catch (err) {}

        try {
          var clients = await self.clients.matchAll({
            type: "window",
            includeUncontrolled: true,
          });
          clients.forEach(function (c) {
            try {
              c.postMessage({ type: "NEXORA_SW_RESET", reload: true });
            } catch (e) {}
          });
          await self.clients.claim();
        } catch (err) {}

        try {
          await self.registration.unregister();
        } catch (err) {}
      })()
    );
  });
})();

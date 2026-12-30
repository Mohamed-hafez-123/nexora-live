/* Nexora AI Engineering — قاموس مصطلحات برمجية عربي↔إنجليزي (كيلوبايتات، بلا تنزيل) */
(function () {
  "use strict";
  var NX = window.__NXAI; if (!NX) return;

  var MAP = {
    "جمع": ["add", "sum"], "اجمع": ["add", "sum"], "ضيف": ["add", "append", "push"], "إضافة": ["add", "append"],
    "طرح": ["subtract", "minus"], "اطرح": ["subtract"], "ضرب": ["multiply", "product"], "اضرب": ["multiply"],
    "قسمة": ["divide", "division"], "اقسم": ["divide"], "باقي القسمة": ["mod", "remainder"],
    "ترتيب": ["sort", "sorted", "order"], "رتب": ["sort"], "أرتب": ["sort"], "ترتيب تنازلي": ["sort", "reverse", "desc"],
    "ملف": ["file"], "ملفات": ["files", "file"], "قراءة": ["read"], "اقرأ": ["read"], "أقرأ": ["read"], "افتح": ["open"],
    "كتابة": ["write"], "اكتب": ["write"], "حفظ": ["save", "store", "persist"], "احفظ": ["save"],
    "خطأ": ["error", "exception", "catch"], "غلط": ["error", "wrong"], "استثناء": ["exception"], "امسك": ["catch", "handle"],
    "طباعة": ["print"], "اطبع": ["print"], "أطبع": ["print"], "اطبعلي": ["print"],
    "حلقة": ["loop", "for", "while"], "تكرار": ["repeat", "loop", "for"], "لوب": ["loop"],
    "شرط": ["if", "condition"], "لو": ["if"], "شرطية": ["conditional", "if"],
    "دالة": ["function", "def"], "فانكشن": ["function"], "وظيفة": ["function"], "وسيط": ["parameter", "arg", "argument"],
    "قائمة": ["list", "array"], "ليستة": ["list"], "مصفوفة": ["array", "matrix"], "قاموس": ["dictionary", "dict", "map"],
    "قاعدة بيانات": ["database", "db", "sql"], "داتابيز": ["database", "db"], "جدول": ["table"], "استعلام": ["query", "sql"],
    "اتصال": ["connect", "connection"], "أتصل": ["connect"], "اتصل": ["connect"], "وصلة": ["connection"],
    "طلب": ["request", "fetch"], "ريكوست": ["request"], "استجابة": ["response"], "رد": ["response", "return"],
    "خادم": ["server"], "سيرفر": ["server"], "شبكة": ["network"], "رابط": ["url", "link"], "مسار": ["path"],
    "بحث": ["search", "find"], "ابحث": ["search", "find"], "دور": ["find", "search"],
    "مقارنة": ["compare", "equal"], "قارن": ["compare"], "يساوي": ["equal", "=="],
    "إدخال": ["input"], "إخراج": ["output"], "مخرجات": ["output", "print"],
    "رقم": ["number", "int"], "أرقام": ["numbers"], "عدد": ["number", "count"], "نص": ["string", "text"],
    "متغير": ["variable"], "قيمة": ["value"], "نتيجة": ["result"], "إرجاع": ["return"], "ارجع": ["return"],
    "فئة": ["class"], "كلاس": ["class"], "كائن": ["object"], "وراثة": ["inherit", "extends"],
    "واجهة": ["interface", "api"], "اختبار": ["test", "assert"], "تحقق": ["validate", "check"],
    "تحويل": ["convert", "parse", "cast"], "تنسيق": ["format"], "رفع": ["upload"], "تحميل": ["load", "download"],
    "مجلد": ["folder", "directory"], "مفتاح": ["key"], "رمز": ["token", "symbol"], "سلسلة": ["string", "chain"],
    "توقف": ["stop", "break"], "اوقف": ["stop"], "متابعة": ["continue"], "كسر": ["break"],
    "حذف": ["delete", "remove"], "امسح": ["delete", "clear"], "تحديث": ["update"], "تشغيل": ["run", "start"],
    "انتظار": ["wait", "sleep"], "تخزين": ["store", "cache"], "ذاكرة": ["memory", "cache"],
    "جلسة": ["session"], "مستخدم": ["user"], "باسورد": ["password"], "كلمة سر": ["password"],
    "تسجيل دخول": ["login"], "خروج": ["logout"], "حالة": ["status", "state"],
    "معالجة": ["handle", "process"], "تشفير": ["encrypt", "hash"], "فك تشفير": ["decrypt", "decode"],
    "تاريخ": ["date"], "وقت": ["time"], "عدّاد": ["counter"], "مجموع": ["sum", "total"], "متوسط": ["average", "mean"],
    "أقصى": ["max", "maximum"], "أدنى": ["min", "minimum"], "استيراد": ["import"], "تصدير": ["export"],
    "استدعاء": ["call", "invoke"], "نادي": ["call"], "تراجع": ["undo"], "استبدال": ["replace"],
    "نسخ": ["copy"], "لصق": ["paste"], "مفتاح أساسي": ["primary key"], "علاقة": ["relation", "join"],
    "مكتبة": ["library", "package"], "حزمة": ["package", "module"], "وحدة": ["module"], "إصدار": ["version"],
    "توثيق": ["documentation", "doc"], "تعليق": ["comment"], "سطر": ["line"], "ملاحظة": ["note", "comment"]
  };

  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(/[\u064B-\u0652\u0670]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/[^\u0600-\u06FF0-9a-z\s]/g, " ")
      .replace(/\s+/g, " ").trim();
  }

  var NKEYS = Object.keys(MAP).map(function (k) { return { k: k, n: norm(k) }; })
    .filter(function (x) { return x.n.length >= 2; });

  function terms(text) {
    var t = " " + norm(text) + " ", out = [], seen = {};
    NKEYS.forEach(function (x) {
      if (t.indexOf(x.n) >= 0) {
        MAP[x.k].forEach(function (e) { if (!seen[e]) { seen[e] = 1; out.push(e); } });
      }
    });
    return out;
  }

  function expand(text) {
    var tr = terms(text);
    return { text: tr.length ? (String(text) + " " + tr.join(" ")) : String(text), terms: tr };
  }

  NX.glossary = { map: MAP, terms: terms, expand: expand, norm: norm, size: Object.keys(MAP).length };
  NX.define("glossary", NX.glossary);
})();

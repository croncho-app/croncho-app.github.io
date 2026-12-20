/* Croncho — كرونكو : client behaviour
   Nothing here is required to read a page. Everything degrades gracefully. */
(function () {
  "use strict";

  var store = {
    get: function (k, d) {
      try {
        var v = localStorage.getItem("cr:" + k);
        return v === null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set: function (k, v) {
      try {
        localStorage.setItem("cr:" + k, JSON.stringify(v));
      } catch (e) {}
    }
  };

  /* ---------- theme ---------- */
  var html = document.documentElement;
  function applyTheme(t) {
    html.setAttribute("data-theme", t);
    var btn = document.querySelector("[data-theme-toggle]");
    if (btn) {
      btn.textContent = t === "dark" ? "☀︎" : "☾";
      btn.setAttribute("aria-label", t === "dark" ? "الوضع الفاتح" : "الوضع الداكن");
      btn.setAttribute("title", t === "dark" ? "الوضع الفاتح" : "الوضع الداكن");
    }
  }
  applyTheme(html.getAttribute("data-theme") || "light");
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-theme-toggle]");
    if (!t) return;
    var next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    store.set("theme", next);
  });

  /* ---------- text size ---------- */
  var sizes = ["", "lg", "xl"];
  var labels = ["عادي", "أكبر", "أكبر جدًا"];
  function applySize(i) {
    if (i > 0) html.setAttribute("data-size", sizes[i]);
    else html.removeAttribute("data-size");
    var btn = document.querySelector("[data-size-toggle]");
    if (btn) {
      btn.textContent = "أ" + (i === 0 ? "" : i === 1 ? "+" : "++");
      btn.setAttribute("aria-label", "حجم الخط: " + labels[i]);
      btn.setAttribute("title", "حجم الخط: " + labels[i]);
    }
  }
  var sizeIndex = parseInt(store.get("size", 0), 10) || 0;
  applySize(sizeIndex);
  document.addEventListener("click", function (e) {
    if (!e.target.closest("[data-size-toggle]")) return;
    sizeIndex = (sizeIndex + 1) % sizes.length;
    store.set("size", sizeIndex);
    applySize(sizeIndex);
  });

  /* ---------- table of contents highlight ---------- */
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc a[href^='#']"));
  if (tocLinks.length && "IntersectionObserver" in window) {
    var map = {};
    tocLinks.forEach(function (a) {
      map[a.getAttribute("href").slice(1)] = a;
    });
    var obs = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          tocLinks.forEach(function (a) { a.classList.remove("active"); });
          var a = map[en.target.id];
          if (a) a.classList.add("active");
        });
      },
      { rootMargin: "-96px 0px -70% 0px" }
    );
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) obs.observe(el);
    });
  }

  /* ---------- quiz ---------- */
  document.querySelectorAll(".quiz").forEach(function (quiz) {
    var qs = Array.prototype.slice.call(quiz.querySelectorAll(".q"));
    var scoreEl = quiz.querySelector(".quiz-score");
    function score() {
      var done = 0, right = 0;
      qs.forEach(function (q) {
        if (!q.classList.contains("answered")) return;
        done++;
        if (q.classList.contains("correct")) right++;
      });
      if (scoreEl) {
        scoreEl.textContent = done ? "نتيجتك: " + right + " من " + qs.length + " صح" : "";
      }
    }
    qs.forEach(function (q) {
      var answer = q.getAttribute("data-answer");
      q.querySelectorAll("input[type=radio]").forEach(function (input) {
        input.addEventListener("change", function () {
          var ok = input.value === answer;
          q.classList.add("answered");
          q.classList.toggle("correct", ok);
          q.classList.toggle("wrong", !ok);
          q.querySelectorAll("input").forEach(function (i) { i.disabled = true; });
          score();
        });
      });
    });
  });

  /* ---------- search ---------- */
  var dialog = document.getElementById("search-dialog");
  var searchInput = document.getElementById("search-input");
  var searchBody = document.getElementById("search-results");
  var index = null;

  function loadIndex(done) {
    if (index) return done();
    if (window.CRONCHO_INDEX) { index = window.CRONCHO_INDEX; return done(); }
    var s = document.createElement("script");
    s.src = "assets/search-index.js";
    s.onload = function () { index = window.CRONCHO_INDEX || []; done(); };
    s.onerror = function () {
      // last resort: the plain JSON, which works over http(s) but not from file://
      fetch("search-index.json")
        .then(function (r) { return r.json(); })
        .then(function (d) { index = d; done(); })
        .catch(function () { index = []; done(); });
    };
    document.head.appendChild(s);
  }

  function openSearch() {
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    if (searchInput) {
      searchInput.value = "";
      searchInput.focus();
    }
    if (searchBody) searchBody.innerHTML = '<p class="note">اكتب كلمة، زي: ضغط، سكر، هبوط، تطعيم، ملح.</p>';
    if (!index) loadIndex(runSearch);
  }
  function closeSearch() {
    if (!dialog) return;
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-search-open]")) {
      e.preventDefault();
      openSearch();
    }
    if (e.target.closest("[data-search-close]")) {
      e.preventDefault();
      closeSearch();
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) {
      e.preventDefault();
      openSearch();
    }
    if (e.key === "Escape") closeSearch();
  });
  function normalise(s) {
    return (s || "")
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .toLowerCase();
  }
  function runSearch() {
      var q = searchInput ? normalise(searchInput.value.trim()) : "";
      if (!searchBody) return;
      if (!q) {
        searchBody.innerHTML = '<p class="note">اكتب كلمة، زي: ضغط، سكر، هبوط، تطعيم، ملح.</p>';
        return;
      }
      if (!index) {
        searchBody.innerHTML = '<p class="note">جارٍ التحميل…</p>';
        return;
      }
      var hits = index.filter(function (item) {
        return normalise(item.t).indexOf(q) > -1 || normalise(item.x).indexOf(q) > -1;
      }).slice(0, 20);
      if (!hits.length) {
        searchBody.innerHTML = '<p class="note">مفيش نتيجة للكلمة دي. جرّب كلمة أبسط.</p>';
        return;
      }
      searchBody.innerHTML = hits.map(function (h) {
        return '<a class="search-result" href="' + h.u + '"><strong>' + h.t + '</strong><span>' + h.s + '</span></a>';
      }).join("");
  }
  if (searchInput) searchInput.addEventListener("input", runSearch);

  /* ---------- medication list ---------- */
  var medsList = document.getElementById("meds-list");
  if (medsList) {
    var meds = store.get("meds", []);
    function render() {
      if (!meds.length) {
        medsList.innerHTML = '<p class="note">لسه مفيش أدوية. ضيف أول دوا من الفورم.</p>';
        return;
      }
      medsList.innerHTML = meds.map(function (m, i) {
        return (
          '<div class="med"><div><strong>' + escapeHtml(m.name) + "</strong>" +
          (m.dose ? '<span class="meta">' + escapeHtml(m.dose) + "</span>" : "") +
          '<span class="meta">المواعيد: ' + m.times.map(escapeHtml).join(" · ") + "</span></div>" +
          '<button class="del" data-del="' + i + '" type="button">حذف</button></div>'
        );
      }).join("");
    }
    function escapeHtml(s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    }
    render();
    var form = document.getElementById("med-form");
    if (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var name = form.elements.name.value.trim();
        var dose = form.elements.dose.value.trim();
        var times = form.elements.times.value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
        if (!name || !times.length) return;
        meds.push({ name: name, dose: dose, times: times });
        store.set("meds", meds);
        form.reset();
        render();
        arm();
      });
    }
    medsList.addEventListener("click", function (e) {
      var b = e.target.closest("[data-del]");
      if (!b) return;
      meds.splice(parseInt(b.getAttribute("data-del"), 10), 1);
      store.set("meds", meds);
      render();
    });

    /* reminders: only while this page is open */
    var fired = {};
    var banner = document.getElementById("med-alert");
    function fire(name, time) {
      var msg = "وقت دوا: " + name + " (" + time + ")";
      if (banner) {
        banner.hidden = false;
        banner.textContent = msg;
      }
      if ("Notification" in window && Notification.permission === "granted") {
        try { new Notification("كرونكو", { body: msg }); } catch (e) {}
      }
    }
    function arm() {
      var btn = document.getElementById("med-enable");
      if (!btn) return;
      btn.hidden = !("Notification" in window) || Notification.permission === "granted";
    }
    var enable = document.getElementById("med-enable");
    if (enable) {
      enable.addEventListener("click", function () {
        if (!("Notification" in window)) return;
        Notification.requestPermission().then(arm);
      });
    }
    arm();
    setInterval(function () {
      var now = new Date();
      var hh = String(now.getHours()).padStart(2, "0");
      var mm = String(now.getMinutes()).padStart(2, "0");
      var stamp = hh + ":" + mm;
      meds.forEach(function (m) {
        m.times.forEach(function (t) {
          var key = m.name + "|" + t + "|" + now.toDateString() + "|" + stamp;
          if (t === stamp && !fired[key]) {
            fired[key] = true;
            fire(m.name, t);
          }
        });
      });
    }, 20000);
  }

  /* ---------- ask: filter the question bank ---------- */
  var askForm = document.getElementById("ask-form");
  if (askForm) {
    var bank = Array.prototype.slice.call(document.querySelectorAll("[data-qa]"));
    var out = document.getElementById("ask-answer");
    askForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = normalise(askForm.elements.q.value.trim());
      if (!q) return;
      var best = null, bestScore = 0;
      bank.forEach(function (el) {
        var text = normalise(el.getAttribute("data-qa"));
        var words = q.split(/\s+/).filter(function (w) { return w.length > 2; });
        var score = words.reduce(function (acc, w) {
          return acc + (text.indexOf(w) > -1 ? 1 : 0);
        }, 0);
        if (score > bestScore) { bestScore = score; best = el; }
      });
      if (best && bestScore > 0) {
        var clone = best.cloneNode(true);
        clone.removeAttribute("data-qa");
        clone.open = true;
        out.innerHTML = '<p class="note">أقرب سؤال لقيناه:</p>';
        out.appendChild(clone);
      } else {
        out.innerHTML =
          '<div class="care care--info"><h3>مفيش إجابة جاهزة للسؤال ده</h3><p>الموقع مش بيجاوب على حالة شخصية. لو السؤال عن حالتك، اسأل طبيبك أو اتصل بالخط الساخن لوزارة الصحة <strong>105</strong>، وللإسعاف <strong>123</strong>.</p></div>';
      }
    });
  }
})();

/* ---------- stage two: read aloud ---------- */
(function () {
  "use strict";
  var btn = document.querySelector("[data-tts]");
  if (!btn || !("speechSynthesis" in window)) return;
  btn.addEventListener("click", function () {
    var target = document.querySelector("[data-tts-target]");
    if (!target) return;
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      btn.textContent = "اقرأ بصوت عالي";
      return;
    }
    var text = target.innerText || target.textContent || "";
    var u = new SpeechSynthesisUtterance(text);
    var voices = window.speechSynthesis.getVoices();
    var ar = voices.filter(function (v) { return (v.lang || "").toLowerCase().indexOf("ar") === 0; });
    if (ar.length) u.voice = ar[0];
    u.lang = ar.length ? ar[0].lang : "ar-EG";
    u.rate = 0.95;
    u.onend = function () { btn.textContent = "اقرأ بصوت عالي"; };
    btn.textContent = "إيقاف القراءة";
    window.speechSynthesis.speak(u);
  });
})();

/* ---------- stage two: blood pressure and glucose log ---------- */
(function () {
  "use strict";
  var KEY_BP = "cr:bp", KEY_BG = "cr:bg", KEY_NAME = "cr:logname";
  function read(k) {
    try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) { return []; }
  }
  function write(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function nowTime() {
    var d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function sorted(list) {
    return list.slice().sort(function (a, b) { return (a.d + a.t).localeCompare(b.d + b.t); });
  }
  function chart(el, rows, series) {
    if (!el) return;
    if (rows.length < 2) { el.innerHTML = '<p class="log-empty">محتاج قراءتين على الأقل عشان يبان الاتجاه.</p>'; return; }
    var W = 640, H = 220, pad = 34;
    var all = [];
    series.forEach(function (s) { rows.forEach(function (r) { all.push(Number(r[s.key])); }); });
    var min = Math.min.apply(null, all), max = Math.max.apply(null, all);
    if (max === min) { max = min + 10; }
    var span = max - min;
    min = Math.max(0, min - span * 0.15);
    max = max + span * 0.15;
    function x(i) { return pad + (i * (W - pad * 2)) / Math.max(1, rows.length - 1); }
    function y(v) { return H - pad - ((Number(v) - min) * (H - pad * 2)) / (max - min); }
    var parts = ['<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="اتجاه القراءات">'];
    parts.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="none"/>');
    [min, (min + max) / 2, max].forEach(function (v) {
      parts.push('<line x1="' + pad + '" x2="' + (W - pad) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="currentColor" stroke-opacity="0.12"/>');
      parts.push('<text x="' + (W - pad + 4) + '" y="' + (y(v) + 4) + '" font-size="11" fill="currentColor" fill-opacity="0.55">' + Math.round(v) + "</text>");
    });
    series.forEach(function (s) {
      var pts = rows.map(function (r, i) { return x(i) + "," + y(r[s.key]); }).join(" ");
      parts.push('<polyline fill="none" stroke="' + s.color + '" stroke-width="2.5" points="' + pts + '"/>');
      rows.forEach(function (r, i) {
        parts.push('<circle cx="' + x(i) + '" cy="' + y(r[s.key]) + '" r="3" fill="' + s.color + '"/>');
      });
    });
    parts.push("</svg>");
    parts.push('<p class="note">' + series.map(function (s) { return '<span style="color:' + s.color + '">■</span> ' + s.label; }).join(" · ") + " · " + rows.length + " قراءة</p>");
    el.innerHTML = parts.join("");
  }
  function table(el, rows, cols, key) {
    if (!el) return;
    if (!rows.length) { el.innerHTML = '<p class="log-empty">لسه مفيش قراءات مسجلة.</p>'; return; }
    var head = "<tr>" + cols.map(function (c) { return "<th>" + c.label + "</th>"; }).join("") + "<th></th></tr>";
    var body = rows.slice().reverse().map(function (r, i) {
      var idx = rows.length - 1 - i;
      return "<tr>" + cols.map(function (c) { return "<td>" + esc(r[c.key]) + "</td>"; }).join("") +
        '<td><button class="del-row" type="button" data-del="' + idx + '" data-key="' + key + '">حذف</button></td></tr>';
    }).join("");
    el.innerHTML = '<table class="log-table"><thead>' + head + "</thead><tbody>" + body + "</tbody></table>";
  }
  function stats(rows, key) {
    var vals = rows.map(function (r) { return Number(r[key]); }).filter(function (v) { return !isNaN(v); });
    if (!vals.length) return null;
    var sum = vals.reduce(function (a, b) { return a + b; }, 0);
    return {
      n: vals.length,
      avg: Math.round(sum / vals.length),
      min: Math.min.apply(null, vals),
      max: Math.max.apply(null, vals),
    };
  }

  var bpForm = document.getElementById("bp-form");
  var bgForm = document.getElementById("bg-form");
  if (!bpForm && !bgForm) return;

  function renderBP() {
    var rows = sorted(read(KEY_BP));
    chart(document.getElementById("bp-chart"), rows, [
      { key: "sys", label: "الانقباضي", color: "#0a5f67" },
      { key: "dia", label: "الانبساطي", color: "#c47f00" },
    ]);
    table(document.getElementById("bp-table"), rows, [
      { label: "التاريخ", key: "d" }, { label: "الوقت", key: "t" },
      { label: "الانقباضي", key: "sys" }, { label: "الانبساطي", key: "dia" },
      { label: "النبض", key: "pulse" }, { label: "ملاحظة", key: "note" },
    ], KEY_BP);
  }
  function renderBG() {
    var rows = sorted(read(KEY_BG));
    chart(document.getElementById("bg-chart"), rows, [{ key: "value", label: "سكر الدم", color: "#0a5f67" }]);
    table(document.getElementById("bg-table"), rows, [
      { label: "التاريخ", key: "d" }, { label: "الوقت", key: "t" },
      { label: "القراءة", key: "value" }, { label: "نوع القياس", key: "kind" },
      { label: "ملاحظة", key: "note" },
    ], KEY_BG);
  }

  if (bpForm) {
    bpForm.elements.date.value = today();
    bpForm.elements.time.value = nowTime();
    bpForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var rows = read(KEY_BP);
      rows.push({
        d: bpForm.elements.date.value, t: bpForm.elements.time.value,
        sys: bpForm.elements.sys.value, dia: bpForm.elements.dia.value,
        pulse: bpForm.elements.pulse.value || "", note: bpForm.elements.note.value || "",
      });
      write(KEY_BP, rows);
      bpForm.elements.sys.value = "";
      bpForm.elements.dia.value = "";
      bpForm.elements.pulse.value = "";
      bpForm.elements.note.value = "";
      bpForm.elements.time.value = nowTime();
      renderBP();
    });
  }
  if (bgForm) {
    bgForm.elements.date.value = today();
    bgForm.elements.time.value = nowTime();
    bgForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var rows = read(KEY_BG);
      rows.push({
        d: bgForm.elements.date.value, t: bgForm.elements.time.value,
        value: bgForm.elements.value.value, kind: bgForm.elements.kind.value,
        note: bgForm.elements.note.value || "",
      });
      write(KEY_BG, rows);
      bgForm.elements.value.value = "";
      bgForm.elements.note.value = "";
      bgForm.elements.time.value = nowTime();
      renderBG();
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-del]");
    if (!b) return;
    var key = b.getAttribute("data-key");
    var idx = parseInt(b.getAttribute("data-del"), 10);
    var rows = read(key);
    rows.splice(idx, 1);
    write(key, rows);
    if (key === KEY_BP) renderBP(); else renderBG();
  });

  var nameInput = document.getElementById("log-name");
  if (nameInput) {
    try { nameInput.value = localStorage.getItem(KEY_NAME) || ""; } catch (e) {}
    nameInput.addEventListener("input", function () {
      try { localStorage.setItem(KEY_NAME, nameInput.value); } catch (e) {}
    });
  }

  var printBtn = document.getElementById("log-print");
  if (printBtn) {
    printBtn.addEventListener("click", function () {
      var bp = sorted(read(KEY_BP)), bg = sorted(read(KEY_BG));
      var out = document.getElementById("print-summary");
      if (!bp.length && !bg.length) {
        out.innerHTML = '<p class="log-empty">مفيش بيانات تتطبع. ضيف قراءة الأول.</p>';
        return;
      }
      var name = (nameInput && nameInput.value.trim()) || "—";
      var html = '<div class="summary-card"><h2 style="margin:0 0 .25rem">ملخص القراءات</h2>' +
        '<p class="note" style="margin:0 0 .5rem">الاسم: ' + esc(name) + " · تاريخ الطباعة: " + today() + "</p>";
      if (bp.length) {
        var s = stats(bp, "sys"), d = stats(bp, "dia");
        html += "<h3>ضغط الدم</h3>";
        html += '<div class="summary-stats">' +
          "<div>متوسط الانقباضي<strong>" + s.avg + "</strong></div>" +
          "<div>متوسط الانبساطي<strong>" + d.avg + "</strong></div>" +
          "<div>أعلى انقباضي<strong>" + s.max + "</strong></div>" +
          '<div>عدد القراءات<strong>' + bp.length + "</strong></div></div>";
        html += "<table><thead><tr><th>التاريخ</th><th>الوقت</th><th>الانقباضي</th><th>الانبساطي</th><th>النبض</th><th>ملاحظة</th></tr></thead><tbody>" +
          bp.map(function (r) {
            return "<tr><td>" + esc(r.d) + "</td><td>" + esc(r.t) + "</td><td>" + esc(r.sys) + "</td><td>" + esc(r.dia) + "</td><td>" + esc(r.pulse) + "</td><td>" + esc(r.note) + "</td></tr>";
          }).join("") + "</tbody></table>";
      }
      if (bg.length) {
        var g = stats(bg, "value");
        html += "<h3>سكر الدم</h3>";
        html += '<div class="summary-stats">' +
          "<div>المتوسط<strong>" + g.avg + "</strong></div>" +
          "<div>أقل قراءة<strong>" + g.min + "</strong></div>" +
          "<div>أعلى قراءة<strong>" + g.max + "</strong></div>" +
          '<div>عدد القراءات<strong>' + bg.length + "</strong></div></div>";
        html += "<table><thead><tr><th>التاريخ</th><th>الوقت</th><th>القراءة</th><th>نوع القياس</th><th>ملاحظة</th></tr></thead><tbody>" +
          bg.map(function (r) {
            return "<tr><td>" + esc(r.d) + "</td><td>" + esc(r.t) + "</td><td>" + esc(r.value) + "</td><td>" + esc(r.kind) + "</td><td>" + esc(r.note) + "</td></tr>";
          }).join("") + "</tbody></table>";
      }
      html += '<div class="doc-notes"><h3>ملاحظات الطبيب</h3><div class="line"></div><div class="line"></div><div class="line"></div></div>';
      html += '<p class="note">البيانات دي سجلها المريض بنفسه على جهازه، والموقع مش بيدققها ولا بيرفعها لأي مكان.</p></div>';
      out.innerHTML = html;
      document.body.classList.add("printing-summary");
      window.print();
      setTimeout(function () { document.body.classList.remove("printing-summary"); }, 800);
    });
  }

  var clearBtn = document.getElementById("log-clear");
  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      if (!window.confirm("هيتم مسح كل قراءات الضغط والسكر من الجهاز. متأكد؟")) return;
      write(KEY_BP, []);
      write(KEY_BG, []);
      renderBP();
      renderBG();
      var out = document.getElementById("print-summary");
      if (out) out.innerHTML = "";
    });
  }

  renderBP();
  renderBG();
})();

/* ---------- offline: cache the site after the first visit ---------- */
(function () {
  "use strict";
  if (!("serviceWorker" in navigator)) return;
  var local = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if (location.protocol !== "https:" && !local) return;
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  });
})();

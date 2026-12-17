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

  function openSearch() {
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    if (searchInput) {
      searchInput.value = "";
      searchInput.focus();
    }
    if (searchBody) searchBody.innerHTML = '<p class="note">اكتب كلمة، زي: ضغط، سكر، هبوط، تطعيم، ملح.</p>';
    if (!index) {
      fetch("search-index.json")
        .then(function (r) { return r.json(); })
        .then(function (d) { index = d; })
        .catch(function () { index = []; });
    }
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
  if (searchInput) {
    searchInput.addEventListener("input", function () {
      var q = normalise(searchInput.value.trim());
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
    });
  }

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

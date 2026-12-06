/* =========================================================
   V2G 城市地下能源枢纽 — 交互脚本
   无依赖，原生 JS。所有动画都遵循 prefers-reduced-motion。
   ========================================================= */

(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 1. 顶部导航：滚动变实 / 是否吸顶 ---------- */
  var header = document.getElementById("siteHeader");
  var nav = document.getElementById("nav");
  var navToggle = document.getElementById("navToggle");

  function onScroll() {
    if (window.scrollY > 24) {
      header.classList.add("is-stuck");
    } else {
      header.classList.remove("is-stuck");
    }
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ---------- 2. 移动端菜单 ---------- */
  if (navToggle && nav) {
    navToggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
      navToggle.setAttribute("aria-label", open ? "关闭导航菜单" : "打开导航菜单");
    });

    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        nav.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("pointerdown", function (e) {
      if (!nav.classList.contains("is-open")) return;
      if (nav.contains(e.target) || navToggle.contains(e.target)) return;
      nav.classList.remove("is-open");
      navToggle.setAttribute("aria-expanded", "false");
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* ---------- 3. 滚动进场 ---------- */
  var reveals = document.querySelectorAll(".reveal");

  function revealAll() {
    Array.prototype.forEach.call(reveals, function (el) {
      el.classList.add("is-in");
    });
  }

  // 兜底：把进入视口的元素直接点亮（不依赖 IntersectionObserver）
  function revealInView() {
    var vh = window.innerHeight || document.documentElement.clientHeight;
    Array.prototype.forEach.call(reveals, function (el) {
      if (el.classList.contains("is-in")) return;
      var r = el.getBoundingClientRect();
      if (r.top < vh * 0.94 && r.bottom > 0) el.classList.add("is-in");
    });
  }

  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealAll();
  } else {
    var ioFired = false;
    var revealObserver = new IntersectionObserver(
      function (entries) {
        ioFired = true;
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );
    Array.prototype.forEach.call(reveals, function (el) {
      revealObserver.observe(el);
    });

    // 兜底一：滚动 / 锚点跳转时手动点亮（用 rAF 节流）
    var ticking = false;
    function onRevealScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        revealInView();
        ticking = false;
      });
    }
    window.addEventListener("scroll", onRevealScroll, { passive: true });
    window.addEventListener("resize", onRevealScroll, { passive: true });
    window.addEventListener("hashchange", onRevealScroll);

    setTimeout(function () {
      revealInView();
      // 兜底二：观察器若始终没有回调（极少数环境），直接全部显示，避免页面空白
      if (!ioFired) revealAll();
    }, 900);
  }

  /* ---------- 4. 数字滚动 ---------- */
  var counters = document.querySelectorAll(".count");

  function runCounter(el) {
    // 直接读页面上显示的数字，改 HTML 里的数字就够了
    var target = parseFloat(el.textContent.replace(/[^\d.]/g, ""));
    if (isNaN(target)) return;
    if (reduceMotion) {
      el.textContent = String(target);
      return;
    }
    el.textContent = "0";
    var duration = 1300;
    var start = null;
    var done = false;

    // 兜底：若 rAF 被节流（如后台标签页），确保最终落在真实值
    setTimeout(function () {
      if (!done) el.textContent = String(target);
    }, duration + 600);

    function step(ts) {
      if (start === null) start = ts;
      var progress = Math.min((ts - start) / duration, 1);
      // easeOutCubic
      var eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = String(Math.round(target * eased));
      if (progress < 1) requestAnimationFrame(step);
      else {
        done = true;
        el.textContent = String(target);
      }
    }
    requestAnimationFrame(step);
  }

  if (counters.length) {
    if (!("IntersectionObserver" in window)) {
      Array.prototype.forEach.call(counters, runCounter);
    } else {
      var countObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              runCounter(entry.target);
              countObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.6 }
      );
      Array.prototype.forEach.call(counters, function (el) {
        countObserver.observe(el);
      });
    }
  }

  /* ---------- 5. 情景切换 ---------- */
  var SCENARIOS = {
    low:  { slots: 200, ratio: 15, power: 3, hours: 2, agg: 90 },
    base: { slots: 300, ratio: 25, power: 5, hours: 3, agg: 375 },
    high: { slots: 400, ratio: 35, power: 7, hours: 4, agg: 980 }
  };

  var tabs = document.querySelectorAll(".tab");
  var aggEl = document.getElementById("aggValue");
  var capCols = document.querySelectorAll(".cap-row");
  var valMap = {
    slots: "valSlots",
    ratio: "valRatio",
    power: "valPower",
    hours: "valHours"
  };

  function animateNumber(el, from, to) {
    if (reduceMotion || from === to) {
      el.textContent = String(to);
      return;
    }
    var duration = 520;
    var start = null;
    var done = false;

    setTimeout(function () {
      if (!done) el.textContent = String(to);
    }, duration + 400);

    function step(ts) {
      if (start === null) start = ts;
      var p = Math.min((ts - start) / duration, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(from + (to - from) * eased));
      if (p < 1) requestAnimationFrame(step);
      else {
        done = true;
        el.textContent = String(to);
      }
    }
    requestAnimationFrame(step);
  }

  function renderScenario(key) {
    var data = SCENARIOS[key];
    if (!data) return;

    if (aggEl) {
      animateNumber(aggEl, parseInt(aggEl.textContent, 10) || 0, data.agg);
    }

    Object.keys(valMap).forEach(function (k) {
      var el = document.getElementById(valMap[k]);
      if (el) animateNumber(el, parseInt(el.textContent, 10) || 0, data[k]);
    });

    Array.prototype.forEach.call(capCols, function (col) {
      col.classList.toggle("is-active", col.getAttribute("data-cap") === key);
    });
  }

  Array.prototype.forEach.call(tabs, function (tab) {
    tab.addEventListener("click", function () {
      Array.prototype.forEach.call(tabs, function (t) {
        t.classList.remove("is-active");
        t.setAttribute("aria-selected", "false");
      });
      tab.classList.add("is-active");
      tab.setAttribute("aria-selected", "true");
      renderScenario(tab.getAttribute("data-scenario"));
    });
  });

  // 初次进入视口时再跑一次，保证条形图有生长动画
  var scenarioBlock = document.querySelector(".scenario");
  if (scenarioBlock) {
    if (!("IntersectionObserver" in window)) {
      renderScenario("base");
    } else {
      var scObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              renderScenario("base");
              scObserver.disconnect();
            }
          });
        },
        { threshold: 0.35 }
      );
      scObserver.observe(scenarioBlock);
    }
  }


  /* ---------- 7. 三维模型的 file:// 提示 ---------- */
  // 浏览器出于安全限制，本地双击打开（file://）时不允许加载 ES 模块
  if (location.protocol === "file:") {
    var vLoading = document.getElementById("viewerLoading");
    var vError = document.getElementById("viewerError");
    if (vLoading) vLoading.remove();
    if (vError) {
      vError.hidden = false;
      var p = vError.querySelector("p");
      if (p) {
        p.innerHTML =
          "本地直接双击打开时，浏览器不允许加载 3D 模块。<br />" +
          "请用 VS Code 的 Live Preview 打开（http://127.0.0.1:…），" +
          "或直接访问线上版本，模型就会正常显示。";
      }
    }
    var canvasBox = document.getElementById("viewerCanvas");
    if (canvasBox) canvasBox.style.display = "none";
  }

  /* ---------- 6. 导航高亮当前区块 ---------- */
  var sections = document.querySelectorAll("section[id]");
  var navLinks = document.querySelectorAll(".nav a");

  function setActive(id) {
    Array.prototype.forEach.call(navLinks, function (a) {
      a.classList.toggle("is-active", a.getAttribute("href") === "#" + id);
    });
    document.dispatchEvent(new CustomEvent("navchange", { detail: { id: id } }));
  }

  if ("IntersectionObserver" in window && sections.length) {
    var sectionObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) setActive(entry.target.id);
        });
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: 0 }
    );
    Array.prototype.forEach.call(sections, function (s) {
      sectionObserver.observe(s);
    });
  }
})();

/* =========================================================
   Liquid Glass 交互
   1) 导航/标签的玻璃滑块（形变，而不是单纯换色）
   2) 卡片指针光
   ========================================================= */
(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 通用滑块：把一个 span 移到目标元素的位置 ---------- */
  function makeThumb(container, thumb, selector) {
    if (!container || !thumb) return null;

    function move(el, instant) {
      if (!el || !el.offsetParent) {
        thumb.style.opacity = "0";
        return;
      }
      var c = container.getBoundingClientRect();
      var r = el.getBoundingClientRect();

      if (instant) {
        var prev = thumb.style.transition;
        thumb.style.transition = "none";
        thumb.style.width = r.width + "px";
        thumb.style.height = r.height + "px";
        thumb.style.transform = "translateY(-50%) translateX(" + (r.left - c.left) + "px)";
        thumb.style.opacity = "1";
        // 强制回流后再恢复过渡
        void thumb.offsetWidth;
        thumb.style.transition = prev;
      } else {
        thumb.style.width = r.width + "px";
        thumb.style.height = r.height + "px";
        thumb.style.transform = "translateY(-50%) translateX(" + (r.left - c.left) + "px)";
        thumb.style.opacity = "1";
      }
    }

    function current() {
      return container.querySelector(selector);
    }

    return { move: move, current: current, container: container, thumb: thumb };
  }

  /* ---------- 1. 导航滑块 ---------- */
  var nav = document.getElementById("nav");
  var navThumb = document.querySelector(".nav-thumb");
  var navT = makeThumb(nav, navThumb, "a.is-active");
  var hovered = null;

  if (navT) {
    function syncNav(instant) {
      navT.move(hovered || navT.current(), instant);
    }

    var navLinks = nav.querySelectorAll("a");
    Array.prototype.forEach.call(navLinks, function (a) {
      a.addEventListener("pointerenter", function () {
        if (window.innerWidth <= 820 || reduced) return;
        hovered = a;
        navT.move(a);
      });
    });
    nav.addEventListener("pointerleave", function () {
      hovered = null;
      navT.move(navT.current());
    });

    // 当前区块变化时同步（由主脚本广播，单一数据源）
    document.addEventListener("navchange", function () {
      if (!hovered) navT.move(navT.current());
    });

    window.addEventListener("resize", function () {
      hovered = null;
      syncNav(true);
    });

    // 滚动时兜底同步（防止高亮切换没被 MutationObserver 捕获）
    var navTick = false;
    window.addEventListener("scroll", function () {
      if (navTick || hovered) return;
      navTick = true;
      window.requestAnimationFrame(function () {
        navTick = false;
        navT.move(navT.current());
      });
    }, { passive: true });

    // 字体加载完成后再量一次，避免宽度差
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { syncNav(true); });
    }
    window.addEventListener("load", function () { syncNav(true); });
    syncNav(true);
  }

  /* ---------- 2. 情景标签滑块 ---------- */
  var tabsWrap = document.querySelector(".scenario-tabs");
  var tabThumb = document.querySelector(".tab-thumb");
  var tabT = tabThumb ? makeThumb(tabsWrap, tabThumb, ".tab.is-active") : null;

  if (tabT) {
    function syncTabs(instant) {
      tabT.move(tabT.current(), instant);
    }

    Array.prototype.forEach.call(tabsWrap.querySelectorAll(".tab"), function (t) {
      t.addEventListener("click", function () {
        window.requestAnimationFrame(function () { syncTabs(false); });
      });
    });

    window.addEventListener("resize", function () { syncTabs(true); });
    window.addEventListener("load", function () { syncTabs(true); });
    syncTabs(true);

    // 区块进入视口时再量一次（此时字体/布局已稳定）
    if (window.IntersectionObserver) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            syncTabs(true);
            io.disconnect();
          }
        });
      }, { threshold: 0.2 });
      io.observe(tabsWrap);
    }
  }

  /* ---------- 3. 卡片指针光 ---------- */
  if (!reduced) {
    var cardSel = ".card, .module, .rev-card, .member";
    var pendingEvent = null;
    var ticking = false;

    document.addEventListener(
      "pointermove",
      function (e) {
        pendingEvent = e;
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(function () {
          ticking = false;
          var ev = pendingEvent;
          if (!ev || !ev.target || !ev.target.closest) return;
          var el = ev.target.closest(cardSel);
          if (!el) return;
          var r = el.getBoundingClientRect();
          el.style.setProperty("--gx", ev.clientX - r.left + "px");
          el.style.setProperty("--gy", ev.clientY - r.top + "px");
        });
      },
      { passive: true }
    );
  }
})();

/* =========================================================
   站内搜索
   静态页没有后端，这里把各区块的标题与正文建成索引，纯前端检索
   ========================================================= */
(function () {
  "use strict";

  var panel = document.getElementById("searchPanel");
  var openBtn = document.getElementById("searchOpen");
  var input = document.getElementById("searchInput");
  var listEl = document.getElementById("searchResults");
  var hotEl = document.getElementById("searchHot");
  if (!panel || !openBtn || !input || !listEl) return;

  var entries = [];
  var sel = -1;

  /* ---------- 1. 建索引 ---------- */
  function collect() {
    entries = [];
    var seen = new Set();

    function push(id, tag, title, text, el) {
      if (!el || seen.has(el)) return;
      seen.add(el);
      entries.push({ id: id, tag: tag, title: title, text: text, el: el });
    }

    Array.prototype.forEach.call(document.querySelectorAll("section[id]"), function (sec) {
      var tag = (sec.querySelector(".sec-no") || {}).textContent || "";
      tag = tag.replace(/\s+/g, " ").trim();

      var h2 = sec.querySelector("h2");
      var lead = sec.querySelector(".sec-lead");
      if (h2) push(sec.id, tag, h2.textContent.trim(), lead ? lead.textContent.trim() : "", h2);

      // 卡片 / 模块 / 成员：用它们的标题做条目名，整块文本做检索体
      Array.prototype.forEach.call(
        sec.querySelectorAll(".card, .module, .rev-card, .member, .milestone"),
        function (block) {
          var h = block.querySelector("h3, h4, strong");
          var text = block.textContent.replace(/\s+/g, " ").trim();
          if (text.length < 8) return;
          var title = h ? h.textContent.trim() : text.slice(0, 24);
          push(sec.id, tag, title, text, block);
        }
      );

      // 其余正文块：段落、列表项、指标行
      Array.prototype.forEach.call(sec.querySelectorAll("p, li, dd, dt"), function (el) {
        if (el.closest(".search-panel")) return;
        if (el.classList.contains("sec-lead")) return;
        var t = el.textContent.replace(/\s+/g, " ").trim();
        if (t.length < 12) return;
        var title = t.slice(0, 26);
        var rest = t.length > 30 ? t.slice(26) : "";
        push(sec.id, tag, title, rest, el);
      });
    });
  }

  /* ---------- 2. 检索 ---------- */
  function norm(s) {
    return (s || "").toLowerCase().replace(/\s+/g, "");
  }

  function search(q) {
    var needle = norm(q);
    if (needle.length < 1) return [];
    var terms = needle.split(/[，,、;；]+/).filter(Boolean);

    var hits = [];
    entries.forEach(function (e) {
      var title = norm(e.title);
      var text = norm(e.text);
      var score = 0;
      var matchedAll = true;

      terms.forEach(function (term) {
        var s = 0;
        if (title.indexOf(term) === 0) s += 8;
        else if (title.indexOf(term) > -1) s += 5;
        if (text.indexOf(term) > -1) s += 3;
        if (s === 0) matchedAll = false;
        score += s;
      });

      if (!matchedAll) return;
      hits.push({ e: e, score: score });
    });

    hits.sort(function (a, b) { return b.score - a.score; });
    return hits.slice(0, 10).map(function (h) { return h.e; });
  }

  function esc(s) {
    return s.replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function mark(s, terms) {
    var out = esc(s);
    terms.forEach(function (t) {
      if (!t) return;
      var re = new RegExp("(" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi");
      out = out.replace(re, "<mark>$1</mark>");
    });
    return out;
  }

  function snippet(text, terms) {
    if (!text) return "";
    var lower = text.toLowerCase();
    var idx = -1;
    terms.forEach(function (t) {
      var i = lower.indexOf(t.toLowerCase());
      if (i > -1 && (idx === -1 || i < idx)) idx = i;
    });
    if (idx === -1) return text.slice(0, 70);
    var start = Math.max(0, idx - 26);
    var s = text.slice(start, start + 78);
    return (start > 0 ? "…" : "") + s + (start + 78 < text.length ? "…" : "");
  }

  /* ---------- 3. 渲染 ---------- */
  function render(q) {
    var terms = norm(q).split(/[，,、;；]+/).filter(Boolean);
    var results = search(q);
    sel = -1;
    listEl.innerHTML = "";

    if (!q.trim()) return;

    if (!results.length) {
      var li = document.createElement("li");
      li.className = "search-empty";
      li.textContent = "没有找到「" + q + "」，换个词试试，比如「储能」「车位」「团队」";
      listEl.appendChild(li);
      return;
    }

    results.forEach(function (e, i) {
      var li = document.createElement("li");
      li.setAttribute("role", "option");
      li.dataset.i = i;
      li.innerHTML =
        '<span class="sr-meta">' + esc(e.tag || "") + "</span>" +
        '<span class="sr-title">' + mark(e.title, terms) + "</span>" +
        (e.text ? '<span class="sr-snip">' + mark(snippet(e.text, terms), terms) + "</span>" : "");
      li.addEventListener("click", function () { go(e); });
      listEl.appendChild(li);
    });
  }

  /* ---------- 4. 跳转 ---------- */
  function go(e) {
    close();
    var target = e.el || document.getElementById(e.id);
    if (!target) return;
    var y = target.getBoundingClientRect().top + window.pageYOffset - 96;
    window.scrollTo({ top: y, behavior: "smooth" });
    target.classList.remove("is-flash");
    void target.offsetWidth;
    target.classList.add("is-flash");
    setTimeout(function () { target.classList.remove("is-flash"); }, 1700);
  }

  /* ---------- 5. 开关 ---------- */
  function open() {
    if (!entries.length) collect();
    panel.hidden = false;
    window.requestAnimationFrame(function () { panel.classList.add("is-open"); });
    openBtn.classList.add("is-active");
    openBtn.setAttribute("aria-expanded", "true");
    input.value = "";
    listEl.innerHTML = "";
    setTimeout(function () { input.focus(); }, 60);
  }

  function close() {
    panel.classList.remove("is-open");
    openBtn.classList.remove("is-active");
    openBtn.setAttribute("aria-expanded", "false");
    setTimeout(function () { panel.hidden = true; }, 260);
  }

  function isOpen() { return panel.classList.contains("is-open"); }

  openBtn.addEventListener("click", function () {
    isOpen() ? close() : open();
  });

  input.addEventListener("input", function () { render(input.value); });

  // 热门词
  if (hotEl) {
    hotEl.addEventListener("click", function (ev) {
      var b = ev.target.closest("button[data-q]");
      if (!b) return;
      input.value = b.dataset.q;
      render(input.value);
      input.focus();
    });
  }

  // 键盘
  document.addEventListener("keydown", function (ev) {
    var typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);

    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") {
      ev.preventDefault();
      isOpen() ? close() : open();
      return;
    }
    if (ev.key === "/" && !typing && !isOpen()) {
      ev.preventDefault();
      open();
      return;
    }
    if (!isOpen()) return;

    if (ev.key === "Escape") { close(); input.blur(); return; }

    var items = listEl.querySelectorAll("li[role='option']");
    if (!items.length) return;

    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      sel = ev.key === "ArrowDown"
        ? Math.min(sel + 1, items.length - 1)
        : Math.max(sel - 1, 0);
      Array.prototype.forEach.call(items, function (li, i) {
        li.classList.toggle("is-sel", i === sel);
      });
      items[sel].scrollIntoView({ block: "nearest" });
      return;
    }
    if (ev.key === "Enter" && sel > -1) {
      ev.preventDefault();
      var e2 = search(input.value)[sel];
      if (e2) go(e2);
    }
  });

  // 点外面关闭
  document.addEventListener("pointerdown", function (ev) {
    if (!isOpen()) return;
    if (panel.contains(ev.target) || openBtn.contains(ev.target)) return;
    close();
  });
})();

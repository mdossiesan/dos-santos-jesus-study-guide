/* Study guide behaviour shared by the AC and DC study guides (markup styled by assets/guide.css):
   topic cards that slide open, tabs inside a topic, "Next topic" buttons, an optional Open all button,
   chapter chips that follow the scroll, and links to #topic or #something-inside-a-topic. */
(function () {
  var REDUCE = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var topics = Array.prototype.slice.call(document.querySelectorAll(".g-topic"));
  var listeners = [];

  function isOpen(t) { return t.classList.contains("open"); }

  function setTopic(t, open, instant) {
    if (!t || open === isOpen(t)) return;
    if (instant) {
      t.classList.add("g-instant");
      void t.offsetHeight;
    }
    t.classList.toggle("open", open);
    var btn = t.querySelector(".g-toggle");
    if (btn) btn.setAttribute("aria-expanded", String(open));
    if (instant) {
      void t.offsetHeight;
      requestAnimationFrame(function () { t.classList.remove("g-instant"); });
    }
    listeners.forEach(function (f) { f(t, open); });
    t.dispatchEvent(new CustomEvent("guide:toggle", { bubbles: true, detail: { open: open } }));
  }

  /* Scroll so el sits just under the sticky bar. Leaves out the scroll-linked rise (site.js sets _ty on
     anything with class "reveal") so the card lands in the right place once it has risen. */
  function scrollToEl(el, smooth) {
    var lift = 0;
    for (var n = el; n && n !== document.body; n = n.parentElement) lift += n._ty || 0;
    var margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    var top = el.getBoundingClientRect().top - lift + window.scrollY - margin;
    window.scrollTo({ top: Math.max(0, top), behavior: smooth && !REDUCE ? "smooth" : "auto" });
  }

  document.addEventListener("click", function (e) {
    var toggle = e.target.closest(".g-toggle");
    if (toggle) {
      var t = toggle.closest(".g-topic");
      setTopic(t, !isOpen(t));
      return;
    }
    var next = e.target.closest("[data-next]");
    if (next) {
      var target = document.getElementById(next.getAttribute("data-next"));
      if (!target) return;
      setTopic(next.closest(".g-topic"), false, true);
      setTopic(target, true, true);
      scrollToEl(target, true);
    }
  });

  /* Tabs: Notes / Circuits / Checks inside a topic */
  function selectTab(tab, focus) {
    var list = tab.closest(".g-tabs");
    var tabs = Array.prototype.slice.call(list.querySelectorAll(".g-tab"));
    tabs.forEach(function (b) {
      var on = b === tab;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      var pane = document.getElementById(b.getAttribute("aria-controls"));
      if (pane) pane.hidden = !on;
    });
    if (focus) tab.focus();
  }
  document.addEventListener("click", function (e) {
    var tab = e.target.closest(".g-tab");
    if (tab) selectTab(tab);
  });
  document.addEventListener("keydown", function (e) {
    var tab = e.target.closest && e.target.closest(".g-tab");
    if (!tab) return;
    var tabs = Array.prototype.slice.call(tab.closest(".g-tabs").querySelectorAll(".g-tab"));
    var i = tabs.indexOf(tab);
    var j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (j === null) return;
    e.preventDefault();
    selectTab(tabs[(j + tabs.length) % tabs.length], true);
  });

  /* Open all / Close all for pages that only open topic cards */
  var openAll = document.querySelector("[data-open-all]");
  function refreshOpenAll() {
    if (!openAll) return;
    var all = topics.every(isOpen);
    openAll.setAttribute("aria-pressed", String(all));
    var label = openAll.querySelector("span");
    if (label) label.textContent = all ? "Close all" : "Open all";
  }
  if (openAll) {
    openAll.addEventListener("click", function () {
      var open = !topics.every(isOpen);
      topics.forEach(function (t) { setTopic(t, open); });
    });
    listeners.push(refreshOpenAll);
    refreshOpenAll();
  }

  /* Chapter chips light up for the chapter you're reading */
  var chips = Array.prototype.slice.call(document.querySelectorAll(".g-chip"));
  var chipRow = document.querySelector(".g-chips");
  var bar = document.querySelector(".g-bar");
  var chapters = chips.map(function (c) { return document.getElementById(c.getAttribute("href").slice(1)); });
  var current = null;
  var ticking = false;
  function spy() {
    ticking = false;
    var line = (bar ? bar.getBoundingClientRect().bottom : 0) + window.innerHeight * 0.25;
    var here = null;
    chapters.forEach(function (ch, i) {
      if (ch && ch.getBoundingClientRect().top <= line) here = chips[i];
    });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4 && chips.length) here = chips[chips.length - 1];
    if (here === current) return;
    if (current) current.classList.remove("here");
    current = here;
    if (!here) return;
    here.classList.add("here");
    if (chipRow) {
      var left = here.offsetLeft - chipRow.offsetLeft - 16;
      chipRow.scrollTo({ left: Math.max(0, left), behavior: REDUCE ? "auto" : "smooth" });
    }
  }
  if (chips.length) {
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(spy); }
    }, { passive: true });
    window.addEventListener("resize", spy);
    spy();
  }

  /* Links to a topic (or to something inside one) open it first */
  function follow(smooth) {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    var el = document.getElementById(id);
    if (!el) return;
    var t = el.classList.contains("g-topic") ? el : el.closest(".g-topic");
    if (!t) { requestAnimationFrame(function () { scrollToEl(el, smooth); }); return; }
    setTopic(t, true, true);
    var pane = el.closest(".g-pane");
    if (pane && pane.hidden) {
      var tab = t.querySelector('.g-tab[aria-controls="' + pane.id + '"]');
      if (tab) selectTab(tab);
    }
    if (el.tagName === "DETAILS") el.open = true;
    requestAnimationFrame(function () { scrollToEl(el, smooth); });
  }
  window.addEventListener("hashchange", function () { follow(true); });
  if (location.hash) {
    follow(false);
    /* the browser's own jump to the link target can land before the page settles: line it up again once loaded */
    if (document.readyState !== "complete") {
      window.addEventListener("load", function () { requestAnimationFrame(function () { follow(false); }); }, { once: true });
    }
  }

  /* Keep anchors clear of the sticky bar, whatever its height */
  if (bar) {
    var setBarH = function () { document.documentElement.style.setProperty("--g-bar-h", Math.round(bar.offsetHeight) + "px"); };
    setBarH();
    if ("ResizeObserver" in window) new ResizeObserver(setBarH).observe(bar);
    else window.addEventListener("resize", setBarH);
  }

  window.Guide = {
    topics: topics,
    isOpen: isOpen,
    setTopic: setTopic,
    onToggle: function (f) { listeners.push(f); }
  };
})();

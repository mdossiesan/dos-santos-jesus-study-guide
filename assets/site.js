/* Builds the side menu on every page and shares the list of pages with the home page.
   To add a quiz or topic, add it to NAV below: it then appears in the menu and on the home page. */
(function () {
  var NAV = [
    {
      group: "DC Circuit",
      items: [
        {
          id: "dc-study",
          title: "DC Study Guide",
          meta: "19 topics · 38 worked examples",
          href: "dc-circuit/",
          quizzes: [
            { id: "dc-quiz", label: "Measuring instruments quiz", href: "dc-circuit/measuring-instruments/quiz/" },
            { id: "ef-quiz", label: "Electrical fundamentals quiz", href: "dc-circuit/electrical-fundamentals/quiz/" }
          ]
        }
      ]
    },
    {
      group: "AC Circuit",
      items: [
        {
          id: "ac-unit",
          title: "AC Unit Revision",
          meta: "20 topics · 49 worked circuits",
          href: "ac-circuit/ac-unit/",
          quizzes: [
            { id: "ac-quiz", label: "AC Unit quiz", href: "ac-circuit/ac-unit/quiz/" },
            { id: "ac-res-quiz", label: "Resonant circuits quiz", href: "ac-circuit/ac-unit/resonant/" }
          ]
        }
      ]
    }
  ];
  var LINKS = [
    { id: "notes", title: "My Notes", meta: "Write notes that save on this device", href: "notes/", icon: "note" }
  ];
  /* tools: shown on the home page between the study guides and notes, and at the top of the menu */
  var TOOLS = [
    {
      id: "lab",
      title: "Circuit Builder",
      meta: "Drag-and-drop DC and AC circuits, solved as you build",
      tags: ["DC & AC", "Drag & drop", "RMS · peak · p-p · average"],
      href: "circuit-builder/",
      icon: "lab",
      actions: [
        { label: "Build a DC circuit", href: "circuit-builder/?mode=dc" },
        { label: "Build an AC circuit", href: "circuit-builder/?mode=ac" }
      ]
    }
  ];

  var script = document.currentScript;
  var root = (script && script.getAttribute("data-root")) || "";
  var current = document.body.getAttribute("data-page") || "";
  /* a guide's quizzes: "quiz" (one, shown as "Random quiz") or "quizzes" (several, each with a label) */
  function quizzesOf(it) {
    return it.quizzes || (it.quiz ? [{ id: it.quiz.id, href: it.quiz.href, label: "Random quiz" }] : []);
  }
  window.SITE = { NAV: NAV, LINKS: LINKS, TOOLS: TOOLS, root: root, quizzesOf: quizzesOf };

  var ICONS = {
    close: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    home: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 9.5L10 4l6.5 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-4V17H4.5a1 1 0 0 1-1-1V9.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    note: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M13.5 3.5l3 3L8 15H5v-3l8.5-8.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M11.5 5.5l3 3" stroke="currentColor" stroke-width="1.6"/></svg>',
    lab: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="13" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M5 10h2l1-2.2 2 4.4 2-4.4 1 2.2h2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    shuffle: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 6h3.5c2 0 3 1 4 3s2 3 4 3H17M3 14h3.5c1.3 0 2.2-.5 2.9-1.3M17 6h-2.5c-1.3 0-2.2.5-2.9 1.3M15 4l2 2-2 2M15 10l2 2-2 2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    chev: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 7.5l5 5 5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  window.SITE.ICONS = ICONS;

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function cur(id) { return current === id ? ' aria-current="page"' : ""; }

  var homeHref = root || "./";
  var html =
    '<div class="drawer-head">' +
      '<a class="drawer-brand" href="' + homeHref + '">Dos Santos Jesus</a>' +
      '<button class="close-btn" type="button" aria-label="Close menu">' + ICONS.close + "</button>" +
    "</div>" +
    '<nav class="nav" aria-label="Topics">' +
      '<div class="nav-top">' +
        '<a class="nav-home" href="' + homeHref + '"' + cur("home") + ">" + ICONS.home + "Home</a>";
  TOOLS.concat(LINKS).forEach(function (l) {
    html += '<a class="nav-home" href="' + root + l.href + '"' + cur(l.id) + ">" + (ICONS[l.icon] || "") + esc(l.title) + "</a>";
  });
  html += "</div>";

  NAV.forEach(function (g, gi) {
    var listId = "nav-group-" + gi;
    html +=
      '<div class="nav-group">' +
        '<button class="group-btn" type="button" aria-expanded="true" aria-controls="' + listId + '">' +
          "<span>" + esc(g.group) + "</span>" + ICONS.chev +
        "</button>" +
        '<ul class="group-list" id="' + listId + '">';
    g.items.forEach(function (it) {
      html +=
        '<li><a class="nav-link" href="' + root + it.href + '"' + cur(it.id) + ">" +
          '<span class="t">' + esc(it.title) + "</span>" +
          '<span class="m">' + esc(it.meta) + "</span>" +
        "</a>";
      quizzesOf(it).forEach(function (qz) {
        html += '<a class="nav-sub" href="' + root + qz.href + '"' + cur(qz.id) + ">" + ICONS.shuffle + esc(qz.label) + "</a>";
      });
      html += "</li>";
    });
    html += "</ul></div>";
  });
  html += "</nav>";

  var scrim = document.createElement("div");
  scrim.className = "scrim";
  var drawer = document.createElement("aside");
  drawer.className = "drawer";
  drawer.id = "site-menu";
  drawer.setAttribute("aria-label", "Menu");
  drawer.innerHTML = html;
  document.body.append(scrim, drawer);

  var openers = Array.prototype.slice.call(document.querySelectorAll("[data-menu-open]"));
  var lastFocus = null;

  function isOpen() {
    return document.documentElement.classList.contains("menu-open");
  }
  function open() {
    lastFocus = document.activeElement;
    document.documentElement.classList.add("menu-open");
    openers.forEach(function (b) { b.setAttribute("aria-expanded", "true"); });
    var target = drawer.querySelector('[aria-current="page"]') || drawer.querySelector(".close-btn");
    setTimeout(function () { target.focus(); }, 30);
  }
  function close() {
    document.documentElement.classList.remove("menu-open");
    openers.forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  openers.forEach(function (b) { b.addEventListener("click", open); });
  scrim.addEventListener("click", close);
  drawer.querySelector(".close-btn").addEventListener("click", close);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isOpen()) close();
  });
  drawer.querySelectorAll("a").forEach(function (a) {
    a.addEventListener("click", function () {
      document.documentElement.classList.remove("menu-open");
    });
  });
  var REDUCE = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  drawer.querySelectorAll(".group-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var list = document.getElementById(btn.getAttribute("aria-controls"));
      var expanded = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!expanded));
      if (list._anim) { list._anim.cancel(); list._anim = null; }
      if (REDUCE || !list.animate) { list.hidden = expanded; return; }
      list.hidden = false;
      var h = list.scrollHeight;
      list.style.overflow = "hidden";
      var a = list.animate(
        expanded
          ? [{ height: h + "px", opacity: 1 }, { height: "0px", opacity: 0 }]
          : [{ height: "0px", opacity: 0 }, { height: h + "px", opacity: 1 }],
        { duration: expanded ? 220 : 300, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" }
      );
      list._anim = a;
      a.onfinish = function () {
        list.style.overflow = "";
        list._anim = null;
        if (expanded) list.hidden = true;
      };
    });
  });

  /* Anything with class "reveal" fades and rises in as you scroll it up into view,
     and sinks and fades away as you scroll back up, in step with the scrolling.
     data-fade-zone: how much of the screen height the fade takes (default 0.35).
     data-fade-lag: extra pixels before it starts, to stagger boxes side by side.
     data-fade-dist: how far it rises, in px (default 44). data-fade-pop: also grows in with a small overshoot. */
  var fading = [];
  var ticking = false;
  function update() {
    ticking = false;
    var vh = window.innerHeight;
    var remaining = Math.max(0, document.documentElement.scrollHeight - (window.scrollY + vh));
    for (var i = 0; i < fading.length; i++) {
      var el = fading[i];
      if (!el.isConnected) continue;
      var top = el.getBoundingClientRect().top - (el._ty || 0);
      var zone = (parseFloat(el.getAttribute("data-fade-zone")) || 0.35) * vh;
      var lag = parseFloat(el.getAttribute("data-fade-lag")) || 0;
      /* Near the end of the page, finish the fade by the time you reach the bottom */
      var room = vh - (top - remaining) - lag;
      if (room > 0 && room < zone) zone = room;
      var p = (vh - top - lag) / zone;
      p = p < 0 ? 0 : p > 1 ? 1 : p;
      var e = p * p * (3 - 2 * p);
      var ty = (1 - e) * (parseFloat(el.getAttribute("data-fade-dist")) || 44);
      el._ty = ty;
      el.style.opacity = e.toFixed(3);
      el.style.translate = "0 " + ty.toFixed(1) + "px";
      if (el.hasAttribute("data-fade-pop")) {
        /* grows a little past full size, then settles: a pop that follows the scroll */
        var c1 = 1.70158, q = p - 1;
        var back = 1 + (c1 + 1) * q * q * q + c1 * q * q;
        el.style.scale = (0.86 + 0.14 * back).toFixed(4);
      }
    }
  }
  function schedule() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }
  function reveal() {
    if (!document.documentElement.classList.contains("js-reveal")) return;
    document.querySelectorAll(".reveal").forEach(function (el) {
      if (fading.indexOf(el) === -1) fading.push(el);
    });
    update();
  }
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  if ("ResizeObserver" in window) new ResizeObserver(schedule).observe(document.body);
  window.SITE.reveal = reveal;
  reveal();

  /* Back to top: a round button in the corner once you've scrolled down about a screen */
  var topBtn = document.createElement("button");
  topBtn.type = "button";
  topBtn.className = "to-top";
  topBtn.setAttribute("aria-label", "Back to top");
  topBtn.title = "Back to top";
  topBtn.innerHTML = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 16V4M5 9l5-5 5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  document.body.appendChild(topBtn);
  topBtn.addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: REDUCE ? "auto" : "smooth" });
    var first = document.querySelector("[data-menu-open]");
    if (first) first.focus({ preventScroll: true });
  });
  var fab = document.querySelector(".fab");
  var topTick = false;
  function placeTop() {
    topTick = false;
    topBtn.classList.toggle("show", window.scrollY > window.innerHeight * 0.8);
    topBtn.classList.toggle("above-fab", !!fab && getComputedStyle(fab).display !== "none");
  }
  window.addEventListener("scroll", function () {
    if (!topTick) { topTick = true; requestAnimationFrame(placeTop); }
  }, { passive: true });
  window.addEventListener("resize", placeTop);
  placeTop();
})();

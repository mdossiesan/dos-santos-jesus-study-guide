/* Study guide topics (AC and DC pages): "Mark as learned" progress saved on this device, and
   "Open all working" for the worked circuits in one topic. The storage key comes from
   <body data-learned-key="...">. Progress shows in #pg-n / #pg-bar (hero), #bar-pg (sticky bar),
   [data-ch-count] / [data-ch-bar] (chapter chips and tiles). */
(function () {
  var KEY = document.body.getAttribute("data-learned-key") || "guide-learned-v1";
  var topics = Array.prototype.slice.call(document.querySelectorAll(".g-topic"));
  var ids = topics.map(function (t) { return t.id; });
  var learned = new Set();
  try { learned = new Set(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch (err) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(Array.from(learned))); } catch (err) {} }
  function each(sel, f) { Array.prototype.forEach.call(document.querySelectorAll(sel), f); }

  function paint() {
    topics.forEach(function (t) {
      var on = learned.has(t.id);
      t.classList.toggle("done", on);
      var tag = t.querySelector("[data-learned]");
      if (tag) tag.hidden = !on;
    });
    each("button.learn", function (b) {
      var on = learned.has(b.getAttribute("data-id"));
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.textContent = on ? "Learned ✓" : "Mark as learned";
    });
    var n = ids.filter(function (i) { return learned.has(i); }).length;
    var pgN = document.getElementById("pg-n");
    var pgBar = document.getElementById("pg-bar");
    var barPg = document.getElementById("bar-pg");
    if (pgN) pgN.textContent = n;
    if (pgBar) pgBar.style.width = (n / ids.length * 100) + "%";
    if (barPg) barPg.textContent = n + " of " + ids.length + " topics learned";
    each(".g-chapter", function (ch) {
      var ts = Array.prototype.slice.call(ch.querySelectorAll(".g-topic"));
      if (!ts.length) return;
      var k = ts.filter(function (t) { return learned.has(t.id); }).length;
      each('[data-ch-count="' + ch.id + '"]', function (e) { e.textContent = k + "/" + ts.length; });
      each('[data-ch-bar="' + ch.id + '"]', function (e) { e.style.width = (k / ts.length * 100) + "%"; });
      var chip = document.querySelector('.g-chip[href="#' + ch.id + '"]');
      if (chip) chip.classList.toggle("full", k === ts.length);
    });
  }
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("button.learn");
    if (!b) return;
    var id = b.getAttribute("data-id");
    if (learned.has(id)) learned.delete(id); else learned.add(id);
    save();
    paint();
  });
  paint();

  /* Open all working, one topic at a time */
  function allwLabel(pane) {
    var b = pane && pane.querySelector("[data-allw]");
    if (!b) return;
    var ds = Array.prototype.slice.call(pane.querySelectorAll("details.work"));
    b.textContent = ds.every(function (d) { return d.open; }) ? "Close all working" : "Open all working";
  }
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-allw]");
    if (!b) return;
    var pane = b.closest(".g-pane");
    var ds = Array.prototype.slice.call(pane.querySelectorAll("details.work"));
    var open = !ds.every(function (d) { return d.open; });
    ds.forEach(function (d) { d.open = open; });
    allwLabel(pane);
  });
  document.addEventListener("toggle", function (ev) {
    if (ev.target.matches && ev.target.matches("details.work")) allwLabel(ev.target.closest(".g-pane"));
  }, true);
})();

/* Circuit Builder (advanced). Drag parts onto a board, wire them up any way you like, and the whole
   circuit is solved with nodal analysis: Kirchhoff's current law at every node, with complex numbers
   for AC. Every voltage, current and power is shown, in RMS, peak, peak-to-peak or average, with the
   working. The circuit is saved on this device. */
(function () {
  "use strict";
  var host = document.getElementById("lab");
  if (!host) return;

  /* ---------- numbers ---------- */
  var MINUS = "−";
  function num(s) { return String(s).replace(/^-/, MINUS); }
  function f4(x) { return isFinite(x) ? num(Number(Number(x).toPrecision(4))) : "–"; }
  var PRE = [[1e9, "G"], [1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"], [1e-12, "p"]];
  function scale(x) {
    var ax = Math.abs(x);
    for (var i = 0; i < PRE.length; i++) if (ax >= PRE[i][0] * 0.99995) return PRE[i];
    return PRE[PRE.length - 1];
  }
  function eng(x, u) {
    if (x === Infinity) return "∞ " + u;
    if (!isFinite(x)) return "–";
    if (x === 0) return "0 " + u;
    var p = scale(x);
    return f4(x / p[0]) + " " + p[1] + u;
  }
  function deg(a) { var r = Math.round(a * 100) / 100; if (Math.abs(r) < 0.005) r = 0; return num(r.toFixed(2)) + "°"; }
  function pct(x) { return f4(x * 100) + "%"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function sum(a, b) { return a + b; }

  /* complex numbers: all AC values are rms phasors */
  function C(re, im) { return { re: re, im: im || 0 }; }
  function cadd(a, b) { return C(a.re + b.re, a.im + b.im); }
  function csub(a, b) { return C(a.re - b.re, a.im - b.im); }
  function cmul(a, b) { return C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re); }
  function cdiv(a, b) { var d = b.re * b.re + b.im * b.im; return d ? C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d) : C(Infinity, 0); }
  function conj(a) { return C(a.re, -a.im); }
  function cabs(a) { return Math.hypot(a.re, a.im); }
  function carg(a) { return Math.atan2(a.im, a.re) * 180 / Math.PI; }
  function cs(a, k) { return C(a.re * k, a.im * k); }
  function pol(z, u) { var m = cabs(z); if (!isFinite(m)) return "∞ " + u; if (!m) return "0 " + u; var p = scale(m); return f4(m / p[0]) + "∠" + deg(carg(z)) + " " + p[1] + u; }
  function wrapAng(a) { while (a > 180) a -= 360; while (a <= -180) a += 360; return a; }

  /* ---------- parts ---------- */
  var G = 20, COLS = 240, ROWS = 160, LEN = 4, BW = COLS * G, BH = ROWS * G;
  var DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  var KC = 1e-12;   /* in DC a capacitor is a tiny conductance KC × C: it blocks current, and capacitors in series share the voltage in inverse ratio to C */
  var MULT = { "": 1, k: 1e3, M: 1e6, m: 1e-3, "µ": 1e-6, n: 1e-9, p: 1e-12 };
  var TYPES = {
    V: { pre: "V", name: "Supply" },
    R: { pre: "R", name: "Resistor", units: [["", "Ω"], ["k", "kΩ"], ["M", "MΩ"]], v: "1", u: "k" },
    C: { pre: "C", name: "Capacitor", units: [["p", "pF"], ["n", "nF"], ["µ", "µF"], ["m", "mF"]], v: "10", u: "µ" },
    L: { pre: "L", name: "Inductor", units: [["µ", "µH"], ["m", "mH"], ["", "H"]], v: "100", u: "m" },
    S: { pre: "S", name: "Switch" },
    B: { pre: "LP", name: "Lamp" },
    A: { pre: "A", name: "Ammeter" },
    M: { pre: "VM", name: "Voltmeter" }
  };
  var ORDER = ["V", "R", "B", "L", "C", "S", "A", "M"];
  var VF = [["rms", "V rms"], ["peak", "V peak"], ["pp", "V p-p"]];
  function typeName(t) { return t === "V" ? (S.mode === "dc" ? "DC supply" : "AC supply") : TYPES[t].name; }
  function nm(p) { return TYPES[p.t].pre + p.n; }
  function byN(a, b) { return ORDER.indexOf(a.t) - ORDER.indexOf(b.t) || a.n - b.n; }
  function names(list) {
    var n = list.slice().sort(byN).map(nm);
    return n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " and " + n[n.length - 1];
  }
  function fresh(t) {
    var p = { t: t, d: 0 };
    if (TYPES[t].units) { p.v = TYPES[t].v; p.u = TYPES[t].u; }
    if (t === "V") { p.v = S.mode === "dc" ? "12" : "230"; p.vf = "rms"; p.ph = "0"; }
    if (t === "S") p.on = true;
    if (t === "B") { p.v = "12"; p.w = "6"; }
    return p;
  }
  function numOf(s) { s = String(s == null ? "" : s).trim().replace(",", "."); return s === "" ? NaN : Number(s); }
  function si(p) { return numOf(p.v) * MULT[p.u]; }
  function lampR(p) { var v = numOf(p.v); return v * v / numOf(p.w); }
  function okVal(p) {
    if (TYPES[p.t].units) return si(p) > 0;
    if (p.t === "B") return numOf(p.v) > 0 && numOf(p.w) > 0;
    if (p.t === "V") return isFinite(numOf(p.v)) && (S.mode === "dc" || p.ph === "" || isFinite(numOf(p.ph)));
    return true;
  }
  function srcPh(p) {
    var m = numOf(p.v);
    if (S.mode === "dc") return C(m, 0);
    m /= p.vf === "peak" ? Math.SQRT2 : p.vf === "pp" ? 2 * Math.SQRT2 : 1;
    var a = (numOf(p.ph) || 0) * Math.PI / 180;
    return C(m * Math.cos(a), m * Math.sin(a));
  }
  function unitText(p) { var u = TYPES[p.t].units.filter(function (x) { return x[0] === p.u; })[0]; return u ? u[1] : ""; }
  function valText(p) {
    if (TYPES[p.t].units) return (p.v || "?") + " " + unitText(p);
    if (p.t === "V") {
      if (S.mode === "dc") return (p.v || "?") + " V";
      var ph = numOf(p.ph);
      return (p.v || "?") + " V " + (p.vf === "peak" ? "peak" : p.vf === "pp" ? "p-p" : "rms") + (ph ? " ∠" + num(ph) + "°" : "");
    }
    if (p.t === "B") return (p.v || "?") + " V " + (p.w || "?") + " W";
    if (p.t === "S") return p.on ? "closed" : "open";
    return "";
  }

  /* ---------- state, saving, undo ---------- */
  var KEY = "dsj-lab-v1";
  var S = { mode: "dc", f: "50", form: "rms", parts: [], wires: [], nid: 1, vals: true, nodes: false };
  var FORMS = { rms: [1, "rms", "RMS"], peak: [Math.SQRT2, "peak", "Peak"], pp: [2 * Math.SQRT2, "p-p", "Peak-to-peak"], avg: [2 * Math.SQRT2 / Math.PI, "avg", "Average"] };
  var FORM_KEYS = ["rms", "peak", "pp", "avg"];
  var sel = null, tool = "move", RES = { empty: true, parts: {} }, dragging = false;

  function isInt(x) { return typeof x === "number" && isFinite(x) && Math.floor(x) === x; }
  function okPt(q) { return Array.isArray(q) && q.length === 2 && isInt(q[0]) && isInt(q[1]) && q[0] >= 1 && q[0] <= COLS - 1 && q[1] >= 1 && q[1] <= ROWS - 1; }
  function str(x, d) { return typeof x === "string" && x.length <= 16 ? x : d; }
  function clean(o) {
    if (!o || typeof o !== "object" || !Array.isArray(o.parts) || !Array.isArray(o.wires)) return null;
    var keep = S.mode;
    S.mode = o.mode === "ac" ? "ac" : "dc";
    var out = { mode: S.mode, f: str(o.f, "50"), parts: [], wires: [] }, ids = {}, nums = {}, top = 0;
    o.parts.slice(0, 300).forEach(function (p) {
      if (!p || !TYPES[p.t] || !isInt(p.x) || !isInt(p.y) || [0, 1, 2, 3].indexOf(p.d) < 0 || !isInt(p.id) || p.id < 1 || ids[p.id]) return;
      var q = fresh(p.t);
      q.x = p.x; q.y = p.y; q.d = p.d; q.id = p.id;
      q.n = isInt(p.n) && p.n > 0 && !nums[p.t + p.n] ? p.n : 0;
      if ("v" in q) q.v = str(p.v, q.v);
      if ("u" in q && TYPES[p.t].units.some(function (u) { return u[0] === p.u; })) q.u = p.u;
      if ("vf" in q && (p.vf === "peak" || p.vf === "pp")) q.vf = p.vf;
      if ("ph" in q) q.ph = str(p.ph, "0");
      if ("on" in q) q.on = p.on !== false;
      if ("w" in q) q.w = str(p.w, q.w);
      if (!fits(q)) return;
      ids[q.id] = 1;
      if (q.n) nums[q.t + q.n] = 1;
      top = Math.max(top, q.id);
      out.parts.push(q);
    });
    out.parts.forEach(function (q) { if (!q.n) { var n = 1; while (nums[q.t + n]) n++; q.n = n; nums[q.t + n] = 1; } });
    o.wires.slice(0, 1200).forEach(function (w) {
      if (!w || !okPt(w.a) || !okPt(w.b) || (w.a[0] !== w.b[0] && w.a[1] !== w.b[1])) return;
      var id = isInt(w.id) && w.id > 0 && !ids[w.id] ? w.id : 0;
      if (id) { ids[id] = 1; top = Math.max(top, id); }
      out.wires.push({ id: id, a: w.a.slice(), b: w.b.slice() });
    });
    out.nid = top + 1;
    out.wires.forEach(function (w) { if (!w.id) w.id = out.nid++; });
    S.mode = keep;
    return out;
  }
  function apply(o) { S.mode = o.mode; S.f = o.f; S.parts = o.parts; S.wires = o.wires; S.nid = o.nid; }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ mode: S.mode, f: S.f, form: S.form, vals: S.vals, nodes: S.nodes, parts: S.parts, wires: S.wires, nid: S.nid }));
    } catch (e) { /* private mode: nothing is kept */ }
  }
  var hist = [], hpos = -1;
  function snap() { return JSON.stringify({ mode: S.mode, f: S.f, parts: S.parts, wires: S.wires, nid: S.nid }); }
  function commit() {
    var s = snap();
    if (hist[hpos] !== s) {
      hist = hist.slice(0, hpos + 1);
      hist.push(s);
      if (hist.length > 100) hist.shift();
      hpos = hist.length - 1;
    }
    save();
    refresh();
  }
  function restore(s) {
    var o = clean(JSON.parse(s));
    if (!o) return;
    apply(o);
    if (sel && !find(sel)) sel = null;
    save();
    buildTools();
    buildInsp();
    refresh();
  }
  function undo() { if (hpos > 0) restore(hist[--hpos]); }
  function redo() { if (hpos < hist.length - 1) restore(hist[++hpos]); }
  function find(id) {
    for (var i = 0; i < S.parts.length; i++) if (S.parts[i].id === id) return S.parts[i];
    for (i = 0; i < S.wires.length; i++) if (S.wires[i].id === id) return S.wires[i];
    return null;
  }
  function partOf(id) { var o = find(id); return o && o.t ? o : null; }
  function nextN(t) { var n = 1; while (S.parts.some(function (p) { return p.t === t && p.n === n; })) n++; return n; }

  /* ---------- geometry ---------- */
  function ends(p) { var d = DIRS[p.d]; return [[p.x, p.y], [p.x + d[0] * LEN, p.y + d[1] * LEN]]; }
  function inB(q) { return q[0] >= 1 && q[0] <= COLS - 1 && q[1] >= 1 && q[1] <= ROWS - 1; }
  function fits(p) { var e = ends(p); return inB(e[0]) && inB(e[1]); }
  function clampPart(p) {
    var e = ends(p), x0 = Math.min(e[0][0], e[1][0]), x1 = Math.max(e[0][0], e[1][0]), y0 = Math.min(e[0][1], e[1][1]), y1 = Math.max(e[0][1], e[1][1]);
    if (x0 < 1) p.x += 1 - x0; else if (x1 > COLS - 1) p.x -= x1 - (COLS - 1);
    if (y0 < 1) p.y += 1 - y0; else if (y1 > ROWS - 1) p.y -= y1 - (ROWS - 1);
  }
  function key(q) { return q[0] + "," + q[1]; }
  function same(a, b) { return a[0] === b[0] && a[1] === b[1]; }
  function clampPt(q) { return [Math.max(1, Math.min(COLS - 1, q[0])), Math.max(1, Math.min(ROWS - 1, q[1]))]; }
  function along(w) {
    var dx = Math.sign(w.b[0] - w.a[0]), dy = Math.sign(w.b[1] - w.a[1]), n = Math.abs(w.b[0] - w.a[0]) + Math.abs(w.b[1] - w.a[1]), out = [];
    for (var i = 0; i <= n; i++) out.push([w.a[0] + dx * i, w.a[1] + dy * i]);
    return out;
  }
  function onWire(q, w) {
    if (w.a[0] === w.b[0]) return q[0] === w.a[0] && q[1] >= Math.min(w.a[1], w.b[1]) && q[1] <= Math.max(w.a[1], w.b[1]);
    return q[1] === w.a[1] && q[0] >= Math.min(w.a[0], w.b[0]) && q[0] <= Math.max(w.a[0], w.b[0]);
  }
  /* A part dropped onto a wire is put into the wire: the piece of wire under it is cut out */
  function insertInto(p) {
    var e = ends(p), out = [];
    S.wires.forEach(function (w) {
      if (!(onWire(e[0], w) && onWire(e[1], w))) { out.push(w); return; }
      var ax = w.a[1] === w.b[1] ? 0 : 1;
      var lo = Math.min(e[0][ax], e[1][ax]), hi = Math.max(e[0][ax], e[1][ax]);
      var wl = Math.min(w.a[ax], w.b[ax]), wh = Math.max(w.a[ax], w.b[ax]);
      var pt = function (v) { var q = w.a.slice(); q[ax] = v; return q; };
      if (wl < lo) out.push({ id: 0, a: pt(wl), b: pt(lo) });
      if (wh > hi) out.push({ id: 0, a: pt(hi), b: pt(wh) });
    });
    S.wires = out;
  }
  function tidy() {
    var seen = {};
    S.wires = S.wires.filter(function (w) {
      if (same(w.a, w.b)) return false;
      var k = [key(w.a), key(w.b)].sort().join("|");
      if (seen[k]) return false;
      seen[k] = 1;
      if (!w.id) w.id = S.nid++;
      return true;
    });
  }
  /* Wires joined to a part's ends follow it when it moves or turns. Each one is re-routed with the fewest bends,
     keeping clear of the part itself (so it can't short it out) and of wires it wasn't joined to before. */
  function plan(p) {
    var e = ends(p), att = [];
    S.wires.forEach(function (w, i) {
      for (var t = 0; t < 2; t++) {
        if (same(w.a, e[t])) att.push([i, "a", t]);
        if (same(w.b, e[t])) att.push([i, "b", t]);
      }
    });
    var net = connect(), tb = {}, dead = {};
    S.parts.forEach(function (o) { ends(o).forEach(function (q) { tb[key(q)] = 1; }); });
    Object.keys(net.cnt).forEach(function (k) { if (net.cnt[k] === 1 && !tb[k]) dead[k] = 1; });
    return { w: S.wires.map(function (w) { return { id: w.id, a: w.a.slice(), b: w.b.slice() }; }), att: att, e: e, net: net, dead: dead };
  }
  /* After a part moves or turns: wires lying on top of each other become one, tails the move left leading nowhere are trimmed
     (wire ends that were loose before are kept), and the wiring is redrawn as straight pieces that end at part ends, corners and joins. */
  function canon(pl) {
    var adj = {}, P = {}, term = {}, keep = (pl && pl.dead) || {}, old = {};
    function link(a, b) {
      var ka = key(a), kb = key(b);
      P[ka] = a; P[kb] = b;
      (adj[ka] = adj[ka] || {})[kb] = 1;
      (adj[kb] = adj[kb] || {})[ka] = 1;
    }
    function nb(k) { return Object.keys(adj[k] || {}); }
    S.wires.forEach(function (w) {
      old[[key(w.a), key(w.b)].sort().join("|")] = w.id;
      var a = along(w);
      for (var i = 1; i < a.length; i++) link(a[i - 1], a[i]);
    });
    S.parts.forEach(function (o) { ends(o).forEach(function (q) { term[key(q)] = 1; }); });
    var todo = Object.keys(adj).filter(function (k) { return nb(k).length === 1 && !term[k] && !keep[k]; });
    while (todo.length) {
      var k = todo.pop(), n = nb(k);
      if (n.length !== 1) continue;
      delete adj[k][n[0]]; delete adj[n[0]][k];
      if (nb(n[0]).length === 1 && !term[n[0]] && !keep[n[0]]) todo.push(n[0]);
    }
    function through(k) {
      var n = nb(k);
      if (term[k] || n.length !== 2) return false;
      var a = P[n[0]], b = P[n[1]], c = P[k];
      return (a[0] === c[0] && b[0] === c[0]) || (a[1] === c[1] && b[1] === c[1]);
    }
    var used = {}, out = [];
    Object.keys(adj).forEach(function (k) {
      if (through(k)) return;
      nb(k).forEach(function (n0) {
        var e0 = [k, n0].sort().join("|");
        if (used[e0]) return;
        var prev = k, cur = n0;
        used[e0] = 1;
        while (through(cur)) {
          var nx = nb(cur).filter(function (x) { return x !== prev; })[0];
          used[[cur, nx].sort().join("|")] = 1;
          prev = cur; cur = nx;
        }
        var w = { id: 0, a: P[k].slice(), b: P[cur].slice() };
        var ok = [key(w.a), key(w.b)].sort().join("|");
        if (old[ok]) { w.id = old[ok]; delete old[ok]; }
        out.push(w);
      });
    });
    S.wires = out;
    tidy();
  }
  function follow(pl, p) {
    var e = ends(p), mv = {}, net = pl.net, occ = {}, body = {}, own = {};
    function root(q) { return net.find(key(q)); }
    var ws = pl.w.map(function (w) { return { id: w.id, a: w.a.slice(), b: w.b.slice() }; });
    pl.att.forEach(function (t) { ws[t[0]][t[1]] = e[t[2]].slice(); var m = mv[t[0]] = mv[t[0]] || {}; m[t[1]] = 1; m.end = t[2]; });
    /* what else is on the board: wires that stay put, and the other parts */
    pl.w.forEach(function (w, i) { if (!mv[i]) along(w).forEach(function (q) { occ[key(q)] = root(q); }); });
    S.parts.forEach(function (o) {
      if (o === p) return;
      var d = DIRS[o.d];
      ends(o).forEach(function (q) { occ[key(q)] = root(q); });
      for (var i = 1; i < LEN; i++) body[(o.x + d[0] * i) + "," + (o.y + d[1] * i)] = 1;
    });
    /* the part in its new place: 0 and 1 are its ends, -1 its body */
    var dd = DIRS[p.d];
    for (var j = 0; j <= LEN; j++) own[(p.x + dd[0] * j) + "," + (p.y + dd[1] * j)] = j === 0 ? 0 : j === LEN ? 1 : -1;
    /* a wire that passes a junction on its way to the part only moves from the nearest junction on: the junction stays put */
    var out = [], todo = [];
    ws.forEach(function (w, i) {
      var m = mv[i];
      if (!m || (m.a && m.b)) { out.push(w); return; }
      var o = pl.w[i], oldM = m.a ? o.a : o.b, oldF = m.a ? o.b : o.a, line = along({ a: oldM, b: oldF }), F = oldF;
      for (var t = 1; t < line.length - 1; t++) if ((net.cnt[key(line[t])] || 0) > 2) { F = line[t]; break; }
      if (!same(F, oldF)) {
        var keep = { id: w.id, a: oldF.slice(), b: F.slice() };
        out.push(keep);
        along(keep).forEach(function (q) { occ[key(q)] = root(q); });
      }
      todo.push({ id: same(F, oldF) ? w.id : 0, F: F, M: (m.a ? w.a : w.b), end: m.end, horiz: o.a[1] === o.b[1] });
    });
    todo.forEach(function (t) {
      var mine = root(pl.e[t.end]), path = route(t.F, t.M, mine, t.end, t.horiz, occ, body, own);
      for (var k = 1; k < path.length; k++) {
        var seg = { id: k === 1 ? t.id : 0, a: path[k - 1].slice(), b: path[k].slice() };
        out.push(seg);
        along(seg).forEach(function (q) { var kk = key(q); if (!(kk in occ)) occ[kk] = mine; });
      }
    });
    return out;
  }
  /* the best path from F (fixed) to M (the part's end) made of straight pieces: tried as a straight line,
     and as every route that turns along one cross-line near the two points */
  function route(F, M, mine, end, wasHoriz, occ, body, own) {
    var best = null, bestS = Infinity;
    function score(pts) {
      var seen = {}, bad = 0, len = 0, segs = 0;
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i];
        if (same(a, b)) continue;
        segs++;
        len += Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
        along({ a: a, b: b }).forEach(function (q) {
          var k = key(q);
          if (seen[k] || same(q, F) || same(q, M)) return;
          seen[k] = 1;
          if (!inB(q)) bad += 1e6;
          else if (k in own) bad += own[k] === -1 ? 400 : own[k] === end ? 0 : 1000;
          else if (k in occ) bad += occ[k] === mine ? 0.5 : 100;
          else if (body[k]) bad += 20;
        });
      }
      return bad + Math.max(0, segs - 1) * 2 + len * 0.1;
    }
    function tryP(pts, extra) {
      var c = [pts[0]];
      for (var i = 1; i < pts.length; i++) if (!same(pts[i], c[c.length - 1])) c.push(pts[i]);
      /* drop corners that don't turn */
      for (var j = c.length - 2; j > 0; j--) if ((c[j - 1][0] === c[j][0] && c[j][0] === c[j + 1][0]) || (c[j - 1][1] === c[j][1] && c[j][1] === c[j + 1][1])) c.splice(j, 1);
      var sc = score(c) + (extra || 0);
      if (sc < bestS) { bestS = sc; best = c; }
    }
    if (F[0] === M[0] || F[1] === M[1]) tryP([F, M]);
    /* the plain L that keeps the wire's old direction first is the one to pick when there's a tie */
    tryP(wasHoriz ? [F, [M[0], F[1]], M] : [F, [F[0], M[1]], M]);
    var x0 = Math.min(F[0], M[0]) - 3, x1 = Math.max(F[0], M[0]) + 3, y0 = Math.min(F[1], M[1]) - 3, y1 = Math.max(F[1], M[1]) + 3;
    for (var yy = y0; yy <= y1; yy++) tryP([F, [F[0], yy], [M[0], yy], M], 0.01);
    for (var xx = x0; xx <= x1; xx++) tryP([F, [xx, F[1]], [xx, M[1]], M], 0.01);
    return best;
  }

  /* ---------- connections ---------- */
  function uf() {
    var par = {};
    function f(k) { if (!(k in par)) par[k] = k; while (par[k] !== k) { par[k] = par[par[k]]; k = par[k]; } return k; }
    return { f: f, u: function (a, b) { a = f(a); b = f(b); if (a !== b) par[b] = a; } };
  }
  /* every grid point a wire passes through is joined to it; cnt is used for the dots and loose ends */
  function connect() {
    var u = uf(), cnt = {}, pts = {};
    S.wires.forEach(function (w) {
      var a = along(w);
      a.forEach(function (q, i) {
        var k = key(q);
        u.f(k); pts[k] = q;
        if (i) u.u(key(a[i - 1]), k);
        cnt[k] = (cnt[k] || 0) + (i === 0 || i === a.length - 1 ? 1 : 2);
      });
    });
    S.parts.forEach(function (p) { ends(p).forEach(function (q) { var k = key(q); u.f(k); pts[k] = q; cnt[k] = (cnt[k] || 0) + 1; }); });
    return { find: u.f, cnt: cnt, pts: pts };
  }
  function zeroOhm(p, dc) { return (p.t === "S" && p.on) || p.t === "A" || (p.t === "L" && dc); }
  function conducts(p) { return p.t !== "M" && !(p.t === "S" && !p.on); }
  /* a path of 0 Ω parts between two nodes, if there is one */
  function zpath(zs, nd, a, b) {
    var prev = {}, q = [a];
    prev[a] = null;
    while (q.length) {
      var x = q.shift();
      if (x === b) break;
      zs.forEach(function (p) {
        var n = nd[p.id], y = n[0] === x ? n[1] : n[1] === x ? n[0] : null;
        if (y !== null && !(y in prev)) { prev[y] = { from: x, p: p }; q.push(y); }
      });
    }
    if (!(b in prev)) return null;
    var out = [], k = b;
    while (prev[k]) { out.push(prev[k].p); k = prev[k].from; }
    return out;
  }

  function topo(dc) {
    var cn = connect(), T = { nd: {}, cn: cn };
    S.parts.forEach(function (p) { var e = ends(p); T.nd[p.id] = [cn.find(key(e[0])), cn.find(key(e[1]))]; });
    var srcs = S.parts.filter(function (p) { return p.t === "V"; }).sort(byN);
    T.srcs = srcs;
    if (!srcs.length) return { err: "Drag a supply onto the board to power your circuit." };
    var bad = S.parts.filter(function (p) { return !okVal(p); });
    if (bad.length) return { err: "Give " + names(bad) + (bad.length > 1 ? " values" : " a value") + (bad.some(function (p) { return p.t !== "V"; }) ? " above zero." : "."), bad: bad, vals: true };
    var zs = S.parts.filter(function (p) { return zeroOhm(p, dc); });
    for (var i = 0; i < srcs.length; i++) {
      var s = srcs[i], a = T.nd[s.id][0], b = T.nd[s.id][1];
      if (a === b) return { err: nm(s) + " is short-circuited: a wire joins its two ends.", bad: [s] };
      var path = zpath(zs, T.nd, a, b);
      if (path) {
        var hasL = path.some(function (p) { return p.t === "L"; });
        return { err: nm(s) + " is short-circuited through " + names(path) + "." + (hasL ? " In DC an inductor acts like a plain wire." : ""), bad: [s].concat(path) };
      }
    }
    var u2 = uf();
    zs.forEach(function (p) { u2.u(T.nd[p.id][0], T.nd[p.id][1]); });
    for (i = 0; i < srcs.length; i++) {
      a = u2.f(T.nd[srcs[i].id][0]); b = u2.f(T.nd[srcs[i].id][1]);
      if (a === b) return { err: nm(srcs[i]) + " is connected straight across another supply, so the current can’t be worked out.", bad: [srcs[i]] };
      u2.u(a, b);
    }
    /* parts joined through conducting parts make one circuit; each circuit with a supply gets its own 0 V point */
    var u3 = uf();
    S.parts.forEach(function (p) { var n = T.nd[p.id]; u3.f(n[0]); u3.f(n[1]); if (conducts(p)) u3.u(n[0], n[1]); });
    var gnd = {};
    srcs.forEach(function (s) { var c = u3.f(T.nd[s.id][0]); if (!(c in gnd)) gnd[c] = T.nd[s.id][1]; });
    T.comp = function (r) { return u3.f(r); };
    T.live = function (r) { return u3.f(r) in gnd; };
    T.isG = function (r) { return gnd[u3.f(r)] === r; };
    T.gnd = gnd;
    var idx = {}, N = 0;
    S.parts.forEach(function (p) { T.nd[p.id].forEach(function (r) { if (T.live(r) && !T.isG(r) && !(r in idx)) idx[r] = N++; }); });
    T.idx = idx; T.N = N;
    /* 0 Ω parts: one equation per pair of nodes (parts side by side share its current); one that closes a loop of them carries none */
    var groups = {}, glist = [], u4 = uf();
    zs.forEach(function (p) {
      var n = T.nd[p.id];
      if (n[0] === n[1] || !T.live(n[0])) return;
      var k = n[0] < n[1] ? n[0] + "|" + n[1] : n[1] + "|" + n[0];
      if (!groups[k]) { groups[k] = { a: n[0], b: n[1], m: [] }; glist.push(groups[k]); }
      groups[k].m.push(p);
    });
    glist.forEach(function (g) { g.on = u4.f(g.a) !== u4.f(g.b); if (g.on) u4.u(g.a, g.b); });
    T.groups = glist;
    return T;
  }

  /* complex Gaussian elimination with row scaling and partial pivoting; null if the circuit has no single answer */
  function gauss(n, Ar, Ai, br, bi) {
    var r, c, k;
    for (r = 0; r < n; r++) {
      var m = 0;
      for (c = 0; c < n; c++) m = Math.max(m, Math.abs(Ar[r * n + c]), Math.abs(Ai[r * n + c]));
      if (!m) return null;
      for (c = 0; c < n; c++) { Ar[r * n + c] /= m; Ai[r * n + c] /= m; }
      br[r] /= m; bi[r] /= m;
    }
    for (k = 0; k < n; k++) {
      var piv = k, best = Math.hypot(Ar[k * n + k], Ai[k * n + k]);
      for (r = k + 1; r < n; r++) { var v = Math.hypot(Ar[r * n + k], Ai[r * n + k]); if (v > best) { best = v; piv = r; } }
      if (best < 1e-13) return null;
      if (piv !== k) {
        for (c = 0; c < n; c++) {
          var t = Ar[k * n + c]; Ar[k * n + c] = Ar[piv * n + c]; Ar[piv * n + c] = t;
          t = Ai[k * n + c]; Ai[k * n + c] = Ai[piv * n + c]; Ai[piv * n + c] = t;
        }
        t = br[k]; br[k] = br[piv]; br[piv] = t;
        t = bi[k]; bi[k] = bi[piv]; bi[piv] = t;
      }
      var pr = Ar[k * n + k], pi = Ai[k * n + k], d = pr * pr + pi * pi;
      for (r = k + 1; r < n; r++) {
        var ar = Ar[r * n + k], ai = Ai[r * n + k];
        if (!ar && !ai) continue;
        var fr = (ar * pr + ai * pi) / d, fi = (ai * pr - ar * pi) / d;
        for (c = k; c < n; c++) {
          var xr = Ar[k * n + c], xi = Ai[k * n + c];
          Ar[r * n + c] -= fr * xr - fi * xi;
          Ai[r * n + c] -= fr * xi + fi * xr;
        }
        br[r] -= fr * br[k] - fi * bi[k];
        bi[r] -= fr * bi[k] + fi * br[k];
      }
    }
    var Xr = new Float64Array(n), Xi = new Float64Array(n);
    for (k = n - 1; k >= 0; k--) {
      var sr = br[k], s2 = bi[k];
      for (c = k + 1; c < n; c++) {
        sr -= Ar[k * n + c] * Xr[c] - Ai[k * n + c] * Xi[c];
        s2 -= Ar[k * n + c] * Xi[c] + Ai[k * n + c] * Xr[c];
      }
      var qr = Ar[k * n + k], qi = Ai[k * n + k], dd = qr * qr + qi * qi;
      Xr[k] = (sr * qr + s2 * qi) / dd;
      Xi[k] = (s2 * qr - sr * qi) / dd;
    }
    return { re: Xr, im: Xi };
  }
  /* o.w: angular frequency (0 for DC); o.zero: supplies set to 0 V; o.skip: leave one part out; o.inj: push 1 A into node a and out of node b */
  function solveNet(T, o) {
    var w = o.w || 0, dc = !(w > 0), N = T.N, idx = T.idx, vs = [], ys = [];
    function I(r) { return r in idx ? idx[r] : -1; }
    S.parts.forEach(function (p) {
      if (p.id === o.skip) return;
      var n = T.nd[p.id];
      if (!T.live(n[0]) || n[0] === n[1]) return;
      var y = null;
      if (p.t === "R") y = C(1 / si(p), 0);
      else if (p.t === "B") y = C(1 / lampR(p), 0);
      else if (p.t === "C") y = dc ? C(KC * si(p), 0) : C(0, w * si(p));
      else if (p.t === "L" && !dc) y = C(0, -1 / (w * si(p)));
      if (y) ys.push([I(n[0]), I(n[1]), y]);
    });
    T.groups.forEach(function (g) {
      if (!g.on) return;
      if (g.m.some(function (p) { return p.id !== o.skip; })) vs.push({ a: I(g.a), b: I(g.b), e: C(0, 0), g: g });
    });
    T.srcs.forEach(function (s) {
      var n = T.nd[s.id];
      vs.push({ a: I(n[0]), b: I(n[1]), e: o.zero ? C(0, 0) : srcPh(s), s: s });
    });
    var n = N + vs.length;
    var Ar = new Float64Array(n * n), Ai = new Float64Array(n * n), br = new Float64Array(n), bi = new Float64Array(n);
    function st(i, j, re, im) { if (i >= 0 && j >= 0) { Ar[i * n + j] += re; Ai[i * n + j] += im; } }
    ys.forEach(function (e) {
      var a = e[0], b = e[1], y = e[2];
      st(a, a, y.re, y.im); st(b, b, y.re, y.im); st(a, b, -y.re, -y.im); st(b, a, -y.re, -y.im);
    });
    vs.forEach(function (e, k) {
      var r = N + k;
      st(e.a, r, 1, 0); st(e.b, r, -1, 0); st(r, e.a, 1, 0); st(r, e.b, -1, 0);
      br[r] = e.e.re; bi[r] = e.e.im;
    });
    if (o.inj) { var ia = I(o.inj[0]), ib = I(o.inj[1]); if (ia >= 0) br[ia] += 1; if (ib >= 0) br[ib] -= 1; }
    if (!n) return { V: [], J: [], vs: vs };
    var x = gauss(n, Ar, Ai, br, bi);
    if (!x) return null;
    var V = [], J = [];
    for (var i = 0; i < N; i++) V.push(C(x.re[i], x.im[i]));
    for (i = 0; i < vs.length; i++) J.push(C(x.re[N + i], x.im[N + i]));
    return { V: V, J: J, vs: vs };
  }
  function nodeV(sol, T, r) { return r in T.idx ? sol.V[T.idx[r]] : C(0, 0); }
  function srcI(sol, T, s) { var k = sol.vs.length - T.srcs.length + T.srcs.indexOf(s); return cs(sol.J[k], -1); }

  /* ---------- the whole analysis ---------- */
  function analyse() {
    var dc = S.mode === "dc", R = { dc: dc, parts: {}, warn: [], srcs: [], nodes: [], bad: {}, badVal: {} };
    if (!S.parts.length) { R.empty = true; return R; }
    var f = numOf(S.f);
    if (!dc && !(f > 0)) { R.err = "Enter a frequency above zero."; R.badF = true; return R; }
    var w = dc ? 0 : 2 * Math.PI * f;
    R.f = f; R.w = w;
    var T = topo(dc);
    if (T.err) { R.err = T.err; (T.bad || []).forEach(function (p) { R.bad[p.id] = 1; if (T.vals) R.badVal[p.id] = 1; }); return R; }
    R.T = T;
    var sol = solveNet(T, { w: w });
    if (!sol) {
      R.err = dc ? "This circuit can’t be solved as drawn. Check for a loop made only of supplies, switches and meters."
        : "This circuit can’t be solved at " + eng(f, "Hz") + ": an inductor and a capacitor cancel out exactly with nothing to limit the current. Add a resistor or change the frequency.";
      return R;
    }
    R.sol = sol;
    var cn = T.cn;
    function nv(r) { return nodeV(sol, T, r); }

    /* currents in 0 Ω parts: parts side by side share it (inductors in inverse ratio to L; a switch or meter takes it all from an inductor) */
    var zI = {};
    sol.vs.forEach(function (e, k) {
      if (!e.g) return;
      var g = e.g, m = g.m, wire = m.some(function (p) { return p.t !== "L"; });
      var wts = m.map(function (p) { return wire ? (p.t === "L" ? 0 : 1) : 1 / si(p); }), tot = wts.reduce(sum, 0);
      m.forEach(function (p, i) { zI[p.id] = cs(sol.J[k], (T.nd[p.id][0] === g.a ? 1 : -1) * wts[i] / tot); });
    });
    T.groups.forEach(function (g) { if (!g.on) g.m.forEach(function (p) { zI[p.id] = C(0, 0); R.parts[p.id] = { loop: true }; }); });

    var loose = [], off = [], shorted = [], na = [], over = [];
    S.parts.forEach(function (p) {
      var n = T.nd[p.id], e = ends(p), r = R.parts[p.id] || {};
      R.parts[p.id] = r;
      r.loose = cn.cnt[key(e[0])] === 1 || cn.cnt[key(e[1])] === 1;
      var both = T.live(n[0]) && T.live(n[1]) && T.comp(n[0]) === T.comp(n[1]);
      if (p.t === "R" || p.t === "B") r.Z = C(p.t === "R" ? si(p) : lampR(p), 0);
      if (p.t === "L") { r.X = w * si(p); r.Z = C(0, r.X); }
      if (p.t === "C") { r.X = dc ? Infinity : 1 / (w * si(p)); r.Z = C(0, -r.X); }
      if (!both) {
        r.V = C(0, 0); r.I = C(0, 0);
        if (p.t === "M" || (p.t === "S" && !p.on)) r.na = true; else r.off = true;
        if (p.t === "M") na.push(p); else if (p.t !== "S" && !r.loose) off.push(p);
        if (p.t === "V") r.V = srcPh(p);
        return;
      }
      r.V = csub(nv(n[0]), nv(n[1]));
      if (n[0] === n[1] && p.t !== "M") { r.short = true; if (!zeroOhm(p, dc) && p.t !== "S") shorted.push(p); }
      switch (p.t) {
        case "R": case "B": r.I = cdiv(r.V, r.Z); break;
        case "C": r.I = dc ? C(0, 0) : cmul(r.V, C(0, w * si(p))); break;
        case "L":
          if (dc) { r.I = zI[p.id] || C(0, 0); r.V = C(0, 0); } else r.I = cmul(r.V, C(0, -1 / (w * si(p))));
          break;
        case "S": r.I = p.on ? zI[p.id] || C(0, 0) : C(0, 0); if (p.on) r.V = C(0, 0); break;
        case "A": r.I = zI[p.id] || C(0, 0); r.V = C(0, 0); break;
        case "M": r.I = C(0, 0); break;
        case "V": r.I = srcI(sol, T, p); r.V = srcPh(p); break;
      }
    });
    /* tidy tiny leftovers from rounding */
    var vmax = 0, imax = 0;
    S.parts.forEach(function (p) { var r = R.parts[p.id]; vmax = Math.max(vmax, cabs(r.V)); imax = Math.max(imax, cabs(r.I)); });
    S.parts.forEach(function (p) {
      var r = R.parts[p.id];
      if (cabs(r.V) < vmax * 1e-10) r.V = C(0, 0);
      /* in DC the only current through a capacitor's path is from its stand-in leakage KC × C, so anything that small is really zero */
      if (cabs(r.I) < imax * 1e-10 || cabs(r.I) < 1e-15 || (dc && cabs(r.I) < vmax * 1e-11)) r.I = C(0, 0);
      r.S = cmul(r.V, conj(r.I));
      if (p.t === "B" && !r.off) { r.glow = r.S.re / numOf(p.w); if (r.glow > 1.1) over.push(p); }
    });
    var hasC = S.parts.some(function (p) { return p.t === "C" && !R.parts[p.id].off; });
    var hasL = S.parts.some(function (p) { return p.t === "L" && !R.parts[p.id].off; });
    var ls = S.parts.filter(function (p) { return R.parts[p.id].loose && p.t !== "V"; });
    if (ls.length) R.warn.push(names(ls) + (ls.length > 1 ? " have" : " has") + " an end that isn’t connected, so no current flows through " + (ls.length > 1 ? "them." : "it."));
    if (off.length) R.warn.push(names(off) + (off.length > 1 ? " aren’t" : " isn’t") + " connected to a supply.");
    if (shorted.length) R.warn.push(names(shorted) + (shorted.length > 1 ? " are" : " is") + " shorted out by a wire, so " + (shorted.length > 1 ? "they have" : "it has") + " no voltage across " + (shorted.length > 1 ? "them." : "it."));
    if (na.length) R.warn.push(names(na) + (na.length > 1 ? " aren’t" : " isn’t") + " connected across two points of a powered circuit.");
    over.forEach(function (p) { R.warn.push(nm(p) + " is running at " + pct(R.parts[p.id].glow) + " of its rated power. A real lamp would blow."); });
    if (dc && hasC) R.warn.push("In DC a capacitor charges up and then blocks the current. The values shown are once it’s fully charged.");
    if (dc && hasL) R.warn.push("In DC an inductor acts like a plain wire once the current has settled.");

    /* supplies and totals */
    T.srcs.forEach(function (s) {
      var r = R.parts[s.id];
      if (r.off) return;
      R.srcs.push({ p: s, E: r.V, I: r.I, S: cmul(r.V, conj(r.I)) });
    });
    R.Ptot = R.srcs.reduce(function (a, s) { return a + s.S.re; }, 0);
    if (R.srcs.length === 1) {
      var s0 = R.srcs[0], z = cabs(s0.I) ? cdiv(s0.E, s0.I) : C(Infinity, 0);
      var th = cabs(s0.I) ? wrapAng(carg(s0.E) - carg(s0.I)) : 0;
      R.tot = { p: s0.p, VT: s0.E, IT: s0.I, ZT: z, th: th, pf: Math.cos(th * Math.PI / 180), P: s0.S.re, Q: s0.S.im, S: cabs(s0.S) };
    }
    R.ref = R.srcs.length ? carg(R.srcs[0].E) : 0;

    /* node voltages and where to put their letters */
    var info = {};
    Object.keys(cn.pts).forEach(function (k) {
      var r = cn.find(k);
      if (!T.live(r)) return;
      var q = cn.pts[k], c = cn.cnt[k] || 0, sc = (c >= 3 ? 0 : 1e6) + q[1] * 1000 + q[0];
      if (!info[r] || sc < info[r].sc) info[r] = { sc: sc, q: q };
    });
    var roots = Object.keys(info).sort(function (a, b) { return info[a].sc % 1e6 - info[b].sc % 1e6; });
    var L = 0, AB = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    roots.forEach(function (r) {
      var g = T.isG(r), lab = g ? "0" : L < 26 ? AB[L] : "N" + (L + 1);
      if (!g) L++;
      R.nodes.push({ r: r, lab: lab, V: g ? C(0, 0) : nv(r), q: info[r].q, g: g });
    });
    R.multi = Object.keys(T.gnd).length > 1;

    /* time constants in DC: τ = Rth × C or L ÷ Rth, with Rth the resistance the part sees with the supplies replaced by wires */
    if (dc) {
      var store = S.parts.filter(function (p) { return (p.t === "C" || p.t === "L") && !R.parts[p.id].off && !R.parts[p.id].short; });
      if (store.length <= 12) store.forEach(function (p) {
        var n = T.nd[p.id], s2 = solveNet(T, { w: 0, zero: true, skip: p.id, inj: n }), r = R.parts[p.id];
        var Rth = s2 ? csub(nodeV(s2, T, n[0]), nodeV(s2, T, n[1])).re : Infinity;
        if (!(Rth < 1e11)) Rth = Infinity;
        if (Rth < 1e-9) Rth = 0;
        r.Rth = Rth;
        r.tau = p.t === "C" ? (isFinite(Rth) ? Rth * si(p) : null) : (Rth > 0 && isFinite(Rth) ? si(p) / Rth : Rth === 0 ? Infinity : null);
      });
      R.store = store;
    }
    if (!dc && R.tot && (hasL || hasC)) R.sw = sweep(T, R);
    return R;
  }

  /* AC: total current against frequency, and where the circuit is resonant (the current is in phase with the supply) */
  function sweep(T, R) {
    var s = R.tot.p, E = srcPh(s);
    if (!cabs(E)) return null;
    function at(f) {
      var sol = solveNet(T, { w: 2 * Math.PI * f });
      if (!sol) return null;
      var I = srcI(sol, T, s);
      return { f: f, I: I, Y: cdiv(I, E) };
    }
    function sg(p) { return Math.abs(p.Y.im) < 1e-12 * cabs(p.Y) ? 0 : Math.sign(p.Y.im); }
    var pts = [], i, NP = 200;
    for (i = 0; i <= NP; i++) pts.push(at(Math.pow(10, -1 + 8 * i / NP)));
    var res = [];
    for (i = 1; i < pts.length && res.length < 4; i++) {
      var p0 = pts[i - 1], p1 = pts[i];
      if (!p0 || !p1) continue;
      var a = sg(p0), b = sg(p1);
      if (!a || !b || a === b) continue;
      var lo = Math.log10(p0.f), hi = Math.log10(p1.f);
      for (var k = 0; k < 50; k++) {
        var mid = (lo + hi) / 2, pm = at(Math.pow(10, mid));
        if (!pm) { lo = hi = mid; break; }
        if (sg(pm) === a) lo = mid; else hi = mid;
      }
      var f0 = Math.pow(10, (lo + hi) / 2), c0 = at(f0), c1 = at(f0 * 0.97);
      res.push({ f: f0, I: c0 ? cabs(c0.I) : Infinity, kind: !c0 || !c1 || cabs(c0.I) >= cabs(c1.I) ? "max" : "min" });
    }
    var fs = res.map(function (r) { return r.f; }).concat([R.f]);
    var flo = Math.min.apply(null, fs) / (res.length ? 20 : 100), fhi = Math.max.apply(null, fs) * (res.length ? 20 : 100);
    flo = Math.max(0.1, flo); fhi = Math.min(1e7, fhi);
    var curve = [];
    for (i = 0; i <= 160; i++) {
      var ff = Math.pow(10, Math.log10(flo) + (Math.log10(fhi) - Math.log10(flo)) * i / 160), pp = at(ff);
      curve.push({ f: ff, I: pp ? cabs(pp.I) : NaN });
    }
    return { res: res, curve: curve, lo: flo, hi: fhi };
  }

  /* ---------- how values are shown ---------- */
  function fm() { return S.form === "all" ? "rms" : S.form; }
  function q(m, u, form) {
    if (S.mode === "dc") return eng(m, u);
    var k = FORMS[form || fm()];
    return eng(m * k[0], u) + " " + k[1];
  }
  function qq(m, u) { return S.mode === "ac" && S.form === "all" ? FORM_KEYS.map(function (k) { return q(m, u, k); }).join("<br>") : q(m, u); }
  function ph(z) { return cabs(z) ? deg(wrapAng(carg(z) - RES.ref)) : "–"; }

  /* ---------- page skeleton ---------- */
  var ICON = {
    move: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 3l13 8-6 1.5L9.5 19 5 3z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    wire: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="5" cy="18" r="2" stroke="currentColor" stroke-width="1.7"/><circle cx="19" cy="6" r="2" stroke="currentColor" stroke-width="1.7"/><path d="M7 18h6V6h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    undo: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7.5 5L4 8.5 7.5 12M4.5 8.5H12a4 4 0 0 1 0 8H9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    redo: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M12.5 5L16 8.5 12.5 12M15.5 8.5H8a4 4 0 0 0 0 8h3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    rot: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M15.5 9.5A5.5 5.5 0 1 1 13.8 5.6M14 2.5v3.6h-3.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    dup: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="7" y="7" width="9" height="9" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M13 4.5V4a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h.5" stroke="currentColor" stroke-width="1.6"/></svg>',
    del: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l.8 10h6.4L14 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    horiz: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M2.5 10h15M5.5 7l-3 3 3 3M14.5 7l3 3-3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    vert: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 2.5v15M7 5.5l3-3 3 3M7 14.5l3 3 3-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    flip: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 7h12M12.5 4l3 3-3 3M16.5 13h-12M7.5 10l-3 3 3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fit: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><rect x="7" y="7.5" width="6" height="5" rx="1" stroke="currentColor" stroke-width="1.5"/></svg>',
    full: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M12 3h5v5M8 17H3v-5M17 3l-5.5 5.5M3 17l5.5-5.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    unfull: '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M16.5 8.5h-5v-5M3.5 11.5h5v5M11.5 8.5L17 3M8.5 11.5L3 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  function palIcon(t) {
    var s = '<svg viewBox="-2 -20 84 40" aria-hidden="true"><g class="sym">' + symbol({ t: t, on: true }) + "</g>";
    if (t === "A" || t === "M") s += '<text x="40" y="5" class="meter">' + (t === "A" ? "A" : "V") + "</text>";
    return s + "</svg>";
  }
  host.innerHTML =
    '<div class="lab-card lab-tools">' +
      '<div class="lab-row">' +
        '<div class="lab-fld"><span>Circuit</span><div class="lab-seg" role="group" aria-label="DC or AC"><button type="button" data-mode="dc">DC</button><button type="button" data-mode="ac">AC</button></div></div>' +
        '<label class="lab-fld lab-ac"><span>Frequency (Hz)</span><input type="text" inputmode="decimal" id="lab-f" autocomplete="off"></label>' +
        '<div class="lab-fld lab-ac"><span>Show values as</span><div class="lab-seg lab-forms" role="group" aria-label="Show values as">' +
          '<button type="button" data-form="rms">RMS</button><button type="button" data-form="peak">Peak</button><button type="button" data-form="pp">Peak-to-peak</button><button type="button" data-form="avg">Average</button><button type="button" data-form="all">All</button></div></div>' +
        '<div class="lab-fld lab-hist"><span>Edit</span><div class="lab-btns"><button type="button" class="lab-b" data-do="undo">' + ICON.undo + 'Undo</button><button type="button" class="lab-b" data-do="redo">' + ICON.redo + 'Redo</button><button type="button" class="lab-b" data-do="clear">Clear board</button></div></div>' +
      "</div>" +
      '<div class="lab-row lab-ex"><span>Examples</span><div class="lab-chips" id="lab-ex"></div></div>' +
      '<div class="lab-row lab-opts">' +
        '<label class="lab-chk"><input type="checkbox" id="lab-vals"> Show readings on the board</label>' +
        '<label class="lab-chk"><input type="checkbox" id="lab-nodes"> Show node letters</label>' +
      "</div>" +
    "</div>" +
    '<div class="lab-main">' +
      '<div class="lab-pal" role="toolbar" aria-label="Tools and parts">' +
        '<div class="lab-tools2"><button type="button" class="pal-tool" data-tool="move" title="Move parts (M)">' + ICON.move + 'Move</button><button type="button" class="pal-tool" data-tool="wire" title="Draw wires (W)">' + ICON.wire + "Wire</button></div>" +
        '<p class="lab-pal-h">Drag onto the board</p>' +
        ORDER.map(function (t) { return '<button type="button" class="pal-part pal-' + t + '" data-add="' + t + '">' + palIcon(t) + "<span>" + (t === "V" ? "Supply" : TYPES[t].name) + "</span></button>"; }).join("") +
      "</div>" +
      '<div class="lab-board-col"><div class="lab-board" id="lab-board"><svg class="lab-svg" id="lab-svg" viewBox="0 0 ' + BW + " " + BH + '" preserveAspectRatio="xMinYMin meet" role="group" aria-label="Circuit board">' +
        '<defs><pattern id="lab-dots" width="' + G + '" height="' + G + '" patternUnits="userSpaceOnUse" x="-' + G / 2 + '" y="-' + G / 2 + '"><circle cx="' + G / 2 + '" cy="' + G / 2 + '" r="1.15" class="lb-dot"/></pattern>' +
        '<pattern id="lab-dots2" width="' + 5 * G + '" height="' + 5 * G + '" patternUnits="userSpaceOnUse" x="-' + G * 2.5 + '" y="-' + G * 2.5 + '"><circle cx="' + G * 2.5 + '" cy="' + G * 2.5 + '" r="4" class="lb-dot"/></pattern>' +
        '<radialGradient id="lab-glow"><stop offset="0" stop-color="#ffd54a" stop-opacity=".95"/><stop offset=".55" stop-color="#ffcf40" stop-opacity=".45"/><stop offset="1" stop-color="#ffcf40" stop-opacity="0"/></radialGradient></defs>' +
        '<rect class="lb-paper" width="' + BW + '" height="' + BH + '"/><rect class="lb-bg" width="' + BW + '" height="' + BH + '"/><g class="lb-wires"></g><g class="lb-parts"></g><g class="lb-marks"></g><g class="lb-over"></g></svg>' +
        '<div class="lab-ptools" id="lab-ptools" role="toolbar" aria-label="Selected part" hidden>' +
          '<button type="button" class="pt-part" data-pt="h" aria-label="Turn it left to right" title="Left to right (H)">' + ICON.horiz + "</button>" +
          '<button type="button" class="pt-part" data-pt="v" aria-label="Turn it up and down" title="Up and down (V)">' + ICON.vert + "</button>" +
          '<button type="button" class="pt-part" data-pt="flip" aria-label="Flip it round" title="Flip it round">' + ICON.flip + "</button>" +
          '<span class="pt-sep pt-part" aria-hidden="true"></span>' +
          '<button type="button" class="pt-del" data-pt="del" aria-label="Delete" title="Delete">' + ICON.del + "</button>" +
        "</div>" +
        '<div class="lab-hud" id="lab-hud" aria-hidden="true"></div><div class="lab-hint" id="lab-hint" aria-hidden="true"></div>' +
        '<div class="lab-cam" role="group" aria-label="Zoom and view">' +
          '<button type="button" class="lab-cb lab-pm" data-zoom="-1" aria-label="Zoom out" title="Zoom out (−)">−</button>' +
          '<input type="range" class="lab-zr" id="lab-zr" min="0" max="1000" step="1" aria-label="Zoom">' +
          '<button type="button" class="lab-cb lab-pm" data-zoom="1" aria-label="Zoom in" title="Zoom in (+)">+</button>' +
          '<button type="button" class="lab-cb lab-zv" id="lab-zv" data-zoom="100" title="Back to 100%" aria-label="Zoom level. Press to go back to 100%">100%</button>' +
          '<button type="button" class="lab-cb lab-cbw" data-zoom="fit" title="Fit the whole circuit on the board (0)">' + ICON.fit + "<span>Fit</span></button>" +
          '<button type="button" class="lab-cb lab-cbw" data-do="full" aria-pressed="false" title="Full screen (F)">' + ICON.full + "<span>Full screen</span></button>" +
        "</div></div>" +
        '<button type="button" class="lab-grip" id="lab-grip" aria-label="Board height. Drag, or use the up and down arrow keys, to make the board taller or shorter" title="Drag to make the board taller or shorter. Double-click to reset."><span></span></button>' +
        '<p class="lab-tip" id="lab-tip"></p></div>' +
      '<aside class="lab-card lab-insp" id="lab-insp" aria-label="Selected part"></aside>' +
    "</div>" +
    '<section class="lab-card lab-res" id="lab-results" aria-labelledby="lab-res-h">' +
      '<h2 id="lab-res-h">Results</h2>' +
      '<p class="lab-msg" id="lab-msg" role="status"></p><ul class="lab-warn" id="lab-warn"></ul>' +
      '<div class="xouts lab-cards" id="lab-cards"></div>' +
      '<div class="lab-more" id="lab-more">' +
        '<h3>Every part</h3><div class="lab-tw"><table class="tbl num lab-tbl" id="lab-tbl"></table></div>' +
        '<details class="lab-det" id="lab-nd"><summary>Node voltages</summary><div class="lab-tw"><table class="tbl num lab-tbl" id="lab-ntbl"></table></div><p class="lab-note" id="lab-nnote"></p></details>' +
        '<details class="lab-det" id="lab-swd"><summary>Frequency response</summary><div id="lab-sw"></div></details>' +
        '<details class="work lab-work"><summary>Show working</summary><ol class="steps" id="lab-steps"></ol></details>' +
      "</div>" +
    "</section>";

  function $(id) { return document.getElementById(id); }
  var svg = $("lab-svg"), board = $("lab-board"), elW = svg.querySelector(".lb-wires"), elP = svg.querySelector(".lb-parts"), elM = svg.querySelector(".lb-marks"), elO = svg.querySelector(".lb-over");
  var el = { f: $("lab-f"), insp: $("lab-insp"), msg: $("lab-msg"), warn: $("lab-warn"), cards: $("lab-cards"), more: $("lab-more"), tbl: $("lab-tbl"), ntbl: $("lab-ntbl"), nnote: $("lab-nnote"), nd: $("lab-nd"), swd: $("lab-swd"), sw: $("lab-sw"), steps: $("lab-steps"), tip: $("lab-tip"), ex: $("lab-ex"), zv: $("lab-zv"), zr: $("lab-zr"), hud: $("lab-hud"), pt: $("lab-ptools"), hint: $("lab-hint"), grip: $("lab-grip"), status: $("lab-status") };

  /* ---------- drawing the board ---------- */
  function symbol(p) {
    switch (p.t) {
      case "R": return '<path d="M0 0H22M58 0H80"/><rect class="body" x="22" y="-9" width="36" height="18" rx="2"/>';
      case "C": return '<path d="M0 0H36M44 0H80"/><path class="plate" d="M36-15V15M44-15V15"/>';
      case "L": return '<path d="M0 0H16M64 0H80"/><path d="M16 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0"/>';
      case "V": return S.mode === "dc"
        ? '<path d="M0 0H36M44 0H80"/><path class="plate" d="M36-16V16"/><path class="plate thick" d="M44-8V8"/><path class="thin" d="M23 15h9M27.5 10.5v9"/>'
        : '<path d="M0 0H24M56 0H80"/><circle class="body" cx="40" r="16"/><path class="thin" d="M30 0c3.3-9 6.7-9 10 0s6.7 9 10 0"/>';
      case "S": return '<path d="M0 0H24M56 0H80"/><path d="' + (p.on ? "M24 0L56-4" : "M24 0L51-19") + '"/><circle class="dot" cx="24" r="3"/><circle class="dot" cx="56" r="3"/>';
      case "B": return '<path d="M0 0H26M54 0H80"/><circle class="body" cx="40" r="14"/><path d="M30.1-9.9L49.9 9.9M49.9-9.9L30.1 9.9"/>';
      default: return '<path d="M0 0H26M54 0H80"/><circle class="body" cx="40" r="14"/>';
    }
  }
  function boardRead(p, r) {
    if (!r || !r.V || RES.err) return [];
    if (r.off || r.na) return ["–"];
    var dc = S.mode === "dc";
    var V = dc ? eng(Math.abs(r.V.re), "V") : q(cabs(r.V), "V"), I = dc ? eng(Math.abs(r.I.re), "A") : q(cabs(r.I), "A");
    switch (p.t) {
      case "A": return [dc ? eng(r.I.re, "A") : I];
      case "M": return [dc ? eng(r.V.re, "V") : V];
      case "V": return [I];
      case "S": return [p.on ? I : V];
      default: return [V, I];
    }
  }
  function ariaOf(p) {
    var r = RES.parts[p.id], s = nm(p) + ", " + typeName(p.t) + (valText(p) ? ", " + valText(p) : "");
    var rd = boardRead(p, r);
    return s + (rd.length && rd[0] !== "–" ? ", reads " + rd.join(" and ") : "");
  }
  function partSVG(p, ghost) {
    var e = ends(p), ax = e[0][0] * G, ay = e[0][1] * G, cx = (e[0][0] + e[1][0]) * G / 2, cy = (e[0][1] + e[1][1]) * G / 2, vert = p.d % 2 === 1;
    var r = ghost || dragging ? null : RES.parts[p.id];
    var cls = "lp lp-" + p.t + (p.id === sel ? " is-sel" : "") + (ghost ? " ghost" : "") + (RES.bad && RES.bad[p.id] ? " is-bad" : "") + (r && (r.off || r.loose) ? " is-off" : "");
    var h = '<g class="' + cls + '"' + (ghost ? "" : ' data-id="' + p.id + '" tabindex="0" role="button" aria-label="' + esc(ariaOf(p)) + '"') + ">";
    if (p.t === "B" && r && r.glow > 0.003) h += '<circle class="glow" cx="' + cx + '" cy="' + cy + '" r="' + (22 + 14 * Math.min(1.3, r.glow)) + '" style="opacity:' + Math.min(1, 0.25 + r.glow).toFixed(2) + '"/>';
    h += '<g class="sym" transform="translate(' + ax + " " + ay + ") rotate(" + p.d * 90 + ')">' + symbol(p);
    if (r && S.vals && S.mode === "dc" && !RES.err && p.t !== "M") {
      var Ia = p.t === "V" ? -r.I.re : r.I.re;
      if (Math.abs(Ia) > 0) h += '<path class="arr" d="' + (Ia > 0 ? "M7-4.5L14 0L7 4.5Z" : "M14-4.5L7 0L14 4.5Z") + '"/>';
    }
    h += '<rect class="hit" x="5" y="-19" width="70" height="38"/>';
    if (p.id === sel) h += '<rect class="selbox" x="-7" y="-25" width="94" height="50" rx="12"/>';
    h += "</g>";
    if (p.t === "A" || p.t === "M") h += '<text class="meter" x="' + cx + '" y="' + (cy + 5.5) + '">' + (p.t === "A" ? "A" : "V") + "</text>";
    if (!ghost) {
      var lines = [[nm(p), "nm"]], vt = valText(p);
      if (p.t === "V" && S.mode === "ac") vt += " · " + (S.f || "?") + " Hz";
      if (vt) lines.push([vt, "val"]);
      var rd = (S.vals || p.t === "A" || p.t === "M") && !dragging ? boardRead(p, r) : [];
      rd.forEach(function (t) { lines.push([t, p.t === "A" || p.t === "M" ? "rd meterrd" : "rd"]); });
      if (!vert) {
        var top = lines.slice(0, 2), bot = lines.slice(2);
        top.forEach(function (l, i) { h += '<text class="' + l[1] + '" x="' + cx + '" y="' + (cy - 35 + (top.length === 1 ? 14 : 0) + i * 14) + '" text-anchor="middle">' + esc(l[0]) + "</text>"; });
        bot.forEach(function (l, i) { h += '<text class="' + l[1] + '" x="' + cx + '" y="' + (cy + 36 + i * 14) + '" text-anchor="middle">' + esc(l[0]) + "</text>"; });
      } else {
        /* labels sit beside an upright part, on whichever side has fewer wires in the way (the right if it's a tie) */
        var y0 = cy + 4.5 - (lines.length - 1) * 7, wid = Math.max.apply(null, lines.map(function (l) { return l[0].length * 7.4; }));
        var gy0 = Math.floor((y0 - 12) / G), gy1 = Math.ceil((y0 + (lines.length - 1) * 14 + 4) / G);
        var inR = crowd(Math.ceil((cx + 18) / G), Math.floor((cx + 23 + wid) / G), gy0, gy1, p), inL = crowd(Math.ceil((cx - 23 - wid) / G), Math.floor((cx - 18) / G), gy0, gy1, p);
        var left = cx + 23 + wid > BW - 4 || inL < inR, lx = left ? cx - 23 : cx + 23;
        lines.forEach(function (l, i) { h += '<text class="' + l[1] + '" x="' + lx + '" y="' + (y0 + i * 14) + '"' + (left ? ' text-anchor="end"' : "") + ">" + esc(l[0]) + "</text>"; });
      }
    }
    return h + "</g>";
  }
  /* how many wire and part points fall in a box of grid squares (used to place labels) */
  var busy = {};
  function crowd(x0, x1, y0, y1, self) {
    var n = 0, se = ends(self), skip = {};
    skip[key(se[0])] = skip[key(se[1])] = 1;
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) { var k = x + "," + y; if (busy[k] && !skip[k]) n++; }
    return n;
  }
  function markBusy() {
    busy = {};
    S.wires.forEach(function (w) { along(w).forEach(function (q) { busy[key(q)] = 1; }); });
    S.parts.forEach(function (o) { var d = DIRS[o.d]; for (var i = 0; i <= LEN; i++) busy[(o.x + d[0] * i) + "," + (o.y + d[1] * i)] = 1; });
  }
  var ghost = null, drawing = null;
  function renderBoard() {
    markBusy();
    var focusId = document.activeElement && document.activeElement.closest && document.activeElement.closest(".lp") ? document.activeElement.getAttribute("data-id") : null;
    elW.innerHTML = S.wires.map(function (w) {
      var c = 'x1="' + w.a[0] * G + '" y1="' + w.a[1] * G + '" x2="' + w.b[0] * G + '" y2="' + w.b[1] * G + '"';
      return '<line class="lw' + (w.id === sel ? " is-sel" : "") + '" ' + c + '/><line class="lw-hit" data-w="' + w.id + '" ' + c + "/>";
    }).join("");
    elP.innerHTML = S.parts.map(function (p) { return partSVG(p); }).join("");
    var cn = connect(), h = "";
    Object.keys(cn.cnt).forEach(function (k) { if (cn.cnt[k] >= 3) { var q2 = cn.pts[k]; h += '<circle class="jn" cx="' + q2[0] * G + '" cy="' + q2[1] * G + '" r="4.2"/>'; } });
    S.parts.forEach(function (p) {
      ends(p).forEach(function (q2, i) {
        var x = q2[0] * G, y = q2[1] * G;
        if (cn.cnt[key(q2)] === 1) h += '<circle class="open" cx="' + x + '" cy="' + y + '" r="4"/>';
        h += '<circle class="th" data-id="' + p.id + '" data-end="' + i + '" cx="' + x + '" cy="' + y + '" r="9"><title>Drag from here to draw a wire</title></circle>';
      });
    });
    if (S.nodes && !RES.err && !dragging && RES.nodes) RES.nodes.forEach(function (n) {
      var x = n.q[0] * G - 13, y = n.q[1] * G - 13, wd = n.lab.length > 1 ? 22 : 16;
      h += '<g class="lb-node' + (n.g ? " g" : "") + '"><rect x="' + (x - wd / 2) + '" y="' + (y - 8) + '" width="' + wd + '" height="16" rx="8"/><text x="' + x + '" y="' + (y + 4) + '" text-anchor="middle">' + n.lab + "</text></g>";
    });
    elM.innerHTML = h;
    renderOver();
    if (focusId) { var f = elP.querySelector('[data-id="' + focusId + '"]'); if (f) f.focus({ preventScroll: true }); }
  }
  function renderOver() {
    var h = "";
    if (ghost) h += partSVG(ghost, true);
    if (drawing && drawing.e && !same(drawing.s, drawing.e)) {
      var pts = lpath(drawing.s, drawing.e, drawing.h);
      h += '<polyline class="prev" points="' + pts.map(function (q2) { return q2[0] * G + "," + q2[1] * G; }).join(" ") + '"/>';
      h += '<circle class="prev-end" cx="' + drawing.e[0] * G + '" cy="' + drawing.e[1] * G + '" r="5"/>';
    }
    if (drawing) h += '<circle class="prev-end" cx="' + drawing.s[0] * G + '" cy="' + drawing.s[1] * G + '" r="5"/>';
    elO.innerHTML = h;
    placeTools();
  }
  /* the toolbar sits just above the selected part (or below it when there's no room), and hides while you drag */
  function placeTools() {
    var tb = el.pt, p = partOf(sel), w = !p && sel ? find(sel) : null;
    var node = p ? elP.querySelector('.lp[data-id="' + p.id + '"]') : w ? elW.querySelector(".lw.is-sel") : null;
    if (!node || dragging || (act && act.kind !== "pan") || !VW) { tb.hidden = true; return; }
    tb.classList.toggle("is-wire", !p);
    if (p) {
      tb.querySelector('[data-pt="h"]').setAttribute("aria-pressed", String(p.d % 2 === 0));
      tb.querySelector('[data-pt="v"]').setAttribute("aria-pressed", String(p.d % 2 === 1));
      tb.querySelector('[data-pt="flip"]').title = flipName(p);
      tb.querySelector('[data-pt="flip"]').setAttribute("aria-label", flipName(p));
    }
    tb.hidden = false;
    var bb = node.getBBox(), z = cam.z, tw = tb.offsetWidth, th = tb.offsetHeight;
    var x0 = (bb.x - cam.x) * z, x1 = (bb.x + bb.width - cam.x) * z, y0 = (bb.y - cam.y) * z, y1 = (bb.y + bb.height - cam.y) * z;
    if (x1 < 0 || x0 > VW || y1 < 0 || y0 > VH) { tb.hidden = true; return; }
    var top = y0 - th - 6;
    if (top < 6) top = Math.min(VH - th - 6, y1 + 6);
    tb.style.left = Math.round(Math.max(6, Math.min(VW - tw - 6, (x0 + x1) / 2 - tw / 2))) + "px";
    tb.style.top = Math.round(top) + "px";
  }
  function flipName(p) { return p.t === "V" && S.mode === "dc" ? "Flip it round (swaps + and −)" : "Flip it round (swaps its ends)"; }
  function lpath(s, e, h) {
    if (s[0] === e[0] || s[1] === e[1]) return [s, e];
    var c = h ? [e[0], s[1]] : [s[0], e[1]];
    return [s, c, e];
  }

  /* ---------- toolbar ---------- */
  var EX = {
    dc: [
      { name: "Series", f: "50", parts: [["V", 8, 13, 1, { v: "24" }], ["R", 12, 8, 0, { v: "1.2", u: "k" }], ["R", 20, 8, 0, { v: "5.6", u: "k" }], ["R", 36, 13, 1, { v: "3.3", u: "k" }], ["A", 24, 22, 2], ["M", 20, 4, 0]],
        wires: [[[8, 13], [8, 8], [12, 8]], [[16, 8], [20, 8]], [[24, 8], [36, 8], [36, 13]], [[36, 17], [36, 22], [24, 22]], [[20, 22], [8, 22], [8, 17]], [[20, 4], [20, 8]], [[24, 4], [24, 8]]] },
      { name: "Parallel", f: "50", parts: [["V", 8, 12, 1, { v: "13" }], ["A", 11, 8, 0], ["R", 18, 12, 1, { v: "820", u: "" }], ["R", 26, 12, 1, { v: "2.2", u: "k" }], ["R", 34, 12, 1, { v: "150", u: "" }]],
        wires: [[[8, 12], [8, 8], [11, 8]], [[15, 8], [34, 8], [34, 12]], [[18, 8], [18, 12]], [[26, 8], [26, 12]], [[8, 16], [8, 20], [34, 20], [34, 16]], [[18, 16], [18, 20]], [[26, 16], [26, 20]]] },
      { name: "Series-parallel", f: "50", parts: [["V", 8, 13, 1, { v: "10" }], ["R", 12, 8, 0, { v: "220", u: "" }], ["R", 20, 8, 0, { v: "470", u: "" }], ["R", 20, 13, 0, { v: "1", u: "k" }], ["R", 34, 13, 1, { v: "100", u: "" }]],
        wires: [[[8, 13], [8, 8], [12, 8]], [[16, 8], [20, 8]], [[18, 8], [18, 13], [20, 13]], [[24, 13], [26, 13], [26, 8]], [[24, 8], [34, 8], [34, 13]], [[34, 17], [34, 22], [8, 22], [8, 17]]] },
      { name: "Wheatstone bridge", f: "50", parts: [["V", 8, 12, 1, { v: "10" }], ["R", 18, 8, 1, { v: "1", u: "k" }], ["R", 18, 16, 1, { v: "1.5", u: "k" }], ["R", 32, 8, 1, { v: "2", u: "k" }], ["R", 32, 16, 1, { v: "2.7", u: "k" }], ["M", 23, 14, 0]],
        wires: [[[8, 12], [8, 5], [32, 5], [32, 8]], [[18, 5], [18, 8]], [[18, 12], [18, 16]], [[32, 12], [32, 16]], [[18, 14], [23, 14]], [[27, 14], [32, 14]], [[18, 20], [18, 23]], [[8, 16], [8, 23], [32, 23], [32, 20]]] },
      { name: "Two supplies", f: "50", parts: [["V", 8, 12, 1, { v: "12" }], ["R", 12, 8, 0, { v: "100", u: "" }], ["R", 26, 8, 0, { v: "220", u: "" }], ["R", 22, 12, 1, { v: "470", u: "" }], ["V", 36, 12, 1, { v: "6" }]],
        wires: [[[8, 12], [8, 8], [12, 8]], [[16, 8], [26, 8]], [[22, 8], [22, 12]], [[30, 8], [36, 8], [36, 12]], [[8, 16], [8, 20], [36, 20], [36, 16]], [[22, 16], [22, 20]]] },
      { name: "RC charging", f: "50", parts: [["V", 8, 12, 1, { v: "12" }], ["S", 11, 8, 0], ["R", 19, 8, 0, { v: "10", u: "k" }], ["C", 30, 12, 1, { v: "100", u: "µ" }], ["M", 38, 12, 1]],
        wires: [[[8, 12], [8, 8], [11, 8]], [[15, 8], [19, 8]], [[23, 8], [38, 8], [38, 12]], [[30, 8], [30, 12]], [[8, 16], [8, 20], [38, 20], [38, 16]], [[30, 16], [30, 20]]] },
      { name: "Lamps", f: "50", parts: [["V", 8, 12, 1, { v: "12" }], ["S", 11, 8, 0], ["B", 19, 8, 0], ["B", 30, 12, 1], ["B", 38, 12, 1]],
        wires: [[[8, 12], [8, 8], [11, 8]], [[15, 8], [19, 8]], [[23, 8], [38, 8], [38, 12]], [[30, 8], [30, 12]], [[8, 16], [8, 20], [38, 20], [38, 16]], [[30, 16], [30, 20]]] }
    ],
    ac: [
      { name: "RLC series", f: "1000", parts: [["V", 8, 13, 1, { v: "24" }], ["R", 12, 8, 0, { v: "1", u: "k" }], ["L", 20, 8, 0, { v: "100", u: "m" }], ["C", 36, 13, 1, { v: "220", u: "n" }], ["A", 24, 22, 2]],
        wires: [[[8, 13], [8, 8], [12, 8]], [[16, 8], [20, 8]], [[24, 8], [36, 8], [36, 13]], [[36, 17], [36, 22], [24, 22]], [[20, 22], [8, 22], [8, 17]]] },
      { name: "RLC parallel", f: "50", parts: [["V", 8, 12, 1, { v: "240" }], ["A", 11, 8, 0], ["R", 18, 12, 1, { v: "1", u: "k" }], ["L", 26, 12, 1, { v: "2", u: "" }], ["C", 34, 12, 1, { v: "4.7", u: "µ" }]],
        wires: [[[8, 12], [8, 8], [11, 8]], [[15, 8], [34, 8], [34, 12]], [[18, 8], [18, 12]], [[26, 8], [26, 12]], [[8, 16], [8, 20], [34, 20], [34, 16]], [[18, 16], [18, 20]], [[26, 16], [26, 20]]] },
      { name: "RC low-pass filter", f: "1000", parts: [["V", 8, 12, 1, { v: "10" }], ["R", 14, 8, 0, { v: "1", u: "k" }], ["C", 26, 12, 1, { v: "100", u: "n" }], ["M", 34, 12, 1]],
        wires: [[[8, 12], [8, 8], [14, 8]], [[18, 8], [34, 8], [34, 12]], [[26, 8], [26, 12]], [[8, 16], [8, 20], [34, 20], [34, 16]], [[26, 16], [26, 20]]] },
      { name: "Tank circuit", f: "1000", parts: [["V", 8, 13, 1, { v: "10" }], ["R", 12, 8, 0, { v: "100", u: "" }], ["L", 20, 8, 0, { v: "10", u: "m" }], ["C", 20, 13, 0, { v: "2.2", u: "µ" }], ["A", 34, 13, 1]],
        wires: [[[8, 13], [8, 8], [12, 8]], [[16, 8], [20, 8]], [[18, 8], [18, 13], [20, 13]], [[24, 13], [26, 13], [26, 8]], [[24, 8], [34, 8], [34, 13]], [[34, 17], [34, 22], [8, 22], [8, 17]]] },
      { name: "Power factor correction", f: "50", parts: [["V", 8, 13, 1, { v: "230" }], ["A", 11, 8, 0], ["R", 22, 10, 1, { v: "10", u: "" }], ["L", 22, 16, 1, { v: "50", u: "m" }], ["S", 34, 10, 1], ["C", 34, 16, 1, { v: "120", u: "µ" }]],
        wires: [[[8, 13], [8, 8], [11, 8]], [[15, 8], [34, 8], [34, 10]], [[22, 8], [22, 10]], [[22, 14], [22, 16]], [[34, 14], [34, 16]], [[22, 20], [22, 22]], [[34, 20], [34, 22], [8, 22], [8, 17]]] }
    ]
  };
  function loadExample(mode, i) {
    var ex = EX[mode][i], parts = [], wires = [], id = 1, nums = {};
    var keep = S.mode;
    S.mode = mode;
    ex.parts.forEach(function (d) {
      var p = fresh(d[0]);
      p.x = d[1]; p.y = d[2]; p.d = d[3];
      if (d[4]) Object.keys(d[4]).forEach(function (k) { p[k] = d[4][k]; });
      p.id = id++;
      p.n = nums[p.t] = (nums[p.t] || 0) + 1;
      parts.push(p);
    });
    ex.wires.forEach(function (path) { for (var k = 1; k < path.length; k++) wires.push({ id: id++, a: path[k - 1].slice(), b: path[k].slice() }); });
    S.mode = keep;
    apply({ mode: mode, f: ex.f, parts: parts, wires: wires, nid: id });
    centre();
    sel = null;
    buildTools();
    buildInsp();
    commit();
    fitStart();
  }
  function buildTools() {
    host.classList.toggle("is-ac", S.mode === "ac");
    var pv = host.querySelector('[data-add="V"]');
    if (pv) pv.innerHTML = palIcon("V") + "<span>Supply</span>";
    host.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === S.mode)); });
    host.querySelectorAll("[data-form]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-form") === S.form)); });
    host.querySelectorAll("[data-tool]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-tool") === tool)); });
    if (document.activeElement !== el.f) el.f.value = S.f;
    $("lab-vals").checked = S.vals;
    $("lab-nodes").checked = S.nodes;
    el.ex.innerHTML = EX[S.mode].map(function (e, i) { return '<button type="button" class="lab-chip" data-ex="' + i + '">' + e.name + "</button>"; }).join("");
    host.classList.toggle("wire-mode", tool === "wire");
    el.tip.textContent = tool === "wire"
      ? "Wire tool: drag from any dot to draw a wire. It bends once to reach where you let go. Press M or choose Move when you’re done."
      : "Drag parts to move them. Drag from the end of a part to draw a wire. Drop a part onto a wire to put it in the wire. Zoom with + and −, a pinch, or Ctrl + scroll. Drag the empty board to move around, and drag the bar under the board to make it taller. Select a part to turn it left–right or up–down. Keys: R switches it between left–right and up–down (or use H and V), Delete removes, arrows nudge, + and − zoom, 0 fits, F is full screen, Ctrl+Z undoes.";
  }
  /* ---------- the view: zoom and pan ----------
     cam.x, cam.y is the board point at the top-left of the view and cam.z the zoom (screen pixels per board unit; 1 = 100%). */
  var cam = { x: 0, y: 0, z: 1 }, VW = 0, VH = 0, ZMAX = 4, full = false, needFit = true;
  var ZSTEPS = [0.1, 0.15, 0.2, 0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
  function measure() { VW = board.clientWidth; VH = board.clientHeight; }
  function zmin() { return VW && VH ? Math.max(0.08, Math.min(ZMAX, VW / BW, VH / BH)) : 0.2; }
  function clampZ(z) { return Math.max(zmin(), Math.min(ZMAX, z)); }
  function r2(v) { return Math.round(v * 100) / 100; }
  function applyCam() {
    if (!VW || !VH) return;
    cam.z = clampZ(cam.z);
    var w = VW / cam.z, h = VH / cam.z;
    /* the middle of the view stays on the board, so you can't get lost off the edge */
    var cx = Math.max(0, Math.min(BW, cam.x + w / 2)), cy = Math.max(0, Math.min(BH, cam.y + h / 2));
    cam.x = cx - w / 2; cam.y = cy - h / 2;
    svg.setAttribute("viewBox", r2(cam.x) + " " + r2(cam.y) + " " + r2(w) + " " + r2(h));
    el.zv.textContent = Math.round(cam.z * 100) + "%";
    var lo = zmin();
    el.zr.value = String(lo >= ZMAX ? 0 : Math.round(1000 * Math.log(cam.z / lo) / Math.log(ZMAX / lo)));
    svg.classList.toggle("far", cam.z < 0.45);
    placeTools();
  }
  /* zoom to z, keeping the board point under the screen point (sx, sy) where it is: the middle of the view by default */
  function zoomTo(z, sx, sy) {
    var r = svg.getBoundingClientRect();
    var px = sx == null ? VW / 2 : sx - r.left, py = sy == null ? VH / 2 : sy - r.top;
    var wx = cam.x + px / cam.z, wy = cam.y + py / cam.z;
    cam.z = clampZ(z);
    cam.x = wx - px / cam.z; cam.y = wy - py / cam.z;
    applyCam();
  }
  function zoomStep(dir) {
    var z = cam.z, nz = dir > 0 ? ZSTEPS.filter(function (s2) { return s2 > z * 1.01; })[0] : ZSTEPS.filter(function (s2) { return s2 < z * 0.99; }).pop();
    zoomTo(nz || (dir > 0 ? ZMAX : zmin()));
  }
  function lookAt(cx, cy) { cam.z = clampZ(cam.z); cam.x = cx - VW / cam.z / 2; cam.y = cy - VH / cam.z / 2; applyCam(); }
  function viewGrid() {
    if (!VW || !VH) return null;
    return [Math.ceil(cam.x / G), Math.ceil(cam.y / G), Math.floor((cam.x + VW / cam.z) / G), Math.floor((cam.y + VH / cam.z) / G)];
  }
  /* the circuit's extent in grid squares, with room for its labels */
  function bbox() {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    function add(q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    S.parts.forEach(function (p) { ends(p).forEach(add); });
    S.wires.forEach(function (w) { add(w.a); add(w.b); });
    if (!isFinite(x0)) return null;
    return [x0 - 1.5, y0 - 2.5, x1 + 4.5, y1 + 3];
  }
  /* zoom so the whole circuit (with its labels) fits on the board, and put it in the middle */
  function fitView(minZ) {
    measure();
    if (!VW || !VH) { needFit = true; return; }
    needFit = false;
    var bb = bbox();
    if (!bb) { cam.z = 1; lookAt(BW / 2, BH / 2); return; }
    var z = Math.min(VW / ((bb[2] - bb[0]) * G), VH / ((bb[3] - bb[1]) * G), 2);
    cam.z = clampZ(Math.max(z, minZ || 0));
    lookAt((bb[0] + bb[2]) / 2 * G, (bb[1] + bb[3]) / 2 * G);
  }
  /* on a phone a whole circuit would be too small to read, so start a little closer */
  function fitStart() { measure(); fitView(VW && VW < 600 ? 0.62 : 0); }
  /* bring a part into view if it's off the screen */
  function reveal(p) {
    var v = viewGrid(), e = ends(p);
    if (!v) return;
    var inside = e.every(function (q2) { return q2[0] >= v[0] + 1 && q2[0] <= v[2] - 1 && q2[1] >= v[1] + 1 && q2[1] <= v[3] - 1; });
    if (!inside) lookAt((e[0][0] + e[1][0]) / 2 * G, (e[0][1] + e[1][1]) / 2 * G);
  }
  /* move the whole circuit to the middle of the board, so there's room all round */
  function centre() {
    var bb = bbox();
    if (!bb) return;
    var dx = Math.round(COLS / 2 - (bb[0] + bb[2]) / 2), dy = Math.round(ROWS / 2 - (bb[1] + bb[3]) / 2);
    if (!dx && !dy) return;
    S.parts.forEach(function (p) { p.x += dx; p.y += dy; });
    S.wires.forEach(function (w) { w.a = [w.a[0] + dx, w.a[1] + dy]; w.b = [w.b[0] + dx, w.b[1] + dy]; });
  }
  function nearEdge() { var bb = bbox(); return !!bb && (bb[0] < 6 || bb[1] < 6 || bb[2] > COLS - 6 || bb[3] > ROWS - 6); }
  /* when the board changes size the view keeps its top-left corner (or its middle, going in and out of full screen),
     and the selected part stays in sight */
  function onResize(keepMiddle) {
    var ow = VW, oh = VH, mx = cam.x + ow / cam.z / 2, my = cam.y + oh / cam.z / 2;
    measure();
    if (!VW || !VH) return;
    if (needFit || !ow || !oh) { fitStart(); return; }
    if (ow === VW && oh === VH) return;
    if (keepMiddle === true) lookAt(mx, my); else applyCam();
    var p = partOf(sel);
    if (p) reveal(p);
  }
  function setFull(on) {
    full = on;
    host.classList.toggle("is-full", on);
    document.documentElement.classList.toggle("lab-full", on);
    var b = host.querySelector('[data-do="full"]');
    b.setAttribute("aria-pressed", String(on));
    b.innerHTML = on ? ICON.unfull + "<span>Exit full screen</span>" : ICON.full + "<span>Full screen</span>";
    b.title = on ? "Exit full screen (F or Esc)" : "Full screen (F)";
    onResize(true);
  }

  /* ---------- the selected part ---------- */
  function field(lab, inner) { return '<label class="lab-fld"><span>' + lab + "</span>" + inner + "</label>"; }
  function inp(f, v) { return '<input type="text" inputmode="decimal" autocomplete="off" data-f="' + f + '" value="' + esc(v) + '">'; }
  function buildInsp() {
    var p = partOf(sel), w = !p && sel ? find(sel) : null, h;
    host.classList.toggle("has-sel", !!(p || w));
    if (!p && !w) {
      el.insp.innerHTML = '<h3 class="li-empty-h">Nothing selected</h3><p class="li-note">Tap a part on the board to change its value and see everything about it: voltage, current and power' +
        (S.mode === "ac" ? ", in RMS, peak, peak-to-peak and average, with its waveform." : ", plus its charge or time constant for capacitors and inductors.") + "</p>" +
        '<ul class="li-tips"><li><b>Add</b> a part by dragging it from the list, or tap it to drop it in a free spot.</li><li><b>Wire</b> parts by dragging from the end of one to the end of another.</li><li><b>Insert</b> a part into a wire by dropping it on top of the wire.</li><li><b>Turn</b> a part left–right or up–down with the buttons that appear above it when you select it.</li><li>Wires that cross or touch are joined. A dot shows each join.</li><li>A hollow red end isn’t connected to anything.</li></ul>';
      return;
    }
    if (w) {
      el.insp.innerHTML = '<div class="li-head"><h3>Wire</h3><span>' + (Math.abs(w.a[0] - w.b[0]) + Math.abs(w.a[1] - w.b[1])) + " squares long</span></div>" +
        '<p class="li-note">A wire joins every part and wire it touches. Delete it to break the connection.</p><div class="li-acts"><button type="button" class="lab-b" data-act="del">' + ICON.del + "Delete wire</button></div>";
      return;
    }
    h = '<div class="li-head li-' + p.t + '"><h3>' + nm(p) + "</h3><span>" + typeName(p.t) + "</span></div><div class=\"li-edit\">";
    if (TYPES[p.t].units) {
      h += field("Value", '<span class="li-pair">' + inp("v", p.v) + '<select data-f="u">' + TYPES[p.t].units.map(function (u) { return '<option value="' + u[0] + '"' + (u[0] === p.u ? " selected" : "") + ">" + u[1] + "</option>"; }).join("") + "</select></span>");
    } else if (p.t === "V") {
      if (S.mode === "dc") h += field("Voltage (V)", inp("v", p.v));
      else {
        h += field("Voltage", '<span class="li-pair">' + inp("v", p.v) + '<select data-f="vf">' + VF.map(function (u) { return '<option value="' + u[0] + '"' + (u[0] === p.vf ? " selected" : "") + ">" + u[1] + "</option>"; }).join("") + "</select></span>");
        h += field("Phase angle (°)", inp("ph", p.ph));
        h += '<p class="li-note">The frequency for the whole circuit is set at the top.</p>';
      }
    } else if (p.t === "B") {
      h += '<span class="li-pair2">' + field("Rated voltage (V)", inp("v", p.v)) + field("Rated power (W)", inp("w", p.w)) + "</span>";
    } else if (p.t === "S") {
      h += '<div class="lab-fld"><span>Switch</span><div class="lab-seg" role="group" aria-label="Switch"><button type="button" data-on="0" aria-pressed="' + !p.on + '">Open</button><button type="button" data-on="1" aria-pressed="' + !!p.on + '">Closed</button></div></div>';
    } else {
      h += '<p class="li-note">' + (p.t === "A" ? "An ideal ammeter: it has no resistance. Put it in series to read the current through it." : "An ideal voltmeter: it draws no current. Put it across a part to read the voltage across it.") + "</p>";
    }
    h += '</div><div class="lab-fld li-dir"><span>Direction</span><div class="li-dir-row">' +
      '<div class="lab-seg" role="group" aria-label="Direction"><button type="button" data-act="h" aria-pressed="' + (p.d % 2 === 0) + '">' + ICON.horiz + "Left–right</button>" +
      '<button type="button" data-act="v" aria-pressed="' + (p.d % 2 === 1) + '">' + ICON.vert + "Up–down</button></div>" +
      '<button type="button" class="lab-b" data-act="flip" title="' + flipName(p) + '">' + ICON.flip + (p.t === "V" && S.mode === "dc" ? "Swap + and −" : "Flip") + "</button></div></div>" +
      '<div class="li-acts"><button type="button" class="lab-b" data-act="dup">' + ICON.dup + 'Duplicate</button><button type="button" class="lab-b" data-act="del">' + ICON.del + "Delete</button></div>" +
      '<div class="li-read" id="li-read"></div>';
    el.insp.innerHTML = h;
    fillInsp();
  }
  function row(a, b) { return "<tr><th>" + a + "</th><td>" + b + "</td></tr>"; }
  function grp(t) { return '<tr class="li-g"><th colspan="2">' + t + "</th></tr>"; }
  function fillInsp() {
    var box = $("li-read"), p = partOf(sel);
    if (!box || !p) return;
    el.insp.querySelectorAll("[data-f]").forEach(function (i) { i.classList.toggle("bad", !!(RES.badVal && RES.badVal[p.id]) && /^(v|w|ph)$/.test(i.getAttribute("data-f"))); });
    var r = RES.parts[p.id];
    if (RES.err || RES.empty || !r || !r.V) { box.innerHTML = '<p class="li-note">' + (RES.err ? "Fix the problem under Results to see this part’s readings." : "") + "</p>"; return; }
    var h = "", dc = S.mode === "dc", V = cabs(r.V), I = cabs(r.I), note = noteOf(p, r);
    if (note) h += '<p class="li-flag">' + note + "</p>";
    h += '<table class="li-tbl">';
    if (dc) {
      if (p.t === "V") {
        h += row("Voltage", eng(r.V.re, "V")) + row("Current it delivers", eng(r.I.re, "A")) + row("Power it delivers", eng(r.S.re, "W"));
        if (RES.tot && RES.tot.p === p) h += row("Total resistance it sees", eng(cabs(RES.tot.ZT), "Ω"));
      } else if (p.t === "A") h += row("Reading", eng(r.I.re, "A")) + row("Voltage across it", "0 V");
      else if (p.t === "M") h += row("Reading", r.na ? "–" : eng(r.V.re, "V")) + row("Current through it", "0 A");
      else {
        if (p.t === "R" || p.t === "B") h += row(p.t === "B" ? "Resistance (V² ÷ P)" : "Resistance", eng(r.Z.re, "Ω"));
        h += row("Voltage", eng(V, "V")) + row("Current", eng(I, "A"));
        if (p.t !== "C" && p.t !== "L") h += row("Power", eng(r.S.re, "W"));
        if (p.t === "B") h += row("Brightness", pct(r.glow || 0) + " of rated power");
        if (p.t === "C") h += row("Charge Q = CV", eng(si(p) * V, "C")) + row("Energy stored ½CV²", eng(0.5 * si(p) * V * V, "J"));
        if (p.t === "L") h += row("Energy stored ½LI²", eng(0.5 * si(p) * I * I, "J"));
        if (r.tau !== undefined) {
          h += row("Resistance it sees Rth", r.Rth === Infinity ? "∞ (no path)" : eng(r.Rth, "Ω"));
          h += row("Time constant τ", r.tau == null ? "–" : eng(r.tau, "s")) + row("Fully " + (p.t === "C" ? "charged" : "settled") + " after 5τ", r.tau == null ? "–" : eng(5 * r.tau, "s"));
        }
      }
    } else {
      if (p.t === "V") {
        if (RES.tot && RES.tot.p === p) h += grp("Circuit it sees") + row("Impedance ZT", pol(RES.tot.ZT, "Ω")) + row("Phase angle θ", deg(RES.tot.th)) + row("Power factor", pfText(RES.tot));
      } else if (p.t === "R" || p.t === "B") h += grp("Opposition") + row("Resistance R", eng(r.Z.re, "Ω"));
      else if (p.t === "L") h += grp("Opposition") + row("Reactance XL = 2πfL", eng(r.X, "Ω")) + row("Impedance", pol(r.Z, "Ω"));
      else if (p.t === "C") h += grp("Opposition") + row("Reactance XC = 1 ÷ 2πfC", eng(r.X, "Ω")) + row("Impedance", pol(r.Z, "Ω"));
      if (p.t !== "A") {
        h += grp(p.t === "M" ? "Reading (voltage)" : "Voltage");
        FORM_KEYS.forEach(function (k) { h += row(FORMS[k][2], r.na ? "–" : q(V, "V", k)); });
        h += row("Phase", r.na ? "–" : ph(r.V));
      }
      if (p.t !== "M") {
        h += grp(p.t === "A" ? "Reading (current)" : "Current");
        FORM_KEYS.forEach(function (k) { h += row(FORMS[k][2], q(I, "A", k)); });
        h += row("Phase", ph(r.I));
      }
      if (p.t === "V") h += grp("Power it delivers") + row("True power P", eng(r.S.re, "W")) + row("Reactive power Q", eng(r.S.im, "VAR")) + row("Apparent power S", eng(cabs(r.S), "VA"));
      else if (p.t === "R" || p.t === "B") h += grp("Power") + row("True power P", eng(r.S.re, "W"));
      else if (p.t === "L" || p.t === "C") h += grp("Power") + row("Reactive power Q", eng(Math.abs(r.S.im), "VAR"));
      if (p.t === "B") h += row("Brightness", pct(r.glow || 0) + " of rated power");
      if (r.V && r.I && cabs(r.V) && cabs(r.I) && p.t !== "V") h += row("Current " + (wrapAng(carg(r.I) - carg(r.V)) >= 0 ? "leads" : "lags") + " voltage by", deg(Math.abs(wrapAng(carg(r.I) - carg(r.V)))));
    }
    h += "</table>";
    if (!dc && !r.off && !r.na && (V || I)) h += wave(p, r);
    if (dc && r.tau && isFinite(r.tau) && !r.off) h += charge(p, r);
    box.innerHTML = h;
  }
  function noteOf(p, r) {
    if (r.off) return "Not connected to a supply.";
    if (r.na) return "Not connected across two points of a powered circuit.";
    if (r.loop) return "Bypassed: another switch or meter beside it takes the current.";
    if (r.short && p.t !== "M") return p.t === "A" || p.t === "S" ? "Bypassed by a wire." : "Shorted out by a wire.";
    if (r.loose && p.t !== "V") return "One end isn’t connected, so no current flows.";
    if (S.mode === "dc" && p.t === "C") return "Fully charged: a capacitor blocks DC.";
    if (S.mode === "dc" && p.t === "L") return "In DC an inductor acts like a wire.";
    return "";
  }
  function pfText(t) { return f4(Math.abs(t.pf) < 1e-9 ? 0 : Math.abs(t.pf)) + (Math.abs(t.th) < 0.005 ? " (unity)" : t.th > 0 ? " lagging" : " leading"); }

  /* waveform of a part's voltage and current, with its peak, RMS and average levels */
  function wave(p, r) {
    var Wd = 340, Hd = 196, x0 = 40, x1 = Wd - 40, yc = 98, A = 72, V = cabs(r.V), I = cabs(r.I), T = 1 / RES.f;
    var showV = V > 0 && p.t !== "A", showI = I > 0 && p.t !== "M";
    function path(a0) {
      var d = "";
      for (var i = 0; i <= 120; i++) { var t = i / 120, y = yc - A * Math.sin(2 * Math.PI * 2 * t + a0); d += (i ? "L" : "M") + (x0 + (x1 - x0) * t).toFixed(1) + " " + y.toFixed(1); }
      return d;
    }
    var aV = (carg(r.V) - RES.ref) * Math.PI / 180, aI = (carg(r.I) - RES.ref) * Math.PI / 180;
    var h = '<figure class="li-wave"><svg viewBox="0 0 ' + Wd + " " + Hd + '" role="img" aria-label="' + esc(nm(p)) + ' waveform over two cycles">';
    h += '<line class="ax" x1="' + x0 + '" y1="' + yc + '" x2="' + x1 + '" y2="' + yc + '"/>';
    [["peak", Math.SQRT2], ["rms", 1], ["avg", 2 * Math.SQRT2 / Math.PI]].forEach(function (lv) {
      var y = yc - A * lv[1] / Math.SQRT2;
      h += '<line class="lvl lvl-' + lv[0] + '" x1="' + x0 + '" y1="' + y.toFixed(1) + '" x2="' + x1 + '" y2="' + y.toFixed(1) + '"/>';
      h += '<text class="lvl-t" x="' + (x1 + 4) + '" y="' + (y + 4).toFixed(1) + '">' + lv[0] + "</text>";
    });
    h += '<path class="pp" d="M' + (x0 - 14) + " " + (yc - A) + "V" + (yc + A) + "M" + (x0 - 18) + " " + (yc - A) + "h8M" + (x0 - 18) + " " + (yc + A) + 'h8"/><text class="lvl-t" x="' + (x0 - 18) + '" y="' + (yc + A + 16) + '">p-p</text>';
    if (showV) h += '<path class="wv" d="' + path(aV) + '"/>';
    if (showI) h += '<path class="wi" d="' + path(aI) + '"/>';
    h += '<text class="lvl-t" x="' + x0 + '" y="' + (Hd - 4) + '">0</text><text class="lvl-t" x="' + x1 + '" y="' + (Hd - 4) + '" text-anchor="end">2T = ' + eng(2 * T, "s") + "</text>";
    h += "</svg><figcaption>";
    if (showV) h += '<span class="k kv"></span>Voltage: peak ' + eng(V * Math.SQRT2, "V") + ", rms " + eng(V, "V") + ", average " + eng(V * 2 * Math.SQRT2 / Math.PI, "V") + ", peak-to-peak " + eng(2 * Math.SQRT2 * V, "V") + ". ";
    if (showI) h += '<span class="k ki"></span>Current: peak ' + eng(I * Math.SQRT2, "A") + ", rms " + eng(I, "A") + ". ";
    if (showV && showI) h += "Each wave is drawn to its own height. ";
    h += "One cycle takes T = " + eng(T, "s") + ".";
    return h + "</figcaption></figure>";
  }
  /* DC: how a capacitor's voltage (or an inductor's current) builds up after switch-on */
  function charge(p, r) {
    var Wd = 340, Hd = 190, x0 = 40, x1 = Wd - 16, y0 = 160, y1 = 22, tau = r.tau, isC = p.t === "C";
    var fin = isC ? cabs(r.V) : cabs(r.I), u = isC ? "V" : "A";
    if (!fin) return "";
    var d = "";
    for (var i = 0; i <= 100; i++) { var t = 5 * i / 100, v = 1 - Math.exp(-t); d += (i ? "L" : "M") + (x0 + (x1 - x0) * t / 5).toFixed(1) + " " + (y0 - (y0 - y1) * v).toFixed(1); }
    var h = '<figure class="li-wave"><svg viewBox="0 0 ' + Wd + " " + Hd + '" role="img" aria-label="' + esc(nm(p)) + (isC ? " charging" : " current rising") + ' over five time constants">';
    h += '<line class="ax" x1="' + x0 + '" y1="' + y0 + '" x2="' + x1 + '" y2="' + y0 + '"/><line class="ax" x1="' + x0 + '" y1="' + y0 + '" x2="' + x0 + '" y2="' + (y1 - 6) + '"/>';
    h += '<line class="lvl" x1="' + x0 + '" y1="' + y1 + '" x2="' + x1 + '" y2="' + y1 + '"/><text class="lvl-t" x="' + (x0 - 4) + '" y="' + (y1 + 4) + '" text-anchor="end">' + eng(fin, u).replace(" ", "") + "</text>";
    h += '<path class="' + (isC ? "wv" : "wi") + '" d="' + d + '"/>';
    [0.632, 0.865, 0.95, 0.982, 0.993].forEach(function (k, n) {
      var x = x0 + (x1 - x0) * (n + 1) / 5, y = y0 - (y0 - y1) * k;
      h += '<circle class="cdot" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.5"/><text class="lvl-t" x="' + x.toFixed(1) + '" y="' + (y + 16).toFixed(1) + '" text-anchor="middle">' + (k * 100).toFixed(1) + "%</text>";
      h += '<text class="lvl-t" x="' + x.toFixed(1) + '" y="' + (y0 + 16) + '" text-anchor="middle">' + (n ? n + 1 : "") + "τ</text>";
    });
    h += "</svg><figcaption>" + (isC ? "Voltage across " + nm(p) + " after the supply is switched on (starting uncharged)" : "Current through " + nm(p) + " after switch-on") + ": 63.2% after 1τ = " + eng(tau, "s") + ", fully " + (isC ? "charged" : "settled") + " after 5τ = " + eng(5 * tau, "s") + ".</figcaption></figure>";
    return h;
  }

  /* ---------- results ---------- */
  function card(a, b, small) { return '<div class="xo"><span>' + a + "</span><b>" + b + "</b>" + (small ? "<small>" + small + "</small>" : "") + "</div>"; }
  function St(eq, sub, res) { return '<li><span class="eq">' + eq + '</span><span class="sub">' + sub + '</span><b class="res">' + res + "</b></li>"; }
  function Tx(t) { return '<li class="t">' + t + "</li>"; }
  function br(s) { return "(" + s + ")"; }
  function bn(s) { return s.charAt(0) === MINUS ? br(s) : s; }
  function sorted() { return S.parts.slice().sort(byN); }
  function renderResults() {
    var R = RES;
    el.msg.textContent = R.empty ? "Drag parts from the list onto the board to start building." : R.err || "";
    el.msg.classList.toggle("is-err", !!R.err);
    el.warn.innerHTML = (R.warn || []).map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("");
    var ok = !R.empty && !R.err;
    el.more.hidden = !ok;
    if (!ok) { el.cards.innerHTML = ""; return; }
    var dc = R.dc, t = R.tot, h = "";
    if (t) {
      if (dc) {
        h += card("Supply VT", eng(t.VT.re, "V")) + card("Total current IT", eng(t.IT.re, "A")) + card("Total resistance RT", eng(t.ZT.re, "Ω"), "seen by " + nm(t.p)) + card("Total power PT", eng(t.P, "W"));
      } else {
        h += card("Supply VT", qq(cabs(t.VT), "V")) + card("Total current IT", qq(cabs(t.IT), "A")) + card("Impedance ZT", pol(t.ZT, "Ω"), "seen by " + nm(t.p)) +
          card("Phase angle θ", deg(t.th), Math.abs(t.th) < 0.005 ? "in phase" : t.th > 0 ? "inductive: I lags V" : "capacitive: I leads V") + card("Power factor", pfText(t)) +
          card("True power P", eng(t.P, "W")) + card("Reactive power Q", eng(Math.abs(t.Q), "VAR")) + card("Apparent power S", eng(t.S, "VA"));
      }
    } else {
      R.srcs.forEach(function (s) { h += card(nm(s.p) + " current", dc ? eng(s.I.re, "A") : qq(cabs(s.I), "A"), (dc ? s.S.re >= 0 ? "delivers " : "takes in " : "P ") + eng(Math.abs(s.S.re), "W")); });
      h += card("Total power used", eng(R.Ptot, "W"));
    }
    if (dc && R.store && R.store.length === 1) {
      var sp = R.store[0], sr = R.parts[sp.id];
      if (sr.tau != null) h += card("Time constant τ", eng(sr.tau, "s"), nm(sp) + (sp.t === "C" ? ": τ = Rth × C" : ": τ = L ÷ Rth")) + card("Fully " + (sp.t === "C" ? "charged" : "settled") + " (5τ)", eng(5 * sr.tau, "s"));
    }
    if (R.sw && R.sw.res.length) R.sw.res.forEach(function (rs, i) { h += card("Resonant frequency" + (R.sw.res.length > 1 ? " " + (i + 1) : ""), eng(rs.f, "Hz"), rs.kind === "max" ? "current is highest" : "current is lowest"); });
    el.cards.innerHTML = h;

    /* every part */
    var head = dc ? ["Part", "Value", "Voltage", "Current", "Power"] : ["Part", "Value", "R or X", "Voltage", "Current", "V phase", "I phase", "Power"];
    var rows = sorted().map(function (p) {
      var r = R.parts[p.id], note = noteOf(p, r), V = cabs(r.V), I = cabs(r.I), out = ['<b class="tn tn-' + p.t + '">' + nm(p) + "</b>" + (note ? '<small class="tnote">' + note + "</small>" : ""), esc(valText(p) || typeName(p.t))];
      var dash = r.off || r.na;
      if (dc) {
        out.push(dash ? "–" : p.t === "V" || p.t === "M" ? eng(r.V.re, "V") : eng(V, "V"));
        out.push(dash ? "–" : p.t === "V" || p.t === "A" ? eng(r.I.re, "A") : eng(I, "A"));
        out.push(dash ? "–" : p.t === "C" ? eng(si(p) * V, "C") + " stored" : p.t === "L" ? eng(0.5 * si(p) * I * I, "J") + " stored" : p.t === "A" || p.t === "M" || p.t === "S" ? "–" : eng(r.S.re, "W"));
      } else {
        out.push(p.t === "R" || p.t === "B" ? "R " + eng(r.Z.re, "Ω") : p.t === "L" ? "XL " + eng(r.X, "Ω") : p.t === "C" ? "XC " + eng(r.X, "Ω") : "–");
        out.push(dash ? "–" : qq(V, "V"));
        out.push(dash ? "–" : qq(I, "A"));
        out.push(dash || !V ? "–" : ph(r.V));
        out.push(dash || !I ? "–" : ph(r.I));
        out.push(dash ? "–" : p.t === "V" ? "P " + eng(r.S.re, "W") + "<br>Q " + eng(r.S.im, "VAR") + "<br>S " + eng(cabs(r.S), "VA") : p.t === "L" || p.t === "C" ? "Q " + eng(Math.abs(r.S.im), "VAR") : p.t === "R" || p.t === "B" ? "P " + eng(r.S.re, "W") : "–");
      }
      return out;
    });
    var foot = null;
    if (t) foot = dc ? ["Total", "RT " + eng(t.ZT.re, "Ω"), eng(t.VT.re, "V"), eng(t.IT.re, "A"), eng(t.P, "W")]
      : ["Total", "", "Z " + pol(t.ZT, "Ω"), qq(cabs(t.VT), "V"), qq(cabs(t.IT), "A"), ph(t.VT), ph(t.IT), "S " + eng(t.S, "VA")];
    el.tbl.innerHTML = table(head, rows, foot);

    /* nodes */
    el.ntbl.innerHTML = table(dc ? ["Node", "Voltage"] : ["Node", "Voltage", "Phase"], R.nodes.filter(function (n) { return !n.g; }).concat(R.nodes.filter(function (n) { return n.g; })).map(function (n) {
      return dc ? [n.lab, eng(n.V.re, "V")] : [n.lab, qq(cabs(n.V), "V"), cabs(n.V) ? ph(n.V) : "–"];
    }));
    el.nnote.textContent = "Measured from node 0, the − end of " + nm(R.T.srcs[0]) + (R.multi ? " (each separate circuit has its own node 0)" : "") + ". Turn on “Show node letters” to see where each node is.";

    /* frequency response */
    el.swd.hidden = !R.sw;
    if (R.sw) el.sw.innerHTML = sweepSVG(R.sw);
    el.steps.innerHTML = working();
  }
  function table(head, rows, foot) {
    function tr(r, tag) { return "<tr>" + r.map(function (c) { return "<" + tag + ">" + c + "</" + tag + ">"; }).join("") + "</tr>"; }
    return "<thead>" + tr(head, "th") + "</thead><tbody>" + rows.map(function (r) { return tr(r, "td"); }).join("") + "</tbody>" + (foot ? "<tfoot>" + tr(foot, "td") + "</tfoot>" : "");
  }
  function sweepSVG(sw) {
    var Wd = 680, Hd = 260, x0 = 64, x1 = Wd - 18, y0 = Hd - 40, y1 = 18, k = FORMS[fm()][0];
    var lmin = Math.log10(sw.lo), lmax = Math.log10(sw.hi), imax = 0;
    sw.curve.forEach(function (c) { if (isFinite(c.I)) imax = Math.max(imax, c.I * k); });
    if (!imax) return '<p class="lab-note">No current flows at any frequency.</p>';
    function X(f) { return x0 + (x1 - x0) * (Math.log10(f) - lmin) / (lmax - lmin); }
    function Y(i) { return y0 - (y0 - y1) * Math.min(1.05, i / imax); }
    var d = "", pen = false;
    sw.curve.forEach(function (c) { if (!isFinite(c.I)) { pen = false; return; } d += (pen ? "L" : "M") + X(c.f).toFixed(1) + " " + Y(c.I * k).toFixed(1); pen = true; });
    var h = '<svg class="lab-sweep" viewBox="0 0 ' + Wd + " " + Hd + '" role="img" aria-label="Total current against frequency">';
    for (var e = Math.ceil(lmin); e <= Math.floor(lmax); e++) {
      var x = X(Math.pow(10, e));
      h += '<line class="gl" x1="' + x + '" y1="' + y1 + '" x2="' + x + '" y2="' + y0 + '"/><text class="lvl-t" x="' + x + '" y="' + (y0 + 18) + '" text-anchor="middle">' + eng(Math.pow(10, e), "Hz") + "</text>";
    }
    [0, 0.5, 1].forEach(function (fr) { var y = Y(imax * fr); h += '<line class="gl" x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '"/><text class="lvl-t" x="' + (x0 - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + eng(imax * fr, "A") + "</text>"; });
    h += '<path class="wi" d="' + d + '"/>';
    sw.res.forEach(function (r) { if (r.f < sw.lo || r.f > sw.hi) return; var x = X(r.f); h += '<line class="lvl" x1="' + x + '" y1="' + y1 + '" x2="' + x + '" y2="' + y0 + '"/><text class="lvl-t" x="' + (x + 5) + '" y="' + (y1 + 12) + '">f0 ' + eng(r.f, "Hz") + "</text>"; });
    if (RES.tot && RES.f >= sw.lo && RES.f <= sw.hi) {
      var xn = X(RES.f), yn = Y(cabs(RES.tot.IT) * k);
      h += '<circle class="now" cx="' + xn.toFixed(1) + '" cy="' + yn.toFixed(1) + '" r="5.5"/><text class="lvl-t now-t" x="' + (xn + 8).toFixed(1) + '" y="' + (yn - 8).toFixed(1) + '">now: ' + eng(RES.f, "Hz") + "</text>";
    }
    h += "</svg>";
    return h + '<p class="lab-note">Total current from ' + nm(RES.tot.p) + " (" + FORMS[fm()][1] + ") as the frequency changes, with everything else kept the same. The dot is the frequency you’ve set." + (sw.res.length ? " At resonance the current is in phase with the supply." : "") + "</p>";
  }
  function working() {
    var R = RES, t = R.tot, st = [], dc = R.dc, list = sorted();
    st.push(Tx("Every node voltage is found with nodal analysis: Kirchhoff’s current law at each node" + (dc ? "" : ", using complex numbers") + ". Each part’s values then follow from Ohm’s law." + (dc ? "" : " The working uses rms values; peak = rms × √2, peak-to-peak = 2 × peak and average = 0.637 × peak.")));
    if (!dc) {
      list.forEach(function (p) {
        var r = R.parts[p.id];
        if (p.t === "L") st.push(St("X" + nm(p) + " = 2πf" + nm(p), "= 2π × " + eng(R.f, "Hz") + " × " + eng(si(p), "H"), "= " + eng(r.X, "Ω")));
        if (p.t === "C") st.push(St("X" + nm(p) + " = 1 ÷ " + br("2πf" + nm(p)), "= 1 ÷ " + br("2π × " + eng(R.f, "Hz") + " × " + eng(si(p), "F")), "= " + eng(r.X, "Ω")));
      });
    }
    if (t && cabs(t.IT)) {
      if (dc) st.push(St("RT = VT ÷ IT", "= " + bn(eng(t.VT.re, "V")) + " ÷ " + bn(eng(t.IT.re, "A")), "= " + eng(t.ZT.re, "Ω")));
      else {
        st.push(St("ZT = VT ÷ IT", "= " + br(pol(t.VT, "V")) + " ÷ " + br(pol(t.IT, "A")), "= " + pol(t.ZT, "Ω")));
        st.push(St("θ = ∠VT " + MINUS + " ∠IT", "= " + deg(carg(t.VT)) + " " + MINUS + " " + br(deg(carg(t.IT))), "= " + deg(t.th)));
      }
    }
    list.forEach(function (p) {
      var r = R.parts[p.id], n = nm(p);
      if (r.off || r.na || r.short || r.loop) return;
      if (dc) {
        var V = Math.abs(r.V.re), I = Math.abs(r.I.re);
        if (p.t === "R") st.push(St("V" + n + " = I" + n + " × " + n, "= " + eng(I, "A") + " × " + eng(r.Z.re, "Ω"), "= " + eng(V, "V")), St("P" + n + " = V" + n + " × I" + n, "= " + eng(V, "V") + " × " + eng(I, "A"), "= " + eng(r.S.re, "W")));
        if (p.t === "B") st.push(St("R" + n + " = Vrated² ÷ Prated", "= " + br(eng(numOf(p.v), "V")) + "² ÷ " + eng(numOf(p.w), "W"), "= " + eng(r.Z.re, "Ω")), St("P" + n + " = V" + n + " × I" + n, "= " + eng(V, "V") + " × " + eng(I, "A"), "= " + eng(r.S.re, "W")), St("Brightness = P" + n + " ÷ Prated", "= " + eng(r.S.re, "W") + " ÷ " + eng(numOf(p.w), "W"), "= " + pct(r.glow || 0)));
        if (p.t === "C") {
          st.push(St("Q" + n + " = " + n + " × V" + n, "= " + eng(si(p), "F") + " × " + eng(V, "V"), "= " + eng(si(p) * V, "C")), St("W" + n + " = ½ × " + n + " × V" + n + "²", "= ½ × " + eng(si(p), "F") + " × " + br(eng(V, "V")) + "²", "= " + eng(0.5 * si(p) * V * V, "J")));
          if (r.tau != null) st.push(St("τ = Rth × " + n, "= " + eng(r.Rth, "Ω") + " × " + eng(si(p), "F"), "= " + eng(r.tau, "s")));
        }
        if (p.t === "L") {
          st.push(St("W" + n + " = ½ × " + n + " × I" + n + "²", "= ½ × " + eng(si(p), "H") + " × " + br(eng(I, "A")) + "²", "= " + eng(0.5 * si(p) * I * I, "J")));
          if (r.tau != null && isFinite(r.tau)) st.push(St("τ = " + n + " ÷ Rth", "= " + eng(si(p), "H") + " ÷ " + eng(r.Rth, "Ω"), "= " + eng(r.tau, "s")));
        }
        if (p.t === "V" && !t) st.push(St("P" + n + " = " + n + " × I" + n, "= " + eng(r.V.re, "V") + " × " + eng(r.I.re, "A"), "= " + eng(r.S.re, "W")));
      } else {
        var z = p.t === "R" || p.t === "B" ? eng(r.Z.re, "Ω") : p.t === "L" || p.t === "C" ? br(pol(r.Z, "Ω")) : null;
        var zl = p.t === "R" || p.t === "B" ? n : p.t === "L" ? "jX" + n : br(MINUS + "jX" + n);
        if (z) st.push(St("V" + n + " = I" + n + " × " + zl, "= " + br(pol(r.I, "A")) + " × " + z, "= " + pol(r.V, "V")));
        if (p.t === "R" || p.t === "B") st.push(St("P" + n + " = V" + n + " × I" + n, "= " + eng(cabs(r.V), "V") + " × " + eng(cabs(r.I), "A"), "= " + eng(r.S.re, "W")));
        if (p.t === "L" || p.t === "C") st.push(St("Q" + n + " = V" + n + " × I" + n, "= " + eng(cabs(r.V), "V") + " × " + eng(cabs(r.I), "A"), "= " + eng(Math.abs(r.S.im), "VAR")));
      }
    });
    if (t) {
      if (dc) {
        st.push(St("PT = VT × IT", "= " + eng(t.VT.re, "V") + " × " + eng(t.IT.re, "A"), "= " + eng(t.P, "W")));
      } else {
        st.push(St("S = VT × IT", "= " + eng(cabs(t.VT), "V") + " × " + eng(cabs(t.IT), "A"), "= " + eng(t.S, "VA")));
        st.push(St("PF = cos θ", "= cos" + br(deg(t.th)), "= " + pfText(t)));
        st.push(St("P = S × cos θ", "= " + eng(t.S, "VA") + " × " + f4(Math.abs(t.pf) < 1e-9 ? 0 : t.pf), "= " + eng(t.P, "W")));
        st.push(St("Q = S × sin θ", "= " + eng(t.S, "VA") + " × sin" + br(deg(t.th)), "= " + eng(Math.abs(t.Q), "VAR")));
        var v = cabs(t.VT), i = cabs(t.IT);
        st.push(Tx("The supply’s voltage and current in every form:"));
        st.push(St("VT peak = VT rms × √2", "= " + eng(v, "V") + " × √2", "= " + eng(v * Math.SQRT2, "V")), St("VT p-p = 2 × VT peak", "= 2 × " + eng(v * Math.SQRT2, "V"), "= " + eng(2 * Math.SQRT2 * v, "V")), St("VT avg = 0.637 × VT peak", "= 0.637 × " + eng(v * Math.SQRT2, "V"), "= " + eng(v * 2 * Math.SQRT2 / Math.PI, "V")));
        st.push(St("IT peak = IT rms × √2", "= " + eng(i, "A") + " × √2", "= " + eng(i * Math.SQRT2, "A")), St("IT p-p = 2 × IT peak", "= 2 × " + eng(i * Math.SQRT2, "A"), "= " + eng(2 * Math.SQRT2 * i, "A")), St("IT avg = 0.637 × IT peak", "= 0.637 × " + eng(i * Math.SQRT2, "A"), "= " + eng(i * 2 * Math.SQRT2 / Math.PI, "A")));
      }
    }
    var sumP = list.reduce(function (a, p) { var r = R.parts[p.id]; return a + (p.t === "R" || p.t === "B" ? r.S.re : 0); }, 0);
    var rs = list.filter(function (p) { return (p.t === "R" || p.t === "B") && !R.parts[p.id].off && R.parts[p.id].S.re; });
    if (rs.length > 1 && R.Ptot) st.push(St("Check: " + rs.map(function (p) { return "P" + nm(p); }).join(" + "), "= " + rs.map(function (p) { return f4(R.parts[p.id].S.re / scale(sumP)[0]); }).join(" + ") + " " + scale(sumP)[1] + "W", "= " + eng(sumP, "W")));
    return st.join("");
  }

  /* ---------- update everything ---------- */
  function refresh() {
    RES = analyse();
    renderBoard();
    renderResults();
    fillInsp();
    /* the totals strip shown on the board in full screen */
    var t = RES.tot;
    el.hud.classList.toggle("is-err", !!RES.err);
    el.hud.textContent = RES.empty ? "" : RES.err ? RES.err
      : t ? (S.mode === "dc" ? "IT " + eng(t.IT.re, "A") + " · RT " + eng(t.ZT.re, "Ω") + " · PT " + eng(t.P, "W")
        : "IT " + q(cabs(t.IT), "A") + " · ZT " + pol(t.ZT, "Ω") + " · PF " + pfText(t))
      : RES.Ptot != null ? "Total power used " + eng(RES.Ptot, "W") : "";
    if (el.status) el.status.textContent = (S.mode === "dc" ? "DC" : "AC " + (S.f || "?") + " Hz") + " · " + S.parts.length + (S.parts.length === 1 ? " part" : " parts");
    el.f.classList.toggle("bad", !!RES.badF);
    var ub = host.querySelector('[data-do="undo"]'), rb = host.querySelector('[data-do="redo"]');
    ub.disabled = hpos <= 0;
    rb.disabled = hpos >= hist.length - 1;
  }

  /* ---------- editing ---------- */
  function occupied() {
    var o = {};
    S.wires.forEach(function (w) { along(w).forEach(function (q2) { o[key(q2)] = 1; }); });
    S.parts.forEach(function (p) { var e = ends(p), d = DIRS[p.d]; for (var i = 0; i <= LEN; i++) o[key([e[0][0] + d[0] * i, e[0][1] + d[1] * i])] = 1; });
    return o;
  }
  function freeSpot(p) {
    var o = occupied(), v = viewGrid(), c = v ? [(v[0] + v[2]) / 2, (v[1] + v[3]) / 2] : [COLS / 2, ROWS / 2];
    function clear(x, y) { for (var yy = y - 3; yy <= y + 3; yy++) for (var xx = x - 2; xx <= x + 6; xx++) if (o[xx + "," + yy]) return false; return true; }
    function scan(x0, y0, x1, y1) {
      var list = [];
      x0 = Math.ceil(x0 / 2) * 2; y0 = Math.ceil(y0 / 2) * 2;
      for (var y = y0; y <= y1; y += 2) for (var x = x0; x <= x1; x += 2) list.push([x, y]);
      list.sort(function (a, b) { return Math.hypot(a[0] + 2 - c[0], a[1] - c[1]) - Math.hypot(b[0] + 2 - c[0], b[1] - c[1]); });
      for (var i = 0; i < list.length; i++) if (clear(list[i][0], list[i][1])) return list[i];
      return null;
    }
    var best = (v && scan(Math.max(4, v[0] + 2), Math.max(4, v[1] + 3), Math.min(COLS - 8, v[2] - 7), Math.min(ROWS - 4, v[3] - 3))) ||
      scan(4, 4, COLS - 8, ROWS - 4) || [Math.round(COLS / 2), Math.round(ROWS / 2)];
    p.x = best[0]; p.y = best[1];
  }
  function addPart(t, at) {
    var p = fresh(t);
    p.id = S.nid++;
    p.n = nextN(t);
    if (at) { p.x = at[0] - 2; p.y = at[1]; } else freeSpot(p);
    clampPart(p);
    S.parts.push(p);
    insertInto(p);
    tidy();
    sel = p.id;
    if (tool === "wire") { tool = "move"; buildTools(); }
    buildInsp();
    commit();
    if (!at) reveal(p);
  }
  function remove(id) {
    S.parts = S.parts.filter(function (p) { return p.id !== id; });
    S.wires = S.wires.filter(function (w) { return w.id !== id; });
    if (sel === id) sel = null;
    buildInsp();
    commit();
  }
  /* turn a part about its middle to face direction d; the wires on its ends follow it */
  function setDir(p, d) {
    var pl = plan(p), e = ends(p), c = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
    p.d = d;
    p.x = c[0] - DIRS[p.d][0] * 2;
    p.y = c[1] - DIRS[p.d][1] * 2;
    clampPart(p);
    S.wires = follow(pl, p);
    insertInto(p);
    canon(pl);
    buildInsp();
    commit();
  }
  /* R swaps between left–right and up–down. Flip turns it end for end, so every way round can be reached without wires crossing */
  function rotate(p) { turn(p, p.d % 2 === 0); }
  /* lie it left–right or stand it up–down. A quarter turn, so a supply with + on the left gets + on top and back again */
  function turn(p, upright) {
    if ((p.d % 2 === 1) === upright) return;
    setDir(p, upright ? (p.d + 1) % 4 : (p.d + 3) % 4);
  }
  /* flip it round where it is: its ends swap over and the wires stay put, so a supply's + and − change places */
  function flip(p) {
    var e = ends(p);
    p.d = (p.d + 2) % 4;
    p.x = e[1][0]; p.y = e[1][1];
    buildInsp();
    commit();
  }
  function nudge(p, dx, dy) {
    var pl = plan(p);
    p.x += dx; p.y += dy;
    clampPart(p);
    S.wires = follow(pl, p);
    insertInto(p);
    canon(pl);
    commit();
  }
  function duplicate(p) {
    var c = JSON.parse(JSON.stringify(p));
    c.id = S.nid++;
    c.n = nextN(c.t);
    freeSpot(c);
    clampPart(c);
    S.parts.push(c);
    sel = c.id;
    buildInsp();
    commit();
    reveal(c);
  }
  function select(id) {
    if (sel === id) return;
    sel = id;
    buildInsp();
    renderBoard();
  }

  /* ---------- pointer: moving parts, drawing wires, panning ---------- */
  function toGrid(ev) {
    var m = svg.getScreenCTM();
    if (!m) return null;
    var pt = svg.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    var p = pt.matrixTransform(m.inverse());
    return { x: p.x / G, y: p.y / G };
  }
  function snapG(g) { return clampPt([Math.round(g.x), Math.round(g.y)]); }
  function overBoard(ev) {
    var r = board.getBoundingClientRect();
    return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
  }
  var act = null, raf = 0;
  function frame() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; if (act && act.kind === "move") renderBoard(); else renderOver(); }); }

  /* dragging a part or a wire to the edge of the view moves the view along */
  var edge = null, edgeRaf = 0;
  function edgeVec(ev) {
    var r = svg.getBoundingClientRect(), m = Math.min(36, r.width / 8, r.height / 8), vx = 0, vy = 0;
    if (ev.clientX < r.left + m) vx = -1; else if (ev.clientX > r.right - m) vx = 1;
    if (ev.clientY < r.top + m) vy = -1; else if (ev.clientY > r.bottom - m) vy = 1;
    return vx || vy ? [vx, vy] : null;
  }
  function edgePan(ev, fn) {
    var v = edgeVec(ev);
    edge = v ? { v: v, ev: { clientX: ev.clientX, clientY: ev.clientY, pointerId: ev.pointerId }, fn: fn } : null;
    if (edge && !edgeRaf) edgeRaf = requestAnimationFrame(edgeStep);
  }
  function edgeStep() {
    edgeRaf = 0;
    if (!edge || !(act || palDrag)) { edge = null; return; }
    var ox = cam.x, oy = cam.y, sp = 8 / cam.z;
    cam.x += edge.v[0] * sp; cam.y += edge.v[1] * sp;
    applyCam();
    if (cam.x !== ox || cam.y !== oy) edge.fn(edge.ev);
    edgeRaf = requestAnimationFrame(edgeStep);
  }

  /* two fingers: pinch to zoom, and move them together to pan */
  var touches = {}, pinch = null;
  function tlist() { return Object.keys(touches).map(function (k) { return touches[k]; }); }
  function pinchMid() {
    var t = tlist(), r = svg.getBoundingClientRect();
    return { x: (t[0].x + t[1].x) / 2 - r.left, y: (t[0].y + t[1].y) / 2 - r.top, d: Math.max(10, Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y)) };
  }
  function startPinch() {
    var m = pinchMid();
    pinch = { d0: m.d, z0: cam.z, wx: cam.x + m.x / cam.z, wy: cam.y + m.y / cam.z };
  }
  function movePinch() {
    var m = pinchMid();
    cam.z = clampZ(pinch.z0 * m.d / pinch.d0);
    cam.x = pinch.wx - m.x / cam.z; cam.y = pinch.wy - m.y / cam.z;
    applyCam();
  }
  function lift(ev) {
    if (!touches[ev.pointerId]) return false;
    delete touches[ev.pointerId];
    if (!pinch) return false;
    if (tlist().length < 2) pinch = null;
    return true;
  }

  svg.addEventListener("pointerdown", function (ev) {
    if (ev.pointerType === "touch") {
      touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      var n = tlist().length;
      if (n === 2) {
        if (act) endAct({ pointerId: act.pid }, true);
        Object.keys(touches).forEach(function (k) { try { svg.setPointerCapture(Number(k)); } catch (e) { /* ignore */ } });
        startPinch();
        ev.preventDefault();
        return;
      }
      if (n > 2 || pinch) return;
    }
    var ae = document.activeElement;
    if (ae && ae !== document.body && host.contains(ae) && /^(INPUT|SELECT)$/.test(ae.tagName)) ae.blur();
    if (act) return;
    var start = { x: ev.clientX, y: ev.clientY };
    if (ev.button === 1) {
      act = { kind: "pan", start: start, cx: cam.x, cy: cam.y, moved: true, pid: ev.pointerId };
      try { svg.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      ev.preventDefault();
      return;
    }
    if (ev.button > 0) return;
    var g = toGrid(ev);
    if (!g) return;
    var tgt = ev.target, th = tgt.closest(".th"), lp = tgt.closest(".lp"), lw = tgt.closest(".lw-hit");
    if (tool === "wire" || th) {
      var s = th ? ends(partOf(Number(th.getAttribute("data-id"))))[Number(th.getAttribute("data-end"))] : snapG(g);
      act = { kind: "wire", start: start, from: th ? Number(th.getAttribute("data-id")) : null };
      drawing = { s: s.slice(), e: null, h: null };
      renderOver();
    } else if (lp) {
      var id = Number(lp.getAttribute("data-id")), p = partOf(id);
      select(id);
      act = { kind: "move", start: start, p: p, pl: plan(p), off: [Math.round(g.x) - p.x, Math.round(g.y) - p.y], ox: p.x, oy: p.y, moved: false };
    } else if (lw) {
      select(Number(lw.getAttribute("data-w")));
      act = { kind: "tap", start: start };
    } else {
      act = { kind: "pan", start: start, cx: cam.x, cy: cam.y, moved: false };
    }
    act.pid = ev.pointerId;
    try { svg.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    ev.preventDefault();
  });
  /* what a drag does at a screen point: used by the pointer and by the edge auto-pan */
  function dragAt(ev) {
    if (!act) return;
    var g = toGrid(ev);
    if (!g) return;
    if (act.kind === "wire") {
      var e = snapG(g);
      if (drawing.h === null && !same(e, drawing.s)) drawing.h = Math.abs(e[0] - drawing.s[0]) >= Math.abs(e[1] - drawing.s[1]);
      if (same(e, drawing.s)) drawing.h = null;
      drawing.e = e;
      frame();
    } else if (act.kind === "move" && act.moved) {
      var p = act.p, ox = p.x, oy = p.y;
      p.x = Math.round(g.x) - act.off[0]; p.y = Math.round(g.y) - act.off[1];
      clampPart(p);
      if (p.x !== ox || p.y !== oy) { S.wires = follow(act.pl, p); frame(); }
    }
  }
  svg.addEventListener("pointermove", function (ev) {
    if (touches[ev.pointerId]) {
      touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      if (pinch) { movePinch(); return; }
    }
    if (!act || ev.pointerId !== act.pid) return;
    var dx = ev.clientX - act.start.x, dy = ev.clientY - act.start.y, far = Math.hypot(dx, dy) > 5;
    if (act.kind === "pan") {
      if (!far && !act.moved) return;
      act.moved = true;
      cam.x = act.cx - dx / cam.z; cam.y = act.cy - dy / cam.z;
      applyCam();
      return;
    }
    if (act.kind === "move" && !act.moved) {
      if (!far) return;
      act.moved = true; dragging = true;
    }
    dragAt(ev);
    if (act.kind === "wire" || (act.kind === "move" && act.moved)) edgePan(ev, dragAt);
  });
  function endAct(ev, cancel) {
    if (!act || (ev && ev.pointerId !== act.pid)) return;
    var a = act;
    act = null;
    edge = null;
    try { svg.releasePointerCapture(a.pid); } catch (e) { /* ignore */ }
    if (a.kind === "wire") {
      var d = drawing;
      drawing = null;
      if (!cancel && d.e && !same(d.s, d.e)) {
        var pts = lpath(d.s, d.e, d.h);
        for (var i = 1; i < pts.length; i++) S.wires.push({ id: 0, a: pts[i - 1].slice(), b: pts[i].slice() });
        tidy();
        commit();
      } else {
        if (a.from && !cancel) select(a.from);
        renderOver();
      }
    } else if (a.kind === "move") {
      dragging = false;
      if (a.moved && !cancel && (a.p.x !== a.ox || a.p.y !== a.oy)) {
        insertInto(a.p);
        canon(a.pl);
        commit();
      } else {
        if (cancel) { a.p.x = a.ox; a.p.y = a.oy; S.wires = a.pl.w; }
        renderBoard();
      }
    } else if (a.kind === "pan" && !a.moved && !cancel) {
      select(null);
    }
  }
  svg.addEventListener("pointerup", function (ev) { if (lift(ev)) return; endAct(ev, false); });
  svg.addEventListener("pointercancel", function (ev) { lift(ev); endAct(ev, true); });

  /* zooming with the mouse wheel or a trackpad */
  var hintAt = 0, hintT = 0;
  function showHint() {
    var now = Date.now();
    if (now - hintAt < 8000) return;
    hintAt = now;
    el.hint.textContent = (/Mac|iPhone|iPad/.test(navigator.platform || "") ? "Hold ⌘ or Ctrl" : "Hold Ctrl") + " and scroll to zoom";
    el.hint.classList.add("on");
    clearTimeout(hintT);
    hintT = setTimeout(function () { el.hint.classList.remove("on"); }, 1500);
  }
  board.addEventListener("wheel", function (ev) {
    var unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? VH : 1;
    if (ev.ctrlKey || ev.metaKey) {
      ev.preventDefault();
      var d = Math.max(-60, Math.min(60, ev.deltaY * unit));
      zoomTo(cam.z * Math.exp(-d * 0.006), ev.clientX, ev.clientY);
    } else if (full) {
      ev.preventDefault();
      var dx = ev.deltaX * unit, dy = ev.deltaY * unit;
      if (ev.shiftKey && !dx) { dx = dy; dy = 0; }
      cam.x += dx / cam.z; cam.y += dy / cam.z;
      applyCam();
    } else showHint();
  }, { passive: false });
  /* Safari sends trackpad pinches as gesture events */
  var gz = 0;
  board.addEventListener("gesturestart", function (ev) { ev.preventDefault(); gz = tlist().length ? 0 : cam.z; });
  board.addEventListener("gesturechange", function (ev) { ev.preventDefault(); if (gz) zoomTo(gz * ev.scale, ev.clientX, ev.clientY); });
  board.addEventListener("gestureend", function (ev) { ev.preventDefault(); gz = 0; });

  el.pt.addEventListener("click", function (ev) {
    var b = ev.target.closest("button"), p = partOf(sel);
    if (!b) return;
    var a = b.getAttribute("data-pt");
    if (a === "del" && sel) remove(sel);
    else if (a === "h" && p) turn(p, false);
    else if (a === "v" && p) turn(p, true);
    else if (a === "flip" && p) flip(p);
  });

  /* the zoom buttons, slider and full screen */
  host.querySelector(".lab-cam").addEventListener("click", function (ev) {
    var b = ev.target.closest("button");
    if (!b) return;
    var z = b.getAttribute("data-zoom");
    if (z === "fit") fitView();
    else if (z === "100") zoomTo(1);
    else if (z) zoomStep(Number(z));
    else if (b.getAttribute("data-do") === "full") setFull(!full);
  });
  el.zr.addEventListener("input", function () { var lo = zmin(); zoomTo(lo * Math.pow(ZMAX / lo, Number(el.zr.value) / 1000)); });

  /* the bar under the board makes it taller or shorter */
  var HKEY = "dsj-lab-h", gd = null;
  function setH(h, keep) {
    h = Math.round(Math.max(240, Math.min(2400, h)));
    board.style.height = h + "px";
    if (keep) { try { localStorage.setItem(HKEY, String(h)); } catch (e) { /* not kept */ } }
  }
  el.grip.addEventListener("pointerdown", function (ev) {
    if (ev.button > 0) return;
    gd = { y: ev.clientY, h: board.offsetHeight, pid: ev.pointerId };
    try { el.grip.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    ev.preventDefault();
  });
  el.grip.addEventListener("pointermove", function (ev) { if (gd && ev.pointerId === gd.pid) setH(gd.h + ev.clientY - gd.y); });
  function gripEnd(ev) { if (gd && ev.pointerId === gd.pid) { gd = null; setH(board.offsetHeight, true); } }
  el.grip.addEventListener("pointerup", gripEnd);
  el.grip.addEventListener("pointercancel", gripEnd);
  el.grip.addEventListener("dblclick", function () { board.style.height = ""; try { localStorage.removeItem(HKEY); } catch (e) { /* ignore */ } });
  el.grip.addEventListener("keydown", function (ev) {
    if (ev.key !== "ArrowUp" && ev.key !== "ArrowDown") return;
    ev.preventDefault();
    ev.stopPropagation();
    setH(board.offsetHeight + (ev.key === "ArrowDown" ? 40 : -40), true);
  });

  svg.addEventListener("dblclick", function (ev) {
    var lp = ev.target.closest(".lp");
    if (!lp) return;
    var p = partOf(Number(lp.getAttribute("data-id")));
    if (!p) return;
    if (p.t === "S") { p.on = !p.on; buildInsp(); commit(); return; }
    var i = el.insp.querySelector("input");
    if (i) { i.focus(); i.select(); }
  });
  svg.addEventListener("focusin", function (ev) {
    var lp = ev.target.closest && ev.target.closest(".lp");
    if (lp && !act) { var id = Number(lp.getAttribute("data-id")); if (sel !== id) { sel = id; buildInsp(); renderBoard(); } }
  });

  /* palette: drag a part onto the board, or tap to drop it in a free spot */
  var pal = host.querySelector(".lab-pal"), palDrag = null;
  pal.addEventListener("pointerdown", function (ev) {
    var b = ev.target.closest("[data-add]");
    if (!b || ev.button > 0) return;
    palDrag = { t: b.getAttribute("data-add"), x: ev.clientX, y: ev.clientY, moved: false, pid: ev.pointerId, b: b };
    try { b.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
  });
  pal.addEventListener("pointermove", function (ev) {
    var d = palDrag;
    if (!d || ev.pointerId !== d.pid) return;
    if (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return;
    d.moved = true;
    host.classList.add("is-dragging");
    palAt(ev);
    /* only once the part has been inside the board, so crossing its edge on the way in doesn't move the view */
    if (overBoard(ev) && !edgeVec(ev)) d.inside = true;
    if (d.inside && overBoard(ev)) edgePan(ev, palAt); else edge = null;
  });
  function palAt(ev) {
    var d = palDrag, g = d && overBoard(ev) && toGrid(ev);
    if (!d) return;
    if (g) {
      ghost = fresh(d.t);
      var s = snapG(g);
      ghost.x = s[0] - 2; ghost.y = s[1];
      clampPart(ghost);
    } else ghost = null;
    frame();
  }
  function palEnd(ev, cancel) {
    var d = palDrag;
    if (!d || ev.pointerId !== d.pid) return;
    palDrag = null;
    edge = null;
    host.classList.remove("is-dragging");
    var g = ghost;
    ghost = null;
    renderOver();
    if (!d.moved) return;
    d.b.setAttribute("data-dragged", "1");
    setTimeout(function () { d.b.removeAttribute("data-dragged"); }, 0);
    if (!cancel && g && overBoard(ev)) addPart(d.t, [g.x + 2, g.y]);
  }
  pal.addEventListener("pointerup", function (ev) { palEnd(ev, false); });
  pal.addEventListener("pointercancel", function (ev) { palEnd(ev, true); });
  pal.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-add]");
    if (b) { if (!b.hasAttribute("data-dragged")) addPart(b.getAttribute("data-add"), null); return; }
    var tb = ev.target.closest("[data-tool]");
    if (tb) { tool = tb.getAttribute("data-tool"); buildTools(); }
  });

  /* toolbar */
  host.querySelector(".lab-tools").addEventListener("click", function (ev) {
    var b = ev.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-mode")) {
      var m = b.getAttribute("data-mode");
      if (m === S.mode) return;
      if (!S.parts.length) { loadExample(m, 0); return; }
      S.mode = m;
      buildTools(); buildInsp(); commit();
    } else if (b.hasAttribute("data-form")) {
      S.form = b.getAttribute("data-form");
      buildTools(); save(); refresh();
    } else if (b.hasAttribute("data-ex")) {
      loadExample(S.mode, Number(b.getAttribute("data-ex")));
    } else if (b.getAttribute("data-do") === "undo") undo();
    else if (b.getAttribute("data-do") === "redo") redo();
    else if (b.getAttribute("data-do") === "clear") {
      if (!S.parts.length && !S.wires.length) return;
      S.parts = []; S.wires = []; sel = null;
      buildInsp(); commit();
    }
  });
  el.f.addEventListener("input", function () { S.f = el.f.value.trim().slice(0, 16); refresh(); });
  el.f.addEventListener("change", commit);
  $("lab-vals").addEventListener("change", function (e) { S.vals = e.target.checked; save(); refresh(); });
  $("lab-nodes").addEventListener("change", function (e) { S.nodes = e.target.checked; save(); refresh(); });

  /* inspector */
  el.insp.addEventListener("input", function (ev) {
    var i = ev.target, p = partOf(sel), f = i.getAttribute && i.getAttribute("data-f");
    if (!p || !f || i.tagName === "SELECT") return;
    p[f] = i.value.trim().slice(0, 16);
    refresh();
  });
  el.insp.addEventListener("change", function (ev) {
    var i = ev.target, p = partOf(sel), f = i.getAttribute && i.getAttribute("data-f");
    if (!p || !f) return;
    if (i.tagName === "SELECT") p[f] = i.value;
    commit();
  });
  el.insp.addEventListener("click", function (ev) {
    var b = ev.target.closest("button");
    if (!b) return;
    var p = partOf(sel), a = b.getAttribute("data-act");
    if (b.hasAttribute("data-on") && p) { p.on = b.getAttribute("data-on") === "1"; buildInsp(); commit(); return; }
    if (a === "del" && sel) remove(sel);
    else if (a === "rot" && p) rotate(p);
    else if (a === "h" && p) turn(p, false);
    else if (a === "v" && p) turn(p, true);
    else if (a === "flip" && p) flip(p);
    else if (a === "dup" && p) duplicate(p);
  });

  /* keys */
  document.addEventListener("keydown", function (ev) {
    var ae = document.activeElement;
    if (ae && ae !== document.body && !host.contains(ae)) return;
    if (ae && ae.closest && ae.closest("input, select, textarea")) return;
    var k = ev.key, mod = ev.ctrlKey || ev.metaKey;
    if (mod && (k === "z" || k === "Z")) { ev.preventDefault(); if (ev.shiftKey) redo(); else undo(); return; }
    if (mod && (k === "y" || k === "Y")) { ev.preventDefault(); redo(); return; }
    if (mod || ev.altKey) return;
    var p = partOf(sel);
    if ((k === "Delete" || k === "Backspace") && sel) { ev.preventDefault(); remove(sel); }
    else if ((k === "r" || k === "R") && p) { ev.preventDefault(); rotate(p); }
    else if ((k === "h" || k === "H") && p) { ev.preventDefault(); turn(p, false); }
    else if ((k === "v" || k === "V") && p) { ev.preventDefault(); turn(p, true); }
    else if ((k === "w" || k === "W")) { tool = tool === "wire" ? "move" : "wire"; buildTools(); }
    else if (k === "m" || k === "M") { tool = "move"; buildTools(); }
    else if (k === "+" || k === "=") { ev.preventDefault(); zoomStep(1); }
    else if (k === "-" || k === "_") { ev.preventDefault(); zoomStep(-1); }
    else if (k === "0") { ev.preventDefault(); fitView(); }
    else if (k === "f" || k === "F") { ev.preventDefault(); setFull(!full); }
    else if (k === "Escape") {
      if (act) endAct({ pointerId: act.pid }, true);
      else if (tool === "wire") { tool = "move"; buildTools(); }
      else if (sel) select(null);
      else if (full) setFull(false);
    } else if (p && k.indexOf("Arrow") === 0) {
      ev.preventDefault();
      nudge(p, k === "ArrowLeft" ? -1 : k === "ArrowRight" ? 1 : 0, k === "ArrowUp" ? -1 : k === "ArrowDown" ? 1 : 0);
    }
  });

  /* ---------- start ---------- */
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { saved = null; }
  var start = clean(saved);
  if (saved && typeof saved === "object") {
    if (FORMS[saved.form] || saved.form === "all") S.form = saved.form;
    if (typeof saved.vals === "boolean") S.vals = saved.vals;
    if (typeof saved.nodes === "boolean") S.nodes = saved.nodes;
  }
  var want = (location.search.match(/[?&]mode=(dc|ac)\b/) || [])[1];
  try { var hh = Number(localStorage.getItem(HKEY)); if (hh >= 240) setH(hh); } catch (e) { /* ignore */ }
  if (start && start.parts.length) {
    apply(start);
    if (nearEdge()) centre();
    if (want && want !== S.mode) S.mode = want;
    buildTools();
    buildInsp();
    commit();
  } else loadExample(want || (start ? start.mode : "dc"), 0);
  if (want && history.replaceState) history.replaceState(null, "", location.pathname + location.hash);
  fitStart();
  if (window.ResizeObserver) new ResizeObserver(function () { onResize(false); }).observe(board);
  else window.addEventListener("resize", function () { onResize(false); });
})();

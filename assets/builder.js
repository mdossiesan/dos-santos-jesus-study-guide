/* Circuit builder for the DC and AC study guides.
   Build a circuit from parts in series, and parallel groups with branches. It draws the circuit and
   works out every value as you type, with the working step by step:
   - DC, resistors: RT, IT, PT, and the voltage, current and power of every resistor.
   - DC, capacitors: CT, QT, the voltage and charge of every capacitor, and τ with a charging resistor.
   - AC: XL, XC, ZT, θ, IT, PF, P, Q, S, and the voltage and current of every part.
   Markup: <div class="cb" data-cb="dc"></div> or data-cb="ac". The circuit is saved on this device. */
(function () {
  "use strict";
  var hosts = document.querySelectorAll(".cb[data-cb]");
  if (!hosts.length) return;

  /* ---------- numbers ---------- */
  var MINUS = "−";
  function num(s) { return String(s).replace(/^-/, MINUS); }
  function f4(x) { return isFinite(x) ? num(Number(x.toPrecision(4))) : "–"; }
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
  function sh(x) { if (!isFinite(x)) return "∞"; if (x === 0) return "0"; var p = scale(x); return f4(x / p[0]) + p[1]; }
  /* one shared unit for a set of values in a formula, e.g. √(5.455² + 7.54²) mA. Ohms stay in Ω below 100 kΩ. */
  function common(vals, u) {
    var m = Math.max.apply(null, vals.map(Math.abs)), p = u === "Ω" && m < 1e5 ? [1, ""] : scale(m);
    return { n: function (x) { return f4(x / p[0]); }, u: p[1] + u };
  }
  function deg(a) { return num((Math.round(a * 100) / 100).toFixed(2)) + "°"; }

  /* ---------- complex numbers (DC uses the real part only) ---------- */
  function Cx(re, im) { return { re: re, im: im || 0 }; }
  function add(a, b) { return Cx(a.re + b.re, a.im + b.im); }
  function mul(a, b) { return Cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re); }
  function inv(a) {
    var d = a.re * a.re + a.im * a.im;
    if (d === 0) return Cx(Infinity, 0);
    if (!isFinite(d)) return Cx(0, 0);
    return Cx(a.re / d, -a.im / d);
  }
  function div(a, b) { return mul(a, inv(b)); }
  function mag(a) { return Math.hypot(a.re, a.im); }
  function ang(a) { return Math.atan2(a.im, a.re) * 180 / Math.PI; }
  function pol(z, u) { var m = mag(z), p = scale(m); return f4(m / p[0]) + "∠" + deg(ang(z)) + " " + p[1] + u; }
  function polS(z) { var m = mag(z); return sh(m) + "∠" + deg(ang(z)); }
  function rect(z) {
    var re = Math.abs(z.re) > 1e-9 * mag(z) ? z.re : 0, im = Math.abs(z.im) > 1e-9 * mag(z) ? z.im : 0;
    if (!re && !im) return "0";
    var s = re ? sh(re) : "";
    if (im) s += (re ? (im > 0 ? " + " : " " + MINUS + " ") : (im > 0 ? "" : MINUS)) + "j" + sh(Math.abs(im));
    return s;
  }

  /* ---------- parts ---------- */
  var UNITS = {
    R: [["", "Ω", 1], ["k", "kΩ", 1e3], ["M", "MΩ", 1e6]],
    C: [["p", "pF", 1e-12], ["n", "nF", 1e-9], ["µ", "µF", 1e-6]],
    L: [["µ", "µH", 1e-6], ["m", "mH", 1e-3], ["", "H", 1]]
  };
  var BASE = { R: "Ω", C: "F", L: "H" };
  function val(n) {
    var u = UNITS[n.t].filter(function (x) { return x[0] === n.u; })[0] || UNITS[n.t][0];
    return parseFloat(n.v) * u[2];
  }
  function okv(x) { return isFinite(x) && x > 0; }
  function R(v, u) { return { t: "R", v: String(v), u: u || "" }; }
  function Cp(v, u) { return { t: "C", v: String(v), u: u }; }
  function L(v, u) { return { t: "L", v: String(v), u: u }; }
  function P() { return { t: "P", b: Array.prototype.slice.call(arguments) }; }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  var PRESETS = {
    ac: [
      { name: "RLC series", V: 24, f: 1000, items: [R(1, "k"), L(100, "m"), Cp(220, "n")] },
      { name: "RC parallel", V: 12, f: 1000, items: [P([R(2.2, "k")], [Cp(100, "n")])] },
      { name: "RL series", V: 240, f: 50, items: [R(100), L(500, "m")] },
      { name: "Tank circuit", V: 10, f: 1000, items: [R(100), P([L(10, "m")], [Cp(2.2, "µ")])] }
    ],
    r: [
      { name: "Series", V: 24, items: [R(1.2, "k"), R(5.6, "k"), R(3.3, "k")] },
      { name: "Parallel", V: 13, items: [P([R(820)], [R(2.2, "k")], [R(150)])] },
      { name: "Series-parallel", V: 10, items: [R(220), P([R(470)], [R(1, "k")]), R(100)] },
      { name: "Loaded divider", V: 12, items: [R(1, "k"), P([R(1, "k")], [R(1, "k")])] }
    ],
    c: [
      { name: "Series", V: 12, items: [Cp(10, "µ"), Cp(22, "µ"), Cp(47, "µ")] },
      { name: "Parallel", V: 12, items: [P([Cp(27, "µ")], [Cp(33, "µ")])] },
      { name: "Series-parallel", V: 12, items: [Cp(20, "µ"), P([Cp(10, "µ")], [Cp(30, "µ")])] }
    ]
  };

  Array.prototype.forEach.call(hosts, function (host, hi) { make(host, hi); });

  function make(host, hi) {
    var AC = host.getAttribute("data-cb") === "ac";
    var KEY = "dsj-circuit-" + (AC ? "ac" : "dc") + "-v1";
    var MAXP = 16;
    var state = load() || fresh(AC ? "ac" : "r", 0);
    var focusPath = null;

    function fresh(mode, i, keep) {
      var p = PRESETS[mode][i];
      return { mode: mode, V: keep ? keep.V : String(p.V), f: String(p.f || (keep && keep.f) || 50), rch: keep && keep.rch != null ? keep.rch : "10", items: clone(p.items) };
    }
    function goodList(list, mode) {
      return Array.isArray(list) && list.every(function (n) {
        if (!n || typeof n !== "object") return false;
        if (n.t === "P") return Array.isArray(n.b) && n.b.length >= 2 && n.b.every(function (b) { return b.length && goodList(b, mode); });
        var types = mode === "ac" ? "RLC" : mode === "c" ? "C" : "R";
        return types.indexOf(n.t) >= 0 && n.t.length === 1 && typeof n.v === "string" && UNITS[n.t].some(function (u) { return u[0] === n.u; });
      });
    }
    function load() {
      try {
        var s = JSON.parse(localStorage.getItem(KEY) || "null");
        if (s && (AC ? s.mode === "ac" : (s.mode === "r" || s.mode === "c")) && goodList(s.items, s.mode)) {
          return { mode: s.mode, V: String(s.V), f: String(s.f || 50), rch: String(s.rch == null ? "10" : s.rch), items: s.items };
        }
      } catch (e) {}
      return null;
    }
    function save() {
      try { localStorage.setItem(KEY, JSON.stringify(state, function (k, v) { return k.charAt(0) === "_" ? undefined : v; })); } catch (e) {}
    }

    /* ---------- tree helpers ---------- */
    function listAt(lp) {
      var list = state.items;
      if (lp === "") return list;
      var a = lp.split(".").map(Number);
      for (var k = 0; k < a.length; k += 2) list = list[a[k]].b[a[k + 1]];
      return list;
    }
    function at(ip) { var a = ip.split("."); var i = +a.pop(); return { list: listAt(a.join(".")), i: i }; }
    function nodeAt(ip) { var p = at(ip); return p.list[p.i]; }
    function norm(list) {
      var out = [];
      list.forEach(function (n) {
        if (n.t === "P") {
          n.b = n.b.map(norm).filter(function (b) { return b.length; });
          if (!n.b.length) return;
          if (n.b.length === 1) { Array.prototype.push.apply(out, n.b[0]); return; }
        }
        out.push(n);
      });
      return out;
    }
    function flat(list, out) {
      out = out || [];
      list.forEach(function (n) { if (n.t === "P") n.b.forEach(function (b) { flat(b, out); }); else out.push(n); });
      return out;
    }
    function nameAll() {
      var c = { R: 0, C: 0, L: 0 };
      flat(state.items).forEach(function (n) { n._name = n.t + (++c[n.t]); });
    }
    function newPart(t) {
      if (t === "R") return R(1, "k");
      if (t === "L") return L(10, "m");
      return AC ? Cp(100, "n") : Cp(10, "µ");
    }
    function types() {
      if (AC) return [["R", "Resistor"], ["L", "Inductor"], ["C", "Capacitor"]];
      return state.mode === "c" ? [["C", "Capacitor"]] : [["R", "Resistor"]];
    }

    /* ---------- page skeleton ---------- */
    var id = "cb" + hi;
    host.innerHTML =
      '<div class="cb-top"></div>' +
      '<div class="cb-draw" role="img" aria-label="Drawing of the circuit you have built"></div>' +
      '<div class="cb-cols">' +
      '<div class="cb-edit"><h4>Parts</h4><div class="cb-tree"></div></div>' +
      '<div class="cb-out" aria-live="polite"><h4>Results</h4><p class="cb-msg"></p><div class="xouts cb-tot"></div>' +
      '<div class="scroll"><table class="tbl num cb-tbl"></table></div>' +
      '<details class="work cb-work"><summary>Show working</summary><ol class="steps"></ol></details></div>' +
      "</div>";
    var el = {
      top: host.querySelector(".cb-top"), draw: host.querySelector(".cb-draw"), tree: host.querySelector(".cb-tree"),
      msg: host.querySelector(".cb-msg"), tot: host.querySelector(".cb-tot"), tbl: host.querySelector(".cb-tbl"),
      work: host.querySelector(".cb-work"), steps: host.querySelector(".cb-work .steps")
    };

    function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }
    function field(k, label) {
      return '<label class="cb-field" for="' + id + "-" + k + '">' + label + '<input class="cb-in" id="' + id + "-" + k + '" data-k="' + k +
        '" type="number" inputmode="decimal" step="any" min="0" value="' + esc(state[k]) + '"></label>';
    }
    function renderTop() {
      var h = "";
      if (!AC) {
        h += '<div class="cb-seg" role="group" aria-label="What to build">' +
          '<button type="button" data-mode="r" aria-pressed="' + (state.mode === "r") + '">Resistors</button>' +
          '<button type="button" data-mode="c" aria-pressed="' + (state.mode === "c") + '">Capacitors</button></div>';
      }
      h += '<div class="cb-supply">' + field("V", AC ? "Supply (V rms)" : "Supply (V)") + (AC ? field("f", "Frequency (Hz)") : "") +
        (state.mode === "c" ? field("rch", "Charging resistor (kΩ)") : "") + "</div>";
      h += '<div class="cb-presets"><span>Start from</span>' + PRESETS[state.mode].map(function (p, i) {
        return '<button type="button" class="cb-chip" data-act="preset" data-i="' + i + '">' + p.name + "</button>";
      }).join("") + '<button type="button" class="cb-chip" data-act="clear">Clear</button></div>';
      el.top.innerHTML = h;
    }

    function renderTree() {
      nameAll();
      var full = flat(state.items).length >= MAXP;
      function adds(lp, depth) {
        var dis = full ? " disabled" : "";
        var h = '<div class="cb-adds">' + types().map(function (t) {
          return '<button type="button" class="cb-add" data-act="add" data-t="' + t[0] + '" data-list="' + lp + '"' + dis + ">+ " + t[1] + "</button>";
        }).join("");
        if (depth < 2) h += '<button type="button" class="cb-add" data-act="addp" data-list="' + lp + '"' + dis + ">+ Parallel group</button>";
        return h + "</div>";
      }
      function list(arr, lp, depth) {
        var h = '<div class="cb-list">';
        arr.forEach(function (n, i) {
          var ip = lp === "" ? String(i) : lp + "." + i;
          if (n.t === "P") {
            h += '<div class="cb-par"><div class="cb-par-head"><span>Parallel group</span><button type="button" class="cb-link" data-act="del" data-path="' + ip + '">Remove group</button></div>';
            n.b.forEach(function (br, bi) {
              var bp = ip + "." + bi;
              h += '<div class="cb-branch"><div class="cb-par-head"><span class="cb-blab">Branch ' + (bi + 1) + "</span>" +
                (n.b.length > 2 ? '<button type="button" class="cb-link" data-act="delb" data-path="' + bp + '">Remove branch</button>' : "") +
                "</div>" + list(br, bp, depth + 1) + "</div>";
            });
            h += '<div class="cb-adds"><button type="button" class="cb-add" data-act="addb" data-path="' + ip + '"' + (full ? " disabled" : "") + ">+ Branch</button></div></div>";
          } else {
            var opts = UNITS[n.t].map(function (u) { return '<option value="' + u[0] + '"' + (u[0] === n.u ? " selected" : "") + ">" + u[1] + "</option>"; }).join("");
            h += '<div class="cb-part cb-t-' + n.t + '"><span class="cb-name">' + n._name + "</span>" +
              '<input class="cb-v" type="number" inputmode="decimal" step="any" min="0" value="' + esc(n.v) + '" data-path="' + ip + '" aria-label="' + n._name + ' value">' +
              '<select class="cb-u" data-path="' + ip + '" aria-label="' + n._name + ' unit">' + opts + "</select>" +
              '<button type="button" class="cb-del" data-act="del" data-path="' + ip + '" aria-label="Remove ' + n._name + '">×</button></div>';
          }
        });
        return h + adds(lp, depth) + "</div>";
      }
      el.tree.innerHTML = '<p class="cb-hint">Parts in the same list are in series. A parallel group puts its branches side by side, and each branch can hold parts in series.</p>' +
        '<div class="cb-main"><span class="cb-blab">Main loop (in series with the supply)</span>' + list(state.items, "", 0) + "</div>";
      if (focusPath) {
        var inp = host.querySelector('input.cb-v[data-path="' + focusPath + '"]');
        if (inp) { inp.focus({ preventScroll: true }); inp.select(); }
        focusPath = null;
      }
    }

    /* ---------- events ---------- */
    host.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || !host.contains(b)) return;
      var act = b.getAttribute("data-act"), mode = b.getAttribute("data-mode");
      if (mode) {
        if (mode === state.mode) return;
        state = fresh(mode, 0, state);
        renderTop();
      } else if (act === "preset") {
        state = fresh(state.mode, +b.getAttribute("data-i"));
        renderTop();
      } else if (act === "clear") {
        state.items = [];
      } else if (act === "add" || act === "addp") {
        var lp = b.getAttribute("data-list"), list = listAt(lp);
        if (act === "add") list.push(newPart(b.getAttribute("data-t")));
        else {
          var t = types();
          list.push(P([newPart(t[0][0])], [newPart(t[t.length - 1][0])]));
        }
        if (act === "add") focusPath = (lp === "" ? "" : lp + ".") + (list.length - 1);
      } else if (act === "del") {
        var p = at(b.getAttribute("data-path"));
        p.list.splice(p.i, 1);
        state.items = norm(state.items);
      } else if (act === "addb") {
        var g = nodeAt(b.getAttribute("data-path"));
        g.b.push([newPart(types()[0][0])]);
        focusPath = b.getAttribute("data-path") + "." + (g.b.length - 1) + ".0";
      } else if (act === "delb") {
        var a = b.getAttribute("data-path").split("."), bi = +a.pop();
        nodeAt(a.join(".")).b.splice(bi, 1);
        state.items = norm(state.items);
      } else return;
      renderTree();
      update();
    });
    host.addEventListener("input", function (e) {
      var t = e.target;
      if (t.matches("input.cb-v")) nodeAt(t.getAttribute("data-path")).v = t.value;
      else if (t.matches("input.cb-in")) state[t.getAttribute("data-k")] = t.value;
      else return;
      update();
    });
    host.addEventListener("change", function (e) {
      var t = e.target;
      if (!t.matches("select.cb-u")) return;
      nodeAt(t.getAttribute("data-path")).u = t.value;
      update();
    });

    /* ---------- maths ---------- */
    function zPart(n) {
      var x = val(n);
      if (state.mode === "c") return Cx(1 / x, 0);   /* capacitors on DC: 1/C adds in series, like resistance */
      if (n.t === "R") return Cx(x, 0);
      var w = 2 * Math.PI * parseFloat(state.f);
      if (n.t === "L") return Cx(0, w * x);
      return Cx(0, -1 / (w * x));
    }
    function zList(list) {
      var z = Cx(0, 0);
      list.forEach(function (n) {
        if (n.t === "P") {
          var y = Cx(0, 0);
          n.b.forEach(function (br) { y = add(y, inv(zList(br))); });
          n._z = inv(y);
        } else n._z = zPart(n);
        z = add(z, n._z);
      });
      list._z = z;
      return z;
    }
    function solve(list, I) {
      list._I = I;
      list.forEach(function (n) {
        n._I = I;
        n._V = mul(I, n._z);
        if (n.t === "P") n.b.forEach(function (br) { br._V = n._V; solve(br, div(n._V, br._z)); });
      });
    }

    /* ---------- labels for the working ---------- */
    function sj() { return state.mode === "c" ? " – " : " + "; }
    function lab(n) { return n.t === "P" ? n.b.map(blab).join(" ∥ ") : n._name; }
    function single(br) { return br.length === 1 && br[0].t !== "P"; }
    function blab(br) { return single(br) ? br[0]._name : "(" + (br.length === 1 ? lab(br[0]) : br.map(slab).join(sj())) + ")"; }
    function slab(n) { return n.t === "P" ? "(" + lab(n) + ")" : n._name; }
    function listLab(list) { return list.map(slab).join(sj()); }
    function S(eq, sub, res) { return '<li><span class="eq">' + eq + '</span><span class="sub">' + sub + '</span><b class="res">' + res + "</b></li>"; }
    function N(eq, note, res) { return '<li><span class="eq">' + eq + '</span><span class="sub note">' + note + '</span><b class="res">' + res + "</b></li>"; }
    function T(text) { return '<li class="t">' + text + "</li>"; }
    function X(n) { return n.t === "R" ? n._name : "X" + n._name; }   /* R1, XL1, XC1 */

    /* ---------- results ---------- */
    function card(a, b) { return '<div class="xo"><span>' + a + "</span><b>" + b + "</b></div>"; }
    function table(head, rows, foot) {
      function tr(r, tag) { return "<tr>" + r.map(function (c) { return "<" + tag + ">" + c + "</" + tag + ">"; }).join("") + "</tr>"; }
      return "<thead>" + tr(head, "th") + "</thead><tbody>" + rows.map(function (r) { return tr(r, "td"); }).join("") + "</tbody>" + (foot ? "<tfoot>" + tr(foot, "td") + "</tfoot>" : "");
    }
    function stop(msg) {
      el.msg.textContent = msg;
      el.tot.innerHTML = ""; el.tbl.innerHTML = ""; el.steps.innerHTML = "";
      el.work.hidden = true;
    }

    function update() {
      save();
      nameAll();
      var parts = flat(state.items);
      Array.prototype.forEach.call(host.querySelectorAll("input.cb-v"), function (i) { i.classList.toggle("bad", !okv(parseFloat(i.value))); });
      Array.prototype.forEach.call(host.querySelectorAll("input.cb-in"), function (i) {
        var k = i.getAttribute("data-k"), v = parseFloat(i.value);
        i.classList.toggle("bad", k === "rch" ? (i.value !== "" && !(v >= 0)) : !okv(v));
      });
      el.draw.innerHTML = drawing(parts);
      var V = parseFloat(state.V);
      if (!parts.length) return stop("Add a part to see the results.");
      if (!parts.every(function (n) { return okv(val(n)); })) return stop("Give every part a value above zero.");
      if (!okv(V)) return stop("Enter a supply voltage above zero.");
      if (AC && !okv(parseFloat(state.f))) return stop("Enter a frequency above zero.");
      var ZT = zList(state.items);
      if (!isFinite(mag(ZT))) return stop("At this frequency a parallel L and C cancel each other out exactly (resonance), so no current flows in the main loop. Change the frequency slightly.");
      if (mag(ZT) < 1e-9) return stop("At this frequency the impedance is zero (series resonance with no resistance), so the current would be unlimited. Add a resistor or change the frequency.");
      var IT = div(Cx(V, 0), ZT);
      solve(state.items, IT);
      el.msg.textContent = "";
      el.work.hidden = false;
      if (AC) resultsAC(parts, V, ZT, IT);
      else if (state.mode === "c") resultsC(parts, V, ZT);
      else resultsR(parts, V, ZT, IT);
    }

    /* DC resistors */
    function resultsR(parts, V, ZT, IT) {
      var RT = ZT.re, I = IT.re;
      el.tot.innerHTML = card("RT", eng(RT, "Ω")) + card("IT", eng(I, "A")) + card("PT = VT × IT", eng(V * I, "W")) + card("VT", eng(V, "V"));
      el.tbl.innerHTML = table(["Part", "Value", "Voltage", "Current", "Power"], parts.map(function (n) {
        var v = Math.abs(n._V.re), i = Math.abs(n._I.re);
        return [n._name, eng(val(n), "Ω"), eng(v, "V"), eng(i, "A"), eng(v * i, "W")];
      }), ["Total", eng(RT, "Ω"), eng(V, "V"), eng(I, "A"), eng(V * I, "W")]);
      var st = [];
      reduceR(state.items, true, st);
      st.push(S("IT = VT ÷ RT", "= " + sh(V) + " V ÷ " + eng(RT, "Ω"), "= " + eng(I, "A")));
      downR(state.items, "IT", "VT", st);
      st.push(S("PT = VT × IT", "= " + sh(V) + " V × " + eng(I, "A"), "= " + eng(V * I, "W")));
      el.steps.innerHTML = st.join("");
    }
    function reduceR(list, isRoot, st) {
      list.forEach(function (n) {
        if (n.t !== "P") return;
        n.b.forEach(function (br) { reduceR(br, false, st); });
        var eq = (isRoot && list.length === 1 ? "RT = " : "") + lab(n);
        st.push(S(eq, "= (" + n.b.map(function (br) { return sh(br._z.re) + "⁻¹"; }).join(" + ") + ")⁻¹", "= " + eng(n._z.re, "Ω")));
      });
      if (list.length > 1) st.push(S((isRoot ? "RT = " : "") + listLab(list), "= " + list.map(function (n) { return sh(n._z.re); }).join(" + "), "= " + eng(list._z.re, "Ω")));
      else if (isRoot && list[0].t !== "P") st.push(N("RT = " + list[0]._name, "only one resistor", "= " + eng(list._z.re, "Ω")));
    }
    function downR(list, Il, Vl, st) {
      list.forEach(function (n) {
        var I = n._I.re, V = n._V.re;
        if (n.t !== "P") {
          if (list.length === 1) st.push(N("V" + n._name + " = " + Vl, "it is the only part here, so it has all of that voltage", "= " + eng(V, "V")));
          else st.push(S("V" + n._name + " = " + Il + " × " + n._name, "= " + eng(I, "A") + " × " + eng(n._z.re, "Ω"), "= " + eng(V, "V")));
          return;
        }
        var vl = list.length === 1 ? Vl : "V(" + lab(n) + ")";
        if (list.length > 1) st.push(S(vl + " = " + Il + " × (" + lab(n) + ")", "= " + eng(I, "A") + " × " + eng(n._z.re, "Ω"), "= " + eng(V, "V")));
        n.b.forEach(function (br) {
          var il = "I" + blab(br);
          st.push(S(il + " = " + vl + " ÷ " + blab(br), "= " + eng(V, "V") + " ÷ " + eng(br._z.re, "Ω"), "= " + eng(br._I.re, "A")));
          if (!single(br)) downR(br, il, vl, st);
        });
      });
    }

    /* DC capacitors: the maths runs on 1/C, so the "current" is the charge Q */
    function resultsC(parts, V, ZT) {
      var CT = 1 / ZT.re, QT = V * CT, Rch = parseFloat(state.rch) * 1e3;
      var h = card("CT", eng(CT, "F")) + card("QT = CT × VT", eng(QT, "C")) + card("VT", eng(V, "V"));
      if (Rch > 0) h += card("τ = R × CT", eng(Rch * CT, "s")) + card("Full charge = 5τ", eng(5 * Rch * CT, "s"));
      el.tot.innerHTML = h;
      el.tbl.innerHTML = table(["Part", "Value", "Voltage", "Charge"], parts.map(function (n) {
        return [n._name, eng(val(n), "F"), eng(Math.abs(n._V.re), "V"), eng(Math.abs(n._I.re), "C")];
      }), ["Total", eng(CT, "F"), eng(V, "V"), eng(QT, "C")]);
      var st = [T("In these labels, – means in series and ∥ means in parallel.")];
      reduceC(state.items, true, st);
      st.push(S("QT = CT × VT", "= " + eng(CT, "F") + " × " + sh(V) + " V", "= " + eng(QT, "C")));
      downC(state.items, "QT", "VT", st);
      if (Rch > 0) {
        st.push(S("τ = R × CT", "= " + eng(Rch, "Ω") + " × " + eng(CT, "F"), "= " + eng(Rch * CT, "s")));
        st.push(S("Full charge = 5τ", "= 5 × " + eng(Rch * CT, "s"), "= " + eng(5 * Rch * CT, "s")));
      }
      el.steps.innerHTML = st.join("");
    }
    function capOf(z) { return 1 / z.re; }
    function reduceC(list, isRoot, st) {
      list.forEach(function (n) {
        if (n.t !== "P") return;
        n.b.forEach(function (br) { reduceC(br, false, st); });
        var eq = (isRoot && list.length === 1 ? "CT = " : "") + lab(n);
        st.push(S(eq, "= " + n.b.map(function (br) { return sh(capOf(br._z)); }).join(" + "), "= " + eng(capOf(n._z), "F")));
      });
      if (list.length > 1) st.push(S((isRoot ? "CT = " : "") + listLab(list), "= (" + list.map(function (n) { return sh(capOf(n._z)) + "⁻¹"; }).join(" + ") + ")⁻¹", "= " + eng(capOf(list._z), "F")));
      else if (isRoot && list[0].t !== "P") st.push(N("CT = " + list[0]._name, "only one capacitor", "= " + eng(capOf(list._z), "F")));
    }
    function downC(list, Ql, Vl, st) {
      list.forEach(function (n) {
        var Q = n._I.re, V = n._V.re;
        if (n.t !== "P") {
          if (list.length === 1) st.push(N("V" + n._name + " = " + Vl, "it is the only part here, so it has all of that voltage", "= " + eng(V, "V")));
          else st.push(S("V" + n._name + " = " + Ql + " ÷ " + n._name, "= " + eng(Q, "C") + " ÷ " + eng(capOf(n._z), "F"), "= " + eng(V, "V")));
          return;
        }
        var vl = list.length === 1 ? Vl : "V(" + lab(n) + ")";
        if (list.length > 1) st.push(S(vl + " = " + Ql + " ÷ (" + lab(n) + ")", "= " + eng(Q, "C") + " ÷ " + eng(capOf(n._z), "F"), "= " + eng(V, "V")));
        n.b.forEach(function (br) {
          var ql = "Q" + blab(br);
          st.push(S(ql + " = " + vl + " × " + blab(br), "= " + eng(V, "V") + " × " + eng(capOf(br._z), "F"), "= " + eng(br._I.re, "C")));
          if (!single(br)) downC(br, ql, vl, st);
        });
      });
    }

    /* AC */
    function kindOf(th) {
      var a = deg(Math.abs(th));
      if (Math.abs(th) < 0.005) return "Resistive: the current is in phase with the voltage.";
      return th > 0 ? "Inductive: the current lags the voltage by " + a + "." : "Capacitive: the current leads the voltage by " + a + ".";
    }
    function resultsAC(parts, V, ZT, IT) {
      var f = parseFloat(state.f), w = 2 * Math.PI * f;
      var th = ang(ZT), I = mag(IT), Sva = V * I, pf = Math.cos(th * Math.PI / 180), sn = Math.abs(Math.sin(th * Math.PI / 180));
      if (pf < 1e-9) pf = 0;
      if (sn < 1e-9) sn = 0;
      var lag = Math.abs(th) < 0.005 ? "" : th > 0 ? " lagging" : " leading";
      var Ls = parts.filter(function (n) { return n.t === "L"; }), Cs = parts.filter(function (n) { return n.t === "C"; });
      var h = card("ZT", pol(ZT, "Ω")) + card("IT", eng(I, "A")) + card("Phase angle θ", deg(Math.abs(th))) + card("Power factor", f4(pf) + lag) +
        card("True power P", eng(Sva * pf, "W")) + card("Reactive power Q", eng(Sva * sn, "VAR")) + card("Apparent power S", eng(Sva, "VA"));
      if (Ls.length === 1 && Cs.length === 1) h += card("Resonant f0", eng(1 / (2 * Math.PI * Math.sqrt(val(Ls[0]) * val(Cs[0]))), "Hz"));
      el.tot.innerHTML = h + '<p class="xk">' + kindOf(th) + "</p>";
      el.tbl.innerHTML = table(["Part", "Value", "R or X", "Voltage", "Current", "Power"], parts.map(function (n) {
        var x = n.t === "R" ? n._z.re : Math.abs(n._z.im), i = mag(n._I);
        return [n._name, eng(val(n), BASE[n.t]), (n.t === "R" ? "R " : "X ") + eng(x, "Ω"), eng(mag(n._V), "V"), eng(i, "A"), eng(i * i * x, n.t === "R" ? "W" : "VAR")];
      }), ["Total", "", "Z " + eng(mag(ZT), "Ω"), eng(V, "V"), eng(I, "A"), eng(Sva, "VA")]);

      var st = [];
      parts.forEach(function (n) {
        if (n.t === "L") st.push(S("X" + n._name + " = 2πf" + n._name, "= 2π × " + eng(f, "Hz") + " × " + eng(val(n), "H"), "= " + eng(n._z.im, "Ω")));
        if (n.t === "C") st.push(S("X" + n._name + " = 1 ÷ (2πf" + n._name + ")", "= 1 ÷ (2π × " + eng(f, "Hz") + " × " + eng(val(n), "F") + ")", "= " + eng(-n._z.im, "Ω")));
      });
      var items = state.items;
      var series = items.every(function (n) { return n.t !== "P"; });
      var parallel = items.length === 1 && items[0].t === "P" && items[0].b.every(single);
      if (series) acSeries(parts, V, st);
      else if (parallel) acParallel(items[0].b.map(function (b) { return b[0]; }), V, st);
      else acMixed(V, ZT, IT, st);
      st.push(S("S = VT × IT", "= " + sh(V) + " V × " + eng(I, "A"), "= " + eng(Sva, "VA")));
      st.push(S("PF = cos θ", "= cos(" + deg(Math.abs(th)) + ")", "= " + f4(pf) + lag));
      st.push(S("P = S × cos θ", "= " + eng(Sva, "VA") + " × " + f4(pf), "= " + eng(Sva * pf, "W")));
      st.push(S("Q = S × sin θ", "= " + eng(Sva, "VA") + " × sin(" + deg(Math.abs(th)) + ")", "= " + eng(Sva * sn, "VAR")));
      el.steps.innerHTML = st.join("");
    }
    function sum(st, sym, list, get, unit) {
      var t = 0;
      list.forEach(function (n) { t += get(n); });
      if (list.length > 1) st.push(S(sym + " = " + list.map(function (n) { return sym + n._name.slice(1); }).join(" + "), "= " + list.map(function (n) { return sh(get(n)); }).join(" + "), "= " + eng(t, unit)));
      return t;
    }
    function acSeries(parts, V, st) {
      function of(t) { return parts.filter(function (n) { return n.t === t; }); }
      var rs = of("R"), ls = of("L"), cs = of("C");
      var Rt = sum(st, "R", rs, function (n) { return n._z.re; }, "Ω");
      var XL = sum(st, "XL", ls, function (n) { return n._z.im; }, "Ω");
      var XC = sum(st, "XC", cs, function (n) { return -n._z.im; }, "Ω");
      var hr = rs.length > 0, hl = ls.length > 0, hc = cs.length > 0, Z, Xn = XL - XC;
      var eq, sub, k = common([Rt, XL, XC], "Ω"), n = k.n, u = " " + k.u;
      if (hr && hl && hc) { eq = "Z = √(R² + (XL − XC)²)"; sub = "= √(" + n(Rt) + "² + (" + n(XL) + " − " + n(XC) + ")²)" + u; }
      else if (hr && hl) { eq = "Z = √(R² + XL²)"; sub = "= √(" + n(Rt) + "² + " + n(XL) + "²)" + u; }
      else if (hr && hc) { eq = "Z = √(R² + XC²)"; sub = "= √(" + n(Rt) + "² + " + n(XC) + "²)" + u; }
      else if (hr) { eq = "Z = R"; sub = ""; }
      else if (hl && hc) { eq = "Z = |XL − XC|"; sub = "= |" + n(XL) + " − " + n(XC) + "|" + u; }
      else if (hl) { eq = "Z = XL"; sub = ""; }
      else { eq = "Z = XC"; sub = ""; }
      Z = Math.hypot(Rt, Xn);
      st.push(S(eq, sub, "= " + eng(Z, "Ω")));
      var th = Math.atan2(Xn, Rt) * 180 / Math.PI;
      if (!hr) st.push(N("θ", "no resistance, so the circuit is purely reactive", "= " + deg(th)));
      else if (!hl && !hc) st.push(N("θ", "only resistance, so V and I are in phase", "= 0°"));
      else if (hl && hc) st.push(S("θ = tan⁻¹((XL − XC) ÷ R)", "= tan⁻¹(" + n(Xn) + " ÷ " + n(Rt) + ")", "= " + deg(th)));
      else if (hl) st.push(S("θ = tan⁻¹(XL ÷ R)", "= tan⁻¹(" + n(XL) + " ÷ " + n(Rt) + ")", "= " + deg(th)));
      else st.push(S("θ = −tan⁻¹(XC ÷ R)", "= −tan⁻¹(" + n(XC) + " ÷ " + n(Rt) + ")", "= " + deg(th)));
      st.push(T(kindOf(th)));
      var I = V / Z;
      st.push(S("IT = VT ÷ Z", "= " + sh(V) + " V ÷ " + eng(Z, "Ω"), "= " + eng(I, "A")));
      parts.forEach(function (n) {
        var x = n.t === "R" ? n._z.re : Math.abs(n._z.im);
        st.push(S("V" + n._name + " = IT × " + X(n), "= " + eng(I, "A") + " × " + eng(x, "Ω"), "= " + eng(I * x, "V")));
      });
    }
    function acParallel(parts, V, st) {
      parts.forEach(function (n) {
        var x = n.t === "R" ? n._z.re : Math.abs(n._z.im);
        st.push(S("I" + n._name + " = VT ÷ " + X(n), "= " + sh(V) + " V ÷ " + eng(x, "Ω"), "= " + eng(V / x, "A")));
      });
      function of(t) { return parts.filter(function (n) { return n.t === t; }); }
      var rs = of("R"), ls = of("L"), cs = of("C");
      var IR = sum(st, "IR", rs, function (n) { return V / n._z.re; }, "A");
      var IL = sum(st, "IL", ls, function (n) { return V / n._z.im; }, "A");
      var IC = sum(st, "IC", cs, function (n) { return -V / n._z.im; }, "A");
      var hr = rs.length > 0, hl = ls.length > 0, hc = cs.length > 0, Ix = IC - IL, eq, sub, k = common([IR, IL, IC], "A"), n = k.n, u = " " + k.u;
      if (hr && hl && hc) { eq = "IT = √(IR² + (IC − IL)²)"; sub = "= √(" + n(IR) + "² + (" + n(IC) + " − " + n(IL) + ")²)" + u; }
      else if (hr && hl) { eq = "IT = √(IR² + IL²)"; sub = "= √(" + n(IR) + "² + " + n(IL) + "²)" + u; }
      else if (hr && hc) { eq = "IT = √(IR² + IC²)"; sub = "= √(" + n(IR) + "² + " + n(IC) + "²)" + u; }
      else if (hr) { eq = "IT = IR"; sub = ""; }
      else if (hl && hc) { eq = "IT = |IC − IL|"; sub = "= |" + n(IC) + " − " + n(IL) + "|" + u; }
      else if (hl) { eq = "IT = IL"; sub = ""; }
      else { eq = "IT = IC"; sub = ""; }
      var I = Math.hypot(IR, Ix);
      st.push(S(eq, sub, "= " + eng(I, "A")));
      var th = Math.atan2(Ix, IR) * 180 / Math.PI;   /* angle of the current: + leads */
      if (!hr) st.push(N("θ", "no resistance, so the current is 90° from the voltage", "= " + deg(Math.abs(th))));
      else if (!hl && !hc) st.push(N("θ", "only resistance, so V and I are in phase", "= 0°"));
      else if (hl && hc) st.push(S("θ = tan⁻¹((IC − IL) ÷ IR)", "= tan⁻¹(" + n(Ix) + " ÷ " + n(IR) + ")", "= " + deg(th)));
      else if (hl) st.push(S("θ = −tan⁻¹(IL ÷ IR)", "= −tan⁻¹(" + n(IL) + " ÷ " + n(IR) + ")", "= " + deg(th)));
      else st.push(S("θ = tan⁻¹(IC ÷ IR)", "= tan⁻¹(" + n(IC) + " ÷ " + n(IR) + ")", "= " + deg(th)));
      st.push(T(kindOf(-th)));
      st.push(S("Z = VT ÷ IT", "= " + sh(V) + " V ÷ " + eng(I, "A"), "= " + eng(V / I, "Ω")));
    }
    function acMixed(V, ZT, IT, st) {
      st.push(T("This circuit mixes series and parallel groups, so the working uses complex numbers: a + jb (rectangular) and |Z|∠θ (polar). Add impedances in series, and use (Z1⁻¹ + Z2⁻¹)⁻¹ in parallel."));
      reduceZ(state.items, true, st);
      st.push(S("IT = VT ÷ ZT", "= (" + sh(V) + "∠0° V) ÷ (" + pol(ZT, "Ω") + ")", "= " + pol(IT, "A")));
      st.push(T(kindOf(ang(ZT))));
      downZ(state.items, "IT", "VT", st);
    }
    function zl(n) { return n.t === "R" ? n._name : n.t === "L" ? "jX" + n._name : MINUS + "jX" + n._name; }
    function reduceZ(list, isRoot, st) {
      list.forEach(function (n) {
        if (n.t !== "P") return;
        n.b.forEach(function (br) { reduceZ(br, false, st); });
        var eq = (isRoot && list.length === 1 ? "ZT = " : "") + lab(n);
        st.push(S(eq, "= (" + n.b.map(function (br) { return polS(br._z) + "⁻¹"; }).join(" + ") + ")⁻¹", "= " + pol(n._z, "Ω")));
      });
      if (list.length > 1) {
        var eq2 = (isRoot ? "ZT" : listLab(list)) + " = " + list.map(function (n) { return n.t === "P" ? "(" + lab(n) + ")" : zl(n); }).join(" + ");
        st.push(S(eq2, "= " + rect(list._z), "= " + pol(list._z, "Ω")));
      }
    }
    function zs(n) { return n.t === "R" ? eng(n._z.re, "Ω") : pol(n._z, "Ω"); }
    function downZ(list, Il, Vl, st) {
      list.forEach(function (n) {
        if (n.t !== "P") {
          if (list.length === 1) st.push(N("V" + n._name + " = " + Vl, "it is the only part here, so it has all of that voltage", "= " + pol(n._V, "V")));
          else st.push(S("V" + n._name + " = " + Il + " × " + zl(n), "= " + pol(n._I, "A") + " × " + zs(n), "= " + pol(n._V, "V")));
          return;
        }
        var vl = list.length === 1 ? Vl : "V(" + lab(n) + ")";
        if (list.length > 1) st.push(S(vl + " = " + Il + " × (" + lab(n) + ")", "= " + pol(n._I, "A") + " × " + pol(n._z, "Ω"), "= " + pol(n._V, "V")));
        n.b.forEach(function (br) {
          var il = "I" + blab(br), by = single(br) ? zl(br[0]) : blab(br);
          if (by.charAt(0) === MINUS) by = "(" + by + ")";
          st.push(S(il + " = " + vl + " ÷ " + by, "= (" + pol(br._V, "V") + ") ÷ (" + (single(br) ? zs(br[0]) : pol(br._z, "Ω")) + ")", "= " + pol(br._I, "A")));
          if (!single(br)) downZ(br, il, vl, st);
        });
      });
    }

    /* ---------- drawing ---------- */
    var INK = "#1a2130", RF = "#dae3f3", RL = "#4472c4";
    var CW = 100, UP = 52, DN = 24, PAD = 24, GAP = 12;
    function drawing(parts) {
      var g = [], t = [], dots = [];
      function line(x1, y1, x2, y2) { g.push('<path d="M' + x1 + " " + y1 + " L" + x2 + " " + y2 + '"/>'); }
      function text(x, y, s, o) {
        o = o || {};
        t.push('<text x="' + x + '" y="' + y + '" text-anchor="' + (o.a || "middle") + '"' + (o.b ? ' font-weight="bold"' : "") + ' font-size="' + (o.s || 14) + '">' + s + "</text>");
      }
      function layList(list) {
        var w = 0, up = UP, dn = DN;
        list.forEach(function (n) { var b = layNode(n); w += b.w; up = Math.max(up, b.up); dn = Math.max(dn, b.dn); });
        return (list._L = { w: w, up: up, dn: dn });
      }
      function layNode(n) {
        if (n.t !== "P") return (n._L = { w: CW, up: UP, dn: DN });
        var bs = n.b.map(layList), mw = 0, offs = [0];
        bs.forEach(function (b) { mw = Math.max(mw, b.w); });
        for (var k = 1; k < bs.length; k++) offs[k] = offs[k - 1] + bs[k - 1].dn + bs[k].up + GAP;
        return (n._L = { w: mw + 2 * PAD, up: bs[0].up, dn: offs[offs.length - 1] + bs[bs.length - 1].dn, offs: offs });
      }
      function drawList(list, x, y) { list.forEach(function (n) { drawNode(n, x, y); x += n._L.w; }); }
      function drawNode(n, x, y) {
        if (n.t !== "P") return drawPart(n, x, y);
        var Lo = n._L, xl = x + 10, xr = x + Lo.w - 10, last = Lo.offs[Lo.offs.length - 1];
        line(x, y, xl, y); line(xr, y, x + Lo.w, y);
        line(xl, y, xl, y + last); line(xr, y, xr, y + last);
        n.b.forEach(function (br, k) {
          var yb = y + Lo.offs[k];
          line(xl, yb, x + PAD, yb);
          drawList(br, x + PAD, yb);
          line(x + PAD + br._L.w, yb, xr, yb);
          if (k < n.b.length - 1) dots.push([xl, yb], [xr, yb]);
        });
      }
      function drawPart(n, x, y) {
        var cx = x + CW / 2;
        if (n.t === "R") {
          line(x, y, cx - 30, y); line(cx + 30, y, x + CW, y);
          t.push('<rect x="' + (cx - 30) + '" y="' + (y - 10) + '" width="60" height="20" fill="' + RF + '" stroke="' + RL + '" stroke-width="1.6"/>');
        } else if (n.t === "C") {
          line(x, y, cx - 5, y); line(cx + 5, y, x + CW, y);
          g.push('<path d="M' + (cx - 5) + " " + (y - 17) + " V" + (y + 17) + " M" + (cx + 5) + " " + (y - 17) + " V" + (y + 17) + '" stroke-width="2.8"/>');
        } else {
          line(x, y, cx - 28, y); line(cx + 28, y, x + CW, y);
          g.push('<path d="M' + (cx - 28) + " " + y + ' a7 7 0 0 1 14 0 a7 7 0 0 1 14 0 a7 7 0 0 1 14 0 a7 7 0 0 1 14 0"/>');
        }
        var v = val(n);
        text(cx, y - 40, n._name, { b: true });
        text(cx, y - 24, okv(v) ? eng(v, BASE[n.t]) : "?", { s: 13 });
      }
      var root = state.items, Lr = layList(root);
      var xs = 92, x0 = xs + 34, W = Math.max(Lr.w, 140);
      var yT = Math.max(Lr.up, UP) + 12, yB = yT + Math.max(Lr.dn, DN) + 38;
      if (yB - yT < 116) yB = yT + 116;
      var xR = x0 + W + 26, ym = (yT + yB) / 2;
      line(xs, yT, x0, yT);
      if (root.length) { drawList(root, x0, yT); line(x0 + Lr.w, yT, x0 + W, yT); }
      else text(x0 + W / 2, yT + 5, "Add a part", { s: 14 });
      line(root.length ? x0 + W : x0 + W - 10, yT, xR, yT);
      line(xR, yT, xR, yB); line(xR, yB, xs, yB);
      var V = parseFloat(state.V), vs = okv(V) ? eng(V, "V") : "? V";
      if (AC) {
        line(xs, yT, xs, ym - 20); line(xs, ym + 20, xs, yB);
        g.push('<circle cx="' + xs + '" cy="' + ym + '" r="20"/><path d="M' + (xs - 12) + " " + ym + ' q6 -15 12 0 t12 0"/>');
        var f = parseFloat(state.f);
        text(xs - 30, ym - 3, vs, { a: "end", b: true });
        text(xs - 30, ym + 15, okv(f) ? eng(f, "Hz") : "? Hz", { a: "end", s: 13 });
      } else {
        line(xs, yT, xs, ym - 6); line(xs, ym + 6, xs, yB);
        g.push('<path d="M' + (xs - 20) + " " + (ym - 6) + " H" + (xs + 20) + '"/><path d="M' + (xs - 10) + " " + (ym + 6) + " H" + (xs + 10) + '" stroke-width="5"/>');
        text(xs + 26, ym - 10, "+", { s: 15 });
        text(xs - 30, ym + 5, vs, { a: "end", b: true });
      }
      var Wd = xR + 22, Hd = yB + 16;
      var d = dots.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.6" fill="' + INK + '"/>'; }).join("");
      var label = "Circuit drawing: " + vs + " supply" + (parts.length ? " with " + parts.map(function (n) { return n._name + " " + (okv(val(n)) ? eng(val(n), BASE[n.t]) : ""); }).join(", ") : ", no parts yet");
      el.draw.setAttribute("aria-label", label);
      return '<svg viewBox="0 0 ' + Wd + " " + Hd + '" width="' + Wd + '" height="' + Hd + '" style="min-width:' + Math.min(Wd, 520) + 'px" aria-hidden="true">' +
        '<rect width="' + Wd + '" height="' + Hd + '" fill="#ffffff"/>' +
        '<g fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + g.join("") + "</g>" +
        '<g font-family="Helvetica, Arial, sans-serif" fill="' + INK + '">' + t.join("") + d + "</g></svg>";
    }

    renderTop();
    renderTree();
    update();
  }
})();

/* Stacked fractions: turns "a ÷ b" (and "a/b" inside a formula) into a with b underneath it.
   Runs on the whole page when it loads and on anything added later (quiz cards, calculator results).
   Screen readers and copy-paste still get "(a) ÷ (b)". */
(function (root) {
  var UNIT = /^(?:[TGMkKmµμnp]?(?:Ω|V|A|F|H|Hz|W|VA|VAR|C|s|rad)|°|rms|p-p|pk|peak|av|pp|m|mm|m\/s)$/;
  var NUMBER = /^[-+]?(?:\d[\d.]*|\.\d+)(?:[eE][-+]?\d+)?$/;
  var FUNC = /^(?:√|∛|tan⁻¹|cos⁻¹|sin⁻¹|tan|cos|sin|log|ln)$/;
  var SUFFIX = /^(?:²|³|⁻¹|⁻²)$/;
  /* only maths slashes like 1/R, 1/XC, 20/45 become fractions; word pairs like Series/Parallel stay as they are */
  var SLASH = /^(?:\d+(?:\.\d+)?|[A-Za-zθωπτρ][A-Za-z0-9]{0,2}²?)\/(?:\d+(?:\.\d+)?|[A-Za-zθωπτρ][A-Za-z0-9]{0,2}²?)$/;

  /* ---------- tokens ---------- */
  function tokenize(s) {
    var out = [], re = /(\s+)|(÷|×)|(=|≈|→|\+|−|,(?=\s|$)|;|:(?=\s|$))|(\()|(\))|([^\s÷×=≈→+−;()]+)/g, m;
    while ((m = re.exec(s))) {
      if (m[1]) out.push({ k: "ws", v: m[1] });
      else if (m[2]) out.push({ k: "op", v: m[2] });
      else if (m[3]) out.push({ k: "sep", v: m[3] });
      else if (m[4]) out.push({ k: "lp", v: "(" });
      else if (m[5]) out.push({ k: "rp", v: ")" });
      else {
        var a = m[6], lead = "", trail = "";
        var lm = a.match(/^["“‘']+/); if (lm) { lead = lm[0]; a = a.slice(lead.length); }
        var tm = a.match(/(?:[.,:;?!]|["”’'])+$/); if (tm && a.length > tm[0].length) { trail = tm[0]; a = a.slice(0, -trail.length); }
        if (lead) out.push({ k: "sep", v: lead });
        if (a) out.push({ k: "atom", v: a });
        if (trail) out.push({ k: "sep", v: trail });
      }
    }
    return out;
  }

  /* ---------- structure: groups, quantities with units ---------- */
  function parse(tokens) {
    var i = 0;
    function seq(inGroup) {
      var items = [];
      while (i < tokens.length) {
        var t = tokens[i];
        if (t.k === "rp") {
          if (inGroup) { i++; return { items: items, closed: true }; }
          items.push({ k: "sep", v: ")" }); i++; continue;
        }
        if (t.k === "lp") {
          i++;
          var inner = seq(true);
          var g = { k: "g", inner: inner.items, closed: inner.closed, prefix: "", suffix: "" };
          var prev = items[items.length - 1];
          if (prev && prev.k === "f" && prev.atom && FUNC.test(prev.v)) { g.prefix = prev.v; items.pop(); }
          if (i < tokens.length && tokens[i].k === "atom" && SUFFIX.test(tokens[i].v)) { g.suffix = tokens[i].v; i++; }
          items.push({ k: "f", g: g });
          continue;
        }
        if (t.k === "atom") {
          var v = t.v;
          /* a number followed by its units is one quantity: "45 V", "28.45 kΩ", "60 V p-p" */
          if (NUMBER.test(v)) {
            while (i + 2 < tokens.length + 1 && tokens[i + 1] && tokens[i + 1].k === "ws" && tokens[i + 2] && tokens[i + 2].k === "atom" && UNIT.test(tokens[i + 2].v)) {
              v += tokens[i + 1].v + tokens[i + 2].v; i += 2;
            }
          }
          items.push({ k: "f", atom: true, v: v }); i++;
          continue;
        }
        items.push(t); i++;
      }
      return { items: items, closed: false };
    }
    return seq(false).items;
  }

  function isProse(f) {
    return f.atom && /^[a-z]{2,}$/.test(f.v) && !UNIT.test(f.v) && !FUNC.test(f.v);
  }

  /* ---------- division: find "num ÷ den" runs and build fraction nodes ---------- */
  function divide(items) {
    var out = [];
    for (var x = 0; x < items.length; x++) {
      var it = items[x];
      if (it.k === "f" && it.g) { it.g.inner = divide(it.g.inner); }
      if (it.k === "f" && it.atom && SLASH.test(it.v) && !/^[a-z]\/[a-z]$/.test(it.v)) {
        var p = it.v.split("/"), dv = p[1];
        /* a unit after the slash belongs underneath: 1/226.2 Ω */
        if (items[x + 1] && items[x + 1].k === "ws" && items[x + 2] && items[x + 2].atom && UNIT.test(items[x + 2].v)) { dv += " " + items[x + 2].v; x += 2; }
        out.push({ k: "f", frac: { num: [{ k: "f", atom: true, v: p[0] }], den: [{ k: "f", atom: true, v: dv }] } });
        continue;
      }
      out.push(it);
    }
    items = out;
    var j = 0;
    while (j < items.length) {
      if (!(items[j].k === "op" && items[j].v === "÷")) { j++; continue; }
      /* numerator: factors joined by × or spaces, back to a separator or a plain word */
      var s = j - 1;
      while (s >= 0 && items[s].k === "ws") s--;
      if (s < 0 || items[s].k !== "f") { j++; continue; }
      if (isProse(items[s])) {
        var b = s - 1;
        while (b >= 0 && items[b].k === "ws") b--;
        if (!(b >= 0 && items[b].k === "sep" && items[b].v === "=")) { j++; continue; }
      }
      var start = s, k = s - 1;
      while (k >= 0) {
        var q = k;
        while (q >= 0 && items[q].k === "ws") q--;
        if (q < 0) break;
        if (items[q].k === "op" && items[q].v === "×") {
          var r = q - 1;
          while (r >= 0 && items[r].k === "ws") r--;
          if (r >= 0 && items[r].k === "f" && !isProse(items[r])) { start = r; k = r - 1; continue; }
          break;
        }
        if (items[q].k === "f" && !isProse(items[q]) && !isProse(items[start])) { start = q; k = q - 1; continue; }
        break;
      }
      /* denominator: the next factor; a plain word runs on to the next separator; "÷ b ÷ c" becomes b × c */
      var d = j + 1;
      while (d < items.length && items[d].k === "ws") d++;
      if (d >= items.length || items[d].k !== "f") { j++; continue; }
      var den = [items[d]], end = d;
      if (isProse(items[d])) {
        var e = d + 1;
        while (e < items.length && (items[e].k === "ws" || items[e].k === "f")) e++;
        while (e - 1 > d && items[e - 1].k === "ws") e--;
        den = items.slice(d, e); end = e - 1;
      }
      while (true) {
        var n1 = end + 1;
        while (n1 < items.length && items[n1].k === "ws") n1++;
        if (n1 < items.length && items[n1].k === "op" && items[n1].v === "÷") {
          var n2 = n1 + 1;
          while (n2 < items.length && items[n2].k === "ws") n2++;
          if (n2 < items.length && items[n2].k === "f") {
            den = den.concat([{ k: "ws", v: " " }, { k: "op", v: "×" }, { k: "ws", v: " " }, items[n2]]);
            end = n2; continue;
          }
        }
        break;
      }
      var node = { k: "f", frac: { num: unwrap(items.slice(start, s + 1)), den: unwrap(den) } };
      items = items.slice(0, start).concat([node], items.slice(end + 1));
      j = start + 1;
    }
    return items;
  }
  /* a lone bracketed group on top or underneath loses its brackets: 1 ÷ (2πfC) -> 1 over 2πfC */
  function unwrap(list) {
    if (list.length === 1 && list[0].k === "f" && list[0].g && !list[0].g.prefix && !list[0].g.suffix && list[0].g.closed) return list[0].g.inner;
    return list;
  }

  function loneFrac(g) {
    if (g.prefix || g.suffix || !g.closed) return false;
    var real = g.inner.filter(function (it) { return it.k !== "ws"; });
    return real.length === 1 && real[0].k === "f" && !!real[0].frac;
  }
  function hasFrac(items) {
    return items.some(function (it) {
      return it.k === "f" && (it.frac || (it.g && hasFrac(it.g.inner)));
    });
  }
  function plain(items) {
    return items.map(function (it) {
      if (it.k !== "f") return it.v;
      if (it.atom) return it.v;
      if (it.g) return it.g.prefix + "(" + plain(it.g.inner) + (it.g.closed ? ")" : "") + it.g.suffix;
      return "(" + plain(it.frac.num) + ") ÷ (" + plain(it.frac.den) + ")";
    }).join("");
  }

  /* ---------- output ---------- */
  function toDom(items, doc) {
    var frag = doc.createDocumentFragment();
    items.forEach(function (it) {
      if (it.k !== "f" || it.atom) { frag.appendChild(doc.createTextNode(it.v)); return; }
      if (it.g && loneFrac(it.g)) { frag.appendChild(toDom(it.g.inner, doc)); return; }
      if (it.g) {
        frag.appendChild(doc.createTextNode(it.g.prefix + "("));
        frag.appendChild(toDom(it.g.inner, doc));
        frag.appendChild(doc.createTextNode((it.g.closed ? ")" : "") + it.g.suffix));
        return;
      }
      var f = doc.createElement("span"); f.className = "frac";
      var sr1 = doc.createElement("span"); sr1.className = "frac-sr"; sr1.textContent = "(";
      var n = doc.createElement("span"); n.className = "fn"; n.appendChild(toDom(it.frac.num, doc));
      var sr2 = doc.createElement("span"); sr2.className = "frac-sr"; sr2.textContent = ") ÷ (";
      var d = doc.createElement("span"); d.className = "fd"; d.appendChild(toDom(it.frac.den, doc));
      var sr3 = doc.createElement("span"); sr3.className = "frac-sr"; sr3.textContent = ")";
      f.append(sr1, n, sr2, d, sr3);
      frag.appendChild(f);
    });
    return frag;
  }
  function toText(items) {
    return items.map(function (it) {
      if (it.k !== "f" || it.atom) return it.v;
      if (it.g && loneFrac(it.g)) return toText(it.g.inner);
      if (it.g) return it.g.prefix + "(" + toText(it.g.inner) + (it.g.closed ? ")" : "") + it.g.suffix;
      return "[" + toText(it.frac.num) + " | " + toText(it.frac.den) + "]";
    }).join("");
  }

  function build(text) {
    if (text.indexOf("÷") === -1 && text.indexOf("/") === -1) return null;
    var items = divide(parse(tokenize(text)));
    return hasFrac(items) ? items : null;
  }

  var SKIP = "script,style,textarea,input,select,option,svg,code.nofrac,.frac,.no-frac";
  function apply(el) {
    if (!el || !root.document) return;
    var doc = root.document;
    if (el.nodeType === 3) { convert(el); return; }
    if (el.nodeType !== 1 || (el.closest && el.closest(SKIP))) return;
    var walker = doc.createTreeWalker(el, 4, null), nodes = [], t;
    while ((t = walker.nextNode())) {
      if (/[÷\/]/.test(t.nodeValue) && !(t.parentElement && t.parentElement.closest(SKIP))) nodes.push(t);
    }
    nodes.forEach(convert);
  }
  function convert(t) {
    if (!t.parentNode || (t.parentElement && t.parentElement.closest(SKIP))) return;
    if (/^\s*https?:|\/\//.test(t.nodeValue)) return;
    var items = build(t.nodeValue);
    if (items) t.parentNode.replaceChild(toDom(items, root.document), t);
  }

  root.Frac = { apply: apply, preview: function (s) { var it = build(s); return it ? toText(it) : s; } };

  if (root.document) {
    var start = function () {
      apply(root.document.body);
      if ("MutationObserver" in root) {
        new MutationObserver(function (muts) {
          muts.forEach(function (m) {
            if (m.type === "characterData") apply(m.target);
            m.addedNodes && m.addedNodes.forEach(function (n) { apply(n); });
          });
        }).observe(root.document.body, { childList: true, subtree: true, characterData: true });
      }
    };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);

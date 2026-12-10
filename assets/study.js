/* DC study guide: chapters (one per question set) -> topic cards -> every question as a dropdown you can answer,
   with score, Show all answers, Reset and Open all. Uses the study guide layout in assets/guide.css and guide.js.
   Needs the page's question sets and assets/quiz-kit.js loaded first, and assets/guide.js loaded after.

   window.STUDY_SETS: [{ id, title, blurb, quiz, quizLabel, questions, topics: [{ id, title, summary, ns: [question numbers] }] }]
   With several sets each question gets a page-wide id (set id + number) but keeps its own number on screen. */
(function () {
  const SETS = window.STUDY_SETS || [{ id: "", title: "Questions", questions: window.QUIZ_QUESTIONS }];
  const QUESTIONS = [];
  SETS.forEach(set => set.questions.forEach(q => QUESTIONS.push(Object.assign({}, q, { n: set.id ? set.id + q.n : q.n, label: q.n, set }))));
  const { KIND, el, button, chevron, answerBox, tableOf, BUILDERS, answerFor } = window.QuizKit;
  const REDUCE = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const state = new Map();
  const resets = [];
  const reveals = [];
  const pad2 = n => String(n).padStart(2, "0");
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const CHEV = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 7.5l5 5 5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function renderQuestion(q) {
    const d = el("details", "q reveal");
    d.id = "q" + q.n;
    d.setAttribute("data-fade-zone", "0.14");
    d.setAttribute("data-fade-dist", "18");

    const s = el("summary");
    s.appendChild(el("span", "num", String(q.label)));
    const qt = el("span", "qt");
    qt.appendChild(el("span", "title", q.title));
    const meta = el("span", "meta");
    meta.appendChild(el("span", "kind", q.kind || KIND[q.type]));
    const pill = el("span", "status");
    pill.hidden = true;
    meta.appendChild(pill);
    qt.appendChild(meta);
    s.append(qt, chevron());
    d.appendChild(s);

    const body = el("div", "body");
    if (q.prompt) body.appendChild(el("p", "prompt", q.prompt));
    if (q.image) {
      const fig = el("figure", "qfig");
      const img = el("img");
      img.src = q.image;
      img.alt = q.imageAlt || "";
      img.loading = "lazy";
      fig.appendChild(img);
      if (q.figure) fig.appendChild(el("figcaption", null, q.figure));
      body.appendChild(fig);
    }

    const api = { locked: false };
    const b = BUILDERS[q.type](q, api);
    body.appendChild(b.node);

    const hint = el("p", "hint", b.hint);
    const actions = el("div", "actions");
    const checkBtn = button("btn small", "Check answer");
    const showBtn = button("btn small ghost", "Show answer");
    const retryBtn = button("btn small ghost", "Try again");
    const prog = el("span", "progress");
    retryBtn.hidden = true;
    checkBtn.hidden = !!b.auto;
    showBtn.hidden = !!b.ownsAnswer;
    actions.append(checkBtn, showBtn, retryBtn, prog);
    const result = el("p", "result");
    result.hidden = true;
    result.setAttribute("aria-live", "polite");
    const answer = b.ownsAnswer ? null : answerFor(q);
    if (answer) answer.hidden = true;
    body.append(...[hint, result, actions, answer].filter(Boolean));
    d.appendChild(body);

    api.changed = () => {
      checkBtn.disabled = !b.complete();
      prog.textContent = b.progress();
    };
    function finish(status, detail) {
      api.locked = true;
      b.reveal();
      hint.hidden = true;
      checkBtn.hidden = true;
      showBtn.hidden = true;
      retryBtn.hidden = false;
      prog.textContent = "";
      result.hidden = false;
      result.className = "result " + status;
      result.textContent = status === "right" ? "Correct!" : status === "wrong" ? ("Not quite. " + (detail || "")).trim() : "Answer shown.";
      if (answer) answer.hidden = false;
      pill.hidden = false;
      pill.className = "status " + status;
      pill.textContent = status === "right" ? "Correct" : status === "wrong" ? "Wrong" : "Shown";
      state.set(q.n, status);
      updateScore();
    }
    api.check = () => {
      if (api.locked || !b.complete()) return;
      const g = b.grade();
      finish(g.right ? "right" : "wrong", g.detail);
    };
    checkBtn.addEventListener("click", api.check);
    showBtn.addEventListener("click", () => finish("shown"));
    function reset() {
      api.locked = false;
      b.reset();
      hint.hidden = false;
      checkBtn.hidden = !!b.auto;
      showBtn.hidden = !!b.ownsAnswer;
      retryBtn.hidden = true;
      result.hidden = true;
      if (answer) answer.hidden = true;
      pill.hidden = true;
      state.delete(q.n);
      api.changed();
      updateScore();
    }
    retryBtn.addEventListener("click", reset);
    resets.push(reset);
    reveals.push(() => { if (!api.locked) finish("shown"); });
    api.changed();
    return d;
  }

  /* A topic card: header button with number, title, summary and tags; the panel holds its questions */
  function renderTopic(id, num, title, summary, tags, content, next, extraClass) {
    const t = el("article", "g-topic reveal" + (extraClass ? " " + extraClass : ""));
    t.id = id;
    t.setAttribute("data-fade-zone", "0.2");
    t.setAttribute("data-fade-dist", "34");
    const h = el("h3", "g-th");
    const tg = el("button", "g-toggle");
    tg.type = "button";
    tg.setAttribute("aria-expanded", "false");
    tg.setAttribute("aria-controls", id + "-panel");
    const badge = el("span", "g-badge");
    badge.setAttribute("aria-hidden", "true");
    badge.appendChild(el("span", null, num));
    const tt = el("span", "g-tt");
    tt.appendChild(el("span", "g-title", title));
    if (summary) tt.appendChild(el("span", "g-sum", summary));
    const tagRow = el("span", "g-tags");
    tags.forEach(x => tagRow.appendChild(x));
    tt.appendChild(tagRow);
    const ch = el("span", "g-chev");
    ch.setAttribute("aria-hidden", "true");
    ch.innerHTML = CHEV;
    tg.append(badge, tt, ch);
    h.appendChild(tg);
    t.appendChild(h);

    const panel = el("div", "g-panel");
    panel.id = id + "-panel";
    const inner = el("div", "g-panel-in");
    const body = el("div", "g-panel-body");
    body.appendChild(content);
    if (next) {
      const foot = el("div", "g-foot");
      const nb = el("button", "g-next", `Next: ${next.title} →`);
      nb.type = "button";
      nb.setAttribute("data-next", next.id);
      foot.appendChild(nb);
      body.appendChild(foot);
    }
    inner.appendChild(body);
    panel.appendChild(inner);
    t.appendChild(panel);
    return t;
  }

  function renderKey() {
    const wrap = el("div", "key");
    const rows = [];
    QUESTIONS.forEach((q, i) => {
      if (SETS.length > 1 && (i === 0 || QUESTIONS[i - 1].set !== q.set)) {
        const head = el("tr", "key-set");
        const td = el("td", null, q.set.title);
        td.colSpan = 2;
        head.appendChild(td);
        rows.push(head);
      }
      const tr = el("tr");
      tr.appendChild(el("td", null, String(q.label)));
      tr.appendChild(el("td", null, q.key));
      rows.push(tr);
    });
    wrap.appendChild(tableOf(["Q", "Answer"], rows));
    return wrap;
  }

  function chapterHead(n, id, title, blurb, metaText, link) {
    const head = el("header", "g-ch-head reveal");
    head.setAttribute("data-fade-zone", "0.22");
    const num = el("span", "g-ch-num", pad2(n));
    num.setAttribute("aria-hidden", "true");
    const txt = el("div");
    const h2 = el("h2", null, title);
    h2.id = id + "-h";
    txt.appendChild(h2);
    if (blurb) txt.appendChild(el("p", null, blurb));
    const side = el("div", "g-ch-side");
    if (metaText) side.appendChild(el("p", "g-ch-meta", metaText));
    if (link) side.appendChild(link);
    head.append(num, txt, side);
    return head;
  }

  /* Group each set's questions into its topics; anything a topic list misses goes into "More questions" */
  const CHAPTERS = SETS.map(set => {
    const own = QUESTIONS.filter(q => q.set === set);
    const byNum = new Map(own.map(q => [q.label, q]));
    const used = new Set();
    const topics = (set.topics || []).map(tp => {
      const qs = tp.ns.map(n => byNum.get(n)).filter(Boolean).sort((a, b) => a.label - b.label);
      qs.forEach(q => {
        if (used.has(q.n)) console.warn("Question in two topics:", q.n);
        used.add(q.n);
      });
      return Object.assign({}, tp, { qs });
    });
    const rest = own.filter(q => !used.has(q.n));
    if (rest.length) {
      if (set.topics) console.warn("Questions not in a topic:", rest.map(q => q.n).join(", "));
      topics.push({ id: (set.id || "set") + "-more", title: set.topics ? "More questions" : set.title, summary: "", qs: rest });
    }
    return { set, topics, qs: own };
  });
  const allTopics = [];
  CHAPTERS.forEach(c => c.topics.forEach(tp => allTopics.push(tp)));
  const topicInfo = new Map();

  const main = document.getElementById("qs");
  const chipsEl = document.getElementById("chips");
  const tilesEl = document.getElementById("tiles");

  CHAPTERS.forEach((c, ci) => {
    const set = c.set;
    const chId = set.id || "questions";
    const sec = el("section", "g-chapter");
    sec.id = chId;
    sec.setAttribute("aria-labelledby", chId + "-h");
    let link = null;
    if (set.quiz) {
      link = el("a", "g-btn soft", set.quizLabel || "Random quiz");
      link.href = set.quiz;
    }
    sec.appendChild(chapterHead(ci + 1, chId, set.title, set.blurb, `${plural(c.qs.length, "question")} · ${plural(c.topics.length, "topic")}`, link));
    const list = el("div", "g-topics");
    c.topics.forEach((tp, ti) => {
      const k = allTopics.indexOf(tp);
      const next = allTopics[k + 1] || { id: "answer-key", title: "Quick answer key" };
      const count = el("span", "g-tag", plural(tp.qs.length, "question"));
      const prog = el("span", "g-tag soft");
      prog.hidden = true;
      const qsWrap = el("div", "qs");
      tp.qs.forEach(q => qsWrap.appendChild(renderQuestion(q)));
      const card = renderTopic(tp.id, `${ci + 1}.${ti + 1}`, tp.title, tp.summary, [count, prog], qsWrap, next, "g-qtopic");
      topicInfo.set(tp.id, { card, prog, qs: tp.qs });
      list.appendChild(card);
    });
    sec.appendChild(list);
    main.appendChild(sec);

    if (chipsEl) {
      const chip = el("a", "g-chip");
      chip.href = "#" + chId;
      chip.append(el("span", "g-chip-n", String(ci + 1)), document.createTextNode(set.title), el("span", "g-chip-c no-frac", `0/${c.qs.length}`));
      chip.setAttribute("data-set", chId);
      chipsEl.appendChild(chip);
    }
    if (tilesEl) {
      const tile = el("a", "g-tile reveal");
      tile.href = "#" + chId;
      tile.setAttribute("data-fade-pop", "");
      tile.setAttribute("data-fade-dist", "50");
      tile.setAttribute("data-fade-lag", String((ci % 3) * 28));
      const top = el("span", "g-tile-top");
      top.append(el("span", "g-tile-n", pad2(ci + 1)), el("span", "g-tile-meta", `${plural(c.topics.length, "topic")} · ${plural(c.qs.length, "question")}`));
      const barRow = el("span", "g-tile-bar");
      const meter = el("span", "g-meter");
      const fill = el("i");
      fill.setAttribute("data-set-bar", chId);
      meter.appendChild(fill);
      const cnt = el("span", "no-frac", `0/${c.qs.length}`);
      cnt.setAttribute("data-set-count", chId);
      barRow.append(meter, cnt);
      tile.append(top, el("h3", null, set.title), el("p", null, c.topics.map(tp => tp.title).join(" · ")), barRow);
      tilesEl.appendChild(tile);
    }
  });

  /* Answer key: its own chapter, one card */
  const keySec = el("section", "g-chapter");
  keySec.id = "key";
  keySec.setAttribute("aria-labelledby", "key-h");
  keySec.appendChild(chapterHead(CHAPTERS.length + 1, "key", "Answer key", `All ${QUESTIONS.length} answers on one screen, in assessment order.`));
  const keyList = el("div", "g-topics");
  keyList.appendChild(renderTopic("answer-key", "Key", "Quick answer key", "Every answer at a glance, grouped by assessment", [el("span", "g-tag", plural(QUESTIONS.length, "answer"))], renderKey(), null, "g-key"));
  keySec.appendChild(keyList);
  main.appendChild(keySec);
  if (chipsEl) {
    const chip = el("a", "g-chip");
    chip.href = "#key";
    chip.append(el("span", "g-chip-n", String(CHAPTERS.length + 1)), document.createTextNode("Answer key"));
    chipsEl.appendChild(chip);
  }
  const ovh = document.getElementById("ov-h");
  if (ovh) ovh.textContent = `${CHAPTERS.length} chapters, ${allTopics.length} topics`;

  /* Score: the bar, the hero meter, each chapter chip and tile, and each topic's tag */
  const scoreEl = document.getElementById("score");
  const pgN = document.getElementById("pg-n");
  const pgBar = document.getElementById("pg-bar");
  function updateScore() {
    const done = state.size;
    const showAll = document.getElementById("show-all");
    if (showAll) showAll.disabled = done === QUESTIONS.length;
    const right = [...state.values()].filter(v => v === "right").length;
    scoreEl.innerHTML = "";
    scoreEl.append(el("strong", null, `${right} right`), document.createTextNode(` · ${done} of ${QUESTIONS.length} done`));
    if (pgN) pgN.textContent = done;
    if (pgBar) pgBar.style.width = (done / QUESTIONS.length * 100) + "%";
    CHAPTERS.forEach(c => {
      const id = c.set.id || "questions";
      const k = c.qs.filter(q => state.has(q.n)).length;
      document.querySelectorAll(`.g-chip[data-set="${id}"] .g-chip-c, [data-set-count="${id}"]`).forEach(e => { e.textContent = `${k}/${c.qs.length}`; });
      document.querySelectorAll(`[data-set-bar="${id}"]`).forEach(e => { e.style.width = (k / c.qs.length * 100) + "%"; });
      const chip = document.querySelector(`.g-chip[data-set="${id}"]`);
      if (chip) chip.classList.toggle("full", k === c.qs.length);
    });
    topicInfo.forEach(({ card, prog, qs }) => {
      const k = qs.filter(q => state.has(q.n)).length;
      const r = qs.filter(q => state.get(q.n) === "right").length;
      prog.hidden = k === 0;
      prog.textContent = `${k} of ${qs.length} done · ${r} right`;
      card.classList.toggle("done", k === qs.length);
    });
  }

  const questionDetails = Array.from(main.querySelectorAll("details.q"));
  const qTopics = Array.from(main.querySelectorAll(".g-qtopic"));
  const toggleBtn = document.getElementById("toggle-all");
  const toggleLabel = document.getElementById("toggle-label");
  const isOpen = d => d.open && !d._closing;
  const G = () => window.Guide;
  const topicOpen = t => t.classList.contains("open");
  function setTopic(t, open) { if (G()) G().setTopic(t, open); else t.classList.toggle("open", open); }

  /* Questions slide open and closed instead of jumping */
  function setOpen(d, wantOpen) {
    if (wantOpen === isOpen(d)) return;
    const body = d.querySelector(".body");
    if (REDUCE || !body.animate) { d.open = wantOpen; return; }
    const fromH = d.open ? body.getBoundingClientRect().height : 0;
    const fromO = d.open ? Number(getComputedStyle(body).opacity) : 0;
    if (d._anim) { d._anim.cancel(); d._anim = null; }
    d.open = true;
    const fullH = body.offsetHeight;
    const pb = getComputedStyle(body).paddingBottom;
    const toH = wantOpen ? fullH : 0;
    d._closing = !wantOpen;
    body.style.overflow = "hidden";
    const a = body.animate([
      { height: fromH + "px", paddingBottom: fromH > 0 ? pb : "0px", opacity: fromO },
      { height: toH + "px", paddingBottom: wantOpen ? pb : "0px", opacity: wantOpen ? 1 : 0 }
    ], { duration: Math.min(480, 200 + Math.abs(toH - fromH) * 0.25), easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
    d._anim = a;
    a.onfinish = () => {
      if (d._anim !== a) return;
      d._anim = null;
      body.style.overflow = "";
      if (d._closing) { d._closing = false; d.open = false; }
    };
  }
  main.addEventListener("click", e => {
    const s = e.target.closest("summary");
    if (!s || !main.contains(s) || !s.parentElement.matches("details.q")) return;
    e.preventDefault();
    const d = s.parentElement;
    setOpen(d, !isOpen(d));
    refreshToggle();
  });

  function refreshToggle() {
    const allOpen = qTopics.every(topicOpen) && questionDetails.every(isOpen);
    toggleLabel.textContent = allOpen ? "Close all" : "Open all";
    toggleBtn.setAttribute("aria-pressed", String(allOpen));
  }
  function openEverything(open) {
    qTopics.forEach(t => setTopic(t, open));
    questionDetails.forEach(d => setOpen(d, open));
    refreshToggle();
  }
  /* Open all: every topic and every question; Close all folds them all away again */
  toggleBtn.addEventListener("click", () => {
    openEverything(!(qTopics.every(topicOpen) && questionDetails.every(isOpen)));
  });
  questionDetails.forEach(d => d.addEventListener("toggle", refreshToggle));
  document.addEventListener("guide:toggle", refreshToggle);

  /* Reset: one click clears every answer and the score, closes everything and goes back to the top */
  document.getElementById("reset-all").addEventListener("click", () => {
    resets.forEach(r => r());
    openEverything(false);
    window.scrollTo({ top: 0, behavior: REDUCE ? "auto" : "smooth" });
  });

  /* Show all answers: reveals the answer to every question not yet answered, and opens them all */
  document.getElementById("show-all").addEventListener("click", () => {
    reveals.forEach(f => f());
    openEverything(true);
  });

  refreshToggle();
  updateScore();
})();

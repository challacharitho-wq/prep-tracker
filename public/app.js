(() => {
  const STORAGE_KEY = "charith_prep_tracker_v1";
  const ACCESS_STORAGE_KEY = "charith_prep_access_key";
  const DAY_MS = 86400000;
  const REVIEW_DAYS = [3, 7, 21];

  const defaultState = () => ({
    activeWeek: 1,
    todosDone: {},
    customTodos: {},
    dsa: {}, // id -> { stage: 0..4, nextReviewAt: timestamp|null, note: string }
  });

  let state = defaultState();
  let authRequired = false;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) state = { ...defaultState(), ...JSON.parse(raw) };
  } catch {}

  const setSyncLabel = (text) => {
    const el = document.getElementById("syncBadge");
    if (el) el.textContent = text;
  };

  let saveTimer = null;
  const save = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    setSyncLabel("Saving...");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        const headers = { "Content-Type": "application/json" };
        const key = localStorage.getItem(ACCESS_STORAGE_KEY) || "";
        if (key) headers["X-Access-Key"] = key;
        const res = await fetch("/api/state", {
          method: "PUT",
          headers,
          body: JSON.stringify(state),
        });
        if (res.status === 401) {
          setSyncLabel("Auth required (click Access Key)");
          return;
        }
        if (!res.ok) throw new Error("Save failed");
        setSyncLabel("Synced to DB");
      } catch {
        setSyncLabel("Local cache only");
      }
    }, 250);
  };

  async function loadFromBackend() {
    try {
      const res = await fetch("/api/state");
      if (!res.ok) throw new Error("offline");
      const data = await res.json();
      authRequired = Boolean(data.authRequired);
      const keyBtn = document.getElementById("setKeyBtn");
      if (keyBtn) keyBtn.style.display = authRequired ? "inline-block" : "none";
      if (data.state && (Object.keys(data.state.dsa || {}).length > 0 || Object.keys(data.state.todosDone || {}).length > 0 || data.state.activeWeek !== 1)) {
        state = { ...defaultState(), ...data.state };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        document.getElementById("activeWeekSelect").value = state.activeWeek;
        renderAll();
      }
      setSyncLabel(data.updatedAt ? "Synced to DB" : "DB ready");
    } catch {
      setSyncLabel("Local cache only");
    }
  }
  const { weeks, problems } = window.PREP_DATA;
  const probMap = Object.fromEntries(problems.map((p) => [p.id, p]));

  function getDsa(id) {
    return state.dsa[id] || { stage: 0, nextReviewAt: null, note: "" };
  }

  function isDue(id) {
    const d = getDsa(id);
    return d.stage >= 1 && d.stage <= 3 && d.nextReviewAt && Date.now() >= d.nextReviewAt;
  }

  function advanceReview(id) {
    const cur = getDsa(id);
    const nextStage = Math.min(4, cur.stage + 1);
    let nextAt = null;
    if (nextStage >= 1 && nextStage <= 3) {
      nextAt = Date.now() + REVIEW_DAYS[nextStage - 1] * DAY_MS;
    }
    state.dsa[id] = { ...cur, stage: nextStage, nextReviewAt: nextAt };
    save();
    renderAll();
  }

  function resetProblem(id) {
    const cur = getDsa(id);
    state.dsa[id] = { ...cur, stage: 0, nextReviewAt: null };
    save();
    renderAll();
  }

  function stageLabel(d) {
    if (d.stage === 0) return "Unsolved";
    if (d.stage === 4) return "Mastered (21d)";
    const daysLeft = Math.ceil((d.nextReviewAt - Date.now()) / DAY_MS);
    const label = `Stage ${d.stage}/3`;
    if (daysLeft <= 0) return `${label} · Due now`;
    return `${label} · Next in ${daysLeft}d`;
  }

  function renderProblemCard(p) {
    const d = getDsa(p.id);
    const card = document.createElement("div");
    card.className = `p-card ${d.stage === 4 ? "mastered" : ""}`;

    const top = document.createElement("div");
    top.className = "p-top";
    top.innerHTML = `
      <div class="p-title-wrap">
        <a class="p-title" href="${p.url}" target="_blank" rel="noopener">${p.title}</a>
        <span class="tag">${p.topic}</span>
        <span class="tag">${p.difficulty}</span>
        <span class="tag ${p.tier === "Tier 1" ? "tier1" : "tier2"}">${p.tier}</span>
        <span class="tag mono">${p.pattern}</span>
      </div>
      <div class="p-controls">
        <span class="sub mono">${stageLabel(d)}</span>
      </div>
    `;

    const controls = top.querySelector(".p-controls");
    if (d.stage === 0) {
      const btn = document.createElement("button");
      btn.className = "btn-accent";
      btn.textContent = "Mark Solved (Start 3-7-21)";
      btn.onclick = () => advanceReview(p.id);
      controls.appendChild(btn);
    } else if (d.stage < 4) {
      const btn = document.createElement("button");
      btn.className = "btn-accent";
      btn.textContent = "Reviewed (Next Stage)";
      btn.onclick = () => advanceReview(p.id);
      controls.appendChild(btn);
      const rst = document.createElement("button");
      rst.className = "btn-ghost";
      rst.textContent = "Reset";
      rst.onclick = () => resetProblem(p.id);
      controls.appendChild(rst);
    } else {
      const rst = document.createElement("button");
      rst.className = "btn-ghost";
      rst.textContent = "Reset";
      rst.onclick = () => resetProblem(p.id);
      controls.appendChild(rst);
    }

    const hintBox = document.createElement("details");
    hintBox.className = "hide-box";
    hintBox.innerHTML = `<summary>Show Hint (20-min stuck rule)</summary><div class="sub">${p.hint}</div>`;

    const solBox = document.createElement("details");
    solBox.className = "hide-box";
    const pre = document.createElement("pre");
    pre.textContent = p.solution;
    solBox.innerHTML = `<summary>Show Easy Solution</summary>`;
    solBox.appendChild(pre);

    const note = document.createElement("input");
    note.className = "note-input";
    note.placeholder = "Your 1-line note: why I got stuck / key trick...";
    note.value = d.note || "";
    note.addEventListener("change", (e) => {
      const cur = getDsa(p.id);
      state.dsa[p.id] = { ...cur, note: e.target.value };
      save();
    });

    card.append(top, hintBox, solBox, note);
    return card;
  }

  function renderStats() {
    const total = problems.length;
    const solved = problems.filter((p) => getDsa(p.id).stage >= 1).length;
    const mastered = problems.filter((p) => getDsa(p.id).stage === 4).length;
    const dueCount = problems.filter((p) => isDue(p.id)).length;

    document.getElementById("statSolved").textContent = `${solved} / ${total}`;
    document.getElementById("statMastered").textContent = mastered;
    document.getElementById("statDue").textContent = dueCount;
    document.getElementById("dueBadge").textContent = dueCount;
  }

  function renderWeek() {
    const w = weeks.find((x) => x.week === state.activeWeek) || weeks[0];
    document.getElementById("weekTitle").textContent = `Week ${w.week}: ${w.title}`;
    document.getElementById("weekTarget").textContent = `Focus: ${w.target}`;

    const todoWrap = document.getElementById("weekTodos");
    todoWrap.innerHTML = "";
    const custom = state.customTodos[w.week] || [];
    const allTodos = [...w.todos, ...custom];
    let doneCount = 0;

    allTodos.forEach((t, idx) => {
      const checked = Boolean(state.todosDone[t.id]);
      if (checked) doneCount++;
      const row = document.createElement("div");
      row.className = `todo-item ${checked ? "done" : ""}`;
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = checked;
      cb.onchange = () => {
        state.todosDone[t.id] = cb.checked;
        save();
        renderWeek();
      };
      const span = document.createElement("span");
      span.textContent = t.text;
      row.append(cb, span);

      if (idx >= w.todos.length) {
        const del = document.createElement("button");
        del.className = "todo-del";
        del.textContent = "Remove";
        del.onclick = () => {
          state.customTodos[w.week] = custom.filter((x) => x.id !== t.id);
          save();
          renderWeek();
        };
        row.appendChild(del);
      }
      todoWrap.appendChild(row);
    });

    const pct = allTodos.length ? Math.round((doneCount / allTodos.length) * 100) : 0;
    document.getElementById("weekProgress").textContent = `${pct}% done`;

    const probWrap = document.getElementById("weekProblems");
    probWrap.innerHTML = "";
    w.problemIds.forEach((pid) => {
      if (probMap[pid]) probWrap.appendChild(renderProblemCard(probMap[pid]));
    });
  }

  function renderDue() {
    const wrap = document.getElementById("dueProblems");
    wrap.innerHTML = "";
    const due = problems.filter((p) => isDue(p.id));
    if (due.length === 0) {
      wrap.innerHTML = `<p class="sub">Nothing due right now. Solve new problems from This Week or All DSA Problems.</p>`;
      return;
    }
    due.forEach((p) => wrap.appendChild(renderProblemCard(p)));
  }

  function renderBank() {
    const topic = document.getElementById("filterTopic").value;
    const tier = document.getElementById("filterTier").value;
    const status = document.getElementById("filterStatus").value;
    const q = document.getElementById("searchInput").value.trim().toLowerCase();

    const wrap = document.getElementById("bankProblems");
    wrap.innerHTML = "";
    problems
      .filter((p) => (topic === "all" || p.topic === topic))
      .filter((p) => (tier === "all" || p.tier === tier))
      .filter((p) => {
        const st = getDsa(p.id).stage;
        if (status === "unsolved") return st === 0;
        if (status === "solved") return st >= 1 && st < 4;
        if (status === "mastered") return st === 4;
        return true;
      })
      .filter((p) => !q || p.title.toLowerCase().includes(q) || p.pattern.toLowerCase().includes(q))
      .forEach((p) => wrap.appendChild(renderProblemCard(p)));
  }

  function renderRoadmap() {
    const wrap = document.getElementById("roadmapList");
    wrap.innerHTML = "";
    weeks.forEach((w) => {
      const card = document.createElement("div");
      card.className = "road-card";
      card.innerHTML = `
        <div class="sub mono">WEEK ${w.week} &middot; ${w.target}</div>
        <h3>${w.title}</h3>
        <div class="sub">${w.problemIds.length} problems &middot; ${w.todos.length} weekly tasks</div>
      `;
      card.onclick = () => {
        state.activeWeek = w.week;
        save();
        document.getElementById("activeWeekSelect").value = w.week;
        document.querySelector('.tab[data-tab="week"]').click();
        renderWeek();
      };
      wrap.appendChild(card);
    });
  }

  function renderAll() {
    renderStats();
    renderWeek();
    renderDue();
    renderBank();
    renderRoadmap();
  }

  // Init dropdowns & events
  const weekSel = document.getElementById("activeWeekSelect");
  weeks.forEach((w) => {
    const opt = document.createElement("option");
    opt.value = w.week;
    opt.textContent = `Week ${w.week}`;
    weekSel.appendChild(opt);
  });
  weekSel.value = state.activeWeek;
  weekSel.onchange = () => {
    state.activeWeek = Number(weekSel.value);
    save();
    renderWeek();
  };

  const topicSel = document.getElementById("filterTopic");
  [...new Set(problems.map((p) => p.topic))].forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = t;
    topicSel.appendChild(opt);
  });
  ["filterTopic", "filterTier", "filterStatus"].forEach((id) => {
    document.getElementById(id).onchange = renderBank;
  });
  document.getElementById("searchInput").oninput = renderBank;

  document.getElementById("addTodoBtn").onclick = () => {
    const inp = document.getElementById("customTodoInput");
    const txt = inp.value.trim();
    if (!txt) return;
    const wk = state.activeWeek;
    state.customTodos[wk] = state.customTodos[wk] || [];
    state.customTodos[wk].push({ id: `c-${Date.now()}`, text: txt });
    inp.value = "";
    save();
    renderWeek();
  };

  document.querySelectorAll(".tab").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    };
  });

  document.getElementById("exportBtn").onclick = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "charith-prep-backup.json";
    a.click();
  };
  document.getElementById("importInput").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      state = { ...defaultState(), ...JSON.parse(await file.text()) };
      save();
      renderAll();
    } catch {
      alert("Invalid backup JSON");
    }
  };

  document.getElementById("setKeyBtn").onclick = () => {
    const current = localStorage.getItem(ACCESS_STORAGE_KEY) || "";
    const next = prompt("Enter ACCESS_KEY for saving to backend DB:", current);
    if (next !== null) {
      localStorage.setItem(ACCESS_STORAGE_KEY, next.trim());
      save();
    }
  };

  renderAll();
  loadFromBackend();
})();

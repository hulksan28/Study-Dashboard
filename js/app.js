(function () {
  const L = window.Logic;
  const seeds = window.SUBJECT_SEEDS || [];
  let state = Store.load(seeds);
  let view = location.hash.slice(1) || 'overview';
  const openChapters = new Set();
  let filter = 'all';
  let scrollTo = null; // chapter to bring into view after switching to the syllabus

  const VIEWS = { overview: 'Overview', syllabus: 'Syllabus', plan: 'Plan', focus: 'Focus timer', mistakes: 'Mistake log', data: 'Manage' };

  const $ = (sel) => document.querySelector(sel);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (x) => `${Math.round(x * 100)}%`;
  const uid = () => `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const today = () => L.dayKey(new Date());
  const subject = () => state.subjects.find((s) => s.id === state.current);
  // Theme, hero and wording come from the subject's data file; subjects you add get defaults.
  const lookOf = (s) => ({ theme: '', hero: 'network', unit: 'Chapter', board: 'Chapter pipeline', stages: L.STAGES, loop: ['learn', 'recall', 'check', 'repeat'],
    mistakeTypes: ['Concept', 'Algebra', 'Reasoning'], ...seeds.find((x) => x.id === s.id)?.look });
  const HERO_NAMES = { sphere: 'Bloch sphere', network: 'Agent network', pruned: 'Neural network' };
  const numberOf = (c, i) => c.label ?? String(i + 1); // some courses number lectures 1a, 1b, ...
  const hours = (min) => (min >= 60 ? `${(min / 60).toFixed(1)} h` : `${Math.round(min)} min`);

  // `data-fill` lets Fx.settle animate from the value last shown for this meter.
  const meter = (score, label) =>
    `<div class="meter s${Fx.step(score)}" role="meter" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(score * 100)}" title="${esc(label)}: ${pct(score)}"><span data-fill="${esc(state.current + label)}" data-value="${score}" style="transform:scaleX(${score})"></span></div>`;

  // One gate per subtopic; its fill level is the share of stages done.
  const circuit = (c, isNext) =>
    `<span class="circuit ${isNext ? 'is-next' : ''}" aria-hidden="true">${c.topics.map((t, i) => {
      const p = state.progress[t.id];
      const n = L.stagesDone(p);
      return `<span class="gate s${n} ${p?.flagged ? 'flagged' : ''}" style="--i:${i};--f:${n / L.STAGES.length}" title="${esc(t.title)}: ${n}/${L.STAGES.length} stages"></span>`;
    }).join('')}<span class="photon"></span></span>`;

  const heroText = (look, score) => {
    if (look.hero === 'sphere') {
      const amp = (x) => `√<span class="root">${x.toFixed(2)}</span>`;
      return `<p class="ket">|you⟩ = ${amp(1 - score)} |0⟩ + ${amp(score)} |1⟩</p>
        <p class="muted small">|0⟩ is where you started, |1⟩ is exam ready. Every stage you finish tips the arrow further down. Drag to turn the sphere, or click it to measure your state.</p>`;
    }
    const loop = `<p class="loop">${look.loop.map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(' → ')}</p>`;
    if (look.hero === 'pruned') {
      return `${loop}
        <p class="muted small">Each column is a ${look.unit.toLowerCase()} and each neuron a subtopic. Every stage you finish prunes connections you no longer need, so the signal runs faster. Click a column to open it.</p>`;
    }
    return `${loop}
      <p class="muted small">You are the orchestrator, and each numbered agent is a ${look.unit.toLowerCase()}. Its ring closes as you finish stages. Click one to open it, or drag to turn the network.</p>`;
  };

  const tile = (label, value, note) =>
    `<div class="card tile"><div class="muted">${label}</div><div class="big">${value}</div><div class="muted small">${note}</div></div>`;

  /* ---------- views ---------- */

  function overview(s) {
    const topics = L.allTopics(s);
    const stats = L.statsFor(topics, state.progress);
    const left = s.examDate ? L.daysBetween(today(), s.examDate) : null;
    const remaining = stats.total - stats.mastered;
    let examValue = '—', examNote = 'Set the date';
    if (left !== null) {
      examValue = left < 0 ? 'Done' : left === 0 ? 'Today' : `${left} day${left === 1 ? '' : 's'}`;
      examNote = left > 0 ? `${Math.ceil(remaining / left)} subtopics/day to finish` : esc(s.examDate);
    }

    const days = Array.from({ length: 14 }, (_, i) => L.dayKey(L.addDays(new Date(), i - 13)));
    const perDay = days.map((d) => state.sessions.filter((x) => x.date === d && x.subjectId === s.id).reduce((a, x) => a + x.minutes, 0));
    const max = Math.max(60, ...perDay);
    const queue = L.studyQueue(s, state.progress, today(), window.priorityScore).slice(0, 6);

    const upNext = queue[0]?.chapter.id;
    const look = lookOf(s);
    return `
      <section class="hero">
        <div>
          <p class="muted">Overall progress</p>
          <p class="huge s${Fx.step(stats.score)}"><span data-count="${Math.round(stats.score * 100)}">${Math.round(stats.score * 100)}</span><small>%</small></p>
          ${heroText(look, stats.score)}
        </div>
        <canvas id="hero" role="img" aria-label="${HERO_NAMES[look.hero]} showing ${pct(stats.score)} overall progress"></canvas>
      </section>
      <section class="tiles">
        ${tile('Mastered', `${stats.mastered}<span class="of">/${stats.total}</span>`, 'all 4 stages done')}
        ${tile('Exam in', examValue, `${examNote} <input type="date" aria-label="Exam date" data-change="examDate" data-key="examDate" value="${esc(s.examDate)}">`)}
        ${tile('Study streak', `${L.streak(state.sessions, new Date())} d`, `${hours(perDay[13])} logged today`)}
      </section>
      <section class="grid wide">
        <div class="card">
          <h2>${esc(look.board)}</h2>
          ${s.chapters.map((c, i) => {
            const st = L.statsFor(c.topics, state.progress);
            return `<button class="wire" style="--row:${i}" data-action="openChapter" data-id="${esc(c.id)}">
              <span>${esc(numberOf(c, i))}. ${esc(c.title)}</span><span class="num">${pct(st.score)}</span>${circuit(c, c.id === upNext)}</button>`;
          }).join('') || '<p class="muted">No chapters yet. Add them under Manage.</p>'}
        </div>
        <div class="stack">
          <div class="card">
            <h2>Study next</h2>
            ${queue.map((q) => `<button class="next" data-action="openChapter" data-id="${esc(q.chapter.id)}">
                <span>${esc(q.topic.title)}</span><span class="muted small">${esc(q.chapter.title)}</span></button>`).join('')
              || '<p class="muted">Nothing queued.</p>'}
          </div>
          <div class="card">
            <h2>Time studied, last 14 days</h2>
            <div class="bars">${perDay.map((m, i) => `<div class="bar" style="--i:${i}" tabindex="0" data-tip="${days[i].slice(5)}: ${hours(m)}" aria-label="${days[i]}: ${hours(m)}"><span style="height:${(m / max) * 100}%"></span></div>`).join('')}</div>
            <div class="axis muted small"><span>${days[0].slice(5)}</span><span>peak ${hours(Math.max(...perDay))}</span><span>today</span></div>
          </div>
        </div>
      </section>`;
  }

  function syllabus(s) {
    const show = (t) => {
      const p = state.progress[t.id];
      if (filter === 'open') return L.stagesDone(p) < L.STAGES.length;
      if (filter === 'review') return !!p?.flagged;
      return true;
    };
    const { stages } = lookOf(s);
    const filters = [['all', 'All'], ['open', 'Unfinished'], ['review', 'Needs review']];
    return `
      <div class="toolbar">${filters.map(([k, label]) => `<button class="chip" aria-pressed="${filter === k}" data-action="filter" data-id="${k}" data-key="f-${k}">${label}</button>`).join('')}</div>
      <p class="muted small">${stages.map((x) => `<b>${x.label}</b>: ${x.hint.toLowerCase()}`).join(' · ')}</p>
      ${s.chapters.map((c, i) => {
        const st = L.statsFor(c.topics, state.progress);
        const visible = c.topics.filter(show);
        if (filter !== 'all' && !visible.length) return '';
        return `<details class="card ${st.total && st.mastered === st.total ? 'complete' : ''}" style="--i:${i}" data-chapter="${esc(c.id)}" ${openChapters.has(c.id) ? 'open' : ''}>
          <summary><span>${esc(numberOf(c, i))}. ${esc(c.title)}</span>${meter(st.score, c.title)}<span class="num">${st.mastered}/${st.total}</span></summary>
          ${c.ability ? `<p class="able"><b>Be able to:</b> ${esc(c.ability)}</p>` : ''}
          ${visible.map((t) => {
            const p = state.progress[t.id] || {};
            return `<div class="topic ${L.stagesDone(p) === L.STAGES.length ? 'done' : ''}">
              <span class="name">${esc(t.title)}</span>
              <span class="stages">${stages.map((x, n) => `<label class="s${n + 1}" title="${x.hint}"><input type="checkbox" data-change="stage" data-id="${esc(t.id)}" data-stage="${x.key}" data-key="${esc(t.id)}-${x.key}" ${p[x.key] ? 'checked' : ''}>${x.label}</label>`).join('')}
              <button class="flag" aria-pressed="${!!p.flagged}" aria-label="Needs review" title="Needs review" data-action="flag" data-id="${esc(t.id)}" data-key="${esc(t.id)}-flag">⚑</button></span>
            </div>`;
          }).join('')}
        </details>`;
      }).join('') || '<p class="muted">No chapters yet. Add them under Manage.</p>'}`;
  }

  function plan(s) {
    const done = state.planDone[s.id] || {};
    const ready = state.readiness[s.id] || {};
    const next = (s.plan || []).find((d) => !done[d.day]);
    const check = (kind, id, on, body) =>
      `<label class="check"><input type="checkbox" data-change="${kind}" data-id="${esc(id)}" data-key="${esc(`${kind}-${id}`)}" ${on ? 'checked' : ''}><span>${body}</span></label>`;
    const days = s.plan || [];
    if (!days.length && !s.readiness?.length) return '<p class="muted">This subject has no study plan.</p>';
    return `<section class="grid">
      <div class="card"><h2>${days.length}-day sequence</h2>
        ${days.map((d) => check('planDay', d.day, done[d.day],
          `<b>Day ${d.day}: ${esc(d.title)}</b>${next === d ? ' <span class="badge">up next</span>' : ''}<br><span class="muted small">${esc(d.detail)}</span>`)).join('')}
      </div>
      <div class="card"><h2>Exam-readiness checklist</h2>
        ${(s.readiness || []).map((r, i) => check('ready', i, ready[i], esc(r))).join('')}
      </div></section>`;
  }

  const elapsed = () => {
    const t = state.timer;
    return t ? t.banked + (t.startedAt ? Date.now() - t.startedAt : 0) : 0;
  };
  const clock = (ms) => {
    const sec = Math.floor(ms / 1000);
    return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map((n) => String(n).padStart(2, '0')).join(':');
  };

  const blockTarget = () => {
    const s = state.subjects.find((x) => x.id === state.timer?.subjectId);
    return s?.loop?.find((b) => b.name === state.timer.block)?.minutes || 50;
  };
  const ringShare = () => Math.min(1, elapsed() / (blockTarget() * 60000));

  function focus(s) {
    const loop = s.loop?.length ? s.loop : [{ name: 'Study', minutes: 50, what: '' }];
    const t = state.timer;
    const logged = (name) => state.sessions.filter((x) => x.date === today() && x.subjectId === s.id && x.block === name).reduce((a, x) => a + x.minutes, 0);
    return `<section class="grid">
      <div class="card"><h2>Timer</h2>
        <div class="dial ${t?.startedAt ? 'running' : ''}">
          <svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90"/><circle id="ring" cx="100" cy="100" r="90" pathLength="1" style="stroke-dashoffset:${1 - ringShare()}"/></svg>
          <div class="clock" id="clock">${clock(elapsed())}</div></div>
        <p class="muted">${t ? `${esc(t.block)}${t.startedAt ? '' : ' (paused)'}` : 'Start a block from the list.'}</p>
        ${t ? `<button data-action="pause" data-key="pause">${t.startedAt ? 'Pause' : 'Resume'}</button>
              <button class="primary" data-action="finish" data-key="finish">Finish and log</button>
              <button data-action="discard" data-key="discard">Discard</button>` : ''}
      </div>
      <div class="card"><h2>Daily study loop</h2>
        ${loop.map((b) => `<div class="block">
          <div><b>${esc(b.name)}</b> <span class="muted small">${hours(logged(b.name))} of ${hours(b.minutes)}</span>
          <div class="muted small">${esc(b.what)}</div>${meter(Math.min(1, logged(b.name) / b.minutes), b.name)}</div>
          <button data-action="start" data-id="${esc(b.name)}" data-key="start-${esc(b.name)}" ${t ? 'disabled' : ''}>Start</button></div>`).join('')}
      </div></section>`;
  }

  function mistakes(s) {
    const list = state.mistakes.filter((m) => m.subjectId === s.id);
    const types = lookOf(s).mistakeTypes;
    return `
      <form class="card form" data-form="mistake">
        <select name="chapter" aria-label="Chapter">${s.chapters.map((c) => `<option>${esc(c.title)}</option>`).join('')}</select>
        <select name="type" aria-label="Error type">${types.map((x) => `<option>${x}</option>`).join('')}</select>
        <input name="text" required placeholder="What went wrong, and the fix" aria-label="Mistake">
        <button class="primary">Add mistake</button>
      </form>
      <p class="muted">${types.map((x) => `${x}: ${list.filter((m) => m.type === x && !m.fixed).length} open`).join(' · ')}</p>
      ${list.slice().reverse().map((m) => `<div class="card mistake ${m.fixed ? 'done' : ''}">
        <label class="check"><input type="checkbox" data-change="fixed" data-id="${esc(m.id)}" data-key="m-${esc(m.id)}" ${m.fixed ? 'checked' : ''}>
        <span><span class="name">${esc(m.text)}</span><br><span class="muted small">${esc(m.type)} · ${esc(m.chapter)} · ${esc(m.date)} · tick once redone from a blank page</span></span></label>
        <button data-action="delMistake" data-id="${esc(m.id)}">Delete</button></div>`).join('') || '<p class="muted">No mistakes recorded yet.</p>'}`;
  }

  function data(s) {
    return `<section class="grid">
      <div class="stack">
        <form class="card form" data-form="subject"><h2>Add a subject</h2>
          <input name="code" required placeholder="Short code, e.g. ML" aria-label="Code">
          <input name="name" required placeholder="Full name" aria-label="Name">
          <button class="primary">Add subject</button></form>
        <form class="card form" data-form="chapter"><h2>Add a chapter to ${esc(s.code)}</h2>
          <input name="title" required placeholder="Chapter title" aria-label="Chapter title">
          <textarea name="topics" rows="5" required placeholder="One subtopic per line" aria-label="Subtopics"></textarea>
          <button class="primary">Add chapter</button></form>
      </div>
      <div class="stack">
        <div class="card"><h2>Backup</h2>
          <p class="muted">Progress is stored only in this browser. Export a backup regularly.</p>
          <button data-action="export">Export backup</button>
          <label class="inline">Restore <input type="file" accept=".json,application/json" data-change="import"></label></div>
        <div class="card"><h2>Remove chapters from ${esc(s.code)}</h2>
          ${s.chapters.map((c) => `<div class="block"><span>${esc(c.title)}</span><button data-action="delChapter" data-id="${esc(c.id)}">Remove</button></div>`).join('') || '<p class="muted">No chapters.</p>'}
          ${seeds.some((x) => x.id === s.id) ? '' : '<p><button data-action="delSubject">Delete this subject</button></p>'}
        </div>
      </div></section>`;
  }

  /* ---------- rendering and events ---------- */

  const renderers = { overview, syllabus, plan, focus, mistakes, data };

  let shownView = null;

  function render() {
    if (!renderers[view]) view = 'overview';
    const key = document.activeElement?.dataset?.key;
    const s = subject();
    const look = lookOf(s);
    document.documentElement.dataset.theme = look.theme;
    $('#subjects').innerHTML = state.subjects.map((x) => {
      const { score } = L.statsFor(L.allTopics(x), state.progress);
      return `<button class="chip subject s${Fx.step(score)}" aria-pressed="${x.id === s.id}" data-action="subject" data-id="${esc(x.id)}" data-key="sub-${esc(x.id)}" title="${esc(x.name)}: ${pct(score)}"><i style="--p:${score}"></i>${esc(x.code)}</button>`;
    }).join('');
    $('#title').innerHTML = `<b>${esc(s.code)}</b> <span>${esc(s.name)}</span>`;
    $('#nav').innerHTML = Object.entries(VIEWS).map(([k, label]) =>
      `<a href="#${k}" ${k === view ? 'aria-current="page"' : ''}>${k === view ? '<i></i>' : ''}<span>${label}</span></a>`).join('');
    const mark = $('#nav i');
    Fx.slideTab(mark);
    $('#nav').scrollLeft = mark.parentElement.offsetLeft - 60; // keep the active tab in view on phones
    const main = $('#main');
    // Entrance motion plays only when the view changes, not on every checkbox.
    main.classList.toggle('enter', shownView !== view + s.id);
    shownView = view + s.id;
    main.innerHTML = renderers[view](s);
    Fx.refresh(); // after layout, so the background knows where the text is
    Fx.settle(main);
    if ($('#hero')) {
      Fx.showHero($('#hero'), look.hero, {
        score: L.statsFor(L.allTopics(s), state.progress).score,
        chapters: s.chapters.map((c, i) => ({ id: c.id, label: numberOf(c, i), title: c.title, stages: c.topics.map((t) => L.stagesDone(state.progress[t.id])), score: L.statsFor(c.topics, state.progress).score })),
        onPick: (id) => { actions.openChapter(id); commit(); },
      });
    }
    if (key) document.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }

  function commit(draw = render) {
    if (!Store.save(state)) alert('Could not save: browser storage is full or blocked.');
    draw();
  }

  const byKey = (key) => document.querySelector(`[data-key="${CSS.escape(key)}"]`);

  // Called after the re-render, so it animates the new elements.
  function celebrate(el) {
    const { change: kind, key, id } = el.dataset;
    const fresh = byKey(key);
    Fx.pop(fresh?.closest('.stages label') || fresh);
    if (!el.checked) return;
    if (kind === 'planDay') Fx.burstFrom(fresh, 0.7);
    if (kind !== 'stage' || L.topicScore(state.progress[id]) < 1) return;
    const chapter = subject().chapters.find((c) => c.topics.some((t) => t.id === id));
    const st = L.statsFor(chapter.topics, state.progress);
    const whole = st.mastered === st.total;
    Fx.burstFrom(fresh, whole ? 4 : 1);
    if (whole) Fx.toast(`${lookOf(subject()).unit} mastered: ${chapter.title}`);
  }

  const touch = (id) => (state.progress[id] = { ...state.progress[id], updated: today() });

  const actions = {
    subject: (id) => { state.current = id; },
    filter: (id) => { filter = id; },
    openChapter: (id) => { openChapters.add(id); filter = 'all'; scrollTo = id; location.hash = 'syllabus'; },
    flag: (id) => { const p = touch(id); p.flagged = !p.flagged; },
    start: (name) => { state.timer = { block: name, subjectId: state.current, startedAt: Date.now(), banked: 0 }; },
    pause: () => {
      const t = state.timer;
      if (t.startedAt) { t.banked = elapsed(); t.startedAt = null; } else t.startedAt = Date.now();
    },
    finish: () => {
      const minutes = elapsed() / 60000;
      if (minutes >= 1) state.sessions.push({ date: today(), subjectId: state.timer.subjectId, block: state.timer.block, minutes: Math.round(minutes) });
      else alert('Sessions under a minute are not logged.');
      state.timer = null;
    },
    discard: () => { if (confirm('Discard this session without logging it?')) state.timer = null; },
    delMistake: (id) => { if (confirm('Delete this mistake?')) state.mistakes = state.mistakes.filter((m) => m.id !== id); },
    delChapter: (id) => {
      const s = subject();
      if (confirm('Remove this chapter from the subject?')) s.chapters = s.chapters.filter((c) => c.id !== id);
    },
    delSubject: () => {
      if (!confirm(`Delete ${subject().code} and its chapters?`)) return;
      state.subjects = state.subjects.filter((s) => s.id !== state.current);
      state.current = state.subjects[0].id;
    },
    export: () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
      a.download = `study-backup-${today()}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    },
  };

  const changes = {
    stage: (el) => { touch(el.dataset.id)[el.dataset.stage] = el.checked; },
    examDate: (el) => { subject().examDate = el.value; },
    planDay: (el) => { (state.planDone[state.current] ||= {})[el.dataset.id] = el.checked; },
    ready: (el) => { (state.readiness[state.current] ||= {})[el.dataset.id] = el.checked; },
    fixed: (el) => { state.mistakes.find((m) => m.id === el.dataset.id).fixed = el.checked; },
  };

  async function importBackup(input) {
    try {
      const next = JSON.parse(await input.files[0].text());
      if (!Store.isValid(next)) throw new Error('not a study backup');
      if (!confirm('Replace all current progress with this backup?')) return;
      state = Store.withSeeds({ ...Store.empty(), ...next }, seeds);
      commit();
    } catch (err) {
      alert(`Could not restore: ${err.message}`);
    }
  }

  const forms = {
    mistake: (f) => state.mistakes.push({ id: uid(), subjectId: state.current, chapter: f.chapter || '', type: f.type, text: f.text.trim(), date: today(), fixed: false }),
    subject: (f) => {
      const id = uid();
      state.subjects.push({ id, code: f.code.trim(), name: f.name.trim(), examDate: '', chapters: [], plan: [], readiness: [], loop: [] });
      state.current = id;
    },
    chapter: (f) => {
      const id = uid();
      const topics = f.topics.split('\n').map((x) => x.trim()).filter(Boolean).map((title, i) => ({ id: `${id}-${i}`, title }));
      subject().chapters.push({ id, title: f.title.trim(), ability: '', topics });
    },
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const before = state.current;
    actions[el.dataset.action](el.dataset.id);
    commit(state.current === before ? render : () => Fx.reveal(el, render));
  });
  document.addEventListener('change', (e) => {
    const kind = e.target.dataset.change;
    if (kind === 'import') return importBackup(e.target);
    // While a year is being typed, the date passes through values like 0002.
    if (kind === 'examDate' && e.target.value && e.target.value < '2000') return;
    if (kind) { changes[kind](e.target); commit(); celebrate(e.target); }
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    forms[e.target.dataset.form](Object.fromEntries(new FormData(e.target)));
    commit();
  });
  document.addEventListener('toggle', (e) => {
    const id = e.target.dataset?.chapter;
    if (id) openChapters[e.target.open ? 'add' : 'delete'](id);
  }, true);
  window.addEventListener('hashchange', () => { view = location.hash.slice(1) || 'overview';
    Fx.transition(() => {
      render();
      if (scrollTo) document.querySelector(`[data-chapter="${CSS.escape(scrollTo)}"]`)?.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, 0);
      scrollTo = null;
    });
  });
  // Another tab saved: reload so this one does not overwrite it with stale data.
  window.addEventListener('storage', () => { state = Store.load(seeds); render(); });
  setInterval(() => {
    const t = state.timer;
    document.title = t ? `${clock(elapsed())} ${t.block}` : 'Study Dashboard';
    if (!t) return;
    if ($('#clock')) {
      $('#clock').textContent = clock(elapsed());
      $('#ring').style.strokeDashoffset = 1 - ringShare();
    }
    if (ringShare() === 1 && !t.rang) {
      t.rang = true;
      Store.save(state);
      Fx.toast(`${t.block}: target reached. Finish and log it when you're ready.`);
      Fx.burstFrom($('#ring'), 3);
    }
  }, 500);

  render();
})();

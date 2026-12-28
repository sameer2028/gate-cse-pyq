// Progress tracker modal & summary widget for GATE CSE PYQ
(function () {
  const esc = GCP.esc;
  const P = GCP.progress;

  let filter = 'all'; // all | left | progress | done | wrong
  let includeDesc = false;
  let query = '';
  const expanded = new Set();

  function filterIds(ids, withDesc) {
    const Q = window.GATE_DATA.questions;
    return withDesc ? ids : ids.filter((id) => Q[id] && Q[id].type !== 'DESC');
  }

  function overallStats(withDesc) {
    const D = window.GATE_DATA;
    let total = 0, solved = 0, correct = 0, wrong = 0, left = 0;
    let topicsTotal = 0, topicsDone = 0, topicsLeft = 0;
    let subjectsTotal = 0, subjectsDone = 0;

    D.subjects.forEach((s) => {
      let sTotal = 0, sSolved = 0;
      s.subtopics.forEach((t) => {
        const ids = filterIds(t.ids, withDesc);
        if (!ids.length) return;
        const st = P.stats(ids);
        topicsTotal++;
        if (st.solved === st.total) topicsDone++;
        else topicsLeft++;
        sTotal += st.total;
        sSolved += st.solved;
        total += st.total;
        solved += st.solved;
        correct += st.correct;
        wrong += st.wrong;
        left += st.left;
      });
      if (sTotal > 0) {
        subjectsTotal++;
        if (sSolved === sTotal) subjectsDone++;
      }
    });

    return {
      total, solved, correct, wrong, left,
      pct: total ? Math.round((solved / total) * 100) : 0,
      wrongPct: total ? Math.round((wrong / total) * 100) : 0,
      topicsTotal, topicsDone, topicsLeft,
      subjectsTotal, subjectsDone,
    };
  }

  function practiceURL(sIdx, tVal, qCount) {
    const nameEl = document.getElementById('name');
    const name = nameEl ? nameEl.value.trim() || 'AIR 1' : 'Candidate';
    const d = Math.max(5, Math.min(600, Math.ceil((qCount || 10) * 3)));
    const p = new URLSearchParams({
      s: sIdx,
      t: tVal,
      o: 'book',
      d,
      n: name,
      x: includeDesc ? 1 : 0,
    });
    return 'exam.html?' + p.toString();
  }

  function matchesFilter(st) {
    if (filter === 'left') return st.left > 0;
    if (filter === 'progress') return (st.solved > 0 || st.wrong > 0) && st.solved < st.total;
    if (filter === 'done') return st.total > 0 && st.solved === st.total;
    if (filter === 'wrong') return st.wrong > 0;
    return true;
  }

  function progressBarHTML(st) {
    const sPct = st.total ? (st.solved / st.total) * 100 : 0;
    const wPct = st.total ? (st.wrong / st.total) * 100 : 0;
    return `<div class="tr-bar" title="${st.solved} solved, ${st.wrong} wrong, ${st.left} left">
      <span class="tr-bar-ok" style="width:${sPct.toFixed(1)}%"></span>
      <span class="tr-bar-bad" style="width:${wPct.toFixed(1)}%"></span>
    </div>`;
  }

  function badgeHTML(st) {
    if (st.total > 0 && st.solved === st.total) return '<span class="tr-badge done">Done</span>';
    if (st.solved === 0 && st.wrong === 0) return '<span class="tr-badge todo">Not started</span>';
    return `<span class="tr-badge left">${st.left + st.wrong} left</span>`;
  }

  function renderModal() {
    const modal = document.getElementById('progressModal');
    const body = document.getElementById('progressBody');
    if (!modal || !body || !window.GATE_DATA) return;

    const D = window.GATE_DATA;
    const ov = overallStats(includeDesc);
    const q = query.trim().toLowerCase();

    const subjectsHTML = D.subjects.map((s, si) => {
      const sIds = filterIds(s.subtopics.flatMap((t) => t.ids), includeDesc);
      if (!sIds.length) return '';
      const sSt = P.stats(sIds);
      const sMatchQuery = !q || s.name.toLowerCase().includes(q);

      const subRows = s.subtopics.map((t, ti) => {
        const tIds = filterIds(t.ids, includeDesc);
        if (!tIds.length) return '';
        const tSt = P.stats(tIds);
        const qOk = sMatchQuery || t.name.toLowerCase().includes(q);
        if (!qOk || !matchesFilter(tSt)) return '';
        const hasAny = tSt.solved > 0 || tSt.wrong > 0;
        return `<div class="tr-sub">
          <div class="tr-sub-main">
            <span class="tr-sub-name">${esc(t.name)}</span>
            ${badgeHTML(tSt)}
          </div>
          <div class="tr-sub-right">
            ${progressBarHTML(tSt)}
            <span class="tr-counts"><b>${tSt.solved}</b>/${tSt.total}${tSt.wrong ? ` <span class="cross">(${tSt.wrong} wrong)</span>` : ''}</span>
            <a class="btn small primary tr-go" href="${practiceURL(si, ti, tSt.total)}">Practice</a>
            ${hasAny ? `<button type="button" class="btn small tr-reset-sub" data-reset-sub="${si}:${ti}" title="Reset this subtopic">Reset</button>` : ''}
          </div>
        </div>`;
      }).filter(Boolean).join('');

      if (!subRows && (!sMatchQuery || !matchesFilter(sSt))) return '';
      if (!subRows && q) return '';
      if (!subRows && filter !== 'all') return '';

      const isOpen = expanded.has(si) || Boolean(q);
      return `<div class="tr-subj ${isOpen ? 'open' : ''}">
        <div class="tr-subj-head" data-toggle-subj="${si}">
          <div class="tr-subj-title">
            <span class="tr-chev">${isOpen ? '&#9662;' : '&#9656;'}</span>
            <span class="tr-subj-name">${esc(s.name)}</span>
            ${badgeHTML(sSt)}
          </div>
          <div class="tr-subj-right">
            ${progressBarHTML(sSt)}
            <span class="tr-counts"><b>${sSt.solved}</b>/${sSt.total} (${sSt.pct}%)${sSt.wrong ? ` <span class="cross">&middot; ${sSt.wrong} wrong</span>` : ''}</span>
            <a class="btn small tr-go" href="${practiceURL(si, 'all', sSt.total)}" data-stop-toggle>Practice</a>
          </div>
        </div>
        <div class="tr-subs">${subRows || '<div class="tr-empty">No matching subtopics.</div>'}</div>
      </div>`;
    }).filter(Boolean).join('');

    const filterBtn = (id, label) => `<button type="button" class="tr-pill ${filter === id ? 'active' : ''}" data-filter="${id}">${label}</button>`;

    body.innerHTML = `
      <div class="tr-stats">
        <div class="tr-stat"><span class="tr-stat-lbl">Solved</span><span class="tr-stat-val tick">${ov.solved} <small>/ ${ov.total} (${ov.pct}%)</small></span></div>
        <div class="tr-stat"><span class="tr-stat-lbl">Wrong (Retry)</span><span class="tr-stat-val cross">${ov.wrong}</span></div>
        <div class="tr-stat"><span class="tr-stat-lbl">Questions Left</span><span class="tr-stat-val">${ov.left}</span></div>
        <div class="tr-stat"><span class="tr-stat-lbl">Topics Left</span><span class="tr-stat-val">${ov.topicsLeft} <small>/ ${ov.topicsTotal}</small></span></div>
      </div>
      <div class="tr-overall-bar">
        ${progressBarHTML(ov)}
        <div class="tr-overall-meta">
          <span>Subjects completed: <b>${ov.subjectsDone}</b> / ${ov.subjectsTotal}</span>
          <span>Subtopics completed: <b>${ov.topicsDone}</b> / ${ov.topicsTotal}</span>
        </div>
      </div>
      <div class="tr-controls">
        <div class="tr-pills">
          ${filterBtn('all', 'All')}
          ${filterBtn('left', 'Unattempted')}
          ${filterBtn('progress', 'In Progress')}
          ${filterBtn('wrong', 'Wrong')}
          ${filterBtn('done', 'Done')}
        </div>
        <div class="tr-ctrl-right">
          <label class="tr-check"><input type="checkbox" id="trDescToggle" ${includeDesc ? 'checked' : ''}> Include descriptive</label>
          <input type="search" id="trSearch" class="tr-search" placeholder="Search topic..." value="${esc(query)}">
        </div>
      </div>
      <div class="tr-list">${subjectsHTML || '<div class="tr-empty">No topics match this filter.</div>'}</div>
    `;

    // preserve focus in search box when typing
    const searchEl = document.getElementById('trSearch');
    if (searchEl && document.activeElement && document.activeElement.id === 'trSearch') {
      searchEl.focus();
    }
  }

  function renderHomeCard() {
    const el = document.getElementById('homeProgress');
    if (!el || !window.GATE_DATA) return;
    const ov = overallStats(false);
    el.innerHTML = `
      <div class="card-head tr-home-head">
        <span>Your Progress</span>
        <span class="tr-home-pct">${ov.solved} / ${ov.total} solved (${ov.pct}%)</span>
      </div>
      <div class="card-body tr-home-body">
        ${progressBarHTML(ov)}
        <div class="tr-home-meta">
          <span><b class="tick">${ov.solved}</b> solved</span>
          <span><b class="cross">${ov.wrong}</b> wrong to retry</span>
          <span><b>${ov.left}</b> left</span>
          <span><b>${ov.topicsLeft}</b> / ${ov.topicsTotal} topics left</span>
          <button type="button" class="btn small primary" id="openTrackerBtn">View Topics &amp; Tracker</button>
        </div>
      </div>`;
    const btn = document.getElementById('openTrackerBtn');
    if (btn) btn.addEventListener('click', open);
  }

  function updateNavBadge() {
    const btn = document.getElementById('progressLink');
    if (!btn || !window.GATE_DATA) return;
    const ov = overallStats(false);
    btn.title = `${ov.solved} / ${ov.total} solved · ${ov.topicsLeft} topics left`;
  }

  function open() {
    const modal = document.getElementById('progressModal');
    if (!modal) return;
    renderModal();
    modal.classList.add('open');
  }

  function exportJSON() {
    const data = JSON.stringify({ v: 1, exportedAt: new Date().toISOString(), progress: P.getAll() }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gate-cse-pyq-progress.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function importJSON(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const map = parsed && parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : parsed;
        if (!map || typeof map !== 'object' || Array.isArray(map)) throw new Error('Invalid format');
        P.replaceAll(map);
        renderModal();
      } catch (err) {
        alert('Could not import progress file. Make sure it is a valid JSON export.');
      }
    };
    reader.readAsText(file);
  }

  function wire() {
    const modal = document.getElementById('progressModal');
    if (modal) {
      GCP.wireModal(modal);
      const body = document.getElementById('progressBody');
      if (body) {
        body.addEventListener('click', (e) => {
          if (e.target.closest('[data-stop-toggle]')) return;
          const fb = e.target.closest('[data-filter]');
          if (fb) { filter = fb.dataset.filter; renderModal(); return; }
          const rb = e.target.closest('[data-reset-sub]');
          if (rb) {
            const [si, ti] = rb.dataset.resetSub.split(':').map(Number);
            const t = window.GATE_DATA.subjects[si].subtopics[ti];
            if (confirm(`Reset saved progress for "${t.name}"?`)) {
              P.reset(t.ids);
              renderModal();
            }
            return;
          }
          const sh = e.target.closest('[data-toggle-subj]');
          if (sh) {
            const si = +sh.dataset.toggleSubj;
            if (expanded.has(si)) expanded.delete(si);
            else expanded.add(si);
            renderModal();
          }
        });
        body.addEventListener('change', (e) => {
          if (e.target.id === 'trDescToggle') { includeDesc = e.target.checked; renderModal(); }
        });
        body.addEventListener('input', (e) => {
          if (e.target.id === 'trSearch') {
            query = e.target.value;
            const pos = e.target.selectionStart;
            renderModal();
            const ns = document.getElementById('trSearch');
            if (ns) { ns.focus(); try { ns.setSelectionRange(pos, pos); } catch (_) {} }
          }
        });
      }

      const expBtn = document.getElementById('trExportBtn');
      const impInput = document.getElementById('trImportInput');
      const impBtn = document.getElementById('trImportBtn');
      const rstBtn = document.getElementById('trResetAllBtn');
      if (expBtn) expBtn.addEventListener('click', exportJSON);
      if (impBtn && impInput) impBtn.addEventListener('click', () => impInput.click());
      if (impInput) impInput.addEventListener('change', () => {
        if (impInput.files && impInput.files[0]) importJSON(impInput.files[0]);
        impInput.value = '';
      });
      if (rstBtn) rstBtn.addEventListener('click', () => {
        if (confirm('Reset ALL saved progress across every subject? This cannot be undone.')) {
          P.reset();
          renderModal();
        }
      });
    }

    const navBtn = document.getElementById('progressLink');
    if (navBtn) navBtn.addEventListener('click', open);

    window.addEventListener('gcp-progress-change', () => {
      renderHomeCard();
      updateNavBadge();
      if (modal && modal.classList.contains('open')) renderModal();
    });

    renderHomeCard();
    updateNavBadge();
  }

  wire();

  window.GCP.tracker = { open, renderModal, renderHomeCard, overallStats };
})();

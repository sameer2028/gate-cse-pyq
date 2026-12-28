// GATE CSE PYQ - exam screen
(function () {
  const D = window.GATE_DATA;
  const $ = (id) => document.getElementById(id);
  const esc = GCP.esc;
  const P = new URLSearchParams(location.search);

  // ---------------- build the paper ----------------
  const subj = D.subjects[+P.get('s') || 0];
  const tsel = P.get('t') || 'all';
  const subs = tsel === 'all' ? subj.subtopics : [subj.subtopics[+tsel]].filter(Boolean);
  const withDesc = P.get('x') === '1';
  const order = P.get('o') || 'book';
  const durSec = Math.max(1, +P.get('d') || 30) * 60;
  const candidate = P.get('n') || 'Candidate';
  const paperTitle = `${subj.name} - ${tsel === 'all' ? 'All Subtopics' : subs[0].name}`;

  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sections = [];
  const Q = []; // flat question list
  subs.forEach((s) => {
    let ids = s.ids.filter((id) => withDesc || D.questions[id].type !== 'DESC');
    if (!ids.length) return;
    if (order === 'new') ids = ids.slice().sort((a, b) => (D.questions[b].year || 0) - (D.questions[a].year || 0));
    if (order === 'old') ids = ids.slice().sort((a, b) => (D.questions[a].year || 0) - (D.questions[b].year || 0));
    if (order === 'random') ids = shuffle(ids.slice());
    const sec = { name: s.name, start: Q.length, end: Q.length + ids.length };
    ids.forEach((id) => Q.push({ q: D.questions[id], sec: sections.length }));
    sections.push(sec);
  });

  if (!Q.length) {
    document.body.innerHTML = '<p style="padding:40px;font-size:18px">No questions match this selection. <a href="index.html">Back to Home</a></p>';
    return;
  }

  // ---------------- state ----------------
  const N = Q.length;
  const visited = new Array(N).fill(false);
  const saved = new Array(N).fill(null);
  const marked = new Array(N).fill(false);
  let cur = 0;
  let draft = null;
  let mode = 'exam'; // exam | results | review
  let remaining = durSec, running = false, started = false, timerId = null, startedAt = null, usedSec = 0;
  let results = null;

  const status = (i) => {
    if (!visited[i]) return 'nv';
    if (marked[i]) return saved[i] != null ? 'amr' : 'mr';
    return saved[i] != null ? 'ans' : 'na';
  };
  const letters = (q) => {
    const L = ['A', 'B', 'C', 'D'];
    if (/E/.test(q.answer)) L.push('E');
    return L;
  };

  // ---------------- scoring ----------------
  function evaluate(q, ans) {
    const key = (q.answer || '').trim();
    if (q.type === 'DESC' || !key || /^(N\/A|TBA)$/i.test(key)) return { res: 'unscored', m: 0 };
    if (key === 'X') return { res: 'bonus', m: q.marks };
    if (ans == null || ans === '') return { res: 'skip', m: 0 };
    if (q.type === 'MCQ') {
      const ok = key.split(';').map((s) => s.trim()).includes(ans);
      return ok ? { res: 'correct', m: q.marks } : { res: 'wrong', m: -q.neg };
    }
    if (q.type === 'MSQ') {
      const norm = (s) => s.split(';').map((x) => x.trim()).filter(Boolean).sort().join(';');
      return norm(key) === norm(ans) ? { res: 'correct', m: q.marks } : { res: 'wrong', m: 0 };
    }
    // NAT: "12", "1.5 : 1.6", or several ranges separated by ';'
    const x = parseFloat(ans);
    if (isNaN(x)) return { res: 'wrong', m: 0 };
    const ok = key.split(';').some((part) => {
      const nums = part.split(':').map((s) => parseFloat(s.trim())).filter((v) => !isNaN(v));
      if (!nums.length) return false;
      const lo = Math.min(...nums), hi = Math.max(...nums), eps = 1e-9;
      return x >= lo - eps && x <= hi + eps;
    });
    return ok ? { res: 'correct', m: q.marks } : { res: 'wrong', m: 0 };
  }

  // ---------------- static bits ----------------
  $('paperName').textContent = paperTitle;
  $('candName').textContent = candidate;
  $('paperTab').innerHTML = `${esc(paperTitle.length > 42 ? paperTitle.slice(0, 40) + '...' : paperTitle)} <span class="ico info">i</span>`;
  $('paperTab').title = paperTitle;
  document.title = 'GATE CSE PYQ - ' + paperTitle;

  const calc = new Calculator($('calc'));
  $('calcBtn').addEventListener('click', () => {
    const el = $('calc');
    if (!el.style.left) {
      const r = $('qArea').getBoundingClientRect();
      el.style.left = Math.max(10, r.right - 640) + 'px';
      el.style.top = Math.max(10, r.top + 60) + 'px';
    }
    calc.toggle();
    if (el.classList.contains('open')) track('calculator_open');
  });

  // ---------------- rendering ----------------
  const shape = (cls, n, extra = '') => `<span class="st ${cls}" ${extra}>${n}</span>`;

  function counts(sec) {
    const c = { ans: 0, na: 0, nv: 0, mr: 0, amr: 0 };
    for (let i = sec.start; i < sec.end; i++) c[status(i)]++;
    return c;
  }

  function renderSections() {
    const secIdx = Q[cur].sec;
    $('sectionTabs').innerHTML = sections.map((s, k) =>
      `<div class="tab ${k === secIdx ? '' : 'inactive'}" data-sec="${k}">${esc(s.name)} <span class="ico info">i</span></div>`).join('');
    const active = $('sectionTabs').querySelector('.tab:not(.inactive)');
    if (active) {
      const strip = $('sectionTabs');
      const l = active.offsetLeft - strip.offsetLeft;
      if (l < strip.scrollLeft || l + active.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = l - 20;
    }
  }

  const secPop = document.createElement('div');
  secPop.className = 'sec-pop';
  document.body.appendChild(secPop);
  $('sectionTabs').addEventListener('mouseover', (e) => {
    const t = e.target.closest('[data-sec]');
    if (!t) return;
    const s = sections[+t.dataset.sec], c = counts(s), r = t.getBoundingClientRect();
    secPop.innerHTML = `<div class="hd">${esc(s.name)}</div>
      <div class="bd">
        <div class="item">${shape('ans', c.ans)} Answered</div>
        <div class="item">${shape('na', c.na)} Not Answered</div>
        <div class="item">${shape('nv', c.nv)} Not Visited</div>
        <div class="item">${shape('mr', c.mr)} Marked for Review</div>
        <div class="item">${shape('amr', c.amr)} Answered &amp; Marked for Review</div>
      </div>`;
    secPop.style.left = Math.min(r.left, window.innerWidth - 320) + 'px';
    secPop.style.top = r.bottom + 4 + 'px';
    secPop.style.display = 'block';
  });
  $('sectionTabs').addEventListener('mouseleave', () => { secPop.style.display = 'none'; });
  $('sectionTabs').addEventListener('mouseout', (e) => {
    if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('[data-sec]')) secPop.style.display = 'none';
  });

  function renderSide() {
    const sec = sections[Q[cur].sec];
    const c = counts(sec);
    $('legend').innerHTML = `
      <div class="item">${shape('ans', c.ans)} Answered</div>
      <div class="item">${shape('na', c.na)} Not Answered</div>
      <div class="item">${shape('nv', c.nv)} Not Visited</div>
      <div class="item">${shape('mr', c.mr)} Marked for Review</div>
      <div class="item full">${shape('amr', c.amr)} Answered &amp; Marked for Review (will also be evaluated)</div>`;
    $('sectionBar').textContent = sec.name;
    $('sectionBar').title = sec.name;
    let html = '';
    for (let i = sec.start; i < sec.end; i++) {
      let cls = status(i);
      let title = '';
      if (mode !== 'exam' && results) {
        const r = results.per[i].res;
        title = { correct: 'Correct', wrong: 'Wrong', skip: 'Not attempted', unscored: 'Not scored', bonus: 'Marks to all' }[r];
      }
      html += `<button class="st ${cls} ${i === cur && mode !== 'results' ? 'current' : ''}" data-i="${i}" title="${title}">${i + 1}</button>`;
    }
    $('palette').innerHTML = html;
  }

  function detailsHTML(q, showKey) {
    const key = esc(q.answer || 'N/A');
    const link = q.url
      ? `<a class="gbtn" href="${esc(q.url)}" target="_blank" rel="noopener">Answer Link &#8599;</a>` : '';
    const noKey = /^(N\/A|TBA|)$/i.test((q.answer || '').trim());
    const keyBtn = noKey ? '' : `<button class="gbtn key-toggle ${showKey ? 'shown' : ''}" data-key="${key}">${showKey ? 'Answer Key: ' + key : 'Answer Key'}</button>`;
    const pst = GCP.progress.get(q.id);
    const isSolved = pst === 'c' || pst === 's';
    const solvedLabel = pst === 'c' ? '&#10004; Solved (Correct)' : pst === 's' ? '&#10004; Solved' : pst === 'w' ? 'Wrong &middot; Mark Solved' : 'Mark Solved';
    const solvedCls = isSolved ? 'is-solved' : pst === 'w' ? 'is-wrong' : '';
    const solvedBtn = `<button type="button" class="sbtn solved-toggle ${solvedCls}" data-qid="${esc(q.id)}" title="Toggle solved status in your progress tracker">${solvedLabel}</button>`;
    return link + keyBtn + solvedBtn;
  }

  function renderResponse(q) {
    const box = $('response');
    const review = mode === 'review';
    const userAns = saved[cur];
    if (q.type === 'MCQ' || q.type === 'MSQ') {
      const multi = q.type === 'MSQ';
      const sel = (draft || '').split(';').filter(Boolean);
      const keyL = (q.answer || '').split(';').map((s) => s.trim());
      const userL = (userAns || '').split(';');
      box.innerHTML = '<div class="options">' + letters(q).map((L) => {
        let cls = '';
        if (review && /^[A-E](;[A-E])*$/.test(q.answer.replace(/\s/g, ''))) {
          if (keyL.includes(L)) cls = 'correct';
          else if (userL.includes(L)) cls = 'wrong';
        }
        return `<label class="opt ${cls}"><input type="${multi ? 'checkbox' : 'radio'}" name="opt" value="${L}"
          ${sel.includes(L) ? 'checked' : ''} ${review ? 'disabled' : ''}> ${L}</label>`;
      }).join('') + '</div>';
      box.querySelectorAll('input').forEach((inp) => inp.addEventListener('change', () => {
        if (multi) {
          const v = [...box.querySelectorAll('input:checked')].map((x) => x.value).sort().join(';');
          draft = v || null;
        } else draft = inp.value;
      }));
    } else if (q.type === 'NAT') {
      box.innerHTML = `<div class="nat">
          <input type="text" id="natIn" value="${esc(draft || '')}" ${review ? 'disabled' : ''} placeholder="Enter your answer" autocomplete="off">
          ${review ? '' : `<div class="keypad">
            <button class="wide" data-kp="bs">Backspace</button>
            ${['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', '-'].map((k) => `<button data-kp="${k}">${k}</button>`).join('')}
            <button class="wide" data-kp="clr">Clear All</button>
          </div>`}
        </div>`;
      const inp = $('natIn');
      const sync = () => { inp.value = inp.value.replace(/[^0-9.\-]/g, ''); draft = inp.value.trim() || null; };
      inp.addEventListener('input', sync);
      box.querySelectorAll('[data-kp]').forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.kp;
        if (k === 'bs') inp.value = inp.value.slice(0, -1);
        else if (k === 'clr') inp.value = '';
        else if (k === '-') inp.value = inp.value.startsWith('-') ? inp.value.slice(1) : '-' + inp.value;
        else if (!(k === '.' && inp.value.includes('.'))) inp.value += k;
        sync();
      }));
    } else {
      box.innerHTML = `<div class="desc-note">Descriptive question &ndash; there is no answer key, so it is not scored.
        Use the answer link below to compare your solution.
        <textarea id="descIn" placeholder="Your notes (optional)" ${review ? 'disabled' : ''}>${esc(draft || '')}</textarea></div>`;
      $('descIn').addEventListener('input', (e) => { draft = e.target.value.trim() ? e.target.value : null; });
    }

    if (review && results) {
      const r = results.per[cur];
      const label = { correct: '<span class="tick">&#10004; Correct</span>', wrong: '<span class="cross">&#10008; Wrong</span>',
        skip: '<span class="muted">Not attempted</span>', unscored: '<span class="muted">Not scored</span>', bonus: '<span class="tick">Marks to all</span>' }[r.res];
      box.insertAdjacentHTML('beforeend', `<p style="font-size:16px;margin-top:16px">Your answer: <b>${esc(userAns || '-')}</b>
        &nbsp;|&nbsp; ${label} &nbsp;|&nbsp; Marks: <b>${r.m > 0 ? '+' : ''}${+r.m.toFixed(2)}</b></p>`);
    }
  }

  function render() {
    const { q } = Q[cur];
    $('qType').textContent = GCP.TYPE_NAMES[q.type];
    $('qMarks').textContent = q.type === 'DESC' ? '-' : q.marks;
    $('qNeg').textContent = q.type === 'DESC' ? '-' : q.neg;
    $('qHead').textContent = `Question No. ${cur + 1}`;
    $('qImg').src = q.img;
    $('qImg').alt = q.title;
    renderResponse(q);
    $('details').innerHTML = detailsHTML(q, mode === 'review');
    $('qArea').scrollTop = 0;
    renderSections();
    renderSide();
    $('prevBtn').disabled = cur === 0;
  }

  function goTo(i) {
    cur = Math.max(0, Math.min(N - 1, i));
    if (mode === 'exam') visited[cur] = true;
    draft = saved[cur];
    render();
  }
  const next = () => goTo(cur + 1 < N ? cur + 1 : 0);

  // ---------------- buttons ----------------
  $('saveBtn').addEventListener('click', () => {
    if (mode === 'review') return next();
    saved[cur] = draft != null && draft !== '' ? draft : null;
    marked[cur] = false;
    next();
  });
  $('markBtn').addEventListener('click', () => {
    saved[cur] = draft != null && draft !== '' ? draft : null;
    marked[cur] = true;
    next();
  });
  $('clearBtn').addEventListener('click', () => {
    draft = null;
    saved[cur] = null;
    render();
  });
  $('prevBtn').addEventListener('click', () => goTo(cur - 1));
  $('palette').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    if (mode === 'results') enterReview(+b.dataset.i);
    else goTo(+b.dataset.i);
  });
  $('sectionTabs').addEventListener('click', (e) => {
    const t = e.target.closest('[data-sec]');
    if (t) {
      const s = sections[+t.dataset.sec];
      if (mode === 'results') enterReview(s.start);
      else goTo(s.start);
    }
  });
  const scrollStrip = (d) => { $('sectionTabs').scrollLeft += d; };
  $('secLeft').addEventListener('click', () => scrollStrip(-250));
  $('secRight').addEventListener('click', () => scrollStrip(250));
  $('details').addEventListener('click', (e) => {
    if (e.target.closest('a.gbtn')) track('answer_link_click', { question: Q[cur].q.exam, subject: subj.name });
    const sb = e.target.closest('.solved-toggle');
    if (sb) {
      const q = Q[cur].q;
      const curSt = GCP.progress.get(q.id);
      const nextSt = curSt === 'c' || curSt === 's' ? null : 's';
      GCP.progress.set(q.id, nextSt);
      $('details').innerHTML = detailsHTML(q, Boolean($('details').querySelector('.key-toggle.shown')));
      return;
    }
    const t = e.target.closest('.key-toggle');
    if (!t) return;
    if (!t.classList.contains('shown')) track('answer_key_view', { question: Q[cur].q.exam, subject: subj.name });
    const shown = t.classList.toggle('shown');
    t.textContent = shown ? 'Answer Key: ' + t.dataset.key : 'Answer Key';
  });
  $('collapseBtn').addEventListener('click', () => { $('sideCol').classList.add('collapsed'); $('expandBtn').style.display = 'flex'; });
  $('expandBtn').addEventListener('click', () => { $('sideCol').classList.remove('collapsed'); $('expandBtn').style.display = 'none'; });

  // ---------------- timer ----------------
  const hms = (s) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
  function showTime() {
    $('timeLeft').textContent = hms(Math.max(0, remaining));
    $('timerBox').classList.toggle('low', started && remaining <= 300);
  }
  $('startTimeBtn').addEventListener('click', () => {
    const btn = $('startTimeBtn');
    if (!running) {
      running = true; started = true;
      btn.textContent = 'Pause'; btn.classList.add('pause');
      timerId = setInterval(() => {
        remaining--; usedSec++;
        showTime();
        if (remaining <= 0) {
          clearInterval(timerId);
          alert('Time is up! Your test will be submitted now.');
          finish();
        }
      }, 1000);
    } else {
      running = false; clearInterval(timerId);
      btn.textContent = 'Resume'; btn.classList.remove('pause');
    }
  });
  showTime();

  // ---------------- modals ----------------
  ['instrModal', 'paperModal', 'submitModal'].forEach((id) => GCP.wireModal($(id)));
  $('instrLink').addEventListener('click', () => { $('instrBody').innerHTML = GCP.instructionsHTML(); $('instrModal').classList.add('open'); });
  $('paperLink').addEventListener('click', () => {
    $('paperBody').innerHTML = Q.map(({ q }, i) => `
      <div class="qp-item" data-go="${i}" style="cursor:pointer" title="Go to this question">
        <div class="qn">Question No. ${i + 1} <span class="muted" style="font-weight:normal">&middot; ${esc(sections[Q[i].sec].name)} &middot; ${GCP.TYPE_NAMES[q.type]}</span></div>
        <img src="${esc(q.img)}" loading="lazy" alt="">
      </div>`).join('');
    $('paperModal').classList.add('open');
  });
  $('paperBody').addEventListener('click', (e) => {
    const it = e.target.closest('[data-go]');
    if (!it) return;
    $('paperModal').classList.remove('open');
    if (mode === 'results') enterReview(+it.dataset.go);
    else goTo(+it.dataset.go);
  });

  $('submitBtn').addEventListener('click', () => {
    if (mode !== 'exam') { location.href = 'index.html'; return; }
    const rows = sections.map((s) => {
      const c = counts(s);
      return `<tr><td style="text-align:left">${esc(s.name)}</td><td>${s.end - s.start}</td><td>${c.ans}</td><td>${c.na}</td><td>${c.mr}</td><td>${c.amr}</td><td>${c.nv}</td></tr>`;
    }).join('');
    $('submitBody').innerHTML = `<table>
        <tr><th>Section Name</th><th>No. of Questions</th><th>Answered</th><th>Not Answered</th><th>Marked for Review</th><th>Answered &amp; Marked for Review</th><th>Not Visited</th></tr>
        ${rows}</table>
      <p style="text-align:center;font-weight:bold;margin-top:18px">Are you sure you want to submit? You will not be able to change your answers after this.</p>`;
    $('submitModal').classList.add('open');
  });
  $('confirmSubmit').addEventListener('click', () => { $('submitModal').classList.remove('open'); finish(); });

  // ---------------- results & review ----------------
  function finish() {
    if (mode !== 'exam') return;
    running = false; clearInterval(timerId);
    mode = 'results';
    const per = Q.map(({ q }, i) => evaluate(q, saved[i]));
    let score = 0, total = 0;
    const c = { correct: 0, wrong: 0, skip: 0, unscored: 0, bonus: 0 };
    const updates = {};
    per.forEach((r, i) => {
      c[r.res]++;
      score += r.m;
      if (r.res !== 'unscored') total += Q[i].q.marks;
      if (r.res === 'correct' || r.res === 'bonus') updates[Q[i].q.id] = 'c';
      else if (r.res === 'wrong') updates[Q[i].q.id] = 'w';
    });
    GCP.progress.setMany(updates);
    results = { per, score, total, c };
    track('test_submit', { subject: subj.name, subtopic: tsel === 'all' ? 'All subtopics' : subs[0].name, score: +score.toFixed(2), total, correct: c.correct, wrong: c.wrong, skipped: c.skip, time_sec: usedSec, auto: remaining <= 0 });
    showResults();
  }

  function showResults() {
    mode = 'results';
    const { per, score, total, c } = results;
    $('qArea').style.display = 'none';
    $('reviewBanner').style.display = 'none';
    $('bottomBar').style.display = 'none';
    $('results').style.display = 'block';
    document.querySelector('.qtype-row').style.display = 'none';
    $('timerBox').innerHTML = `Time Taken : ${hms(usedSec)}`;
    $('submitBtn').textContent = 'Home';
    $('markBtn').style.display = $('clearBtn').style.display = 'none';
    $('saveBtn').textContent = 'Next';
    const attempted = c.correct + c.wrong;
    const rows = Q.map(({ q }, i) => {
      const r = per[i];
      const res = { correct: '<span class="tick">&#10004;</span>', wrong: '<span class="cross">&#10008;</span>', skip: '<span class="muted">&ndash;</span>',
        unscored: '<span class="muted">n/a</span>', bonus: '<span class="tick">bonus</span>' }[r.res];
      return `<tr>
        <td>${i + 1}</td><td style="text-align:left">${esc(sections[Q[i].sec].name)}</td><td style="text-align:left">${esc(q.exam)}</td>
        <td>${GCP.TYPE_NAMES[q.type]}</td><td>${esc(saved[i] || '-')}</td><td>${/^(N\/A|TBA|)$/i.test((q.answer || '').trim()) ? '-' : esc(q.answer)}</td><td>${res}</td>
        <td>${r.m > 0 ? '+' : ''}${+r.m.toFixed(2)}</td>
        <td><button class="btn small" data-review="${i}">Review</button></td>
        <td>${q.url ? `<a href="${esc(q.url)}" target="_blank" rel="noopener" class="green">Answer</a>` : '-'}</td></tr>`;
    }).join('');
    $('results').innerHTML = `
      <h2>Result &ndash; ${esc(paperTitle)}</h2>
      <div class="score-cards">
        <div class="score-card">Score<div class="v">${+score.toFixed(2)} / ${total}</div></div>
        <div class="score-card">Correct<div class="v tick">${c.correct}</div></div>
        <div class="score-card">Wrong<div class="v cross">${c.wrong}</div></div>
        <div class="score-card">Not Attempted<div class="v">${c.skip}</div></div>
        <div class="score-card">Accuracy<div class="v">${attempted ? Math.round((c.correct / attempted) * 100) : 0}%</div></div>
        <div class="score-card">Time Taken<div class="v">${hms(usedSec)}</div></div>
      </div>
      ${c.unscored ? `<p class="muted">${c.unscored} question(s) have no answer key in the source and were not scored.</p>` : ''}
      <p class="muted" style="margin:0 0 12px">Progress saved automatically &mdash; <button type="button" class="btn small" id="resultsTrackerBtn">View Progress Tracker</button></p>
      <div class="tbl-wrap"><table>
        <tr><th>Q.No.</th><th>Section</th><th>Exam</th><th>Type</th><th>Your Answer</th><th>Answer Key</th><th>Result</th><th>Marks</th><th></th><th>Link</th></tr>
        ${rows}
      </table></div>
      <p style="margin-top:20px"><a href="index.html" class="btn primary" style="text-decoration:none">Take another test</a></p>`;
    renderSections();
    renderSide();
  }
  $('results').addEventListener('click', (e) => {
    if (e.target.closest('#resultsTrackerBtn')) { GCP.tracker.open(); return; }
    const b = e.target.closest('[data-review]');
    if (b) enterReview(+b.dataset.review);
  });

  function enterReview(i) {
    mode = 'review';
    $('results').style.display = 'none';
    $('qArea').style.display = '';
    $('reviewBanner').style.display = 'flex';
    document.querySelector('.qtype-row').style.display = '';
    $('bottomBar').style.display = 'flex';
    goTo(i);
  }
  $('backResults').addEventListener('click', showResults);

  window.addEventListener('beforeunload', (e) => {
    if (mode === 'exam' && saved.some((s) => s != null)) { e.preventDefault(); e.returnValue = ''; }
  });

  goTo(0);
})();

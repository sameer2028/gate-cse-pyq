// Home page: pick subject + subtopic, then open the exam screen
(function () {
  const D = window.GATE_DATA;
  const $ = (id) => document.getElementById(id);
  const subjSel = $('subject'), subSel = $('subtopic'), durIn = $('duration');
  let durTouched = false;

  D.subjects.forEach((s, i) => {
    const total = s.subtopics.reduce((n, t) => n + t.ids.length, 0);
    subjSel.add(new Option(`${s.name} (${total})`, i));
  });

  function selectedIds() {
    const s = D.subjects[subjSel.value];
    const subs = subSel.value === 'all' ? s.subtopics : [s.subtopics[subSel.value]];
    const withDesc = $('desc').checked;
    return subs.flatMap((t) => t.ids).filter((id) => withDesc || D.questions[id].type !== 'DESC');
  }

  function fillSubtopics() {
    const s = D.subjects[subjSel.value];
    subSel.innerHTML = '';
    const total = s.subtopics.reduce((n, t) => n + t.ids.length, 0);
    subSel.add(new Option(`All subtopics (${total})`, 'all'));
    s.subtopics.forEach((t, i) => subSel.add(new Option(`${t.name} (${t.ids.length})`, i)));
    update();
  }

  function update() {
    const ids = selectedIds();
    const c = { MCQ: 0, MSQ: 0, NAT: 0, DESC: 0 };
    let marks = 0;
    ids.forEach((id) => { const q = D.questions[id]; c[q.type]++; if (q.type !== 'DESC') marks += q.marks; });
    if (!durTouched) durIn.value = Math.max(5, Math.ceil(ids.length * 3));
    const st = GCP.progress.stats(ids);
    $('summary').innerHTML = ids.length
      ? `<b>${ids.length}</b> questions &nbsp;&middot;&nbsp; MCQ: ${c.MCQ} &nbsp; MSQ: ${c.MSQ} &nbsp; NAT: ${c.NAT}` +
        (c.DESC ? ` &nbsp; Descriptive: ${c.DESC}` : '') + ` &nbsp;&middot;&nbsp; Total marks: <b>${marks}</b>` +
        `<div class="summary-prog">Progress: <b class="tick">${st.solved}</b> solved` +
        (st.wrong ? ` &middot; <b class="cross">${st.wrong}</b> wrong` : '') +
        ` &middot; <b>${st.left}</b> left (${st.pct}%)</div>`
      : '<span class="red">No questions here. Tick "Include descriptive questions" or choose another subtopic.</span>';
    $('startBtn').disabled = !ids.length;
  }

  subjSel.addEventListener('change', fillSubtopics);
  subSel.addEventListener('change', update);
  $('desc').addEventListener('change', update);
  durIn.addEventListener('input', () => { durTouched = true; });

  $('startBtn').addEventListener('click', () => {
    const s = D.subjects[subjSel.value];
    const p = new URLSearchParams({
      s: subjSel.value,
      t: subSel.value,
      o: $('order').value,
      d: Math.max(1, parseInt(durIn.value, 10) || 30),
      n: $('name').value.trim() || 'Candidate',
      x: $('desc').checked ? 1 : 0,
    });
    const subName = subSel.value === 'all' ? 'All subtopics' : s.subtopics[subSel.value].name;
    track('test_start', { subject: s.name, subtopic: subName, questions: selectedIds().length, order: $('order').value });
    setTimeout(() => { location.href = 'exam.html?' + p.toString(); }, 150);
  });

  const modal = $('instrModal');
  GCP.wireModal(modal);
  $('instrLink').addEventListener('click', () => {
    $('instrBody').innerHTML = GCP.instructionsHTML();
    modal.classList.add('open');
  });

  window.addEventListener('gcp-progress-change', update);
  fillSubtopics();
})();

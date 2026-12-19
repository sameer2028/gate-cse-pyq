// Shared helpers for GATE CSE PYQ
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const TYPE_NAMES = { MCQ: 'MCQ', MSQ: 'MSQ', NAT: 'NAT', DESC: 'Descriptive' };

  function instructionsHTML() {
    const shape = (cls, n) => `<span class="st ${cls}" style="width:38px;height:34px;display:inline-flex;font-size:15px;vertical-align:middle;cursor:default">${n}</span>`;
    return `
      <p><b>General Instructions</b></p>
      <ol>
        <li>Choose a subject and subtopic on the home page. The subtopics of a subject appear as <b>Sections</b> in the exam screen.</li>
        <li>The clock does not run until you press <b>Start Time</b>. When it reaches zero the test is submitted automatically.</li>
        <li>The question palette on the right shows the status of each question:
          <table style="margin:10px 0;border-collapse:collapse">
            <tr><td style="border:none;padding:4px 10px 4px 0">${shape('nv', 1)}</td><td style="border:none;text-align:left">You have not visited the question yet.</td></tr>
            <tr><td style="border:none;padding:4px 10px 4px 0">${shape('na', 2)}</td><td style="border:none;text-align:left">You have not answered the question.</td></tr>
            <tr><td style="border:none;padding:4px 10px 4px 0">${shape('ans', 3)}</td><td style="border:none;text-align:left">You have answered the question.</td></tr>
            <tr><td style="border:none;padding:4px 10px 4px 0">${shape('mr', 4)}</td><td style="border:none;text-align:left">You have NOT answered the question, but have marked it for review.</td></tr>
            <tr><td style="border:none;padding:4px 10px 4px 0">${shape('amr', 5)}</td><td style="border:none;text-align:left">You have answered the question and marked it for review (it will be evaluated).</td></tr>
          </table>
        </li>
        <li><b>Save &amp; Next</b> saves your answer and moves on. Choosing another question from the palette <b>without saving</b> discards the selection.</li>
        <li><b>Mark for Review &amp; Next</b> saves your answer (if any), marks the question, and moves on.</li>
        <li><b>Clear Response</b> removes the saved answer of the current question.</li>
        <li><b>Marking:</b> MCQ &ndash; wrong answers carry a negative mark of 1/3 of the question's marks. MSQ and NAT &ndash; no negative marks. Descriptive questions are not scored.</li>
        <li>Use the calculator icon (top right of the question area) to open the scientific calculator. It can be dragged by its title bar.</li>
        <li>The green box below each question shows the question details and a link to its answer and discussion.</li>
      </ol>`;
  }

  function wireModal(el) {
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.hasAttribute('data-close')) el.classList.remove('open');
    });
  }

  window.GCP = { esc, TYPE_NAMES, instructionsHTML, wireModal };
})();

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

  const THEME_KEY = 'gcp-theme';
  const MOON_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  const SUN_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>';

  function getSavedTheme() {
    try {
      const t = localStorage.getItem(THEME_KEY);
      return t === 'dark' || t === 'light' ? t : null;
    } catch (e) {
      return null;
    }
  }

  function getSystemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(theme, persist) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    if (persist) {
      try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    }
    const btn = document.getElementById('themeToggle');
    if (btn) {
      const isDark = t === 'dark';
      btn.setAttribute('aria-pressed', String(isDark));
      btn.title = isDark ? 'Switch to light mode' : 'Switch to dark mode';
      btn.innerHTML = `<span class="ico theme">${isDark ? SUN_SVG : MOON_SVG}</span>${isDark ? 'Light' : 'Dark'}`;
    }
  }

  function initTheme() {
    applyTheme(getSavedTheme() || getSystemTheme(), false);
    const btn = document.getElementById('themeToggle');
    if (btn) {
      btn.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        applyTheme(cur === 'dark' ? 'light' : 'dark', true);
      });
    }
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = (e) => { if (!getSavedTheme()) applyTheme(e.matches ? 'dark' : 'light', false); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
    window.addEventListener('storage', (e) => {
      if (e.key === THEME_KEY && (e.newValue === 'dark' || e.newValue === 'light')) {
        applyTheme(e.newValue, false);
      }
    });
  }

  const PROGRESS_KEY = 'gcp-progress';
  let progressCache = null;

  function loadProgress() {
    if (progressCache) return progressCache;
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      progressCache = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (e) {
      progressCache = {};
    }
    return progressCache;
  }

  function saveProgress(map) {
    progressCache = map;
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('gcp-progress-change'));
  }

  const progress = {
    getAll: () => Object.assign({}, loadProgress()),
    get: (id) => loadProgress()[id] || null,
    set: (id, status) => {
      const map = Object.assign({}, loadProgress());
      if (status === 'c' || status === 'w' || status === 's') map[id] = status;
      else delete map[id];
      saveProgress(map);
    },
    setMany: (updates) => {
      const map = Object.assign({}, loadProgress());
      let changed = false;
      Object.keys(updates).forEach((id) => {
        const s = updates[id];
        if (s === 'c' || s === 'w' || s === 's') {
          if (map[id] !== s) { map[id] = s; changed = true; }
        } else if (id in map) {
          delete map[id];
          changed = true;
        }
      });
      if (changed) saveProgress(map);
    },
    replaceAll: (obj) => {
      const clean = {};
      if (obj && typeof obj === 'object') {
        Object.keys(obj).forEach((id) => {
          const s = obj[id];
          if (s === 'c' || s === 'w' || s === 's') clean[id] = s;
        });
      }
      saveProgress(clean);
    },
    reset: (ids) => {
      if (!ids) { saveProgress({}); return; }
      const map = Object.assign({}, loadProgress());
      let changed = false;
      ids.forEach((id) => { if (id in map) { delete map[id]; changed = true; } });
      if (changed) saveProgress(map);
    },
    stats: (ids) => {
      const map = loadProgress();
      let correct = 0, wrong = 0, manual = 0;
      for (let i = 0; i < ids.length; i++) {
        const st = map[ids[i]];
        if (st === 'c') correct++;
        else if (st === 'w') wrong++;
        else if (st === 's') manual++;
      }
      const total = ids.length;
      const solved = correct + manual;
      const left = total - solved - wrong;
      const pct = total ? Math.round((solved / total) * 100) : 0;
      return { total, solved, correct, wrong, manual, left, pct };
    },
  };

  window.addEventListener('storage', (e) => {
    if (e.key === PROGRESS_KEY) {
      progressCache = null;
      window.dispatchEvent(new CustomEvent('gcp-progress-change'));
    }
  });

  initTheme();

  window.GCP = { esc, TYPE_NAMES, instructionsHTML, wireModal, applyTheme, progress };
})();

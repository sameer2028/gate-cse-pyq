// Scientific calculator modelled on the one in the GATE exam screen.
// Unary keys (sin, x², n!, ...) apply to the number just entered, e.g. 30 → sin = sin(30).
(function () {
  const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, mod: 2, pow: 3, yroot: 3, logb: 3 };
  const OPSYM = { '+': '+', '-': '-', '*': '*', '/': '/', mod: ' Mod ', pow: '^', yroot: ' yroot ', logb: ' logbase ' };

  const fact = (n) => {
    if (n < 0 || !Number.isInteger(n) || n > 170) return NaN;
    let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
  };

  class Calculator {
    constructor(root) {
      this.root = root;
      this.mem = 0;
      this.deg = true;
      this.reset();
      this.build();
    }

    reset() {
      this.items = [];      // {t:'num',v,d} | {t:'op',op} | {t:'lp',fn,label}
      this.cur = '';        // number being typed
      this.top = '';        // expression line override (after "=")
      this.result = null;   // value shown on the second line
      this.done = false;
    }

    // ---------- unary functions ----------
    fn(name) {
      const r = (x) => (this.deg ? (x * Math.PI) / 180 : x);
      const ir = (x) => (this.deg ? (x * 180) / Math.PI : x);
      const F = {
        sin: [(x) => Math.sin(r(x)), 'sin'], cos: [(x) => Math.cos(r(x)), 'cos'], tan: [(x) => Math.tan(r(x)), 'tan'],
        asin: [(x) => ir(Math.asin(x)), 'sin⁻¹'], acos: [(x) => ir(Math.acos(x)), 'cos⁻¹'], atan: [(x) => ir(Math.atan(x)), 'tan⁻¹'],
        sinh: [Math.sinh, 'sinh'], cosh: [Math.cosh, 'cosh'], tanh: [Math.tanh, 'tanh'],
        asinh: [Math.asinh, 'sinh⁻¹'], acosh: [Math.acosh, 'cosh⁻¹'], atanh: [Math.atanh, 'tanh⁻¹'],
        ln: [Math.log, 'ln'], log: [Math.log10, 'log'], log2: [Math.log2, 'log2'],
        exp: [Math.exp, 'powe'], p10: [(x) => Math.pow(10, x), 'powten'],
        sqr: [(x) => x * x, 'sqr'], cube: [(x) => x * x * x, 'cube'],
        sqrt: [Math.sqrt, '√'], cbrt: [Math.cbrt, 'cuberoot'], abs: [Math.abs, 'abs'],
        inv: [(x) => 1 / x, 'reciproc'], fact: [fact, 'fact'], pct: [(x) => x / 100, 'percent'],
        neg: [(x) => -x, 'negate'],
      };
      return F[name];
    }

    last() { return this.items[this.items.length - 1]; }
    isOperand(it) { return it && it.t === 'num'; }

    commit() {
      if (this.cur === '' || this.cur === '-') return;
      const v = parseFloat(this.cur);
      this.items.push({ t: 'num', v: isNaN(v) ? 0 : v, d: this.cur });
      this.cur = '';
    }

    startFresh() {
      if (this.done) { this.items = []; this.top = ''; this.done = false; }
    }

    continueFrom() {
      if (this.done) { this.top = ''; this.done = false; }
    }

    pushOperand(v, d) {
      this.startFresh();
      this.commit();
      if (this.isOperand(this.last())) this.items.push({ t: 'op', op: '*' });
      this.items.push({ t: 'num', v, d });
    }

    // evaluate a flat list (no parentheses) with operator precedence
    evalFlat(list) {
      const out = [], ops = [];
      const apply = () => {
        const op = ops.pop(); const b = out.pop(); const a = out.pop();
        let v;
        switch (op) {
          case '+': v = a + b; break;
          case '-': v = a - b; break;
          case '*': v = a * b; break;
          case '/': v = a / b; break;
          case 'mod': v = a % b; break;
          case 'pow': v = Math.pow(a, b); break;
          case 'yroot': v = a < 0 && b % 2 === 1 ? -Math.pow(-a, 1 / b) : Math.pow(a, 1 / b); break;
          case 'logb': v = Math.log(a) / Math.log(b); break;
        }
        out.push(v);
      };
      let items = list.slice();
      while (items.length && items[items.length - 1].t === 'op') items.pop();
      for (const it of items) {
        if (it.t === 'num') out.push(it.v);
        else {
          const p = PREC[it.op], right = it.op === 'pow';
          while (ops.length && (PREC[ops[ops.length - 1]] > p || (!right && PREC[ops[ops.length - 1]] === p))) apply();
          ops.push(it.op);
        }
      }
      while (ops.length) apply();
      return out.length ? out[0] : 0;
    }

    disp(list) {
      return list.map((it) => (it.t === 'num' ? it.d : it.t === 'op' ? OPSYM[it.op] : (it.label || '') + '(')).join('');
    }

    closeParen() {
      this.commit();
      let i = this.items.length - 1;
      while (i >= 0 && this.items[i].t !== 'lp') i--;
      if (i < 0) return false;
      const lp = this.items[i];
      const inner = this.items.slice(i + 1);
      let v = this.evalFlat(inner);
      let d = (lp.label || '') + '(' + this.disp(inner) + ')';
      if (lp.fn) v = this.fn(lp.fn)[0](v);
      this.items.splice(i);
      this.items.push({ t: 'num', v, d });
      return true;
    }

    currentValue() {
      if (this.cur !== '' && this.cur !== '-') return parseFloat(this.cur);
      const l = this.last();
      if (this.isOperand(l)) return l.v;
      return this.result || 0;
    }

    fmt(v) {
      if (v === null || v === undefined) return '0';
      if (!isFinite(v)) return isNaN(v) ? 'NaN' : (v > 0 ? 'Infinity' : '-Infinity');
      if (Number.isInteger(v) && Math.abs(v) < 1e16) return String(v);
      let s = Number(v.toPrecision(12)).toString();
      return s;
    }

    press(k) {
      if (/^[0-9]$/.test(k) || k === '.') {
        this.startFresh();
        if (this.isOperand(this.last()) && this.cur === '') this.items.push({ t: 'op', op: '*' });
        if (k === '.' && this.cur.includes('.')) return this.render();
        this.cur += (k === '.' && (this.cur === '' || this.cur === '-')) ? '0.' : k;
      } else if (k in PREC) {
        this.continueFrom();
        this.commit();
        const l = this.last();
        if (k === '-' && (!l || l.t !== 'num') && this.cur === '') { this.cur = '-'; return this.render(); }
        if (!l) this.items.push({ t: 'num', v: 0, d: '0' });
        else if (l.t === 'op') this.items.pop();
        else if (l.t === 'lp') return this.render();
        this.items.push({ t: 'op', op: k });
      } else if (k === '(') {
        this.startFresh(); this.commit();
        if (this.isOperand(this.last())) this.items.push({ t: 'op', op: '*' });
        this.items.push({ t: 'lp', fn: null, label: '' });
      } else if (k === ')') {
        this.closeParen();
      } else if (k === 'exp10') { // Exp key: scientific notation
        this.startFresh();
        if (this.cur === '' || this.cur === '-') this.cur += '1';
        if (!/e/.test(this.cur)) this.cur += 'e+';
      } else if (k === 'pm') {
        if (this.cur !== '') {
          if (/e\+/.test(this.cur)) this.cur = this.cur.replace('e+', 'e-');
          else if (/e-/.test(this.cur)) this.cur = this.cur.replace('e-', 'e+');
          else this.cur = this.cur.startsWith('-') ? this.cur.slice(1) : '-' + this.cur;
        } else this.applyUnary('neg');
      } else if (k === 'pi') {
        this.pushOperand(Math.PI, 'π');
      } else if (k === 'e') {
        this.pushOperand(Math.E, 'e');
      } else if (k === '=') {
        this.commit();
        while (this.items.some((it) => it.t === 'lp')) this.closeParen();
        const expr = this.disp(this.items);
        const v = this.evalFlat(this.items);
        this.result = v;
        this.top = expr;
        this.items = [{ t: 'num', v, d: this.fmt(v) }];
        this.done = true;
      } else if (k === 'back') {
        if (this.done) return this.render();
        if (this.cur !== '') this.cur = this.cur.slice(0, -1);
        else this.items.pop();
      } else if (k === 'C') {
        this.reset();
      } else if (k === 'MC') this.mem = 0;
      else if (k === 'MR') this.pushOperand(this.mem, this.fmt(this.mem));
      else if (k === 'MS') this.mem = this.currentValue();
      else if (k === 'M+') this.mem += this.currentValue();
      else if (k === 'M-') this.mem -= this.currentValue();
      else if (this.fn(k)) this.applyUnary(k);
      this.render();
    }

    applyUnary(name) {
      const [f, label] = this.fn(name);
      this.continueFrom();
      this.commit();
      const l = this.last();
      if (this.isOperand(l)) {
        l.v = f(l.v);
        l.d = name === 'inv' ? `1/(${l.d})` : `${label}(${l.d})`;
        this.result = l.v;
      } else {
        if (l && l.t === 'num') this.items.push({ t: 'op', op: '*' });
        this.items.push({ t: 'lp', fn: name, label });
      }
    }

    render() {
      const top = this.done ? this.top : this.disp(this.items) + this.cur;
      let bottom;
      if (this.cur !== '') bottom = this.cur;
      else if (this.done) bottom = this.fmt(this.result);
      else {
        const l = this.last();
        bottom = this.isOperand(l) ? this.fmt(l.v) : '0';
      }
      this.topEl.textContent = top;
      this.botEl.textContent = bottom;
      this.topEl.scrollLeft = 1e6;
    }

    build() {
      const K = (k, label, cls = '') => `<button class="ck ${cls}" data-k="${k}">${label}</button>`;
      const gap = '<span></span>';
      const rows = [
        [K('sinh', 'sinh'), K('cosh', 'cosh'), K('tanh', 'tanh'), K('exp10', 'Exp'), K('(', '('), K(')', ')'), gap,
          `<button class="ck red" data-k="back" style="grid-column: span 2">&larr;</button>`, K('C', 'C', 'red'), K('pm', '+/-', 'red'), K('sqrt', '&radic;')],
        [K('asinh', 'sinh<sup>-1</sup>'), K('acosh', 'cosh<sup>-1</sup>'), K('atanh', 'tanh<sup>-1</sup>'), K('log2', 'log<sub>2</sub>x'), K('ln', 'ln'), K('log', 'log'), gap,
          K('7', '7', 'num'), K('8', '8', 'num'), K('9', '9', 'num'), K('/', '/'), K('pct', '%')],
        [K('pi', '&pi;'), K('e', 'e'), K('fact', 'n!'), K('logb', 'log<sub>y</sub>x'), K('exp', 'e<sup>x</sup>'), K('p10', '10<sup>x</sup>'), gap,
          K('4', '4', 'num'), K('5', '5', 'num'), K('6', '6', 'num'), K('*', '*'), K('inv', '1/x')],
        [K('sin', 'sin'), K('cos', 'cos'), K('tan', 'tan'), K('pow', 'x<sup>y</sup>'), K('cube', 'x<sup>3</sup>'), K('sqr', 'x<sup>2</sup>'), gap,
          K('1', '1', 'num'), K('2', '2', 'num'), K('3', '3', 'num'), K('-', '-'),
          `<button class="ck eq" data-k="=" style="grid-row: span 2">=</button>`],
        [K('asin', 'sin<sup>-1</sup>'), K('acos', 'cos<sup>-1</sup>'), K('atan', 'tan<sup>-1</sup>'), K('yroot', '<sup>y</sup>&radic;x'), K('cbrt', '&#8731;'), K('abs', '|x|'), gap,
          `<button class="ck num" data-k="0" style="grid-column: span 2">0</button>`, K('.', '.', 'num'), K('+', '+')],
      ];
      this.root.innerHTML = `
        <div class="calc-head">
          <span>Scientific Calculator</span>
          <span class="hb">
            <button class="help" data-act="help">Help</button>
            <button class="wb" data-act="min" title="Minimize">&mdash;</button>
            <button class="wb" data-act="close" title="Close">&times;</button>
          </span>
        </div>
        <div class="calc-bodyw">
          <div class="calc-inner">
            <div class="calc-disp" data-top></div>
            <div class="calc-disp res" data-bot>0</div>
            <div class="calc-row0">
              ${K('mod', 'mod')}
              <label class="deg"><input type="radio" name="calcAng" value="deg" checked> Deg</label>
              <label class="deg"><input type="radio" name="calcAng" value="rad"> Rad</label>
              <span class="sp"></span>
              ${['MC', 'MR', 'MS', 'M+', 'M-'].map((m) => K(m, m, 'mem')).join('')}
            </div>
            <div class="calc-grid">${rows.map((r) => r.join('')).join('')}</div>
          </div>
          <div class="calc-help">
            Type a number, then press a function key to apply it (e.g. <b>30</b> then <b>sin</b> gives sin(30)).
            Binary keys: <b>x<sup>y</sup></b> (x to the power y), <b>log<sub>y</sub>x</b> (log of x to base y),
            <b><sup>y</sup>&radic;x</b> (y-th root of x), <b>mod</b> (remainder). <b>Exp</b> enters scientific notation
            (e.g. 2 Exp 3 = 2000). <b>MS</b> stores the current value, <b>MR</b> recalls it, <b>M+</b>/<b>M-</b> add to or
            subtract from memory, <b>MC</b> clears memory. Keyboard input works while the calculator is open.
          </div>
        </div>`;
      this.topEl = this.root.querySelector('[data-top]');
      this.botEl = this.root.querySelector('[data-bot]');
      this.root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-k]');
        if (b) { this.press(b.dataset.k); return; }
        const a = e.target.closest('[data-act]');
        if (!a) return;
        if (a.dataset.act === 'close') this.root.classList.remove('open');
        if (a.dataset.act === 'min') this.root.classList.toggle('min');
        if (a.dataset.act === 'help') this.root.querySelector('.calc-help').classList.toggle('open');
      });
      this.root.querySelectorAll('input[name=calcAng]').forEach((r) =>
        r.addEventListener('change', () => { if (r.checked) this.deg = r.value === 'deg'; }));

      // drag by title bar
      const head = this.root.querySelector('.calc-head');
      head.addEventListener('mousedown', (e) => {
        if (e.target.closest('button')) return;
        const r = this.root.getBoundingClientRect();
        const dx = e.clientX - r.left, dy = e.clientY - r.top;
        const move = (ev) => {
          this.root.style.left = Math.max(0, Math.min(window.innerWidth - 80, ev.clientX - dx)) + 'px';
          this.root.style.top = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - dy)) + 'px';
        };
        const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', up);
      });

      // keyboard support while open (ignored when typing in an input)
      document.addEventListener('keydown', (e) => {
        if (!this.root.classList.contains('open') || this.root.classList.contains('min')) return;
        if (e.target.matches('input[type=text], input[type=number], textarea')) return;
        const map = { Enter: '=', '=': '=', Backspace: 'back', Escape: 'C', '^': 'pow' };
        const k = map[e.key] || (/^[0-9.+\-*/()]$/.test(e.key) ? e.key : null);
        if (k) { e.preventDefault(); this.press(k); }
      });
      this.render();
    }

    toggle() {
      this.root.classList.toggle('open');
      this.root.classList.remove('min');
    }
  }

  window.Calculator = Calculator;
})();

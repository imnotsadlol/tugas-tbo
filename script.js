'use strict';

/* =====================================================================
   Logika murni (tanpa DOM), supaya bisa diuji di Node
   ===================================================================== */

/* Penurunan a^n b^n c^n dengan tata bahasa peka-konteks */
function deriveCSG(n) {
  const steps = [{ form: 'S', rule: 'simbol awal', from: 0, to: 1 }];
  let s = 'S';
  function apply(lhs, rhs, label) {
    const i = s.indexOf(lhs);
    if (i < 0) return false;
    s = s.slice(0, i) + rhs + s.slice(i + lhs.length);
    steps.push({ form: s, rule: label, from: i, to: i + rhs.length });
    return true;
  }
  for (let k = 1; k < n; k++) apply('S', 'aSBC', 'S → aSBC');
  apply('S', 'aBC', 'S → aBC');
  const rules = [['CB', 'BC'], ['aB', 'ab'], ['bB', 'bb'], ['bC', 'bc'], ['cC', 'cc']];
  let again = true;
  while (again) {
    again = false;
    for (const [l, r] of rules) {
      if (apply(l, r, l + ' → ' + r)) { again = true; break; }
    }
  }
  return steps;
}

/* Mesin Turing deterministik pita tunggal */
const MACHINES = {
  inc: {
    name: 'Penambah biner (+1)',
    alphabet: '01',
    sample: '1011',
    start: 'q0',
    accept: ['qh'],
    kind: 'transform',
    desc: 'Menambah 1 pada bilangan biner. Kepala berjalan ke ujung kanan, lalu mundur sambil mengubah 1 menjadi 0 sampai bertemu 0 atau kosong.',
    delta: {
      q0: { '0': ['q0', '0', 'R'], '1': ['q0', '1', 'R'], '_': ['q1', '_', 'L'] },
      q1: { '1': ['q1', '0', 'L'], '0': ['qh', '1', 'S'], '_': ['qh', '1', 'S'] }
    }
  },
  anbn: {
    name: 'Pengenal aⁿbⁿ',
    alphabet: 'ab',
    sample: 'aabb',
    start: 'q0',
    accept: ['qa'],
    kind: 'recognize',
    desc: 'Mencoret satu a (X) lalu satu b (Y) secara bergantian. Jika semua a dan b habis bersamaan, string diterima. Selain itu mesin berhenti tanpa transisi, artinya menolak.',
    delta: {
      q0: { 'a': ['q1', 'X', 'R'], 'Y': ['q3', 'Y', 'R'], '_': ['qa', '_', 'S'] },
      q1: { 'a': ['q1', 'a', 'R'], 'Y': ['q1', 'Y', 'R'], 'b': ['q2', 'Y', 'L'] },
      q2: { 'a': ['q2', 'a', 'L'], 'Y': ['q2', 'Y', 'L'], 'X': ['q0', 'X', 'R'] },
      q3: { 'Y': ['q3', 'Y', 'R'], '_': ['qa', '_', 'S'] }
    }
  }
};

function createTM(def, input) {
  const tape = input.length ? input.split('') : ['_'];
  return { def, tape, head: 0, state: def.start, steps: 0, status: 'ready', last: '' };
}

function stepTM(m) {
  if (m.status === 'accept' || m.status === 'reject' || m.status === 'limit') return m;
  if (m.steps >= 2000) { m.status = 'limit'; return m; }
  const sym = m.tape[m.head];
  const rule = (m.def.delta[m.state] || {})[sym];
  if (!rule) {
    m.status = 'reject';
    m.last = 'δ(' + m.state + ', ' + sym + ') tidak terdefinisi, mesin menolak';
    return m;
  }
  const ns = rule[0], w = rule[1], d = rule[2];
  m.last = 'δ(' + m.state + ', ' + sym + ') = (' + ns + ', ' + w + ', ' + d + ')';
  m.tape[m.head] = w;
  m.state = ns;
  m.steps++;
  if (d === 'R') m.head++;
  else if (d === 'L') m.head--;
  if (m.head < 0) { m.tape.unshift('_'); m.head = 0; }
  if (m.head >= m.tape.length) m.tape.push('_');
  m.status = m.def.accept.indexOf(ns) >= 0 ? 'accept' : 'running';
  return m;
}

function runTM(def, input) {
  const m = createTM(def, input);
  while (m.status !== 'accept' && m.status !== 'reject' && m.status !== 'limit') stepTM(m);
  return m;
}

/* Laju pertumbuhan: semua dalam log10 supaya n! dan 2^n tidak meluap */
const GROWTH = [
  { name: 'log n', exp: false, f: n => Math.log10(Math.max(1, Math.log2(n))) },
  { name: 'n', exp: false, f: n => Math.log10(n) },
  { name: 'n log n', exp: false, f: n => Math.log10(n * Math.max(1, Math.log2(n))) },
  { name: 'n²', exp: false, f: n => 2 * Math.log10(n) },
  { name: 'n³', exp: false, f: n => 3 * Math.log10(n) },
  { name: '2ⁿ', exp: true, f: n => n * Math.log10(2) },
  { name: 'n!', exp: true, f: n => { let s = 0; for (let i = 2; i <= n; i++) s += Math.log10(i); return s; } }
];

function fmtOps(l) {
  if (l < 9) return Math.round(Math.pow(10, l)).toLocaleString('id-ID');
  const e = Math.floor(l);
  const m = Math.pow(10, l - e);
  return m.toFixed(2).replace('.', ',') + '×10<sup>' + e + '</sup>';
}

function fmtTime(l) {
  if (l > 17.64) return 'melebihi umur alam semesta';
  const s = Math.pow(10, l);
  const f = (x) => x.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  if (s < 1e-9) return '< 1 ns';
  if (s < 1e-6) return f(s * 1e9) + ' ns';
  if (s < 1e-3) return f(s * 1e6) + ' µs';
  if (s < 1) return f(s * 1e3) + ' ms';
  if (s < 60) return f(s) + ' detik';
  if (s < 3600) return f(s / 60) + ' menit';
  if (s < 86400) return f(s / 3600) + ' jam';
  if (s < 3.156e7) return f(s / 86400) + ' hari';
  const y = s / 3.156e7;
  if (y >= 1e6) {
    const e = Math.floor(Math.log10(y));
    return (y / Math.pow(10, e)).toFixed(1).replace('.', ',') + '×10<sup>' + e + '</sup> tahun';
  }
  return f(y) + ' tahun';
}

if (typeof module !== 'undefined') {
  module.exports = { deriveCSG, MACHINES, createTM, stepTM, runTM, GROWTH, fmtOps, fmtTime };
}

/* =====================================================================
   Antarmuka
   ===================================================================== */
if (typeof document !== 'undefined') {
  (function () {
    const $ = (s, r) => (r || document).querySelector(s);
    const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
    const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

    /* ---------- Tema ---------- */
    const root = document.documentElement;
    const themeBtn = $('#theme-btn');
    function isDark() {
      const t = root.getAttribute('data-theme');
      if (t) return t === 'dark';
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    function syncThemeLabel() { if (themeBtn) themeBtn.textContent = isDark() ? 'Mode terang' : 'Mode gelap'; }
    try { const saved = localStorage.getItem('tema-automata'); if (saved) root.setAttribute('data-theme', saved); } catch (e) { /* abaikan */ }
    syncThemeLabel();
    if (themeBtn) themeBtn.addEventListener('click', function () {
      const next = isDark() ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('tema-automata', next); } catch (e) { /* abaikan */ }
      syncThemeLabel();
    });

    /* ---------- Penanda seksi aktif ---------- */
    const links = $$('.topnav a[href^="#"]');
    const sections = links.map((a) => $(a.getAttribute('href'))).filter(Boolean);
    if ('IntersectionObserver' in window && sections.length) {
      const io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            links.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + en.target.id)));
          }
        });
      }, { rootMargin: '-25% 0px -65% 0px' });
      sections.forEach((s) => io.observe(s));
    }

    /* ---------- Simulator CSG ---------- */
    const csgN = $('#csg-n'), csgGo = $('#csg-go'), csgOut = $('#csg-out'), csgSum = $('#csg-sum');
    function renderForm(step) {
      let h = '';
      for (let i = 0; i < step.form.length; i++) {
        const ch = step.form[i];
        const cls = ch === ch.toUpperCase() ? '<span class="nt">' + ch + '</span>' : ch;
        if (i === step.from && step.to > step.from) h += '<mark>';
        h += cls;
        if (i === step.to - 1 && step.to > step.from) h += '</mark>';
      }
      return h;
    }
    function runCSG() {
      if (!csgN || !csgOut) return;
      let n = parseInt(csgN.value, 10);
      if (!(n >= 1)) n = 1;
      if (n > 5) n = 5;
      csgN.value = n;
      const steps = deriveCSG(n);
      csgOut.innerHTML = steps.map(function (st, i) {
        return '<li><span class="no">' + i + '</span><span class="form">' + renderForm(st) +
          '</span><span class="rule">' + esc(st.rule) + '<span class="len">panjang ' + st.form.length + '</span></span></li>';
      }).join('');
      const last = steps[steps.length - 1].form;
      let mono = true;
      for (let i = 1; i < steps.length; i++) if (steps[i].form.length < steps[i - 1].form.length) mono = false;
      csgSum.textContent = 'Hasil: ' + last + ' (' + (steps.length - 1) + ' langkah). Panjang string ' +
        (mono ? 'tidak pernah menurun di sepanjang penurunan.' : 'sempat menurun.');
    }
    if (csgGo) csgGo.addEventListener('click', runCSG);
    if (csgN) csgN.addEventListener('change', runCSG);
    runCSG();

    /* ---------- Simulator Mesin Turing ---------- */
    const tmSel = $('#tm-machine'), tmIn = $('#tm-input'), tmLoad = $('#tm-load'), tmStep = $('#tm-step'),
      tmRun = $('#tm-run'), tmReset = $('#tm-reset'), tmSpeed = $('#tm-speed'),
      tmTape = $('#tm-tape'), tmStatus = $('#tm-status'), tmLast = $('#tm-last'),
      tmDelta = $('#tm-delta'), tmDesc = $('#tm-desc'), tmAlpha = $('#tm-alpha');
    let tm = null, timer = null;

    function stopTimer() {
      if (timer) { clearInterval(timer); timer = null; }
      if (tmRun) tmRun.textContent = 'Jalankan';
    }
    function finished() { return tm.status === 'accept' || tm.status === 'reject' || tm.status === 'limit'; }

    function renderDelta() {
      const def = tm.def;
      const syms = [];
      Object.keys(def.delta).forEach((q) => Object.keys(def.delta[q]).forEach((s) => { if (syms.indexOf(s) < 0) syms.push(s); }));
      let h = '<div class="table-wrap"><table><thead><tr><th>state</th>' +
        syms.map((s) => '<th>' + esc(s) + '</th>').join('') + '</tr></thead><tbody>';
      Object.keys(def.delta).forEach(function (q) {
        h += '<tr data-q="' + q + '"><th>' + q + '</th>' + syms.map(function (s) {
          const r = def.delta[q][s];
          return '<td>' + (r ? r.join(',') : '·') + '</td>';
        }).join('') + '</tr>';
      });
      h += '</tbody></table></div>';
      tmDelta.innerHTML = h;
    }

    function renderTM() {
      let h = '<span class="cell blank edge">_</span>';
      tm.tape.forEach(function (c, i) {
        h += '<span class="cell' + (c === '_' ? ' blank' : '') + (i === tm.head ? ' head' : '') + '">' + esc(c) + '</span>';
      });
      h += '<span class="cell blank edge">_</span>';
      tmTape.innerHTML = h;
      const headEl = $('.cell.head', tmTape);
      if (headEl) tmTape.scrollLeft = headEl.offsetLeft - tmTape.clientWidth / 2 + 20;

      let badge;
      if (tm.status === 'accept') {
        badge = tm.def.kind === 'recognize' ? '<span class="badge ok">Diterima</span>' : '<span class="badge ok">Berhenti</span>';
      } else if (tm.status === 'reject') badge = '<span class="badge bad">Ditolak</span>';
      else if (tm.status === 'limit') badge = '<span class="badge bad">Dihentikan (2000 langkah)</span>';
      else if (tm.status === 'running') badge = '<span class="badge run">Berjalan</span>';
      else badge = '<span class="badge">Siap</span>';
      let extra = '';
      if (tm.status === 'accept' && tm.def.kind === 'transform') {
        extra = '<span class="mono">hasil: ' + esc(tm.tape.join('').replace(/_/g, '')) + '</span>';
      }
      tmStatus.innerHTML = badge + '<span class="mono">state: ' + tm.state + '</span><span class="mono">langkah: ' + tm.steps + '</span>' + extra;
      tmLast.textContent = tm.last || 'Tekan Langkah atau Jalankan.';
      $$('#tm-delta tr[data-q]').forEach((tr) => tr.classList.toggle('active-row', tr.getAttribute('data-q') === tm.state && !finished()));
      tmStep.disabled = finished();
      tmRun.disabled = finished();
      if (finished()) stopTimer();
    }

    function loadTM() {
      stopTimer();
      const def = MACHINES[tmSel.value];
      const input = tmIn.value.trim();
      const bad = input.split('').filter((c) => def.alphabet.indexOf(c) < 0);
      if (bad.length || input.length > 14) {
        tmStatus.innerHTML = '<span class="badge bad">Input tidak valid</span><span class="mono">gunakan simbol {' +
          def.alphabet.split('').join(', ') + '}, maksimal 14 karakter</span>';
        return;
      }
      tm = createTM(def, input);
      renderDelta();
      renderTM();
    }

    function selectMachine() {
      const def = MACHINES[tmSel.value];
      tmIn.value = def.sample;
      tmDesc.textContent = def.desc;
      tmAlpha.textContent = 'Simbol input: ' + def.alphabet.split('').join(', ');
      loadTM();
    }

    if (tmSel && tmTape) {
      tmSel.addEventListener('change', selectMachine);
      tmLoad.addEventListener('click', loadTM);
      tmReset.addEventListener('click', loadTM);
      tmIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') loadTM(); });
      tmStep.addEventListener('click', function () { if (!tm) return; stopTimer(); stepTM(tm); renderTM(); });
      tmRun.addEventListener('click', function () {
        if (!tm || finished()) return;
        if (timer) { stopTimer(); return; }
        tmRun.textContent = 'Jeda';
        timer = setInterval(function () { stepTM(tm); renderTM(); }, parseInt(tmSpeed.value, 10));
      });
      selectMachine();
    }

    /* ---------- Pertumbuhan kompleksitas ---------- */
    const cxN = $('#cx-n'), cxVal = $('#cx-nval'), cxBody = $('#cx-body');
    function renderCX() {
      const n = parseInt(cxN.value, 10);
      cxVal.textContent = n;
      cxBody.innerHTML = GROWTH.map(function (g) {
        const l = g.f(n);
        const w = Math.max(1, Math.min(100, (l / 40) * 100));
        return '<tr><th scope="row" class="mono">' + g.name + '</th><td class="num">' + fmtOps(l) +
          '</td><td class="num">' + fmtTime(l - 9) + '</td><td><div class="bar"><i class="' + (g.exp ? 'exp' : '') +
          '" style="width:' + w.toFixed(1) + '%"></i></div></td></tr>';
      }).join('');
    }
    if (cxN && cxBody) { cxN.addEventListener('input', renderCX); renderCX(); }
  })();
}

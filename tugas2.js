'use strict';

/* =====================================================================
   Logika murni (tanpa DOM), supaya bisa diuji di Node
   ===================================================================== */

/* ---------- CFG ---------- */
const isNT = (c) => c >= 'A' && c <= 'Z';

const GRAMMARS = {
  anbn: {
    name: 'aⁿbⁿ (n ≥ 0)', start: 'S', cap: 10,
    rules: { S: ['aSb', ''] },
    desc: 'Jumlah a selalu sama dengan jumlah b: setiap pemakaian S → aSb menambah satu a di kiri dan satu b di kanan.'
  },
  paren: {
    name: 'Kurung seimbang', start: 'S', cap: 10,
    rules: { S: ['(S)S', ''] },
    desc: 'Setiap kurung buka punya pasangan tutup, dan boleh bersarang atau berurutan.'
  },
  pal: {
    name: 'Palindrom {a, b}', start: 'S', cap: 9,
    rules: { S: ['aSa', 'bSb', 'a', 'b', ''] },
    desc: 'String yang sama dibaca dari kiri maupun kanan. Aturan 3 sampai 5 menutup bagian tengah.'
  },
  expr: {
    name: 'Ekspresi aritmetika', start: 'E', cap: 11,
    rules: { E: ['E+T', 'T'], T: ['T*F', 'F'], F: ['(E)', 'i'] },
    desc: 'Prioritas operator tertanam pada tingkat E, T, F: perkalian selalu lebih dalam di pohon daripada penjumlahan. Simbol i mewakili id.'
  }
};

function minInfo(g) {
  const min = {}, best = {};
  Object.keys(g.rules).forEach((n) => { min[n] = Infinity; });
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of Object.keys(g.rules)) {
      g.rules[n].forEach((r, i) => {
        let s = 0;
        for (const c of r) s += isNT(c) ? min[c] : 1;
        if (s < min[n]) { min[n] = s; best[n] = i; changed = true; }
      });
    }
  }
  return { min, best };
}

function leftmost(form) {
  for (let i = 0; i < form.length; i++) if (isNT(form[i])) return i;
  return -1;
}

function applyAt(form, i, rhs) { return form.slice(0, i) + rhs + form.slice(i + 1); }

function autoDerive(g, rnd) {
  const info = minInfo(g);
  let form = g.start;
  const hist = [{ form, rule: 'simbol awal', from: 0, to: 0 }];
  let guard = 0;
  while (leftmost(form) >= 0 && guard++ < 300) {
    const i = leftmost(form), nt = form[i], rs = g.rules[nt];
    const j = form.length > g.cap ? info.best[nt] : Math.floor(rnd() * rs.length);
    form = applyAt(form, i, rs[j]);
    hist.push({ form, rule: nt + ' → ' + (rs[j] || 'ε'), from: i, to: i + rs[j].length });
  }
  return hist;
}

/* ---------- PDA (nondeterministik, ditelusuri dengan BFS) ---------- */
function parenDelta() {
  const d = [];
  [['(', ')', 'P'], ['[', ']', 'K'], ['{', '}', 'C']].forEach(([o, c, s]) => {
    'ZPKC'.split('').forEach((top) => d.push(['q0', o, top, 'q0', s + top]));
    d.push(['q0', c, s, 'q0', '']);
  });
  d.push(['q0', '', 'Z', 'q1', 'Z']);
  return d;
}

const PDAS = {
  anbn: {
    name: 'aⁿbⁿ (n ≥ 0)', alphabet: 'ab', sample: 'aaabbb', start: 'q0', finals: ['q2'],
    desc: 'Setiap a mendorong simbol A ke stack. Setiap b mengambil satu A. String diterima bila semua A habis tepat ketika input habis.',
    delta: [
      ['q0', 'a', 'Z', 'q0', 'AZ'], ['q0', 'a', 'A', 'q0', 'AA'],
      ['q0', 'b', 'A', 'q1', ''], ['q1', 'b', 'A', 'q1', ''],
      ['q0', '', 'Z', 'q2', 'Z'], ['q1', '', 'Z', 'q2', 'Z']
    ]
  },
  paren: {
    name: 'Kurung seimbang ( ) [ ] { }', alphabet: '()[]{}', sample: '{[()]}()', start: 'q0', finals: ['q1'],
    desc: 'Kurung buka mendorong simbolnya ke stack (P, K, C). Kurung tutup hanya boleh jika puncak stack adalah pasangannya.',
    delta: parenDelta()
  },
  pal: {
    name: 'Palindrom genap wwᴿ', alphabet: 'ab', sample: 'abba', start: 'q0', finals: ['q2'],
    desc: 'Mesin harus menebak letak tengah string (transisi ε dari q0 ke q1), sesuatu yang hanya bisa dilakukan PDA nondeterministik.',
    delta: [
      ['q0', 'a', 'Z', 'q0', 'AZ'], ['q0', 'a', 'A', 'q0', 'AA'], ['q0', 'a', 'B', 'q0', 'AB'],
      ['q0', 'b', 'Z', 'q0', 'BZ'], ['q0', 'b', 'A', 'q0', 'BA'], ['q0', 'b', 'B', 'q0', 'BB'],
      ['q0', '', 'Z', 'q1', 'Z'], ['q0', '', 'A', 'q1', 'A'], ['q0', '', 'B', 'q1', 'B'],
      ['q1', 'a', 'A', 'q1', ''], ['q1', 'b', 'B', 'q1', ''],
      ['q1', '', 'Z', 'q2', 'Z']
    ]
  }
};

function runPDA(def, input, maxNodes) {
  maxNodes = maxNodes || 20000;
  const n = input.length, maxStack = n + 2;
  const byKey = {};
  def.delta.forEach((t) => {
    const k = t[0] + '|' + t[1] + '|' + t[2];
    (byKey[k] = byKey[k] || []).push(t);
  });
  const keyOf = (c) => c.state + '|' + c.pos + '|' + c.stack;
  const nodes = [{ state: def.start, pos: 0, stack: 'Z', parent: -1, via: null }];
  const seen = new Set([keyOf(nodes[0])]);
  let head = 0, goal = -1, truncated = false;
  while (head < nodes.length) {
    const c = nodes[head];
    if (c.pos === n && def.finals.indexOf(c.state) >= 0) { goal = head; break; }
    if (nodes.length >= maxNodes) { truncated = true; break; }
    const top = c.stack[0];
    if (top !== undefined) {
      const syms = c.pos < n ? [input[c.pos], ''] : [''];
      for (const sym of syms) {
        (byKey[c.state + '|' + sym + '|' + top] || []).forEach((t) => {
          const ns = t[4] + c.stack.slice(1);
          if (ns.length > maxStack) return;
          const nc = { state: t[3], pos: c.pos + (sym === '' ? 0 : 1), stack: ns, parent: head, via: t };
          const k = keyOf(nc);
          if (seen.has(k)) return;
          seen.add(k);
          nodes.push(nc);
        });
      }
    }
    head++;
  }
  let target = goal;
  if (target < 0) {
    target = 0;
    nodes.forEach((c, i) => { if (c.pos > nodes[target].pos) target = i; });
  }
  const path = [];
  for (let i = target; i >= 0; i = nodes[i].parent) path.unshift(nodes[i]);
  return { accepted: goal >= 0, path, explored: nodes.length, truncated };
}

const arrow = (t) => 'δ(' + t[0] + ', ' + (t[1] || 'ε') + ', ' + t[2] + ') = (' + t[3] + ', ' + (t[4] || 'ε') + ')';

/* ---------- Mini kompiler: lexer, parser, mesin stack ---------- */
const isDigit = (c) => c >= '0' && c <= '9';
const TOKTYPE = { '+': 'PLUS', '-': 'MINUS', '*': 'MUL', '/': 'DIV', '(': 'LPAR', ')': 'RPAR' };

function lex(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    if (isDigit(c)) {
      let j = i;
      while (j < src.length && isDigit(src[j])) j++;
      if (src[j] === '.') {
        let k = j + 1;
        if (k < src.length && isDigit(src[k])) {
          while (k < src.length && isDigit(src[k])) k++;
          j = k;
        } else {
          return { tokens, error: { pos: j, msg: 'setelah titik desimal harus ada digit' } };
        }
      }
      tokens.push({ type: 'NUM', text: src.slice(i, j), pos: i });
      i = j;
      continue;
    }
    if (TOKTYPE[c]) { tokens.push({ type: TOKTYPE[c], text: c, pos: i }); i++; continue; }
    return { tokens, error: { pos: i, msg: "karakter '" + c + "' tidak dikenali" } };
  }
  return { tokens, error: null };
}

function parse(tokens, srcLen) {
  let p = 0;
  const fail = (msg, tok) => { throw { pos: tok ? tok.pos : srcLen, msg }; };
  const peek = () => tokens[p];
  const desc = (t) => (t ? "'" + t.text + "'" : 'akhir input');
  const leaf = (t) => ({ sym: t.text, leaf: true, type: t.type, text: t.text });
  function E() {
    let left = { sym: 'E', kids: [T()] };
    while (peek() && (peek().type === 'PLUS' || peek().type === 'MINUS')) {
      const op = leaf(tokens[p++]);
      left = { sym: 'E', kids: [left, op, T()] };
    }
    return left;
  }
  function T() {
    let left = { sym: 'T', kids: [F()] };
    while (peek() && (peek().type === 'MUL' || peek().type === 'DIV')) {
      const op = leaf(tokens[p++]);
      left = { sym: 'T', kids: [left, op, F()] };
    }
    return left;
  }
  function F() {
    const t = peek();
    if (t && t.type === 'NUM') { p++; return { sym: 'F', kids: [leaf(t)] }; }
    if (t && t.type === 'LPAR') {
      p++;
      const e = E();
      const c = peek();
      if (!c || c.type !== 'RPAR') fail("diharapkan ')' tetapi ditemukan " + desc(c), c);
      p++;
      return { sym: 'F', kids: [leaf(t), e, leaf(c)] };
    }
    return fail("diharapkan angka atau '(' tetapi ditemukan " + desc(t), t);
  }
  try {
    const tree = E();
    if (p < tokens.length) fail('token tak terduga ' + desc(tokens[p]), tokens[p]);
    return { tree, error: null };
  } catch (e) {
    if (e && typeof e.pos === 'number') return { tree: null, error: e };
    throw e;
  }
}

function treeLines(root) {
  const lines = [];
  (function walk(node, prefix, isLast, isRoot) {
    const label = node.leaf ? (node.type === 'NUM' ? 'NUM ' + node.text : node.text) : node.sym;
    lines.push(isRoot ? label : prefix + (isLast ? '└─ ' : '├─ ') + label);
    if (node.kids) {
      node.kids.forEach((k, i) => walk(k, isRoot ? '' : prefix + (isLast ? '   ' : '│  '), i === node.kids.length - 1, false));
    }
  })(root, '', true, true);
  return lines;
}

const OPNAME = { '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV' };

function gen(node, out) {
  if (node.leaf) return out;
  if (node.sym === 'F') {
    if (node.kids.length === 1) out.push(['PUSH', node.kids[0].text]);
    else gen(node.kids[1], out);
    return out;
  }
  if (node.kids.length === 1) { gen(node.kids[0], out); return out; }
  gen(node.kids[0], out);
  gen(node.kids[2], out);
  out.push([OPNAME[node.kids[1].text]]);
  return out;
}

function execStack(code) {
  const st = [];
  const trace = [];
  for (const ins of code) {
    if (ins[0] === 'PUSH') st.push(parseFloat(ins[1]));
    else {
      const b = st.pop(), a = st.pop();
      if (ins[0] === 'ADD') st.push(a + b);
      else if (ins[0] === 'SUB') st.push(a - b);
      else if (ins[0] === 'MUL') st.push(a * b);
      else {
        if (b === 0) { trace.push({ ins, stack: st.slice() }); return { trace, error: 'pembagian dengan nol', value: null }; }
        st.push(a / b);
      }
    }
    trace.push({ ins, stack: st.slice() });
  }
  return { trace, error: null, value: st[0] };
}

function fmtNum(x) {
  if (Number.isInteger(x)) return String(x);
  return String(Number(x.toFixed(10)));
}

function compile(src) {
  const lx = lex(src);
  if (lx.error) return { stage: 'lex', tokens: lx.tokens, error: lx.error };
  if (!lx.tokens.length) return { stage: 'empty', tokens: [], error: null };
  const ps = parse(lx.tokens, src.length);
  if (ps.error) return { stage: 'parse', tokens: lx.tokens, error: ps.error };
  const code = gen(ps.tree, []);
  const run = execStack(code);
  return { stage: 'done', tokens: lx.tokens, tree: ps.tree, code, run, error: null };
}

if (typeof module !== 'undefined') {
  module.exports = { GRAMMARS, minInfo, leftmost, applyAt, autoDerive, PDAS, runPDA, arrow, lex, parse, treeLines, gen, execStack, compile, fmtNum };
}

/* =====================================================================
   Antarmuka
   ===================================================================== */
if (typeof document !== 'undefined') {
  (function () {
    const $ = (s, r) => (r || document).querySelector(s);
    const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
    const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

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

    /* ---------- Simulator derivasi CFG ---------- */
    const gSel = $('#cfg-gram');
    if (gSel) {
      const gRules = $('#cfg-rules'), gDesc = $('#cfg-desc'), gForm = $('#cfg-form'), gActs = $('#cfg-actions'),
        gHist = $('#cfg-history'), gMsg = $('#cfg-msg'), gUndo = $('#cfg-undo'), gReset = $('#cfg-reset'), gAuto = $('#cfg-auto');
      let g = null, hist = [];

      const termHtml = (c) => esc(c);
      function formHtml(form, hi, from, to) {
        if (!form) return 'ε';
        let h = '';
        for (let i = 0; i < form.length; i++) {
          const c = form[i];
          const body = isNT(c) ? '<span class="nt">' + c + '</span>' : termHtml(c);
          if (hi >= 0 && i === hi) h += '<mark>' + body + '</mark>';
          else if (from !== undefined && i >= from && i < to) h += '<mark>' + body + '</mark>';
          else h += body;
        }
        return h;
      }
      function loadGrammar() {
        g = GRAMMARS[gSel.value];
        gDesc.textContent = g.desc;
        gRules.textContent = Object.keys(g.rules).map((n) => n + ' → ' + g.rules[n].map((r) => r || 'ε').join(' | ')).join('\n');
        resetDerivation();
      }
      function resetDerivation() {
        hist = [{ form: g.start, rule: 'simbol awal', from: 0, to: 0 }];
        renderCFG();
      }
      function renderCFG() {
        const cur = hist[hist.length - 1];
        const i = leftmost(cur.form);
        gForm.innerHTML = formHtml(cur.form, i);
        gHist.innerHTML = hist.map(function (st, k) {
          return '<li><span class="no">' + k + '</span><span class="form">' + formHtml(st.form, -1, st.from, st.to) +
            '</span><span class="rule">' + esc(st.rule) + '</span></li>';
        }).join('');
        if (i >= 0) {
          const nt = cur.form[i];
          gActs.innerHTML = g.rules[nt].map(function (r, j) {
            return '<button type="button" class="btn" data-j="' + j + '">' + nt + ' → ' + esc(r || 'ε') + '</button>';
          }).join('');
          gMsg.textContent = 'Nonterminal paling kiri adalah ' + nt + '. Pilih aturan untuk menggantinya.';
        } else {
          gActs.innerHTML = '';
          gMsg.textContent = 'Selesai: ' + (cur.form || 'ε') + ' adalah string terminal anggota bahasa ini, diturunkan dalam ' + (hist.length - 1) + ' langkah.';
        }
        gUndo.disabled = hist.length < 2;
        gAuto.disabled = i < 0;
      }
      gActs.addEventListener('click', function (e) {
        const b = e.target.closest('button[data-j]');
        if (!b) return;
        const cur = hist[hist.length - 1];
        const i = leftmost(cur.form);
        if (i < 0) return;
        const nt = cur.form[i], rhs = g.rules[nt][parseInt(b.getAttribute('data-j'), 10)];
        hist.push({ form: applyAt(cur.form, i, rhs), rule: nt + ' → ' + (rhs || 'ε'), from: i, to: i + rhs.length });
        renderCFG();
      });
      gUndo.addEventListener('click', function () { if (hist.length > 1) { hist.pop(); renderCFG(); } });
      gReset.addEventListener('click', resetDerivation);
      gAuto.addEventListener('click', function () {
        const cur = hist[hist.length - 1];
        if (leftmost(cur.form) < 0) return;
        const info = minInfo(g);
        let guard = 0;
        while (leftmost(hist[hist.length - 1].form) >= 0 && guard++ < 300) {
          const f = hist[hist.length - 1].form, i = leftmost(f), nt = f[i], rs = g.rules[nt];
          const j = f.length > g.cap ? info.best[nt] : Math.floor(Math.random() * rs.length);
          hist.push({ form: applyAt(f, i, rs[j]), rule: nt + ' → ' + (rs[j] || 'ε'), from: i, to: i + rs[j].length });
        }
        renderCFG();
      });
      gSel.addEventListener('change', loadGrammar);
      loadGrammar();
    }

    /* ---------- Simulator PDA ---------- */
    const pSel = $('#pda-sel');
    if (pSel) {
      const pIn = $('#pda-input'), pRun = $('#pda-run'), pAlpha = $('#pda-alpha'), pDesc = $('#pda-desc'),
        pTape = $('#pda-tape'), pStack = $('#pda-stack'), pStatus = $('#pda-status'), pLast = $('#pda-last'),
        pPos = $('#pda-pos'), pPrev = $('#pda-prev'), pNext = $('#pda-next'), pPlay = $('#pda-play'),
        pDelta = $('#pda-delta'), pTrace = $('#pda-trace'), pNote = $('#pda-note');
      let def = null, result = null, k = 0, timer = null, input = '';

      function stopTimer() { if (timer) { clearInterval(timer); timer = null; } pPlay.textContent = 'Putar'; }

      function renderDelta() {
        pDelta.innerHTML = '<div class="table-wrap"><table><thead><tr><th>state</th><th>baca</th><th>puncak</th><th>state baru</th><th>dorong</th></tr></thead><tbody>' +
          def.delta.map(function (t, i) {
            return '<tr data-i="' + i + '"><td>' + t[0] + '</td><td>' + esc(t[1] || 'ε') + '</td><td>' + t[2] + '</td><td>' + t[3] + '</td><td>' + esc(t[4] || 'ε') + '</td></tr>';
          }).join('') + '</tbody></table></div>';
      }

      function renderPDA() {
        if (!result) return;
        const node = result.path[k];
        if (!input.length) pTape.innerHTML = '<span class="cell blank">ε</span>';
        else pTape.innerHTML = input.split('').map(function (c, i) {
          return '<span class="cell' + (i < node.pos ? ' done' : '') + (i === node.pos ? ' head' : '') + '">' + esc(c) + '</span>';
        }).join('');
        const st = node.stack.split('');
        pStack.innerHTML = '<span class="lbl">puncak</span>' + st.map(function (c, i) {
          return '<span class="scell' + (i === 0 ? ' top' : '') + (i === st.length - 1 ? ' bottom' : '') + '">' + c + '</span>';
        }).join('') + '<span class="lbl">dasar</span>';
        pLast.textContent = node.via ? arrow(node.via) : 'Konfigurasi awal: state ' + def.start + ', stack berisi Z (penanda dasar).';
        let badge;
        if (k === result.path.length - 1) badge = result.accepted ? '<span class="badge ok">Diterima</span>' : '<span class="badge bad">Ditolak</span>';
        else badge = '<span class="badge run">Berjalan</span>';
        pStatus.innerHTML = badge + '<span class="mono">state: ' + node.state + '</span><span class="mono">langkah: ' + k + ' / ' + (result.path.length - 1) + '</span>';
        pPos.max = String(result.path.length - 1);
        pPos.value = String(k);
        pPrev.disabled = k === 0;
        pNext.disabled = k >= result.path.length - 1;
        $$('#pda-delta tr[data-i]').forEach((tr) => tr.classList.toggle('active-row', node.via === def.delta[parseInt(tr.getAttribute('data-i'), 10)]));
        $$('#pda-trace li').forEach((li, i) => li.classList.toggle('cur', i === k));
      }

      function runIt() {
        stopTimer();
        const s = pIn.value.trim();
        const bad = s.split('').filter((c) => def.alphabet.indexOf(c) < 0);
        if (bad.length || s.length > 16) {
          pNote.innerHTML = '<span class="badge bad">Input tidak valid</span> Gunakan simbol ' + esc(def.alphabet.split('').join(' ')) + ', maksimal 16 karakter.';
          return;
        }
        input = s;
        result = runPDA(def, s);
        k = 0;
        pNote.textContent = result.accepted
          ? 'Ditemukan jalur penerimaan. Mesin menelusuri ' + result.explored + ' konfigurasi untuk menemukannya, karena PDA nondeterministik mencoba semua pilihan transisi.'
          : 'Semua ' + result.explored + ' konfigurasi sudah dijelajahi' + (result.truncated ? ' (dibatasi)' : '') + ' dan tidak ada yang berakhir di state akhir dengan input habis. Yang ditampilkan adalah cabang yang paling jauh membaca input.';
        pTrace.innerHTML = result.path.map(function (n, i) {
          return '<li><span class="no">' + i + '</span><span class="mono">' + n.state + ' · sisa "' + esc(input.slice(n.pos)) + '" · stack ' + n.stack + '</span></li>';
        }).join('');
        renderPDA();
      }

      function selectPDA() {
        def = PDAS[pSel.value];
        pDesc.textContent = def.desc;
        pAlpha.textContent = '(simbol: ' + def.alphabet.split('').join(' ') + ')';
        pIn.value = def.sample;
        renderDelta();
        runIt();
      }
      pSel.addEventListener('change', selectPDA);
      pRun.addEventListener('click', runIt);
      pIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') runIt(); });
      pPrev.addEventListener('click', function () { stopTimer(); if (k > 0) { k--; renderPDA(); } });
      pNext.addEventListener('click', function () { stopTimer(); if (result && k < result.path.length - 1) { k++; renderPDA(); } });
      pPos.addEventListener('input', function () { stopTimer(); k = parseInt(pPos.value, 10); renderPDA(); });
      pPlay.addEventListener('click', function () {
        if (!result) return;
        if (timer) { stopTimer(); return; }
        if (k >= result.path.length - 1) k = 0;
        pPlay.textContent = 'Jeda';
        renderPDA();
        timer = setInterval(function () {
          if (k < result.path.length - 1) { k++; renderPDA(); }
          if (k >= result.path.length - 1) stopTimer();
        }, 520);
      });
      selectPDA();
    }

    /* ---------- Mini kompiler ---------- */
    const cSrc = $('#cc-src');
    if (cSrc) {
      const cErr = $('#cc-err'), cTok = $('#cc-tokens'), cTree = $('#cc-tree'), cCode = $('#cc-code'), cRes = $('#cc-result'),
        cEx = $('#cc-ex');
      const EXAMPLES = ['3 + 4 * (2 - 1)', '(1 + 2) * (3 + 4) / 7', '10 / 4 - 1.5', '3 + * 4', '2 $ 3', '(1 + 2'];
      cEx.innerHTML = EXAMPLES.map((x, i) => '<button type="button" class="chip" data-i="' + i + '">' + esc(x) + '</button>').join('');
      cEx.addEventListener('click', function (e) {
        const b = e.target.closest('button[data-i]');
        if (!b) return;
        cSrc.value = EXAMPLES[parseInt(b.getAttribute('data-i'), 10)];
        update();
      });
      const idle = (msg) => '<p class="stage-idle">' + msg + '</p>';

      function update() {
        const src = cSrc.value.slice(0, 60);
        const r = compile(src);
        const tokHtml = r.tokens.map((t) => '<span class="tok"><b>' + t.type + '</b>' + esc(t.text) + '</span>').join('');
        cTok.innerHTML = r.tokens.length ? tokHtml : idle('Belum ada token.');
        cErr.hidden = true;
        cErr.innerHTML = '';
        if (r.stage === 'empty') {
          cTree.innerHTML = idle('Ketik ekspresi di atas.');
          cCode.innerHTML = '';
          cRes.innerHTML = '';
          return;
        }
        if (r.error) {
          const kind = r.stage === 'lex' ? 'Galat leksikal' : 'Galat sintaksis';
          cErr.hidden = false;
          cErr.innerHTML = '<p class="err-msg"><b>' + kind + '</b> pada posisi ' + r.error.pos + ': ' + esc(r.error.msg) + '.</p><pre class="caret">' +
            esc(src) + '\n' + ' '.repeat(r.error.pos) + '^</pre>';
          cTree.innerHTML = idle(r.stage === 'lex' ? 'Parser tidak dijalankan karena lexer berhenti lebih dulu.' : 'Tidak ada pohon parse: string ini bukan anggota bahasa grammar.');
          cCode.innerHTML = '';
          cRes.innerHTML = '';
          return;
        }
        cTree.innerHTML = '<pre class="tree">' + esc(treeLines(r.tree).join('\n')) + '</pre>';
        cCode.innerHTML = '<div class="table-wrap"><table><thead><tr><th>instruksi</th><th>isi stack setelahnya</th></tr></thead><tbody>' +
          r.run.trace.map(function (s) {
            return '<tr><td class="mono">' + s.ins.join(' ') + '</td><td class="mono">[' + s.stack.map(fmtNum).join(', ') + ']</td></tr>';
          }).join('') + '</tbody></table></div>';
        cRes.innerHTML = r.run.error
          ? '<span class="badge bad">Galat: ' + esc(r.run.error) + '</span>'
          : '<span class="badge ok">Hasil</span> <span class="result-val">' + esc(fmtNum(r.run.value)) + '</span>';
      }
      cSrc.addEventListener('input', update);
      update();
    }
  })();
}

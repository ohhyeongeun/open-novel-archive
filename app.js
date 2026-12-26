(function () {
  'use strict';

  function esc(v) {
    return String(v ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function safeUrl(raw) {
    if (typeof raw !== 'string') return '#';
    const trimmed = raw.trim();
    if (!trimmed) return '#';
    if (trimmed.startsWith('./') || trimmed.startsWith('/')) {
      return trimmed.startsWith('//') ? '#' : trimmed;
    }
    try {
      const parsed = new URL(trimmed, window.location.origin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.href;
      }
    } catch (e) {
      return '#';
    }
    return '#';
  }

  const SAFE_SLUG = /^[a-zA-Z0-9_-]+$/;
  const VALID_THEMES = new Set(['light', 'sepia', 'dark']);
  const VALID_FONTS = new Set(['serif', 'sans']);
  const DEFAULT_STATE = { theme: 'light', font: 'serif', size: 17, bookmarks: [] };
  const epCache = new Map();

  let catalog = { series: [] };
  let worldlines = [];
  let state = { theme: DEFAULT_STATE.theme, font: DEFAULT_STATE.font, size: DEFAULT_STATE.size, bookmarks: [] };
  let curSeries = null;
  let curEpSlug = null;

  function loadState() {
    try {
      const raw = localStorage.getItem('ona_state');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;

      if (typeof parsed.theme === 'string' && VALID_THEMES.has(parsed.theme)) {
        state.theme = parsed.theme;
      }
      if (typeof parsed.font === 'string' && VALID_FONTS.has(parsed.font)) {
        state.font = parsed.font;
      }
      if (typeof parsed.size === 'number' && Number.isFinite(parsed.size)) {
        state.size = Math.min(24, Math.max(14, Math.round(parsed.size)));
      }
      if (Array.isArray(parsed.bookmarks)) {
        state.bookmarks = parsed.bookmarks.filter(b => typeof b === 'string');
      }
    } catch (e) {
      state = { theme: DEFAULT_STATE.theme, font: DEFAULT_STATE.font, size: DEFAULT_STATE.size, bookmarks: [] };
    }
  }

  function save() {
    try {
      localStorage.setItem('ona_state', JSON.stringify(state));
    } catch (e) {}
  }

  function showTab(id) {
    document.querySelectorAll('main > section').forEach(s => s.classList.add('hidden'));
    const target = document.getElementById('tab-' + id);
    if (target) target.classList.remove('hidden');
    document.querySelectorAll('nav .btn').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function applyTheme() {
    document.body.setAttribute('data-theme', state.theme);
    const map = { light: '라이트', sepia: '세피아', dark: '다크' };
    document.getElementById('theme-btn').textContent = '테마: ' + (map[state.theme] || '라이트');
  }

  function applyReaderPrefs() {
    const bodyEl = document.getElementById('r-body');
    const fontBtn = document.getElementById('font-toggle');
    bodyEl.classList.toggle('sans', state.font === 'sans');
    bodyEl.style.fontSize = state.size + 'px';
    fontBtn.textContent = state.font === 'serif' ? '명조' : '고딕';
  }

  function setReaderMessage(text, codeHints) {
    const bodyEl = document.getElementById('r-body');
    const p = document.createElement('p');
    p.style.color = 'var(--muted)';
    p.style.textAlign = 'center';
    if (codeHints && codeHints.length > 0) {
      p.textContent = text;
      const frag = document.createDocumentFragment();
      frag.appendChild(document.createTextNode('이 회차의 JSON 파일이 아직 저장소에 업로드되지 않았습니다. '));
      codeHints.forEach((hint, idx) => {
        const codeEl = document.createElement('code');
        codeEl.textContent = hint;
        frag.appendChild(codeEl);
        if (idx === 0 && codeHints.length > 1) {
          frag.appendChild(document.createTextNode(' 또는 '));
        }
      });
      frag.appendChild(document.createTextNode('로 업로드해 주세요.'));
      p.textContent = '';
      p.appendChild(frag);
    } else {
      p.textContent = text;
    }
    bodyEl.replaceChildren(p);
  }

  function renderGrid() {
    const g = document.getElementById('series-grid');
    const seriesList = Array.isArray(catalog.series) ? catalog.series : [];
    g.innerHTML = seriesList.map(s => {
      const eps = Array.isArray(s.episodes) ? s.episodes : [];
      return `
        <div class="card">
          <span class="badge">${esc(s.status || '')}</span>
          <h3 style="font-family:var(--font-serif);margin:10px 0 6px;">${esc(s.title)}</h3>
          <p style="color:var(--muted);font-size:13.5px;">${esc(s.note || '')} · 수록 회차 ${eps.length}편</p>
          <button class="btn primary" type="button" data-open-series="${esc(s.id)}">목차 보기</button>
        </div>
      `;
    }).join('');
  }

  function openSeries(sid) {
    const seriesList = Array.isArray(catalog.series) ? catalog.series : [];
    const s = seriesList.find(x => x.id === sid);
    if (!s) return;
    curSeries = s;
    const eps = Array.isArray(s.episodes) ? s.episodes : [];
    document.getElementById('series-detail').innerHTML = `
      <button class="btn" type="button" data-go-library="1">← 서재</button>
      <h2 style="font-family:var(--font-serif);margin:12px 0 6px;">${esc(s.title)}</h2>
      <div style="color:var(--muted);font-size:13px;">${esc(s.status)} · ${esc(s.note)}</div>
    `;
    document.getElementById('chapter-list').innerHTML = eps.map(e => `
      <div class="ch-row" role="button" tabindex="0" data-open-series="${esc(s.id)}" data-open-ep="${esc(e.slug)}">
        <span><strong>${esc(e.num)}</strong> &nbsp; ${esc(e.title)}</span>
        <span style="color:var(--muted);font-size:12px;">${e.chars && Number.isFinite(Number(e.chars)) ? Number(e.chars).toLocaleString() + '자' : ''}</span>
      </div>
    `).join('');
    showTab('series');
  }

  async function openEp(sid, slug) {
    const seriesList = Array.isArray(catalog.series) ? catalog.series : [];
    const s = seriesList.find(x => x.id === sid);
    if (!s) return;
    curSeries = s;
    curEpSlug = slug;
    const eps = Array.isArray(s.episodes) ? s.episodes : [];
    const meta = eps.find(x => x.slug === slug);
    document.getElementById('r-series').textContent = s.title;
    document.getElementById('r-title').textContent = meta ? meta.title : slug;
    const charsText = meta && meta.chars && Number.isFinite(Number(meta.chars))
      ? Number(meta.chars).toLocaleString() + '자'
      : '';
    document.getElementById('r-meta').textContent = meta
      ? (charsText ? `${meta.num} · ${charsText}` : String(meta.num || ''))
      : '';

    setReaderMessage('원고를 불러오는 중...');
    showTab('reader');

    const key = `${sid}/${slug}`;
    try {
      if (!SAFE_SLUG.test(String(sid)) || !SAFE_SLUG.test(String(slug))) {
        throw new Error('Invalid episode identifier');
      }
      if (!epCache.has(key)) {
        const res = await fetch(`./data/episodes/${encodeURIComponent(sid)}/${encodeURIComponent(slug)}.json`);
        if (!res.ok) throw new Error('Episode not yet uploaded');
        epCache.set(key, await res.json());
      }
      const ep = epCache.get(key);
      const frag = document.createDocumentFragment();
      String(ep && ep.body !== undefined ? ep.body : '')
        .split(/\r?\n/)
        .filter(l => l.trim())
        .forEach(line => {
          const p = document.createElement('p');
          p.textContent = line;
          frag.appendChild(p);
        });
      document.getElementById('r-body').replaceChildren(frag);
    } catch (err) {
      setReaderMessage('', ['open-novel-archive-full.zip', 'scripts/build_catalog.py']);
    }

    const idx = eps.findIndex(x => x.slug === slug);
    const prev = document.getElementById('prev-ep');
    const next = document.getElementById('next-ep');
    prev.disabled = idx <= 0;
    prev.onclick = idx > 0 ? () => openEp(sid, eps[idx - 1].slug) : null;
    next.disabled = idx < 0 || idx >= eps.length - 1;
    next.onclick = idx >= 0 && idx < eps.length - 1 ? () => openEp(sid, eps[idx + 1].slug) : null;
    syncBm();
  }

  function syncBm() {
    const k = curSeries ? `${curSeries.id}-${curEpSlug}` : '';
    document.getElementById('bm-toggle').textContent = state.bookmarks.includes(k) ? '★ 책갈피됨' : '☆ 책갈피';
  }

  loadState();
  document.getElementById('go-home').onclick = () => showTab('library');
  document.querySelectorAll('nav .btn').forEach(b => { b.onclick = () => showTab(b.dataset.tab); });
  document.getElementById('theme-btn').onclick = () => {
    const o = ['light', 'sepia', 'dark'];
    state.theme = o[(o.indexOf(state.theme) + 1) % 3];
    applyTheme();
    save();
  };
  document.getElementById('reader-back').onclick = () => curSeries ? openSeries(curSeries.id) : showTab('library');
  document.getElementById('font-toggle').onclick = () => {
    state.font = state.font === 'serif' ? 'sans' : 'serif';
    applyReaderPrefs();
    save();
  };
  document.getElementById('size-dec').onclick = () => {
    state.size = Math.max(14, state.size - 1);
    applyReaderPrefs();
    save();
  };
  document.getElementById('size-inc').onclick = () => {
    state.size = Math.min(24, state.size + 1);
    applyReaderPrefs();
    save();
  };
  document.getElementById('bm-toggle').onclick = () => {
    if (!curSeries) return;
    const k = `${curSeries.id}-${curEpSlug}`;
    const i = state.bookmarks.indexOf(k);
    if (i >= 0) state.bookmarks.splice(i, 1);
    else state.bookmarks.push(k);
    syncBm();
    save();
  };
  document.getElementById('quick-prologue').onclick = () => openEp('hanbando', 'p');

  window.addEventListener('scroll', () => {
    const h = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    document.getElementById('progress').style.width = Math.min(100, Math.round((window.scrollY / h) * 100)) + '%';
  }, { passive: true });

  window.addEventListener('keydown', e => {
    if (document.getElementById('tab-reader').classList.contains('hidden')) return;
    if (e.key === 'ArrowLeft' && !document.getElementById('prev-ep').disabled) document.getElementById('prev-ep').click();
    if (e.key === 'ArrowRight' && !document.getElementById('next-ep').disabled) document.getElementById('next-ep').click();
  });

  document.addEventListener('click', (ev) => {
    const libBtn = ev.target.closest('[data-go-library]');
    if (libBtn) { showTab('library'); return; }
    const epBtn = ev.target.closest('[data-open-ep]');
    if (epBtn) { openEp(epBtn.dataset.openSeries, epBtn.dataset.openEp); return; }
    const sBtn = ev.target.closest('[data-open-series]');
    if (sBtn) { openSeries(sBtn.dataset.openSeries); }
  });

  // Expose safeUrl for future link rendering without altering existing behavior.
  window.onaSafeUrl = safeUrl;

  (async function init() {
    applyTheme();
    applyReaderPrefs();
    try {
      const r = await fetch('./data/catalog.json');
      if (r.ok) catalog = await r.json();
    } catch (e) {}
    try {
      const r = await fetch('./data/worldlines.json');
      if (r.ok) worldlines = await r.json();
    } catch (e) {}
    renderGrid();
    const wl = Array.isArray(worldlines) ? worldlines : [];
    document.getElementById('world-tbody').innerHTML = wl
      .map(w => `<tr><td><strong>${esc(w.code)}</strong></td><td>${esc(w.name)}</td><td>${esc(w.vol)}</td><td>${esc(w.desc)}</td></tr>`)
      .join('');
  })();
})();

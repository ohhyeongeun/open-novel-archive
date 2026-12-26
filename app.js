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
  const DEFAULT_STATE = { theme: 'light', font: 'serif', size: 17, bookmarks: [], lastRead: null };
  const epCache = new Map();

  let catalog = { series: [] };
  let worldlines = [];
  let state = {
    theme: DEFAULT_STATE.theme,
    font: DEFAULT_STATE.font,
    size: DEFAULT_STATE.size,
    bookmarks: [],
    lastRead: null
  };
  let curSeries = null;
  let curEpSlug = null;
  let chapterQuery = '';
  let chapterReverse = false;
  let suppressHashSync = false;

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
        state.bookmarks = parsed.bookmarks.filter(b => typeof b === 'string' && b.length <= 120);
      }
      if (
        parsed.lastRead &&
        typeof parsed.lastRead === 'object' &&
        !Array.isArray(parsed.lastRead) &&
        typeof parsed.lastRead.seriesId === 'string' &&
        typeof parsed.lastRead.slug === 'string' &&
        SAFE_SLUG.test(parsed.lastRead.seriesId) &&
        SAFE_SLUG.test(parsed.lastRead.slug)
      ) {
        state.lastRead = { seriesId: parsed.lastRead.seriesId, slug: parsed.lastRead.slug };
      }
    } catch (e) {
      state = { theme: DEFAULT_STATE.theme, font: DEFAULT_STATE.font, size: DEFAULT_STATE.size, bookmarks: [], lastRead: null };
    }
  }

  function save() {
    try {
      localStorage.setItem('ona_state', JSON.stringify(state));
    } catch (e) {}
  }

  function setHash(hash) {
    if (suppressHashSync) return;
    try {
      if (window.location.hash !== hash) {
        history.replaceState(null, '', hash || window.location.pathname + window.location.search);
      }
    } catch (e) {}
  }

  function findEpisode(sid, slug) {
    const seriesList = Array.isArray(catalog.series) ? catalog.series : [];
    const s = seriesList.find(x => x.id === sid);
    if (!s) return null;
    const eps = Array.isArray(s.episodes) ? s.episodes : [];
    const ep = eps.find(x => x.slug === slug);
    if (!ep) return null;
    return { series: s, ep };
  }

  function showTab(id) {
    document.querySelectorAll('main > section').forEach(s => s.classList.add('hidden'));
    const target = document.getElementById('tab-' + id);
    if (target) target.classList.remove('hidden');
    document.querySelectorAll('nav .btn').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
    if (id === 'library') {
      renderLibraryExtras();
      setHash('');
    } else if (id === 'world' || id === 'about') {
      setHash('#tab=' + id);
    }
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
      p.appendChild(frag);
    } else {
      p.textContent = text;
    }
    bodyEl.replaceChildren(p);
  }

  function renderLibraryExtras() {
    const contEl = document.getElementById('continue-card');
    const bmEl = document.getElementById('bookmarks-card');

    if (contEl) {
      const found = state.lastRead ? findEpisode(state.lastRead.seriesId, state.lastRead.slug) : null;
      if (found) {
        contEl.classList.remove('hidden');
        contEl.innerHTML = `
          <div class="quick-row">
            <div>
              <span class="badge">이어 읽기</span>
              <div style="margin-top:6px;font-weight:600;">${esc(found.series.title)}</div>
              <div style="color:var(--muted);font-size:13px;">${esc(found.ep.num)} · ${esc(found.ep.title)}</div>
            </div>
            <button class="btn primary" type="button" data-open-series="${esc(found.series.id)}" data-open-ep="${esc(found.ep.slug)}">바로 이어 읽기 →</button>
          </div>
        `;
      } else {
        contEl.classList.add('hidden');
        contEl.innerHTML = '';
      }
    }

    if (bmEl) {
      const items = [];
      for (const key of state.bookmarks) {
        const idx = key.lastIndexOf('-');
        if (idx <= 0) continue;
        const sid = key.slice(0, idx);
        const slug = key.slice(idx + 1);
        const found = findEpisode(sid, slug);
        if (found) items.push({ key, series: found.series, ep: found.ep });
      }
      if (items.length > 0) {
        bmEl.classList.remove('hidden');
        bmEl.innerHTML = `
          <div style="font-weight:600;margin-bottom:8px;">★ 책갈피 (${items.length})</div>
          ${items.map(it => `
            <div class="bm-item">
              <span role="button" tabindex="0" style="cursor:pointer;flex:1;" data-open-series="${esc(it.series.id)}" data-open-ep="${esc(it.ep.slug)}">
                <strong>${esc(it.series.title)}</strong> · ${esc(it.ep.num)} ${esc(it.ep.title)}
              </span>
              <button class="btn" type="button" data-remove-bm="${esc(it.key)}" style="padding:4px 9px;font-size:12px;">삭제</button>
            </div>
          `).join('')}
        `;
      } else {
        bmEl.classList.add('hidden');
        bmEl.innerHTML = '';
      }
    }
  }

  function renderGrid() {
    const g = document.getElementById('series-grid');
    const seriesList = Array.isArray(catalog.series) ? catalog.series : [];
    g.innerHTML = seriesList.map(s => {
      const eps = Array.isArray(s.episodes) ? s.episodes : [];
      const embeddedCount = eps.filter(e => e && e.embedded !== false).length;
      const countText = embeddedCount === eps.length
        ? `수록 회차 ${eps.length}편`
        : `본문 수록 ${embeddedCount}/${eps.length}편`;
      return `
        <div class="card">
          <span class="badge">${esc(s.status || '')}</span>
          <h3 style="font-family:var(--font-serif);margin:10px 0 6px;">${esc(s.title)}</h3>
          <p style="color:var(--muted);font-size:13.5px;">${esc(s.note || '')} · ${esc(countText)}</p>
          <button class="btn primary" type="button" data-open-series="${esc(s.id)}">목차 보기</button>
        </div>
      `;
    }).join('');
    renderLibraryExtras();
  }

  function renderChapterList() {
    if (!curSeries) return;
    const eps = Array.isArray(curSeries.episodes) ? curSeries.episodes : [];
    const q = chapterQuery.trim().toLowerCase();
    let list = q
      ? eps.filter(e =>
          String(e.num || '').toLowerCase().includes(q) ||
          String(e.title || '').toLowerCase().includes(q) ||
          String(e.slug || '').toLowerCase().includes(q)
        )
      : eps.slice();
    if (chapterReverse) list.reverse();

    const listEl = document.getElementById('chapter-list');
    if (list.length === 0) {
      listEl.innerHTML = '<div style="padding:20px;text-align:center;color:var(--muted);font-size:13.5px;">검색 결과가 없습니다.</div>';
      return;
    }

    listEl.innerHTML = list.map(e => {
      const isAvail = e.embedded !== false;
      const chars = e.chars && Number.isFinite(Number(e.chars)) ? Number(e.chars).toLocaleString() + '자' : '';
      return `
        <div class="ch-row${isAvail ? '' : ' unavailable'}" role="button" tabindex="0" data-open-series="${esc(curSeries.id)}" data-open-ep="${esc(e.slug)}">
          <span><strong>${esc(e.num)}</strong> &nbsp; ${esc(e.title)}${isAvail ? '' : '<span class="tag-muted">미수록</span>'}</span>
          <span style="color:var(--muted);font-size:12px;white-space:nowrap;">${esc(chars)}</span>
        </div>
      `;
    }).join('');
  }

  function openSeries(sid) {
    const seriesList = Array.isArray(catalog.series) ? catalog.series : [];
    const s = seriesList.find(x => x.id === sid);
    if (!s) return;
    const isSameSeries = curSeries && curSeries.id === s.id;
    curSeries = s;
    if (!isSameSeries) {
      chapterQuery = '';
      chapterReverse = false;
    }
    const eps = Array.isArray(s.episodes) ? s.episodes : [];
    const showToolbar = eps.length > 5;
    document.getElementById('series-detail').innerHTML = `
      <button class="btn" type="button" data-go-library="1">← 서재</button>
      <h2 style="font-family:var(--font-serif);margin:12px 0 6px;">${esc(s.title)}</h2>
      <div style="color:var(--muted);font-size:13px;">${esc(s.status)} · ${esc(s.note)}</div>
      ${showToolbar ? `
        <div class="toolbar">
          <input class="input" id="ch-search" type="search" placeholder="회차 번호 또는 제목 검색 (총 ${eps.length}편)..." value="${esc(chapterQuery)}" />
          <button class="btn" type="button" id="ch-sort">${chapterReverse ? '최신화부터' : '1화부터'}</button>
        </div>
      ` : ''}
    `;
    const searchEl = document.getElementById('ch-search');
    if (searchEl) {
      searchEl.addEventListener('input', (ev) => {
        chapterQuery = ev.target.value;
        renderChapterList();
      });
    }
    const sortEl = document.getElementById('ch-sort');
    if (sortEl) {
      sortEl.addEventListener('click', () => {
        chapterReverse = !chapterReverse;
        sortEl.textContent = chapterReverse ? '최신화부터' : '1화부터';
        renderChapterList();
      });
    }
    renderChapterList();
    showTab('series');
    setHash(`#series=${encodeURIComponent(s.id)}`);
  }

  function renderInlineMd(text) {
    const frag = document.createDocumentFragment();
    const re = /`([^`\n]+)`|\*\*\*([^\s*](?:[^*\n]*?[^\s*])?)\*\*\*|\*\*([^\s*](?:[^*\n]*?[^\s*])?)\*\*|\*([^\s*](?:[^*\n]*?[^\s*])?)\*|~~([^\s~](?:[^~\n]*?[^\s~])?)~~/g;
    let last = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) {
        frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      }
      if (m[1] !== undefined) {
        const el = document.createElement('code');
        el.textContent = m[1];
        frag.appendChild(el);
      } else if (m[2] !== undefined) {
        const s = document.createElement('strong');
        const em = document.createElement('em');
        em.textContent = m[2];
        s.appendChild(em);
        frag.appendChild(s);
      } else if (m[3] !== undefined) {
        const el = document.createElement('strong');
        el.textContent = m[3];
        frag.appendChild(el);
      } else if (m[4] !== undefined) {
        const el = document.createElement('em');
        el.textContent = m[4];
        frag.appendChild(el);
      } else if (m[5] !== undefined) {
        const el = document.createElement('del');
        el.textContent = m[5];
        frag.appendChild(el);
      }
      last = re.lastIndex;
    }
    if (last < text.length) {
      frag.appendChild(document.createTextNode(text.slice(last)));
    }
    return frag;
  }

  function renderMarkdownBody(rawText) {
    const frag = document.createDocumentFragment();
    const lines = String(rawText ?? '').split(/\r?\n/);
    let curList = null;
    let curQuote = null;

    function flushBlocks() {
      if (curList) { frag.appendChild(curList); curList = null; }
      if (curQuote) { frag.appendChild(curQuote); curQuote = null; }
    }

    for (const rawLine of lines) {
      const s = rawLine.trim();
      if (!s) {
        flushBlocks();
        continue;
      }

      if (/^([*\-_])(?:\s*\1){2,}$/.test(s)) {
        flushBlocks();
        const hr = document.createElement('hr');
        hr.className = 'scene-break';
        frag.appendChild(hr);
        continue;
      }

      const hMatch = s.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        flushBlocks();
        const level = hMatch[1].length <= 2 ? 'h3' : 'h4';
        const h = document.createElement(level);
        h.appendChild(renderInlineMd(hMatch[2]));
        frag.appendChild(h);
        continue;
      }

      const qMatch = s.match(/^>\s?(.*)$/);
      if (qMatch) {
        if (curList) { frag.appendChild(curList); curList = null; }
        if (!curQuote) curQuote = document.createElement('blockquote');
        const p = document.createElement('p');
        p.appendChild(renderInlineMd(qMatch[1]));
        curQuote.appendChild(p);
        continue;
      }

      const liMatch = s.match(/^[-*]\s+(.+)$/);
      if (liMatch) {
        if (curQuote) { frag.appendChild(curQuote); curQuote = null; }
        if (!curList) curList = document.createElement('ul');
        const li = document.createElement('li');
        li.appendChild(renderInlineMd(liMatch[1]));
        curList.appendChild(li);
        continue;
      }

      flushBlocks();
      const p = document.createElement('p');
      p.appendChild(renderInlineMd(s));
      frag.appendChild(p);
    }

    flushBlocks();
    return frag;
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
    setHash(`#series=${encodeURIComponent(sid)}&ep=${encodeURIComponent(slug)}`);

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
      const frag = renderMarkdownBody(ep && ep.body !== undefined ? ep.body : '');
      document.getElementById('r-body').replaceChildren(frag);
      state.lastRead = { seriesId: sid, slug: slug };
      save();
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

  function applyHashRoute() {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return;
    const params = new URLSearchParams(raw);
    const sid = params.get('series');
    const ep = params.get('ep');
    const tab = params.get('tab');
    suppressHashSync = true;
    try {
      if (sid && SAFE_SLUG.test(sid)) {
        if (ep && SAFE_SLUG.test(ep)) {
          openEp(sid, ep);
        } else {
          openSeries(sid);
        }
      } else if (tab === 'world' || tab === 'about' || tab === 'library') {
        showTab(tab);
      }
    } finally {
      suppressHashSync = false;
    }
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

  window.addEventListener('hashchange', applyHashRoute);

  document.addEventListener('click', (ev) => {
    const rmBm = ev.target.closest('[data-remove-bm]');
    if (rmBm) {
      const k = rmBm.dataset.removeBm;
      state.bookmarks = state.bookmarks.filter(b => b !== k);
      save();
      renderLibraryExtras();
      return;
    }
    const libBtn = ev.target.closest('[data-go-library]');
    if (libBtn) { showTab('library'); return; }
    const epBtn = ev.target.closest('[data-open-ep]');
    if (epBtn) { openEp(epBtn.dataset.openSeries, epBtn.dataset.openEp); return; }
    const sBtn = ev.target.closest('[data-open-series]');
    if (sBtn) { openSeries(sBtn.dataset.openSeries); }
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const target = ev.target;
    if (target && target.getAttribute && target.getAttribute('role') === 'button') {
      ev.preventDefault();
      target.click();
    }
  });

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
    applyHashRoute();
  })();
})();

/* One menu registry, persistent SPA iframe pool, unified directory dot, one tab lifecycle. */
(() => {
  'use strict';
  if (new URLSearchParams(location.search).get('content') === '1') return;
  document.querySelectorAll('body>link[rel=stylesheet]').forEach(n => document.head.append(n));

  const R = UnifiedPages;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let active = '';
  let tabs = [];
  let frame = null;
  let generation = 0;
  let timer = null;
  let folded = new Set(R.menu.filter(n => n.c?.length).map(n => n.id));
  let previous = location.href;
  let carryNotes = false;

  // 常驻 iframe 复用池：同源 SPA 入口（如 channel/index.html、device.html、system.html 等）只创建 1 个 iframe，切页时隐藏不销毁
  const framePool = new Map(); // poolKey -> { iframe, ready, urlBase }

  document.body.dataset.end = R.end;
  document.body.classList.add('unified-outer');
  document.body.innerHTML =
    '<header class="unified-header"><b><span>Z</span> 智小徽</b><div>' + R.name + '</div></header>' +
    '<nav class="unified-nav" aria-label="主导航"></nav>' +
    '<main class="unified-main"><div class="unified-tabs" role="tablist" aria-label="已打开页面"></div><div class="unified-workspace"></div></main>' +
    '<div class="unified-leave" hidden></div>' +
    '<button type="button" class="unified-dir-dot" id="unified-dir-dot" title="原型页面目录" aria-label="原型页面目录"></button>' +
    '<div class="unified-dir-mask" id="unified-dir-mask" hidden></div>';

  window.AgentTodoNotify?.mount(document.querySelector('.unified-header'), R.name);

  const nav = document.querySelector('.unified-nav');
  const tabbar = document.querySelector('.unified-tabs');
  const ws = document.querySelector('.unified-workspace');
  const dirDot = document.getElementById('unified-dir-dot');
  const dirMask = document.getElementById('unified-dir-mask');

  function moduleGroupTitleOf(id) {
    for (const g of R.menu) {
      if (g.c?.some(c => c.id === id)) return g.t;
    }
    if (String(id || '').startsWith('mc')) return '德育点评卡';
    return R.pages[id]?.moduleLabel || '';
  }

  function tabLabelOf(id) {
    const baseTitle = R.pages[id]?.title || id;
    let sameTitleCount = 0;
    for (const openId of tabs) {
      if ((R.pages[openId]?.title || openId) === baseTitle) sameTitleCount++;
    }
    if (sameTitleCount > 1) {
      const mod = moduleGroupTitleOf(id);
      if (mod) return mod + ' · ' + baseTitle;
    }
    return baseTitle;
  }

  function paint() {
    const row = (n, level = 0) => n.c?.length
      ? '<section><button class="unified-group" data-group="' + n.id + '" aria-expanded="' + !folded.has(n.id) + '" style="padding-left:' + (20 + level * 16) + 'px">' + esc(n.t) + ' <span>⌄</span></button><div' + (folded.has(n.id) ? ' hidden' : '') + '>' + n.c.map(x => row(x, level + 1)).join('') + '</div></section>'
      : '<a class="unified-menu ' + (active === n.id ? 'active' : '') + '" data-open="' + n.id + '" href="index.html?' + new URLSearchParams({ page: n.id }) + '" style="padding-left:' + (20 + level * 16) + 'px"' + (active === n.id ? ' aria-current="page"' : '') + '>' + esc(n.t) + '</a>';
    nav.innerHTML = R.menu.map(n => row(n)).join('');
    tabbar.innerHTML = tabs.map(id => {
      const label = tabLabelOf(id);
      return '<div role="tab" tabindex="0" aria-selected="' + (id === active) + '" class="unified-tab ' + (id === active ? 'active' : '') + '" data-open="' + id + '">' +
        esc(label) +
        '<button type="button" data-tab-close="' + id + '" aria-label="关闭' + esc(label) + '页签">×</button>' +
      '</div>';
    }).join('');
  }

  function clearStateOverlay() {
    ws.querySelectorAll('.unified-state').forEach(el => el.remove());
  }

  function hideAllFrames() {
    for (const item of framePool.values()) {
      item.iframe.hidden = true;
    }
  }

  function state(title, message, retry) {
    clearStateOverlay();
    const box = document.createElement('section');
    box.className = 'unified-state';
    box.setAttribute('role', retry ? 'alert' : 'status');
    const h = document.createElement('h2');
    const p = document.createElement('p');
    h.textContent = title;
    p.textContent = message;
    box.append(h, p);
    if (retry) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = '重试';
      b.onclick = () => mount(parameters(), true);
      box.append(b);
    }
    ws.append(box);
  }

  function parameters() { return Object.fromEntries(new URLSearchParams(location.search)); }

  function write(q, replace = false) {
    const u = new URL(location.href);
    u.search = new URLSearchParams(q).toString();
    if (u.href === location.href) return;
    history[replace ? 'replaceState' : 'pushState'](null, '', u);
    previous = u.href;
  }

  function guard(fn) {
    try {
      const w = frame?.contentWindow;
      if (w?.UnifiedContent?.requestLeave) {
        w.UnifiedContent.requestLeave(fn);
        return;
      }
    } catch {}
    fn();
  }

  function navigate(id, params = {}, replace = false) {
    guard(() => {
      write({ page: id, ...params }, replace);
      mount(parameters());
      window.scrollTo(0, 0);
    });
  }

  function closeTab(id) {
    const i = tabs.indexOf(id);
    if (i < 0) return;
    if (id !== active) {
      tabs = tabs.filter(x => x !== id);
      paint();
      return;
    }
    const remaining = tabs.filter(x => x !== id);
    const next = tabs[i - 1] || remaining[0] || R.firstSecondary;
    guard(() => {
      tabs = remaining;
      write({ page: next });
      mount(parameters());
    });
  }

  function poolKeyFor(id, entry) {
    if (!entry?.url) return null;
    if (entry.self) return 'self:' + id;
    return 'spa:' + entry.url;
  }

  function contentURL(entry, q) {
    const u = new URL(entry.url, location.href);
    if (u.origin !== location.origin || !['http:', 'https:'].includes(u.protocol)) {
      throw Error('页面链接未登记为允许的同源入口');
    }
    u.search = new URLSearchParams({
      ...entry.parameters,
      ...Object.fromEntries(Object.entries(q).filter(([k]) => !['page', 'scenario', 'scenarioPanel', 'content'].includes(k))),
      ...(entry.self ? { page: q.page, content: '1' } : {})
    });
    return u.href;
  }

  function mount(q, forceReload = false) {
    if (q.page === 'batchOrders') {
      q = { ...q, page: 'statisticsHandle', statTab: 'all' };
      write(q, true);
    }
    if (q.page === 'walletMgmt') {
      q = { ...q, page: 'settleDetails' };
      write(q, true);
    }
    try {
      if (frame) carryNotes = !!frame.contentDocument?.querySelector('#demo-pop.show');
    } catch {}
    clearTimeout(timer);
    generation++;
    active = q.page || R.firstSecondary || '';
    if (!active) {
      hideAllFrames();
      clearStateOverlay();
      frame = null;
      paint();
      return;
    }

    const entry = R.pages[active];
    if (!entry) {
      hideAllFrames();
      frame = null;
      paint();
      state('页面无法显示', '页面不存在或未登记。', false);
      return;
    }

    // 自动展开包含当前页的左侧分组
    for (const g of R.menu) {
      if (g.c?.some(c => c.id === active)) folded.delete(g.id);
    }
    if (!tabs.includes(active)) tabs.push(active);
    paint();
    document.title = tabLabelOf(active) + ' · ' + R.name;

    if (!entry.url) {
      hideAllFrames();
      frame = null;
      state('尚未接入', '该功能页面的链接尚未登记。', false);
      return;
    }

    const pKey = poolKeyFor(active, entry);
    hideAllFrames();
    clearStateOverlay();

    // 复用常驻 iframe（不销毁重建）
    if (!forceReload && pKey && framePool.has(pKey)) {
      const cached = framePool.get(pKey);
      if (cached.ready && cached.iframe.isConnected) {
        frame = cached.iframe;
        frame.title = entry.title;
        frame.hidden = false;
        const target = entry.parameters?.agentPage || entry.parameters?.target || active;
        try {
          frame.contentWindow?.postMessage({
            channel: 'zxh-shell-nav-v1',
            type: entry.self ? 'refresh' : 'navigate',
            page: active,
            target,
            params: q
          }, location.origin);
        } catch {}
        return;
      }
      // 未就绪或已脱离 DOM，先清理旧实例再重建
      try { cached.iframe.remove(); } catch {}
      framePool.delete(pKey);
    } else if (forceReload && pKey && framePool.has(pKey)) {
      try { framePool.get(pKey).iframe.remove(); } catch {}
      framePool.delete(pKey);
    }

    state('正在加载', '请稍候。', false);
    const token = generation;
    const f = document.createElement('iframe');
    f.title = entry.title;
    f.className = 'unified-content-frame';
    f.dataset.poolKey = pKey || '';
    f.hidden = true;
    f.referrerPolicy = 'no-referrer';
    ws.append(f);
    frame = f;
    const record = { iframe: f, ready: false, urlBase: entry.url };
    if (pKey) framePool.set(pKey, record);

    const fail = text => {
      if (token !== generation) return;
      clearTimeout(timer);
      if (pKey && framePool.get(pKey)?.iframe === f) framePool.delete(pKey);
      try { f.remove(); } catch {}
      frame = null;
      state('页面加载失败', text || '暂时无法打开此页面，请重试。', true);
    };

    f.onerror = () => fail();
    f.onload = () => {
      if (token !== generation) return;
      try {
        if (!f.contentDocument?.querySelector('[data-unified-ready="true"]')) {
          const t = f.contentDocument?.body?.textContent || '';
          if (/页面资源不存在|Not found/.test(t)) fail('页面链接已失效，请重试。');
        }
      } catch {
        fail('页面来源或访问权限不允许加载。');
      }
    };

    timer = setTimeout(() => fail('页面加载超时，请重试。'), 15000);
    try {
      f.src = contentURL(entry, q);
    } catch (e) {
      fail(e.message);
    }
  }

  // 左下角「原型页面目录」弹窗
  function openDirectory() {
    let total = 0;
    const groupsHtml = R.menu.map(g => {
      if (g.c?.length) {
        total += g.c.length;
        return '<div class="unified-dir-grp"><h4>' + esc(g.t) + '</h4><div class="unified-dir-list">' +
          g.c.map(item =>
            '<button type="button" class="unified-dir-item' + (active === item.id ? ' active' : '') + '" data-dir-open="' + esc(item.id) + '">' + esc(item.t) + '</button>'
          ).join('') +
        '</div></div>';
      }
      total += 1;
      return '<div class="unified-dir-grp"><h4>' + esc(g.t) + '</h4><div class="unified-dir-list">' +
        '<button type="button" class="unified-dir-item' + (active === g.id ? ' active' : '') + '" data-dir-open="' + esc(g.id) + '">' + esc(g.t) + '</button>' +
      '</div></div>';
    }).join('');

    dirMask.innerHTML =
      '<div class="unified-dir-dlg" role="dialog" aria-modal="true" aria-label="原型页面目录">' +
        '<div class="unified-dir-hd"><span>原型页面目录（共 ' + total + ' 页）</span><button type="button" data-dir-close aria-label="关闭">✕</button></div>' +
        '<div class="unified-dir-bd">' + groupsHtml + '</div>' +
        '<div class="unified-dir-ft"><span>动态读取 UnifiedPages.menu</span><button type="button" data-dir-close>关闭</button></div>' +
      '</div>';
    dirMask.hidden = false;
  }

  function closeDirectory() {
    dirMask.hidden = true;
    dirMask.innerHTML = '';
  }

  dirDot.addEventListener('click', openDirectory);
  dirMask.addEventListener('click', e => {
    if (e.target === dirMask || e.target.closest('[data-dir-close]')) {
      closeDirectory();
      return;
    }
    const btn = e.target.closest('[data-dir-open]');
    if (btn) {
      const targetId = btn.dataset.dirOpen;
      closeDirectory();
      navigate(targetId);
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !dirMask.hidden) closeDirectory();
  });

  addEventListener('message', e => {
    if (e.origin !== location.origin || e.data?.channel !== 'zxh-content-v1') return;
    // 查找发送消息的 iframe（支持常驻池中的任意 iframe）
    let matchedItem = null;
    for (const item of framePool.values()) {
      if (item.iframe.contentWindow === e.source) { matchedItem = item; break; }
    }
    if (!frame || e.source !== frame.contentWindow) {
      if (matchedItem && e.data.type === 'ready') matchedItem.ready = true;
      return;
    }
    const d = e.data;
    if (d.type === 'ready') {
      if (matchedItem) matchedItem.ready = true;
      clearTimeout(timer);
      clearStateOverlay();
      frame.hidden = false;
      if (carryNotes) try { frame.contentWindow.toggleDemo?.(); } catch {}
      return;
    }
    if (d.type === 'error') {
      clearTimeout(timer);
      const pk = frame.dataset.poolKey;
      if (pk) framePool.delete(pk);
      frame.remove();
      frame = null;
      state('页面加载失败', d.message || '功能页面未能显示，请重试。', true);
      return;
    }
    if (d.type === 'route') {
      if (!d.notice && d.params?.page && R.pages[d.params.page] && d.params.page !== active) {
        active = d.params.page;
        if (!tabs.includes(active)) tabs.push(active);
        paint();
      }
      const q = { page: active };
      if (d.notice) {
        for (const k of ['noticeView', 'noticeId', 'noticeDialog', 'noticeDialogId']) {
          if (typeof d.params?.[k] === 'string' && d.params[k]) q[k] = d.params[k];
        }
      } else {
        for (const [k, v] of Object.entries(d.params || {})) {
          if (!['content', 'page', 'scenario', 'scenarioPanel'].includes(k) && typeof v === 'string' && v.length <= 300) q[k] = v;
        }
      }
      write(q);
    }
  });

  document.addEventListener('click', e => {
    const close = e.target.closest('[data-tab-close]');
    if (close) { closeTab(close.dataset.tabClose); return; }
    const group = e.target.closest('[data-group]');
    if (group) {
      folded.has(group.dataset.group) ? folded.delete(group.dataset.group) : folded.add(group.dataset.group);
      paint();
      return;
    }
    const open = e.target.closest('[data-open]');
    if (open && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      navigate(open.dataset.open);
    }
  });

  tabbar.addEventListener('keydown', e => {
    if (['Enter', ' '].includes(e.key) && e.target.matches('[role=tab]')) {
      e.preventDefault();
      navigate(e.target.dataset.open);
    }
  });

  addEventListener('popstate', () => {
    const target = location.href;
    history.replaceState(null, '', previous);
    guard(() => {
      history.replaceState(null, '', target);
      previous = target;
      mount(parameters());
    });
  });

  window.UnifiedShell = {
    navigate,
    closeTab,
    registry: R,
    get frame() { return frame; },
    get pool() { return framePool; },
    getFrame(poolKey) { return framePool.get(poolKey)?.iframe || null; }
  };
  window.QueryRouter = { navigate, parameters, write, retry: () => mount(parameters(), true) };
  paint();
  mount(parameters());
})();

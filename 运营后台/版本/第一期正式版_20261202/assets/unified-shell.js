/* One menu registry, one content-link loader, one tab lifecycle for the baseline.
 * Reuses a single persistent iframe for dependencies/channel-ops/index.html so all
 * channel-ops pages share one live SPA state, validation, and instant tab switching. */
(() => {
  'use strict';
  if (new URLSearchParams(location.search).get('content') === '1') return;
  document.querySelectorAll('body>link[rel=stylesheet]').forEach(n => document.head.append(n));
  const R = UnifiedPages;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PERSISTENT_SPAS = {
    'dependencies/channel-ops/index.html': 'zxh-ops-nav-v1',
    'dependencies/admin-trade/index.html': 'zxh-admin-trade-nav-v1'
  };
  const persistentKey = entry => (!entry || entry.self) ? '' : (PERSISTENT_SPAS[entry.url] ? entry.url : '');
  const spaSlots = {}; // url -> { frame, ready, pendingPage }

  let active = '', tabs = [], frame = null;
  let generation = 0, timer = null;
  let folded = new Set(R.menu.filter(n => n.c?.length).map(n => n.id));
  let previous = location.href, carryNotes = false, badges = {};

  document.body.dataset.end = R.end;
  document.body.classList.add('unified-outer');
  document.body.innerHTML =
    '<header class="unified-header"><b><span>Z</span> 智小徽</b><div>' + R.name + '</div></header>' +
    '<nav class="unified-nav" aria-label="主导航"></nav>' +
    '<main class="unified-main"><div class="unified-tabs" role="tablist" aria-label="已打开页面"></div><div class="unified-workspace"></div></main>' +
    '<div class="unified-leave" hidden></div>' +
    '<button type="button" class="unified-dir-dot" id="unified-dir-dot" title="原型页面目录" aria-label="打开原型页面目录"></button>' +
    '<div class="unified-dir-mask" id="unified-dir-mask" role="dialog" aria-modal="true" aria-label="原型页面目录"><div class="unified-dir-dlg"><div class="unified-dir-hd"><span id="unified-dir-title">原型页面目录</span><button type="button" id="unified-dir-close" aria-label="关闭">×</button></div><div class="unified-dir-bd" id="unified-dir-bd"></div></div></div>' +
    '<button type="button" class="unified-demo-btn" id="unified-demo-btn" aria-label="打开演示说明">ⓘ 演示说明</button>' +
    '<aside class="unified-demo-pop" id="unified-demo-pop" aria-label="演示说明"></aside>';
  const nav = document.querySelector('.unified-nav');
  const tabbar = document.querySelector('.unified-tabs');
  const ws = document.querySelector('.unified-workspace');

  function paint() {
    const row = (n, level = 0) => n.c?.length
      ? '<section><button class="unified-group" data-group="' + n.id + '" aria-expanded="' + !folded.has(n.id) + '" style="padding-left:' + (20 + level * 16) + 'px">' + esc(n.t) + ' <span>⌄</span></button><div' + (folded.has(n.id) ? ' hidden' : '') + '>' + n.c.map(x => row(x, level + 1)).join('') + '</div></section>'
      : '<a class="unified-menu ' + (active === n.id ? 'active' : '') + '" data-open="' + n.id + '" href="index.html?' + new URLSearchParams({ page: n.id }) + '" style="padding-left:' + (20 + level * 16) + 'px"' + (active === n.id ? ' aria-current="page"' : '') + '>' + esc(n.t) + (badges[n.id] ? '<span class="unified-unread">' + badges[n.id] + '</span>' : '') + '</a>';
    nav.innerHTML = R.menu.map(n => row(n)).join('');
    tabbar.innerHTML = tabs.map(id =>
      '<div role="tab" tabindex="0" aria-selected="' + (id === active) + '" class="unified-tab ' + (id === active ? 'active' : '') + '" data-open="' + id + '">' +
      esc(R.pages[id].title) + '<button type="button" data-tab-close="' + id + '" aria-label="关闭' + esc(R.pages[id].title) + '页签">×</button></div>'
    ).join('');
  }

  function clearOtherNodes(keepFrame = null) {
    const persistentSet = new Set(Object.values(spaSlots).map(s => s.frame).filter(Boolean));
    [...ws.children].forEach(ch => {
      if (ch === keepFrame) return;
      if (persistentSet.has(ch)) ch.hidden = true;
      else ch.remove();
    });
  }

  function state(title, message, retry) {
    clearOtherNodes();
    const box = document.createElement('section');
    box.className = 'unified-state';
    box.setAttribute('role', retry ? 'alert' : 'status');
    const h = document.createElement('h2'), p = document.createElement('p');
    h.textContent = title;
    p.textContent = message;
    box.append(h, p);
    if (retry) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = '重试';
      b.onclick = () => mount(parameters());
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
      if (w?.UnifiedContent?.requestLeave) { w.UnifiedContent.requestLeave(fn); return; }
    } catch {}
    fn();
  }
  function navigate(id, params = {}, replace = false) {
    guard(() => { write({ page: id, ...params }, replace); mount(parameters()); window.scrollTo(0, 0); });
  }
  function closeTab(id) {
    const i = tabs.indexOf(id);
    if (i < 0) return;
    if (id !== active) { tabs = tabs.filter(x => x !== id); paint(); return; }
    const remaining = tabs.filter(x => x !== id);
    const next = tabs[i - 1] || remaining[0] || R.firstSecondary;
    guard(() => { tabs = remaining; write({ page: next }); mount(parameters()); });
  }
  function contentURL(entry, q) {
    const u = new URL(entry.url, location.href);
    if (u.origin !== location.origin || !['http:', 'https:'].includes(u.protocol)) throw Error('页面链接未登记为允许的同源入口');
    u.search = new URLSearchParams({
      ...entry.parameters,
      ...Object.fromEntries(Object.entries(q).filter(([k]) => !['page', 'scenario', 'scenarioPanel', 'content'].includes(k))),
      ...(entry.self ? { page: q.page, content: '1' } : {})
    });
    return u.href;
  }

  function mount(q) {
    if (typeof restoreDemoEmpty === 'function') restoreDemoEmpty();
    try { if (frame) carryNotes = !!frame.contentDocument?.querySelector('#demo-pop.show'); } catch {}
    clearTimeout(timer);
    generation++;
    active = q.page || '';
    if (!active) { clearOtherNodes(); frame = null; paint(); return; }
    const entry = R.pages[active];
    if (!entry) { frame = null; paint(); state('页面无法显示', '页面不存在或未登记。', false); return; }
    if (!tabs.includes(active)) tabs.push(active);
    paint();
    document.title = entry.title + ' · ' + R.name;
    if (!entry.url) { frame = null; state('尚未接入', '该功能页面的链接尚未登记。', false); return; }

    // 复用常驻 SPA iframe（channel-ops / admin-trade）：保持同内存状态、完整逻辑校验与瞬切体验
    const pKey = persistentKey(entry);
    if (pKey) {
      const targetPage = entry.parameters?.page || '';
      const navChannel = PERSISTENT_SPAS[pKey];
      const slot = spaSlots[pKey] || (spaSlots[pKey] = { frame: null, ready: false, pendingPage: '' });
      if (slot.frame && slot.frame.isConnected) {
        clearOtherNodes(slot.frame);
        slot.frame.title = entry.title;
        frame = slot.frame;
        if (slot.ready) {
          slot.frame.hidden = false;
          try { slot.frame.contentWindow.postMessage({ channel: navChannel, page: targetPage }, location.origin); } catch {}
        } else {
          slot.pendingPage = targetPage;
          state('正在加载', '请稍候。', false);
        }
        return;
      }
      state('正在加载', '请稍候。', false);
      const token = generation;
      const f = document.createElement('iframe');
      f.title = entry.title;
      f.className = 'unified-content-frame';
      f.hidden = true;
      f.referrerPolicy = 'no-referrer';
      ws.append(f);
      slot.frame = f;
      slot.ready = false;
      slot.pendingPage = targetPage;
      frame = f;
      const fail = text => {
        if (token !== generation) return;
        clearTimeout(timer);
        slot.frame?.remove();
        slot.frame = null;
        slot.ready = false;
        frame = null;
        state('页面加载失败', text || '暂时无法打开此页面，请重试。', true);
      };
      f.onerror = () => fail();
      timer = setTimeout(() => fail('页面加载超时，请重试。'), 60000);
      try { f.src = contentURL(entry, q); } catch (e) { fail(e.message); }
      return;
    }

    // 非 channel-ops 页面：隐藏 channelOpsFrame（保留其内存），挂载目标 iframe
    state('正在加载', '请稍候。', false);
    const token = generation;
    const f = document.createElement('iframe');
    f.title = entry.title;
    f.className = 'unified-content-frame';
    f.hidden = true;
    f.referrerPolicy = 'no-referrer';
    ws.append(f);
    frame = f;
    const fail = text => {
      if (token !== generation) return;
      clearTimeout(timer);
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
      } catch { fail('页面来源或访问权限不允许加载。'); }
    };
    timer = setTimeout(() => fail('页面加载超时，请重试。'), 60000);
    try { f.src = contentURL(entry, q); } catch (e) { fail(e.message); }
  }

  addEventListener('message', e => {
    if (e.origin !== location.origin || e.data?.channel !== 'zxh-content-v1') return;
    const matchedSpaEntry = Object.entries(spaSlots).find(([, s]) => s.frame && e.source === s.frame.contentWindow);
    if (!frame || (e.source !== frame.contentWindow && !matchedSpaEntry)) return;
    const d = e.data;
    if (d.type === 'badges') {
      for (const [id, n] of Object.entries(d.counts || {})) {
        if (R.pages[id] && Number.isInteger(n) && n >= 0 && n < 100000) badges[id] = n;
      }
      paint();
      return;
    }
    if (d.type === 'ready') {
      if (matchedSpaEntry) {
        const [pKey, slot] = matchedSpaEntry;
        slot.ready = true;
        if (slot.pendingPage) {
          try { slot.frame.contentWindow.postMessage({ channel: PERSISTENT_SPAS[pKey], page: slot.pendingPage }, location.origin); } catch {}
          slot.pendingPage = '';
        }
      }
      if (e.source === frame.contentWindow) {
        clearTimeout(timer);
        ws.querySelector('.unified-state')?.remove();
        frame.hidden = false;
        if (carryNotes) try { frame.contentWindow.toggleDemo?.(); } catch {}
      }
      return;
    }
    if (d.type === 'error' && e.source === frame.contentWindow) {
      clearTimeout(timer);
      if (matchedSpaEntry) { matchedSpaEntry[1].frame = null; matchedSpaEntry[1].ready = false; }
      frame.remove();
      frame = null;
      state('页面加载失败', d.message || '功能页面未能显示，请重试。', true);
      return;
    }
    if (d.type === 'route' && e.source === frame.contentWindow) {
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
    if (group) { folded.has(group.dataset.group) ? folded.delete(group.dataset.group) : folded.add(group.dataset.group); paint(); return; }
    const open = e.target.closest('[data-open]');
    if (open && !e.ctrlKey && !e.metaKey) { e.preventDefault(); navigate(open.dataset.open); }
  });
  tabbar.addEventListener('keydown', e => {
    if (['Enter', ' '].includes(e.key) && e.target.matches('[role=tab]')) { e.preventDefault(); navigate(e.target.dataset.open); }
  });
  addEventListener('popstate', () => {
    const target = location.href;
    history.replaceState(null, '', previous);
    guard(() => { history.replaceState(null, '', target); previous = target; mount(parameters()); });
  });

  // 左下角小黄点：打开与最新全量菜单实时对齐的「原型页面目录」弹窗
  const dirMask = document.getElementById('unified-dir-mask');
  const dirBd = document.getElementById('unified-dir-bd');
  const dirTitle = document.getElementById('unified-dir-title');
  function collectLeaves(node, out = []) {
    if (node.c?.length) node.c.forEach(ch => collectLeaves(ch, out));
    else if (node.id && R.pages[node.id]) out.push({ id: node.id, t: node.t || R.pages[node.id].title });
    return out;
  }
  function openDirectory() {
    const groups = [];
    const topSingles = [];
    for (const m of R.menu) {
      if (m.c?.length) {
        groups.push({ title: '菜单 · ' + m.t, items: collectLeaves(m) });
      } else if (m.id && R.pages[m.id]) {
        topSingles.push({ id: m.id, t: m.t || R.pages[m.id].title });
      }
    }
    if (topSingles.length) groups.unshift({ title: '菜单 · 快捷入口', items: topSingles });
    const total = groups.reduce((s, g) => s + g.items.length, 0);
    dirTitle.textContent = '原型页面目录（共 ' + total + ' 页）';
    dirBd.innerHTML = groups.map(g =>
      '<div class="unified-dir-grp"><h4>' + esc(g.title) + '</h4><div class="unified-dir-links">' +
      g.items.map(it => '<a data-dir-open="' + esc(it.id) + '" class="' + (it.id === active ? 'active' : '') + '">' + esc(it.t) + '</a>').join('') +
      '</div></div>'
    ).join('');
    dirMask.classList.add('show');
  }
  function closeDirectory() { dirMask.classList.remove('show'); }
  document.getElementById('unified-dir-dot')?.addEventListener('click', openDirectory);
  document.getElementById('unified-dir-close')?.addEventListener('click', closeDirectory);
  dirMask?.addEventListener('click', e => {
    if (e.target === dirMask) { closeDirectory(); return; }
    const a = e.target.closest('[data-dir-open]');
    if (a) { closeDirectory(); navigate(a.dataset.dirOpen); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (dirMask?.classList.contains('show')) closeDirectory();
      else demoPop?.classList.remove('show');
    }
  });

  // 常驻「演示说明」悬浮面板（覆盖全部页面；提供「预览 · 无数据」与「恢复默认」，不展示网络异常按钮）
  const demoBtn = document.getElementById('unified-demo-btn');
  const demoPop = document.getElementById('unified-demo-pop');
  let demoUndo = [];
  let demoEmptyActive = false;

  function restoreDemoEmpty() {
    while (demoUndo.length) {
      try { demoUndo.pop()(); } catch {}
    }
    demoEmptyActive = false;
    if (demoPop?.classList.contains('show')) renderUnifiedDemo();
  }

  function applyDemoEmpty() {
    restoreDemoEmpty();
    try {
      const doc = frame?.contentDocument;
      if (!doc) return;
      const isVis = el => !!el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
      const tables = [...doc.querySelectorAll('table')].filter(t => isVis(t) && t.querySelector('tbody'));
      if (tables.length) {
        tables.forEach(t => {
          const tb = t.querySelector('tbody');
          const cols = Math.max(1, t.querySelectorAll('thead th').length || t.querySelectorAll('tr:first-child td').length || 1);
          const origHtml = tb.innerHTML;
          tb.innerHTML = '<tr class="demo-empty-row"><td colspan="' + cols + '" style="text-align:center;padding:40px 16px;color:#86909c;background:#fff;font-size:13px">暂无对应数据</td></tr>';
          demoUndo.push(() => { if (tb.isConnected) tb.innerHTML = origHtml; });
        });
      } else {
        // 卡片/指标页兜底：保留页面标题与筛选，主体展示“暂无对应数据”
        const target = doc.querySelector('.ops-indicators, .card, main, body');
        if (target) {
          const tip = doc.createElement('div');
          tip.style.cssText = 'text-align:center;padding:48px 16px;margin:16px 0;background:#fff;border:1px solid #e5e8ef;border-radius:8px;color:#86909c;font-size:13.5px';
          tip.textContent = '暂无对应数据';
          target.appendChild(tip);
          demoUndo.push(() => tip.remove());
        }
      }
      // 无数据时同步隐藏分页栏
      [...doc.querySelectorAll('.pager, .cs-pager, .v5-pager, .pg-bar, #lg-pager, .pagination')].filter(isVis).forEach(pg => {
        const oldDisp = pg.style.display;
        pg.style.display = 'none';
        demoUndo.push(() => { if (pg.isConnected) pg.style.display = oldDisp; });
      });
      demoEmptyActive = true;
    } catch {}
    renderUnifiedDemo();
  }

  function renderUnifiedDemo() {
    if (!demoPop) return;
    const entry = R.pages[active] || { title: '运营后台', owner: '系统' };
    demoPop.innerHTML =
      '<div class="unified-demo-hd"><b>演示说明 · ' + esc(entry.title) + '</b><button type="button" id="unified-demo-close" aria-label="关闭">✕</button></div>' +
      '<div style="font-size:12px;color:#874d00;margin-bottom:4px">当前菜单：' + esc(entry.owner || '运营后台') + ' / ' + esc(entry.title) + '</div>' +
      '<div class="unified-demo-acts">' +
        '<button type="button" id="unified-demo-empty" class="' + (demoEmptyActive ? 'on' : '') + '">预览 · 无数据' + (demoEmptyActive ? ' ✓' : '') + '</button>' +
        '<button type="button" id="unified-demo-reset">恢复默认</button>' +
      '</div>' +
      '<div class="unified-demo-note">' +
        '<div><b>无数据展示规范：</b>点击「预览 · 无数据」后，保留当前页面框架、筛选区、工具栏与完整表头，在表格首行合并单元格居中展示「暂无对应数据」，并隐藏分页栏。</div>' +
        '<div style="margin-top:6px"><b>演示范围：</b>全部操作仅作用于本地演示数据，不接入生产数据库；点击「恢复默认」或切换菜单即可还原原有示例数据。</div>' +
      '</div>';
  }

  demoBtn?.addEventListener('click', () => {
    const show = demoPop.classList.toggle('show');
    if (show) renderUnifiedDemo();
  });
  demoPop?.addEventListener('click', e => {
    if (e.target.id === 'unified-demo-close') { demoPop.classList.remove('show'); return; }
    if (e.target.id === 'unified-demo-empty') { applyDemoEmpty(); return; }
    if (e.target.id === 'unified-demo-reset') { restoreDemoEmpty(); return; }
  });

  window.UnifiedShell = { navigate, closeTab, registry: R, get frame() { return frame; } };
  window.QueryRouter = { navigate, parameters, write, retry: () => mount(parameters()) };
  paint();
  mount(parameters());
  window.OpsTodoNotify?.mount(document.querySelector('.unified-header'), R.name);
})();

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
    'dependencies/admin-trade/index.html': 'zxh-admin-trade-nav-v1',
    'dependencies/moral-card/index.html': 'zxh-moral-card-nav-v1'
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

  function tabDisplayTitle(id, titleCounts) {
    const p = R.pages[id];
    if (!p) return id;
    return (titleCounts[p.title] > 1 && p.owner) ? (p.owner + ' · ' + p.title) : p.title;
  }

  function paint() {
    const row = (n, level = 0) => n.c?.length
      ? '<section><button class="unified-group" data-group="' + n.id + '" aria-expanded="' + !folded.has(n.id) + '" style="padding-left:' + (20 + level * 16) + 'px">' + esc(n.t) + ' <span>⌄</span></button><div' + (folded.has(n.id) ? ' hidden' : '') + '>' + n.c.map(x => row(x, level + 1)).join('') + '</div></section>'
      : '<a class="unified-menu ' + (active === n.id ? 'active' : '') + '" data-open="' + n.id + '" href="index.html?' + new URLSearchParams({ page: n.id }) + '" style="padding-left:' + (20 + level * 16) + 'px"' + (active === n.id ? ' aria-current="page"' : '') + '>' + esc(n.t) + (badges[n.id] ? '<span class="unified-unread">' + badges[n.id] + '</span>' : '') + '</a>';
    nav.innerHTML = R.menu.map(n => row(n)).join('');
    const titleCounts = {};
    for (const id of tabs) {
      const t = R.pages[id]?.title || '';
      if (t) titleCounts[t] = (titleCounts[t] || 0) + 1;
    }
    tabbar.innerHTML = tabs.map(id => {
      const label = tabDisplayTitle(id, titleCounts);
      return '<div role="tab" tabindex="0" aria-selected="' + (id === active) + '" class="unified-tab ' + (id === active ? 'active' : '') + '" data-open="' + id + '">' +
        esc(label) + '<button type="button" data-tab-close="' + id + '" aria-label="关闭' + esc(label) + '页签">×</button></div>';
    }).join('');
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
    if (q.page === 'adminTrade.batchOrders') {
      q = { ...q, page: 'legacy.statisticsHandle', statTab: 'all' };
      write(q, true);
    }
    if (window.UnifiedDemo?.reset) window.UnifiedDemo.reset();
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
      const slot = spaSlots[pKey] || (spaSlots[pKey] = { frame: null, ready: false, pendingPage: '', pendingStatTab: '', pendingParams: null });
      if (slot.frame && slot.frame.isConnected) {
        clearOtherNodes(slot.frame);
        slot.frame.title = entry.title;
        frame = slot.frame;
        if (slot.ready) {
          slot.frame.hidden = false;
          try { slot.frame.contentWindow.postMessage({ channel: navChannel, page: targetPage, statTab: q.statTab || '', navParams: q }, location.origin); } catch {}
        } else {
          slot.pendingPage = targetPage;
          slot.pendingStatTab = q.statTab || '';
          slot.pendingParams = q;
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
      slot.pendingStatTab = q.statTab || '';
      slot.pendingParams = q;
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
          try { slot.frame.contentWindow.postMessage({ channel: PERSISTENT_SPAS[pKey], page: slot.pendingPage, statTab: slot.pendingStatTab || '', navParams: slot.pendingParams || {} }, location.origin); } catch {}
          slot.pendingPage = '';
          slot.pendingStatTab = '';
          slot.pendingParams = null;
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

  // 演示说明交互由 assets/unified-demo-panel.js 独立接管（上下文感知页面/子页/弹窗）
  const demoPop = document.getElementById('unified-demo-pop');

  window.UnifiedShell = { navigate, closeTab, registry: R, get active() { return active; }, get frame() { return frame; } };
  window.QueryRouter = { navigate, parameters, write, retry: () => mount(parameters()) };
  paint();
  mount(parameters());
  window.OpsTodoNotify?.mount(document.querySelector('.unified-header'), R.name);
})();
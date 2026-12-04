/* 运营后台：顶栏待办与消息通知（对齐代理商端设计，含右侧抽屉、180天保留期过滤、全部已读、实时联动反馈待办与业务跳转） */
(() => {
  'use strict';

  const STORAGE_KEY = 'zxh-ops-todo-notify-v1';
  const FB_STORAGE_KEY = 'zxh-feedback-v8';
  const RETENTION_DAYS = 180;
  const DAY_MS = 24 * 60 * 60 * 1000;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function pad(n) { return String(n).padStart(2, '0'); }

  function formatDateTime(ms, withSeconds = false) {
    const d = new Date(ms);
    const base = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return withSeconds ? `${base}:${pad(d.getSeconds())}` : base;
  }

  function formatWait(ms) {
    const diff = Math.max(0, Date.now() - ms);
    const hours = Math.floor(diff / 3600000);
    if (hours < 1) return '刚刚提交';
    if (hours < 24) return `已等待 ${hours} 小时`;
    const days = Math.floor(hours / 24);
    const remH = hours % 24;
    return remH > 0 ? `已等待 ${days} 天 ${remH} 小时` : `已等待 ${days} 天`;
  }

  function hoursAgo(h) { return Date.now() - Math.round(h * 3600 * 1000); }
  function daysAgo(days, hour = 10, minute = 15) {
    const d = new Date(Date.now() - days * DAY_MS);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  }
  function parseTimeMs(str, fallback = Date.now()) {
    if (!str) return fallback;
    const ms = Date.parse(String(str).replace(' ', 'T'));
    return Number.isFinite(ms) ? ms : fallback;
  }

  function buildSeedTodos() {
    return [
      {
        id: 'TD-OPS-001',
        category: '合作申请',
        title: '学校合作申请待审核',
        body: '杭州启航教育提交「阳光实验小学」合作接入申请，请尽快审核。',
        submitter: '杭州启航教育',
        createdAt: daysAgo(3, 9, 20),
        targetPage: 'channel.schoolCooperationReview'
      },
      {
        id: 'TD-OPS-002',
        category: '入库审核',
        title: '学校基础库入库申请待审核',
        body: '泉州代理商提交「泉州实验二小」基础库入库申请，待平台核验。',
        submitter: '泉州代理商（演示）',
        createdAt: daysAgo(2, 14, 35),
        targetPage: 'channel.schoolData'
      },
      {
        id: 'TD-OPS-003',
        category: '退款审核',
        title: '智能校徽退款单待处理',
        body: '示范小学家长发起 1 笔校徽办理退款申请，请核对订单状态。',
        submitter: '示范小学 · 家长端',
        createdAt: hoursAgo(9),
        targetPage: 'legacy.refundOrder'
      }
    ];
  }

  function buildSeedHandled() {
    return [
      {
        id: 'HD-OPS-001',
        category: '反馈回复',
        title: '已回复代理商功能建议',
        body: '已回复林晓雨提交的「建议增加批量导出学校设备状态的功能」。',
        handledAt: daysAgo(1, 16, 40),
        targetPage: 'feedback.replies'
      },
      {
        id: 'HD-OPS-002',
        category: '合作申请',
        title: '已审核通过学校合作申请',
        body: '已审核通过厦门代理商提交的「鹭江第二实验小学」合作申请。',
        handledAt: daysAgo(4, 11, 15),
        targetPage: 'channel.schoolCooperationReview'
      }
    ];
  }

  function buildSeedNotifications() {
    const t1 = hoursAgo(1.5);
    const t2 = hoursAgo(6);
    const t3 = daysAgo(2, 15, 10);
    const t4 = daysAgo(8, 11, 20);
    const t5 = daysAgo(22, 9, 45);
    const tExpired = daysAgo(195, 10, 0);

    return [
      {
        id: 'N-OPS-001',
        category: '反馈提醒',
        title: '收到代理商新追问',
        body: '林晓雨追问「希望增加跨校设备故障汇总查看能力」：请一并支持按设备类型筛选。',
        operatorName: '林晓雨',
        operatorAccount: 'agent_lin',
        createdAt: t1,
        read: false,
        targetPage: 'feedback.replies'
      },
      {
        id: 'N-OPS-002',
        category: '渠道审核',
        title: '有新的学校合作申请',
        body: '杭州启航教育提交了「阳光实验小学」的学校合作申请，等待运营审核。',
        operatorName: '陈经理',
        operatorAccount: 'agent_chen',
        createdAt: t2,
        read: false,
        targetPage: 'channel.schoolCooperationReview'
      },
      {
        id: 'N-OPS-003',
        category: '反馈提醒',
        title: '收到直营学校新反馈',
        body: '示范小学刘婧老师提交了问题反馈：智能校徽按键无响应，请协助处理。',
        operatorName: '刘婧老师',
        operatorAccount: 'school_liu',
        createdAt: t3,
        read: false,
        targetPage: 'feedback.replies'
      },
      {
        id: 'N-OPS-004',
        category: '渠道审核',
        title: '学校基础库批量导入完成',
        body: '本批次成功导入 12 所学校基础信息，可在学校基础库管理中复核。',
        operatorName: '刘俊涛',
        operatorAccount: 'ops_liu',
        createdAt: t4,
        read: true,
        targetPage: 'channel.schoolData'
      },
      {
        id: 'N-OPS-005',
        category: '系统通知',
        title: '定时家校通知已触发发送',
        body: '示范小学《秋季校园开放日邀请函》已按预定时间完成全量下发。',
        operatorName: '系统任务',
        operatorAccount: 'system',
        createdAt: t5,
        read: true,
        targetPage: 'family-notice'
      },
      {
        id: 'N-OPS-EXPIRED',
        category: '系统通知',
        title: '超180天历史测试通知',
        body: '该条通知超过180天保留期，不展示且不计入未读。',
        operatorName: '系统任务',
        operatorAccount: 'system',
        createdAt: tExpired,
        read: false,
        targetPage: 'legacy.home'
      }
    ];
  }

  // 实时读取 zxh-feedback-v8 中运营后台「我的待办」（代理商反馈运营后台 + 直营学校/老师/家长待回复）
  function liveFeedbackTodos() {
    const out = [];
    try {
      const fb = JSON.parse(localStorage.getItem(FB_STORAGE_KEY) || 'null');
      if (!fb || !Array.isArray(fb.tickets)) return out;
      const originMap = { agent: '代理商端', school: '学校端', teacher: '教师端', parent: '家长端' };
      for (const t of fb.tickets) {
        const msgs = (t.messages || []).filter(m => m.kind !== 'internal');
        const last = msgs[msgs.length - 1];
        const isPending = !!last && ['submit', 'followup'].includes(last.kind);
        const isOpsTodo = isPending && (
          (t.kind === 'agent' && t.receiver === 'enterprise') ||
          (['school', 'teacher', 'parent'].includes(t.kind) && t.mode === 'direct')
        );
        if (!isOpsTodo) continue;
        const snippet = String(last.body || t.content || '').replace(/\s+/g, ' ').trim();
        out.push({
          id: 'FB-TODO-' + t.id,
          category: '反馈回复',
          title: `${originMap[t.kind] || '用户'}待回复${t.type || '反馈'}`,
          body: `${t.owner?.name || '用户'}：${snippet.length > 36 ? snippet.slice(0, 36) + '…' : snippet}`,
          submitter: `${t.owner?.name || '用户'}（${originMap[t.kind] || ''}）`,
          createdAt: parseTimeMs(last.created || t.updated || t.created, Date.now() - 3600000),
          targetPage: 'feedback.replies'
        });
      }
    } catch {}
    return out;
  }

  function loadState() {
    let st = null;
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (raw && raw.v === 1 && Array.isArray(raw.notifications)) st = raw;
    } catch {}
    if (!st) {
      st = {
        v: 1,
        todos: buildSeedTodos(),
        handled: buildSeedHandled(),
        notifications: buildSeedNotifications()
      };
      saveState(st);
    }
    return st;
  }

  function saveState(st) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st)); } catch {}
  }

  function allPendingTodos(st) {
    const merged = [...liveFeedbackTodos(), ...(st.todos || [])];
    // 按等待时间排序：等待最久的在最前（createdAt 升序）
    return merged.sort((a, b) => a.createdAt - b.createdAt);
  }

  function recentHandledTodos(st) {
    const cutoff = Date.now() - 7 * DAY_MS;
    return (st.handled || [])
      .filter(x => typeof x.handledAt === 'number' && x.handledAt >= cutoff)
      .slice()
      .sort((a, b) => b.handledAt - a.handledAt);
  }

  function retainedNotifications(st) {
    const cutoff = Date.now() - RETENTION_DAYS * DAY_MS;
    return (st.notifications || [])
      .filter(n => typeof n.createdAt === 'number' && n.createdAt >= cutoff)
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  const ICONS = {
    todo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    emptyTodo: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="10" y="8" width="28" height="32" rx="4"/><path d="M17 18h14"/><path d="M17 25h14"/><path d="M17 32h8"/></svg>',
    emptyNotify: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M34 19a10 10 0 1 0-20 0c0 10-4 13-4 13h28s-4-3-4-13"/><path d="M26.5 37a3 3 0 0 1-5 0"/></svg>'
  };

  function mount(headerEl, endName = '运营管理后台') {
    if (!headerEl || headerEl.dataset.todoNotifyMounted === '1') return;
    headerEl.dataset.todoNotifyMounted = '1';

    let state = loadState();
    let activeDrawer = null; // null | 'todo' | 'notify'
    let todoTab = 'pending'; // 'pending' | 'handled'
    let notifyTab = 'unread'; // 'unread' | 'read' | 'all'
    let notifyCategory = '';
    let notifyDays = '180';
    let todoRefreshTimer = null;

    const oldRight = headerEl.querySelector('div:last-child');
    const rightWrap = document.createElement('div');
    rightWrap.className = 'unified-header-right';
    rightWrap.innerHTML =
      `<button type="button" class="zxh-top-icon-btn" id="zxh-btn-todo" title="待办" aria-label="待办" aria-expanded="false">${ICONS.todo}<span class="zxh-top-badge-num" id="zxh-todo-badge" hidden></span></button>` +
      `<button type="button" class="zxh-top-icon-btn" id="zxh-btn-notify" title="消息通知" aria-label="消息通知" aria-expanded="false">${ICONS.bell}<span class="zxh-top-badge-dot" id="zxh-notify-dot" hidden></span></button>` +
      `<span class="zxh-top-divider" aria-hidden="true"></span>` +
      `<span class="zxh-top-user"><span class="zxh-top-avatar" aria-hidden="true">刘</span><span>刘俊涛</span><span class="zxh-top-end-tag">${esc(endName)}</span></span>`;

    if (oldRight) oldRight.replaceWith(rightWrap);
    else headerEl.append(rightWrap);

    const btnTodo = rightWrap.querySelector('#zxh-btn-todo');
    const todoBadge = rightWrap.querySelector('#zxh-todo-badge');
    const btnNotify = rightWrap.querySelector('#zxh-btn-notify');
    const notifyDot = rightWrap.querySelector('#zxh-notify-dot');

    const mask = document.createElement('div');
    mask.className = 'zxh-drawer-mask';
    const drawer = document.createElement('aside');
    drawer.className = 'zxh-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-hidden', 'true');
    document.body.append(mask, drawer);

    function updateTopBadges() {
      const pendingCount = allPendingTodos(state).length;
      if (pendingCount > 0) {
        todoBadge.textContent = pendingCount > 99 ? '99+' : String(pendingCount);
        todoBadge.hidden = false;
      } else {
        todoBadge.hidden = true;
      }

      const unreadCount = retainedNotifications(state).filter(n => !n.read).length;
      notifyDot.hidden = unreadCount === 0;

      btnTodo.classList.toggle('active', activeDrawer === 'todo');
      btnTodo.setAttribute('aria-expanded', String(activeDrawer === 'todo'));
      btnNotify.classList.toggle('active', activeDrawer === 'notify');
      btnNotify.setAttribute('aria-expanded', String(activeDrawer === 'notify'));
    }

    function stopTodoTimer() {
      if (todoRefreshTimer) {
        clearInterval(todoRefreshTimer);
        todoRefreshTimer = null;
      }
    }

    function closeDrawer() {
      if (!activeDrawer) return;
      activeDrawer = null;
      stopTodoTimer();
      mask.classList.remove('open');
      drawer.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
      updateTopBadges();
    }

    function openDrawer(type) {
      if (activeDrawer === type) {
        closeDrawer();
        return;
      }
      state = loadState();
      stopTodoTimer();
      activeDrawer = type;

      if (type === 'todo') {
        todoTab = 'pending';
        todoRefreshTimer = setInterval(() => {
          state = loadState();
          updateTopBadges();
          if (activeDrawer === 'todo') renderDrawer();
        }, 30000);
      } else {
        notifyTab = 'unread';
        notifyCategory = '';
        notifyDays = '180';
      }

      renderDrawer();
      mask.classList.add('open');
      drawer.classList.add('open');
      drawer.setAttribute('aria-hidden', 'false');
      updateTopBadges();
    }

    function renderTodoDrawer() {
      const pendingList = allPendingTodos(state);
      const handledList = recentHandledTodos(state);
      const isPending = todoTab === 'pending';

      const bodyHtml = isPending
        ? (pendingList.length
            ? pendingList.map(item =>
                `<article class="zxh-todo-item" data-todo-go="${esc(item.targetPage)}" tabindex="0">` +
                  `<div class="zxh-todo-item-top"><span class="zxh-todo-cat">${esc(item.category)}</span><span class="zxh-todo-wait">${esc(formatWait(item.createdAt))}</span></div>` +
                  `<h3 class="zxh-notify-title">${esc(item.title)}</h3>` +
                  `<p class="zxh-notify-desc">${esc(item.body)}</p>` +
                  `<div class="zxh-todo-item-ft"><span class="zxh-notify-meta">${esc(formatDateTime(item.createdAt))} · ${esc(item.submitter)}</span><span class="zxh-todo-action">去处理 ›</span></div>` +
                `</article>`
              ).join('')
            : `<div class="zxh-drawer-empty">${ICONS.emptyTodo}<div>暂无待处理事项</div></div>`)
        : (handledList.length
            ? handledList.map(item =>
                `<article class="zxh-todo-item handled" data-todo-go="${esc(item.targetPage)}" tabindex="0">` +
                  `<div class="zxh-todo-item-top"><span class="zxh-todo-cat is-done">${esc(item.category)}</span><span class="zxh-todo-done-tag">已处理</span></div>` +
                  `<h3 class="zxh-notify-title">${esc(item.title)}</h3>` +
                  `<p class="zxh-notify-desc">${esc(item.body)}</p>` +
                  `<div class="zxh-todo-item-ft"><span class="zxh-notify-meta">处理时间 ${esc(formatDateTime(item.handledAt))}</span><span class="zxh-todo-action">查看 ›</span></div>` +
                `</article>`
              ).join('')
            : `<div class="zxh-drawer-empty">${ICONS.emptyTodo}<div>近 7 天没有处理过的事项</div></div>`);

      drawer.setAttribute('aria-label', '待办');
      drawer.innerHTML =
        `<div class="zxh-drawer-hd">` +
          `<h2 class="zxh-drawer-title">${ICONS.todo}<span>待办</span></h2>` +
          `<div class="zxh-drawer-hd-actions">` +
            `<button type="button" class="zxh-drawer-close" data-drawer-close aria-label="关闭待办抽屉">×</button>` +
          `</div>` +
        `</div>` +
        `<div class="zxh-drawer-tabs" role="tablist">` +
          `<button type="button" role="tab" aria-selected="${isPending}" class="zxh-drawer-tab ${isPending ? 'active' : ''}" data-todo-tab="pending">待处理<span class="zxh-drawer-tab-count">${pendingList.length}</span></button>` +
          `<button type="button" role="tab" aria-selected="${!isPending}" class="zxh-drawer-tab ${!isPending ? 'active' : ''}" data-todo-tab="handled">我已处理</button>` +
        `</div>` +
        `<div class="zxh-drawer-todo-hint">${isPending ? '按等待时间排序，等待最久的在最前' : '本人近 7 天处理过的事项'}</div>` +
        `<div class="zxh-drawer-body">${bodyHtml}</div>` +
        `<div class="zxh-drawer-ft"><span>${isPending ? `共 ${pendingList.length} 项待处理` : `近 7 天已处理 ${handledList.length} 项`}</span></div>`;
    }

    function renderNotifyDrawer() {
      const retained = retainedNotifications(state);
      const totalCount = retained.length;
      const unreadCount = retained.filter(n => !n.read).length;

      const daysNum = parseInt(notifyDays, 10) || RETENTION_DAYS;
      const timeCutoff = Date.now() - daysNum * DAY_MS;

      const filtered = retained.filter(n => {
        if (notifyTab === 'unread' && n.read) return false;
        if (notifyTab === 'read' && !n.read) return false;
        if (notifyCategory && n.category !== notifyCategory) return false;
        if (n.createdAt < timeCutoff) return false;
        return true;
      });

      const listHtml = filtered.length
        ? filtered.map(n =>
            `<article class="zxh-notify-item ${n.read ? '' : 'unread'}" data-notify-id="${esc(n.id)}" tabindex="0">` +
              (n.read ? '' : '<span class="zxh-notify-dot" aria-label="未读"></span>') +
              `<h3 class="zxh-notify-title">${esc(n.title)}</h3>` +
              `<p class="zxh-notify-desc">${esc(n.body)}</p>` +
              `<div class="zxh-notify-meta">${esc(formatDateTime(n.createdAt))} · 操作人 ${esc(n.operatorName)}（${esc(n.operatorAccount)}）</div>` +
            `</article>`
          ).join('')
        : `<div class="zxh-drawer-empty">${ICONS.emptyNotify}<div>暂无对应的消息</div></div>`;

      drawer.setAttribute('aria-label', '消息通知');
      drawer.innerHTML =
        `<div class="zxh-drawer-hd">` +
          `<h2 class="zxh-drawer-title">${ICONS.bell}<span>消息通知</span></h2>` +
          `<div class="zxh-drawer-hd-actions">` +
            `<button type="button" class="zxh-drawer-markall" data-notify-markall ${unreadCount === 0 ? 'disabled' : ''}>全部已读</button>` +
            `<button type="button" class="zxh-drawer-close" data-drawer-close aria-label="关闭消息通知抽屉">×</button>` +
          `</div>` +
        `</div>` +
        `<div class="zxh-drawer-tabs" role="tablist">` +
          `<button type="button" role="tab" aria-selected="${notifyTab === 'unread'}" class="zxh-drawer-tab ${notifyTab === 'unread' ? 'active' : ''}" data-notify-tab="unread">未读<span class="zxh-drawer-tab-count">${unreadCount}</span></button>` +
          `<button type="button" role="tab" aria-selected="${notifyTab === 'read'}" class="zxh-drawer-tab ${notifyTab === 'read' ? 'active' : ''}" data-notify-tab="read">已读</button>` +
          `<button type="button" role="tab" aria-selected="${notifyTab === 'all'}" class="zxh-drawer-tab ${notifyTab === 'all' ? 'active' : ''}" data-notify-tab="all">全部消息</button>` +
        `</div>` +
        `<div class="zxh-drawer-filters">` +
          `<select class="zxh-drawer-select" data-notify-category aria-label="消息类别">` +
            `<option value="" ${notifyCategory === '' ? 'selected' : ''}>全部类别</option>` +
            `<option value="反馈提醒" ${notifyCategory === '反馈提醒' ? 'selected' : ''}>反馈提醒</option>` +
            `<option value="渠道审核" ${notifyCategory === '渠道审核' ? 'selected' : ''}>渠道审核</option>` +
            `<option value="系统通知" ${notifyCategory === '系统通知' ? 'selected' : ''}>系统通知</option>` +
          `</select>` +
          `<select class="zxh-drawer-select" data-notify-days aria-label="时间范围">` +
            `<option value="7" ${notifyDays === '7' ? 'selected' : ''}>近 7 天</option>` +
            `<option value="30" ${notifyDays === '30' ? 'selected' : ''}>近 30 天</option>` +
            `<option value="180" ${notifyDays === '180' ? 'selected' : ''}>近 180 天</option>` +
          `</select>` +
        `</div>` +
        `<div class="zxh-drawer-hint">系统将保留过去 180 天的消息提示</div>` +
        `<div class="zxh-drawer-body">${listHtml}</div>` +
        `<div class="zxh-drawer-ft"><span>${totalCount} 条 · ${unreadCount} 未读</span></div>`;
    }

    function renderDrawer() {
      if (activeDrawer === 'todo') renderTodoDrawer();
      else if (activeDrawer === 'notify') renderNotifyDrawer();
    }

    function jumpToPage(pageId) {
      closeDrawer();
      if (pageId && window.UnifiedShell?.navigate) {
        window.UnifiedShell.navigate(pageId);
      }
    }

    function markReadAndOpen(id) {
      const target = (state.notifications || []).find(n => n.id === id);
      if (!target) return;
      if (!target.read) {
        target.read = true;
        saveState(state);
      }
      updateTopBadges();
      jumpToPage(target.targetPage || 'feedback.replies');
    }

    btnTodo.addEventListener('click', () => openDrawer('todo'));
    btnNotify.addEventListener('click', () => openDrawer('notify'));
    mask.addEventListener('click', closeDrawer);

    drawer.addEventListener('click', e => {
      if (e.target.closest('[data-drawer-close]')) {
        closeDrawer();
        return;
      }
      const tTab = e.target.closest('[data-todo-tab]');
      if (tTab) {
        todoTab = tTab.dataset.todoTab;
        renderDrawer();
        return;
      }
      const nTab = e.target.closest('[data-notify-tab]');
      if (nTab) {
        notifyTab = nTab.dataset.notifyTab;
        renderDrawer();
        return;
      }
      if (e.target.closest('[data-notify-markall]')) {
        const cutoff = Date.now() - RETENTION_DAYS * DAY_MS;
        let changed = false;
        for (const n of state.notifications || []) {
          if (n.createdAt >= cutoff && !n.read) {
            n.read = true;
            changed = true;
          }
        }
        if (changed) saveState(state);
        updateTopBadges();
        renderDrawer();
        return;
      }
      const todoItem = e.target.closest('[data-todo-go]');
      if (todoItem) {
        jumpToPage(todoItem.dataset.todoGo);
        return;
      }
      const notifyItem = e.target.closest('[data-notify-id]');
      if (notifyItem) {
        markReadAndOpen(notifyItem.dataset.notifyId);
      }
    });

    drawer.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        const todoItem = e.target.closest('[data-todo-go]');
        if (todoItem) {
          e.preventDefault();
          jumpToPage(todoItem.dataset.todoGo);
          return;
        }
        const notifyItem = e.target.closest('[data-notify-id]');
        if (notifyItem) {
          e.preventDefault();
          markReadAndOpen(notifyItem.dataset.notifyId);
        }
      }
    });

    drawer.addEventListener('change', e => {
      if (e.target.matches('[data-notify-category]')) {
        notifyCategory = e.target.value;
        renderDrawer();
      } else if (e.target.matches('[data-notify-days]')) {
        notifyDays = e.target.value;
        renderDrawer();
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && activeDrawer) {
        e.preventDefault();
        closeDrawer();
      }
    });

    function handleLiveSync() {
      state = loadState();
      updateTopBadges();
      if (activeDrawer) renderDrawer();
    }
    window.addEventListener('storage', e => {
      if (e.key === STORAGE_KEY || e.key === FB_STORAGE_KEY) handleLiveSync();
    });
    try {
      const fbChan = new BroadcastChannel(FB_STORAGE_KEY);
      fbChan.onmessage = () => handleLiveSync();
    } catch {}

    updateTopBadges();
  }

  window.OpsTodoNotify = { mount };
})();

/* 2.8 待办与消息通知（学校端）：顶栏入口、右侧抽屉、180天保留期过滤、全部已读与就地反馈详情右侧抽屉 */
(() => {
  'use strict';

  const STORAGE_KEY = 'zxh-school-todo-notify-v1';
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

  function hoursAgo(h) { return Date.now() - Math.round(h * 3600 * 1000); }
  function daysAgo(days, hour = 14, minute = 2) {
    const d = new Date(Date.now() - days * DAY_MS);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  }

  // 生成相对当前时间的演示通知（覆盖近7天 / 近30天 / 近180天，并内置1条超过180天自动过滤的样本）
  function buildSeedNotifications() {
    const t1 = hoursAgo(2);
    const t2 = daysAgo(2, 14, 2);
    const t3 = daysAgo(5, 16, 18);
    const t4 = daysAgo(14, 10, 35);
    const t5 = daysAgo(26, 15, 42);
    const t6 = daysAgo(62, 11, 20);
    const t7 = daysAgo(135, 9, 15);
    const tExpired = daysAgo(195, 10, 0); // 超出180天保留期，不展示、不计未读

    return [
      {
        id: 'N-SCH-001',
        category: '反馈回复',
        feedbackType: '功能建议',
        title: '反馈建议已回复',
        body: '客服回复了您的功能建议',
        operatorName: '周启航',
        operatorAccount: 'ag_zhou',
        createdAt: t1,
        read: false,
        ticketId: 'SJ26000001',
        ticketSnapshot: {
          id: 'SJ26000001',
          code: 'SJ26000001',
          kind: 'school',
          type: '功能建议',
          status: '已回复',
          owner: { name: '刘婧老师', phone: '13800138211', school: '阳光实验学校' },
          messages: [
            {
              kind: 'submit',
              actorName: '刘婧老师',
              created: formatDateTime(t1 - 5 * 3600 * 1000, true),
              body: '建议家校通知列表增加按“查收方式”筛选，方便教务老师快速区分需要签字的通知。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t1, true),
              body: '您好，您的功能建议已收到并同步产品团队评估，后续版本将支持在通知列表按查收方式快速筛选。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-SCH-002',
        category: '反馈回复',
        feedbackType: '问题反馈',
        title: '反馈已回复',
        body: '客服回复了您的问题反馈',
        operatorName: '林晓雨',
        operatorAccount: 'ag_lin',
        createdAt: t2,
        read: false,
        ticketId: 'SK202610300002',
        ticketSnapshot: {
          id: 'SK202610300002',
          code: 'SW26000002',
          kind: 'school',
          type: '问题反馈',
          status: '已回复',
          owner: { name: '刘婧老师', phone: '13800138211', school: '阳光实验学校' },
          messages: [
            {
              kind: 'submit',
              actorName: '刘婧老师',
              created: formatDateTime(t2 - 26 * 3600 * 1000, true),
              body: '学生名单导入后生僻字显示异常。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t2, true),
              body: '已确认是名单字体兼容问题，代理商已完成调整，请重新导入验证。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-SCH-003',
        category: '反馈回复',
        feedbackType: '问题反馈',
        title: '反馈已回复',
        body: '客服回复了您的问题反馈',
        operatorName: '陈思远',
        operatorAccount: 'ops_chen',
        createdAt: t3,
        read: false,
        ticketId: 'SK202611230002',
        ticketSnapshot: {
          id: 'SK202611230002',
          code: 'SW26000004',
          kind: 'school',
          type: '问题反馈',
          status: '已回复',
          owner: { name: '刘婧老师', phone: '13800138211', school: '阳光实验学校' },
          messages: [
            {
              kind: 'submit',
              actorName: '刘婧老师',
              created: formatDateTime(t3 - 18 * 3600 * 1000, true),
              body: '教师账号批量导入后提示格式错误。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t3, true),
              body: '已核实导入模板字段要求并修正，请重新下载模板后导入。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-SCH-004',
        category: '反馈回复',
        feedbackType: '功能建议',
        title: '反馈建议已回复',
        body: '客服回复了您的功能建议',
        operatorName: '周启航',
        operatorAccount: 'ag_zhou',
        createdAt: t4,
        read: false,
        ticketId: 'SJ26000002',
        ticketSnapshot: {
          id: 'SJ26000002',
          code: 'SJ26000002',
          kind: 'school',
          type: '功能建议',
          status: '已回复',
          owner: { name: '刘婧老师', phone: '13800138211', school: '阳光实验学校' },
          messages: [
            {
              kind: 'submit',
              actorName: '刘婧老师',
              created: formatDateTime(t4 - 30 * 3600 * 1000, true),
              body: '希望操作日志导出 Excel 时可以直接按当前筛选条件导出全部页记录，方便月度审计归档。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t4, true),
              body: '您好，该建议已纳入近期优化计划，上线后将支持按当前筛选条件一次性导出全部页日志。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-SCH-005',
        category: '反馈回复',
        feedbackType: '问题反馈',
        title: '反馈已回复',
        body: '客服回复了您的问题反馈',
        operatorName: '林晓雨',
        operatorAccount: 'ag_lin',
        createdAt: t5,
        read: true,
        ticketId: 'SW26000005',
        ticketSnapshot: {
          id: 'SW26000005',
          code: 'SW26000005',
          kind: 'school',
          type: '问题反馈',
          status: '已回复',
          owner: { name: '刘婧老师', phone: '13800138211', school: '阳光实验学校' },
          messages: [
            {
              kind: 'submit',
              actorName: '刘婧老师',
              created: formatDateTime(t5 - 22 * 3600 * 1000, true),
              body: '初一年级（3）班班主任切换后，考勤看板仍显示原班主任姓名。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t5, true),
              body: '已刷新该班级教师关联缓存，当前考勤看板已同步展示新任班主任信息，请重新查看。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-SCH-006',
        category: '反馈回复',
        feedbackType: '功能建议',
        title: '反馈建议已回复',
        body: '客服回复了您的功能建议',
        operatorName: '陈思远',
        operatorAccount: 'ops_chen',
        createdAt: t6,
        read: true,
        ticketId: 'SJ26000003',
        ticketSnapshot: {
          id: 'SJ26000003',
          code: 'SJ26000003',
          kind: 'school',
          type: '功能建议',
          status: '已回复',
          owner: { name: '刘婧老师', phone: '13800138211', school: '阳光实验学校' },
          messages: [
            {
              kind: 'submit',
              actorName: '刘婧老师',
              created: formatDateTime(t6 - 48 * 3600 * 1000, true),
              body: '希望家长手写签字明细支持查看家长与学生的亲友关系，方便班主任核对签字人身份。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t6, true),
              body: '感谢建议，回执明细弹窗的家长姓名已统一按「姓名（关系）」格式展示（如：周贺（爸爸））。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-SCH-007',
        category: '反馈回复',
        feedbackType: '问题反馈',
        title: '反馈已回复',
        body: '客服回复了您的问题反馈',
        operatorName: '周启航',
        operatorAccount: 'ag_zhou',
        createdAt: t7,
        read: true,
        ticketId: 'SW26000006',
        ticketSnapshot: {
          id: 'SW26000006',
          code: 'SW26000006',
          kind: 'school',
          type: '问题反馈',
          status: '已回复',
          owner: { name: '刘婧老师', phone: '13800138211', school: '阳光实验学校' },
          messages: [
            {
              kind: 'submit',
              actorName: '刘婧老师',
              created: formatDateTime(t7 - 12 * 3600 * 1000, true),
              body: '南门 2 号闸机上午 7:40 左右进校打卡记录延迟上传，请协助排查网络状态。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t7, true),
              body: '已远程检测南门 2 号闸机并补传离线记录，设备目前已恢复实时同步。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-SCH-EXPIRED',
        category: '反馈回复',
        feedbackType: '问题反馈',
        title: '反馈已回复',
        body: '客服回复了您的问题反馈',
        operatorName: '周启航',
        operatorAccount: 'ag_zhou',
        createdAt: tExpired,
        read: false,
        ticketId: 'SW25000099',
        ticketSnapshot: {
          id: 'SW25000099',
          code: 'SW25000099',
          kind: 'school',
          type: '问题反馈',
          status: '已回复',
          owner: { name: '刘婧老师', phone: '13800138211', school: '阳光实验学校' },
          messages: [
            {
              kind: 'submit',
              actorName: '刘婧老师',
              created: formatDateTime(tExpired - 8 * 3600 * 1000, true),
              body: '超过180天保留期的历史测试反馈。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(tExpired, true),
              body: '已处理。',
              attachments: []
            }
          ]
        }
      }
    ];
  }

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (raw && raw.v === 1 && Array.isArray(raw.notifications)) {
        return raw;
      }
    } catch {}
    const fresh = {
      v: 1,
      todos: [],      // 2.8: 学校端本期暂无待办
      handled: [],    // 2.8: 本人近7天处理过的事项，本期暂无
      notifications: buildSeedNotifications()
    };
    saveState(fresh);
    return fresh;
  }

  function saveState(st) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st)); } catch {}
  }

  // 仅保留过去180天内的通知，按时间从新到旧排序
  function retainedNotifications(st) {
    const cutoff = Date.now() - RETENTION_DAYS * DAY_MS;
    return (st.notifications || [])
      .filter(n => typeof n.createdAt === 'number' && n.createdAt >= cutoff)
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  // 优先从学校反馈实时存储读取对应反馈，若无则回退至通知内建快照
  function resolveFeedbackTicket(notifyItem) {
    try {
      const fb = JSON.parse(localStorage.getItem('zxh-feedback-v8') || 'null');
      if (fb && Array.isArray(fb.tickets)) {
        const hit = fb.tickets.find(t => t.id === notifyItem.ticketId || t.displayId === notifyItem.ticketId);
        if (hit) {
          return {
            id: hit.id,
            code: hit.displayId || notifyItem.ticketSnapshot?.code || hit.id,
            kind: hit.kind || 'school',
            type: hit.type || notifyItem.feedbackType || '问题反馈',
            status: '已回复',
            owner: hit.owner || notifyItem.ticketSnapshot?.owner || { name: '刘婧老师', phone: '13800138211' },
            attachments: hit.attachments || [],
            messages: (hit.messages || []).filter(m => m.kind !== 'internal')
          };
        }
      }
    } catch {}
    return notifyItem.ticketSnapshot;
  }

  const ICONS = {
    todo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    emptyTodo: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="10" y="8" width="28" height="32" rx="4"/><path d="M17 18h14"/><path d="M17 25h14"/><path d="M17 32h8"/></svg>',
    emptyNotify: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M34 19a10 10 0 1 0-20 0c0 10-4 13-4 13h28s-4-3-4-13"/><path d="M26.5 37a3 3 0 0 1-5 0"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15h-.5A1.5 1.5 0 013 13.5v-9A1.5 1.5 0 014.5 3h9A1.5 1.5 0 0115 4.5V5"/></svg>',
    copyOk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };

  function mount(headerEl, endName = '学校后台') {
    if (!headerEl || headerEl.dataset.todoNotifyMounted === '1') return;
    headerEl.dataset.todoNotifyMounted = '1';

    let state = loadState();
    let activeDrawer = null; // null | 'todo' | 'notify'
    let todoTab = 'pending'; // 'pending' | 'handled'
    let notifyTab = 'unread'; // 'unread' | 'read' | 'all'
    let notifyCategory = '';  // '' (全部类别) | '反馈回复'
    let notifyDays = '180';   // '7' | '30' | '180'
    let todoRefreshTimer = null;
    let detailModalEl = null;

    // 替换顶栏右侧：待办图标 + 消息通知铃铛 + 分隔线 + 用户头像姓名 + 端名称
    const oldRight = headerEl.querySelector('div:last-child');
    const rightWrap = document.createElement('div');
    rightWrap.className = 'unified-header-right';
    rightWrap.innerHTML =
      `<button type="button" class="zxh-top-icon-btn" id="zxh-btn-todo" title="待办" aria-label="待办" aria-expanded="false">${ICONS.todo}<span class="zxh-top-badge-num" id="zxh-todo-badge" hidden></span></button>` +
      `<button type="button" class="zxh-top-icon-btn" id="zxh-btn-notify" title="消息通知" aria-label="消息通知" aria-expanded="false">${ICONS.bell}<span class="zxh-top-badge-dot" id="zxh-notify-dot" hidden></span></button>` +
      `<span class="zxh-top-divider" aria-hidden="true"></span>` +
      `<span class="zxh-top-user"><span class="zxh-top-avatar" aria-hidden="true">刘</span><span>刘婧老师</span><span class="zxh-top-end-tag">${esc(endName)}</span></span>`;

    if (oldRight) oldRight.replaceWith(rightWrap);
    else headerEl.append(rightWrap);

    const btnTodo = rightWrap.querySelector('#zxh-btn-todo');
    const todoBadge = rightWrap.querySelector('#zxh-todo-badge');
    const btnNotify = rightWrap.querySelector('#zxh-btn-notify');
    const notifyDot = rightWrap.querySelector('#zxh-notify-dot');

    // 创建抽屉遮罩与右侧面板
    const mask = document.createElement('div');
    mask.className = 'zxh-drawer-mask';
    const drawer = document.createElement('aside');
    drawer.className = 'zxh-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-hidden', 'true');
    document.body.append(mask, drawer);

    function updateTopBadges() {
      const pendingCount = (state.todos || []).length;
      if (pendingCount > 0) {
        todoBadge.textContent = pendingCount > 99 ? '99+' : String(pendingCount);
        todoBadge.hidden = false;
      } else {
        todoBadge.hidden = true;
      }

      const retained = retainedNotifications(state);
      const unreadCount = retained.filter(n => !n.read).length;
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

      // 每次打开恢复默认页签与筛选（关闭抽屉后不记忆）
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
      const pendingList = state.todos || [];
      const handledList = state.handled || [];
      const isPending = todoTab === 'pending';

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
        `<div class="zxh-drawer-body">` +
          `<div class="zxh-drawer-empty">${ICONS.emptyTodo}<div>${isPending ? '暂无待处理事项' : '近 7 天没有处理过的事项'}</div></div>` +
        `</div>` +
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
            `<option value="反馈回复" ${notifyCategory === '反馈回复' ? 'selected' : ''}>反馈回复</option>` +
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

    function closeFeedbackDetailModal() {
      if (detailModalEl) {
        const ref = detailModalEl;
        detailModalEl = null;
        if (ref.mask) ref.mask.classList.remove('open');
        if (ref.drawer) ref.drawer.classList.remove('open');
        setTimeout(() => {
          ref.lightbox?.remove();
          ref.mask?.remove();
          ref.drawer?.remove();
        }, 220);
      }
    }

    function fdKv(label, valHtml) {
      return `<div class="zxh-fd-kv"><span class="k">${esc(label)}</span><span class="v">${valHtml || '—'}</span></div>`;
    }

    function openFeedbackDetailInPlace(notifyItem) {
      if (detailModalEl) {
        detailModalEl.lightbox?.remove();
        detailModalEl.mask?.remove();
        detailModalEl.drawer?.remove();
        detailModalEl = null;
      }
      const ticket = resolveFeedbackTicket(notifyItem);
      if (!ticket) return;

      const originLabel = ({ school: '学校端', teacher: '教师端', parent: '家长端' }[ticket.kind]) || '学校端';
      const studentVal = ticket.kind === 'parent' ? (ticket.baseline?.child || ticket.identity?.name || '—') : '—';
      const statusText = ticket.status || '已回复';
      const isPendingStatus = /待回复|处理中/.test(statusText);
      const statusTagHtml = `<span class="zxh-fd-tag ${isPendingStatus ? 'warn' : ''}">${esc(statusText)}</span>`;
      const codeText = String(ticket.code || ticket.id || '');
      const typeText = ticket.type || notifyItem.feedbackType || '问题反馈';

      const messages = (ticket.messages || [])
        .filter(m => m.kind !== 'internal' && m.kind !== 'followup')
        .slice()
        .sort((a, b) => String(b.created || '').localeCompare(String(a.created || '')));
      const threadHtml = messages.map(m => {
        const isReply = m.kind === 'reply';
        const author = isReply ? '平台客服' : (m.actorName || ticket.owner?.name || '刘婧老师');
        const label = m.kind === 'submit' ? '首次反馈' : '回复';
        const files = (m.attachments && m.attachments.length) ? m.attachments : (m.kind === 'submit' ? (ticket.attachments || []) : []);
        const attHtml = files.length
          ? `<div class="zxh-fb-att"><span>附件</span><div class="zxh-fb-pics">${files.map(x => `<button type="button" class="zxh-fb-pic-btn" data-fb-img="${esc(x.data || '')}"><img src="${esc(x.data || '')}" alt="${esc(x.name || '反馈附件')}"></button>`).join('')}</div></div>`
          : `<div class="zxh-fb-att"><span>附件</span><span>--</span></div>`;
        return (
          `<article class="zxh-fb-entry ${isReply ? 'answer' : ''}">` +
            `<header><b>${esc(author)}</b><span>${label}</span><time>${esc(m.created || '')}</time></header>` +
            `<div class="zxh-fb-bubble">${esc(m.body || '')}</div>` +
            attHtml +
          `</article>`
        );
      }).join('');

      const detailMask = document.createElement('div');
      detailMask.className = 'zxh-fb-drawer-mask';

      const detailDrawer = document.createElement('aside');
      detailDrawer.className = 'zxh-fb-drawer';
      detailDrawer.setAttribute('role', 'dialog');
      detailDrawer.setAttribute('aria-modal', 'true');
      detailDrawer.setAttribute('aria-label', '反馈详情');
      detailDrawer.innerHTML =
        `<div class="zxh-fb-drawer-hd">` +
          `<h3>反馈详情</h3>` +
          statusTagHtml +
          `<button type="button" class="zxh-fb-drawer-x" data-fb-close aria-label="关闭">×</button>` +
        `</div>` +
        `<div class="zxh-fb-drawer-bd">` +
          `<div class="zxh-fd-sec-t first">反馈人信息</div>` +
          fdKv('反馈来源', esc(originLabel)) +
          fdKv('反馈人', esc(ticket.owner?.name || '刘婧老师')) +
          fdKv('联系电话', esc(ticket.owner?.phone || '13800138211')) +
          fdKv('关联学生', esc(studentVal)) +
          `<div class="zxh-fd-sec-t">反馈内容</div>` +
          fdKv('反馈编号', `<span class="zxh-fd-mono">${esc(codeText)}</span>` + (codeText ? `<button type="button" class="zxh-fd-copy" data-fb-copy="${esc(codeText)}" title="复制" aria-label="复制">${ICONS.copy}</button>` : '')) +
          fdKv('反馈类型', esc(typeText)) +
          fdKv('状态', statusTagHtml) +
          `<div class="zxh-fb-thread">${threadHtml}</div>` +
        `</div>`;

      const stateRef = { mask: detailMask, drawer: detailDrawer, lightbox: null };

      detailMask.addEventListener('click', () => closeFeedbackDetailModal());

      detailDrawer.addEventListener('click', e => {
        if (e.target.closest('[data-fb-close]')) {
          closeFeedbackDetailModal();
          return;
        }
        const copyBtn = e.target.closest('[data-fb-copy]');
        if (copyBtn) {
          const txt = copyBtn.dataset.fbCopy || '';
          try { navigator.clipboard?.writeText(txt); } catch {}
          copyBtn.classList.add('ok');
          copyBtn.innerHTML = ICONS.copyOk;
          setTimeout(() => {
            if (copyBtn.isConnected) {
              copyBtn.classList.remove('ok');
              copyBtn.innerHTML = ICONS.copy;
            }
          }, 1500);
          return;
        }
        const imgBtn = e.target.closest('[data-fb-img]');
        if (imgBtn && imgBtn.dataset.fbImg) {
          stateRef.lightbox?.remove();
          const box = document.createElement('div');
          box.className = 'zxh-fb-lightbox';
          box.innerHTML = `<button type="button" data-fb-lb-close aria-label="关闭">×</button><img src="${esc(imgBtn.dataset.fbImg)}" alt="附件原图">`;
          box.addEventListener('click', ev => {
            if (ev.target === box || ev.target.closest('[data-fb-lb-close]')) {
              box.remove();
              stateRef.lightbox = null;
            }
          });
          document.body.append(box);
          stateRef.lightbox = box;
        }
      });

      document.body.append(detailMask, detailDrawer);
      detailModalEl = stateRef;
      requestAnimationFrame(() => {
        detailMask.classList.add('open');
        detailDrawer.classList.add('open');
      });
    }

    function markItemReadAndOpen(id) {
      const target = (state.notifications || []).find(n => n.id === id);
      if (!target) return;
      if (!target.read) {
        target.read = true;
        saveState(state);
      }
      closeDrawer();
      updateTopBadges();
      openFeedbackDetailInPlace(target);
    }

    // 顶栏按钮事件
    btnTodo.addEventListener('click', () => openDrawer('todo'));
    btnNotify.addEventListener('click', () => openDrawer('notify'));
    mask.addEventListener('click', closeDrawer);

    // 抽屉内点击与筛选事件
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
      const item = e.target.closest('[data-notify-id]');
      if (item) {
        markItemReadAndOpen(item.dataset.notifyId);
      }
    });

    drawer.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        const item = e.target.closest('[data-notify-id]');
        if (item) {
          e.preventDefault();
          markItemReadAndOpen(item.dataset.notifyId);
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

    // Esc 键关闭灯箱 / 详情抽屉 / 通知抽屉
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (detailModalEl) {
        e.preventDefault();
        if (detailModalEl.lightbox) {
          detailModalEl.lightbox.remove();
          detailModalEl.lightbox = null;
        } else {
          closeFeedbackDetailModal();
        }
      } else if (activeDrawer) {
        e.preventDefault();
        closeDrawer();
      }
    });

    // 跨页签 storage 同步
    window.addEventListener('storage', e => {
      if (e.key === STORAGE_KEY) {
        state = loadState();
        updateTopBadges();
        if (activeDrawer) renderDrawer();
      }
    });

    updateTopBadges();
  }

  window.SchoolTodoNotify = { mount };
})();

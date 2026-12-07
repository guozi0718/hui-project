/* 2.8 待办与消息通知（代理商端）：顶栏入口、右侧抽屉、180天保留期过滤、全部已读、代理商反馈收到回复同步推送与就地反馈详情弹窗 */
(() => {
  'use strict';

  const STORAGE_KEY = 'zxh-agent-todo-notify-v1';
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

  function hoursAgo(h) { return Date.now() - Math.round(h * 3600 * 1000); }
  function daysAgo(days, hour = 14, minute = 2) {
    const d = new Date(Date.now() - days * DAY_MS);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  }

  function parseTimeMs(str, fallback = Date.now()) {
    if (!str) return fallback;
    const ms = Date.parse(String(str).replace(' ', 'T'));
    return Number.isFinite(ms) ? ms : fallback;
  }

  // 生成相对当前时间的演示通知（与「代理商反馈」记录 1:1 联动，覆盖近7天 / 近30天 / 近180天，并内置1条超180天自动过滤样本）
  function buildSeedNotifications() {
    const t1 = hoursAgo(2);
    const t2 = daysAgo(2, 14, 15);
    const t3 = daysAgo(5, 16, 20);
    const t4 = daysAgo(14, 10, 35);
    const t5 = daysAgo(26, 15, 42);
    const t6 = daysAgo(68, 11, 20);
    const tExpired = daysAgo(195, 10, 0); // 超出180天保留期，不展示、不计未读

    return [
      {
        id: 'N-AGT-001',
        category: '反馈回复',
        feedbackType: '功能建议',
        title: '反馈建议已回复',
        body: '客服回复了您的功能建议',
        operatorName: '陈思远',
        operatorAccount: 'ops_chen',
        createdAt: t1,
        read: false,
        ticketId: 'AF202610310002',
        ticketSnapshot: {
          id: 'AF202610310002',
          code: 'AJ26000002',
          kind: 'agent',
          type: '功能建议',
          status: '已回复',
          owner: { name: '林晓雨', phone: '13800138222' },
          messages: [
            {
              kind: 'submit',
              actorName: '林晓雨',
              created: formatDateTime(t1 - 24 * 3600 * 1000, true),
              body: '建议增加批量导出学校设备状态的功能。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t1, true),
              body: '已收到建议，运营正在评估批量导出方案。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-AGT-002',
        category: '反馈回复',
        feedbackType: '功能建议',
        title: '反馈建议已回复',
        body: '客服回复了您的功能建议',
        operatorName: '陈思远',
        operatorAccount: 'ops_chen',
        createdAt: t2,
        read: false,
        ticketId: 'AF202610310004',
        ticketSnapshot: {
          id: 'AF202610310004',
          code: 'AJ26000004',
          kind: 'agent',
          type: '功能建议',
          status: '已回复',
          owner: { name: '林晓雨', phone: '13800138222' },
          messages: [
            {
              kind: 'submit',
              actorName: '林晓雨',
              created: formatDateTime(t2 - 96 * 3600 * 1000, true),
              body: '后台希望增加学校账号批量导入。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t2 - 72 * 3600 * 1000, true),
              body: '可以，请补充预计导入人数。',
              attachments: []
            },
            {
              kind: 'followup',
              actorName: '林晓雨',
              created: formatDateTime(t2 - 48 * 3600 * 1000, true),
              body: '预计首批导入约300所学校。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t2, true),
              body: '已记录300所学校的规模，后续会按该数量评估。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-AGT-003',
        category: '反馈回复',
        feedbackType: '问题反馈',
        title: '反馈已回复',
        body: '客服回复了您的问题反馈',
        operatorName: '周启航',
        operatorAccount: 'ops_zhou',
        createdAt: t3,
        read: false,
        ticketId: 'AW26000005',
        ticketSnapshot: {
          id: 'AW26000005',
          code: 'AW26000005',
          kind: 'agent',
          type: '问题反馈',
          status: '已回复',
          owner: { name: '林晓雨', phone: '13800138222' },
          messages: [
            {
              kind: 'submit',
              actorName: '林晓雨',
              created: formatDateTime(t3 - 18 * 3600 * 1000, true),
              body: '所辖学校列表切换市级筛选时，部分已授权学校未及时刷新显示。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t3, true),
              body: '已排查并修复地区级联筛选缓存问题，当前切换省市区可实时刷新全部授权学校，请重新核对。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-AGT-004',
        category: '反馈回复',
        feedbackType: '功能建议',
        title: '反馈建议已回复',
        body: '客服回复了您的功能建议',
        operatorName: '陈思远',
        operatorAccount: 'ops_chen',
        createdAt: t4,
        read: false,
        ticketId: 'AF202610310003',
        ticketSnapshot: {
          id: 'AF202610310003',
          code: 'AJ26000003',
          kind: 'agent',
          type: '功能建议',
          status: '待回复',
          owner: { name: '林晓雨', phone: '13800138222' },
          messages: [
            {
              kind: 'submit',
              actorName: '林晓雨',
              created: formatDateTime(t4 - 36 * 3600 * 1000, true),
              body: '希望增加跨校设备故障汇总查看能力。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t4 - 12 * 3600 * 1000, true),
              body: '已确认纳入需求评估。',
              attachments: []
            },
            {
              kind: 'followup',
              actorName: '林晓雨',
              created: formatDateTime(t4, true),
              body: '请一并支持按设备类型筛选。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-AGT-005',
        category: '反馈回复',
        feedbackType: '功能建议',
        title: '反馈建议已回复',
        body: '客服回复了您的功能建议',
        operatorName: '周启航',
        operatorAccount: 'ops_zhou',
        createdAt: t5,
        read: true,
        ticketId: 'AJ26000006',
        ticketSnapshot: {
          id: 'AJ26000006',
          code: 'AJ26000006',
          kind: 'agent',
          type: '功能建议',
          status: '已回复',
          owner: { name: '林晓雨', phone: '13800138222' },
          messages: [
            {
              kind: 'submit',
              actorName: '林晓雨',
              created: formatDateTime(t5 - 24 * 3600 * 1000, true),
              body: '建议操作日志支持按当前筛选条件一键导出全部页记录，方便月度核对。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t5, true),
              body: '您好，该建议已上线支持，当前可在操作日志页按筛选条件导出全部记录。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-AGT-006',
        category: '反馈回复',
        feedbackType: '问题反馈',
        title: '反馈已回复',
        body: '客服回复了您的问题反馈',
        operatorName: '陈思远',
        operatorAccount: 'ops_chen',
        createdAt: t6,
        read: true,
        ticketId: 'AW26000007',
        ticketSnapshot: {
          id: 'AW26000007',
          code: 'AW26000007',
          kind: 'agent',
          type: '问题反馈',
          status: '已回复',
          owner: { name: '林晓雨', phone: '13800138222' },
          messages: [
            {
              kind: 'submit',
              actorName: '林晓雨',
              created: formatDateTime(t6 - 16 * 3600 * 1000, true),
              body: '客服管理设置工作时间时，选择不连续工作日后列表显示格式不够清晰。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(t6, true),
              body: '已优化工作时间列表展示：连续工作日显示为「每周一至周六」，断号时逐项显示为「每周一、周二、周三、周四、周六」。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-AGT-EXPIRED',
        category: '反馈回复',
        feedbackType: '问题反馈',
        title: '反馈已回复',
        body: '客服回复了您的问题反馈',
        operatorName: '周启航',
        operatorAccount: 'ops_zhou',
        createdAt: tExpired,
        read: false,
        ticketId: 'AW25000099',
        ticketSnapshot: {
          id: 'AW25000099',
          code: 'AW25000099',
          kind: 'agent',
          type: '问题反馈',
          status: '已回复',
          owner: { name: '林晓雨', phone: '13800138222' },
          messages: [
            {
              kind: 'submit',
              actorName: '林晓雨',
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

  function displayCodeForTicket(t, tickets) {
    if (!t) return '';
    if (t.displayId) return t.displayId;
    if (/^[STPA][WJ]\d{8}$/.test(String(t.id || ''))) return t.id;
    const p = t.type === '功能建议' ? 'AJ' : 'AW';
    const year = String(t.created || '2026').slice(2, 4) || '26';
    const same = (tickets || []).filter(x => x.kind === 'agent' && (x.type === '功能建议' ? 'AJ' : 'AW') === p);
    const idx = Math.max(1, same.findIndex(x => x.id === t.id) + 1);
    return p + year + String(idx).padStart(6, '0');
  }

  // 当「代理商反馈」记录收到运营/平台客服新回复时，自动同步生成未读消息通知
  function syncFromLiveAgentFeedback(st) {
    let changed = false;
    try {
      const fb = JSON.parse(localStorage.getItem(FB_STORAGE_KEY) || 'null');
      if (!fb || !Array.isArray(fb.tickets)) return false;
      const agentTickets = fb.tickets.filter(t => t.kind === 'agent');
      const existingByReply = new Set(
        (st.notifications || []).map(n => n.replyMessageId || n.ticketId)
      );
      for (const t of agentTickets) {
        const replies = (t.messages || []).filter(m => m.kind === 'reply');
        if (!replies.length) continue;
        const latestReply = replies[replies.length - 1];
        const replyKey = latestReply.id || '';
        const hasTicketNotice = (st.notifications || []).some(
          n => n.ticketId === t.id && (!n.replyMessageId || !replyKey || n.replyMessageId === replyKey)
        );
        if (hasTicketNotice || (replyKey && existingByReply.has(replyKey))) continue;

        const isSuggestion = t.type === '功能建议';
        const code = displayCodeForTicket(t, fb.tickets);
        const createdAt = parseTimeMs(latestReply.created, Date.now());
        st.notifications.unshift({
          id: 'N-AGT-LIVE-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          replyMessageId: replyKey,
          category: '反馈回复',
          feedbackType: t.type || '问题反馈',
          title: isSuggestion ? '反馈建议已回复' : '反馈已回复',
          body: isSuggestion ? '客服回复了您的功能建议' : '客服回复了您的问题反馈',
          operatorName: latestReply.actorName || '运营客服',
          operatorAccount: latestReply.actorId || 'ops_service',
          createdAt,
          read: false,
          ticketId: t.id,
          ticketSnapshot: {
            id: t.id,
            code,
            kind: 'agent',
            type: t.type || '问题反馈',
            status: t.status || '已回复',
            owner: t.owner || { name: '林晓雨', phone: '13800138222' },
            attachments: t.attachments || [],
            messages: (t.messages || []).filter(m => m.kind !== 'internal')
          }
        });
        changed = true;
      }
    } catch {}
    return changed;
  }

  function loadState() {
    let st = null;
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (raw && raw.v === 1 && Array.isArray(raw.notifications)) {
        st = raw;
      }
    } catch {}
    if (!st) {
      st = {
        v: 1,
        todos: [],      // 2.8: 代理商端本期暂无待办
        handled: [],    // 2.8: 本人近7天处理过的事项，本期暂无
        notifications: buildSeedNotifications()
      };
      syncFromLiveAgentFeedback(st);
      saveState(st);
      return st;
    }
    if (syncFromLiveAgentFeedback(st)) saveState(st);
    return st;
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

  // 优先从代理商反馈实时存储读取对应反馈记录，若无则回退至通知内建快照
  function resolveFeedbackTicket(notifyItem) {
    try {
      const fb = JSON.parse(localStorage.getItem(FB_STORAGE_KEY) || 'null');
      if (fb && Array.isArray(fb.tickets)) {
        const hit = fb.tickets.find(
          t => t.kind === 'agent' && (t.id === notifyItem.ticketId || t.displayId === notifyItem.ticketId)
        );
        if (hit) {
          const msgs = (hit.messages || []).filter(m => m.kind !== 'internal');
          const last = msgs[msgs.length - 1];
          const computedStatus = last && ['submit', 'followup'].includes(last.kind) ? '待回复' : '已回复';
          return {
            id: hit.id,
            code: displayCodeForTicket(hit, fb.tickets) || notifyItem.ticketSnapshot?.code || hit.id,
            kind: 'agent',
            type: hit.type || notifyItem.feedbackType || '功能建议',
            status: computedStatus,
            owner: hit.owner || notifyItem.ticketSnapshot?.owner || { name: '林晓雨', phone: '13800138222' },
            attachments: hit.attachments || [],
            messages: msgs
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
    emptyNotify: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M34 19a10 10 0 1 0-20 0c0 10-4 13-4 13h28s-4-3-4-13"/><path d="M26.5 37a3 3 0 0 1-5 0"/></svg>'
  };

  function mount(headerEl, endName = '代理商后台') {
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

    // 替换顶栏右侧：演示代理商 + 使用人 + 清除测试数据 + 待办图标 + 消息通知铃铛 + 分隔线 + 用户头像姓名 + 端名称
    const oldRight = headerEl.querySelector('div:last-child');
    const rightWrap = document.createElement('div');
    rightWrap.className = 'unified-header-right';
    rightWrap.innerHTML =
      `<div class="zxh-top-demo-controls" id="zxh-top-demo-controls">` +
        `<label class="zxh-top-demo-field"><span>演示代理商</span><select id="zxh-top-agent-select" aria-label="演示代理商"></select></label>` +
        `<label class="zxh-top-demo-field"><span>使用人</span><select id="zxh-top-member-select" aria-label="演示使用人"></select></label>` +
        `<button type="button" class="zxh-top-demo-reset" id="zxh-top-demo-reset">清除测试数据</button>` +
      `</div>` +
      `<span class="zxh-top-divider" aria-hidden="true"></span>` +
      `<button type="button" class="zxh-top-icon-btn" id="zxh-btn-todo" title="待办" aria-label="待办" aria-expanded="false">${ICONS.todo}<span class="zxh-top-badge-num" id="zxh-todo-badge" hidden></span></button>` +
      `<button type="button" class="zxh-top-icon-btn" id="zxh-btn-notify" title="消息通知" aria-label="消息通知" aria-expanded="false">${ICONS.bell}<span class="zxh-top-badge-dot" id="zxh-notify-dot" hidden></span></button>` +
      `<span class="zxh-top-divider" aria-hidden="true"></span>` +
      `<span class="zxh-top-user"><span class="zxh-top-avatar" id="zxh-top-avatar" aria-hidden="true">林</span><span id="zxh-top-username">林晓雨</span><span class="zxh-top-end-tag">${esc(endName)}</span></span>`;

    if (oldRight) oldRight.replaceWith(rightWrap);
    else headerEl.append(rightWrap);

    const agentSelect = rightWrap.querySelector('#zxh-top-agent-select');
    const memberSelect = rightWrap.querySelector('#zxh-top-member-select');
    const btnDemoReset = rightWrap.querySelector('#zxh-top-demo-reset');
    const topAvatar = rightWrap.querySelector('#zxh-top-avatar');
    const topUsername = rightWrap.querySelector('#zxh-top-username');
    const btnTodo = rightWrap.querySelector('#zxh-btn-todo');
    const todoBadge = rightWrap.querySelector('#zxh-todo-badge');
    const btnNotify = rightWrap.querySelector('#zxh-btn-notify');
    const notifyDot = rightWrap.querySelector('#zxh-notify-dot');

    const DEMO_CACHE_KEY = 'zxh-outer-demo-header-v1';
    function defaultDemoState() {
      let savedAgent = 'agent-hangzhou-approved-demo', savedMember = '';
      try {
        savedAgent = sessionStorage.getItem('zxh-demo-agent') || savedAgent;
        savedMember = sessionStorage.getItem('zxh-demo-agent-member') || '';
        const cached = JSON.parse(sessionStorage.getItem(DEMO_CACHE_KEY) || 'null');
        if (cached && Array.isArray(cached.agents) && cached.agents.length) {
          return { ...cached, agentId: savedAgent || cached.agentId, memberId: savedMember };
        }
      } catch {}
      return {
        agents: [{ value: savedAgent, label: '杭州启航教育' }],
        agentId: savedAgent,
        members: [{ value: '', label: '陈经理（管理员）' }],
        memberId: savedMember
      };
    }

    function applyDemoHeaderState(st) {
      if (!st) return;
      try { sessionStorage.setItem(DEMO_CACHE_KEY, JSON.stringify(st)); } catch {}
      if (Array.isArray(st.agents) && st.agents.length) {
        agentSelect.innerHTML = st.agents.map(a => `<option value="${esc(a.value)}" ${a.value === st.agentId ? 'selected' : ''}>${esc(a.label)}</option>`).join('');
      }
      if (Array.isArray(st.members) && st.members.length) {
        memberSelect.innerHTML = st.members.map(m => `<option value="${esc(m.value)}" ${m.value === st.memberId ? 'selected' : ''}>${esc(m.label)}</option>`).join('');
        const activeM = st.members.find(m => m.value === st.memberId) || st.members[0];
        if (activeM && activeM.label) {
          const cleanName = activeM.label.replace(/（.*?）/g, '').trim() || '林晓雨';
          topUsername.textContent = cleanName;
          topAvatar.textContent = cleanName.slice(0, 1);
        }
      }
    }

    applyDemoHeaderState(defaultDemoState());

    function postToChannelFrame(msg) {
      const f = window.UnifiedShell?.getFrame?.('spa:channel/index.html') || window.UnifiedShell?.frame;
      if (!f || !f.contentWindow) return false;
      try {
        if (f.src && f.src.includes('channel/index.html')) {
          f.contentWindow.postMessage({ channel: 'zxh-channel-header-v1', ...msg }, location.origin);
          return true;
        }
      } catch {}
      return false;
    }

    agentSelect.addEventListener('change', () => {
      const val = agentSelect.value;
      try {
        sessionStorage.setItem('zxh-demo-agent', val);
        sessionStorage.setItem('zxh-demo-agent-member', '');
      } catch {}
      postToChannelFrame({ type: 'changeAgent', value: val });
    });

    memberSelect.addEventListener('change', () => {
      const val = memberSelect.value;
      try { sessionStorage.setItem('zxh-demo-agent-member', val); } catch {}
      const opt = memberSelect.options[memberSelect.selectedIndex];
      if (opt) {
        const cleanName = opt.textContent.replace(/（.*?）/g, '').trim() || '林晓雨';
        topUsername.textContent = cleanName;
        topAvatar.textContent = cleanName.slice(0, 1);
      }
      postToChannelFrame({ type: 'changeMember', value: val });
    });

    btnDemoReset.addEventListener('click', () => {
      if (!postToChannelFrame({ type: 'openDemoReset' })) {
        window.UnifiedShell?.navigate?.('agentSchoolCustomer', { demoReset: '1' });
      }
    });

    window.addEventListener('message', e => {
      if (e.origin !== location.origin || e.data?.channel !== 'zxh-channel-header-v1') return;
      if (e.data.type === 'sync' && e.data.state) {
        applyDemoHeaderState(e.data.state);
      }
    });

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
        detailModalEl.remove();
        detailModalEl = null;
      }
    }

    // 就地打开对应代理商反馈记录的反馈详情弹窗（完全对齐「代理商反馈」详情弹窗：反馈人信息仅含反馈人+联系电话）
    function openFeedbackDetailInPlace(notifyItem) {
      closeFeedbackDetailModal();
      const ticket = resolveFeedbackTicket(notifyItem);
      if (!ticket) return;

      const messages = (ticket.messages || []).slice().sort((a, b) => String(b.created || '').localeCompare(String(a.created || '')));
      const threadHtml = messages.map(m => {
        const isReply = m.kind === 'reply';
        const author = isReply ? '平台客服' : (m.actorName || ticket.owner?.name || '林晓雨');
        const label = m.kind === 'submit' ? '首次反馈' : m.kind === 'followup' ? '追问' : '回复';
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

      const statusText = ticket.status || '已回复';
      const overlay = document.createElement('div');
      overlay.className = 'zxh-fb-modal-mask';
      overlay.innerHTML =
        `<section class="zxh-fb-modal" role="dialog" aria-modal="true" aria-label="反馈详情">` +
          `<div class="zxh-fb-modal-hd">` +
            `<span>反馈详情</span>` +
            `<button type="button" class="zxh-fb-modal-x" data-fb-close aria-label="关闭">×</button>` +
          `</div>` +
          `<div class="zxh-fb-modal-bd">` +
            `<section class="zxh-fb-sec">` +
              `<h4>反馈人信息</h4>` +
              `<dl class="zxh-fb-kv">` +
                `<dt>反馈人</dt><dd>${esc(ticket.owner?.name || '林晓雨')}</dd>` +
                `<dt>联系电话</dt><dd>${esc(ticket.owner?.phone || '13800138222')}</dd>` +
              `</dl>` +
            `</section>` +
            `<section class="zxh-fb-sec">` +
              `<div class="zxh-fb-headrow"><h4>反馈内容</h4><span class="zxh-fb-tag">${esc(statusText)}</span></div>` +
              `<div class="zxh-fb-meta">` +
                `<span>反馈类型：${esc(ticket.type || notifyItem.feedbackType || '功能建议')}</span>` +
                `<span>反馈编号：${esc(ticket.code || ticket.id)}</span>` +
              `</div>` +
              `<div class="zxh-fb-thread">${threadHtml}</div>` +
            `</section>` +
          `</div>` +
          `<div class="zxh-fb-modal-ft">` +
            `<button type="button" class="zxh-fb-btn" data-fb-close>关闭</button>` +
          `</div>` +
        `</section>`;

      overlay.addEventListener('click', e => {
        const lb = e.target.closest('.zxh-fb-lightbox');
        if (lb && (e.target === lb || e.target.closest('[data-fb-lb-close]'))) {
          lb.remove();
          return;
        }
        const imgBtn = e.target.closest('[data-fb-img]');
        if (imgBtn && imgBtn.dataset.fbImg) {
          const modalEl = overlay.querySelector('.zxh-fb-modal');
          modalEl.querySelector('.zxh-fb-lightbox')?.remove();
          const box = document.createElement('div');
          box.className = 'zxh-fb-lightbox';
          box.innerHTML = `<button type="button" data-fb-lb-close aria-label="关闭">×</button><img src="${esc(imgBtn.dataset.fbImg)}" alt="附件原图">`;
          modalEl.append(box);
          return;
        }
        if (e.target === overlay || e.target.closest('[data-fb-close]')) {
          closeFeedbackDetailModal();
        }
      });

      document.body.append(overlay);
      detailModalEl = overlay;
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

    // Esc 键关闭弹窗 / 抽屉
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (detailModalEl) {
        e.preventDefault();
        closeFeedbackDetailModal();
      } else if (activeDrawer) {
        e.preventDefault();
        closeDrawer();
      }
    });

    // 跨页签 storage 与 BroadcastChannel 实时同步（代理商反馈收到运营回复时立即推送未读消息）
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

  window.AgentTodoNotify = { mount };
})();

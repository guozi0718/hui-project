/* 运营后台：顶栏待办与消息通知（对齐代理商端设计，含右侧抽屉、180天保留期过滤、全部已读、实时联动反馈待办与业务跳转） */
(() => {
  'use strict';

  const STORAGE_KEY = 'zxh-ops-todo-notify-v1';
  const FB_STORAGE_KEY = 'zxh-feedback-v8';
  const MC_BIZ_KEY = 'zxh_phase2_moral_card_biz_v7';
  const MP_HUB_KEY = 'zxh_moral_cross_mp_hub_v5';
  const FIN_HUB_KEY = 'zxh_moral_finance_hub_v5';
  const ROLES_PERM_KEY = 'zxh_ops_roles_perms_v5';
  const ACTIVE_USER_KEY = 'zxh_ops_active_user_v5';
  const CLAIM_KEY = 'zxh_ops_todo_claim_v1';
  const CLAIM_TTL_MS = 10 * 60 * 1000;
  const RETENTION_DAYS = 180;
  const DAY_MS = 24 * 60 * 60 * 1000;

  const OPS_ACCOUNTS = [
    { id: 'admin', name: '于洛', avatar: '于', roles: ['全部权限'], label: '于洛（全部权限）' },
    { id: 'ops_lead', name: '高志远', avatar: '高', roles: ['运营主管', '财务'], label: '高志远（运营主管）' },
    { id: 'ops_zhou', name: '周明轩', avatar: '周', roles: ['运营专员'], label: '周明轩（运营专员）' },
    { id: 'ops_liu', name: '刘慧敏', avatar: '刘', roles: ['财务'], label: '刘慧敏（财务）' },
    { id: 'ops_he', name: '何佳音', avatar: '何', roles: ['出纳'], label: '何佳音（出纳）' },
  ];

  function currentOpsOperator() {
    try {
      const raw = sessionStorage.getItem('zxh_ops_user') || localStorage.getItem(ACTIVE_USER_KEY) || 'null';
      const saved = JSON.parse(raw);
      if (saved && saved.id) {
        const hit = OPS_ACCOUNTS.find(x => x.id === saved.id);
        if (hit) {
          try {
            sessionStorage.setItem('zxh_ops_user', JSON.stringify(hit));
            localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(hit));
          } catch {}
          return hit;
        }
      }
    } catch {}
    const def = OPS_ACCOUNTS[0];
    try {
      sessionStorage.setItem('zxh_ops_user', JSON.stringify(def));
      localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(def));
    } catch {}
    return def;
  }

  function setCurrentOpsOperator(id) {
    const hit = OPS_ACCOUNTS.find(x => x.id === id) || OPS_ACCOUNTS[0];
    try {
      sessionStorage.setItem('zxh_ops_user', JSON.stringify(hit));
      localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(hit));
    } catch {}
    try {
      document.querySelectorAll('iframe.unified-content-frame').forEach(f => {
        try { f.contentWindow?.postMessage({ channel: 'zxh-ops-user-changed-v1', user: hit }, location.origin); } catch {}
      });
    } catch {}
    return hit;
  }

  function loadClaims() {
    try {
      const map = JSON.parse(localStorage.getItem(CLAIM_KEY) || '{}') || {};
      const now = Date.now();
      let dirty = false;
      Object.keys(map).forEach(k => {
        if (!map[k] || now - Number(map[k].at || 0) >= CLAIM_TTL_MS) {
          delete map[k];
          dirty = true;
        }
      });
      if (dirty) localStorage.setItem(CLAIM_KEY, JSON.stringify(map));
      return map;
    } catch {
      return {};
    }
  }

  function setClaim(todoId, op) {
    const map = loadClaims();
    map[todoId] = { userId: op.id, userName: op.name, at: Date.now() };
    try { localStorage.setItem(CLAIM_KEY, JSON.stringify(map)); } catch {}
  }

  // 计算工作日等待时长（排除周六、周日），用于 1 个工作日（24 工作日小时）超时标签与超时提醒判定
  function calcWorkdayHours(fromMs, toMs = Date.now()) {
    if (!Number.isFinite(fromMs) || toMs <= fromMs) return 0;
    let cur = fromMs;
    let validMs = 0;
    const step = 30 * 60 * 1000;
    while (cur < toMs) {
      const next = Math.min(cur + step, toMs);
      const day = new Date(cur).getDay();
      if (day !== 0 && day !== 6) validMs += (next - cur);
      cur = next;
    }
    return validMs / 3600000;
  }

  function slaStateForTodo(item) {
    if (!item || !['退款审核', '提现审核', '充值审核'].includes(item.category)) return '';
    const wh = calcWorkdayHours(item.createdAt);
    if (wh >= 24) return 'overdue';
    if (wh >= 18) return 'soon';
    return '';
  }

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
        bizNo: 'WD-2026121301',
        category: '提现审核',
        title: '代理商提现申请待审核',
        body: '苏州博睿校园服务发起 1 笔分润提现申请（¥6,800.00），请核对结算单。',
        submitter: '苏州博睿校园服务',
        createdAt: hoursAgo(28),
        targetPage: 'adminTrade.withdrawAudit'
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
        handledBy: 'admin',
        handledByName: '于洛',
        targetPage: 'feedback.replies'
      },
      {
        id: 'HD-OPS-002',
        category: '合作申请',
        title: '已审核通过学校合作申请',
        body: '已审核通过厦门代理商提交的「鹭江第二实验小学」合作申请。',
        handledAt: daysAgo(4, 11, 15),
        handledBy: 'ops_lead',
        handledByName: '高志远',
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

  // 实时合并读取 ZXHMoralCrossHub（MP_HUB + FIN_HUB）与 MC_BIZ_KEY 中的德育点评卡及代理商钱包待办：
  // 1) 直营学校点评卡待下单：严格按每条 mode === '直营' 且 status === '待下单' 的提报批次 MP 逐批生成 1 条独立待办（严禁按 schoolId 合并，严禁混入待生产！）
  // 2) 退款审核（MCA）：实时合并 FIN_HUB.mcaList 与 biz.refundAudits
  // 3) 充值审核（WRA）：实时合并 FIN_HUB.wraList 与 biz.rechargeApps
  function liveMoralCardTodos() {
    const out = [];
    try {
      const hub = window.ZXHMoralCrossHub;
      let biz = null;
      try { biz = JSON.parse(localStorage.getItem(MC_BIZ_KEY) || 'null'); } catch {}
      let mpHub = null;
      try { mpHub = hub ? hub.readMpHub() : JSON.parse(localStorage.getItem(MP_HUB_KEY) || 'null'); } catch {}
      let finHub = null;
      try { finHub = hub ? hub.readFinHub() : JSON.parse(localStorage.getItem(FIN_HUB_KEY) || 'null'); } catch {}

      // 1. 合并 MP 提报批次（按 mpNo 唯一归并，优先取 updatedAt 较新的记录）
      const mpMap = new Map();
      const putMp = (mp) => {
        if (!mp || !mp.mpNo) return;
        const prev = mpMap.get(mp.mpNo);
        if (!prev) { mpMap.set(mp.mpNo, mp); return; }
        const tPrev = parseTimeMs(prev.updatedAt || prev.payTime || prev.submitTime, 0);
        const tCur = parseTimeMs(mp.updatedAt || mp.payTime || mp.submitTime, 0);
        if (tCur >= tPrev) mpMap.set(mp.mpNo, mp);
      };
      if (Array.isArray(biz?.mps)) {
        biz.mps.forEach(putMp);
      } else if (Array.isArray(biz?.orders)) {
        const byMpNo = {};
        biz.orders.forEach(o => {
          if (!o || !o.mpNo) return;
          const g = byMpNo[o.mpNo] || (byMpNo[o.mpNo] = {
            mpNo: o.mpNo,
            schoolId: o.schoolId,
            schoolName: o.schoolName,
            mode: o.mode,
            status: o.mpStatus || o.status,
            submitTime: o.submitTime,
            submitter: o.submitter,
            updatedAt: o.updatedAt || o.payTime || o.submitTime,
            dks: [],
          });
          g.dks.push({
            orderNo: o.orderNo,
            status: o.status,
            qty: Number(o.totalQty || o.qty || 0),
          });
        });
        Object.values(byMpNo).forEach(putMp);
      }
      if (Array.isArray(mpHub?.mps)) {
        mpHub.mps.forEach(putMp);
      }

      mpMap.forEach(mp => {
        let mode = mp.mode || '';
        if (!mode && hub?.resolveSchoolOwnership) {
          mode = hub.resolveSchoolOwnership(mp.schoolId, mp.schoolName).mode;
        }
        if (mode !== '直营') return;
        const dks = Array.isArray(mp.dks) ? mp.dks : null;
        const activeDks = dks ? dks.filter(d => d && d.status !== '已取消' && Number(d.qty ?? d.totalQty ?? 0) > 0) : null;
        if (activeDks && activeDks.length === 0) return;
        const effectiveStatus = (activeDks && activeDks.every(d => d.status && d.status !== '待下单' && d.status !== '待生产')) ? activeDks[0].status : (mp.status === '待下单' ? '待生产' : mp.status);
        if (effectiveStatus !== '待生产') return;
        const totalQty = activeDks
          ? activeDks.reduce((s, d) => s + Number(d.qty ?? d.totalQty ?? 0), 0)
          : Number(mp.totalQty || 0);
        if (totalQty <= 0) return;
        const dkCount = activeDks ? activeDks.length : Math.max(1, Number(mp.styleCount || 1));
        out.push({
          id: 'MC-WAIT-' + mp.mpNo,
          bizNo: mp.mpNo,
          category: '点评卡下单',
          title: '学校提交点评卡订单',
          body: `直营学校「${mp.schoolName || '直营学校'}」提交点评卡订单 ${mp.mpNo}（${dkCount} 款 / 共 ${totalQty} 张），待确认下单。`,
          submitter: mp.submitter || mp.schoolName || '学校管理员',
          createdAt: parseTimeMs(mp.submitTime || mp.createdAt, Date.now() - 7200000),
          targetPage: 'moralCard.statistics',
          targetParams: { statTab: 'waitProd', openMpNo: mp.mpNo },
        });
      });

      // 2. 合并退款申请审核 MCA（实时合并 FIN_HUB.mcaList 与 biz.refundAudits）
      const mcaMap = new Map();
      const putMca = (a) => {
        if (!a || !a.auditNo) return;
        const prev = mcaMap.get(a.auditNo);
        if (!prev) { mcaMap.set(a.auditNo, a); return; }
        const tPrev = parseTimeMs(prev.updatedAt || prev.auditTime || prev.withdrawTime || prev.applyTime, 0);
        const tCur = parseTimeMs(a.updatedAt || a.auditTime || a.withdrawTime || a.applyTime, 0);
        if (tCur >= tPrev || (prev.status === '待审核' && a.status !== '待审核')) mcaMap.set(a.auditNo, a);
      };
      (biz?.refundAudits || []).forEach(putMca);
      (finHub?.mcaList || []).forEach(putMca);

      mcaMap.forEach(a => {
        if (a.status !== '待审核') return;
        out.push({
          id: 'MC-RA-' + a.auditNo,
          bizNo: a.auditNo,
          category: '退款审核',
          title: '德育点评卡退款申请待审核',
          body: `${a.agentName || '代理商'}申请退回「${a.schoolName || '--'}」德育点评卡 ${a.applyQty || a.refundQty || 0} 张（¥${Number(a.refundAmount || 0).toFixed(2)}）。`,
          submitter: a.applicant || a.agentName || '代理商',
          createdAt: parseTimeMs(a.applyTime || a.createdAt, Date.now() - 18000000),
          targetPage: 'moralCard.refundAudit',
          targetParams: { openAuditNo: a.auditNo },
        });
      });

      // 3. 合并代理商钱包线下充值审核 WRA（实时合并 FIN_HUB.wraList 与 biz.rechargeApps）
      const wraMap = new Map();
      const putWra = (a) => {
        if (!a || !a.appNo) return;
        const prev = wraMap.get(a.appNo);
        if (!prev) { wraMap.set(a.appNo, a); return; }
        const tPrev = parseTimeMs(prev.updatedAt || prev.auditTime || prev.withdrawTime || prev.applyTime || prev.submitTime, 0);
        const tCur = parseTimeMs(a.updatedAt || a.auditTime || a.withdrawTime || a.applyTime || a.submitTime, 0);
        if (tCur >= tPrev || (prev.status === '待审核' && a.status !== '待审核')) wraMap.set(a.appNo, a);
      };
      (biz?.rechargeApps || []).forEach(putWra);
      (finHub?.wraList || []).forEach(putWra);

      wraMap.forEach(a => {
        if (a.status !== '待审核') return;
        out.push({
          id: 'MC-WRA-' + a.appNo,
          bizNo: a.appNo,
          category: '充值审核',
          title: '代理商钱包线下充值待审核',
          body: `${a.agentName || '代理商'}提交线下对公打款充值申请 ¥${Number(a.amount || 0).toFixed(2)}（流水 ${a.bankSerial || '--'}）。`,
          submitter: a.applicant || a.agentName || '代理商',
          createdAt: parseTimeMs(a.applyTime || a.submitTime || a.createdAt, Date.now() - 14400000),
          targetPage: 'adminTrade.agentSettle',
          targetParams: { slView: 'rechargeAudit', openAppNo: a.appNo },
        });
      });
    } catch {}
    return out;
  }

  // 自动同步「退款/提现/充值待审核超 1 个工作日未处理」超时提醒消息；任一人办结或撤回后保留消息但自动标为「已处理」并自动已读
  function syncTimeoutReminderNotices(st, pendingTodos) {
    if (!st || !Array.isArray(st.notifications)) return;
    let changed = false;
    const activeAuditBizNos = new Set();
    const timeoutTitleMap = {
      '退款审核': '退款申请待审核已超 1 个工作日',
      '充值审核': '线下充值申请待审核已超 1 个工作日',
      '提现审核': '提现申请待审核已超 1 个工作日',
    };
    pendingTodos.forEach(item => {
      if (!['退款审核', '提现审核', '充值审核'].includes(item.category)) return;
      const bNo = item.bizNo || item.id;
      activeAuditBizNos.add(bNo);
      if (calcWorkdayHours(item.createdAt) >= 24) {
        const nid = 'N-TIMEOUT-' + bNo;
        if (!st.notifications.some(n => n.id === nid || n.timeoutBizNo === bNo)) {
          st.notifications.unshift({
            id: nid,
            timeoutBizNo: bNo,
            category: '超时提醒',
            title: timeoutTitleMap[item.category] || `${item.category}超时未处理提醒`,
            body: `单据 ${bNo}（${item.body}）待审核已超过 1 个工作日未处理，请尽快办理。`,
            operatorName: '系统监控',
            operatorAccount: 'system',
            createdAt: Date.now(),
            read: false,
            handled: false,
            targetPage: item.targetPage,
            targetParams: item.targetParams || {},
          });
          changed = true;
        }
      }
    });
    st.notifications.forEach(n => {
      if (n.timeoutBizNo && !n.handled && !activeAuditBizNos.has(n.timeoutBizNo)) {
        n.handled = true;
        n.read = true;
        changed = true;
      }
    });
    if (changed) saveState(st);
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
    const merged = [...liveMoralCardTodos(), ...liveFeedbackTodos(), ...(st.todos || [])];
    syncTimeoutReminderNotices(st, merged);
    // 按等待时间排序：等待最久的在最前（createdAt 升序）
    return merged.sort((a, b) => a.createdAt - b.createdAt);
  }

  function recentHandledTodos(st) {
    const cutoff = Date.now() - 7 * DAY_MS;
    const me = currentOpsOperator();
    return (st.handled || [])
      .filter(x => typeof x.handledAt === 'number' && x.handledAt >= cutoff && (!x.handledBy || x.handledBy === me.id))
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
    const curOp = currentOpsOperator();
    const rightWrap = document.createElement('div');
    rightWrap.className = 'unified-header-right';
    rightWrap.innerHTML =
      `<button type="button" class="zxh-top-icon-btn" id="zxh-btn-todo" title="待办" aria-label="待办" aria-expanded="false">${ICONS.todo}<span class="zxh-top-badge-num" id="zxh-todo-badge" hidden></span></button>` +
      `<button type="button" class="zxh-top-icon-btn" id="zxh-btn-notify" title="消息通知" aria-label="消息通知" aria-expanded="false">${ICONS.bell}<span class="zxh-top-badge-dot" id="zxh-notify-dot" hidden></span></button>` +
      `<span class="zxh-top-divider" aria-hidden="true"></span>` +
      `<span class="zxh-top-user"><span class="zxh-top-avatar" id="zxh-ops-avatar" aria-hidden="true">${esc(curOp.avatar)}</span>` +
      `<select id="zxh-ops-user-sel" aria-label="切换当前登录运营账号" title="切换当前登录运营账号（联动角色权限、待办软认领与我已处理隔离）" style="border:1px solid #dce3ee;border-radius:6px;padding:2px 6px;font-size:12.5px;color:#1d2129;background:#f8fafc;cursor:pointer">` +
        OPS_ACCOUNTS.map(u => `<option value="${esc(u.id)}" ${u.id === curOp.id ? 'selected' : ''}>${esc(u.label || u.name)}</option>`).join('') +
      `</select>` +
      `<span class="zxh-top-end-tag">${esc(endName)}</span></span>`;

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
      const claims = loadClaims();
      const me = currentOpsOperator();

      const bodyHtml = isPending
        ? (pendingList.length
            ? pendingList.map(item => {
                const sla = slaStateForTodo(item);
                const slaBadge = sla === 'overdue'
                  ? `<span style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:4px;font-size:11px;font-weight:600;background:#fff1f0;color:#cf1322;border:1px solid #ffa39e">已超时</span>`
                  : sla === 'soon'
                    ? `<span style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:4px;font-size:11px;font-weight:600;background:#fff7e6;color:#d46b08;border:1px solid #ffd591">即将超时</span>`
                    : '';
                const cl = claims[item.id];
                const claimBadge = cl
                  ? `<span style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:4px;font-size:11px;background:${cl.userId === me.id ? '#e8f3ff' : '#fff7e6'};color:${cl.userId === me.id ? '#165dff' : '#d46b08'}">${esc(cl.userName)} 处理中</span>`
                  : '';
                const paramsAttr = item.targetParams ? ` data-todo-params="${esc(JSON.stringify(item.targetParams))}"` : '';
                return `<article class="zxh-todo-item" data-todo-id="${esc(item.id)}" data-todo-go="${esc(item.targetPage)}"${paramsAttr} tabindex="0">` +
                  `<div class="zxh-todo-item-top"><span><span class="zxh-todo-cat">${esc(item.category)}</span>${slaBadge}${claimBadge}</span><span class="zxh-todo-wait">${esc(formatWait(item.createdAt))}</span></div>` +
                  `<h3 class="zxh-notify-title">${esc(item.title)}</h3>` +
                  `<p class="zxh-notify-desc">${esc(item.body)}</p>` +
                  `<div class="zxh-todo-item-ft"><span class="zxh-notify-meta">${esc(formatDateTime(item.createdAt))} · ${esc(item.submitter)}</span><span class="zxh-todo-action">去处理 ›</span></div>` +
                `</article>`;
              }).join('')
            : `<div class="zxh-drawer-empty">${ICONS.emptyTodo}<div>暂无待处理事项</div></div>`)
        : (handledList.length
            ? handledList.map(item =>
                `<article class="zxh-todo-item handled" data-todo-go="${esc(item.targetPage)}" tabindex="0">` +
                  `<div class="zxh-todo-item-top"><span class="zxh-todo-cat is-done">${esc(item.category)}</span><span class="zxh-todo-done-tag">已处理</span></div>` +
                  `<h3 class="zxh-notify-title">${esc(item.title)}</h3>` +
                  `<p class="zxh-notify-desc">${esc(item.body)}</p>` +
                  `<div class="zxh-todo-item-ft"><span class="zxh-notify-meta">处理人 ${esc(item.handledByName || me.name)} · ${esc(formatDateTime(item.handledAt))}</span><span class="zxh-todo-action">查看 ›</span></div>` +
                `</article>`
              ).join('')
            : `<div class="zxh-drawer-empty">${ICONS.emptyTodo}<div>本人（${esc(me.name)}）近 7 天没有处理过的事项</div></div>`);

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
              `<h3 class="zxh-notify-title">${esc(n.title)}${n.handled ? '<span style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:4px;font-size:11px;font-weight:500;background:#f2f3f5;color:#86909c">已处理</span>' : ''}</h3>` +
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
            `<option value="超时提醒" ${notifyCategory === '超时提醒' ? 'selected' : ''}>超时提醒</option>` +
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

    function handleTodoClick(todoEl) {
      const todoId = todoEl.dataset.todoId;
      const pageId = todoEl.dataset.todoGo;
      let params = {};
      if (todoEl.dataset.todoParams) {
        try { params = JSON.parse(todoEl.dataset.todoParams) || {}; } catch {}
      }
      if (todoId && todoTab === 'pending') {
        const claims = loadClaims();
        const me = currentOpsOperator();
        const cl = claims[todoId];
        if (cl && cl.userId !== me.id) {
          if (!window.confirm(`同事「${cl.userName}」正在处理该待办（10 分钟软认领保护期内），仍要打开查看/接手吗？`)) {
            return;
          }
        }
        setClaim(todoId, me);
      }
      jumpToPage(pageId, params);
    }

    const userSel = rightWrap.querySelector('#zxh-ops-user-sel');
    const avatarEl = rightWrap.querySelector('#zxh-ops-avatar');
    if (userSel) {
      userSel.addEventListener('change', () => {
        const op = setCurrentOpsOperator(userSel.value);
        if (avatarEl) avatarEl.textContent = op.avatar;
        state = loadState();
        updateTopBadges();
        if (activeDrawer) renderDrawer();
      });
    }

    function jumpToPage(pageId, params = {}) {
      closeDrawer();
      if (pageId && window.UnifiedShell?.navigate) {
        window.UnifiedShell.navigate(pageId, params);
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
      jumpToPage(target.targetPage || 'feedback.replies', target.targetParams || {});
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
        handleTodoClick(todoItem);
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
      const curOp = currentOpsOperator();
      if (userSel && userSel.value !== curOp.id) userSel.value = curOp.id;
      if (avatarEl) avatarEl.textContent = curOp.avatar;
      state = loadState();
      updateTopBadges();
      if (activeDrawer) renderDrawer();
    }
    window.addEventListener('storage', e => {
      if (!e.key || [STORAGE_KEY, FB_STORAGE_KEY, MC_BIZ_KEY, MP_HUB_KEY, FIN_HUB_KEY, ROLES_PERM_KEY, ACTIVE_USER_KEY, CLAIM_KEY].includes(e.key)) handleLiveSync();
    });
    window.addEventListener('message', e => {
      if (e.origin !== location.origin) return;
      if (e.data?.channel === 'zxh-ops-todo-refresh-v1') handleLiveSync();
      if (e.data?.channel === 'zxh-ops-switch-user-v1' && e.data.userId) {
        const op = setCurrentOpsOperator(e.data.userId);
        if (userSel) userSel.value = op.id;
        if (avatarEl) avatarEl.textContent = op.avatar;
        handleLiveSync();
      }
    });
    try {
      const fbChan = new BroadcastChannel(FB_STORAGE_KEY);
      fbChan.onmessage = () => handleLiveSync();
    } catch {}

    updateTopBadges();
  }

  window.OpsTodoNotify = { mount };
})();

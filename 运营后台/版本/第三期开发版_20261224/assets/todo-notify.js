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
    if (!todoId || !op) return;
    const map = loadClaims();
    map[todoId] = { userId: op.id, userName: op.name, at: Date.now() };
    try { localStorage.setItem(CLAIM_KEY, JSON.stringify(map)); } catch {}
  }

  function releaseClaim(todoId, userId) {
    if (!todoId) return;
    const map = loadClaims();
    if (map[todoId] && (!userId || map[todoId].userId === userId)) {
      delete map[todoId];
      try { localStorage.setItem(CLAIM_KEY, JSON.stringify(map)); } catch {}
    }
  }

  function hasOpsPermission(permId) {
    if (!permId) return true;
    const me = currentOpsOperator();
    if (!me || (Array.isArray(me.roles) && me.roles.includes('全部权限'))) return true;
    try {
      const saved = JSON.parse(localStorage.getItem(ROLES_PERM_KEY) || 'null');
      if (!saved || !Array.isArray(saved.roles)) return true;
      let userRoles = Array.isArray(me.roles) ? me.roles.slice() : [];
      if (Array.isArray(saved.accts)) {
        const hitAcc = saved.accts.find(a => a && a.u === me.id);
        if (hitAcc && Array.isArray(hitAcc.roles) && hitAcc.roles.length) userRoles = hitAcc.roles;
      }
      if (userRoles.includes('全部权限')) return true;
      return saved.roles.some(r => r && userRoles.includes(r.n) && (r.sys || (Array.isArray(r.perms) && r.perms.includes(permId))));
    } catch {
      return true;
    }
  }

  const LIVE_LOG_KEY = 'zxh-ops-live-logs-v1';
  function writeOpsAuditLog(type, target, bizNo, detail) {
    const me = currentOpsOperator();
    const ts = formatDateTime(Date.now(), true);
    try {
      const list = JSON.parse(localStorage.getItem(LIVE_LOG_KEY) || '[]') || [];
      list.unshift({
        time: ts,
        actorKey: me.id || 'admin',
        actorName: me.name || '于洛',
        username: me.id || 'admin',
        end: '运营后台',
        org: '平台运营',
        type,
        target: target || bizNo || '--',
        bizNo: bizNo || '',
        detail: detail || '',
        ip: '115.236.92.14',
      });
      localStorage.setItem(LIVE_LOG_KEY, JSON.stringify(list.slice(0, 300)));
    } catch {}
  }

  function showTopToast(msg) {
    document.querySelectorAll('.zxh-ip-toast').forEach(x => x.remove());
    const el = document.createElement('div');
    el.className = 'zxh-ip-toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function fmtMoneyYuan(n) {
    return '¥' + Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function dispEval(v) {
    const s = String(v == null ? '' : v).trim();
    if (!s || s === '通用' || s === '德育通用表扬' || /^通用[（(]/.test(s)) return '--';
    return s;
  }

  function genDocNo(prefix) {
    const d = new Date();
    const ts = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    return `${prefix}${ts}${Math.floor(100 + Math.random() * 900)}`;
  }

  function makeFallbackReceiptSvg(payer, amount, serial, dateStr) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="250" viewBox="0 0 640 250">
      <rect width="640" height="250" rx="8" fill="#fffdf9" stroke="#e2d9c8" stroke-width="2"/>
      <text x="320" y="34" text-anchor="middle" font-size="16" font-weight="bold" fill="#8c2d19" font-family="Microsoft YaHei,sans-serif">银行电子回单（转账汇款凭证）</text>
      <line x1="28" y1="48" x2="612" y2="48" stroke="#d9cbb8"/>
      <text x="38" y="80" font-size="12.5" fill="#374151" font-family="Microsoft YaHei,sans-serif">付款人户名：${esc(payer || '--')}</text>
      <text x="38" y="108" font-size="12.5" fill="#374151" font-family="Microsoft YaHei,sans-serif">收款人户名：浙江智小徽教育科技有限公司（平台对公专户）</text>
      <text x="38" y="138" font-size="13.5" font-weight="bold" fill="#018830" font-family="Microsoft YaHei,sans-serif">交易金额：RMB ${Number(amount || 0).toFixed(2)}</text>
      <text x="38" y="168" font-size="12.5" fill="#374151" font-family="Consolas,monospace">银行流水号：${esc(serial || '--')}</text>
      <text x="38" y="196" font-size="12" fill="#6b7280" font-family="Microsoft YaHei,sans-serif">交易日期：${esc(dateStr || '--')}　　渠道状态：交易成功</text>
      <circle cx="528" cy="146" r="42" fill="none" stroke="#dc2626" stroke-width="2.2" opacity="0.68"/>
      <text x="528" y="150" text-anchor="middle" font-size="12" font-weight="bold" fill="#dc2626" opacity="0.75" font-family="Microsoft YaHei,sans-serif">银行电子回单章</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function broadcastTopAuditCompleted(kind, bizNo) {
    try {
      document.querySelectorAll('iframe').forEach(f => {
        try {
          f.contentWindow?.postMessage({ channel: 'zxh-top-audit-completed-v1', kind, bizNo }, location.origin);
          f.contentDocument?.querySelectorAll('iframe').forEach(sub => {
            try { sub.contentWindow?.postMessage({ channel: 'zxh-top-audit-completed-v1', kind, bizNo }, location.origin); } catch {}
          });
        } catch {}
      });
    } catch {}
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

      const canConfirmProd = hasOpsPermission('德育点评卡/办理统计/确认生产');
      const canRefundAudit = hasOpsPermission('德育点评卡/退款审核/审核');
      const canRechargeAudit = hasOpsPermission('财务结算/代理商结算明细/充值审核');

      mpMap.forEach(mp => {
        if (!canConfirmProd) return;
        let mode = mp.mode || '';
        if (!mode && hub?.resolveSchoolOwnership) {
          mode = hub.resolveSchoolOwnership(mp.schoolId, mp.schoolName).mode;
        }
        if (mode !== '直营') return;
        const dks = Array.isArray(mp.dks) ? mp.dks : (Array.isArray(mp.dkList) ? mp.dkList : null);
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
          title: '直营学校点评卡待确认生产',
          body: `直营学校「${mp.schoolName || '直营学校'}」提交点评卡需求 ${mp.mpNo}（${dkCount} 款 / 共 ${totalQty} 张），待确认生产。`,
          submitter: mp.submitter || mp.submitUser || mp.schoolName || '学校管理员',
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
        if (!canRefundAudit) return;
        if (a.status !== '待审核') return;
        out.push({
          id: 'MC-RA-' + a.auditNo,
          bizNo: a.auditNo,
          inPlaceType: 'MCA',
          category: '退款审核',
          title: `退款待审核（${a.auditNo}）`,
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
        if (!canRechargeAudit) return;
        if (a.status !== '待审核') return;
        out.push({
          id: 'MC-WRA-' + a.appNo,
          bizNo: a.appNo,
          inPlaceType: 'WRA',
          category: '充值审核',
          title: `线下充值待审核（${a.appNo}）`,
          body: `${a.agentName || '代理商'}提交线下打款充值申请 ¥${Number(a.amount || 0).toFixed(2)}（流水 ${a.bankSerial || '--'}）。`,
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
    let todoCategory = '';
    let notifyTab = 'unread'; // 'unread' | 'read' | 'all'
    let notifyCategory = '';
    let notifyDays = '180';
    let todoRefreshTimer = null;
    let activeInPlaceClaimId = '';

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
      const allPending = allPendingTodos(state);
      const allHandled = recentHandledTodos(state);
      const pendingList = todoCategory ? allPending.filter(x => x.category === todoCategory) : allPending;
      const handledList = todoCategory ? allHandled.filter(x => x.category === todoCategory) : allHandled;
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
                const bizAttr = item.bizNo ? ` data-todo-biz="${esc(item.bizNo)}"` : '';
                return `<article class="zxh-todo-item" data-todo-id="${esc(item.id)}" data-todo-go="${esc(item.targetPage)}"${bizAttr}${paramsAttr} tabindex="0">` +
                  `<div class="zxh-todo-item-top"><span><span class="zxh-todo-cat">${esc(item.category)}</span>${slaBadge}${claimBadge}</span><span class="zxh-todo-wait">${esc(formatWait(item.createdAt))}</span></div>` +
                  `<h3 class="zxh-notify-title">${esc(item.title)}</h3>` +
                  `<p class="zxh-notify-desc">${esc(item.body)}</p>` +
                  `<div class="zxh-todo-item-ft"><span class="zxh-notify-meta">${esc(formatDateTime(item.createdAt))} · ${esc(item.submitter)}</span><span class="zxh-todo-action">去处理 ›</span></div>` +
                `</article>`;
              }).join('')
            : `<div class="zxh-drawer-empty">${ICONS.emptyTodo}<div>暂无待处理事项</div></div>`)
        : (handledList.length
            ? handledList.map(item => {
                const paramsAttr = item.targetParams ? ` data-todo-params="${esc(JSON.stringify(item.targetParams))}"` : '';
                const bizAttr = item.bizNo ? ` data-todo-biz="${esc(item.bizNo)}"` : '';
                return `<article class="zxh-todo-item handled" data-todo-go="${esc(item.targetPage)}"${bizAttr}${paramsAttr} tabindex="0">` +
                  `<div class="zxh-todo-item-top"><span class="zxh-todo-cat is-done">${esc(item.category)}</span><span class="zxh-todo-done-tag">已处理</span></div>` +
                  `<h3 class="zxh-notify-title">${esc(item.title)}</h3>` +
                  `<p class="zxh-notify-desc">${esc(item.body)}</p>` +
                  `<div class="zxh-todo-item-ft"><span class="zxh-notify-meta">处理人 ${esc(item.handledByName || me.name)} · ${esc(formatDateTime(item.handledAt))}</span><span class="zxh-todo-action">查看 ›</span></div>` +
                `</article>`;
              }).join('')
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
          `<button type="button" role="tab" aria-selected="${isPending}" class="zxh-drawer-tab ${isPending ? 'active' : ''}" data-todo-tab="pending">待处理<span class="zxh-drawer-tab-count">${allPending.length}</span></button>` +
          `<button type="button" role="tab" aria-selected="${!isPending}" class="zxh-drawer-tab ${!isPending ? 'active' : ''}" data-todo-tab="handled">我已处理</button>` +
        `</div>` +
        `<div class="zxh-drawer-filters">` +
          `<select class="zxh-drawer-select" data-todo-category aria-label="待办类型">` +
            `<option value="" ${todoCategory === '' ? 'selected' : ''}>全部待办类型</option>` +
            `<option value="退款审核" ${todoCategory === '退款审核' ? 'selected' : ''}>退款审核</option>` +
            `<option value="充值审核" ${todoCategory === '充值审核' ? 'selected' : ''}>充值审核</option>` +
            `<option value="点评卡下单" ${todoCategory === '点评卡下单' ? 'selected' : ''}>点评卡下单</option>` +
            `<option value="提现审核" ${todoCategory === '提现审核' ? 'selected' : ''}>提现审核</option>` +
            `<option value="合作申请" ${todoCategory === '合作申请' ? 'selected' : ''}>合作申请</option>` +
            `<option value="入库审核" ${todoCategory === '入库审核' ? 'selected' : ''}>入库审核</option>` +
            `<option value="反馈回复" ${todoCategory === '反馈回复' ? 'selected' : ''}>反馈回复</option>` +
          `</select>` +
        `</div>` +
        `<div class="zxh-drawer-todo-hint">${isPending ? `按等待时间排序，等待最久的在最前（共 ${pendingList.length} 项）` : `本人近 7 天处理过的事项（共 ${handledList.length} 项）`}</div>` +
        `<div class="zxh-drawer-body" style="padding:12px 16px">${bodyHtml}</div>`;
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
        `<div class="zxh-drawer-hint">系统将保留过去 180 天的消息提示（共 ${totalCount} 条 · ${unreadCount} 未读）</div>` +
        `<div class="zxh-drawer-body">${listHtml}</div>`;
    }

    function renderDrawer() {
      if (activeDrawer === 'todo') renderTodoDrawer();
      else if (activeDrawer === 'notify') renderNotifyDrawer();
    }

    function closeInPlaceModal() {
      const existing = document.getElementById('zxh-inplace-audit-mask');
      if (existing) existing.remove();
      if (activeInPlaceClaimId) {
        const me = currentOpsOperator();
        releaseClaim(activeInPlaceClaimId, me.id);
        activeInPlaceClaimId = '';
      }
    }

    function ipStatusTag(st) {
      const map = { '待审核': 'warn', '已通过': 'ok', '已入账': 'ok', '退款成功': 'ok', '已驳回': 'err', '已撤回': 'gray', '已取消': 'gray' };
      return `<span class="zxh-ip-tag ${map[st] || 'ok'}">${esc(st || '--')}</span>`;
    }

    function recordTodoAndTimeoutHandled(bizNo, category, handledTitle, handledBody, targetPage, targetParams) {
      const me = currentOpsOperator();
      state = loadState();
      state.handled = Array.isArray(state.handled) ? state.handled : [];
      if (!state.handled.some(h => h && h.bizNo === bizNo && h.handledBy === me.id)) {
        state.handled.unshift({
          id: 'HD-' + bizNo + '-' + Date.now(),
          bizNo,
          category,
          title: handledTitle,
          body: handledBody,
          handledAt: Date.now(),
          handledBy: me.id,
          handledByName: me.name,
          targetPage,
          targetParams: targetParams || {},
        });
      }
      (state.notifications || []).forEach(n => {
        if (n && (n.timeoutBizNo === bizNo || n.id === 'N-TIMEOUT-' + bizNo)) {
          n.handled = true;
          n.read = true;
        }
      });
      saveState(state);
      releaseClaim('MC-RA-' + bizNo);
      releaseClaim('MC-WRA-' + bizNo);
      activeInPlaceClaimId = '';
      updateTopBadges();
      if (activeDrawer) renderDrawer();
    }

    // ==================== 原地弹窗 1：《退款审核》（MCA...，严禁跳转切换底层页面） ====================
    function loadLiveMcaContext(auditNo) {
      const hub = window.ZXHMoralCrossHub;
      let biz = null;
      try { biz = JSON.parse(localStorage.getItem(MC_BIZ_KEY) || 'null'); } catch {}
      const fin = hub?.readFinHub ? hub.readFinHub() : (JSON.parse(localStorage.getItem(FIN_HUB_KEY) || 'null') || { mcaList: [], mcrList: [], wlList: [], wraList: [], wpList: [] });
      const fromFin = (fin.mcaList || []).find(x => x && x.auditNo === auditNo);
      const fromBiz = (biz?.refundAudits || []).find(x => x && x.auditNo === auditNo);
      let mca = null;
      if (fromFin && fromBiz) {
        mca = (fromFin.status !== '待审核' && fromBiz.status === '待审核') ? { ...fromBiz, ...fromFin }
          : (fromBiz.status !== '待审核' && fromFin.status === '待审核') ? { ...fromFin, ...fromBiz }
          : { ...fromBiz, ...fromFin };
      } else {
        mca = fromFin || fromBiz ? { ...(fromFin || fromBiz) } : null;
      }
      const order = mca ? (biz?.orders || []).find(o => o && o.orderNo === mca.orderNo) : null;
      return { hub, biz, fin, mca, order };
    }

    function openInPlaceMcaModal(auditNo) {
      const { mca, order } = loadLiveMcaContext(auditNo);
      if (!mca) {
        showTopToast('未找到该退款申请记录：' + auditNo);
        return;
      }
      closeDrawer();
      closeInPlaceModal();

      const me = currentOpsOperator();
      const canAudit = mca.status === '待审核' && hasOpsPermission('德育点评卡/退款审核/审核');
      if (canAudit) {
        activeInPlaceClaimId = 'MC-RA-' + auditNo;
        setClaim(activeInPlaceClaimId, me);
      }

      const ordIt = (order?.items || []).find(i => i.itemId === mca.itemId) || order?.items?.[0] || {};
      const catRaw = String(mca.category || ordIt.category || '二维码点评卡').replace(/积分卡/g, '点评卡');
      const styleLabel = /RFID/i.test(catRaw) ? 'RFID点评卡' : '二维码点评卡';
      const cardName = String(mca.cardName || ordIt.cardName || '德育点评卡').replace(/积分卡/g, '点评卡');
      const dimStr = String(mca.dimension || ordIt.dimension || '德育-礼仪');
      const dimParts = dimStr.split(/[-－/]/);
      const d1 = (dimParts[0] || '--').trim();
      const d2 = (dimParts.slice(1).join('-') || '--').trim();
      const evalTxt = dispEval(mca.evalItem !== undefined ? mca.evalItem : ordIt.evalItem);
      const growthScore = Number(mca.growthScore || ordIt.growthScore || 2);
      const unitPrice = Number(mca.unitPrice ?? ordIt.unitPrice ?? 0);
      const applyQty = Number(mca.applyQty || mca.refundQty || 0);
      const refundAmt = Number(mca.refundAmount || (applyQty * unitPrice) || 0);
      const orderPaidAmt = order
        ? (order.mode === '直营' ? 0 : (order.items || []).reduce((s, it) => s + (Number(it.paidQty || 0) + Number(it.freeQty || 0)) * Number(it.unitPrice || 0), 0))
        : refundAmt;
      const batchNo = mca.batchNo || order?.batchNo || '--';

      const maskEl = document.createElement('div');
      maskEl.className = 'zxh-ip-mask';
      maskEl.id = 'zxh-inplace-audit-mask';
      maskEl.innerHTML = `
        <div class="zxh-ip-modal" role="dialog" aria-modal="true" aria-label="${canAudit ? '退款审核' : '退款申请详情'}">
          <div class="zxh-ip-hd">
            <h3><span>${canAudit ? '退款审核' : '退款申请详情'}</span>${ipStatusTag(mca.status)}</h3>
            <button type="button" class="zxh-ip-x" data-ip-close aria-label="关闭">×</button>
          </div>
          <div class="zxh-ip-bd">
            <div class="zxh-ip-kv">
              <div class="zxh-ip-kv-row"><span>退款申请编号</span><span><code>${esc(mca.auditNo)}</code><button type="button" class="zxh-ip-copy" data-ip-copy="${esc(mca.auditNo)}">复制</button></span></div>
              <div class="zxh-ip-kv-row"><span>关联办理记录</span><span><code>${esc(mca.orderNo || '--')}</code>${mca.orderNo ? `<button type="button" class="zxh-ip-copy" data-ip-copy="${esc(mca.orderNo)}">复制</button>` : ''}</span></div>
              <div class="zxh-ip-kv-row"><span>订单批次号</span><span><code>${esc(batchNo)}</code>${batchNo !== '--' ? `<button type="button" class="zxh-ip-copy" data-ip-copy="${esc(batchNo)}">复制</button>` : ''}</span></div>
              <div class="zxh-ip-kv-row"><span>订单当前状态</span><span>${order ? ipStatusTag(order.status) : '--'}</span></div>
              <div class="zxh-ip-kv-row"><span>学校名称</span><span>${esc(mca.schoolName || '--')}</span></div>
              <div class="zxh-ip-kv-row"><span>所属代理商</span><span>${esc(mca.agentName || '--')}</span></div>
              <div class="zxh-ip-kv-row"><span>申请人</span><span>${esc(mca.applicant || '--')}</span></div>
              <div class="zxh-ip-kv-row"><span>申请时间</span><span>${esc(mca.applyTime || '--')}</span></div>
              <div class="zxh-ip-kv-row"><span>订单实付金额</span><span class="amt-val"><b>${fmtMoneyYuan(orderPaidAmt)}</b></span></div>
              <div class="zxh-ip-kv-row"><span>申请退款金额</span><span class="amt-val"><b style="color:#01a239">${fmtMoneyYuan(refundAmt)}</b>（退回代理商预充值钱包）</span></div>
              <div class="zxh-ip-kv-row full"><span>申请退款说明</span><span>${esc(mca.reason || '--')}</span></div>
            </div>

            <div class="zxh-ip-sec">申请退款点评卡明细</div>
            <div class="zxh-ip-tbl-wrap">
              <table class="zxh-ip-tbl">
                <thead>
                  <tr>
                    <th>点评卡名称</th>
                    <th>款式</th>
                    <th>一级维度</th>
                    <th>二级维度</th>
                    <th>点评项</th>
                    <th>面值</th>
                    <th class="amt">原实付单价</th>
                    <th>申请退款张数</th>
                    <th class="amt">申请退款金额</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><b>${esc(cardName)}</b></td>
                    <td>${esc(styleLabel)}</td>
                    <td>${esc(d1)}</td>
                    <td>${esc(d2)}</td>
                    <td>${esc(evalTxt)}</td>
                    <td><span class="zxh-ip-tag ok">+${growthScore}</span></td>
                    <td class="amt">${fmtMoneyYuan(unitPrice)}</td>
                    <td>${applyQty} 张</td>
                    <td class="amt"><b>${fmtMoneyYuan(refundAmt)}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>

            ${canAudit ? `
              <div class="zxh-ip-sec">审核决策</div>
              <div class="zxh-ip-form-row">
                <label class="req">审核结果</label>
                <div class="zxh-ip-form-ctl">
                  <div class="zxh-ip-radios">
                    <label><input type="radio" name="zxh-ip-mca-dec" value="1" checked> 审核通过并退款</label>
                    <label><input type="radio" name="zxh-ip-mca-dec" value="0"> 驳回申请</label>
                  </div>
                </div>
              </div>
              <div class="zxh-ip-form-row">
                <label id="zxh-ip-mca-rmk-lbl">审核意见</label>
                <div class="zxh-ip-form-ctl">
                  <textarea class="zxh-ip-ta" id="zxh-ip-mca-rmk" rows="3" maxlength="200" placeholder="请输入审核意见（驳回申请时必填，1～200 字）"></textarea>
                  <div class="zxh-ip-err" id="zxh-ip-mca-err"></div>
                </div>
              </div>
            ` : `
              <div class="zxh-ip-sec">审核结论</div>
              <div class="zxh-ip-kv">
                <div class="zxh-ip-kv-row"><span>处理状态</span><span>${ipStatusTag(mca.status)}</span></div>
                <div class="zxh-ip-kv-row"><span>审核人</span><span>${esc(mca.auditor || '--')}</span></div>
                <div class="zxh-ip-kv-row"><span>审核/处理时间</span><span>${esc(mca.auditTime || mca.withdrawTime || '--')}</span></div>
                <div class="zxh-ip-kv-row"><span>关联退款单</span><span>${mca.refundNo ? `<code>${esc(mca.refundNo)}</code><button type="button" class="zxh-ip-copy" data-ip-copy="${esc(mca.refundNo)}">复制</button>` : '--'}</span></div>
                <div class="zxh-ip-kv-row full"><span>${mca.status === '已驳回' ? '驳回原因' : '审核意见'}</span><span>${esc(mca.auditRemark || '--')}</span></div>
              </div>
            `}
          </div>
          <div class="zxh-ip-ft">
            <button type="button" class="zxh-ip-btn" data-ip-close>${canAudit ? '取消' : '关闭'}</button>
            ${canAudit ? `<button type="button" class="zxh-ip-btn pri" data-ip-submit-mca="${esc(mca.auditNo)}">确认提交</button>` : ''}
          </div>
        </div>
      `;
      document.body.appendChild(maskEl);
    }

    function submitInPlaceMcaAudit(auditNo) {
      if (!hasOpsPermission('德育点评卡/退款审核/审核')) {
        showTopToast('当前角色暂无退款申请审核权限');
        return;
      }
      const approve = document.querySelector('input[name="zxh-ip-mca-dec"]:checked')?.value === '1';
      const rmkInput = document.getElementById('zxh-ip-mca-rmk');
      const errEl = document.getElementById('zxh-ip-mca-err');
      const remark = (rmkInput?.value || '').trim();
      if (!approve && !remark) {
        if (errEl) errEl.textContent = '请填写驳回原因';
        if (rmkInput) { rmkInput.classList.add('err'); rmkInput.focus(); }
        return;
      }

      const { hub, biz, fin, mca, order } = loadLiveMcaContext(auditNo);
      if (!mca || mca.status !== '待审核') {
        showTopToast('申请已处理');
        openInPlaceMcaModal(auditNo);
        return;
      }

      const me = currentOpsOperator();
      const ts = formatDateTime(Date.now(), true);
      const rawApplicant = String(mca.applicant || 'ag_zhou');
      const appAcctMatch = rawApplicant.match(/[（(]([^）)]+)[）)]/);
      const applicantId = mca.applicantId || (appAcctMatch ? appAcctMatch[1] : rawApplicant);

      const ordIt = (order?.items || []).find(i => i.itemId === mca.itemId) || order?.items?.[0] || {};
      const applyQty = Number(mca.applyQty || mca.refundQty || 0);
      const unitPrice = Number(mca.unitPrice ?? ordIt.unitPrice ?? 0);
      const refundAmt = Number(Number(mca.refundAmount || (applyQty * unitPrice) || 0).toFixed(2));
      const catClean = /RFID/i.test(String(mca.category || ordIt.category || '')) ? 'RFID点评卡' : '二维码点评卡';
      const modelClean = String(mca.modelName || ordIt.modelName || (catClean === 'RFID点评卡' ? 'RFID标准点评卡' : '二维码标准点评卡')).replace(/积分卡/g, '点评卡');
      const cardClean = String(mca.cardName || ordIt.cardName || '德育点评卡').replace(/积分卡/g, '点评卡');

      if (!approve) {
        const patch = { status: '已驳回', auditor: me.label || me.name, auditTime: ts, auditRemark: remark, updatedAt: ts };
        const finHit = (fin.mcaList || []).find(x => x && x.auditNo === auditNo);
        if (finHit) Object.assign(finHit, patch);
        else fin.mcaList.unshift({ ...mca, ...patch });
        if (hub?.writeFinHub) hub.writeFinHub(fin);
        else localStorage.setItem(FIN_HUB_KEY, JSON.stringify(fin));

        if (biz && Array.isArray(biz.refundAudits)) {
          const bHit = biz.refundAudits.find(x => x && x.auditNo === auditNo);
          if (bHit) Object.assign(bHit, patch);
          else biz.refundAudits.unshift({ ...mca, ...patch });
          localStorage.setItem(MC_BIZ_KEY, JSON.stringify(biz));
        }

        hub?.pushAgentAuditResultNotice?.({
          bizNo: auditNo,
          agentId: mca.agentId,
          agentName: mca.agentName,
          applicantId,
          category: '退款审核',
          title: '退款审核驳回',
          body: `退款申请单 ${auditNo}（${mca.schoolName} · ${applyQty} 张 · ${fmtMoneyYuan(refundAmt)}）已驳回，原因：${remark}`,
          targetPage: 'mcRefundApply',
        });

        writeOpsAuditLog(
          '退款申请审核驳回',
          `退款申请 ${auditNo}`,
          auditNo,
          `审核代理商「${mca.agentName}」退款申请 ${auditNo}（办理记录 ${mca.orderNo}，学校：${mca.schoolName}）：审核驳回，释放锁定可退张数 ${applyQty} 张。审核意见：${remark}。`
        );
        recordTodoAndTimeoutHandled(
          auditNo,
          '退款审核',
          `已驳回退款申请 ${auditNo}`,
          `${mca.schoolName}（${mca.agentName}）· 驳回原因：${remark}`,
          'moralCard.refundAudit',
          { openAuditNo: auditNo }
        );
        closeInPlaceModal();
        broadcastTopAuditCompleted('MCA', auditNo);
        showTopToast(`已驳回退款申请 ${auditNo}`);
        return;
      }

      // 审核通过并退款
      if (order && ordIt) {
        const maxRem = Math.max(0, Number(ordIt.paidQty || 0) + Number(ordIt.freeQty || 0) - Number(ordIt.refundQty || 0));
        if (applyQty > maxRem) {
          showTopToast('退款金额或可退张数不符，请驳回后由代理商重新发起');
          return;
        }
      }

      const refundNo = genDocNo('MCR');
      const walletTxNo = genDocNo('WL');

      if (order) {
        const prevSt = order.status;
        if (ordIt) {
          const itemTot = Number(ordIt.paidQty || 0) + Number(ordIt.freeQty || 0);
          ordIt.freeQty = 0;
          ordIt.paidQty = itemTot;
          ordIt.refundQty = Math.min(itemTot, Number(ordIt.refundQty || 0) + applyQty);
        }
        if (['生产中', '已发货'].includes(prevSt)) {
          order.voidReason = 'PRESALE_DESTROY';
          order.voidCount = (order.items || []).reduce((s, it) => s + Number(it.refundQty || 0), 0);
        }
        const allExhausted = (order.items || []).every(it => (Number(it.paidQty || 0) + Number(it.freeQty || 0)) - Number(it.refundQty || 0) <= 0);
        if (allExhausted) {
          order.status = '已取消';
          order.cancelActor = 'OPS';
          order.cancelTime = ts;
          order.cancelReason = mca.reason || '代理商申请退款全数退完';
          order.excludedFromStats = false;
        }
      }

      const patch = {
        status: '已通过',
        auditor: me.label || me.name,
        auditTime: ts,
        auditRemark: remark,
        refundNo,
        walletTxNo,
        updatedAt: ts,
      };
      const mcrRecord = {
        refundNo,
        orderNo: mca.orderNo,
        mpNo: mca.mpNo || order?.mpNo || '',
        batchNo: mca.batchNo || order?.batchNo || '',
        auditNo,
        applicant: mca.applicant || '',
        schoolName: mca.schoolName,
        mode: '代理',
        agentId: mca.agentId,
        agentName: mca.agentName,
        categories: [catClean],
        refundQty: applyQty,
        refundAmount: refundAmt,
        channel: '代理商预充值钱包',
        walletTxNo,
        refundType: '代理商申请退款',
        countingRule: '保留统计计数',
        status: '退款成功',
        operator: me.label || me.name,
        createdAt: ts,
        okAt: ts,
        reason: mca.reason || '',
        items: [{
          category: catClean,
          modelName: modelClean,
          cardName: cardClean,
          dimension: mca.dimension || ordIt.dimension || '德育-礼仪',
          evalItem: dispEval(mca.evalItem !== undefined ? mca.evalItem : ordIt.evalItem),
          growthScore: Number(mca.growthScore || ordIt.growthScore || 2),
          unitPrice,
          paidQty: applyQty,
          freeQty: 0,
          qty: applyQty,
        }],
      };

      const finHit = (fin.mcaList || []).find(x => x && x.auditNo === auditNo);
      if (finHit) Object.assign(finHit, patch);
      else fin.mcaList.unshift({ ...mca, ...patch });
      fin.mcrList.unshift(mcrRecord);
      fin.wlList.unshift({
        wlNo: walletTxNo,
        txNo: walletTxNo,
        agentId: mca.agentId,
        agentName: mca.agentName,
        type: '退款退回',
        bizType: '点评卡退款退回',
        direction: 'IN',
        amount: refundAmt,
        relNo: refundNo,
        refundNo,
        orderNo: mca.orderNo,
        mpNo: mca.mpNo || order?.mpNo || '',
        operator: me.label || me.name,
        createdAt: ts,
        time: ts,
        remark: `代理商申请退款审核通过退回钱包 · ${mca.schoolName}（${applyQty}张）`,
      });
      if (hub?.writeFinHub) hub.writeFinHub(fin);
      else localStorage.setItem(FIN_HUB_KEY, JSON.stringify(fin));

      if (biz) {
        biz.refundAudits = Array.isArray(biz.refundAudits) ? biz.refundAudits : [];
        const bHit = biz.refundAudits.find(x => x && x.auditNo === auditNo);
        if (bHit) Object.assign(bHit, patch);
        else biz.refundAudits.unshift({ ...mca, ...patch });
        biz.refunds = Array.isArray(biz.refunds) ? biz.refunds : [];
        biz.refunds.unshift(mcrRecord);
        biz.ledgers = Array.isArray(biz.ledgers) ? biz.ledgers : [];
        biz.ledgers.push({
          txNo: walletTxNo,
          wlNo: walletTxNo,
          agentId: mca.agentId,
          type: '退款退回',
          bizType: '点评卡退款退回',
          amount: refundAmt,
          time: ts,
          orderNo: mca.orderNo,
          mpNo: mca.mpNo || order?.mpNo || '',
          refundNo,
          refNo: refundNo,
          summary: `代理商申请退款审核通过退回钱包 · ${mca.schoolName}（${applyQty}张）`,
          operator: me.label || me.name,
        });
        localStorage.setItem(MC_BIZ_KEY, JSON.stringify(biz));
      }

      // 同步 MP_HUB 内对应 DK 的退款张数/状态
      if (order?.mpNo && hub?.readMpHub && hub?.writeMpHub) {
        const mpHub = hub.readMpHub();
        const mpHit = (mpHub.mps || []).find(m => m && m.mpNo === order.mpNo);
        if (mpHit && Array.isArray(mpHit.dkList)) {
          const dkHit = mpHit.dkList.find(d => d && (d.dkNo === order.orderNo || d.orderNo === order.orderNo));
          if (dkHit) {
            dkHit.refundedQty = Number(ordIt.refundQty || applyQty);
            dkHit.refundedAmount = Number((Number(dkHit.refundedAmount || 0) + refundAmt).toFixed(2));
            if (order.status === '已取消') dkHit.status = '已取消';
          }
          if (mpHit.dkList.every(d => d.status === '已取消')) mpHit.status = '已取消';
          hub.writeMpHub(mpHub);
        }
      }

      hub?.pushAgentAuditResultNotice?.({
        bizNo: auditNo,
        agentId: mca.agentId,
        agentName: mca.agentName,
        applicantId,
        category: '退款审核',
        title: '退款审核通过',
        body: `退款申请单 ${auditNo}（${mca.schoolName} · ${applyQty} 张）已审核通过，${fmtMoneyYuan(refundAmt)} 已退回预充值钱包（退款单 ${refundNo}）。`,
        targetPage: 'mcRefundApply',
      });

      writeOpsAuditLog(
        '退款申请审核通过',
        `退款申请 ${auditNo}`,
        auditNo,
        `审核代理商「${mca.agentName}」退款申请 ${auditNo}（办理记录 ${mca.orderNo}，学校：${mca.schoolName}）：审核通过，退卡 ${applyQty} 张，退回 ${fmtMoneyYuan(refundAmt)} 至代理商预充值钱包，生成退款单 ${refundNo} 与钱包流水 ${walletTxNo}，批量销毁未交付卡号 ${applyQty} 张（标为售前退单销毁）。审核意见：${remark || '同意退款'}。`
      );
      recordTodoAndTimeoutHandled(
        auditNo,
        '退款审核',
        `已通过退款申请 ${auditNo}`,
        `已生成退款单 ${refundNo}，退回「${mca.agentName}」预充值钱包 ${fmtMoneyYuan(refundAmt)}`,
        'moralCard.refundAudit',
        { openAuditNo: auditNo }
      );
      closeInPlaceModal();
      broadcastTopAuditCompleted('MCA', auditNo);
      showTopToast(`审核通过：已生成退款单 ${refundNo} 并退回代理商预充值钱包`);
    }

    // ==================== 原地弹窗 2：《线下充值审核》（WRA...，严禁跳转切换底层页面） ====================
    function loadLiveWraContext(appNo) {
      const hub = window.ZXHMoralCrossHub;
      let biz = null;
      try { biz = JSON.parse(localStorage.getItem(MC_BIZ_KEY) || 'null'); } catch {}
      const fin = hub?.readFinHub ? hub.readFinHub() : (JSON.parse(localStorage.getItem(FIN_HUB_KEY) || 'null') || { mcaList: [], mcrList: [], wlList: [], wraList: [], wpList: [] });
      const fromFin = (fin.wraList || []).find(x => x && x.appNo === appNo);
      const fromBiz = (biz?.rechargeApps || []).find(x => x && x.appNo === appNo);
      let wra = null;
      if (fromFin && fromBiz) {
        wra = (fromFin.status !== '待审核' && fromBiz.status === '待审核') ? { ...fromBiz, ...fromFin }
          : (fromBiz.status !== '待审核' && fromFin.status === '待审核') ? { ...fromFin, ...fromBiz }
          : { ...fromBiz, ...fromFin };
      } else {
        wra = fromFin || fromBiz ? { ...(fromFin || fromBiz) } : null;
      }
      let curBalance = 0;
      if (wra) {
        const seenTx = new Set();
        const addSigned = (txNo, amt, dir, type) => {
          const key = txNo || `${amt}-${type}-${Math.random()}`;
          if (txNo && seenTx.has(key)) return;
          if (txNo) seenTx.add(key);
          const n = Number(amt || 0);
          if (dir === 'OUT' || type === '消费' || type === '提现' || n < 0) curBalance -= Math.abs(n);
          else curBalance += Math.abs(n);
        };
        (biz?.ledgers || []).filter(l => l && l.agentId === wra.agentId).forEach(l => {
          const isNeg = l.type === '消费' || l.type === '提现' || Number(l.amount) < 0;
          addSigned(l.wlNo || l.txNo, l.amount, isNeg ? 'OUT' : 'IN', l.type);
        });
        (fin?.wlList || []).filter(l => l && l.agentId === wra.agentId).forEach(l => {
          addSigned(l.wlNo || l.txNo, l.amount, l.direction, l.type);
        });
        curBalance = Number(curBalance.toFixed(2));
      }
      return { hub, biz, fin, wra, curBalance };
    }

    function checkGlobalBankSerialCredited(bankSerial, ignoreAppNo, biz, fin) {
      const s = String(bankSerial || '').trim().toUpperCase();
      if (!s) return false;
      if ((biz?.ledgers || []).some(l => String(l.bankSerial || '').trim().toUpperCase() === s)) return true;
      if ((fin?.wlList || []).some(l => String(l.bankSerial || '').trim().toUpperCase() === s)) return true;
      if ((biz?.rechargeApps || []).some(a => a && a.appNo !== ignoreAppNo && a.status === '已入账' && String(a.bankSerial || '').trim().toUpperCase() === s)) return true;
      if ((fin?.wraList || []).some(a => a && a.appNo !== ignoreAppNo && a.status === '已入账' && String(a.bankSerial || '').trim().toUpperCase() === s)) return true;
      if ((fin?.wpList || []).some(w => w && w.creditedWlNo && String(w.bankSerial || '').trim().toUpperCase() === s)) return true;
      return false;
    }

    function openInPlaceWraModal(appNo) {
      const { wra, curBalance } = loadLiveWraContext(appNo);
      if (!wra) {
        showTopToast('未找到该线下充值申请记录：' + appNo);
        return;
      }
      closeDrawer();
      closeInPlaceModal();

      const me = currentOpsOperator();
      const canAudit = wra.status === '待审核' && hasOpsPermission('财务结算/代理商结算明细/充值审核');
      if (canAudit) {
        activeInPlaceClaimId = 'MC-WRA-' + appNo;
        setClaim(activeInPlaceClaimId, me);
      }

      const bankName = wra.payerBankName || String(wra.payerBank || '').split(' ')[0] || '--';
      const acctNo = wra.payerAccountNo != null && wra.payerAccountNo !== ''
        ? String(wra.payerAccountNo)
        : (String(wra.payerBank || '').split(' ').slice(1).join('') || '--');
      const arrivalDate = wra.arrivalDate || (wra.arrivalTime || wra.submitTime || '').slice(0, 10) || '--';
      const voucherSrc = wra.voucherUrl || makeFallbackReceiptSvg(wra.payerName || wra.agentName, wra.amount, wra.bankSerial, arrivalDate);

      const maskEl = document.createElement('div');
      maskEl.className = 'zxh-ip-mask';
      maskEl.id = 'zxh-inplace-audit-mask';
      maskEl.innerHTML = `
        <div class="zxh-ip-modal" role="dialog" aria-modal="true" aria-label="${canAudit ? '线下充值审核' : '线下充值申请详情'}">
          <div class="zxh-ip-hd">
            <h3><span>${canAudit ? '线下充值审核' : '线下充值申请详情'}</span>${ipStatusTag(wra.status)}</h3>
            <button type="button" class="zxh-ip-x" data-ip-close aria-label="关闭">×</button>
          </div>
          <div class="zxh-ip-bd">
            <div class="zxh-ip-kv">
              <div class="zxh-ip-kv-row"><span>充值申请编号</span><span><code>${esc(wra.appNo)}</code><button type="button" class="zxh-ip-copy" data-ip-copy="${esc(wra.appNo)}">复制</button></span></div>
              <div class="zxh-ip-kv-row"><span>代理商名称</span><span><b>${esc(wra.agentName || '--')}</b></span></div>
              <div class="zxh-ip-kv-row"><span>打款方式</span><span>${esc(wra.payMethod || '公对公')}</span></div>
              <div class="zxh-ip-kv-row"><span>实际到账日期</span><span>${esc(arrivalDate)}</span></div>
              <div class="zxh-ip-kv-row"><span>申请充值金额</span><span class="amt-val"><b style="color:#01a239">+${fmtMoneyYuan(wra.amount)}</b></span></div>
              <div class="zxh-ip-kv-row"><span>当前钱包可用余额</span><span class="amt-val"><b>${fmtMoneyYuan(curBalance)}</b></span></div>
              <div class="zxh-ip-kv-row"><span>付款户名</span><span>${esc(wra.payerName || '--')}</span></div>
              <div class="zxh-ip-kv-row"><span>付款开户行</span><span>${esc(bankName)}</span></div>
              <div class="zxh-ip-kv-row"><span>付款账号</span><span><code>${esc(acctNo)}</code></span></div>
              <div class="zxh-ip-kv-row"><span>银行流水号</span><span><code>${esc(wra.bankSerial || '--')}</code>${wra.bankSerial ? `<button type="button" class="zxh-ip-copy" data-ip-copy="${esc(wra.bankSerial)}">复制</button>` : ''}</span></div>
              <div class="zxh-ip-kv-row"><span>提交人 / 时间</span><span>${esc(wra.applicant || wra.submitter || '代理商')} · ${esc(wra.submitTime || wra.applyTime || '--')}</span></div>
              <div class="zxh-ip-kv-row"><span>申请备注</span><span>${esc(wra.remark || '--')}</span></div>
            </div>

            <div class="zxh-ip-sec">银行回单凭证预览</div>
            <div style="text-align:center;padding:10px;background:#f8fafc;border:1px solid #e5e8ef;border-radius:8px;margin-bottom:12px">
              <img src="${esc(voucherSrc)}" alt="银行打款电子回单" style="max-width:100%;max-height:210px;border-radius:6px;display:inline-block">
              <div style="margin-top:6px"><a href="${esc(voucherSrc)}" download="${esc(wra.appNo)}_银行回单凭证.svg" style="font-size:12px;color:#01a239">下载回单原件</a></div>
            </div>

            ${canAudit ? `
              <div class="zxh-ip-sec">审核决策</div>
              <div class="zxh-ip-form-row">
                <label class="req">审核结果</label>
                <div class="zxh-ip-form-ctl">
                  <div class="zxh-ip-radios">
                    <label><input type="radio" name="zxh-ip-wra-dec" value="1" checked> 审核通过并入账</label>
                    <label><input type="radio" name="zxh-ip-wra-dec" value="0"> 驳回申请</label>
                  </div>
                </div>
              </div>
              <div class="zxh-ip-form-row">
                <label>审核意见</label>
                <div class="zxh-ip-form-ctl">
                  <textarea class="zxh-ip-ta" id="zxh-ip-wra-rmk" rows="3" maxlength="200" placeholder="请输入审核意见（驳回申请时必填，1～200 字）"></textarea>
                  <div class="zxh-ip-err" id="zxh-ip-wra-err"></div>
                </div>
              </div>
            ` : `
              <div class="zxh-ip-sec">审核结论</div>
              <div class="zxh-ip-kv">
                <div class="zxh-ip-kv-row"><span>审核状态</span><span>${ipStatusTag(wra.status)}</span></div>
                <div class="zxh-ip-kv-row"><span>审核人</span><span>${esc(wra.auditor || '--')}</span></div>
                <div class="zxh-ip-kv-row"><span>审核/处理时间</span><span>${esc(wra.auditTime || wra.withdrawTime || '--')}</span></div>
                <div class="zxh-ip-kv-row"><span>关联钱包流水</span><span>${(wra.walletTxNo || wra.creditedWlNo) ? `<code>${esc(wra.walletTxNo || wra.creditedWlNo)}</code><button type="button" class="zxh-ip-copy" data-ip-copy="${esc(wra.walletTxNo || wra.creditedWlNo)}">复制</button>` : '--'}</span></div>
                <div class="zxh-ip-kv-row full"><span>${wra.status === '已驳回' ? '驳回原因' : '审核意见'}</span><span>${esc(wra.auditRemark || '--')}</span></div>
              </div>
            `}
          </div>
          <div class="zxh-ip-ft">
            <button type="button" class="zxh-ip-btn" data-ip-close>${canAudit ? '取消' : '关闭'}</button>
            ${canAudit ? `<button type="button" class="zxh-ip-btn pri" data-ip-submit-wra="${esc(wra.appNo)}">确认提交</button>` : ''}
          </div>
        </div>
      `;
      document.body.appendChild(maskEl);
    }

    function submitInPlaceWraAudit(appNo) {
      if (!hasOpsPermission('财务结算/代理商结算明细/充值审核')) {
        showTopToast('当前角色暂无充值审核权限');
        return;
      }
      const approve = document.querySelector('input[name="zxh-ip-wra-dec"]:checked')?.value === '1';
      const rmkInput = document.getElementById('zxh-ip-wra-rmk');
      const errEl = document.getElementById('zxh-ip-wra-err');
      const remark = (rmkInput?.value || '').trim();
      if (!approve && !remark) {
        if (errEl) errEl.textContent = '请填写驳回原因';
        if (rmkInput) { rmkInput.classList.add('err'); rmkInput.focus(); }
        return;
      }

      const { hub, biz, fin, wra } = loadLiveWraContext(appNo);
      if (!wra || wra.status !== '待审核') {
        showTopToast('申请已处理');
        openInPlaceWraModal(appNo);
        return;
      }

      if (approve && checkGlobalBankSerialCredited(wra.bankSerial, appNo, biz, fin)) {
        if (errEl) errEl.textContent = '该笔打款已入账（银行流水号重复），禁止重复入账';
        showTopToast('该笔打款已入账');
        return;
      }

      const me = currentOpsOperator();
      const ts = formatDateTime(Date.now(), true);
      const amt = Number(Number(wra.amount || 0).toFixed(2));
      const rawApplicant = String(wra.applicant || wra.submitter || 'ag_zhou');
      const appAcctMatch = rawApplicant.match(/[（(]([^）)]+)[）)]/);
      const applicantId = wra.applicantId || (appAcctMatch ? appAcctMatch[1] : rawApplicant);

      if (!approve) {
        const patch = { status: '已驳回', auditor: me.label || me.name, auditTime: ts, auditRemark: remark, updatedAt: ts };
        const finHit = (fin.wraList || []).find(x => x && x.appNo === appNo);
        if (finHit) Object.assign(finHit, patch);
        else fin.wraList.unshift({ ...wra, ...patch });
        if (hub?.writeFinHub) hub.writeFinHub(fin);
        else localStorage.setItem(FIN_HUB_KEY, JSON.stringify(fin));

        if (biz && Array.isArray(biz.rechargeApps)) {
          const bHit = biz.rechargeApps.find(x => x && x.appNo === appNo);
          if (bHit) Object.assign(bHit, patch);
          else biz.rechargeApps.unshift({ ...wra, ...patch });
          localStorage.setItem(MC_BIZ_KEY, JSON.stringify(biz));
        }

        hub?.pushAgentAuditResultNotice?.({
          bizNo: appNo,
          agentId: wra.agentId,
          agentName: wra.agentName,
          applicantId,
          category: '钱包充值',
          title: '线下充值审核驳回',
          body: `线下充值申请单 ${appNo}（申请金额 ${fmtMoneyYuan(amt)}）已驳回，原因：${remark}`,
          targetPage: 'moralCard.wallet',
        });

        writeOpsAuditLog(
          '线下充值审核驳回',
          `充值申请 ${appNo}`,
          appNo,
          `审核代理商「${wra.agentName}」线下充值申请 ${appNo}（打款方式：${wra.payMethod || '公对公'}，银行流水号：${wra.bankSerial || '--'}，申请金额 ${fmtMoneyYuan(amt)}）：审核驳回。审核意见：${remark}。`
        );
        recordTodoAndTimeoutHandled(
          appNo,
          '充值审核',
          `已驳回线下充值申请 ${appNo}`,
          `${wra.agentName} · 驳回原因：${remark}（钱包余额未变动）`,
          'adminTrade.agentSettle',
          { slView: 'rechargeAudit', openAppNo: appNo }
        );
        closeInPlaceModal();
        broadcastTopAuditCompleted('WRA', appNo);
        showTopToast(`已驳回线下充值申请 ${appNo}`);
        return;
      }

      const wlNo = genDocNo('WL');
      const patch = {
        status: '已入账',
        auditor: me.label || me.name,
        auditTime: ts,
        auditRemark: remark,
        walletTxNo: wlNo,
        creditedWlNo: wlNo,
        updatedAt: ts,
      };
      const finHit = (fin.wraList || []).find(x => x && x.appNo === appNo);
      if (finHit) Object.assign(finHit, patch);
      else fin.wraList.unshift({ ...wra, ...patch });

      fin.wlList.unshift({
        wlNo,
        txNo: wlNo,
        agentId: wra.agentId,
        agentName: wra.agentName,
        type: '充值',
        bizType: '线下充值入账',
        direction: 'IN',
        amount: amt,
        relNo: appNo,
        bankSerial: wra.bankSerial || '',
        payerName: wra.payerName || '',
        payerBankName: wra.payerBankName || '',
        payerAccountNo: wra.payerAccountNo != null ? String(wra.payerAccountNo) : '',
        voucherUrl: wra.voucherUrl || '',
        operator: me.label || me.name,
        createdAt: ts,
        time: ts,
        remark: `线下充值申请审核通过入账（${appNo}）`,
      });
      if (hub?.writeFinHub) hub.writeFinHub(fin);
      else localStorage.setItem(FIN_HUB_KEY, JSON.stringify(fin));

      if (biz) {
        biz.rechargeApps = Array.isArray(biz.rechargeApps) ? biz.rechargeApps : [];
        const bHit = biz.rechargeApps.find(x => x && x.appNo === appNo);
        if (bHit) Object.assign(bHit, patch);
        else biz.rechargeApps.unshift({ ...wra, ...patch });
        biz.ledgers = Array.isArray(biz.ledgers) ? biz.ledgers : [];
        biz.ledgers.push({
          txNo: wlNo,
          wlNo,
          agentId: wra.agentId,
          type: '充值',
          bizType: '线下充值入账',
          amount: amt,
          time: ts,
          payMethod: wra.payMethod,
          payerName: wra.payerName,
          payerBankName: wra.payerBankName || '',
          payerAccountNo: wra.payerAccountNo != null ? String(wra.payerAccountNo) : '',
          payerBank: wra.payerBank || [wra.payerBankName, wra.payerAccountNo].filter(Boolean).join(' '),
          bankSerial: wra.bankSerial,
          voucherUrl: wra.voucherUrl,
          refNo: appNo,
          summary: `${wra.payMethod || '线下打款'}充值申请审核入账（${appNo}）`,
          operator: me.label || me.name,
        });
        localStorage.setItem(MC_BIZ_KEY, JSON.stringify(biz));
      }

      hub?.pushAgentAuditResultNotice?.({
        bizNo: appNo,
        agentId: wra.agentId,
        agentName: wra.agentName,
        applicantId,
        category: '钱包充值',
        title: '线下充值审核通过',
        body: `线下充值申请单 ${appNo} 已审核通过，${fmtMoneyYuan(amt)} 已入账预充值钱包（流水 ${wlNo}）。`,
        targetPage: 'moralCard.wallet',
      });

      writeOpsAuditLog(
        '线下充值审核通过',
        `充值申请 ${appNo}`,
        appNo,
        `审核代理商「${wra.agentName}」线下充值申请 ${appNo}（打款方式：${wra.payMethod || '公对公'}，银行流水号：${wra.bankSerial || '--'}，申请金额 ${fmtMoneyYuan(amt)}）：审核通过并入账，生成钱包流水 ${wlNo}。审核意见：${remark || '核对回单无误，准予入账'}。`
      );
      recordTodoAndTimeoutHandled(
        appNo,
        '充值审核',
        `已通过线下充值申请 ${appNo}`,
        `已向「${wra.agentName}」预充值钱包入账 ${fmtMoneyYuan(amt)}（流水 ${wlNo}）`,
        'adminTrade.agentSettle',
        { slView: 'rechargeAudit', openAppNo: appNo }
      );
      closeInPlaceModal();
      broadcastTopAuditCompleted('WRA', appNo);
      showTopToast(`审核通过：已向「${wra.agentName}」钱包入账 ${fmtMoneyYuan(amt)}`);
    }

    function resolveInPlaceBizTarget(bizNo, params) {
      const mcaNo = (params && params.openAuditNo) || (/^MCA/i.test(String(bizNo || '')) ? String(bizNo) : '');
      if (mcaNo) return { kind: 'MCA', no: mcaNo };
      const wraNo = (params && params.openAppNo) || (/^WRA/i.test(String(bizNo || '')) ? String(bizNo) : '');
      if (wraNo) return { kind: 'WRA', no: wraNo };
      return null;
    }

    function handleTodoClick(todoEl) {
      const todoId = todoEl.dataset.todoId;
      const pageId = todoEl.dataset.todoGo;
      const bizNo = todoEl.dataset.todoBiz || '';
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

      // 铁律：退款待审核（MCA...）与线下充值待审核（WRA...）直接在当前页面原地弹出审核弹窗，严禁跳转切换底层菜单/页签！
      const inPlace = resolveInPlaceBizTarget(bizNo, params);
      if (inPlace) {
        if (inPlace.kind === 'MCA') openInPlaceMcaModal(inPlace.no);
        else openInPlaceWraModal(inPlace.no);
        return;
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
      // 铁律：超时提醒消息中的 MCA... 与 WRA... 点击原地打开对应审核弹窗，严禁跳转切换底层菜单/页签！
      const inPlace = resolveInPlaceBizTarget(target.timeoutBizNo || target.bizNo || '', target.targetParams || {});
      if (inPlace) {
        if (inPlace.kind === 'MCA') openInPlaceMcaModal(inPlace.no);
        else openInPlaceWraModal(inPlace.no);
        return;
      }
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
          handleTodoClick(todoItem);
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
      if (e.target.matches('[data-todo-category]')) {
        todoCategory = e.target.value;
        renderDrawer();
      } else if (e.target.matches('[data-notify-category]')) {
        notifyCategory = e.target.value;
        renderDrawer();
      } else if (e.target.matches('[data-notify-days]')) {
        notifyDays = e.target.value;
        renderDrawer();
      }
    });

    document.addEventListener('click', e => {
      const ipMask = document.getElementById('zxh-inplace-audit-mask');
      if (!ipMask) return;
      if (e.target === ipMask || e.target.closest('[data-ip-close]')) {
        closeInPlaceModal();
        return;
      }
      const copyBtn = e.target.closest('[data-ip-copy]');
      if (copyBtn) {
        const txt = copyBtn.dataset.ipCopy || '';
        navigator.clipboard?.writeText(txt).catch(() => {});
        showTopToast('已复制：' + txt);
        return;
      }
      const mcaBtn = e.target.closest('[data-ip-submit-mca]');
      if (mcaBtn) {
        submitInPlaceMcaAudit(mcaBtn.dataset.ipSubmitMca);
        return;
      }
      const wraBtn = e.target.closest('[data-ip-submit-wra]');
      if (wraBtn) {
        submitInPlaceWraAudit(wraBtn.dataset.ipSubmitWra);
      }
    });

    document.addEventListener('input', e => {
      if (e.target.id === 'zxh-ip-mca-rmk') {
        e.target.classList.remove('err');
        const err = document.getElementById('zxh-ip-mca-err');
        if (err && e.target.value.trim()) err.textContent = '';
      } else if (e.target.id === 'zxh-ip-wra-rmk') {
        e.target.classList.remove('err');
        const err = document.getElementById('zxh-ip-wra-err');
        if (err && e.target.value.trim()) err.textContent = '';
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (document.getElementById('zxh-inplace-audit-mask')) {
          e.preventDefault();
          closeInPlaceModal();
          return;
        }
        if (activeDrawer) {
          e.preventDefault();
          closeDrawer();
        }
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

    window.OpsTodoNotify.openInPlaceMcaModal = openInPlaceMcaModal;
    window.OpsTodoNotify.openInPlaceWraModal = openInPlaceWraModal;
    window.OpsTodoNotify.openDrawer = openDrawer;
    window.OpsTodoNotify.simulateColleagueClaim = () => {
      const first = allPendingTodos(state)[0];
      if (!first) { showTopToast('当前暂无待处理事项'); return; }
      const me = currentOpsOperator();
      const colleague = OPS_ACCOUNTS.find(x => x.id !== me.id) || OPS_ACCOUNTS[1];
      setClaim(first.id, colleague);
      if (activeDrawer !== 'todo') openDrawer('todo');
      else renderDrawer();
      showTopToast(`已模拟同事「${colleague.name}」正在处理首条待办`);
    };
    window.OpsTodoNotify.clearAllClaims = () => {
      try { localStorage.removeItem(CLAIM_KEY); } catch {}
      if (activeDrawer === 'todo') renderDrawer();
      showTopToast('已清除全部待办处理中标记');
    };
    window.OpsTodoNotify.simulateOverdueAudit = () => {
      const overdueTs = formatDateTime(Date.now() - 4 * DAY_MS, true);
      let touched = 0;
      try {
        const biz = JSON.parse(localStorage.getItem(MC_BIZ_KEY) || 'null');
        if (biz) {
          const hitMca = (biz.refundAudits || []).find(a => a && a.status === '待审核');
          if (hitMca) { hitMca.applyTime = overdueTs; touched++; }
          const hitWra = (biz.rechargeApps || []).find(a => a && a.status === '待审核');
          if (hitWra) { hitWra.submitTime = overdueTs; hitWra.applyTime = overdueTs; touched++; }
          localStorage.setItem(MC_BIZ_KEY, JSON.stringify(biz));
        }
        const hub = window.ZXHMoralCrossHub;
        const fin = hub?.readFinHub ? hub.readFinHub() : null;
        if (fin) {
          const fm = (fin.mcaList || []).find(a => a && a.status === '待审核');
          if (fm) { fm.applyTime = overdueTs; touched++; }
          const fw = (fin.wraList || []).find(a => a && a.status === '待审核');
          if (fw) { fw.submitTime = overdueTs; fw.applyTime = overdueTs; touched++; }
          if (hub?.writeFinHub) hub.writeFinHub(fin);
        }
      } catch {}
      state = loadState();
      allPendingTodos(state);
      updateTopBadges();
      openDrawer('notify');
      showTopToast(touched ? '已模拟待审 MCA / WRA 超 1 个工作日，点击消息即可原地弹窗审核（不切页）' : '当前无待审核 MCA / WRA 单据，已打开消息通知抽屉');
    };
  }

  window.OpsTodoNotify = { mount };
})();

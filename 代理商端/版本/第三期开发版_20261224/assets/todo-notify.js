/* 2.6 待办与消息通知（代理商端）：
   - 顶栏常驻入口：待办（红色待处理数字角标，>99 显示 99+，0 隐藏）+ 消息通知铃铛（保留期内有未读显示红点）
   - 待办抽屉（420px）：待处理 N / 我已处理（页签不显示数量），仅「确认下单」一类（代理学校最早一单待生产满 7 天列入），无类别筛选、不标超时、无下一条待办；
     支持软认领（zxh_todo_claim_v1，10 分钟自动失效，30 秒自动刷新，同事处理中弹窗确认）、就地打开「确认下单」弹窗、确认后双向同步办理统计与操作日志；
     点「我已处理」就地滑出 640px 右侧批次订单详情抽屉
   - 消息通知抽屉（420px）：未读 N / 已读 / 全部消息；全部类别 / 合作申请 / 学校入库申请 / 退款申请 / 提现 / 反馈回复；近 7 / 30 / 180 天；180 天保留期；
     通知行仅展示标题、正文与时间（yyyy-MM-dd HH:mm），不显示申请人与短信标签；点任意通知标为已读、关闭消息抽屉并就地滑出 640px 右侧对应单据详情抽屉
*/
(() => {
  'use strict';

  const STORAGE_KEY = 'zxh-agent-todo-notify-v2';
  const CLAIM_KEY = 'zxh_todo_claim_v1';
  const TODO_SYNC_KEY = 'zxh_agent_todo_confirmed_v1';
  const RA_KEY = 'zxh_refund_apply_v1';
  const WD_KEY = 'zxh_agent_withdraw_v1';
  const FB_STORAGE_KEY = 'zxh-feedback-v8';
  const OPLOG_KEY = 'zxh-unified-oplog-agent';
  const AGENT_BIZ_KEY = 'zxh_phase2_agent_moral_wallet_v4';
  const PERM_MIRROR_KEY = 'zxh_phase2_agent_perm_mirror_v5';
  const ACTIVE_IDENTITY_KEY = 'zxh_phase2_active_identity_v5';
  const SHARED_NOTICES_KEY = 'zxh_agent_shared_notices_v5';

  // 自愈旧版权限镜像：确保外层与非 channel 子页首次加载时，内置有效合同已包含 v0.5 默认授权项（发货默认关闭）
  (function healPoisonedPermMirrorV05() {
    try {
      const raw = localStorage.getItem(PERM_MIRROR_KEY);
      if (!raw) return;
      const mirror = JSON.parse(raw);
      if (!mirror || typeof mirror !== 'object' || Number(mirror.version) >= 6 || !mirror.agents) return;
      const v05Defaults = [
        'AGENT_PROFILE_VIEW', 'AGENT_ADDRESS_MANAGE', 'SCHOOL_MORAL_CARD_PKG',
        'MC_PRICE_VIEW',
        'MC_STAT_VIEW', 'MC_STAT_PAY', 'MC_STAT_CONFIRM', 'MC_STAT_CANCEL', 'MC_STAT_EXPORT',
        'MC_ORDER_VIEW', 'MC_ORDER_EXPORT', 'MC_ORDER_CANCEL', 'MC_REFUND_APPLY',
        'MC_REFUND_VIEW', 'MC_REFUND_EXPORT',
        'MC_REFUND_APPLY_VIEW', 'MC_REFUND_WITHDRAW', 'MC_REFUND_APPLY_EXPORT',
        'SETTLEMENT_VIEW', 'WALLET_RECHARGE', 'WALLET_OFFLINE_APP_OP', 'SETTLEMENT_EXPORT',
      ];
      Object.values(mirror.agents).forEach(ag => {
        if (!ag || !ag.canViewPortal || !Array.isArray(ag.contractFeatureIds) || !ag.contractFeatureIds.includes('SCHOOL_VIEW')) return;
        ag.contractFeatureIds = Array.from(new Set([...ag.contractFeatureIds, ...v05Defaults])).filter(id => id !== 'WALLET_VIEW');
        const owner = ag.members?.[''];
        if (owner && owner.isOwner) {
          owner.roleFeatureIds = Array.from(new Set([...(owner.roleFeatureIds || []), ...v05Defaults])).filter(id => id !== 'WALLET_VIEW');
          owner.effectiveFeatureIds = [...ag.contractFeatureIds];
        }
        const lin = ag.members?.['agent-user-hangzhou-lin'];
        if (lin) {
          lin.roleFeatureIds = Array.from(new Set([...(lin.roleFeatureIds || []), ...v05Defaults])).filter(id => id !== 'WALLET_VIEW');
          lin.effectiveFeatureIds = ag.contractFeatureIds.filter(id => lin.roleFeatureIds.includes(id));
        }
        const svc = ag.members?.['agent-user-hangzhou-demo'];
        if (svc) {
          const svcDefaults = ['AGENT_PROFILE_VIEW', 'MC_PRICE_VIEW', 'MC_STAT_VIEW', 'MC_ORDER_VIEW', 'MC_REFUND_VIEW', 'MC_REFUND_APPLY_VIEW', 'SETTLEMENT_VIEW'];
          svc.roleFeatureIds = Array.from(new Set([...(svc.roleFeatureIds || []), ...svcDefaults])).filter(id => id !== 'WALLET_VIEW');
          svc.effectiveFeatureIds = ag.contractFeatureIds.filter(id => svc.roleFeatureIds.includes(id));
        }
      });
      mirror.version = 6;
      localStorage.setItem(PERM_MIRROR_KEY, JSON.stringify(mirror));
    } catch {}
  })();

  const CLAIM_TTL = 10 * 60 * 1000;
  const RETENTION_DAYS = 180;
  const TODO_DONE_DAYS = 7;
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

  function formatMonthDayHM(ms) {
    const d = new Date(ms);
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function hoursAgo(h) { return Date.now() - Math.round(h * 3600 * 1000); }

  function daysAgo(days, hour = 14, minute = 2, second = 0) {
    const d = new Date(Date.now() - days * DAY_MS);
    d.setHours(hour, minute, second, 0);
    return d.getTime();
  }

  function parseTimeMs(str, fallback = Date.now()) {
    if (!str) return fallback;
    const norm = String(str).trim().replace(' ', 'T');
    const ms = Date.parse(norm);
    return Number.isFinite(ms) ? ms : fallback;
  }

  // 2.6 待办已等待时长：「N 天 M 小时」「N 小时」「N 分钟」，整天时省略小时，不足 1 分钟显示「1 分钟」
  function formatWaitDuration(sinceMs) {
    const totalMin = Math.max(0, Math.floor((Date.now() - Number(sinceMs || Date.now())) / 60000));
    const d = Math.floor(totalMin / 1440);
    const h = Math.floor((totalMin % 1440) / 60);
    if (d > 0) return `${d} 天${h > 0 ? ` ${h} 小时` : ''}`;
    if (h > 0) return `${h} 小时`;
    return `${Math.max(1, totalMin)} 分钟`;
  }

  function fmtCent(c) {
    const n = Number(c || 0);
    return (n < 0 ? '-' : '') + '¥' + (Math.abs(n) / 100).toFixed(2);
  }

  function fmtCentK(c) {
    const n = Number(c || 0);
    return (n < 0 ? '-' : '') + '¥' + (Math.abs(n) / 100).toLocaleString('zh-CN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  const AGENT_USERS = {
    ag_zhou: '周启航',
    ag_cheng: '程立恒',
    ag_lin: '林佳怡',
    ag_lu: '陆雅琴',
    ag_wang: '汪晓彤',
    ag_xu: '徐文博',
    ag_he: '何静',
    ag_tang: '唐雨薇'
  };

  function agentUserDisplay(u, fallbackName = '') {
    if (u && AGENT_USERS[u]) return `${AGENT_USERS[u]}（${u}）`;
    if (fallbackName && u) return `${fallbackName}（${u}）`;
    return fallbackName || u || '周启航（ag_zhou）';
  }

  const WD_ACCTS = {
    A1: { id: 'A1', agent: 'AG01', name: '瀚海智校科技有限公司', bank: '招商银行股份有限公司杭州高新支行', no: '571908452710201' },
    A2: { id: 'A2', agent: 'AG01', name: '瀚海智校科技有限公司', bank: '中国工商银行股份有限公司杭州西湖支行', no: '1202026209900187364' }
  };

  const PLAT_BANK = {
    name: '阳光智园科技有限公司',
    bank: '中国农业银行股份有限公司北京望盛园支行',
    no: '11231501040001529'
  };

  const AG_COMPANY_NAME = '瀚海智校科技有限公司';
  const AG_TAX_NO = '91330108MA2HHZX36K';
  const WD_FULL_RATE = 6;
  const WD_INV_LIST_SEED = [42000, 36000, 30000, 28000, 26000, 34000, 32000, 24000, 26000, 22000];

  function wdTax(amt, rate) {
    return rate ? Math.round(amt * (WD_FULL_RATE - rate) / 100) : 0;
  }

  function wdCut(r) {
    return Number(r.amt || 0) + wdTax(Number(r.amt || 0), Number(r.rate || 0));
  }

  // 软认领（与 agent-trade 共用 localStorage 键 zxh_todo_claim_v1，10 分钟无操作自动失效）
  function claimAll() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(CLAIM_KEY) || '{}') || {}; } catch {}
    const now = Date.now();
    Object.keys(s).forEach(k => {
      if (!s[k] || now - Number(s[k].at || 0) > CLAIM_TTL) delete s[k];
    });
    return s;
  }

  function claimSave(s) {
    try { localStorage.setItem(CLAIM_KEY, JSON.stringify(s)); } catch {}
  }

  function claimSet(id, by, name) {
    const s = claimAll();
    s[id] = { by, name: name || AGENT_USERS[by] || by, at: Date.now() };
    claimSave(s);
  }

  function claimRelease(id, by) {
    const s = claimAll();
    if (s[id] && (!by || s[id].by === by)) {
      delete s[id];
      claimSave(s);
    }
  }

  function claimOf(id) {
    return claimAll()[id] || null;
  }

  function readConfirmedSyncMap() {
    const map = {};
    try {
      const list = JSON.parse(localStorage.getItem(TODO_SYNC_KEY) || '[]');
      if (Array.isArray(list)) {
        list.forEach(r => {
          if (r && r.school) map[r.school] = r;
        });
      }
    } catch {}
    return map;
  }

  function writeConfirmedSyncRecord(rec) {
    try {
      const list = JSON.parse(localStorage.getItem(TODO_SYNC_KEY) || '[]');
      const next = Array.isArray(list) ? list.filter(x => x && x.school !== rec.school) : [];
      next.push(rec);
      localStorage.setItem(TODO_SYNC_KEY, JSON.stringify(next));
    } catch {}
  }

  function generateBatchNo(nowMs = Date.now()) {
    const d = new Date(nowMs);
    const ymd = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    const tail = String(Math.floor(10000000 + Math.random() * 90000000));
    return `FH${ymd}${tail}`;
  }

  function generateHexEpc(index = 0) {
    const hx = n => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');
    const pre = hx(0x20000000 + Math.floor(Math.random() * 0xd0000000));
    const low = hx(0x3A101000 + index + Math.floor(Math.random() * 0x0000ffff));
    return pre + low;
  }

  // 2.6 待办种子：与智能校徽「办理统计 → 待生产」同源
  // 市实验一小最早一单待生产（孟子轩 SS2026072147306815）已满 7 天（9 天前进入待生产），列入待办；滨江二小今日刚待生产未满 7 天不列入
  function buildSeedTodos() {
    const waitSince = hoursAgo(9 * 24 + 8);
    const submitAt = waitSince - 14 * 3600 * 1000;
    return [
      {
        id: 'ag-cf-市实验一小',
        type: '确认下单',
        school: '市实验一小',
        orderCount: 1,
        cardCount: 1,
        freeCount: 1,
        paidCount: 0,
        waitSinceMs: waitSince,
        ship: {
          name: '王慧芳',
          tel: '13757102386',
          addr: '浙江省杭州市上城区解放路128号市实验一小传达室'
        },
        orders: [
          {
            no: 'SS2026072147306815',
            stu: '孟子轩',
            cls: '三(1)班',
            parent: '孟庆华',
            style: '男生款',
            qty: 1,
            free: true,
            unit: 1500,
            bg: '2035206617480392101',
            epc: '',
            orderAt: formatDateTime(submitAt, true),
            waitAt: formatDateTime(waitSince, true)
          }
        ]
      }
    ];
  }

  // 2.6 我已处理种子：本人近 7 天内确认下单的批次记录
  function buildSeedHandled() {
    const doneAt = daysAgo(4, 9, 30, 12);
    const d = new Date(doneAt);
    const batchNo = `FH${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}62938473`;
    return [
      {
        id: 'ag-done-' + batchNo,
        type: '确认下单',
        school: '市实验一小',
        batchNo,
        orderCount: 1,
        cardCount: 1,
        freeCount: 0,
        paidCount: 1,
        stage: '生产中',
        result: '已下单',
        handledAt: doneAt,
        operatorId: 'ag_zhou',
        operatorName: '周启航',
        ship: {
          name: '王慧芳',
          tel: '13757102386',
          addr: '浙江省杭州市上城区解放路128号市实验一小传达室'
        },
        orders: [
          {
            no: 'SS2026062940017653',
            stu: '冯诗涵',
            cls: '六(1)班',
            parent: '冯军',
            style: '女生款',
            qty: 1,
            free: false,
            unit: 1500,
            bg: '1945036337349342701',
            epc: '6F1E88B24A05D9C7',
            orderAt: formatDateTime(daysAgo(6, 10, 10, 18), true)
          }
        ]
      }
    ];
  }

  // 2.6 全量消息通知种子（覆盖 2.6 全部 4 大消息类别 11 种触发场景 + 2.11 反馈回复，并内置 1 条超 180 天自动过滤样本）
  function buildSeedNotifications() {
    const tCoopPass = hoursAgo(1.5);
    const tEntryCoop = hoursAgo(3.5);
    const tFb1 = hoursAgo(6);
    const tRaPaid = daysAgo(2, 9, 30, 16);
    const tWdApprove1 = daysAgo(2, 10, 12, 27);
    const tRaPass = daysAgo(3, 15, 20, 47);
    const tRaReject = daysAgo(3, 10, 30, 58);
    const tCoopReject = daysAgo(4, 16, 30, 12);
    const tEntryReject = daysAgo(5, 14, 10, 25);
    const tFb2 = daysAgo(5, 16, 20, 10);
    const tEntryOnly = daysAgo(6, 11, 0, 5);
    const tWdReject = daysAgo(8, 16, 45, 2);
    const tFb3 = daysAgo(15, 10, 35, 0);
    const tWdPaid = daysAgo(24, 10, 30, 45);
    const tWdApprove2 = daysAgo(26, 14, 2, 11);
    const tFbOld = daysAgo(68, 11, 20, 0);
    const tExpired = daysAgo(195, 10, 0, 0); // 超出 180 天保留期，自动过滤不展示、不计未读

    return [
      {
        id: 'N-26-COOP-PASS',
        category: '合作申请',
        title: '学校合作申请已通过',
        body: '松柏实验学校｜合作申请已审核通过，已建立合作关系，可在学校客户管理中查看。',
        createdAt: tCoopPass,
        read: false,
        docKind: 'cooperation',
        docSnapshot: {
          status: '已通过',
          school: {
            name: '松柏实验学校',
            creditCode: '12330106785421903K',
            nature: '公办',
            enabledStages: ['小学', '初中'],
            schoolSystem: '六三制',
            region: '浙江省 / 杭州市 / 西湖区',
            detailAddress: '浙江省杭州市西湖区文三西路218号',
            officePhone: '0571-88926105',
            remark: '九年一贯制示范校，已完成校园考勤门禁勘测'
          },
          record: {
            applyType: '已有学校合作',
            contact: '陈志强',
            phone: '13858106632',
            agentName: AG_COMPANY_NAME,
            note: '已完成线下校方沟通并签署合作意向函，申请建立本校智能校徽与智慧校园代理合作关系。',
            submittedAt: formatDateTime(tCoopPass - 5 * 3600 * 1000, true),
            reviewedAt: formatDateTime(tCoopPass, true),
            reviewedBy: '刘思琪（ops_liu）',
            reviewReason: '合作授权函核验无误，学校当前无其他代理渠道冲突，准予建立合作关系。'
          },
          materials: [
            { name: '松柏实验学校合作授权函.jpg', kind: 'auth', schoolName: '松柏实验学校', date: formatDateTime(tCoopPass, false).slice(0, 10) }
          ]
        }
      },
      {
        id: 'N-26-ENTRY-COOP',
        category: '学校入库申请',
        title: '学校入库申请已通过',
        body: '明德小学｜学校已入库并建立合作，已生成学校客户，可在学校客户管理中查看。',
        createdAt: tEntryCoop,
        read: false,
        docKind: 'entry',
        docSnapshot: {
          status: '已通过',
          handleMode: '新建学校并建立代理关系',
          school: {
            name: '明德小学',
            creditCode: '12330108691045827M',
            nature: '公办',
            enabledStages: ['小学'],
            schoolSystem: '六三制',
            region: '浙江省 / 杭州市 / 滨江区',
            detailAddress: '浙江省杭州市滨江区诚业路166号',
            officePhone: '0571-87753290',
            remark: '新建公办小学，2026学年共开设18个教学班'
          },
          record: {
            applyType: '新学校入库',
            contact: '周敏华',
            phone: '13958034719',
            agentName: AG_COMPANY_NAME,
            note: '滨江区新建公办学校尚未在平台基础库建档，提交事业单位法人证书申请入库并建立合作。',
            submittedAt: formatDateTime(tEntryCoop - 8 * 3600 * 1000, true),
            reviewedAt: formatDateTime(tEntryCoop, true),
            reviewedBy: '陈思远（ops_chen）',
            reviewReason: '事业单位法人证书与统一社会信用代码核验一致，已新建学校主数据并建立代理合作。'
          },
          materials: [
            { name: '明德小学事业单位法人证书.jpg', kind: 'cert', schoolName: '明德小学', creditCode: '12330108691045827M', date: formatDateTime(tEntryCoop, false).slice(0, 10) }
          ]
        }
      },
      {
        id: 'N-26-FB-001',
        category: '反馈回复',
        feedbackType: '功能建议',
        title: '反馈建议已回复',
        body: '客服回复了您的功能建议',
        createdAt: tFb1,
        read: false,
        docKind: 'feedback',
        ticketId: 'AF202610310002',
        ticketSnapshot: {
          id: 'AF202610310002',
          code: 'AJ26000002',
          kind: 'agent',
          type: '功能建议',
          status: '已回复',
          owner: { name: '周启航', phone: '13800138222' },
          messages: [
            {
              kind: 'submit',
              actorName: '周启航',
              created: formatDateTime(tFb1 - 24 * 3600 * 1000, true),
              body: '建议增加批量导出学校设备状态的功能，方便区域巡检核对。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(tFb1, true),
              body: '已收到您的功能建议，产品团队正在评估按区域与学校批量导出设备状态报表方案。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-26-RA-PAID',
        category: '退款申请',
        title: '退款已到账',
        body: '唐若溪 · 滨江二小｜¥15.00 已原路退回，退款单 RO2026072421905386',
        createdAt: tRaPaid,
        read: false,
        docKind: 'ra',
        raNo: 'RA2026111620150873',
        docSnapshot: {
          no: 'RA2026111620150873',
          orderNo: 'SS2026072088412563',
          stu: '唐若溪',
          school: '滨江二小',
          by: 'ag_zhou',
          at: formatDateTime(daysAgo(4, 10, 15, 32), true),
          amt: 1500,
          note: '家长反馈多订了一枚，申请退其中一枚',
          st: '已通过',
          rvAt: formatDateTime(tRaPass, true),
          rvNote: '已与家长电话确认',
          rfNo: 'RO2026072421905386',
          rfSt: '退款成功',
          rfOkAt: formatDateTime(tRaPaid, true),
          items: [
            { bg: '2031467720958814202', free: false, unit: 1500, epc: 'C41B7E08D93A2F52' }
          ]
        }
      },
      {
        id: 'N-26-WD-APPROVE-1',
        category: '提现',
        title: '提现审核已通过',
        body: 'WD2026111715084129｜提现 ¥3,000.00 已审核通过，等待平台打款至对公账户',
        createdAt: tWdApprove1,
        read: false,
        docKind: 'wd',
        wdNo: 'WD2026111715084129',
        docSnapshot: {
          no: 'WD2026111715084129',
          agent: 'AG01',
          tp: '智能校徽',
          acct: 'A2',
          rate: 3,
          amt: 300000,
          at: formatDateTime(daysAgo(3, 15, 8, 41), true),
          by: 'ag_zhou',
          st: '待打款',
          rv: 'ops_liu',
          rvAt: formatDateTime(tWdApprove1, true),
          rvNote: '资料齐全，审核通过',
          invList: WD_INV_LIST_SEED,
          files: {
            form: [{ name: '提现申请表.jpg' }],
            inv: [{ name: '增值税专用发票.pdf', pages: 2 }]
          }
        }
      },
      {
        id: 'N-26-RA-PASS',
        category: '退款申请',
        title: '退款申请已通过',
        body: '唐若溪 · 滨江二小｜¥15.00 将原路退回，退款单 RO2026072421905386',
        createdAt: tRaPass,
        read: false,
        docKind: 'ra',
        raNo: 'RA2026111620150873',
        docSnapshot: {
          no: 'RA2026111620150873',
          orderNo: 'SS2026072088412563',
          stu: '唐若溪',
          school: '滨江二小',
          by: 'ag_zhou',
          at: formatDateTime(daysAgo(4, 10, 15, 32), true),
          amt: 1500,
          note: '家长反馈多订了一枚，申请退其中一枚',
          st: '已通过',
          rvAt: formatDateTime(tRaPass, true),
          rvNote: '已与家长电话确认',
          rfNo: 'RO2026072421905386',
          rfSt: '退款成功',
          rfOkAt: formatDateTime(tRaPaid, true),
          items: [
            { bg: '2031467720958814202', free: false, unit: 1500, epc: 'C41B7E08D93A2F52' }
          ]
        }
      },
      {
        id: 'N-26-RA-REJECT',
        category: '退款申请',
        title: '退款申请已驳回',
        body: '高梓睿 · 滨江二小｜驳回原因：校徽已到校且无质量问题，不符合退款条件；所选校徽已解锁，可重新申请',
        createdAt: tRaReject,
        read: false,
        docKind: 'ra',
        raNo: 'RA2026111614108265',
        docSnapshot: {
          no: 'RA2026111614108265',
          orderNo: 'SS2026061520871345',
          stu: '高梓睿',
          school: '滨江二小',
          by: 'ag_zhou',
          at: formatDateTime(daysAgo(4, 14, 10, 5), true),
          amt: 1500,
          note: '家长表示孩子不想佩戴，申请退款',
          st: '已驳回',
          rvAt: formatDateTime(tRaReject, true),
          rvNote: '校徽已到校且无质量问题，不符合退款条件',
          items: [
            { bg: '2009700957638425501', free: false, unit: 1500, epc: 'E3B10F76C92A4A0B' }
          ]
        }
      },
      {
        id: 'N-26-COOP-REJECT',
        category: '合作申请',
        title: '学校合作申请已驳回',
        body: '望江中学｜驳回原因：学校已与其他渠道建立合作关系，暂不支持重复建立合作。',
        createdAt: tCoopReject,
        read: false,
        docKind: 'cooperation',
        docSnapshot: {
          status: '已驳回',
          school: {
            name: '望江中学',
            creditCode: '12330102556890124X',
            nature: '公办',
            enabledStages: ['初中', '高中'],
            schoolSystem: '六三制',
            region: '浙江省 / 杭州市 / 上城区',
            detailAddress: '浙江省杭州市上城区望江东路89号',
            officePhone: '0571-86073512',
            remark: '市属完全中学'
          },
          record: {
            applyType: '已有学校合作',
            contact: '林佳怡',
            phone: '13800138222',
            agentName: AG_COMPANY_NAME,
            note: '申请建立望江中学代理合作关系。',
            submittedAt: formatDateTime(tCoopReject - 6 * 3600 * 1000, true),
            reviewedAt: formatDateTime(tCoopReject, true),
            reviewedBy: '陈思远（ops_chen）',
            reviewReason: '学校已与其他渠道建立合作关系，暂不支持重复建立合作。'
          },
          materials: [
            { name: '望江中学合作拜访记录与意向书.jpg', kind: 'auth', schoolName: '望江中学', date: formatDateTime(tCoopReject, false).slice(0, 10) }
          ]
        }
      },
      {
        id: 'N-26-ENTRY-REJECT',
        category: '学校入库申请',
        title: '学校入库申请已驳回',
        body: '育才小学｜驳回原因：统一社会信用代码有误，请核对学校资料后重新提交。',
        createdAt: tEntryReject,
        read: true,
        docKind: 'entry',
        docSnapshot: {
          status: '已驳回',
          handleMode: '驳回',
          school: {
            name: '育才小学',
            creditCode: '123301057410829300',
            nature: '民办',
            enabledStages: ['小学'],
            schoolSystem: '六三制',
            region: '浙江省 / 杭州市 / 拱墅区',
            detailAddress: '浙江省杭州市拱墅区冠军路36号',
            officePhone: '0571-88294100',
            remark: '民办小学入库申请'
          },
          record: {
            applyType: '新学校入库',
            contact: '林佳怡',
            phone: '13800138222',
            agentName: AG_COMPANY_NAME,
            note: '申请新建育才小学主数据并建立合作。',
            submittedAt: formatDateTime(tEntryReject - 7 * 3600 * 1000, true),
            reviewedAt: formatDateTime(tEntryReject, true),
            reviewedBy: '刘思琪（ops_liu）',
            reviewReason: '统一社会信用代码有误，与上传办学许可证登记号末两位不一致，请核对学校资料后重新提交。'
          },
          materials: [
            { name: '育才小学民办学校办学许可证.jpg', kind: 'cert', schoolName: '育才小学', creditCode: '123301057410829300', date: formatDateTime(tEntryReject, false).slice(0, 10) }
          ]
        }
      },
      {
        id: 'N-26-FB-002',
        category: '反馈回复',
        feedbackType: '问题反馈',
        title: '反馈已回复',
        body: '客服回复了您的问题反馈',
        createdAt: tFb2,
        read: true,
        docKind: 'feedback',
        ticketId: 'AW26000005',
        ticketSnapshot: {
          id: 'AW26000005',
          code: 'AW26000005',
          kind: 'agent',
          type: '问题反馈',
          status: '已回复',
          owner: { name: '周启航', phone: '13800138222' },
          messages: [
            {
              kind: 'submit',
              actorName: '周启航',
              created: formatDateTime(tFb2 - 18 * 3600 * 1000, true),
              body: '所辖学校列表切换市级筛选时，部分已授权学校未及时刷新显示。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(tFb2, true),
              body: '已排查并修复地区级联筛选缓存问题，当前切换省市区可实时刷新全部授权学校，请重新核对。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-26-ENTRY-ONLY',
        category: '学校入库申请',
        title: '学校入库申请已通过',
        body: '文澜学校｜学校已入库，本次仅新建学校，尚未建立合作关系，可另行申请已有学校合作。',
        createdAt: tEntryOnly,
        read: true,
        docKind: 'entry',
        docSnapshot: {
          status: '已通过',
          handleMode: '仅新建学校',
          school: {
            name: '文澜学校',
            creditCode: '12330105663218904T',
            nature: '公办',
            enabledStages: ['小学', '初中'],
            schoolSystem: '六三制',
            region: '浙江省 / 杭州市 / 拱墅区',
            detailAddress: '浙江省杭州市拱墅区通益路305号',
            officePhone: '0571-88196088',
            remark: '九年一贯制学校，先完成基础库建档'
          },
          record: {
            applyType: '新学校入库',
            contact: '周启航',
            phone: '13800138111',
            agentName: AG_COMPANY_NAME,
            note: '提交文澜学校基础资料申请平台入库。',
            submittedAt: formatDateTime(tEntryOnly - 9 * 3600 * 1000, true),
            reviewedAt: formatDateTime(tEntryOnly, true),
            reviewedBy: '陈思远（ops_chen）',
            reviewReason: '学校主体资质核验通过，因未附校方合作授权函，本次仅新建学校入库，后续补齐授权函后可申请已有学校合作。'
          },
          materials: [
            { name: '文澜学校事业单位法人证书.jpg', kind: 'cert', schoolName: '文澜学校', creditCode: '12330105663218904T', date: formatDateTime(tEntryOnly, false).slice(0, 10) }
          ]
        }
      },
      {
        id: 'N-26-WD-REJECT',
        category: '提现',
        title: '提现申请已驳回',
        body: 'WD2026111111203847｜驳回原因：发票项目名称只开了「服务费」，请按要求重开后重新申请；实扣 ¥840.00 已退回结算余额',
        createdAt: tWdReject,
        read: true,
        docKind: 'wd',
        wdNo: 'WD2026111111203847',
        docSnapshot: {
          no: 'WD2026111111203847',
          agent: 'AG01',
          tp: '智能校徽',
          acct: 'A1',
          rate: 1,
          amt: 80000,
          at: formatDateTime(daysAgo(9, 11, 20, 38), true),
          by: 'ag_zhou',
          st: '已驳回',
          rv: 'ops_chen',
          rvAt: formatDateTime(tWdReject, true),
          rvNote: '发票项目名称只开了「服务费」，请按要求重开后重新申请',
          invItem: '*现代服务*服务费',
          files: {
            form: [{ name: '提现申请表.jpg' }],
            inv: [{ name: '发票.pdf' }]
          }
        }
      },
      {
        id: 'N-26-FB-003',
        category: '反馈回复',
        feedbackType: '功能建议',
        title: '反馈建议已回复',
        body: '客服回复了您的功能建议',
        createdAt: tFb3,
        read: true,
        docKind: 'feedback',
        ticketId: 'AF202610310004',
        ticketSnapshot: {
          id: 'AF202610310004',
          code: 'AJ26000004',
          kind: 'agent',
          type: '功能建议',
          status: '已回复',
          owner: { name: '周启航', phone: '13800138222' },
          messages: [
            {
              kind: 'submit',
              actorName: '周启航',
              created: formatDateTime(tFb3 - 72 * 3600 * 1000, true),
              body: '后台希望增加学校账号批量导入能力。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(tFb3 - 48 * 3600 * 1000, true),
              body: '可以评估支持，请补充单批次预计导入学校数量。',
              attachments: []
            },
            {
              kind: 'followup',
              actorName: '周启航',
              created: formatDateTime(tFb3 - 24 * 3600 * 1000, true),
              body: '预计首批导入约300所学校。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(tFb3, true),
              body: '已记录300所学校的批量导入规模，后续版本将按该量级提供模板校验与导入能力。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-26-WD-PAID',
        category: '提现',
        title: '提现已打款',
        body: 'WD2026102409153620｜¥5,000.00 已打款至对公账户，打款流水号 BK2026102710304512',
        createdAt: tWdPaid,
        read: true,
        docKind: 'wd',
        wdNo: 'WD2026102409153620',
        docSnapshot: {
          no: 'WD2026102409153620',
          agent: 'AG01',
          tp: '智能校徽',
          acct: 'A1',
          rate: 6,
          amt: 500000,
          at: formatDateTime(daysAgo(27, 9, 15, 36), true),
          by: 'ag_zhou',
          st: '已打款',
          rv: 'ops_liu',
          rvAt: formatDateTime(tWdApprove2, true),
          rvNote: '资料齐全，审核通过',
          payAt: formatDateTime(tWdPaid, true),
          payNo: 'BK2026102710304512',
          payBy: 'ops_chen',
          rcpt: [{ name: '电子回单_BK2026102710304512.pdf', size: 186000 }],
          files: {
            form: [{ name: '提现申请表.jpg' }],
            inv: [{ name: '增值税专用发票.pdf' }]
          }
        }
      },
      {
        id: 'N-26-WD-APPROVE-2',
        category: '提现',
        title: '提现审核已通过',
        body: 'WD2026102409153620｜提现 ¥5,000.00 已审核通过，等待平台打款至对公账户',
        createdAt: tWdApprove2,
        read: true,
        docKind: 'wd',
        wdNo: 'WD2026102409153620',
        docSnapshot: {
          no: 'WD2026102409153620',
          agent: 'AG01',
          tp: '智能校徽',
          acct: 'A1',
          rate: 6,
          amt: 500000,
          at: formatDateTime(daysAgo(27, 9, 15, 36), true),
          by: 'ag_zhou',
          st: '已打款',
          rv: 'ops_liu',
          rvAt: formatDateTime(tWdApprove2, true),
          rvNote: '资料齐全，审核通过',
          payAt: formatDateTime(tWdPaid, true),
          payNo: 'BK2026102710304512',
          payBy: 'ops_chen',
          rcpt: [{ name: '电子回单_BK2026102710304512.pdf', size: 186000 }],
          files: {
            form: [{ name: '提现申请表.jpg' }],
            inv: [{ name: '增值税专用发票.pdf' }]
          }
        }
      },
      {
        id: 'N-26-FB-OLD',
        category: '反馈回复',
        feedbackType: '问题反馈',
        title: '反馈已回复',
        body: '客服回复了您的问题反馈',
        createdAt: tFbOld,
        read: true,
        docKind: 'feedback',
        ticketId: 'AW26000007',
        ticketSnapshot: {
          id: 'AW26000007',
          code: 'AW26000007',
          kind: 'agent',
          type: '问题反馈',
          status: '已回复',
          owner: { name: '周启航', phone: '13800138222' },
          messages: [
            {
              kind: 'submit',
              actorName: '周启航',
              created: formatDateTime(tFbOld - 16 * 3600 * 1000, true),
              body: '客服管理设置工作时间时，选择不连续工作日后列表显示格式不够清晰。',
              attachments: []
            },
            {
              kind: 'reply',
              actorName: '平台客服',
              created: formatDateTime(tFbOld, true),
              body: '已优化工作时间列表展示：连续工作日显示为「每周一至周六」，断号时逐项显示为「每周一、周二、周三、周四、周六」。',
              attachments: []
            }
          ]
        }
      },
      {
        id: 'N-26-EXPIRED',
        category: '合作申请',
        title: '学校合作申请已通过',
        body: '历史实验小学｜合作申请已审核通过，已建立合作关系，可在学校客户管理中查看。',
        createdAt: tExpired,
        read: false,
        docKind: 'cooperation',
        docSnapshot: null
      }
    ];
  }

  function normalizeAuditNoticeCategory(cat, tp) {
    if (cat === '充值审核结果' || cat === '线下充值审核' || String(tp || '').includes('RECHARGE')) return '充值审核结果';
    if (cat === '退款审核结果' || cat === '退款审核' || String(tp || '').includes('REFUND')) return '退款审核结果';
    return cat || '退款审核结果';
  }

  function ensureSharedAuditNoticesSeeded() {
    try {
      const existing = JSON.parse(localStorage.getItem(SHARED_NOTICES_KEY) || 'null');
      const wraRejSeed = {
        id: 'shn-seed-wra-rej-01',
        type: 'OFFLINE_RECHARGE_REJECT',
        category: '充值审核结果',
        title: '线下充值审核驳回',
        body: '充值申请 WR2026121316201804 已驳回，请查看原因。',
        summary: '充值申请 WR2026121316201804 已驳回，请查看原因。',
        bizNo: 'WR2026121316201804',
        agentId: 'agent-hangzhou-approved-demo',
        agentName: '杭州启航教育',
        applicantId: 'agent-user-hangzhou-lin',
        applicantName: '林佳怡',
        createdAt: formatDateTime(daysAgo(2, 16, 48, 10), true),
        targetPage: 'settleDetails',
        readBy: {},
      };
      if (Array.isArray(existing)) {
        let patched = false;
        if (!existing.some(x => x && (x.id === 'shn-seed-wra-rej-01' || x.bizNo === 'WR2026121316201804'))) {
          existing.splice(1, 0, wraRejSeed);
          patched = true;
        }
        if (patched) localStorage.setItem(SHARED_NOTICES_KEY, JSON.stringify(existing));
        return existing;
      }
      const seed = [
        {
          id: 'shn-seed-wra-pass-01',
          type: 'OFFLINE_RECHARGE_PASS',
          category: '充值审核结果',
          title: '线下充值审核通过',
          body: '充值申请 WR2026120714152002 已通过，¥5,000.00 已入账。',
          summary: '充值申请 WR2026120714152002 已通过，¥5,000.00 已入账。',
          bizNo: 'WR2026120714152002',
          agentId: 'agent-hangzhou-approved-demo',
          agentName: '杭州启航教育',
          applicantId: 'agent-user-hangzhou-lin',
          applicantName: '林佳怡',
          createdAt: formatDateTime(hoursAgo(4.2), true),
          targetPage: 'rechargeApply',
          readBy: {},
        },
        wraRejSeed
      ];
      localStorage.setItem(SHARED_NOTICES_KEY, JSON.stringify(seed));
      return seed;
    } catch {
      return [];
    }
  }

  function readSharedAuditNotices() {
    const list = ensureSharedAuditNoticesSeeded();
    return list.map(n => {
      const tp = String(n.type || '');
      const cat = normalizeAuditNoticeCategory(n.category, tp);
      return {
        id: n.id,
        isSharedAudit: true,
        sharedType: tp,
        category: cat,
        title: n.title || (cat === '充值审核结果' ? '线下充值审核结果' : '退款审核结果'),
        body: n.body || n.summary || '',
        bizNo: n.bizNo || '',
        agentId: n.agentId || 'agent-hangzhou-approved-demo',
        applicantId: n.applicantId || '__owner__',
        applicantName: n.applicantName || '',
        recipients: Array.isArray(n.recipients) ? n.recipients : null,
        createdAt: typeof n.createdAt === 'number' ? n.createdAt : parseTimeMs(n.createdAt, Date.now()),
        targetPage: (n.targetPage && n.targetPage !== 'walletMgmt' && n.targetPage !== 'mcRefundApply') ? n.targetPage : (cat === '充值审核结果' ? 'settleDetails' : 'mcRefund'),
        docKind: cat === '充值审核结果' ? 'mc_wra' : 'mc_mca',
        readBy: (n.readBy && typeof n.readBy === 'object') ? n.readBy : {},
      };
    });
  }

  function markSharedAuditNoticeRead(noticeId, memberKey) {
    try {
      const list = JSON.parse(localStorage.getItem(SHARED_NOTICES_KEY) || '[]');
      if (!Array.isArray(list)) return false;
      let changed = false;
      list.forEach(item => {
        if (!item) return;
        if (!noticeId || item.id === noticeId) {
          item.readBy = (item.readBy && typeof item.readBy === 'object') ? item.readBy : {};
          if (!item.readBy[memberKey]) {
            item.readBy[memberKey] = true;
            changed = true;
          }
        }
      });
      if (changed) localStorage.setItem(SHARED_NOTICES_KEY, JSON.stringify(list));
      return changed;
    } catch {
      return false;
    }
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

  // 实时同步 1：「代理商反馈」新增客服回复
  function syncFromLiveAgentFeedback(st) {
    let changed = false;
    try {
      const fb = JSON.parse(localStorage.getItem(FB_STORAGE_KEY) || 'null');
      if (!fb || !Array.isArray(fb.tickets)) return false;
      const agentTickets = fb.tickets.filter(t => t.kind === 'agent');
      const existingByReply = new Set((st.notifications || []).map(n => n.replyMessageId || n.ticketId));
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
          createdAt,
          read: false,
          docKind: 'feedback',
          ticketId: t.id,
          ticketSnapshot: {
            id: t.id,
            code,
            kind: 'agent',
            type: t.type || '问题反馈',
            status: t.status || '已回复',
            owner: t.owner || { name: '周启航', phone: '13800138222' },
            attachments: t.attachments || [],
            messages: (t.messages || []).filter(m => m.kind !== 'internal')
          }
        });
        changed = true;
      }
    } catch {}
    return changed;
  }

  // 实时同步 2：退款申请（zxh_refund_apply_v1）与提现申请（zxh_agent_withdraw_v1）在本次会话中的审核/打款新状态
  function syncFromLiveTradePatches(st) {
    let changed = false;
    const hasId = id => (st.notifications || []).some(n => n.id === id);

    try {
      const raRaw = JSON.parse(localStorage.getItem(RA_KEY) || 'null');
      if (raRaw && raRaw.patch) {
        Object.keys(raRaw.patch).forEach(no => {
          const p = raRaw.patch[no] || {};
          const base = (st.notifications || []).find(n => n.raNo === no)?.docSnapshot || {
            no,
            orderNo: p.orderNo || 'SS2026062144560913',
            stu: p.stu || '孙可欣',
            school: p.school || '滨江二小',
            by: p.by || 'ag_zhou',
            at: p.at || formatDateTime(Date.now() - 3600000, true),
            amt: p.amt ?? 1500,
            note: p.note || '学生已转学，家长申请退款',
            items: [{ bg: '1954056484777584301', free: false, unit: 1500, epc: '5F2A9C0E7B41D613' }]
          };
          const merged = Object.assign({}, base, p);
          if (merged.st === '已驳回' && merged.rvAt && !hasId('N-LIVE-RA-RJ-' + no)) {
            st.notifications.unshift({
              id: 'N-LIVE-RA-RJ-' + no,
              category: '退款申请',
              title: '退款申请已驳回',
              body: `${merged.stu} · ${merged.school}｜驳回原因：${merged.rvNote || '不符合退款条件'}；所选校徽已解锁，可重新申请`,
              createdAt: parseTimeMs(merged.rvAt, Date.now()),
              read: false,
              docKind: 'ra',
              raNo: no,
              docSnapshot: merged
            });
            changed = true;
          }
          if (merged.st === '已通过' && merged.rvAt && !hasId('N-LIVE-RA-OK-' + no) && no !== 'RA2026111620150873') {
            st.notifications.unshift({
              id: 'N-LIVE-RA-OK-' + no,
              category: '退款申请',
              title: '退款申请已通过',
              body: `${merged.stu} · ${merged.school}｜${fmtCent(merged.amt)} 将原路退回，退款单 ${merged.rfNo || '—'}`,
              createdAt: parseTimeMs(merged.rvAt, Date.now()),
              read: false,
              docKind: 'ra',
              raNo: no,
              docSnapshot: merged
            });
            changed = true;
          }
          if (merged.st === '已通过' && merged.rfOkAt && !hasId('N-LIVE-RA-PAID-' + no) && no !== 'RA2026111620150873') {
            st.notifications.unshift({
              id: 'N-LIVE-RA-PAID-' + no,
              category: '退款申请',
              title: '退款已到账',
              body: `${merged.stu} · ${merged.school}｜${fmtCent(merged.amt)} 已原路退回，退款单 ${merged.rfNo || '—'}`,
              createdAt: parseTimeMs(merged.rfOkAt, Date.now()),
              read: false,
              docKind: 'ra',
              raNo: no,
              docSnapshot: merged
            });
            changed = true;
          }
        });
      }
    } catch {}

    try {
      const wdRaw = JSON.parse(localStorage.getItem(WD_KEY) || 'null');
      if (wdRaw && wdRaw.patch) {
        Object.keys(wdRaw.patch).forEach(no => {
          const p = wdRaw.patch[no] || {};
          const base = (st.notifications || []).find(n => n.wdNo === no)?.docSnapshot || {
            no,
            agent: 'AG01',
            tp: '智能校徽',
            acct: 'A1',
            rate: 6,
            amt: 200000,
            at: formatDateTime(Date.now() - 7200000, true),
            by: 'ag_zhou',
            files: { form: [{ name: '提现申请表.jpg' }], inv: [{ name: '增值税专用发票.pdf' }] }
          };
          const merged = Object.assign({}, base, p);
          if (merged.rvAt && ['待打款', '已打款'].includes(merged.st) && !hasId('N-LIVE-WD-OK-' + no) && no !== 'WD2026111715084129' && no !== 'WD2026102409153620') {
            st.notifications.unshift({
              id: 'N-LIVE-WD-OK-' + no,
              category: '提现',
              title: '提现审核已通过',
              body: `${no}｜提现 ${fmtCentK(merged.amt)} 已审核通过，等待平台打款至对公账户`,
              createdAt: parseTimeMs(merged.rvAt, Date.now()),
              read: false,
              docKind: 'wd',
              wdNo: no,
              docSnapshot: merged
            });
            changed = true;
          }
          if (merged.st === '已驳回' && (merged.rjAt || merged.rvAt) && !hasId('N-LIVE-WD-RJ-' + no) && no !== 'WD2026111111203847') {
            st.notifications.unshift({
              id: 'N-LIVE-WD-RJ-' + no,
              category: '提现',
              title: '提现申请已驳回',
              body: `${no}｜驳回原因：${merged.rjNote || merged.rvNote || '审核未通过'}；实扣 ${fmtCentK(wdCut(merged))} 已退回结算余额`,
              createdAt: parseTimeMs(merged.rjAt || merged.rvAt, Date.now()),
              read: false,
              docKind: 'wd',
              wdNo: no,
              docSnapshot: merged
            });
            changed = true;
          }
          if (merged.st === '已打款' && merged.payAt && !hasId('N-LIVE-WD-PAY-' + no) && no !== 'WD2026102409153620') {
            st.notifications.unshift({
              id: 'N-LIVE-WD-PAY-' + no,
              category: '提现',
              title: '提现已打款',
              body: `${no}｜${fmtCentK(merged.amt)} 已打款至对公账户，打款流水号 ${merged.payNo || '—'}`,
              createdAt: parseTimeMs(merged.payAt, Date.now()),
              read: false,
              docKind: 'wd',
              wdNo: no,
              docSnapshot: merged
            });
            changed = true;
          }
        });
      }
    } catch {}

    return changed;
  }

  // 实时同步 3：办理统计「待生产」确认下单与顶栏待办双向联动
  function syncFromConfirmedTodos(st) {
    let changed = false;
    const confirmedMap = readConfirmedSyncMap();
    const remaining = [];
    for (const item of (st.todos || [])) {
      const rec = confirmedMap[item.school];
      if (!rec) {
        remaining.push(item);
        continue;
      }
      changed = true;
      const alreadyInHandled = (st.handled || []).some(h => h.batchNo === rec.batchNo);
      if (!alreadyInHandled) {
        const ordersWithEpc = (item.orders || []).map((o, idx) => Object.assign({}, o, {
          epc: (Array.isArray(rec.epcs) && rec.epcs[idx]) || o.epc || generateHexEpc(idx)
        }));
        st.handled = st.handled || [];
        st.handled.unshift({
          id: 'ag-done-' + rec.batchNo,
          type: '确认下单',
          school: item.school,
          batchNo: rec.batchNo,
          orderCount: rec.orderCount || item.orderCount || 1,
          cardCount: rec.cardCount || item.cardCount || 1,
          freeCount: item.freeCount ?? 1,
          paidCount: item.paidCount ?? 0,
          stage: '生产中',
          result: '已下单',
          handledAt: parseTimeMs(rec.confirmedAt, Date.now()),
          operatorId: rec.by || 'ag_zhou',
          operatorName: rec.byName || '周启航',
          ship: item.ship,
          orders: ordersWithEpc
        });
      }
    }
    if (changed) st.todos = remaining;
    return changed;
  }

  function loadState() {
    let st = null;
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (raw && raw.v === 2 && Array.isArray(raw.notifications) && Array.isArray(raw.todos) && Array.isArray(raw.handled)) {
        st = raw;
      }
    } catch {}
    if (!st) {
      st = {
        v: 2,
        todos: buildSeedTodos(),
        handled: buildSeedHandled(),
        notifications: buildSeedNotifications()
      };
      syncFromLiveAgentFeedback(st);
      syncFromLiveTradePatches(st);
      syncFromConfirmedTodos(st);
      saveState(st);
      return st;
    }
    let dirty = false;
    if (syncFromLiveAgentFeedback(st)) dirty = true;
    if (syncFromLiveTradePatches(st)) dirty = true;
    if (syncFromConfirmedTodos(st)) dirty = true;
    if (dirty) saveState(st);
    return st;
  }

  function saveState(st) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st)); } catch {}
  }

  function retainedNotifications(st) {
    const cutoff = Date.now() - RETENTION_DAYS * DAY_MS;
    return (st.notifications || [])
      .filter(n => typeof n.createdAt === 'number' && n.createdAt >= cutoff)
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  function recentHandledTodos(st) {
    const cutoff = Date.now() - TODO_DONE_DAYS * DAY_MS;
    return (st.handled || [])
      .filter(h => typeof h.handledAt === 'number' && h.handledAt >= cutoff)
      .slice()
      .sort((a, b) => b.handledAt - a.handledAt);
  }

  function sortedPendingTodos(st) {
    return (st.todos || [])
      .slice()
      .sort((a, b) => Number(a.waitSinceMs || 0) - Number(b.waitSinceMs || 0));
  }

  // 解析单据当前最新状态（2.6：点开通知看单据的当前状态）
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
            owner: hit.owner || notifyItem.ticketSnapshot?.owner || { name: '周启航', phone: '13800138222' },
            attachments: hit.attachments || [],
            messages: msgs
          };
        }
      }
    } catch {}
    return notifyItem.ticketSnapshot;
  }

  function resolveRaDoc(notifyItem) {
    const base = Object.assign({}, notifyItem.docSnapshot || {});
    const no = notifyItem.raNo || base.no;
    if (!no) return base;
    try {
      const s = JSON.parse(localStorage.getItem(RA_KEY) || 'null');
      if (s) {
        const added = Array.isArray(s.add) ? s.add.find(x => x && x.no === no) : null;
        const patch = (s.patch && s.patch[no]) || {};
        Object.assign(base, added || {}, patch);
      }
    } catch {}
    return base;
  }

  function resolveWdDoc(notifyItem) {
    const base = Object.assign({}, notifyItem.docSnapshot || {});
    const no = notifyItem.wdNo || base.no;
    if (!no) return base;
    let accts = Object.assign({}, WD_ACCTS);
    try {
      const s = JSON.parse(localStorage.getItem(WD_KEY) || 'null');
      if (s) {
        if (Array.isArray(s.accts)) {
          s.accts.forEach(a => { if (a && a.id) accts[a.id] = a; });
        }
        const added = Array.isArray(s.add) ? s.add.find(x => x && x.no === no) : null;
        const patch = (s.patch && s.patch[no]) || {};
        Object.assign(base, added || {}, patch);
      }
    } catch {}
    base._acctObj = accts[base.acct] || WD_ACCTS.A1;
    return base;
  }

  // 提现申请材料 / 电子回单 / 学校证明材料 SVG 渲染（与 agent-trade 同源版式）
  function buildWdDocSvg(r, kind) {
    const a = r._acctObj || WD_ACCTS[r.acct] || WD_ACCTS.A1;
    const d = String(r.at || '2026-12-01').slice(0, 10).split('-');
    const T = (x, y, t, o = '') => `<text x="${x}" y="${y}"${o}>${esc(t)}</text>`;
    if (kind === 'inv') {
      const lines = buildWdInvLines(r);
      const net = r.invList ? lines.reduce((sum, x) => sum + x[1], 0) : Math.round(r.amt / (1 + r.rate / 100));
      const tax = r.amt - net;
      const c = '#a0522d';
      return `<svg viewBox="0 0 440 270" font-size="10" fill="#333" style="display:block;width:100%;height:auto;background:#fffdf8;box-shadow:0 1px 5px rgba(14,33,64,.22)">` +
        T(220, 30, '增值税专用发票', ` text-anchor="middle" font-size="17" font-weight="700" fill="${c}"`) +
        `<line x1="160" y1="37" x2="280" y2="37" stroke="${c}"/><line x1="160" y1="40" x2="280" y2="40" stroke="${c}"/>` +
        T(424, 58, `开票日期：${d[0] || '2026'}年${d[1] || '12'}月${d[2] || '01'}日`, ' text-anchor="end"') +
        `<rect x="16" y="66" width="408" height="188" fill="none" stroke="${c}"/>` +
        `<line x1="16" y1="116" x2="424" y2="116" stroke="${c}"/><line x1="16" y1="176" x2="424" y2="176" stroke="${c}"/><line x1="16" y1="204" x2="424" y2="204" stroke="${c}"/>` +
        `<line x1="56" y1="66" x2="56" y2="116" stroke="${c}"/><line x1="56" y1="204" x2="56" y2="254" stroke="${c}"/>` +
        T(22, 86, '购买方', ` font-size="9" fill="${c}"`) + T(64, 84, '名称：阳光智园科技有限公司') + T(64, 102, '统一社会信用代码 / 纳税人识别号：91110105MA001GMC4A') +
        T(24, 134, '项目名称', ` fill="${c}"`) + T(190, 134, '金额', ` fill="${c}"`) + T(270, 134, '税率', ` fill="${c}"`) + T(340, 134, '税额', ` fill="${c}"`) +
        T(24, 156, r.invList ? '（详见销货清单）' : (r.invItem || '*信息技术服务*技术服务费')) +
        T(190, 156, (net / 100).toFixed(2)) + T(270, 156, `${r.rate}%`) + T(340, 156, (tax / 100).toFixed(2)) +
        T(24, 194, '价税合计', ` fill="${c}"`) + T(190, 194, `（小写）¥${(r.amt / 100).toFixed(2)}`, ' font-weight="700"') +
        T(22, 226, '销售方', ` font-size="9" fill="${c}"`) + T(64, 224, `名称：${AG_COMPANY_NAME}`) + T(64, 242, `统一社会信用代码 / 纳税人识别号：${AG_TAX_NO}`) +
        `</svg>`;
    }
    const row = (y, l, v) => `<line x1="30" y1="${y + 8}" x2="390" y2="${y + 8}" stroke="#e2e5ea"/>` + T(36, y, l, ' fill="#666"') + T(150, y, v);
    return `<svg viewBox="0 0 420 300" font-size="11" fill="#333" style="display:block;width:100%;height:auto;background:#fff;box-shadow:0 1px 5px rgba(14,33,64,.22)">` +
      T(210, 36, '代理商提现申请表', ' text-anchor="middle" font-size="16" font-weight="700"') +
      row(70, '代理商名称', AG_COMPANY_NAME) +
      row(96, '提现类型', r.tp || '智能校徽') +
      row(122, '提现金额', `${fmtCentK(r.amt)}（发票税率 ${r.rate}%）`) +
      row(148, '收款账户名称', a.name || '—') +
      row(174, '开户行', a.bank || '—') +
      row(200, '对公银行账号', a.no || '—') +
      row(226, '申请日期', `${d[0] || '2026'} 年 ${d[1] || '12'} 月 ${d[2] || '01'} 日`) +
      T(36, 266, `经办人：${AGENT_USERS[r.by] || '周启航'}`, ' fill="#666"') + T(240, 266, '单位盖章：', ' fill="#666"') +
      `<circle cx="335" cy="258" r="30" fill="none" stroke="#e0383e" stroke-width="2" opacity=".85"/>` +
      `<text x="335" y="262" text-anchor="middle" font-size="9" fill="#e0383e" opacity=".85">${esc(AG_COMPANY_NAME.slice(0, 6))}</text>` +
      `</svg>`;
  }

  function buildWdInvLines(r) {
    const schools = ['市实验一小', '滨江二小'];
    const grades = ['一年级', '二年级', '三年级', '四年级', '五年级'];
    return (r.invList || []).map((g, i) => {
      const n = Math.round(g / (1 + r.rate / 100));
      return [`*信息技术服务*技术服务费（${schools[i % schools.length]} ${grades[(i >> 1) % grades.length]}）`, n, g - n];
    });
  }

  function buildWdInvListSvg(r) {
    const d = String(r.at || '2026-12-01').slice(0, 10).split('-');
    const c = '#a0522d';
    const ls = buildWdInvLines(r);
    const net = ls.reduce((sum, x) => sum + x[1], 0);
    const T = (x, y, t, o = '') => `<text x="${x}" y="${y}"${o}>${esc(t)}</text>`;
    const y0 = 92, h = 15, yb = y0 + ls.length * h;
    return `<svg viewBox="0 0 440 ${yb + 44}" font-size="9" fill="#333" style="display:block;width:100%;height:auto;background:#fffdf8;box-shadow:0 1px 5px rgba(14,33,64,.22)">` +
      T(220, 28, '销售货物或者提供应税劳务、服务清单', ` text-anchor="middle" font-size="14" font-weight="700" fill="${c}"`) +
      T(16, 50, '购买方名称：阳光智园科技有限公司') +
      T(16, 64, `销售方名称：${AG_COMPANY_NAME}`) +
      T(424, 64, `开票日期：${d[0] || '2026'}年${d[1] || '12'}月${d[2] || '01'}日`, ' text-anchor="end"') +
      `<rect x="16" y="72" width="408" height="${yb + 18 - 72}" fill="none" stroke="${c}"/>` +
      `<line x1="16" y1="${y0}" x2="424" y2="${y0}" stroke="${c}"/><line x1="16" y1="${yb}" x2="424" y2="${yb}" stroke="${c}"/>` +
      T(24, 85, '序号', ` fill="${c}"`) + T(52, 85, '项目名称', ` fill="${c}"`) + T(318, 85, '金额', ` text-anchor="end" fill="${c}"`) + T(356, 85, '税率', ` text-anchor="end" fill="${c}"`) + T(416, 85, '税额', ` text-anchor="end" fill="${c}"`) +
      ls.map((x, i) => {
        const y = y0 + h * i + 11;
        return T(30, y, String(i + 1), ' text-anchor="middle"') + T(52, y, x[0]) +
          T(318, y, (x[1] / 100).toFixed(2), ' text-anchor="end"') +
          T(356, y, `${r.rate}%`, ' text-anchor="end"') +
          T(416, y, (x[2] / 100).toFixed(2), ' text-anchor="end"');
      }).join('') +
      T(52, yb + 12, '合计', ` fill="${c}"`) +
      T(318, yb + 12, (net / 100).toFixed(2), ' text-anchor="end" font-weight="700"') +
      T(416, yb + 12, ((r.amt - net) / 100).toFixed(2), ' text-anchor="end" font-weight="700"') +
      T(424, yb + 34, `价税合计（小写）¥${(r.amt / 100).toFixed(2)}`, ' text-anchor="end"') +
      `</svg>`;
  }

  function buildRcptSvg(r) {
    const to = r._acctObj || WD_ACCTS[r.acct] || WD_ACCTS.A1;
    const T = (x, y, t, o = '') => `<text x="${x}" y="${y}"${o}>${esc(t)}</text>`;
    const cell = (x, y, l, v) => T(x, y, l, ' fill="#666"') + T(x + 52, y, v || '—');
    const c = '#1f5f9e';
    return `<svg viewBox="0 0 440 280" font-size="10" fill="#333" style="display:block;width:100%;height:auto;background:#fbfdff;box-shadow:0 1px 5px rgba(14,33,64,.22)">` +
      T(220, 30, '网上银行电子回单', ` text-anchor="middle" font-size="16" font-weight="700" fill="${c}"`) +
      T(24, 54, `交易时间：${String(r.payAt || '—').slice(0, 19)}`) +
      T(416, 54, `交易流水号：${r.payNo || '—'}`, ' text-anchor="end"') +
      `<rect x="16" y="64" width="408" height="190" fill="none" stroke="${c}"/><line x1="220" y1="64" x2="220" y2="148" stroke="${c}"/>` +
      `<line x1="16" y1="148" x2="424" y2="148" stroke="${c}"/><line x1="16" y1="184" x2="424" y2="184" stroke="${c}"/><line x1="16" y1="218" x2="424" y2="218" stroke="${c}"/>` +
      T(24, 82, '付款人', ` font-weight="700" fill="${c}"`) +
      cell(24, 102, '户名', PLAT_BANK.name) + cell(24, 120, '账号', PLAT_BANK.no) + cell(24, 138, '开户行', PLAT_BANK.bank.replace('股份有限公司', '').slice(0, 13)) +
      T(228, 82, '收款人', ` font-weight="700" fill="${c}"`) +
      cell(228, 102, '户名', to.name) + cell(228, 120, '账号', to.no) + cell(228, 138, '开户行', (to.bank || '').replace('股份有限公司', '').slice(0, 13)) +
      T(24, 171, '金额（小写）', ' fill="#666"') + T(110, 171, fmtCentK(r.amt), ' font-weight="700" font-size="12"') +
      T(24, 206, '用途', ' fill="#666"') + T(110, 206, `代理商提现 ${r.no}`) +
      T(24, 240, '回单状态：交易成功', ' fill="#666"') +
      `<ellipse cx="370" cy="236" rx="34" ry="14" fill="none" stroke="#e0383e" stroke-width="1.6" opacity=".85"/>` +
      `<text x="370" y="239.5" text-anchor="middle" font-size="8.5" fill="#e0383e" opacity=".9">电子回单专用章</text>` +
      `</svg>`;
  }

  function buildSchoolMaterialSvg(mat) {
    const T = (x, y, t, o = '') => `<text x="${x}" y="${y}"${o}>${esc(t)}</text>`;
    const isCert = mat.kind === 'cert';
    const c = isCert ? '#8b5e34' : '#2458d8';
    return `<svg viewBox="0 0 420 280" font-size="11" fill="#333" style="display:block;width:100%;height:auto;background:#fff;box-shadow:0 1px 5px rgba(14,33,64,.22)">` +
      `<rect x="14" y="14" width="392" height="252" rx="6" fill="none" stroke="${c}" stroke-width="2"/>` +
      T(210, 46, isCert ? '事业单位法人证书 / 办学资质证明' : '学校合作授权意向函', ` text-anchor="middle" font-size="16" font-weight="700" fill="${c}"`) +
      `<line x1="36" y1="62" x2="384" y2="62" stroke="#e5e9f0"/>` +
      T(36, 94, `学校名称：${mat.schoolName || '—'}`) +
      (mat.creditCode ? T(36, 122, `统一社会信用代码：${mat.creditCode}`) : T(36, 122, `授权合作代理商：${AG_COMPANY_NAME}`)) +
      T(36, 150, isCert ? '业务范围：实施小学/中学义务教育，促进基础教育发展' : '授权事项：智小徽智能校徽及校园考勤数字化服务落地与运维') +
      T(36, 178, `提交日期：${mat.date || '2026-12-15'}`) +
      T(246, 226, '学校公章：', ' fill="#666"') +
      `<circle cx="332" cy="218" r="28" fill="none" stroke="#e0383e" stroke-width="2" opacity=".85"/>` +
      `<text x="332" y="222" text-anchor="middle" font-size="9" fill="#e0383e" opacity=".85">${esc((mat.schoolName || '学校').slice(0, 5))}</text>` +
      `</svg>`;
  }

  function appendUnifiedOpLog(type, object, detail, actorUser = 'ag_zhou', actorName = '周启航') {
    try {
      const list = JSON.parse(localStorage.getItem(OPLOG_KEY) || '[]');
      list.unshift({
        time: formatDateTime(Date.now(), true),
        actorName,
        actorUser,
        type,
        object,
        detail,
        ip: '115.236.18.42'
      });
      localStorage.setItem(OPLOG_KEY, JSON.stringify(list.slice(0, 300)));
    } catch {}
  }

  const ICONS = {
    todo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 12l2 2 4-4"/><path d="M9 17h6"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
    emptyTodo: '<svg viewBox="0 0 120 84" fill="none" aria-hidden="true"><ellipse cx="60" cy="78" rx="42" ry="4" fill="#eef0f4"/><rect x="34" y="10" width="52" height="62" rx="5" fill="#f5f7fa" stroke="#dfe3ea" stroke-width="1.5"/><rect x="48" y="6" width="24" height="9" rx="3" fill="#fff" stroke="#9fb4d9" stroke-width="1.5"/><path d="M48 40l8 8 16-16" stroke="#52c41a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M46 60h28" stroke="#dfe3ea" stroke-width="2" stroke-linecap="round"/></svg>',
    emptyNotify: '<svg viewBox="0 0 120 84" fill="none" aria-hidden="true"><ellipse cx="60" cy="78" rx="42" ry="4" fill="#eef0f4"/><path d="M22 34l38-22 38 22v36a4 4 0 01-4 4H26a4 4 0 01-4-4z" fill="#f5f7fa" stroke="#dfe3ea" stroke-width="1.5"/><rect x="36" y="24" width="48" height="32" rx="3" fill="#fff" stroke="#9fb4d9" stroke-width="1.5"/><path d="M43 34h34M43 41h34M43 48h22" stroke="#c4d0e6" stroke-width="1.5" stroke-linecap="round"/><path d="M22 34l38 26 38-26" stroke="#dfe3ea" stroke-width="1.5"/></svg>',
    copy: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.6"/><path d="M10.5 5.5V3.6A1.6 1.6 0 0 0 8.9 2H3.6A1.6 1.6 0 0 0 2 3.6v5.3a1.6 1.6 0 0 0 1.6 1.6h1.9"/></svg>',
    check: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3.5 8.5 6.8 11.8 12.8 4.8"/></svg>'
  };

  function statusTagClass(st) {
    if (['已通过', '已打款', '退款成功', '已回复', '已下单', '已完成', '启用'].includes(st)) return 'ok';
    if (['待打款', '生产中', '已寄出'].includes(st)) return 'blue';
    if (['已驳回', '退款异常'].includes(st)) return 'danger';
    if (['待审核', '待回复', '退款中'].includes(st)) return 'pending';
    return 'gray';
  }

  function renderKv(label, valHtml) {
    return `<div class="zxh-nd-kv"><div class="zxh-nd-k">${esc(label)}</div><div class="zxh-nd-v">${valHtml}</div></div>`;
  }

  function renderCopyBtn(text, label = '复制编号') {
    if (!text) return '';
    return `<button type="button" class="zxh-nd-copy" data-nd-copy="${esc(text)}" title="${esc(label)}" aria-label="${esc(label)}">${ICONS.copy}</button>`;
  }

  function showOuterToast(msg) {
    let el = document.getElementById('zxh-outer-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'zxh-outer-toast';
      el.className = 'zxh-outer-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showOuterToast._timer);
    showOuterToast._timer = setTimeout(() => {
      el.classList.remove('show');
    }, 2400);
  }

  function mount(headerEl, endName = '代理商后台') {
    if (!headerEl || headerEl.dataset.todoNotifyMounted === '1') return;
    headerEl.dataset.todoNotifyMounted = '1';

    let state = loadState();
    let activeDrawer = null; // null | 'todo' | 'notify'
    let todoTab = 'pending'; // 'pending' | 'handled'
    let notifyTab = 'unread'; // 'unread' | 'read' | 'all'
    let notifyCategory = '';  // '' | '合作申请' | '学校入库申请' | '退款申请' | '提现' | '反馈回复'
    let notifyDays = '180';   // '7' | '30' | '180'
    let todoRefreshTimer = null;
    let detailModalEl = null;
    let todoModalEl = null;
    let activeClaimId = '';

    // 顶栏右侧：演示代理商 + 使用人 + 清除测试数据 + 待办图标 + 消息通知铃铛 + 分隔线 + 用户头像姓名 + 端名称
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
      `<span class="zxh-top-user"><span class="zxh-top-avatar" id="zxh-top-avatar" aria-hidden="true">周</span><span id="zxh-top-username">周启航</span><span class="zxh-top-end-tag">${esc(endName)}</span></span>`;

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

    function resolveLiveIdentity() {
      let agentId = (agentSelect?.value || '').trim();
      let memberId = (memberSelect?.value ?? '').trim();
      try {
        if (!agentId) agentId = sessionStorage.getItem('zxh-demo-agent') || 'agent-hangzhou-approved-demo';
        if (!memberSelect?.options?.length) memberId = sessionStorage.getItem('zxh-demo-agent-member') || '';
      } catch {}

      let mirror = null;
      try { mirror = JSON.parse(localStorage.getItem(PERM_MIRROR_KEY) || 'null'); } catch {}
      const ag = mirror?.agents?.[agentId] || null;
      const mem = (ag?.members && (ag.members[memberId] || (!memberId ? ag.members[''] : null))) || null;

      const optLabel = memberSelect?.options?.[memberSelect.selectedIndex]?.textContent || topUsername?.textContent || '陈经理';
      const cleanName = (mem?.name || optLabel.replace(/（.*?）/g, '').trim() || '陈经理');
      const memberKey = memberId || '__owner__';
      const username = mem?.username || (memberId === 'agent-user-hangzhou-lin' ? 'ag_lin' : memberId === 'agent-user-hangzhou-demo' ? 'hz_service_demo' : (ag?.username || 'hz_qihang_approved'));
      const isBaseAdmin = mem ? Boolean(mem.isBaseAdmin || mem.isOwner) : (!memberId || /管理员/.test(optLabel));

      let effectiveFeatureIds = null;
      if (mem && Array.isArray(mem.effectiveFeatureIds)) {
        effectiveFeatureIds = mem.effectiveFeatureIds;
      } else if (memberId === 'agent-user-hangzhou-demo' || /服务专员/.test(optLabel)) {
        effectiveFeatureIds = ['SCHOOL_VIEW', 'AGENT_PROFILE_VIEW', 'SCHOOL_ACCOUNT_VIEW', 'MC_PRICE_VIEW', 'MC_STAT_VIEW', 'MC_ORDER_VIEW', 'MC_REFUND_VIEW', 'MC_REFUND_APPLY_VIEW', 'SETTLEMENT_VIEW'];
      }

      const ident = {
        agentId: agentId || 'agent-hangzhou-approved-demo',
        memberId,
        memberKey,
        memberName: cleanName,
        username,
        isBaseAdmin,
        effectiveFeatureIds,
      };
      try {
        localStorage.setItem(ACTIVE_IDENTITY_KEY, JSON.stringify({
          agentId: ident.agentId,
          memberId: ident.memberId,
          memberKey: ident.memberKey,
          memberName: ident.memberName,
          username: ident.username,
          isBaseAdmin: ident.isBaseAdmin,
        }));
      } catch {}
      return ident;
    }

    function hasLivePerm(featureId) {
      if (!featureId) return true;
      const ident = resolveLiveIdentity();
      if (Array.isArray(ident.effectiveFeatureIds)) {
        return ident.effectiveFeatureIds.includes(featureId);
      }
      return featureId !== 'MC_STAT_SHIP';
    }

    function canPayMoralBatch() {
      return hasLivePerm('MC_STAT_PAY') || hasLivePerm('MC_STAT_CONFIRM') || hasLivePerm('MC_STAT_ORDER');
    }

    function canRechargeWallet() {
      return hasLivePerm('WALLET_RECHARGE');
    }

    function canReapplyOfflineRecharge() {
      return hasLivePerm('WALLET_RECHARGE') || hasLivePerm('WALLET_OFFLINE_APP_OP');
    }

    function fmtYuanK(v) {
      const n = Number(v || 0);
      return (n < 0 ? '-' : '') + '¥' + Math.abs(n).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    }

    function fmtNumK(v) {
      return Number(v || 0).toLocaleString('zh-CN');
    }

    function fmtFaceScoreVal(v) {
      const n = Math.round(Number(v || 1));
      return String(Math.max(1, Math.min(999, Number.isFinite(n) ? n : 1)));
    }

    function moralCatRank(cat) {
      const c = window.MCAgentData?.normalizeCategory ? window.MCAgentData.normalizeCategory(cat) : String(cat || '');
      return c === '二维码点评卡' ? 0 : 1;
    }

    function loadLiveMoralState() {
      try {
        if (window.MCAgentData && typeof window.MCAgentData.loadState === 'function') {
          return window.MCAgentData.loadState();
        }
        return JSON.parse(localStorage.getItem(AGENT_BIZ_KEY) || 'null');
      } catch {
        return null;
      }
    }

    function computeInPlaceMpSnapshot(payBatchNo) {
      const D = window.MCAgentData;
      const hub = window.ZXHMoralCrossHub || null;
      const freshSt = loadLiveMoralState() || { orders: [], schools: [], walletTxns: [], rechargeOrders: [] };
      const liveModels = (D && typeof D.getAuthorizedMoralModels === 'function') ? D.getAuthorizedMoralModels() : [];
      const modelPriceMap = new Map(liveModels.map(m => [m.id, m]));
      const catPriceMap = new Map(liveModels.map(m => [D.normalizeCategory(m.category), m]));

      const allMpOrders = (freshSt.orders || []).filter(o => o && o.payBatchNo === payBatchNo);
      const activeOrders = [];
      const cancelledOrders = [];
      let alreadyOrdered = false;

      allMpOrders.forEach(o => {
        const stNorm = (o.status === '待支付' || o.status === '待下单' || o.status === '待确认') ? '待生产' : (o.status === '已收货' ? '已签收' : o.status);
        if (stNorm === '待生产' && !o.walletPaid && !o.batchNo && !o.excludedFromStats) {
          activeOrders.push(o);
        } else if (stNorm === '已取消') {
          cancelledOrders.push(o);
        } else if (['生产中', '已发货', '已签收', '已完成'].includes(stNorm) || o.walletPaid || o.batchNo) {
          alreadyOrdered = true;
        }
      });

      const head = activeOrders[0] || cancelledOrders[0] || allMpOrders[0] || null;
      const scObj = head ? ((freshSt.schools || []).find(s => s.id === head.schoolId || s.name === head.schoolName) || { id: head.schoolId, name: head.schoolName }) : null;
      const own = (hub && head) ? hub.resolveSchoolOwnership(head.schoolId || head.schoolName, head) : null;
      const ownOk = !own || (own.mode === '代理' && own.agentId === freshSt.agentId);

      const lines = [];
      const dkListForHub = [];
      let totalQty = 0, freeQty = 0, paidQty = 0, dueAmount = 0;

      const sortedActiveOrders = [...activeOrders].sort((a, b) => {
        const ca = moralCatRank(a.items?.[0]?.category);
        const cb = moralCatRank(b.items?.[0]?.category);
        return (ca - cb) || String(a.orderNo || '').localeCompare(String(b.orderNo || ''));
      });

      sortedActiveOrders.forEach(o => {
        (o.items || []).forEach(it => {
          const cat = D ? D.normalizeCategory(it.category) : String(it.category || '二维码点评卡');
          const liveModel = modelPriceMap.get(it.modelId) || catPriceMap.get(cat);
          const pr = hub ? hub.resolveChannelUnitPrice(it.modelId || cat, '代理', freshSt.agentId) : null;
          const unitP = (pr && pr.ok) ? Number(pr.unitPrice) : (liveModel ? Number(liveModel.channelPrice) : Number(it.unitPrice || 0));
          const modelStatus = (pr && pr.ok) ? '启用' : (liveModel ? liveModel.status : '启用');
          const rawTotN = Math.max(0, Number(it.freeQty || 0) + Number(it.paidQty || 0));
          const freeN = 0;
          const paidN = rawTotN;
          const lineAmt = Number((paidN * unitP).toFixed(2));

          totalQty += rawTotN;
          paidQty += paidN;
          dueAmount = Number((dueAmount + lineAmt).toFixed(2));

          dkListForHub.push({
            dkNo: o.orderNo,
            modelId: it.modelId || (liveModel ? liveModel.id : ''),
            category: cat,
            qty: rawTotN,
            giftQty: 0,
            paidQty: paidN,
            unitPrice: unitP,
            status: '待生产',
          });

          lines.push({
            seq: lines.length + 1,
            orderNo: o.orderNo,
            cancelled: false,
            category: cat,
            modelId: it.modelId,
            modelName: D ? D.normalizeMoralText(it.modelName) : (it.modelName || cat),
            modelStatus,
            cardName: D ? D.normalizeMoralText(it.cardName) : (it.cardName || '--'),
            dimension: it.dimension || '--',
            evalItem: it.evalItem || '--',
            growthScore: it.growthScore,
            totalQty: rawTotN,
            freeQty: 0,
            paidQty: paidN,
            unitPrice: unitP,
            lineAmount: lineAmt,
          });
        });
      });

      const cancelledLines = [];
      cancelledOrders.forEach(o => {
        (o.items || []).forEach(it => {
          const totN = Number(it.freeQty || 0) + Number(it.paidQty || 0);
          cancelledLines.push({
            orderNo: o.orderNo,
            cancelled: true,
            category: D ? D.normalizeCategory(it.category) : (it.category || ''),
            modelName: D ? D.normalizeMoralText(it.modelName) : (it.modelName || ''),
            cardName: D ? D.normalizeMoralText(it.cardName) : (it.cardName || ''),
            dimension: it.dimension || '--',
            evalItem: it.evalItem || '--',
            growthScore: it.growthScore,
            totalQty: totN,
            freeQty: 0,
            paidQty: totN,
            unitPrice: Number(it.unitPrice || 0),
            lineAmount: 0,
          });
        });
      });
      cancelledLines.sort((a, b) => (moralCatRank(a.category) - moralCatRank(b.category)) || String(a.orderNo || '').localeCompare(String(b.orderNo || '')));

      const hubQuote = hub
        ? hub.buildMpQuoteSnapshot({
            mpNo: payBatchNo,
            schoolId: head?.schoolId || '',
            schoolName: head?.schoolName || '',
            agentId: freshSt.agentId,
            mode: '代理',
            dkList: dkListForHub,
          })
        : {
            canConfirm: lines.length > 0 && totalQty > 0 && lines.every(l => l.modelStatus === '启用' && l.unitPrice >= 0.01),
            blockReason: lines.length === 0 ? '该批次下已无有效办理记录，无法支付' : '',
            payableYuan: dueAmount,
            snapshotKey: `${payBatchNo}#${dueAmount.toFixed(2)}#${lines.map(l => `${l.orderNo}:${l.totalQty}:${l.freeQty}:${l.paidQty}:${l.unitPrice.toFixed(2)}`).join('|')}`,
          };

      const idReady = !D || typeof D.isIdentityReady !== 'function' || D.isIdentityReady();
      const canConfirm = Boolean(idReady && ownOk && hubQuote.canConfirm && activeOrders.length > 0 && totalQty > 0);
      const blockReason = !idReady
        ? '当前代理商身份未就绪，无法结算支付'
        : (!ownOk ? '该学校当前不归属本代理商，无法结算支付' : (hubQuote.blockReason || (!activeOrders.length || totalQty <= 0 ? '有效办理记录为空或总张数为 0，禁止支付' : '')));

      if (canConfirm) {
        dueAmount = Number(hubQuote.payableYuan.toFixed(2));
      }

      return {
        freshSt,
        payBatchNo,
        schoolId: head?.schoolId || '',
        schoolName: head?.schoolName || '合作学校',
        academicYear: head?.academicYear || (D?.DEFAULT_ACADEMIC_YEAR || '2026-2027学年'),
        region: (own && own.regionText) || (head && D ? D.formatRegionText(head.province, head.city, head.district) : (head?.regionText || '--')),
        submitTime: head?.submitTime || '',
        activeOrderNos: activeOrders.map(o => o.orderNo),
        activeCount: activeOrders.length,
        allCancelled: allMpOrders.length > 0 && activeOrders.length === 0 && !alreadyOrdered,
        alreadyOrdered,
        canConfirm,
        blockReason,
        totalQty,
        freeQty,
        paidQty,
        dueAmount,
        lines,
        cancelledLines,
        snapshotKey: hubQuote.snapshotKey,
      };
    }

    function currentOperator() {
      const ident = resolveLiveIdentity();
      const hit = Object.entries(AGENT_USERS).find(([, v]) => v === ident.memberName);
      return {
        id: ident.memberKey,
        legacyId: hit ? hit[0] : (ident.memberId ? `mem_${ident.memberId}` : 'ag_zhou'),
        username: ident.username || 'ag_zhou',
        name: ident.memberName,
        operatorDisplay: `${ident.memberName}（${ident.username || 'ag_zhou'}）`,
        memberKey: ident.memberKey,
        agentId: ident.agentId,
        isBaseAdmin: ident.isBaseAdmin,
      };
    }

    function buildLiveMoralCardTodos() {
      const ident = resolveLiveIdentity();
      if (!canPayMoralBatch()) return [];
      try {
        const mcSt = loadLiveMoralState();
        const mpNos = new Set();
        if (mcSt && Array.isArray(mcSt.orders)) {
          mcSt.orders.forEach(o => {
            if (!o || o.excludedFromStats) return;
            if (o.agentId && o.agentId !== ident.agentId) return;
            if (!o.agentId && ident.agentId !== 'agent-hangzhou-approved-demo') return;
            const stNorm = (o.status === '待支付' || o.status === '待下单' || o.status === '待确认') ? '待生产' : o.status;
            if (stNorm !== '待生产' || o.walletPaid || o.batchNo) return;
            const pbNo = o.payBatchNo || o.submitBatchNo || o.mpNo;
            if (pbNo) mpNos.add(pbNo);
          });
        }
        const out = [];
        mpNos.forEach(pbNo => {
          const snap = computeInPlaceMpSnapshot(pbNo);
          if (snap.alreadyOrdered || snap.allCancelled || snap.activeCount <= 0 || snap.totalQty <= 0) return;
          out.push({
            id: 'mc-mp-' + pbNo,
            isMoralBatch: true,
            payBatchNo: pbNo,
            type: '待生产',
            school: snap.schoolName || '合作学校',
            orderCount: snap.lines.length,
            cardCount: snap.totalQty,
            dueAmount: snap.dueAmount,
            submitTime: snap.submitTime || '',
            waitSinceMs: parseTimeMs(snap.submitTime, Date.now()),
          });
        });
        return out;
      } catch {
        return [];
      }
    }

    function buildLiveRejectedRechargeTodos() {
      const ident = resolveLiveIdentity();
      if (!canReapplyOfflineRecharge()) return [];
      try {
        const mcSt = loadLiveMoralState();
        const list = mcSt?.rechargeOrders;
        if (!Array.isArray(list)) return [];
        const out = [];
        list.forEach(r => {
          if (!r || r.channelType !== 'OFFLINE_AUDIT' || r.status !== '已驳回') return;
          if (r.reappliedToNo || r.ignoredTodo) return;
          if (r.agentId && r.agentId !== ident.agentId) return;
          if (!r.agentId && ident.agentId !== 'agent-hangzhou-approved-demo') return;
          const rejTime = r.finishedAt || r.createdAt || '';
          out.push({
            id: 'mc-wra-' + r.payOrderNo,
            isMoralWraReject: true,
            wraNo: r.payOrderNo,
            type: '充值驳回待重提',
            school: r.payOrderNo,
            amount: Number(r.amount || 0),
            rejectReason: r.auditRemark || '请核对打款信息与回单后重新提交',
            rejectTime: rejTime,
            waitSinceMs: parseTimeMs(rejTime, Date.now()),
          });
        });
        return out;
      } catch {
        return [];
      }
    }

    function visiblePendingTodosForCurrentUser(st) {
      const ident = resolveLiveIdentity();
      const badgeTodos = (ident.agentId === 'agent-hangzhou-approved-demo' && hasLivePerm('BADGE_STATS_VIEW'))
        ? (st.todos || [])
        : [];
      return [...badgeTodos, ...buildLiveMoralCardTodos(), ...buildLiveRejectedRechargeTodos()]
        .sort((a, b) => Number(a.waitSinceMs || 0) - Number(b.waitSinceMs || 0));
    }

    function visibleHandledTodosForCurrentUser(st) {
      const cutoff = Date.now() - TODO_DONE_DAYS * DAY_MS;
      const me = currentOperator();
      return (st.handled || [])
        .filter(h => {
          if (typeof h.handledAt !== 'number' || h.handledAt < cutoff) return false;
          if (h.agentId && h.agentId !== me.agentId) return false;
          if (h.operatorId === me.memberKey || h.operatorId === me.id) return true;
          if (me.memberKey === '__owner__' && h.operatorId === 'ag_zhou' && !String(h.id || '').startsWith('ag-mc-done-')) return true;
          return false;
        })
        .slice()
        .sort((a, b) => b.handledAt - a.handledAt);
    }

    function isNoticeReadForIdentity(n, ident) {
      const bag = (n.readBy && typeof n.readBy === 'object') ? n.readBy : ((n.readByMap && typeof n.readByMap === 'object') ? n.readByMap : null);
      if (bag) {
        if (Object.prototype.hasOwnProperty.call(bag, ident.memberKey)) return Boolean(bag[ident.memberKey]);
        if (ident.username && Object.prototype.hasOwnProperty.call(bag, ident.username)) return Boolean(bag[ident.username]);
      }
      return Boolean(n.read);
    }

    function visibleNotificationsForCurrentUser(st) {
      const ident = resolveLiveIdentity();
      const cutoff = Date.now() - RETENTION_DAYS * DAY_MS;
      const localList = (ident.agentId === 'agent-hangzhou-approved-demo' ? (st.notifications || []) : [])
        .filter(n => typeof n.createdAt === 'number' && n.createdAt >= cutoff);

      const sharedList = readSharedAuditNotices().filter(n => {
        const ts = typeof n.createdAt === 'number' ? n.createdAt : parseTimeMs(n.createdAt, Date.now());
        n.createdAt = ts;
        if (ts < cutoff) return false;
        if (n.agentId && n.agentId !== ident.agentId) return false;
        const hitRecipient = Array.isArray(n.recipients) && (n.recipients.includes(ident.memberKey) || n.recipients.includes(ident.username) || (ident.isBaseAdmin && n.recipients.includes('ag_zhou')));
        return Boolean(ident.isBaseAdmin || n.applicantId === ident.memberKey || hitRecipient);
      });

      const mergedMap = new Map();
      [...sharedList, ...localList].forEach(n => {
        if (!n || !n.id || mergedMap.has(n.id)) return;
        mergedMap.set(n.id, {
          ...n,
          _isRead: isNoticeReadForIdentity(n, ident),
        });
      });

      return [...mergedMap.values()].sort((a, b) => b.createdAt - a.createdAt);
    }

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
          const cleanName = activeM.label.replace(/（.*?）/g, '').trim() || '周启航';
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

    function postToTradeFrames(msg) {
      document.querySelectorAll('iframe').forEach(f => {
        try {
          if (f.src && f.src.includes('agent-trade/index.html') && f.contentWindow) {
            f.contentWindow.postMessage(msg, location.origin);
          }
        } catch {}
      });
    }

    function broadcastBizRefreshToFrames() {
      document.querySelectorAll('iframe').forEach(f => {
        try {
          f.contentWindow?.postMessage({ channel: 'zxh-shell-nav-v1', type: 'refresh' }, location.origin);
        } catch {}
      });
    }

    function broadcastIdentityToFrames(agentVal, memberVal) {
      try {
        const mirror = JSON.parse(localStorage.getItem(PERM_MIRROR_KEY) || 'null');
        if (mirror && typeof mirror === 'object') {
          mirror.activeAgentId = agentVal;
          mirror.activeMemberId = memberVal;
          localStorage.setItem(PERM_MIRROR_KEY, JSON.stringify(mirror));
        }
      } catch {}
      resolveLiveIdentity();
      document.querySelectorAll('iframe').forEach(f => {
        try {
          f.contentWindow?.postMessage({ channel: 'zxh-agent-identity-v1', agentId: agentVal, memberId: memberVal }, location.origin);
        } catch {}
      });
    }

    agentSelect.addEventListener('change', () => {
      const val = agentSelect.value;
      try {
        sessionStorage.setItem('zxh-demo-agent', val);
        sessionStorage.setItem('zxh-demo-agent-member', '');
      } catch {}
      postToChannelFrame({ type: 'changeAgent', value: val });
      broadcastIdentityToFrames(val, '');
      state = loadState();
      updateTopBadges();
      if (activeDrawer) renderDrawer();
    });

    memberSelect.addEventListener('change', () => {
      const val = memberSelect.value;
      try { sessionStorage.setItem('zxh-demo-agent-member', val); } catch {}
      const opt = memberSelect.options[memberSelect.selectedIndex];
      if (opt) {
        const cleanName = opt.textContent.replace(/（.*?）/g, '').trim() || '周启航';
        topUsername.textContent = cleanName;
        topAvatar.textContent = cleanName.slice(0, 1);
      }
      postToChannelFrame({ type: 'changeMember', value: val });
      broadcastIdentityToFrames(agentSelect.value, val);
      state = loadState();
      updateTopBadges();
      if (activeDrawer) renderDrawer();
    });

    btnDemoReset.addEventListener('click', () => {
      if (!postToChannelFrame({ type: 'openDemoReset' })) {
        window.UnifiedShell?.navigate?.('agentSchoolCustomer', { demoReset: '1' });
      }
    });

    // 创建 420px 待办/消息通知列表抽屉
    const mask = document.createElement('div');
    mask.className = 'zxh-drawer-mask';
    const drawer = document.createElement('aside');
    drawer.className = 'zxh-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-hidden', 'true');
    document.body.append(mask, drawer);

    function updateTopBadges() {
      const pendingCount = visiblePendingTodosForCurrentUser(state).length;
      if (pendingCount > 0) {
        todoBadge.textContent = pendingCount > 99 ? '99+' : String(pendingCount);
        todoBadge.hidden = false;
        btnTodo.setAttribute('aria-label', `待办，${pendingCount} 项待处理`);
      } else {
        todoBadge.hidden = true;
        btnTodo.setAttribute('aria-label', '待办，暂无待处理');
      }

      const retained = visibleNotificationsForCurrentUser(state);
      const unreadCount = retained.filter(n => !n._isRead).length;
      notifyDot.hidden = unreadCount === 0;
      btnNotify.setAttribute('aria-label', unreadCount > 0 ? `消息通知，${unreadCount} 条未读` : '消息通知');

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
      closeDetailDrawer();
      state = loadState();
      stopTodoTimer();
      activeDrawer = type;

      // 2.6：每次打开恢复默认页签与筛选，关闭抽屉后不记忆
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
      const pendingList = visiblePendingTodosForCurrentUser(state);
      const handledList = visibleHandledTodosForCurrentUser(state);
      const isPending = todoTab === 'pending';
      const me = currentOperator();

      let bodyHtml = '';
      if (isPending) {
        bodyHtml = pendingList.length
          ? pendingList.map(item => {
              const claim = claimOf(item.id);
              const isOtherBusy = claim && claim.by !== me.memberKey && claim.by !== me.legacyId;
              const busyName = isOtherBusy ? (claim.name || AGENT_USERS[claim.by] || claim.by) : '';
              let descHtml = '';
              if (item.isMoralBatch) {
                descHtml = `${item.orderCount} 款共 ${fmtNumK(item.cardCount)} 张 · 应付 <b>${esc(fmtYuanK(item.dueAmount || 0))}</b> · 提报 ${esc((item.submitTime || '').slice(5, 16))}`;
              } else if (item.isMoralWraReject) {
                descHtml = `打款 <b>${esc(fmtYuanK(item.amount || 0))}</b> · 驳回：${esc(item.rejectReason || '--')}`;
              } else {
                descHtml = `待生产 ${item.orderCount} 单 · ${item.cardCount} 张，确认后进入生产`;
              }
              return (
                `<article class="zxh-todo-item" data-todo-pending="${esc(item.id)}" tabindex="0">` +
                  `<div class="zxh-todo-r1">` +
                    `<span class="zxh-todo-tp ${item.isMoralWraReject ? 'warn' : ''}">${esc(item.type || '确认下单')}</span>` +
                    `<span class="zxh-todo-who">${esc(item.school)}</span>` +
                    (item.isMoralWraReject ? `<button type="button" class="zxh-todo-ignore-btn" style="margin-left:auto" data-todo-ignore-wra="${esc(item.wraNo)}">忽略</button>` : '') +
                  `</div>` +
                  `<div class="zxh-todo-r2">` +
                    `<span class="zxh-todo-obj" title="${esc(item.isMoralWraReject ? item.rejectReason : '')}">${descHtml}</span>` +
                    (busyName ? `<span class="zxh-todo-busy">${esc(busyName)} 处理中</span>` : '') +
                    `<span class="zxh-todo-wt">已等待 ${esc(formatWaitDuration(item.waitSinceMs))}</span>` +
                  `</div>` +
                `</article>`
              );
            }).join('')
          : `<div class="zxh-drawer-empty">${ICONS.emptyTodo}<div>暂无待处理事项</div></div>`;
      } else {
        bodyHtml = handledList.length
          ? handledList.map(item => {
              const desc = item.isMoralHandledWra
                ? (item.newWraNo ? `原单 ${esc(item.origWraNo)} → 新单 ${esc(item.newWraNo)} · ${esc(fmtYuanK(item.amount || 0))}` : `原单 ${esc(item.origWraNo)} · ${esc(fmtYuanK(item.amount || 0))}`)
                : `批次 ${esc(item.batchNo)} · ${item.orderCount} ${item.isMoralHandledPay ? '款' : '单'} · ${fmtNumK(item.cardCount)} 张`;
              return (
                `<article class="zxh-todo-item" data-todo-done="${esc(item.id)}" tabindex="0">` +
                  `<div class="zxh-todo-r1">` +
                    `<span class="zxh-todo-tp ${item.isMoralHandledWra ? 'warn' : ''}">${esc(item.type || '确认下单')}</span>` +
                    `<span class="zxh-todo-who">${esc(item.school)}</span>` +
                  `</div>` +
                  `<div class="zxh-todo-r2">` +
                    `<span class="zxh-todo-obj">${desc}</span>` +
                    `<span class="zxh-todo-done-tag">${esc(item.result || '已下单')}</span>` +
                    `<span class="zxh-todo-wt">${esc(formatMonthDayHM(item.handledAt))}</span>` +
                  `</div>` +
                `</article>`
              );
            }).join('')
          : `<div class="zxh-drawer-empty">${ICONS.emptyTodo}<div>近 7 天没有处理过的事项</div></div>`;
      }

      drawer.setAttribute('aria-label', '待办');
      drawer.innerHTML =
        `<div class="zxh-drawer-hd">` +
          `<h2 class="zxh-drawer-title">${ICONS.todo}<span>待办</span></h2>` +
          `<div class="zxh-drawer-hd-actions">` +
            `<button type="button" class="zxh-drawer-close" data-drawer-close aria-label="关闭待办抽屉">×</button>` +
          `</div>` +
        `</div>` +
        `<div class="zxh-drawer-tabs" role="tablist">` +
          `<button type="button" role="tab" aria-selected="${isPending}" class="zxh-drawer-tab ${isPending ? 'active' : ''}" data-todo-tab="pending">待处理${pendingList.length ? `<span class="zxh-drawer-tab-count">${pendingList.length}</span>` : ''}</button>` +
          `<button type="button" role="tab" aria-selected="${!isPending}" class="zxh-drawer-tab ${!isPending ? 'active' : ''}" data-todo-tab="handled">我已处理</button>` +
        `</div>` +
        `<div class="zxh-drawer-todo-hint">${isPending ? '按等待时间升序排列，等待最久的在最前（点击原地处理，不跳转页面）' : '仅展示当前登录账号本人近 7 天处理过的事项'}</div>` +
        `<div class="zxh-drawer-body">${bodyHtml}</div>`;
    }

    function renderNotifyDrawer() {
      const retained = visibleNotificationsForCurrentUser(state);
      const unreadCount = retained.filter(n => !n._isRead).length;

      const daysNum = parseInt(notifyDays, 10) || RETENTION_DAYS;
      const timeCutoff = Date.now() - daysNum * DAY_MS;

      const filtered = retained.filter(n => {
        if (notifyTab === 'unread' && n._isRead) return false;
        if (notifyTab === 'read' && !n._isRead) return false;
        if (notifyCategory && normalizeAuditNoticeCategory(n.category, n.sharedType) !== notifyCategory && n.category !== notifyCategory) return false;
        if (n.createdAt < timeCutoff) return false;
        return true;
      });

      const listHtml = filtered.length
        ? filtered.map(n =>
            `<article class="zxh-notify-item ${n._isRead ? '' : 'unread'}" data-notify-id="${esc(n.id)}" tabindex="0">` +
              (n._isRead ? '' : '<span class="zxh-notify-dot" aria-label="未读"></span>') +
              `<h3 class="zxh-notify-title">${esc(n.title)}</h3>` +
              `<p class="zxh-notify-desc">${esc(n.body)}</p>` +
              `<div class="zxh-notify-meta">${esc(formatDateTime(n.createdAt))}</div>` +
            `</article>`
          ).join('')
        : `<div class="zxh-drawer-empty">${ICONS.emptyNotify}<div>暂无对应的消息</div></div>`;

      const categories = [
        ['', '全部类别'],
        ['充值审核结果', '充值审核结果'],
        ['退款审核结果', '退款审核结果'],
        ['合作申请', '合作申请'],
        ['学校入库申请', '学校入库申请'],
        ['退款申请', '退款申请'],
        ['提现', '提现'],
        ['反馈回复', '反馈回复']
      ];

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
          `<button type="button" role="tab" aria-selected="${notifyTab === 'unread'}" class="zxh-drawer-tab ${notifyTab === 'unread' ? 'active' : ''}" data-notify-tab="unread">未读${unreadCount ? `<span class="zxh-drawer-tab-count">${unreadCount}</span>` : ''}</button>` +
          `<button type="button" role="tab" aria-selected="${notifyTab === 'read'}" class="zxh-drawer-tab ${notifyTab === 'read' ? 'active' : ''}" data-notify-tab="read">已读</button>` +
          `<button type="button" role="tab" aria-selected="${notifyTab === 'all'}" class="zxh-drawer-tab ${notifyTab === 'all' ? 'active' : ''}" data-notify-tab="all">全部消息</button>` +
        `</div>` +
        `<div class="zxh-drawer-filters">` +
          `<select class="zxh-drawer-select" data-notify-category aria-label="消息类别">` +
            categories.map(([val, label]) => `<option value="${esc(val)}" ${notifyCategory === val ? 'selected' : ''}>${esc(label)}</option>`).join('') +
          `</select>` +
          `<select class="zxh-drawer-select" data-notify-days aria-label="时间范围">` +
            `<option value="7" ${notifyDays === '7' ? 'selected' : ''}>近 7 天</option>` +
            `<option value="30" ${notifyDays === '30' ? 'selected' : ''}>近 30 天</option>` +
            `<option value="180" ${notifyDays === '180' ? 'selected' : ''}>近 180 天</option>` +
          `</select>` +
        `</div>` +
        `<div class="zxh-drawer-hint">${ICONS.info}<span>系统保留过去 180 天内消息；已读状态按当前登录账号独立隔离</span></div>` +
        `<div class="zxh-drawer-body">${listHtml}</div>`;
    }

    function renderDrawer() {
      if (activeDrawer === 'todo') renderTodoDrawer();
      else if (activeDrawer === 'notify') renderNotifyDrawer();
    }

    // ==================== 待办：同事正在处理确认框 & 确认下单弹窗 ====================
    function closeTodoModal(releaseClaim = true) {
      if (releaseClaim && activeClaimId) {
        const me = currentOperator();
        claimRelease(activeClaimId, me.id);
        activeClaimId = '';
      }
      if (todoModalEl) {
        try { todoModalEl.remove(); } catch {}
        todoModalEl = null;
      }
    }

    function openColleagueBusyModal(todoItem, claimInfo) {
      closeTodoModal(false);
      const colleague = claimInfo.name || AGENT_USERS[claimInfo.by] || claimInfo.by;
      const mins = Math.max(1, Math.round((Date.now() - Number(claimInfo.at || Date.now())) / 60000));
      const modal = document.createElement('div');
      modal.className = 'zxh-todo-modal-mask';
      modal.innerHTML =
        `<div class="zxh-todo-modal narrow" role="dialog" aria-modal="true" aria-label="同事正在处理">` +
          `<div class="zxh-todo-modal-hd"><span>同事正在处理</span><button type="button" class="zxh-todo-modal-x" data-tm-cancel aria-label="关闭">×</button></div>` +
          `<div class="zxh-todo-modal-bd">『${esc(colleague)}』正在处理这一条（${mins} 分钟前打开），同时处理可能重复核对。仍要打开吗？</div>` +
          `<div class="zxh-todo-modal-ft">` +
            `<button type="button" class="zxh-mbtn" data-tm-cancel>取消</button>` +
            `<button type="button" class="zxh-mbtn pri" data-tm-proceed>仍要打开</button>` +
          `</div>` +
        `</div>`;
      modal.addEventListener('click', e => {
        if (e.target === modal || e.target.closest('[data-tm-cancel]')) {
          closeTodoModal(false);
          return;
        }
        if (e.target.closest('[data-tm-proceed]')) {
          closeTodoModal(false);
          closeDrawer();
          openConfirmOrderModal(todoItem, true);
        }
      });
      document.body.appendChild(modal);
      todoModalEl = modal;
    }

    // ==================== 原地《支付并生产》合并弹窗（绝不跳转底层菜单页） ====================
    function resolveInPlaceShipAddr(addrType, schoolId, schoolName, stateObj) {
      const D = window.MCAgentData;
      if (addrType === 'AGENT') {
        if (D && typeof D.normalizeAgentAddresses === 'function') D.normalizeAgentAddresses(stateObj);
        const a = (stateObj && stateObj.agentDefaultAddress) || {};
        const receiver = String(a.receiver || '').trim();
        const phone = String(a.phone || '').trim();
        const address = String(a.address || '').trim();
        const complete = Boolean(receiver && phone && address);
        return { complete, receiver, phone, address, sig: `${receiver}|${phone}|${address}` };
      }
      const sc = ((stateObj && stateObj.schools) || []).find(s => s && (s.id === schoolId || s.name === schoolName)) || {};
      const receiver = String(sc.receiver || '').trim();
      const phone = String(sc.phone || '').trim();
      const address = String(sc.address || '').trim();
      const complete = Boolean(receiver && phone && address);
      return { complete, receiver, phone, address, sig: `${receiver}|${phone}|${address}` };
    }

    function openInPlaceMoralPayModal(payBatchNo, claimId) {
      const D = window.MCAgentData;
      if (!D) {
        showOuterToast('数据模块未加载就绪，请稍后重试');
        return;
      }
      let snap = computeInPlaceMpSnapshot(payBatchNo);
      if (snap.alreadyOrdered || snap.allCancelled || snap.activeCount <= 0 || snap.totalQty <= 0) {
        closeTodoModal(true);
        updateTopBadges();
        if (activeDrawer === 'todo') renderTodoDrawer();
        showOuterToast(snap.alreadyOrdered ? '该批次已完成支付并生产' : (snap.blockReason || '该批次已取消'));
        return;
      }

      closeDrawer();
      closeTodoModal(true);
      const me = currentOperator();
      activeClaimId = claimId || ('mc-mp-' + payBatchNo);
      claimSet(activeClaimId, me.memberKey, me.name);

      let staleDetected = false;
      let isSubmitting = false;
      let selectedAddrType = '';
      let selectedAddrSig = '';
      const modal = document.createElement('div');
      modal.className = 'zxh-todo-modal-mask';

      function syncAddrSelection(stateObj) {
        const schoolAddr = resolveInPlaceShipAddr('SCHOOL', snap.schoolId, snap.schoolName, stateObj);
        const agentAddr = resolveInPlaceShipAddr('AGENT', snap.schoolId, snap.schoolName, stateObj);
        const bothComplete = schoolAddr.complete && agentAddr.complete;
        if (selectedAddrType === 'SCHOOL' && !schoolAddr.complete && agentAddr.complete) {
          selectedAddrType = 'AGENT';
          selectedAddrSig = agentAddr.sig;
        } else if (selectedAddrType === 'AGENT' && !agentAddr.complete && schoolAddr.complete) {
          selectedAddrType = 'SCHOOL';
          selectedAddrSig = schoolAddr.sig;
        } else if (!selectedAddrType) {
          if (schoolAddr.complete) { selectedAddrType = 'SCHOOL'; selectedAddrSig = schoolAddr.sig; }
          else if (agentAddr.complete) { selectedAddrType = 'AGENT'; selectedAddrSig = agentAddr.sig; }
        }
        const chosen = selectedAddrType === 'AGENT' ? agentAddr : (selectedAddrType === 'SCHOOL' ? schoolAddr : null);
        if (chosen && chosen.complete && !selectedAddrSig) selectedAddrSig = chosen.sig;
        return { schoolAddr, agentAddr, bothComplete, chosen, addrReady: Boolean(chosen && chosen.complete) };
      }

      function paint() {
        const wl = D.computeUnifiedWallet(snap.freshSt);
        const totalPayable = Number(snap.dueAmount.toFixed(2));
        const isZeroOrder = snap.canConfirm && snap.activeCount > 0 && snap.totalQty > 0 && totalPayable === 0;
        const canPay = canPayMoralBatch() && (!D.isIdentityReady || D.isIdentityReady());
        const balanceLack = !isZeroOrder && totalPayable > 0 && wl.availableBalance < totalPayable;
        const lackYuan = balanceLack ? Number((totalPayable - wl.availableBalance).toFixed(2)) : 0;
        const expectedAfterYuan = balanceLack ? null : Number((wl.availableBalance - totalPayable).toFixed(2));
        const addrInfo = syncAddrSelection(snap.freshSt);
        const schoolBtnDisabled = !addrInfo.schoolAddr.complete || !addrInfo.bothComplete;
        const agentBtnDisabled = !addrInfo.agentAddr.complete || !addrInfo.bothComplete;
        const submitDisabled = !canPay || !snap.canConfirm || balanceLack || !addrInfo.addrReady || isSubmitting;

        const renderIpAddrCard = (typeKey, title, addrObj, isDisabled) => {
          const isSel = selectedAddrType === typeKey;
          const badgeTxt = !addrObj.complete
            ? '未完善'
            : (!addrInfo.bothComplete && isSel ? '已锁定' : (isSel ? '当前选用' : '点击切换'));
          const badgeStyle = (!addrObj.complete || !addrInfo.bothComplete)
            ? 'background:#f2f4f7;color:#8a93a2'
            : 'background:#eef5ff;color:#2f6bff';
          return `<button type="button" data-ip-addr="${typeKey}" ${isDisabled ? 'disabled' : ''} style="display:flex;flex-direction:column;gap:6px;text-align:left;padding:12px 14px;border:1.5px solid ${isSel ? '#2f6bff' : '#e7ebf3'};border-radius:8px;background:${isDisabled ? '#f6f7f9' : (isSel ? '#f2f7ff' : '#fafbfe')};opacity:${isDisabled ? '.62' : '1'};cursor:${isDisabled ? 'not-allowed' : 'pointer'};width:100%;box-shadow:${isSel ? '0 2px 10px rgba(47,107,255,.10)' : 'none'}">` +
            `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%">` +
              `<span style="display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:600;color:#1f2937">` +
                `<span style="width:15px;height:15px;border-radius:50%;border:1.5px solid ${isSel ? '#2f6bff' : '#c5cddb'};background:${isSel ? '#2f6bff' : '#fff'};box-shadow:${isSel ? 'inset 0 0 0 3px #fff' : 'none'};flex-shrink:0;display:inline-block"></span>` +
                `${esc(title)}` +
              `</span>` +
              `<span style="font-size:11px;padding:1px 7px;border-radius:999px;font-weight:500;${badgeStyle}">${esc(badgeTxt)}</span>` +
            `</div>` +
            `<div style="font-size:12px;color:#667085;line-height:1.55;padding-left:22px;word-break:break-all">` +
              (addrObj.complete
                ? `<div><b style="color:#1f2937">${esc(addrObj.receiver)}</b>　<span class="zxh-nd-mono">${esc(addrObj.phone)}</span></div><div>${esc(addrObj.address)}</div>`
                : `<div style="color:#8a93a2">${esc(typeKey === 'SCHOOL' ? '学校档案暂未完善默认收货地址' : '代理商档案暂未完善默认收货地址')}</div>`) +
            `</div>` +
          `</button>`;
        };

        modal.innerHTML =
          `<div class="zxh-todo-modal wide" role="dialog" aria-modal="true" aria-label="支付并生产">` +
            `<div class="zxh-todo-modal-hd">` +
              `<span>支付并生产 · ${esc(snap.schoolName)}</span>` +
              `<button type="button" class="zxh-todo-modal-x" data-ip-close aria-label="关闭">×</button>` +
            `</div>` +
            `<div class="zxh-todo-modal-bd">` +
              (staleDetected ? `<div class="zxh-ip-warn" role="alert"><span><b>该批次明细或金额已发生变化，请重新确认</b>（已为您刷新为最新明细与金额）</span></div>` : '') +
              (!snap.canConfirm ? `<div class="zxh-ip-warn danger" role="alert"><span><b>${esc(snap.blockReason || '当前批次无法支付并生产')}</b></span></div>` : '') +
              `<div style="border:1px solid #e7ebf3;border-radius:10px;padding:14px 16px;margin-bottom:14px;background:#fff">` +
                `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;flex-wrap:wrap">` +
                  `<span style="font-size:13.5px;font-weight:600;color:#1f2937">收货地址</span>` +
                  `<span style="font-size:12px;color:#8a93a2">${addrInfo.bothComplete ? '请选择本次批次收货方' : (addrInfo.addrReady ? '当前仅单一地址可用，已自动锁定' : '请先完善至少一个收货地址')}</span>` +
                `</div>` +
                `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px" role="radiogroup" aria-label="选择收货地址">` +
                  renderIpAddrCard('SCHOOL', '学校默认地址', addrInfo.schoolAddr, schoolBtnDisabled) +
                  renderIpAddrCard('AGENT', '代理商收货地址', addrInfo.agentAddr, agentBtnDisabled) +
                `</div>` +
                (!addrInfo.addrReady ? `<div class="zxh-ip-warn danger" style="margin-top:10px;margin-bottom:0"><span>学校默认地址与代理商收货地址均未完善，请先完善至少一个收货地址后再操作支付并生产。</span></div>` : '') +
              `</div>` +
              `<div style="border:1px solid #e7ebf3;border-radius:10px;padding:14px 16px;margin-bottom:12px;background:#fff">` +
                `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;flex-wrap:wrap">` +
                  `<span style="font-size:13.5px;font-weight:600;color:#1f2937">订单明细</span>` +
                  `<span style="font-size:12px;color:#667085">有效汇总：<b>${snap.lines.length}</b> 种 · 共 <b>${fmtNumK(snap.totalQty)}</b> 张</span>` +
                `</div>` +
                `<div class="zxh-ip-meta" style="margin-bottom:10px">` +
                  `<div class="zxh-ip-meta-l">` +
                    `<span>学校：<b>${esc(snap.schoolName)}</b>（${esc(snap.region)}）</span>` +
                    `<span>办理学年：<b>${esc(snap.academicYear)}</b></span>` +
                    `<span>提报时间：<b>${esc(snap.submitTime || '--')}</b></span>` +
                  `</div>` +
                `</div>` +
                `<div class="zxh-ip-tbl-wrap" style="margin-bottom:0">` +
                `<table class="zxh-ip-tbl">` +
                  `<thead><tr>` +
                    `<th>办理编号 DK</th><th>产品类别</th><th>款式</th><th>点评卡名称</th><th>两级维度</th><th>点评项</th><th>面值</th><th>办理张数</th><th class="amt">实时渠道单价</th><th class="amt">小计</th>` +
                  `</tr></thead>` +
                  `<tbody>` +
                    (snap.lines.length ? snap.lines.map(r =>
                      `<tr>` +
                        `<td><span class="zxh-nd-mono">${esc(r.orderNo)}</span></td>` +
                        `<td>${esc(r.category)}</td>` +
                        `<td>${esc(r.modelName)}${r.modelStatus !== '启用' ? ' <span class="zxh-nd-tag danger">停用</span>' : ''}</td>` +
                        `<td><b>${esc(r.cardName)}</b></td>` +
                        `<td>${esc(r.dimension)}</td>` +
                        `<td>${esc(r.evalItem || '--')}</td>` +
                        `<td>${fmtFaceScoreVal(r.growthScore)}</td>` +
                        `<td><b>${fmtNumK(r.totalQty)}</b></td>` +
                        `<td class="amt">${fmtYuanK(r.unitPrice)}</td>` +
                        `<td class="amt"><b>${fmtYuanK(r.lineAmount)}</b></td>` +
                      `</tr>`
                    ).join('') : `<tr><td colspan="10" style="text-align:center;color:#8a93a2;padding:24px">暂无有效办理记录</td></tr>`) +
                    snap.cancelledLines.map(r =>
                      `<tr style="opacity:.55;background:#fafafa">` +
                        `<td><span class="zxh-nd-mono">${esc(r.orderNo)}</span> <span class="zxh-nd-tag gray">已取消</span></td>` +
                        `<td>${esc(r.category)}</td>` +
                        `<td>${esc(r.modelName)}</td>` +
                        `<td>${esc(r.cardName)}</td>` +
                        `<td>${esc(r.dimension)}</td>` +
                        `<td>${esc(r.evalItem || '--')}</td>` +
                        `<td>${fmtFaceScoreVal(r.growthScore)}</td>` +
                        `<td>${fmtNumK(r.totalQty)}</td>` +
                        `<td class="amt">${fmtYuanK(r.unitPrice)}</td>` +
                        `<td class="amt">¥0.00</td>` +
                      `</tr>`
                    ).join('') +
                  `</tbody>` +
                `</table>` +
              `</div>` +
              `</div>` +
              (balanceLack
                ? `<div class="zxh-ip-warn danger">` +
                    `<span>预充值钱包可用余额不足（当前可用 <b>${fmtYuanK(wl.availableBalance)}</b>，还差 <b>${fmtYuanK(lackYuan)}</b>）。</span>` +
                    (canRechargeWallet() ? `<button type="button" class="zxh-mbtn pri sm" data-ip-goto-rc="${lackYuan}">去充值</button>` : '') +
                  `</div>`
                : '') +
              `<div class="zxh-ip-sum">` +
                `<span>钱包当前可用余额：<b>${fmtYuanK(wl.availableBalance)}</b></span>` +
                (balanceLack
                  ? `<span style="color:#f5222d">差额：<b>${fmtYuanK(lackYuan)}</b></span>`
                  : `<span>预计扣后余额：<b>${expectedAfterYuan == null ? '--' : fmtYuanK(expectedAfterYuan)}</b></span>`) +
                `<span style="margin-left:auto">本次应付合计：<b style="color:#2f6bff;font-size:16px">${fmtYuanK(totalPayable)}</b></span>` +
              `</div>` +
            `</div>` +
            `<div class="zxh-todo-modal-ft">` +
              `<button type="button" class="zxh-mbtn" data-ip-close>取消</button>` +
              `<button type="button" class="zxh-mbtn pri" data-ip-submit ${submitDisabled ? 'disabled' : ''}>${isZeroOrder ? '确认支付并生产（¥0.00）' : `确认支付并生产（${fmtYuanK(totalPayable)}）`}</button>` +
            `</div>` +
          `</div>`;
      }

      modal.addEventListener('click', e => {
        if (e.target === modal || e.target.closest('[data-ip-close]')) {
          closeTodoModal(true);
          return;
        }
        const addrBtn = e.target.closest('[data-ip-addr]');
        if (addrBtn && !addrBtn.disabled) {
          const nextType = addrBtn.getAttribute('data-ip-addr');
          const nextAddr = resolveInPlaceShipAddr(nextType, snap.schoolId, snap.schoolName, snap.freshSt);
          if (nextAddr.complete) {
            selectedAddrType = nextType;
            selectedAddrSig = nextAddr.sig;
            paint();
          }
          return;
        }
        if (e.target.closest('[data-ip-refresh]')) {
          const next = computeInPlaceMpSnapshot(payBatchNo);
          if (next.alreadyOrdered || next.allCancelled || !next.activeCount || next.totalQty <= 0) {
            closeTodoModal(true);
            updateTopBadges();
            broadcastBizRefreshToFrames();
            showOuterToast(next.alreadyOrdered ? '该批次已完成支付并生产' : (next.blockReason || '该批次下全部办理记录已取消'));
            return;
          }
          snap = next;
          staleDetected = false;
          paint();
          showOuterToast('已刷新为最新订单明细与金额，请核对后支付并生产');
          return;
        }
        const rcBtn = e.target.closest('[data-ip-goto-rc]');
        if (rcBtn) {
          if (!canRechargeWallet()) {
            rcBtn.disabled = true;
            updateTopBadges();
            showOuterToast('权限已变更，请重新查看');
            return;
          }
          const lack = Number(rcBtn.getAttribute('data-ip-goto-rc') || 0);
          closeTodoModal(true);
          openInPlaceWalletRechargeModal({ lackYuan: lack });
          return;
        }
        const subBtn = e.target.closest('[data-ip-submit]');
        if (subBtn) {
          if (isSubmitting) return;
          if (!canPayMoralBatch()) {
            subBtn.disabled = true;
            updateTopBadges();
            showOuterToast('权限已变更，请重新查看');
            return;
          }
          const live = computeInPlaceMpSnapshot(payBatchNo);
          if (live.alreadyOrdered) {
            closeTodoModal(true);
            updateTopBadges();
            broadcastBizRefreshToFrames();
            showOuterToast('该批次已完成支付并生产');
            return;
          }
          const prevDkSet = [...(snap.activeOrderNos || [])].sort().join(',');
          const liveDkSet = [...(live.activeOrderNos || [])].sort().join(',');
          const snapChanged = live.allCancelled
            || live.snapshotKey !== snap.snapshotKey
            || liveDkSet !== prevDkSet
            || Number(live.dueAmount.toFixed(2)) !== Number(snap.dueAmount.toFixed(2));
          if (snapChanged) {
            if (live.allCancelled || live.activeCount <= 0 || live.totalQty <= 0) {
              closeTodoModal(true);
              updateTopBadges();
              broadcastBizRefreshToFrames();
              showOuterToast('该批次明细或金额已发生变化，请重新确认');
              return;
            }
            snap = live;
            staleDetected = true;
            paint();
            showOuterToast('该批次明细或金额已发生变化，请重新确认');
            return;
          }
          if (!live.canConfirm || live.activeCount <= 0 || live.totalQty <= 0) {
            snap = live;
            paint();
            showOuterToast(live.blockReason || '有效明细为空或单价异常，无法支付并生产');
            return;
          }
          const liveAddr = resolveInPlaceShipAddr(selectedAddrType, live.schoolId, live.schoolName, live.freshSt);
          if (!selectedAddrType || !liveAddr.complete) {
            snap = live;
            paint();
            showOuterToast('请先完善默认收货地址后再确认支付并生产');
            return;
          }
          if (selectedAddrSig && selectedAddrSig !== liveAddr.sig) {
            selectedAddrSig = liveAddr.sig;
            snap = live;
            paint();
            showOuterToast('默认收货地址已变更，请重新核对后再确认支付并生产');
            return;
          }
          const wl = D.computeUnifiedWallet(live.freshSt);
          const totalPayable = Number(live.dueAmount.toFixed(2));
          if (totalPayable > 0 && wl.availableBalance < totalPayable) {
            snap = live;
            paint();
            showOuterToast('钱包可用余额不足，请先充值');
            return;
          }

          isSubmitting = true;
          try {
            const freshSt = live.freshSt;
            const op = currentOperator();
            const t = D.nowStr();
            const batchNo = D.genNo('MC', 8);
            let walletTxNo = '';
            if (totalPayable > 0) {
              walletTxNo = D.genNo('WL', 8);
              freshSt.walletTxns.push({
                txNo: walletTxNo,
                type: '消费',
                bizType: '点评卡支付',
                method: '代理商钱包余额扣款',
                amount: -totalPayable,
                time: t,
                payBatchNo: live.payBatchNo,
                batchNo,
                orderNo: live.activeOrderNos[0] || '',
                refNo: batchNo,
                schoolName: live.schoolName,
                summary: `支付并生产德育点评卡 · ${live.schoolName}（批次 ${batchNo}，${live.lines.length}种卡共${live.totalQty}张，关联记录 ${live.activeOrderNos.join('、')}）`,
                operator: op.operatorDisplay,
              });
            }
            const activeSet = new Set(live.activeOrderNos);
            (freshSt.orders || []).forEach(o => {
              if (!activeSet.has(o.orderNo)) return;
              o.batchNo = batchNo;
              o.status = '生产中';
              o.walletPaid = true;
              o.walletTxNo = walletTxNo;
              o.payTime = t;
              o.confirmTime = t;
              o.shipAddrType = selectedAddrType;
              o.shipReceiver = liveAddr.receiver;
              o.shipPhone = liveAddr.phone;
              o.shipAddress = liveAddr.address;
              o.postageType = 'COD';
              o.postagePaidAmount = 0;
              const lineHit = live.lines.find(l => l.orderNo === o.orderNo);
              if (lineHit && o.items?.[0]) {
                o.items[0].freeQty = lineHit.freeQty;
                o.items[0].paidQty = lineHit.paidQty;
                o.items[0].unitPrice = lineHit.unitPrice;
              }
            });
            D.saveState(freshSt);

            state = loadState();
            state.handled = state.handled || [];
            state.handled = state.handled.filter(h => h && h.id !== ('ag-mc-done-' + live.payBatchNo));
            state.handled.unshift({
              id: 'ag-mc-done-' + live.payBatchNo,
              isMoralHandledPay: true,
              type: '待生产',
              school: live.schoolName,
              batchNo,
              orderCount: live.lines.length,
              cardCount: live.totalQty,
              freeCount: live.freeQty,
              paidCount: live.paidQty,
              paidAmount: totalPayable,
              walletTxNo,
              stage: '生产中',
              result: '已支付并生产',
              handledAt: Date.now(),
              operatorId: op.memberKey,
              operatorName: op.name,
              agentId: op.agentId,
              lines: live.lines,
            });
            saveState(state);

            if (typeof D.pushAgentOpLog === 'function') {
              D.pushAgentOpLog(
                '支付并生产',
                batchNo,
                `学校：${live.schoolName}；有效卡种：${live.lines.length}种（共${live.totalQty}张）；实付合计：${fmtYuanK(totalPayable)}${walletTxNo ? `；钱包流水：${walletTxNo}` : ''}；收货方：${selectedAddrType === 'AGENT' ? '代理商收货地址' : '学校默认地址'}（${liveAddr.receiver} ${liveAddr.phone}）`,
                op.operatorDisplay
              );
            }

            closeTodoModal(true);
            updateTopBadges();
            broadcastBizRefreshToFrames();
            showOuterToast(`已支付并生产（批次号 ${batchNo}，实付 ${fmtYuanK(totalPayable)}），订单已进入「生产中」`);
          } finally {
            isSubmitting = false;
          }
        }
      });

      paint();
      document.body.appendChild(modal);
      todoModalEl = modal;
    }

    // ==================== 原地《钱包充值 / 钱包充值（重新申请）》弹窗（绝不跳转底层菜单页） ====================
    function getCorpAccountsForCurrentAgent(companyName, agentId) {
      const seed = [
        { id: 'A1', agent: 'AG01', name: companyName, bank: '招商银行股份有限公司杭州高新支行', no: '571908452710201' },
        { id: 'A2', agent: 'AG01', name: companyName, bank: '中国工商银行股份有限公司杭州西湖支行', no: '1202026209900187364' },
        { id: 'A3', agent: 'AG02', name: companyName, bank: '中国建设银行股份有限公司杭州拱墅支行', no: '33050161722700005821' },
      ];
      let st = { accts: [], acctDel: [] };
      try {
        const raw = JSON.parse(localStorage.getItem(WD_KEY) || 'null');
        if (raw && typeof raw === 'object') {
          st = {
            accts: Array.isArray(raw.accts) ? raw.accts : [],
            acctDel: Array.isArray(raw.acctDel) ? raw.acctDel : [],
          };
        }
      } catch {}
      const agCode = agentId === 'agent-suzhou-demo' ? 'AG02' : 'AG01';
      return seed.concat(st.accts).filter(a => (a.agent || 'AG01') === agCode && !st.acctDel.includes(a.id));
    }

    function openInPlaceWalletRechargeModal({ lackYuan = 0, reapplyWraNo = '', claimId = '' } = {}) {
      const D = window.MCAgentData;
      if (!D) {
        showOuterToast('钱包模块未加载就绪，请稍后重试');
        return;
      }
      const isReapply = Boolean(reapplyWraNo);
      if (isReapply ? !canReapplyOfflineRecharge() : !canRechargeWallet()) {
        updateTopBadges();
        showOuterToast('权限已变更，请重新查看');
        return;
      }

      const mcSt = loadLiveMoralState();
      if (!mcSt) return;
      let reapplySource = null;
      if (isReapply) {
        reapplySource = (mcSt.rechargeOrders || []).find(r => r && r.payOrderNo === reapplyWraNo);
        if (!reapplySource || reapplySource.status !== '已驳回' || reapplySource.reappliedToNo || reapplySource.ignoredTodo) {
          closeTodoModal(true);
          updateTopBadges();
          if (activeDrawer === 'todo') renderTodoDrawer();
          showOuterToast('该待办已处理');
          return;
        }
      }

      closeDrawer();
      closeTodoModal(true);
      const me = currentOperator();
      if (claimId) {
        activeClaimId = claimId;
        claimSet(activeClaimId, me.memberKey, me.name);
      }

      const wl = D.computeUnifiedWallet(mcSt);
      const prof = window.ZXHMoralCrossHub?.resolveAgentProfile?.(me.agentId) || D.getActiveAgentProfile?.() || {};
      const companyName = prof.companyName || mcSt.companyName || mcSt.agentName || '杭州启航教育科技有限公司';
      const corpAccts = getCorpAccountsForCurrentAgent(companyName, me.agentId);
      const defAcct = corpAccts[0] || null;
      const lackNum = Number(lackYuan || 0);
      const tMode = reapplySource?.payTransferMode || 'CORP_TO_CORP';
      const initBankAcc = reapplySource ? (reapplySource.payerBankAcc || '') : (tMode === 'CORP_TO_CORP' ? (defAcct?.no || '') : '');

      const draft = {
        reapplyFromNo: reapplySource?.payOrderNo || '',
        reapplyRejectReason: reapplySource?.auditRemark || '',
        payTransferMode: tMode,
        corpAcctId: (tMode === 'CORP_TO_CORP' && !reapplySource && defAcct) ? defAcct.id : (corpAccts.find(a => a.no === initBankAcc)?.id || ''),
        amount: reapplySource ? Number(reapplySource.amount || 0).toFixed(2) : (lackNum > 0 ? Math.max(lackNum, 100).toFixed(2) : ''),
        lackHintYuan: (lackNum > 0 && lackNum < 100) ? lackNum : 0,
        payerName: reapplySource ? (reapplySource.payerName || '') : (tMode === 'CORP_TO_CORP' ? (defAcct?.name || companyName) : ''),
        payerBankName: reapplySource ? (reapplySource.payerBankName || '') : (tMode === 'CORP_TO_CORP' ? (defAcct?.bank || '') : ''),
        payerBankAcc: initBankAcc,
        bankSerial: reapplySource?.bankSerial || '',
        arrivalDate: reapplySource?.arrivalDate || '',
        voucherUrl: reapplySource?.voucherUrl || '',
        voucherName: reapplySource?.voucherName || (reapplySource?.voucherUrl ? '原申请上传银行回单（可更换）' : ''),
        remark: reapplySource?.remark || '',
        curAvail: wl.availableBalance,
        errors: {},
      };

      const modal = document.createElement('div');
      modal.className = 'zxh-todo-modal-mask';

      function pullInputs() {
        const amtEl = modal.querySelector('#zxh-rc-amount');
        if (amtEl) draft.amount = amtEl.value.trim();
        const pyEl = modal.querySelector('#zxh-rc-payer');
        if (pyEl) draft.payerName = pyEl.value.trim();
        const bnEl = modal.querySelector('#zxh-rc-pbank-name');
        if (bnEl) draft.payerBankName = bnEl.value.trim();
        const baEl = modal.querySelector('#zxh-rc-pbank-acc');
        if (baEl) draft.payerBankAcc = baEl.value.trim();
        const srEl = modal.querySelector('#zxh-rc-serial');
        if (srEl) draft.bankSerial = srEl.value.trim();
        const dtEl = modal.querySelector('#zxh-rc-date');
        if (dtEl) draft.arrivalDate = dtEl.value;
        const rmEl = modal.querySelector('#zxh-rc-remark');
        if (rmEl) draft.remark = rmEl.value.trim();
      }

      function paint() {
        const R = D.PLATFORM_RECEIVER || PLAT_BANK;
        const rName = R.companyName || R.name;
        const rBank = R.bankName || R.bank;
        const rNo = R.bankNo || R.no;
        const todayIso = D.todayStr ? D.todayStr() : new Date().toISOString().slice(0, 10);
        const minDateObj = new Date(todayIso + 'T00:00:00');
        minDateObj.setDate(minDateObj.getDate() - 90);
        const minDateIso = `${minDateObj.getFullYear()}-${pad(minDateObj.getMonth() + 1)}-${pad(minDateObj.getDate())}`;

        modal.innerHTML =
          `<div class="zxh-todo-modal rc-dlg" role="dialog" aria-modal="true" aria-label="${draft.reapplyFromNo ? '钱包充值（重新申请）' : '钱包充值'}">` +
            `<div class="zxh-todo-modal-hd">` +
              `<span>${draft.reapplyFromNo ? '钱包充值（重新申请）' : '钱包充值'}</span>` +
              `<button type="button" class="zxh-todo-modal-x" data-rc-close aria-label="关闭">×</button>` +
            `</div>` +
            `<div class="zxh-todo-modal-bd">` +
              (draft.reapplyFromNo
                ? `<div class="zxh-ip-warn"><div><b>原申请编号 <span class="zxh-nd-mono">${esc(draft.reapplyFromNo)}</span> 驳回原因：</b>${esc(draft.reapplyRejectReason || '请核对打款信息与回单凭证后重新提交')}（提交后生成新申请号 WRA，原驳回记录保留只读）</div></div>`
                : '') +
              `<div class="zxh-ip-bank-card">` +
                `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">` +
                  `<b>平台对公收款专户</b>` +
                  `<button type="button" class="zxh-nd-link" data-rc-copy-bank>一键复制</button>` +
                `</div>` +
                `<div style="display:flex;flex-direction:column;gap:4px">` +
                  `<div>收款户名：<b>${esc(rName)}</b></div>` +
                  `<div>开户银行：<b>${esc(rBank)}</b></div>` +
                  `<div>收款账号：<b class="zxh-nd-mono">${esc(rNo)}</b></div>` +
                `</div>` +
              `</div>` +
              `<div class="zxh-rc-row">` +
                `<label class="req">打款方式：</label>` +
                `<div class="zxh-rc-ctl" style="flex-direction:row;gap:18px;align-items:center;padding-top:5px">` +
                  `<label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="zxh-rc-tmode" value="CORP_TO_CORP" ${draft.payTransferMode === 'CORP_TO_CORP' ? 'checked' : ''}><span>公对公打款</span></label>` +
                  `<label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="zxh-rc-tmode" value="PRIV_TO_CORP" ${draft.payTransferMode === 'PRIV_TO_CORP' ? 'checked' : ''}><span>私人对公打款</span></label>` +
                `</div>` +
              `</div>` +
              (draft.payTransferMode === 'CORP_TO_CORP' && corpAccts.length
                ? `<div class="zxh-rc-row">` +
                    `<label>付款账户：</label>` +
                    `<div class="zxh-rc-ctl">` +
                      `<select class="zxh-rc-sel" id="zxh-rc-corp-acct" style="max-width:440px">` +
                        `<option value="" disabled hidden ${!draft.corpAcctId ? 'selected' : ''}>选择收款账户中的对公账号</option>` +
                        corpAccts.map(a => `<option value="${esc(a.id)}" ${draft.corpAcctId === a.id ? 'selected' : ''}>${esc(a.name)} · ${esc(a.bank)}（${esc(a.no)}）</option>`).join('') +
                      `</select>` +
                    `</div>` +
                  `</div>`
                : '') +
              `<div class="zxh-rc-row">` +
                `<label class="req">打款金额（元）：</label>` +
                `<div class="zxh-rc-ctl">` +
                  `<input class="zxh-rc-ipt ${draft.errors.amount ? 'err' : ''}" id="zxh-rc-amount" inputmode="decimal" style="width:240px;font-weight:600" value="${esc(draft.amount)}" placeholder="请输入打款金额">` +
                  (draft.lackHintYuan > 0
                    ? `<span class="zxh-rc-tip" style="color:#2f6bff;font-weight:500">当前订单还差 ${fmtYuanK(draft.lackHintYuan)}，单次最低充值 ¥100.00</span>`
                    : `<span class="zxh-rc-tip">当前钱包可用余额 ${fmtYuanK(draft.curAvail)}；单次充值范围 100.00～5,000,000.00 元，最多两位小数</span>`) +
                  `<div class="zxh-rc-presets">` +
                    ['100.00', '2000.00', '5000.00', '10000.00'].map(v => `<button type="button" class="zxh-rc-chip ${draft.amount !== '' && Number(draft.amount) === Number(v) ? 'active' : ''}" data-rc-preset="${v}">¥${Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</button>`).join('') +
                  `</div>` +
                  (draft.errors.amount ? `<div class="zxh-rc-err">${esc(draft.errors.amount)}</div>` : '') +
                `</div>` +
              `</div>` +
              `<div class="zxh-rc-row">` +
                `<label class="req">付款户名：</label>` +
                `<div class="zxh-rc-ctl">` +
                  `<input class="zxh-rc-ipt ${draft.errors.payerName ? 'err' : ''}" id="zxh-rc-payer" maxlength="60" style="max-width:380px" value="${esc(draft.payerName)}" placeholder="请输入付款户名">` +
                  (draft.errors.payerName ? `<div class="zxh-rc-err">${esc(draft.errors.payerName)}</div>` : '') +
                `</div>` +
              `</div>` +
              `<div class="zxh-rc-row">` +
                `<label class="req">付款开户行：</label>` +
                `<div class="zxh-rc-ctl">` +
                  `<input class="zxh-rc-ipt ${draft.errors.payerBankName ? 'err' : ''}" id="zxh-rc-pbank-name" maxlength="60" style="max-width:380px" value="${esc(draft.payerBankName)}" placeholder="请输入付款开户行">` +
                  (draft.errors.payerBankName ? `<div class="zxh-rc-err">${esc(draft.errors.payerBankName)}</div>` : '') +
                `</div>` +
              `</div>` +
              `<div class="zxh-rc-row">` +
                `<label class="req">付款账号：</label>` +
                `<div class="zxh-rc-ctl">` +
                  `<input class="zxh-rc-ipt ${draft.errors.payerBankAcc ? 'err' : ''}" id="zxh-rc-pbank-acc" maxlength="40" style="max-width:380px" value="${esc(draft.payerBankAcc)}" placeholder="请输入付款账号">` +
                  (draft.errors.payerBankAcc ? `<div class="zxh-rc-err">${esc(draft.errors.payerBankAcc)}</div>` : '') +
                `</div>` +
              `</div>` +
              `<div class="zxh-rc-row">` +
                `<label class="req">银行流水号：</label>` +
                `<div class="zxh-rc-ctl">` +
                  `<input class="zxh-rc-ipt ${draft.errors.bankSerial ? 'err' : ''}" id="zxh-rc-serial" maxlength="40" style="max-width:380px" value="${esc(draft.bankSerial)}" placeholder="请输入银行流水号">` +
                  (draft.errors.bankSerial ? `<div class="zxh-rc-err">${esc(draft.errors.bankSerial)}</div>` : '') +
                `</div>` +
              `</div>` +
              `<div class="zxh-rc-row">` +
                `<label class="req">实际打款日期：</label>` +
                `<div class="zxh-rc-ctl">` +
                  `<input type="date" class="zxh-rc-ipt ${draft.errors.arrivalDate ? 'err' : ''}" id="zxh-rc-date" min="${esc(minDateIso)}" max="${esc(todayIso)}" style="width:180px" value="${esc(draft.arrivalDate)}">` +
                  (draft.errors.arrivalDate ? `<div class="zxh-rc-err">${esc(draft.errors.arrivalDate)}</div>` : '') +
                `</div>` +
              `</div>` +
              `<div class="zxh-rc-row">` +
                `<label class="req">银行回单：</label>` +
                `<div class="zxh-rc-ctl">` +
                  `<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">` +
                    `<label class="zxh-mbtn sm" style="display:inline-flex;align-items:center;cursor:pointer">${draft.voucherUrl ? '更换银行回单' : '上传银行回单'}<input type="file" id="zxh-rc-file" accept="image/jpeg,image/png,application/pdf" hidden></label>` +
                    `<span class="zxh-rc-tip">${esc(draft.voucherName || '支持 JPG、JPEG、PNG 图片或 PDF 文件，限一份。图片大小不超过10MB；PDF 大小不超过20MB。建议文件可清晰显示付款户名、账户金额与银行流水信息。')}</span>` +
                  `</div>` +
                  (draft.voucherUrl ? `<img src="${esc(draft.voucherUrl)}" alt="银行回单预览" style="max-width:280px;border-radius:6px;border:1px solid #e5e7eb;margin-top:4px">` : '') +
                  (draft.errors.voucher ? `<div class="zxh-rc-err">${esc(draft.errors.voucher)}</div>` : '') +
                `</div>` +
              `</div>` +
              `<div class="zxh-rc-row" style="margin-bottom:0">` +
                `<label>备注：</label>` +
                `<div class="zxh-rc-ctl">` +
                  `<textarea class="zxh-rc-ta" id="zxh-rc-remark" rows="2" maxlength="200" style="max-width:440px" placeholder="请输入备注">${esc(draft.remark)}</textarea>` +
                  (draft.errors.remark ? `<div class="zxh-rc-err">${esc(draft.errors.remark)}</div>` : '') +
                `</div>` +
              `</div>` +
            `</div>` +
            `<div class="zxh-todo-modal-ft">` +
              (draft.reapplyFromNo ? `<button type="button" class="zxh-mbtn danger" style="margin-right:auto" data-rc-ignore>忽略待办</button>` : '') +
              `<button type="button" class="zxh-mbtn" data-rc-close>取消</button>` +
              `<button type="button" class="zxh-mbtn pri" data-rc-submit>确认</button>` +
            `</div>` +
          `</div>`;
      }

      modal.addEventListener('change', async e => {
        if (e.target.name === 'zxh-rc-tmode') {
          pullInputs();
          draft.payTransferMode = e.target.value;
          if (draft.payTransferMode === 'PRIV_TO_CORP') {
            draft.corpAcctId = '';
            draft.payerName = '';
            draft.payerBankName = '';
            draft.payerBankAcc = '';
          } else {
            const pick = corpAccts[0] || null;
            draft.corpAcctId = pick ? pick.id : '';
            draft.payerName = pick ? pick.name : companyName;
            draft.payerBankName = pick ? pick.bank : '';
            draft.payerBankAcc = pick ? pick.no : '';
          }
          delete draft.errors.payerName;
          delete draft.errors.payerBankName;
          delete draft.errors.payerBankAcc;
          paint();
          return;
        }
        if (e.target.id === 'zxh-rc-corp-acct') {
          pullInputs();
          const hit = corpAccts.find(a => a.id === e.target.value);
          if (hit) {
            draft.corpAcctId = hit.id;
            draft.payerName = hit.name;
            draft.payerBankName = hit.bank;
            draft.payerBankAcc = hit.no;
            delete draft.errors.payerName;
            delete draft.errors.payerBankName;
            delete draft.errors.payerBankAcc;
            paint();
          }
          return;
        }
        if (e.target.id === 'zxh-rc-file') {
          pullInputs();
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          if (window.ZXHMoralCrossHub?.validateUploadFileBinary) {
            const res = await window.ZXHMoralCrossHub.validateUploadFileBinary(file, ['JPG', 'PNG', 'PDF']);
            if (!res.ok) {
              draft.errors.voucher = res.error || '回单文件为空或已损坏，请重新上传有效的 JPG/PNG 图片或 PDF 回单';
              paint();
              return;
            }
            draft.voucherName = file.name;
            if (res.kind === 'PDF') {
              draft.voucherUrl = D.makeBankReceiptSvg
                ? D.makeBankReceiptSvg(draft.payerName || companyName, Number(draft.amount || 0), draft.bankSerial || 'PDF-RECEIPT', D.nowStr(), `PDF 银行回单：${file.name}`)
                : '';
            } else {
              draft.voucherUrl = res.dataUrl;
            }
            delete draft.errors.voucher;
            paint();
          } else {
            const rd = new FileReader();
            rd.onload = () => {
              draft.voucherName = file.name;
              draft.voucherUrl = String(rd.result || '');
              delete draft.errors.voucher;
              paint();
            };
            rd.readAsDataURL(file);
          }
        }
      });

      modal.addEventListener('click', e => {
        if (e.target === modal || e.target.closest('[data-rc-close]')) {
          closeTodoModal(true);
          return;
        }
        if (e.target.closest('[data-rc-copy-bank]')) {
          const R = D.PLATFORM_RECEIVER || PLAT_BANK;
          const txt = `户名：${R.companyName || R.name}\n开户行：${R.bankName || R.bank}\n账号：${R.bankNo || R.no}`;
          try { navigator.clipboard?.writeText(txt); } catch {}
          showOuterToast('已复制平台对公收款账户信息');
          return;
        }
        const presetBtn = e.target.closest('[data-rc-preset]');
        if (presetBtn) {
          pullInputs();
          draft.amount = presetBtn.getAttribute('data-rc-preset') || '100.00';
          delete draft.errors.amount;
          paint();
          return;
        }
        if (e.target.closest('[data-rc-ignore]')) {
          const wraNo = draft.reapplyFromNo;
          closeTodoModal(true);
          if (wraNo) openIgnoreRejectedWraModal(wraNo);
          return;
        }
        const subBtn = e.target.closest('[data-rc-submit]');
        if (subBtn) {
          if (draft.reapplyFromNo ? !canReapplyOfflineRecharge() : !canRechargeWallet()) {
            subBtn.disabled = true;
            updateTopBadges();
            showOuterToast('权限已变更，请重新查看');
            return;
          }
          pullInputs();
          draft.errors = {};
          const freshSt = loadLiveMoralState();
          if (!freshSt) return;

          if (draft.reapplyFromNo) {
            const origCheck = (freshSt.rechargeOrders || []).find(x => x && x.payOrderNo === draft.reapplyFromNo);
            if (!origCheck || origCheck.reappliedToNo || origCheck.ignoredTodo) {
              closeTodoModal(true);
              updateTopBadges();
              broadcastBizRefreshToFrames();
              showOuterToast('该待办已处理');
              return;
            }
          }

          const pendingCnt = (freshSt.rechargeOrders || []).filter(r => r && r.channelType === 'OFFLINE_AUDIT' && r.status === '待审核').length;
          if (pendingCnt >= 5) {
            showOuterToast('当前待审核充值申请已达上限（最多 5 笔），请等待审核或撤回后再提交');
            return;
          }

          const moneyRes = window.ZXHMoralCrossHub?.validateRawMoney
            ? window.ZXHMoralCrossHub.validateRawMoney(draft.amount, 100, 5000000, '打款金额')
            : (() => {
                const n = Number(draft.amount);
                const ok = /^\d+(\.\d{1,2})?$/.test(draft.amount) && n >= 100 && n <= 5000000;
                return { ok, value: n, error: '请输入 100.00～5,000,000.00 的金额，最多两位小数' };
              })();
          if (!moneyRes.ok) {
            draft.errors.amount = moneyRes.error || '请输入 100.00～5,000,000.00 的金额，最多两位小数';
          }
          if (!draft.payerName) draft.errors.payerName = '请输入付款户名';
          if (!draft.payerBankName) draft.errors.payerBankName = '请输入付款开户行';
          if (!draft.payerBankAcc || !/^\d{9,32}$/.test(draft.payerBankAcc)) {
            draft.errors.payerBankAcc = '请输入 9～32 位纯数字付款账号（禁止包含 ·、空格或字母）';
          }
          if (!/^[A-Za-z0-9]{6,40}$/.test(draft.bankSerial)) {
            draft.errors.bankSerial = '请输入 6～40 位字母或数字银行流水号';
          } else {
            const serUp = draft.bankSerial.toUpperCase();
            const dup = (freshSt.rechargeOrders || []).find(r =>
              r && !['已驳回', '已撤回', '已关闭'].includes(r.status) &&
              String(r.bankSerial || '').toUpperCase() === serUp
            );
            if (dup) {
              draft.errors.bankSerial = dup.status === '待审核' ? '该笔打款正在审核' : '该笔打款已入账';
            }
          }
          const todayIso = D.todayStr ? D.todayStr() : new Date().toISOString().slice(0, 10);
          const minDateObj = new Date(todayIso + 'T00:00:00');
          minDateObj.setDate(minDateObj.getDate() - 90);
          const minDateIso = `${minDateObj.getFullYear()}-${pad(minDateObj.getMonth() + 1)}-${pad(minDateObj.getDate())}`;
          if (!draft.arrivalDate || draft.arrivalDate > todayIso) {
            draft.errors.arrivalDate = '实际打款日期不能晚于今天';
          } else if (draft.arrivalDate < minDateIso) {
            draft.errors.arrivalDate = '实际打款日期不得早于 90 天前';
          }
          if (!draft.voucherUrl) draft.errors.voucher = '请上传银行回单凭证';
          if (draft.remark.length > 200) draft.errors.remark = '备注限 200 字';

          if (Object.keys(draft.errors).length) {
            paint();
            return;
          }

          const op = currentOperator();
          const amt = Number(moneyRes.value.toFixed(2));
          const t = D.nowStr();
          const R = D.PLATFORM_RECEIVER || PLAT_BANK;
          const appNo = D.genNo('WR', 8);
          const methodLabel = draft.payTransferMode === 'PRIV_TO_CORP' ? '私人对公打款' : '公对公打款';

          freshSt.rechargeOrders.unshift({
            payOrderNo: appNo,
            channelType: 'OFFLINE_AUDIT',
            channelLabel: '线下打款后台审核',
            subMethod: methodLabel,
            payTransferMode: draft.payTransferMode,
            amount: amt,
            payerName: draft.payerName,
            payerBankName: draft.payerBankName,
            payerBankAcc: draft.payerBankAcc,
            payerBank: `${draft.payerBankName} · ${draft.payerBankAcc}`,
            receiverAccount: `${R.companyName || R.name}（${R.bankNo || R.no}）`,
            bankSerial: draft.bankSerial.toUpperCase(),
            arrivalDate: draft.arrivalDate,
            status: '待审核',
            walletTxNo: '',
            createdAt: t,
            finishedAt: '',
            agentId: op.agentId,
            applicantId: op.memberKey,
            applicantName: op.name,
            operator: op.operatorDisplay,
            auditor: '',
            auditRemark: '',
            voucherUrl: draft.voucherUrl,
            voucherName: draft.voucherName || '',
            remark: draft.remark || '',
            reappliedFromNo: draft.reapplyFromNo || '',
          });

          if (draft.reapplyFromNo) {
            const orig = (freshSt.rechargeOrders || []).find(x => x && x.payOrderNo === draft.reapplyFromNo);
            if (orig) orig.reappliedToNo = appNo;
          }
          D.saveState(freshSt);

          if (draft.reapplyFromNo) {
            state = loadState();
            state.handled = state.handled || [];
            state.handled.unshift({
              id: 'ag-wra-done-' + appNo,
              isMoralHandledWra: true,
              type: '充值驳回待重提',
              school: appNo,
              origWraNo: draft.reapplyFromNo,
              newWraNo: appNo,
              amount: amt,
              result: '已重提',
              handledAt: Date.now(),
              operatorId: op.memberKey,
              operatorName: op.name,
              agentId: op.agentId,
            });
            saveState(state);
          }

          if (typeof D.pushAgentOpLog === 'function') {
            if (draft.reapplyFromNo) {
              D.pushAgentOpLog(
                '重新提交充值申请',
                `充值申请：${appNo}`,
                `针对已驳回申请 ${draft.reapplyFromNo} 核改重提生成新申请 ${appNo}：打款方式 ${methodLabel}，打款金额 ${fmtYuanK(amt)}，银行流水号 ${draft.bankSerial.toUpperCase()}，实际打款日期 ${draft.arrivalDate}`,
                op.operatorDisplay
              );
            } else {
              D.pushAgentOpLog(
                '提交充值申请',
                `充值申请：${appNo}`,
                `提交线下充值申请 ${appNo}：打款方式 ${methodLabel}，打款金额 ${fmtYuanK(amt)}，付款户名「${draft.payerName}」，银行流水号 ${draft.bankSerial.toUpperCase()}，实际打款日期 ${draft.arrivalDate}（已上传回单附件）`,
                op.operatorDisplay
              );
            }
          }

          closeTodoModal(true);
          updateTopBadges();
          broadcastBizRefreshToFrames();
          showOuterToast(`线下充值申请 ${appNo} 已提交，待平台财务审核通过后入账`);
        }
      });

      paint();
      document.body.appendChild(modal);
      todoModalEl = modal;
    }

    function openIgnoreRejectedWraModal(wraNo) {
      if (!canReapplyOfflineRecharge()) {
        updateTopBadges();
        showOuterToast('权限已变更，请重新查看');
        return;
      }
      closeTodoModal(true);
      const modal = document.createElement('div');
      modal.className = 'zxh-todo-modal-mask';
      modal.innerHTML =
        `<div class="zxh-todo-modal narrow" role="dialog" aria-modal="true" aria-label="忽略驳回充值待办">` +
          `<div class="zxh-todo-modal-hd"><span>忽略驳回充值待办</span><button type="button" class="zxh-todo-modal-x" data-ig-cancel aria-label="关闭">×</button></div>` +
          `<div class="zxh-todo-modal-bd">确认忽略已驳回充值申请 <b class="zxh-nd-mono">${esc(wraNo)}</b> 的待重提提醒吗？<div style="margin-top:6px;color:#667085;font-size:12.5px">确认后该待办将从待处理列表移出，原驳回记录仍在「充值申请」保留只读。</div></div>` +
          `<div class="zxh-todo-modal-ft">` +
            `<button type="button" class="zxh-mbtn" data-ig-cancel>取消</button>` +
            `<button type="button" class="zxh-mbtn danger" data-ig-ok>确认忽略</button>` +
          `</div>` +
        `</div>`;
      modal.addEventListener('click', e => {
        if (e.target === modal || e.target.closest('[data-ig-cancel]')) {
          closeTodoModal(false);
          return;
        }
        if (e.target.closest('[data-ig-ok]')) {
          const D = window.MCAgentData;
          const freshSt = loadLiveMoralState();
          const hit = (freshSt?.rechargeOrders || []).find(r => r && r.payOrderNo === wraNo);
          if (!hit || hit.reappliedToNo || hit.ignoredTodo) {
            closeTodoModal(false);
            updateTopBadges();
            if (activeDrawer === 'todo') renderTodoDrawer();
            showOuterToast('该待办已处理');
            return;
          }
          hit.ignoredTodo = true;
          D?.saveState?.(freshSt);

          const op = currentOperator();
          state = loadState();
          state.handled = state.handled || [];
          state.handled.unshift({
            id: 'ag-wra-ig-' + wraNo,
            isMoralHandledWra: true,
            type: '充值驳回待重提',
            school: wraNo,
            origWraNo: wraNo,
            newWraNo: '',
            amount: Number(hit.amount || 0),
            result: '已忽略',
            handledAt: Date.now(),
            operatorId: op.memberKey,
            operatorName: op.name,
            agentId: op.agentId,
          });
          saveState(state);

          closeTodoModal(false);
          updateTopBadges();
          if (activeDrawer === 'todo') renderTodoDrawer();
          broadcastBizRefreshToFrames();
          showOuterToast(`已忽略驳回充值待办 ${wraNo}`);
        }
      });
      document.body.appendChild(modal);
      todoModalEl = modal;
    }

    function openConfirmOrderModal(todoItem, force = false) {
      if (todoItem.isMoralBatch && !canPayMoralBatch()) {
        updateTopBadges();
        if (activeDrawer === 'todo') renderTodoDrawer();
        showOuterToast('权限已变更，请重新查看');
        return;
      }
      if (todoItem.isMoralWraReject && !canReapplyOfflineRecharge()) {
        updateTopBadges();
        if (activeDrawer === 'todo') renderTodoDrawer();
        showOuterToast('权限已变更，请重新查看');
        return;
      }
      const me = currentOperator();
      const claim = claimOf(todoItem.id);
      if (!force && claim && claim.by !== me.memberKey && claim.by !== me.legacyId) {
        openColleagueBusyModal(todoItem, claim);
        return;
      }
      if (todoItem.isMoralBatch) {
        openInPlaceMoralPayModal(todoItem.payBatchNo, todoItem.id);
        return;
      }
      if (todoItem.isMoralWraReject) {
        openInPlaceWalletRechargeModal({ reapplyWraNo: todoItem.wraNo, claimId: todoItem.id });
        return;
      }
      closeDrawer();
      closeTodoModal(true);

      activeClaimId = todoItem.id;
      claimSet(todoItem.id, me.memberKey, me.name);

      const ship = todoItem.ship || { name: '—', tel: '—', addr: '—' };
      const addrStr = String(ship.addr || '');
      const modal = document.createElement('div');
      modal.className = 'zxh-todo-modal-mask';
      modal.innerHTML =
        `<div class="zxh-todo-modal" role="dialog" aria-modal="true" aria-label="确认下单">` +
          `<div class="zxh-todo-modal-hd"><span>确认下单</span><button type="button" class="zxh-todo-modal-x" data-tm-cancel aria-label="关闭">×</button></div>` +
          `<div class="zxh-todo-modal-bd">` +
            `<div class="zxh-ok-tip">请确认学校收货地址，若地址有误，请联系学校进行更改</div>` +
            `<div class="zxh-ok-row"><label><i>*</i>收货人</label><div class="zxh-ok-v"><input type="text" readonly value="${esc(ship.name)}" aria-label="收货人"></div></div>` +
            `<div class="zxh-ok-row"><label><i>*</i>收货人联系方式</label><div class="zxh-ok-v"><input type="text" readonly value="${esc(ship.tel)}" aria-label="收货人联系方式"></div></div>` +
            `<div class="zxh-ok-row"><label><i>*</i>收货地址</label><div class="zxh-ok-v"><textarea readonly aria-label="收货地址">${esc(addrStr)}</textarea><div class="zxh-ok-cnt">${addrStr.length}/50</div></div></div>` +
          `</div>` +
          `<div class="zxh-todo-modal-ft">` +
            `<button type="button" class="zxh-mbtn" data-tm-cancel>取消</button>` +
            `<button type="button" class="zxh-mbtn pri" data-tm-confirm>确认</button>` +
          `</div>` +
        `</div>`;

      modal.addEventListener('click', e => {
        if (e.target === modal || e.target.closest('[data-tm-cancel]')) {
          closeTodoModal(true);
          return;
        }
        if (e.target.closest('[data-tm-confirm]')) {
          confirmTodoOrder(todoItem);
        }
      });

      document.body.appendChild(modal);
      todoModalEl = modal;
    }

    function confirmTodoOrder(todoItem) {
      state = loadState();
      const stillPending = (state.todos || []).find(t => t.id === todoItem.id);
      if (!stillPending) {
        closeTodoModal(true);
        updateTopBadges();
        showOuterToast('该校待生产订单已由其他窗口处理');
        return;
      }

      const me = currentOperator();
      const now = Date.now();
      const batchNo = generateBatchNo(now);
      const epcs = (stillPending.orders || []).map((_, idx) => generateHexEpc(idx));
      const ordersWithEpc = (stillPending.orders || []).map((o, idx) => Object.assign({}, o, { epc: epcs[idx] }));

      const syncRec = {
        school: stillPending.school,
        batchNo,
        orderCount: stillPending.orderCount,
        cardCount: stillPending.cardCount,
        confirmedAt: formatDateTime(now, true),
        by: me.id,
        byName: me.name,
        epcs
      };
      writeConfirmedSyncRecord(syncRec);

      state.todos = (state.todos || []).filter(t => t.id !== stillPending.id);
      state.handled = state.handled || [];
      state.handled.unshift({
        id: 'ag-done-' + batchNo,
        type: '确认下单',
        school: stillPending.school,
        batchNo,
        orderCount: stillPending.orderCount,
        cardCount: stillPending.cardCount,
        freeCount: stillPending.freeCount ?? 1,
        paidCount: stillPending.paidCount ?? 0,
        stage: '生产中',
        result: '已下单',
        handledAt: now,
        operatorId: me.id,
        operatorName: me.name,
        ship: stillPending.ship,
        orders: ordersWithEpc
      });
      saveState(state);

      const ship = stillPending.ship || {};
      appendUnifiedOpLog(
        '确认下单',
        batchNo,
        `${stillPending.school} · ${stillPending.orderCount} 单 ${stillPending.cardCount} 张 · 收货：${[ship.name, ship.tel, ship.addr].filter(Boolean).join(' ')}`,
        me.id,
        me.name
      );

      postToTradeFrames({ channel: 'zxh-todo-confirm-v1', type: 'confirmed', record: syncRec });
      postToTradeFrames({ channel: 'zxh-shell-nav-v1', type: 'refresh' });

      closeTodoModal(true);
      updateTopBadges();
      showOuterToast(`已确认下单 · ${batchNo}`);
    }

    // ==================== 640px 右侧单据详情抽屉（统一框架） ====================
    function closeDetailDrawer() {
      if (!detailModalEl) return;
      const el = detailModalEl;
      detailModalEl = null;
      el.classList.remove('open');
      setTimeout(() => { try { el.remove(); } catch {} }, 220);
    }

    function openRightDetailDrawer({ title, statusText, statusCls, bodyHtml, onMount }) {
      if (detailModalEl) {
        try { detailModalEl.remove(); } catch {}
        detailModalEl = null;
      }
      const overlay = document.createElement('div');
      overlay.className = 'zxh-nd-mask';
      overlay.innerHTML =
        `<aside class="zxh-nd-drawer" role="dialog" aria-modal="true" aria-label="${esc(title)}">` +
          `<div class="zxh-nd-hd">` +
            `<h3>${esc(title)}</h3>` +
            (statusText ? `<span class="zxh-nd-tag ${esc(statusCls || statusTagClass(statusText))}">${esc(statusText)}</span>` : '') +
            `<button type="button" class="zxh-nd-x" data-nd-close aria-label="关闭">×</button>` +
          `</div>` +
          `<div class="zxh-nd-bd">${bodyHtml}</div>` +
        `</aside>`;

      overlay.addEventListener('click', e => {
        if (e.target === overlay || e.target.closest('[data-nd-close]')) {
          closeDetailDrawer();
          return;
        }
        const copyBtn = e.target.closest('[data-nd-copy]');
        if (copyBtn) {
          const txt = copyBtn.getAttribute('data-nd-copy') || '';
          try { navigator.clipboard?.writeText(txt); } catch {}
          copyBtn.classList.add('copied');
          copyBtn.innerHTML = ICONS.check;
          clearTimeout(copyBtn._cpTimer);
          copyBtn._cpTimer = setTimeout(() => {
            copyBtn.classList.remove('copied');
            copyBtn.innerHTML = ICONS.copy;
          }, 1200);
          return;
        }
        const jumpOrderBtn = e.target.closest('[data-jump-order]');
        if (jumpOrderBtn) {
          const orderNo = jumpOrderBtn.getAttribute('data-jump-order') || '';
          if (orderNo) {
            closeDetailDrawer();
            window.UnifiedShell?.navigate?.('transactionDetails', { openOrder: orderNo });
            [80, 350].forEach(delay => {
              setTimeout(() => {
                postToTradeFrames({ channel: 'zxh-shell-nav-v1', type: 'openOrder', orderNo });
              }, delay);
            });
          }
          return;
        }
        const lbClose = e.target.closest('[data-lb-close]');
        if (lbClose) {
          overlay.querySelector('.zxh-fb-lightbox')?.remove();
        }
      });

      if (typeof onMount === 'function') onMount(overlay);

      document.body.appendChild(overlay);
      detailModalEl = overlay;
      requestAnimationFrame(() => overlay.classList.add('open'));
    }

    function openLightboxPages(overlay, pagesHtml, isImageUrl = false) {
      const aside = overlay.querySelector('.zxh-nd-drawer');
      if (!aside) return;
      aside.querySelector('.zxh-fb-lightbox')?.remove();
      const box = document.createElement('div');
      box.className = 'zxh-fb-lightbox';
      if (isImageUrl) {
        box.innerHTML = `<button type="button" class="zxh-lb-close" data-lb-close aria-label="关闭预览">×</button><img src="${esc(pagesHtml)}" alt="附件预览">`;
      } else {
        const arr = Array.isArray(pagesHtml) ? pagesHtml : [pagesHtml];
        box.innerHTML =
          `<button type="button" class="zxh-lb-close" data-lb-close aria-label="关闭预览">×</button>` +
          `<div class="zxh-lb-pages">${arr.map(svg => `<div class="zxh-lb-page">${svg}</div>`).join('')}</div>`;
      }
      box.addEventListener('click', ev => {
        if (ev.target === box || ev.target.closest('[data-lb-close]')) box.remove();
      });
      aside.appendChild(box);
    }

    // 1. 待办「我已处理」→ 订单批次 / 已支付批次 / 已重提充值详情右侧 640px 抽屉（原地打开，不跳页）
    function openHandledBatchDetailDrawer(item) {
      if (!item) return;
      if (item.isMoralHandledWra) {
        const targetNo = item.newWraNo || item.origWraNo;
        openMoralAuditNoticeDetailDrawer({
          docKind: 'mc_wra',
          category: '充值审核结果',
          bizNo: targetNo,
          title: item.result === '已忽略' ? '线下充值审核驳回' : '线下充值申请',
          applicantName: item.operatorName || '林佳怡',
          createdAt: item.handledAt || Date.now(),
        });
        return;
      }
      if (item.isMoralHandledPay) {
        const lines = Array.isArray(item.lines) ? item.lines : [];
        const bodyHtml =
          `<div class="zxh-nd-sec-t">批次结算信息</div>` +
          renderKv('学校', esc(item.school)) +
          renderKv('当前状态', `<span class="zxh-nd-tag blue">${esc(item.stage || '生产中')}</span>`) +
          renderKv('支付完成时间', `<span class="zxh-nd-mono">${esc(formatDateTime(item.handledAt, true))}</span>`) +
          renderKv('操作人', esc(item.operatorName || '--')) +
          renderKv('批次汇总', `${item.orderCount} 款 · 共 ${fmtNumK(item.cardCount)} 张`) +
          renderKv('钱包实付', `<b>${esc(fmtYuanK(item.paidAmount || 0))}</b>`) +
          renderKv('关联钱包流水号', item.walletTxNo ? `<span class="zxh-nd-mono">${esc(item.walletTxNo)}</span>${renderCopyBtn(item.walletTxNo, '复制钱包流水号')}` : '--') +
          `<div class="zxh-nd-sec-t">点评卡明细 <span class="sub">共 ${lines.length} 款</span></div>` +
          `<table class="zxh-nd-subtbl">` +
            `<thead><tr><th>办理编号 DK</th><th>产品类别</th><th>点评卡名称</th><th>办理张数</th><th class="amt">渠道单价</th><th class="amt">小计</th></tr></thead>` +
            `<tbody>` +
              (lines.length
                ? lines.map(r =>
                    `<tr>` +
                      `<td><span class="zxh-nd-mono">${esc(r.orderNo)}</span></td>` +
                      `<td>${esc(r.category)}</td>` +
                      `<td>${esc(r.cardName)}</td>` +
                      `<td>${fmtNumK(r.totalQty ?? r.paidQty)} 张</td>` +
                      `<td class="amt">${esc(fmtYuanK(r.unitPrice))}</td>` +
                      `<td class="amt"><b>${esc(fmtYuanK(r.lineAmount))}</b></td>` +
                    `</tr>`
                  ).join('')
                : `<tr><td colspan="6" style="text-align:center;color:#8a93a2">暂无明细</td></tr>`) +
            `</tbody>` +
          `</table>`;
        openRightDetailDrawer({
          title: `批次支付详情 — ${item.school}`,
          statusText: item.result || '已支付',
          statusCls: 'ok',
          bodyHtml,
        });
        return;
      }
      const ship = item.ship || {};
      const orders = item.orders || [];
      const bodyHtml =
        `<div class="zxh-nd-sec-t">批次信息</div>` +
        renderKv('订单批次号', `<span class="zxh-nd-mono">${esc(item.batchNo)}</span>${renderCopyBtn(item.batchNo, '复制订单批次号')}`) +
        renderKv('学校', esc(item.school)) +
        renderKv('批次状态', `<span class="zxh-nd-tag ${statusTagClass(item.stage || '生产中')}">${esc(item.stage || '生产中')}</span>`) +
        renderKv('确认下单时间', `<span class="zxh-nd-mono">${esc(formatDateTime(item.handledAt, true))}</span>`) +
        renderKv('操作人', esc(agentUserDisplay(item.operatorId, item.operatorName))) +
        renderKv('批次汇总', `${item.orderCount} 单 · 共 ${item.cardCount} 张（赠送 ${item.freeCount ?? 0} 张 / 付费 ${item.paidCount ?? 0} 张）`) +
        `<div class="zxh-nd-sec-t">学校收货信息</div>` +
        renderKv('收货人', esc(ship.name || '—')) +
        renderKv('收货人联系方式', `<span class="zxh-nd-mono">${esc(ship.tel || '—')}</span>`) +
        renderKv('收货地址', esc(ship.addr || '—')) +
        `<div class="zxh-nd-sec-t">批次订单明细 <span class="sub">共 ${orders.length} 单</span></div>` +
        `<table class="zxh-nd-subtbl">` +
          `<thead><tr><th>办理记录编号</th><th>学生 / 班级</th><th>款式 / 数量</th><th>首枚免费</th><th>EPC 编号</th></tr></thead>` +
          `<tbody>` +
            (orders.length
              ? orders.map(o =>
                  `<tr>` +
                    `<td><button type="button" class="zxh-nd-link" data-jump-order="${esc(o.no)}"><span class="zxh-nd-mono">${esc(o.no)}</span></button></td>` +
                    `<td>${esc(o.stu)} · ${esc(o.cls)}</td>` +
                    `<td>${esc(o.style)} × ${o.qty || 1}</td>` +
                    `<td>${o.free ? '<span class="zxh-nd-tag ok">是</span>' : '否'}</td>` +
                    `<td><span class="zxh-nd-mono">${esc(o.epc || '—')}</span></td>` +
                  `</tr>`
                ).join('')
              : `<tr><td colspan="5" style="text-align:center;color:#8a93a2">暂无明细</td></tr>`) +
          `</tbody>` +
        `</table>`;

      openRightDetailDrawer({
        title: `订单详情 — ${item.school}`,
        statusText: item.stage || '生产中',
        bodyHtml
      });
    }

    // 2. 消息通知「退款申请」→ 退款申请右侧详情抽屉（1:1 对齐 openRaA 与参考图）
    function openRaDetailDrawer(notifyItem) {
      const a = resolveRaDoc(notifyItem);
      if (!a || !a.no) return;
      const items = Array.isArray(a.items) ? a.items : [];
      const amt = typeof a.amt === 'number' ? a.amt : items.reduce((s, it) => s + (it.free ? 0 : Number(it.unit || 0)), 0);

      let html =
        renderKv('申请编号', `<span class="zxh-nd-mono">${esc(a.no)}</span>${renderCopyBtn(a.no, '复制申请编号')}`) +
        renderKv('办理记录编号', `<button type="button" class="zxh-nd-link" data-jump-order="${esc(a.orderNo)}"><span class="zxh-nd-mono">${esc(a.orderNo)}</span></button>（${esc(a.stu || '—')}）`) +
        renderKv('学校', esc(a.school || '—')) +
        renderKv('申请人', esc(agentUserDisplay(a.by))) +
        renderKv('申请时间', `<span class="zxh-nd-mono">${esc(a.at || '—')}</span>`) +
        renderKv('申请金额', esc(fmtCent(amt) + (amt <= 0 ? '（免费枚回收作废，无退款金额）' : ''))) +
        renderKv('申请说明', esc(a.note || '—')) +
        renderKv('申请状态', `<span class="zxh-nd-tag ${statusTagClass(a.st)}">${esc(a.st)}</span>`);

      if (a.st === '已通过' || a.st === '已驳回') {
        html += renderKv('审核时间', `<span class="zxh-nd-mono">${esc(a.rvAt || '—')}</span>`);
        html += renderKv(a.st === '已驳回' ? '驳回原因' : '审核意见', esc(a.rvNote || '—'));
      }
      if (a.st === '已撤回') {
        html += renderKv('撤回时间', `<span class="zxh-nd-mono">${esc(a.wdAt || '—')}</span>`);
      }
      if (a.rfNo) {
        const rfSt = a.rfSt === '退款异常' ? '退款中' : (a.rfSt || '退款中');
        html += renderKv('退款单', `<span class="zxh-nd-mono" style="color:#2f6bff">${esc(a.rfNo)}</span>${renderCopyBtn(a.rfNo, '复制退款单号')} <span class="zxh-nd-tag ${statusTagClass(rfSt)}">${esc(rfSt)}</span>`);
      }

      html +=
        `<div class="zxh-nd-sec-t">申请退款校徽 <span class="sub">共 ${items.length || (a.bgs ? a.bgs.length : 1)} 枚</span></div>` +
        `<table class="zxh-nd-subtbl">` +
          `<thead><tr><th>校徽编号</th><th>首枚免费</th><th>单价</th><th>EPC</th></tr></thead>` +
          `<tbody>` +
            items.map(it =>
              `<tr>` +
                `<td><span class="zxh-nd-mono">${esc(it.bg || '—')}</span></td>` +
                `<td>${it.free ? '<span class="zxh-nd-tag ok">是</span>' : '否'}</td>` +
                `<td>${esc(fmtCent(it.unit ?? 1500))}</td>` +
                `<td><span class="zxh-nd-mono">${esc(it.epc || '—')}</span></td>` +
              `</tr>`
            ).join('') +
          `</tbody>` +
        `</table>`;

      openRightDetailDrawer({
        title: '退款申请',
        statusText: a.st || '已通过',
        bodyHtml: html
      });
    }

    // 3. 消息通知「提现」→ 提现申请右侧详情抽屉（1:1 对齐 openWdD）
    function openWdDetailDrawer(notifyItem) {
      const r = resolveWdDoc(notifyItem);
      if (!r || !r.no) return;
      const a = r._acctObj || WD_ACCTS.A1;
      const formSvg = buildWdDocSvg(r, 'form');
      const invSvg = buildWdDocSvg(r, 'inv');
      const invPages = r.invList ? [invSvg, buildWdInvListSvg(r)] : [invSvg];
      const receiptSvg = r.payAt ? buildRcptSvg(r) : '';

      const renderThumbList = (files, svgHtml, kindKey) => {
        const arr = Array.isArray(files) && files.length ? files : [{ name: kindKey === 'inv' ? '增值税专用发票.pdf' : '提现申请表.jpg' }];
        return `<div class="zxh-nd-doc-grid">` +
          arr.map((f, idx) =>
            `<div class="zxh-nd-doc-it">` +
              `<div class="zxh-nd-doc-box" data-wd-pv="${esc(kindKey)}" data-wd-idx="${idx}" title="点击预览">${svgHtml}${f.pages > 1 ? `<span class="zxh-nd-doc-pg">共 ${f.pages} 页</span>` : ''}</div>` +
              `<div class="zxh-nd-doc-nm">${esc(f.name)}</div>` +
            `</div>`
          ).join('') +
        `</div>`;
      };

      let html =
        renderKv('提现单号', `<span class="zxh-nd-mono">${esc(r.no)}</span>${renderCopyBtn(r.no, '复制提现单号')}`) +
        renderKv('提现类型', esc(r.tp || '智能校徽')) +
        renderKv('提现状态', `<span class="zxh-nd-tag ${statusTagClass(r.st)}">${esc(r.st)}</span>`) +
        renderKv('申请人', esc(agentUserDisplay(r.by))) +
        renderKv('提现申请时间', `<span class="zxh-nd-mono">${esc(r.at || '—')}</span>`) +
        `<div class="zxh-nd-sec-t">收款账户</div>` +
        renderKv('收款账户名称', esc(a.name || '—')) +
        renderKv('开户行支行全称', esc(a.bank || '—')) +
        renderKv('对公银行账号', `<span class="zxh-nd-mono">${esc(a.no || '—')}</span>`) +
        `<div class="zxh-nd-sec-t">提现明细</div>` +
        renderKv('发票税率', `${r.rate}%`) +
        renderKv('提现金额', `${esc(fmtCentK(r.amt))}<span class="zxh-nd-sub2">即开票金额</span>`) +
        renderKv('补税金额', esc(fmtCentK(wdTax(r.amt, r.rate)))) +
        renderKv('实扣金额', esc(fmtCentK(wdCut(r)))) +
        `<div class="zxh-nd-sec-t">申请材料</div>` +
        renderKv('提现申请表', renderThumbList(r.files?.form, formSvg, 'form')) +
        renderKv('提现发票', renderThumbList(r.files?.inv, invSvg, 'inv'));

      if (r.payAt) {
        html +=
          `<div class="zxh-nd-sec-t">打款信息</div>` +
          renderKv('打款时间', `<span class="zxh-nd-mono">${esc(r.payAt)}</span>`) +
          renderKv('打款流水号', `<span class="zxh-nd-mono">${esc(r.payNo || '—')}</span>${renderCopyBtn(r.payNo, '复制打款流水号')}`) +
          renderKv('打款金额', esc(fmtCentK(r.amt))) +
          renderKv('转账回单', Array.isArray(r.rcpt) && r.rcpt.length ? renderThumbList(r.rcpt, receiptSvg, 'rcpt') : '<span style="color:#8a93a2">平台暂未上传</span>');
      }

      const tl = [[r.at, '提交申请', `${fmtCentK(r.amt)} · 实扣 ${fmtCentK(wdCut(r))}`, '']];
      if (r.st === '已撤回') tl.push([r.wdAt || '', '已撤回', '实扣金额已退回结算余额', 'gray']);
      if (r.rvAt) tl.push([r.rvAt, r.st === '已驳回' && !r.rjAt ? '审核驳回' : '审核通过', r.rvNote || '', r.st === '已驳回' && !r.rjAt ? 'red' : '']);
      if (r.rjAt) tl.push([r.rjAt, '驳回', `${r.rjNote || ''}；实扣金额已退回结算余额`, 'red']);
      if (r.st === '待打款') tl.push(['', '待打款', '等待平台打款至对公账户', 'amber']);
      if (r.payAt) tl.push([r.payAt, '已打款', `打款流水号 ${r.payNo || '—'}`, '']);

      html +=
        `<div class="zxh-nd-sec-t">处理进度</div>` +
        `<div class="zxh-nd-tl">` +
          tl.slice().reverse().map(t =>
            `<div class="zxh-nd-tl-item ${esc(t[3])}">` +
              `<div class="zxh-nd-tl-t1">${esc(t[1])}${t[0] ? `<span class="zxh-nd-tl-ts">${esc(String(t[0]).slice(0, 16))}</span>` : ''}</div>` +
              (t[2] ? `<div class="zxh-nd-tl-t2">${esc(t[2])}</div>` : '') +
            `</div>`
          ).join('') +
        `</div>`;

      openRightDetailDrawer({
        title: '提现申请',
        statusText: r.st || '待打款',
        bodyHtml: html,
        onMount(overlay) {
          overlay.addEventListener('click', ev => {
            const box = ev.target.closest('[data-wd-pv]');
            if (!box) return;
            const k = box.getAttribute('data-wd-pv');
            if (k === 'form') openLightboxPages(overlay, [formSvg]);
            else if (k === 'inv') openLightboxPages(overlay, invPages);
            else if (k === 'rcpt' && receiptSvg) openLightboxPages(overlay, [receiptSvg]);
          });
        }
      });
    }

    // 4. 消息通知「合作申请 / 学校入库申请」→ 右侧详情抽屉（完整保留提交的学校资料、申请与处理记录、证明材料全部原字段）
    function openSchoolAppDetailDrawer(notifyItem) {
      const doc = notifyItem.docSnapshot;
      if (!doc) return;
      const isEntry = notifyItem.docKind === 'entry' || notifyItem.category === '学校入库申请';
      const sc = doc.school || {};
      const rec = doc.record || {};
      const materials = Array.isArray(doc.materials) ? doc.materials : [];
      const matSvgs = materials.map(m => buildSchoolMaterialSvg(m));

      const matHtml = materials.length
        ? `<div class="zxh-nd-doc-grid">` +
            materials.map((m, idx) =>
              `<div class="zxh-nd-doc-it">` +
                `<div class="zxh-nd-doc-box" data-sc-mat="${idx}" title="点击预览">${matSvgs[idx]}</div>` +
                `<div class="zxh-nd-doc-nm">${esc(m.name)}</div>` +
              `</div>`
            ).join('') +
          `</div>`
        : '未提供';

      let html =
        `<div class="zxh-nd-sec-t">提交的学校资料</div>` +
        renderKv('学校标准名称', esc(sc.name || '—')) +
        renderKv('统一社会信用代码', `<span class="zxh-nd-mono">${esc(sc.creditCode || '—')}</span>${sc.creditCode ? renderCopyBtn(sc.creditCode, '复制统一社会信用代码') : ''}`) +
        renderKv('办学性质', esc(sc.nature || '—')) +
        renderKv('开设学段', esc((sc.enabledStages || []).join('、') || '—')) +
        renderKv('学制', esc(sc.schoolSystem || '—')) +
        renderKv('行政区域', esc(sc.region || '—')) +
        renderKv('详细地址', esc(sc.detailAddress || '—')) +
        renderKv('学校办公电话', `<span class="zxh-nd-mono">${esc(sc.officePhone || '—')}</span>`) +
        renderKv('备注', esc(sc.remark || '—')) +
        `<div class="zxh-nd-sec-t">申请与处理记录</div>` +
        renderKv('申请类型', esc(rec.applyType || (isEntry ? '新学校入库' : '已有学校合作'))) +
        renderKv('客户负责人', esc(rec.contact || '—')) +
        renderKv('联系方式', `<span class="zxh-nd-mono">${esc(rec.phone || '—')}</span>`) +
        renderKv('申请代理商', esc(rec.agentName || AG_COMPANY_NAME)) +
        renderKv('申请说明', esc(rec.note || '—')) +
        renderKv('提交时间', `<span class="zxh-nd-mono">${esc(rec.submittedAt || '—')}</span>`) +
        renderKv('审核状态', `<span class="zxh-nd-tag ${statusTagClass(doc.status)}">${esc(doc.status)}</span>`) +
        (isEntry && doc.handleMode ? renderKv('处理方式', esc(doc.handleMode)) : '') +
        renderKv('处理时间', `<span class="zxh-nd-mono">${esc(rec.reviewedAt || '—')}</span>`) +
        renderKv('处理人', esc(rec.reviewedBy || '—')) +
        renderKv('审核／处理意见', esc(rec.reviewReason || '—')) +
        renderKv('证明材料', matHtml);

      openRightDetailDrawer({
        title: isEntry ? '学校入库申请详情' : '学校合作申请详情',
        statusText: doc.status || '已通过',
        bodyHtml: html,
        onMount(overlay) {
          overlay.addEventListener('click', ev => {
            const box = ev.target.closest('[data-sc-mat]');
            if (!box) return;
            const idx = Number(box.getAttribute('data-sc-mat'));
            if (matSvgs[idx]) openLightboxPages(overlay, [matSvgs[idx]]);
          });
        }
      });
    }

    // 5. 消息通知「反馈回复」→ 反馈详情右侧抽屉（完整保留原字段与沟通流）
    function openFeedbackDetailDrawer(notifyItem) {
      const ticket = resolveFeedbackTicket(notifyItem);
      if (!ticket) return;

      const messages = (ticket.messages || []).slice().sort((a, b) => String(b.created || '').localeCompare(String(a.created || '')));
      const threadHtml = messages.map(m => {
        const isReply = m.kind === 'reply';
        const author = isReply ? '平台客服' : (m.actorName || ticket.owner?.name || '周启航');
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
      const codeText = ticket.code || ticket.id || '';
      const bodyHtml =
        `<div class="zxh-nd-sec-t">反馈人信息</div>` +
        renderKv('反馈人', esc(ticket.owner?.name || '周启航')) +
        renderKv('联系电话', `<span class="zxh-nd-mono">${esc(ticket.owner?.phone || '13800138222')}</span>`) +
        `<div class="zxh-nd-sec-t">反馈内容</div>` +
        renderKv('反馈类型', esc(ticket.type || notifyItem.feedbackType || '功能建议')) +
        renderKv('反馈编号', `<span class="zxh-nd-mono">${esc(codeText)}</span>${renderCopyBtn(codeText, '复制反馈编号')}`) +
        `<div class="zxh-fb-thread">${threadHtml}</div>`;

      openRightDetailDrawer({
        title: '反馈详情',
        statusText,
        bodyHtml,
        onMount(overlay) {
          overlay.addEventListener('click', ev => {
            const picBtn = ev.target.closest('[data-fb-img]');
            if (!picBtn) return;
            const src = picBtn.getAttribute('data-fb-img');
            if (src) openLightboxPages(overlay, src, true);
          });
        }
      });
    }

    function openMoralAuditNoticeDetailDrawer(notifyItem) {
      const catNorm = normalizeAuditNoticeCategory(notifyItem.category, notifyItem.sharedType);
      const isRecharge = notifyItem.docKind === 'mc_wra' || catNorm === '充值审核结果';
      const canView = isRecharge
        ? (hasLivePerm('SETTLEMENT_VIEW') || hasLivePerm('WALLET_VIEW'))
        : hasLivePerm('MC_REFUND_APPLY_VIEW');
      if (!canView) {
        openRightDetailDrawer({
          title: isRecharge ? '充值申请详情' : '退款申请详情',
          statusText: '无权限',
          statusCls: 'gray',
          bodyHtml: `<div class="zxh-drawer-empty" style="padding:48px 16px">${ICONS.emptyNotify}<div>暂无访问权限</div></div>`
        });
        return;
      }

      const mcSt = loadLiveMoralState();
      const bizNo = notifyItem.bizNo || '';

      if (isRecharge) {
        const hit = (mcSt?.rechargeOrders || []).find(r => r && r.payOrderNo === bizNo);
        if (!hit && mcSt) {
          openRightDetailDrawer({
            title: '充值申请详情',
            statusText: '不存在',
            statusCls: 'gray',
            bodyHtml: `<div class="zxh-drawer-empty" style="padding:48px 16px">${ICONS.emptyNotify}<div>未找到申请</div></div>`
          });
          return;
        }
        const rec = hit || {
          payOrderNo: bizNo,
          status: notifyItem.title.includes('驳回') ? '已驳回' : '已入账',
          subMethod: '公对公打款',
          amount: 5000,
          payerName: AG_COMPANY_NAME,
          payerBankName: '招商银行杭州高新支行',
          payerBankAcc: '571908452710201',
          bankSerial: 'ICBC2026120714108832',
          arrivalDate: formatDateTime(notifyItem.createdAt, false).slice(0, 10),
          operator: notifyItem.applicantName || '林佳怡',
          createdAt: formatDateTime(notifyItem.createdAt - 3600000, true),
          finishedAt: formatDateTime(notifyItem.createdAt, true),
          auditRemark: notifyItem.title.includes('驳回') ? '上传回单信息有误，请核对后重新提交' : '银行对公收款流水与回单核对一致，审核通过入账',
          remark: '--',
        };
        const bankName = rec.payerBankName || String(rec.payerBank || '').split('·')[0].trim() || '--';
        const rawAcc = rec.payerBankAcc || rec.payerAccount || (String(rec.payerBank || '').includes('·') ? String(rec.payerBank).split('·')[1] : '');
        const bankAcc = String(rawAcc || '').replace(/\D+/g, '') || '--';
        const platInfo = (window.MCAgentData && window.MCAgentData.PLATFORM_BANK_INFO) || {
          accountName: '厦门智小徽教育科技有限公司',
          bankName: '招商银行股份有限公司厦门软件园支行',
          accountNo: '592908365110801',
        };
        const platAcctNo = String(platInfo.accountNo || '592908365110801').replace(/\D+/g, '');
        const stCls = statusTagClass(rec.status === '已入账' ? '已通过' : rec.status);
        const auditRemarkColor = rec.status === '已驳回' ? '#cf1322' : '#1f2329';
        const cell = (label, valHtml, fullRow) =>
          `<div style="display:flex;flex-direction:column;gap:4px;min-width:0${fullRow ? ';grid-column:1 / -1;padding-top:10px;border-top:1px solid #e7ebf3' : ''}">` +
            `<span style="font-size:12px;color:#86909c">${esc(label)}</span>` +
            `<div style="font-size:13px;color:#1f2329;word-break:break-all">${valHtml}</div>` +
          `</div>`;
        const html =
          `<div style="padding:14px 16px;border:1px solid #e7ebf3;border-radius:10px;background:#fafbfe;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 18px">` +
            cell('充值申请单号', `<span class="zxh-nd-mono">${esc(rec.payOrderNo)}</span>${renderCopyBtn(rec.payOrderNo, '复制充值申请单号')}`) +
            cell('状态', `<span class="zxh-nd-tag ${stCls}">${esc(rec.status)}</span>`) +
            cell('申请充值金额', `<b style="color:#1677ff">${esc(fmtYuanK(rec.amount || 0))}</b>`) +
            cell('打款方式', esc(rec.subMethod || '公对公打款')) +
            cell('实际打款日期', `<span class="zxh-nd-mono">${esc(rec.transferDate || rec.arrivalDate || '--')}</span>`) +
            cell('提交时间', `<span class="zxh-nd-mono">${esc(rec.createdAt || '--')}</span>`) +
            cell('付款户名', esc(rec.payerName || '--')) +
            cell('付款开户行', esc(bankName)) +
            cell('付款账号', `<span class="zxh-nd-mono">${esc(bankAcc)}</span>`) +
            cell('银行流水号', rec.bankSerial ? `<span class="zxh-nd-mono">${esc(rec.bankSerial)}</span>${renderCopyBtn(rec.bankSerial, '复制银行流水号')}` : '--') +
            cell('平台收款户名', esc(platInfo.accountName)) +
            cell('平台收款开户行', esc(platInfo.bankName)) +
            cell('平台收款账号', `<span class="zxh-nd-mono">${esc(platAcctNo)}</span>${renderCopyBtn(platAcctNo, '复制平台收款账号')}`) +
            cell('备注', esc(rec.remark || '--')) +
            cell('审核人', esc(rec.auditor || (rec.status === '已入账' || rec.status === '已驳回' ? '平台财务' : '--'))) +
            cell('审核时间', `<span class="zxh-nd-mono">${esc(rec.finishedAt || '--')}</span>`) +
            (rec.status === '已入账' && rec.walletTxNo ? cell('关联钱包流水号', `<span class="zxh-nd-mono">${esc(rec.walletTxNo)}</span>${renderCopyBtn(rec.walletTxNo, '复制钱包流水号')}`) : '') +
            cell('审核意见', `<span style="color:${auditRemarkColor}">${esc(rec.auditRemark || '--')}</span>`, true) +
          `</div>` +
          ((rec.voucherUrl || rec.voucherDataUrl)
            ? `<div class="zxh-nd-sec-t" style="margin-top:16px">银行回单预览</div>` +
              `<div style="padding:10px;background:#f8fafc;border:1px solid #e7ebf3;border-radius:8px;text-align:center">` +
                `<img src="${esc(rec.voucherDataUrl || rec.voucherUrl)}" data-wra-voucher="${esc(rec.voucherDataUrl || rec.voucherUrl)}" alt="银行回单预览" title="点击放大预览" style="max-width:100%;border-radius:6px;cursor:zoom-in">` +
              `</div>`
            : '');

        openRightDetailDrawer({
          title: '充值申请详情',
          statusText: rec.status || '已入账',
          statusCls: stCls,
          bodyHtml: html,
          onMount(overlay) {
            overlay.addEventListener('click', ev => {
              const img = ev.target.closest('[data-wra-voucher]');
              if (!img) return;
              const src = img.getAttribute('data-wra-voucher');
              if (src) openLightboxPages(overlay, src, true);
            });
          }
        });
        return;
      }

      const hitApply = (mcSt?.refundApplies || []).find(a => a && a.applyNo === bizNo);
      if (!hitApply && mcSt) {
        openRightDetailDrawer({
          title: '退款申请详情',
          statusText: '不存在',
          statusCls: 'gray',
          bodyHtml: `<div class="zxh-drawer-empty" style="padding:48px 16px">${ICONS.emptyNotify}<div>未找到申请</div></div>`
        });
        return;
      }
      const a = hitApply || {
        applyNo: bizNo,
        orderNo: 'DK2026112810150008',
        batchNo: 'MC2026112909001804',
        schoolName: '市实验一小',
        category: '二维码点评卡',
        modelName: '二维码标准点评卡',
        cardName: '值日劳动标兵',
        applyQty: 100,
        unitPrice: 1.08,
        refundAmount: notifyItem.body.includes('108.00') ? 108 : 157.5,
        status: notifyItem.title.includes('驳回') ? '已驳回' : '已通过',
        applicant: notifyItem.applicantName || '林佳怡',
        applyTime: formatDateTime(notifyItem.createdAt - 3600000, true),
        auditTime: formatDateTime(notifyItem.createdAt, true),
        reason: '定制张数调整，申请部分退回预充值钱包',
        auditRemark: notifyItem.title.includes('驳回') ? '该定制项已完成芯片写码与覆膜封装，不支持部分核减退款' : '核实尚未签收，准予退回至代理商钱包余额',
        refundNo: notifyItem.title.includes('驳回') ? '' : 'MR2026113014153001',
      };
      const ord = (mcSt?.orders || []).find(o => o && o.orderNo === a.orderNo);
      const ordIt = (ord?.items || []).find(it => !a.itemId || it.itemId === a.itemId) || ord?.items?.[0] || {};
      const relRefund = a.refundNo ? (mcSt?.refunds || []).find(r => r && r.refundNo === a.refundNo) : null;
      const catText = window.MCAgentData?.normalizeCategory ? window.MCAgentData.normalizeCategory(a.category || ordIt.category) : (a.category || '二维码点评卡');
      const dimText = ordIt.dimension || a.dimension || '--';
      const evalText = ordIt.evalItem || a.evalItem || '--';
      const faceText = fmtFaceScoreVal(ordIt.growthScore || a.growthScore || 2);
      const unitPrice = Number(a.unitPrice ?? ordIt.unitPrice ?? 0);
      const batchNo = a.batchNo || ord?.batchNo || '';

      const html =
        renderKv('申请编号', `<span class="zxh-nd-mono">${esc(a.applyNo)}</span>${renderCopyBtn(a.applyNo, '复制申请编号')}`) +
        renderKv('申请状态', `<span class="zxh-nd-tag ${statusTagClass(a.status)}">${esc(a.status)}</span>`) +
        renderKv('办理编号 DK', `<span class="zxh-nd-mono">${esc(a.orderNo || '--')}</span>${a.orderNo ? renderCopyBtn(a.orderNo, '复制办理编号') : ''}`) +
        renderKv('订单批次号 MC', batchNo ? `<span class="zxh-nd-mono">${esc(batchNo)}</span>${renderCopyBtn(batchNo, '复制订单批次号')}` : '--') +
        renderKv('学校', `<b>${esc(a.schoolName || '--')}</b>`) +
        renderKv('产品类别 / 款式', `${esc(catText)} / ${esc(a.modelName || ordIt.modelName || '--')}`) +
        renderKv('点评卡名称', `<b>${esc(a.cardName || ordIt.cardName || '--')}</b>`) +
        renderKv('两级维度', esc(dimText)) +
        renderKv('点评项', esc(evalText)) +
        renderKv('面值', esc(faceText)) +
        renderKv('退款张数', `${fmtNumK(a.applyQty || 0)} 张`) +
        renderKv('申请金额', `<b style="color:#2f6bff">${esc(fmtYuanK(a.refundAmount || 0))}</b>`) +
        renderKv('退回账户', '代理商预充值钱包') +
        (a.refundNo ? renderKv('关联退款单', `<span class="zxh-nd-mono">${esc(a.refundNo)}</span>${renderCopyBtn(a.refundNo, '复制退款单号')} <span class="zxh-nd-tag ok">退款成功</span>`) : '') +
        (relRefund?.walletTxNo ? renderKv('关联钱包流水号', `<span class="zxh-nd-mono">${esc(relRefund.walletTxNo)}</span>${renderCopyBtn(relRefund.walletTxNo, '复制钱包流水号')}`) : '') +
        renderKv('申请人', esc(a.applicant || a.applicantName || '--')) +
        renderKv('申请时间', `<span class="zxh-nd-mono">${esc(a.applyTime || '--')}</span>`) +
        renderKv('退款原因', esc(a.reason || '--')) +
        renderKv('审核时间', `<span class="zxh-nd-mono">${esc(a.auditTime || '--')}</span>`) +
        renderKv(a.status === '已驳回' ? '驳回原因' : '审核意见', esc(a.auditRemark || '--')) +
        `<div class="zxh-nd-sec-t">申请退款点评卡 <span class="sub">共 ${fmtNumK(a.applyQty || 0)} 张</span></div>` +
        `<table class="zxh-nd-subtbl">` +
          `<thead><tr><th>产品类别</th><th>款式</th><th>点评卡名称</th><th class="amt">渠道单价</th><th>申请张数</th><th class="amt">申请金额</th></tr></thead>` +
          `<tbody><tr>` +
            `<td>${esc(catText)}</td>` +
            `<td>${esc(a.modelName || ordIt.modelName || '--')}</td>` +
            `<td><b>${esc(a.cardName || ordIt.cardName || '--')}</b></td>` +
            `<td class="amt">${esc(fmtYuanK(unitPrice))}</td>` +
            `<td>${fmtNumK(a.applyQty || 0)} 张</td>` +
            `<td class="amt"><b>${esc(fmtYuanK(a.refundAmount || 0))}</b></td>` +
          `</tr></tbody>` +
        `</table>`;

      openRightDetailDrawer({
        title: '退款申请详情',
        statusText: a.status,
        statusCls: statusTagClass(a.status),
        bodyHtml: html,
      });
    }

    function openNotificationDocumentInPlace(notifyItem) {
      if (!notifyItem) return;
      const catNorm = normalizeAuditNoticeCategory(notifyItem.category, notifyItem.sharedType);
      if (notifyItem.docKind === 'mc_wra' || notifyItem.docKind === 'mc_mca' || catNorm === '充值审核结果' || catNorm === '退款审核结果') {
        openMoralAuditNoticeDetailDrawer(notifyItem);
      } else if (notifyItem.docKind === 'ra' || notifyItem.category === '退款申请') {
        openRaDetailDrawer(notifyItem);
      } else if (notifyItem.docKind === 'wd' || notifyItem.category === '提现') {
        openWdDetailDrawer(notifyItem);
      } else if (notifyItem.docKind === 'cooperation' || notifyItem.docKind === 'entry' || notifyItem.category === '合作申请' || notifyItem.category === '学校入库申请') {
        openSchoolAppDetailDrawer(notifyItem);
      } else {
        openFeedbackDetailDrawer(notifyItem);
      }
    }

    // ==================== 事件绑定 ====================
    btnTodo.addEventListener('click', () => openDrawer('todo'));
    btnNotify.addEventListener('click', () => openDrawer('notify'));
    mask.addEventListener('click', closeDrawer);

    drawer.addEventListener('click', e => {
      if (e.target.closest('[data-drawer-close]')) {
        closeDrawer();
        return;
      }

      const todoTabBtn = e.target.closest('[data-todo-tab]');
      if (todoTabBtn) {
        todoTab = todoTabBtn.dataset.todoTab || 'pending';
        renderTodoDrawer();
        return;
      }

      const ignoreBtn = e.target.closest('[data-todo-ignore-wra]');
      if (ignoreBtn) {
        e.stopPropagation();
        const wraNo = ignoreBtn.getAttribute('data-todo-ignore-wra');
        if (wraNo) openIgnoreRejectedWraModal(wraNo);
        return;
      }

      const pendingRow = e.target.closest('[data-todo-pending]');
      if (pendingRow) {
        const id = pendingRow.getAttribute('data-todo-pending');
        const target = visiblePendingTodosForCurrentUser(state).find(t => t.id === id);
        if (target) openConfirmOrderModal(target, false);
        else {
          updateTopBadges();
          renderTodoDrawer();
          showOuterToast('该待办已处理或权限已变更');
        }
        return;
      }

      const doneRow = e.target.closest('[data-todo-done]');
      if (doneRow) {
        const id = doneRow.getAttribute('data-todo-done');
        const target = visibleHandledTodosForCurrentUser(state).find(t => t.id === id);
        closeDrawer();
        if (target) openHandledBatchDetailDrawer(target);
        return;
      }

      const notifyTabBtn = e.target.closest('[data-notify-tab]');
      if (notifyTabBtn) {
        notifyTab = notifyTabBtn.dataset.notifyTab || 'unread';
        renderNotifyDrawer();
        return;
      }

      if (e.target.closest('[data-notify-markall]')) {
        const ident = resolveLiveIdentity();
        const visibleList = visibleNotificationsForCurrentUser(state);
        let localChanged = false;
        let sharedChanged = false;
        for (const vis of visibleList) {
          if (vis._isRead) continue;
          if (vis.isSharedAudit) {
            if (markSharedAuditNoticeRead(vis.id, ident.memberKey)) sharedChanged = true;
          } else {
            const orig = (state.notifications || []).find(x => x.id === vis.id);
            if (orig) {
              orig.readBy = (orig.readBy && typeof orig.readBy === 'object') ? orig.readBy : {};
              orig.readBy[ident.memberKey] = true;
              localChanged = true;
            }
          }
        }
        if (localChanged) saveState(state);
        if (localChanged || sharedChanged) {
          updateTopBadges();
          renderNotifyDrawer();
        }
        return;
      }

      const itemEl = e.target.closest('[data-notify-id]');
      if (itemEl) {
        const id = itemEl.dataset.notifyId;
        const ident = resolveLiveIdentity();
        const target = visibleNotificationsForCurrentUser(state).find(n => n.id === id);
        if (!target) return;
        if (!target._isRead) {
          if (target.isSharedAudit) {
            markSharedAuditNoticeRead(target.id, ident.memberKey);
          } else {
            const orig = (state.notifications || []).find(x => x.id === target.id);
            if (orig) {
              orig.readBy = (orig.readBy && typeof orig.readBy === 'object') ? orig.readBy : {};
              orig.readBy[ident.memberKey] = true;
              saveState(state);
            }
          }
        }
        closeDrawer();
        updateTopBadges();
        openNotificationDocumentInPlace(target);
      }
    });

    drawer.addEventListener('change', e => {
      if (e.target.matches('[data-notify-category]')) {
        notifyCategory = e.target.value;
        renderNotifyDrawer();
      } else if (e.target.matches('[data-notify-days]')) {
        notifyDays = e.target.value;
        renderNotifyDrawer();
      }
    });

    // 软认领心跳：打开确认下单弹窗期间有交互每 30 秒续期
    let lastClaimTouch = 0;
    ['mousedown', 'keydown', 'input'].forEach(evName => {
      document.addEventListener(evName, () => {
        if (activeClaimId && Date.now() - lastClaimTouch > 30000) {
          lastClaimTouch = Date.now();
          const me = currentOperator();
          claimSet(activeClaimId, me.id, me.name);
        }
      }, true);
    });

    window.addEventListener('pagehide', () => {
      if (activeClaimId) {
        const me = currentOperator();
        claimRelease(activeClaimId, me.id);
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (todoModalEl) {
        e.preventDefault();
        closeTodoModal(true);
        return;
      }
      if (detailModalEl) {
        const lb = detailModalEl.querySelector('.zxh-fb-lightbox');
        e.preventDefault();
        if (lb) lb.remove();
        else closeDetailDrawer();
        return;
      }
      if (activeDrawer) {
        e.preventDefault();
        closeDrawer();
      }
    });

    // 监听子 iframe 与跨标签页消息，实时刷新顶栏待办数字与消息通知红点
    window.addEventListener('message', e => {
      if (e.origin !== location.origin) return;
      if (e.data?.channel === 'zxh-channel-header-v1' && e.data.type === 'sync' && e.data.state) {
        applyDemoHeaderState(e.data.state);
        resolveLiveIdentity();
        updateTopBadges();
        if (activeDrawer) renderDrawer();
        return;
      }
      if (e.data?.channel === 'zxh-todo-confirm-v1' && e.data.type === 'confirmed') {
        state = loadState();
        updateTopBadges();
        if (activeDrawer) renderDrawer();
      }
    });

    window.addEventListener('storage', e => {
      if (!e.key || [STORAGE_KEY, CLAIM_KEY, TODO_SYNC_KEY, RA_KEY, WD_KEY, FB_STORAGE_KEY, AGENT_BIZ_KEY, PERM_MIRROR_KEY, ACTIVE_IDENTITY_KEY, SHARED_NOTICES_KEY].includes(e.key)) {
        state = loadState();
        updateTopBadges();
        if (activeDrawer) renderDrawer();
      }
    });

    window.addEventListener('focus', () => {
      state = loadState();
      updateTopBadges();
      if (activeDrawer) renderDrawer();
    });

    updateTopBadges();
  }

  window.AgentTodoNotify = { mount };
})();

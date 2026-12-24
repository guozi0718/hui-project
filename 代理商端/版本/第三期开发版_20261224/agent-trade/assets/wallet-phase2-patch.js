/* 代理商端二期：结算明细双账本物理隔离补丁（wallet-phase2-patch.js）
   1. 「提现申请」与「智能校徽分润结算（页签 1）」100% 保持原智能校徽分润入账、退款扣减、提现扣除及可提现分润池行余额原样计算，绝不混入任何德育点评卡记录；
   2. 「结算明细」顶部提供双账本页签切换：
      - 智能校徽分润结算（默认页签 1）
      - 德育点评卡结算明细（页签 2：独立展示本代理商 点评卡付款 / 点评卡退款退回 / 点评卡退款申请 / 点评卡退款失败 轨迹，逐行回显对应 WL 交易后预充值钱包余额，独立筛选与导出）；
   3. 将纯智能校徽已入账净额与退款预留金同步至 zxh_phase2_badge_settle_snapshot_v1。
*/
(function () {
  'use strict';

  var BADGE_SYNC_KEY = 'zxh_phase2_badge_settle_snapshot_v1';
  var AGENT_BIZ_KEY = 'zxh_phase2_agent_moral_wallet_v4';
  var WALLET_DELTA_KEY = 'zxh_phase2_wallet_net_delta_v4';
  var PERM_MIRROR_KEY = 'zxh_phase2_agent_perm_mirror_v5';
  var MP_HUB_KEY = 'zxh_moral_cross_mp_hub_v5';
  var FIN_HUB_KEY = 'zxh_moral_finance_hub_v5';
  var ACTIVE_IDENTITY_KEY = 'zxh_phase2_active_identity_v5';

  var activeLedgerTab = 'badge'; // 'badge' | 'mc'
  var SLMC = { q: '', tp: '', sc: '', dt: 'm', d1: '', d2: '' };

  function hasLiveMcPerm(featureId) {
    try {
      var mirror = JSON.parse(localStorage.getItem(PERM_MIRROR_KEY) || 'null');
      if (!mirror || !mirror.agents) return true;
      var agId = sessionStorage.getItem('zxh-demo-agent') || mirror.activeAgentId || 'agent-hangzhou-approved-demo';
      var memId = sessionStorage.getItem('zxh-demo-agent-member');
      if (memId == null) memId = mirror.activeMemberId || '';
      var ag = mirror.agents[agId];
      if (!ag) return true;
      var mem = (ag.members && ag.members[memId]) || (ag.members && ag.members['']);
      if (!mem) return true;
      return Array.isArray(mem.effectiveFeatureIds) && mem.effectiveFeatureIds.indexOf(featureId) !== -1;
    } catch (e) {
      return true;
    }
  }

  var T_MC_ORDER = {
    '待下单': 'tag-warn',
    '待生产': 'tag-blue',
    '生产中': 'tag-purple',
    '已发货': 'tag-cyan',
    '已收货': 'tag-on',
    '已取消': 'tag-off'
  };
  var T_MC_RA = {
    '待审核': 'tag-warn',
    '已通过': 'tag-on',
    '已驳回': 'tag-danger',
    '已撤回': 'tag-off'
  };
  var T_MC_RF = {
    '退款中': 'tag-blue',
    '退款成功': 'tag-on',
    '退款异常': 'tag-danger',
    '退款关闭': 'tag-off'
  };

  var MC_RANK = {
    '点评卡付款': 1,
    '点评卡退款申请': 2,
    '点评卡退款失败': 3,
    '点评卡退款退回': 4
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getBadgeAgentId() {
    return (typeof ME !== 'undefined' && ME && ME.agent) ? ME.agent : 'AG01';
  }

  function getReserveCents() {
    return typeof agReserve === 'function' ? agReserve(getBadgeAgentId()) : 200000;
  }

  function formatCents(c) {
    if (typeof fmtK === 'function') return fmtK(c);
    return (c < 0 ? '-' : '') + '¥' + (Math.abs(c) / 100).toFixed(2);
  }

  function mkTag(st, map) {
    if (typeof tag === 'function') return tag(st, map);
    var cls = (map && map[st]) || 'tag-off';
    return '<span class="tag ' + cls + '">' + esc(st) + '</span>';
  }

  function mkKv(k, v) {
    if (typeof kv === 'function') return kv(k, v);
    return '<div class="kv"><div class="k">' + esc(k) + '</div><div class="v">' + v + '</div></div>';
  }

  function mkCp(txt) {
    if (typeof cp === 'function') return cp(txt);
    return '';
  }

  if (typeof T_AGLOG === 'object' && T_AGLOG) {
    Object.assign(T_AGLOG, {
      '产品与价格': 'tag-blue',
      '代理商档案': 'tag-blue',
      '德育点评卡套餐': 'tag-purple',
      '确认收货': 'tag-on',
      '钱包充值': 'tag-on',
      '撤回充值申请': 'tag-off'
    });
  }

  function loadMoralCardState() {
    try {
      if (window.MCAgentData && typeof window.MCAgentData.loadState === 'function') {
        return window.MCAgentData.loadState();
      }
      var raw = localStorage.getItem(AGENT_BIZ_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { schools: [], orders: [], refunds: [], refundApplies: [], walletTxns: [] };
  }

  function calcMcOrderSums(ord) {
    var freeQty = 0, paidQty = 0, refundQty = 0;
    var totalCents = 0, freeCents = 0, paidCents = 0, refundedCents = 0;
    var styles = [];
    (ord.items || []).forEach(function (it) {
      var fq = Number(it.freeQty || 0);
      var pq = Number(it.paidQty || 0);
      var rq = Number(it.refundQty || 0);
      var unitCents = Math.round(Number(it.unitPrice || 0) * 100);
      freeQty += fq;
      paidQty += pq;
      refundQty += rq;
      freeCents += fq * unitCents;
      paidCents += pq * unitCents;
      totalCents += (fq + pq) * unitCents;
      refundedCents += rq * unitCents;
      styles.push(it.modelName + ' × ' + (fq + pq));
    });
    return {
      freeQty: freeQty,
      paidQty: paidQty,
      totalQty: freeQty + paidQty,
      refundQty: refundQty,
      totalCents: totalCents,
      freeCents: freeCents,
      paidCents: paidCents,
      refundedCents: refundedCents,
      styleSummary: styles.join('、')
    };
  }

  var origSettleLedger = window.settleLedger;

  // 统一合并智能校徽与德育点评卡结算流水（单页框架，按时间递增重算统一余额）
  if (typeof origSettleLedger === 'function') {
    window.settleLedger = function (agId, wdsList) {
      var badgeRows = origSettleLedger.apply(this, arguments).map(function (r) {
        return Object.assign({}, r, { prod: '智能校徽' });
      });
      var mcRows = [];
      try {
        mcRows = buildMcSettleRows().map(function (r) {
          return Object.assign({}, r, { prod: '德育点评卡', stu: '' });
        });
      } catch (e) {}
      var merged = badgeRows.concat(mcRows).sort(function (a, b) {
        var cmp = String(a.t || '').localeCompare(String(b.t || ''));
        if (cmp !== 0) return cmp;
        return String(a.no || '').localeCompare(String(b.no || ''));
      });
      var runBal = 0;
      merged.forEach(function (item) {
        runBal += Number(item.amt || 0);
        item.bal = runBal;
      });
      return merged;
    };
  }

  window.slMcOpHtml = function (x) {
    if (!x || !x.mcKind) return '—';
    if (x.mcKind === 'pay') {
      return '<button class="act row-main" onclick="openMcOrderD(\'' + esc(x.orderNo) + '\')">详情</button>';
    }
    if (x.mcKind === 'apply' || x.mcKind === 'fail') {
      return '<button class="act row-main" onclick="openMcRaD(\'' + esc(x.raNo) + '\')">详情</button>';
    }
    if (x.mcKind === 'refund') {
      return '<button class="act row-main" onclick="openMcRefundD(\'' + esc(x.rfNo) + '\')">详情</button>';
    }
    return '—';
  };

  // 纯智能校徽分润快照同步（供钱包管理核算校徽转入）
  function syncBadgeSettleSnapshot(wdsList) {
    if (typeof origSettleLedger !== 'function') return;
    try {
      var agId = getBadgeAgentId();
      var wds = (wdsList || window.WDS || []).filter(function (r) {
        return (r.agent || 'AG01') === agId && ['待审核', '待打款', '已打款'].includes(r.st);
      });
      var cutCents = wds.reduce(function (s, r) { return s + (typeof wdCut === 'function' ? wdCut(r) : 0); }, 0);
      var pureRows = origSettleLedger(agId, wdsList || window.WDS);
      var pureBalCents = pureRows.length ? pureRows[pureRows.length - 1].bal : 0;
      var grossCents = pureBalCents + cutCents;
      var reserveCents = getReserveCents();
      var payload = JSON.stringify({
        grossYuan: Number((grossCents / 100).toFixed(2)),
        reserveYuan: Number((reserveCents / 100).toFixed(2))
      });
      if (localStorage.getItem(BADGE_SYNC_KEY) !== payload) {
        localStorage.setItem(BADGE_SYNC_KEY, payload);
      }
    } catch (e) {}
  }

  // 构建德育点评卡独立账本流水（逐行回显对应 WL 交易后预充值钱包余额）
  function buildMcSettleRows() {
    var st = loadMoralCardState();
    var wl = (window.MCAgentData && typeof window.MCAgentData.computeUnifiedWallet === 'function')
      ? window.MCAgentData.computeUnifiedWallet(st)
      : { availableBalance: 0, timelineAsc: [] };

    var timelineAsc = wl.timelineAsc || [];
    var txBalMap = {};
    timelineAsc.forEach(function (tx) {
      if (tx && tx.txNo) {
        txBalMap[tx.txNo] = Math.round(Number(tx.balanceAfter || 0) * 100);
      }
    });

    function walletBalAtTimeCents(ts) {
      var lastCents = 0;
      var targetTs = String(ts || '');
      for (var i = 0; i < timelineAsc.length; i++) {
        var item = timelineAsc[i];
        if (!item) continue;
        if (String(item.time || '') <= targetTs) {
          lastCents = Math.round(Number(item.balanceAfter || 0) * 100);
        }
      }
      return lastCents;
    }

    var rows = [];

    // 1) 点评卡付款：按已付款 MP 批次（与 WL 扣款流水 1:1 对应）
    var paidMpGroups = {};
    (st.orders || []).forEach(function (ord) {
      if (!ord || !ord.walletPaid) return;
      var key = ord.walletTxNo || ord.payBatchNo || ord.orderNo;
      if (!paidMpGroups[key]) {
        paidMpGroups[key] = {
          mpNo: ord.payBatchNo || ord.orderNo,
          walletTxNo: ord.walletTxNo || '',
          schoolName: ord.schoolName || '--',
          payTime: ord.payTime || ord.submitTime || '',
          orders: []
        };
      }
      paidMpGroups[key].orders.push(ord);
    });

    Object.keys(paidMpGroups).forEach(function (k) {
      var g = paidMpGroups[k];
      var paidCents = 0, paidQty = 0, freeQty = 0;
      var cardNames = [];
      g.orders.forEach(function (ord) {
        var m = calcMcOrderSums(ord);
        paidCents += m.paidCents;
        paidQty += m.paidQty;
        freeQty += m.freeQty;
        (ord.items || []).forEach(function (it) {
          if (it && it.cardName) cardNames.push(it.cardName);
        });
      });
      if (paidCents <= 0) return;
      var balCents = (g.walletTxNo && txBalMap[g.walletTxNo] != null)
        ? txBalMap[g.walletTxNo]
        : walletBalAtTimeCents(g.payTime);
      rows.push({
        t: String(g.payTime || ''),
        type: '点评卡付款',
        amt: -paidCents,
        bal: balCents,
        sc: g.schoolName,
        stu: '--',
        mpNo: g.mpNo,
        orderNo: g.orders[0].orderNo,
        wlNo: g.walletTxNo,
        mcKind: 'pay',
        note: '德育点评卡批次付款，付费 ' + paidQty + ' 张' + (freeQty > 0 ? '（赠送 ' + freeQty + ' 张）' : '') + (cardNames.length ? ' · ' + cardNames.join('、') : ''),
        no: g.payTime + '|PAY|' + (g.walletTxNo || g.mpNo)
      });
    });

    // 2) 点评卡退款申请 & 点评卡退款失败
    (st.refundApplies || []).forEach(function (a) {
      if (!a || !a.applyNo) return;
      var applyCents = Math.round(Number(a.refundAmount || 0) * 100);
      var stBadge = mkTag(a.status, T_MC_RA) +
        (a.status === '已撤回' && a.withdrawTime ? '<span class="sub2" style="display:inline;margin-left:6px">' + esc(a.withdrawTime.slice(0, 16)) + ' 撤回</span>' : '');
      rows.push({
        t: String(a.applyTime || ''),
        type: '点评卡退款申请',
        amt: 0,
        bal: walletBalAtTimeCents(a.applyTime),
        sc: a.schoolName || '--',
        stu: '--',
        mpNo: a.payBatchNo || '',
        orderNo: a.orderNo,
        raNo: a.applyNo,
        mcKind: 'apply',
        note: '提交点评卡退款申请，退卡 ' + Number(a.applyQty || 0) + ' 张 · ' + (a.cardName || a.modelName || '德育点评卡') + '，申请金额 ' + formatCents(applyCents),
        mcStHtml: stBadge,
        no: a.applyTime + '|APPLY|' + a.applyNo
      });

      if (a.status === '已驳回') {
        var failTs = String(a.auditTime || a.applyTime || '');
        rows.push({
          t: failTs,
          type: '点评卡退款失败',
          amt: 0,
          bal: walletBalAtTimeCents(failTs),
          sc: a.schoolName || '--',
          stu: '--',
          mpNo: a.payBatchNo || '',
          orderNo: a.orderNo,
          raNo: a.applyNo,
          mcKind: 'fail',
          note: '点评卡退款申请驳回（申请金额 ' + formatCents(applyCents) + '），原因：' + (a.auditRemark || '不符合退款条件'),
          mcStHtml: mkTag('已驳回', T_MC_RA),
          no: failTs + '|FAIL|' + a.applyNo
        });
      }
    });

    // 3) 点评卡退款退回（MCR 对应 WL 入账）
    (st.refunds || []).forEach(function (r) {
      if (!r || !r.refundNo) return;
      var rfCents = Math.round(Number(r.refundAmount || 0) * 100);
      if (rfCents <= 0) return;
      var rfTs = String(r.okAt || r.createdAt || '');
      var balCents = (r.walletTxNo && txBalMap[r.walletTxNo] != null)
        ? txBalMap[r.walletTxNo]
        : walletBalAtTimeCents(rfTs);
      var rfType = (window.MCAgentData && window.MCAgentData.normalizeRefundType)
        ? window.MCAgentData.normalizeRefundType(r.refundType)
        : (r.refundType || '代理商申请退款');
      rows.push({
        t: rfTs,
        type: '点评卡退款退回',
        amt: rfCents,
        bal: balCents,
        sc: r.schoolName || '--',
        stu: '--',
        mpNo: r.payBatchNo || '',
        orderNo: r.orderNo,
        rfNo: r.refundNo,
        raNo: r.applyNo || '',
        wlNo: r.walletTxNo || '',
        mcKind: 'refund',
        note: rfType + '，退卡 ' + Number(r.refundQty || 0) + ' 张，货款退回预充值钱包',
        mcStHtml: mkTag('退款成功', T_MC_RF),
        no: rfTs + '|REFUND|' + r.refundNo
      });
    });

    rows.sort(function (a, b) {
      if (a.t < b.t) return 1;
      if (a.t > b.t) return -1;
      var ra = MC_RANK[a.type] || 5;
      var rb = MC_RANK[b.type] || 5;
      return rb - ra;
    });

    return {
      st: st,
      wl: wl,
      allRows: rows
    };
  }

  function slmcFilteredRows(allRows) {
    var q = String(SLMC.q || '').trim().toLowerCase();
    return (allRows || []).filter(function (x) {
      if (SLMC.tp && x.type !== SLMC.tp) return false;
      if (SLMC.sc && x.sc !== SLMC.sc) return false;
      if (q) {
        var hay = [x.mpNo, x.orderNo, x.rfNo, x.raNo, x.wlNo, x.sc, x.note].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      if (typeof inRange === 'function' && !inRange(SLMC, x.t)) return false;
      return true;
    });
  }

  function slmcFilterParts() {
    var p = [];
    if (SLMC.tp) p.push(SLMC.tp);
    if (SLMC.sc) p.push(SLMC.sc);
    if (SLMC.q) p.push('关键词「' + SLMC.q + '」');
    if (typeof dtTipLabel === 'function') {
      var dt = dtTipLabel(SLMC);
      if (dt && SLMC.dt !== 'm') p.push('时间：' + dt);
    }
    return p;
  }

  // 注入双账本页签与独立「德育点评卡结算明细」面板
  function ensureDualLedgerDom() {
    var pageEl = document.getElementById('page-settle');
    if (!pageEl || document.getElementById('sl-ledger-tabs')) return;
    var headEl = pageEl.querySelector('.page-head');
    if (!headEl) return;

    var tabsEl = document.createElement('div');
    tabsEl.className = 'ptabs';
    tabsEl.id = 'sl-ledger-tabs';
    tabsEl.innerHTML =
      '<button type="button" class="on" id="sl-tab-badge" onclick="switchSettleLedgerTab(\'badge\')">智能校徽分润结算</button>' +
      '<button type="button" id="sl-tab-mc" onclick="switchSettleLedgerTab(\'mc\')">德育点评卡结算明细</button>';

    var badgePane = document.createElement('div');
    badgePane.id = 'sl-badge-pane';

    var childrenToMove = [];
    var node = headEl.nextSibling;
    while (node) {
      var next = node.nextSibling;
      childrenToMove.push(node);
      node = next;
    }
    headEl.after(tabsEl);
    tabsEl.after(badgePane);
    childrenToMove.forEach(function (ch) { badgePane.appendChild(ch); });

    var mcPane = document.createElement('div');
    mcPane.id = 'sl-mc-pane';
    mcPane.style.display = 'none';
    mcPane.innerHTML =
      '<div class="kpi-bar" id="slmc-kpis" style="grid-template-columns:repeat(4,1fr)"></div>' +
      '<div class="card flush">' +
        '<div class="filter-bar">' +
          '<input class="search" id="slmc-q" maxlength="50" placeholder="批次 MP / 办理编号 DK / 申请单 MCA / 退款单 MCR / 流水 WL" oninput="SLMC_onQuery(this.value)">' +
          '<select id="slmc-tp" onchange="SLMC_onType(this.value)">' +
            '<option value="">全部变动类型</option>' +
            '<option value="点评卡付款">点评卡付款</option>' +
            '<option value="点评卡退款退回">点评卡退款退回</option>' +
            '<option value="点评卡退款申请">点评卡退款申请</option>' +
            '<option value="点评卡退款失败">点评卡退款失败</option>' +
          '</select>' +
          '<select id="slmc-sc" onchange="SLMC_onSchool(this.value)">' +
            '<option value="">全部学校</option>' +
          '</select>' +
          '<select id="slmc-dt" onchange="SLMC_onDt(this.value)" title="按流水时间筛选">' +
            '<option value="today">今天</option>' +
            '<option value="w">近 7 天</option>' +
            '<option value="m" selected>近 30 天</option>' +
            '<option value="custom">自定义区间</option>' +
          '</select>' +
          '<input type="date" id="slmc-d1" style="display:none" onchange="SLMC_onDate(1,this.value)">' +
          '<input type="date" id="slmc-d2" style="display:none" onchange="SLMC_onDate(2,this.value)">' +
          '<div class="fb-grow"></div>' +
          '<span id="slmc-exp"></span>' +
        '</div>' +
        '<span class="fb-active-tip" id="slmc-tip" style="display:none"><span id="slmc-tip-txt"></span><i onclick="SLMC_reset()" title="清除全部筛选">×</i></span>' +
        '<table>' +
          '<thead><tr>' +
            '<th>流水时间</th>' +
            '<th>变动类型</th>' +
            '<th>关联单据</th>' +
            '<th>学校</th>' +
            '<th>变动金额</th>' +
            '<th>预充值钱包余额</th>' +
            '<th>说明</th>' +
            '<th>操作</th>' +
          '</tr></thead>' +
          '<tbody id="slmc-tb"></tbody>' +
        '</table>' +
        '<div class="pager" id="slmc-pager">' +
          '<div id="slmc-pginfo">共 0 笔</div>' +
          '<div class="pg-right">' +
            '<div class="pgs" id="slmc-pglist"></div>' +
            '<select class="size-sel" id="slmc-pgsize" onchange="pgSize(\'slmc\',this.value)" aria-label="每页条数">' +
              '<option value="10">10 条/页</option>' +
              '<option value="20" selected>20 条/页</option>' +
              '<option value="50">50 条/页</option>' +
              '<option value="100">100 条/页</option>' +
            '</select>' +
            '<span class="pg-jump">跳至 <input type="number" id="slmc-pgjump" min="1" onkeydown="if(event.key===\'Enter\'){pgJump(\'slmc\');this.blur()}" onblur="pgJump(\'slmc\')"> 页</span>' +
          '</div>' +
        '</div>' +
      '</div>';

    badgePane.after(mcPane);

    if (typeof PG === 'object' && PG) {
      PG.slmc = { page: 1, size: 20 };
    }
    if (typeof PG_RENDER === 'object' && PG_RENDER) {
      PG_RENDER.slmc = function () { renderMcSettle(); };
    }
    if (typeof EXPORT_CFG === 'object' && EXPORT_CFG) {
      EXPORT_CFG.slmc = {
        name: '德育点评卡结算明细',
        unit: '笔',
        rows: function () { return slmcFilteredRows(buildMcSettleRows().allRows); },
        parts: slmcFilterParts,
        st: function () { return SLMC; },
        cols: [
          ['流水时间', function (x) { return x.t; }],
          ['变动类型', function (x) { return x.type; }],
          ['提报批次号', function (x) { return x.mpNo || '—'; }],
          ['办理记录编号', function (x) { return x.orderNo || '—'; }],
          ['退款单编号', function (x) { return x.rfNo || '—'; }],
          ['退款申请编号', function (x) { return x.raNo || '—'; }],
          ['钱包流水号', function (x) { return x.wlNo || '—'; }],
          ['学校', function (x) { return x.sc || '—'; }],
          ['变动金额(元)', function (x) { return typeof csvAmt === 'function' ? csvAmt(x.amt) : (x.amt / 100).toFixed(2); }],
          ['钱包交易后余额(元)', function (x) { return typeof csvAmt === 'function' ? csvAmt(x.bal) : (x.bal / 100).toFixed(2); }],
          ['说明', function (x) { return x.note || ''; }]
        ]
      };
    }
  }

  window.switchSettleLedgerTab = function (tab) {
    ensureDualLedgerDom();
    activeLedgerTab = tab === 'mc' ? 'mc' : 'badge';
    var btnB = document.getElementById('sl-tab-badge');
    var btnM = document.getElementById('sl-tab-mc');
    var paneB = document.getElementById('sl-badge-pane');
    var paneM = document.getElementById('sl-mc-pane');
    if (btnB) btnB.classList.toggle('on', activeLedgerTab === 'badge');
    if (btnM) btnM.classList.toggle('on', activeLedgerTab === 'mc');
    if (paneB) paneB.style.display = activeLedgerTab === 'badge' ? '' : 'none';
    if (paneM) paneM.style.display = activeLedgerTab === 'mc' ? '' : 'none';
    if (activeLedgerTab === 'mc') {
      renderMcSettle();
    } else if (typeof window.renderSettle === 'function') {
      window.renderSettle();
    }
  };

  window.SLMC_onQuery = function (val) {
    SLMC.q = String(val || '').trim();
    if (typeof PG === 'object' && PG.slmc) PG.slmc.page = 1;
    renderMcSettle();
  };
  window.SLMC_onType = function (val) {
    SLMC.tp = val || '';
    if (typeof PG === 'object' && PG.slmc) PG.slmc.page = 1;
    renderMcSettle();
  };
  window.SLMC_onSchool = function (val) {
    SLMC.sc = val || '';
    if (typeof PG === 'object' && PG.slmc) PG.slmc.page = 1;
    renderMcSettle();
  };
  window.SLMC_onDt = function (val) {
    var cust = val === 'custom';
    SLMC.dt = val;
    if (!cust) {
      SLMC.d1 = '';
      SLMC.d2 = '';
      var d1 = document.getElementById('slmc-d1');
      var d2 = document.getElementById('slmc-d2');
      if (d1) d1.value = '';
      if (d2) d2.value = '';
    }
    if (typeof dtpShow === 'function') {
      dtpShow('slmc-d1', cust);
      dtpShow('slmc-d2', cust);
    } else {
      var e1 = document.getElementById('slmc-d1');
      var e2 = document.getElementById('slmc-d2');
      if (e1) e1.style.display = cust ? '' : 'none';
      if (e2) e2.style.display = cust ? '' : 'none';
    }
    if (typeof PG === 'object' && PG.slmc) PG.slmc.page = 1;
    renderMcSettle();
  };
  window.SLMC_onDate = function (idx, val) {
    SLMC['d' + idx] = val || '';
    var d1 = document.getElementById('slmc-d1');
    var d2 = document.getElementById('slmc-d2');
    if (d1 && d2) {
      if (SLMC.d1) d2.dataset.dtpMin = SLMC.d1; else delete d2.dataset.dtpMin;
      if (SLMC.d2) d1.dataset.dtpMax = SLMC.d2; else delete d1.dataset.dtpMax;
    }
    if (typeof PG === 'object' && PG.slmc) PG.slmc.page = 1;
    renderMcSettle();
  };
  window.SLMC_reset = function () {
    SLMC = { q: '', tp: '', sc: '', dt: 'm', d1: '', d2: '' };
    var qEl = document.getElementById('slmc-q'); if (qEl) qEl.value = '';
    var tpEl = document.getElementById('slmc-tp'); if (tpEl) tpEl.value = '';
    var scEl = document.getElementById('slmc-sc'); if (scEl) scEl.value = '';
    var dtEl = document.getElementById('slmc-dt'); if (dtEl) dtEl.value = 'm';
    window.SLMC_onDt('m');
  };

  function renderMcSettle() {
    ensureDualLedgerDom();
    var tb = document.getElementById('slmc-tb');
    if (!tb) return;

    var data = buildMcSettleRows();
    var st = data.st;
    var wl = data.wl;
    var allRows = data.allRows;

    // 同步本代理商学校下拉
    var scSel = document.getElementById('slmc-sc');
    if (scSel) {
      var seen = {};
      var names = [];
      (st.schools || []).forEach(function (s) {
        if (s && s.name && !seen[s.name]) { seen[s.name] = true; names.push(s.name); }
      });
      allRows.forEach(function (r) {
        if (r && r.sc && r.sc !== '--' && !seen[r.sc]) { seen[r.sc] = true; names.push(r.sc); }
      });
      if (SLMC.sc && !seen[SLMC.sc]) SLMC.sc = '';
      scSel.innerHTML = '<option value="">全部学校</option>' +
        names.map(function (n) { return '<option value="' + esc(n) + '"' + (SLMC.sc === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
    }

    // 导出按钮权限同结算明细导出权限
    var expWrap = document.getElementById('slmc-exp');
    if (expWrap) {
      var canExp = (typeof opCan !== 'function') || opCan('slExport');
      expWrap.innerHTML = canExp ? '<button class="btn sm" onclick="openExport(\'slmc\')">导出当前结果</button>' : '';
    }

    var payRows = allRows.filter(function (x) { return x.type === '点评卡付款'; });
    var rfRows = allRows.filter(function (x) { return x.type === '点评卡退款退回'; });
    var applyPending = (st.refundApplies || []).filter(function (a) { return a.status === '待审核'; }).length;
    var applyPass = (st.refundApplies || []).filter(function (a) { return a.status === '已通过'; }).length;
    var applyRej = (st.refundApplies || []).filter(function (a) { return a.status === '已驳回'; }).length;

    var payCents = payRows.reduce(function (s, x) { return s + Math.abs(x.amt); }, 0);
    var rfCents = rfRows.reduce(function (s, x) { return s + x.amt; }, 0);
    var balCents = Math.round(Number(wl.availableBalance || 0) * 100);

    var kpisEl = document.getElementById('slmc-kpis');
    if (kpisEl) {
      var card = function (ic, label, v, color, sub) {
        return '<div class="card kpi"><div class="kpi-label"><span class="kpi-ic ' + ic + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/></svg></span>' + label + '</div><div class="kpi-value" style="color:' + color + '">' + v + '</div><div class="kpi-sub">' + sub + '</div></div>';
      };
      kpisEl.innerHTML =
        card('c1', '预充值钱包余额', formatCents(balCents), 'var(--color-primary)', '当前代理商预充值可用余额') +
        card('c3', '累计点评卡付款', formatCents(payCents), 'var(--color-text-primary)', '共 ' + payRows.length + ' 笔批次扣款') +
        card('c2', '累计点评卡退款退回', formatCents(rfCents), '#52c41a', '共 ' + rfRows.length + ' 笔退回钱包') +
        card('c5', '售后退款申请', (st.refundApplies || []).length + '<em>单</em>', '#722ed1', '待审核 ' + applyPending + ' · 已通过 ' + applyPass + ' · 已驳回 ' + applyRej);
    }

    var rows = slmcFilteredRows(allRows);
    if (typeof setTip === 'function') setTip('slmc-tip', slmcFilterParts());
    var page = typeof pgSlice === 'function' ? pgSlice('slmc', rows, '笔') : rows;

    var fmtAmt = function (v) {
      if (v === 0) return '<span style="color:var(--color-text-secondary)">' + formatCents(0) + '</span>';
      return '<span style="color:' + (v > 0 ? '#389e0d' : 'var(--color-text-primary)') + '">' + (v > 0 ? '+' : '−') + formatCents(Math.abs(v)) + '</span>';
    };

    tb.innerHTML = rows.length ? page.map(function (x) {
      var mainDoc = x.rfNo || x.raNo || x.mpNo || x.orderNo || '—';
      var subDoc = x.wlNo ? ' <span style="color:var(--color-text-muted);font-size:11.5px">(' + esc(x.wlNo) + ')</span>' : '';
      var docHtml = '<span class="mono">' + esc(mainDoc) + '</span>' + subDoc;
      var noteTxt = esc(x.note || '') + (x.mcStHtml ? ' ' + x.mcStHtml : '');
      var opHtml = window.slMcOpHtml ? window.slMcOpHtml(x) : '—';
      return '<tr>' +
        '<td style="white-space:nowrap;font-variant-numeric:tabular-nums">' + esc(x.t) + '</td>' +
        '<td style="white-space:nowrap">' + esc(x.type) + '</td>' +
        '<td style="white-space:nowrap">' + docHtml + '</td>' +
        '<td style="white-space:nowrap">' + esc(x.sc) + '</td>' +
        '<td class="amt" style="white-space:nowrap">' + fmtAmt(x.amt) + '</td>' +
        '<td class="amt" style="white-space:nowrap">' + formatCents(x.bal) + '</td>' +
        '<td style="max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--color-text-secondary)" title="' + esc(x.note || '') + '">' + noteTxt + '</td>' +
        '<td style="white-space:nowrap">' + opHtml + '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="8" class="empty">暂无符合条件的德育点评卡结算记录</td></tr>';
  }

  window.renderMcSettle = renderMcSettle;

  // 操作列按钮渲染与三类原生抽屉详情
  window.slMcOpHtml = function (x) {
    if (x.mcKind === 'apply' || x.mcKind === 'fail') {
      return '<button class="act row-main" onclick="openMcRaD(\'' + esc(x.raNo) + '\')">详情</button>';
    }
    if (x.mcKind === 'refund') {
      return '<button class="act row-main" onclick="openMcRefundD(\'' + esc(x.rfNo) + '\')">详情</button>';
    }
    return '<button class="act row-main" onclick="openMcOrderD(\'' + esc(x.orderNo) + '\',\'' + esc(x.mpNo || '') + '\')">详情</button>';
  };

  window.jumpToMcOrderDetail = function (orderNo) {
    try {
      if (window.parent && window.parent !== window && window.parent.UnifiedShell && typeof window.parent.UnifiedShell.navigate === 'function') {
        window.parent.UnifiedShell.navigate('mcTransactionDetails', { orderDetailNo: orderNo });
        return;
      }
    } catch (e) {}
    location.href = '../moral-card/index.html?target=mcOrder&orderDetailNo=' + encodeURIComponent(orderNo);
  };

  window.openMcOrderD = function (orderNo, mpNo) {
    var st = loadMoralCardState();
    var batchOrders = mpNo
      ? (st.orders || []).filter(function (o) { return o.payBatchNo === mpNo; })
      : [];
    var ord = batchOrders[0] || (st.orders || []).find(function (o) { return o.orderNo === orderNo; });
    if (!ord || typeof openDrawer !== 'function') return;
    if (!batchOrders.length) batchOrders = [ord];

    var totalQty = 0, freeQty = 0, paidQty = 0, refundQty = 0;
    var totalCents = 0, freeCents = 0, paidCents = 0, refundedCents = 0;
    var allItems = [];
    batchOrders.forEach(function (bo) {
      var m = calcMcOrderSums(bo);
      totalQty += m.totalQty;
      freeQty += m.freeQty;
      paidQty += m.paidQty;
      refundQty += m.refundQty;
      totalCents += m.totalCents;
      freeCents += m.freeCents;
      paidCents += m.paidCents;
      refundedCents += m.refundedCents;
      (bo.items || []).forEach(function (it) {
        allItems.push({ dkNo: bo.orderNo, it: it });
      });
    });

    var h = '<div class="sec-t" style="margin-top:0">基本信息</div>' +
      (ord.payBatchNo ? mkKv('提报批次号', '<span class="mono">' + esc(ord.payBatchNo) + '</span>' + mkCp(ord.payBatchNo)) : '') +
      mkKv('办理记录编号', '<span class="mono">' + esc(ord.orderNo) + '</span>' + (batchOrders.length > 1 ? ' 等 ' + batchOrders.length + ' 条' : '') + mkCp(ord.orderNo)) +
      mkKv('学校', esc(ord.schoolName)) +
      mkKv('记录状态', mkTag(ord.status, T_MC_ORDER));

    h += '<div class="sec-t">金额</div>' +
      mkKv('商品总价', formatCents(totalCents)) +
      mkKv('免费抵扣金额', freeCents > 0 ? formatCents(freeCents) + '（赠送 ' + freeQty + ' 张）' : formatCents(0)) +
      mkKv('实付金额', formatCents(paidCents)) +
      (refundedCents > 0 ? mkKv('已退款金额', formatCents(refundedCents) + '<span class="sub2" style="display:inline;margin-left:6px">退款成功 ' + refundQty + ' 张</span>') : '');

    h += '<div class="sec-t">点评卡明细 <span class="sub">共 ' + totalQty + ' 张</span></div>' +
      '<table class="sub-table"><thead><tr><th>办理编号 DK</th><th>产品类别</th><th>点评卡名称</th><th>赠送 / 付费</th><th>单价</th><th>实付金额</th></tr></thead><tbody>' +
      allItems.map(function (row) {
        var it = row.it;
        var fq = Number(it.freeQty || 0), pq = Number(it.paidQty || 0);
        var uCents = Math.round(Number(it.unitPrice || 0) * 100);
        return '<tr><td><span class="mono">' + esc(row.dkNo) + '</span></td><td>' + esc(it.category) + '</td><td>' + esc(it.cardName) + '</td>' +
          '<td>' + fq + ' / ' + pq + ' 张</td><td class="amt">' + formatCents(uCents) + '</td><td class="amt">' + formatCents(pq * uCents) + '</td></tr>';
      }).join('') +
      '</tbody></table>';

    h += '<div class="sec-t">钱包扣款</div>' +
      mkKv('钱包流水号', ord.walletTxNo ? '<span class="mono">' + esc(ord.walletTxNo) + '</span>' + mkCp(ord.walletTxNo) : '—') +
      mkKv('支付时间', esc(ord.payTime || ord.submitTime || '—'));

    var foot = '<button class="btn" onclick="jumpToMcOrderDetail(\'' + esc(ord.orderNo) + '\')">前往办理明细查看</button>';
    openDrawer('德育点评卡办理记录', mkTag(ord.status, T_MC_ORDER), h, foot);
  };

  window.openMcRaD = function (applyNo) {
    var st = loadMoralCardState();
    var a = (st.refundApplies || []).find(function (x) { return x.applyNo === applyNo; });
    if (!a || typeof openDrawer !== 'function') return;
    var applyCents = Math.round(Number(a.refundAmount || 0) * 100);
    var unitCents = Math.round(Number(a.unitPrice || 0) * 100);
    var rf = a.refundNo && (st.refunds || []).find(function (r) { return r.refundNo === a.refundNo; });

    var h = mkKv('申请编号', '<span class="mono">' + esc(a.applyNo) + '</span>' + mkCp(a.applyNo)) +
      mkKv('办理记录编号', '<button class="act" onclick="openMcOrderD(\'' + esc(a.orderNo) + '\')"><span class="mono">' + esc(a.orderNo) + '</span></button>') +
      mkKv('学校', esc(a.schoolName)) +
      mkKv('申请人', esc(a.applicant || '—')) +
      mkKv('申请时间', esc(a.applyTime)) +
      mkKv('申请金额', formatCents(applyCents)) +
      mkKv('申请说明', esc(a.reason || '—')) +
      mkKv('申请状态', mkTag(a.status, T_MC_RA));

    if (a.status === '已通过' || a.status === '已驳回') {
      h += mkKv('审核时间', esc(a.auditTime || '—')) +
        mkKv(a.status === '已驳回' ? '驳回原因' : '审核意见', esc(a.auditRemark || '—'));
    }
    if (a.status === '已撤回') {
      h += mkKv('撤回时间', esc(a.withdrawTime || '—'));
    }
    if (rf) {
      h += mkKv('退款单', '<button class="act" onclick="openMcRefundD(\'' + esc(rf.refundNo) + '\')"><span class="mono">' + esc(rf.refundNo) + '</span></button> ' + mkTag('退款成功', T_MC_RF));
    }

    h += '<div class="sec-t">申请退款点评卡 <span class="sub">共 ' + Number(a.applyQty || 0) + ' 张</span></div>' +
      '<table class="sub-table"><thead><tr><th>产品类别</th><th>款式</th><th>点评卡名称</th><th>单价</th><th>申请张数</th><th>申请金额</th></tr></thead><tbody>' +
      '<tr><td>' + esc(a.category) + '</td><td>' + esc(a.modelName) + '</td><td>' + esc(a.cardName) + '</td>' +
      '<td class="amt">' + formatCents(unitCents) + '</td><td>' + Number(a.applyQty || 0) + ' 张</td><td class="amt">' + formatCents(applyCents) + '</td></tr>' +
      '</tbody></table>';

    var canWd = a.status === '待审核' && hasLiveMcPerm('MC_REFUND_WITHDRAW') && (typeof opCan !== 'function' || opCan('rqWithdraw'));
    var foot = canWd ? '<button class="btn" id="btn-settle-mc-wd" onclick="withdrawMcRaFromSettle(\'' + esc(a.applyNo) + '\')">撤回申请</button>' : '';
    openDrawer('退款申请', mkTag(a.status, T_MC_RA), h, foot);
  };

  window.withdrawMcRaFromSettle = function (applyNo) {
    if (!hasLiveMcPerm('MC_REFUND_WITHDRAW')) {
      var btn = document.getElementById('btn-settle-mc-wd');
      if (btn) { btn.disabled = true; btn.style.opacity = '0.45'; }
      if (typeof toast === 'function') toast('权限已变更，请重新查看');
      return;
    }
    if (typeof confirmBox !== 'function') return;
    var stCheck = loadMoralCardState();
    var aCheck = (stCheck.refundApplies || []).find(function (x) { return x.applyNo === applyNo; });
    if (!aCheck || aCheck.status !== '待审核') {
      if (typeof toast === 'function') toast('申请已处理');
      renderMcSettle();
      if (aCheck) window.openMcRaD(applyNo);
      return;
    }
    var ordCheck = (stCheck.orders || []).find(function (o) { return o.orderNo === aCheck.orderNo; });
    var isReceived = Boolean(ordCheck && ordCheck.status === '已收货');
    var promptMsg = isReceived
      ? '当前订单已收货，撤回后将无法再次提交退款申请，确认撤回吗？'
      : '确认撤回该退款申请吗？';
    confirmBox('撤回退款申请', promptMsg, '确认', isReceived, function () {
      if (!hasLiveMcPerm('MC_REFUND_WITHDRAW')) {
        if (typeof closeModal === 'function') closeModal();
        if (typeof toast === 'function') toast('权限已变更，请重新查看');
        return;
      }
      var st = loadMoralCardState();
      var a = (st.refundApplies || []).find(function (x) { return x.applyNo === applyNo; });
      if (!a || a.status !== '待审核') {
        if (typeof closeModal === 'function') closeModal();
        if (typeof toast === 'function') toast('申请已处理');
        renderMcSettle();
        if (a) window.openMcRaD(applyNo);
        return;
      }
      a.status = '已撤回';
      a.withdrawTime = window.MCAgentData && typeof window.MCAgentData.nowStr === 'function'
        ? window.MCAgentData.nowStr()
        : new Date().toISOString().slice(0, 19).replace('T', ' ');
      if (window.MCAgentData && typeof window.MCAgentData.saveState === 'function') {
        window.MCAgentData.saveState(st);
        if (typeof window.MCAgentData.pushAgentOpLog === 'function') {
          window.MCAgentData.pushAgentOpLog('撤回退款申请', a.applyNo, '撤回德育点评卡退款申请 ' + a.applyNo + '（关联记录 ' + a.orderNo + '）');
        }
      }
      if (typeof closeModal === 'function') closeModal();
      renderMcSettle();
      window.openMcRaD(applyNo);
      if (typeof toast === 'function') toast('已撤回退款申请');
    });
  };

  window.openMcRefundD = function (refundNo) {
    var st = loadMoralCardState();
    var r = (st.refunds || []).find(function (x) { return x.refundNo === refundNo; });
    if (!r || typeof openDrawer !== 'function') return;
    var rfCents = Math.round(Number(r.refundAmount || 0) * 100);
    var ord = (st.orders || []).find(function (o) { return o.orderNo === r.orderNo; });
    var items = (r.items && r.items.length)
      ? r.items
      : ((ord && ord.items) || []).filter(function (it) { return Number(it.refundQty || 0) > 0; }).map(function (it) {
          return {
            category: it.category,
            modelName: it.modelName,
            cardName: it.cardName,
            unitPrice: Number(it.unitPrice || 0),
            qty: Number(it.refundQty || 0)
          };
        });

    var rfType = (window.MCAgentData && window.MCAgentData.normalizeRefundType)
      ? window.MCAgentData.normalizeRefundType(r.refundType)
      : (r.refundType || '代理商申请退款');

    var initiatorHtml = r.applyNo
      ? '代理商申请（<button class="act" onclick="openMcRaD(\'' + esc(r.applyNo) + '\')"><span class="mono">' + esc(r.applyNo) + '</span></button>）'
      : (/代理商/.test(rfType) ? '代理商 · ' + esc(r.operator || '—') : (/学校/.test(rfType) ? '学校' : '平台运营'));

    var h = mkKv('退款单编号', '<span class="mono">' + esc(r.refundNo) + '</span>' + mkCp(r.refundNo)) +
      mkKv('办理记录编号', '<button class="act" onclick="openMcOrderD(\'' + esc(r.orderNo) + '\')"><span class="mono">' + esc(r.orderNo) + '</span></button>' + mkCp(r.orderNo)) +
      mkKv('学校', esc(r.schoolName)) +
      mkKv('退款金额', formatCents(rfCents)) +
      mkKv('退款类型', esc(rfType)) +
      mkKv('发起方', initiatorHtml) +
      mkKv('退回钱包流水', r.walletTxNo ? '<span class="mono">' + esc(r.walletTxNo) + '</span>' + mkCp(r.walletTxNo) : '—') +
      mkKv('退款说明', esc(r.reason || '—')) +
      mkKv('退款状态', mkTag('退款成功', T_MC_RF)) +
      mkKv('发起时间', esc(r.createdAt || '—')) +
      mkKv('退款成功时间', esc(r.okAt || r.createdAt || '—'));

    h += '<div class="sec-t">退款点评卡明细 <span class="sub">共 ' + Number(r.refundQty || 0) + ' 张</span></div>' +
      '<table class="sub-table"><thead><tr><th>产品类别</th><th>款式</th><th>点评卡名称</th><th>单价</th><th>退款张数</th><th>退款金额</th></tr></thead><tbody>' +
      items.map(function (it) {
        var uCents = Math.round(Number(it.unitPrice || 0) * 100);
        var q = Number(it.qty || 0);
        return '<tr><td>' + esc(it.category) + '</td><td>' + esc(it.modelName) + '</td><td>' + esc(it.cardName) + '</td>' +
          '<td class="amt">' + formatCents(uCents) + '</td><td>' + q + ' 张</td><td class="amt">' + formatCents(q * uCents) + '</td></tr>';
      }).join('') +
      '</tbody></table>';

    openDrawer('退款单', mkTag('退款成功', T_MC_RF), h, '');
  };

  // 合并智能校徽与德育点评卡结算流水（按时间升序统一计算余额）
  window.getMergedSettleLedger = function (agent, wds) {
    var base = (typeof window.settleLedger === 'function') ? window.settleLedger(agent, wds) : [];
    var badgeRows = (base || []).map(function (r) {
      return Object.assign({}, r, { prod: '智能校徽' });
    });
    var mcRows = [];
    if (!agent || agent === getBadgeAgentId()) {
      try {
        var mcData = buildMcSettleRows();
        mcRows = (mcData && mcData.allRows ? mcData.allRows : []).map(function (r) {
          return Object.assign({}, r, {
            prod: '德育点评卡',
            stu: ''
          });
        });
      } catch (e) {}
    }
    var merged = badgeRows.concat(mcRows);
    merged.sort(function (a, b) {
      var ta = String(a.t || ''), tb = String(b.t || '');
      if (ta < tb) return -1;
      if (ta > tb) return 1;
      var ra = MC_RANK[a.type] || 0;
      var rb = MC_RANK[b.type] || 0;
      if (ra !== rb) return ra - rb;
      return String(a.no || a.orderNo || '').localeCompare(String(b.no || b.orderNo || ''));
    });
    var running = 0;
    merged.forEach(function (x) {
      running += Number(x.amt || 0);
      x.bal = running;
    });
    return merged;
  };

  // 合并双 Tab 后不再注入双账本切换条，确保单页框架纯净完整
  function removeDualLedgerDomIfAny() {
    var oldTabs = document.getElementById('sl-ledger-tabs') || document.getElementById('sl-dual-tabs');
    if (oldTabs) oldTabs.remove();
    var oldMcView = document.getElementById('sl-mc-pane') || document.getElementById('sl-mc-view');
    if (oldMcView) oldMcView.remove();
    var pg = document.getElementById('page-settle');
    if (pg) {
      var kpi = document.getElementById('sl-kpis');
      var card = pg.querySelector('.card.flush');
      if (kpi) kpi.style.display = '';
      if (card) card.style.display = '';
    }
  }

  // 包装 renderSettle / renderWds / switchPage
  var origRenderSettle = window.renderSettle;
  if (typeof origRenderSettle === 'function') {
    window.renderSettle = function () {
      removeDualLedgerDomIfAny();
      syncBadgeSettleSnapshot();
      return origRenderSettle.apply(this, arguments);
    };
  }

  var origRenderWds = window.renderWds;
  if (typeof origRenderWds === 'function') {
    window.renderWds = function () {
      syncBadgeSettleSnapshot();
      return origRenderWds.apply(this, arguments);
    };
  }

  var origSwitchPage = window.switchPage;
  if (typeof origSwitchPage === 'function') {
    window.switchPage = function (pg) {
      if (pg === 'withdraw' && typeof window.wdLoad === 'function') {
        window.wdLoad();
      }
      var res = origSwitchPage.apply(this, arguments);
      if (pg === 'settle') {
        removeDualLedgerDomIfAny();
      }
      if (pg === 'withdraw' && typeof window.renderWds === 'function') {
        window.renderWds();
      }
      return res;
    };
  }

  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin) return;
    if (e.data && e.data.channel === 'zxh-agent-identity-v1') {
      try {
        if (e.data.agentId != null) sessionStorage.setItem('zxh-demo-agent', e.data.agentId);
        if (e.data.memberId != null) sessionStorage.setItem('zxh-demo-agent-member', e.data.memberId);
      } catch (err) {}
      if (typeof window.renderSettle === 'function') window.renderSettle();
    }
  });

  window.addEventListener('storage', function (e) {
    if (!e.key || [AGENT_BIZ_KEY, WALLET_DELTA_KEY, MP_HUB_KEY, FIN_HUB_KEY, ACTIVE_IDENTITY_KEY].indexOf(e.key) !== -1) {
      if (typeof window.wdLoad === 'function') window.wdLoad();
      if (typeof window.renderSettle === 'function') window.renderSettle();
      if (typeof window.renderWds === 'function') window.renderWds();
      if (window.WF && typeof window.wfCalc === 'function') window.wfCalc();
    }
  });

  removeDualLedgerDomIfAny();
  syncBadgeSettleSnapshot();
  if (typeof window.renderSettle === 'function') {
    try { window.renderSettle(); } catch (e) {}
  }
  if (typeof window.renderWds === 'function') {
    try { window.renderWds(); } catch (e) {}
  }
})();

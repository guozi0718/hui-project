/* 代理商端二期：钱包明细统一台账补丁（wallet-phase2-patch.js）
   1. 将原「钱包管理」线下打款充值申请（WR）与「德育点评卡」预充值钱包流水、「智能校徽」分润结算流水融合至「钱包明细」9 列主框架；
   2. 严格保持双资金池物理隔离：智能校徽行回显结算余额，钱包充值与德育点评卡行回显对应时刻预充值钱包余额；
   3. 原生提供页内《钱包充值》与《钱包充值（重新申请）》线下打款审核弹窗、《充值申请详情》640px 右侧抽屉（仅右上角 × 关闭，支持回单放大预览）、撤回与乐观锁防已审拦截；
   4. 德育点评卡全局统一按付费执行、无免费赠送额度与赠送/付费拆分展示。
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
  window.hasLiveMcPerm = hasLiveMcPerm;

  var T_MC_ORDER = {
    '待支付': 'tag-warn',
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
  var T_MC_WRA = {
    '待审核': 'tag-warn',
    '已入账': 'tag-on',
    '已驳回': 'tag-danger',
    '已撤回': 'tag-off'
  };

  var MC_RANK = {
    '钱包充值': 0,
    '点评卡支付': 1,
    '点评卡退款': 2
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

  function nowFullStr() {
    if (window.MCAgentData && typeof window.MCAgentData.nowStr === 'function') {
      return window.MCAgentData.nowStr();
    }
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
      p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function todayYmdIso(offsetDays) {
    var d = new Date(Date.now() + (offsetDays || 0) * 86400000);
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function getActiveOperatorName() {
    if (window.MCAgentData && typeof window.MCAgentData.getActiveOperatorName === 'function') {
      return window.MCAgentData.getActiveOperatorName();
    }
    if (typeof ME !== 'undefined' && ME && typeof AGENT_USERS === 'object' && AGENT_USERS[ME.user]) {
      return AGENT_USERS[ME.user];
    }
    return '周启航';
  }

  if (typeof T_AGLOG === 'object' && T_AGLOG) {
    Object.assign(T_AGLOG, {
      '产品与价格': 'tag-blue',
      '代理商档案': 'tag-blue',
      '新增收货地址': 'tag-on',
      '编辑收货地址': 'tag-warn',
      '删除收货地址': 'tag-danger',
      '设为默认地址': 'tag-blue',
      '保存点评卡套餐': 'tag-purple',
      '德育点评卡套餐': 'tag-purple',
      '批次支付': 'tag-on',
      '确认生产': 'tag-blue',
      '明细导出': 'tag-cyan',
      '直接退款': 'tag-danger',
      '确认收货': 'tag-on',
      '提交充值申请': 'tag-on',
      '重新提交充值申请': 'tag-warn',
      '钱包充值': 'tag-on',
      '关闭充值支付单': 'tag-off',
      '撤回充值申请': 'tag-danger'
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
    return { schools: [], orders: [], refunds: [], refundApplies: [], rechargeOrders: [], walletTxns: [] };
  }

  window.getMcWalletSummaryCents = function () {
    var st = loadMoralCardState();
    var wl = (window.MCAgentData && typeof window.MCAgentData.computeUnifiedWallet === 'function')
      ? window.MCAgentData.computeUnifiedWallet(st)
      : { availableBalance: 0, rechargeTotal: 0, pendingOfflineCnt: 0 };
    return {
      availCents: Math.round(Number(wl.availableBalance || 0) * 100),
      rechargeTotalCents: Math.round(Number(wl.rechargeTotal || 0) * 100),
      pendingOfflineCnt: Number(wl.pendingOfflineCnt || 0)
    };
  };

  // 德育点评卡统一全部按付费执行（无免费赠送拆分）
  function calcMcOrderSums(ord) {
    var totalQty = 0, refundQty = 0;
    var totalCents = 0, refundedCents = 0;
    var styles = [];
    (ord.items || []).forEach(function (it) {
      var q = Number(it.paidQty || 0) + Number(it.freeQty || 0);
      var rq = Number(it.refundQty || 0);
      var unitCents = Math.round(Number(it.unitPrice || 0) * 100);
      totalQty += q;
      refundQty += rq;
      totalCents += q * unitCents;
      refundedCents += rq * unitCents;
      styles.push(it.modelName + ' × ' + q);
    });
    return {
      totalQty: totalQty,
      paidQty: totalQty,
      refundQty: refundQty,
      totalCents: totalCents,
      paidCents: totalCents,
      refundedCents: refundedCents,
      styleSummary: styles.join('、')
    };
  }

  var origSettleLedger = window.settleLedger;

  // 纯智能校徽分润快照同步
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

  // 构建预充值钱包流水（钱包充值 / 点评卡支付 / 点评卡退款）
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

    // 0) 线下打款充值申请（仅已入账记录进入流水明细；待审核/已驳回/已撤回仅在「充值申请」展示）
    (st.rechargeOrders || []).forEach(function (r) {
      if (!r || !r.payOrderNo) return;
      if (r.channelType && r.channelType !== 'OFFLINE_AUDIT') return;
      if (r.status !== '已入账') return;
      var ts = String(r.finishedAt || r.createdAt || '');
      var declCents = Math.round(Number(r.amount || 0) * 100);
      var balCents = (r.walletTxNo && txBalMap[r.walletTxNo] != null)
        ? txBalMap[r.walletTxNo]
        : walletBalAtTimeCents(ts);
      var subMethod = r.subMethod || '公对公打款';
      var noteTxt = subMethod + ' · 入账 ' + formatCents(declCents) + ' · 流水 ' + (r.bankSerial || '--');
      rows.push({
        t: ts,
        type: '钱包充值',
        prod: '钱包充值',
        amt: declCents,
        bal: balCents,
        sc: '--',
        stu: '',
        wraNo: r.payOrderNo,
        wlNo: r.walletTxNo || '',
        bankSerial: r.bankSerial || '',
        wraStatus: '已入账',
        reappliedToNo: r.reappliedToNo || '',
        mcKind: 'recharge',
        note: noteTxt,
        mcStHtml: '',
        no: ts + '|WR|' + r.payOrderNo
      });
    });

    // 1) 点评卡支付：按已付款 MP 批次（与 WL 扣款流水 1:1 对应）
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
      var paidCents = 0, totalQty = 0;
      var cardNames = [];
      g.orders.forEach(function (ord) {
        var m = calcMcOrderSums(ord);
        paidCents += m.paidCents;
        totalQty += m.totalQty;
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
        type: '点评卡支付',
        amt: -paidCents,
        bal: balCents,
        sc: g.schoolName,
        stu: '',
        mpNo: g.mpNo,
        orderNo: g.orders[0].orderNo,
        wlNo: g.walletTxNo,
        mcKind: 'pay',
        note: '德育点评卡批次支付，办理 ' + totalQty + ' 张' + (cardNames.length ? ' · ' + cardNames.join('、') : ''),
        no: g.payTime + '|PAY|' + (g.walletTxNo || g.mpNo)
      });
    });

    // 2) 点评卡退款（MCR 对应 WL 入账；退款仅记到账流水，不列退款申请/失败过程态）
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
        type: '点评卡退款',
        amt: rfCents,
        bal: balCents,
        sc: r.schoolName || '--',
        stu: '',
        mpNo: r.payBatchNo || '',
        orderNo: r.orderNo,
        rfNo: r.refundNo,
        raNo: r.applyNo || '',
        wlNo: r.walletTxNo || '',
        mcKind: 'refund',
        note: rfType + '，退卡 ' + Number(r.refundQty || 0) + ' 张，货款退回钱包',
        mcStHtml: mkTag('退款成功', T_MC_RF),
        no: rfTs + '|REFUND|' + r.refundNo
      });
    });

    rows.sort(function (a, b) {
      if (a.t < b.t) return 1;
      if (a.t > b.t) return -1;
      var ra = MC_RANK[a.type] != null ? MC_RANK[a.type] : 5;
      var rb = MC_RANK[b.type] != null ? MC_RANK[b.type] : 5;
      return rb - ra;
    });

    return {
      st: st,
      wl: wl,
      allRows: rows
    };
  }

  function cleanPayerBankName(r) {
    if (!r) return '--';
    var bn = String(r.payerBankName || '').trim();
    if (bn) return bn;
    var pb = String(r.payerBank || '').trim();
    if (pb.indexOf('·') !== -1) pb = pb.split('·')[0].trim();
    return pb || '--';
  }

  function cleanPayerAccount(r) {
    if (!r) return '--';
    var raw = String(r.payerAccount || r.payerBankAcc || '').trim();
    if (!raw && r.payerBank && String(r.payerBank).indexOf('·') !== -1) {
      raw = String(r.payerBank).split('·')[1] || '';
    }
    var digits = raw.replace(/\D+/g, '');
    return digits || '--';
  }

  function canWraOperate() {
    return hasLiveMcPerm('WALLET_OFFLINE_APP_OP') && (typeof opCan !== 'function' || opCan('slWraOp'));
  }

  function canWalletRecharge() {
    return hasLiveMcPerm('WALLET_RECHARGE') && (typeof opCan !== 'function' || opCan('slRecharge'));
  }

  // 操作列按钮渲染（单行紧凑排列）
  window.slMcOpHtml = function (x) {
    if (x.mcKind === 'recharge') {
      var btns = '<button class="act row-main" onclick="openMcWraD(\'' + esc(x.wraNo) + '\')">详情</button>';
      if (x.wraStatus === '待审核' && canWraOperate()) {
        btns += '<button class="act danger" onclick="withdrawMcWraFromSettle(\'' + esc(x.wraNo) + '\')">撤回</button>';
      } else if (x.wraStatus === '已驳回' && !x.reappliedToNo && canWraOperate()) {
        btns += '<button class="act" onclick="openAgentWalletRechargeModal(0,\'' + esc(x.wraNo) + '\')">重新申请</button>';
      }
      return btns;
    }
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

  // 生成银行回单演示 SVG（用于种子无 dataUrl 或一键填入示例回单）
  function buildBankReceiptSvgDataUrl(info) {
    var amt = Number(info.amount || 0).toFixed(2);
    var payer = esc(info.payerName || '杭州启航教育科技有限公司');
    var payerBank = esc(info.payerBank || '招商银行股份有限公司杭州高新支行');
    var payerAcct = esc(info.payerAccount || '571908762310801');
    var serial = esc(info.bankSerial || ('CMB' + todayYmdIso(0).replace(/-/g, '') + '081926'));
    var dt = esc(info.transferDate || todayYmdIso(0));
    var plat = (window.MCAgentData && window.MCAgentData.PLATFORM_BANK_INFO) || {
      accountName: '厦门智小徽教育科技有限公司',
      bankName: '招商银行股份有限公司厦门软件园支行',
      accountNo: '5929 0836 5110 801'
    };
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="760" height="440" viewBox="0 0 760 440">' +
      '<rect width="760" height="440" fill="#ffffff"/>' +
      '<rect x="16" y="16" width="728" height="408" rx="8" fill="#fcfdff" stroke="#c9d6ea" stroke-width="1.5"/>' +
      '<text x="380" y="54" text-anchor="middle" font-size="20" font-weight="700" fill="#1d39c4" font-family="PingFang SC,Microsoft YaHei,sans-serif">银行网上银行电子回单（转账凭证）</text>' +
      '<line x1="36" y1="70" x2="724" y2="70" stroke="#dbe3f0" stroke-width="1"/>' +
      '<text x="40" y="98" font-size="13" fill="#4e5969" font-family="PingFang SC,Microsoft YaHei,sans-serif">交易日期：' + dt + '</text>' +
      '<text x="420" y="98" font-size="13" fill="#4e5969" font-family="PingFang SC,Microsoft YaHei,sans-serif">银行流水号：' + serial + '</text>' +
      '<rect x="36" y="114" width="688" height="224" fill="none" stroke="#dbe3f0" stroke-width="1"/>' +
      '<line x1="380" y1="114" x2="380" y2="274" stroke="#dbe3f0" stroke-width="1"/>' +
      '<line x1="36" y1="274" x2="724" y2="274" stroke="#dbe3f0" stroke-width="1"/>' +
      '<text x="52" y="144" font-size="13" font-weight="600" fill="#1f2329" font-family="PingFang SC,Microsoft YaHei,sans-serif">付款人户名：' + payer + '</text>' +
      '<text x="52" y="176" font-size="12.5" fill="#4e5969" font-family="PingFang SC,Microsoft YaHei,sans-serif">付款人账号：' + payerAcct + '</text>' +
      '<text x="52" y="208" font-size="12.5" fill="#4e5969" font-family="PingFang SC,Microsoft YaHei,sans-serif">付款开户行：' + payerBank + '</text>' +
      '<text x="396" y="144" font-size="13" font-weight="600" fill="#1f2329" font-family="PingFang SC,Microsoft YaHei,sans-serif">收款人户名：' + esc(plat.accountName) + '</text>' +
      '<text x="396" y="176" font-size="12.5" fill="#4e5969" font-family="PingFang SC,Microsoft YaHei,sans-serif">收款人账号：' + esc(plat.accountNo) + '</text>' +
      '<text x="396" y="208" font-size="12.5" fill="#4e5969" font-family="PingFang SC,Microsoft YaHei,sans-serif">收款开户行：' + esc(plat.bankName) + '</text>' +
      '<text x="52" y="312" font-size="15" font-weight="700" fill="#1f2329" font-family="PingFang SC,Microsoft YaHei,sans-serif">交易金额（小写）：¥' + amt + '</text>' +
      '<text x="396" y="312" font-size="13" fill="#4e5969" font-family="PingFang SC,Microsoft YaHei,sans-serif">摘要/用途：代理商预充值钱包货款充值</text>' +
      '<circle cx="634" cy="360" r="42" fill="none" stroke="#e34d59" stroke-width="2.2" opacity="0.78"/>' +
      '<text x="634" y="356" text-anchor="middle" font-size="12" font-weight="700" fill="#e34d59" opacity="0.82" font-family="PingFang SC,Microsoft YaHei,sans-serif">电子回单</text>' +
      '<text x="634" y="374" text-anchor="middle" font-size="11" fill="#e34d59" opacity="0.82" font-family="PingFang SC,Microsoft YaHei,sans-serif">业务专用章</text>' +
      '<text x="40" y="388" font-size="12" fill="#86909c" font-family="PingFang SC,Microsoft YaHei,sans-serif">交易状态：交易成功（电子回单仅供参考，请勿重复记账）</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  // 《充值申请详情》抽屉（与运营后台保持一致，仅不展示代理商名称；审核意见位于上方信息卡片最后单独一行，下方展示银行回单预览）
  window.openMcWraD = function (wraNo) {
    var st = loadMoralCardState();
    var r = (st.rechargeOrders || []).find(function (x) { return x.payOrderNo === wraNo; });
    if (!r || typeof openDrawer !== 'function') return;

    var declCents = Math.round(Number(r.amount || 0) * 100);
    var subMethod = r.subMethod || '公对公打款';
    var plat = (window.MCAgentData && window.MCAgentData.PLATFORM_BANK_INFO) || {
      accountName: '厦门智小徽教育科技有限公司',
      bankName: '招商银行股份有限公司厦门软件园支行',
      accountNo: '592908365110801'
    };
    var platAcctNo = String(plat.accountNo || '592908365110801').replace(/\D+/g, '');
    var payerBankName = cleanPayerBankName(r);
    var payerAcctNo = cleanPayerAccount(r);
    var transferDate = r.transferDate || r.arrivalDate || String(r.createdAt || '').slice(0, 10) || '--';
    var canOp = canWraOperate();
    var inlineAct = '';
    if (r.status === '待审核' && canOp) {
      inlineAct = ' <button class="btn sm danger" style="margin-left:8px" onclick="withdrawMcWraFromSettle(\'' + esc(r.payOrderNo) + '\')">撤回申请</button>';
    } else if (r.status === '已驳回' && !r.reappliedToNo && canOp) {
      inlineAct = ' <button class="btn sm btn-primary" style="margin-left:8px" onclick="closeDrawer();openAgentWalletRechargeModal(0,\'' + esc(r.payOrderNo) + '\')">重新申请</button>';
    }

    var auditRemarkTxt = r.auditRemark
      ? esc(r.auditRemark)
      : (r.status === '已入账' ? '核对银行流水到账无误，准予入账' : '--');
    var auditRemarkColor = r.status === '已驳回' ? '#cf1322' : 'var(--color-text-primary)';

    var cell = function (label, valHtml, fullRow) {
      return '<div style="display:flex;flex-direction:column;gap:4px;min-width:0' + (fullRow ? ';grid-column:1 / -1;padding-top:10px;border-top:1px solid var(--color-divider)' : '') + '">' +
        '<span style="font-size:12px;color:var(--color-text-muted)">' + esc(label) + '</span>' +
        '<div style="font-size:13px;color:var(--color-text-primary);word-break:break-all">' + valHtml + '</div>' +
      '</div>';
    };

    var h =
      '<div style="padding:14px 16px;border:1px solid var(--color-border);border-radius:10px;background:#fafbfe;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 18px">' +
        cell('充值申请单号', '<span class="mono">' + esc(r.payOrderNo) + '</span>' + mkCp(r.payOrderNo)) +
        cell('状态', mkTag(r.status || '待审核', T_MC_WRA) + inlineAct) +
        cell('申请充值金额', '<b style="font-size:14px;color:var(--color-primary)">' + formatCents(declCents) + '</b>') +
        cell('打款方式', esc(subMethod)) +
        cell('实际打款日期', '<span class="mono">' + esc(transferDate) + '</span>') +
        cell('提交时间', '<span class="mono">' + esc(r.createdAt || '--') + '</span>') +
        cell('付款户名', esc(r.payerName || '--')) +
        cell('付款开户行', esc(payerBankName)) +
        cell('付款账号', payerAcctNo !== '--' ? '<span class="mono">' + esc(payerAcctNo) + '</span>' + mkCp(payerAcctNo) : '--') +
        cell('银行流水号', r.bankSerial ? '<span class="mono">' + esc(r.bankSerial) + '</span>' + mkCp(r.bankSerial) : '--') +
        cell('平台收款户名', esc(plat.accountName)) +
        cell('平台收款开户行', esc(plat.bankName)) +
        cell('平台收款账号', '<span class="mono">' + esc(platAcctNo) + '</span>' + mkCp(platAcctNo)) +
        cell('备注', esc(r.remark || '--')) +
        cell('审核人', esc(r.auditor || (r.status === '已入账' || r.status === '已驳回' ? '平台财务' : '--'))) +
        cell('审核时间', '<span class="mono">' + esc(r.finishedAt || '--') + '</span>') +
        (r.status === '已入账' && r.walletTxNo ? cell('关联钱包流水号', '<span class="mono">' + esc(r.walletTxNo) + '</span>' + mkCp(r.walletTxNo)) : '') +
        (r.reappliedFromNo ? cell('原驳回申请单', '<button class="act" onclick="openMcWraD(\'' + esc(r.reappliedFromNo) + '\')"><span class="mono">' + esc(r.reappliedFromNo) + '</span></button>') : '') +
        (r.reappliedToNo ? cell('关联重提申请单', '<button class="act" onclick="openMcWraD(\'' + esc(r.reappliedToNo) + '\')"><span class="mono">' + esc(r.reappliedToNo) + '</span></button>') : '') +
        cell('审核意见', '<span style="color:' + auditRemarkColor + '">' + auditRemarkTxt + '</span>', true) +
      '</div>';

    var vUrl = r.voucherDataUrl || r.voucherUrl || buildBankReceiptSvgDataUrl(r);
    var vName = r.voucherName || (r.payOrderNo + '_银行电子回单.png');
    var isPdf = /\.pdf$/i.test(vName) || /^data:application\/pdf/i.test(String(r.voucherDataUrl || r.voucherUrl || ''));
    h += '<div class="sec-t" style="margin-top:18px">银行回单预览 <span class="sub">点击放大查看</span></div>' +
      '<div style="padding:12px;border:1px solid var(--color-border);border-radius:10px;background:#fff;text-align:center">' +
        '<div onclick="previewMcWraVoucher(\'' + esc(r.payOrderNo) + '\')" title="点击放大预览" style="cursor:zoom-in;display:inline-block;max-width:100%">' +
          (isPdf
            ? '<div style="padding:24px 36px;border:1px dashed var(--color-border);border-radius:8px;color:#cf1322;font-size:13px;font-weight:600">PDF 电子回单：' + esc(vName) + '<div style="font-size:12px;color:var(--color-text-muted);font-weight:400;margin-top:4px">点击放大预览</div></div>'
            : '<img src="' + vUrl + '" alt="银行回单预览" style="max-width:100%;max-height:300px;object-fit:contain;border-radius:6px;border:1px solid var(--color-divider)">') +
        '</div>' +
        '<div style="margin-top:8px;display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;color:var(--color-text-secondary)">' +
          '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(vName) + '</span>' +
          '<button class="btn sm" onclick="previewMcWraVoucher(\'' + esc(r.payOrderNo) + '\')">放大查看回单</button>' +
        '</div>' +
      '</div>';

    openDrawer('充值申请详情', mkTag(r.status || '待审核', T_MC_WRA), h, '');
  };

  window.previewMcWraVoucher = function (wraNo) {
    var st = loadMoralCardState();
    var r = (st.rechargeOrders || []).find(function (x) { return x.payOrderNo === wraNo; });
    if (!r) return;
    var vName = r.voucherName || (r.payOrderNo + '_银行电子回单.png');
    var isPdf = /\.pdf$/i.test(vName) || /^data:application\/pdf/i.test(String(r.voucherDataUrl || ''));
    var previewImg = (!isPdf && r.voucherDataUrl) ? r.voucherDataUrl : buildBankReceiptSvgDataUrl(r);
    if (typeof wdPvShow === 'function') {
      wdPvShow({
        title: '银行回单凭证 · ' + r.payOrderNo,
        f: { name: vName, size: r.voucherSize || 186400 },
        pages: ['<img src="' + previewImg + '" alt="' + esc(vName) + '" style="max-width:100%;height:auto;display:block">'],
        url: r.voucherDataUrl || previewImg,
        info: mkKv('银行流水号', '<span class="mono">' + esc(r.bankSerial || '--') + '</span>') +
          mkKv('申报打款金额', formatCents(Math.round(Number(r.amount || 0) * 100)))
      });
    }
  };

  function writeUnifiedOpLog(type, target, detail) {
    if (window.MCAgentData && typeof window.MCAgentData.pushAgentOpLog === 'function') {
      window.MCAgentData.pushAgentOpLog(type, target, detail);
    } else if (typeof window.addLog === 'function') {
      window.addLog(type, target, detail);
    }
    if (window.curPage === 'log' && typeof window.renderLogs === 'function') {
      try { window.renderLogs(); } catch (e) {}
    }
  }

  function notifyParentShellRefresh() {
    try {
      if (window.parent && window.parent !== window && window.parent.AgentTodoNotify && typeof window.parent.AgentTodoNotify.refresh === 'function') {
        window.parent.AgentTodoNotify.refresh();
      }
    } catch (e) {}
  }

  // 撤回待审核线下充值申请（带二次确认 + 乐观锁防并发已审）
  window.withdrawMcWraFromSettle = function (wraNo) {
    if (!canWraOperate()) {
      if (typeof toast === 'function') toast('当前账号没有「线下充值撤回/重新申请」权限');
      return;
    }
    var stPre = loadMoralCardState();
    var rPre = (stPre.rechargeOrders || []).find(function (x) { return x.payOrderNo === wraNo; });
    if (!rPre || rPre.status !== '待审核') {
      if (typeof toast === 'function') toast('该申请已被处理，无法撤回');
      if (typeof window.renderSettle === 'function') window.renderSettle();
      if (rPre && document.getElementById('drawer') && document.getElementById('drawer').classList.contains('show')) {
        window.openMcWraD(wraNo);
      }
      return;
    }
    if (typeof confirmBox !== 'function') return;
    confirmBox('撤回充值申请', '确认撤回充值申请 ' + wraNo + '（申报金额 ¥' + Number(rPre.amount || 0).toFixed(2) + '）吗？撤回后平台将不再审核该笔打款。', '确认撤回', true, function () {
      if (!canWraOperate()) {
        if (typeof closeModal === 'function') closeModal();
        if (typeof toast === 'function') toast('权限已变更，无法撤回');
        return;
      }
      // 乐观锁：重新读取最新跨端状态复核是否仍为「待审核」
      var st = loadMoralCardState();
      var r = (st.rechargeOrders || []).find(function (x) { return x.payOrderNo === wraNo; });
      var hubStatus = r ? r.status : '';
      try {
        if (window.MoralCardCrossHub && typeof window.MoralCardCrossHub.loadFinHub === 'function') {
          var finHub = window.MoralCardCrossHub.loadFinHub();
          var hubRec = finHub && finHub.recharges && finHub.recharges[wraNo];
          if (hubRec && hubRec.status && hubRec.status !== '待审核') {
            hubStatus = hubRec.status;
          }
        }
      } catch (e) {}

      if (!r || r.status !== '待审核' || hubStatus !== '待审核') {
        if (typeof closeModal === 'function') closeModal();
        if (typeof toast === 'function') toast('平台已审核或状态已变更（当前：' + (hubStatus || '已处理') + '），无法撤回');
        if (typeof window.renderSettle === 'function') window.renderSettle();
        if (r && document.getElementById('drawer') && document.getElementById('drawer').classList.contains('show')) {
          window.openMcWraD(wraNo);
        }
        return;
      }

      var now = nowFullStr();
      r.status = '已撤回';
      r.withdrawTime = now;
      r.finishedAt = now;
      if (window.MCAgentData && typeof window.MCAgentData.saveState === 'function') {
        window.MCAgentData.saveState(st);
      }
      writeUnifiedOpLog('撤回充值申请', '充值申请：' + wraNo, '撤回线下钱包充值申请 ' + wraNo + '（打款方式：' + (r.subMethod || '公对公打款') + '，申报金额：¥' + Number(r.amount || 0).toFixed(2) + '，银行流水号：' + (r.bankSerial || '--') + '）');
      if (typeof closeModal === 'function') closeModal();
      if (typeof window.renderSettle === 'function') window.renderSettle();
      if (typeof window.renderRechargePage === 'function') window.renderRechargePage();
      if (document.getElementById('drawer') && document.getElementById('drawer').classList.contains('show')) {
        window.openMcWraD(wraNo);
      }
      notifyParentShellRefresh();
      if (typeof toast === 'function') toast('已撤回充值申请 ' + wraNo);
    });
  };

  /* =================================================================
     页内《钱包充值》与《钱包充值（重新申请）》弹窗（严格线下打款审核口径）
     ================================================================= */
  var WRA_FORM = null;

  function getCorpBankAccountOptions() {
    if (typeof SIM_NO_ACCT !== 'undefined' && SIM_NO_ACCT) return [];
    var list = [];
    var seenNo = {};
    // 优先读取本页「财务管理 · 收款账户」实时维护的对公账户
    if (typeof myAccts === 'function') {
      try {
        (myAccts() || []).forEach(function (a) {
          var cleanNo = String(a.no || '').replace(/\s+/g, '');
          if (!cleanNo || seenNo[cleanNo]) return;
          seenNo[cleanNo] = true;
          list.push({
            id: a.id || ('AC_' + cleanNo),
            accountName: a.name || (typeof AGENTS === 'object' && AGENTS[getBadgeAgentId()] ? AGENTS[getBadgeAgentId()].name : ''),
            bankName: a.bank || '',
            accountNo: cleanNo
          });
        });
      } catch (e) {}
    }
    if (window.MCAgentData && typeof window.MCAgentData.getAgentBankAccounts === 'function') {
      try {
        (window.MCAgentData.getAgentBankAccounts() || []).forEach(function (a) {
          var cleanNo = String(a.accountNo || '').replace(/\s+/g, '');
          if (!cleanNo || seenNo[cleanNo]) return;
          seenNo[cleanNo] = true;
          list.push({
            id: a.id || ('MCAC_' + cleanNo),
            accountName: a.accountName || '',
            bankName: a.bankName || '',
            accountNo: cleanNo
          });
        });
      } catch (e) {}
    }
    return list;
  }

  function isBankSerialOccupied(serial, excludeOrderNo) {
    var norm = String(serial || '').trim().toUpperCase();
    if (!norm) return false;
    var st = loadMoralCardState();
    var hitLocal = (st.rechargeOrders || []).some(function (r) {
      if (!r || r.payOrderNo === excludeOrderNo) return false;
      if (r.status === '已驳回' || r.status === '已撤回') return false;
      return String(r.bankSerial || '').trim().toUpperCase() === norm;
    });
    if (hitLocal) return true;
    try {
      if (window.MoralCardCrossHub && typeof window.MoralCardCrossHub.loadFinHub === 'function') {
        var hub = window.MoralCardCrossHub.loadFinHub();
        var map = (hub && hub.recharges) || {};
        return Object.keys(map).some(function (k) {
          var r = map[k];
          if (!r || r.payOrderNo === excludeOrderNo) return false;
          if (r.status === '已驳回' || r.status === '已撤回') return false;
          return String(r.bankSerial || '').trim().toUpperCase() === norm;
        });
      }
    } catch (e) {}
    return false;
  }

  window.closeWraRcModal = function () {
    var m = document.getElementById('m-wra-rc');
    if (m) m.classList.remove('show');
    WRA_FORM = null;
    if (!document.querySelector('.modal.show') && !document.querySelector('.drawer.show')) {
      if (typeof ov === 'function') ov(false);
    }
  };

  function setWraErr(k, msg) {
    var el = document.getElementById('wra-err-' + k);
    if (el) el.textContent = msg || '';
    var inp = document.getElementById('wra-in-' + k);
    if (inp) inp.classList.toggle('err', !!msg);
  }

  function renderWraVoucherBox() {
    var box = document.getElementById('wra-voucher-wrap');
    if (!box || !WRA_FORM) return;
    if (!WRA_FORM.voucherDataUrl) {
      box.innerHTML =
        '<div class="up-box" onclick="document.getElementById(\'wra-in-voucher-file\').click()" style="width:168px;height:108px">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' +
          '<span>上传银行回单</span>' +
        '</div>';
      return;
    }
    var isPdf = /\.pdf$/i.test(WRA_FORM.voucherName || '') || /^data:application\/pdf/i.test(WRA_FORM.voucherDataUrl);
    box.innerHTML =
      '<div class="wra-voucher-thumb" title="点击查看大图" onclick="previewWraFormVoucher()">' +
        '<button type="button" class="wra-voucher-del" title="删除回单" aria-label="删除银行回单" onclick="event.stopPropagation();clearWraFormVoucher()">×</button>' +
        (isPdf
          ? '<div class="doc"><b style="color:#cf1322">PDF</b><span>' + esc(WRA_FORM.voucherName) + '</span></div>'
          : '<img src="' + WRA_FORM.voucherDataUrl + '" alt="' + esc(WRA_FORM.voucherName) + '">') +
        '<div class="wra-voucher-hint">可预览，点击查看大图</div>' +
      '</div>';
  }

  window.previewWraFormVoucher = function () {
    if (!WRA_FORM || !WRA_FORM.voucherDataUrl) return;
    var isPdf = /\.pdf$/i.test(WRA_FORM.voucherName || '') || /^data:application\/pdf/i.test(WRA_FORM.voucherDataUrl);
    var pvImg = isPdf ? buildBankReceiptSvgDataUrl({
      amount: WRA_FORM.amountYuan || 1000,
      payerName: WRA_FORM.payerName,
      payerBankName: WRA_FORM.payerBank,
      payerBank: WRA_FORM.payerBank,
      payerBankAcc: WRA_FORM.payerAccount,
      payerAccount: WRA_FORM.payerAccount,
      bankSerial: WRA_FORM.bankSerial,
      transferDate: WRA_FORM.transferDate
    }) : WRA_FORM.voucherDataUrl;
    if (typeof wdPvShow === 'function') {
      wdPvShow({
        title: '银行回单预览',
        f: { name: WRA_FORM.voucherName || '银行回单', size: WRA_FORM.voucherSize || 156000 },
        pages: ['<img src="' + pvImg + '" alt="银行回单" style="max-width:100%;height:auto;display:block">'],
        url: WRA_FORM.voucherDataUrl
      });
    }
  };

  window.clearWraFormVoucher = function () {
    if (!WRA_FORM) return;
    WRA_FORM.voucherName = '';
    WRA_FORM.voucherSize = 0;
    WRA_FORM.voucherDataUrl = '';
    renderWraVoucherBox();
  };

  window.onWraVoucherFileChange = function (inp) {
    if (!WRA_FORM || !inp || !inp.files || !inp.files[0]) return;
    var f = inp.files[0];
    inp.value = '';
    var name = f.name || '';
    var isPdfExt = /\.pdf$/i.test(name);
    var isImgExt = /\.(jpe?g|png)$/i.test(name);
    if (!isPdfExt && !isImgExt) {
      setWraErr('voucher', '仅支持 JPG / JPEG / PNG 图片或 PDF 格式电子回单');
      return;
    }
    if (isImgExt && f.size > 10 * 1024 * 1024) {
      setWraErr('voucher', '图片回单大小不能超过 10MB');
      return;
    }
    if (isPdfExt && f.size > 20 * 1024 * 1024) {
      setWraErr('voucher', 'PDF 回单大小不能超过 20MB');
      return;
    }
    // 二进制魔数校验（JPEG: FF D8 FF，PNG: 89 50 4E 47，PDF: 25 50 44 46）
    var headReader = new FileReader();
    headReader.onload = function () {
      var arr = new Uint8Array(headReader.result || new ArrayBuffer(0));
      var isJpg = arr.length >= 3 && arr[0] === 0xFF && arr[1] === 0xD8 && arr[2] === 0xFF;
      var isPng = arr.length >= 4 && arr[0] === 0x89 && arr[1] === 0x50 && arr[2] === 0x4E && arr[3] === 0x47;
      var isPdf = arr.length >= 4 && arr[0] === 0x25 && arr[1] === 0x50 && arr[2] === 0x44 && arr[3] === 0x46;
      if ((isImgExt && !isJpg && !isPng) || (isPdfExt && !isPdf)) {
        setWraErr('voucher', '文件内容与扩展名不符，请上传真实的 JPG / PNG / PDF 银行回单');
        return;
      }
      var dataReader = new FileReader();
      dataReader.onload = function () {
        if (!WRA_FORM) return;
        WRA_FORM.voucherName = f.name;
        WRA_FORM.voucherSize = f.size;
        WRA_FORM.voucherDataUrl = String(dataReader.result || '');
        setWraErr('voucher', '');
        renderWraVoucherBox();
      };
      dataReader.readAsDataURL(f);
    };
    headReader.readAsArrayBuffer(f.slice(0, 8));
  };

  function renderWraPayerSection() {
    var wrap = document.getElementById('wra-payer-fields');
    if (!wrap || !WRA_FORM) return;
    if (WRA_FORM.subMethod === '公对公打款') {
      var accts = WRA_FORM.corpAccts || [];
      var selAcct = accts.find(function (a) { return a.id === WRA_FORM.corpAcctId; }) || accts[0] || null;
      if (selAcct) {
        WRA_FORM.corpAcctId = selAcct.id;
        WRA_FORM.payerName = selAcct.accountName;
        WRA_FORM.payerBank = selAcct.bankName;
        WRA_FORM.payerAccount = selAcct.accountNo;
      } else {
        WRA_FORM.corpAcctId = '';
        WRA_FORM.payerName = '';
        WRA_FORM.payerBank = '';
        WRA_FORM.payerAccount = '';
      }
      var hasAcctAddPerm = typeof pageCan === 'function' && pageCan('acct') && (typeof opCan !== 'function' || opCan('acAdd'));
      var noAcctGuide = !accts.length
        ? (hasAcctAddPerm
            ? '<span class="cf-hint" style="margin-left:8px">暂无收款账户，请先<button type="button" class="act" style="padding:0 2px" onclick="wraGoAcct()">新增收款账户</button></span>'
            : '<span class="cf-hint" style="margin-left:8px">暂无收款账户，请联系管理员添加</span>')
        : '';
      wrap.innerHTML =
        '<div class="cf-row"><div class="cf-l"><i class="rq">*</i>选择对公账户</div><div class="cf-c">' +
          '<select class="fsel" id="wra-in-corp" onchange="onWraCorpAcctChange(this.value)">' +
            '<option value="" hidden>请选择</option>' +
            accts.map(function (a) {
              return '<option value="' + esc(a.id) + '"' + (a.id === WRA_FORM.corpAcctId ? ' selected' : '') + '>' +
                esc(a.bankName + '（尾号 ' + String(a.accountNo).slice(-4) + '）') + '</option>';
            }).join('') +
          '</select>' + noAcctGuide +
          '<div class="ferr" id="wra-err-corp"></div>' +
        '</div></div>' +
        '<div class="cf-row"><div class="cf-l">付款户名</div><div class="cf-c"><input class="fin" readonly value="' + esc(WRA_FORM.payerName) + '" placeholder="选择对公账户后自动回显"></div></div>' +
        '<div class="cf-row"><div class="cf-l">付款开户行</div><div class="cf-c"><input class="fin" readonly value="' + esc(WRA_FORM.payerBank) + '" placeholder="选择对公账户后自动回显"></div></div>' +
        '<div class="cf-row"><div class="cf-l">付款银行账号</div><div class="cf-c"><input class="fin mono" readonly value="' + esc(WRA_FORM.payerAccount) + '" placeholder="选择对公账户后自动回显"></div></div>';
    } else {
      wrap.innerHTML =
        '<div class="cf-row"><div class="cf-l"><i class="rq">*</i>付款人户名</div><div class="cf-c">' +
          '<input class="fin" id="wra-in-pname" maxlength="60" value="' + esc(WRA_FORM.payerName) + '" placeholder="请输入实际打款人姓名或个体户名称" oninput="WRA_FORM.payerName=this.value.trim();setWraErr(\'pname\',\'\')">' +
          '<div class="ferr" id="wra-err-pname"></div>' +
        '</div></div>' +
        '<div class="cf-row"><div class="cf-l"><i class="rq">*</i>付款开户行</div><div class="cf-c">' +
          '<input class="fin" id="wra-in-pbank" maxlength="80" value="' + esc(WRA_FORM.payerBank) + '" placeholder="例如：中国建设银行股份有限公司杭州文晖支行" oninput="WRA_FORM.payerBank=this.value.trim();setWraErr(\'pbank\',\'\')">' +
          '<div class="ferr" id="wra-err-pbank"></div>' +
        '</div></div>' +
        '<div class="cf-row"><div class="cf-l"><i class="rq">*</i>付款银行账号</div><div class="cf-c">' +
          '<input class="fin mono" id="wra-in-pacct" maxlength="32" inputmode="numeric" value="' + esc(WRA_FORM.payerAccount) + '" placeholder="请输入 9～32 位纯数字银行卡号/账号（禁止 ·、空格或字母）" oninput="WRA_FORM.payerAccount=this.value;setWraErr(\'pacct\',\'\')">' +
          '<div class="ferr" id="wra-err-pacct"></div>' +
        '</div></div>';
    }
  }

  window.onWraSubMethodChange = function (method) {
    if (!WRA_FORM || WRA_FORM.subMethod === method) return;
    WRA_FORM.subMethod = method;
    var r1 = document.getElementById('wra-m-corp');
    var r2 = document.getElementById('wra-m-priv');
    if (r1) r1.checked = method === '公对公打款';
    if (r2) r2.checked = method === '私人对公打款';
    if (method === '私人对公打款') {
      // 私人对公打款不提供任何默认值（仅当重提单原本就是私人对公且尚未改动时保留原重提单快照）
      if (WRA_FORM.origPrivateSnap) {
        WRA_FORM.payerName = WRA_FORM.origPrivateSnap.payerName;
        WRA_FORM.payerBank = WRA_FORM.origPrivateSnap.payerBank;
        WRA_FORM.payerAccount = WRA_FORM.origPrivateSnap.payerAccount;
      } else {
        WRA_FORM.payerName = '';
        WRA_FORM.payerBank = '';
        WRA_FORM.payerAccount = '';
      }
    }
    renderWraPayerSection();
  };

  window.onWraCorpAcctChange = function (acctId) {
    if (!WRA_FORM) return;
    WRA_FORM.corpAcctId = acctId;
    renderWraPayerSection();
  };

  window.onWraAmtInput = function (val) {
    if (!WRA_FORM) return;
    var ip = document.getElementById('wra-in-amt');
    var s = String(val || '').replace(/[^\d.]/g, '');
    var idx = s.indexOf('.');
    if (idx >= 0) s = s.slice(0, idx + 1) + s.slice(idx + 1).replace(/\./g, '');
    var parts = s.split('.');
    s = parts[0].slice(0, 7) + (parts.length > 1 ? '.' + parts[1].slice(0, 2) : '');
    if (s[0] === '.') s = '0' + s;
    if (ip && ip.value !== s) ip.value = s;
    WRA_FORM.amountStr = s;
    WRA_FORM.amountYuan = /^\d+(\.\d{0,2})?$/.test(s) && s !== '' ? Number(s) : 0;
    setWraErr('amt', '');
  };

  window.pickWraQuickAmt = function (yuan) {
    if (!WRA_FORM) return;
    var v = Math.min(5000000, Math.max(100, Number(yuan || 0)));
    var s = Number.isInteger(v) ? String(v) : v.toFixed(2);
    var ip = document.getElementById('wra-in-amt');
    if (ip) ip.value = s;
    WRA_FORM.amountStr = s;
    WRA_FORM.amountYuan = Number(s);
    setWraErr('amt', '');
  };

  window.copyPlatformBankInfo = function () {
    var plat = (window.MCAgentData && window.MCAgentData.PLATFORM_BANK_INFO) || {
      accountName: '厦门智小徽教育科技有限公司',
      bankName: '招商银行股份有限公司厦门软件园支行',
      accountNo: '5929 0836 5110 801'
    };
    var txt = '收款户名：' + plat.accountName + '\n开户银行：' + plat.bankName + '\n收款账号：' + plat.accountNo.replace(/\s+/g, '');
    if (navigator.clipboard) navigator.clipboard.writeText(txt);
    if (typeof toast === 'function') toast('已复制平台对公收款专户信息');
  };

  window.openAgentWalletRechargeModal = function (lackYuan, reapplyWraNo) {
    var isReapply = !!reapplyWraNo;
    if (isReapply) {
      if (!canWraOperate()) {
        if (typeof toast === 'function') toast('当前账号没有「线下充值撤回/重新申请」权限');
        return;
      }
    } else if (!canWalletRecharge()) {
      if (typeof toast === 'function') toast('当前账号没有「钱包充值」权限');
      return;
    }

    var st = loadMoralCardState();
    var wl = (window.MCAgentData && typeof window.MCAgentData.computeUnifiedWallet === 'function')
      ? window.MCAgentData.computeUnifiedWallet(st)
      : { availableBalance: 0, pendingOfflineCnt: 0 };

    var pendingCnt = (st.rechargeOrders || []).filter(function (r) {
      return r && (!r.channelType || r.channelType === 'OFFLINE_AUDIT') && r.status === '待审核';
    }).length;
    if (pendingCnt >= 5) {
      if (typeof toast === 'function') toast('当前已有待审核充值申请5笔，不可再新增充值申请');
      return;
    }

    var origRec = null;
    if (isReapply) {
      origRec = (st.rechargeOrders || []).find(function (r) { return r && r.payOrderNo === reapplyWraNo; });
      if (!origRec || origRec.status !== '已驳回') {
        if (typeof toast === 'function') toast('仅已驳回的充值申请可重新提交');
        return;
      }
      if (origRec.reappliedToNo) {
        if (typeof toast === 'function') toast('该驳回申请已重新提交（' + origRec.reappliedToNo + '）');
        return;
      }
    }

    var corpAccts = getCorpBankAccountOptions();
    var initSubMethod = origRec ? (origRec.subMethod || '公对公打款') : '公对公打款';
    var matchedCorp = (origRec && initSubMethod === '公对公打款')
      ? corpAccts.find(function (a) { return String(a.accountNo) === String(origRec.payerAccount || '').replace(/\s+/g, ''); })
      : corpAccts[0];

    var initAmtNum = origRec
      ? Number(origRec.amount || 0)
      : (Number(lackYuan || 0) > 0 ? Math.max(100, Math.ceil(Number(lackYuan) * 100) / 100) : 0);
    var initAmtStr = initAmtNum > 0 ? (Number.isInteger(initAmtNum) ? String(initAmtNum) : initAmtNum.toFixed(2)) : '';
    var todayStr = todayYmdIso(0);
    var minDateStr = todayYmdIso(-90);
    var initDate = (origRec && origRec.transferDate && origRec.transferDate >= minDateStr && origRec.transferDate <= todayStr)
      ? origRec.transferDate
      : todayStr;

    WRA_FORM = {
      reapplyFromNo: isReapply ? origRec.payOrderNo : '',
      corpAccts: corpAccts,
      subMethod: initSubMethod,
      corpAcctId: matchedCorp ? matchedCorp.id : (corpAccts[0] ? corpAccts[0].id : ''),
      origPrivateSnap: (origRec && initSubMethod === '私人对公打款') ? {
        payerName: origRec.payerName || '',
        payerBank: origRec.payerBank || '',
        payerAccount: String(origRec.payerAccount || '').replace(/\s+/g, '')
      } : null,
      payerName: origRec ? (origRec.payerName || '') : (matchedCorp ? matchedCorp.accountName : ''),
      payerBank: origRec ? (origRec.payerBank || '') : (matchedCorp ? matchedCorp.bankName : ''),
      payerAccount: origRec ? String(origRec.payerAccount || '').replace(/\s+/g, '') : (matchedCorp ? matchedCorp.accountNo : ''),
      amountStr: initAmtStr,
      amountYuan: initAmtNum > 0 ? initAmtNum : 0,
      bankSerial: origRec ? (origRec.bankSerial || '') : '',
      transferDate: initDate,
      minDate: minDateStr,
      maxDate: todayStr,
      voucherName: origRec ? (origRec.voucherName || '') : '',
      voucherSize: origRec ? (origRec.voucherSize || 0) : 0,
      voucherDataUrl: origRec ? (origRec.voucherDataUrl || buildBankReceiptSvgDataUrl(origRec)) : '',
      remark: origRec ? (origRec.remark || '') : ''
    };
    window.WRA_FORM = WRA_FORM;

    var plat = (window.MCAgentData && window.MCAgentData.PLATFORM_BANK_INFO) || {
      accountName: '厦门智小徽教育科技有限公司',
      bankName: '招商银行股份有限公司厦门软件园支行',
      accountNo: '5929 0836 5110 801'
    };
    var availCents = Math.round(Number(wl.availableBalance || 0) * 100);
    var chips = [1000, 2000, 5000, 10000, 20000];

    var hdEl = document.getElementById('mwra-hd');
    if (hdEl) hdEl.textContent = isReapply ? '钱包充值（重新申请）' : '钱包充值';

    var bdEl = document.getElementById('mwra-bd');
    var ftEl = document.getElementById('mwra-ft');
    if (!bdEl || !ftEl) return;

    var rejBanner = isReapply
      ? '<div class="note danger" style="margin:0 0 12px"><b>原申请单 ' + esc(origRec.payOrderNo) + ' 已驳回：</b>' + esc(origRec.auditRemark || '请核对打款信息与回单凭证后重新提交') + '</div>'
      : '';
    var lackHint = (!isReapply && Number(lackYuan || 0) > 0)
      ? '<span style="margin-left:14px;font-size:12.5px;color:#cf1322">待付批次差额 <b>¥' + Number(lackYuan).toFixed(2) + '</b></span>'
      : '';

    bdEl.innerHTML =
      rejBanner +
      '<div class="wd-sec wd-top" style="justify-content:space-between">' +
        '<div><span style="font-size:13px;color:var(--color-text-secondary)">充值入账资金池：</span><b>代理商预充值钱包</b>' + lackHint + '</div>' +
        '<span class="wd-avail">当前钱包可用余额<b style="color:var(--color-primary)">' + formatCents(availCents) + '</b></span>' +
      '</div>' +
      '<div class="wd-sec">' +
        '<div class="sec-t">平台对公收款专户 <span class="sub">请先完成线下银行转账，再凭银行电子回单提交审核</span><span style="margin-left:auto"><button type="button" class="btn sm" onclick="copyPlatformBankInfo()">一键复制收款专户</button></span></div>' +
        '<div style="display:flex;flex-direction:column;gap:6px;padding:12px 14px;background:#f7faff;border:1px solid #d6e4ff;border-radius:8px;font-size:12.5px;line-height:1.6">' +
          '<div><span style="color:var(--color-text-muted)">收款户名：</span><b>' + esc(plat.accountName) + '</b></div>' +
          '<div><span style="color:var(--color-text-muted)">开户银行：</span><b>' + esc(plat.bankName) + '</b></div>' +
          '<div><span style="color:var(--color-text-muted)">收款账号：</span><b class="mono">' + esc(plat.accountNo) + '</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="wd-sec">' +
        '<div class="sec-t">打款信息申报</div>' +
        '<div class="cf-row"><div class="cf-l"><i class="rq">*</i>打款方式</div><div class="cf-c" style="gap:20px">' +
          '<label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="wra-method" id="wra-m-corp" value="公对公打款"' + (WRA_FORM.subMethod === '公对公打款' ? ' checked' : '') + ' onchange="onWraSubMethodChange(\'公对公打款\')">公对公打款</label>' +
          '<label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer"><input type="radio" name="wra-method" id="wra-m-priv" value="私人对公打款"' + (WRA_FORM.subMethod === '私人对公打款' ? ' checked' : '') + ' onchange="onWraSubMethodChange(\'私人对公打款\')">私人对公打款</label>' +
        '</div></div>' +
        '<div id="wra-payer-fields"></div>' +
        '<div class="cf-row"><div class="cf-l"><i class="rq">*</i>打款金额</div><div class="cf-c">' +
          '<input class="fin" id="wra-in-amt" style="width:200px" inputmode="decimal" value="' + esc(WRA_FORM.amountStr) + '" placeholder="100.00 ～ 5,000,000.00" oninput="onWraAmtInput(this.value)">' +
          '<span style="color:var(--color-text-secondary)">元</span>' +
          '<div style="display:inline-flex;flex-wrap:wrap;gap:6px;margin-left:6px">' +
            (Number(lackYuan || 0) >= 100 ? '<button type="button" class="btn sm" onclick="pickWraQuickAmt(' + Number(Math.ceil(Number(lackYuan) * 100) / 100) + ')">补足差额</button>' : '') +
            chips.map(function (c) { return '<button type="button" class="btn sm" onclick="pickWraQuickAmt(' + c + ')">¥' + c.toLocaleString() + '</button>'; }).join('') +
          '</div>' +
          '<div class="ferr" id="wra-err-amt"></div>' +
        '</div></div>' +
        '<div class="cf-row"><div class="cf-l"><i class="rq">*</i>银行流水号</div><div class="cf-c">' +
          '<input class="fin mono" id="wra-in-serial" maxlength="32" value="' + esc(WRA_FORM.bankSerial) + '" placeholder="请输入 12～32 位字母或数字银行回单流水号" oninput="this.value=this.value.replace(/[^0-9A-Za-z]/g,\'\').toUpperCase().slice(0,32);WRA_FORM.bankSerial=this.value;setWraErr(\'serial\',\'\')">' +
          '<div class="ferr" id="wra-err-serial"></div>' +
        '</div></div>' +
        '<div class="cf-row"><div class="cf-l"><i class="rq">*</i>实际打款日期</div><div class="cf-c">' +
          '<input type="date" class="fin" id="wra-in-date" style="width:200px" value="' + esc(WRA_FORM.transferDate) + '" data-dtp-min="' + esc(minDateStr) + '" data-dtp-max="' + esc(todayStr) + '" onchange="WRA_FORM.transferDate=this.value;setWraErr(\'date\',\'\')">' +
          '<div class="ferr" id="wra-err-date"></div>' +
        '</div></div>' +
        '<div class="cf-row txt"><div class="cf-l"><i class="rq">*</i>银行回单凭证</div><div class="cf-c col" style="align-items:flex-start;gap:8px">' +
          '<span class="cf-hint">支持 JPG、JPEG、PNG 图片或 PDF 文件，限一份。图片大小不超过10MB；PDF 大小不超过20MB。建议文件可清晰显示付款户名、账户金额与银行流水信息。</span>' +
          '<div id="wra-voucher-wrap"></div>' +
          '<input type="file" id="wra-in-voucher-file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" hidden onchange="onWraVoucherFileChange(this)">' +
          '<div class="ferr" id="wra-err-voucher"></div>' +
        '</div></div>' +
        '<div class="cf-row txt"><div class="cf-l">备注</div><div class="cf-c col" style="max-width:520px">' +
          '<textarea class="fin" id="wra-in-remark" maxlength="200" style="width:100%;height:72px;padding:8px 12px;resize:none" placeholder="请输入备注" oninput="WRA_FORM.remark=this.value;document.getElementById(\'wra-remark-cnt\').textContent=this.value.length+\'/200\'">' + esc(WRA_FORM.remark) + '</textarea>' +
          '<div class="ok-cnt" id="wra-remark-cnt">' + (WRA_FORM.remark || '').length + '/200</div>' +
        '</div></div>' +
      '</div>';

    ftEl.innerHTML =
      '<span class="ft-sum">当前待审核充值申请：<b>' + pendingCnt + '</b> / 5 笔</span>' +
      '<button type="button" class="btn" onclick="closeWraRcModal()">取消</button>' +
      '<button type="button" class="btn btn-primary" onclick="submitWraRcModal()">' + (isReapply ? '重新提交审核' : '提交充值申请') + '</button>';

    renderWraPayerSection();
    renderWraVoucherBox();

    if (typeof ov === 'function') ov(true);
    var modalEl = document.getElementById('m-wra-rc');
    if (modalEl) modalEl.classList.add('show');
    bdEl.scrollTop = 0;
  };

  window.submitWraRcModal = function () {
    if (!WRA_FORM) return;
    var isReapply = !!WRA_FORM.reapplyFromNo;
    if (isReapply && !canWraOperate()) {
      if (typeof toast === 'function') toast('当前账号没有「线下充值撤回/重新申请」权限');
      return;
    }
    if (!isReapply && !canWalletRecharge()) {
      if (typeof toast === 'function') toast('当前账号没有「钱包充值」权限');
      return;
    }

    var st = loadMoralCardState();
    var pendingCnt = (st.rechargeOrders || []).filter(function (r) {
      return r && (!r.channelType || r.channelType === 'OFFLINE_AUDIT') && r.status === '待审核';
    }).length;
    if (pendingCnt >= 5) {
      if (typeof toast === 'function') toast('当前已有待审核充值申请5笔，不可再新增充值申请');
      return;
    }

    var hasErr = false;
    var fail = function (k, msg) { setWraErr(k, msg); if (msg) hasErr = true; };

    if (WRA_FORM.subMethod === '公对公打款') {
      var corpPa = String(WRA_FORM.payerAccount || '').trim();
      fail('corp', WRA_FORM.corpAcctId && /^\d{9,32}$/.test(corpPa) ? '' : '请选择有效的 9～32 位纯数字对公银行账户');
    } else {
      var pn = String(WRA_FORM.payerName || '').trim();
      var pb = String(WRA_FORM.payerBank || '').trim();
      var pa = String(WRA_FORM.payerAccount || '');
      fail('pname', pn.length >= 2 ? '' : '请填写付款人户名（至少 2 个字符）');
      fail('pbank', pb.length >= 2 ? '' : '请填写付款开户行全称');
      fail('pacct', /^\d{9,32}$/.test(pa) ? '' : '请输入 9～32 位纯数字付款账号（禁止包含 ·、空格或字母）');
    }

    var amtStr = String(WRA_FORM.amountStr || '').trim();
    var amtVal = Number(amtStr);
    if (!amtStr || !/^\d+(\.\d{1,2})?$/.test(amtStr) || !Number.isFinite(amtVal)) {
      fail('amt', '请输入正确的打款金额，最多两位小数');
    } else if (amtVal < 100 || amtVal > 5000000) {
      fail('amt', '单笔打款金额须在 100.00 ～ 5,000,000.00 元之间');
    } else {
      fail('amt', '');
    }

    var serial = String(WRA_FORM.bankSerial || '').trim().toUpperCase();
    WRA_FORM.bankSerial = serial;
    if (!/^[0-9A-Z]{12,32}$/.test(serial) || /^(.)\1+$/.test(serial)) {
      fail('serial', '请输入 12～32 位有效字母或数字银行回单流水号（不支持纯重复字符）');
    } else if (isBankSerialOccupied(serial, WRA_FORM.reapplyFromNo)) {
      fail('serial', '该银行流水号已存在有效或待审充值记录，请勿重复提交');
    } else {
      fail('serial', '');
    }

    var dtEl = document.getElementById('wra-in-date');
    var dtVal = dtEl ? String(dtEl.value || '').trim() : String(WRA_FORM.transferDate || '').trim();
    WRA_FORM.transferDate = dtVal;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dtVal)) {
      fail('date', '请选择实际打款日期');
    } else if (dtVal > WRA_FORM.maxDate) {
      fail('date', '实际打款日期不能晚于今天');
    } else if (dtVal < WRA_FORM.minDate) {
      fail('date', '实际打款日期不能早于 90 天前');
    } else {
      fail('date', '');
    }

    fail('voucher', WRA_FORM.voucherDataUrl ? '' : '请上传银行回单凭证');

    if (hasErr) return;

    var now = nowFullStr();
    var newNo = (window.MCAgentData && typeof window.MCAgentData.genNo === 'function')
      ? window.MCAgentData.genNo('WR', 8)
      : ('WR' + todayYmdIso(0).replace(/-/g, '') + String(Math.floor(10000000 + Math.random() * 90000000)));
    var prof = (window.MCAgentData && typeof window.MCAgentData.getActiveAgentProfile === 'function')
      ? window.MCAgentData.getActiveAgentProfile()
      : { id: 'agent-hangzhou-approved-demo', name: '杭州启航教育科技有限公司' };
    var opName = getActiveOperatorName();

    var newRec = {
      payOrderNo: newNo,
      agentId: prof.id,
      agentName: prof.name,
      channelType: 'OFFLINE_AUDIT',
      payMethod: '线下转账审核（' + WRA_FORM.subMethod + '）',
      subMethod: WRA_FORM.subMethod,
      amount: Number(amtVal.toFixed(2)),
      status: '待审核',
      createdAt: now,
      finishedAt: '',
      transferDate: dtVal,
      payerName: WRA_FORM.payerName,
      payerBankName: WRA_FORM.payerBank,
      payerBank: WRA_FORM.payerBank,
      payerBankAcc: WRA_FORM.payerAccount,
      payerAccount: WRA_FORM.payerAccount,
      bankSerial: serial,
      voucherName: WRA_FORM.voucherName || (newNo + '_银行回单.png'),
      voucherSize: WRA_FORM.voucherSize || 168000,
      voucherDataUrl: WRA_FORM.voucherDataUrl,
      remark: String(WRA_FORM.remark || '').trim().slice(0, 200),
      walletTxNo: '',
      operator: opName,
      auditRemark: '',
      auditor: '',
      reappliedFromNo: WRA_FORM.reapplyFromNo || '',
      reappliedToNo: ''
    };

    st.rechargeOrders = st.rechargeOrders || [];
    if (isReapply) {
      var oldRec = st.rechargeOrders.find(function (x) { return x && x.payOrderNo === WRA_FORM.reapplyFromNo; });
      if (!oldRec || oldRec.status !== '已驳回' || oldRec.reappliedToNo) {
        if (typeof toast === 'function') toast('原驳回申请状态已变化，请刷新后重试');
        window.closeWraRcModal();
        if (typeof window.renderSettle === 'function') window.renderSettle();
        return;
      }
      oldRec.reappliedToNo = newNo;
    }
    st.rechargeOrders.unshift(newRec);

    if (window.MCAgentData && typeof window.MCAgentData.saveState === 'function') {
      window.MCAgentData.saveState(st);
    }

    var logType = isReapply ? '重新提交充值申请' : '提交充值申请';
    var logDetail = (isReapply ? ('基于原驳回单 ' + WRA_FORM.reapplyFromNo + ' 重新提交线下充值申请 ') : '提交线下充值申请 ') +
      newNo + '：打款方式 ' + newRec.subMethod + '，打款金额 ¥' + newRec.amount.toFixed(2) +
      '，付款户名「' + newRec.payerName + '」，银行流水号 ' + newRec.bankSerial +
      '，实际打款日期 ' + newRec.transferDate + '（已上传回单凭证）';
    writeUnifiedOpLog(logType, '充值申请：' + newNo, logDetail);

    window.closeWraRcModal();
    if (typeof window.renderSettle === 'function') window.renderSettle();
    if (typeof window.renderRechargePage === 'function') window.renderRechargePage();
    notifyParentShellRefresh();
    if (typeof toast === 'function') {
      toast((isReapply ? '已重新提交充值申请 ' : '已提交充值申请 ') + newNo + '，等待平台财务审核');
    }
  };

  /* ---------- 演示辅助按钮（右上角 ⓘ 演示说明） ---------- */
  window.fillAgentTradeSampleReceipt = function () {
    var modalEl = document.getElementById('m-wra-rc');
    if (!modalEl || !modalEl.classList.contains('show') || !WRA_FORM) {
      window.openAgentWalletRechargeModal(0);
    }
    if (!WRA_FORM) return;
    if (!WRA_FORM.amountYuan || WRA_FORM.amountYuan < 100) {
      window.pickWraQuickAmt(5000);
    }
    if (!WRA_FORM.bankSerial) {
      var genSerial = 'CMB' + todayYmdIso(0).replace(/-/g, '') + String(Math.floor(100000 + Math.random() * 900000));
      WRA_FORM.bankSerial = genSerial;
      var sEl = document.getElementById('wra-in-serial');
      if (sEl) sEl.value = genSerial;
      setWraErr('serial', '');
    }
    WRA_FORM.voucherName = '银行电子回单_' + WRA_FORM.bankSerial + '.png';
    WRA_FORM.voucherSize = 184320;
    WRA_FORM.voucherDataUrl = buildBankReceiptSvgDataUrl({
      amount: WRA_FORM.amountYuan,
      payerName: WRA_FORM.payerName,
      payerBankName: WRA_FORM.payerBank,
      payerBank: WRA_FORM.payerBank,
      payerBankAcc: WRA_FORM.payerAccount,
      payerAccount: WRA_FORM.payerAccount,
      bankSerial: WRA_FORM.bankSerial,
      transferDate: WRA_FORM.transferDate
    });
    setWraErr('voucher', '');
    renderWraVoucherBox();
    if (typeof toast === 'function') toast('已填入示例银行电子回单凭证');
  };

  window.wraGoAcct = function () {
    var go = function () {
      closeWraRcModal();
      if (typeof switchPage === 'function') switchPage('acct');
      if (typeof openAcct === 'function') openAcct();
    };
    var filled = WRA_FORM && (WRA_FORM.amountStr || WRA_FORM.bankSerial || WRA_FORM.voucherDataUrl || WRA_FORM.remark);
    if (!filled || typeof confirmBox !== 'function') { go(); return; }
    confirmBox('放弃本次钱包充值申请？', '前往收款账户页新增账户，已填写的内容不会保存。', '放弃并前往', true, go, true);
  };

  window.demoAuditPendingWra = function (pass) {
    var st = loadMoralCardState();
    var pending = (st.rechargeOrders || []).find(function (r) {
      return r && (!r.channelType || r.channelType === 'OFFLINE_AUDIT') && r.status === '待审核';
    });
    if (!pending) {
      if (typeof toast === 'function') toast('当前暂无待审核的充值申请，请先点击「钱包充值」提交一笔');
      return;
    }
    var now = nowFullStr();
    if (pass) {
      var wlNo = (window.MCAgentData && typeof window.MCAgentData.genNo === 'function')
        ? window.MCAgentData.genNo('WL', 8)
        : ('WL' + todayYmdIso(0).replace(/-/g, '') + String(Math.floor(10000000 + Math.random() * 90000000)));
      pending.status = '已入账';
      pending.finishedAt = now;
      pending.auditor = '平台财务·林审';
      pending.auditRemark = '核对银行流水与电子回单到账金额一致，审核通过并入账';
      pending.walletTxNo = wlNo;
      st.walletTxns = st.walletTxns || [];
      st.walletTxns.unshift({
        txNo: wlNo,
        time: now,
        changeType: '钱包充值',
        bizNo: pending.payOrderNo,
        schoolName: '--',
        amount: Number(pending.amount || 0),
        summary: '线下打款充值审核入账（' + (pending.subMethod || '公对公打款') + ' · 流水 ' + (pending.bankSerial || '--') + '）'
      });
    } else {
      pending.status = '已驳回';
      pending.finishedAt = now;
      pending.auditor = '平台财务·林审';
      pending.auditRemark = '电子回单流水号与申报打款金额核对不一致，请核实后重新申请';
    }
    if (window.MCAgentData && typeof window.MCAgentData.saveState === 'function') {
      window.MCAgentData.saveState(st);
    }
    if (typeof window.renderSettle === 'function') window.renderSettle();
    if (typeof window.renderRechargePage === 'function') window.renderRechargePage();
    notifyParentShellRefresh();
    if (typeof toast === 'function') {
      toast(pass
        ? ('已模拟运营审核通过 ' + pending.payOrderNo + '，入账 +¥' + Number(pending.amount || 0).toFixed(2))
        : ('已模拟运营审核驳回 ' + pending.payOrderNo + '，可在操作列点击「重新申请」'));
    }
  };

  window.demoFillPendingWra5 = function () {
    var st = loadMoralCardState();
    st.rechargeOrders = st.rechargeOrders || [];
    var curPending = st.rechargeOrders.filter(function (r) {
      return r && (!r.channelType || r.channelType === 'OFFLINE_AUDIT') && r.status === '待审核';
    }).length;
    var need = 5 - curPending;
    if (need <= 0) {
      if (typeof toast === 'function') toast('当前待审核充值申请已达 5 笔上限，点击右上角「钱包充值」可验证拦截');
      return;
    }
    var prof = (window.MCAgentData && typeof window.MCAgentData.getActiveAgentProfile === 'function')
      ? window.MCAgentData.getActiveAgentProfile()
      : { id: 'agent-hangzhou-approved-demo', name: '杭州启航教育科技有限公司' };
    var accts = getCorpBankAccountOptions();
    var ac = accts[0] || { accountName: prof.name, bankName: '招商银行股份有限公司杭州高新支行', accountNo: '571908762310801' };
    for (var i = 0; i < need; i++) {
      var no = (window.MCAgentData && typeof window.MCAgentData.genNo === 'function')
        ? window.MCAgentData.genNo('WR', 8)
        : ('WR' + todayYmdIso(0).replace(/-/g, '') + String(Math.floor(10000000 + Math.random() * 90000000)));
      var ser = 'CMB' + todayYmdIso(0).replace(/-/g, '') + String(880100 + st.rechargeOrders.length + i);
      var amt = 1000 * (i + 1);
      st.rechargeOrders.unshift({
        payOrderNo: no,
        agentId: prof.id,
        agentName: prof.name,
        channelType: 'OFFLINE_AUDIT',
        payMethod: '线下转账审核（公对公打款）',
        subMethod: '公对公打款',
        amount: amt,
        status: '待审核',
        createdAt: nowFullStr(),
        finishedAt: '',
        transferDate: todayYmdIso(0),
        payerName: ac.accountName,
        payerBank: ac.bankName,
        payerAccount: ac.accountNo,
        bankSerial: ser,
        voucherName: '电子回单_' + ser + '.png',
        voucherDataUrl: '',
        remark: '演示凑满 5 笔待审申请 #' + (curPending + i + 1),
        walletTxNo: '',
        operator: getActiveOperatorName()
      });
    }
    if (window.MCAgentData && typeof window.MCAgentData.saveState === 'function') {
      window.MCAgentData.saveState(st);
    }
    if (typeof window.renderSettle === 'function') window.renderSettle();
    if (typeof window.renderRechargePage === 'function') window.renderRechargePage();
    if (typeof toast === 'function') toast('已模拟凑满 5 笔待审核充值申请，现在点击「钱包充值」将触发上限拦截');
  };

  /* ---------- 德育点评卡关联单据详情抽屉（无赠送拆分，仅右上角 × 关闭） ---------- */
  window.openMcOrderD = function (orderNo, mpNo) {
    var st = loadMoralCardState();
    var batchOrders = mpNo
      ? (st.orders || []).filter(function (o) { return o.payBatchNo === mpNo; })
      : [];
    var ord = batchOrders[0] || (st.orders || []).find(function (o) { return o.orderNo === orderNo; });
    if (!ord || typeof openDrawer !== 'function') return;
    if (!batchOrders.length) batchOrders = [ord];

    var totalQty = 0, refundQty = 0;
    var totalCents = 0, refundedCents = 0;
    var allItems = [];
    batchOrders.forEach(function (bo) {
      var m = calcMcOrderSums(bo);
      totalQty += m.totalQty;
      refundQty += m.refundQty;
      totalCents += m.totalCents;
      refundedCents += m.refundedCents;
      (bo.items || []).forEach(function (it) {
        allItems.push({ dkNo: bo.orderNo, it: it });
      });
    });

    var h = '<div class="sec-t" style="margin-top:0">基本信息</div>' +
      (ord.payBatchNo ? mkKv('订单批次号', '<span class="mono">' + esc(ord.payBatchNo) + '</span>' + mkCp(ord.payBatchNo)) : '') +
      mkKv('办理记录编号', '<span class="mono">' + esc(ord.orderNo) + '</span>' + (batchOrders.length > 1 ? ' 等 ' + batchOrders.length + ' 条' : '') + mkCp(ord.orderNo)) +
      mkKv('学校', esc(ord.schoolName)) +
      mkKv('记录状态', mkTag(ord.status, T_MC_ORDER));

    h += '<div class="sec-t">金额</div>' +
      mkKv('应付金额', formatCents(totalCents)) +
      mkKv('实付金额', formatCents(ord.walletPaid ? totalCents : 0)) +
      (refundedCents > 0 ? mkKv('已退款金额', formatCents(refundedCents) + '<span class="sub2" style="display:inline;margin-left:6px">退款成功 ' + refundQty + ' 张</span>') : '');

    h += '<div class="sec-t">点评卡明细 <span class="sub">共 ' + totalQty + ' 张</span></div>' +
      '<table class="sub-table"><thead><tr><th>办理编号 DK</th><th>产品类别</th><th>点评卡名称</th><th>办理张数</th><th class="amt">单价</th><th class="amt">金额</th></tr></thead><tbody>' +
      allItems.map(function (row) {
        var it = row.it;
        var q = Number(it.paidQty || 0) + Number(it.freeQty || 0);
        var uCents = Math.round(Number(it.unitPrice || 0) * 100);
        return '<tr><td><span class="mono">' + esc(row.dkNo) + '</span></td><td>' + esc(it.category) + '</td><td>' + esc(it.cardName) + '</td>' +
          '<td>' + q + ' 张</td><td class="amt">' + formatCents(uCents) + '</td><td class="amt">' + formatCents(q * uCents) + '</td></tr>';
      }).join('') +
      '</tbody></table>';

    h += '<div class="sec-t">钱包扣款</div>' +
      mkKv('钱包流水号', ord.walletTxNo ? '<span class="mono">' + esc(ord.walletTxNo) + '</span>' + mkCp(ord.walletTxNo) : '—') +
      mkKv('支付时间', esc(ord.payTime || ord.submitTime || '—'));

    openDrawer('德育点评卡办理记录', mkTag(ord.status, T_MC_ORDER), h, '');
  };

  window.openMcRaD = function (applyNo) {
    var st = loadMoralCardState();
    var a = (st.refundApplies || []).find(function (x) { return x.applyNo === applyNo; });
    if (!a || typeof openDrawer !== 'function') return;
    var applyCents = Math.round(Number(a.refundAmount || 0) * 100);
    var unitCents = Math.round(Number(a.unitPrice || 0) * 100);
    var rf = a.refundNo && (st.refunds || []).find(function (r) { return r.refundNo === a.refundNo; });
    var canWd = a.status === '待审核' && hasLiveMcPerm('MC_REFUND_WITHDRAW') && (typeof opCan !== 'function' || opCan('rqWithdraw'));

    var h = mkKv('申请编号', '<span class="mono">' + esc(a.applyNo) + '</span>' + mkCp(a.applyNo)) +
      mkKv('办理记录编号', '<button class="act" onclick="openMcOrderD(\'' + esc(a.orderNo) + '\')"><span class="mono">' + esc(a.orderNo) + '</span></button>' + mkCp(a.orderNo)) +
      mkKv('学校', esc(a.schoolName)) +
      mkKv('申请人', esc(a.applicant || '—')) +
      mkKv('申请时间', esc(a.applyTime)) +
      mkKv('申请金额', formatCents(applyCents)) +
      mkKv('退回渠道', '代理商预充值钱包') +
      mkKv('申请说明', esc(a.reason || '—')) +
      mkKv('申请状态', mkTag(a.status, T_MC_RA) + (canWd ? ' <button class="btn sm danger" style="margin-left:8px" id="btn-settle-mc-wd" onclick="withdrawMcRaFromSettle(\'' + esc(a.applyNo) + '\')">撤回申请</button>' : ''));

    if (a.status === '已通过' || a.status === '已驳回') {
      h += mkKv('审核时间', esc(a.auditTime || '—')) +
        mkKv(a.status === '已驳回' ? '驳回原因' : '审核意见', esc(a.auditRemark || '—'));
    }
    if (a.status === '已撤回') {
      h += mkKv('撤回时间', esc(a.withdrawTime || '—'));
    }
    if (rf) {
      h += mkKv('退款单', '<button class="act" onclick="openMcRefundD(\'' + esc(rf.refundNo) + '\')"><span class="mono">' + esc(rf.refundNo) + '</span></button>' + mkCp(rf.refundNo) + ' ' + mkTag('退款成功', T_MC_RF));
    }

    h += '<div class="sec-t">申请退款点评卡 <span class="sub">共 ' + Number(a.applyQty || 0) + ' 张</span></div>' +
      '<table class="sub-table"><thead><tr><th>产品类别</th><th>款式</th><th>点评卡名称</th><th class="amt">单价</th><th>申请张数</th><th class="amt">申请金额</th></tr></thead><tbody>' +
      '<tr><td>' + esc(a.category) + '</td><td>' + esc(a.modelName) + '</td><td>' + esc(a.cardName) + '</td>' +
      '<td class="amt">' + formatCents(unitCents) + '</td><td>' + Number(a.applyQty || 0) + ' 张</td><td class="amt">' + formatCents(applyCents) + '</td></tr>' +
      '</tbody></table>';

    openDrawer('退款申请详情', mkTag(a.status, T_MC_RA), h, '');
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
      if (typeof window.renderSettle === 'function') window.renderSettle();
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
        if (typeof window.renderSettle === 'function') window.renderSettle();
        if (a) window.openMcRaD(applyNo);
        return;
      }
      a.status = '已撤回';
      a.withdrawTime = nowFullStr();
      if (window.MCAgentData && typeof window.MCAgentData.saveState === 'function') {
        window.MCAgentData.saveState(st);
      }
      writeUnifiedOpLog('撤回退款申请', a.applyNo, '撤回德育点评卡退款申请 ' + a.applyNo + '（关联记录 ' + a.orderNo + '）');
      if (typeof closeModal === 'function') closeModal();
      if (typeof window.renderSettle === 'function') window.renderSettle();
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
      mkKv('退回渠道', '代理商预充值钱包') +
      mkKv('关联钱包流水号', r.walletTxNo ? '<span class="mono">' + esc(r.walletTxNo) + '</span>' + mkCp(r.walletTxNo) : '—') +
      mkKv('退款说明', esc(r.reason || '—')) +
      mkKv('退款状态', mkTag('退款成功', T_MC_RF)) +
      mkKv('发起时间', esc(r.createdAt || '—')) +
      mkKv('退款成功时间', esc(r.okAt || r.createdAt || '—'));

    h += '<div class="sec-t">退款点评卡明细 <span class="sub">共 ' + Number(r.refundQty || 0) + ' 张</span></div>' +
      '<table class="sub-table"><thead><tr><th>产品类别</th><th>款式</th><th>点评卡名称</th><th class="amt">渠道单价</th><th>退款张数</th><th class="amt">退款金额</th></tr></thead><tbody>' +
      items.map(function (it) {
        var uCents = Math.round(Number(it.unitPrice || 0) * 100);
        var q = Number(it.qty || 0);
        return '<tr><td>' + esc(it.category) + '</td><td>' + esc(it.modelName) + '</td><td>' + esc(it.cardName) + '</td>' +
          '<td class="amt">' + formatCents(uCents) + '</td><td>' + q + ' 张</td><td class="amt">' + formatCents(q * uCents) + '</td></tr>';
      }).join('') +
      '</tbody></table>';

    openDrawer('退款单详情', mkTag('退款成功', T_MC_RF), h, '');
  };

  // 统一单钱包余额池合并流水：按时间升序逐行累加计算变动后钱包余额（最新一行即当前钱包余额，不随筛选变化）
  window.getMergedSettleLedger = function (agent, wds) {
    var base = (typeof origSettleLedger === 'function')
      ? origSettleLedger(agent, wds)
      : ((typeof window.settleLedger === 'function') ? window.settleLedger(agent, wds) : []);
    var badgeRows = (base || []).map(function (r) {
      return Object.assign({}, r);
    });
    var mcRows = [];
    if (!agent || agent === getBadgeAgentId()) {
      try {
        var mcData = buildMcSettleRows();
        mcRows = (mcData && mcData.allRows ? mcData.allRows : []).map(function (r) {
          return Object.assign({}, r, { stu: '' });
        });
      } catch (e) {}
    }
    var merged = badgeRows.concat(mcRows);
    merged.sort(function (a, b) {
      var ta = String(a.t || ''), tb = String(b.t || '');
      if (ta < tb) return -1;
      if (ta > tb) return 1;
      var ra = MC_RANK[a.type] != null ? MC_RANK[a.type] : 0;
      var rb = MC_RANK[b.type] != null ? MC_RANK[b.type] : 0;
      if (ra !== rb) return ra - rb;
      return String(a.no || a.orderNo || '').localeCompare(String(b.no || b.orderNo || ''));
    });
    var runBal = 0;
    merged.forEach(function (row) {
      runBal += Number(row.amt || 0);
      row.bal = runBal;
    });
    return merged;
  };

  // 确保单页框架纯净完整（移除旧版双账本页签残留）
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

  /* =================================================================
     独立「充值申请」二级页面渲染（无顶部汇总卡片，无回单凭证列）
     ================================================================= */
  window.RC = { q: '', st: '', md: '', dt: 'm' };

  window.rcRows = function () {
    var st = loadMoralCardState();
    var list = (st.rechargeOrders || []).filter(function (r) {
      if (!r || !r.payOrderNo) return false;
      if (r.channelType && r.channelType !== 'OFFLINE_AUDIT') return false;
      if (window.RC.st && r.status !== window.RC.st) return false;
      var subM = r.subMethod || '公对公打款';
      if (window.RC.md && subM !== window.RC.md) return false;
      if (window.RC.q) {
        var hay = [r.payOrderNo, r.bankSerial, r.payerName, cleanPayerBankName(r), cleanPayerAccount(r), r.remark].join(' ').toLowerCase();
        if (hay.indexOf(window.RC.q) === -1) return false;
      }
      if (typeof inRange === 'function' && !inRange(window.RC, r.createdAt || '')) return false;
      return true;
    }).slice().sort(function (a, b) {
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    return list;
  };

  window.rcFilterParts = function () {
    var p = [];
    if (window.RC.st) p.push('状态：' + window.RC.st);
    if (window.RC.md) p.push('打款方式：' + window.RC.md);
    if (window.RC.q) p.push('关键词「' + window.RC.q + '」');
    if (typeof dtTipLabel === 'function') {
      var dt = dtTipLabel(window.RC);
      if (dt && window.RC.dt !== 'm') p.push('提交时间：' + dt);
    }
    return p;
  };

  window.rcReset = function () {
    window.RC = { q: '', st: '', md: '', dt: 'm' };
    if (typeof setVal === 'function') {
      setVal('rc-q', '');
      setVal('rc-st', '');
      setVal('rc-md', '');
    }
    if (typeof dtReset === 'function') dtReset('rc');
    if (typeof setVal === 'function') setVal('rc-dt', 'm');
    window.renderRechargePage();
  };

  window.renderRechargePage = function () {
    var tb = document.getElementById('rc-tb');
    if (!tb) return;
    var rcBtn = document.getElementById('rc-recharge-btn');
    var stAll = loadMoralCardState();
    var pendingCnt = (stAll.rechargeOrders || []).filter(function (r) {
      return r && (!r.channelType || r.channelType === 'OFFLINE_AUDIT') && r.status === '待审核';
    }).length;
    if (rcBtn) {
      rcBtn.style.display = canWalletRecharge() ? '' : 'none';
      rcBtn.classList.toggle('is-disabled', pendingCnt >= 5);
      rcBtn.setAttribute('aria-disabled', pendingCnt >= 5 ? 'true' : 'false');
      rcBtn.title = pendingCnt >= 5 ? '当前已有待审核充值申请5笔，不可再新增充值申请' : '';
    }
    var rows = window.rcRows();
    if (typeof setTip === 'function') setTip('rc-tip', window.rcFilterParts());
    var page = typeof pgSlice === 'function' ? pgSlice('rc', rows, '笔') : rows;
    var canOp = canWraOperate();
    tb.innerHTML = rows.length ? page.map(function (r) {
      var amtCents = Math.round(Number(r.amount || 0) * 100);
      var subMethod = r.subMethod || '公对公打款';
      var bankName = cleanPayerBankName(r);
      var payerAcct = cleanPayerAccount(r);
      var transferDate = r.transferDate || r.arrivalDate || String(r.createdAt || '').slice(0, 10) || '--';
      var ops = '<button class="act row-main" onclick="openMcWraD(\'' + esc(r.payOrderNo) + '\')">详情</button>';
      if (r.status === '待审核' && canOp) {
        ops += '<button class="act danger" onclick="withdrawMcWraFromSettle(\'' + esc(r.payOrderNo) + '\')">撤回</button>';
      } else if (r.status === '已驳回' && !r.reappliedToNo && canOp) {
        ops += '<button class="act" onclick="openAgentWalletRechargeModal(0,\'' + esc(r.payOrderNo) + '\')">重新申请</button>';
      }
      return '<tr>' +
        '<td style="white-space:nowrap"><span class="mono">' + esc(r.payOrderNo) + '</span></td>' +
        '<td style="white-space:nowrap">' + esc(subMethod) + '</td>' +
        '<td class="amt" style="white-space:nowrap"><b>' + formatCents(amtCents) + '</b></td>' +
        '<td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(r.payerName || '--') + '">' + esc(r.payerName || '--') + '</td>' +
        '<td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(bankName) + '">' + esc(bankName) + '</td>' +
        '<td style="white-space:nowrap"><span class="mono">' + esc(payerAcct) + '</span></td>' +
        '<td style="white-space:nowrap"><span class="mono">' + esc(r.bankSerial || '--') + '</span></td>' +
        '<td style="white-space:nowrap;font-variant-numeric:tabular-nums">' + esc(transferDate) + '</td>' +
        '<td style="white-space:nowrap;font-variant-numeric:tabular-nums">' + esc(r.createdAt || '--') + '</td>' +
        '<td style="white-space:nowrap">' + mkTag(r.status || '待审核', T_MC_WRA) + '</td>' +
        '<td style="white-space:nowrap">' + ops + '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="11" class="empty">暂无对应数据</td></tr>';
  };

  if (typeof EXPORT_CFG === 'object' && EXPORT_CFG) {
    EXPORT_CFG.rc = {
      name: '充值申请',
      unit: '笔',
      rows: function () { return window.rcRows(); },
      parts: function () { return window.rcFilterParts(); },
      st: function () { return window.RC; },
      cols: [
        ['充值申请单号', function (r) { return r.payOrderNo || '--'; }],
        ['打款方式', function (r) { return r.subMethod || '公对公打款'; }],
        ['申请充值金额(元)', function (r) { return Number(r.amount || 0).toFixed(2); }],
        ['付款户名', function (r) { return r.payerName || '--'; }],
        ['付款开户行', function (r) { return cleanPayerBankName(r); }],
        ['付款账号', function (r) { return cleanPayerAccount(r); }],
        ['银行流水号', function (r) { return r.bankSerial || '--'; }],
        ['实际打款日期', function (r) { return r.transferDate || r.arrivalDate || '--'; }],
        ['提交时间', function (r) { return r.createdAt || '--'; }],
        ['审核状态', function (r) { return r.status || '待审核'; }],
        ['审核人', function (r) { return r.auditor || '--'; }],
        ['审核时间', function (r) { return r.finishedAt || '--'; }],
        ['审核意见', function (r) { return r.auditRemark || '--'; }]
      ]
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
      if (typeof window.renderRechargePage === 'function') window.renderRechargePage();
      if (window.curPage === 'log' && typeof window.renderLogs === 'function') window.renderLogs();
    }
  });

  window.addEventListener('storage', function (e) {
    if (!e.key || [AGENT_BIZ_KEY, WALLET_DELTA_KEY, MP_HUB_KEY, FIN_HUB_KEY, ACTIVE_IDENTITY_KEY, PERM_MIRROR_KEY].indexOf(e.key) !== -1) {
      if (typeof window.wdLoad === 'function') window.wdLoad();
      if (typeof window.renderSettle === 'function') window.renderSettle();
      if (typeof window.renderRechargePage === 'function') window.renderRechargePage();
      if (typeof window.renderWds === 'function') window.renderWds();
      if (window.WF && typeof window.wfCalc === 'function') window.wfCalc();
    }
  });

  removeDualLedgerDomIfAny();
  syncBadgeSettleSnapshot();
  if (typeof window.renderSettle === 'function') {
    try { window.renderSettle(); } catch (e) {}
  }
  if (typeof window.renderRechargePage === 'function') {
    try { window.renderRechargePage(); } catch (e) {}
  }
  if (typeof window.renderWds === 'function') {
    try { window.renderWds(); } catch (e) {}
  }
})();

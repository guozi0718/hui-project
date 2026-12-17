/* 代理商端二期：结算明细与德育积分卡联动补丁（wallet-phase2-patch.js）
   1. 严格保持「提现申请」页面原本样式与交互（不注入钱包充值/收支明细按钮，不篡改原有 KPI 卡片与表单文案）；
   2. 严格保持「结算明细」页面原本框架、UI 设计风格、8 列列表字段及抽屉详情可用字段，并汇入德育积分卡两类场景记录：
      - 代理商对学校的积分卡付款记录（变动类型：积分卡付款，−¥...）
      - 代理商对学校的积分卡付款后申请退款，以及退款申请成功与失败（变动类型：积分卡退款申请 ¥0.00 / 积分卡退款退回 +¥... / 积分卡退款失败 ¥0.00）；
   3. 将纯智能校徽已入账净额与退款预留金同步至 zxh_phase2_badge_settle_snapshot_v1，供「钱包管理」同源核算。
*/
(function () {
  'use strict';

  var BADGE_SYNC_KEY = 'zxh_phase2_badge_settle_snapshot_v1';
  var AGENT_BIZ_KEY = 'zxh_phase2_agent_moral_wallet_v4';
  var WALLET_DELTA_KEY = 'zxh_phase2_wallet_net_delta_v4';

  var T_MC_ORDER = {
    '待生产': 'tag-blue',
    '生产中': 'tag-purple',
    '已发货': 'tag-cyan',
    '已寄出': 'tag-cyan',
    '已收货': 'tag-on',
    '已到校': 'tag-cyan',
    '已完成': 'tag-on',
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

  var MERGE_RANK = {
    '办理入账': 0,
    '退款扣减': 1,
    '积分卡付款': 2,
    '积分卡退款申请': 3,
    '积分卡退款失败': 4,
    '积分卡退款退回': 5,
    '提现退回': 6,
    '提现申请扣除': 7,
    '结清退还': 8,
    '代理商补缴': 8,
    '平台核销': 8
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getAgentId() {
    return (typeof ME !== 'undefined' && ME && ME.agent) ? ME.agent : 'AG01';
  }

  function getReserveCents() {
    return typeof agReserve === 'function' ? agReserve(getAgentId()) : 200000;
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

  // 1. 补齐二期新增操作日志标签样式
  if (typeof T_AGLOG === 'object' && T_AGLOG) {
    Object.assign(T_AGLOG, {
      '产品与价格': 'tag-blue',
      '德育积分卡套餐': 'tag-purple',
      '模拟学校提单': 'tag-on',
      '钱包充值': 'tag-on',
      '撤回充值申请': 'tag-off'
    });
  }
  if (typeof LG_RANK === 'object' && LG_RANK) {
    Object.assign(LG_RANK, {
      '积分卡付款': 2,
      '积分卡退款申请': 3,
      '积分卡退款失败': 4,
      '积分卡退款退回': 5
    });
  }

  // 2. 读取德育积分卡同源数据（优先使用 MCAgentData.loadState，确保首次直接访问结算明细也有完整种子与最新持久化记录）
  function loadMoralCardState() {
    try {
      if (window.MCAgentData && typeof window.MCAgentData.loadState === 'function') {
        return window.MCAgentData.loadState();
      }
      var raw = localStorage.getItem(AGENT_BIZ_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { schools: [], orders: [], refunds: [], refundApplies: [] };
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
    var postageCents = Math.round(Number(ord.postagePaidAmount || 0) * 100);
    return {
      freeQty: freeQty,
      paidQty: paidQty,
      totalQty: freeQty + paidQty,
      refundQty: refundQty,
      totalCents: totalCents + postageCents,
      freeCents: freeCents,
      paidCents: paidCents + postageCents,
      cardsPaidCents: paidCents,
      postageCents: postageCents,
      refundedCents: refundedCents,
      styleSummary: styles.join('、')
    };
  }

  function syncSettleSchoolCombo(st) {
    if (typeof CB_CFG !== 'object' || !CB_CFG || !CB_CFG['sl-sc']) return;
    var seen = {};
    var opts = [];
    function addName(n) {
      if (!n || seen[n]) return;
      seen[n] = true;
      opts.push({ v: n, n: n });
    }
    if (typeof MY_ST_SCHOOLS !== 'undefined' && Array.isArray(MY_ST_SCHOOLS)) {
      MY_ST_SCHOOLS.forEach(addName);
    }
    (st.schools || []).forEach(function (s) { addName(s && s.name); });
    (st.orders || []).forEach(function (o) { addName(o && o.schoolName); });
    CB_CFG['sl-sc'].opts = opts;
  }

  var origSettleLedger = window.settleLedger;

  // 3. 将纯智能校徽已入账分润净额（不含德育积分卡扣减）写入共享快照，供「钱包管理」精确对账不重扣
  function syncBadgeSettleSnapshot(wdsList) {
    if (typeof origSettleLedger !== 'function') return;
    try {
      var agId = getAgentId();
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

  // 4. 扩展 settleLedger：保留全部既有校徽入账/退款扣减/提现/结清流水，并汇入德育积分卡付款及退款申请（申请中、申请成功退回、申请失败驳回）
  if (typeof origSettleLedger === 'function') {
    window.settleLedger = function (agent, wds) {
      var baseRows = origSettleLedger(agent, wds).map(function (r) {
        return Object.assign({}, r);
      });
      if (agent !== getAgentId()) return baseRows;

      var st = loadMoralCardState();
      syncSettleSchoolCombo(st);

      var mcRows = [];

      // (a) 场景 2：代理商对学校的积分卡付款记录（积分卡付款，−¥...）
      (st.orders || []).forEach(function (ord) {
        if (!ord || !ord.walletPaid) return;
        var m = calcMcOrderSums(ord);
        if (m.paidCents <= 0) return;
        var cardNames = (ord.items || []).map(function (it) { return it.cardName; }).filter(Boolean).join('、');
        mcRows.push({
          agent: agent,
          t: String(ord.payTime || ord.submitTime || ''),
          type: '积分卡付款',
          amt: -m.paidCents,
          sc: ord.schoolName || '—',
          stu: '—',
          orderNo: ord.orderNo,
          mcKind: 'pay',
          note: '德育积分卡付款，付费 ' + m.paidQty + ' 张' + (m.freeQty > 0 ? '（赠送 ' + m.freeQty + ' 张）' : '') + (m.postageCents > 0 ? ' · 含固定邮费 ' + formatCents(m.postageCents) : '') + (cardNames ? ' · ' + cardNames : '')
        });
      });

      // (b) 场景 1-A & 1-C：代理商对学校的积分卡付款后申请退款（积分卡退款申请）以及退款申请失败（积分卡退款失败）
      (st.refundApplies || []).forEach(function (a) {
        if (!a || !a.applyNo) return;
        var applyCents = Math.round(Number(a.refundAmount || 0) * 100);
        var stBadge = mkTag(a.status, T_MC_RA) +
          (a.status === '已撤回' && a.withdrawTime ? '<span class="sub2" style="display:inline;margin-left:6px">' + esc(a.withdrawTime.slice(0, 16)) + ' 撤回</span>' : '');
        mcRows.push({
          agent: agent,
          t: String(a.applyTime || ''),
          type: '积分卡退款申请',
          amt: 0,
          sc: a.schoolName || '—',
          stu: '—',
          orderNo: a.orderNo,
          raNo: a.applyNo,
          mcKind: 'apply',
          note: '提交积分卡退款申请，退卡 ' + Number(a.applyQty || 0) + ' 张 · ' + (a.cardName || a.modelName || '德育积分卡') + '，申请金额 ' + formatCents(applyCents),
          mcStHtml: stBadge
        });

        if (a.status === '已驳回') {
          mcRows.push({
            agent: agent,
            t: String(a.auditTime || a.applyTime || ''),
            type: '积分卡退款失败',
            amt: 0,
            sc: a.schoolName || '—',
            stu: '—',
            orderNo: a.orderNo,
            raNo: a.applyNo,
            mcKind: 'fail',
            note: '积分卡退款申请失败（申请金额 ' + formatCents(applyCents) + '），驳回原因：' + (a.auditRemark || '不符合退款条件'),
            mcStHtml: mkTag('已驳回', T_MC_RA)
          });
        }
      });

      // (c) 场景 1-B：积分卡退款申请成功（审核通过退回款项）及订单取消退款退回（积分卡退款退回，+¥...）
      (st.refunds || []).forEach(function (r) {
        if (!r || !r.refundNo) return;
        var rfCents = Math.round(Number(r.refundAmount || 0) * 100);
        if (rfCents <= 0) return;
        var isFromApply = !!r.applyNo;
        var noteTxt = isFromApply
          ? '积分卡退款申请成功（申请单 ' + r.applyNo + '），退卡 ' + Number(r.refundQty || 0) + ' 张，渠道货款退回结算余额'
          : ((/运管/.test(r.refundType) ? '平台收货前取消订单' : '代理商未生产取消办理') + '，退卡 ' + Number(r.refundQty || 0) + ' 张，渠道货款退回结算余额');
        mcRows.push({
          agent: agent,
          t: String(r.okAt || r.createdAt || ''),
          type: '积分卡退款退回',
          amt: rfCents,
          sc: r.schoolName || '—',
          stu: '—',
          orderNo: r.orderNo,
          rfNo: r.refundNo,
          raNo: r.applyNo || '',
          mcKind: 'refund',
          note: noteTxt,
          mcStHtml: mkTag('退款成功', T_MC_RF)
        });
      });

      var all = baseRows.concat(mcRows);
      all.sort(function (a, b) {
        if (a.t < b.t) return -1;
        if (a.t > b.t) return 1;
        var ra = MERGE_RANK[a.type] != null ? MERGE_RANK[a.type] : 5;
        var rb = MERGE_RANK[b.type] != null ? MERGE_RANK[b.type] : 5;
        return ra - rb;
      });

      var bal = 0;
      all.forEach(function (x) {
        bal += x.amt;
        x.bal = bal;
        x.no = x.t + '|' + x.type + '|' + (x.rfNo || x.raNo || x.orderNo || x.wdNo || x.termNo || '');
      });
      return all;
    };
  }

  // 5. 结算明细操作列按钮渲染与三类原生抽屉详情（严格复用当前系统已有详情可用字段）
  window.slMcOpHtml = function (x) {
    if (x.mcKind === 'apply' || x.mcKind === 'fail') {
      return '<button class="act row-main" onclick="openMcRaD(\'' + esc(x.raNo) + '\')">详情</button>';
    }
    if (x.mcKind === 'refund') {
      return '<button class="act row-main" onclick="openMcRefundD(\'' + esc(x.rfNo) + '\')">详情</button>';
    }
    return '<button class="act row-main" onclick="openMcOrderD(\'' + esc(x.orderNo) + '\')">详情</button>';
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

  // (1) 积分卡付款 -> 办理记录详情抽屉（复用办理记录详情可用字段：基本信息、金额、积分卡明细、支付、生产与物流、关联退款申请/退款单）
  window.openMcOrderD = function (orderNo) {
    var st = loadMoralCardState();
    var ord = (st.orders || []).find(function (o) { return o.orderNo === orderNo; });
    if (!ord || typeof openDrawer !== 'function') return;
    var m = calcMcOrderSums(ord);
    var ras = (st.refundApplies || []).filter(function (a) { return a.orderNo === orderNo; });
    var rfs = (st.refunds || []).filter(function (r) { return r.orderNo === orderNo; });

    var h = '<div class="sec-t" style="margin-top:0">基本信息</div>' +
      mkKv('办理记录编号', '<span class="mono">' + esc(ord.orderNo) + '</span>' + mkCp(ord.orderNo)) +
      mkKv('学校', esc(ord.schoolName)) +
      mkKv('款式 / 数量', esc(m.styleSummary)) +
      mkKv('记录状态', mkTag(ord.status, T_MC_ORDER));

    h += '<div class="sec-t">金额</div>' +
      mkKv('商品总价', formatCents(m.totalCents)) +
      mkKv('免费抵扣金额', m.freeCents > 0 ? formatCents(m.freeCents) + '（赠送 ' + m.freeQty + ' 张）' : formatCents(0)) +
      mkKv('应付金额', formatCents(m.paidCents)) +
      mkKv('实付金额', formatCents(m.paidCents)) +
      (m.refundedCents > 0 ? mkKv('已退款金额', formatCents(m.refundedCents) + '<span class="sub2" style="display:inline;margin-left:6px">退款成功 ' + m.refundQty + ' 张</span>') : '');

    h += '<div class="sec-t">积分卡明细 <span class="sub">共 ' + m.totalQty + ' 张</span></div>' +
      '<table class="sub-table"><thead><tr><th>产品类别</th><th>款式</th><th>点评卡名称</th><th>赠送 / 付费</th><th>单价</th><th>实付金额</th></tr></thead><tbody>' +
      (ord.items || []).map(function (it) {
        var fq = Number(it.freeQty || 0), pq = Number(it.paidQty || 0);
        var uCents = Math.round(Number(it.unitPrice || 0) * 100);
        return '<tr><td>' + esc(it.category) + '</td><td>' + esc(it.modelName) + '</td><td>' + esc(it.cardName) + '</td>' +
          '<td>' + fq + ' / ' + pq + ' 张</td><td class="amt">' + formatCents(uCents) + '</td><td class="amt">' + formatCents(pq * uCents) + '</td></tr>';
      }).join('') +
      '</tbody></table>';

    h += '<div class="sec-t">支付</div>' +
      mkKv('支付单编号', ord.walletTxNo ? '<span class="mono">' + esc(ord.walletTxNo) + '</span>' + mkCp(ord.walletTxNo) : '—') +
      mkKv('支付成功时间', esc(ord.submitTime || '—'));

    if (ord.batchNo || ord.trackingNo) {
      h += '<div class="sec-t">生产与物流</div>' +
        mkKv('生产批次号', ord.batchNo ? '<span class="mono">' + esc(ord.batchNo) + '</span>' : '—') +
        mkKv('提交生产时间', esc(ord.confirmTime || '—')) +
        (ord.trackingNo ? mkKv('物流单编号', esc((ord.carrier ? ord.carrier + ' · ' : '') + ord.trackingNo)) : '') +
        (ord.shipTime ? mkKv('发货时间', esc(ord.shipTime)) : '') +
        (ord.recvTime ? mkKv('到校时间', esc(ord.recvTime)) : '');
    }

    if (ord.cancelTime) {
      h += '<div class="sec-t">取消</div>' +
        mkKv('取消时间', esc(ord.cancelTime)) +
        mkKv('取消类型', ord.cancelActor === 'OPS' ? '平台取消' : '代理商取消');
    }

    if (ras.length) {
      h += '<div class="sec-t">退款申请</div>' +
        ras.map(function (a) {
          var ac = Math.round(Number(a.refundAmount || 0) * 100);
          return mkKv(mkTag(a.status, T_MC_RA),
            '<button class="act" onclick="openMcRaD(\'' + esc(a.applyNo) + '\')"><span class="mono">' + esc(a.applyNo) + '</span></button>' +
            '<div class="sub2"><span class="amt">' + formatCents(ac) + '</span> · ' + Number(a.applyQty || 0) + ' 张 · 申请 ' + esc((a.applyTime || '').slice(0, 16)) + '</div>');
        }).join('');
    }

    if (rfs.length) {
      h += '<div class="sec-t">关联退款单</div>' +
        rfs.map(function (r) {
          var rc = Math.round(Number(r.refundAmount || 0) * 100);
          return mkKv(esc(r.refundType || '退款单'),
            '<button class="act" onclick="openMcRefundD(\'' + esc(r.refundNo) + '\')"><span class="mono">' + esc(r.refundNo) + '</span></button>' +
            '<div class="sub2">' + mkTag('退款成功', T_MC_RF) + ' <span class="amt">' + formatCents(rc) + '</span> · 发起 ' + esc((r.createdAt || '').slice(0, 16)) + '</div>');
        }).join('');
    }

    var foot = '<button class="btn" onclick="jumpToMcOrderDetail(\'' + esc(ord.orderNo) + '\')">前往办理明细查看</button>';
    openDrawer('办理记录', mkTag(ord.status, T_MC_ORDER), h, foot);
  };

  // (2) 积分卡退款申请 / 积分卡退款失败 -> 退款申请详情抽屉（对齐 openRaA 可用字段）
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
      mkKv('申请人', esc(a.applicant || '林晓雨（ag_lin）')) +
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

    h += '<div class="sec-t">申请退款积分卡 <span class="sub">共 ' + Number(a.applyQty || 0) + ' 张</span></div>' +
      '<table class="sub-table"><thead><tr><th>产品类别</th><th>款式</th><th>点评卡名称</th><th>单价</th><th>申请张数</th><th>申请金额</th></tr></thead><tbody>' +
      '<tr><td>' + esc(a.category) + '</td><td>' + esc(a.modelName) + '</td><td>' + esc(a.cardName) + '</td>' +
      '<td class="amt">' + formatCents(unitCents) + '</td><td>' + Number(a.applyQty || 0) + ' 张</td><td class="amt">' + formatCents(applyCents) + '</td></tr>' +
      '</tbody></table>';

    var canWd = a.status === '待审核' && (typeof opCan !== 'function' || opCan('rqWithdraw'));
    var foot = canWd ? '<button class="btn" onclick="withdrawMcRaFromSettle(\'' + esc(a.applyNo) + '\')">撤回申请</button>' : '';
    openDrawer('退款申请', mkTag(a.status, T_MC_RA), h, foot);
  };

  window.withdrawMcRaFromSettle = function (applyNo) {
    if (typeof confirmBox !== 'function') return;
    confirmBox('撤回退款申请', '撤回后该笔积分卡退款申请将不再等待审核，可重新提交申请。', '确认撤回', false, function () {
      var st = loadMoralCardState();
      var a = (st.refundApplies || []).find(function (x) { return x.applyNo === applyNo; });
      if (!a || a.status !== '待审核') {
        if (typeof closeModal === 'function') closeModal();
        if (typeof toast === 'function') toast('该申请状态已更新，无法撤回');
        if (typeof window.renderSettle === 'function') window.renderSettle();
        return;
      }
      a.status = '已撤回';
      a.withdrawTime = window.MCAgentData && typeof window.MCAgentData.nowStr === 'function'
        ? window.MCAgentData.nowStr()
        : new Date().toISOString().slice(0, 19).replace('T', ' ');
      if (window.MCAgentData && typeof window.MCAgentData.saveState === 'function') {
        window.MCAgentData.saveState(st);
        if (typeof window.MCAgentData.pushAgentOpLog === 'function') {
          window.MCAgentData.pushAgentOpLog('撤回退款申请', a.applyNo, '撤回德育积分卡退款申请 ' + a.applyNo + '（关联记录 ' + a.orderNo + '）');
        }
      } else {
        try { localStorage.setItem(AGENT_BIZ_KEY, JSON.stringify(st)); } catch (e) {}
      }
      if (typeof closeModal === 'function') closeModal();
      if (typeof window.renderSettle === 'function') window.renderSettle();
      if (typeof window.renderWds === 'function') window.renderWds();
      window.openMcRaD(applyNo);
      if (typeof toast === 'function') toast('已撤回退款申请');
    });
  };

  // (3) 积分卡退款退回 -> 退款单详情抽屉（对齐 openRefundA 可用字段）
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

    var initiatorHtml = r.applyNo
      ? '代理商申请（<button class="act" onclick="openMcRaD(\'' + esc(r.applyNo) + '\')"><span class="mono">' + esc(r.applyNo) + '</span></button>）'
      : (/代理商/.test(r.refundType || '') ? '代理商 · ' + esc(r.operator || '林晓雨') : '平台运营');

    var h = mkKv('退款单编号', '<span class="mono">' + esc(r.refundNo) + '</span>' + mkCp(r.refundNo)) +
      mkKv('办理记录编号', '<button class="act" onclick="openMcOrderD(\'' + esc(r.orderNo) + '\')"><span class="mono">' + esc(r.orderNo) + '</span></button>') +
      mkKv('学校', esc(r.schoolName)) +
      mkKv('退款金额', formatCents(rfCents)) +
      mkKv('退款类型', esc(r.refundType || '代理商部分')) +
      mkKv('发起方', initiatorHtml) +
      mkKv('退款说明', esc(r.reason || '—')) +
      mkKv('退款状态', mkTag('退款成功', T_MC_RF)) +
      mkKv('发起时间', esc(r.createdAt || '—')) +
      mkKv('退款成功时间', esc(r.okAt || r.createdAt || '—'));

    h += '<div class="sec-t">退款积分卡明细 <span class="sub">共 ' + Number(r.refundQty || 0) + ' 张</span></div>' +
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

  // 6. 包装 renderSettle / renderWds / switchPage，确保跨页切换或 storage 更新时即时刷新
  var origRenderSettle = window.renderSettle;
  if (typeof origRenderSettle === 'function') {
    window.renderSettle = function () {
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
      if (pg === 'withdraw' && typeof window.renderWds === 'function') {
        window.renderWds();
      }
      return res;
    };
  }

  // 7. 保留结算明细原有演示说明，补充德育积分卡付款与退款申请记录口径（提现申请演示说明保持原貌不动）
  if (typeof demoInfo === 'object' && demoInfo && demoInfo.settle && typeof demoInfo.settle.d === 'string') {
    if (demoInfo.settle.d.indexOf('【二期新增：德育积分卡付款与退款申请记录】') === -1) {
      demoInfo.settle.d += '\n【二期新增：德育积分卡付款与退款申请记录】\n在保持本页原有框架、列表字段与详情抽屉可用字段的基础上，汇入代理商名下合作学校德育积分卡的资金与退款申请流转记录：\n· 积分卡付款（−）：代理商为合作学校德育积分卡定制单支付渠道货款时按实付金额从结算余额扣除，点击「详情」查看该笔德育积分卡办理记录明细；\n· 积分卡退款申请（¥0.00）：代理商对已付款积分卡提交售后退款申请时生成记录，说明列展示当前申请状态（待审核 / 已通过 / 已驳回 / 已撤回），点击「详情」查看退款申请详情；\n· 积分卡退款退回（+）：退款申请经平台审核通过（或收货前取消订单）退款成功时，渠道货款退回结算余额，点击「详情」查看退款单详情；\n· 积分卡退款失败（¥0.00）：退款申请被平台审核驳回时生成记录并展示驳回原因，结算余额不变。';
    }
  }

  window.addEventListener('storage', function (e) {
    if (!e.key || e.key === AGENT_BIZ_KEY || e.key === WALLET_DELTA_KEY) {
      if (typeof window.wdLoad === 'function') window.wdLoad();
      if (typeof window.renderSettle === 'function') window.renderSettle();
      if (typeof window.renderWds === 'function') window.renderWds();
      if (window.WF && typeof window.wfCalc === 'function') window.wfCalc();
    }
  });

  syncBadgeSettleSnapshot();
  if (typeof window.renderSettle === 'function') {
    try { window.renderSettle(); } catch (e) {}
  }
  if (typeof window.renderWds === 'function') {
    try { window.renderWds(); } catch (e) {}
  }
})();

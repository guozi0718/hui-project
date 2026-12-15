/* 代理商端二期：提现申请与钱包管理统一资金池补丁（wallet-phase2-patch.js）
   1. 将智能校徽已入账净额（grossYuan）与退款预留金（reserveYuan）实时同步至 zxh_phase2_badge_settle_snapshot_v1，供「财务管理 → 钱包管理」与「德育积分卡」读取；
   2. 读取 zxh_phase2_wallet_delta_v1（或 zxh_phase2_agent_moral_wallet_v1），将「钱包充值 + 积分卡退款退回 − 积分卡采购消费」并入「提现申请」统一可用资金池；
   3. 在「提现申请」页右上角新增「＋ 钱包充值」（直达双通道充值弹窗）与「钱包收支明细」入口，保持演示说明完整保留并补充二期统一资金池说明。
*/
(function () {
  'use strict';

  var BADGE_SYNC_KEY = 'zxh_phase2_badge_settle_snapshot_v1';
  var WALLET_DELTA_KEY = 'zxh_phase2_wallet_delta_v1';
  var AGENT_BIZ_KEY = 'zxh_phase2_agent_moral_wallet_v1';

  // 与 moral-card/assets/mc-agent-data.js 初始种子完全对齐（充值 8000 + 退款退回 432 - 采购消费 8028 = +404.00 元 = +40400 分）
  var SEED_WALLET_DELTA = {
    rechargeTotal: 8000.00,
    consumeTotal: 8028.00,
    refundBackTotal: 432.00,
    walletNetDeltaYuan: 404.00,
    walletNetDeltaCents: 40400
  };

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

  // 1. 补齐二期新增操作日志标签样式与操作类型筛选候选（注意 T_AGLOG / AG_LOG_TYPES 为顶层 const 词法绑定）
  if (typeof T_AGLOG === 'object' && T_AGLOG) {
    Object.assign(T_AGLOG, {
      '产品与价格': 'tag-blue',
      '德育积分卡套餐': 'tag-purple',
      '钱包充值': 'tag-on',
      '撤回充值申请': 'tag-off'
    });
  }
  if (typeof CB_CFG === 'object' && CB_CFG && CB_CFG['lg-tp'] && typeof logTypeOpts === 'function' && typeof AG_LOG_TYPES !== 'undefined') {
    CB_CFG['lg-tp'].opts = logTypeOpts(AG_LOG_TYPES);
  }

  // 2. 读取钱包充值与德育积分卡采购消费净变动额
  function readWalletDelta() {
    try {
      var raw = localStorage.getItem(WALLET_DELTA_KEY);
      if (raw) {
        var d = JSON.parse(raw);
        if (d && Number.isFinite(Number(d.walletNetDeltaCents))) {
          return {
            rechargeTotal: Number(d.rechargeTotal || 0),
            consumeTotal: Number(d.consumeTotal || 0),
            refundBackTotal: Number(d.refundBackTotal || 0),
            walletNetDeltaYuan: Number(d.walletNetDeltaYuan || 0),
            walletNetDeltaCents: Math.round(Number(d.walletNetDeltaCents))
          };
        }
      }
    } catch (e) {}

    try {
      var bizRaw = localStorage.getItem(AGENT_BIZ_KEY);
      if (bizRaw) {
        var st = JSON.parse(bizRaw);
        if (st && Array.isArray(st.walletTxns)) {
          var rc = 0, cs = 0, rf = 0;
          st.walletTxns.forEach(function (t) {
            var a = Number(t.amount || 0);
            if (t.type === '充值') rc += a;
            else if (t.type === '消费') cs += Math.abs(a);
            else if (t.type === '退款退回') rf += a;
          });
          var netY = Number((rc + rf - cs).toFixed(2));
          return {
            rechargeTotal: Number(rc.toFixed(2)),
            consumeTotal: Number(cs.toFixed(2)),
            refundBackTotal: Number(rf.toFixed(2)),
            walletNetDeltaYuan: netY,
            walletNetDeltaCents: Math.round(netY * 100)
          };
        }
      }
    } catch (e) {}

    return Object.assign({}, SEED_WALLET_DELTA);
  }

  var origWdBal = window.wdBal;
  var origWdAvail = window.wdAvail;

  // 3. 将智能校徽已入账分润净额（扣除提现前）与预留金写入共享快照，保持与钱包管理页 100% 同步
  function syncBadgeSettleSnapshot(list) {
    if (typeof origWdBal !== 'function') return;
    try {
      var agId = getAgentId();
      var wds = (list || window.WDS || []).filter(function (r) {
        return (r.agent || 'AG01') === agId && ['待审核', '待打款', '已打款'].includes(r.st);
      });
      var cutCents = wds.reduce(function (s, r) { return s + (typeof wdCut === 'function' ? wdCut(r) : 0); }, 0);
      var balAfterWdCents = origWdBal('智能校徽', list || window.WDS);
      var grossCents = balAfterWdCents + cutCents;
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

  // 4. 统一资金池可提现/可用余额 = max(0, 校徽结算余额 + 钱包充值 + 积分卡退款退回 - 积分卡消费 - 退款预留金)
  if (typeof origWdAvail === 'function' && typeof origWdBal === 'function') {
    window.wdAvail = function (tp, list) {
      if (tp !== '智能校徽') return origWdAvail(tp, list);
      var badgeBalCents = origWdBal(tp, list);
      var delta = readWalletDelta();
      var unifiedBookCents = badgeBalCents + delta.walletNetDeltaCents;
      return Math.max(0, unifiedBookCents - getReserveCents());
    };
  }

  // 5. 跨子应用跳转至「财务管理 → 钱包管理」或直接拉起充值弹窗
  window.goAgentWallet = function (openRecharge) {
    var params = openRecharge ? { openRecharge: '1' } : {};
    try {
      if (window.parent && window.parent !== window && window.parent.UnifiedShell && typeof window.parent.UnifiedShell.navigate === 'function') {
        window.parent.UnifiedShell.navigate('walletMgmt', params);
        return;
      }
    } catch (e) {}
    location.href = '../moral-card/index.html?target=walletMgmt' + (openRecharge ? '&openRecharge=1' : '');
  };

  function ensureWithdrawRechargeActions() {
    if (!document.getElementById('wd-phase2-head-style')) {
      var st = document.createElement('style');
      st.id = 'wd-phase2-head-style';
      st.textContent = 'body.zxh-embed #page-withdraw .page-head { padding-right: 112px !important; } body.zxh-embed .drawer-hd { padding-right: 120px !important; }';
      document.head.appendChild(st);
    }
    var actBox = document.querySelector('#page-withdraw .page-head .ph-actions');
    if (!actBox || document.getElementById('wd-go-recharge')) return;

    var btnWallet = document.createElement('button');
    btnWallet.type = 'button';
    btnWallet.className = 'btn';
    btnWallet.id = 'wd-go-wallet';
    btnWallet.textContent = '钱包收支明细';
    btnWallet.onclick = function () { window.goAgentWallet(false); };

    var btnRecharge = document.createElement('button');
    btnRecharge.type = 'button';
    btnRecharge.className = 'btn';
    btnRecharge.id = 'wd-go-recharge';
    btnRecharge.style.cssText = 'border-color:#2f6bff;color:#2f6bff;background:#eef5ff;font-weight:600';
    btnRecharge.textContent = '＋ 钱包充值';
    btnRecharge.onclick = function () { window.goAgentWallet(true); };

    actBox.insertBefore(btnWallet, actBox.firstChild);
    actBox.insertBefore(btnRecharge, actBox.firstChild);
  }

  // 6. 包装 renderWds / renderSettle / openWd / switchPage，保持统一资金池指标实时刷新
  var origRenderSettle = window.renderSettle;
  if (typeof origRenderSettle === 'function') {
    window.renderSettle = function () {
      var res = origRenderSettle.apply(this, arguments);
      syncBadgeSettleSnapshot();
      return res;
    };
  }

  var origRenderWds = window.renderWds;
  if (typeof origRenderWds === 'function') {
    window.renderWds = function () {
      ensureWithdrawRechargeActions();
      syncBadgeSettleSnapshot();
      var res = origRenderWds.apply(this, arguments);
      try {
        var kpis = document.getElementById('wd-kpis');
        var firstCard = kpis && kpis.firstElementChild;
        if (firstCard && typeof origWdBal === 'function') {
          var badgeBal = origWdBal('智能校徽');
          var rs = getReserveCents();
          var badgeAvail = Math.max(0, badgeBal - rs);
          var delta = readWalletDelta();
          var lblNode = firstCard.querySelector('.kpi-label');
          if (lblNode && lblNode.lastChild) {
            lblNode.lastChild.nodeValue = '钱包可用余额（可提现 / 可购卡）';
          }
          var subNode = firstCard.querySelector('.kpi-sub');
          if (subNode) {
            var netSign = delta.walletNetDeltaCents >= 0 ? '＋' : '−';
            subNode.innerHTML =
              '校徽可提现 ' + formatCents(badgeAvail) +
              ' ' + netSign + ' 钱包充消净额 ' + formatCents(Math.abs(delta.walletNetDeltaCents)) +
              '（充值 ¥' + delta.rechargeTotal.toFixed(2) +
              ' / 购卡消费 ¥' + delta.consumeTotal.toFixed(2) +
              (delta.refundBackTotal > 0 ? ' / 退回 ¥' + delta.refundBackTotal.toFixed(2) : '') + '）';
          }
        }
      } catch (e) {}
      return res;
    };
  }

  var origOpenWd = window.openWd;
  if (typeof origOpenWd === 'function') {
    window.openWd = function () {
      var res = origOpenWd.apply(this, arguments);
      try {
        var tipsOl = document.querySelector('#mwdf-bd .wd-tips ol');
        if (tipsOl && tipsOl.children[1]) {
          tipsOl.children[1].innerHTML =
            '可提现金额（统一钱包可用余额）= 校徽结算余额 + 钱包充值 + 积分卡退款退回 − 积分卡采购消费 − 退款预留金 ' +
            formatCents(getReserveCents()) + '；德育积分卡采购余额不足时可点击右上角「＋ 钱包充值」补足。';
        }
      } catch (e) {}
      return res;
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

  // 7. 保留原有演示说明并补充二期统一资金池与充值入口说明
  if (typeof demoInfo === 'object' && demoInfo && demoInfo.withdraw && typeof demoInfo.withdraw.d === 'string') {
    if (demoInfo.withdraw.d.indexOf('【二期统一钱包资金池与充值入口】') === -1) {
      demoInfo.withdraw.d += '\n【二期统一钱包资金池与充值入口】\n代理商钱包与本页可提现余额共用同一资金池（钱包可用余额 = 校徽结算余额 − 退款预留金 + 钱包充值 + 德育积分卡退款退回 − 德育积分卡采购消费）。采购德育积分卡时直接从该可用余额扣款；余额不足时可点击本页右上角「＋ 钱包充值」前往「财务管理 → 钱包管理」通过线上企业网银对公直连支付或线下对公打款上传回单审核充值。';
    }
  }

  window.addEventListener('storage', function (e) {
    if (!e.key || e.key === WALLET_DELTA_KEY || e.key === AGENT_BIZ_KEY) {
      if (typeof window.wdLoad === 'function') window.wdLoad();
      if (typeof window.renderWds === 'function') window.renderWds();
      if (window.WF && typeof window.wfCalc === 'function') window.wfCalc();
    }
  });

  if (typeof window.wdLoad === 'function') {
    try { window.wdLoad(); } catch (e) {}
  }
  ensureWithdrawRechargeActions();
  syncBadgeSettleSnapshot();
  if (typeof window.renderWds === 'function') {
    try { window.renderWds(); } catch (e) {}
  }
})();

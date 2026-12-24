/* 运营后台 · 财务结算 › 交易对账 双账本无损扩展：
 * 页签 1：智能校徽交易对账（默认激活，100% 保持原日汇总与对账明细原状不变）
 * 页签 2：代理商钱包充值对账（对账汇总 / 交易明细 / 差异复核 三子页签 + 按原单补记三路共享幂等锁）
 */
(function () {
  'use strict';
  if (window.__ZXH_WALLET_RECON_ADDON__) return;
  window.__ZXH_WALLET_RECON_ADDON__ = true;

  var Hub = window.ZXHMoralCrossHub;
  var BIZ_KEY = 'zxh_phase2_moral_card_biz_v7';
  var AGENT_BIZ_KEY = 'zxh_phase2_agent_moral_wallet_v4';
  var LIVE_LOG_KEY = 'zxh-ops-live-logs-v1';
  var ROLE_PERM_KEY = 'zxh_ops_active_role_perms_v5';

  var state = {
    ledger: 'badge', // 'badge' | 'wallet'
    subTab: 'detail', // 'summary' | 'detail' | 'diff'
    payOrderNo: '',
    channelNo: '',
    bankSerial: '',
    wlNo: '',
    agentKeyword: '',
    diffType: '全部',
    pageSize: 10,
    page: 1
  };

  var DIFF_LABELS = {
    NORMAL: '相符',
    PENDING: '待支付',
    BANK_OK_UNCREDITED: '银行成功未入账',
    BANK_MISSING: '银行无记录',
    AMOUNT_MISMATCH: '金额不一致',
    DUP_BANK_SERIAL: '重复银行流水',
    PAID_AFTER_CLOSED: '关单后到账',
    MISSING_WP: '未找到原支付单'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtMoney(n) {
    var v = Number(n);
    if (!Number.isFinite(v)) return '--';
    return '¥' + v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function hasRepairPerm() {
    try {
      var raw = JSON.parse(localStorage.getItem(ROLE_PERM_KEY) || 'null');
      if (raw && Array.isArray(raw.perms)) {
        return raw.perms.indexOf('财务结算/对账管理/按原单补记') >= 0;
      }
      var u = JSON.parse(sessionStorage.getItem('zxh_ops_user') || 'null');
      if (u && u.roleName && u.roleName !== '全部权限' && u.roleName !== '财务') {
        return false;
      }
    } catch (e) {}
    return true;
  }

  function currentOpsOperator() {
    try {
      var u = JSON.parse(sessionStorage.getItem('zxh_ops_user') || 'null');
      if (u && (u.name || u.username)) return u.name || u.username;
    } catch (e) {}
    return '范越';
  }

  function ensureWalletReconSeeds() {
    if (!Hub) return;
    var fin = Hub.readFinHub();
    if (fin.__reconSeededV5 && fin.wpList.length >= 6) return;
    var seeds = [
      {
        payOrderNo: 'WP2026122009150101',
        channelOrderNo: 'CH20261220091501881',
        bankSerial: 'B2B202612200915019901',
        agentId: 'agent-hangzhou-approved-demo',
        agentName: '杭州启航教育',
        payerName: '杭州启航教育科技有限公司',
        bankName: '招商银行企业网银',
        amount: 8000.00,
        bankAmount: 8000.00,
        status: '支付成功',
        bankStatus: '银行成功',
        reconDiffType: 'NORMAL',
        creditedWlNo: 'WL20261220091502101',
        creditSource: 'CALLBACK',
        createdAt: '2026-12-20 09:14:20',
        paidAt: '2026-12-20 09:15:02',
        operator: '张建国'
      },
      {
        payOrderNo: 'WP2026122110200202',
        channelOrderNo: 'CH20261221102002772',
        bankSerial: 'B2B202612211020053312',
        agentId: 'agent-hangzhou-approved-demo',
        agentName: '杭州启航教育',
        payerName: '杭州启航教育科技有限公司',
        bankName: '工商银行企业网银',
        amount: 1500.00,
        bankAmount: 1500.00,
        status: '待支付',
        bankStatus: '银行成功',
        reconDiffType: 'BANK_OK_UNCREDITED',
        creditedWlNo: '',
        creditSource: '',
        createdAt: '2026-12-21 10:19:10',
        paidAt: '2026-12-21 10:20:05',
        operator: '张建国'
      },
      {
        payOrderNo: 'WP2026122111050303',
        channelOrderNo: 'CH20261221110503410',
        bankSerial: '',
        agentId: 'agent-ningbo-yunqi',
        agentName: '宁波云启教育',
        payerName: '宁波云启教育科技有限公司',
        bankName: '建设银行企业网银',
        amount: 2000.00,
        bankAmount: null,
        status: '待支付',
        bankStatus: '无记录',
        reconDiffType: 'BANK_MISSING',
        creditedWlNo: '',
        creditSource: '',
        createdAt: '2026-12-21 11:05:12',
        paidAt: '',
        operator: '林志远'
      },
      {
        payOrderNo: 'WP2026122113400404',
        channelOrderNo: 'CH20261221134004519',
        bankSerial: 'B2B202612211341008823',
        agentId: 'agent-hangzhou-approved-demo',
        agentName: '杭州启航教育',
        payerName: '杭州启航教育科技有限公司',
        bankName: '招商银行企业网银',
        amount: 3000.00,
        bankAmount: 2980.00,
        status: '待支付',
        bankStatus: '银行成功',
        reconDiffType: 'AMOUNT_MISMATCH',
        creditedWlNo: '',
        creditSource: '',
        createdAt: '2026-12-21 13:40:00',
        paidAt: '2026-12-21 13:41:00',
        operator: '张建国'
      },
      {
        payOrderNo: 'WP2026122114500505',
        channelOrderNo: 'CH20261221145005621',
        bankSerial: 'B2B202612200915019901',
        agentId: 'agent-suzhou-borui',
        agentName: '苏州博睿校园服务',
        payerName: '苏州博睿校园服务有限公司',
        bankName: '农业银行企业网银',
        amount: 8000.00,
        bankAmount: 8000.00,
        status: '待支付',
        bankStatus: '银行成功',
        reconDiffType: 'DUP_BANK_SERIAL',
        creditedWlNo: '',
        creditSource: '',
        createdAt: '2026-12-21 14:50:18',
        paidAt: '2026-12-21 14:51:03',
        operator: '顾明辉'
      },
      {
        payOrderNo: 'WP2026122115300606',
        channelOrderNo: 'CH20261221153006733',
        bankSerial: 'B2B202612211610229104',
        agentId: 'agent-ningbo-yunqi',
        agentName: '宁波云启教育',
        payerName: '宁波云启教育科技有限公司',
        bankName: '交通银行企业网银',
        amount: 1200.00,
        bankAmount: 1200.00,
        status: '已关单',
        bankStatus: '银行成功',
        reconDiffType: 'PAID_AFTER_CLOSED',
        creditedWlNo: '',
        creditSource: '',
        createdAt: '2026-12-21 15:30:00',
        closedAt: '2026-12-21 16:00:00',
        paidAt: '2026-12-21 16:10:22',
        operator: '林志远'
      },
      {
        payOrderNo: '--',
        channelOrderNo: 'CH20261221164500999',
        bankSerial: 'B2B202612211645127741',
        agentId: '',
        agentName: '未知商户回盘',
        payerName: '未知付款方',
        bankName: '银联企业网关',
        amount: 0,
        bankAmount: 2500.00,
        status: '无本地单',
        bankStatus: '银行成功',
        reconDiffType: 'MISSING_WP',
        creditedWlNo: '',
        creditSource: '',
        createdAt: '2026-12-21 16:45:12',
        paidAt: '2026-12-21 16:45:12',
        operator: '--'
      }
    ];
    seeds.forEach(function (sd) {
      var exists = fin.wpList.some(function (x) {
        return x && ((sd.payOrderNo !== '--' && x.payOrderNo === sd.payOrderNo) || (sd.payOrderNo === '--' && x.channelOrderNo === sd.channelOrderNo));
      });
      if (!exists) fin.wpList.push(sd);
    });
    fin.__reconSeededV5 = true;
    Hub.writeFinHub(fin);
  }

  function inferDiffType(wp) {
    if (wp.reconDiffType && DIFF_LABELS[wp.reconDiffType]) {
      if (wp.reconDiffType === 'BANK_OK_UNCREDITED' && wp.creditedWlNo) return 'NORMAL';
      return wp.reconDiffType;
    }
    if (!wp.payOrderNo || wp.payOrderNo === '--') return 'MISSING_WP';
    if (wp.status === '已关单' && wp.bankStatus === '银行成功') return 'PAID_AFTER_CLOSED';
    if (wp.bankStatus === '无记录') return 'BANK_MISSING';
    if (wp.bankAmount != null && Math.abs(Number(wp.bankAmount) - Number(wp.amount)) > 0.001) return 'AMOUNT_MISMATCH';
    if (wp.bankStatus === '银行成功' && !wp.creditedWlNo) return 'BANK_OK_UNCREDITED';
    if (wp.creditedWlNo) return 'NORMAL';
    return 'PENDING';
  }

  function canRepairRow(wp) {
    var dt = inferDiffType(wp);
    if (dt !== 'BANK_OK_UNCREDITED') return false;
    if (!wp.payOrderNo || wp.payOrderNo === '--') return false;
    if (wp.creditedWlNo) return false;
    if (wp.status === '已关单') return false;
    if (wp.bankStatus !== '银行成功') return false;
    if (wp.bankAmount == null || Math.abs(Number(wp.bankAmount) - Number(wp.amount)) > 0.001) return false;
    return true;
  }

  function syncCreditToAgentAndOpsStores(wp, wl) {
    // 同步至运营后台 biz_v7 与代理商端 wallet_v4，确保三处余额与流水 100% 同源一致
    try {
      var opsBiz = JSON.parse(localStorage.getItem(BIZ_KEY) || 'null');
      if (opsBiz) {
        if (Array.isArray(opsBiz.wallets)) {
          var ow = opsBiz.wallets.find(function (w) { return w.agentId === wp.agentId || w.agentName === wp.agentName; });
          if (ow && !(opsBiz.ledgers || []).some(function (l) { return l.ledgerNo === wl.wlNo || l.relNo === wp.payOrderNo; })) {
            ow.balance = Number((Number(ow.balance || 0) + Number(wp.amount || 0)).toFixed(2));
            ow.totalRecharge = Number((Number(ow.totalRecharge || 0) + Number(wp.amount || 0)).toFixed(2));
          }
        }
        if (Array.isArray(opsBiz.ledgers) && !opsBiz.ledgers.some(function (l) { return l.ledgerNo === wl.wlNo || l.relNo === wp.payOrderNo; })) {
          opsBiz.ledgers.unshift({
            ledgerNo: wl.wlNo,
            agentId: wp.agentId,
            agentName: wp.agentName,
            type: '线上充值',
            amount: Number(wp.amount),
            relNo: wp.payOrderNo,
            bankSerial: wp.bankSerial || '',
            time: wl.createdAt,
            operator: wl.operator,
            remark: wl.remark
          });
        }
        localStorage.setItem(BIZ_KEY, JSON.stringify(opsBiz));
      }
    } catch (e) {}

    try {
      var agBiz = JSON.parse(localStorage.getItem(AGENT_BIZ_KEY) || 'null');
      if (agBiz) {
        if (Array.isArray(agBiz.rechargeOrders)) {
          var ro = agBiz.rechargeOrders.find(function (r) { return r && r.payOrderNo === wp.payOrderNo; });
          if (ro) {
            ro.status = '已入账';
            ro.walletTxNo = wl.wlNo;
            ro.bankSerial = wp.bankSerial || ro.bankSerial;
            ro.finishedAt = wl.createdAt;
          }
        }
        if (Array.isArray(agBiz.walletTxns) && !agBiz.walletTxns.some(function (t) { return t && (t.txNo === wl.wlNo || t.payOrderNo === wp.payOrderNo); })) {
          agBiz.walletTxns.push({
            txNo: wl.wlNo,
            type: '充值',
            method: '线上对公网银（对账补记入账）',
            amount: Number(wp.amount),
            time: wl.createdAt,
            payOrderNo: wp.payOrderNo,
            bankSerial: wp.bankSerial || '',
            refNo: wp.payOrderNo,
            summary: wl.remark,
            operator: wl.operator
          });
        }
        localStorage.setItem(AGENT_BIZ_KEY, JSON.stringify(agBiz));
      }
    } catch (e) {}

    try {
      var logs = JSON.parse(localStorage.getItem(LIVE_LOG_KEY) || '[]') || [];
      logs.unshift({
        id: 'OPL-REPAIR-' + Date.now(),
        time: wl.createdAt,
        actorName: wl.operator,
        actorRole: '运营后台',
        module: '财务结算 · 交易对账',
        action: '按原单补记',
        target: wp.payOrderNo,
        detail: '代理商：' + wp.agentName + '；补记金额：' + fmtMoney(wp.amount) + '；银行流水号：' + (wp.bankSerial || '--') + '；生成钱包流水：' + wl.wlNo
      });
      localStorage.setItem(LIVE_LOG_KEY, JSON.stringify(logs.slice(0, 150)));
    } catch (e) {}
  }

  function injectStyles() {
    if (document.getElementById('zxh-wallet-recon-style')) return;
    var st = document.createElement('style');
    st.id = 'zxh-wallet-recon-style';
    st.textContent =
      '.wr-ledger-tabs{display:flex;align-items:center;gap:6px;margin:0 0 12px;border-bottom:1px solid #e7ebf3;padding:0 4px;background:#fff;border-radius:8px 8px 0 0}' +
      '.wr-ltab{padding:11px 16px;font-size:13.5px;font-weight:500;color:#667085;cursor:pointer;border:none;background:none;position:relative}' +
      '.wr-ltab.active{color:#2f6bff;font-weight:600}' +
      '.wr-ltab.active::after{content:"";position:absolute;left:14px;right:14px;bottom:-1px;height:2px;background:#2f6bff;border-radius:2px}' +
      '.wr-panel{background:#fff;border:1px solid #e7ebf3;border-radius:8px;overflow:hidden}' +
      '.wr-subtabs{display:flex;align-items:center;gap:4px;padding:0 16px;border-bottom:1px solid #eef1f5;background:#fafbfe}' +
      '.wr-stab{padding:10px 14px;font-size:12.5px;color:#667085;cursor:pointer;border:none;background:none;position:relative;font-weight:500}' +
      '.wr-stab.active{color:#2f6bff;font-weight:600}' +
      '.wr-stab.active::after{content:"";position:absolute;left:12px;right:12px;bottom:-1px;height:2px;background:#2f6bff}' +
      '.wr-filters{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:12px 16px;border-bottom:1px solid #eef1f5}' +
      '.wr-filters input,.wr-filters select{height:30px;border:1px solid #d9deea;border-radius:8px;padding:0 10px;font-size:12px;color:#1f2937;background:#fff}' +
      '.wr-btn{display:inline-flex;align-items:center;height:30px;padding:0 14px;border:1px solid #d9deea;border-radius:8px;background:#fff;font-size:12px;color:#374151;cursor:pointer}' +
      '.wr-btn.pri{background:#2f6bff;border-color:#2f6bff;color:#fff}' +
      '.wr-btn:disabled{opacity:.45;cursor:not-allowed}' +
      '.wr-sum{display:flex;flex-wrap:wrap;gap:20px;padding:10px 16px;background:#fafcff;border-bottom:1px solid #eef1f5;font-size:12px;color:#667085}' +
      '.wr-sum b{color:#1f2937;font-weight:600;margin-left:4px}' +
      '.wr-tbl{width:100%;border-collapse:collapse;font-size:12.5px}' +
      '.wr-tbl th{text-align:left;background:#fafbfe;padding:10px 12px;font-size:12px;color:#667085;font-weight:500;border-bottom:1px solid #eef1f5;white-space:nowrap}' +
      '.wr-tbl td{padding:11px 12px;border-bottom:1px solid #f1f3f7;vertical-align:middle;white-space:nowrap}' +
      '.wr-tag{display:inline-block;font-size:11px;padding:1px 8px;border-radius:10px;border:1px solid transparent}' +
      '.wr-tag.ok{background:#f6ffed;color:#389e0d;border-color:#b7eb8f}' +
      '.wr-tag.warn{background:#fff7e6;color:#d46b08;border-color:#ffd591}' +
      '.wr-tag.err{background:#fff1f0;color:#cf1322;border-color:#ffa39e}' +
      '.wr-tag.off{background:#f5f6f8;color:#667085;border-color:#e3e7ee}' +
      '.wr-act{font-size:12px;color:#2f6bff;background:none;border:none;cursor:pointer;padding:2px 5px}' +
      '.wr-act:disabled{color:#98a2b3;cursor:not-allowed}' +
      '.wr-pager{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-top:1px solid #eef1f5;font-size:12px;color:#667085}';
    document.head.appendChild(st);
  }

  function renderLedgerHeader() {
    return '<div class="wr-ledger-tabs" role="tablist">' +
      '<button type="button" class="wr-ltab ' + (state.ledger === 'badge' ? 'active' : '') + '" data-wr="ledger:badge">智能校徽交易对账</button>' +
      '<button type="button" class="wr-ltab ' + (state.ledger === 'wallet' ? 'active' : '') + '" data-wr="ledger:wallet">代理商钱包充值对账</button>' +
    '</div>';
  }

  function diffTagHtml(dt) {
    var label = DIFF_LABELS[dt] || dt;
    var cls = dt === 'NORMAL' ? 'ok' : (dt === 'PENDING' ? 'off' : (dt === 'BANK_OK_UNCREDITED' ? 'warn' : 'err'));
    return '<span class="wr-tag ' + cls + '">' + esc(label) + '</span>';
  }

  function getFilteredWpRows() {
    ensureWalletReconSeeds();
    var fin = Hub ? Hub.readFinHub() : { wpList: [] };
    var all = (fin.wpList || []).slice();
    return all.filter(function (wp) {
      if (!wp) return false;
      var dt = inferDiffType(wp);
      if (state.subTab === 'diff' && (dt === 'NORMAL' || dt === 'PENDING')) return false;
      if (state.payOrderNo && String(wp.payOrderNo || '').toLowerCase().indexOf(state.payOrderNo.toLowerCase()) < 0) return false;
      if (state.channelNo && String(wp.channelOrderNo || '').toLowerCase().indexOf(state.channelNo.toLowerCase()) < 0) return false;
      if (state.bankSerial && String(wp.bankSerial || '').toLowerCase().indexOf(state.bankSerial.toLowerCase()) < 0) return false;
      if (state.wlNo && String(wp.creditedWlNo || '').toLowerCase().indexOf(state.wlNo.toLowerCase()) < 0) return false;
      if (state.agentKeyword && String(wp.agentName || '').toLowerCase().indexOf(state.agentKeyword.toLowerCase()) < 0) return false;
      if (state.diffType && state.diffType !== '全部' && (DIFF_LABELS[dt] || dt) !== state.diffType) return false;
      return true;
    });
  }

  function renderWalletRecon() {
    injectStyles();
    ensureWalletReconSeeds();
    var fin = Hub ? Hub.readFinHub() : { wpList: [] };
    var all = fin.wpList || [];
    var diffCount = all.filter(function (x) { var d = inferDiffType(x); return d !== 'NORMAL' && d !== 'PENDING'; }).length;
    var rows = getFilteredWpRows();
    var repairAllowed = hasRepairPerm();

    var subTabsHtml =
      '<div class="wr-subtabs">' +
        '<button type="button" class="wr-stab ' + (state.subTab === 'summary' ? 'active' : '') + '" data-wr="sub:summary">对账汇总</button>' +
        '<button type="button" class="wr-stab ' + (state.subTab === 'detail' ? 'active' : '') + '" data-wr="sub:detail">交易明细（' + all.length + '）</button>' +
        '<button type="button" class="wr-stab ' + (state.subTab === 'diff' ? 'active' : '') + '" data-wr="sub:diff">差异复核（' + diffCount + '）</button>' +
      '</div>';

    if (state.subTab === 'summary') {
      var byDay = {};
      all.forEach(function (wp) {
        var day = String(wp.paidAt || wp.createdAt || '2026-12-21').slice(0, 10);
        var g = byDay[day] || (byDay[day] = { day: day, totalCnt: 0, bankAmt: 0, wlAmt: 0, okCnt: 0, diffCnt: 0 });
        g.totalCnt += 1;
        var dt = inferDiffType(wp);
        if (wp.bankStatus === '银行成功' && dt !== 'DUP_BANK_SERIAL') g.bankAmt += Number(wp.bankAmount != null ? wp.bankAmount : wp.amount) || 0;
        if (wp.creditedWlNo) g.wlAmt += Number(wp.amount) || 0;
        if (dt === 'NORMAL') g.okCnt += 1;
        else if (dt !== 'PENDING') g.diffCnt += 1;
      });
      var sumList = Object.values(byDay).sort(function (a, b) { return b.day.localeCompare(a.day); });
      return renderLedgerHeader() +
        '<div class="wr-panel">' +
          subTabsHtml +
          '<table class="wr-tbl"><thead><tr><th>对账日期</th><th>交易总笔数</th><th>银行实收总额</th><th>钱包入账总额</th><th>相符笔数</th><th>差异笔数</th><th>对账结果</th><th>操作</th></tr></thead><tbody>' +
          (sumList.length ? sumList.map(function (g) {
            return '<tr><td>' + esc(g.day) + '</td><td>' + g.totalCnt + '</td><td>' + fmtMoney(g.bankAmt) + '</td><td>' + fmtMoney(g.wlAmt) + '</td><td>' + g.okCnt + '</td><td>' + g.diffCnt + '</td><td>' +
              (g.diffCnt > 0 ? '<span class="wr-tag err">存在差异</span>' : '<span class="wr-tag ok">相符</span>') +
              '</td><td><button type="button" class="wr-act" data-wr="goDiff:' + esc(g.day) + '">' + (g.diffCnt > 0 ? '查看差异' : '查看明细') + '</button></td></tr>';
          }).join('') : '<tr><td colspan="8" style="text-align:center;padding:36px;color:#8a93a2">暂无对应数据</td></tr>') +
          '</tbody></table>' +
        '</div>';
    }

    var filterHtml =
      '<div class="wr-filters">' +
        '<input type="text" placeholder="支付单号 WP" value="' + esc(state.payOrderNo) + '" data-wr-in="payOrderNo" style="width:155px">' +
        '<input type="text" placeholder="渠道单号" value="' + esc(state.channelNo) + '" data-wr-in="channelNo" style="width:155px">' +
        '<input type="text" placeholder="银行流水号" value="' + esc(state.bankSerial) + '" data-wr-in="bankSerial" style="width:165px">' +
        '<input type="text" placeholder="钱包流水号 WL" value="' + esc(state.wlNo) + '" data-wr-in="wlNo" style="width:155px">' +
        '<input type="text" placeholder="代理商名称" value="' + esc(state.agentKeyword) + '" data-wr-in="agentKeyword" style="width:135px">' +
        '<select data-wr-sel="diffType">' +
          ['全部', '相符', '待支付', '银行成功未入账', '银行无记录', '金额不一致', '重复银行流水', '关单后到账', '未找到原支付单'].map(function (opt) {
            return '<option value="' + esc(opt) + '" ' + (state.diffType === opt ? 'selected' : '') + '>' + esc(opt) + '</option>';
          }).join('') +
        '</select>' +
        '<button type="button" class="wr-btn pri" data-wr="query">查询</button>' +
        '<button type="button" class="wr-btn" data-wr="reset">重置</button>' +
      '</div>';

    var bankSum = 0, wlSum = 0, waitRepairCnt = 0;
    rows.forEach(function (wp) {
      var dt = inferDiffType(wp);
      if (wp.bankStatus === '银行成功' && dt !== 'DUP_BANK_SERIAL') bankSum += Number(wp.bankAmount != null ? wp.bankAmount : wp.amount) || 0;
      if (wp.creditedWlNo) wlSum += Number(wp.amount) || 0;
      if (dt === 'BANK_OK_UNCREDITED') waitRepairCnt += 1;
    });

    var total = rows.length;
    var pages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > pages) state.page = pages;
    var slice = rows.slice((state.page - 1) * state.pageSize, state.page * state.pageSize);

    var tableHtml =
      '<div style="overflow-x:auto"><table class="wr-tbl"><thead><tr>' +
        '<th>支付单号 WP</th><th>代理商</th><th>渠道单号</th><th>银行流水号</th><th>订单金额</th><th>银行实收</th><th>支付单状态</th><th>钱包流水 WL</th><th>对账结果</th><th>时间</th><th>操作</th>' +
      '</tr></thead><tbody>' +
      (slice.length ? slice.map(function (wp, idx) {
        var dt = inferDiffType(wp);
        var repairOk = canRepairRow(wp);
        var rowKey = wp.payOrderNo !== '--' ? wp.payOrderNo : ('IDX:' + idx + ':' + wp.channelOrderNo);
        return '<tr>' +
          '<td class="mono">' + esc(wp.payOrderNo || '--') + '</td>' +
          '<td>' + esc(wp.agentName || '--') + '</td>' +
          '<td class="mono">' + esc(wp.channelOrderNo || '--') + '</td>' +
          '<td class="mono">' + esc(wp.bankSerial || '--') + '</td>' +
          '<td>' + (wp.payOrderNo === '--' ? '--' : fmtMoney(wp.amount)) + '</td>' +
          '<td>' + (wp.bankAmount == null ? '--' : fmtMoney(wp.bankAmount)) + '</td>' +
          '<td>' + esc(wp.status || '--') + '</td>' +
          '<td class="mono">' + esc(wp.creditedWlNo || '--') + '</td>' +
          '<td>' + diffTagHtml(dt) + '</td>' +
          '<td>' + esc(wp.paidAt || wp.createdAt || '--') + '</td>' +
          '<td>' +
            '<button type="button" class="wr-act" data-wr="detail:' + esc(rowKey) + '">详情</button>' +
            (dt === 'BANK_OK_UNCREDITED'
              ? '<button type="button" class="wr-act" ' + (!repairAllowed || !repairOk ? 'disabled title="无按原单补记权限或不符合补记条件"' : '') + ' data-wr="repair:' + esc(wp.payOrderNo) + '">按原单补记</button>'
              : '') +
          '</td>' +
        '</tr>';
      }).join('') : '<tr><td colspan="11" style="text-align:center;padding:36px;color:#8a93a2">暂无对应数据</td></tr>') +
      '</tbody></table></div>';

    var pagerHtml = total > 0
      ? '<div class="wr-pager"><span>共 ' + total + ' 条</span><div style="display:flex;align-items:center;gap:8px">' +
          '<select data-wr-sel="pageSize" style="height:28px;border:1px solid #d9deea;border-radius:6px;padding:0 8px;font-size:12px">' +
            [10, 20, 50].map(function (sz) { return '<option value="' + sz + '" ' + (state.pageSize === sz ? 'selected' : '') + '>' + sz + ' 条/页</option>'; }).join('') +
          '</select>' +
          '<button type="button" class="wr-btn" style="height:28px;padding:0 8px" ' + (state.page <= 1 ? 'disabled' : '') + ' data-wr="prev">‹</button>' +
          '<span>' + state.page + ' / ' + pages + '</span>' +
          '<button type="button" class="wr-btn" style="height:28px;padding:0 8px" ' + (state.page >= pages ? 'disabled' : '') + ' data-wr="next">›</button>' +
        '</div></div>'
      : '';

    return renderLedgerHeader() +
      '<div class="wr-panel">' +
        subTabsHtml +
        filterHtml +
        '<div class="wr-sum">' +
          '<span>当前笔数<b>' + total + '</b></span>' +
          '<span>银行实收合计<b>' + fmtMoney(bankSum) + '</b></span>' +
          '<span>钱包入账合计<b>' + fmtMoney(wlSum) + '</b></span>' +
          '<span>待按原单补记<b>' + waitRepairCnt + '</b></span>' +
        '</div>' +
        tableHtml +
        pagerHtml +
      '</div>';
  }

  function showSimpleDialog(title, bodyHtml, onConfirm, confirmLabel) {
    var old = document.getElementById('zxh-wr-modal');
    if (old) old.remove();
    var mask = document.createElement('div');
    mask.id = 'zxh-wr-modal';
    mask.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:2200;display:flex;align-items:center;justify-content:center;padding:16px';
    mask.innerHTML =
      '<div style="background:#fff;border-radius:10px;width:540px;max-width:94vw;box-shadow:0 20px 60px rgba(14,33,64,.25);overflow:hidden">' +
        '<div style="padding:16px 20px;border-bottom:1px solid #eef1f5;display:flex;justify-content:space-between;align-items:center"><b style="font-size:15px">' + esc(title) + '</b><button type="button" data-wr-close="1" style="border:none;background:none;font-size:18px;cursor:pointer;color:#667085">×</button></div>' +
        '<div style="padding:16px 20px;font-size:13px;color:#374151;line-height:1.75">' + bodyHtml + '</div>' +
        '<div style="padding:12px 20px;border-top:1px solid #eef1f5;display:flex;justify-content:flex-end;gap:10px">' +
          '<button type="button" class="wr-btn" data-wr-close="1">' + (onConfirm ? '取消' : '关闭') + '</button>' +
          (onConfirm ? '<button type="button" class="wr-btn pri" id="zxh-wr-ok">' + esc(confirmLabel || '确认按原单补记') + '</button>' : '') +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);
    mask.addEventListener('click', function (ev) {
      if (ev.target.dataset && ev.target.dataset.wrClose) mask.remove();
    });
    if (onConfirm) {
      var okBtn = mask.querySelector('#zxh-wr-ok');
      if (okBtn) okBtn.addEventListener('click', function () { onConfirm(mask); });
    }
  }

  function showToast(msg) {
    if (typeof window.toast === 'function') { window.toast(msg); return; }
    if (typeof window.error === 'function') { window.error(msg); return; }
    var el = document.createElement('div');
    el.style.cssText = 'position:fixed;top:22px;left:50%;transform:translateX(-50%);background:#1f2937;color:#fff;padding:8px 16px;border-radius:6px;font-size:12.5px;z-index:2500';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2400);
  }

  function hookRenderList() {
    if (typeof window.renderList !== 'function' || window.renderList.__wrHooked) return;
    var origRenderList = window.renderList;
    window.renderList = function (k, c) {
      if (k === 'reconciliationMgmt') {
        injectStyles();
        if (state.ledger === 'wallet') {
          return renderWalletRecon();
        }
        return renderLedgerHeader() + origRenderList.call(this, k, c);
      }
      return origRenderList.apply(this, arguments);
    };
    window.renderList.__wrHooked = true;
    if (typeof window.render === 'function') window.render();
  }

  document.addEventListener('input', function (e) {
    var k = e.target && e.target.getAttribute && e.target.getAttribute('data-wr-in');
    if (!k) return;
    state[k] = e.target.value;
  });

  document.addEventListener('change', function (e) {
    var k = e.target && e.target.getAttribute && e.target.getAttribute('data-wr-sel');
    if (!k) return;
    if (k === 'pageSize') {
      state.pageSize = Number(e.target.value) || 10;
      state.page = 1;
    } else {
      state[k] = e.target.value;
      state.page = 1;
    }
    if (typeof window.render === 'function') window.render();
  });

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest && e.target.closest('[data-wr]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    var spec = btn.getAttribute('data-wr') || '';
    var idx = spec.indexOf(':');
    var act = idx >= 0 ? spec.slice(0, idx) : spec;
    var arg = idx >= 0 ? spec.slice(idx + 1) : '';

    if (act === 'ledger') {
      state.ledger = arg === 'wallet' ? 'wallet' : 'badge';
      if (typeof window.render === 'function') window.render();
      return;
    }
    if (act === 'sub') {
      state.subTab = arg;
      state.page = 1;
      if (typeof window.render === 'function') window.render();
      return;
    }
    if (act === 'goDiff') {
      state.subTab = 'diff';
      state.page = 1;
      if (typeof window.render === 'function') window.render();
      return;
    }
    if (act === 'query') {
      state.page = 1;
      if (typeof window.render === 'function') window.render();
      return;
    }
    if (act === 'reset') {
      state.payOrderNo = '';
      state.channelNo = '';
      state.bankSerial = '';
      state.wlNo = '';
      state.agentKeyword = '';
      state.diffType = '全部';
      state.page = 1;
      if (typeof window.render === 'function') window.render();
      return;
    }
    if (act === 'prev') {
      if (state.page > 1) state.page--;
      if (typeof window.render === 'function') window.render();
      return;
    }
    if (act === 'next') {
      state.page++;
      if (typeof window.render === 'function') window.render();
      return;
    }
    if (act === 'detail') {
      var fin = Hub ? Hub.readFinHub() : { wpList: [] };
      var wp = (fin.wpList || []).find(function (x) {
        return x && (x.payOrderNo === arg || ('IDX:' + arg.split(':')[1] + ':' + x.channelOrderNo) === arg || x.channelOrderNo === arg.split(':').pop());
      });
      if (!wp) return;
      var dt = inferDiffType(wp);
      var creditMap = { CALLBACK: '银行异步回调入账', QUERY: '收银台主动查单入账', OPS_REPAIR: '运营对账按原单补记' };
      showSimpleDialog('钱包线上充值对账详情', [
        '<div><b>支付单号：</b><span class="mono">' + esc(wp.payOrderNo || '--') + '</span></div>',
        '<div><b>所属代理商：</b>' + esc(wp.agentName || '--') + '（' + esc(wp.payerName || '--') + '）</div>',
        '<div><b>渠道单号：</b><span class="mono">' + esc(wp.channelOrderNo || '--') + '</span></div>',
        '<div><b>银行流水号：</b><span class="mono">' + esc(wp.bankSerial || '--') + '</span></div>',
        '<div><b>支付单金额 / 银行实收：</b>' + (wp.payOrderNo === '--' ? '--' : fmtMoney(wp.amount)) + ' / ' + (wp.bankAmount == null ? '--' : fmtMoney(wp.bankAmount)) + '</div>',
        '<div><b>支付单状态 / 银行状态：</b>' + esc(wp.status || '--') + ' / ' + esc(wp.bankStatus || '--') + '</div>',
        '<div><b>对账结果：</b>' + diffTagHtml(dt) + '</div>',
        '<div><b>关联钱包流水：</b><span class="mono">' + esc(wp.creditedWlNo || '--') + '</span>' + (wp.creditSource ? '（' + esc(creditMap[wp.creditSource] || wp.creditSource) + '）' : '') + '</div>'
      ].join(''));
      return;
    }
    if (act === 'repair') {
      if (!hasRepairPerm()) {
        showToast('权限已变更，请重新查看');
        return;
      }
      var fin2 = Hub ? Hub.readFinHub() : { wpList: [] };
      var target = (fin2.wpList || []).find(function (x) { return x && x.payOrderNo === arg; });
      if (!target) {
        showToast('未找到原线上充值支付单');
        return;
      }
      if (target.creditedWlNo) {
        showToast('该支付单已入账（' + target.creditedWlNo + '），无需重复补记');
        if (typeof window.render === 'function') window.render();
        return;
      }
      if (!canRepairRow(target)) {
        showToast('当前记录不符合按原单补记条件');
        return;
      }
      showSimpleDialog(
        '确认按原单补记入账',
        '<div>请核对原支付单与银行实收流水一致后确认补记（与异步回调、代理商查单共享幂等锁，仅入账一次）：</div>' +
        '<div style="margin-top:8px;padding:10px 12px;background:#f8fafc;border:1px solid #e7ebf3;border-radius:8px">' +
          '<div>支付单号：<b>' + esc(target.payOrderNo) + '</b></div>' +
          '<div>所属代理商：<b>' + esc(target.agentName) + '</b></div>' +
          '<div>银行流水号：<b>' + esc(target.bankSerial || '--') + '</b></div>' +
          '<div>补记入账金额：<b style="color:#2f6bff">' + fmtMoney(target.amount) + '</b></div>' +
        '</div>',
        function (mask) {
          if (!hasRepairPerm()) {
            showToast('权限已变更，请重新查看');
            return;
          }
          var res = Hub.creditOnlineWpIdempotent(target.payOrderNo, 'OPS_REPAIR', currentOpsOperator(), { requireBankSuccess: true });
          mask.remove();
          if (!res.ok) {
            showToast(res.message || '补记未执行');
            if (typeof window.render === 'function') window.render();
            return;
          }
          syncCreditToAgentAndOpsStores(res.wp, res.wl);
          showToast('已按原单补记入账 ' + fmtMoney(res.wp.amount) + '（钱包流水 ' + res.wlNo + '）');
          if (typeof window.render === 'function') window.render();
        },
        '确认补记入账'
      );
    }
  }, true);

  window.addEventListener('storage', function (e) {
    if (!e || !e.key || e.key === 'zxh_moral_finance_hub_v5' || e.key === ROLE_PERM_KEY) {
      if (state.ledger === 'wallet' && typeof window.render === 'function') window.render();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', hookRenderList);
  } else {
    hookRenderList();
  }
})();

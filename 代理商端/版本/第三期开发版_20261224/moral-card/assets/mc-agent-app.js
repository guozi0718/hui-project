(() => {
  'use strict';

  const D = window.MCAgentData;
  const EXPORT_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px"><path d="M9.5 2.5h4V6.5"/><path d="M7.5 8.5L13.5 2.5"/><path d="M13.5 9.5v3a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3"/></svg>';
  const EXPORT_BTN_LABEL = EXPORT_ICON_SVG + '导出';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtMoney = n => '¥' + Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtNum = n => Number(n || 0).toLocaleString('zh-CN');

  const KPI_CIRCLE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4l2.5 2.5"/></svg>';
  const COPY_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const CAL_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';

  let ST = D.loadState();

  const UI = {
    page: 'mcStat', // agentProfile | mcStat | mcOrder | mcRefund | mcRefundApply | walletMgmt
    statTab: 'sum', // sum | all | unpaid | wait | prod | ship | done
    payBatchKey: '',
    payDraft: { batchKey: '', payBatchNo: '', addrType: '', postageType: 'COD', addrErr: '', snapshot: null, staleDetected: false },
    orderKpi: '',
    orderDetailNo: '',
    orderCardFilter: { kw: '', cat: '', st: '', page: 1, size: 10 },
    rf: { q: '', tp: '', kpi: '', dt: 'm', d1: '', d2: '', page: 1, size: 20 },
    ra: { q: '', kpi: '', dt: 'm', d1: '', d2: '', page: 1, size: 20 },
    walletTab: 'ledgers', // ledgers | recharges
    filters: {
      stat_sum: { academicYear: D.DEFAULT_ACADEMIC_YEAR },
    },
    applied: {
      stat_sum: { academicYear: D.DEFAULT_ACADEMIC_YEAR },
    },
    pages: {},
    pageSizes: {},
    forceEmpty: false,
    showTrackInBatchModal: false,
    revokedPerms: {},
    rcReturnBatchKey: '',
  };

  function isRfidCat(cat) {
    return D.normalizeCategory(cat) === 'RFID点评卡';
  }

  let isSubmittingPayBatch = false;

  function getIdentityContext() {
    let mirror = null;
    try { mirror = JSON.parse(localStorage.getItem(D.PERM_MIRROR_KEY) || 'null'); } catch {}
    const prof = D.getActiveAgentProfile();
    const agentId = prof.id || 'agent-hangzhou-approved-demo';
    let memberId = '';
    try {
      const ssMem = sessionStorage.getItem('zxh-demo-agent-member');
      memberId = ssMem != null ? ssMem : (mirror?.activeAgentId === agentId ? (mirror?.activeMemberId || '') : '');
    } catch {}
    const ag = mirror?.agents?.[agentId] || null;
    const mem = (ag?.members && (ag.members[memberId] || (!memberId ? ag.members[''] : null))) || null;
    const memberKey = memberId || '__owner__';
    const defaultAdminName = agentId === 'agent-hangzhou-approved-demo' ? '周启航' : (prof.contactName && prof.contactName !== '--' ? prof.contactName : '管理员');
    const memberName = mem?.name || (memberId === 'agent-user-hangzhou-lin' ? '林佳怡' : defaultAdminName);
    const username = mem?.username || (memberId === 'agent-user-hangzhou-lin' ? 'ag_lin' : (prof.username && prof.username !== '--' ? prof.username : 'hz_qihang_approved'));
    return {
      mirror,
      profile: prof,
      agentId,
      memberId,
      memberKey,
      memberName,
      username,
      operatorDisplay: `${memberName}（${username}）`,
      agentInfo: ag,
      memberInfo: mem,
    };
  }

  function guardIdentityReady(btn = null) {
    if (D.isIdentityReady()) return true;
    if (btn) {
      btn.classList.add('is-perm-disabled');
      btn.setAttribute('disabled', 'disabled');
    }
    toast('当前代理商身份未就绪，暂不可操作', 'err');
    return false;
  }

  function hasPerm(featureId) {
    if (!featureId) return true;
    if (UI.revokedPerms && UI.revokedPerms[featureId]) return false;
    const ctx = getIdentityContext();
    if (ctx.memberInfo && Array.isArray(ctx.memberInfo.effectiveFeatureIds)) {
      const eff = ctx.memberInfo.effectiveFeatureIds;
      if (featureId === 'MC_STAT_SHIP' && ST.shipEnabled === true && ctx.memberInfo.roleFeatureIds?.includes('MC_STAT_SHIP')) {
        return true;
      }
      if (eff.includes(featureId)) return true;
      if (['MC_STAT_PAY', 'MC_STAT_CONFIRM', 'MC_STAT_CANCEL'].includes(featureId) && eff.includes('MC_STAT_ORDER')) return true;
      if (featureId === 'MC_STAT_ORDER' && (eff.includes('MC_STAT_PAY') || eff.includes('MC_STAT_CONFIRM'))) return true;
      if (featureId === 'MC_REFUND_VIEW' && !eff.some(x => x.startsWith('MC_REFUND_VIEW')) && (eff.includes('MC_ORDER_VIEW') || eff.includes('MC_REFUND_APPLY_VIEW'))) return true;
      if (featureId === 'MC_REFUND_EXPORT' && !eff.some(x => x.startsWith('MC_REFUND_VIEW')) && (eff.includes('MC_ORDER_EXPORT') || eff.includes('MC_REFUND_APPLY_EXPORT'))) return true;
      return false;
    }
    if (featureId === 'MC_STAT_SHIP') return Boolean(ST.shipEnabled);
    if (featureId === 'MC_STAT_EXPORT') return ST.exportEnabled !== false;
    if (['MC_STAT_ORDER', 'MC_STAT_PAY', 'MC_STAT_CONFIRM'].includes(featureId)) return ST.confirmEnabled !== false;
    return true;
  }

  function guardPermOrDisable(btn, featureId) {
    if (hasPerm(featureId)) return true;
    if (btn) {
      btn.classList.add('is-perm-disabled');
      btn.setAttribute('disabled', 'disabled');
      btn.setAttribute('aria-disabled', 'true');
    }
    toast('权限已变更，请重新查看', 'err');
    return false;
  }

  function setBatchSoftClaim(payBatchNo) {
    if (!payBatchNo) return;
    try {
      const ctx = getIdentityContext();
      const s = JSON.parse(localStorage.getItem(D.TODO_CLAIM_KEY) || '{}') || {};
      s['mc-mp-' + payBatchNo] = { by: ctx.memberKey, name: ctx.memberName, at: Date.now() };
      localStorage.setItem(D.TODO_CLAIM_KEY, JSON.stringify(s));
    } catch {}
  }

  function releaseBatchSoftClaim(payBatchNo) {
    if (!payBatchNo) return;
    try {
      const ctx = getIdentityContext();
      const s = JSON.parse(localStorage.getItem(D.TODO_CLAIM_KEY) || '{}') || {};
      const key = 'mc-mp-' + payBatchNo;
      if (s[key] && (!s[key].by || s[key].by === ctx.memberKey)) {
        delete s[key];
        localStorage.setItem(D.TODO_CLAIM_KEY, JSON.stringify(s));
      }
    } catch {}
  }

  function recordHandledBatchForOperator(batchObj, resultLabel = '已下单') {
    try {
      const ctx = getIdentityContext();
      const key = 'zxh-agent-todo-notify-v2';
      const raw = JSON.parse(localStorage.getItem(key) || 'null');
      if (!raw || !Array.isArray(raw.handled)) return;
      const doneId = 'ag-mc-done-' + (batchObj.payBatchNo || batchObj.batchNo || Date.now());
      if (raw.handled.some(h => h && h.id === doneId && h.operatorId === ctx.memberKey)) return;
      raw.handled.unshift({
        id: doneId,
        type: '学校提交点评卡订单',
        school: batchObj.schoolName,
        batchNo: batchObj.payBatchNo || batchObj.batchNo,
        orderCount: (batchObj.orders || []).length,
        cardCount: batchObj.totalQty || 0,
        freeCount: batchObj.freeQty || 0,
        paidCount: batchObj.paidQty || 0,
        stage: '待生产',
        result: resultLabel,
        handledAt: Date.now(),
        agentId: ctx.agentId,
        operatorId: ctx.memberKey,
        operatorName: ctx.memberName,
        ship: {
          name: batchObj.shipReceiver || '--',
          tel: batchObj.shipPhone || '--',
          addr: batchObj.shipAddress || '--',
        },
        orders: (batchObj.orders || []).map(o => ({
          no: o.orderNo,
          stu: '--',
          cls: (o.items?.[0]?.cardName || '德育点评卡'),
          style: (o.items?.[0]?.modelName || '点评卡'),
          qty: (o.items || []).reduce((s, it) => s + Number(it.freeQty || 0) + Number(it.paidQty || 0), 0),
          free: (o.items || []).every(it => Number(it.paidQty || 0) === 0),
          epc: '--',
        })),
      });
      localStorage.setItem(key, JSON.stringify(raw));
    } catch {}
  }

  function toast(msg, type = '') {
    document.querySelectorAll('.mc-toast').forEach(e => e.remove());
    const el = document.createElement('div');
    el.className = 'mc-toast' + (type ? ' ' + type : '');
    el.innerHTML = `<span>${type === 'err' ? '✕' : type === 'ok' ? '✓' : 'ⓘ'}</span><span>${esc(msg)}</span>`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  function getF(scope) {
    if (!UI.filters[scope]) {
      UI.filters[scope] = scope === 'stat_sum' ? { academicYear: D.DEFAULT_ACADEMIC_YEAR } : {};
    }
    return UI.filters[scope];
  }
  function getA(scope) {
    if (!UI.applied[scope]) {
      UI.applied[scope] = scope === 'stat_sum' ? { academicYear: D.DEFAULT_ACADEMIC_YEAR } : {};
    }
    return UI.applied[scope];
  }
  function getP(scope) { return UI.pages[scope] || 1; }
  function setP(scope, p) { UI.pages[scope] = Math.max(1, p); }
  function getSz(scope, def = 10) { return UI.pageSizes[scope] || def; }
  function setSz(scope, sz) { UI.pageSizes[scope] = Number(sz) || 10; }

  function copyBtnHtml(text) {
    return `<button type="button" class="cp" data-act="copyText:${esc(text)}" title="复制">${COPY_ICON_SVG}</button>`;
  }

  function kvRow(k, vHtml) {
    return `<div class="kv"><span class="k">${esc(k)}</span><div class="v">${vHtml}</div></div>`;
  }

  function orderAcademicYear(o) {
    if (o?.academicYear) return o.academicYear;
    const ts = String(o?.submitTime || '');
    const yr = Number(ts.slice(0, 4)) || 2026;
    const mo = Number(ts.slice(5, 7)) || 12;
    const startYr = mo >= 9 ? yr : yr - 1;
    return `${startYr}-${startYr + 1}学年`;
  }

  function moralCatRank(cat) {
    const c = D.normalizeCategory(cat);
    return c === '二维码点评卡' ? 0 : (c === 'RFID点评卡' ? 1 : 2);
  }

  function fmtFaceScore(score) {
    const n = Math.round(Number(score));
    if (!Number.isFinite(n)) return '1';
    return String(Math.min(999, Math.max(1, n)));
  }

  function statusTag(st) {
    const disp = (st === '待下单' || st === '待确认') ? '待支付' : st;
    const map = {
      '待下单': 'tag-red',
      '待生产': 'tag-orange',
      '生产中': 'tag-blue',
      '已发货': 'tag-purple',
      '已收货': 'tag-green',
      '已交付': 'tag-green',
      '随主单推进': 'tag-blue',
      '已取消': 'tag-gray',
      '已作废': 'tag-gray',
      '退款成功': 'tag-green',
      '已退款': 'tag-red',
      '申请审核中': 'tag-orange',
      '待支付': 'tag-red',
      '待审核': 'tag-orange',
      '待打款': 'tag-blue',
      '已通过': 'tag-green',
      '已入账': 'tag-green',
      '已打款': 'tag-green',
      '已驳回': 'tag-red',
      '已撤回': 'tag-gray',
      '已关闭': 'tag-gray',
    };
    return `<span class="tag ${map[disp] || 'tag-gray'}">${esc(disp)}</span>`;
  }

  function txTypeTag(t) {
    const map = {
      '充值': 'tag-green',
      '消费': 'tag-blue',
      '退款退回': 'tag-cyan',
      '提现': 'tag-orange',
      '校徽结算': 'tag-purple',
    };
    return `<span class="tag ${map[t] || 'tag-gray'}">${esc(t)}</span>`;
  }

  function getItemPendingApplyQty(orderNo, itemId) {
    return (ST.refundApplies || [])
      .filter(a => a.orderNo === orderNo && a.itemId === itemId && a.status === '待审核')
      .reduce((s, a) => s + Number(a.applyQty || 0), 0);
  }

  function getItemRefundablePaidQty(orderNo, it) {
    const paid = Number(it.paidQty || 0);
    const refunded = Number(it.refundQty || 0);
    const pending = getItemPendingApplyQty(orderNo, it.itemId);
    return Math.max(0, paid - refunded - pending);
  }

  function resolveUnifiedSchoolCode(schoolName) {
    const s = String(schoolName || '').trim();
    const map = {
      '市实验一小': '10001',
      '曲水一中': '10002',
      '杭州市采荷第二小学': '10003',
      '城南外国语': '10004',
      '运河实验学校': '10005',
      '启明中学': '10006',
      '市实验二小': '10007',
      '滨江实验中学': '10008',
    };
    if (map[s]) return map[s];
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 70000;
    return String(20000 + h);
  }

  function formatUnifiedCardNo(o, it, seq) {
    const dtMatch = /^\D*(\d{8})/.exec(o.orderNo || '') || /^(\d{4})-(\d{2})-(\d{2})/.exec(o.submitTime || '');
    const yyyymmdd = dtMatch ? (dtMatch.length >= 4 ? (dtMatch[1] + dtMatch[2] + dtMatch[3]) : dtMatch[1]) : '20261214';
    const yymmdd = yyyymmdd.slice(2, 8);
    const typeCode = /RFID/i.test(String(it.category || it.modelName || '')) ? '1' : '0';
    const seedStr = `${o.orderNo || ''}|${o.schoolName || ''}|${typeCode}|${seq}`;
    let h1 = 2166136261, h2 = 16777619;
    for (let i = 0; i < seedStr.length; i++) {
      const ch = seedStr.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ (ch + i * 17), 2246822519) >>> 0;
    }
    const hi5 = String((h1 % 90000) + 10000);
    const lo5 = String((h2 % 90000) + 10000);
    return `DP${typeCode}${yymmdd}${hi5}${lo5}`;
  }

  // 构建订单下全量点评卡卡号（统一 19 位 DP 规则）与明细
  function buildOrderCards(o) {
    const out = [];
    let seq = 1;
    (o.items || []).forEach(it => {
      const freeN = Math.max(0, Number(it.freeQty || 0));
      const paidN = Math.max(0, Number(it.paidQty || 0));
      const refN = Math.min(paidN, Math.max(0, Number(it.refundQty || 0)));
      const pendN = Math.min(paidN - refN, getItemPendingApplyQty(o.orderNo, it.itemId));
      const total = freeN + paidN;
      for (let i = 0; i < total; i++) {
        const isFree = i < freeN;
        const paidIdx = i - freeN;
        let cardSt = '随主单推进';
        if (o.status === '已取消' && o.excludedFromStats) {
          cardSt = '已作废';
        } else if (!isFree && paidIdx >= paidN - refN) {
          cardSt = '已退款';
        } else if (!isFree && paidIdx >= paidN - refN - pendN) {
          cardSt = '申请审核中';
        } else if (o.status === '已取消') {
          cardSt = isFree ? '已作废' : '已退款';
        } else if (o.status === '已收货') {
          cardSt = '已交付';
        }
        const cardNo = formatUnifiedCardNo(o, it, seq);
        out.push({
          seq,
          cardNo,
          category: it.category,
          modelName: it.modelName,
          cardName: it.cardName,
          dimension: it.dimension,
          evalItem: it.evalItem || '--',
          growthScore: it.growthScore,
          isFree,
          unitPrice: isFree ? 0 : Number(it.unitPrice || 0),
          status: cardSt,
        });
        seq++;
      }
    });
    return out;
  }

  function buildBatchLogisticsTracks(b) {
    const carrier = b.carrier || '顺丰速运';
    const city = b.city || '杭州市';
    const dist = b.district || '上城区';
    const shipTs = (b.shipTime || D.agoFull(3, '16:20:00')).slice(0, 16);
    const list = [];
    if (b.status === '已收货') {
      const recvTs = (b.recvTime || D.agoFull(1, '10:15:00')).slice(0, 16);
      const recvWho = b.recvActor === 'AGENT_PROXY'
        ? '代理商已代收确认，本次点评卡批次交付完成'
        : b.recvActor === 'AUTO_7D'
          ? '有效签收已满 7 天，系统自动确认收货'
          : `【${b.schoolName}】学校收发室/总务处已确认签收，本次点评卡批次交付完成`;
      list.push({ stage: '已签收', ts: recvTs, desc: recvWho, cls: 'done' });
      list.push({ stage: '派送中', ts: recvTs.slice(0, 11) + '08:35', desc: `【${city}${dist}营业点】派件员正在派送`, cls: '' });
    } else {
      list.push({ stage: '运输中', ts: shipTs.slice(0, 11) + '21:40', desc: `快件已到达【${city}转运中心】，正发往 ${dist}集散点`, cls: 'done' });
    }
    list.push({ stage: '在途', ts: shipTs.slice(0, 11) + '18:50', desc: `快件已从【深圳制卡智造中心集散点】发出，下一站 ${city}转运中心`, cls: '' });
    list.push({ stage: '已揽收', ts: shipTs, desc: `${carrier}已揽收（德育点评卡批次专件）`, cls: '' });
    return list;
  }

  function buildOrderTimeline(o) {
    const m = calcOrderMetrics(o);
    const events = [];
    if (o.status === '已取消') {
      events.push({
        title: o.cancelActor === 'AGENT' ? '代理商自主取消' : (o.cancelActor === 'SCHOOL' ? '学校取消办理记录' : '运营后台取消办理'),
        ts: o.cancelTime || o.submitTime,
        desc: `${o.cancelReason || '订单已取消'}${m.refundAmount > 0 ? ` · 已退回代理商钱包 ${fmtMoney(m.refundAmount)}` : ''}`,
        cls: 'err',
      });
    }
    if (o.recvTime && o.status === '已收货') {
      const recvDesc = o.recvActor === 'AGENT_PROXY'
        ? '本代理商已完成代收确认（学校端同步显示「代理商已代收」）'
        : `${o.schoolName} 已确认签收本批次德育点评卡`;
      events.push({ title: '已收货', ts: o.recvTime, desc: recvDesc, cls: 'done' });
    }
    if (o.shipTime && ['已发货', '已收货'].includes(o.status)) {
      events.push({ title: '批次已寄出', ts: o.shipTime, desc: `${o.carrier || '顺丰速运'} · 运单号 ${o.trackingNo || '--'}`, cls: o.status === '已发货' ? 'done' : '' });
    }
    const orderRefunds = (ST.refunds || []).filter(r => r.orderNo === o.orderNo);
    orderRefunds.forEach(r => {
      if (o.status !== '已取消') {
        events.push({
          title: '部分退款退回钱包',
          ts: r.okAt || r.createdAt,
          desc: `退款单 ${r.refundNo} · 退卡 ${r.refundQty} 张 · 退回钱包 ${fmtMoney(r.refundAmount)}`,
          cls: 'warn',
        });
      }
    });
    if (o.confirmTime) {
      events.push({ title: '确认生产（锁定订单批次）', ts: o.confirmTime, desc: `合并入订单批次 ${o.batchNo || '--'}，交付制卡厂排产`, cls: o.status === '生产中' ? 'done' : '' });
    }
    if (o.walletPaid && (m.paidAmount > 0 || Number(o.postagePaidAmount || 0) > 0)) {
      const postExtra = Number(o.postagePaidAmount || 0) > 0 ? `（另含邮费 ${fmtMoney(o.postagePaidAmount)}）` : '';
      events.push({ title: '代理商完成批次支付', ts: o.payTime || o.submitTime, desc: `代理商钱包实付 ${fmtMoney(m.paidAmount)}${postExtra}（流水 ${o.walletTxNo || '--'}）`, cls: o.status === '待生产' ? 'done' : '' });
    } else if (o.walletPaid) {
      events.push({ title: '代理商确认支付', ts: o.payTime || o.submitTime, desc: '已完成批次结算确认，已转入待生产', cls: o.status === '待生产' ? 'done' : '' });
    }
    events.push({
      title: '学校提报定制需求',
      ts: o.submitTime,
      desc: `共 ${fmtNum(m.totalQty)} 张`,
      cls: (o.status === '待下单' || o.status === '待支付') ? 'done' : '',
    });
    return events;
  }

  function calcOrderMetrics(o) {
    let rfidQty = 0, qrQty = 0, rfidFree = 0, rfidPaid = 0, rfidRef = 0, qrFree = 0, qrPaid = 0, qrRef = 0;
    let freeQty = 0, paidQty = 0, refundQty = 0, dueAmount = 0, refundAmount = 0;
    (o.items || []).forEach(it => {
      const f = Number(it.freeQty || 0);
      const p = Number(it.paidQty || 0);
      const postRef = Number(it.refundQty || 0);
      const preRef = Number(it.preProdRefundQty || 0);
      const r = postRef + preRef;
      const u = Number(it.unitPrice || 0);
      const sub = f + p;
      const cat = D.normalizeCategory(it.category);
      if (cat === 'RFID点评卡') {
        rfidQty += sub; rfidFree += f; rfidPaid += p; rfidRef += r;
      } else {
        qrQty += sub; qrFree += f; qrPaid += p; qrRef += r;
      }
      freeQty += f;
      paidQty += p;
      refundQty += r;
      dueAmount += p * u;
      refundAmount += postRef * u + Number(it.preProdRefundAmount || 0);
    });
    dueAmount = Number(dueAmount.toFixed(2));
    refundAmount = Number(refundAmount.toFixed(2));
    const cats = [...new Set((o.items || []).map(x => D.normalizeCategory(x.category)))].sort((a, b) => moralCatRank(a) - moralCatRank(b));
    return {
      rfidQty, qrQty, rfidFree, rfidPaid, rfidRef, qrFree, qrPaid, qrRef,
      totalQty: rfidQty + qrQty,
      freeQty,
      paidQty,
      refundQty,
      dueAmount,
      paidAmount: o.walletPaid ? dueAmount : 0,
      refundAmount,
      categories: cats,
      itemCount: (o.items || []).length,
    };
  }

  // 构建办理统计批次列表（待下单按 MP 聚合；若整批全部 DK 已取消，在 includeAllCancelled=true 时展示为「已取消」批次）
  function buildStatBatches(academicYearFilter = '', includeUnpaid = true, includeAllCancelled = false) {
    if (UI.forceEmpty) return [];
    const validOrders = (ST.orders || []).filter(o => {
      if (o.excludedFromStats) return false;
      const stNorm = o.status === '待支付' ? '待下单' : o.status;
      if (!includeUnpaid && stNorm === '待下单') return false;
      if (academicYearFilter && orderAcademicYear(o) !== academicYearFilter) return false;
      return true;
    });
    const unpaidBatches = {};
    const waitPools = {};
    const confirmedMap = {};

    validOrders.forEach(o => {
      const m = calcOrderMetrics(o);
      const stNorm = o.status === '待支付' ? '待下单' : o.status;
      if (stNorm === '待下单') {
        if (!o.payBatchNo || String(o.payBatchNo).startsWith('MP-DK')) return;
        const pbNo = o.payBatchNo;
        const regionStr = o.regionText || D.formatRegionText(o.province, o.city, o.district);
        const ub = unpaidBatches[pbNo] || (unpaidBatches[pbNo] = {
          key: 'UNPAID:' + pbNo,
          payBatchNo: pbNo,
          batchNo: '',
          status: '待下单',
          schoolId: o.schoolId,
          schoolName: o.schoolName,
          province: o.province || '', city: o.city || '', district: o.district || '',
          region: regionStr,
          submitTime: o.submitTime,
          confirmTime: '',
          sortTime: o.submitTime,
          orders: [],
          rfidQty: 0, qrQty: 0, rfidFree: 0, rfidPaid: 0, rfidRef: 0, qrFree: 0, qrPaid: 0, qrRef: 0,
          totalQty: 0, freeQty: 0, paidQty: 0, refundQty: 0, dueAmount: 0, paidAmount: 0, refundAmount: 0, itemCount: 0,
          categoriesSet: new Set(),
        });
        ub.orders.push(o);
        if (o.submitTime > ub.sortTime) { ub.sortTime = o.submitTime; ub.submitTime = o.submitTime; }
        ub.rfidQty += m.rfidQty; ub.qrQty += m.qrQty;
        ub.rfidFree += m.rfidFree; ub.rfidPaid += m.rfidPaid; ub.rfidRef += m.rfidRef;
        ub.qrFree += m.qrFree; ub.qrPaid += m.qrPaid; ub.qrRef += m.qrRef;
        ub.totalQty += m.totalQty; ub.freeQty += m.freeQty; ub.paidQty += m.paidQty; ub.refundQty += m.refundQty;
        ub.dueAmount = Number((ub.dueAmount + m.dueAmount).toFixed(2));
        ub.paidAmount = Number((ub.paidAmount + m.paidAmount).toFixed(2));
        ub.refundAmount = Number((ub.refundAmount + m.refundAmount).toFixed(2));
        ub.itemCount += m.itemCount;
        m.categories.forEach(c => ub.categoriesSet.add(c));
      } else if (!o.batchNo) {
        if (stNorm !== '待生产' && o.cancelActor !== 'OPS') return;
        const poolKey = o.payBatchNo || o.schoolId;
        const regionStr = o.regionText || D.formatRegionText(o.province, o.city, o.district);
        const pool = waitPools[poolKey] || (waitPools[poolKey] = {
          key: 'WAIT:' + poolKey,
          payBatchNo: o.payBatchNo || '',
          batchNo: '',
          status: '待生产',
          schoolId: o.schoolId,
          schoolName: o.schoolName,
          province: o.province || '', city: o.city || '', district: o.district || '',
          region: regionStr,
          submitTime: o.submitTime || '',
          confirmTime: o.payTime || '',
          sortTime: o.payTime || o.submitTime,
          shipAddrType: o.shipAddrType || 'SCHOOL',
          shipReceiver: o.shipReceiver || '',
          shipPhone: o.shipPhone || '',
          shipAddress: o.shipAddress || '',
          orders: [],
          rfidQty: 0, qrQty: 0, rfidFree: 0, rfidPaid: 0, rfidRef: 0, qrFree: 0, qrPaid: 0, qrRef: 0,
          totalQty: 0, freeQty: 0, paidQty: 0, refundQty: 0, dueAmount: 0, paidAmount: 0, refundAmount: 0, itemCount: 0,
          categoriesSet: new Set(),
        });
        pool.orders.push(o);
        if ((o.payTime || o.submitTime) > pool.sortTime) pool.sortTime = o.payTime || o.submitTime;
        pool.rfidQty += m.rfidQty; pool.qrQty += m.qrQty;
        pool.rfidFree += m.rfidFree; pool.rfidPaid += m.rfidPaid; pool.rfidRef += m.rfidRef;
        pool.qrFree += m.qrFree; pool.qrPaid += m.qrPaid; pool.qrRef += m.qrRef;
        pool.totalQty += m.totalQty; pool.freeQty += m.freeQty; pool.paidQty += m.paidQty; pool.refundQty += m.refundQty;
        pool.dueAmount = Number((pool.dueAmount + m.dueAmount).toFixed(2));
        pool.paidAmount = Number((pool.paidAmount + m.paidAmount).toFixed(2));
        pool.refundAmount = Number((pool.refundAmount + m.refundAmount).toFixed(2));
        pool.itemCount += m.itemCount;
        m.categories.forEach(c => pool.categoriesSet.add(c));
      } else {
        const regionStr = o.regionText || D.formatRegionText(o.province, o.city, o.district);
        const b = confirmedMap[o.batchNo] || (confirmedMap[o.batchNo] = {
          key: 'BATCH:' + o.batchNo,
          payBatchNo: o.payBatchNo || '',
          batchNo: o.batchNo,
          status: stNorm === '已取消' ? '生产中' : stNorm,
          schoolId: o.schoolId,
          schoolName: o.schoolName,
          province: o.province || '', city: o.city || '', district: o.district || '',
          region: regionStr,
          submitTime: o.submitTime || '',
          confirmTime: o.confirmTime || o.submitTime,
          sortTime: o.confirmTime || o.submitTime,
          carrier: o.carrier || '',
          trackingNo: o.trackingNo || '',
          shipTime: o.shipTime || '',
          recvTime: o.recvTime || '',
          recvActor: o.recvActor || '',
          shipAddrType: o.shipAddrType || (o.batchNo === 'MC2026120609301203' ? 'AGENT' : 'SCHOOL'),
          shipReceiver: o.shipReceiver || '',
          shipPhone: o.shipPhone || '',
          shipAddress: o.shipAddress || '',
          walletTxNo: o.walletTxNo || '',
          orders: [],
          rfidQty: 0, qrQty: 0, rfidFree: 0, rfidPaid: 0, rfidRef: 0, qrFree: 0, qrPaid: 0, qrRef: 0,
          totalQty: 0, freeQty: 0, paidQty: 0, refundQty: 0, dueAmount: 0, paidAmount: 0, refundAmount: 0, itemCount: 0,
          categoriesSet: new Set(),
        });
        if (stNorm !== '已取消') b.status = stNorm;
        if (o.carrier) { b.carrier = o.carrier; b.trackingNo = o.trackingNo; b.shipTime = o.shipTime; }
        if (o.recvTime) { b.recvTime = o.recvTime; b.recvActor = o.recvActor || b.recvActor; }
        if (o.shipAddrType) b.shipAddrType = o.shipAddrType;
        b.orders.push(o);
        b.rfidQty += m.rfidQty; b.qrQty += m.qrQty;
        b.rfidFree += m.rfidFree; b.rfidPaid += m.rfidPaid; b.rfidRef += m.rfidRef;
        b.qrFree += m.qrFree; b.qrPaid += m.qrPaid; b.qrRef += m.qrRef;
        b.totalQty += m.totalQty; b.freeQty += m.freeQty; b.paidQty += m.paidQty; b.refundQty += m.refundQty;
        b.dueAmount = Number((b.dueAmount + m.dueAmount).toFixed(2));
        b.paidAmount = Number((b.paidAmount + m.paidAmount).toFixed(2));
        b.refundAmount = Number((b.refundAmount + m.refundAmount).toFixed(2));
        b.itemCount += m.itemCount;
        m.categories.forEach(c => b.categoriesSet.add(c));
      }
    });

    const cancelledMpMap = {};
    if (includeAllCancelled) {
      const byMp = {};
      (ST.orders || []).forEach(o => {
        if (!o.payBatchNo) return;
        if (academicYearFilter && orderAcademicYear(o) !== academicYearFilter) return;
        (byMp[o.payBatchNo] ||= []).push(o);
      });
      Object.entries(byMp).forEach(([mpNo, list]) => {
        if (unpaidBatches[mpNo] || waitPools[mpNo]) return;
        if (list.every(o => o.status === '已取消' && !o.batchNo)) {
          const head = list[0];
          const cats = new Set();
          list.forEach(o => (o.items || []).forEach(it => cats.add(D.normalizeCategory(it.category))));
          cancelledMpMap[mpNo] = {
            key: 'CANCELLED:' + mpNo,
            payBatchNo: mpNo,
            batchNo: '',
            status: '已取消',
            schoolId: head.schoolId,
            schoolName: head.schoolName,
            province: head.province || '', city: head.city || '', district: head.district || '',
            region: head.regionText || D.formatRegionText(head.province, head.city, head.district),
            submitTime: head.submitTime,
            confirmTime: '',
            sortTime: head.cancelTime || head.submitTime,
            orders: list,
            rfidQty: 0, qrQty: 0, totalQty: 0, freeQty: 0, paidQty: 0, refundQty: 0,
            dueAmount: 0, paidAmount: 0, refundAmount: 0, itemCount: 0,
            categoriesSet: cats,
          };
        }
      });
    }

    const all = [
      ...Object.values(unpaidBatches),
      ...Object.values(waitPools),
      ...Object.values(confirmedMap),
      ...Object.values(cancelledMpMap),
    ].map(x => ({
      ...x,
      categories: [...x.categoriesSet].sort((a, b) => moralCatRank(a) - moralCatRank(b)),
      orderCount: x.orders.length,
    }));

    const rank = { '待下单': 0, '待生产': 1, '生产中': 2, '已发货': 3, '已收货': 4, '已取消': 5 };
    all.sort((a, b) => {
      const ra = rank[a.status] ?? 9, rb = rank[b.status] ?? 9;
      if (ra !== rb) return ra - rb;
      return String(b.sortTime || '').localeCompare(String(a.sortTime || ''));
    });
    return all;
  }

  function academicYearSelectHtml(scope, f, allowAll = false) {
    const val = allowAll ? (f.academicYear ?? '') : (f.academicYear || D.DEFAULT_ACADEMIC_YEAR);
    return `<div class="f-item"><label>办理学年</label>
      <select class="sel" data-f-scope="${scope}" data-f-key="academicYear" style="width:136px">
        ${allowAll ? `<option value="" ${val === '' ? 'selected' : ''}>全部学年</option>` : ''}
        ${D.ACADEMIC_YEARS.map(y => `<option value="${esc(y)}" ${val === y ? 'selected' : ''}>${esc(y)}</option>`).join('')}
      </select>
    </div>`;
  }

  function regionSelectorsHtml(scope, f) {
    const provs = Object.keys(D.REGIONS);
    const cities = f.prov && D.REGIONS[f.prov] ? Object.keys(D.REGIONS[f.prov]) : [];
    const dists = f.prov && f.city && D.REGIONS[f.prov]?.[f.city] ? D.REGIONS[f.prov][f.city] : [];
    return `<div class="f-item"><label>所在区域</label>
      <select class="sel" data-f-scope="${scope}" data-f-key="prov" style="width:104px"><option value="">全部省</option>${provs.map(p => `<option value="${esc(p)}" ${f.prov === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
      <select class="sel" data-f-scope="${scope}" data-f-key="city" style="width:104px" ${!f.prov ? 'disabled' : ''}><option value="">全部市</option>${cities.map(c => `<option value="${esc(c)}" ${f.city === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select class="sel" data-f-scope="${scope}" data-f-key="dist" style="width:104px" ${!f.city ? 'disabled' : ''}><option value="">全部区县</option>${dists.map(d => `<option value="${esc(d)}" ${f.dist === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
    </div>`;
  }

  // 自定义双日期框日历选择器（对齐运营后台德育点评卡：单日或区间可选、起止互锁、过去现在未来全开放）
  let DTP = null;

  function dateRangeHtml(scope, f, label = '下单时间') {
    const v1 = f.d1 || '';
    const v2 = f.d2 || '';
    const open1 = DTP && DTP.scope === scope && DTP.key === 'd1';
    const open2 = DTP && DTP.scope === scope && DTP.key === 'd2';
    return `<div class="f-item"><label>${esc(label)}</label>
      <div class="date-range-box">
        <div class="dtp-box ${v1 ? 'has-val' : ''} ${open1 ? 'open' : ''}" tabindex="0" role="button" aria-label="${esc(label)}开始日期" data-act="openDtp:${scope}:d1">
          <span class="dtp-txt ${v1 ? '' : 'ph'}">${esc(v1 || '开始日期')}</span>
          <span class="dtp-ic">${CAL_ICON_SVG}</span>
          ${v1 ? `<button type="button" class="dtp-clear" data-act="clearDtp:${scope}:d1" title="清空开始日期">×</button>` : ''}
        </div>
        <span style="color:var(--color-text-muted)">至</span>
        <div class="dtp-box ${v2 ? 'has-val' : ''} ${open2 ? 'open' : ''}" tabindex="0" role="button" aria-label="${esc(label)}结束日期" data-act="openDtp:${scope}:d2">
          <span class="dtp-txt ${v2 ? '' : 'ph'}">${esc(v2 || '结束日期')}</span>
          <span class="dtp-ic">${CAL_ICON_SVG}</span>
          ${v2 ? `<button type="button" class="dtp-clear" data-act="clearDtp:${scope}:d2" title="清空结束日期">×</button>` : ''}
        </div>
      </div>
    </div>`;
  }

  function closeDtp() {
    document.querySelectorAll('.dtp-pop').forEach(e => e.remove());
    document.querySelectorAll('.dtp-box.open').forEach(e => e.classList.remove('open'));
    DTP = null;
  }

  function openDtpPopover(triggerEl, scope, key) {
    if (DTP && DTP.scope === scope && DTP.key === key) {
      closeDtp();
      return;
    }
    closeDtp();
    const f = getF(scope);
    const curVal = f[key] || '';
    const refStr = curVal || (key === 'd2' && f.d1 ? f.d1 : D.todayStr());
    const [ry, rm] = refStr.split('-').map(Number);
    DTP = {
      scope,
      key,
      year: Number.isFinite(ry) && ry > 1970 ? ry : new Date().getFullYear(),
      month: Number.isFinite(rm) && rm >= 1 && rm <= 12 ? rm : (new Date().getMonth() + 1),
      anchorEl: triggerEl,
    };
    triggerEl.classList.add('open');
    renderDtpPopover();
  }

  function renderDtpPopover() {
    if (!DTP) return;
    document.querySelectorAll('.dtp-pop').forEach(e => e.remove());
    const { scope, key, year, month, anchorEl } = DTP;
    const f = getF(scope);
    const selVal = f[key] || '';
    const minDate = key === 'd2' ? (f.d1 || '') : '';
    const maxDate = key === 'd1' ? (f.d2 || '') : '';
    const today = D.todayStr();
    const pad = n => String(n).padStart(2, '0');

    const firstDow = new Date(year, month - 1, 1).getDay();
    const daysInCur = new Date(year, month, 0).getDate();
    const daysInPrev = new Date(year, month - 1, 0).getDate();

    const cells = [];
    for (let i = firstDow - 1; i >= 0; i--) {
      const d = daysInPrev - i;
      const pm = month === 1 ? 12 : month - 1;
      const py = month === 1 ? year - 1 : year;
      cells.push({ dateStr: `${py}-${pad(pm)}-${pad(d)}`, day: d, muted: true });
    }
    for (let d = 1; d <= daysInCur; d++) {
      cells.push({ dateStr: `${year}-${pad(month)}-${pad(d)}`, day: d, muted: false });
    }
    let nextD = 1;
    while (cells.length < 42) {
      const nm = month === 12 ? 1 : month + 1;
      const ny = month === 12 ? year + 1 : year;
      cells.push({ dateStr: `${ny}-${pad(nm)}-${pad(nextD)}`, day: nextD, muted: true });
      nextD++;
    }

    const pop = document.createElement('div');
    pop.className = 'dtp-pop';
    const todayDisabled = (minDate && today < minDate) || (maxDate && today > maxDate);
    pop.innerHTML = `
      <div class="dtp-hd">
        <div class="dtp-nav-grp">
          <button type="button" class="dtp-nav" data-dtp-nav="-12" title="上一年">«</button>
          <button type="button" class="dtp-nav" data-dtp-nav="-1" title="上一月">‹</button>
        </div>
        <span class="dtp-ym">${year}年 ${pad(month)}月</span>
        <div class="dtp-nav-grp">
          <button type="button" class="dtp-nav" data-dtp-nav="1" title="下一月">›</button>
          <button type="button" class="dtp-nav" data-dtp-nav="12" title="下一年">»</button>
        </div>
      </div>
      <div class="dtp-wks"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
      <div class="dtp-days">
        ${cells.map(c => {
          const disabled = (minDate && c.dateStr < minDate) || (maxDate && c.dateStr > maxDate);
          const isSel = selVal === c.dateStr;
          const isToday = today === c.dateStr;
          const inRange = f.d1 && f.d2 && c.dateStr > f.d1 && c.dateStr < f.d2;
          return `<button type="button" class="dtp-day ${c.muted ? 'muted' : ''} ${isToday ? 'today' : ''} ${inRange ? 'in-range' : ''} ${isSel ? 'sel' : ''}" ${disabled ? 'disabled' : `data-dtp-pick="${c.dateStr}"`}>${c.day}</button>`;
        }).join('')}
      </div>
      <div class="dtp-ft">
        <button type="button" class="lk" data-dtp-clear="1" style="color:var(--color-text-secondary)">清空</button>
        <span style="color:var(--color-text-muted);font-size:11.5px">${key === 'd1' ? (maxDate ? `不晚于 ${maxDate}` : '选择开始日期') : (minDate ? `不早于 ${minDate}` : '选择结束日期')}</span>
        <button type="button" class="lk" ${todayDisabled ? 'disabled style="opacity:.4;cursor:not-allowed"' : `data-dtp-pick="${today}"`}>今天</button>
      </div>
    `;
    document.body.appendChild(pop);

    if (anchorEl && anchorEl.getBoundingClientRect) {
      const rect = anchorEl.getBoundingClientRect();
      const pw = 268, ph = pop.offsetHeight || 308;
      let left = rect.left;
      let top = rect.bottom + 6;
      if (left + pw > window.innerWidth - 12) left = Math.max(12, window.innerWidth - pw - 12);
      if (top + ph > window.innerHeight - 12 && rect.top > ph + 12) top = rect.top - ph - 6;
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
    }
  }

  function matchDateRange(timeStr, d1, d2) {
    if (!d1 && !d2) return true;
    if (!timeStr || timeStr === '--') return false;
    const dayPart = String(timeStr).slice(0, 10);
    if (d1 && dayPart < d1) return false;
    if (d2 && dayPart > d2) return false;
    return true;
  }

  function matchQuickDateWindow(st, tsStr) {
    if (!tsStr) return false;
    const day = String(tsStr).slice(0, 10);
    const today = D.todayStr();
    if (st.dt === 'today') return day === today;
    if (st.dt === 'w') {
      const minD = D.agoFull(6, '00:00:00').slice(0, 10);
      return day >= minD && day <= today;
    }
    if (st.dt === 'm') {
      const minD = D.agoFull(29, '00:00:00').slice(0, 10);
      return day >= minD && day <= today;
    }
    if (st.dt === 'custom') {
      if (st.d1 && day < st.d1) return false;
      if (st.d2 && day > st.d2) return false;
      return true;
    }
    return true;
  }

  function quickDateTipText(st) {
    if (st.dt === 'today') return '今天';
    if (st.dt === 'w') return '近 7 天';
    if (st.dt === 'custom' && (st.d1 || st.d2)) return `${st.d1 || '不限'} ~ ${st.d2 || '不限'}`;
    return '';
  }

  function atPaginate(rows, scope, unit = '条', defSize = 20) {
    const size = getSz(scope, defSize);
    const total = rows.length;
    if (total === 0) {
      setP(scope, 1);
      return { slice: [], pagerHtml: '', total: 0 };
    }
    const maxPage = Math.max(1, Math.ceil(total / size));
    const cur = Math.min(getP(scope), maxPage);
    setP(scope, cur);
    const slice = rows.slice((cur - 1) * size, cur * size);
    const win = 5;
    let from = Math.max(1, cur - 2);
    const to = Math.min(maxPage, from + win - 1);
    from = Math.max(1, to - win + 1);
    const btns = [];
    btns.push(`<span class="pg ${cur <= 1 ? 'disabled' : ''}" ${cur <= 1 ? '' : `data-act="page:${scope}:${cur - 1}"`}>‹</span>`);
    if (from > 1) btns.push(`<span class="pg" data-act="page:${scope}:1">1</span>`);
    if (from > 2) btns.push(`<span class="pg disabled">…</span>`);
    for (let i = from; i <= to; i++) btns.push(`<span class="pg ${i === cur ? 'on' : ''}" data-act="page:${scope}:${i}">${i}</span>`);
    if (to < maxPage - 1) btns.push(`<span class="pg disabled">…</span>`);
    if (to < maxPage) btns.push(`<span class="pg" data-act="page:${scope}:${maxPage}">${maxPage}</span>`);
    btns.push(`<span class="pg ${cur >= maxPage ? 'disabled' : ''}" ${cur >= maxPage ? '' : `data-act="page:${scope}:${cur + 1}"`}>›</span>`);

    const pagerHtml = `<div class="pager">
      <div>共 ${fmtNum(total)} ${esc(unit)} · 第 ${cur} / ${maxPage} 页</div>
      <div class="pg-right">
        <div class="pgs">${btns.join('')}</div>
        <select class="size-sel" data-sz-scope="${scope}" aria-label="每页条数">
          ${[10, 20, 50, 100].map(sz => `<option value="${sz}" ${sz === size ? 'selected' : ''}>${sz} 条/页</option>`).join('')}
        </select>
        <span class="pg-jump">跳至 <input type="number" min="1" max="${maxPage}" data-jump-scope="${scope}" data-jump-max="${maxPage}" value="${cur}" aria-label="跳转页码"> 页</span>
      </div>
    </div>`;
    return { slice, pagerHtml, total };
  }

  function paginate(rows, scope, defSize = 20, unit = '条') {
    return atPaginate(rows, scope, unit, defSize);
  }

  function batchRowActions(b) {
    const identReady = D.isIdentityReady();
    const canPay = identReady && hasPerm('MC_STAT_PAY');
    const canConfirm = identReady && hasPerm('MC_STAT_CONFIRM');
    const canBatchCancel = identReady && (hasPerm('MC_STAT_CANCEL') || hasPerm('MC_ORDER_CANCEL'));
    const canExport = hasPerm('MC_STAT_EXPORT');
    const canShip = identReady && hasPerm('MC_STAT_SHIP');

    if (b.status === '待下单' || b.status === '待支付') {
      const orderBtn = `<button type="button" class="lk ${canPay ? '' : 'is-perm-disabled'}" ${canPay ? '' : `disabled title="${!identReady ? '代理商身份未就绪' : '无支付权限'}"`} data-act="openPayBatch:${esc(b.key)}">支付</button>`;
      return `<button type="button" class="lk" data-act="viewBatch:${esc(b.key)}">查看</button>${orderBtn}`;
    }
    if (b.status === '待生产') {
      const cfmBtn = `<button type="button" class="lk ${canConfirm ? '' : 'is-perm-disabled'}" ${canConfirm ? '' : `disabled title="${!identReady ? '代理商身份未就绪' : '无确认生产权限'}"`} data-act="confirmBatch:${esc(b.key)}">确认生产</button>`;
      const cancelLabel = b.paidAmount > 0 ? '退款' : '取消';
      const cancelBtn = `<button type="button" class="lk danger ${canBatchCancel ? '' : 'is-perm-disabled'}" ${canBatchCancel ? '' : 'disabled title="无取消/退款权限"'} data-act="cancelWaitProdBatch:${esc(b.key)}">${cancelLabel}</button>`;
      return `<button type="button" class="lk" data-act="viewBatch:${esc(b.key)}">查看</button>${cfmBtn}${cancelBtn}`;
    }
    if (b.status === '已取消') {
      return `<button type="button" class="lk" data-act="viewBatch:${esc(b.key)}">查看</button>`;
    }
    const expBtn = `<button type="button" class="lk ${canExport ? '' : 'is-perm-disabled'}" ${canExport ? '' : 'disabled title="无明细导出权限"'} data-act="exportPkg:${esc(b.batchNo)}">明细导出</button>`;
    if (b.status === '生产中') {
      const shipBtn = `<button type="button" class="lk ${canShip ? '' : 'is-perm-disabled'}" ${canShip ? '' : 'disabled title="无发货权限"'} data-act="shipModal:${esc(b.batchNo)}">发货</button>`;
      return `<button type="button" class="lk" data-act="viewBatch:${esc(b.key)}">查看</button>${expBtn}${shipBtn}`;
    }
    return `<button type="button" class="lk" data-act="viewBatch:${esc(b.key)}">查看</button>${expBtn}`;
  }

  /* =========================================================================
   * 页面 0：客户管理 -> 代理商档案（开户主体信息与收货地址列表严格物理隔离）
   * ========================================================================= */
  function renderProfilePage() {
    if (!hasPerm('AGENT_PROFILE_VIEW')) {
      return `<div class="card" style="text-align:center;padding:48px 20px"><h3>暂无访问权限</h3></div>`;
    }
    D.normalizeAgentAddresses(ST);
    const ctx = getIdentityContext();
    const prof = window.ZXHMoralCrossHub
      ? window.ZXHMoralCrossHub.resolveAgentProfile(ctx.agentId)
      : D.getActiveAgentProfile(ctx.agentId);
    const canManageAddr = D.isIdentityReady() && hasPerm('AGENT_ADDRESS_MANAGE');
    const addrRows = UI.forceEmpty ? [] : (ST.agentAddresses || []);
    const pg = paginate(addrRows, 'ag_addr', 10, '条');

    const agentName = prof?.agentName || '--';
    const levelName = prof?.levelName || '--';
    const contactName = prof?.contactName || '--';
    const phone = prof?.phone || '--';
    const region = prof?.regionText || '--';

    // 解析当前代理商已授权产品（固定渲染两行：校徽类 / 点评卡类，严格按二维码点评卡在前、RFID点评卡在后，无授权显示「无」）
    let authProductLines = ['校徽类（无）', '点评卡类（无）'];
    try {
      const chRaw = JSON.parse(localStorage.getItem(D.CHANNEL_STATE_KEY) || 'null');
      const allProds = chRaw?.S?.products || chRaw?.state?.products || [];
      const agObj = (chRaw?.S?.agents || chRaw?.state?.agents || []).find(a => a.id === ctx.agentId);
      const authIds = new Set((agObj?.authorizedProducts || []).map(x => x.productId));
      const badgeNames = [];
      const moralItems = [];
      if (allProds.length) {
        allProds.forEach(p => {
          if (!p || p.deleted) return;
          if (agObj && !authIds.has(p.id)) return;
          const isMoral = /点评卡|积分卡/.test(String(p.productType || p.category || p.modelName || ''));
          if (isMoral) {
            moralItems.push({
              cat: D.normalizeCategory(p.category || p.modelName),
              code: String(p.modelCode || ''),
              name: D.normalizeMoralText(p.modelName || p.category),
            });
          } else {
            badgeNames.push(p.modelName || p.name || p.id);
          }
        });
        moralItems.sort((a, b) => (moralCatRank(a.cat) - moralCatRank(b.cat)) || a.code.localeCompare(b.code));
        const moralNames = moralItems.map(x => x.name);
        authProductLines = [
          `校徽类（${badgeNames.length ? badgeNames.join('、') : '无'}）`,
          `点评卡类（${moralNames.length ? moralNames.join('、') : '无'}）`,
        ];
      } else {
        const moralModels = D.getAuthorizedMoralModels(ctx.agentId);
        const mNames = moralModels.map(m => D.normalizeMoralText(m.modelName || m.category));
        authProductLines = [
          '校徽类（K3 智能校徽、S2 基础校徽）',
          `点评卡类（${mNames.length ? mNames.join('、') : '无'}）`,
        ];
      }
    } catch {}

    return `
      <div class="page-head">
        <div><h1>代理商档案</h1></div>
      </div>

      <div class="card">
        <div class="sec-t" style="margin-top:0">主体信息</div>
        <div class="profile-grid">
          <div class="profile-item"><span class="pk">代理商名称</span><span class="pv">${esc(agentName)}</span></div>
          <div class="profile-item"><span class="pk">代理等级</span><span class="pv">${esc(levelName)}</span></div>
          <div class="profile-item"><span class="pk">联系人</span><span class="pv">${esc(contactName)}</span></div>
          <div class="profile-item"><span class="pk">联系电话</span><span class="pv mono">${esc(phone)}</span></div>
          <div class="profile-item"><span class="pk">所在区域</span><span class="pv">${esc(region)}</span></div>
          <div class="profile-item" style="grid-column:1/-1"><span class="pk">已授权产品</span><span class="pv" style="display:flex;flex-direction:column;gap:4px">${authProductLines.map(x => `<div>${esc(x)}</div>`).join('')}</span></div>
        </div>
      </div>

      <div class="card flush">
        <div class="card-toolbar">
          <span class="card-toolbar-title">收货地址</span>
          <button type="button" class="btn pri ${canManageAddr ? '' : 'is-perm-disabled'}" ${canManageAddr ? '' : 'disabled'} data-act="openAddrModal:new">新增收货地址</button>
        </div>
        <div class="at-tbl-scroll">
          <table class="mc-tbl">
            <thead>
              <tr>
                <th>收货人</th>
                <th>联系电话</th>
                <th>详细地址</th>
                <th>默认标记</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(a => {
                const canSetDef = canManageAddr && !a.isDefault;
                const canDel = canManageAddr && !a.isDefault;
                return `<tr>
                <td>${esc(a.receiver)}</td>
                <td><span class="mono">${esc(a.phone)}</span></td>
                <td><span class="cell-ell w320" title="${esc(a.address)}">${esc(a.address)}</span></td>
                <td>${a.isDefault ? '<span class="tag tag-green">默认地址</span>' : '<span style="color:var(--color-text-muted)">--</span>'}</td>
                <td>
                  <button type="button" class="lk ${canSetDef ? '' : 'is-perm-disabled'}" ${canSetDef ? '' : `disabled title="${a.isDefault ? '当前已是默认地址' : '无操作权限'}"`} data-act="setDefaultAddr:${esc(a.id)}">设为默认</button>
                  <button type="button" class="lk ${canManageAddr ? '' : 'is-perm-disabled'}" ${canManageAddr ? '' : 'disabled'} data-act="openAddrModal:${esc(a.id)}">编辑</button>
                  <button type="button" class="lk danger ${canDel ? '' : 'is-perm-disabled'}" ${canDel ? '' : `disabled title="${a.isDefault ? '默认地址不可删除' : '无操作权限'}"`} data-act="deleteAddr:${esc(a.id)}">删除</button>
                </td>
              </tr>`;
              }).join('') : `<tr><td colspan="5" class="empty">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  let addrDraft = null;
  function openAddressModal(idOrNew) {
    if (!hasPerm('AGENT_ADDRESS_MANAGE')) return toast('权限已变更，请重新查看', 'err');
    ST = D.loadState();
    const isNew = !idOrNew || idOrNew === 'new';
    const old = isNew ? null : (ST.agentAddresses || []).find(a => a.id === idOrNew);
    if (!isNew && !old) return toast('地址已变更，请刷新列表后查看', 'err');
    addrDraft = {
      id: old ? old.id : '',
      receiver: old ? old.receiver : '',
      phone: old ? old.phone : '',
      address: old ? old.address : '',
      baseUpdatedAt: old ? (old.updatedAt || '') : '',
      errors: {},
    };
    renderAddressModal();
  }

  function renderAddressModal() {
    if (!addrDraft) return;
    const d = addrDraft;
    const body = `
      <div class="f-row">
        <label class="req">收货人：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.receiver ? 'err' : ''}" id="ag-addr-receiver" maxlength="20" value="${esc(d.receiver)}" style="max-width:340px;width:100%" placeholder="请输入收货人姓名（1～20字）">
          <div class="f-err">${esc(d.errors.receiver || '')}</div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">联系电话：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.phone ? 'err' : ''}" id="ag-addr-phone" maxlength="11" value="${esc(d.phone)}" style="max-width:340px;width:100%" placeholder="请输入 11 位手机号码">
          <div class="f-err">${esc(d.errors.phone || '')}</div>
        </div>
      </div>
      <div class="f-row" style="margin-bottom:4px">
        <label class="req">详细地址：</label>
        <div class="f-ctl">
          <textarea class="ipt ${d.errors.address ? 'err' : ''}" id="ag-addr-detail" rows="3" maxlength="50" style="max-width:440px;width:100%" placeholder="请输入详细收货地址（1～50字）">${esc(d.address)}</textarea>
          <div class="f-err">${esc(d.errors.address || '')}</div>
        </div>
      </div>
    `;
    openModal(d.id ? '编辑收货地址' : '新增收货地址', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="saveAddrModal">确认</button>
    `, 'sm');
  }

  function saveAddressModal(triggerBtn) {
    if (!guardPermOrDisable(triggerBtn, 'AGENT_ADDRESS_MANAGE')) return;
    if (!addrDraft) return;
    addrDraft.receiver = String(document.getElementById('ag-addr-receiver')?.value || '').trim();
    addrDraft.phone = String(document.getElementById('ag-addr-phone')?.value || '').trim();
    addrDraft.address = String(document.getElementById('ag-addr-detail')?.value || '').trim();
    addrDraft.errors = {};

    if (addrDraft.receiver.length < 1 || addrDraft.receiver.length > 20) {
      addrDraft.errors.receiver = '收货人限 1～20 字';
    }
    if (!/^1[3-9]\d{9}$/.test(addrDraft.phone)) {
      addrDraft.errors.phone = '请输入有效手机号';
    }
    if (addrDraft.address.length < 1 || addrDraft.address.length > 50) {
      addrDraft.errors.address = '地址限 1～50 字';
    }
    if (Object.keys(addrDraft.errors).length) {
      renderAddressModal();
      return;
    }

    const fresh = D.loadState();
    fresh.agentAddresses ||= [];
    const t = D.nowStr();
    if (addrDraft.id) {
      const hit = fresh.agentAddresses.find(x => x.id === addrDraft.id);
      if (!hit || (addrDraft.baseUpdatedAt && hit.updatedAt && hit.updatedAt !== addrDraft.baseUpdatedAt)) {
        ST = fresh;
        toast('地址已变更', 'err');
        return;
      }
      hit.receiver = addrDraft.receiver;
      hit.phone = addrDraft.phone;
      hit.address = addrDraft.address;
      hit.updatedAt = t;
      D.saveState(fresh);
      ST = fresh;
      D.pushAgentOpLog('代理商档案', hit.receiver, `编辑收货地址：${hit.receiver} ${hit.phone} ${hit.address}`);
      toast('收货地址已更新', 'ok');
    } else {
      const isFirst = fresh.agentAddresses.length === 0;
      const newRec = {
        id: 'addr-ag-' + Date.now(),
        receiver: addrDraft.receiver,
        phone: addrDraft.phone,
        address: addrDraft.address,
        isDefault: isFirst,
        updatedAt: t,
      };
      fresh.agentAddresses.push(newRec);
      D.saveState(fresh);
      ST = fresh;
      D.pushAgentOpLog('代理商档案', newRec.receiver, `新增收货地址${isFirst ? '（自动设为默认）' : ''}：${newRec.receiver} ${newRec.phone} ${newRec.address}`);
      toast(isFirst ? '已新增并自动设为默认收货地址' : '已新增收货地址', 'ok');
    }
    addrDraft = null;
    closeModal();
    render();
  }

  function setDefaultAgentAddress(addrId, triggerBtn) {
    if (!guardPermOrDisable(triggerBtn, 'AGENT_ADDRESS_MANAGE')) return;
    const fresh = D.loadState();
    const hit = (fresh.agentAddresses || []).find(a => a.id === addrId);
    if (!hit) {
      ST = fresh;
      render();
      return toast('默认地址已变更', 'err');
    }
    fresh.agentAddresses.forEach(a => { a.isDefault = (a.id === addrId); });
    hit.updatedAt = D.nowStr();
    D.saveState(fresh);
    ST = fresh;
    D.pushAgentOpLog('代理商档案', hit.receiver, `设为默认收货地址：${hit.receiver} ${hit.phone} ${hit.address}`);
    render();
    toast('已设为默认收货地址', 'ok');
  }

  function confirmDeleteAgentAddress(addrId, triggerBtn) {
    if (!guardPermOrDisable(triggerBtn, 'AGENT_ADDRESS_MANAGE')) return;
    const hit = (ST.agentAddresses || []).find(a => a.id === addrId);
    if (!hit) return toast('地址已变更', 'err');
    if (hit.isDefault) return toast('默认收货地址不可删除', 'err');
    const tip = '确认删除该条收货地址吗？';
    openModal('删除收货地址', `<p style="font-size:13.5px;line-height:1.65">${esc(tip)}</p><div class="sub-muted" style="margin-top:8px">${esc(hit.receiver)} · ${esc(hit.phone)} · ${esc(hit.address)}</div>`, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn danger" data-act="doDeleteAddr:${esc(addrId)}">确认</button>
    `, 'sm');
  }

  function executeDeleteAgentAddress(addrId, triggerBtn) {
    if (!guardPermOrDisable(triggerBtn, 'AGENT_ADDRESS_MANAGE')) return;
    const fresh = D.loadState();
    const idx = (fresh.agentAddresses || []).findIndex(a => a.id === addrId);
    if (idx < 0) {
      ST = fresh;
      closeModal();
      render();
      return toast('地址已变更', 'err');
    }
    if (fresh.agentAddresses[idx].isDefault) {
      ST = fresh;
      closeModal();
      render();
      return toast('默认收货地址不可删除', 'err');
    }
    const [removed] = fresh.agentAddresses.splice(idx, 1);
    D.saveState(fresh);
    ST = fresh;
    D.pushAgentOpLog('代理商档案', removed.receiver, `删除收货地址：${removed.receiver} ${removed.phone}`);
    closeModal();
    render();
    toast('已删除收货地址', 'ok');
  }

  /* =========================================================================
   * 待下单合并批次 -> 独立《批次下单》子页面（冻结初始快照 + 支付/零元确认前强校验一致性拦截）
   * ========================================================================= */
  function resolveDefaultShippingAddress(addrType, schoolId, stateObj = ST) {
    if (addrType === 'AGENT') {
      D.normalizeAgentAddresses(stateObj);
      const a = stateObj.agentDefaultAddress || {};
      const receiver = String(a.receiver || '').trim();
      const phone = String(a.phone || '').trim();
      const address = String(a.address || '').trim();
      const complete = Boolean(receiver && phone && address);
      return {
        complete,
        receiver,
        phone,
        address,
        sig: `${receiver}|${phone}|${address}`,
        label: '代理商默认地址',
        warnMsg: complete ? '' : '请先完善默认地址（当前代理商默认收货人、联系电话或详细地址缺失）',
      };
    }
    if (addrType === 'SCHOOL') {
      const sc = (stateObj.schools || []).find(s => s.id === schoolId) || {};
      const receiver = String(sc.receiver || '').trim();
      const phone = String(sc.phone || '').trim();
      const address = String(sc.address || '').trim();
      const complete = Boolean(receiver && phone && address);
      return {
        complete,
        receiver,
        phone,
        address,
        sig: `${receiver}|${phone}|${address}`,
        label: `学校默认地址（${sc.name || '合作学校'}）`,
        warnMsg: complete ? '' : `请先完善默认地址（学校「${sc.name || '当前学校'}」默认收货人、联系电话或详细地址缺失，可切换为代理商地址）`,
      };
    }
    return { complete: false, receiver: '', phone: '', address: '', sig: '', label: '', warnMsg: '' };
  }

  // 计算指定 MP 在最新持久化状态、授权渠道单价及学校终身剩余赠送额度下的权威实时快照（调用 ZXHMoralCrossHub.buildMpQuoteSnapshot）
  function computeLiveMpSnapshot(payBatchNo) {
    const freshSt = D.loadState();
    const hub = window.ZXHMoralCrossHub;
    const liveModels = D.getAuthorizedMoralModels(freshSt.agentId);
    const modelPriceMap = new Map(liveModels.map(m => [m.id, m]));
    const catPriceMap = new Map(liveModels.map(m => [D.normalizeCategory(m.category), m]));

    const allMpOrders = (freshSt.orders || []).filter(o => o && o.payBatchNo === payBatchNo);
    const activeOrders = [];
    const cancelledOrders = [];
    let alreadyOrdered = false;

    allMpOrders.forEach(o => {
      const stNorm = o.status === '待支付' ? '待下单' : o.status;
      if (stNorm === '待下单' && !o.excludedFromStats) {
        activeOrders.push(o);
      } else if (stNorm === '已取消') {
        cancelledOrders.push(o);
      } else if (['待生产', '生产中', '已发货', '已收货'].includes(stNorm) || o.walletPaid) {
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
        const cat = D.normalizeCategory(it.category);
        const liveModel = modelPriceMap.get(it.modelId) || catPriceMap.get(cat);
        const pr = hub ? hub.resolveChannelUnitPrice(it.modelId || cat, '代理', freshSt.agentId) : null;
        const unitP = (pr && pr.ok) ? Number(pr.unitPrice) : (liveModel ? Number(liveModel.channelPrice) : 0);
        const modelStatus = (pr && pr.ok) ? '启用' : (liveModel ? liveModel.status : '停用');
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
          status: '待下单',
        });

        lines.push({
          seq: lines.length + 1,
          orderNo: o.orderNo,
          cancelled: false,
          category: cat,
          modelId: it.modelId,
          modelName: D.normalizeMoralText(it.modelName),
          modelStatus,
          cardName: D.normalizeMoralText(it.cardName),
          dimension: it.dimension,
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
          category: D.normalizeCategory(it.category),
          modelName: D.normalizeMoralText(it.modelName),
          cardName: D.normalizeMoralText(it.cardName),
          dimension: it.dimension,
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
          blockReason: lines.length === 0 ? '该批次下已无有效办理记录，无法下单' : (totalQty <= 0 ? '有效生卡总张数须大于 0' : ''),
          payableYuan: dueAmount,
          snapshotKey: `${payBatchNo}#${dueAmount.toFixed(2)}#${lines.map(l => `${l.orderNo}:${l.totalQty}:${l.freeQty}:${l.paidQty}:${l.unitPrice.toFixed(2)}`).join('|')}`,
        };

    const canConfirm = Boolean(D.isIdentityReady() && ownOk && hubQuote.canConfirm && activeOrders.length > 0 && totalQty > 0);
    const blockReason = !D.isIdentityReady()
      ? '当前代理商身份未就绪，无法结算下单'
      : (!ownOk ? '该学校当前不归属本代理商，无法结算下单' : (hubQuote.blockReason || (!activeOrders.length || totalQty <= 0 ? '有效办理记录为空或总张数为 0，禁止下单' : '')));

    if (canConfirm) {
      dueAmount = Number(hubQuote.payableYuan.toFixed(2));
    }

    return {
      freshSt,
      payBatchNo,
      schoolId: head?.schoolId || '',
      schoolName: head?.schoolName || '',
      academicYear: head ? orderAcademicYear(head) : D.DEFAULT_ACADEMIC_YEAR,
      region: (own && own.regionText) || (head ? D.formatRegionText(head.province, head.city, head.district) : '--'),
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
      activeSig: hubQuote.snapshotKey,
    };
  }

  function openPayBatchSubpage(batchKey, triggerBtn = null) {
    if (!guardIdentityReady(triggerBtn)) return;
    if (!guardPermOrDisable(triggerBtn, 'MC_STAT_PAY')) return;
    ST = D.loadState();
    const b = buildStatBatches().find(x => x.key === batchKey && (x.status === '待下单' || x.status === '待支付'));
    if (!b) return toast('该批次已支付或已取消', 'err');
    const snap = computeLiveMpSnapshot(b.payBatchNo);
    if (!snap.activeCount || snap.totalQty <= 0) return toast(snap.blockReason || '该批次无有效明细，无法支付', 'err');
    closeDrawer();
    if (UI.payDraft?.payBatchNo && UI.payDraft.payBatchNo !== b.payBatchNo) {
      releaseBatchSoftClaim(UI.payDraft.payBatchNo);
    }
    UI.payBatchKey = '';
    UI.payDraft = {
      batchKey,
      payBatchNo: b.payBatchNo,
      addrType: '',
      addrSig: '',
      postageType: 'COD',
      addrErr: '',
      snapshot: snap,
      staleDetected: false,
    };
    setBatchSoftClaim(b.payBatchNo);
    renderPayBatchModal();
  }

  function refreshPayBatchSnapshot() {
    const pbNo = UI.payDraft?.payBatchNo;
    if (!pbNo) return;
    ST = D.loadState();
    const snap = computeLiveMpSnapshot(pbNo);
    if (snap.alreadyOrdered) {
      releaseBatchSoftClaim(pbNo);
      UI.payBatchKey = '';
      closeModal();
      UI.statTab = 'wait';
      render();
      toast('该批次已完成支付', 'ok');
      return;
    }
    if (snap.allCancelled || !snap.activeCount || snap.totalQty <= 0) {
      releaseBatchSoftClaim(pbNo);
      UI.payBatchKey = '';
      closeModal();
      UI.statTab = 'all';
      render();
      toast(snap.blockReason || '该批次下全部办理记录已取消', 'err');
      return;
    }
    UI.payDraft.snapshot = snap;
    UI.payDraft.staleDetected = false;
    renderPayBatchModal();
    toast('已刷新为最新订单明细与金额，请核对后支付', 'ok');
  }

  function renderPayBatchModal() {
    const pd = UI.payDraft;
    if (!pd || !pd.snapshot) return;
    const wl = D.computeUnifiedWallet(ST);
    const snap = pd.snapshot;
    const totalPayable = Number(snap.dueAmount.toFixed(2));
    const isZeroOrder = snap.canConfirm && snap.activeCount > 0 && snap.totalQty > 0 && totalPayable === 0;
    const canPay = D.isIdentityReady() && hasPerm('MC_STAT_PAY');
    const balanceLack = !isZeroOrder && totalPayable > 0 && wl.availableBalance < totalPayable;
    const lackYuan = balanceLack ? Number((totalPayable - wl.availableBalance).toFixed(2)) : 0;
    const expectedAfterYuan = balanceLack ? null : Number((wl.availableBalance - totalPayable).toFixed(2));
    const submitDisabled = !canPay || !snap.canConfirm || balanceLack;

    const body = `
      ${pd.staleDetected ? `
        <div class="warn-banner" role="alert" style="margin-bottom:12px">
          <div><b>订单有变化，请刷新后重试</b></div>
          <button type="button" class="btn pri sm" data-act="refreshPayBatchSnap">刷新最新订单</button>
        </div>
      ` : ''}
      ${!snap.canConfirm ? `
        <div class="warn-banner" role="alert" style="margin-bottom:12px">
          <div><b>${esc(snap.blockReason || '当前批次无法结算支付')}</b></div>
          <button type="button" class="btn sm" data-act="refreshPayBatchSnap">刷新</button>
        </div>
      ` : ''}
      <div class="pay-meta-strip" style="margin-bottom:12px">
        <div class="pay-meta-left">
          <span>学校：<b>${esc(snap.schoolName)}</b>（${esc(snap.region)}）</span>
          <span>提报时间：<b>${esc(snap.submitTime || '--')}</b></span>
          <span>有效汇总：<b>${snap.lines.length}</b> 种 · 共 <b>${fmtNum(snap.totalQty)}</b> 张</span>
        </div>
        <div class="pay-meta-right">
          <button type="button" class="btn sm" data-act="refreshPayBatchSnap">刷新重核</button>
        </div>
      </div>

      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px;margin-bottom:14px">
        <table class="mc-tbl" style="min-width:860px">
          <thead>
            <tr>
              <th>办理编号 DK</th>
              <th>产品类别</th>
              <th>款式</th>
              <th>点评卡名称</th>
              <th>指标维度</th>
              <th>点评项</th>
              <th>面值</th>
              <th>办理张数</th>
              <th class="amt">实时渠道单价</th>
              <th class="amt">小计</th>
            </tr>
          </thead>
          <tbody>
            ${snap.lines.length ? snap.lines.map(r => `<tr>
              <td><span class="mono">${esc(r.orderNo)}</span></td>
              <td>${esc(r.category)}</td>
              <td>${esc(r.modelName)}${r.modelStatus !== '启用' ? ' <span class="tag tag-red">停用</span>' : ''}</td>
              <td><b>${esc(r.cardName)}</b></td>
              <td>${esc(r.dimension)}</td>
              <td>${esc(r.evalItem || '--')}</td>
              <td>${fmtFaceScore(r.growthScore)}</td>
              <td><b>${fmtNum(r.totalQty)}</b></td>
              <td class="amt">${fmtMoney(r.unitPrice)}</td>
              <td class="amt"><b>${fmtMoney(r.lineAmount)}</b></td>
            </tr>`).join('') : `<tr><td colspan="10" class="empty">暂无有效办理记录</td></tr>`}
            ${snap.cancelledLines.map(r => `<tr style="opacity:.55;background:#fafafa">
              <td><span class="mono">${esc(r.orderNo)}</span> <span class="tag tag-gray">已取消</span></td>
              <td>${esc(r.category)}</td>
              <td>${esc(r.modelName)}</td>
              <td>${esc(r.cardName)}</td>
              <td>${esc(r.dimension)}</td>
              <td>${esc(r.evalItem || '--')}</td>
              <td>${fmtFaceScore(r.growthScore)}</td>
              <td>${fmtNum(r.totalQty)}</td>
              <td class="amt">${fmtMoney(r.unitPrice)}</td>
              <td class="amt">¥0.00</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>

      ${balanceLack ? `
        <div class="pay-addr-warn" style="margin-bottom:12px">
          <div>预充值钱包可用余额不足（当前可用 <b>${fmtMoney(wl.availableBalance)}</b>，还差 <b>${fmtMoney(lackYuan)}</b>）。${hasPerm('WALLET_RECHARGE') && D.isIdentityReady() ? `<button type="button" class="lk" style="font-weight:600;margin-left:6px" data-act="goWalletRechargeFromPay:${lackYuan}">去充值</button>` : ''}</div>
        </div>
      ` : ''}

      <div class="sum-strip" style="border:1px solid var(--color-divider);border-radius:8px;background:#f8fafd">
        <span>钱包当前可用余额：<b>${fmtMoney(wl.availableBalance)}</b></span>
        ${balanceLack ? `<span style="color:var(--color-danger)">差额：<b>${fmtMoney(lackYuan)}</b></span>` : `<span>预计扣后余额：<b>${expectedAfterYuan == null ? '--' : fmtMoney(expectedAfterYuan)}</b></span>`}
        <span style="margin-left:auto">本次应付合计：<b class="hl" style="font-size:16px">${fmtMoney(totalPayable)}</b></span>
      </div>
    `;

    openModal(`批次支付 · ${snap.schoolName}`, body, `
      <button type="button" class="btn" data-act="cancelPayBatch">取消</button>
      <button type="button" class="btn pri ${submitDisabled ? 'is-perm-disabled' : ''}" ${submitDisabled ? 'disabled' : ''} data-act="submitPayBatch">${isZeroOrder ? '确认（¥0.00）' : `确认支付 ${fmtMoney(totalPayable)}`}</button>
    `, 'wide');
  }

  function renderPayBatchSubpage(b) {
    setTimeout(() => openPayBatchSubpage(b.key), 0);
    return `<div class="card" style="padding:32px;text-align:center;color:var(--color-text-muted)">正在打开批次支付弹窗…</div>`;
  }

  function validatePayBatchBeforeCommit(triggerBtn) {
    if (!guardIdentityReady(triggerBtn)) return null;
    if (!guardPermOrDisable(triggerBtn, 'MC_STAT_PAY')) return null;
    const pd = UI.payDraft;
    if (!pd || !pd.snapshot || !pd.payBatchNo) {
      toast('未找到待支付批次', 'err');
      return null;
    }
    const live = computeLiveMpSnapshot(pd.payBatchNo);
    if (live.alreadyOrdered) {
      closeModal();
      releaseBatchSoftClaim(pd.payBatchNo);
      ST = live.freshSt;
      UI.payBatchKey = '';
      UI.statTab = 'wait';
      render();
      toast('该批次已完成支付', 'err');
      return null;
    }
    if (live.allCancelled || live.snapshotKey !== pd.snapshot.snapshotKey || live.dueAmount !== pd.snapshot.dueAmount) {
      pd.staleDetected = true;
      renderPayBatchModal();
      toast('订单有变化，请刷新后重试', 'err');
      return null;
    }
    if (!live.canConfirm || live.activeCount <= 0 || live.totalQty <= 0) {
      renderPayBatchModal();
      toast(live.blockReason || '有效明细为空或单价异常，无法支付', 'err');
      return null;
    }
    const wl = D.computeUnifiedWallet(live.freshSt);
    const totalPayable = Number(live.dueAmount.toFixed(2));
    if (totalPayable > 0 && wl.availableBalance < totalPayable) {
      ST = live.freshSt;
      renderPayBatchModal();
      toast('钱包可用余额不足，请先充值', 'err');
      return null;
    }
    return { live, totalPayable, wl };
  }

  function openPayBatchConfirmModal(triggerBtn) {
    const checked = validatePayBatchBeforeCommit(triggerBtn);
    if (!checked) return;
    const { live, totalPayable } = checked;
    const isZero = totalPayable === 0;
    const title = isZero ? '确认支付' : '支付确认';
    const cardListHtml = `
      <div class="at-tbl-scroll" style="margin:10px 0 12px;border:1px solid var(--color-divider);border-radius:6px">
        <table class="sub-table" style="font-size:12px">
          <thead><tr><th>点评卡名称</th><th>产品类别</th><th>款式</th><th>办理张数</th><th class="amt">单价</th><th class="amt">小计</th></tr></thead>
          <tbody>
            ${live.lines.map(r => `<tr>
              <td><b>${esc(r.cardName)}</b></td>
              <td>${esc(r.category)}</td>
              <td>${esc(r.modelName)}</td>
              <td><b>${fmtNum(r.totalQty)}</b></td>
              <td class="amt">${fmtMoney(r.unitPrice)}</td>
              <td class="amt"><b>${fmtMoney(r.lineAmount)}</b></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    const body = `
      ${kvRow('学校名称', `<b>${esc(live.schoolName)}</b>`)}
      ${kvRow('有效明细', `${live.lines.length} 种点评卡 · 共 ${fmtNum(live.totalQty)} 张`)}
      ${cardListHtml}
      ${kvRow('应付合计', `<b class="amt" style="color:var(--color-danger);font-size:15px">${fmtMoney(totalPayable)}</b><span class="sub2" style="display:inline;margin-left:6px">从本代理商预充值钱包实时扣除</span>`)}
    `;
    openModal(title, body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="submitPayBatch">确认支付</button>
    `, 'md');
  }

  function submitPayBatch(triggerBtn) {
    if (isSubmittingPayBatch) return;
    isSubmittingPayBatch = true;
    try {
      const checked = validatePayBatchBeforeCommit(triggerBtn);
      if (!checked) return;
      const { live, totalPayable } = checked;
      const freshSt = live.freshSt;
      const ctx = getIdentityContext();
      const t = D.nowStr();
      let walletTxNo = '';

      if (totalPayable > 0) {
        walletTxNo = D.genNo('WL', 8);
        const orderNosText = live.activeOrderNos.join('、');
        freshSt.walletTxns.push({
          txNo: walletTxNo,
          type: '消费',
          bizType: '点评卡支付',
          method: '代理商钱包余额扣款',
          amount: -totalPayable,
          time: t,
          payBatchNo: live.payBatchNo,
          orderNo: live.activeOrderNos[0] || '',
          refNo: live.payBatchNo,
          schoolName: live.schoolName,
          summary: `批次支付德育点评卡 · ${live.schoolName}（${live.lines.length}种卡共${live.totalQty}张，关联记录 ${orderNosText}）`,
          operator: ctx.operatorDisplay,
        });
      }

      const activeSet = new Set(live.activeOrderNos);
      const updatedOrders = [];
      (freshSt.orders || []).forEach(o => {
        if (!activeSet.has(o.orderNo)) return;
        o.status = '待生产';
        o.walletPaid = true;
        o.walletTxNo = walletTxNo;
        o.payTime = t;
        o.postageType = 'COD';
        o.postagePaidAmount = 0;
        const lineHit = live.lines.find(l => l.orderNo === o.orderNo);
        if (lineHit && o.items?.[0]) {
          o.items[0].freeQty = lineHit.freeQty;
          o.items[0].paidQty = lineHit.paidQty;
          o.items[0].unitPrice = lineHit.unitPrice;
        }
        updatedOrders.push(o);
      });

      D.saveState(freshSt);
      ST = freshSt;
      releaseBatchSoftClaim(live.payBatchNo);
      recordHandledBatchForOperator({
        payBatchNo: live.payBatchNo,
        schoolName: live.schoolName,
        totalQty: live.totalQty,
        freeQty: live.freeQty,
        paidQty: live.paidQty,
        shipReceiver: '',
        shipPhone: '',
        shipAddress: '',
        orders: updatedOrders,
      }, totalPayable === 0 ? '零元确认支付' : '已支付');

      D.pushAgentOpLog(
        '批次支付',
        live.payBatchNo,
        `学校：${live.schoolName}；有效卡种：${live.lines.length}种（共${live.totalQty}张）；实付合计：${fmtMoney(totalPayable)}${walletTxNo ? `；钱包流水：${walletTxNo}` : ''}`,
        ctx.operatorDisplay
      );

      closeModal();
      UI.payBatchKey = '';
      UI.payDraft = { batchKey: '', payBatchNo: '', addrType: '', postageType: 'COD', addrErr: '', snapshot: null, staleDetected: false };
      UI.statTab = 'wait';
      render();
      window.scrollTo(0, 0);
      toast(totalPayable === 0 ? `批次 ${live.payBatchNo} 已确认（¥0.00），已转入「待生产」` : `批次 ${live.payBatchNo} 支付成功（实付 ${fmtMoney(totalPayable)}），已转入「待生产」`, 'ok');
    } finally {
      isSubmittingPayBatch = false;
    }
  }

  /* =========================================================================
   * 页面 1：德育点评卡 -> 办理统计（7 个页签：办理汇总 / 全部订单 / 待支付 / 待生产 / 生产中 / 已发货 / 已收货）
   * ========================================================================= */
  function renderStatPage() {
    if (!hasPerm('MC_STAT_VIEW')) {
      return `<div class="card" style="text-align:center;padding:48px 20px"><h3>暂无访问权限</h3><p class="ph-desc" style="margin-top:6px">当前账号未开通「办理统计 · 查看」权限。</p></div>`;
    }
    const batches = buildStatBatches('', true, true);
    if (UI.payBatchKey) {
      const pbNo = UI.payDraft?.payBatchNo || UI.payBatchKey.replace(/^UNPAID:/, '');
      const payTarget = batches.find(x => x.key === UI.payBatchKey) || (UI.payDraft?.snapshot ? { key: UI.payBatchKey, payBatchNo: pbNo } : null);
      if (payTarget) return renderPayBatchSubpage(payTarget);
      UI.payBatchKey = '';
    }

    const counts = {
      all: batches.length,
      unpaid: batches.filter(b => b.status === '待下单').length,
      wait: batches.filter(b => b.status === '待生产').length,
      prod: batches.filter(b => b.status === '生产中').length,
      ship: batches.filter(b => b.status === '已发货').length,
      done: batches.filter(b => b.status === '已收货').length,
    };

    const tabs = [
      ['sum', '办理汇总', null],
      ['all', '全部订单', counts.all],
      ['unpaid', '待支付', counts.unpaid],
      ['wait', '待生产', counts.wait],
      ['prod', '生产中', counts.prod],
      ['ship', '已发货', counts.ship],
      ['done', '已收货', counts.done],
    ];

    let bodyHtml = '';
    if (UI.statTab === 'sum') {
      const scope = 'stat_sum', f = getF(scope), a = getA(scope);
      const selectedYear = a.academicYear || D.DEFAULT_ACADEMIC_YEAR;
      const yearBatches = buildStatBatches(selectedYear, false, false);
      const schoolMap = {};
      yearBatches.forEach(b => {
        const s = schoolMap[b.schoolId] || (schoolMap[b.schoolId] = {
          schoolId: b.schoolId,
          schoolName: b.schoolName,
          province: b.province, city: b.city, district: b.district,
          region: b.region,
          rfidQty: 0, qrQty: 0, rfidFree: 0, rfidPaid: 0, rfidRef: 0, qrFree: 0, qrPaid: 0, qrRef: 0,
          totalQty: 0, freeQty: 0, paidQty: 0, paidAmount: 0, refundQty: 0, refundAmount: 0,
        });
        s.rfidQty += b.rfidQty; s.qrQty += b.qrQty;
        s.rfidFree += b.rfidFree; s.rfidPaid += b.rfidPaid; s.rfidRef += b.rfidRef;
        s.qrFree += b.qrFree; s.qrPaid += b.qrPaid; s.qrRef += b.qrRef;
        s.totalQty += b.totalQty; s.freeQty += b.freeQty; s.paidQty += b.paidQty;
        s.paidAmount = Number((s.paidAmount + b.paidAmount).toFixed(2));
        s.refundQty += b.refundQty;
        s.refundAmount = Number((s.refundAmount + b.refundAmount).toFixed(2));
      });
      const rows = Object.values(schoolMap).filter(r =>
        (!a.prov || r.province === a.prov) &&
        (!a.city || r.city === a.city) &&
        (!a.dist || r.district === a.dist) &&
        (!a.school || r.schoolName.includes(a.school.trim()))
      );
      const sum = rows.reduce((acc, r) => ({
        rfid: acc.rfid + r.rfidQty, qr: acc.qr + r.qrQty, total: acc.total + r.totalQty,
        free: acc.free + r.freeQty, paid: acc.paid + r.paidQty, paidAmt: acc.paidAmt + r.paidAmount,
        ref: acc.ref + r.refundQty, refAmt: acc.refAmt + r.refundAmount,
      }), { rfid: 0, qr: 0, total: 0, free: 0, paid: 0, paidAmt: 0, ref: 0, refAmt: 0 });

      const pg = paginate(rows, scope);
      bodyHtml = `
        <div class="filter-bar">
          ${academicYearSelectHtml(scope, f, false)}
          ${regionSelectorsHtml(scope, f)}
          <div class="f-item"><label>学校名称</label><input class="ipt" style="width:165px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="请输入学校名称"></div>
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
          </div>
        </div>
        <div class="sum-strip" style="margin:0;border:none;border-bottom:1px solid var(--color-divider);border-radius:0">
          <span>办理学年：<b>${esc(selectedYear)}</b></span>
          <span>学校数：<b>${rows.length}</b></span>
          <span>二维码点评卡：<b>${fmtNum(sum.qr)}</b> 张</span>
          <span>RFID点评卡：<b>${fmtNum(sum.rfid)}</b> 张</span>
          <span>办理张数：<b class="hl">${fmtNum(sum.total)}</b> 张</span>
          <span>实付：<b>${fmtMoney(sum.paidAmt)}</b></span>
          <span>退款：<b>${fmtNum(sum.ref)}</b> 张（<b>${fmtMoney(sum.refAmt)}</b>）</span>
          <span style="margin-left:auto"><button type="button" class="btn sm" data-act="exportStatXlsx">${EXPORT_BTN_LABEL}</button></span>
        </div>
        <div>
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>所在区域</th><th>学校名称</th><th>二维码点评卡张数</th><th>RFID点评卡张数</th><th>办理张数</th><th class="amt">实付金额</th><th>退款张数</th><th class="amt">退款金额</th><th>操作</th></tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(r => `<tr>
                  <td>${esc(r.region)}</td>
                  <td><b>${esc(r.schoolName)}</b></td>
                  <td>${fmtNum(r.qrQty)}</td>
                  <td>${fmtNum(r.rfidQty)}</td>
                  <td><b>${fmtNum(r.totalQty)}</b></td>
                  <td class="amt">${fmtMoney(r.paidAmount)}</td>
                  <td>${r.refundQty}</td>
                  <td class="amt">${fmtMoney(r.refundAmount)}</td>
                  <td><button type="button" class="lk" data-act="jumpSchoolOrders:${esc(r.schoolName)}">办理详情</button></td>
                </tr>`).join('') : `<tr><td colspan="9" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    } else if (UI.statTab === 'all') {
      const scope = 'stat_all', f = getF(scope), a = getA(scope);
      const filtered = batches.filter(b =>
        (!a.academicYear || (b.orders[0] && orderAcademicYear(b.orders[0]) === a.academicYear)) &&
        (!a.prov || b.province === a.prov) &&
        (!a.city || b.city === a.city) &&
        (!a.dist || b.district === a.dist) &&
        (!a.school || b.schoolName.includes(a.school.trim())) &&
        (!a.category || b.categories.includes(a.category)) &&
        (!a.batchNo || ((b.batchNo || b.payBatchNo || '').toLowerCase().includes(a.batchNo.trim().toLowerCase()))) &&
        (!a.status || b.status === a.status) &&
        matchDateRange(b.confirmTime || b.sortTime, a.d1, a.d2)
      );
      const sum = filtered.reduce((acc, r) => ({
        rfid: acc.rfid + (r.rfidQty || 0), qr: acc.qr + (r.qrQty || 0), total: acc.total + (r.totalQty || 0),
        free: acc.free + (r.freeQty || 0), paid: acc.paid + (r.paidQty || 0), paidAmt: acc.paidAmt + (r.paidAmount || 0),
        ref: acc.ref + (r.refundQty || 0), refAmt: acc.refAmt + (r.refundAmount || 0),
      }), { rfid: 0, qr: 0, total: 0, free: 0, paid: 0, paidAmt: 0, ref: 0, refAmt: 0 });
      const pg = paginate(filtered, scope, 15);
      bodyHtml = `
        <div class="filter-bar">
          ${academicYearSelectHtml(scope, f, true)}
          ${regionSelectorsHtml(scope, f)}
          <div class="f-item"><label>学校名称</label><input class="ipt" style="width:155px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="请输入学校名称"></div>
          <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="二维码点评卡" ${f.category === '二维码点评卡' ? 'selected' : ''}>二维码点评卡</option><option value="RFID点评卡" ${f.category === 'RFID点评卡' ? 'selected' : ''}>RFID点评卡</option></select></div>
          <div class="f-item"><label>订单批次号</label><input class="ipt" style="width:165px" data-f-scope="${scope}" data-f-key="batchNo" value="${esc(f.batchNo || '')}" placeholder="请输入订单批次号"></div>
          <div class="f-item"><label>订单状态</label><select class="sel" data-f-scope="${scope}" data-f-key="status"><option value="">全部状态</option>${[['待下单', '待支付'], ['待生产', '待生产'], ['生产中', '生产中'], ['已发货', '已发货'], ['已收货', '已收货'], ['已取消', '已取消']].map(([val, lbl]) => `<option value="${val}" ${f.status === val ? 'selected' : ''}>${lbl}</option>`).join('')}</select></div>
          ${dateRangeHtml(scope, f, '确认生产时间')}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
          </div>
        </div>
        <div class="sum-strip" style="margin:0;border:none;border-bottom:1px solid var(--color-divider);border-radius:0">
          <span>批次总数：<b>${filtered.length}</b></span>
          <span>二维码点评卡：<b>${fmtNum(sum.qr)}</b> 张</span>
          <span>RFID点评卡：<b>${fmtNum(sum.rfid)}</b> 张</span>
          <span>办理张数：<b class="hl">${fmtNum(sum.total)}</b> 张</span>
          <span>实付：<b>${fmtMoney(sum.paidAmt)}</b></span>
          <span>退款：<b>${fmtNum(sum.ref)}</b> 张（<b>${fmtMoney(sum.refAmt)}</b>）</span>
          <span style="margin-left:auto"><button type="button" class="btn sm" data-act="exportStatXlsx">${EXPORT_BTN_LABEL}</button></span>
        </div>
        <div>
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>订单批次号</th><th>状态</th><th>学校</th><th>产品类别</th><th>类型总数</th><th>办理张数</th><th class="amt">订单金额</th><th class="amt">实付</th><th>退款张数</th><th class="amt">退款金额</th><th>提报时间</th><th>确认生产时间</th><th>操作</th></tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(b => {
                  const isUnpaid = b.status === '待下单' || b.status === '待支付';
                  return `<tr>
                    <td>${b.batchNo ? `<span class="mono"><b>${esc(b.batchNo)}</b></span>` : '<span style="color:var(--color-text-muted)">--</span>'}</td>
                    <td>${statusTag(isUnpaid ? '待支付' : b.status)}</td>
                    <td><b>${esc(b.schoolName)}</b><div class="sub-muted">${esc(b.region)}</div></td>
                    <td>${esc(b.categories.join('、') || '--')}</td>
                    <td>${b.itemCount} 种</td>
                    <td><b>${fmtNum(b.totalQty)}</b></td>
                    <td class="amt">${fmtMoney(b.dueAmount)}</td>
                    <td class="amt">${isUnpaid ? '¥0.00' : fmtMoney(b.paidAmount)}</td>
                    <td>${b.refundQty}</td>
                    <td class="amt">${fmtMoney(b.refundAmount)}</td>
                    <td>${esc(b.submitTime || '--')}</td>
                    <td>${isUnpaid || b.status === '待生产' || b.status === '已取消' ? '<span style="color:var(--color-text-muted)">--</span>' : esc(b.confirmTime || '--')}</td>
                    <td>${batchRowActions(b)}</td>
                  </tr>`;
                }).join('') : `<tr><td colspan="13" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    } else if (UI.statTab === 'unpaid') {
      const scope = 'stat_unpaid', f = getF(scope), a = getA(scope);
      const filtered = batches.filter(b =>
        (b.status === '待下单' || b.status === '待支付') &&
        (!a.prov || b.province === a.prov) &&
        (!a.city || b.city === a.city) &&
        (!a.dist || b.district === a.dist) &&
        (!a.school || b.schoolName.includes(a.school.trim())) &&
        (!a.category || b.categories.includes(a.category)) &&
        matchDateRange(b.submitTime, a.d1, a.d2)
      );
      const pg = paginate(filtered, scope);
      bodyHtml = `
        <div class="filter-bar">
          ${regionSelectorsHtml(scope, f)}
          <div class="f-item"><label>学校名称</label><input class="ipt" style="width:155px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="请输入学校名称"></div>
          <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="二维码点评卡" ${f.category === '二维码点评卡' ? 'selected' : ''}>二维码点评卡</option><option value="RFID点评卡" ${f.category === 'RFID点评卡' ? 'selected' : ''}>RFID点评卡</option></select></div>
          ${dateRangeHtml(scope, f, '提报时间')}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:10px 16px;border-bottom:1px solid var(--color-divider);background:#fafbfe">
          <button type="button" class="btn sm" data-act="exportStatXlsx">${EXPORT_BTN_LABEL}</button>
        </div>
        <div>
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr>
                <th>所在区域</th><th>学校名称</th><th>提报时间</th><th>类型总数</th><th>二维码点评卡（张）</th><th>RFID点评卡（张）</th><th>办理张数</th><th class="amt">订单金额</th><th>操作</th>
              </tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(b => `<tr>
                  <td>${esc(b.region)}</td>
                  <td><b>${esc(b.schoolName)}</b></td>
                  <td>${esc(b.submitTime || '--')}</td>
                  <td>${b.itemCount} 种</td>
                  <td>${fmtNum(b.qrQty)}</td>
                  <td>${fmtNum(b.rfidQty)}</td>
                  <td><b>${fmtNum(b.totalQty)}</b></td>
                  <td class="amt"><b>${fmtMoney(b.dueAmount)}</b></td>
                  <td>${batchRowActions(b)}</td>
                </tr>`).join('') : `<tr><td colspan="9" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    } else {
      const statusMap = { wait: '待生产', prod: '生产中', ship: '已发货', done: '已收货' };
      const targetSt = statusMap[UI.statTab];
      const isWait = UI.statTab === 'wait';
      const scope = 'stat_' + UI.statTab, f = getF(scope), a = getA(scope);
      const filtered = batches.filter(b =>
        b.status === targetSt &&
        (!a.prov || b.province === a.prov) &&
        (!a.city || b.city === a.city) &&
        (!a.dist || b.district === a.dist) &&
        (!a.school || b.schoolName.includes(a.school.trim())) &&
        (!a.category || b.categories.includes(a.category)) &&
        (!a.batchNo || ((b.batchNo || '').toLowerCase().includes(a.batchNo.trim().toLowerCase()))) &&
        (isWait ? true : matchDateRange(b.confirmTime, a.d1, a.d2))
      );
      const pg = paginate(filtered, scope);
      bodyHtml = `
        <div class="filter-bar">
          ${regionSelectorsHtml(scope, f)}
          <div class="f-item"><label>学校名称</label><input class="ipt" style="width:155px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="请输入学校名称"></div>
          <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="二维码点评卡" ${f.category === '二维码点评卡' ? 'selected' : ''}>二维码点评卡</option><option value="RFID点评卡" ${f.category === 'RFID点评卡' ? 'selected' : ''}>RFID点评卡</option></select></div>
          ${!isWait ? `<div class="f-item"><label>订单批次号</label><input class="ipt" style="width:168px" data-f-scope="${scope}" data-f-key="batchNo" value="${esc(f.batchNo || '')}" placeholder="请输入订单批次号"></div>` : ''}
          ${!isWait ? dateRangeHtml(scope, f, '确认生产时间') : ''}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:10px 16px;border-bottom:1px solid var(--color-divider);background:#fafbfe">
          <button type="button" class="btn sm" data-act="exportStatXlsx">${EXPORT_BTN_LABEL}</button>
        </div>
        <div>
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr>
                ${!isWait ? '<th>订单批次号</th>' : ''}
                <th>所在区域</th><th>学校名称</th>
                ${!isWait ? '<th>确认生产时间</th>' : ''}
                <th>类型总数</th><th>二维码点评卡（张）</th><th>RFID点评卡（张）</th><th>办理张数</th><th class="amt">实付金额</th>
                ${!isWait ? '<th>退款张数</th><th class="amt">退款金额</th>' : ''}
                <th>操作</th>
              </tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(b => `<tr>
                  ${!isWait ? `<td><span class="mono"><b>${esc(b.batchNo)}</b></span></td>` : ''}
                  <td>${esc(b.region)}</td>
                  <td><b>${esc(b.schoolName)}</b></td>
                  ${!isWait ? `<td>${esc(b.confirmTime || '--')}</td>` : ''}
                  <td>${b.orderCount}</td>
                  <td>${fmtNum(b.qrQty)}</td>
                  <td>${fmtNum(b.rfidQty)}</td>
                  <td><b>${fmtNum(b.totalQty)}</b></td>
                  <td class="amt">${fmtMoney(b.paidAmount)}</td>
                  ${!isWait ? `<td>${b.refundQty}</td><td class="amt">${fmtMoney(b.refundAmount)}</td>` : ''}
                  <td>${batchRowActions(b)}</td>
                </tr>`).join('') : `<tr><td colspan="${isWait ? 8 : 12}" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    }

    const wl = D.computeUnifiedWallet(ST);
    return `
      <div class="page-head">
        <div>
          <h1>办理统计</h1>
        </div>
        <div class="ph-actions"></div>
      </div>
      <div class="card flush">
        <div class="tabs-bar">
          ${tabs.map(([k, label, cnt]) => `<button type="button" class="tab-btn ${UI.statTab === k ? 'active' : ''}" data-act="statTab:${k}">${esc(label)}${cnt !== null ? `<span class="tab-cnt">${cnt}</span>` : ''}</button>`).join('')}
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 2：德育点评卡 -> 办理明细 + 独立双栏《办理记录详情》子页面（对齐运营后台，无所属代理商/运营模式）
   * ========================================================================= */
  function getOrderApplyRefundGate(o) {
    if (!o || !['生产中', '已发货'].includes(o.status)) {
      return { ok: false, reason: '当前状态不支持申请退款' };
    }
    const m = calcOrderMetrics(o);
    if (m.paidAmount <= 0) {
      return { ok: false, reason: '零元订单无可退实付款项' };
    }
    const hasPendingRa = (ST.refundApplies || []).some(a => a.orderNo === o.orderNo && a.status === '待审核');
    if (hasPendingRa) {
      return { ok: false, reason: '当前记录存在待审核退款申请' };
    }
    const hasRefundablePaid = (o.items || []).some(it => getItemRefundablePaidQty(o.orderNo, it) > 0);
    if (!hasRefundablePaid) {
      return { ok: false, reason: '当前无可退张数' };
    }
    return { ok: true, reason: '' };
  }

  function canApplyRefundOrder(o) {
    return getOrderApplyRefundGate(o).ok;
  }

  function renderOrderDetailSubpage(o) {
    const m = calcOrderMetrics(o);
    const allApplies = (ST.refundApplies || []).filter(a => a.orderNo === o.orderNo);
    const linkedRefunds = (ST.refunds || []).filter(r => r.orderNo === o.orderNo);
    const stNorm = o.status === '待支付' ? '待下单' : o.status;
    const canPreCancel = (stNorm === '待生产' || stNorm === '待下单') && hasPerm('MC_ORDER_CANCEL');
    const postGate = getOrderApplyRefundGate(o);
    const canPostRefund = postGate.ok && hasPerm('MC_REFUND_APPLY');

    const sortedItems = [...(o.items || [])].sort((a, b) => moralCatRank(a.category) - moralCatRank(b.category));
    const styleQtyMap = new Map();
    sortedItems.forEach(it => {
      const k = it.modelName || it.category || '德育点评卡';
      styleQtyMap.set(k, (styleQtyMap.get(k) || 0) + Number(it.freeQty || 0) + Number(it.paidQty || 0));
    });
    const styleSummary = [...styleQtyMap.entries()].map(([name, qty]) => `${name} × ${fmtNum(qty)} 张`).join('、');
    const grossAmt = Number(sortedItems.reduce((s, it) => s + (Number(it.freeQty || 0) + Number(it.paidQty || 0)) * Number(it.unitPrice || 0), 0).toFixed(2));
    const freeDiscAmt = Number(sortedItems.reduce((s, it) => s + Number(it.freeQty || 0) * Number(it.unitPrice || 0), 0).toFixed(2));
    const unitSnapshotText = [...new Map(sortedItems.map(it => [D.normalizeCategory(it.category), `${D.normalizeCategory(it.category)} ${fmtMoney(it.unitPrice)} / 张`])).values()].join(' · ');

    const isProduced = Boolean(o.batchNo || ['生产中', '已发货', '已收货'].includes(stNorm) || (stNorm === '已取消' && o.cancelActor === 'OPS'));
    const allCards = isProduced ? buildOrderCards(o) : [];
    const cf = UI.orderCardFilter;
    const kw = String(cf.kw || '').trim().toLowerCase();
    const filteredCards = allCards.filter(c =>
      (!kw || c.cardNo.toLowerCase().includes(kw) || c.cardName.toLowerCase().includes(kw)) &&
      (!cf.cat || D.normalizeCategory(c.category) === cf.cat) &&
      (!cf.st || c.status === cf.st)
    );
    const cSize = Number(cf.size || 10);
    const cTotal = filteredCards.length;
    const cMaxPage = Math.max(1, Math.ceil(cTotal / cSize));
    const cCur = Math.min(Math.max(1, Number(cf.page || 1)), cMaxPage);
    cf.page = cCur;
    const cardSlice = filteredCards.slice((cCur - 1) * cSize, cCur * cSize);
    const firstCardNo = allCards[0]?.cardNo || '--';
    const lastCardNo = allCards[allCards.length - 1]?.cardNo || '--';

    const basicCardHtml = `
      <div class="card">
        <div class="sec-t">基本信息</div>
        ${kvRow('办理记录编号', `<span class="mono">${esc(o.orderNo)}</span>${copyBtnHtml(o.orderNo)}`)}
        ${kvRow('学校', `<b>${esc(o.schoolName)}</b>`)}
        ${kvRow('款式 / 数量', `${esc(styleSummary || '--')}（共 ${fmtNum(m.totalQty)} 张）`)}
        ${kvRow('制作版式矢量文件', `<button type="button" class="act" data-act="downloadOrderVector:${esc(o.orderNo)}">下载</button>`)}
        ${kvRow('记录状态', statusTag(stNorm === '待下单' ? '待支付' : stNorm))}
        ${(o.batchNo || o.trackingNo) ? `
          <div class="sec-t">生产与物流</div>
          ${kvRow('订单批次号', o.batchNo ? `<span class="mono">${esc(o.batchNo)}</span>${copyBtnHtml(o.batchNo)}` : '--')}
          ${kvRow('确认生产时间', esc(o.confirmTime || '--'))}
          ${kvRow('收货来源', o.shipAddrType === 'AGENT' ? '代理商地址' : '学校地址')}
          ${kvRow('物流单号', o.trackingNo ? `<span class="mono">${esc(o.trackingNo)}</span>${copyBtnHtml(o.trackingNo)}（${esc(o.carrier || '顺丰速运')}）` : '--')}
          ${kvRow('发货时间', esc(o.shipTime || '--'))}
          ${kvRow('收货签收时间', esc(o.recvTime || (o.shipTime ? '运输中' : '--')))}
        ` : ''}
        ${stNorm === '已取消' ? `
          <div class="sec-t">取消</div>
          ${kvRow('取消时间', esc(o.cancelTime || '--'))}
          ${kvRow('取消类型', o.cancelActor === 'AGENT' ? '代理商自主取消（剔除统计计数）' : (o.cancelActor === 'SCHOOL' ? '学校取消办理（剔除统计计数）' : '运营后台取消办理（保留统计计数）'))}
          ${o.cancelReason ? kvRow('取消说明', esc(o.cancelReason)) : ''}
        ` : ''}
      </div>
    `;

    const amountCardHtml = `
      <div class="card">
        <div class="sec-t">金额</div>
        ${kvRow('单价（快照）', esc(unitSnapshotText))}
        ${kvRow('商品总价', fmtMoney(grossAmt))}
        ${kvRow('应付金额', fmtMoney(m.dueAmount))}
        ${kvRow('实付金额', `${fmtMoney(m.paidAmount)}${o.walletTxNo ? `<span class="sub2" style="display:inline;margin-left:6px">代理商预充值钱包扣款 · 流水 <span class="mono">${esc(o.walletTxNo)}</span></span>` : ''}`)}
        ${m.refundAmount > 0 ? kvRow('已退款金额', `${fmtMoney(m.refundAmount)}<span class="sub2" style="display:inline;margin-left:6px">退款成功 ${fmtNum(m.refundQty)} 张 · 已退回代理商预充值钱包</span>`) : ''}
      </div>
    `;

    const customItemsCardHtml = `
      <div class="card">
        <div class="sec-t">点评卡明细 <span class="sub">共 ${sortedItems.length} 项</span></div>
        <div class="at-tbl-scroll">
          <table class="sub-table">
            <thead><tr><th>产品类别</th><th>款式</th><th>点评卡名称</th><th>指标维度</th><th>点评项</th><th>面值</th><th>办理张数</th><th class="amt">渠道单价</th><th class="amt">实付小计</th><th>已退张数</th></tr></thead>
            <tbody>
              ${sortedItems.map(it => {
                const lineQty = Number(it.freeQty || 0) + Number(it.paidQty || 0);
                return `<tr>
                <td>${esc(D.normalizeCategory(it.category))}</td>
                <td>${esc(it.modelName)}</td>
                <td><b>${esc(it.cardName)}</b></td>
                <td>${esc(it.dimension)}</td>
                <td>${esc(it.evalItem || '--')}</td>
                <td>${fmtFaceScore(it.growthScore)}</td>
                <td><b>${fmtNum(lineQty)}</b></td>
                <td class="amt">${fmtMoney(it.unitPrice)}</td>
                <td class="amt">${fmtMoney(o.walletPaid ? lineQty * Number(it.unitPrice || 0) : 0)}</td>
                <td>${fmtNum((Number(it.refundQty || 0) + Number(it.preProdRefundQty || 0)))}</td>
              </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const cWin = 5;
    let cFrom = Math.max(1, cCur - 2);
    const cTo = Math.min(cMaxPage, cFrom + cWin - 1);
    cFrom = Math.max(1, cTo - cWin + 1);
    const cBtns = [];
    cBtns.push(`<span class="pg ${cCur <= 1 ? 'disabled' : ''}" ${cCur <= 1 ? '' : `data-act="cardPage:${cCur - 1}"`}>‹</span>`);
    if (cFrom > 1) cBtns.push(`<span class="pg" data-act="cardPage:1">1</span>`);
    if (cFrom > 2) cBtns.push(`<span class="pg disabled">…</span>`);
    for (let i = cFrom; i <= cTo; i++) cBtns.push(`<span class="pg ${i === cCur ? 'on' : ''}" data-act="cardPage:${i}">${i}</span>`);
    if (cTo < cMaxPage - 1) cBtns.push(`<span class="pg disabled">…</span>`);
    if (cTo < cMaxPage) cBtns.push(`<span class="pg" data-act="cardPage:${cMaxPage}">${cMaxPage}</span>`);
    cBtns.push(`<span class="pg ${cCur >= cMaxPage ? 'disabled' : ''}" ${cCur >= cMaxPage ? '' : `data-act="cardPage:${cCur + 1}"`}>›</span>`);

    const cardsListHtml = isProduced ? `
      <div class="card">
        <div class="sec-t">
          <span>点评卡卡号明细</span>
          <span class="sub">共 ${fmtNum(allCards.length)} 张 · 号段 <span class="mono">${esc(firstCardNo)}</span> ～ <span class="mono">${esc(lastCardNo)}</span></span>
        </div>
        <div class="at-filter-bar" style="padding:8px 0 10px">
          <input class="at-search" id="od-card-kw" style="min-width:200px" value="${esc(cf.kw || '')}" placeholder="搜索点评卡卡号 / 点评卡名称">
          ${m.categories.length > 1 ? `<select id="od-card-cat"><option value="">全部产品类别</option>${m.categories.map(cat => `<option value="${esc(cat)}" ${cf.cat === cat ? 'selected' : ''}>${esc(cat)}</option>`).join('')}</select>` : ''}
          <select id="od-card-st">
            <option value="">全部卡号状态</option>
            ${['随主单推进', '已交付', '申请审核中', '已退款', '已作废'].map(s => `<option value="${s}" ${cf.st === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
          ${(cf.kw || cf.cat || cf.st) ? `<button type="button" class="act" data-act="resetOrderCardFilter">清除筛选</button>` : ''}
        </div>
        ${hasPerm('MC_ORDER_EXPORT') ? `<div style="display:flex;justify-content:flex-start;margin-bottom:10px"><button type="button" class="btn sm" data-act="exportOrderCardsXlsx:${esc(o.orderNo)}">导出本单卡号明细</button></div>` : ''}
        <div class="at-tbl-scroll">
          <table class="sub-table">
            <thead><tr><th>卡号</th><th>产品类别</th><th>款式</th><th>点评卡名称</th><th>一级维度</th><th>二级维度</th><th>点评项</th><th>面值</th><th>卡号状态</th></tr></thead>
            <tbody>
              ${cardSlice.length ? cardSlice.map(c => {
                const dParts = String(c.dimension || '--').split(/[-－/]/);
                const d1 = (dParts[0] || '--').trim();
                const d2 = (dParts.slice(1).join('-') || '--').trim();
                return `<tr>
                  <td><span class="mono">${esc(c.cardNo)}</span>${copyBtnHtml(c.cardNo)}</td>
                  <td>${esc(D.normalizeCategory(c.category))}</td>
                  <td>${esc(c.modelName)}</td>
                  <td>${esc(c.cardName)}</td>
                  <td>${esc(d1)}</td>
                  <td>${esc(d2)}</td>
                  <td>${esc(c.evalItem || '--')}</td>
                  <td>${fmtFaceScore(c.growthScore)}</td>
                  <td>${statusTag(c.status)}</td>
                </tr>`;
              }).join('') : `<tr><td colspan="9" class="empty" style="padding:24px;text-align:center;color:var(--color-text-muted)">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${cTotal > 0 ? `<div class="at-pager" style="padding:10px 0 0;margin-top:8px">
          <div>共 ${fmtNum(cTotal)} 张 · 第 ${cCur} / ${cMaxPage} 页</div>
          <div class="pg-right">
            <div class="pgs">${cBtns.join('')}</div>
            <select class="size-sel" id="od-card-size" aria-label="每页张数">
              ${[10, 20, 50, 100].map(sz => `<option value="${sz}" ${sz === cSize ? 'selected' : ''}>${sz} 张/页</option>`).join('')}
            </select>
          </div>
        </div>` : ''}
      </div>
    ` : '';

    const timelineEvents = buildOrderTimeline(o);
    const progressCardHtml = `
      <div class="card">
        <div class="sec-t">办理进度</div>
        <div class="tl">
          ${timelineEvents.map(ev => `<div class="tl-item ${ev.cls || ''}">
            <div class="t1">${esc(ev.title)}<span class="ts">${esc((ev.ts || '').slice(0, 16))}</span></div>
            ${ev.desc ? `<div class="t2">${esc(ev.desc)}</div>` : ''}
          </div>`).join('')}
        </div>
      </div>
    `;

    let logisticsCardHtml = '';
    if (o.trackingNo && ['已发货', '已收货'].includes(o.status)) {
      const tracks = buildBatchLogisticsTracks({
        status: o.status,
        carrier: o.carrier,
        shipTime: o.shipTime,
        recvTime: o.recvTime,
        schoolName: o.schoolName,
        city: o.city,
        district: o.district,
      });
      logisticsCardHtml = `
        <div class="card">
          <div class="sec-t">物流跟踪</div>
          ${kvRow('承运商', esc(o.carrier || '顺丰速运'))}
          ${kvRow('物流单号', `<span class="mono">${esc(o.trackingNo)}</span>${copyBtnHtml(o.trackingNo)}`)}
          ${kvRow('物流状态', o.status === '已收货' ? '<span class="tag tag-green">已到校</span>' : '<span class="tag tag-blue">运输中</span>')}
          <div class="tl" style="margin-top:14px">
            ${tracks.map(tk => `<div class="tl-item ${tk.cls || ''}">
              <div class="t1">${esc(tk.stage)}<span class="ts">${esc(tk.ts)}</span></div>
              <div class="t2">${esc(tk.desc)}</div>
            </div>`).join('')}
          </div>
        </div>
      `;
    }

    const appliesCardHtml = allApplies.length ? `
      <div class="card">
        <div class="sec-t">退款申请</div>
        ${allApplies.map(a => `<div class="kv" style="flex-direction:column;gap:4px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            ${statusTag(a.status)}
            <button type="button" class="act" data-act="openRefundApplyDrawer:${esc(a.applyNo)}"><span class="mono">${esc(a.applyNo)}</span></button>${copyBtnHtml(a.applyNo)}
          </div>
          <div class="sub2"><span class="amt">${fmtMoney(a.refundAmount)}</span> · ${fmtNum(a.applyQty)} 张 · 申请 ${esc((a.applyTime || '').slice(0, 16))}</div>
        </div>`).join('')}
      </div>
    ` : '';

    const refundsCardHtml = linkedRefunds.length ? `
      <div class="card">
        <div class="sec-t">关联退款单</div>
        ${linkedRefunds.map(r => kvRow(
          D.normalizeRefundType(r.refundType),
          `<button type="button" class="act" data-act="openRefundDrawer:${esc(r.refundNo)}"><span class="mono">${esc(r.refundNo)}</span></button>${copyBtnHtml(r.refundNo)}
          <div class="sub2">${statusTag('退款成功')} <span class="amt">${fmtMoney(r.refundAmount)}</span> · ${fmtNum(r.refundQty)} 张 · 发起 ${esc((r.createdAt || '').slice(0, 16))}</div>`
        )).join('')}
      </div>
    ` : '';

    const preBtnLabel = (stNorm === '待生产' && m.paidAmount > 0) ? '退款' : '取消';
    const topActionsHtml = [
      ['生产中', '已发货'].includes(stNorm) ? `<button type="button" class="btn pri ${canPostRefund ? '' : 'is-perm-disabled'}" ${canPostRefund ? '' : `disabled title="${esc(postGate.reason || '无申请退款权限')}"`} data-act="openApplyRefundModal:${esc(o.orderNo)}">申请退款</button>` : '',
      (stNorm === '待下单' || stNorm === '待生产') ? `<button type="button" class="btn danger ${canPreCancel ? '' : 'is-perm-disabled'}" ${canPreCancel ? '' : 'disabled title="无取消/退款权限"'} data-act="agentCancelOrder:${esc(o.orderNo)}">${preBtnLabel}</button>` : '',
    ].filter(Boolean).join('');

    return `
      <div class="od-crumb">
        <button type="button" class="od-back" data-act="backToOrderList">← 返回办理明细</button>
        <span>德育点评卡 / <button type="button" class="act" data-act="backToOrderList" style="padding:0">办理明细</button> / <b class="mono" style="color:var(--color-text-primary)">${esc(o.orderNo)}</b></span>
      </div>
      <div class="page-head">
        <div>
          <h1 style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <span>办理记录 · ${esc(o.schoolName)}</span>
            ${statusTag(stNorm === '待下单' ? '待支付' : stNorm)}
          </h1>
        </div>
        <div class="ph-actions">${topActionsHtml}</div>
      </div>
      <div class="od-grid">
        <div id="odt-main">
          ${basicCardHtml}
          ${amountCardHtml}
          ${customItemsCardHtml}
          ${cardsListHtml}
        </div>
        <div id="odt-side">
          ${progressCardHtml}
          ${logisticsCardHtml}
          ${appliesCardHtml}
          ${refundsCardHtml}
        </div>
      </div>
    `;
  }

  function renderOrdersPage() {
    if (!hasPerm('MC_ORDER_VIEW')) {
      return `<div class="card" style="text-align:center;padding:48px 20px"><h3>暂无访问权限</h3><p class="ph-desc" style="margin-top:6px">当前账号未开通「办理明细 · 查看」权限。</p></div>`;
    }
    if (UI.orderDetailNo) {
      const targetOrder = (ST.orders || []).find(x => x.orderNo === UI.orderDetailNo);
      if (targetOrder) return renderOrderDetailSubpage(targetOrder);
      UI.orderDetailNo = '';
    }

    const scope = 'mc_order', f = getF(scope), a = getA(scope);
    if (a.status === '退款审核中' || a.status === '部分退款') a.status = '';
    if (f.status === '退款审核中' || f.status === '部分退款') f.status = '';
    if (UI.orderKpi === '退款审核中' || UI.orderKpi === '部分退款') UI.orderKpi = '';

    const sourceOrders = UI.forceEmpty ? [] : [...(ST.orders || [])];
    const baseWithoutStatus = sourceOrders
      .sort((x, y) => String(y.submitTime).localeCompare(String(x.submitTime)))
      .filter(o => {
        const m = calcOrderMetrics(o);
        const cardNames = (o.items || []).map(i => `${i.cardName} ${i.dimension} ${i.evalItem || ''}`).join(' ');
        const kw = (a.kw || '').trim().toLowerCase();
        const schKw = (a.school || '').trim();
        return (!a.academicYear || orderAcademicYear(o) === a.academicYear) &&
          (!a.prov || o.province === a.prov) &&
          (!a.city || o.city === a.city) &&
          (!a.dist || o.district === a.dist) &&
          (!schKw || o.schoolName.includes(schKw)) &&
          (!kw || o.orderNo.toLowerCase().includes(kw) || (o.payBatchNo || '').toLowerCase().includes(kw) || o.schoolName.toLowerCase().includes(kw) || (o.batchNo || '').toLowerCase().includes(kw) || cardNames.toLowerCase().includes(kw)) &&
          (!a.category || m.categories.includes(a.category)) &&
          matchDateRange(o.submitTime, a.d1, a.d2);
      });

    const activeSt = UI.orderKpi || a.status || '';
    const list = baseWithoutStatus.filter(o => {
      if (!activeSt) return true;
      const stNorm = o.status === '待支付' ? '待下单' : o.status;
      return stNorm === activeSt;
    });

    const kpiDefs = [
      { f: '待下单', label: '待支付', ic: 'c4', color: '#f5222d', sub: '学校已提报待代理商批次支付' },
      { f: '待生产', label: '待生产', ic: 'c3', color: '#fa8c16', sub: '已支付待确认生产锁批' },
      { f: '生产中', label: '生产中', ic: 'c1', color: 'var(--color-primary)', sub: '已生成订单批次制卡中' },
      { f: '已发货', label: '已发货', ic: 'c5', color: '#722ed1', sub: '批次已寄出 · 运输中' },
      { f: '已收货', label: '已收货', ic: 'c2', color: '#52c41a', sub: '已签收 · 本次办理终态' },
      { f: '已取消', label: '已取消', ic: 'c0', color: 'var(--color-text-muted)', sub: '生产前取消 / 收货前退完关单' },
    ];
    const kpiBarHtml = kpiDefs.map(k => {
      const cnt = baseWithoutStatus.filter(o => (o.status === '待支付' ? '待下单' : o.status) === k.f).length;
      return `<div class="card kpi kpi-click ${ activeSt === k.f ? 'sel' : ''}" tabindex="0" data-act="orderKpi:${k.f}">
        <div class="kpi-label"><span class="kpi-ic ${k.ic}">${KPI_CIRCLE_SVG}</span>${esc(k.label)}</div>
        <div class="kpi-value" style="color:${k.color}">${cnt}<em>单</em></div>
        <div class="kpi-sub">${esc(k.sub)}</div>
      </div>`;
    }).join('');

    const canExport = hasPerm('MC_ORDER_EXPORT');
    const canCancel = hasPerm('MC_ORDER_CANCEL');
    const canApplyRf = hasPerm('MC_REFUND_APPLY');

    const pg = atPaginate(list, scope, '单', 10);
    return `
      <div class="page-head">
        <div><h1>办理明细</h1></div>
      </div>
      <div class="kpi-bar-hd"><span>全部办理记录 <b style="font-variant-numeric:tabular-nums">${sourceOrders.length}</b> 单</span><span class="hint">点击卡片筛选，再点取消</span></div>
      <div class="kpi-bar cols-6">${kpiBarHtml}</div>
      <div class="filter-bar">
        <div class="f-item"><input class="ipt" style="width:225px" data-f-scope="${scope}" data-f-key="kw" value="${esc(f.kw || '')}" placeholder="办理编号 DK / 订单批次号 MC / 点评卡名称"></div>
        <div class="f-item"><select class="sel" data-f-scope="${scope}" data-f-key="status"><option value="">全部状态</option>${[['待下单', '待支付'], ['待生产', '待生产'], ['生产中', '生产中'], ['已发货', '已发货'], ['已收货', '已收货'], ['已取消', '已取消']].map(([s, lbl]) => `<option value="${s}" ${(UI.orderKpi || f.status) === s ? 'selected' : ''}>${lbl}</option>`).join('')}</select></div>
        <div class="f-item"><input class="ipt" style="width:155px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="全部学校"></div>
        ${dateRangeHtml(scope, f, '提报时间')}
        <div class="f-actions">
          <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
          <button type="button" class="btn" data-act="reset:${scope}">重置</button>
        </div>
      </div>
      <div class="action-bar-left" style="display:flex;align-items:center;justify-content:flex-end">
        <button type="button" class="btn ${canExport ? '' : 'is-perm-disabled'}" ${canExport ? '' : 'disabled'} data-act="exportOrdersXlsx">${EXPORT_BTN_LABEL}</button>
      </div>
      <div class="card flush">
        <div class="at-tbl-scroll">
          <table class="mc-tbl">
            <thead><tr><th>办理编号 DK</th><th>学校名称</th><th>产品类别</th><th>款式</th><th>点评卡名称</th><th>指标维度</th><th>点评项</th><th>面值</th><th>办理张数</th><th>退款张数</th><th class="amt">实付</th><th class="amt">已退金额</th><th>订单批次号 MC</th><th>状态</th><th>提报时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(o => {
                const m = calcOrderMetrics(o);
                const firstIt = o.items?.[0] || {};
                const stNorm = o.status === '待支付' ? '待下单' : o.status;
                const isUnpaid = stNorm === '待下单';
                const rfGate = getOrderApplyRefundGate(o);
                const moreSuffix = (o.items?.length > 1) ? ` 等${o.items.length}项` : '';
                return `<tr${stNorm === '已取消' ? ' style="opacity:.72"' : ''}>
                  <td><button type="button" class="act" data-act="openOrderDetail:${esc(o.orderNo)}"><span class="mono">${esc(o.orderNo)}</span></button></td>
                  <td><b>${esc(o.schoolName)}</b></td>
                  <td>${esc(m.categories.join('、'))}</td>
                  <td>${esc((firstIt.modelName || '--') + moreSuffix)}</td>
                  <td><b>${esc((firstIt.cardName || '--') + moreSuffix)}</b></td>
                  <td>${esc(firstIt.dimension || '--')}</td>
                  <td>${esc(firstIt.evalItem || '--')}</td>
                  <td>${fmtFaceScore(firstIt.growthScore)}</td>
                  <td><b>${fmtNum(m.totalQty)}</b></td>
                  <td>${fmtNum(m.refundQty)}</td>
                  <td class="amt">${isUnpaid ? fmtMoney(0) : fmtMoney(m.paidAmount)}</td>
                  <td class="amt">${fmtMoney(m.refundAmount)}</td>
                  <td>${o.batchNo ? `<span class="mono">${esc(o.batchNo)}</span>` : '--'}</td>
                  <td>${statusTag(isUnpaid ? '待支付' : stNorm)}</td>
                  <td>${esc(o.submitTime)}</td>
                  <td>
                    <button type="button" class="act" data-act="openOrderDetail:${esc(o.orderNo)}">详情</button>
                    ${isUnpaid ? `<button type="button" class="act danger ${canCancel ? '' : 'is-perm-disabled'}" ${canCancel ? '' : 'disabled title="无取消权限"'} data-act="agentCancelOrder:${esc(o.orderNo)}">取消</button>` : ''}
                    ${(!isUnpaid && stNorm === '待生产' && m.paidAmount <= 0) ? `<button type="button" class="act danger ${canCancel ? '' : 'is-perm-disabled'}" ${canCancel ? '' : 'disabled title="无取消权限"'} data-act="agentCancelOrder:${esc(o.orderNo)}">取消</button>` : ''}
                    ${(!isUnpaid && stNorm === '待生产' && m.paidAmount > 0) ? `<button type="button" class="act danger ${canCancel ? '' : 'is-perm-disabled'}" ${canCancel ? '' : 'disabled title="无退款权限"'} data-act="agentCancelOrder:${esc(o.orderNo)}">退款</button>` : ''}
                    ${(!isUnpaid && ['生产中', '已发货'].includes(stNorm)) ? `<button type="button" class="act ${(rfGate.ok && canApplyRf) ? '' : 'is-perm-disabled'}" ${(rfGate.ok && canApplyRf) ? '' : 'disabled'} title="${esc(!rfGate.ok ? rfGate.reason : (!canApplyRf ? '无申请退款权限' : ''))}" data-act="openApplyRefundModal:${esc(o.orderNo)}">申请退款</button>` : ''}
                  </td>
                </tr>`;
              }).join('') : `<tr><td colspan="16" style="text-align:center;color:var(--color-text-muted);padding:40px 0">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 3：德育点评卡 -> 退款单（1:1 对齐智能校徽退款单页面框架，严格 6 类标准退款枚举，剔除运营模式/所属代理商列）
   * ========================================================================= */
  function normalizeRefundTypeLabel(tp) {
    return D.normalizeRefundType(tp, '代理商申请退款');
  }

  function getFilteredRefunds(ignoreKpi = false) {
    if (UI.forceEmpty) return [];
    const st = UI.rf;
    const q = (st.q || '').trim().toLowerCase();
    const activeTp = ignoreKpi ? '' : (st.kpi || st.tp || '');
    return [...(ST.refunds || [])]
      .sort((x, y) => String(y.createdAt || '').localeCompare(String(x.createdAt || '')))
      .filter(r => {
        const tpLabel = normalizeRefundTypeLabel(r.refundType);
        if (q && !(r.refundNo + ' ' + r.orderNo + ' ' + r.schoolName).toLowerCase().includes(q)) return false;
        if (!matchQuickDateWindow(st, r.createdAt)) return false;
        if (activeTp && tpLabel !== activeTp) return false;
        return true;
      });
  }

  function renderRefundsPage() {
    if (!hasPerm('MC_REFUND_VIEW')) {
      return `<div class="card" style="text-align:center;padding:48px 20px"><h3>暂无访问权限</h3><p class="ph-desc" style="margin-top:6px">当前账号未开通「退款单 · 查看」权限。</p></div>`;
    }
    const st = UI.rf;
    const base = getFilteredRefunds(true);
    const list = getFilteredRefunds(false);
    const canExport = hasPerm('MC_REFUND_EXPORT');
    const activeTp = st.kpi || st.tp || '';

    const kpiCards = [
      { f: '学校取消退款', label: '学校取消退款', ic: 'c0', color: 'var(--color-text-secondary)', sub: '学校取消待生产记录退回' },
      { f: '代理商取消退款', label: '代理商取消退款', ic: 'c3', color: '#fa8c16', sub: '提交生产前自主取消/退卡退回钱包' },
      { f: '运营取消退款', label: '运营取消退款', ic: 'c4', color: '#f5222d', sub: '收货前运营后台取消退回钱包' },
      { f: '运营部分退款', label: '运营部分退款', ic: 'c1', color: 'var(--color-primary)', sub: '收货前运营发起部分退卡退回钱包' },
      { f: '运营全额退款', label: '运营全额退款', ic: 'c5', color: '#722ed1', sub: '收货前运营整单全额退款退回钱包' },
      { f: '代理商申请退款', label: '代理商申请退款', ic: 'c2', color: '#52c41a', sub: '退款申请审核通过退回钱包' },
    ];
    const kpisHtml = kpiCards.map(k => {
      const cnt = base.filter(r => normalizeRefundTypeLabel(r.refundType) === k.f).length;
      return `<div class="card kpi kpi-click ${activeTp === k.f ? 'sel' : ''}" tabindex="0" data-act="rfKpi:${esc(k.f)}">
        <div class="kpi-label"><span class="kpi-ic ${k.ic}">${KPI_CIRCLE_SVG}</span>${esc(k.label)}</div>
        <div class="kpi-value" style="color:${k.color}">${cnt}<em>单</em></div>
        <div class="kpi-sub">${esc(k.sub)}</div>
      </div>`;
    }).join('');

    const tipParts = [];
    if (activeTp) tipParts.push(`退款类型：${activeTp}`);
    if (st.q) tipParts.push(`关键词「${st.q}」`);
    const dtTxt = quickDateTipText(st);
    if (dtTxt) tipParts.push(`发起时间：${dtTxt}`);

    const pg = atPaginate(list, 'mc_refund', '单', 20);
    return `
      <div class="page-head"><div><h1>退款单</h1></div></div>
      <div class="kpi-bar-hd"><span>全部退款单 <b style="font-variant-numeric:tabular-nums">${(ST.refunds || []).length}</b> 单</span><span class="hint">点击卡片筛选，再点取消</span></div>
      <div class="kpi-bar cols-6">${kpisHtml}</div>
      <div class="card flush">
        <div class="at-filter-bar">
          <input class="at-search" id="rf-q-input" value="${esc(st.q || '')}" placeholder="退款单编号 / 办理记录编号 / 学校">
          <select id="rf-tp-sel" title="按退款类型筛选">
            <option value="">全部退款类型</option>
            ${D.REFUND_TYPES_6.map(tp => `<option value="${tp}" ${activeTp === tp ? 'selected' : ''}>${tp}</option>`).join('')}
          </select>
          <select id="rf-dt-sel" title="按发起时间筛选">
            <option value="today" ${st.dt === 'today' ? 'selected' : ''}>今天</option>
            <option value="w" ${st.dt === 'w' ? 'selected' : ''}>近 7 天</option>
            <option value="m" ${st.dt === 'm' ? 'selected' : ''}>近 30 天</option>
            <option value="custom" ${st.dt === 'custom' ? 'selected' : ''}>自定义区间</option>
          </select>
          ${st.dt === 'custom' ? `
            <input type="date" id="rf-d1" value="${esc(st.d1 || '')}" ${st.d2 ? `max="${esc(st.d2)}"` : ''} placeholder="开始日期">
            <input type="date" id="rf-d2" value="${esc(st.d2 || '')}" ${st.d1 ? `min="${esc(st.d1)}"` : ''} placeholder="结束日期">
          ` : ''}
          <button type="button" class="btn pri sm" data-act="applyRfFilters">查询</button>
          <button type="button" class="btn sm" data-act="resetRfFilters">重置</button>
        </div>
        <div class="action-bar-left" style="padding:10px 16px;border-bottom:1px solid var(--color-divider);margin-bottom:0;display:flex;align-items:center;justify-content:flex-end">
          <button type="button" class="btn sm ${canExport ? '' : 'is-perm-disabled'}" ${canExport ? '' : 'disabled'} data-act="exportRefundsXlsx">${EXPORT_BTN_LABEL}</button>
        </div>
        ${tipParts.length ? `<span class="fb-active-tip"><span>已筛选：${esc(tipParts.join(' · '))}</span><i data-act="resetRfFilters" title="清除全部筛选">×</i></span>` : ''}
        <div class="at-tbl-scroll">
          <table class="at-table">
            <thead><tr><th>退款单编号</th><th>办理记录</th><th>学校</th><th class="amt">退款金额</th><th>退款类型</th><th>退款张数</th><th>退款单状态</th><th>操作人</th><th>发起时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(r => {
                const tpLabel = normalizeRefundTypeLabel(r.refundType);
                return `<tr>
                  <td><span class="mono">${esc(r.refundNo)}</span></td>
                  <td><button type="button" class="act" data-act="jumpOrderDetail:${esc(r.orderNo)}" title="点击查看办理记录详情"><span class="mono">${esc(r.orderNo)}</span></button></td>
                  <td><b>${esc(r.schoolName)}</b></td>
                  <td class="amt">${fmtMoney(r.refundAmount)}</td>
                  <td>${esc(tpLabel)}</td>
                  <td>${fmtNum(r.refundQty)} 张</td>
                  <td>${statusTag('退款成功')}</td>
                  <td>${esc(r.operator || '--')}</td>
                  <td style="white-space:nowrap;font-variant-numeric:tabular-nums">${esc(r.createdAt)}</td>
                  <td><button type="button" class="act" data-act="openRefundDrawer:${esc(r.refundNo)}">详情</button></td>
                </tr>`;
              }).join('') : `<tr><td colspan="10" class="empty">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 4：德育点评卡 -> 退款申请（1:1 对齐规范 10 列结构，剔除代理商列，待审核支持撤回）
   * ========================================================================= */
  function getFilteredApplies(ignoreKpi = false) {
    if (UI.forceEmpty) return [];
    const st = UI.ra;
    const q = (st.q || '').trim().toLowerCase();
    return [...(ST.refundApplies || [])]
      .sort((x, y) => String(y.applyTime || '').localeCompare(String(x.applyTime || '')))
      .filter(a => {
        if (q && !(a.applyNo + ' ' + a.orderNo + ' ' + a.schoolName + ' ' + a.cardName).toLowerCase().includes(q)) return false;
        if (!matchQuickDateWindow(st, a.applyTime)) return false;
        if (!ignoreKpi && st.kpi && a.status !== st.kpi) return false;
        return true;
      });
  }

  function renderRefundApplyPage() {
    if (!hasPerm('MC_REFUND_APPLY_VIEW')) {
      return `<div class="card" style="text-align:center;padding:48px 20px"><h3>暂无访问权限</h3><p class="ph-desc" style="margin-top:6px">当前账号未开通「退款申请 · 查看」权限。</p></div>`;
    }
    const st = UI.ra;
    const base = getFilteredApplies(true);
    const list = getFilteredApplies(false);
    const canExport = hasPerm('MC_REFUND_APPLY_EXPORT');
    const canWithdraw = hasPerm('MC_REFUND_WITHDRAW');

    const kpiDefs = [
      { f: '', label: '全部', ic: 'c1', color: 'var(--color-primary)', sub: '本代理商提交的全部退款申请' },
      { f: '待审核', label: '待审核', ic: 'c3', color: '#fa8c16', sub: '等待平台审核，可主动撤回' },
      { f: '已通过', label: '已通过', ic: 'c2', color: '#52c41a', sub: '已创建退款单退回预充值钱包' },
      { f: '已驳回', label: '已驳回', ic: 'c4', color: '#f5222d', sub: '张数已解锁，可查看驳回原因' },
      { f: '已撤回', label: '已撤回', ic: 'c0', color: 'var(--color-text-muted)', sub: '本代理商在审核前主动撤回' },
    ];
    const kpisHtml = kpiDefs.map(k => {
      const cnt = k.f ? base.filter(a => a.status === k.f).length : base.length;
      const isSel = (st.kpi || '') === k.f;
      return `<div class="card kpi kpi-click ${isSel ? 'sel' : ''}" tabindex="0" data-act="raKpi:${esc(k.f)}">
        <div class="kpi-label"><span class="kpi-ic ${k.ic}">${KPI_CIRCLE_SVG}</span>${esc(k.label)}</div>
        <div class="kpi-value" style="color:${k.color}">${cnt}<em>单</em></div>
        <div class="kpi-sub">${esc(k.sub)}</div>
      </div>`;
    }).join('');

    const tipParts = [];
    if (st.kpi) tipParts.push(st.kpi);
    if (st.q) tipParts.push(`关键词「${st.q}」`);
    const dtTxt = quickDateTipText(st);
    if (dtTxt) tipParts.push(`时间：${dtTxt}`);

    const pg = atPaginate(list, 'mc_apply', '单', 20);
    return `
      <div class="page-head"><div><h1>退款申请</h1></div></div>
      <div class="kpi-bar-hd"><span>全部退款申请 <b style="font-variant-numeric:tabular-nums">${(ST.refundApplies || []).length}</b> 单</span><span class="hint">点击卡片筛选状态</span></div>
      <div class="kpi-bar cols-5">${kpisHtml}</div>
      <div class="card flush">
        <div class="at-filter-bar">
          <input class="at-search" id="ra-q-input" value="${esc(st.q || '')}" placeholder="申请编号 MA / 办理编号 DK / 学校名称">
          <select id="ra-st-sel" title="按申请状态筛选">
            <option value="" ${!st.kpi ? 'selected' : ''}>全部状态</option>
            ${['待审核', '已通过', '已驳回', '已撤回'].map(s => `<option value="${s}" ${st.kpi === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
          <select id="ra-dt-sel" title="按申请时间筛选">
            <option value="today" ${st.dt === 'today' ? 'selected' : ''}>今天</option>
            <option value="w" ${st.dt === 'w' ? 'selected' : ''}>近 7 天</option>
            <option value="m" ${st.dt === 'm' ? 'selected' : ''}>近 30 天</option>
            <option value="custom" ${st.dt === 'custom' ? 'selected' : ''}>自定义区间</option>
          </select>
          ${st.dt === 'custom' ? `
            <input type="date" id="ra-d1" value="${esc(st.d1 || '')}" ${st.d2 ? `max="${esc(st.d2)}"` : ''} placeholder="开始日期">
            <input type="date" id="ra-d2" value="${esc(st.d2 || '')}" ${st.d1 ? `min="${esc(st.d1)}"` : ''} placeholder="结束日期">
          ` : ''}
          <button type="button" class="btn pri sm" data-act="applyRaFilters">查询</button>
          <button type="button" class="btn sm" data-act="resetRaFilters">重置</button>
        </div>
        <div class="action-bar-left" style="padding:10px 16px;border-bottom:1px solid var(--color-divider);margin-bottom:0;display:flex;align-items:center;justify-content:flex-end">
          <button type="button" class="btn sm ${canExport ? '' : 'is-perm-disabled'}" ${canExport ? '' : 'disabled'} data-act="exportRefundApplyXlsx">${EXPORT_BTN_LABEL}</button>
        </div>
        ${tipParts.length ? `<span class="fb-active-tip"><span>已筛选：${esc(tipParts.join(' · '))}</span><i data-act="resetRaFilters" title="清除全部筛选">×</i></span>` : ''}
        <div class="at-tbl-scroll">
          <table class="at-table">
            <thead><tr><th>申请编号 MA</th><th>办理编号 DK</th><th>学校</th><th class="amt">申请金额</th><th>退款张数</th><th>申请状态</th><th>申请人</th><th>申请时间</th><th>驳回原因</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(a => {
                let rejectHtml = '--';
                if (a.status === '已驳回' && a.auditRemark) {
                  rejectHtml = `<div style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--color-danger)" title="${esc(a.auditRemark)}" data-tip="${esc(a.auditRemark)}">${esc(a.auditRemark)}</div>`;
                }
                return `<tr>
                  <td><span class="mono">${esc(a.applyNo)}</span></td>
                  <td><button type="button" class="act" data-act="jumpOrderDetail:${esc(a.orderNo)}" title="点击查看办理记录详情"><span class="mono">${esc(a.orderNo)}</span></button></td>
                  <td><b>${esc(a.schoolName)}</b></td>
                  <td class="amt">${fmtMoney(a.refundAmount)}</td>
                  <td>${fmtNum(a.applyQty)} 张</td>
                  <td>${statusTag(a.status)}</td>
                  <td>${esc(a.applicant || a.applicantName || '--')}</td>
                  <td style="white-space:nowrap;font-variant-numeric:tabular-nums">${esc(a.applyTime)}</td>
                  <td style="max-width:230px">${rejectHtml}</td>
                  <td style="white-space:nowrap">
                    ${a.status === '待审核' ? `<button type="button" class="act danger ${canWithdraw ? '' : 'is-perm-disabled'}" ${canWithdraw ? '' : 'disabled'} data-act="withdrawRefundApply:${esc(a.applyNo)}">撤回</button>` : ''}
                    <button type="button" class="act" data-act="openRefundApplyDrawer:${esc(a.applyNo)}">详情</button>
                  </td>
                </tr>`;
              }).join('') : `<tr><td colspan="10" class="empty">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 5：财务管理 -> 钱包管理（纯预充值对公钱包 + 线下打款充值申请台账 + 640px 详情抽屉）
   * ========================================================================= */
  function renderWalletPage() {
    if (!(hasPerm('SETTLEMENT_VIEW') || hasPerm('WALLET_VIEW'))) {
      return `<div class="card" style="text-align:center;padding:48px 20px"><h3>暂无访问权限</h3><p class="ph-desc" style="margin-top:6px">当前账号未开通「钱包明细 · 查看」权限。</p></div>`;
    }
    const wl = D.computeUnifiedWallet(ST);
    const canRecharge = hasPerm('WALLET_RECHARGE');
    const canOfflineOp = hasPerm('WALLET_OFFLINE_APP_OP') || canRecharge;
    UI.walletTab = 'recharges';

    const scope = 'wl_rc', f = getF(scope), a = getA(scope);
    const sourceRows = UI.forceEmpty ? [] : [...(ST.rechargeOrders || [])]
      .filter(r => r.channelType === 'OFFLINE_AUDIT')
      .sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
    const filtered = sourceRows.filter(r => {
      const kw = (a.kw || '').trim().toLowerCase();
      return (!a.status || r.status === a.status) &&
        (!kw || r.payOrderNo.toLowerCase().includes(kw) || (r.bankSerial || '').toLowerCase().includes(kw) || (r.payerName || '').toLowerCase().includes(kw) || (r.payerBank || '').toLowerCase().includes(kw)) &&
        matchDateRange(r.createdAt, a.d1, a.d2);
    });
    const pg = paginate(filtered, scope, 12);

    const tabBody = `
      <div class="filter-bar">
        <div class="f-item"><label>申请状态</label>
          <select class="sel" data-f-scope="${scope}" data-f-key="status">
            <option value="">全部状态</option>
            ${['待审核', '已入账', '已驳回', '已撤回'].map(s => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="f-item"><label>关键词</label><input class="ipt" style="width:240px" data-f-scope="${scope}" data-f-key="kw" value="${esc(f.kw || '')}" placeholder="申请编号 WR / 银行流水号 / 付款户名"></div>
        ${dateRangeHtml(scope, f, '申请时间')}
        <div class="f-actions">
          <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
          <button type="button" class="btn" data-act="reset:${scope}">重置</button>
        </div>
      </div>
      <div class="action-bar-left">
        <button type="button" class="btn pri ${canRecharge ? '' : 'is-perm-disabled'}" ${canRecharge ? '' : 'disabled'} data-act="openRechargeModal">钱包充值</button>
        ${UI.rcReturnBatchKey ? `<button type="button" class="btn" data-act="returnToPayBatch">← 返回原批次支付</button>` : ''}
      </div>

      <div class="card flush">
        <div class="at-tbl-scroll">
          <table class="mc-tbl">
            <thead><tr><th>申请编号 WR</th><th>打款方式</th><th class="amt">打款金额</th><th>付款户名</th><th>银行流水号</th><th>实际打款日期</th><th>申请状态</th><th>申请人</th><th>申请时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(r => `<tr>
                <td><span class="mono"><b>${esc(r.payOrderNo)}</b></span></td>
                <td>${esc(r.subMethod)}</td>
                <td class="amt"><b style="color:var(--color-success)">${fmtMoney(r.amount)}</b></td>
                <td>${esc(r.payerName)}<div class="sub-muted">${esc(r.payerBank)}</div></td>
                <td><span class="mono">${esc(r.bankSerial || '--')}</span></td>
                <td>${esc(r.arrivalDate || '--')}</td>
                <td>${statusTag(r.status)}</td>
                <td>${esc(r.operator || r.applicantName || '--')}</td>
                <td>${esc(r.createdAt)}</td>
                <td>
                  <button type="button" class="lk" data-act="openRechargeDetail:${esc(r.payOrderNo)}">详情</button>
                  ${r.status === '待审核' ? `<button type="button" class="lk danger ${canOfflineOp ? '' : 'is-perm-disabled'}" ${canOfflineOp ? '' : 'disabled'} data-act="withdrawOfflineRecharge:${esc(r.payOrderNo)}">撤回</button>` : ''}
                  ${r.status === '已驳回' ? `<button type="button" class="lk ${canOfflineOp ? '' : 'is-perm-disabled'}" ${canOfflineOp ? '' : 'disabled'} data-act="reapplyOfflineRecharge:${esc(r.payOrderNo)}">重新申请</button>` : ''}
                </td>
              </tr>`).join('') : `<tr><td colspan="10" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;

    return `
      <div class="page-head">
        <div>
          <h1>钱包管理</h1>
        </div>
      </div>

      <div class="kpi-grid cols-5">
        <div class="kpi-card hero">
          <div class="kpi-label">
            <span>当前钱包可用余额</span>
            <span class="tag tag-blue">预充值钱包</span>
          </div>
          <div class="kpi-val" style="color:var(--color-primary)">${fmtMoney(wl.availableBalance)}</div>
          <div class="kpi-sub">专用于代理校德育点评卡批次支付与退款退回</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>累计已入账充值</span></div>
          <div class="kpi-val" style="color:var(--color-success)">+${fmtMoney(wl.rechargeTotal)}</div>
          <div class="kpi-sub">线下打款回单审核通过已入账</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>累计点评卡消费</span></div>
          <div class="kpi-val">−${fmtMoney(wl.consumeTotal)}</div>
          <div class="kpi-sub">按授权渠道价 × 办理张数实时扣减</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>累计点评卡退款退回</span></div>
          <div class="kpi-val" style="color:#08979c">+${fmtMoney(wl.refundBackTotal)}</div>
          <div class="kpi-sub">生产前取消/退卡及售后退款退回钱包</div>
        </div>
        <div class="kpi-card" style="cursor:pointer" data-act="filterRcPending:OFFLINE_AUDIT:待审核" title="点击筛选待审核充值申请">
          <div class="kpi-label"><span>待审核线下申请</span></div>
          <div class="kpi-val" style="color:${wl.pendingOfflineCnt > 0 ? '#fa8c16' : 'var(--color-text-primary)'}">${wl.pendingOfflineCnt}<em style="font-size:13px;font-style:normal;margin-left:3px;font-weight:500">笔</em></div>
          <div class="kpi-sub">点击快速筛选待审核充值申请</div>
        </div>
      </div>

      ${tabBody}
    `;
  }

  /* =========================================================================
   * 弹窗与抽屉基础设施（所有抽屉统一 640px 宽，仅保留右上角 × 关闭，无底部按钮栏）
   * ========================================================================= */
  function openModal(titleHtml, bodyHtml, footHtml, size = '', rawTitle = false) {
    const root = document.getElementById('mc-modal-root');
    root.innerHTML = `<div class="mc-mask" data-mask-close="modal">
      <div class="mc-dlg ${size}" role="dialog" aria-modal="true">
        <div class="mc-dh"><span>${rawTitle ? titleHtml : esc(titleHtml)}</span><button type="button" class="mc-dx" data-act="closeModal" aria-label="关闭">×</button></div>
        <div class="mc-db">${bodyHtml}</div>
        ${footHtml ? `<div class="mc-df">${footHtml}</div>` : ''}
      </div>
    </div>`;
  }
  function closeModal() { document.getElementById('mc-modal-root').innerHTML = ''; }

  function openDrawer(titleHtml, bodyHtml, isSub = false, rawTitle = false) {
    const root = document.getElementById(isSub ? 'mc-subdrawer-root' : 'mc-drawer-root');
    root.innerHTML = `<div class="mc-drawer-mask ${isSub ? 'sub-level' : ''}" data-mask-close="${isSub ? 'subdrawer' : 'drawer'}">
      <div class="mc-drawer ${isSub ? 'sub-drawer' : ''}" role="dialog" aria-modal="true">
        <div class="mc-dh"><span class="dw-title-wrap">${rawTitle ? titleHtml : esc(titleHtml)}</span><button type="button" class="mc-dx" data-act="${isSub ? 'closeSubDrawer' : 'closeDrawer'}" aria-label="关闭">×</button></div>
        <div class="mc-db">${bodyHtml}</div>
      </div>
    </div>`;
  }
  function closeDrawer() {
    document.getElementById('mc-subdrawer-root').innerHTML = '';
    document.getElementById('mc-drawer-root').innerHTML = '';
  }
  function closeSubDrawer() { document.getElementById('mc-subdrawer-root').innerHTML = ''; }

  /* =========================================================================
   * 核心弹窗 1：订单批次详情（1:1 对齐规范：二维码点评卡在前、含单价与实付靠右、仅右上角 × 关闭）
   * ========================================================================= */
  let currentViewingBatchKey = '';
  let currentConfirmSnap = null;

  function showBatchDetailModal(key) {
    currentViewingBatchKey = key;
    const b = buildStatBatches('', true, true).find(x => x.key === key);
    if (!b) return toast('未找到对应批次记录', 'err');
    const rows = [];
    b.orders.forEach(o => {
      const stNorm = o.status === '待支付' ? '待下单' : o.status;
      (o.items || []).forEach(it => {
        rows.push({ orderNo: o.orderNo, orderStatus: stNorm, walletPaid: o.walletPaid, cancelActor: o.cancelActor, ...it });
      });
    });
    rows.sort((a, bRow) => (moralCatRank(a.category) - moralCatRank(bRow.category)) || String(a.orderNo || '').localeCompare(String(bRow.orderNo || '')));

    const isShippedOrDone = ['已发货', '已收货'].includes(b.status);
    let shipStripHtml = '';
    if (isShippedOrDone) {
      const carrier = b.carrier || '顺丰速运';
      const tn = b.trackingNo || 'SF1689203471823';
      const shipTime = b.shipTime || b.confirmTime || '--';
      const shipStBadge = b.status === '已收货'
        ? (b.recvActor === 'AGENT_PROXY' ? '<span class="tag tag-green">代理商已代收</span>' : '<span class="tag tag-green">已签收</span>')
        : '<span class="tag tag-blue">运输中</span>';
      const tracks = buildBatchLogisticsTracks(b);
      shipStripHtml = `
        <div class="cd-ship">
          <span><span class="k">承运商</span>${esc(carrier)}</span>
          <span>
            <span class="k">物流单号</span><span class="mono">${esc(tn)}</span>
            <button type="button" class="cp-btn" data-act="copyText:${esc(tn)}" title="复制物流单号">${COPY_ICON_SVG}</button>
          </span>
          <span><span class="k">收货方</span>${b.shipAddrType === 'AGENT' ? '代理商地址' : '学校地址'}</span>
          <span><span class="k">发货时间</span><span style="font-variant-numeric:tabular-nums">${esc(shipTime)}</span></span>
          <span><span class="k">物流状态</span>${shipStBadge}</span>
          <button type="button" class="lk" data-act="toggleBatchTrack">${UI.showTrackInBatchModal ? '收起物流' : '查看物流'}</button>
          ${UI.showTrackInBatchModal ? `
            <div class="cd-trk-pop" role="region" aria-label="物流轨迹">
              <div class="hd">
                <span>物流轨迹 · ${esc(carrier)} <span class="mono" style="font-weight:500">${esc(tn)}</span></span>
                <button type="button" data-act="closeBatchTrack" aria-label="关闭物流轨迹">×</button>
              </div>
              <div class="trk-tl">
                ${tracks.map(t => `<div class="trk-it ${t.cls}">
                  <div class="t1"><span>${esc(t.stage)}</span><span class="ts">${esc(t.ts)}</span></div>
                  <div class="t2">${esc(t.desc)}</div>
                </div>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
    }

    const body = `
      ${shipStripHtml}
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="mc-tbl" style="min-width:900px">
          <thead><tr><th>办理编号 DK</th><th>产品类别</th><th>款式</th><th>点评卡名称</th><th>指标维度</th><th>点评项</th><th>面值</th><th>办理张数</th><th>退款张数</th><th class="amt">单价</th><th class="amt">应付</th><th>状态</th></tr></thead>
          <tbody>
            ${rows.map(r => {
              const up = Number(r.unitPrice || 0);
              const totQty = Number(r.freeQty || 0) + Number(r.paidQty || 0);
              const payableAmt = Number((totQty * up).toFixed(2));
              return `<tr>
                <td><button type="button" class="act" data-act="jumpOrderDetail:${esc(r.orderNo)}"><span class="mono">${esc(r.orderNo)}</span></button></td>
                <td>${esc(D.normalizeCategory(r.category))}</td>
                <td>${esc(r.modelName)}</td>
                <td><b>${esc(r.cardName)}</b></td>
                <td>${esc(r.dimension)}</td>
                <td>${esc(r.evalItem || '--')}</td>
                <td>${fmtFaceScore(r.growthScore)}</td>
                <td><b>${fmtNum(totQty)}</b></td>
                <td>${fmtNum(Number(r.refundQty || 0) + Number(r.preProdRefundQty || 0))}</td>
                <td class="amt">${fmtMoney(up)}</td>
                <td class="amt">${fmtMoney(payableAmt)}</td>
                <td>${statusTag(r.orderStatus === '待下单' ? '待支付' : r.orderStatus)}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
    openModal(`订单批次详情 - ${b.schoolName}`, body, '', 'wide');
  }

  /* =========================================================================
   * 核心弹窗 2：提交生产（快照一致性校验） & 代理商代收确认收货弹窗
   * ========================================================================= */
  function renderConfirmBatchModalBody() {
    if (!currentConfirmSnap) return;
    const pool = buildStatBatches().find(b => b.status === '待生产' && (b.key === currentConfirmSnap.key || b.schoolId === currentConfirmSnap.key));
    if (!pool) return;
    const addrType = currentConfirmSnap.addrType || '';
    const info = addrType ? resolveDefaultShippingAddress(addrType, pool.schoolId, ST) : null;
    const body = `
      <div style="font-size:13.5px;font-weight:600;color:var(--color-text-primary);margin-bottom:16px">请选择本批次收货地址，若默认地址有误，请先前往对应档案维护</div>
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
        <label style="width:108px;flex:none;text-align:right;font-size:13px;color:var(--color-text-primary)"><i style="font-style:normal;color:#f5222d;margin-right:3px">*</i>收货方</label>
        <div style="flex:1;display:flex;gap:10px" role="radiogroup" aria-label="选择收货地址">
          <button type="button" class="btn sm ${addrType === 'AGENT' ? 'pri' : ''}" data-act="pickConfirmAddr:AGENT">代理商默认地址</button>
          <button type="button" class="btn sm ${addrType === 'SCHOOL' ? 'pri' : ''}" data-act="pickConfirmAddr:SCHOOL">学校默认地址</button>
        </div>
      </div>
      ${!addrType ? `
        <div class="f-tip" style="margin-left:120px;padding:8px 0">请先点击上方按钮选择「代理商默认地址」或「学校默认地址」</div>
        ${currentConfirmSnap.addrErr ? `<div class="f-err" style="margin-left:120px">${esc(currentConfirmSnap.addrErr)}</div>` : ''}
      ` : (info && info.complete ? `
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">
          <label style="width:108px;flex:none;text-align:right;font-size:13px;color:var(--color-text-primary)"><i style="font-style:normal;color:#f5222d;margin-right:3px">*</i>收货人</label>
          <input readonly value="${esc(info.receiver)}" style="flex:1;height:32px;border:1px solid var(--color-input-border,#d9d9d9);border-radius:6px;padding:0 12px;font-size:13px;background:#f5f6f8;color:#6b7280;cursor:not-allowed">
        </div>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">
          <label style="width:108px;flex:none;text-align:right;font-size:13px;color:var(--color-text-primary)"><i style="font-style:normal;color:#f5222d;margin-right:3px">*</i>收货人联系方式</label>
          <input readonly value="${esc(info.phone)}" style="flex:1;height:32px;border:1px solid var(--color-input-border,#d9d9d9);border-radius:6px;padding:0 12px;font-size:13px;background:#f5f6f8;color:#6b7280;cursor:not-allowed">
        </div>
        <div style="display:flex;align-items:flex-start;gap:12px;margin-bottom:4px">
          <label style="width:108px;flex:none;text-align:right;font-size:13px;color:var(--color-text-primary);line-height:32px"><i style="font-style:normal;color:#f5222d;margin-right:3px">*</i>收货地址</label>
          <textarea readonly style="flex:1;height:74px;border:1px solid var(--color-input-border,#d9d9d9);border-radius:6px;padding:7px 12px;font-size:13px;line-height:1.55;background:#f5f6f8;color:#6b7280;cursor:not-allowed;resize:none;font-family:inherit">${esc(info.address)}</textarea>
        </div>
      ` : `<div class="pay-addr-warn" role="alert" style="margin-left:120px"><div>${esc(info ? info.warnMsg : '请先完善默认地址')}</div></div>`)}
    `;
    const canSubmit = Boolean(addrType && info && info.complete);
    openModal('确认生产', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri ${canSubmit ? '' : 'is-perm-disabled'}" data-act="doConfirmBatch:${esc(pool.key)}">确认生产</button>
    `, 'sm');
  }

  let waitProdCancelSnap = null;
  function showCancelWaitProdBatchModal(batchKey, triggerBtn = null) {
    if (triggerBtn && !(hasPerm('MC_STAT_CANCEL') || hasPerm('MC_ORDER_CANCEL'))) {
      return guardPermOrDisable(triggerBtn, 'MC_STAT_CANCEL');
    }
    ST = D.loadState();
    const pool = buildStatBatches().find(b => b.status === '待生产' && (b.key === batchKey || b.schoolId === batchKey));
    if (!pool) return toast('未找到待生产批次', 'err');
    waitProdCancelSnap = {
      key: pool.key,
      orderSig: (pool.orders || []).map(x => {
        const it = x.items?.[0] || {};
        return `${x.orderNo}:${x.status}:${it.freeQty || 0}:${it.paidQty || 0}`;
      }).sort().join('|'),
      paidAmount: Number(pool.paidAmount || 0).toFixed(2),
    };
    const isPaid = pool.paidAmount > 0;
    const actText = isPaid ? '退款' : '取消';
    const body = `
      <div style="font-size:13.5px;color:#374151;line-height:1.7">
        <div>确认对 <b>${esc(pool.schoolName)}</b> 本批次（共 <b>${pool.orderCount}</b> 条记录 / <b>${fmtNum(pool.totalQty)}</b> 张）执行整批<b>${actText}</b>吗？</div>
        ${isPaid ? `<div style="margin-top:8px;padding:8px 12px;background:#fff7e6;border:1px solid #ffd591;border-radius:6px;font-size:12.5px;color:#ad6800">实付金额 <b>${fmtMoney(pool.paidAmount)}</b> 将全额退回代理商预充值钱包；办理统计不再展示该批次，办理明细中各记录保留并转为「已取消」。</div>` : `<div style="margin-top:8px;font-size:12.5px;color:#6b7280">取消后办理统计不再展示该批次，办理明细中各记录保留并转为「已取消」。</div>`}
        <div class="f-row" style="margin-top:12px;margin-bottom:0">
          <label class="req" style="width:92px">${actText}说明：</label>
          <div class="f-ctl">
            <textarea class="ipt" id="wp-cancel-reason" rows="3" maxlength="100" style="width:100%" placeholder="请输入${actText}说明（限100字，必填）"></textarea>
            <div class="f-err" id="wp-cancel-err"></div>
          </div>
        </div>
      </div>
    `;
    openModal(`确认整批${actText}`, body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn danger" data-act="doCancelWaitProdBatch:${esc(pool.key)}">确认${actText}</button>
    `, 'sm');
  }

  function doCancelWaitProdBatch(batchKey) {
    if (!(hasPerm('MC_STAT_CANCEL') || hasPerm('MC_ORDER_CANCEL'))) {
      return toast('权限已变更，请重新查看', 'err');
    }
    const reasonEl = document.getElementById('wp-cancel-reason');
    const errEl = document.getElementById('wp-cancel-err');
    const reasonText = String(reasonEl?.value || '').trim();
    if (!reasonText) {
      if (errEl) errEl.textContent = '请填写取消/退款说明';
      if (reasonEl) { reasonEl.classList.add('err'); reasonEl.focus(); }
      return;
    }
    if (reasonText.length > 100) {
      if (errEl) errEl.textContent = '说明内容限 100 字';
      if (reasonEl) { reasonEl.classList.add('err'); reasonEl.focus(); }
      return;
    }
    ST = D.loadState();
    const pool = buildStatBatches().find(b => b.status === '待生产' && (b.key === batchKey || b.schoolId === batchKey));
    if (!pool) { waitProdCancelSnap = null; closeModal(); render(); return toast('批次订单有变化，请刷新后重试', 'err'); }
    const liveSig = (pool.orders || []).map(x => {
      const it = x.items?.[0] || {};
      return `${x.orderNo}:${x.status}:${it.freeQty || 0}:${it.paidQty || 0}`;
    }).sort().join('|');
    const livePaid = Number(pool.paidAmount || 0).toFixed(2);
    if (waitProdCancelSnap && (waitProdCancelSnap.orderSig !== liveSig || waitProdCancelSnap.paidAmount !== livePaid)) {
      waitProdCancelSnap = null;
      closeModal();
      render();
      return toast('批次订单有变化，请刷新后重试', 'err');
    }
    waitProdCancelSnap = null;
    const now = D.nowStr();
    const ctx = getIdentityContext();
    let refundedAmt = 0;
    let refundedCnt = 0;
    (pool.orders || []).forEach(ordRef => {
      const o = (ST.orders || []).find(x => x.orderNo === ordRef.orderNo && x.status === '待生产');
      if (!o) return;
      const m = calcOrderMetrics(o);
      const it = o.items?.[0];
      o.status = '已取消';
      o.cancelTime = now;
      o.cancelReason = reasonText;
      o.excludedFromStats = true;
      o.cancelActor = 'AGENT';
      refundedCnt++;
      if (o.walletPaid && m.totalQty > 0) {
        const txNo = m.paidAmount > 0 ? D.genNo('WL') : '';
        const rfNo = D.genNo('MCR');
        if (it) it.refundQty = Number(it.paidQty || 0);
        if (m.paidAmount > 0) {
          refundedAmt = Number((refundedAmt + m.paidAmount).toFixed(2));
          ST.walletTxns.unshift({
            txNo,
            time: now,
            type: '退款退回',
            bizType: '点评卡退款',
            method: '代理商待生产整批取消退回预充值钱包',
            amount: m.paidAmount,
            payBatchNo: o.payBatchNo || '',
            orderNo: o.orderNo,
            refundNo: rfNo,
            refNo: rfNo,
            schoolName: o.schoolName,
            summary: `代理商取消退款退回钱包 · ${o.schoolName}（${o.orderNo}，${reasonText}）`,
            operator: ctx.operatorDisplay,
          });
        }
        ST.refunds.unshift({
          refundNo: rfNo,
          orderNo: o.orderNo,
          payBatchNo: o.payBatchNo || '',
          schoolId: o.schoolId,
          schoolName: o.schoolName,
          categories: it ? [D.normalizeCategory(it.category)] : [],
          refundType: '代理商取消退款',
          refundQty: m.totalQty,
          refundAmount: m.paidAmount,
          channel: '代理商预充值钱包',
          walletTxNo: txNo,
          reason: reasonText,
          operator: ctx.operatorDisplay,
          createdAt: now,
          okAt: now,
          status: '退款成功',
          items: it ? [{
            category: D.normalizeCategory(it.category),
            modelName: D.normalizeMoralText(it.modelName),
            cardName: D.normalizeMoralText(it.cardName),
            unitPrice: Number(it.unitPrice || 0),
            qty: m.totalQty,
          }] : [],
        });
      }
    });
    D.saveState(ST);
    D.pushAgentOpLog(
      refundedAmt > 0 ? '直接退款' : '取消办理',
      pool.payBatchNo || pool.schoolName,
      `待生产整批${refundedAmt > 0 ? '退款' : '取消'}：学校=${pool.schoolName}；共 ${refundedCnt} 条记录${refundedAmt > 0 ? `；退回钱包 ${fmtMoney(refundedAmt)}` : ''}；说明=${reasonText}`,
      ctx.operatorDisplay
    );
    closeModal();
    render();
    toast(refundedAmt > 0 ? `已退款取消 ${refundedCnt} 条记录，${fmtMoney(refundedAmt)} 已退回预充值钱包` : `已取消 ${refundedCnt} 条待生产记录`, 'ok');
  }

  function showConfirmBatchModal(poolKey, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_STAT_CONFIRM')) return;
    ST = D.loadState();
    const pool = buildStatBatches().find(b => b.status === '待生产' && (b.key === poolKey || b.schoolId === poolKey));
    if (!pool) return toast('该批次已取消或已确认生产', 'err');
    currentConfirmSnap = {
      key: pool.key,
      orderNosSig: pool.orders.map(o => {
        const it = o.items?.[0] || {};
        return `${o.orderNo}:${it.freeQty || 0}:${it.paidQty || 0}`;
      }).sort().join(','),
      addrType: '',
      addrSig: '',
      addrErr: '',
    };
    renderConfirmBatchModalBody();
  }

  function executeConfirmBatch(poolKey, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_STAT_CONFIRM')) return;
    const addrType = currentConfirmSnap?.addrType || '';
    if (!addrType) {
      if (currentConfirmSnap) currentConfirmSnap.addrErr = '请先选择收货方（代理商默认地址或学校默认地址）';
      renderConfirmBatchModalBody();
      return toast('请选择收货方', 'err');
    }
    const freshSt = D.loadState();
    ST = freshSt;
    const pool = buildStatBatches().find(b => b.status === '待生产' && (b.key === poolKey || b.schoolId === poolKey));
    if (!pool || !pool.orders.length) {
      closeModal();
      render();
      return toast('该批次已取消或已确认生产', 'err');
    }
    const liveSig = pool.orders.map(o => {
      const it = o.items?.[0] || {};
      return `${o.orderNo}:${it.freeQty || 0}:${it.paidQty || 0}`;
    }).sort().join(',');
    if (currentConfirmSnap && currentConfirmSnap.key === pool.key && currentConfirmSnap.orderNosSig !== liveSig) {
      closeModal();
      render();
      return toast('批次订单有变化，请刷新后重试', 'err');
    }
    const info = resolveDefaultShippingAddress(addrType, pool.schoolId, ST);
    if (!info.complete) {
      return toast(info.warnMsg || '请先完善默认收货地址', 'err');
    }
    if (currentConfirmSnap?.addrSig && currentConfirmSnap.addrSig !== info.sig) {
      currentConfirmSnap.addrSig = info.sig;
      renderConfirmBatchModalBody();
      return toast('默认收货地址已变更，请重新核对后再确认生产', 'err');
    }
    const t = D.nowStr();
    const batchNo = D.genNo('MC', 8);
    pool.orders.forEach(o => {
      o.batchNo = batchNo;
      o.status = '生产中';
      o.confirmTime = t;
      o.shipAddrType = addrType;
      o.shipReceiver = info.receiver;
      o.shipPhone = info.phone;
      o.shipAddress = info.address;
    });
    D.saveState(ST);
    D.pushAgentOpLog('确认生产', batchNo, `学校：${pool.schoolName}；合并记录：${pool.orderCount}笔；总张数：${pool.totalQty}张（二维码 ${pool.qrQty}张 / RFID ${pool.rfidQty}张）；收货方：${addrType === 'AGENT' ? '代理商默认地址' : '学校默认地址'}（${info.receiver} ${info.phone}）`);
    currentConfirmSnap = null;
    closeModal();
    render();
    toast(`已确认生产并生成订单批次号 ${batchNo}`, 'ok');
  }

  function showReceiveBatchModal(batchNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_STAT_RECEIVE')) return;
    ST = D.loadState();
    const b = buildStatBatches().find(x => x.batchNo === batchNo);
    if (!b || b.status !== '已发货') {
      render();
      return toast('该批次状态已变更，请刷新查看', 'err');
    }
    if (b.shipAddrType !== 'AGENT') {
      return toast('寄往学校地址的批次由学校端确认收货', 'err');
    }
    const hasPendingRa = (ST.refundApplies || []).some(a => a.batchNo === batchNo && a.status === '待审核');
    const body = `
      ${kvRow('生产批次号', `<span class="mono">${esc(b.batchNo)}</span>`)}
      ${kvRow('所属学校', `<b>${esc(b.schoolName)}</b>`)}
      ${kvRow('有效张数', `共 <b>${fmtNum(b.totalQty)}</b> 张`)}
      ${kvRow('物流单号', `${esc(b.carrier || '顺丰速运')} · <span class="mono">${esc(b.trackingNo || '--')}</span>`)}
      <div class="pay-addr-warn" style="margin-top:12px;max-width:100%">
        <div>确认代收后，本批次状态将流转为终态「已收货」（学校端同步显示「代理商已代收」），确认后不可再新发起售后退款申请。${hasPendingRa ? '（当前在审退款申请仍可由平台继续审核，但若撤回将不可再提）' : ''}</div>
      </div>
    `;
    openModal('确认收货', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="doReceiveBatch:${esc(batchNo)}">确认</button>
    `, 'sm');
  }

  function executeReceiveBatch(batchNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_STAT_RECEIVE')) return;
    const freshSt = D.loadState();
    const hitOrders = (freshSt.orders || []).filter(o => o.batchNo === batchNo);
    if (!hitOrders.length || hitOrders.every(o => o.status === '已收货')) {
      ST = freshSt;
      closeModal();
      render();
      return toast('该批次已完成收货', 'err');
    }
    const t = D.nowStr();
    hitOrders.forEach(o => {
      if (o.status !== '已取消') {
        o.status = '已收货';
        o.recvTime = t;
        o.recvActor = 'AGENT_PROXY';
      }
    });
    D.saveState(freshSt);
    ST = freshSt;
    D.pushAgentOpLog('确认收货', batchNo, `代理商代收确认收货：批次 ${batchNo}（学校：${hitOrders[0]?.schoolName || ''}），学校端同步显示「代理商已代收」`);
    closeModal();
    render();
    toast(`批次 ${batchNo} 已完成代收确认收货`, 'ok');
  }

  /* =========================================================================
   * 核心弹窗 3：模拟学校提单（支持一次多选/添加多种点评卡合并为一个批次提交至「待支付」）
   * ========================================================================= */
  let newOrderDraft = null;

  function resolveSchoolEnabledModels(sc) {
    const authModels = D.getAuthorizedMoralModels();
    const pkgCfg = D.getSchoolPkgConfig(sc);
    const pkgList = pkgCfg.packages || [];
    if (!pkgList.length) return [];
    const mapped = [];
    pkgList.forEach(pkg => {
      const m = authModels.find(x => x.id === pkg.productId) || authModels.find(x => x.category === pkg.category);
      if (m) {
        mapped.push({
          ...m,
          packageName: pkg.name || `【${m.modelName}】德育点评卡`,
        });
      }
    });
    return mapped.length ? mapped : authModels;
  }

  function buildCardItemDraft(sc, idx = 0) {
    const pkgCfg = D.getSchoolPkgConfig(sc);
    const models = resolveSchoolEnabledModels(sc);
    const enabledModels = models.filter(x => x.status === '启用');
    const pickList = enabledModels.length ? enabledModels : models;
    const mPick = pickList[idx % Math.max(1, pickList.length)] || models[0];
    const tree = D.getSchoolIndicatorTree(sc);
    const d1 = tree[idx % Math.max(1, tree.length)] || tree[0] || { id: '', name: '', children: [] };
    const d2 = (d1.children && d1.children[0]) || { id: '', name: '', items: [] };
    return {
      modelId: mPick?.id || '',
      cardName: '',
      firstDimId: d1.id,
      secondDimId: d2.id,
      evalItem: '',
      growthScore: '',
      customQty: String(pkgCfg.paidDefault ?? 500),
      errors: {},
    };
  }

  function buildDraftForSchool(sc) {
    return {
      schoolId: sc.id,
      cards: [buildCardItemDraft(sc, 0)],
    };
  }

  function openNewOrderModal() {
    D.loadState();
    const defSchool = ST.schools[0];
    newOrderDraft = buildDraftForSchool(defSchool);
    renderNewOrderModal();
  }

  function pullNewOrderDraft() {
    if (!newOrderDraft) return;
    const scVal = document.getElementById('no-school')?.value;
    if (scVal) newOrderDraft.schoolId = scVal;
    (newOrderDraft.cards || []).forEach((c, idx) => {
      const mVal = document.getElementById(`no-model-${idx}`)?.value;
      if (mVal != null) c.modelId = mVal;
      const nmEl = document.getElementById(`no-cardname-${idx}`);
      if (nmEl) c.cardName = nmEl.value;
      const d1El = document.getElementById(`no-dim1-${idx}`);
      if (d1El) c.firstDimId = d1El.value;
      const d2El = document.getElementById(`no-dim2-${idx}`);
      if (d2El) c.secondDimId = d2El.value;
      const evEl = document.getElementById(`no-eval-${idx}`);
      if (evEl) c.evalItem = evEl.value;
      const grEl = document.getElementById(`no-growth-${idx}`);
      if (grEl) c.growthScore = grEl.value;
      const qtyEl = document.getElementById(`no-custom-qty-${idx}`);
      if (qtyEl) c.customQty = qtyEl.value;
    });
  }

  function renderNewOrderModal() {
    const d = newOrderDraft;
    if (!d) return;
    const sc = ST.schools.find(s => s.id === d.schoolId) || ST.schools[0];
    const pkgCfg = D.getSchoolPkgConfig(sc);
    const models = resolveSchoolEnabledModels(sc);
    const tree = D.getSchoolIndicatorTree(sc);

    const disabledWarn = !pkgCfg.enabled ? `
      <div class="warn-banner">
        <div><b>该学校当前已关闭「德育点评卡办理」功能开关</b><div style="margin-top:2px">如需提单，请先在「客户管理 → 学校账号管理 → 德育点评卡套餐」中开启。</div></div>
      </div>
    ` : '';

    const cardsHtml = (d.cards || []).map((c, idx) => {
      if (!models.some(m => m.id === c.modelId)) {
        c.modelId = (models.find(m => m.status === '启用') || models[0])?.id || '';
      }
      let curD1 = tree.find(x => x.id === c.firstDimId) || tree[0] || { id: '', name: '', children: [] };
      c.firstDimId = curD1.id;
      const d2List = curD1.children || [];
      let curD2 = d2List.find(x => x.id === c.secondDimId) || d2List[0] || { id: '', name: '', items: [] };
      c.secondDimId = curD2.id;
      const evalOpts = curD2.items || [];
      if (c.evalItem && !evalOpts.includes(c.evalItem)) c.evalItem = '';
      const errs = c.errors || {};

      return `
        <div class="no-item-card">
          <div class="no-item-hd">
            <span>点评卡 #${idx + 1}</span>
            ${d.cards.length > 1 ? `<button type="button" class="lk" style="color:var(--color-danger)" data-act="removeDraftCard:${idx}">删除该卡种</button>` : ''}
          </div>

          <div class="f-row">
            <label class="req">点评卡款式：</label>
            <div class="f-ctl">
              <select class="sel ${errs.model ? 'err' : ''}" id="no-model-${idx}" data-no-model="${idx}" style="max-width:380px;width:100%">
                ${models.length ? models.map(m => `<option value="${esc(m.id)}" ${m.id === c.modelId ? 'selected' : ''}>${esc(m.category)} · ${esc(m.packageName || m.modelName)}${m.status !== '启用' ? '（已停用）' : ''}</option>`).join('') : '<option value="">该校暂无已配置点评卡套餐</option>'}
              </select>
              <div class="f-err">${esc(errs.model || '')}</div>
            </div>
          </div>

          <div class="f-row">
            <label class="req">点评卡名称：</label>
            <div class="f-ctl">
              <div class="ipt-counter-wrap">
                <input class="ipt ${errs.cardName ? 'err' : ''}" id="no-cardname-${idx}" data-no-cardname="${idx}" maxlength="12" value="${esc(c.cardName)}" placeholder="请输入">
                <span class="ipt-counter" id="no-cardname-cnt-${idx}">${(c.cardName || '').length}/12</span>
              </div>
              <div class="f-err" id="no-err-cardname-${idx}">${esc(errs.cardName || '')}</div>
            </div>
          </div>

          <div class="f-row">
            <label class="req">指标维度：</label>
            <div class="f-ctl">
              <div class="dim-cascade-box">
                <select class="sel ${errs.dim ? 'err' : ''}" id="no-dim1-${idx}" data-no-dim1="${idx}" aria-label="一级维度">
                  ${tree.map(l1 => `<option value="${esc(l1.id)}" ${l1.id === curD1.id ? 'selected' : ''}>${esc(l1.name)}</option>`).join('')}
                </select>
                <select class="sel ${errs.dim ? 'err' : ''}" id="no-dim2-${idx}" data-no-dim2="${idx}" aria-label="二级维度">
                  ${d2List.map(l2 => `<option value="${esc(l2.id)}" ${l2.id === curD2.id ? 'selected' : ''}>${esc(l2.name)}</option>`).join('')}
                </select>
              </div>
              <span class="f-tip">来源：<b>${esc(sc.name)}</b> 德育评价已有两级指标库（先选一级维度，联动二级维度与指定点评项）</span>
              <div class="f-err">${esc(errs.dim || '')}</div>
            </div>
          </div>

          <div class="f-row">
            <label>指定点评项：</label>
            <div class="f-ctl">
              <select class="sel" id="no-eval-${idx}" data-no-eval="${idx}" style="max-width:380px;width:100%">
                <option value="" disabled hidden ${!c.evalItem ? 'selected' : ''}>请选择</option>
                ${evalOpts.map(opt => `<option value="${esc(opt)}" ${c.evalItem === opt ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="f-row">
            <label class="req">奖励成长值：</label>
            <div class="f-ctl">
              <div class="growth-box">
                <span class="growth-plus">+</span>
                <input class="ipt ${errs.growth ? 'err' : ''}" id="no-growth-${idx}" data-no-growth="${idx}" type="number" min="1" max="999" step="1" style="width:148px" value="${esc(c.growthScore)}" placeholder="请输入">
              </div>
              <div class="f-err" id="no-err-growth-${idx}">${esc(errs.growth || '')}</div>
            </div>
          </div>

          <div class="f-row" style="margin-bottom:2px">
            <label class="req">定制数量：</label>
            <div class="f-ctl">
              <div style="display:flex;align-items:center;gap:8px">
                <input class="ipt ${errs.qty ? 'err' : ''}" id="no-custom-qty-${idx}" data-no-qty="${idx}" type="number" min="${pkgCfg.paidMin}" max="${pkgCfg.paidMax}" step="1" style="width:148px" value="${esc(c.customQty)}">
                <span>张</span>
              </div>
              <span class="f-tip">默认单次 <b>${fmtNum(pkgCfg.paidDefault)}</b> 张，须满足该校设置范围：单次最少 <b>${fmtNum(pkgCfg.paidMin)}</b> 张 ～ 单次最多 <b>${fmtNum(pkgCfg.paidMax)}</b> 张</span>
              <div class="f-err" id="no-err-qty-${idx}">${esc(errs.qty || '')}</div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    const body = `
      ${disabledWarn}
      <div class="f-row">
        <label class="req">目标学校：</label>
        <div class="f-ctl">
          <select class="sel" id="no-school" style="max-width:380px;width:100%">
            ${ST.schools.map(s => `<option value="${esc(s.id)}" ${s.id === sc.id ? 'selected' : ''}>${esc(s.name)}（${esc(s.province + s.city + s.district)}）</option>`).join('')}
          </select>
          <span class="f-tip">一次可添加多种点评卡合并提交生卡需求，提交后作为一个合并批次进入代理商「待支付」列表</span>
        </div>
      </div>

      ${cardsHtml}

      <div style="margin-top:4px">
        <button type="button" class="btn sm" data-act="addDraftCard">+ 添加一种点评卡（同批次合并提单）</button>
      </div>
    `;

    openModal('模拟学校提单', body, `
      <span style="margin-right:auto;font-size:12.5px;color:var(--color-text-secondary)">当前批次共 <b>${d.cards.length}</b> 种点评卡（提交后进入「待支付」）</span>
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="submitNewOrder">提交</button>
    `);
  }

  function submitNewOrder() {
    pullNewOrderDraft();
    const d = newOrderDraft;
    if (!d || !Array.isArray(d.cards) || !d.cards.length) return;

    const sc = ST.schools.find(s => s.id === d.schoolId) || ST.schools[0];
    const pkgCfg = D.getSchoolPkgConfig(sc);
    if (!pkgCfg.enabled) {
      toast(`「${sc.name}」未开启德育点评卡办理功能，无法提交`, 'err');
      return;
    }

    const models = resolveSchoolEnabledModels(sc);
    const tree = D.getSchoolIndicatorTree(sc);
    let hasError = false;

    const validated = d.cards.map(c => {
      c.errors = {};
      const m = models.find(x => x.id === c.modelId);
      if (!m) c.errors.model = '请选择有效的点评卡款式';
      else if (m.status !== '启用') c.errors.model = `所选款式「${m.modelName}」已停用，禁止提交`;

      if (!String(c.cardName || '').trim()) {
        c.errors.cardName = '请输入点评卡名称';
      }

      const d1 = tree.find(x => x.id === c.firstDimId);
      const d2 = (d1?.children || []).find(x => x.id === c.secondDimId);
      if (!d1 || !d2) {
        c.errors.dim = '请选择完整的一级指标维度与二级指标维度';
      }

      const g = Number(c.growthScore);
      if (!String(c.growthScore ?? '').trim() || !Number.isInteger(g) || g < 1) {
        c.errors.growth = '请输入奖励分值';
      }

      const qtyRaw = String(c.customQty ?? '').trim();
      const qtyNum = Number(qtyRaw);
      if (!qtyRaw || !Number.isInteger(qtyNum) || qtyNum < pkgCfg.paidMin || qtyNum > pkgCfg.paidMax) {
        c.errors.qty = `定制数量须为 ${pkgCfg.paidMin} ~ ${pkgCfg.paidMax} 之间的整数`;
      }

      if (Object.keys(c.errors).length) hasError = true;
      return { c, m, d1, d2, g, qtyNum };
    });

    if (hasError) {
      renderNewOrderModal();
      return;
    }

    // 提交后作为合并批次进入「待支付」（全部按付费张数计价，暂不扣钱包）
    const t = D.nowStr();
    const payBatchNo = D.genNo('MP', 8);
    let totalBatchQty = 0;
    let totalBatchDue = 0;
    const createdOrders = [];

    validated.forEach((v, idx) => {
      const orderNo = D.genNo('DK', 8);
      const dimText = `${v.d1.name}-${v.d2.name}`;
      const lineDue = Number((v.m.channelPrice * v.qtyNum).toFixed(2));
      totalBatchQty += v.qtyNum;
      totalBatchDue = Number((totalBatchDue + lineDue).toFixed(2));

      createdOrders.push({
        orderNo,
        payBatchNo,
        batchNo: '',
        academicYear: D.DEFAULT_ACADEMIC_YEAR,
        schoolId: sc.id,
        schoolName: sc.name,
        province: sc.province, city: sc.city, district: sc.district,
        status: '待下单',
        walletPaid: false,
        walletTxNo: '',
        submitTime: t,
        payTime: '',
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [{
          itemId: `it-${Date.now()}-${idx}`,
          category: D.normalizeCategory(v.m.category),
          modelId: v.m.id,
          modelName: D.normalizeMoralText(v.m.modelName),
          cardName: v.c.cardName.trim(),
          firstDimension: v.d1.name,
          secondDimension: v.d2.name,
          dimension: dimText,
          evalItem: v.c.evalItem || '',
          growthScore: v.g,
          freeQty: 0,
          paidQty: v.qtyNum,
          refundQty: 0,
          unitPrice: v.m.channelPrice,
        }],
      });
    });

    for (let i = createdOrders.length - 1; i >= 0; i--) {
      ST.orders.unshift(createdOrders[i]);
    }

    D.saveState(ST);
    closeModal();
    UI.statTab = 'unpaid';
    UI.payBatchKey = '';
    render();
    toast(`已模拟学校提报合并批次 ${payBatchNo}（共 ${createdOrders.length} 种卡 / ${fmtNum(totalBatchQty)} 张），可在「待下单」及顶栏待办中查看`, 'ok');
  }

  /* =========================================================================
   * 核心弹窗 4：单条办理记录「取消办理 / 直接退款」（待支付 / 待生产，严格 1:1 对齐参考截图，支持部分或全部张数）
   *           & 生产中/已发货「申请退款」弹窗
   * ========================================================================= */
  let preCancelDraft = null;

  function calcPreCancelLiveAmount(d) {
    if (!d || !d.checked) return { valid: false, qty: 0, cutPaid: 0, cutFree: 0, refundAmt: 0 };
    const raw = String(d.rawQtyStr ?? '').trim();
    if (!/^[1-9]\d*$/.test(raw)) return { valid: false, qty: 0, cutPaid: 0, cutFree: 0, refundAmt: 0 };
    const qty = Number(raw);
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > d.remTotal) {
      return { valid: false, qty: 0, cutPaid: 0, cutFree: 0, refundAmt: 0 };
    }
    const cutPaid = Math.min(qty, d.remPaid);
    const cutFree = Math.max(0, qty - cutPaid);
    const refundAmt = d.isDirectRefund ? Number((cutPaid * d.unitPrice).toFixed(2)) : 0;
    return { valid: true, qty, cutPaid, cutFree, refundAmt };
  }

  function refreshPreCancelModalDom() {
    if (!preCancelDraft) return;
    const d = preCancelDraft;
    const calc = calcPreCancelLiveAmount(d);
    const boxEl = document.getElementById('drf-card-box');
    const iptEl = document.getElementById('drf-qty-input');
    const amtEl = document.getElementById('drf-live-amt');
    const errEl = document.getElementById('drf-qty-err');
    const okBtn = document.getElementById('ag-cancel-ok-btn');

    if (boxEl) boxEl.classList.toggle('checked', Boolean(d.checked));
    if (iptEl) iptEl.disabled = !d.checked;
    if (amtEl) amtEl.textContent = fmtMoney(calc.refundAmt);

    let liveErr = d.qtyErr || '';
    if (d.checked && !liveErr) {
      const raw = String(d.rawQtyStr ?? '').trim();
      if (!raw) liveErr = `请输入 1 至 ${d.remTotal} 的正整数`;
      else if (!/^[1-9]\d*$/.test(raw) || Number(raw) < 1 || Number(raw) > d.remTotal) {
        liveErr = `请输入 1 至 ${d.remTotal} 的正整数`;
      }
    }
    if (errEl) errEl.textContent = d.checked ? liveErr : '';
    if (iptEl) iptEl.classList.toggle('err', Boolean(d.checked && liveErr));

    if (okBtn) {
      okBtn.textContent = d.isDirectRefund ? `确认退款 ${fmtMoney(calc.refundAmt)}` : '确认取消';
      okBtn.disabled = !d.checked || !calc.valid;
    }
  }

  function showAgentCancelModal(orderNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_ORDER_CANCEL')) return;
    ST = D.loadState();
    const o = ST.orders.find(x => x.orderNo === orderNo);
    const stNorm = o ? (o.status === '待支付' ? '待下单' : o.status) : '';
    if (!o || !['待生产', '待下单'].includes(stNorm)) {
      return toast('仅「待支付」或「待生产」状态的办理记录支持取消/直接退款', 'err');
    }
    const hasPendingRa = (ST.refundApplies || []).some(a => a.orderNo === orderNo && a.status === '待审核');
    if (hasPendingRa) {
      return toast('该记录存在待审核的退款申请，请先撤回或等待审核完结后再操作', 'err');
    }
    const it = o.items?.[0] || {};
    const remFree = Math.max(0, Number(it.freeQty || 0));
    const remPaid = Math.max(0, Number(it.paidQty || 0));
    const remTotal = remFree + remPaid;
    if (remTotal <= 0) {
      return toast('当前记录已无剩余有效张数', 'err');
    }
    const m = calcOrderMetrics(o);
    const isUnpaid = stNorm === '待下单';
    const isDirectRefund = !isUnpaid && o.walletPaid && m.paidAmount > 0;

    preCancelDraft = {
      orderNo: o.orderNo,
      initialStatus: stNorm,
      isUnpaid,
      isDirectRefund,
      schoolName: o.schoolName,
      category: D.normalizeCategory(it.category),
      modelName: D.normalizeMoralText(it.modelName),
      cardName: D.normalizeMoralText(it.cardName),
      unitPrice: Number(it.unitPrice || 0),
      remPaid,
      remFree,
      remTotal,
      paidAmount: m.paidAmount,
      dueAmount: m.dueAmount,
      checked: true,
      rawQtyStr: String(remTotal),
      qtyErr: '',
      reason: '',
      reasonErr: '',
    };
    renderPreCancelModal();
  }

  function renderPreCancelModal() {
    const d = preCancelDraft;
    if (!d) return;
    const calc = calcPreCancelLiveAmount(d);
    const modalTitle = d.isDirectRefund ? '直接退款' : '取消办理';
    const paidParts = [
      `单价 ${fmtMoney(d.unitPrice)}/张`,
      `当前办理 ${fmtNum(d.remTotal)} 张`,
    ];

    const body = `
      <div class="drf-head-strip">
        <span class="drf-no">${esc(d.orderNo)}</span>
        <span class="tag tag-cyan">代理</span>
        <span>${esc(d.schoolName)}</span>
        ${statusTag(d.isUnpaid ? '待支付' : '待生产')}
        <span class="drf-paid">${d.isUnpaid ? '应付' : '实付'} <b>${fmtMoney(d.isUnpaid ? d.dueAmount : d.paidAmount)}</b></span>
      </div>

      <div class="drf-sec-row">
        <span class="drf-sec-title">${d.isDirectRefund ? '选择退款点评卡' : '选择取消点评卡'}</span>
      </div>

      <div class="drf-card-box ${d.checked ? 'checked' : ''}" id="drf-card-box">
        <input type="checkbox" class="drf-card-chk" id="drf-card-chk" ${d.checked ? 'checked' : ''}>
        <div class="drf-card-main">
          <div class="drf-card-title">${esc(d.category)} · ${esc(d.modelName)}（${esc(d.cardName)}）</div>
          <div class="drf-card-sub">${esc(paidParts.join(' · '))}</div>
        </div>
        <div class="drf-card-ctrl">
          <span class="drf-qty-lbl">${d.isDirectRefund ? '退卡张数' : '取消张数'}</span>
          <input type="text" inputmode="numeric" class="drf-qty-ipt ${d.qtyErr ? 'err' : ''}" id="drf-qty-input" value="${esc(d.rawQtyStr)}" ${d.checked ? '' : 'disabled'}>
          <span class="drf-qty-max">/ ${fmtNum(d.remTotal)} 张</span>
        </div>
        <span class="drf-live-amt" id="drf-live-amt">${fmtMoney(calc.refundAmt)}</span>
      </div>
      <div class="f-err" id="drf-qty-err" style="margin-top:4px">${esc(d.qtyErr || '')}</div>

      <div class="drf-note-row">
        <label class="drf-note-lbl" for="ag-cancel-reason">${d.isDirectRefund ? '退款说明：' : '取消说明：'}</label>
        <div class="drf-note-ctl">
          <input type="text" class="drf-note-ipt ${d.reasonErr ? 'err' : ''}" id="ag-cancel-reason" maxlength="100" value="${esc(d.reason)}" placeholder="${d.isDirectRefund ? '请输入退款说明' : '请输入取消说明'}">
          <div class="f-err" id="ag-cancel-err">${esc(d.reasonErr || '')}</div>
        </div>
      </div>
    `;

    const foot = `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" id="ag-cancel-ok-btn" ${(!d.checked || !calc.valid) ? 'disabled' : ''} data-act="doAgentCancel:${esc(d.orderNo)}">${d.isDirectRefund ? `确认退款 ${fmtMoney(calc.refundAmt)}` : '确认取消'}</button>
    `;
    openModal(modalTitle, body, foot, 'drf-dlg');
  }

  function executeAgentCancel(orderNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_ORDER_CANCEL')) return;
    if (!preCancelDraft || preCancelDraft.orderNo !== orderNo) return;

    const d = preCancelDraft;
    const reasonEl = document.getElementById('ag-cancel-reason');
    const qtyEl = document.getElementById('drf-qty-input');
    const chkEl = document.getElementById('drf-card-chk');
    if (chkEl) d.checked = chkEl.checked;
    if (qtyEl) d.rawQtyStr = qtyEl.value;
    if (reasonEl) d.reason = reasonEl.value;

    const freshSt = D.loadState();
    const o = freshSt.orders.find(x => x.orderNo === orderNo);
    if (!o) return;
    const stNorm = o.status === '待支付' ? '待下单' : o.status;
    if (stNorm === '已取消') {
      ST = freshSt;
      preCancelDraft = null;
      closeModal();
      render();
      return toast('该记录已取消', 'err');
    }
    if (['生产中', '已发货', '已收货'].includes(stNorm)) {
      const okBtn = document.getElementById('ag-cancel-ok-btn');
      if (okBtn) { okBtn.disabled = true; okBtn.classList.add('is-perm-disabled'); }
      return toast('已进入生产，无法取消，请提交退款申请', 'err');
    }
    if (d.initialStatus === '待下单' && stNorm === '待生产') {
      ST = freshSt;
      toast('该记录已付款进入待生产，取消将退回实付款项，请重新确认', 'err');
      showAgentCancelModal(orderNo);
      return;
    }
    const hasPendingRa = (freshSt.refundApplies || []).some(a => a.orderNo === orderNo && a.status === '待审核');
    if (hasPendingRa) {
      ST = freshSt;
      return toast('该记录存在待审核的退款申请，请先撤回或等待审核完结后再操作', 'err');
    }

    if (!d.checked) {
      return toast(d.isDirectRefund ? '请勾选需退款的点评卡' : '请勾选需取消的点评卡', 'err');
    }

    const it = o.items?.[0] || {};
    const liveRemPaid = Math.max(0, Number(it.paidQty || 0));
    const liveRemFree = Math.max(0, Number(it.freeQty || 0));
    const liveRemTotal = liveRemPaid + liveRemFree;
    if (liveRemTotal <= 0) {
      ST = freshSt;
      preCancelDraft = null;
      closeModal();
      render();
      return toast('该记录已取消', 'err');
    }

    d.qtyErr = '';
    d.reasonErr = '';
    const rawQty = String(d.rawQtyStr ?? '').trim();
    const parsedNum = Number(rawQty);
    if (liveRemTotal < d.remTotal && Number.isFinite(parsedNum) && parsedNum > liveRemTotal) {
      d.remPaid = liveRemPaid;
      d.remFree = liveRemFree;
      d.remTotal = liveRemTotal;
      d.paidAmount = o.walletPaid ? Number((liveRemPaid * Number(it.unitPrice || 0)).toFixed(2)) : 0;
      d.qtyErr = `剩余可操作张数已变更为 ${liveRemTotal} 张，请重新核对`;
      ST = freshSt;
      renderPreCancelModal();
      return;
    }
    const hubCheck = window.ZXHMoralCrossHub?.validateRawPositiveInt
      ? window.ZXHMoralCrossHub.validateRawPositiveInt(rawQty, 1, liveRemTotal, d.isDirectRefund ? '退卡张数' : '取消张数')
      : { ok: /^[1-9]\d*$/.test(rawQty) && parsedNum >= 1 && parsedNum <= liveRemTotal, value: parsedNum };
    if (!hubCheck.ok) {
      d.remPaid = liveRemPaid;
      d.remFree = liveRemFree;
      d.remTotal = liveRemTotal;
      d.qtyErr = `请输入 1 至 ${liveRemTotal} 的正整数`;
      renderPreCancelModal();
      return;
    }

    const reason = String(d.reason || '').trim();
    const noteName = d.isDirectRefund ? '退款说明' : '取消说明';
    if (!reason) {
      d.reasonErr = `请填写${noteName}`;
      renderPreCancelModal();
      document.getElementById('ag-cancel-reason')?.focus();
      return;
    }
    if (reason.length > 100) {
      d.reasonErr = `${noteName}限 100 字`;
      renderPreCancelModal();
      document.getElementById('ag-cancel-reason')?.focus();
      return;
    }

    const opQty = hubCheck.value;
    const cutPaid = Math.min(opQty, liveRemPaid);
    const cutFree = Math.max(0, opQty - cutPaid);
    const unitP = Number(it.unitPrice || 0);
    const isWaitProdPaid = (stNorm === '待生产' && o.walletPaid);
    const refundAmt = isWaitProdPaid ? Number((cutPaid * unitP).toFixed(2)) : 0;
    const afterPaid = liveRemPaid - cutPaid;
    const afterFree = liveRemFree - cutFree;
    const afterTotal = afterPaid + afterFree;
    const isFullClose = afterTotal === 0;

    const ctx = getIdentityContext();
    const t = D.nowStr();
    const cat = D.normalizeCategory(it.category);

    // 实时扣减有效办理张数
    it.paidQty = afterTotal;
    it.freeQty = 0;
    if (stNorm === '待下单') {
      it.preProdCancelQty = Number(it.preProdCancelQty || 0) + opQty;
    }

    let createdRefundNo = '';
    if (isWaitProdPaid) {
      it.preProdRefundQty = Number(it.preProdRefundQty || 0) + opQty;
      it.preProdRefundAmount = Number((Number(it.preProdRefundAmount || 0) + refundAmt).toFixed(2));
      createdRefundNo = D.genNo('MCR', 8);
      const walletTxNo = refundAmt > 0 ? D.genNo('WL', 8) : '';
      freshSt.refunds.unshift({
        refundNo: createdRefundNo,
        applyNo: '',
        orderNo: o.orderNo,
        payBatchNo: o.payBatchNo || '',
        batchNo: '',
        schoolId: o.schoolId,
        schoolName: o.schoolName,
        categories: [cat],
        refundQty: opQty,
        refundAmount: refundAmt,
        channel: '代理商预充值钱包',
        walletTxNo,
        refundType: '代理商取消退款',
        countingRule: '剔除统计计数',
        preProdDeducted: true,
        status: '退款成功',
        operator: ctx.operatorDisplay,
        createdAt: t,
        okAt: t,
        reason,
        items: [{
          category: cat,
          modelName: D.normalizeMoralText(it.modelName),
          cardName: D.normalizeMoralText(it.cardName),
          unitPrice: unitP,
          qty: opQty,
          paidQty: cutPaid,
          freeQty: cutFree,
        }],
      });
      if (refundAmt > 0) {
        freshSt.walletTxns.push({
          txNo: walletTxNo,
          type: '退款退回',
          bizType: '点评卡退款',
          method: '未生产取消/退卡退回预充值钱包',
          amount: refundAmt,
          time: t,
          payBatchNo: o.payBatchNo || '',
          orderNo: o.orderNo,
          refundNo: createdRefundNo,
          refNo: createdRefundNo,
          schoolName: o.schoolName,
          summary: `代理商取消退款退回钱包 · ${o.schoolName}（${o.orderNo}，退卡 ${opQty} 张${isFullClose ? ' · 全额退完关单' : ` · 剩余 ${afterTotal} 张`}）`,
          operator: ctx.operatorDisplay,
        });
      }
    }

    if (isFullClose) {
      o.status = '已取消';
      o.cancelActor = 'AGENT';
      o.cancelTime = t;
      o.cancelReason = reason;
      o.excludedFromStats = true;
    }

    const siblingActive = o.payBatchNo
      ? (freshSt.orders || []).some(x => x.payBatchNo === o.payBatchNo && x.status !== '已取消')
      : true;
    if (o.payBatchNo && !siblingActive) {
      releaseBatchSoftClaim(o.payBatchNo);
    }

    D.saveState(freshSt);
    ST = freshSt;
    const logType = d.isDirectRefund ? '直接退款' : '取消办理';
    D.pushAgentOpLog(
      logType,
      o.orderNo,
      `${isFullClose ? '整单' : '部分'}${d.isDirectRefund ? '退卡退款' : '取消办理'}：学校=${o.schoolName}；款式=${it.modelName}（${it.cardName}）；本次${d.isDirectRefund ? '退卡' : '取消'}=${opQty}张；剩余有效=${afterTotal}张（状态=${isFullClose ? '已取消' : (stNorm === '待下单' ? '待支付' : stNorm)}）${createdRefundNo ? `；退款单=${createdRefundNo}` : ''}${refundAmt > 0 ? `；退回预充值钱包=${fmtMoney(refundAmt)}` : ''}；说明=${reason}`,
      ctx.operatorDisplay
    );
    preCancelDraft = null;
    closeModal();
    render();
    if (d.isDirectRefund) {
      toast(`${isFullClose ? `办理记录 ${o.orderNo} 已全部退完转为「已取消」` : `已部分退卡 ${opQty} 张（剩余有效 ${afterTotal} 张）`}，${fmtMoney(refundAmt)} 已退回预充值钱包`, 'ok');
    } else {
      toast(`${isFullClose ? `已取消办理记录 ${o.orderNo}${!siblingActive && o.payBatchNo ? `（批次 ${o.payBatchNo} 已同步变为已取消）` : ''}` : `已部分取消 ${opQty} 张（剩余有效 ${afterTotal} 张）`}`, 'ok');
    }
  }

  let refundDraft = null;

  function calcRefundDraftTotals() {
    if (!refundDraft) return { qty: 0, paidQty: 0, freeQty: 0, amount: 0 };
    let qty = 0, paidQty = 0, freeQty = 0, amount = 0;
    refundDraft.entries.forEach(en => {
      if (en.refundable > 0 && en.checked && en.selQty > 0) {
        const pPart = Math.min(en.selQty, en.remPaid);
        const fPart = Math.max(0, en.selQty - pPart);
        en.selPaidQty = pPart;
        en.selFreeQty = fPart;
        qty += en.selQty;
        paidQty += pPart;
        freeQty += fPart;
        amount += pPart * en.unitPrice;
      } else {
        en.selPaidQty = 0;
        en.selFreeQty = 0;
      }
    });
    return { qty, paidQty, freeQty, amount: Number(amount.toFixed(2)) };
  }

  function refreshRefundDraftDom() {
    if (!refundDraft) return;
    const { qty, paidQty, freeQty, amount } = calcRefundDraftTotals();
    const sumEl = document.getElementById('ag-rf-sum');
    const okBtn = document.getElementById('ag-rf-ok');
    if (sumEl) {
      sumEl.innerHTML = qty > 0
        ? `已选 <b>${fmtNum(qty)}</b> 张 · 申请退回钱包 <b style="color:var(--color-primary)">${fmtMoney(amount)}</b>`
        : '请勾选需申请退款的点评卡定制项';
    }
    if (okBtn) {
      okBtn.textContent = qty > 0 ? `提交申请（${fmtMoney(amount)}）` : '提交退款申请';
      okBtn.disabled = qty <= 0;
    }
    refundDraft.entries.forEach((en, idx) => {
      const subEl = document.getElementById(`ag-rf-sub-${idx}`);
      if (subEl && en.refundable > 0) {
        subEl.textContent = fmtMoney(en.checked ? Number(en.selPaidQty || 0) * en.unitPrice : 0);
      }
    });
  }

  function getItemRefundableTotalQty(orderNo, it) {
    const total = Number(it.paidQty || 0) + Number(it.freeQty || 0);
    const refunded = Number(it.refundQty || 0);
    const pending = getItemPendingApplyQty(orderNo, it.itemId);
    return Math.max(0, total - refunded - pending);
  }

  function openApplyRefundModal(orderNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_REFUND_APPLY')) return;
    ST = D.loadState();
    const o = ST.orders.find(x => x.orderNo === orderNo);
    if (!o) return;
    if (o.status === '已收货') return toast('该批次已收货，无法新申请退款', 'err');
    const gate = getOrderApplyRefundGate(o);
    if (!gate.ok) return toast(gate.reason || '当前记录暂不支持发起退款申请', 'err');
    const m = calcOrderMetrics(o);
    refundDraft = {
      orderNo: o.orderNo,
      reason: '',
      entries: (o.items || []).map(it => {
        const pending = getItemPendingApplyQty(o.orderNo, it.itemId);
        const remPaid = getItemRefundablePaidQty(o.orderNo, it);
        const refundable = getItemRefundableTotalQty(o.orderNo, it);
        const initPaid = Math.min(refundable, remPaid);
        const initFree = Math.max(0, refundable - initPaid);
        return {
          itemId: it.itemId,
          category: D.normalizeCategory(it.category),
          modelName: D.normalizeMoralText(it.modelName),
          cardName: D.normalizeMoralText(it.cardName),
          freeQty: Number(it.freeQty || 0),
          paidQty: Number(it.paidQty || 0),
          refundedQty: Number(it.refundQty || 0),
          pendingQty: pending,
          remPaid,
          refundable,
          unitPrice: Number(it.unitPrice || 0),
          checked: refundable > 0,
          selQty: refundable,
          selPaidQty: initPaid,
          selFreeQty: initFree,
          rawQtyStr: String(refundable),
          qtyErr: '',
        };
      }),
    };
    renderApplyRefundModal(o, m);
  }

  function renderApplyRefundModal(o, m) {
    if (!refundDraft) return;
    const ctx = getIdentityContext();
    const walletLabel = `${ctx.agentInfo?.customerName || ST.agentName}钱包`;
    const itemsHtml = refundDraft.entries.map((en, idx) => {
      const ok = en.refundable > 0;
      let why = '';
      if (!ok) {
        if (en.pendingQty > 0) why = `在审锁定中（${en.pendingQty} 张）`;
        else why = '已全额退完';
      }
      return `<div style="padding:10px 12px;border:1px solid var(--color-border);border-radius:6px;margin-bottom:8px;background:${ok ? '#fff' : '#f7f8fa'};opacity:${ok ? '1' : '.72'}">
        <div style="display:flex;align-items:center;gap:10px">
          <input type="checkbox" data-ag-rf-chk="${idx}" ${ok && en.checked ? 'checked' : ''} ${ok ? '' : 'disabled'} style="width:16px;height:16px;accent-color:var(--color-primary)">
          <div style="flex:1;min-width:0">
            <div style="font-size:13px;font-weight:600;color:var(--color-text-primary)">${esc(en.category)} · ${esc(en.modelName)}（${esc(en.cardName)}）</div>
            <div style="font-size:12px;color:var(--color-text-muted);margin-top:2px">
              渠道单价 ${fmtMoney(en.unitPrice)}/张 · 办理 ${fmtNum(en.paidQty + en.freeQty)} 张 · 已退 ${fmtNum(en.refundedQty)} 张 · 在审锁定 ${fmtNum(en.pendingQty)} 张 · <b>当前剩余可退 ${fmtNum(en.refundable)} 张</b>
            </div>
          </div>
          ${ok ? `
            <div style="display:flex;align-items:center;gap:6px">
              <span style="font-size:12px;color:var(--color-text-secondary)">退款张数</span>
              <input type="text" inputmode="numeric" class="ipt ${en.qtyErr ? 'err' : ''}" data-ag-rf-qty="${idx}" value="${esc(en.rawQtyStr ?? en.selQty)}" style="width:92px;height:30px;text-align:center">
              <span style="font-size:12px;color:var(--color-text-muted)">/ ${fmtNum(en.refundable)} 张</span>
            </div>
            <b id="ag-rf-sub-${idx}" style="min-width:76px;text-align:right;color:var(--color-primary)">${fmtMoney((en.checked ? Number(en.selPaidQty || 0) : 0) * en.unitPrice)}</b>
          ` : `<span class="tag tag-gray">${esc(why)}</span>`}
        </div>
        ${en.qtyErr ? `<div class="f-err" style="margin-top:4px;padding-left:26px">${esc(en.qtyErr)}</div>` : ''}
      </div>`;
    }).join('');

    const body = `
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:2px 0 12px;border-bottom:1px dashed var(--color-border);margin-bottom:12px">
        <span class="mono" style="font-weight:600">${esc(o.orderNo)}</span>
        <b>${esc(o.schoolName)}</b>
        ${statusTag(o.status)}
        <span style="margin-left:auto;color:var(--color-text-primary)">原实付 <b>${fmtMoney(m.paidAmount)}</b> · 退回账户：<b>${esc(walletLabel)}</b></span>
      </div>
      <div style="margin-bottom:10px;padding:8px 12px;background:#fff7e6;border:1px solid #ffd591;border-radius:6px;font-size:12.5px;color:#ad6800">售后退款申请通过后仅退回款项，不自动作废已制成的实体点评卡。</div>
      <div class="sec-hd" style="margin-top:0"><span>选择申请退款点评卡</span></div>
      ${itemsHtml}
      <div class="f-row" style="margin-top:12px;margin-bottom:0">
        <label class="req">退款原因：</label>
        <div class="f-ctl">
          <textarea class="ipt" id="ag-rf-reason" rows="2" style="width:100%" maxlength="100" placeholder="请输入退款原因">${esc(refundDraft.reason || '')}</textarea>
          <div class="f-err" id="ag-rf-err"></div>
        </div>
      </div>
    `;
    const { qty } = calcRefundDraftTotals();
    const foot = `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" id="ag-rf-ok" data-act="submitApplyRefund" ${qty <= 0 ? 'disabled' : ''}>确认</button>
    `;
    openModal('提交退款申请', body, foot);
  }

  function submitApplyRefund(triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_REFUND_APPLY')) return;
    if (!refundDraft) return;
    const input = document.getElementById('ag-rf-reason');
    refundDraft.reason = (input?.value || '').trim();

    const freshSt = D.loadState();
    const o = freshSt.orders.find(x => x.orderNo === refundDraft.orderNo);
    if (!o) return;
    if (o.status === '已收货') {
      ST = freshSt;
      closeModal();
      render();
      return toast('该批次已收货，无法新申请退款', 'err');
    }

    let hasQtyErr = false;
    let checkedCnt = 0;
    refundDraft.entries.forEach(en => {
      en.qtyErr = '';
      if (!en.checked || en.refundable <= 0) return;
      checkedCnt++;
      const liveIt = (o.items || []).find(i => i.itemId === en.itemId) || {};
      const livePending = (freshSt.refundApplies || [])
        .filter(a => a.orderNo === o.orderNo && a.itemId === en.itemId && a.status === '待审核')
        .reduce((s, a) => s + Number(a.applyQty || 0), 0);
      const liveMax = Math.max(0, (Number(liveIt.paidQty || 0) + Number(liveIt.freeQty || 0)) - Number(liveIt.refundQty || 0) - livePending);
      const liveRemPaid = Math.max(0, Number(liveIt.paidQty || 0) - Number(liveIt.refundQty || 0) - livePending);
      en.remPaid = liveRemPaid;

      const rawStr = String(en.rawQtyStr ?? en.selQty).trim();
      const numVal = Number(rawStr);
      if (liveMax < en.refundable && Number.isFinite(numVal) && numVal > liveMax) {
        en.refundable = liveMax;
        en.pendingQty = livePending;
        en.refundedQty = Number(liveIt.refundQty || 0);
        en.qtyErr = `可退张数已变化，当前最多可退 ${liveMax} 张`;
        hasQtyErr = true;
      } else if (!/^\d+$/.test(rawStr) || numVal < 1 || numVal > liveMax) {
        en.refundable = liveMax;
        en.qtyErr = liveMax > 0 ? `请输入1至${liveMax}的整数` : '当前最多可退 0 张';
        hasQtyErr = true;
      } else {
        en.selQty = numVal;
      }
    });

    if (hasQtyErr) {
      ST = freshSt;
      renderApplyRefundModal(o, calcOrderMetrics(o));
      return;
    }
    if (checkedCnt <= 0) return toast('请至少选择 1 项可退付费点评卡', 'err');

    const reason = refundDraft.reason;
    if (!reason) {
      const err = document.getElementById('ag-rf-err');
      if (err) err.textContent = '请填写退款原因';
      if (input) { input.classList.add('err'); input.focus(); }
      return;
    }
    if (reason.length > 100) {
      const err = document.getElementById('ag-rf-err');
      if (err) err.textContent = '退款原因限 100 字';
      if (input) { input.classList.add('err'); input.focus(); }
      return;
    }

    const ctx = getIdentityContext();
    const t = D.nowStr();
    const createdNos = [];
    refundDraft.entries.forEach(en => {
      if (en.refundable > 0 && en.checked && en.selQty > 0) {
        const applyNo = D.genNo('MCA', 8);
        const paidPart = Math.min(en.selQty, Number(en.remPaid || 0));
        const amt = Number((paidPart * en.unitPrice).toFixed(2));
        freshSt.refundApplies.unshift({
          applyNo,
          orderNo: o.orderNo,
          batchNo: o.batchNo || '',
          itemId: en.itemId,
          schoolId: o.schoolId,
          schoolName: o.schoolName,
          agentId: ctx.agentId,
          category: en.category,
          modelName: en.modelName,
          cardName: en.cardName,
          applyQty: en.selQty,
          unitPrice: en.unitPrice,
          refundAmount: amt,
          reason,
          status: '待审核',
          applicantId: ctx.memberKey,
          applicantName: ctx.memberName,
          applicant: ctx.operatorDisplay,
          applyTime: t,
          auditor: '',
          auditTime: '',
          auditRemark: '',
          refundNo: '',
        });
        createdNos.push(applyNo);
      }
    });

    D.saveState(freshSt);
    ST = freshSt;
    D.pushAgentOpLog('申请退款', createdNos.join('、'), `办理记录：${o.orderNo}；学校：${o.schoolName}；退款说明：${reason}`, ctx.operatorDisplay);
    refundDraft = null;
    closeModal();
    render();
    toast(`退款申请 ${createdNos[0]} 已提交，等待平台运营审核`, 'ok');
  }

  function withdrawRefundApply(applyNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_REFUND_WITHDRAW')) return;
    const freshSt = D.loadState();
    ST = freshSt;
    const r = (freshSt.refundApplies || []).find(x => x.applyNo === applyNo);
    if (!r) return toast('未找到申请', 'err');
    if (r.status !== '待审核') {
      render();
      if (document.getElementById('mc-drawer-root')?.innerHTML) showRefundApplyDrawer(applyNo);
      return toast('申请已处理', 'err');
    }
    const ord = (freshSt.orders || []).find(o => o.orderNo === r.orderNo);
    const isReceived = Boolean(ord && ord.status === '已收货');
    const promptText = isReceived
      ? '当前订单已收货，撤回后将无法再次提交退款申请，确认撤回吗？'
      : '确认撤回该退款申请吗？';
    const body = `
      ${isReceived ? `<div class="warn-banner" style="margin-bottom:12px"><div><b>${esc(promptText)}</b></div></div>` : `<p style="font-size:13.5px;line-height:1.65;margin-bottom:12px">${esc(promptText)}</p>`}
      ${kvRow('申请编号', `<span class="mono">${esc(r.applyNo)}</span>`)}
      ${kvRow('办理编号', `<span class="mono">${esc(r.orderNo)}</span>（订单状态：${statusTag(ord?.status || '--')}）`)}
      ${kvRow('申请退款', `${fmtNum(r.applyQty)} 张 · ${fmtMoney(r.refundAmount)}`)}
    `;
    openModal('撤回退款申请', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn ${isReceived ? 'danger' : 'pri'}" data-act="doWithdrawRefundApply:${esc(applyNo)}">确认</button>
    `, 'sm');
  }

  function executeWithdrawRefundApply(applyNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_REFUND_WITHDRAW')) return;
    const freshSt = D.loadState();
    const r = (freshSt.refundApplies || []).find(x => x.applyNo === applyNo);
    if (!r || r.status !== '待审核') {
      ST = freshSt;
      closeModal();
      render();
      if (r && document.getElementById('mc-drawer-root')?.innerHTML) showRefundApplyDrawer(applyNo);
      return toast('申请已处理', 'err');
    }
    const ord = (freshSt.orders || []).find(o => o.orderNo === r.orderNo);
    const isReceived = Boolean(ord && ord.status === '已收货');
    const ctx = getIdentityContext();
    r.status = '已撤回';
    r.withdrawTime = D.nowStr();
    D.saveState(freshSt);
    ST = freshSt;
    D.pushAgentOpLog('撤回退款申请', applyNo, `办理记录：${r.orderNo}；学校：${r.schoolName}；撤回金额：${fmtMoney(r.refundAmount)}${isReceived ? '（订单已收货，撤回后不可再提）' : ''}`, ctx.operatorDisplay);
    closeModal();
    closeDrawer();
    render();
    toast(`已撤回退款申请 ${applyNo}`, 'ok');
  }

  /* =========================================================================
   * 核心弹窗 5：明细导出（1:1 对齐运营后台双 Sheet Excel + 双矢量 PDF 制作包 .zip） & 发货
   * ========================================================================= */
  const CRC_TBL = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TBL[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function buildZipBytes(files) {
    const enc = new TextEncoder();
    const parts = [], centrals = [];
    let offset = 0;
    for (const f of files) {
      const nameB = enc.encode(f.name);
      const dataB = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(dataB);
      const lh = new Uint8Array(30 + nameB.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, dataB.length, true); lv.setUint32(22, dataB.length, true);
      lv.setUint16(26, nameB.length, true);
      lh.set(nameB, 30);
      parts.push(lh, dataB);

      const ch = new Uint8Array(46 + nameB.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, dataB.length, true); cv.setUint32(24, dataB.length, true);
      cv.setUint16(28, nameB.length, true); cv.setUint32(42, offset, true);
      ch.set(nameB, 46);
      centrals.push(ch);
      offset += lh.length + dataB.length;
    }
    const cdSize = centrals.reduce((s, b) => s + b.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
    const out = new Uint8Array(offset + cdSize + 22);
    let pos = 0;
    for (const p of [...parts, ...centrals, eocd]) { out.set(p, pos); pos += p.length; }
    return out;
  }

  function buildMultiSheetXlsxBytes(sheetsInput) {
    const sheets = (sheetsInput && sheetsInput.length ? sheetsInput : [{ name: 'Sheet1', headers: ['说明'], rows: [] }]);
    const xmlEsc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const colLetter = i => {
      let n = i, s = '';
      while (n >= 0) {
        s = String.fromCharCode(65 + (n % 26)) + s;
        n = Math.floor(n / 26) - 1;
      }
      return s;
    };
    const cellXml = (r, c, v, sIdx) => {
      const ref = `${colLetter(c)}${r}`;
      const stAttr = sIdx != null ? ` s="${sIdx}"` : '';
      if (typeof v === 'number' && Number.isFinite(v)) {
        return `<c r="${ref}"${stAttr}><v>${v}</v></c>`;
      }
      return `<c r="${ref}"${stAttr} t="inlineStr"><is><t>${xmlEsc(v)}</t></is></c>`;
    };

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="11"/><color rgb="FF1F2937"/><name val="微软雅黑"/></font>
    <font><b/><sz val="13"/><color rgb="FF111827"/><name val="微软雅黑"/></font>
    <font><b/><sz val="11"/><color rgb="FF1F2937"/><name val="微软雅黑"/></font>
    <font><sz val="10.5"/><color rgb="FF4B5563"/><name val="微软雅黑"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF2F5FA"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD9E0EC"/></left>
      <right style="thin"><color rgb="FFD9E0EC"/></right>
      <top style="thin"><color rgb="FFD9E0EC"/></top>
      <bottom style="thin"><color rgb="FFD9E0EC"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

    const files = [];
    const sheetEntries = [];
    const wbRelEntries = [`<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`];
    const overrideEntries = [
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`,
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`,
    ];

    sheets.forEach((sh, idx) => {
      const n = idx + 1;
      const safeName = String(sh.name || `Sheet${n}`).replace(/[\\/?*[\]:]/g, '').slice(0, 28) || `Sheet${n}`;
      const headers = sh.headers || [];
      const colCnt = Math.max(1, headers.length);
      const lastCol = colLetter(colCnt - 1);
      const titleRows = sh.titleRows || [];
      const dataRows = sh.rows || [];
      const merges = [];
      const xmlRows = [];
      let rNo = 1;

      titleRows.forEach(tr => {
        const text = typeof tr === 'string' ? tr : tr.text;
        const stIdx = (typeof tr === 'object' && tr.style != null) ? tr.style : 1;
        const ht = (typeof tr === 'object' && tr.height) ? tr.height : 24;
        const cells = [];
        for (let c = 0; c < colCnt; c++) cells.push(cellXml(rNo, c, c === 0 ? text : '', stIdx));
        xmlRows.push(`<row r="${rNo}" ht="${ht}" customHeight="1">${cells.join('')}</row>`);
        if (colCnt > 1) merges.push(`<mergeCell ref="A${rNo}:${lastCol}${rNo}"/>`);
        rNo++;
      });

      xmlRows.push(`<row r="${rNo}" ht="24" customHeight="1">${headers.map((h, i) => cellXml(rNo, i, h, 2)).join('')}</row>`);
      rNo++;

      if (dataRows.length) {
        dataRows.forEach(row => {
          xmlRows.push(`<row r="${rNo}" ht="21" customHeight="1">${headers.map((_, cIdx) => cellXml(rNo, cIdx, row[cIdx] ?? '', 3)).join('')}</row>`);
          rNo++;
        });
      } else if (sh.emptyText) {
        const cells = [];
        for (let c = 0; c < colCnt; c++) cells.push(cellXml(rNo, c, c === 0 ? sh.emptyText : '', 4));
        xmlRows.push(`<row r="${rNo}" ht="24" customHeight="1">${cells.join('')}</row>`);
        if (colCnt > 1) merges.push(`<mergeCell ref="A${rNo}:${lastCol}${rNo}"/>`);
        rNo++;
      }

      const widths = headers.map((h, cIdx) => {
        if (sh.widths && sh.widths[cIdx]) return sh.widths[cIdx];
        let maxLen = String(h || '').length * 2;
        dataRows.slice(0, 100).forEach(r => {
          const s = String(r[cIdx] ?? '');
          let w = 0;
          for (let i = 0; i < s.length; i++) w += s.charCodeAt(i) > 127 ? 2.1 : 1.1;
          if (w > maxLen) maxLen = w;
        });
        return Math.min(44, Math.max(11, Math.ceil(maxLen + 4)));
      });
      const colsXml = `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;
      const mergeXml = merges.length ? `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>` : '';

      const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${colsXml}<sheetData>${xmlRows.join('')}</sheetData>${mergeXml}</worksheet>`;
      files.push({ name: `xl/worksheets/sheet${n}.xml`, data: sheetXml });
      sheetEntries.push(`<sheet name="${xmlEsc(safeName)}" sheetId="${n}" r:id="rId${n}"/>`);
      wbRelEntries.push(`<Relationship Id="rId${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n}.xml"/>`);
      overrideEntries.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    });

    const wbXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetEntries.join('')}</sheets></workbook>`;
    const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wbRelEntries.join('')}</Relationships>`;
    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
    const ctXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrideEntries.join('')}</Types>`;

    return buildZipBytes([
      { name: '[Content_Types].xml', data: ctXml },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: wbXml },
      { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
      { name: 'xl/styles.xml', data: stylesXml },
      ...files,
    ]);
  }

  function buildSimpleXlsxBytes(sheetTitle, headers, rows) {
    return buildMultiSheetXlsxBytes([{
      name: sheetTitle,
      titleRows: [{ text: sheetTitle, style: 1, height: 28 }],
      headers,
      rows,
    }]);
  }

  function buildCardVectorPdfBytes(batchNo, categoryCode = 'CARD') {
    const label = categoryCode === 'RFID' ? 'RFID Smart Moral Points Card (13.56MHz + Print)' : 'QR Code Moral Points Card (Standard Print)';
    const content = `BT /F1 12 Tf 24 130 Td (${label}) Tj 0 -22 Td (Spec: 85.5mm x 54mm | Front + Back Composite Print Vector) Tj 0 -22 Td (Batch: ${batchNo}) Tj ET`;
    const pdf = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 260]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${content.length}>>stream\n${content}\nendstream\nendobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\nxref\n0 6\n0000000000 65535 f \ntrailer<</Size 6/Root 1 0 R>>\nstartxref\n9\n%%EOF`;
    return new TextEncoder().encode(pdf);
  }

  function downloadBlob(bytes, fileName, mime) {
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 500);
  }

  function resolveBatchVectorPdfNames(b) {
    const sc = ST.schools.find(s => s.id === b.schoolId) || { name: b.schoolName };
    const cfg = D.getSchoolPkgConfig(sc);
    const pkgs = cfg.packages || [];
    const rfidPkg = pkgs.find(p => p.category === 'RFID点评卡' || String(p.name || '').includes('RFID'));
    const qrPkg = pkgs.find(p => p.category === '二维码点评卡' || String(p.name || '').includes('二维码'));
    let rfidPdfName = rfidPkg?.files?.vector?.name || `${b.schoolName}_RFID标准点评卡_正反面矢量版式_85.5x54mm.pdf`;
    let qrPdfName = qrPkg?.files?.vector?.name || `${b.schoolName}_二维码标准点评卡_正反面矢量版式_85.5x54mm.pdf`;
    if (rfidPdfName === qrPdfName) qrPdfName = `二维码_${qrPdfName}`;
    return { rfidPdfName, qrPdfName };
  }

  function ensurePkgCache(batchNo, regen = false) {
    const b = buildStatBatches().find(x => x.batchNo === batchNo);
    if (!b) return null;
    ST.pkgExportCache ||= {};
    if (!ST.pkgExportCache[batchNo] || regen) {
      const exp = new Date(Date.now() + 7 * 86400 * 1000);
      const pad = n => String(n).padStart(2, '0');
      ST.pkgExportCache[batchNo] = {
        batchNo,
        schoolName: b.schoolName,
        expireAt: `${exp.getFullYear()}-${pad(exp.getMonth() + 1)}-${pad(exp.getDate())} ${pad(exp.getHours())}:${pad(exp.getMinutes())}`,
        totalQty: b.totalQty,
        itemCount: b.itemCount,
        fileName: `${batchNo}_【${b.schoolName}】德育点评卡制作包.zip`,
        sizeText: '3.24 MB',
      };
      D.saveState(ST);
    }
    return { cache: ST.pkgExportCache[batchNo], batch: b };
  }

  function showExportPkgModal(batchNo, regen = false, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_STAT_EXPORT')) return;
    const res = ensurePkgCache(batchNo, regen);
    if (!res) return toast('未找到该批次', 'err');
    const { cache, batch } = res;
    if (regen) {
      D.pushAgentOpLog('明细导出', batch.batchNo, `重新生成制卡包：学校=${batch.schoolName}；文件=${cache.fileName}；总张数=${batch.totalQty}张（二维码在前/RFID在后，逐卡展开含19位卡号与二维码地址）`);
      toast('已重新生成最新制作包', 'ok');
    }
    const body = `
      <div class="mpk-banner">
        <div>
          <b>本批次制作包已生成</b>
          <span>文件保留至 ${esc(cache.expireAt)}；固定卡片规格：85.5mm × 54mm（含逐卡展开卡号与二维码地址 Excel + 正反双面矢量 PDF）</span>
        </div>
      </div>
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="mc-tbl" style="min-width:600px">
          <thead><tr><th>文件名称</th><th>定制项数 / 制作总张数</th><th>预计大小</th><th>操作</th></tr></thead>
          <tbody>
            <tr>
              <td><b>${esc(cache.fileName)}</b></td>
              <td>${cache.itemCount} 项 · 共 ${fmtNum(cache.totalQty)} 张</td>
              <td>${esc(cache.sizeText)}</td>
              <td><button type="button" class="btn pri sm" data-act="downloadPkgZip:${esc(batchNo)}">下载</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
    const foot = `
      <button type="button" class="btn" data-act="regenPkgZip:${esc(batchNo)}">重新生成制作包</button>
      <button type="button" class="btn" data-act="closeModal">关闭</button>
    `;
    openModal('明细导出', body, foot);
  }

  function triggerBatchZipDownload(batchNo) {
    if (!hasPerm('MC_STAT_EXPORT')) return toast('权限已变更，请重新查看', 'err');
    const res = ensurePkgCache(batchNo, false);
    if (!res) return;
    const { cache, batch } = res;
    const headers = ['学校名称', '点评卡名称', '款式', '一级维度', '二级维度', '点评项', '面值', '卡号', '二维码地址'];
    const widths = [18, 20, 20, 14, 16, 22, 10, 24, 38];
    const qrRows = [], rfidRows = [];
    const qrOrders = new Set(), rfidOrders = new Set();

    const sortedBatchOrders = [...(batch.orders || [])].sort((a, b) => {
      const ca = moralCatRank(a.items?.[0]?.category);
      const cb = moralCatRank(b.items?.[0]?.category);
      return (ca - cb) || String(a.orderNo || '').localeCompare(String(b.orderNo || ''));
    });

    sortedBatchOrders.forEach(o => {
      if (!o || o.excludedFromStats) return;
      const cards = buildOrderCards(o);
      cards.forEach(c => {
        const isRfid = isRfidCat(c.category);
        const dimParts = String(c.dimension || '--').split(/[-－/]/);
        const dim1 = (dimParts[0] || '--').trim();
        const dim2 = (dimParts.slice(1).join('-') || '--').trim();
        const qrUrl = `https://qr.zhixiaohui.com/mc/${c.cardNo}`;
        const row = [
          batch.schoolName,
          c.cardName,
          c.modelName,
          dim1,
          dim2,
          c.evalItem || '--',
          Number(fmtFaceScore(c.growthScore)),
          c.cardNo,
          qrUrl,
        ];
        if (isRfid) {
          rfidRows.push(row);
          rfidOrders.add(o.orderNo);
        } else {
          qrRows.push(row);
          qrOrders.add(o.orderNo);
        }
      });
    });

    const makeTitleRows = (catLabel, orderCnt, cardQty) => [
      { text: `${batch.schoolName}制卡明细导出（单卡逐行含卡号与二维码地址）`, style: 1, height: 26 },
      { text: `订单批次号:${batch.batchNo} | 产品类别:${catLabel} | 关联记录:${orderCnt}笔 | 制作总张数:${cardQty}张`, style: 4, height: 22 },
    ];

    // 严格按「二维码点评卡」Sheet 在前、「RFID点评卡」Sheet 在后
    const xlsxBytes = buildMultiSheetXlsxBytes([
      {
        name: '二维码点评卡',
        headers,
        widths,
        rows: qrRows,
        titleRows: makeTitleRows('二维码点评卡', qrOrders.size, qrRows.length),
        emptyText: '本批次暂无二维码点评卡定制记录',
      },
      {
        name: 'RFID点评卡',
        headers,
        widths,
        rows: rfidRows,
        titleRows: makeTitleRows('RFID点评卡', rfidOrders.size, rfidRows.length),
        emptyText: '本批次暂无RFID点评卡定制记录',
      },
    ]);
    const { rfidPdfName, qrPdfName } = resolveBatchVectorPdfNames(batch);
    const zipBytes = buildZipBytes([
      { name: `${batch.schoolName}_德育点评卡制作明细.xlsx`, data: xlsxBytes },
      { name: qrPdfName, data: buildCardVectorPdfBytes(batch.batchNo, 'QR') },
      { name: rfidPdfName, data: buildCardVectorPdfBytes(batch.batchNo, 'RFID') },
    ]);
    downloadBlob(zipBytes, cache.fileName, 'application/zip');
    D.pushAgentOpLog('明细导出', batch.batchNo, `下载制卡包 ${cache.fileName}：学校=${batch.schoolName}；总张数=${qrRows.length + rfidRows.length}张（二维码点评卡 ${qrRows.length}张 / RFID点评卡 ${rfidRows.length}张，逐卡展开含19位卡号与二维码地址）`);
    toast(`正在下载 ${cache.fileName}`, 'ok');
  }

  function showShipModal(batchNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_STAT_SHIP')) return;
    ST = D.loadState();
    const b = buildStatBatches().find(x => x.batchNo === batchNo);
    if (!b) return;
    if (b.status === '已发货' || b.status === '已收货') {
      render();
      return toast(`该批次已发货（运单号：${b.trackingNo || '--'}）`, 'err');
    }
    if (b.status !== '生产中') return;
    const body = `
      <div class="f-row">
        <label class="req">承运商：</label>
        <div class="f-ctl">
          <select class="sel" id="sh-carrier" style="max-width:300px;width:100%">
            ${D.CARRIERS.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="f-row" style="margin-bottom:4px">
        <label class="req">运单号：</label>
        <div class="f-ctl">
          <input class="ipt" id="sh-tn" maxlength="40" style="max-width:300px;width:100%" placeholder="请输入 6～40 位字母或数字运单号">
          <div class="f-err" id="sh-err-t"></div>
        </div>
      </div>
    `;
    openModal('批次发货', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="doShipBatch:${esc(batchNo)}">确认</button>
    `, 'sm');
  }

  function executeShipBatch(batchNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'MC_STAT_SHIP')) return;
    const cr = document.getElementById('sh-carrier')?.value || '顺丰速运';
    const tnInput = document.getElementById('sh-tn');
    const tn = (tnInput?.value || '').trim().toUpperCase();
    const err = document.getElementById('sh-err-t');
    if (!/^[A-Z0-9]{6,40}$/.test(tn)) {
      if (err) err.textContent = '请输入 6～40 位字母或数字运单号';
      if (tnInput) { tnInput.classList.add('err'); tnInput.focus(); }
      return;
    }
    const freshSt = D.loadState();
    const batchOrders = (freshSt.orders || []).filter(o => o.batchNo === batchNo);
    const alreadyShipped = batchOrders.find(o => o.status === '已发货' || o.status === '已收货');
    if (alreadyShipped) {
      ST = freshSt;
      closeModal();
      render();
      return toast(`该批次已发货（实际运单号：${alreadyShipped.trackingNo || '--'}）`, 'err');
    }
    const dup = (freshSt.orders || []).some(o => o.batchNo !== batchNo && o.carrier === cr && String(o.trackingNo || '').toUpperCase() === tn);
    if (dup) {
      if (err) err.textContent = '同一承运商下该运单号已使用，请核对运单号';
      if (tnInput) { tnInput.classList.add('err'); tnInput.focus(); }
      return;
    }
    const t = D.nowStr();
    batchOrders.forEach(o => {
      if (o.status !== '已取消') o.status = '已发货';
      o.carrier = cr;
      o.trackingNo = tn;
      o.shipTime = t;
    });
    D.saveState(freshSt);
    ST = freshSt;
    D.pushAgentOpLog('批次发货', batchNo, `承运商：${cr}；运单号：${tn}`);
    closeModal();
    render();
    toast(`批次 ${batchNo} 已完成发货`, 'ok');
  }

  /* =========================================================================
   * 抽屉详情：退款单详情抽屉 / 退款申请详情抽屉 / 充值申请详情抽屉（统一右侧 640px 滑出，仅右上角 × 关闭）
   * ========================================================================= */
  function showRefundDrawer(refundNo) {
    const r = (ST.refunds || []).find(x => x.refundNo === refundNo);
    if (!r) return toast('未找到该退款单', 'err');
    const tpLabel = normalizeRefundTypeLabel(r.refundType);
    const stLabel = '退款成功';
    const ord = ST.orders.find(o => o.orderNo === r.orderNo);
    const items = (r.items && r.items.length)
      ? [...r.items].sort((a, b) => moralCatRank(a.category) - moralCatRank(b.category))
      : (ord?.items || []).map(it => ({
          category: it.category,
          modelName: it.modelName,
          cardName: it.cardName,
          unitPrice: Number(it.unitPrice || 0),
          qty: Number(r.refundQty || it.refundQty || 0),
        }));

    const body = `
      ${kvRow('退款单编号', `<span class="mono">${esc(r.refundNo)}</span>${copyBtnHtml(r.refundNo)}`)}
      ${kvRow('办理记录编号', `<button type="button" class="act" data-act="jumpOrderDetail:${esc(r.orderNo)}"><span class="mono">${esc(r.orderNo)}</span></button>${copyBtnHtml(r.orderNo)}`)}
      ${r.batchNo || ord?.batchNo ? kvRow('订单批次号', `<span class="mono">${esc(r.batchNo || ord?.batchNo)}</span>${copyBtnHtml(r.batchNo || ord?.batchNo)}`) : ''}
      ${kvRow('学校', `<b>${esc(r.schoolName)}</b>`)}
      ${kvRow('退款金额', `<b class="amt">${fmtMoney(r.refundAmount)}</b>`)}
      ${kvRow('退款类型', esc(tpLabel))}
      ${kvRow('退款张数', `${fmtNum(r.refundQty)} 张`)}
      ${r.applyNo ? kvRow('关联退款申请', `<button type="button" class="act" data-act="openRefundApplyDrawer:${esc(r.applyNo)}"><span class="mono">${esc(r.applyNo)}</span></button>${copyBtnHtml(r.applyNo)}`) : ''}
      ${kvRow('退回渠道', '代理商预充值钱包')}
      ${kvRow('关联钱包流水号', r.walletTxNo ? `<span class="mono">${esc(r.walletTxNo)}</span>${copyBtnHtml(r.walletTxNo)}` : '--')}
      ${kvRow('退款单状态', statusTag(stLabel))}
      ${kvRow('操作人', esc(r.operator || '--'))}
      ${kvRow('发起时间', esc(r.createdAt))}
      ${kvRow('完成时间', esc(r.okAt || r.createdAt))}
      ${kvRow('退款说明', esc(r.reason || '--'))}

      <div class="sec-t" style="margin-top:16px"><span>退卡明细</span><span class="sub">共 ${fmtNum(r.refundQty)} 张</span></div>
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="sub-table">
          <thead><tr><th>产品类别</th><th>款式</th><th>点评卡名称</th><th class="amt">实付单价</th><th>退卡张数</th><th class="amt">退回金额</th></tr></thead>
          <tbody>
            ${items.map(it => {
              const lineAmt = it.paidQty != null
                ? Number((Number(it.paidQty) * Number(it.unitPrice || 0)).toFixed(2))
                : (items.length === 1 ? Number(r.refundAmount || 0) : Number((Number(it.qty || 0) * Number(it.unitPrice || 0)).toFixed(2)));
              return `<tr>
                <td>${esc(D.normalizeCategory(it.category))}</td>
                <td>${esc(it.modelName)}</td>
                <td><b>${esc(it.cardName)}</b></td>
                <td class="amt">${fmtMoney(it.unitPrice)}</td>
                <td>${fmtNum(it.qty)} 张</td>
                <td class="amt">${fmtMoney(lineAmt)}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
    openDrawer(`<span>退款单详情</span> ${statusTag(stLabel)}`, body, false, true);
  }

  function showRefundApplyDrawer(applyNo) {
    const a = (ST.refundApplies || []).find(x => x.applyNo === applyNo);
    if (!a) return toast('未找到该退款申请', 'err');
    const ord = ST.orders.find(o => o.orderNo === a.orderNo);
    const m = ord ? calcOrderMetrics(ord) : null;
    const relRefund = a.refundNo ? (ST.refunds || []).find(r => r.refundNo === a.refundNo) : null;
    const canWd = a.status === '待审核' && hasPerm('MC_REFUND_WITHDRAW');

    const body = `
      ${kvRow('申请编号', `<span class="mono">${esc(a.applyNo)}</span>${copyBtnHtml(a.applyNo)}`)}
      ${kvRow('办理记录编号', `<button type="button" class="act" data-act="jumpOrderDetail:${esc(a.orderNo)}"><span class="mono">${esc(a.orderNo)}</span></button>${copyBtnHtml(a.orderNo)}`)}
      ${kvRow('学校', `<b>${esc(a.schoolName)}</b>`)}
      ${kvRow('申请人', esc(a.applicant || a.applicantName || '--'))}
      ${kvRow('申请时间', esc(a.applyTime))}
      ${kvRow('申请金额', `<b class="amt" style="color:var(--color-primary)">${fmtMoney(a.refundAmount)}</b>`)}
      ${kvRow('退款原因', esc(a.reason || '--'))}
      ${kvRow('申请状态', `${statusTag(a.status)}${canWd ? `<button type="button" class="btn danger sm" style="margin-left:10px;height:24px" data-act="withdrawRefundApply:${esc(a.applyNo)}">撤回申请</button>` : ''}`)}
      ${a.auditor ? kvRow('审核人', esc(a.auditor)) : ''}
      ${a.auditTime ? kvRow('审核时间', esc(a.auditTime)) : ''}
      ${a.auditRemark ? kvRow(a.status === '已驳回' ? '驳回原因' : '审核意见', esc(a.auditRemark)) : ''}
      ${a.withdrawTime ? kvRow('撤回时间', esc(a.withdrawTime)) : ''}
      ${a.refundNo ? kvRow('关联退款单', `<button type="button" class="act" data-act="openRefundDrawer:${esc(a.refundNo)}"><span class="mono">${esc(a.refundNo)}</span></button>${copyBtnHtml(a.refundNo)} ${statusTag('退款成功')}`) : ''}
      ${relRefund?.walletTxNo ? kvRow('钱包入账流水', `<span class="mono">${esc(relRefund.walletTxNo)}</span>${copyBtnHtml(relRefund.walletTxNo)}`) : ''}

      <div class="sec-t" style="margin-top:16px"><span>申请退款点评卡</span><span class="sub">共 ${fmtNum(a.applyQty)} 张</span></div>
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px;margin-bottom:14px">
        <table class="sub-table">
          <thead><tr><th>产品类别</th><th>款式</th><th>点评卡名称</th><th class="amt">渠道单价</th><th>申请张数</th><th class="amt">申请金额</th></tr></thead>
          <tbody>
            <tr>
              <td>${esc(D.normalizeCategory(a.category))}</td>
              <td>${esc(a.modelName)}</td>
              <td><b>${esc(a.cardName)}</b></td>
              <td class="amt">${fmtMoney(a.unitPrice)}</td>
              <td>${fmtNum(a.applyQty)} 张</td>
              <td class="amt">${fmtMoney(a.refundAmount)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      ${ord && m ? `
        <div class="sec-t"><span>原办理记录摘要</span></div>
        ${kvRow('记录状态', statusTag(ord.status))}
        ${kvRow('订单批次号', ord.batchNo ? `<span class="mono">${esc(ord.batchNo)}</span>${copyBtnHtml(ord.batchNo)}` : '--')}
        ${kvRow('办理张数 / 实付', `共 ${fmtNum(m.totalQty)} 张 · 实付 ${fmtMoney(m.paidAmount)}`)}
      ` : ''}
    `;
    openDrawer(`<span>退款申请详情</span> ${statusTag(a.status)}`, body, false, true);
  }

  function showOrderOrBatchConsumeDrawer(targetKey, isSub = false) {
    let orders = [];
    let title = '';
    if (targetKey.startsWith('BATCH:')) {
      const bNo = targetKey.slice(6);
      orders = ST.orders.filter(o => o.batchNo === bNo);
      title = `关联点评卡采购批次 · ${bNo}`;
    } else {
      const oNo = targetKey.startsWith('ORDER:') ? targetKey.slice(6) : targetKey;
      const found = ST.orders.find(o => o.orderNo === oNo);
      if (found) orders = [found];
      title = `关联点评卡采购订单 · ${oNo}`;
    }
    if (!orders.length) return toast('未找到关联德育点评卡订单', 'err');

    const headOrder = orders[0];
    const metrics = orders.map(calcOrderMetrics).reduce((acc, m) => ({
      totalQty: acc.totalQty + m.totalQty,
      freeQty: acc.freeQty + m.freeQty,
      paidQty: acc.paidQty + m.paidQty,
      refundQty: acc.refundQty + m.refundQty,
      paidAmount: Number((acc.paidAmount + m.paidAmount).toFixed(2)),
      refundAmount: Number((acc.refundAmount + m.refundAmount).toFixed(2)),
    }), { totalQty: 0, freeQty: 0, paidQty: 0, refundQty: 0, paidAmount: 0, refundAmount: 0 });

    const body = `
      ${kvRow('办理记录编号', `<button type="button" class="act" data-act="jumpOrderDetail:${esc(headOrder.orderNo)}"><span class="mono">${esc(headOrder.orderNo)}</span></button>${copyBtnHtml(headOrder.orderNo)}`)}
      ${kvRow('办理学年', esc(orderAcademicYear(headOrder)))}
      ${kvRow('合作学校', `<b>${esc(headOrder.schoolName)}</b>（${esc(headOrder.province + headOrder.city + headOrder.district)}）`)}
      ${kvRow('生产批次号', `<span class="mono">${esc(headOrder.batchNo || '--（待确认锁批）')}</span>`)}
      ${kvRow('订单状态', statusTag(headOrder.status))}
      ${kvRow('钱包扣款流水', `<span class="mono">${esc(headOrder.walletTxNo || '--')}</span>`)}
      ${kvRow('提交时间', esc(headOrder.submitTime))}

      <div class="sum-strip" style="margin-top:12px">
        <span>办理张数：<b class="hl">${fmtNum(metrics.totalQty)}</b> 张</span>
        <span>钱包扣款：<b>${fmtMoney(metrics.paidAmount)}</b></span>
        <span>已退张数：<b>${fmtNum(metrics.refundQty)}</b> 张</span>
        <span>已退回钱包：<b>${fmtMoney(metrics.refundAmount)}</b></span>
      </div>

      <div class="sec-t"><span>点评卡定制与消费明细</span></div>
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="sub-table">
          <thead><tr><th>产品类别</th><th>产品款式</th><th>点评卡名称</th><th>指标维度</th><th>指定点评项</th><th>积分值</th><th>办理张数</th><th class="amt">渠道单价</th><th class="amt">钱包扣款</th><th>已退张数</th></tr></thead>
          <tbody>
            ${orders.flatMap(o => (o.items || []).map(it => {
              const lineQty = Number(it.freeQty || 0) + Number(it.paidQty || 0);
              return `<tr>
              <td>${esc(it.category)}</td>
              <td>${esc(it.modelName)}</td>
              <td><b>${esc(it.cardName)}</b></td>
              <td>${esc(it.dimension)}</td>
              <td>${esc(it.evalItem || '--')}</td>
              <td><span class="tag tag-green">+${it.growthScore}</span></td>
              <td><b>${fmtNum(lineQty)}</b></td>
              <td class="amt">${fmtMoney(it.unitPrice)}</td>
              <td class="amt">${fmtMoney(lineQty * Number(it.unitPrice || 0))}</td>
              <td>${fmtNum(it.refundQty || 0)}</td>
            </tr>`;
            })).join('')}
          </tbody>
        </table>
      </div>
    `;
    openDrawer(title, body, isSub, false);
  }

  /* =========================================================================
   * 跨页穿透跳转辅助（办理详情 / 订单详情子页面 / 退款单抽屉 / 退款申请抽屉）
   * ========================================================================= */
  function jumpToOrderDetail(orderNo) {
    const o = ST.orders.find(x => x.orderNo === orderNo);
    if (!o) return toast('未找到该办理记录', 'err');
    closeModal();
    closeDrawer();
    UI.orderDetailNo = orderNo;
    UI.orderCardFilter = { kw: '', cat: '', st: '', page: 1, size: 10 };
    navigateShell('mcTransactionDetails', { orderDetailNo: orderNo });
  }

  function jumpToRefundDrawer(refundNo) {
    const r = (ST.refunds || []).find(x => x.refundNo === refundNo);
    if (!r) return toast('未找到该退款单', 'err');
    closeModal();
    closeDrawer();
    UI.orderDetailNo = '';
    navigateShell('mcRefundOrder', { openRefundNo: refundNo });
  }

  function jumpToApplyDrawer(applyNo) {
    const a = (ST.refundApplies || []).find(x => x.applyNo === applyNo);
    if (!a) return toast('未找到该退款申请', 'err');
    closeModal();
    closeDrawer();
    UI.orderDetailNo = '';
    navigateShell('mcRefundApply', { openApplyNo: applyNo });
  }

  /* =========================================================================
   * 钱包管理：线下打款审核充值（100.00～5,000,000.00 元强校验 + 订单差额自动带入）
   * ========================================================================= */
  function getAgentCorpBankAccounts() {
    const ctx = getIdentityContext();
    const prof = window.ZXHMoralCrossHub ? window.ZXHMoralCrossHub.resolveAgentProfile(ctx.agentId) : null;
    const curCompanyName = ctx.agentInfo?.customerName || prof?.companyName || ST.companyName || ST.agentName || '杭州启航教育科技有限公司';
    const seed = [
      { id: 'A1', agent: 'AG01', name: curCompanyName, bank: '招商银行股份有限公司杭州高新支行', no: '571908452710201' },
      { id: 'A2', agent: 'AG01', name: curCompanyName, bank: '中国工商银行股份有限公司杭州西湖支行', no: '1202026209900187364' },
      { id: 'A3', agent: 'AG02', name: curCompanyName, bank: '中国建设银行股份有限公司杭州拱墅支行', no: '33050161722700005821' },
    ];
    let st = { accts: [], acctDel: [] };
    try {
      const raw = JSON.parse(localStorage.getItem(D.WD_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        st = {
          accts: Array.isArray(raw.accts) ? raw.accts : [],
          acctDel: Array.isArray(raw.acctDel) ? raw.acctDel : [],
        };
      }
    } catch {}
    const agCode = ctx.agentId === 'agent-suzhou-demo' ? 'AG02' : 'AG01';
    return seed.concat(st.accts).filter(a => (a.agent || 'AG01') === agCode && !st.acctDel.includes(a.id));
  }

  let rcDraft = null;
  function openRechargeModal(initChannel = 'OFFLINE_AUDIT', lackYuan = 0, reapplySource = null) {
    const reqPerm = reapplySource ? 'WALLET_OFFLINE_APP_OP' : 'WALLET_RECHARGE';
    if (!hasPerm(reqPerm)) return toast('权限已变更，请重新查看', 'err');
    ST = D.loadState();
    const wl = D.computeUnifiedWallet(ST);
    const ctx = getIdentityContext();
    const prof = window.ZXHMoralCrossHub ? window.ZXHMoralCrossHub.resolveAgentProfile(ctx.agentId) : null;
    const companyName = ctx.agentInfo?.customerName || prof?.companyName || ST.agentName || '杭州启航教育科技有限公司';
    const lackNum = Number(lackYuan || 0);
    const initAmt = reapplySource
      ? Number(reapplySource.amount || 0).toFixed(2)
      : (lackNum > 0 ? Math.max(lackNum, 100).toFixed(2) : '');
    const corpAccts = getAgentCorpBankAccounts();
    const tMode = reapplySource?.payTransferMode || 'CORP_TO_CORP';
    const defAcct = corpAccts[0] || null;
    const initPayerName = reapplySource
      ? (reapplySource.payerName || '')
      : (tMode === 'CORP_TO_CORP' ? (defAcct?.name || companyName) : '');
    const initBankName = reapplySource
      ? (reapplySource.payerBankName || '')
      : (tMode === 'CORP_TO_CORP' ? (defAcct?.bank || '') : '');
    const initBankAcc = reapplySource
      ? (reapplySource.payerBankAcc || '')
      : (tMode === 'CORP_TO_CORP' ? (defAcct?.no || '') : '');

    rcDraft = {
      channelType: 'OFFLINE_AUDIT',
      onlineMode: 'B2B_GATEWAY',
      payTransferMode: tMode,
      corpAcctId: (tMode === 'CORP_TO_CORP' && !reapplySource && defAcct) ? defAcct.id : (corpAccts.find(a => a.no === initBankAcc)?.id || ''),
      b2bBank: D.B2B_BANKS[0],
      amount: initAmt,
      lackHintYuan: (lackNum > 0 && lackNum < 100) ? lackNum : 0,
      reapplyFromNo: reapplySource?.payOrderNo || '',
      reapplyRejectReason: reapplySource?.auditRemark || '',
      companyName,
      payerName: initPayerName,
      payerBankName: initBankName,
      payerBankAcc: initBankAcc,
      payerBank: (initBankName && initBankAcc) ? `${initBankName} · ${initBankAcc}` : '',
      bankSerial: reapplySource?.bankSerial || '',
      arrivalDate: reapplySource?.arrivalDate || '',
      voucherUrl: reapplySource?.voucherUrl || '',
      voucherName: reapplySource?.voucherUrl ? '原申请上传银行回单（可更换）' : '',
      remark: reapplySource?.remark || '',
      curAvail: wl.availableBalance,
      errors: {},
    };
    renderRechargeModal();
  }

  function pullRechargeDraft() {
    if (!rcDraft) return;
    const amtEl = document.getElementById('rc-amount');
    if (amtEl) rcDraft.amount = amtEl.value.trim();
    const b2bEl = document.getElementById('rc-b2b-bank');
    if (b2bEl) rcDraft.b2bBank = b2bEl.value;
    const payerEl = document.getElementById('rc-payer');
    if (payerEl) rcDraft.payerName = payerEl.value.trim();
    const pbankNameEl = document.getElementById('rc-pbank-name');
    const pbankAccEl = document.getElementById('rc-pbank-acc');
    if (pbankNameEl && pbankAccEl) {
      rcDraft.payerBankName = pbankNameEl.value.trim();
      rcDraft.payerBankAcc = pbankAccEl.value.trim();
      rcDraft.payerBank = (rcDraft.payerBankName && rcDraft.payerBankAcc) ? `${rcDraft.payerBankName} · ${rcDraft.payerBankAcc}` : '';
    } else {
      const pbankEl = document.getElementById('rc-pbank');
      if (pbankEl) rcDraft.payerBank = pbankEl.value.trim();
    }
    const serEl = document.getElementById('rc-serial');
    if (serEl) rcDraft.bankSerial = serEl.value.trim();
    const dtEl = document.getElementById('rc-date');
    if (dtEl) rcDraft.arrivalDate = dtEl.value;
    const rmkEl = document.getElementById('rc-remark');
    if (rmkEl) rcDraft.remark = rmkEl.value.trim();
  }

  function checkBankSerialStatus(serial, excludePayOrderNo = '') {
    const s = String(serial || '').trim().toUpperCase();
    if (!s) return '';
    const hit = (ST.rechargeOrders || []).find(r =>
      r.payOrderNo !== excludePayOrderNo &&
      !['已驳回', '已撤回', '已关闭'].includes(r.status) &&
      String(r.bankSerial || '').toUpperCase() === s
    );
    if (!hit) return '';
    if (hit.status === '待审核') return '该笔打款正在审核';
    return '该笔打款已入账';
  }

  function renderRechargeModal() {
    const d = rcDraft;
    if (!d) return;
    d.channelType = 'OFFLINE_AUDIT';
    const R = D.PLATFORM_RECEIVER;
    const corpAccts = getAgentCorpBankAccounts();

    const corpAcctPickerRow = (d.payTransferMode === 'CORP_TO_CORP' && corpAccts.length) ? `
      <div class="f-row">
        <label>付款账户：</label>
        <div class="f-ctl">
          <select class="sel" id="rc-corp-acct" style="max-width:460px;width:100%">
            <option value="" disabled hidden ${!d.corpAcctId ? 'selected' : ''}>选择收款账户中的对公账号</option>
            ${corpAccts.map(a => `<option value="${esc(a.id)}" ${d.corpAcctId === a.id ? 'selected' : ''}>${esc(a.name)} · ${esc(a.bank)}（${esc(a.no)}）</option>`).join('')}
          </select>
        </div>
      </div>
    ` : '';

    const todayIso = D.todayStr();
    const minDateObj = new Date(todayIso + 'T00:00:00');
    minDateObj.setDate(minDateObj.getDate() - 90);
    const minDateIso = `${minDateObj.getFullYear()}-${String(minDateObj.getMonth() + 1).padStart(2, '0')}-${String(minDateObj.getDate()).padStart(2, '0')}`;

    const channelSection = `
      <div class="bank-acct-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <b style="color:var(--color-text-primary)">平台对公收款专户（打款后请填写完整账号、银行流水号并上传回单）</b>
          <button type="button" class="lk" data-act="copyPlatBank">一键复制</button>
        </div>
        <div>收款户名：<b>${esc(R.companyName)}</b></div>
        <div>开户银行：<b>${esc(R.bankName)}</b>　｜　收款账号：<b class="mono">${esc(R.bankNo)}</b></div>
      </div>

      <div class="f-row">
        <label class="req">打款方式：</label>
        <div class="f-ctl" style="flex-direction:row;gap:16px;align-items:center;min-height:32px">
          <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
            <input type="radio" name="rc-transfer-mode" value="CORP_TO_CORP" data-rc-tmode="CORP_TO_CORP" ${d.payTransferMode === 'CORP_TO_CORP' ? 'checked' : ''}>
            <span>公对公打款</span>
          </label>
          <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
            <input type="radio" name="rc-transfer-mode" value="PRIV_TO_CORP" data-rc-tmode="PRIV_TO_CORP" ${d.payTransferMode === 'PRIV_TO_CORP' ? 'checked' : ''}>
            <span>私人对公打款</span>
          </label>
        </div>
      </div>
      ${corpAcctPickerRow}
      <div class="f-row">
        <label class="req">付款户名：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.payerName ? 'err' : ''}" id="rc-payer" maxlength="60" value="${esc(d.payerName)}" style="max-width:360px;width:100%" placeholder="请输入付款户名">
          <div class="f-err">${esc(d.errors.payerName || '')}</div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">付款开户行：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.payerBankName ? 'err' : ''}" id="rc-pbank-name" maxlength="60" value="${esc(d.payerBankName)}" style="max-width:360px;width:100%" placeholder="请输入付款开户行">
          <div class="f-err">${esc(d.errors.payerBankName || '')}</div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">付款账号：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.payerBankAcc ? 'err' : ''}" id="rc-pbank-acc" maxlength="40" value="${esc(d.payerBankAcc)}" style="max-width:360px;width:100%" placeholder="请输入付款账号">
          <div class="f-err">${esc(d.errors.payerBankAcc || '')}</div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">银行流水号：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.bankSerial ? 'err' : ''}" id="rc-serial" maxlength="40" value="${esc(d.bankSerial)}" style="max-width:360px;width:100%" placeholder="请输入银行流水号">
          <div class="f-err">${esc(d.errors.bankSerial || '')}</div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">实际打款日期：</label>
        <div class="f-ctl">
          <input type="date" class="ipt ${d.errors.arrivalDate ? 'err' : ''}" id="rc-date" min="${esc(minDateIso)}" max="${esc(todayIso)}" value="${esc(d.arrivalDate)}" style="width:180px">
          <div class="f-err">${esc(d.errors.arrivalDate || '')}</div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">银行回单：</label>
        <div class="f-ctl">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <label class="btn">${d.voucherUrl ? '更换银行回单' : '上传银行回单'}<input type="file" id="rc-file" accept="image/jpeg,image/png,application/pdf" hidden></label>
            <span class="f-tip">${esc(d.voucherName || '支持 JPG/JPEG/PNG ≤10MB 或 PDF ≤20MB')}</span>
          </div>
          ${d.voucherUrl ? `<img src="${esc(d.voucherUrl)}" alt="银行回单预览" style="max-width:300px;border-radius:6px;border:1px solid var(--color-border);margin-top:6px">` : ''}
          <div class="f-err">${esc(d.errors.voucher || '')}</div>
        </div>
      </div>
    `;

    const body = `
      ${d.reapplyFromNo ? `<div class="warn-banner" style="margin-bottom:12px"><div><b>原申请编号 <span class="mono">${esc(d.reapplyFromNo)}</span> 驳回原因：</b>${esc(d.reapplyRejectReason || '请核对打款信息与回单凭证后重新提交')}（提交后生成新申请号 WRA，原驳回记录保留只读）</div></div>` : ''}

      <div class="sum-strip">
        <span>当前钱包可用余额：<b>${fmtMoney(d.curAvail)}</b></span>
      </div>

      <div class="f-row">
        <label class="req">打款金额（元）：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.amount ? 'err' : ''}" id="rc-amount" inputmode="decimal" style="width:240px;font-weight:600" value="${esc(d.amount)}" placeholder="请输入打款金额">
          ${d.lackHintYuan > 0 ? `<span class="f-tip" style="color:var(--color-primary);font-weight:500">当前订单还差 ${fmtMoney(d.lackHintYuan)}，单次最低充值 ¥100.00</span>` : `<span class="f-tip">单次充值范围 100.00～5,000,000.00 元，最多两位小数</span>`}
          <div class="amt-presets">
            ${['100.00', '2000.00', '5000.00', '10000.00'].map(v => `<button type="button" class="amt-chip ${d.amount !== '' && Number(d.amount) === Number(v) ? 'active' : ''}" data-act="pickRcAmt:${v}">¥${Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</button>`).join('')}
          </div>
          <div class="f-err">${esc(d.errors.amount || '')}</div>
        </div>
      </div>

      ${channelSection}

      <div class="f-row" style="margin-bottom:0">
        <label>备注：</label>
        <div class="f-ctl">
          <textarea class="ipt" id="rc-remark" rows="2" maxlength="200" style="max-width:460px;width:100%" placeholder="请输入备注">${esc(d.remark)}</textarea>
        </div>
      </div>
    `;

    openModal(d.reapplyFromNo ? '钱包充值（重新申请）' : '钱包充值', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="submitRecharge">确认</button>
    `);
  }

  function submitRecharge(triggerBtn = null) {
    const d = rcDraft;
    if (!d) return;
    const reqPerm = d.reapplyFromNo ? (hasPerm('WALLET_OFFLINE_APP_OP') ? 'WALLET_OFFLINE_APP_OP' : 'WALLET_RECHARGE') : 'WALLET_RECHARGE';
    if (!guardPermOrDisable(triggerBtn, reqPerm)) return;

    pullRechargeDraft();
    d.errors = {};
    const moneyRes = window.ZXHMoralCrossHub?.validateRawMoney
      ? window.ZXHMoralCrossHub.validateRawMoney(d.amount, 100, 5000000, '打款金额')
      : (() => {
          const n = Number(d.amount);
          const ok = /^\d+(\.\d{1,2})?$/.test(d.amount) && n >= 100 && n <= 5000000;
          return { ok, value: n, error: '请输入 100.00～5,000,000.00 的金额，最多两位小数' };
        })();
    if (!moneyRes.ok) {
      d.errors.amount = moneyRes.error || '请输入 100.00～5,000,000.00 的金额，最多两位小数';
    }
    const amtNum = moneyRes.value;

    if (d.channelType === 'OFFLINE_AUDIT') {
      const pendingOfflineCount = (ST.rechargeOrders || []).filter(r => r.channelType === 'OFFLINE_AUDIT' && r.status === '待审核').length;
      if (pendingOfflineCount >= 5) {
        return toast('当前待审核充值申请已达上限（最多 5 笔），请等待审核或撤回后再提交', 'err');
      }
      if (!d.payerName) d.errors.payerName = '请输入付款户名';
      if (!d.payerBankName) d.errors.payerBankName = '请输入付款开户行';
      if (!d.payerBankAcc || /\*/.test(d.payerBankAcc) || !/^[0-9]{6,36}$/.test(d.payerBankAcc)) {
        d.errors.payerBankAcc = '请输入完整付款银行账号（6～36 位数字，禁用掩码）';
      }
      if (!/^[A-Za-z0-9]{6,40}$/.test(d.bankSerial)) {
        d.errors.bankSerial = '请输入 6～40 位字母或数字银行流水号';
      } else {
        const dupMsg = checkBankSerialStatus(d.bankSerial);
        if (dupMsg) d.errors.bankSerial = dupMsg;
      }
      const todayIso = D.todayStr();
      const minDateObj = new Date(todayIso + 'T00:00:00');
      minDateObj.setDate(minDateObj.getDate() - 90);
      const minDateIso = `${minDateObj.getFullYear()}-${String(minDateObj.getMonth() + 1).padStart(2, '0')}-${String(minDateObj.getDate()).padStart(2, '0')}`;
      if (!d.arrivalDate || d.arrivalDate > todayIso) {
        d.errors.arrivalDate = '实际打款日期不得晚于今天';
      } else if (d.arrivalDate < minDateIso) {
        d.errors.arrivalDate = '实际打款日期不得早于 90 天前';
      }
      if (!d.voucherUrl) d.errors.voucher = '请上传银行回单凭证';
    }

    if (Object.keys(d.errors).length) {
      renderRechargeModal();
      return;
    }

    const ctx = getIdentityContext();
    const amt = Number(amtNum.toFixed(2));
    const t = D.nowStr();
    const R = D.PLATFORM_RECEIVER;

    if (d.channelType === 'ONLINE_CORP') {
      const payOrderNo = D.genNo('WP', 8);
      ST.rechargeOrders.unshift({
        payOrderNo,
        channelType: 'ONLINE_CORP',
        channelLabel: '线上对公直接支付',
        subMethod: d.b2bBank,
        amount: amt,
        payerName: d.companyName,
        payerBank: d.payerBank || '招商银行杭州高新支行 · 571908452710201',
        receiverAccount: `${R.companyName}（${R.bankNo}）`,
        bankSerial: '',
        status: '待支付',
        gatewayState: 'READY',
        walletTxNo: '',
        createdAt: t,
        finishedAt: '',
        agentId: ctx.agentId,
        applicantId: ctx.memberKey,
        applicantName: ctx.memberName,
        operator: ctx.operatorDisplay,
        voucherUrl: '',
        remark: d.remark || '线上对公直连充值支付单',
      });
      D.saveState(ST);
      D.pushAgentOpLog('钱包充值', payOrderNo, `创建线上对公充值支付单：金额=${fmtMoney(amt)}；渠道=${d.b2bBank}`, ctx.operatorDisplay);
      rcDraft = null;
      render();
      openOnlineCashierModal(payOrderNo);
    } else {
      const appNo = D.genNo('WRA', 8);
      ST.rechargeOrders.unshift({
        payOrderNo: appNo,
        channelType: 'OFFLINE_AUDIT',
        channelLabel: '线下打款后台审核',
        subMethod: d.payTransferMode === 'PRIV_TO_CORP' ? '私人对公打款' : '公对公打款',
        payTransferMode: d.payTransferMode,
        amount: amt,
        payerName: d.payerName,
        payerBankName: d.payerBankName,
        payerBankAcc: d.payerBankAcc,
        payerBank: `${d.payerBankName} · ${d.payerBankAcc}`,
        receiverAccount: `${R.companyName}（${R.bankNo}）`,
        bankSerial: d.bankSerial.toUpperCase(),
        arrivalDate: d.arrivalDate,
        status: '待审核',
        walletTxNo: '',
        createdAt: t,
        finishedAt: '',
        agentId: ctx.agentId,
        applicantId: ctx.memberKey,
        applicantName: ctx.memberName,
        operator: ctx.operatorDisplay,
        auditor: '',
        auditRemark: '',
        voucherUrl: d.voucherUrl,
        voucherName: d.voucherName || '',
        remark: d.remark || '',
        reappliedFromNo: d.reapplyFromNo || '',
      });
      if (d.reapplyFromNo) {
        const orig = (ST.rechargeOrders || []).find(x => x.payOrderNo === d.reapplyFromNo);
        if (orig) orig.reappliedToNo = appNo;
      }
      D.saveState(ST);
      D.pushAgentOpLog('钱包充值', appNo, `${d.reapplyFromNo ? `重新提交线下打款申请（原单 ${d.reapplyFromNo}）` : '提交线下打款充值申请'}：金额=${fmtMoney(amt)}；银行流水号=${d.bankSerial.toUpperCase()}`, ctx.operatorDisplay);
      rcDraft = null;
      closeModal();
      UI.walletTab = 'recharges';
      render();
      toast(`线下充值申请 ${appNo} 已提交，待平台财务审核通过后入账`, 'ok');
    }
  }

  let activeCashierOrderNo = '';
  function openOnlineCashierModal(payOrderNo, triggerBtn = null) {
    if (triggerBtn && !guardPermOrDisable(triggerBtn, 'WALLET_PAY_ORDER_OP')) return;
    ST = D.loadState();
    const r = ST.rechargeOrders.find(x => x.payOrderNo === payOrderNo);
    if (!r) return toast('未找到支付单', 'err');
    activeCashierOrderNo = payOrderNo;
    const isProcessing = r.gatewayState === 'PROCESSING' || r.gatewayState === 'PENDING_QUERY';
    const isCredited = r.status === '已入账';
    const isClosed = r.status === '已关闭';

    const body = `
      <div class="cashier-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <span class="tag tag-blue">企业网银对公收银台</span>
          <span>${statusTag(r.status)}${isProcessing && !isCredited ? ' <span class="tag tag-orange">渠道处理中</span>' : ''}</span>
        </div>
        <div style="font-size:24px;font-weight:700;color:var(--color-primary);margin-bottom:4px">${fmtMoney(r.amount)}</div>
        <div style="font-size:12.5px;color:var(--color-text-secondary)">充值支付单号：<b class="mono">${esc(r.payOrderNo)}</b>　｜　线上渠道：<b>${esc(r.subMethod)}</b></div>
      </div>

      <div class="kv-grid">
        <div class="kv-item"><span>付款企业户名</span><span><b>${esc(r.payerName)}</b></span></div>
        <div class="kv-item"><span>付款对公账户</span><span>${esc(r.payerBank)}</span></div>
        <div class="kv-item" style="grid-column:span 2"><span>收款方对公专户</span><span><b>${esc(r.receiverAccount)}</b></span></div>
        <div class="kv-item" style="grid-column:span 2"><span>入账说明</span><span>从银行页面返回不等于已入账，请以银行回调或点击「刷新结果」主动查单确认为准（同一 WP 全局幂等只入账一次；右上角「演示说明」可模拟网银 4 种返回结果）</span></div>
      </div>
      ${r.gatewayNotice ? `<div class="msg-bar" style="margin-bottom:0"><span>${esc(r.gatewayNotice)}</span></div>` : ''}
    `;
    openModal(`企业网银收银台 · ${r.payOrderNo}`, body, `
      ${UI.rcReturnBatchKey && isCredited ? `<button type="button" class="btn pri" data-act="returnToPayBatch">返回原订单</button>` : ''}
      ${!isCredited && !isClosed ? `
        <button type="button" class="btn danger ${isProcessing ? 'is-perm-disabled' : ''}" ${isProcessing ? 'disabled title="渠道处理中暂不可关单"' : ''} data-act="closeOnlinePayOrder:${esc(r.payOrderNo)}">关闭支付单</button>
        <button type="button" class="btn" data-act="refreshOnlinePayResult:${esc(r.payOrderNo)}">刷新结果</button>
        <button type="button" class="btn pri ${isProcessing ? 'is-perm-disabled' : ''}" ${isProcessing ? 'disabled title="已发起网银跳转，请点击刷新结果查单"' : ''} data-act="launchCorpBank:${esc(r.payOrderNo)}">前往支付</button>
      ` : `<button type="button" class="btn pri" data-act="closeModal">关闭</button>`}
    `);
  }

  function settleOnlinePayOrderIdempotent(payOrderNo, bankSerialInput = '', noteText = '') {
    const freshSt = D.loadState();
    const r = (freshSt.rechargeOrders || []).find(x => x.payOrderNo === payOrderNo);
    if (!r) return { ok: false, reason: 'NOT_FOUND' };
    if (r.status === '已入账' || (freshSt.walletTxns || []).some(tx => tx.payOrderNo === payOrderNo)) {
      ST = freshSt;
      return { ok: true, already: true, order: r };
    }
    const t = D.nowStr();
    const bankSerial = bankSerialInput || r.pendingBankSerial || ('B2B' + t.replace(/\D/g, '') + String(Math.floor(1000 + Math.random() * 8999)));
    const walletTxNo = D.genNo('WL', 8);

    r.status = '已入账';
    r.gatewayState = 'SUCCESS';
    r.gatewayNotice = noteText || '银行渠道已确认扣款成功，已原单核销入账。';
    r.bankSerial = bankSerial;
    r.walletTxNo = walletTxNo;
    r.finishedAt = t;
    r.voucherUrl = D.makeBankReceiptSvg(r.payerName, r.amount, bankSerial, t, '企业网银 B2B 线上对公支付电子回单');

    freshSt.walletTxns.push({
      txNo: walletTxNo,
      type: '充值',
      method: `线上对公充值（${r.subMethod.slice(0, 8)}）`,
      amount: Number(r.amount),
      time: t,
      payOrderNo: r.payOrderNo,
      bankSerial,
      refNo: r.payOrderNo,
      summary: `线上对公支付单充值入账（银行流水 ${bankSerial}）`,
      operator: r.operator || getIdentityContext().operatorDisplay,
    });

    D.saveState(freshSt);
    ST = freshSt;
    D.pushAgentOpLog('钱包充值', r.payOrderNo, `线上对公充值入账：入账金额=${fmtMoney(r.amount)}；银行流水号=${bankSerial}；钱包流水号=${walletTxNo}`);
    return { ok: true, already: false, order: r };
  }

  function launchCorpBank(payOrderNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'WALLET_PAY_ORDER_OP')) return;
    const r = ST.rechargeOrders.find(x => x.payOrderNo === payOrderNo);
    if (!r || r.status !== '待支付') return;
    r.gatewayState = 'PROCESSING';
    r.gatewayNotice = '已跳转企业网银等待企业复核授权（从银行返回不等于已入账，可点击「刷新结果」主动查单，或在右上角「演示说明」模拟网银返回结果）。';
    D.saveState(ST);
    openOnlineCashierModal(payOrderNo);
    toast('已发起企业网银支付请求，请复核后刷新结果', 'ok');
  }

  function refreshOnlinePayResult(payOrderNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'WALLET_PAY_ORDER_OP')) return;
    ST = D.loadState();
    const r = ST.rechargeOrders.find(x => x.payOrderNo === payOrderNo);
    if (!r) return toast('未找到支付单', 'err');
    if (r.status === '已入账') {
      if (activeCashierOrderNo === payOrderNo && document.getElementById('mc-modal-root')?.innerHTML) openOnlineCashierModal(payOrderNo);
      else render();
      return toast(`支付单 ${payOrderNo} 已入账（幂等校验通过，不重复加余额）`, 'ok');
    }
    if (r.pendingBankSuccess) {
      delete r.pendingBankSuccess;
      D.saveState(ST);
      const res = settleOnlinePayOrderIdempotent(payOrderNo, r.pendingBankSerial, '主动查单确认银行已扣款成功，已完成原单幂等入账。');
      if (activeCashierOrderNo === payOrderNo && document.getElementById('mc-modal-root')?.innerHTML) openOnlineCashierModal(payOrderNo);
      render();
      if (res.ok) toast(`查单成功！${payOrderNo} 已入账 ${fmtMoney(res.order.amount)}`, 'ok');
      return;
    }
    if (activeCashierOrderNo === payOrderNo && document.getElementById('mc-modal-root')?.innerHTML) openOnlineCashierModal(payOrderNo);
    toast(`已向银行渠道查单：${payOrderNo} 当前仍为「${r.status}」${r.gatewayNotice ? `（${r.gatewayNotice}）` : ''}`);
  }

  function closeOnlinePayOrder(payOrderNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'WALLET_PAY_ORDER_OP')) return;
    ST = D.loadState();
    const r = ST.rechargeOrders.find(x => x.payOrderNo === payOrderNo);
    if (!r || r.status !== '待支付') return toast('当前支付单状态不可关闭', 'err');
    if (r.pendingBankSuccess) {
      delete r.pendingBankSuccess;
      D.saveState(ST);
      const res = settleOnlinePayOrderIdempotent(payOrderNo, r.pendingBankSerial, '关单前向渠道查单发现银行实际已扣款成功，已自动按原单入账。');
      closeModal();
      render();
      return toast(`渠道查单发现银行已扣款成功，已直接为您按原单入账 ${fmtMoney(res.order.amount)}`, 'ok');
    }
    if (r.gatewayState === 'PROCESSING') {
      return toast('银行渠道仍在处理中，暂不可关闭支付单，请先刷新结果', 'err');
    }
    r.status = '已关闭';
    r.gatewayState = 'CLOSED';
    r.finishedAt = D.nowStr();
    D.saveState(ST);
    D.pushAgentOpLog('关闭充值支付单', payOrderNo, `向渠道查单确认未扣款后关闭线上充值支付单 ${payOrderNo}`);
    closeModal();
    render();
    toast(`已关闭未支付充值单 ${payOrderNo}`, 'ok');
  }

  function withdrawOfflineRecharge(payOrderNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'WALLET_OFFLINE_APP_OP')) return;
    ST = D.loadState();
    const r = ST.rechargeOrders.find(x => x.payOrderNo === payOrderNo);
    if (!r || r.status !== '待审核') { render(); return toast('该申请已被处理，无法撤回', 'err'); }
    openModal('撤回充值申请', `
      <div style="font-size:13.5px;color:#374151;line-height:1.7">
        <div>确认撤回线下充值申请 <b class="mono">${esc(payOrderNo)}</b>（金额 <b>${fmtMoney(r.amount)}</b>）吗？</div>
        <div style="margin-top:6px;font-size:12.5px;color:#6b7280">撤回后该笔申请将关闭，如需入账需重新提交审核。</div>
      </div>
    `, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn danger" data-act="doWithdrawOfflineRecharge:${esc(payOrderNo)}">确认撤回</button>
    `, 'sm');
  }

  function doWithdrawOfflineRecharge(payOrderNo, triggerBtn = null) {
    if (!guardPermOrDisable(triggerBtn, 'WALLET_OFFLINE_APP_OP')) return;
    ST = D.loadState();
    const r = ST.rechargeOrders.find(x => x.payOrderNo === payOrderNo);
    if (!r || r.status !== '待审核') {
      closeModal();
      render();
      return toast('该申请已被处理，无法撤回', 'err');
    }
    r.status = '已撤回';
    r.finishedAt = D.nowStr();
    r.auditRemark = '代理商主动撤回线下充值审核申请';
    D.saveState(ST);
    D.pushAgentOpLog('撤回充值申请', payOrderNo, `撤回线下对公充值申请：原申报金额=${fmtMoney(r.amount)}；银行流水号=${r.bankSerial}`);
    closeModal();
    render();
    toast(`已撤回线下充值申请 ${payOrderNo}`, 'ok');
  }

  function showRechargeDetailModal(payOrderNo) {
    const r = (ST.rechargeOrders || []).find(x => x.payOrderNo === payOrderNo);
    if (!r) return toast('未找到该充值申请', 'err');
    const body = `
      ${kvRow('申请编号', `<span class="mono">${esc(r.payOrderNo)}</span>${copyBtnHtml(r.payOrderNo)}`)}
      ${kvRow('申请状态', statusTag(r.status))}
      ${kvRow('打款方式', esc(r.subMethod || '--'))}
      ${kvRow('打款金额', `<b class="amt" style="color:var(--color-success)">${fmtMoney(r.amount)}</b>`)}
      ${kvRow('付款户名', esc(r.payerName || '--'))}
      ${kvRow('付款开户行', esc(r.payerBankName || (r.payerBank || '').split(' · ')[0] || '--'))}
      ${kvRow('付款银行账号', `<span class="mono">${esc(r.payerBankAcc || (r.payerBank || '').split(' · ')[1] || '--')}</span>`)}
      ${kvRow('收款对公专户', esc(r.receiverAccount || '--'))}
      ${kvRow('银行流水号', r.bankSerial ? `<span class="mono">${esc(r.bankSerial)}</span>${copyBtnHtml(r.bankSerial)}` : '--')}
      ${kvRow('实际打款日期', esc(r.arrivalDate || '--'))}
      ${kvRow('关联钱包流水号', r.walletTxNo ? `<span class="mono">${esc(r.walletTxNo)}</span>${copyBtnHtml(r.walletTxNo)}` : '--')}
      ${kvRow('申请人', esc(r.operator || r.applicantName || '--'))}
      ${kvRow('申请时间', esc(r.createdAt || '--'))}
      ${r.auditor ? kvRow('审核人', esc(r.auditor)) : ''}
      ${r.finishedAt ? kvRow(r.status === '已撤回' ? '撤回时间' : '审核时间', esc(r.finishedAt)) : ''}
      ${r.auditRemark ? kvRow(r.status === '已驳回' ? '驳回原因' : '审核意见', esc(r.auditRemark)) : ''}
      ${kvRow('备注', esc(r.remark || '--'))}
      ${r.voucherUrl ? `
        <div class="sec-t" style="margin-top:16px"><span>银行回单凭证</span></div>
        <div style="text-align:center;padding:12px;background:#f8fafc;border:1px solid var(--color-divider);border-radius:8px">
          <img src="${esc(r.voucherUrl)}" alt="银行回单凭证" style="max-width:100%;border-radius:6px">
        </div>
      ` : ''}
    `;
    openDrawer(`<span>充值申请详情</span> ${statusTag(r.status)}`, body, false, true);
  }

  function showWithdrawInfoModal(wdNo) {
    const wl = D.computeUnifiedWallet(ST);
    const t = wl.ledgers.find(x => x.wdNo === wdNo);
    if (!t) return;
    const body = `
      <div class="kv-grid">
        <div class="kv-item"><span>提现单号</span><span><b class="mono">${esc(t.wdNo)}</b></span></div>
        <div class="kv-item"><span>提现状态</span><span>${statusTag(t.wdStatus)}</span></div>
        <div class="kv-item"><span>开票提现金额</span><span><b>${fmtMoney(t.wdAmt)}</b>（发票税率 ${t.wdRate}%）</span></div>
        <div class="kv-item"><span>钱包实扣金额</span><span><b>${fmtMoney(Math.abs(t.amount))}</b></span></div>
        <div class="kv-item" style="grid-column:span 2"><span>收款对公账户</span><span>${esc(t.wdBank)}</span></div>
        <div class="kv-item"><span>申请时间</span><span>${esc(t.time)}</span></div>
        <div class="kv-item"><span>银行打款流水号</span><span><span class="mono">${esc(t.payNo || '--')}</span></span></div>
      </div>
    `;
    openModal(`钱包提现记录 · ${wdNo}`, body, `
      <button type="button" class="btn" data-act="goWithdrawPage">前往提现申请页管理</button>
      <button type="button" class="btn pri" data-act="closeModal">关闭</button>
    `);
  }

  /* =========================================================================
   * 演示说明面板（#demo-fab + demoPanelRender，承载全部模拟与异常触发按钮）
   * ========================================================================= */
  const DEMO_DOCS = {
    agentProfile: {
      t: '客户管理 · 代理商档案',
      d: '只读展示当前登录代理商主体信息，维护本代理商收货地址列表（默认地址固定排首行；受「运营后台合同管理 › 代理商档案 · 收货地址维护 ∩ 代理商角色权限」双重控制）。\n【校验规则】收货人限 1～20 字；联系电话须为 11 位有效手机号；详细地址限 1～50 字。首条新增自动设为默认，默认地址不可删除。',
    },
    mcStat: {
      t: '德育点评卡 · 办理统计与批次支付',
      d: '涵盖「办理汇总 / 全部订单 / 待支付 / 待生产 / 生产中 / 已发货 / 已收货」，受两级权限控制（发货在平台合同管理中默认关闭）。\n【支付前一致性强拦截铁律】\n点击「支付 / 确认支付」及确认框「确认」时均强制比对初始快照与实时状态；一旦发生部分 DK 取消、整批全部取消或运营调整渠道单价，绝不静默改写金额，立即阻断并 Toast「订单有变化，请刷新后重试」。',
    },
    mcOrder: {
      t: '德育点评卡 · 办理明细',
      d: '按单条办理记录（DK）展示、导出、执行单条 DK 取消/退款（待支付/待生产）及提交单条 DK 售后退款申请（生产中/已发货）。\n【关键边界】1. 待生产单条 DK 存在待审核退款申请 MA 时禁止取消并提示先撤回或等审核完结；2. 售后退款弹窗固定提示「售后退款申请通过后仅退回款项，不自动作废已制成的实体点评卡」；3. 提交瞬间剩余可退张数变小保留原输入提示最新上限。',
    },
    mcRefundApply: {
      t: '德育点评卡 · 退款申请',
      d: '展示本代理商提交的全部退款申请（MA），待审核状态支持「撤回」。\n【已收货不可逆撤回防呆警示】若等待审核期间所属批次已变为已收货，点击撤回时升级警示：「当前订单已收货，撤回后将无法再次提交退款申请，确认撤回吗？」。',
    },
    walletMgmt: {
      t: '财务管理 · 钱包管理',
      d: '本代理商预充值钱包，支持线下打款审核（WRA，含公对公打款 / 私人对公打款）。\n【充值校验规则】1. 单次充值范围 100.00～5,000,000.00 元（最多两位小数），从批次支付余额不足跳来自动带入 max(差额, 100.00)，差额不足 100 元展示辅助说明；2. 待审核线下申请最多同时存在 5 笔，实际打款日期限制近 90 天内且不得晚于今天。',
    },
  };

  window.renderDemo = function () {
    if (typeof window.demoPanelRender !== 'function') return;
    const doc = DEMO_DOCS[UI.page] || DEMO_DOCS.mcStat;
    const pendingRefund = (ST.refundApplies || []).find(x => x.status === '待审核');
    const pendingOfflineRc = (ST.rechargeOrders || []).find(x => x.channelType === 'OFFLINE_AUDIT' && x.status === '待审核');
    const shipPermOn = hasPerm('MC_STAT_SHIP');
    const curDynamicPermKey = UI.page === 'agentProfile' ? 'AGENT_ADDRESS_MANAGE'
      : UI.page === 'mcOrder' ? 'MC_ORDER_CANCEL'
      : UI.page === 'mcRefundApply' ? 'MC_REFUND_WITHDRAW'
      : UI.page === 'walletMgmt' ? 'WALLET_RECHARGE'
      : 'MC_STAT_ORDER';
    const isDynRevoked = Boolean(UI.revokedPerms[curDynamicPermKey]);

    const acts = [
      `<button type="button" onclick="mcDemoAct('newOrder')">模拟学校提单（生成待支付批次与顶栏待办）</button>`,
      `<button type="button" onclick="mcDemoAct('simColleagueClaim')">模拟本代理商同事正在处理待支付待办（软认领）</button>`,
      `<button type="button" onclick="mcDemoAct('toggleShip')">${shipPermOn ? '模拟平台收回本代理商「发货」权限' : '模拟平台开通本代理商「发货」权限'}</button>`,
      `<button type="button" onclick="mcDemoAct('toggleDynamicRevoke')">${isDynRevoked ? '恢复当前页动态收回的操作权限 ✓' : '模拟动态收回当前操作权限（点击按钮当场置灰拦截）'}</button>`,
      `<button type="button" onclick="mcDemoAct('simCancelPartPaidBeforePay')">模拟支付前学校取消部分 DK（触发“订单有变化，请刷新后重试”）</button>`,
      `<button type="button" onclick="mcDemoAct('simPriceChangeBeforePay')">模拟支付前运营调整渠道单价（触发“订单有变化，请刷新后重试”）</button>`,
      `<button type="button" onclick="mcDemoAct('simWaitProdChangeBeforeCancel')">模拟待生产整批取消前订单变更（触发“批次订单有变化”）</button>`,
      `<button type="button" onclick="mcDemoAct('simLackUnder100')">模拟批次支付余额差 ¥40（小于 100 元跳转充值带入 ¥100.00）</button>`,
      `<button type="button" onclick="mcDemoAct('simLackOver100')">模拟批次支付余额差 ¥680（大于 100 元跳转充值带入差额）</button>`,
      `<button type="button" onclick="mcDemoAct('simCancelWithPendingRa')">模拟单条待生产 DK 存在在审退款申请时点取消（触发互斥拦截）</button>`,
      `<button type="button" onclick="mcDemoAct('simPostRecvWithdrawRa')">模拟订单已收货后撤回在审退款申请（触发不可逆警示）</button>`,
      pendingRefund ? `<button type="button" onclick="mcDemoAct('approveRefund')">模拟运营审核通过退款申请（经办人+管理员双收信）</button>` : '',
      pendingRefund ? `<button type="button" onclick="mcDemoAct('rejectRefund')">模拟运营审核驳回退款申请（经办人+管理员双收信）</button>` : '',
      pendingOfflineRc ? `<button type="button" onclick="mcDemoAct('approveOfflineRc')">模拟运营审核通过线下充值（经办人+管理员双收信）</button>` : '',
      pendingOfflineRc ? `<button type="button" onclick="mcDemoAct('rejectOfflineRc')">模拟运营审核驳回线下充值（经办人+管理员双收信）</button>` : '',
      `<button type="button" onclick="mcDemoAct('simPendingRcLimit5')">模拟待审核充值达 5 笔上限（触发提交拦截）</button>`,
      pendingOfflineRc ? `<button type="button" onclick="mcDemoAct('simAuditedBeforeWithdraw')">模拟撤回充值前已被运营审核（触发撤回拦截）</button>` : '',
      rcDraft && rcDraft.channelType === 'OFFLINE_AUDIT' ? `<button type="button" onclick="mcDemoAct('fillSampleReceipt')">填入示例银行回单（线下打款弹窗）</button>` : '',
      `<button type="button" onclick="mcDemoAct('toggleEmpty')">${UI.forceEmpty ? '恢复正常列表数据' : '预览 · 无数据空态（暂无对应数据）'}</button>`,
      `<button type="button" onclick="mcDemoAct('resetAll')">恢复默认演示数据</button>`,
    ].filter(Boolean).join('');

    window.demoPanelRender({
      key: 'agent-mc-' + UI.page + '-' + UI.statTab + '-' + UI.walletTab + '-' + Boolean(rcDraft) + '-' + shipPermOn + '-' + isDynRevoked + '-' + UI.forceEmpty,
      t: doc.t,
      d: doc.d,
      acts,
      gen: '',
    });
  };

  window.mcDemoAct = function (kind) {
    const ctx = getIdentityContext();
    if (kind === 'newOrder') {
      openNewOrderModal();
    } else if (kind === 'simColleagueClaim') {
      const b = buildStatBatches().find(x => x.status === '待下单');
      if (!b) return toast('当前暂无待下单批次可模拟同事软认领', 'err');
      try {
        const s = JSON.parse(localStorage.getItem(D.TODO_CLAIM_KEY) || '{}') || {};
        const isOwnerNow = ctx.memberKey === '__owner__';
        s['mc-mp-' + b.payBatchNo] = {
          by: isOwnerNow ? 'agent-user-hangzhou-lin' : '__owner__',
          name: isOwnerNow ? '林晓雨' : '陈经理',
          at: Date.now() - 2 * 60000,
        };
        localStorage.setItem(D.TODO_CLAIM_KEY, JSON.stringify(s));
      } catch {}
      toast(`已模拟同事正在处理批次 ${b.payBatchNo}，请打开顶栏「待办」查看处理中标签并点击体验防撞单提示`, 'ok');
    } else if (kind === 'toggleShip') {
      ST.shipEnabled = !hasPerm('MC_STAT_SHIP');
      try {
        const mirror = JSON.parse(localStorage.getItem(D.PERM_MIRROR_KEY) || 'null');
        if (mirror?.agents?.[ctx.agentId]) {
          const ag = mirror.agents[ctx.agentId];
          ag.contractFeatureIds ||= [];
          if (ST.shipEnabled) {
            if (!ag.contractFeatureIds.includes('MC_STAT_SHIP')) ag.contractFeatureIds.push('MC_STAT_SHIP');
            Object.values(ag.members || {}).forEach(m => {
              if (m.isOwner || m.roleFeatureIds?.includes('MC_STAT_SHIP') || m.roleName?.includes('点评卡')) {
                if (!m.roleFeatureIds.includes('MC_STAT_SHIP')) m.roleFeatureIds.push('MC_STAT_SHIP');
                if (!m.effectiveFeatureIds.includes('MC_STAT_SHIP')) m.effectiveFeatureIds.push('MC_STAT_SHIP');
              }
            });
          } else {
            ag.contractFeatureIds = ag.contractFeatureIds.filter(x => x !== 'MC_STAT_SHIP');
            Object.values(ag.members || {}).forEach(m => {
              m.effectiveFeatureIds = (m.effectiveFeatureIds || []).filter(x => x !== 'MC_STAT_SHIP');
            });
          }
          localStorage.setItem(D.PERM_MIRROR_KEY, JSON.stringify(mirror));
        }
      } catch {}
      D.saveState(ST);
      render();
      toast(ST.shipEnabled ? '已模拟平台合同开通「办理统计 › 发货」权限' : '已模拟平台合同收回「办理统计 › 发货」权限', 'ok');
    } else if (kind === 'toggleDynamicRevoke') {
      const key = UI.page === 'agentProfile' ? 'AGENT_ADDRESS_MANAGE'
        : UI.page === 'mcOrder' ? 'MC_ORDER_CANCEL'
        : UI.page === 'mcRefundApply' ? 'MC_REFUND_WITHDRAW'
        : UI.page === 'walletMgmt' ? 'WALLET_RECHARGE'
        : 'MC_STAT_ORDER';
      if (UI.revokedPerms[key]) {
        delete UI.revokedPerms[key];
        render();
        toast(`已恢复权限（${key}）`, 'ok');
      } else {
        // 注意：故意不立即重绘隐藏按钮，保留当前界面已渲染按钮供点击时当场触发置灰 +「权限已变更，请重新查看」
        UI.revokedPerms[key] = true;
        toast('已模拟后台动态撤回当前页操作权限，请直接点击页面上的操作/提交按钮验证当场置灰拦截', 'ok');
      }
    } else if (kind === 'simCancelPartPaidBeforePay') {
      let targetBatch = buildStatBatches().find(b => b.status === '待下单' && b.dueAmount > 0 && b.orders.length >= 2);
      if (!targetBatch) targetBatch = buildStatBatches().find(b => b.status === '待下单' && b.dueAmount > 0);
      if (!targetBatch) return toast('当前没有付费待下单批次，请先恢复默认数据或模拟学校提单', 'err');
      if (UI.payBatchKey !== targetBatch.key) {
        openPayBatchSubpage(targetBatch.key);
      }
      // 在后台持久化存储中将其中 1 条付费 DK 标为学校已取消，但故意不自动改写前端已打开的快照
      const freshSt = D.loadState();
      const victim = (freshSt.orders || []).find(o => o.payBatchNo === targetBatch.payBatchNo && (o.status === '待下单' || o.status === '待支付'));
      if (victim) {
        victim.status = '已取消';
        victim.cancelActor = 'SCHOOL';
        victim.cancelTime = D.nowStr();
        victim.cancelReason = '演示：支付前学校端取消了该条付费办理记录 DK';
        victim.excludedFromStats = true;
        D.saveState(freshSt);
      }
      toast(`已在后台模拟学校取消 ${victim?.orderNo || '部分付费 DK'}（前端不自动改金额）；请选好收货地址后点「支付」验证拦截提示“订单有变化，请刷新后重试”`, 'ok');
    } else if (kind === 'simCancelZeroOrderBeforePay') {
      let zeroBatch = buildStatBatches().find(b => b.status === '待下单' && b.dueAmount === 0);
      if (!zeroBatch) return toast('当前没有零元待下单批次，请先恢复默认演示数据', 'err');
      if (UI.payBatchKey !== zeroBatch.key) {
        openPayBatchSubpage(zeroBatch.key);
      }
      const freshSt = D.loadState();
      const victim = (freshSt.orders || []).find(o => o.payBatchNo === zeroBatch.payBatchNo && (o.status === '待下单' || o.status === '待支付'));
      if (victim) {
        victim.status = '已取消';
        victim.cancelActor = 'SCHOOL';
        victim.cancelTime = D.nowStr();
        victim.cancelReason = '演示：零元确认下单前学校取消了免费办理记录 DK';
        victim.excludedFromStats = true;
        D.saveState(freshSt);
      }
      toast('已在后台模拟零元单在确认前被取消；请选择收货地址后点击「确认下单」验证统一拦截提示“订单有变化，请刷新后重试”', 'ok');
    } else if (kind === 'simPriceChangeBeforePay') {
      const targetBatch = buildStatBatches().find(b => b.status === '待下单' && b.dueAmount > 0);
      if (!targetBatch) return toast('当前没有付费待下单批次', 'err');
      if (UI.payBatchKey !== targetBatch.key) {
        openPayBatchSubpage(targetBatch.key);
      }
      try {
        const cat = JSON.parse(localStorage.getItem(D.CATALOG_KEY) || 'null') || {
          products: [
            { id: 'product-mc-rfid-1', productType: '德育点评卡类', modelCode: 'MC-RFID-01', modelName: 'RFID标准点评卡', category: 'RFID点评卡', supplyPrice: 3.50, maxPrice: 10.00, status: '启用' },
            { id: 'product-mc-qr-1', productType: '德育点评卡类', modelCode: 'MC-QR-01', modelName: '二维码标准点评卡', category: '二维码点评卡', supplyPrice: 1.20, maxPrice: 5.00, status: '启用' },
          ],
        };
        const rfid = (cat.products || []).find(p => p.id === 'product-mc-rfid-1' || String(p.category).includes('RFID'));
        if (rfid) rfid.supplyPrice = Number((Number(rfid.supplyPrice || 3.5) + 0.4).toFixed(2));
        localStorage.setItem(D.CATALOG_KEY, JSON.stringify(cat));
      } catch {}
      toast('已模拟运营后台调整渠道供货单价；请点击「支付」验证快照不一致拦截“订单有变化，请刷新后重试”', 'ok');
    } else if (kind === 'simLackUnder100' || kind === 'simLackOver100') {
      const lack = kind === 'simLackUnder100' ? 40.00 : 680.00;
      const b = buildStatBatches().find(x => x.status === '待下单' && x.dueAmount > 0);
      if (b) UI.rcReturnBatchKey = b.key;
      UI.page = 'walletMgmt';
      render();
      openRechargeModal('ONLINE_CORP', lack);
      toast(lack < 100 ? '已模拟订单差额 ¥40.00（不足 100 元自动带入最低充值 ¥100.00 并展示辅助说明）' : '已模拟订单差额 ¥680.00（自动带入实际差额 ¥680.00）', 'ok');
    } else if (kind === 'simCancelWithPendingRa') {
      const freshSt = D.loadState();
      const waitOrd = (freshSt.orders || []).find(o => o.status === '待生产');
      if (!waitOrd) return toast('当前没有待生产办理记录', 'err');
      const it = waitOrd.items?.[0];
      if (!freshSt.refundApplies.some(a => a.orderNo === waitOrd.orderNo && a.status === '待审核')) {
        freshSt.refundApplies.unshift({
          applyNo: D.genNo('MCA', 8),
          orderNo: waitOrd.orderNo,
          batchNo: '',
          itemId: it?.itemId || 'it-demo',
          schoolId: waitOrd.schoolId,
          schoolName: waitOrd.schoolName,
          agentId: ctx.agentId,
          category: D.normalizeCategory(it?.category || 'RFID点评卡'),
          modelName: D.normalizeMoralText(it?.modelName || 'RFID标准点评卡'),
          cardName: it?.cardName || '音乐合唱之星',
          applyQty: 50,
          unitPrice: Number(it?.unitPrice || 3.15),
          refundAmount: Number((50 * Number(it?.unitPrice || 3.15)).toFixed(2)),
          reason: '演示：待审核退款申请锁定中',
          status: '待审核',
          applicantId: 'agent-user-hangzhou-lin',
          applicantName: '林晓雨',
          applicant: '林晓雨（ag_lin）',
          applyTime: D.nowStr(),
        });
        D.saveState(freshSt);
      }
      ST = freshSt;
      UI.page = 'mcOrder';
      UI.orderDetailNo = '';
      render();
      showAgentCancelModal(waitOrd.orderNo);
    } else if (kind === 'simPostRecvWithdrawRa') {
      const freshSt = D.loadState();
      const pendingRa = (freshSt.refundApplies || []).find(a => a.status === '待审核');
      if (!pendingRa) return toast('当前没有待审核退款申请，请先恢复默认数据', 'err');
      const ord = (freshSt.orders || []).find(o => o.orderNo === pendingRa.orderNo);
      if (ord) {
        ord.status = '已收货';
        ord.recvTime = D.nowStr();
        ord.recvActor = 'AUTO_7D';
        D.saveState(freshSt);
      }
      ST = freshSt;
      UI.page = 'mcRefundApply';
      render();
      withdrawRefundApply(pendingRa.applyNo);
    } else if (kind === 'simAutoRecv7d') {
      const freshSt = D.loadState();
      const b = buildStatBatches().find(x => x.status === '已发货');
      if (!b) return toast('当前没有已发货批次', 'err');
      const eightDaysAgo = D.agoFull(8, '10:00:00');
      (freshSt.orders || []).filter(o => o.batchNo === b.batchNo).forEach(o => {
        o.signedTime = eightDaysAgo;
      });
      D.applyAutoReceive7Days(freshSt);
      D.saveState(freshSt);
      ST = freshSt;
      render();
      toast(`已模拟批次 ${b.batchNo} 签收满 7 天自动完成收货`, 'ok');
    } else if (kind === 'approveRefund' || kind === 'rejectRefund') {
      const a = (ST.refundApplies || []).find(x => x.status === '待审核');
      if (!a) return toast('当前没有待审核的退款申请', 'err');
      const t = D.nowStr();
      if (kind === 'approveRefund') {
        const refundNo = D.genNo('MCR', 8), walletTxNo = D.genNo('WL', 8);
        a.status = '已通过';
        a.auditor = '平台运营审核';
        a.auditTime = t;
        a.auditRemark = '核实符合售后核减条件，款项已退回代理商钱包';
        a.refundNo = refundNo;

        const ord = ST.orders.find(o => o.orderNo === a.orderNo);
        const it = (ord?.items || []).find(i => i.itemId === a.itemId) || ord?.items?.[0];
        if (it) it.refundQty = Math.min(Number(it.paidQty || 0), Number(it.refundQty || 0) + Number(a.applyQty || 0));

        ST.refunds.unshift({
          refundNo, applyNo: a.applyNo, orderNo: a.orderNo, batchNo: a.batchNo,
          schoolId: a.schoolId, schoolName: a.schoolName, categories: [D.normalizeCategory(a.category)],
          refundQty: a.applyQty, refundAmount: a.refundAmount, channel: '退回代理商钱包余额', walletTxNo,
          refundType: '代理商部分', countingRule: '保留统计计数', status: '退款成功',
          operator: '平台运营审核', auditor: '平台运营审核', createdAt: t, okAt: t,
          reason: a.reason,
          items: [{ category: D.normalizeCategory(a.category), modelName: a.modelName, cardName: a.cardName, unitPrice: a.unitPrice, qty: a.applyQty }],
        });
        ST.walletTxns.push({
          txNo: walletTxNo, type: '退款退回', method: '售后退款原路退回钱包', amount: Number(a.refundAmount), time: t,
          batchNo: a.batchNo, orderNo: a.orderNo, refundNo, refNo: refundNo,
          summary: `点评卡退款申请审核通过退回钱包 · ${a.schoolName}（${a.cardName} ${a.applyQty}张）`, operator: '平台运营审核',
        });
        D.saveState(ST);
        D.pushSharedNotice({
          id: 'shn-mca-pass-' + a.applyNo,
          type: 'MC_REFUND_PASS',
          category: '退款审核',
          title: '退款审核通过',
          body: `退款申请 ${a.applyNo} 已通过，${fmtMoney(a.refundAmount)} 已退回钱包。`,
          bizNo: a.applyNo,
          agentId: a.agentId || ctx.agentId,
          applicantId: a.applicantId || 'agent-user-hangzhou-lin',
          applicantName: a.applicantName || '林晓雨',
          createdAt: t,
          targetPage: 'mcRefundApply',
        });
        render();
        toast(`已模拟退款审核通过 ${a.applyNo}，已向「经办人 + 本代理商管理员」投递通知（可在顶栏切换使用人验证独立已读状态）`, 'ok');
      } else {
        a.status = '已驳回';
        a.auditor = '平台运营审核';
        a.auditTime = t;
        a.auditRemark = '该批次卡片已完成封装出库且无质量异常，暂不支持核减退款';
        D.saveState(ST);
        D.pushSharedNotice({
          id: 'shn-mca-rej-' + a.applyNo,
          type: 'MC_REFUND_REJECT',
          category: '退款审核',
          title: '退款审核驳回',
          body: `退款申请 ${a.applyNo} 已驳回，请查看原因。`,
          bizNo: a.applyNo,
          agentId: a.agentId || ctx.agentId,
          applicantId: a.applicantId || 'agent-user-hangzhou-lin',
          applicantName: a.applicantName || '林晓雨',
          createdAt: t,
          targetPage: 'mcRefundApply',
        });
        render();
        toast(`已模拟退款审核驳回 ${a.applyNo}，已向「经办人 + 本代理商管理员」投递通知`, 'ok');
      }
    } else if (kind === 'approveOfflineRc' || kind === 'rejectOfflineRc') {
      const r = (ST.rechargeOrders || []).find(x => x.channelType === 'OFFLINE_AUDIT' && x.status === '待审核');
      if (!r) return toast('当前没有待审核的线下打款申请', 'err');
      const t = D.nowStr();
      if (kind === 'approveOfflineRc') {
        const walletTxNo = D.genNo('WL', 8);
        r.status = '已入账';
        r.finishedAt = t;
        r.walletTxNo = walletTxNo;
        r.auditor = '平台财务审核';
        r.auditRemark = '银行对公收款流水与上传回单核对无误，审核通过入账';
        ST.walletTxns.push({
          txNo: walletTxNo, type: '充值', method: '线下对公打款（后台审核入账）', amount: Number(r.amount), time: t,
          payOrderNo: r.payOrderNo, bankSerial: r.bankSerial, refNo: r.payOrderNo,
          summary: `线下对公打款审核通过入账（银行流水 ${r.bankSerial}）`, operator: '平台财务审核',
        });
        D.saveState(ST);
        D.pushSharedNotice({
          id: 'shn-wra-pass-' + r.payOrderNo,
          type: 'OFFLINE_RECHARGE_PASS',
          category: '线下充值审核',
          title: '线下充值审核通过',
          body: `充值申请 ${r.payOrderNo} 已通过，${fmtMoney(r.amount)} 已入账。`,
          bizNo: r.payOrderNo,
          agentId: r.agentId || ctx.agentId,
          applicantId: r.applicantId || 'agent-user-hangzhou-lin',
          applicantName: r.applicantName || '林晓雨',
          createdAt: t,
          targetPage: 'settleDetails',
        });
        render();
        toast(`线下充值 ${r.payOrderNo} 已审核入账，已向「经办人 + 本代理商管理员」投递通知`, 'ok');
      } else {
        r.status = '已驳回';
        r.finishedAt = t;
        r.auditor = '平台财务审核';
        r.auditRemark = '上传回单金额与实际银行到账流水不一致，请核对后重新申请';
        D.saveState(ST);
        D.pushSharedNotice({
          id: 'shn-wra-rej-' + r.payOrderNo,
          type: 'OFFLINE_RECHARGE_REJECT',
          category: '线下充值审核',
          title: '线下充值审核驳回',
          body: `充值申请 ${r.payOrderNo} 已驳回，请查看原因。`,
          bizNo: r.payOrderNo,
          agentId: r.agentId || ctx.agentId,
          applicantId: r.applicantId || 'agent-user-hangzhou-lin',
          applicantName: r.applicantName || '林晓雨',
          createdAt: t,
          targetPage: 'settleDetails',
        });
        render();
        toast(`已模拟驳回线下充值 ${r.payOrderNo}（可在充值记录中点击「重新申请」验证带入原资料重提）`, 'ok');
      }
    } else if (kind === 'simWaitProdChangeBeforeCancel') {
      const pool = buildStatBatches().find(b => b.status === '待生产');
      if (!pool) return toast('当前没有待生产批次，请先恢复默认演示数据', 'err');
      UI.page = 'mcStat';
      UI.statTab = 'waitProd';
      render();
      showCancelWaitProdBatchModal(pool.key);
      const freshSt = D.loadState();
      const victim = (freshSt.orders || []).find(o => o.status === '待生产' && pool.orders.some(x => x.orderNo === o.orderNo));
      if (victim) {
        victim.status = '生产中';
        victim.batchNo = D.genNo('MC', 8);
        victim.confirmTime = D.nowStr();
        D.saveState(freshSt);
      }
      toast('已模拟后台同步将该待生产批次转为生产中；请填写说明后点击「确认退款/取消」验证“批次订单有变化，请刷新后重试”拦截', 'ok');
    } else if (kind === 'simPendingRcLimit5') {
      const freshSt = D.loadState();
      freshSt.rechargeOrders ||= [];
      const curCnt = freshSt.rechargeOrders.filter(r => r.channelType === 'OFFLINE_AUDIT' && r.status === '待审核').length;
      const need = Math.max(0, 5 - curCnt);
      const prof = window.ZXHMoralCrossHub ? window.ZXHMoralCrossHub.resolveAgentProfile(ctx.agentId) : null;
      const companyName = ctx.agentInfo?.customerName || prof?.companyName || ST.companyName || ST.agentName;
      for (let i = 0; i < need; i++) {
        const ser = 'DEMO' + Date.now() + String(i);
        freshSt.rechargeOrders.unshift({
          payOrderNo: D.genNo('WRA', 8),
          channelType: 'OFFLINE_AUDIT',
          channelLabel: '线下打款后台审核',
          subMethod: '公对公打款',
          payTransferMode: 'CORP_TO_CORP',
          amount: 1000.00,
          agentId: ctx.agentId,
          agentName: ST.agentName,
          payerName: companyName,
          payerBankName: '招商银行杭州高新支行',
          payerBankAcc: '571908452710201',
          payerBank: '招商银行杭州高新支行 · 571908452710201',
          receiverAccount: `${D.PLATFORM_RECEIVER.companyName}（${D.PLATFORM_RECEIVER.bankNo}）`,
          bankSerial: ser,
          arrivalDate: D.todayStr(),
          status: '待审核',
          walletTxNo: '',
          createdAt: D.nowStr(),
          finishedAt: '',
          applicantId: ctx.memberKey,
          applicantName: ctx.memberName,
          operator: ctx.operatorDisplay,
          voucherUrl: D.makeBankReceiptSvg(companyName, 1000.00, ser, D.nowStr()),
          remark: `演示补齐待审核上限第 ${curCnt + i + 1} 笔`,
        });
      }
      D.saveState(freshSt);
      ST = freshSt;
      UI.page = 'walletMgmt';
      render();
      openRechargeModal('OFFLINE_AUDIT');
      toast('已补齐 5 笔待审核线下充值申请，请在弹窗点击「确认」验证 5 笔上限拦截', 'ok');
    } else if (kind === 'simAuditedBeforeWithdraw') {
      const r = (ST.rechargeOrders || []).find(x => x.channelType === 'OFFLINE_AUDIT' && x.status === '待审核');
      if (!r) return toast('当前没有待审核的线下充值申请', 'err');
      UI.page = 'walletMgmt';
      render();
      withdrawOfflineRecharge(r.payOrderNo);
      const freshSt = D.loadState();
      const target = (freshSt.rechargeOrders || []).find(x => x.payOrderNo === r.payOrderNo);
      if (target && target.status === '待审核') {
        target.status = '已入账';
        target.finishedAt = D.nowStr();
        target.auditor = '平台财务审核';
        target.auditRemark = '演示：代理商撤回前平台已完成审核入账';
        D.saveState(freshSt);
      }
      toast(`已模拟平台在撤回确认前审核通过 ${r.payOrderNo}；请点击弹窗「确认撤回」验证“该申请已被处理，无法撤回”拦截`, 'ok');
    } else if (kind === 'fillSampleReceipt') {
      if (rcDraft && rcDraft.channelType === 'OFFLINE_AUDIT') {
        pullRechargeDraft();
        if (!rcDraft.amount) rcDraft.amount = '5000.00';
        if (!rcDraft.arrivalDate) rcDraft.arrivalDate = D.todayStr();
        if (!rcDraft.bankSerial) rcDraft.bankSerial = 'CMB' + Date.now();
        rcDraft.voucherName = `${rcDraft.payerName || '企业网银'}_电子银行回单.png`;
        rcDraft.voucherUrl = D.makeBankReceiptSvg(rcDraft.payerName || ST.agentName, Number(rcDraft.amount || 5000), rcDraft.bankSerial, rcDraft.arrivalDate);
        delete rcDraft.errors.voucher;
        delete rcDraft.errors.bankSerial;
        delete rcDraft.errors.arrivalDate;
        renderRechargeModal();
        toast('已填入示例银行电子回单', 'ok');
      } else {
        toast('请先打开「钱包充值」弹窗', 'err');
      }
    } else if (kind === 'toggleEmpty') {
      UI.forceEmpty = !UI.forceEmpty;
      render();
      toast(UI.forceEmpty ? '已切换为无数据空态预览（隐藏分页栏，显示暂无对应数据）' : '已恢复正常数据展示');
    } else if (kind === 'resetAll') {
      ST = D.resetState();
      UI.forceEmpty = false;
      UI.revokedPerms = {};
      UI.orderDetailNo = '';
      UI.payBatchKey = '';
      UI.rcReturnBatchKey = '';
      closeModal();
      closeDrawer();
      render();
      toast('已恢复默认演示数据', 'ok');
    }
    if (document.getElementById('demo-pop')?.classList.contains('show')) window.renderDemo();
  };

  /* =========================================================================
   * 主渲染路由与全局事件委派
   * ========================================================================= */
  function render() {
    closeDtp();
    const root = document.getElementById('mc-root');
    if (!root) return;
    if (UI.page === 'agentProfile') root.innerHTML = renderProfilePage();
    else if (UI.page === 'mcStat') root.innerHTML = renderStatPage();
    else if (UI.page === 'mcOrder') root.innerHTML = renderOrdersPage();
    else if (UI.page === 'mcRefund' || UI.page === 'mcRefundFlow') root.innerHTML = renderRefundsPage();
    else if (UI.page === 'mcRefundApply') root.innerHTML = renderRefundApplyPage();
    else if (UI.page === 'walletMgmt') root.innerHTML = renderWalletPage();
    else root.innerHTML = renderStatPage();

    if (document.getElementById('demo-pop')?.classList.contains('show')) {
      window.renderDemo?.();
    }
  }

  function navigateShell(pageId, extraParams = {}) {
    const map = {
      agentProfile: 'agentProfile',
      mcStatisticsHandle: 'mcStat',
      mcTransactionDetails: 'mcOrder',
      mcRefundOrder: 'mcRefund',
      mcRefundTransaction: 'mcRefund',
      mcRefundApply: 'mcRefundApply',
      walletMgmt: 'walletMgmt',
    };
    if (window.parent && window.parent !== window && window.parent.UnifiedShell?.navigate) {
      window.parent.UnifiedShell.navigate(pageId, extraParams);
    } else if (map[pageId]) {
      switchTarget(map[pageId], extraParams);
    } else {
      toast('请在统一外壳中跳转至对应模块');
    }
  }

  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset?.szScope) {
      const sc = el.dataset.szScope;
      setSz(sc, Number(el.value));
      setP(sc, 1);
      render();
      return;
    }
    if (el.dataset?.fScope && el.dataset?.fKey) {
      const scope = el.dataset.fScope, key = el.dataset.fKey;
      const f = getF(scope);
      f[key] = el.value;
      if (scope === 'mc_order' && key === 'status') UI.orderKpi = '';
      if (key === 'prov') { f.city = ''; f.dist = ''; render(); }
      else if (key === 'city') { f.dist = ''; render(); }
      return;
    }

    // 模拟学校提单联动：切换目标学校 -> 重载该校德育评价两级指标库 + 该校默认单次张数与套餐款式
    if (el.id === 'no-school' && newOrderDraft) {
      const sc = ST.schools.find(s => s.id === el.value) || ST.schools[0];
      newOrderDraft = buildDraftForSchool(sc);
      renderNewOrderModal();
      return;
    }
    if (el.dataset?.noModel != null && newOrderDraft) {
      pullNewOrderDraft();
      const idx = Number(el.dataset.noModel);
      if (newOrderDraft.cards?.[idx]?.errors) delete newOrderDraft.cards[idx].errors.model;
      renderNewOrderModal();
      return;
    }
    // 两级指标维度联动：先选一级维度 -> 联动二级维度 -> 联动指定点评项
    if (el.dataset?.noDim1 != null && newOrderDraft) {
      pullNewOrderDraft();
      const idx = Number(el.dataset.noDim1);
      const card = newOrderDraft.cards?.[idx];
      if (card) {
        const sc = ST.schools.find(s => s.id === newOrderDraft.schoolId) || ST.schools[0];
        const tree = D.getSchoolIndicatorTree(sc);
        const d1 = tree.find(x => x.id === el.value) || tree[0];
        card.firstDimId = d1?.id || '';
        card.secondDimId = d1?.children?.[0]?.id || '';
        card.evalItem = '';
        if (card.errors) delete card.errors.dim;
      }
      renderNewOrderModal();
      return;
    }
    if (el.dataset?.noDim2 != null && newOrderDraft) {
      pullNewOrderDraft();
      const idx = Number(el.dataset.noDim2);
      const card = newOrderDraft.cards?.[idx];
      if (card) {
        card.secondDimId = el.value;
        card.evalItem = '';
        if (card.errors) delete card.errors.dim;
      }
      renderNewOrderModal();
      return;
    }

    // 办理记录详情子页面：卡号与二维码过滤与分页大小
    if (el.id === 'od-card-cat') { UI.orderCardFilter.cat = el.value; UI.orderCardFilter.page = 1; render(); return; }
    if (el.id === 'od-card-st') { UI.orderCardFilter.st = el.value; UI.orderCardFilter.page = 1; render(); return; }
    if (el.id === 'od-card-size') { UI.orderCardFilter.size = Number(el.value) || 10; UI.orderCardFilter.page = 1; render(); return; }

    // 退款单单行即时筛选（与顶部类型卡片双向同步）
    if (el.id === 'rf-tp-sel') { UI.rf.tp = el.value; UI.rf.kpi = el.value; setP('mc_refund', 1); render(); return; }
    if (el.id === 'rf-dt-sel') { UI.rf.dt = el.value; setP('mc_refund', 1); render(); return; }
    if (el.id === 'rf-d1') { UI.rf.d1 = el.value; setP('mc_refund', 1); render(); return; }
    if (el.id === 'rf-d2') { UI.rf.d2 = el.value; setP('mc_refund', 1); render(); return; }

    // 退款申请单行即时筛选
    if (el.id === 'ra-st-sel') { UI.ra.kpi = el.value; setP('mc_apply', 1); render(); return; }
    if (el.id === 'ra-dt-sel') { UI.ra.dt = el.value; setP('mc_apply', 1); render(); return; }
    if (el.id === 'ra-d1') { UI.ra.d1 = el.value; setP('mc_apply', 1); render(); return; }
    if (el.id === 'ra-d2') { UI.ra.d2 = el.value; setP('mc_apply', 1); render(); return; }

    // 待支付/待生产「取消办理 / 直接退款」弹窗复选框
    if (el.id === 'drf-card-chk' && preCancelDraft) {
      preCancelDraft.checked = el.checked;
      preCancelDraft.qtyErr = '';
      refreshPreCancelModalDom();
      return;
    }

    // 申请退款弹窗多选复选框
    if (el.dataset?.agRfChk != null && refundDraft) {
      const idx = Number(el.dataset.agRfChk);
      if (refundDraft.entries[idx]) {
        refundDraft.entries[idx].checked = el.checked;
        refreshRefundDraftDom();
      }
      return;
    }

    if (el.dataset?.rcTmode && rcDraft) {
      pullRechargeDraft();
      rcDraft.payTransferMode = el.dataset.rcTmode;
      if (rcDraft.payTransferMode === 'CORP_TO_CORP') {
        const corpAccts = getAgentCorpBankAccounts();
        const acct = corpAccts.find(a => a.id === rcDraft.corpAcctId) || corpAccts[0] || null;
        rcDraft.corpAcctId = acct ? acct.id : '';
        rcDraft.payerName = acct ? acct.name : rcDraft.companyName;
        rcDraft.payerBankName = acct ? acct.bank : '';
        rcDraft.payerBankAcc = acct ? acct.no : '';
        rcDraft.payerBank = (rcDraft.payerBankName && rcDraft.payerBankAcc) ? `${rcDraft.payerBankName} · ${rcDraft.payerBankAcc}` : '';
      } else {
        rcDraft.corpAcctId = '';
        rcDraft.payerName = '';
        rcDraft.payerBankName = '';
        rcDraft.payerBankAcc = '';
        rcDraft.payerBank = '';
      }
      delete rcDraft.errors.payerName;
      delete rcDraft.errors.payerBankName;
      delete rcDraft.errors.payerBankAcc;
      renderRechargeModal();
      return;
    }
    if (el.id === 'rc-corp-acct' && rcDraft) {
      pullRechargeDraft();
      const acct = getAgentCorpBankAccounts().find(a => a.id === el.value);
      rcDraft.corpAcctId = el.value;
      if (acct) {
        rcDraft.payerName = acct.name;
        rcDraft.payerBankName = acct.bank;
        rcDraft.payerBankAcc = acct.no;
        rcDraft.payerBank = `${acct.bank} · ${acct.no}`;
        delete rcDraft.errors.payerName;
        delete rcDraft.errors.payerBankName;
        delete rcDraft.errors.payerBankAcc;
      }
      renderRechargeModal();
      return;
    }
    if (el.id === 'rc-file' && rcDraft) {
      const file = el.files?.[0];
      if (!file) return;
      pullRechargeDraft();
      const hub = window.ZXHMoralCrossHub;
      if (hub && typeof hub.validateUploadFileBinary === 'function') {
        hub.validateUploadFileBinary(file, 'VOUCHER').then(res => {
          if (!res.ok) {
            el.value = '';
            rcDraft.errors.voucher = res.error;
            renderRechargeModal();
            toast(res.error, 'err');
            return;
          }
          rcDraft.voucherName = res.name;
          rcDraft.voucherSize = res.size;
          rcDraft.voucherMime = res.mime;
          if (res.mime === 'application/pdf') {
            rcDraft.voucherUrl = D.makeBankReceiptSvg(
              rcDraft.payerName || rcDraft.companyName || ST.agentName,
              Number(rcDraft.amount || 5000),
              rcDraft.bankSerial || res.name,
              rcDraft.arrivalDate,
              '已校验真实 PDF 银行回单 · ' + res.name
            );
          } else {
            rcDraft.voucherUrl = res.dataUrl;
          }
          delete rcDraft.errors.voucher;
          renderRechargeModal();
        });
        return;
      }
      if (file.size <= 0) {
        el.value = '';
        return toast('文件为空（0 字节），请重新选择非空有效文件', 'err');
      }
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      const maxSize = (isPdf ? 20 : 10) * 1024 * 1024;
      if (file.size > maxSize) return toast(isPdf ? 'PDF 回单不能超过 20MB' : '图片回单不能超过 10MB', 'err');
      rcDraft.voucherName = file.name;
      const rd = new FileReader();
      rd.onload = () => { rcDraft.voucherUrl = String(rd.result || ''); delete rcDraft.errors.voucher; renderRechargeModal(); };
      rd.readAsDataURL(file);
    }
  });

  document.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset?.noCardname != null && newOrderDraft) {
      const idx = Number(el.dataset.noCardname);
      const cnt = document.getElementById(`no-cardname-cnt-${idx}`);
      if (cnt) cnt.textContent = `${el.value.length}/12`;
      const empty = !el.value.trim();
      const err = document.getElementById(`no-err-cardname-${idx}`);
      if (err) err.textContent = empty ? '请输入点评卡名称' : '';
      el.classList.toggle('err', empty);
      return;
    }
    if (el.dataset?.noGrowth != null && newOrderDraft) {
      const idx = Number(el.dataset.noGrowth);
      const v = Number(el.value);
      const ok = String(el.value).trim() !== '' && Number.isInteger(v) && v >= 1;
      const err = document.getElementById(`no-err-growth-${idx}`);
      if (err) err.textContent = ok ? '' : '请输入奖励分值';
      el.classList.toggle('err', !ok);
      return;
    }
    if (el.dataset?.noQty != null && newOrderDraft) {
      const idx = Number(el.dataset.noQty);
      const sc = ST.schools.find(s => s.id === newOrderDraft.schoolId) || ST.schools[0];
      const pkgCfg = D.getSchoolPkgConfig(sc);
      const v = Number(el.value);
      const ok = String(el.value).trim() !== '' && Number.isInteger(v) && v >= pkgCfg.paidMin && v <= pkgCfg.paidMax;
      const err = document.getElementById(`no-err-qty-${idx}`);
      if (err) err.textContent = ok ? '' : `定制数量须为 ${pkgCfg.paidMin} ~ ${pkgCfg.paidMax} 之间的整数`;
      el.classList.toggle('err', !ok);
      return;
    }
    if (el.id === 'drf-qty-input' && preCancelDraft) {
      preCancelDraft.rawQtyStr = el.value;
      preCancelDraft.qtyErr = '';
      refreshPreCancelModalDom();
      return;
    }
    if (el.id === 'ag-cancel-reason' && preCancelDraft) {
      preCancelDraft.reason = el.value;
      preCancelDraft.reasonErr = '';
      const errEl = document.getElementById('ag-cancel-err');
      if (errEl) errEl.textContent = '';
      el.classList.remove('err');
      return;
    }
    if (el.dataset?.agRfQty != null && refundDraft) {
      const idx = Number(el.dataset.agRfQty);
      const en = refundDraft.entries[idx];
      if (en) {
        en.rawQtyStr = el.value;
        const parsed = Number(el.value);
        en.selQty = (Number.isInteger(parsed) && parsed >= 1 && parsed <= en.refundable) ? parsed : 0;
        refreshRefundDraftDom();
      }
      return;
    }
    if (el.id === 'od-card-kw') {
      UI.orderCardFilter.kw = el.value;
      UI.orderCardFilter.page = 1;
      render();
      const next = document.getElementById('od-card-kw');
      if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
      return;
    }
    if (el.id === 'rf-q-input') {
      UI.rf.q = el.value;
      setP('mc_refund', 1);
      render();
      const next = document.getElementById('rf-q-input');
      if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
      return;
    }
    if (el.id === 'ra-q-input') {
      UI.ra.q = el.value;
      setP('mc_apply', 1);
      render();
      const next = document.getElementById('ra-q-input');
      if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
      return;
    }
    if (el.id === 'rc-amount' && rcDraft) {
      rcDraft.amount = el.value;
    }
  });

  document.addEventListener('click', e => {
    // 自定义日历弹层内交互
    const dtpPop = e.target.closest('.dtp-pop');
    if (dtpPop && DTP) {
      const navBtn = e.target.closest('[data-dtp-nav]');
      if (navBtn) {
        const delta = Number(navBtn.dataset.dtpNav);
        const d = new Date(DTP.year, DTP.month - 1 + delta, 1);
        DTP.year = d.getFullYear();
        DTP.month = d.getMonth() + 1;
        renderDtpPopover();
        return;
      }
      const pickBtn = e.target.closest('[data-dtp-pick]');
      if (pickBtn) {
        const val = pickBtn.dataset.dtpPick;
        const { scope, key } = DTP;
        const f = getF(scope);
        f[key] = val;
        if (key === 'd1' && f.d2 && f.d2 < val) f.d2 = val;
        if (key === 'd2' && f.d1 && f.d1 > val) f.d1 = val;
        closeDtp();
        render();
        return;
      }
      if (e.target.closest('[data-dtp-clear]')) {
        const { scope, key } = DTP;
        getF(scope)[key] = '';
        closeDtp();
        render();
        return;
      }
      return;
    }
    if (DTP && !e.target.closest('.dtp-box')) closeDtp();

    // 物流轨迹浮层点击外部自动关闭
    if (UI.showTrackInBatchModal && currentViewingBatchKey && !e.target.closest('.cd-trk-pop') && !e.target.closest('[data-act="toggleBatchTrack"]')) {
      UI.showTrackInBatchModal = false;
      if (document.getElementById('mc-modal-root')?.innerHTML) showBatchDetailModal(currentViewingBatchKey);
    }

    if (e.target.dataset?.maskClose === 'modal') { closeModal(); return; }
    if (e.target.dataset?.maskClose === 'drawer') { closeDrawer(); return; }
    if (e.target.dataset?.maskClose === 'subdrawer') { closeSubDrawer(); return; }

    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const raw = btn.dataset.act;
    const [act, p1, p2] = raw.split(':');

    switch (act) {
      case 'openDtp':
        e.stopPropagation();
        openDtpPopover(btn, p1, p2);
        break;
      case 'clearDtp':
        e.stopPropagation();
        getF(p1)[p2] = '';
        closeDtp();
        render();
        break;
      case 'copyText': {
        const val = raw.slice('copyText:'.length);
        navigator.clipboard?.writeText(val);
        toast(`已复制：${val}`, 'ok');
        break;
      }
      case 'statTab':
        if (UI.payDraft?.payBatchNo) releaseBatchSoftClaim(UI.payDraft.payBatchNo);
        UI.statTab = p1;
        UI.payBatchKey = '';
        render();
        break;
      case 'openAddrModal':
        openAddressModal(p1);
        break;
      case 'saveAddrModal':
        saveAddressModal(btn);
        break;
      case 'setDefaultAddr':
        setDefaultAgentAddress(p1, btn);
        break;
      case 'deleteAddr':
        confirmDeleteAgentAddress(p1, btn);
        break;
      case 'doDeleteAddr':
        executeDeleteAgentAddress(p1, btn);
        break;
      case 'openPayBatch':
        openPayBatchSubpage(raw.slice('openPayBatch:'.length), btn);
        break;
      case 'refreshPayBatchSnap':
        refreshPayBatchSnapshot();
        break;
      case 'cancelPayBatch':
        if (UI.payDraft?.payBatchNo) releaseBatchSoftClaim(UI.payDraft.payBatchNo);
        UI.payBatchKey = '';
        UI.payDraft = { batchKey: '', payBatchNo: '', addrType: '', postageType: 'COD', addrErr: '', snapshot: null, staleDetected: false };
        closeModal();
        render();
        break;
      case 'pickPayAddr': {
        UI.payDraft.addrType = p1;
        UI.payDraft.addrErr = '';
        const scId = UI.payDraft?.snapshot?.schoolId || '';
        const info = resolveDefaultShippingAddress(p1, scId, ST);
        UI.payDraft.addrSig = info.sig;
        if (!info.complete) toast(info.warnMsg, 'err');
        render();
        break;
      }
      case 'openPayConfirmModal':
        openPayBatchConfirmModal(btn);
        break;
      case 'submitPayBatch':
        submitPayBatch(btn);
        break;
      case 'jumpPayFromOrder': {
        if (!guardPermOrDisable(btn, 'MC_STAT_ORDER')) break;
        const ord = ST.orders.find(x => x.orderNo === p1);
        const stNorm = ord ? (ord.status === '待支付' ? '待下单' : ord.status) : '';
        if (ord && stNorm === '待下单') {
          const pbNo = ord.payBatchNo || ('MP-' + ord.orderNo);
          UI.orderDetailNo = '';
          navigateShell('mcStatisticsHandle', { payBatchKey: 'UNPAID:' + pbNo });
        }
        break;
      }
      case 'addDraftCard':
        if (newOrderDraft) {
          pullNewOrderDraft();
          const sc = ST.schools.find(s => s.id === newOrderDraft.schoolId) || ST.schools[0];
          newOrderDraft.cards.push(buildCardItemDraft(sc, newOrderDraft.cards.length));
          renderNewOrderModal();
        }
        break;
      case 'removeDraftCard':
        if (newOrderDraft && newOrderDraft.cards.length > 1) {
          pullNewOrderDraft();
          newOrderDraft.cards.splice(Number(p1), 1);
          renderNewOrderModal();
        }
        break;
      case 'walletTab': UI.walletTab = p1; render(); break;
      case 'orderKpi':
        UI.orderKpi = (UI.orderKpi === p1 ? '' : p1);
        getF('mc_order').status = UI.orderKpi;
        getA('mc_order').status = UI.orderKpi;
        setP('mc_order', 1);
        render();
        break;
      case 'rfKpi': {
        const nextTp = (UI.rf.kpi === p1 ? '' : p1);
        UI.rf.kpi = nextTp;
        UI.rf.tp = nextTp;
        setP('mc_refund', 1);
        render();
        break;
      }
      case 'raKpi':
        UI.ra.kpi = p1 ? (UI.ra.kpi === p1 ? '' : p1) : '';
        setP('mc_apply', 1);
        render();
        break;
      case 'applyRfFilters':
        setP('mc_refund', 1);
        render();
        break;
      case 'applyRaFilters':
        setP('mc_apply', 1);
        render();
        break;
      case 'resetRfFilters':
        UI.rf = { q: '', tp: '', kpi: '', dt: 'm', d1: '', d2: '', page: 1, size: 20 };
        setP('mc_refund', 1);
        render();
        break;
      case 'resetRaFilters':
        UI.ra = { q: '', kpi: '', dt: 'm', d1: '', d2: '', page: 1, size: 20 };
        setP('mc_apply', 1);
        render();
        break;
      case 'query':
        UI.applied[p1] = { ...getF(p1) };
        setP(p1, 1);
        render();
        break;
      case 'reset':
        UI.filters[p1] = p1 === 'stat_sum' ? { academicYear: D.DEFAULT_ACADEMIC_YEAR } : {};
        UI.applied[p1] = p1 === 'stat_sum' ? { academicYear: D.DEFAULT_ACADEMIC_YEAR } : {};
        if (p1 === 'mc_order') UI.orderKpi = '';
        setP(p1, 1);
        render();
        break;
      case 'page':
        setP(p1, Number(p2));
        render();
        break;
      case 'jumpSchoolOrders': {
        const schoolName = raw.slice('jumpSchoolOrders:'.length);
        const sumA = getA('stat_sum');
        const yr = sumA.academicYear || '';
        const schOrders = (ST.orders || [])
          .filter(o => o && !o.excludedFromStats && o.status !== '待下单' && o.status !== '待支付' && o.schoolName === schoolName && (!yr || orderAcademicYear(o) === yr))
          .sort((x, y) => String(y.submitTime || '').localeCompare(String(x.submitTime || '')));
        let totQty = 0, rfQty = 0, paidAmt = 0, rfAmt = 0;
        const rowsHtml = schOrders.map(o => {
          const m = calcOrderMetrics(o);
          totQty += m.totalQty;
          rfQty += m.refundQty;
          paidAmt += m.paidAmount;
          rfAmt += m.refundAmount;
          const firstIt = o.items?.[0] || {};
          const stDisp = o.status === '待下单' ? '待支付' : o.status;
          return `<tr>
            <td class="mono">${esc(o.orderNo)}</td>
            <td>${esc(m.categories.join('、') || '--')}</td>
            <td>${esc(firstIt.cardName || '--')}</td>
            <td><b>${fmtNum(m.totalQty)}</b></td>
            <td>${fmtNum(m.refundQty)}</td>
            <td class="amt">${fmtMoney(m.paidAmount)}</td>
            <td class="mono">${esc(o.batchNo || '--')}</td>
            <td>${statusTag(stDisp)}</td>
            <td>${esc(o.submitTime || '--')}</td>
          </tr>`;
        }).join('');
        const bodyHtml = `
          <div class="sum-strip" style="margin-bottom:12px">
            <span>学校名称：<b>${esc(schoolName)}</b></span>
            <span>办理学年：<b>${esc(yr || '全部学年')}</b></span>
            <span>办理张数：<b>${fmtNum(totQty)} 张</b>（已退 ${fmtNum(rfQty)} 张）</span>
            <span>实付总额：<b>${fmtMoney(paidAmt)}</b></span>
            <span>已退总额：<b>${fmtMoney(rfAmt)}</b></span>
          </div>
          <div style="max-height:420px;overflow:auto;border:1px solid var(--color-border-light);border-radius:6px">
            <table class="mc-tbl">
              <thead><tr><th>办理编号 DK</th><th>产品类别</th><th>点评卡名称</th><th>办理张数</th><th>退款张数</th><th class="amt">实付金额</th><th>订单批次号</th><th>状态</th><th>提报时间</th></tr></thead>
              <tbody>${rowsHtml || '<tr><td colspan="9" style="text-align:center;color:var(--color-text-muted);padding:28px 0">暂无办理明细记录</td></tr>'}</tbody>
            </table>
          </div>
        `;
        openModal(`${schoolName} · 办理详情`, bodyHtml, `<button type="button" class="btn pri" data-act="closeModal">关闭</button>`, 'xl');
        break;
      }
      case 'viewBatch':
        UI.showTrackInBatchModal = false;
        showBatchDetailModal(raw.slice('viewBatch:'.length));
        break;
      case 'viewBatchTrack':
        UI.showTrackInBatchModal = true;
        showBatchDetailModal(raw.slice('viewBatchTrack:'.length));
        break;
      case 'toggleBatchTrack':
        UI.showTrackInBatchModal = !UI.showTrackInBatchModal;
        if (currentViewingBatchKey) showBatchDetailModal(currentViewingBatchKey);
        break;
      case 'closeBatchTrack':
        UI.showTrackInBatchModal = false;
        if (currentViewingBatchKey) showBatchDetailModal(currentViewingBatchKey);
        break;
      case 'confirmBatch':
        showConfirmBatchModal(raw.slice('confirmBatch:'.length), btn);
        break;
      case 'cancelWaitProdBatch':
        showCancelWaitProdBatchModal(raw.slice('cancelWaitProdBatch:'.length), btn);
        break;
      case 'doCancelWaitProdBatch':
        doCancelWaitProdBatch(raw.slice('doCancelWaitProdBatch:'.length));
        break;
      case 'pickConfirmAddr':
        if (currentConfirmSnap) {
          currentConfirmSnap.addrType = p1 || 'SCHOOL';
          currentConfirmSnap.addrErr = '';
          const pool = buildStatBatches().find(b => b.status === '待生产' && (b.key === currentConfirmSnap.key || b.schoolId === currentConfirmSnap.key));
          const info = pool ? resolveDefaultShippingAddress(currentConfirmSnap.addrType, pool.schoolId, ST) : null;
          currentConfirmSnap.addrSig = info ? info.sig : '';
          renderConfirmBatchModalBody();
        }
        break;
      case 'doConfirmBatch':
        executeConfirmBatch(raw.slice('doConfirmBatch:'.length), btn);
        break;
      case 'receiveBatchModal':
        showReceiveBatchModal(p1, btn);
        break;
      case 'doReceiveBatch':
        executeReceiveBatch(p1, btn);
        break;
      case 'exportPkg':
        showExportPkgModal(p1, false, btn);
        break;
      case 'regenPkgZip':
        showExportPkgModal(p1, true, btn);
        break;
      case 'downloadPkgZip':
        triggerBatchZipDownload(p1);
        break;
      case 'shipModal':
        showShipModal(p1, btn);
        break;
      case 'doShipBatch':
        executeShipBatch(p1, btn);
        break;
      case 'openNewOrderModal':
        openNewOrderModal();
        break;
      case 'submitNewOrder':
        submitNewOrder();
        break;
      case 'openOrderDetail':
        UI.orderDetailNo = p1;
        UI.orderCardFilter = { kw: '', cat: '', st: '', page: 1, size: 10 };
        render();
        window.scrollTo(0, 0);
        break;
      case 'backToOrderList':
        UI.orderDetailNo = '';
        render();
        window.scrollTo(0, 0);
        break;
      case 'cardPage':
        UI.orderCardFilter.page = Math.max(1, Number(p1) || 1);
        render();
        break;
      case 'resetOrderCardFilter':
        UI.orderCardFilter = { kw: '', cat: '', st: '', page: 1, size: UI.orderCardFilter.size || 10 };
        render();
        break;
      case 'downloadOrderVector': {
        const ord = ST.orders.find(x => x.orderNo === p1);
        if (ord) {
          const isRfid = (ord.items?.[0]?.category || '') === 'RFID点评卡';
          const pdfBytes = buildCardVectorPdfBytes(ord.batchNo || ord.orderNo, isRfid ? 'RFID' : 'QR');
          const fileName = `${ord.schoolName}_${ord.items?.[0]?.modelName || '德育点评卡'}_正反面矢量版式_85.5x54mm.pdf`;
          downloadBlob(pdfBytes, fileName, 'application/pdf');
          toast(`已下载 ${fileName}`, 'ok');
        }
        break;
      }
      case 'exportOrderCardsXlsx': {
        if (!guardPermOrDisable(btn, 'MC_ORDER_EXPORT')) break;
        const ord = ST.orders.find(x => x.orderNo === p1);
        if (ord) {
          const cards = buildOrderCards(ord);
          const headers = ['卡号', '产品类别', '款式', '点评卡名称', '一级维度', '二级维度', '点评项', '面值', '卡号状态'];
          const rows = cards.map(c => {
            const dParts = String(c.dimension || '--').split(/[-－/]/);
            const d1 = (dParts[0] || '--').trim();
            const d2 = (dParts.slice(1).join('-') || '--').trim();
            return [c.cardNo, D.normalizeCategory(c.category), c.modelName, c.cardName, d1, d2, c.evalItem || '--', Number(fmtFaceScore(c.growthScore)), c.status];
          });
          const fn = `${ord.orderNo}_${ord.schoolName}_点评卡卡号明细.xlsx`;
          downloadBlob(buildSimpleXlsxBytes('点评卡卡号明细', headers, rows), fn, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
          D.pushAgentOpLog('导出数据', ord.orderNo, `导出本单卡号明细（共 ${rows.length} 张，仅含19位卡号不含二维码链接）`);
          toast(`已导出 ${fn}`, 'ok');
        }
        break;
      }
      case 'jumpOrderDetail':
        jumpToOrderDetail(p1);
        break;
      case 'jumpRefundDrawer':
        jumpToRefundDrawer(p1);
        break;
      case 'jumpApplyDrawer':
        jumpToApplyDrawer(p1);
        break;
      case 'openRefundDrawer':
        showRefundDrawer(p1);
        break;
      case 'openRefundApplyDrawer':
        showRefundApplyDrawer(p1);
        break;
      case 'openConsumeDrawer':
        showOrderOrBatchConsumeDrawer(raw.slice('openConsumeDrawer:'.length), false);
        break;
      case 'openSubConsumeDrawer':
        showOrderOrBatchConsumeDrawer(raw.slice('openSubConsumeDrawer:'.length), true);
        break;
      case 'agentCancelOrder':
        showAgentCancelModal(p1, btn);
        break;
      case 'doAgentCancel':
        executeAgentCancel(p1, btn);
        break;
      case 'openApplyRefundModal':
        openApplyRefundModal(p1, btn);
        break;
      case 'submitApplyRefund':
        submitApplyRefund(btn);
        break;
      case 'withdrawRefundApply':
        withdrawRefundApply(p1, btn);
        break;
      case 'doWithdrawRefundApply':
        executeWithdrawRefundApply(p1, btn);
        break;
      case 'openRechargeModal':
        if (!guardPermOrDisable(btn, 'WALLET_RECHARGE')) break;
        openRechargeModal('ONLINE_CORP', 0);
        break;
      case 'filterRcPending':
        UI.walletTab = 'recharges';
        UI.filters.wl_rc = { channelType: p1, status: p2 };
        UI.applied.wl_rc = { channelType: p1, status: p2 };
        setP('wl_rc', 1);
        render();
        break;
      case 'reapplyOfflineRecharge': {
        if (!guardPermOrDisable(btn, 'WALLET_OFFLINE_APP_OP')) break;
        const src = (ST.rechargeOrders || []).find(x => x.payOrderNo === p1);
        if (src) openRechargeModal('OFFLINE_AUDIT', 0, src);
        break;
      }
      case 'switchRcChannel':
        if (rcDraft) {
          pullRechargeDraft();
          rcDraft.channelType = p1;
          rcDraft.errors = {};
          renderRechargeModal();
        }
        break;
      case 'pickRcAmt':
        if (rcDraft) {
          pullRechargeDraft();
          rcDraft.amount = p1;
          delete rcDraft.errors.amount;
          renderRechargeModal();
        }
        break;
      case 'copyPlatBank': {
        const R = D.PLATFORM_RECEIVER;
        const txt = `户名：${R.companyName}\n开户行：${R.bankName}\n账号：${R.bankNo}`;
        navigator.clipboard?.writeText(txt);
        toast('已复制平台对公收款账户信息', 'ok');
        break;
      }
      case 'submitRecharge':
        submitRecharge(btn);
        break;
      case 'openOnlineCashier':
        openOnlineCashierModal(p1, btn);
        break;
      case 'launchCorpBank':
        launchCorpBank(p1, btn);
        break;
      case 'refreshOnlinePayResult':
        refreshOnlinePayResult(p1, btn);
        break;
      case 'closeOnlinePayOrder':
        closeOnlinePayOrder(p1, btn);
        break;
      case 'withdrawOfflineRecharge':
        withdrawOfflineRecharge(p1, btn);
        break;
      case 'doWithdrawOfflineRecharge':
        doWithdrawOfflineRecharge(p1, btn);
        break;
      case 'openRechargeDetail':
        showRechargeDetailModal(p1);
        break;
      case 'openWithdrawInfo':
        showWithdrawInfoModal(p1);
        break;
      case 'goWalletPage':
        closeModal();
        navigateShell('settleDetails');
        break;
      case 'goWalletRecharge':
        if (!guardPermOrDisable(btn, 'WALLET_RECHARGE')) break;
        closeModal();
        navigateShell('settleDetails', { openRecharge: '1' });
        break;
      case 'goWalletRechargeFromPay': {
        if (!guardPermOrDisable(btn, 'WALLET_RECHARGE')) break;
        const lack = Number(p1 || 0);
        if (UI.payDraft?.payBatchNo) releaseBatchSoftClaim(UI.payDraft.payBatchNo);
        UI.payBatchKey = '';
        openRechargeModal('OFFLINE_AUDIT', lack);
        break;
      }
      case 'returnToPayBatch': {
        const retKey = UI.rcReturnBatchKey;
        UI.rcReturnBatchKey = '';
        closeModal();
        if (retKey) navigateShell('mcStatisticsHandle', { payBatchKey: retKey });
        else navigateShell('mcStatisticsHandle');
        break;
      }
      case 'goWithdrawPage':
        closeModal();
        navigateShell('withdrawals');
        break;
      case 'goBadgeSettle':
        closeModal();
        navigateShell('settleDetails');
        break;
      case 'exportStatXlsx': {
        const batches = buildBatches();
        if (UI.statTab === 'sum') {
          const a = getA('stat_sum');
          const filtered = batches.filter(b =>
            (!a.academicYear || (b.orders[0] && orderAcademicYear(b.orders[0]) === a.academicYear)) &&
            (!a.prov || b.province === a.prov) &&
            (!a.city || b.city === a.city) &&
            (!a.dist || b.district === a.dist) &&
            (!a.school || b.schoolName.includes(a.school.trim()))
          );
          const map = {};
          filtered.forEach(b => {
            if (!map[b.schoolName]) map[b.schoolName] = { region: b.region, schoolName: b.schoolName, qrQty: 0, rfidQty: 0, totalQty: 0, paidAmount: 0, refundQty: 0, refundAmount: 0 };
            const r = map[b.schoolName];
            r.qrQty += b.qrQty || 0; r.rfidQty += b.rfidQty || 0; r.totalQty += b.totalQty || 0;
            r.paidAmount += b.paidAmount || 0; r.refundQty += b.refundQty || 0; r.refundAmount += b.refundAmount || 0;
          });
          const rows = Object.values(map).map(r => [r.region, r.schoolName, r.qrQty, r.rfidQty, r.totalQty, r.paidAmount.toFixed(2), r.refundQty, r.refundAmount.toFixed(2)]);
          if (!rows.length) { toast('当前筛选条件下暂无可导出数据', 'err'); break; }
          downloadBlob(buildSimpleXlsxBytes('代理商德育点评卡办理汇总', ['所在区域', '学校名称', '二维码点评卡(张)', 'RFID点评卡(张)', '办理张数', '实付金额(元)', '退款张数', '退款金额(元)'], rows), '德育点评卡办理汇总.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
          D.pushAgentOpLog('导出数据', '德育点评卡 › 办理统计', `导出办理汇总 Excel（共 ${rows.length} 条）`);
          toast('已导出 德育点评卡办理汇总.xlsx', 'ok');
        } else {
          const statusMap = { unpaid: '待支付', wait: '待生产', prod: '生产中', ship: '已发货', done: '已收货' };
          const targetSt = statusMap[UI.statTab] || '';
          const scope = UI.statTab === 'all' ? 'stat_all' : ('stat_' + UI.statTab);
          const a = getA(scope);
          const list = batches.filter(b =>
            (!targetSt || (targetSt === '待支付' ? (b.status === '待支付' || b.status === '待下单') : b.status === targetSt)) &&
            (!a.academicYear || (b.orders[0] && orderAcademicYear(b.orders[0]) === a.academicYear)) &&
            (!a.prov || b.province === a.prov) &&
            (!a.city || b.city === a.city) &&
            (!a.dist || b.district === a.dist) &&
            (!a.school || b.schoolName.includes(a.school.trim())) &&
            (!a.category || b.categories.includes(a.category)) &&
            (!a.batchNo || ((b.batchNo || '').toLowerCase().includes(a.batchNo.trim().toLowerCase()))) &&
            (!a.status || b.status === a.status) &&
            matchDateRange(b.confirmTime || b.submitTime || b.sortTime, a.d1, a.d2)
          );
          if (!list.length) { toast('当前筛选条件下暂无可导出数据', 'err'); break; }
          const headers = ['订单批次号', '所在区域', '学校名称', '类型总数', '二维码点评卡(张)', 'RFID点评卡(张)', '办理张数', '实付/订单金额(元)', '退款张数', '退款金额(元)', '状态'];
          const rows = list.map(b => [b.batchNo || '--', b.region, b.schoolName, b.itemCount || 0, b.qrQty || 0, b.rfidQty || 0, b.totalQty || 0, Number(b.paidAmount || b.dueAmount || 0).toFixed(2), b.refundQty || 0, Number(b.refundAmount || 0).toFixed(2), b.status === '待下单' ? '待支付' : b.status]);
          const title = `德育点评卡办理统计（${targetSt || '全部订单'}）`;
          downloadBlob(buildSimpleXlsxBytes(title, headers, rows), `${title}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
          D.pushAgentOpLog('导出数据', '德育点评卡 › 办理统计', `导出${title} Excel（共 ${rows.length} 条）`);
          toast(`已导出 ${title}.xlsx`, 'ok');
        }
        break;
      }
      case 'exportOrdersXlsx': {
        if (!guardPermOrDisable(btn, 'MC_ORDER_EXPORT')) break;
        const a = getA('mc_order');
        const activeSt = UI.orderKpi || a.status || '';
        const filteredOrders = [...(ST.orders || [])]
          .sort((x, y) => String(y.submitTime).localeCompare(String(x.submitTime)))
          .filter(o => {
            const m = calcOrderMetrics(o);
            const cardNames = (o.items || []).map(i => `${i.cardName} ${i.dimension} ${i.evalItem || ''}`).join(' ');
            const kw = (a.kw || '').trim().toLowerCase();
            const schKw = (a.school || '').trim();
            if (a.academicYear && orderAcademicYear(o) !== a.academicYear) return false;
            if (a.prov && o.province !== a.prov) return false;
            if (a.city && o.city !== a.city) return false;
            if (a.dist && o.district !== a.dist) return false;
            if (schKw && !o.schoolName.includes(schKw)) return false;
            if (kw && !(o.orderNo.toLowerCase().includes(kw) || (o.payBatchNo || '').toLowerCase().includes(kw) || o.schoolName.toLowerCase().includes(kw) || (o.batchNo || '').toLowerCase().includes(kw) || cardNames.toLowerCase().includes(kw))) return false;
            if (a.category && !m.categories.includes(a.category)) return false;
            if (!matchDateRange(o.submitTime, a.d1, a.d2)) return false;
            if (!activeSt) return true;
            const stNorm = o.status === '待支付' ? '待下单' : o.status;
            return stNorm === activeSt;
          });
        const headers = ['办理编号 DK', '学校名称', '产品类别', '款式', '点评卡名称', '指标维度', '点评项', '面值', '办理张数', '退款张数', '实付金额', '已退金额', '订单批次号 MC', '状态', '提报时间'];
        const rows = filteredOrders.map(o => {
          const m = calcOrderMetrics(o);
          const it = o.items?.[0] || {};
          const stDisp = (o.status === '待下单' || o.status === '待支付') ? '待支付' : o.status;
          return [o.orderNo, o.schoolName, m.categories.join('、'), it.modelName || '--', it.cardName || '--', it.dimension || '--', it.evalItem || '--', Number(fmtFaceScore(it.growthScore)), m.totalQty, m.refundQty, stDisp === '待支付' ? '0.00' : m.paidAmount.toFixed(2), m.refundAmount.toFixed(2), o.batchNo || '--', stDisp, o.submitTime];
        });
        downloadBlob(buildSimpleXlsxBytes('德育点评卡办理明细', headers, rows), '德育点评卡办理明细.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '德育点评卡办理明细', `导出办理明细 Excel（共 ${rows.length} 条）`);
        toast('已导出 德育点评卡办理明细.xlsx', 'ok');
        break;
      }
      case 'exportRefundsXlsx': {
        if (!guardPermOrDisable(btn, 'MC_REFUND_EXPORT')) break;
        const list = getFilteredRefunds(false);
        const headers = ['退款单编号', '办理记录', '学校', '退款金额', '退款类型', '退款张数', '退款单状态', '退回渠道', '关联钱包流水号', '操作人', '发起时间'];
        const rows = list.map(r => [r.refundNo, r.orderNo, r.schoolName, Number(r.refundAmount).toFixed(2), normalizeRefundTypeLabel(r.refundType), r.refundQty, '退款成功', '代理商预充值钱包', r.walletTxNo || '--', r.operator || '--', r.createdAt]);
        downloadBlob(buildSimpleXlsxBytes('德育点评卡退款单', headers, rows), '德育点评卡退款单.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '德育点评卡退款单', `导出退款单 Excel（共 ${rows.length} 条）`);
        toast('已导出 德育点评卡退款单.xlsx', 'ok');
        break;
      }
      case 'exportRefundApplyXlsx': {
        if (!guardPermOrDisable(btn, 'MC_REFUND_APPLY_EXPORT')) break;
        const list = getFilteredApplies(false);
        const headers = ['申请编号', '办理编号', '订单批次号', '学校', '产品类别', '点评卡名称', '退款张数', '申请金额', '申请状态', '驳回原因', '申请人', '申请时间'];
        const rows = list.map(r => [r.applyNo, r.orderNo, r.batchNo || '--', r.schoolName, r.category, r.cardName, r.applyQty, Number(r.refundAmount).toFixed(2), r.status, r.auditRemark || '--', r.applicant, r.applyTime]);
        downloadBlob(buildSimpleXlsxBytes('德育点评卡退款申请', headers, rows), '德育点评卡退款申请.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '德育点评卡退款申请', `导出退款申请 Excel（共 ${rows.length} 条）`);
        toast('已导出 德育点评卡退款申请.xlsx', 'ok');
        break;
      }
      case 'exportWalletLedgersXlsx': {
        const wl = D.computeUnifiedWallet(ST);
        const headers = ['钱包流水号', '变动时间', '业务类型', '通道方式', '变动金额', '变动后可用余额', '关联单号', '摘要说明'];
        const rows = wl.ledgers.map(t => [t.txNo, t.time, t.type, t.method || '--', Number(t.amount).toFixed(2), Number(t.balanceAfter).toFixed(2), t.refNo || '--', t.summary]);
        downloadBlob(buildSimpleXlsxBytes('代理商钱包收支流水', headers, rows), '代理商钱包收支流水.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '钱包收支流水', `导出钱包收支流水 Excel（共 ${rows.length} 条）`);
        toast('已导出 代理商钱包收支流水.xlsx', 'ok');
        break;
      }
      case 'exportRechargeOrdersXlsx': {
        const headers = ['申请单号', '打款方式', '充值金额', '付款户名', '付款账户', '银行流水号', '实际打款日期', '单据状态', '关联钱包流水号', '申请人', '备注', '发起时间', '审核时间'];
        const rows = (ST.rechargeOrders || []).filter(r => r.channelType === 'OFFLINE_AUDIT').map(r => [r.payOrderNo, r.subMethod, Number(r.amount).toFixed(2), r.payerName, r.payerBank, r.bankSerial || '--', r.arrivalDate || '--', r.status, r.walletTxNo || '--', r.operator || r.applicantName || '--', r.remark || '--', r.createdAt, r.finishedAt || '--']);
        downloadBlob(buildSimpleXlsxBytes('钱包充值申请对账单', headers, rows), '代理商钱包充值对账单.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '钱包充值对账单', `导出钱包充值对账单 Excel（共 ${rows.length} 条）`);
        toast('已导出 代理商钱包充值对账单.xlsx', 'ok');
        break;
      }
      case 'closeModal': closeModal(); break;
      case 'closeDrawer': closeDrawer(); break;
      case 'closeSubDrawer': closeSubDrawer(); break;
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (DTP) { closeDtp(); return; }
      if (UI.showTrackInBatchModal && currentViewingBatchKey) {
        UI.showTrackInBatchModal = false;
        showBatchDetailModal(currentViewingBatchKey);
        return;
      }
      if (document.getElementById('mc-subdrawer-root')?.innerHTML) { closeSubDrawer(); return; }
      if (document.getElementById('mc-drawer-root')?.innerHTML) { closeDrawer(); return; }
      if (document.getElementById('mc-modal-root')?.innerHTML) { closeModal(); }
    }
  });

  function switchTarget(target, params = {}) {
    if (!target) return;
    ST = D.loadState();
    if (UI.payDraft?.payBatchNo && (target !== 'mcStat' || !params.payBatchKey)) {
      releaseBatchSoftClaim(UI.payDraft.payBatchNo);
    }
    closeModal();
    closeDrawer();
    UI.page = target === 'mcRefundFlow' ? 'mcRefund' : target;
    if (params.returnBatchKey) {
      UI.rcReturnBatchKey = params.returnBatchKey;
    }
    if (UI.page !== 'mcStat') {
      UI.payBatchKey = '';
    } else if (params.payBatchKey) {
      const pbNo = String(params.payBatchKey).replace(/^UNPAID:/, '');
      const snap = computeLiveMpSnapshot(pbNo);
      if (snap.activeCount > 0) {
        UI.payBatchKey = 'UNPAID:' + pbNo;
        UI.payDraft = {
          batchKey: 'UNPAID:' + pbNo,
          payBatchNo: pbNo,
          addrType: '',
          addrSig: '',
          postageType: 'COD',
          addrErr: '',
          snapshot: snap,
          staleDetected: false,
        };
        setBatchSoftClaim(pbNo);
      } else {
        UI.payBatchKey = '';
        toast(snap.alreadyOrdered ? '该批次已下单' : '该批次已取消', 'err');
      }
    }
    if (params.jumpFilter) {
      try {
        const jf = JSON.parse(params.jumpFilter);
        UI.filters.mc_order = { ...jf };
        UI.applied.mc_order = { ...jf };
        UI.orderKpi = '';
        UI.orderDetailNo = '';
      } catch {}
    } else if (params.orderDetailNo) {
      UI.orderDetailNo = params.orderDetailNo;
      UI.orderCardFilter = { kw: '', cat: '', st: '', page: 1, size: 10 };
    } else if (UI.page !== 'mcOrder') {
      UI.orderDetailNo = '';
    }
    render();
    if (params.openRecharge === '1') {
      const lack = Number(params.lackYuan || 0);
      setTimeout(() => openRechargeModal('OFFLINE_AUDIT', lack), 40);
    } else if (params.openRechargeDetailNo) {
      UI.walletTab = 'recharges';
      render();
      setTimeout(() => showRechargeDetailModal(params.openRechargeDetailNo), 40);
    } else if (params.openRefundNo) {
      setTimeout(() => showRefundDrawer(params.openRefundNo), 40);
    } else if (params.openApplyNo) {
      setTimeout(() => showRefundApplyDrawer(params.openApplyNo), 40);
    }
  }

  window.addEventListener('message', e => {
    if (e.origin !== location.origin) return;
    if (e.data?.channel === 'zxh-shell-nav-v1') {
      if (e.data.type === 'refresh') {
        if (!(UI.page === 'mcStat' && UI.payBatchKey) && !document.getElementById('mc-modal-root')?.innerHTML && !document.getElementById('mc-drawer-root')?.innerHTML) {
          ST = D.loadState();
          render();
        }
        return;
      }
      const target = e.data.target || 'mcStat';
      switchTarget(target, e.data.params || {});
      return;
    }
    if (e.data?.channel === 'zxh-agent-identity-v1') {
      try {
        if (e.data.agentId != null) sessionStorage.setItem('zxh-demo-agent', e.data.agentId);
        if (e.data.memberId != null) sessionStorage.setItem('zxh-demo-agent-member', e.data.memberId);
      } catch {}
      ST = D.loadState();
      if (!UI.payBatchKey) render();
    }
  });

  window.addEventListener('storage', e => {
    if ([D.AGENT_BIZ_KEY, 'zxh_moral_cross_mp_hub_v5', 'zxh_moral_finance_hub_v5', D.CATALOG_KEY, D.PKG_KEY_V3, D.PKG_KEY_V2, D.CHANNEL_STATE_KEY, D.PERM_MIRROR_KEY, D.ACTIVE_IDENTITY_KEY, D.WD_KEY, D.AGS_KEY, D.BADGE_SYNC_KEY].includes(e.key)) {
      // 铁律：当《批次下单》子页面打开时，禁止后台存储变化静默覆盖当前页面展示的快照与金额，确保点击支付/零元确认时准确触发「订单有变化，请刷新后重试」
      if (UI.page === 'mcStat' && UI.payBatchKey) {
        return;
      }
      ST = D.loadState();
      render();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (UI.page === 'mcStat' && UI.payBatchKey) return;
    if (document.getElementById('mc-modal-root')?.innerHTML || document.getElementById('mc-drawer-root')?.innerHTML) return;
    ST = D.loadState();
    render();
  });

  function notifyShellReady() {
    if (document.body) document.body.dataset.unifiedReady = 'true';
    try {
      window.parent?.postMessage({ channel: 'zxh-content-v1', type: 'ready' }, location.origin);
    } catch {}
  }

  function boot() {
    D.syncWalletDeltaSummary(ST);
    const params = new URLSearchParams(location.search);
    const target = params.get('target') || 'mcStat';
    const extra = {};
    for (const [k, v] of params.entries()) extra[k] = v;
    switchTarget(target, extra);
    notifyShellReady();
    window.addEventListener('load', () => setTimeout(notifyShellReady, 40));
  }

  boot();
})();

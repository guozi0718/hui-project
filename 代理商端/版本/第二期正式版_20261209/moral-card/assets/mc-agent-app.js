(() => {
  'use strict';

  const D = window.MCAgentData;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtMoney = n => '¥' + Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtNum = n => Number(n || 0).toLocaleString('zh-CN');

  const KPI_CIRCLE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4l2.5 2.5"/></svg>';
  const COPY_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const CAL_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';

  let ST = D.loadState();

  const UI = {
    page: 'mcStat', // mcStat | mcOrder | mcRefund | mcRefundApply | walletMgmt
    statTab: 'sum', // sum | all | unpaid | wait | prod | ship | done
    payBatchKey: '',
    payDraft: { batchKey: '', addrType: '', postageType: 'COD', addrErr: '' },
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
  };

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

  function statusTag(st) {
    const map = {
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
    return `<span class="tag ${map[st] || 'tag-gray'}">${esc(st)}</span>`;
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

  // 生成每张积分卡的 21×21 清晰 SVG 二维码（对齐运营后台德育积分卡订单详情）
  function makeQrSvg(text, px = 22) {
    let h = 2166136261;
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    const N = 21;
    const rects = [];
    const inFinder = (x, y, ox, oy) => x >= ox && x < ox + 7 && y >= oy && y < oy + 7;
    const finderBit = (x, y, ox, oy) => {
      const lx = x - ox, ly = y - oy;
      return lx === 0 || lx === 6 || ly === 0 || ly === 6 || (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4);
    };
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let on = false;
        if (inFinder(x, y, 0, 0)) on = finderBit(x, y, 0, 0);
        else if (inFinder(x, y, 14, 0)) on = finderBit(x, y, 14, 0);
        else if (inFinder(x, y, 0, 14)) on = finderBit(x, y, 0, 14);
        else if ((x === 7 && y < 8) || (y === 7 && x < 8) || (x === 13 && y < 8) || (y === 7 && x >= 13) || (x < 8 && y === 13) || (x === 7 && y >= 13)) {
          on = false;
        } else if (x === 6 || y === 6) {
          on = ((x + y) % 2 === 0);
        } else {
          h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
          on = ((h >>> 19) & 1) === 1;
        }
        if (on) rects.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 21 21" shape-rendering="crispEdges" fill="#111827">${rects.join('')}</svg>`;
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

  // 构建订单下全量积分卡卡号（MCK...）与专属二维码明细
  function buildOrderCards(o) {
    const datePart = String(o.submitTime || '2026-12-15').slice(0, 10).replace(/-/g, '');
    const tail4 = String(o.orderNo || '0001').replace(/\D/g, '').slice(-4).padStart(4, '0');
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
        const cardNo = `MCK${datePart}${tail4}${String(seq).padStart(4, '0')}`;
        out.push({
          seq,
          cardNo,
          qrUrl: `https://mc.zhixiaohui.com/q/${cardNo}`,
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
      list.push({ stage: '已签收', ts: recvTs, desc: `【${b.schoolName}】学校收发室/总务处已确认签收，本次积分卡批次交付完成`, cls: 'done' });
      list.push({ stage: '派送中', ts: recvTs.slice(0, 11) + '08:35', desc: `【${city}${dist}营业点】派件员正在派送至 ${b.schoolName}`, cls: '' });
    } else {
      list.push({ stage: '运输中', ts: shipTs.slice(0, 11) + '21:40', desc: `快件已到达【${city}转运中心】，正发往 ${dist}集散点`, cls: 'done' });
    }
    list.push({ stage: '在途', ts: shipTs.slice(0, 11) + '18:50', desc: `快件已从【深圳制卡智造中心集散点】发出，下一站 ${city}转运中心`, cls: '' });
    list.push({ stage: '已揽收', ts: shipTs, desc: `${carrier}已揽收（德育积分卡批次专件）`, cls: '' });
    return list;
  }

  function buildOrderTimeline(o) {
    const m = calcOrderMetrics(o);
    const events = [];
    if (o.status === '已取消') {
      events.push({
        title: o.cancelActor === 'AGENT' ? '代理商提交生产前自主取消' : '运营后台取消办理',
        ts: o.cancelTime || o.submitTime,
        desc: `${o.cancelReason || '订单已取消'}${m.refundAmount > 0 ? ` · 已退回代理商钱包 ${fmtMoney(m.refundAmount)}` : ''}`,
        cls: 'err',
      });
    }
    if (o.recvTime && o.status === '已收货') {
      events.push({ title: '已完成（学校已签收）', ts: o.recvTime, desc: `${o.schoolName} 已确认签收本批次德育积分卡`, cls: 'done' });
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
      events.push({ title: '确认下单（锁定生产批次）', ts: o.confirmTime, desc: `合并入生产批次 ${o.batchNo || '--'}，交付制卡厂排产`, cls: o.status === '生产中' ? 'done' : '' });
    }
    if (o.walletPaid && (m.paidAmount > 0 || Number(o.postagePaidAmount || 0) > 0)) {
      const postExtra = Number(o.postagePaidAmount || 0) > 0 ? `（另含固定邮费 ${fmtMoney(o.postagePaidAmount)}）` : '';
      events.push({ title: '代理商完成批次支付', ts: o.payTime || o.submitTime, desc: `代理商钱包实付 ${fmtMoney(m.paidAmount)}${postExtra}（流水 ${o.walletTxNo || '--'}）`, cls: o.status === '待生产' ? 'done' : '' });
    } else if (o.walletPaid) {
      events.push({ title: '代理商确认批次（免费额度抵扣）', ts: o.payTime || o.submitTime, desc: '本单全额使用学校免费赠送额度抵扣（¥0.00），已转入待生产', cls: o.status === '待生产' ? 'done' : '' });
    }
    events.push({
      title: '学校提交定制需求',
      ts: o.submitTime,
      desc: `共 ${fmtNum(m.totalQty)} 张（免费抵扣 ${fmtNum(m.freeQty)} 张 + 付费 ${fmtNum(m.paidQty)} 张）${o.payBatchNo ? ` · 提单批次 ${o.payBatchNo}` : ''}`,
      cls: o.status === '待支付' ? 'done' : '',
    });
    return events;
  }

  function calcOrderMetrics(o) {
    let rfidQty = 0, qrQty = 0, rfidFree = 0, rfidPaid = 0, rfidRef = 0, qrFree = 0, qrPaid = 0, qrRef = 0;
    let freeQty = 0, paidQty = 0, refundQty = 0, dueAmount = 0, refundAmount = 0;
    (o.items || []).forEach(it => {
      const f = Number(it.freeQty || 0);
      const p = Number(it.paidQty || 0);
      const r = Number(it.refundQty || 0);
      const u = Number(it.unitPrice || 0);
      const sub = f + p;
      if (it.category === 'RFID积分卡') {
        rfidQty += sub; rfidFree += f; rfidPaid += p; rfidRef += r;
      } else {
        qrQty += sub; qrFree += f; qrPaid += p; qrRef += r;
      }
      freeQty += f;
      paidQty += p;
      refundQty += r;
      dueAmount += p * u;
      refundAmount += r * u;
    });
    dueAmount = Number(dueAmount.toFixed(2));
    refundAmount = Number(refundAmount.toFixed(2));
    return {
      rfidQty, qrQty, rfidFree, rfidPaid, rfidRef, qrFree, qrPaid, qrRef,
      totalQty: rfidQty + qrQty,
      freeQty,
      paidQty,
      refundQty,
      dueAmount,
      paidAmount: o.walletPaid ? dueAmount : 0,
      refundAmount,
      categories: [...new Set((o.items || []).map(x => x.category))],
      itemCount: (o.items || []).length,
    };
  }

  // 构建办理统计批次列表（含学校多卡合并提单的「待支付」批次；未确认下单前取消自动剔除；运营后台收货前取消与售后退款严格保留统计计数）
  function buildStatBatches(academicYearFilter = '', includeUnpaid = true) {
    if (UI.forceEmpty) return [];
    const validOrders = (ST.orders || []).filter(o => {
      if (o.excludedFromStats) return false;
      if (!includeUnpaid && o.status === '待支付') return false;
      if (academicYearFilter && orderAcademicYear(o) !== academicYearFilter) return false;
      return true;
    });
    const unpaidBatches = {};
    const waitPools = {};
    const confirmedMap = {};

    validOrders.forEach(o => {
      const m = calcOrderMetrics(o);
      if (o.status === '待支付') {
        const pbNo = o.payBatchNo || ('MP-' + o.orderNo);
        const ub = unpaidBatches[pbNo] || (unpaidBatches[pbNo] = {
          key: 'UNPAID:' + pbNo,
          payBatchNo: pbNo,
          batchNo: '',
          status: '待支付',
          schoolId: o.schoolId,
          schoolName: o.schoolName,
          province: o.province, city: o.city, district: o.district,
          region: `${o.province}${o.city}${o.district}`,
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
        if (o.status !== '待生产' && o.cancelActor !== 'OPS') return;
        const pool = waitPools[o.schoolId] || (waitPools[o.schoolId] = {
          key: 'WAIT:' + o.schoolId,
          batchNo: '',
          status: '待生产',
          schoolId: o.schoolId,
          schoolName: o.schoolName,
          province: o.province, city: o.city, district: o.district,
          region: `${o.province}${o.city}${o.district}`,
          confirmTime: '',
          sortTime: o.payTime || o.submitTime,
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
        const b = confirmedMap[o.batchNo] || (confirmedMap[o.batchNo] = {
          key: 'BATCH:' + o.batchNo,
          batchNo: o.batchNo,
          status: o.status === '已取消' ? '生产中' : o.status,
          schoolId: o.schoolId,
          schoolName: o.schoolName,
          province: o.province, city: o.city, district: o.district,
          region: `${o.province}${o.city}${o.district}`,
          confirmTime: o.confirmTime || o.submitTime,
          sortTime: o.confirmTime || o.submitTime,
          carrier: o.carrier || '',
          trackingNo: o.trackingNo || '',
          shipTime: o.shipTime || '',
          recvTime: o.recvTime || '',
          walletTxNo: o.walletTxNo || '',
          orders: [],
          rfidQty: 0, qrQty: 0, rfidFree: 0, rfidPaid: 0, rfidRef: 0, qrFree: 0, qrPaid: 0, qrRef: 0,
          totalQty: 0, freeQty: 0, paidQty: 0, refundQty: 0, dueAmount: 0, paidAmount: 0, refundAmount: 0, itemCount: 0,
          categoriesSet: new Set(),
        });
        if (o.status !== '已取消') b.status = o.status;
        if (o.carrier) { b.carrier = o.carrier; b.trackingNo = o.trackingNo; b.shipTime = o.shipTime; }
        if (o.recvTime) b.recvTime = o.recvTime;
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

    const all = [...Object.values(unpaidBatches), ...Object.values(waitPools), ...Object.values(confirmedMap)].map(x => ({
      ...x,
      categories: [...x.categoriesSet],
      orderCount: x.orders.length,
    }));

    const rank = { '待支付': 0, '待生产': 1, '生产中': 2, '已发货': 3, '已收货': 4 };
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

  // 自定义双日期框日历选择器（对齐运营后台德育积分卡：单日或区间可选、起止互锁、过去现在未来全开放）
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

  function paginate(rows, scope, pageSize = 10) {
    const total = rows.length;
    const maxPage = Math.max(1, Math.ceil(total / pageSize));
    const cur = Math.min(getP(scope), maxPage);
    setP(scope, cur);
    const slice = rows.slice((cur - 1) * pageSize, cur * pageSize);
    const pagerHtml = `<div class="tbl-foot">
      <span>共 <b>${total}</b> 条记录 · 第 ${cur} / ${maxPage} 页</span>
      <div class="pager">
        <button type="button" class="pg-btn" data-act="page:${scope}:${cur - 1}" ${cur <= 1 ? 'disabled' : ''}>‹</button>
        ${Array.from({ length: maxPage }, (_, i) => i + 1).slice(0, 7).map(n => `<button type="button" class="pg-btn ${n === cur ? 'active' : ''}" data-act="page:${scope}:${n}">${n}</button>`).join('')}
        <button type="button" class="pg-btn" data-act="page:${scope}:${cur + 1}" ${cur >= maxPage ? 'disabled' : ''}>›</button>
      </div>
    </div>`;
    return { slice, pagerHtml, total };
  }

  function atPaginate(rows, scope, unit = '单', defSize = 10) {
    const size = getSz(scope, defSize);
    const total = rows.length;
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

    const pagerHtml = `<div class="at-pager">
      <div>共 ${fmtNum(total)} ${esc(unit)} · 第 ${cur} / ${maxPage} 页</div>
      <div class="pg-right">
        <div class="pgs">${btns.join('')}</div>
        <select class="size-sel" data-sz-scope="${scope}" aria-label="每页条数">
          ${[10, 20, 50].map(sz => `<option value="${sz}" ${sz === size ? 'selected' : ''}>${sz} 条/页</option>`).join('')}
        </select>
      </div>
    </div>`;
    return { slice, pagerHtml, total };
  }

  function batchRowActions(b) {
    if (b.status === '待支付') {
      return `<button type="button" class="lk" data-act="viewBatch:${esc(b.key)}">查看</button><button type="button" class="lk" data-act="openPayBatch:${esc(b.key)}">支付</button>`;
    }
    if (b.status === '待生产') {
      const cfmBtn = ST.confirmEnabled !== false
        ? `<button type="button" class="lk" data-act="confirmBatch:${esc(b.schoolId)}">确认下单</button>`
        : '';
      return `<button type="button" class="lk" data-act="viewBatch:${esc(b.key)}">查看</button>${cfmBtn}`;
    }
    const expBtn = ST.exportEnabled !== false ? `<button type="button" class="lk" data-act="exportPkg:${esc(b.batchNo)}">明细导出</button>` : '';
    const shipBtn = (b.status === '生产中' && ST.shipEnabled) ? `<button type="button" class="lk" data-act="shipModal:${esc(b.batchNo)}">发货</button>` : '';
    return `${expBtn}${shipBtn}<button type="button" class="lk" data-act="viewBatch:${esc(b.key)}">查看</button>`;
  }

  /* =========================================================================
   * 待支付合并批次 -> 独立《批次支付》子页面（待下单制作明细 + 收货地址读取校验 + 邮费选择 + 合计结算）
   * ========================================================================= */
  function resolveDefaultShippingAddress(addrType, schoolId) {
    if (addrType === 'AGENT') {
      const a = ST.agentDefaultAddress || {};
      const receiver = String(a.receiver || '').trim();
      const phone = String(a.phone || '').trim();
      const address = String(a.address || '').trim();
      const complete = Boolean(receiver && phone && address);
      return {
        complete,
        receiver,
        phone,
        address,
        label: '代理商默认地址',
        warnMsg: complete ? '' : '未获取到当前代理商的默认收货地址或收货信息不全（收货人、联系电话、收货地址缺失），请先完善代理商收货资料或改选完整地址。',
      };
    }
    if (addrType === 'SCHOOL') {
      const sc = (ST.schools || []).find(s => s.id === schoolId) || {};
      const receiver = String(sc.receiver || '').trim();
      const phone = String(sc.phone || '').trim();
      const address = String(sc.address || '').trim();
      const complete = Boolean(receiver && phone && address);
      return {
        complete,
        receiver,
        phone,
        address,
        label: `学校默认地址（${sc.name || '合作学校'}）`,
        warnMsg: complete ? '' : `未获取到学校「${sc.name || '当前学校'}」的默认收货地址或收货信息不全（收货人、联系电话或详细地址缺失），请联系学校补全默认收货信息，或改选「代理商地址」。`,
      };
    }
    return { complete: false, receiver: '', phone: '', address: '', label: '', warnMsg: '' };
  }

  function openPayBatchSubpage(batchKey) {
    const b = buildStatBatches().find(x => x.key === batchKey && x.status === '待支付');
    if (!b) return toast('未找到对应的待支付合并批次', 'err');
    closeModal();
    closeDrawer();
    UI.page = 'mcStat';
    UI.payBatchKey = batchKey;
    // 收货地址严格无默认选中；点击任一选项时实时读取对应默认地址
    UI.payDraft = {
      batchKey,
      addrType: '',
      postageType: 'COD', // COD: 到付 | FIXED: 固定价
      addrErr: '',
    };
    render();
    window.scrollTo(0, 0);
  }

  function renderPayBatchSubpage(b) {
    const wl = D.computeUnifiedWallet(ST);
    const pd = UI.payDraft.batchKey === b.key
      ? UI.payDraft
      : (UI.payDraft = { batchKey: b.key, addrType: '', postageType: 'COD', addrErr: '' });

    // 展平该合并批次内所有种类的积分卡记录
    const cardRows = [];
    const unitPriceMap = new Map();
    b.orders.forEach(o => {
      (o.items || []).forEach(it => {
        const freeN = Number(it.freeQty || 0);
        const paidN = Number(it.paidQty || 0);
        const totalN = freeN + paidN;
        const unitP = Number(it.unitPrice || 0);
        const lineAmt = Number((paidN * unitP).toFixed(2));
        unitPriceMap.set(it.category, `${it.category} ${fmtMoney(unitP)}/张`);
        cardRows.push({
          seq: cardRows.length + 1,
          orderNo: o.orderNo,
          category: it.category,
          modelName: it.modelName,
          cardName: it.cardName,
          dimension: it.dimension,
          evalItem: it.evalItem || '-',
          growthScore: it.growthScore,
          totalQty: totalN,
          freeQty: freeN,
          paidQty: paidN,
          unitPrice: unitP,
          lineAmount: lineAmt,
        });
      });
    });

    const fixedPostage = Number(D.FIXED_POSTAGE_YUAN || 15);
    const postageAmt = pd.postageType === 'FIXED' ? fixedPostage : 0;
    const totalPayable = Number((b.dueAmount + postageAmt).toFixed(2));
    const addrInfo = pd.addrType ? resolveDefaultShippingAddress(pd.addrType, b.schoolId) : null;
    const unitSummary = [...unitPriceMap.values()].join(' · ') || '--';

    let addrFeedbackHtml = '';
    if (pd.addrType && addrInfo) {
      if (addrInfo.complete) {
        addrFeedbackHtml = `
          <div class="pay-addr-echo" role="region" aria-label="已读取默认收货地址">
            <div class="ae-row"><span class="ae-k">收货人：</span><span class="ae-v"><b>${esc(addrInfo.receiver)}</b><span class="tag tag-green" style="margin-left:8px">${esc(addrInfo.label)}</span></span></div>
            <div class="ae-row"><span class="ae-k">联系电话：</span><span class="ae-v mono">${esc(addrInfo.phone)}</span></div>
            <div class="ae-row"><span class="ae-k">收货地址：</span><span class="ae-v">${esc(addrInfo.address)}</span></div>
          </div>`;
      } else {
        addrFeedbackHtml = `
          <div class="pay-addr-warn" role="alert">
            <span>⚠</span>
            <div><b>默认收货地址缺失或信息不全</b><div style="margin-top:2px">${esc(addrInfo.warnMsg)}</div></div>
          </div>`;
      }
    } else if (pd.addrErr) {
      addrFeedbackHtml = `<div class="pay-addr-warn" role="alert"><span>⚠</span><div>${esc(pd.addrErr)}</div></div>`;
    }

    const balanceLack = wl.availableBalance < totalPayable;

    return `
      <div class="od-crumb">
        <button type="button" class="od-back" data-act="cancelPayBatch">← 返回办理统计</button>
        <span>德育积分卡 / <button type="button" class="act" data-act="cancelPayBatch" style="padding:0">办理统计</button> / <b style="color:var(--color-text-primary)">待支付批次结算（${esc(b.schoolName)}）</b></span>
      </div>

      <div class="page-head">
        <div>
          <h1 style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <span>批次订单支付 · ${esc(b.schoolName)}</span>
            ${statusTag('待支付')}
          </h1>
          <p class="ph-desc">提单批次号：<span class="mono">${esc(b.payBatchNo)}</span> · 学校提单时间：${esc(b.submitTime || '--')} · 支付完成后将自动进入「待生产」</p>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="pay-sec-title">待下单制作</div>
        <div class="pay-meta-strip">
          <div class="pm-item">提单学校：<b>${esc(b.schoolName)}</b>（${esc(b.region)}）</div>
          <span class="pm-sep"></span>
          <div class="pm-item">代理合作单价：<b class="green">${esc(unitSummary)}</b></div>
          <span class="pm-sep"></span>
          <div class="pm-item" style="margin-left:auto">
            代理商账户可用余额：<b class="green">${fmtMoney(wl.availableBalance)}</b>
            <button type="button" class="lk" style="margin-left:8px;font-weight:600" data-act="goWalletRecharge">充值</button>
          </div>
        </div>

        <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
          <table class="mc-tbl" style="min-width:960px">
            <thead>
              <tr>
                <th style="width:56px">序号</th>
                <th>产品类别 / 款式</th>
                <th>点评卡名称</th>
                <th>指标维度</th>
                <th>指定点评项</th>
                <th>成长值</th>
                <th>制作张数</th>
                <th>单价</th>
                <th>订单金额</th>
                <th>订单编号</th>
              </tr>
            </thead>
            <tbody>
              ${cardRows.map(r => `<tr>
                <td>${r.seq}</td>
                <td><b>${esc(r.category)}</b><div class="sub-muted">${esc(r.modelName)}</div></td>
                <td><b>${esc(r.cardName)}</b></td>
                <td>${esc(r.dimension)}</td>
                <td>${esc(r.evalItem)}</td>
                <td>+${r.growthScore}</td>
                <td>
                  <b>${fmtNum(r.totalQty)}</b>
                  ${r.freeQty > 0 ? `<div class="sub-muted">免费抵扣 ${fmtNum(r.freeQty)} / 付费 ${fmtNum(r.paidQty)}</div>` : ''}
                </td>
                <td class="amt">${fmtMoney(r.unitPrice)}</td>
                <td class="amt"><b>${fmtMoney(r.lineAmount)}</b></td>
                <td><span class="mono">${esc(r.orderNo)}</span></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="pay-sec-title">收货与结算信息</div>

        <div class="pay-form-row">
          <div class="pf-label"><i class="rq">*</i>收货地址：</div>
          <div class="pf-ctrl">
            <div class="pay-radio-group" role="radiogroup" aria-label="选择收货地址">
              <button type="button" class="pay-radio-card ${pd.addrType === 'AGENT' ? 'active' : ''}" data-act="pickPayAddr:AGENT" role="radio" aria-checked="${pd.addrType === 'AGENT'}">
                <span class="pr-dot"></span>
                <span>代理商地址</span>
              </button>
              <button type="button" class="pay-radio-card ${pd.addrType === 'SCHOOL' ? 'active' : ''}" data-act="pickPayAddr:SCHOOL" role="radio" aria-checked="${pd.addrType === 'SCHOOL'}">
                <span class="pr-dot"></span>
                <span>学校地址</span>
              </button>
              <span style="font-size:12px;color:var(--color-text-muted)">点击读取对应默认收货地址（必选，无默认选中）</span>
            </div>
            ${addrFeedbackHtml}
          </div>
        </div>

        <div class="pay-form-row" style="margin-bottom:4px">
          <div class="pf-label"><i class="rq">*</i>邮费：</div>
          <div class="pf-ctrl">
            <div class="pay-radio-group" role="radiogroup" aria-label="选择邮费方式">
              <button type="button" class="pay-radio-card ${pd.postageType === 'COD' ? 'active' : ''}" data-act="pickPayPostage:COD" role="radio" aria-checked="${pd.postageType === 'COD'}">
                <span class="pr-dot"></span>
                <span>到付（¥0.00）</span>
              </button>
              <button type="button" class="pay-radio-card ${pd.postageType === 'FIXED' ? 'active' : ''}" data-act="pickPayPostage:FIXED" role="radio" aria-checked="${pd.postageType === 'FIXED'}">
                <span class="pr-dot"></span>
                <span>固定价（${fmtMoney(fixedPostage)}）</span>
              </button>
            </div>
          </div>
        </div>

        ${balanceLack ? `
          <div class="pay-addr-warn" style="margin-top:12px">
            <span>⚠</span>
            <div>当前代理商账户可用余额（<b>${fmtMoney(wl.availableBalance)}</b>）不足以支付本批次应付合计（<b>${fmtMoney(totalPayable)}</b>），请先点击 <button type="button" class="lk" style="font-weight:600" data-act="goWalletRecharge">去充值</button> 后再完成支付。</div>
          </div>
        ` : ''}

        <div class="pay-settle-bar">
          <div class="ps-metrics">
            <span>合计数量：<b>${cardRows.length}</b> 种卡 · 共 <b>${fmtNum(b.totalQty)}</b> 张${b.freeQty > 0 ? `<span style="color:var(--color-text-muted);font-size:12px">（含免费赠送 ${fmtNum(b.freeQty)} 张，计费 ${fmtNum(b.paidQty)} 张）</span>` : ''}</span>
            <span>订单金额：<b>${fmtMoney(b.dueAmount)}</b></span>
            <span>邮费：<b>${pd.postageType === 'FIXED' ? `固定价 ${fmtMoney(fixedPostage)}` : '到付（¥0.00）'}</b></span>
            <span>应付合计金额：<span class="pay-total-price">${fmtMoney(totalPayable)}</span></span>
          </div>
          <div class="ps-actions">
            <button type="button" class="btn" data-act="cancelPayBatch">取消</button>
            <button type="button" class="btn pri" data-act="submitPayBatch">支付</button>
          </div>
        </div>
      </div>
    `;
  }

  function submitPayBatch() {
    const b = buildStatBatches().find(x => x.key === UI.payBatchKey && x.status === '待支付');
    if (!b) return toast('未找到待支付批次或该批次已支付', 'err');
    const pd = UI.payDraft;
    if (!pd.addrType) {
      pd.addrErr = '请选择收货地址（代理商地址或学校地址）';
      render();
      return toast('请选择收货地址', 'err');
    }
    const addrInfo = resolveDefaultShippingAddress(pd.addrType, b.schoolId);
    if (!addrInfo.complete) {
      pd.addrErr = addrInfo.warnMsg;
      render();
      return toast('所选默认收货地址不存在或信息不全，请更换或补全后再支付', 'err');
    }

    const fixedPostage = Number(D.FIXED_POSTAGE_YUAN || 15);
    const postageAmt = pd.postageType === 'FIXED' ? fixedPostage : 0;
    const totalPayable = Number((b.dueAmount + postageAmt).toFixed(2));
    const wl = D.computeUnifiedWallet(ST);
    if (totalPayable > 0 && wl.availableBalance < totalPayable) {
      return toast(`代理商账户可用余额不足（可用 ${fmtMoney(wl.availableBalance)}，应付 ${fmtMoney(totalPayable)}），请先充值`, 'err');
    }

    const t = D.nowStr();
    let walletTxNo = '';
    if (totalPayable > 0) {
      walletTxNo = D.genNo('WL', 8);
      const orderNosText = b.orders.map(o => o.orderNo).join('、');
      ST.walletTxns.push({
        txNo: walletTxNo,
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -totalPayable,
        time: t,
        orderNo: b.orders[0]?.orderNo || '',
        refNo: b.payBatchNo || b.orders[0]?.orderNo || '',
        summary: `批次支付德育积分卡 · ${b.schoolName}（${b.orders.length}种卡共${b.totalQty}张${postageAmt > 0 ? `，含固定邮费${fmtMoney(postageAmt)}` : '，邮费到付'}；关联订单 ${orderNosText}）`,
        operator: '林晓雨（ag_lin）',
      });
    }

    let postageAssigned = false;
    b.orders.forEach(o => {
      const m = calcOrderMetrics(o);
      o.status = '待生产';
      o.walletPaid = true;
      o.walletTxNo = walletTxNo;
      o.payTime = t;
      o.shipAddrType = pd.addrType;
      o.shipReceiver = addrInfo.receiver;
      o.shipPhone = addrInfo.phone;
      o.shipAddress = addrInfo.address;
      o.postageType = pd.postageType;
      if (postageAmt > 0 && !postageAssigned && (m.dueAmount > 0 || o === b.orders[0])) {
        o.postagePaidAmount = postageAmt;
        postageAssigned = true;
      } else {
        o.postagePaidAmount = 0;
      }
    });

    D.saveState(ST);
    D.pushAgentOpLog(
      '批次支付',
      b.payBatchNo,
      `学校：${b.schoolName}；合并卡种：${b.orders.length}种（共${b.totalQty}张）；收货地址：${pd.addrType === 'AGENT' ? '代理商地址' : '学校地址'}（${addrInfo.receiver} ${addrInfo.phone}）；邮费：${pd.postageType === 'FIXED' ? fmtMoney(fixedPostage) : '到付'}；实付合计：${fmtMoney(totalPayable)}`
    );
    UI.payBatchKey = '';
    UI.payDraft = { batchKey: '', addrType: '', postageType: 'COD', addrErr: '' };
    UI.statTab = 'wait';
    render();
    window.scrollTo(0, 0);
    toast(`批次 ${b.payBatchNo} 支付成功（实付 ${fmtMoney(totalPayable)}），已转入「待生产」`, 'ok');
  }

  /* =========================================================================
   * 页面 1：德育积分卡 -> 办理统计（7 个页签：办理汇总 / 全部订单 / 待支付 / 待生产 / 生产中 / 已发货 / 已收货）
   * ========================================================================= */
  function renderStatPage() {
    const batches = buildStatBatches();
    if (UI.payBatchKey) {
      const payTarget = batches.find(x => x.key === UI.payBatchKey && x.status === '待支付');
      if (payTarget) return renderPayBatchSubpage(payTarget);
      UI.payBatchKey = '';
    }

    const counts = {
      all: batches.length,
      unpaid: batches.filter(b => b.status === '待支付').length,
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
      const yearBatches = buildStatBatches(selectedYear, false);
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
        <div class="sum-strip">
          <span>汇总统计</span>
          <span>办理学年：<b>${esc(selectedYear)}</b></span>
          <span>学校数：<b>${rows.length}</b></span>
          <span>RFID积分卡：<b>${fmtNum(sum.rfid)}</b> 张</span>
          <span>二维码积分卡：<b>${fmtNum(sum.qr)}</b> 张</span>
          <span>办理张数：<b class="hl">${fmtNum(sum.total)}</b> 张</span>
          <span>赠送张数：<b>${fmtNum(sum.free)}</b> 张</span>
          <span>付费张数：<b>${fmtNum(sum.paid)}</b> 张</span>
          <span>付费金额：<b>${fmtMoney(sum.paidAmt)}</b></span>
          <span>退款张数：<b>${fmtNum(sum.ref)}</b> 张</span>
          <span>退款金额：<b>${fmtMoney(sum.refAmt)}</b></span>
        </div>
        <div class="card flush">
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>所在区域</th><th>学校名称</th><th>RFID积分卡（张）</th><th>二维码积分卡（张）</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>付费金额</th><th>退款张数</th><th>退款金额</th><th>操作</th></tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(r => `<tr>
                  <td>${esc(r.region)}</td>
                  <td><b>${esc(r.schoolName)}</b></td>
                  <td>${fmtNum(r.rfidQty)}<div class="sub-muted">赠${r.rfidFree} / 付${r.rfidPaid} / 退${r.rfidRef}</div></td>
                  <td>${fmtNum(r.qrQty)}<div class="sub-muted">赠${r.qrFree} / 付${r.qrPaid} / 退${r.qrRef}</div></td>
                  <td><b>${fmtNum(r.totalQty)}</b></td>
                  <td>${fmtNum(r.freeQty)}</td>
                  <td>${fmtNum(r.paidQty)}</td>
                  <td>${fmtMoney(r.paidAmount)}</td>
                  <td>${r.refundQty}</td>
                  <td>${fmtMoney(r.refundAmount)}</td>
                  <td><button type="button" class="lk" data-act="jumpSchoolOrders:${esc(r.schoolName)}">办理详情</button></td>
                </tr>`).join('') : `<tr><td colspan="11" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无符合条件的学校数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    } else if (UI.statTab === 'all') {
      const scope = 'stat_all', f = getF(scope), a = getA(scope);
      const filtered = batches.filter(b =>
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
        rfid: acc.rfid + r.rfidQty, qr: acc.qr + r.qrQty, total: acc.total + r.totalQty,
        free: acc.free + r.freeQty, paid: acc.paid + r.paidQty, paidAmt: acc.paidAmt + r.paidAmount,
        ref: acc.ref + r.refundQty, refAmt: acc.refAmt + r.refundAmount,
      }), { rfid: 0, qr: 0, total: 0, free: 0, paid: 0, paidAmt: 0, ref: 0, refAmt: 0 });
      const pg = paginate(filtered, scope, 15);
      bodyHtml = `
        <div class="filter-bar">
          ${regionSelectorsHtml(scope, f)}
          <div class="f-item"><label>学校名称</label><input class="ipt" style="width:155px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="请输入学校名称"></div>
          <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="RFID积分卡" ${f.category === 'RFID积分卡' ? 'selected' : ''}>RFID积分卡</option><option value="二维码积分卡" ${f.category === '二维码积分卡' ? 'selected' : ''}>二维码积分卡</option></select></div>
          <div class="f-item"><label>订单编号</label><input class="ipt" style="width:165px" data-f-scope="${scope}" data-f-key="batchNo" value="${esc(f.batchNo || '')}" placeholder="请输入订单编号"></div>
          <div class="f-item"><label>状态</label><select class="sel" data-f-scope="${scope}" data-f-key="status"><option value="">全部状态</option>${['待支付', '待生产', '生产中', '已发货', '已收货'].map(s => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
          ${dateRangeHtml(scope, f, '下单时间')}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
          </div>
        </div>
        <div class="sum-strip">
          <span>汇总统计</span>
          <span>记录数：<b>${filtered.length}</b></span>
          <span>RFID积分卡：<b>${fmtNum(sum.rfid)}</b> 张</span>
          <span>二维码积分卡：<b>${fmtNum(sum.qr)}</b> 张</span>
          <span>办理张数：<b class="hl">${fmtNum(sum.total)}</b> 张</span>
          <span>赠送张数：<b>${fmtNum(sum.free)}</b> 张</span>
          <span>付费张数：<b>${fmtNum(sum.paid)}</b> 张</span>
          <span>付费金额：<b>${fmtMoney(sum.paidAmt)}</b></span>
          <span>退款张数：<b>${fmtNum(sum.ref)}</b> 张</span>
          <span>退款金额：<b>${fmtMoney(sum.refAmt)}</b></span>
        </div>
        <div class="card flush">
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>订单编号</th><th>状态</th><th>所在区域</th><th>学校名称</th><th>确认下单时间</th><th>产品类别</th><th>点评卡项数</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>付费金额</th><th>退款张数</th><th>退款金额</th><th>操作</th></tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(b => {
                  const isUnconfirmed = b.status === '待支付' || b.status === '待生产';
                  const isUnpaid = b.status === '待支付';
                  return `<tr>
                    <td>${isUnconfirmed ? '<span style="color:var(--color-text-muted)">--</span>' : `<span class="mono"><b>${esc(b.batchNo)}</b></span>`}</td>
                    <td>${statusTag(b.status)}</td>
                    <td>${esc(b.region)}</td>
                    <td><b>${esc(b.schoolName)}</b></td>
                    <td>${isUnconfirmed ? '<span style="color:var(--color-text-muted)">--</span>' : esc(b.confirmTime)}</td>
                    <td>${esc(b.categories.join('、') || '--')}</td>
                    <td>${b.itemCount} 项</td>
                    <td><b>${fmtNum(b.totalQty)}</b></td>
                    <td>${fmtNum(b.freeQty)}</td>
                    <td>${fmtNum(b.paidQty)}</td>
                    <td>${isUnpaid ? `${fmtMoney(0)}<div class="sub-muted">待付 ${fmtMoney(b.dueAmount)}</div>` : fmtMoney(b.paidAmount)}</td>
                    <td>${b.refundQty}</td>
                    <td>${fmtMoney(b.refundAmount)}</td>
                    <td>${batchRowActions(b)}</td>
                  </tr>`;
                }).join('') : `<tr><td colspan="14" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无符合条件的订单记录</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    } else if (UI.statTab === 'unpaid') {
      const scope = 'stat_unpaid', f = getF(scope), a = getA(scope);
      const filtered = batches.filter(b =>
        b.status === '待支付' &&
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
          <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="RFID积分卡" ${f.category === 'RFID积分卡' ? 'selected' : ''}>RFID积分卡</option><option value="二维码积分卡" ${f.category === '二维码积分卡' ? 'selected' : ''}>二维码积分卡</option></select></div>
          ${dateRangeHtml(scope, f, '提交时间')}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
          </div>
        </div>
        <div class="card flush">
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr>
                <th>所在区域</th><th>学校名称</th><th>提交时间</th><th>卡种数</th><th>RFID积分卡（张）</th><th>二维码积分卡（张）</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>应付金额</th><th>操作</th>
              </tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(b => `<tr>
                  <td>${esc(b.region)}</td>
                  <td><b>${esc(b.schoolName)}</b></td>
                  <td>${esc(b.submitTime || '--')}</td>
                  <td>${b.itemCount} 种</td>
                  <td>${fmtNum(b.rfidQty)}</td>
                  <td>${fmtNum(b.qrQty)}</td>
                  <td><b>${fmtNum(b.totalQty)}</b></td>
                  <td>${fmtNum(b.freeQty)}</td>
                  <td>${fmtNum(b.paidQty)}</td>
                  <td class="amt"><b>${fmtMoney(b.dueAmount)}</b></td>
                  <td>${batchRowActions(b)}</td>
                </tr>`).join('') : `<tr><td colspan="11" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无处于「待支付」的学校合并批次记录</td></tr>`}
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
        (!a.batchNo || (b.batchNo || '').toLowerCase().includes(a.batchNo.trim().toLowerCase())) &&
        (isWait ? true : matchDateRange(b.confirmTime, a.d1, a.d2))
      );
      const pg = paginate(filtered, scope);
      bodyHtml = `
        <div class="filter-bar">
          ${regionSelectorsHtml(scope, f)}
          <div class="f-item"><label>学校名称</label><input class="ipt" style="width:155px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="请输入学校名称"></div>
          <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="RFID积分卡" ${f.category === 'RFID积分卡' ? 'selected' : ''}>RFID积分卡</option><option value="二维码积分卡" ${f.category === '二维码积分卡' ? 'selected' : ''}>二维码积分卡</option></select></div>
          ${!isWait ? `<div class="f-item"><label>订单批次号</label><input class="ipt" style="width:168px" data-f-scope="${scope}" data-f-key="batchNo" value="${esc(f.batchNo || '')}" placeholder="请输入订单批次号"></div>` : ''}
          ${!isWait ? dateRangeHtml(scope, f, '下单时间') : ''}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
          </div>
        </div>
        <div class="card flush">
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr>
                ${!isWait ? '<th>订单批次号</th>' : ''}
                <th>所在区域</th><th>学校名称</th>
                ${!isWait ? '<th>确认下单时间</th>' : ''}
                <th>订单数</th><th>RFID积分卡（张）</th><th>二维码积分卡（张）</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>付费金额</th>
                ${!isWait ? '<th>退款张数</th><th>退款金额</th>' : ''}
                <th>操作</th>
              </tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(b => `<tr>
                  ${!isWait ? `<td><span class="mono"><b>${esc(b.batchNo)}</b></span></td>` : ''}
                  <td>${esc(b.region)}</td>
                  <td><b>${esc(b.schoolName)}</b></td>
                  ${!isWait ? `<td>${esc(b.confirmTime || '--')}</td>` : ''}
                  <td>${b.orderCount}</td>
                  <td>${fmtNum(b.rfidQty)}</td>
                  <td>${fmtNum(b.qrQty)}</td>
                  <td><b>${fmtNum(b.totalQty)}</b></td>
                  <td>${fmtNum(b.freeQty)}</td>
                  <td>${fmtNum(b.paidQty)}</td>
                  <td>${fmtMoney(b.paidAmount)}</td>
                  ${!isWait ? `<td>${b.refundQty}</td><td>${fmtMoney(b.refundAmount)}</td>` : ''}
                  <td>${batchRowActions(b)}</td>
                </tr>`).join('') : `<tr><td colspan="${isWait ? 9 : 13}" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无处于「${esc(targetSt)}」的记录</td></tr>`}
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
          <p class="ph-desc">德育积分卡批次办理与生产履约统计（无待确认状态，仅面向合作学校批量定制，不采集家长与学生信息；确认下单前取消自动剔除统计，收货前售后退款与后台取消保留统计计数）</p>
        </div>
        <div class="ph-actions">
          <span style="font-size:12.5px;color:var(--color-text-secondary);margin-right:4px">当前钱包可用余额：<b style="color:var(--color-primary)">${fmtMoney(wl.availableBalance)}</b></span>
          <button type="button" class="btn" data-act="goWalletRecharge">钱包充值</button>
          <button type="button" class="btn pri" data-act="openNewOrderModal">+ 模拟学校提单</button>
        </div>
      </div>
      <div class="tabs-bar" style="margin-bottom:12px;border:1px solid var(--color-border);border-radius:8px">
        ${tabs.map(([k, label, cnt]) => `<button type="button" class="tab-btn ${UI.statTab === k ? 'active' : ''}" data-act="statTab:${k}">${esc(label)}${cnt !== null ? `<span class="tab-cnt">${cnt}</span>` : ''}</button>`).join('')}
      </div>
      ${bodyHtml}
    `;
  }

  /* =========================================================================
   * 页面 2：德育积分卡 -> 办理明细 + 独立双栏《办理记录详情》子页面（对齐运营后台，无所属代理商/运营模式）
   * ========================================================================= */
  function canApplyRefundOrder(o) {
    if (!o || !['生产中', '已发货'].includes(o.status)) return false;
    return (o.items || []).some(it => getItemRefundablePaidQty(o.orderNo, it) > 0);
  }

  function renderOrderDetailSubpage(o) {
    const m = calcOrderMetrics(o);
    const allApplies = (ST.refundApplies || []).filter(a => a.orderNo === o.orderNo);
    const linkedRefunds = (ST.refunds || []).filter(r => r.orderNo === o.orderNo);
    const canUnpaidPay = o.status === '待支付';
    const canPreCancel = o.status === '待生产' || o.status === '待支付';
    const canPostRefund = canApplyRefundOrder(o);

    const styleSummary = (o.items || []).map(it => `${it.modelName} × ${fmtNum(Number(it.freeQty || 0) + Number(it.paidQty || 0))} 张`).join('、');
    const grossAmt = Number((o.items || []).reduce((s, it) => s + (Number(it.freeQty || 0) + Number(it.paidQty || 0)) * Number(it.unitPrice || 0), 0).toFixed(2));
    const freeDiscAmt = Number((o.items || []).reduce((s, it) => s + Number(it.freeQty || 0) * Number(it.unitPrice || 0), 0).toFixed(2));
    const unitSnapshotText = [...new Map((o.items || []).map(it => [it.category, `${it.category} ${fmtMoney(it.unitPrice)} / 张`])).values()].join(' · ');

    const allCards = buildOrderCards(o);
    const cf = UI.orderCardFilter;
    const kw = String(cf.kw || '').trim().toLowerCase();
    const filteredCards = allCards.filter(c =>
      (!kw || c.cardNo.toLowerCase().includes(kw) || c.cardName.toLowerCase().includes(kw)) &&
      (!cf.cat || c.category === cf.cat) &&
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
        ${kvRow('办理学年', esc(orderAcademicYear(o)))}
        ${kvRow('学校', `<b>${esc(o.schoolName)}</b>`)}
        ${kvRow('款式 / 数量', `${esc(styleSummary || '—')}（共 ${fmtNum(m.totalQty)} 张）`)}
        ${kvRow('积分卡矢量文件', `<button type="button" class="act" data-act="downloadOrderVector:${esc(o.orderNo)}">下载</button>`)}
        ${kvRow('记录状态', statusTag(o.status))}
        ${(o.batchNo || o.trackingNo) ? `
          <div class="sec-t">生产与物流</div>
          ${kvRow('生产批次号', o.batchNo ? `<span class="mono">${esc(o.batchNo)}</span>${copyBtnHtml(o.batchNo)}` : '—')}
          ${kvRow('提交生产时间', esc(o.confirmTime || '—'))}
          ${kvRow('物流单号', o.trackingNo ? `<span class="mono">${esc(o.trackingNo)}</span>${copyBtnHtml(o.trackingNo)}（${esc(o.carrier || '顺丰速运')}）` : '—')}
          ${kvRow('发货时间', esc(o.shipTime || '—'))}
          ${kvRow('到校签收时间', esc(o.recvTime || (o.shipTime ? '运输中（待学校签收）' : '—')))}
        ` : ''}
        ${o.status === '已取消' ? `
          <div class="sec-t">取消</div>
          ${kvRow('取消时间', esc(o.cancelTime || '—'))}
          ${kvRow('取消类型', o.cancelActor === 'AGENT' ? '提交生产前自主取消（剔除统计计数）' : '运营后台取消办理（保留统计计数）')}
          ${o.cancelReason ? kvRow('取消说明', esc(o.cancelReason)) : ''}
        ` : ''}
      </div>
    `;

    const amountCardHtml = `
      <div class="card">
        <div class="sec-t">金额</div>
        ${kvRow('单价（快照）', esc(unitSnapshotText))}
        ${kvRow('商品总价', fmtMoney(grossAmt))}
        ${kvRow('免费抵扣金额', freeDiscAmt > 0 ? `${fmtMoney(freeDiscAmt)}（免费赠送 ${fmtNum(m.freeQty)} 张）` : '¥0.00')}
        ${kvRow('应付金额', fmtMoney(m.dueAmount))}
        ${kvRow('实付金额', `${fmtMoney(m.paidAmount)}${o.walletTxNo ? `<span class="sub2" style="display:inline;margin-left:6px">代理商钱包扣款 · 流水 <span class="mono">${esc(o.walletTxNo)}</span></span>` : ''}`)}
        ${m.refundAmount > 0 ? kvRow('已退款金额', `${fmtMoney(m.refundAmount)}<span class="sub2" style="display:inline;margin-left:6px">退款成功 ${fmtNum(m.refundQty)} 张 · 已退回代理商钱包</span>`) : ''}
      </div>
    `;

    const customItemsCardHtml = `
      <div class="card">
        <div class="sec-t">点评卡配置 <span class="sub">共 ${(o.items || []).length} 项</span></div>
        <div class="at-tbl-scroll">
          <table class="sub-table">
            <thead><tr><th>产品类别</th><th>产品款式</th><th>点评卡名称</th><th>指标维度</th><th>指定点评项</th><th>积分值</th><th>赠送张数</th><th>付费张数</th><th>已退张数</th></tr></thead>
            <tbody>
              ${(o.items || []).map(it => `<tr>
                <td>${esc(it.category)}</td>
                <td>${esc(it.modelName)}</td>
                <td><b>${esc(it.cardName)}</b></td>
                <td>${esc(it.dimension)}</td>
                <td>${esc(it.evalItem || '--')}</td>
                <td><span class="tag tag-green">+${it.growthScore}</span></td>
                <td>${fmtNum(it.freeQty)}</td>
                <td>${fmtNum(it.paidQty)}</td>
                <td>${fmtNum(it.refundQty || 0)}</td>
              </tr>`).join('')}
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

    const cardsListHtml = `
      <div class="card">
        <div class="sec-t">
          <span>积分卡明细（卡号与二维码）</span>
          <span class="sub">共 ${fmtNum(allCards.length)} 张 · 号段 <span class="mono">${esc(firstCardNo)}</span> ～ <span class="mono">${esc(lastCardNo)}</span></span>
        </div>
        <div class="at-filter-bar" style="padding:8px 0 12px;margin-bottom:8px">
          <input class="at-search" id="od-card-kw" style="min-width:200px" value="${esc(cf.kw || '')}" placeholder="搜索积分卡卡号 / 点评卡名称">
          ${m.categories.length > 1 ? `<select id="od-card-cat"><option value="">全部产品类别</option>${m.categories.map(cat => `<option value="${esc(cat)}" ${cf.cat === cat ? 'selected' : ''}>${esc(cat)}</option>`).join('')}</select>` : ''}
          <select id="od-card-st">
            <option value="">全部卡片状态</option>
            ${['随主单推进', '已交付', '申请审核中', '已退款', '已作废'].map(s => `<option value="${s}" ${cf.st === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
          ${(cf.kw || cf.cat || cf.st) ? `<button type="button" class="act" data-act="resetOrderCardFilter">清除筛选</button>` : ''}
          <div class="fb-grow"></div>
          <button type="button" class="btn sm" data-act="exportOrderCardsXlsx:${esc(o.orderNo)}">导出本单卡号与二维码</button>
        </div>
        <div class="at-tbl-scroll">
          <table class="sub-table">
            <thead><tr><th>序号</th><th>卡号</th><th>产品类别 / 点评卡</th><th>免费赠送</th><th>单价</th><th>二维码</th><th>状态</th></tr></thead>
            <tbody>
              ${cardSlice.length ? cardSlice.map(c => `<tr>
                <td class="amt">${c.seq}</td>
                <td><span class="mono">${esc(c.cardNo)}</span>${copyBtnHtml(c.cardNo)}</td>
                <td>${esc(c.category)} · ${esc(c.cardName)} <span style="color:var(--color-text-muted)">(+${c.growthScore})</span></td>
                <td>${c.isFree ? '<span class="tag tag-green">是</span>' : '否'}</td>
                <td class="amt">${fmtMoney(c.unitPrice)}</td>
                <td>
                  <div class="qr-cell">
                    <button type="button" class="qr-thumb" data-act="previewCardQr:${esc(o.orderNo)}:${c.seq}" title="点击查看高清二维码" aria-label="查看二维码">${makeQrSvg(c.qrUrl, 22)}</button>
                    <span class="mono" style="font-size:11.5px">${esc(c.qrUrl)}</span>
                    ${copyBtnHtml(c.qrUrl)}
                    <button type="button" class="act" data-act="previewCardQr:${esc(o.orderNo)}:${c.seq}">查看二维码</button>
                  </div>
                </td>
                <td>${statusTag(c.status)}</td>
              </tr>`).join('') : `<tr><td colspan="7" class="empty" style="padding:24px;text-align:center;color:var(--color-text-muted)">暂无匹配的积分卡卡号</td></tr>`}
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
    `;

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
            <button type="button" class="act" data-act="jumpApplyDrawer:${esc(a.applyNo)}"><span class="mono">${esc(a.applyNo)}</span></button>
          </div>
          <div class="sub2"><span class="amt">${fmtMoney(a.refundAmount)}</span> · ${fmtNum(a.applyQty)} 张 · 申请 ${esc((a.applyTime || '').slice(0, 16))}</div>
        </div>`).join('')}
      </div>
    ` : '';

    const refundsCardHtml = linkedRefunds.length ? `
      <div class="card">
        <div class="sec-t">关联退款单</div>
        ${linkedRefunds.map(r => kvRow(
          r.refundType || '退款单',
          `<button type="button" class="act" data-act="jumpRefundDrawer:${esc(r.refundNo)}"><span class="mono">${esc(r.refundNo)}</span></button>
          <div class="sub2">${statusTag(r.status || '退款成功')} <span class="amt">${fmtMoney(r.refundAmount)}</span> · ${fmtNum(r.refundQty)} 张 · 发起 ${esc((r.createdAt || '').slice(0, 16))}</div>`
        )).join('')}
      </div>
    ` : '';

    const topActionsHtml = [
      canUnpaidPay ? `<button type="button" class="btn pri" data-act="jumpPayFromOrder:${esc(o.orderNo)}">去批次支付</button>` : '',
      canPostRefund ? `<button type="button" class="btn pri" data-act="openApplyRefundModal:${esc(o.orderNo)}">申请退款</button>` : '',
      canPreCancel ? `<button type="button" class="btn danger" data-act="agentCancelOrder:${esc(o.orderNo)}">取消办理</button>` : '',
    ].filter(Boolean).join('');

    return `
      <div class="od-crumb">
        <button type="button" class="od-back" data-act="backToOrderList">← 返回办理明细</button>
        <span>德育积分卡 / <button type="button" class="act" data-act="backToOrderList" style="padding:0">办理明细</button> / <b class="mono" style="color:var(--color-text-primary)">${esc(o.orderNo)}</b></span>
      </div>
      <div class="page-head">
        <div>
          <h1 style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <span>办理记录 · ${esc(o.schoolName)}</span>
            ${statusTag(o.status)}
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
    if (UI.orderDetailNo) {
      const targetOrder = (ST.orders || []).find(x => x.orderNo === UI.orderDetailNo);
      if (targetOrder) return renderOrderDetailSubpage(targetOrder);
      UI.orderDetailNo = '';
    }

    const scope = 'mc_order', f = getF(scope), a = getA(scope);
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
          (!kw || o.orderNo.toLowerCase().includes(kw) || o.schoolName.toLowerCase().includes(kw) || (o.batchNo || '').toLowerCase().includes(kw) || cardNames.toLowerCase().includes(kw)) &&
          (!a.category || m.categories.includes(a.category)) &&
          matchDateRange(o.submitTime, a.d1, a.d2);
      });

    const activeSt = UI.orderKpi || a.status || '';
    const list = baseWithoutStatus.filter(o => !activeSt || o.status === activeSt);

    const kpiDefs = [
      { f: '待支付', label: '待支付', ic: 'c4', color: '#f5222d', sub: '学校已提单待代理商合并支付' },
      { f: '待生产', label: '待生产', ic: 'c3', color: '#fa8c16', sub: '已支付待合并确认下单' },
      { f: '生产中', label: '生产中', ic: 'c1', color: 'var(--color-primary)', sub: '已锁定生产批次制卡中' },
      { f: '已发货', label: '已发货', ic: 'c5', color: '#722ed1', sub: '批次已寄出 · 待学校签收' },
      { f: '已收货', label: '已收货', ic: 'c2', color: '#52c41a', sub: '学校已签收 · 本次办理完成' },
      { f: '已取消', label: '已取消', ic: 'c0', color: 'var(--color-text-muted)', sub: '未生产取消 / 收货前退完关单' },
    ];
    const kpiBarHtml = kpiDefs.map(k => {
      const cnt = baseWithoutStatus.filter(o => o.status === k.f).length;
      return `<div class="card kpi kpi-click ${UI.orderKpi === k.f ? 'sel' : ''}" tabindex="0" data-act="orderKpi:${k.f}">
        <div class="kpi-label"><span class="kpi-ic ${k.ic}">${KPI_CIRCLE_SVG}</span>${esc(k.label)}</div>
        <div class="kpi-value" style="color:${k.color}">${cnt}<em>单</em></div>
        <div class="kpi-sub">${esc(k.sub)}</div>
      </div>`;
    }).join('');

    const pg = atPaginate(list, scope, '单', 10);
    return `
      <div class="page-head">
        <div><h1>办理明细</h1></div>
        <div class="ph-actions">
          <button type="button" class="btn" data-act="exportOrdersXlsx">导出当前结果</button>
        </div>
      </div>
      <div class="kpi-bar-hd"><span>全部办理记录 <b style="font-variant-numeric:tabular-nums">${sourceOrders.length}</b> 单</span><span class="hint">点击卡片筛选，再点取消</span></div>
      <div class="kpi-bar cols-6">${kpiBarHtml}</div>
      <div class="filter-bar">
        ${academicYearSelectHtml(scope, f, true)}
        ${regionSelectorsHtml(scope, f)}
        <div class="f-item"><label>学校名称</label><input class="ipt" style="width:150px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="请输入学校名称"></div>
        <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="RFID积分卡" ${f.category === 'RFID积分卡' ? 'selected' : ''}>RFID积分卡</option><option value="二维码积分卡" ${f.category === '二维码积分卡' ? 'selected' : ''}>二维码积分卡</option></select></div>
        <div class="f-item"><label>记录状态</label><select class="sel" data-f-scope="${scope}" data-f-key="status"><option value="">全部状态</option>${['待支付', '待生产', '生产中', '已发货', '已收货', '已取消'].map(s => `<option value="${s}" ${(UI.orderKpi || f.status) === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <div class="f-item"><label>关键词</label><input class="ipt" style="width:215px" data-f-scope="${scope}" data-f-key="kw" value="${esc(f.kw || '')}" placeholder="办理记录编号 / 批次号 / 点评卡"></div>
        ${dateRangeHtml(scope, f, '提交时间')}
        <div class="f-actions">
          <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
          <button type="button" class="btn" data-act="reset:${scope}">重置</button>
        </div>
      </div>
      <div class="card flush">
        <div class="at-tbl-scroll">
          <table class="mc-tbl">
            <thead><tr><th>办理记录编号</th><th>办理学年</th><th>所在区域</th><th>学校名称</th><th>产品类别</th><th>点评卡配置摘要</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>退款张数</th><th>实付金额</th><th>关联批次号</th><th>记录状态</th><th>提交时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(o => {
                const m = calcOrderMetrics(o);
                const firstIt = o.items?.[0];
                const summary = firstIt ? `${firstIt.cardName}（${firstIt.dimension} · +${firstIt.growthScore}）${o.items.length > 1 ? ` 等${o.items.length}项` : ''}` : '--';
                const canUnpaidPay = o.status === '待支付';
                const canPreCancel = o.status === '待生产' || o.status === '待支付';
                const canPostRefund = canApplyRefundOrder(o);
                return `<tr${o.status === '已取消' ? ' style="opacity:.72"' : ''}>
                  <td><button type="button" class="act" data-act="openOrderDetail:${esc(o.orderNo)}"><span class="mono">${esc(o.orderNo)}</span></button></td>
                  <td>${esc(orderAcademicYear(o))}</td>
                  <td>${esc(o.province + o.city + o.district)}</td>
                  <td><b>${esc(o.schoolName)}</b></td>
                  <td>${esc(m.categories.join('、'))}</td>
                  <td title="${esc(summary)}">${esc(summary)}</td>
                  <td><b>${fmtNum(m.totalQty)}</b></td>
                  <td>${fmtNum(m.freeQty)}</td>
                  <td>${fmtNum(m.paidQty)}</td>
                  <td>${m.refundQty}</td>
                  <td class="amt">${canUnpaidPay ? `${fmtMoney(0)}<div class="sub-muted">待付 ${fmtMoney(m.dueAmount)}</div>` : fmtMoney(m.paidAmount)}</td>
                  <td>${o.batchNo ? `<span class="mono">${esc(o.batchNo)}</span>` : '—'}</td>
                  <td>${statusTag(o.status)}</td>
                  <td>${esc(o.submitTime)}</td>
                  <td>
                    <button type="button" class="act" data-act="openOrderDetail:${esc(o.orderNo)}">详情</button>
                    ${canUnpaidPay ? `<button type="button" class="act" data-act="jumpPayFromOrder:${esc(o.orderNo)}">支付</button>` : ''}
                    ${canPostRefund ? `<button type="button" class="act" data-act="openApplyRefundModal:${esc(o.orderNo)}">申请退款</button>` : ''}
                    ${canPreCancel ? `<button type="button" class="act danger" data-act="agentCancelOrder:${esc(o.orderNo)}">取消办理</button>` : ''}
                  </td>
                </tr>`;
              }).join('') : `<tr><td colspan="15" style="text-align:center;color:var(--color-text-muted);padding:40px 0">暂无符合条件的办理记录</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 3：德育积分卡 -> 退款单（1:1 对齐运营后台德育积分卡退款单，剔除运营模式/代理商冗余字段）
   * ========================================================================= */
  function normalizeRefundTypeLabel(tp) {
    const map = {
      '代理商未确认前取消': '代理商取消全额',
      '运营后台部分退款': '运管部分',
      '运营后台全额退款': '运管全额',
      '运营后台收货前取消': '运管全额',
      '代理商售后退款审核': '代理商部分',
      '售后退款审核通过': '代理商部分',
    };
    return map[tp] || tp || '代理商部分';
  }

  function matchRefundTypeGroup(r, kpiKey) {
    if (!kpiKey) return true;
    const tp = normalizeRefundTypeLabel(r.refundType);
    if (kpiKey === '代理商售后') return tp === '代理商部分' || tp === '代理商全额';
    return tp === kpiKey;
  }

  function getFilteredRefunds(ignoreKpi = false) {
    if (UI.forceEmpty) return [];
    const st = UI.rf;
    const q = (st.q || '').trim().toLowerCase();
    return [...(ST.refunds || [])]
      .sort((x, y) => String(y.createdAt || '').localeCompare(String(x.createdAt || '')))
      .filter(r => {
        const tpLabel = normalizeRefundTypeLabel(r.refundType);
        if (q && !(r.refundNo + ' ' + r.orderNo + ' ' + r.schoolName).toLowerCase().includes(q)) return false;
        if (st.tp && tpLabel !== st.tp) return false;
        if (!matchQuickDateWindow(st, r.createdAt)) return false;
        if (!ignoreKpi && st.kpi && !matchRefundTypeGroup(r, st.kpi)) return false;
        return true;
      });
  }

  function renderRefundsPage() {
    const st = UI.rf;
    const base = getFilteredRefunds(true);
    const list = getFilteredRefunds(false);

    const kpiCards = [
      { f: '代理商取消全额', label: '代理商取消全额', ic: 'c0', color: 'var(--color-text-primary)', sub: '提交生产前自主取消 · 全额退回钱包' },
      { f: '运管部分', label: '运管部分', ic: 'c1', color: 'var(--color-primary)', sub: '收货前运管发起部分退卡' },
      { f: '运管全额', label: '运管全额', ic: 'c5', color: '#722ed1', sub: '收货前运管整单退款关单' },
      { f: '代理商售后', label: '代理商申请退款', ic: 'c2', color: '#52c41a', sub: '退款申请审核通过 · 实时退回钱包' },
    ];
    const kpisHtml = kpiCards.map(k => {
      const cnt = base.filter(r => matchRefundTypeGroup(r, k.f)).length;
      return `<div class="card kpi kpi-click ${st.kpi === k.f ? 'sel' : ''}" tabindex="0" data-act="rfKpi:${esc(k.f)}">
        <div class="kpi-label"><span class="kpi-ic ${k.ic}">${KPI_CIRCLE_SVG}</span>${esc(k.label)}</div>
        <div class="kpi-value" style="color:${k.color}">${cnt}<em>单</em></div>
        <div class="kpi-sub">${esc(k.sub)}</div>
      </div>`;
    }).join('');

    const tipParts = [];
    if (st.kpi) tipParts.push(kpiCards.find(x => x.f === st.kpi)?.label || st.kpi);
    if (st.tp) tipParts.push(`类型：${st.tp}`);
    if (st.q) tipParts.push(`关键词「${st.q}」`);
    const dtTxt = quickDateTipText(st);
    if (dtTxt) tipParts.push(`时间：${dtTxt}`);

    const pg = atPaginate(list, 'mc_refund', '单', 20);
    return `
      <div class="page-head"><div><h1>退款单</h1></div></div>
      <div class="kpi-bar-hd"><span>全部退款单 <b style="font-variant-numeric:tabular-nums">${(ST.refunds || []).length}</b> 单</span><span class="hint">点击卡片筛选，再点取消</span></div>
      <div class="kpi-bar">${kpisHtml}</div>
      <div class="card flush">
        <div class="at-filter-bar">
          <input class="at-search" id="rf-q-input" value="${esc(st.q || '')}" placeholder="退款单编号 / 办理记录编号 / 学校">
          <select id="rf-tp-sel">
            <option value="">全部类型</option>
            ${['代理商取消全额', '运管部分', '运管全额', '代理商部分', '代理商全额'].map(tp => `<option value="${tp}" ${st.tp === tp ? 'selected' : ''}>${tp}</option>`).join('')}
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
          <div class="fb-grow"></div>
          <button type="button" class="btn sm" data-act="exportRefundsXlsx">导出当前结果</button>
        </div>
        ${tipParts.length ? `<span class="fb-active-tip"><span>已筛选：${esc(tipParts.join(' · '))}</span><i data-act="resetRfFilters" title="清除全部筛选">×</i></span>` : ''}
        <div class="at-tbl-scroll">
          <table class="at-table">
            <thead><tr><th>退款单编号</th><th>办理记录</th><th>学校</th><th>退款金额</th><th>退款类型</th><th>退款张数</th><th>退款单状态</th><th>操作人</th><th>发起时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(r => {
                const tpLabel = normalizeRefundTypeLabel(r.refundType);
                const stLabel = r.status === '已退款' ? '退款成功' : (r.status || '退款成功');
                return `<tr>
                  <td><span class="mono">${esc(r.refundNo)}</span></td>
                  <td><button type="button" class="act" data-act="jumpOrderDetail:${esc(r.orderNo)}" title="点击跳转办理明细订单详情子页面"><span class="mono">${esc(r.orderNo)}</span></button></td>
                  <td><b>${esc(r.schoolName)}</b></td>
                  <td class="amt">${fmtMoney(r.refundAmount)}</td>
                  <td>${esc(tpLabel)}</td>
                  <td>${fmtNum(r.refundQty)} 张</td>
                  <td>${statusTag(stLabel)}</td>
                  <td>${esc(r.operator || '—')}</td>
                  <td style="white-space:nowrap;font-variant-numeric:tabular-nums">${esc(r.createdAt)}</td>
                  <td><button type="button" class="act" data-act="openRefundDrawer:${esc(r.refundNo)}">详情</button></td>
                </tr>`;
              }).join('') : `<tr><td colspan="10" class="empty">暂无符合条件的退款单</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 4：德育积分卡 -> 退款申请（1:1 对齐运营后台退款审核结构，剔除代理商列，待审核支持撤回）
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
    const st = UI.ra;
    const base = getFilteredApplies(true);
    const list = getFilteredApplies(false);

    const kpiDefs = [
      { f: '待审核', label: '待审核', ic: 'c3', color: '#fa8c16', sub: '等待平台审核，可主动撤回' },
      { f: '已通过', label: '已通过', ic: 'c2', color: '#52c41a', sub: '已创建退款单退回本代理商钱包' },
      { f: '已驳回', label: '已驳回', ic: 'c4', color: '#f5222d', sub: '积分卡已解锁，可查看驳回原因' },
      { f: '已撤回', label: '已撤回', ic: 'c0', color: 'var(--color-text-muted)', sub: '本代理商在审核前撤回' },
    ];
    const kpisHtml = kpiDefs.map(k => {
      const cnt = base.filter(a => a.status === k.f).length;
      return `<div class="card kpi kpi-click ${st.kpi === k.f ? 'sel' : ''}" tabindex="0" data-act="raKpi:${esc(k.f)}">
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
      <div class="kpi-bar-hd"><span>全部退款申请 <b style="font-variant-numeric:tabular-nums">${(ST.refundApplies || []).length}</b> 单</span><span class="hint">点击卡片筛选，再点取消</span></div>
      <div class="kpi-bar">${kpisHtml}</div>
      <div class="card flush">
        <div class="at-filter-bar">
          <input class="at-search" id="ra-q-input" value="${esc(st.q || '')}" placeholder="申请编号 / 办理记录编号 / 学校">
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
          <div class="fb-grow"></div>
          <button type="button" class="btn sm" data-act="exportRefundApplyXlsx">导出当前结果</button>
        </div>
        ${tipParts.length ? `<span class="fb-active-tip"><span>已筛选：${esc(tipParts.join(' · '))}</span><i data-act="resetRaFilters" title="清除全部筛选">×</i></span>` : ''}
        <div class="at-tbl-scroll">
          <table class="at-table">
            <thead><tr><th>申请编号</th><th>办理记录</th><th>学校</th><th>申请金额</th><th>退款张数</th><th>申请状态</th><th>审核结果</th><th>申请人</th><th>申请时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(a => {
                let resHtml = '—';
                if (a.status === '已驳回') resHtml = `<span style="color:var(--color-danger)">驳回原因：${esc(a.auditRemark || '--')}</span>`;
                else if (a.status === '已撤回') resHtml = `<span style="color:var(--color-text-muted)">${esc((a.withdrawTime || a.applyTime || '').slice(0, 16))} 撤回</span>`;
                else if (a.status === '已通过') {
                  resHtml = `${esc(a.auditRemark || '审核通过')}${a.refundNo ? `<div class="sub2">退款单 <button type="button" class="act" style="padding:0" data-act="jumpRefundDrawer:${esc(a.refundNo)}"><span class="mono">${esc(a.refundNo)}</span></button></div>` : ''}`;
                }
                return `<tr>
                  <td><span class="mono">${esc(a.applyNo)}</span></td>
                  <td><button type="button" class="act" data-act="jumpOrderDetail:${esc(a.orderNo)}" title="点击跳转办理明细订单详情子页面"><span class="mono">${esc(a.orderNo)}</span></button></td>
                  <td><b>${esc(a.schoolName)}</b></td>
                  <td class="amt">${fmtMoney(a.refundAmount)}</td>
                  <td>${fmtNum(a.applyQty)} 张</td>
                  <td>${statusTag(a.status)}</td>
                  <td style="max-width:260px">${resHtml}</td>
                  <td>${esc(a.applicant || '林晓雨（ag_lin）')}</td>
                  <td style="white-space:nowrap;font-variant-numeric:tabular-nums">${esc(a.applyTime)}</td>
                  <td style="white-space:nowrap">
                    <button type="button" class="act" data-act="openRefundApplyDrawer:${esc(a.applyNo)}">详情</button>
                    ${a.status === '待审核' ? `<button type="button" class="act danger" data-act="withdrawRefundApply:${esc(a.applyNo)}">撤回</button>` : ''}
                  </td>
                </tr>`;
              }).join('') : `<tr><td colspan="10" class="empty">暂无符合条件的退款申请</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 5：财务管理 -> 钱包管理（统一资金池 + 双通道充值支付单 + 关联消费订单抽屉）
   * ========================================================================= */
  function renderWalletPage() {
    const wl = D.computeUnifiedWallet(ST);
    const tabs = [
      ['ledgers', '钱包收支流水', wl.ledgerCount],
      ['recharges', '充值记录与支付单', wl.rechargeOrderCount],
    ];

    let tabBody = '';
    if (UI.walletTab === 'ledgers') {
      const scope = 'wl_ledger', f = getF(scope), a = getA(scope);
      const sourceRows = UI.forceEmpty ? [] : wl.ledgers;
      const filtered = sourceRows.filter(t => {
        const kw = (a.kw || '').trim().toLowerCase();
        return (!a.type || t.type === a.type) &&
          (!kw || t.txNo.toLowerCase().includes(kw) || (t.refNo || '').toLowerCase().includes(kw) || (t.batchNo || '').toLowerCase().includes(kw) || (t.orderNo || '').toLowerCase().includes(kw) || (t.bankSerial || '').toLowerCase().includes(kw) || (t.summary || '').toLowerCase().includes(kw)) &&
          matchDateRange(t.time, a.d1, a.d2);
      });
      const pg = paginate(filtered, scope, 12);

      tabBody = `
        <div class="filter-bar">
          <div class="f-item"><label>业务类型</label>
            <select class="sel" data-f-scope="${scope}" data-f-key="type">
              <option value="">全部类型</option>
              ${['充值', '消费', '退款退回', '提现', '校徽结算'].map(t => `<option value="${t}" ${f.type === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div class="f-item"><label>关键词</label><input class="ipt" style="width:250px" data-f-scope="${scope}" data-f-key="kw" value="${esc(f.kw || '')}" placeholder="钱包流水号 / 批次或订单号 / 支付单号 / 银行流水号"></div>
          ${dateRangeHtml(scope, f, '变动时间')}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
            <button type="button" class="btn" data-act="exportWalletLedgersXlsx">导出收支流水</button>
          </div>
        </div>

        <div class="card flush">
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>钱包流水号</th><th>变动时间</th><th>业务类型</th><th>通道 / 结算方式</th><th>变动金额</th><th>变动后可用余额</th><th>关联业务单号 / 银行流水号</th><th>摘要说明（消费内容 / 数量 / 备注）</th><th>操作</th></tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(t => {
                  const isPos = Number(t.amount) >= 0;
                  const amtHtml = `<b style="color:${isPos ? 'var(--color-success)' : 'var(--color-text-primary)'}">${isPos ? '+' : '−'}${fmtMoney(Math.abs(t.amount))}</b>`;
                  let refCell = `<span class="mono">${esc(t.refNo || '--')}</span>`;
                  let opCell = '<span style="color:var(--color-text-muted)">--</span>';

                  if (t.type === '消费' || t.type === '退款退回') {
                    const targetKey = t.orderNo ? `ORDER:${t.orderNo}` : `BATCH:${t.batchNo}`;
                    refCell = `<button type="button" class="lk mono" data-act="openConsumeDrawer:${esc(targetKey)}"><b>${esc(t.refNo || t.orderNo || t.batchNo)}</b></button>`;
                    opCell = `<button type="button" class="lk" data-act="openConsumeDrawer:${esc(targetKey)}">查看关联订单</button>`;
                  } else if (t.type === '充值' && t.payOrderNo) {
                    refCell = `<span class="mono">${esc(t.payOrderNo)}</span>${t.bankSerial ? `<div class="sub-muted mono">${esc(t.bankSerial)}</div>` : ''}`;
                    opCell = `<button type="button" class="lk" data-act="openRechargeDetail:${esc(t.payOrderNo)}">查看支付单/回单</button>`;
                  } else if (t.type === '提现' && t.wdNo) {
                    refCell = `<span class="mono">${esc(t.wdNo)}</span>`;
                    opCell = `<button type="button" class="lk" data-act="openWithdrawInfo:${esc(t.wdNo)}">查看提现信息</button>`;
                  } else if (t.isBase) {
                    opCell = `<button type="button" class="lk" data-act="goBadgeSettle">查看校徽结算明细</button>`;
                  }

                  return `<tr>
                    <td><span class="mono">${esc(t.txNo)}</span></td>
                    <td>${esc(t.time)}</td>
                    <td>${txTypeTag(t.type)}</td>
                    <td>${esc(t.method || '--')}</td>
                    <td>${amtHtml}</td>
                    <td><b>${fmtMoney(t.balanceAfter)}</b></td>
                    <td>${refCell}</td>
                    <td class="wrap">${esc(t.summary)}</td>
                    <td>${opCell}</td>
                  </tr>`;
                }).join('') : `<tr><td colspan="9" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>
      `;
    } else {
      const scope = 'wl_rc', f = getF(scope), a = getA(scope);
      const sourceRows = UI.forceEmpty ? [] : [...(ST.rechargeOrders || [])].sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
      const filtered = sourceRows.filter(r => {
        const kw = (a.kw || '').trim().toLowerCase();
        return (!a.channelType || r.channelType === a.channelType) &&
          (!a.status || r.status === a.status) &&
          (!kw || r.payOrderNo.toLowerCase().includes(kw) || (r.bankSerial || '').toLowerCase().includes(kw) || (r.walletTxNo || '').toLowerCase().includes(kw) || (r.payerBank || '').toLowerCase().includes(kw)) &&
          matchDateRange(r.createdAt, a.d1, a.d2);
      });
      const pg = paginate(filtered, scope, 12);

      tabBody = `
        <div class="filter-bar">
          <div class="f-item"><label>充值通道</label>
            <select class="sel" data-f-scope="${scope}" data-f-key="channelType">
              <option value="">全部通道</option>
              <option value="ONLINE_CORP" ${f.channelType === 'ONLINE_CORP' ? 'selected' : ''}>线上对公直接支付</option>
              <option value="OFFLINE_AUDIT" ${f.channelType === 'OFFLINE_AUDIT' ? 'selected' : ''}>线下打款后台审核</option>
            </select>
          </div>
          <div class="f-item"><label>单据状态</label>
            <select class="sel" data-f-scope="${scope}" data-f-key="status">
              <option value="">全部状态</option>
              ${['待支付', '待审核', '已入账', '已驳回', '已撤回', '已关闭'].map(s => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="f-item"><label>关键词</label><input class="ipt" style="width:240px" data-f-scope="${scope}" data-f-key="kw" value="${esc(f.kw || '')}" placeholder="支付单/申请单号 / 银行流水号 / 钱包流水号"></div>
          ${dateRangeHtml(scope, f, '发起时间')}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
            <button type="button" class="btn" data-act="exportRechargeOrdersXlsx">导出充值对账单</button>
          </div>
        </div>

        <div class="card flush">
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>支付单 / 申请单号</th><th>充值通道</th><th>支付方式明细</th><th>充值金额</th><th>付款账户</th><th>渠道 / 银行交易流水号</th><th>单据状态</th><th>关联钱包流水号</th><th>发起时间</th><th>到账 / 审核时间</th><th>操作</th></tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(r => `<tr>
                  <td><span class="mono"><b>${esc(r.payOrderNo)}</b></span></td>
                  <td><span class="tag ${r.channelType === 'ONLINE_CORP' ? 'tag-blue' : 'tag-purple'}">${esc(r.channelLabel)}</span></td>
                  <td>${esc(r.subMethod)}</td>
                  <td><b style="color:var(--color-success)">+${fmtMoney(r.amount)}</b></td>
                  <td>${esc(r.payerName)}<div class="sub-muted">${esc(r.payerBank)}</div></td>
                  <td><span class="mono">${esc(r.bankSerial || '--（待支付回写）')}</span></td>
                  <td>${statusTag(r.status)}</td>
                  <td><span class="mono">${esc(r.walletTxNo || '--')}</span></td>
                  <td>${esc(r.createdAt)}</td>
                  <td>${esc(r.finishedAt || '--')}</td>
                  <td>
                    ${r.status === '待支付' ? `<button type="button" class="lk" data-act="openOnlineCashier:${esc(r.payOrderNo)}">继续支付</button><button type="button" class="lk danger" data-act="closeOnlinePayOrder:${esc(r.payOrderNo)}">关闭</button>` : ''}
                    <button type="button" class="lk" data-act="openRechargeDetail:${esc(r.payOrderNo)}">${r.channelType === 'ONLINE_CORP' ? '支付单详情' : '申请与回单'}</button>
                    ${r.status === '待审核' ? `<button type="button" class="lk danger" data-act="withdrawOfflineRecharge:${esc(r.payOrderNo)}">撤回</button>` : ''}
                  </td>
                </tr>`).join('') : `<tr><td colspan="11" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>
      `;
    }

    return `
      <div class="page-head">
        <div>
          <h1>钱包管理</h1>
          <p class="ph-desc">本代理商统一可用资金池（融合智能校徽结算可提现净额、钱包充值、德育积分卡采购消费、积分卡退款退回与对公提现；支持「线上对公直接支付」与「线下打款后台审核」双通道充值，不做钱包退款，富余资金统一通过提现申请出账）</p>
        </div>
        <div class="ph-actions">
          <button type="button" class="btn" data-act="goWithdrawPage">申请提现</button>
          <button type="button" class="btn pri" data-act="openRechargeModal">立即充值</button>
        </div>
      </div>

      <div class="msg-bar">
        <div class="msg-bar-items">
          <span><b>钱包消息与记录动态：</b></span>
          <span>收支流水共 <b>${wl.ledgerCount}</b> 条</span>
          <span>｜</span>
          <span>待支付线上对公支付单 <b style="color:${wl.pendingOnlineCnt ? '#d46b08' : 'inherit'}">${wl.pendingOnlineCnt}</b> 笔</span>
          <span>｜</span>
          <span>待审核线下打款充值单 <b style="color:${wl.pendingOfflineCnt ? '#d46b08' : 'inherit'}">${wl.pendingOfflineCnt}</b> 笔</span>
          <span>｜</span>
          <span>待审核积分卡退款申请 <b style="color:${wl.pendingRefundCnt ? '#2f6bff' : 'inherit'}">${wl.pendingRefundCnt}</b> 笔</span>
        </div>
        <div>
          ${(wl.pendingOnlineCnt + wl.pendingOfflineCnt) > 0 ? `<button type="button" class="lk" data-act="walletTab:recharges">查看待处理充值单 ›</button>` : ''}
        </div>
      </div>

      <div class="kpi-grid cols-5">
        <div class="kpi-card hero">
          <div class="kpi-label">
            <span>当前钱包可用余额</span>
            <span class="tag tag-blue">统一资金池</span>
          </div>
          <div class="kpi-val" style="color:var(--color-primary)">${fmtMoney(wl.availableBalance)}</div>
          <div class="kpi-sub">总账面 ${fmtMoney(wl.totalBookBalance)} − 校徽退款预留金 ${fmtMoney(wl.reserveYuan)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>校徽结算净转入（可支配）</span></div>
          <div class="kpi-val">${fmtMoney(wl.badgeNetAvailYuan)}</div>
          <div class="kpi-sub">校徽入账 ${fmtMoney(wl.badgeGrossYuan)} − 提现 ${fmtMoney(wl.withdrawCutYuan)} − 预留金</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>累计钱包充值入账</span></div>
          <div class="kpi-val" style="color:var(--color-success)">+${fmtMoney(wl.rechargeTotal)}</div>
          <div class="kpi-sub">线上对公直连 + 线下回单审核已入账</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>累计德育积分卡消费</span></div>
          <div class="kpi-val">−${fmtMoney(wl.consumeTotal)}</div>
          <div class="kpi-sub">按授权渠道拿货价 × 付费张数扣减</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>积分卡退款退回钱包</span></div>
          <div class="kpi-val" style="color:#08979c">+${fmtMoney(wl.refundBackTotal)}</div>
          <div class="kpi-sub">未生产取消、退款审核通过及后台取消退回</div>
        </div>
      </div>

      <div class="tabs-bar" style="margin-bottom:12px;border:1px solid var(--color-border);border-radius:8px">
        ${tabs.map(([k, label, cnt]) => `<button type="button" class="tab-btn ${UI.walletTab === k ? 'active' : ''}" data-act="walletTab:${k}">${esc(label)}<span class="tab-cnt">${cnt}</span></button>`).join('')}
      </div>

      ${tabBody}
    `;
  }

  /* =========================================================================
   * 弹窗与抽屉基础设施
   * ========================================================================= */
  function openModal(titleHtml, bodyHtml, footHtml, size = '', rawTitle = false) {
    const root = document.getElementById('mc-modal-root');
    root.innerHTML = `<div class="mc-mask" data-mask-close="modal">
      <div class="mc-dlg ${size}" role="dialog" aria-modal="true">
        <div class="mc-dh"><span>${rawTitle ? titleHtml : esc(titleHtml)}</span><button type="button" class="mc-dx" data-act="closeModal" aria-label="关闭">×</button></div>
        <div class="mc-db">${bodyHtml}</div>
        <div class="mc-df">${footHtml}</div>
      </div>
    </div>`;
  }
  function closeModal() { document.getElementById('mc-modal-root').innerHTML = ''; }

  function openDrawer(titleHtml, bodyHtml, isSub = false, rawTitle = false, footExtra = '', slim = false) {
    const root = document.getElementById(isSub ? 'mc-subdrawer-root' : 'mc-drawer-root');
    root.innerHTML = `<div class="mc-drawer-mask ${isSub ? 'sub-level' : ''}" data-mask-close="${isSub ? 'subdrawer' : 'drawer'}">
      <div class="mc-drawer ${isSub ? 'sub-drawer' : ''} ${slim ? 'slim-drawer' : ''}" role="dialog" aria-modal="true">
        <div class="mc-dh"><span class="dw-title-wrap">${rawTitle ? titleHtml : esc(titleHtml)}</span><button type="button" class="mc-dx" data-act="${isSub ? 'closeSubDrawer' : 'closeDrawer'}" aria-label="关闭">×</button></div>
        <div class="mc-db">${bodyHtml}</div>
        <div class="mc-df">${footExtra}<button type="button" class="btn ${footExtra ? '' : 'pri'}" data-act="${isSub ? 'closeSubDrawer' : 'closeDrawer'}">关闭</button></div>
      </div>
    </div>`;
  }
  function closeDrawer() {
    document.getElementById('mc-subdrawer-root').innerHTML = '';
    document.getElementById('mc-drawer-root').innerHTML = '';
  }
  function closeSubDrawer() { document.getElementById('mc-subdrawer-root').innerHTML = ''; }

  /* =========================================================================
   * 核心弹窗 1：订单批次详情（1:1 对齐运营后台，标题去掉代理标签，已发货/已收货展示单行物流条与悬浮轨迹）
   * ========================================================================= */
  let currentViewingBatchKey = '';
  function showBatchDetailModal(key) {
    currentViewingBatchKey = key;
    const b = buildStatBatches().find(x => x.key === key);
    if (!b) return toast('未找到对应批次或学校待生产记录', 'err');
    const rows = [];
    b.orders.forEach(o => {
      (o.items || []).forEach(it => {
        rows.push({ orderNo: o.orderNo, orderStatus: o.status, cancelActor: o.cancelActor, ...it });
      });
    });

    const isShippedOrDone = ['已发货', '已收货'].includes(b.status);
    let shipStripHtml = '';
    if (isShippedOrDone) {
      const carrier = b.carrier || '顺丰速运';
      const tn = b.trackingNo || 'SF1689203471823';
      const shipTime = b.shipTime || b.confirmTime || '--';
      const shipStBadge = b.status === '已收货'
        ? '<span class="tag tag-green">已到校</span>'
        : '<span class="tag tag-blue">运输中</span>';
      const tracks = buildBatchLogisticsTracks(b);
      shipStripHtml = `
        <div class="cd-ship">
          <span><span class="k">承运商</span>${esc(carrier)}</span>
          <span>
            <span class="k">物流单号</span><span class="mono">${esc(tn)}</span>
            <button type="button" class="cp-btn" data-act="copyText:${esc(tn)}" title="复制物流单号">${COPY_ICON_SVG}</button>
          </span>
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
        <table class="mc-tbl" style="min-width:920px">
          <thead><tr><th>办理记录编号</th><th>产品类别</th><th>产品款式</th><th>点评卡名称</th><th>指标维度</th><th>指定点评项</th><th>积分值</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>退款张数</th><th>状态</th></tr></thead>
          <tbody>
            ${rows.map(r => `<tr>
              <td><button type="button" class="act" data-act="jumpOrderDetail:${esc(r.orderNo)}"><span class="mono">${esc(r.orderNo)}</span></button></td>
              <td>${esc(r.category)}</td>
              <td>${esc(r.modelName)}</td>
              <td><b>${esc(r.cardName)}</b></td>
              <td>${esc(r.dimension)}</td>
              <td>${esc(r.evalItem || '--')}</td>
              <td><span class="tag tag-green">+${r.growthScore}</span></td>
              <td><b>${Number(r.freeQty || 0) + Number(r.paidQty || 0)}</b></td>
              <td>${r.freeQty || 0}</td>
              <td>${r.paidQty || 0}</td>
              <td>${r.refundQty || 0}</td>
              <td>${r.opsCancelled || r.cancelActor === 'OPS' ? '<span class="tag tag-cyan">后台取消(保留计数)</span>' : statusTag(r.orderStatus)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
    const foot = `
      ${b.status === '待支付' ? `<button type="button" class="btn pri" data-act="openPayBatch:${esc(b.key)}">支付</button>` : ''}
      ${b.status === '待生产' && ST.confirmEnabled !== false ? `<button type="button" class="btn pri" data-act="confirmBatch:${esc(b.schoolId)}">确认下单</button>` : ''}
      ${b.batchNo && ST.exportEnabled !== false ? `<button type="button" class="btn" data-act="exportPkg:${esc(b.batchNo)}">明细导出</button>` : ''}
      <button type="button" class="btn" data-act="closeModal">关闭</button>
    `;
    openModal(`订单批次详情-${b.schoolName}`, body, foot, 'wide');
  }

  /* =========================================================================
   * 核心弹窗 2：确认下单（1:1 对齐运营后台只读收货地址确认弹窗）
   * ========================================================================= */
  function showConfirmBatchModal(schoolId) {
    const pool = buildStatBatches().find(b => b.status === '待生产' && b.schoolId === schoolId);
    if (!pool) return toast('该校当前没有待生产的记录', 'err');
    const sc = ST.schools.find(s => s.id === schoolId) || {};
    const savedOrder = pool.orders.find(o => o.shipReceiver && o.shipPhone && o.shipAddress);
    const receiver = String(savedOrder?.shipReceiver || sc.receiver || '校方总务处').trim();
    const phone = String(savedOrder?.shipPhone || sc.phone || '13858102345').trim();
    const address = String(savedOrder?.shipAddress || sc.address || pool.region).trim();

    const body = `
      <div class="cfm-addr-title">请确认学校收货地址，若地址有误，请联系学校进行更改</div>
      <div class="cfm-addr-row">
        <div class="cfm-addr-label"><span>收货人<i class="rq">*</i></span></div>
        <div class="addr-ro-box" aria-readonly="true">${esc(receiver)}</div>
      </div>
      <div class="cfm-addr-row">
        <div class="cfm-addr-label"><span>收货人联系方式<i class="rq">*</i></span></div>
        <div class="addr-ro-box" aria-readonly="true">${esc(phone)}</div>
      </div>
      <div class="cfm-addr-row">
        <div class="cfm-addr-label">
          <span>收货地址<i class="rq">*</i></span>
          <span class="cfm-addr-cnt">${address.length}/50</span>
        </div>
        <div class="addr-ro-box multi" aria-readonly="true">${esc(address)}</div>
      </div>
    `;
    openModal('确认下单', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="doConfirmBatch:${esc(schoolId)}">确认</button>
    `, 'sm');
  }

  function executeConfirmBatch(schoolId) {
    const pool = buildStatBatches().find(b => b.status === '待生产' && b.schoolId === schoolId);
    if (!pool) return;
    const t = D.nowStr();
    const batchNo = D.genNo('MC', 8);
    pool.orders.forEach(o => {
      o.batchNo = batchNo;
      o.status = '生产中';
      o.confirmTime = t;
    });
    D.saveState(ST);
    D.pushAgentOpLog('确认下单', batchNo, `学校：${pool.schoolName}；合并订单：${pool.orderCount}笔；总张数：${pool.totalQty}张（RFID ${pool.rfidQty}张 / 二维码 ${pool.qrQty}张）`);
    closeModal();
    render();
    toast(`已确认下单并生成生产批次 ${batchNo}`, 'ok');
  }

  /* =========================================================================
   * 核心弹窗 3：模拟学校提单（支持一次多选/添加多种积分卡合并为一个批次提交至「待支付」）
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
          packageName: pkg.name || `【${m.modelName}】德育积分卡`,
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
        <div><b>该学校当前已关闭「德育积分卡办理」功能开关</b><div style="margin-top:2px">如需提单，请先在「客户管理 → 学校账号管理 → 德育积分卡套餐」中开启。</div></div>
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
            <span>积分卡 #${idx + 1}</span>
            ${d.cards.length > 1 ? `<button type="button" class="lk" style="color:var(--color-danger)" data-act="removeDraftCard:${idx}">删除该卡种</button>` : ''}
          </div>

          <div class="f-row">
            <label class="req">积分卡款式：</label>
            <div class="f-ctl">
              <select class="sel ${errs.model ? 'err' : ''}" id="no-model-${idx}" data-no-model="${idx}" style="max-width:380px;width:100%">
                ${models.length ? models.map(m => `<option value="${esc(m.id)}" ${m.id === c.modelId ? 'selected' : ''}>${esc(m.category)} · ${esc(m.packageName || m.modelName)}${m.status !== '启用' ? '（已停用）' : ''}</option>`).join('') : '<option value="">该校暂无已配置积分卡套餐</option>'}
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
                <option value="">请选择</option>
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
          <span class="f-tip">一次可添加多种积分卡合并提交生卡需求，提交后作为一个合并批次进入代理商「待支付」列表</span>
        </div>
      </div>

      ${cardsHtml}

      <div style="margin-top:4px">
        <button type="button" class="btn sm" data-act="addDraftCard">+ 添加一种积分卡（同批次合并提单）</button>
      </div>
    `;

    openModal('模拟学校提单', body, `
      <span style="margin-right:auto;font-size:12.5px;color:var(--color-text-secondary)">当前批次共 <b>${d.cards.length}</b> 种积分卡（提交后进入「待支付」）</span>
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
      toast(`「${sc.name}」未开启德育积分卡办理功能，无法提交`, 'err');
      return;
    }

    const models = resolveSchoolEnabledModels(sc);
    const tree = D.getSchoolIndicatorTree(sc);
    let hasError = false;

    const validated = d.cards.map(c => {
      c.errors = {};
      const m = models.find(x => x.id === c.modelId);
      if (!m) c.errors.model = '请选择有效的积分卡款式';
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

    // 计算该校对应品类剩余免费额度（按提交顺序依次抵扣），提交后作为合并批次进入「待支付」（暂不扣钱包）
    const quota = D.getSchoolFreeQuotaInfo(ST, sc, D.DEFAULT_ACADEMIC_YEAR);
    let rfidRemain = quota.rfidRemain;
    let qrRemain = quota.qrRemain;
    const t = D.nowStr();
    const payBatchNo = D.genNo('MP', 8);
    let totalBatchQty = 0;
    let totalBatchDue = 0;
    const createdOrders = [];

    validated.forEach((v, idx) => {
      const isRfid = v.m.category === 'RFID积分卡';
      const split = D.splitOrderFreeAndPaid(v.qtyNum, isRfid ? rfidRemain : qrRemain);
      if (isRfid) rfidRemain = Math.max(0, rfidRemain - split.freeQty);
      else qrRemain = Math.max(0, qrRemain - split.freeQty);

      const orderNo = D.genNo('DK', 8);
      const dimText = `${v.d1.name}-${v.d2.name}`;
      const lineDue = Number((v.m.channelPrice * split.paidQty).toFixed(2));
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
        status: '待支付',
        walletPaid: false,
        walletTxNo: '',
        submitTime: t,
        payTime: '',
        confirmTime: '',
        cancelActor: '',
        excludedFromStats: false,
        items: [{
          itemId: `it-${Date.now()}-${idx}`,
          category: v.m.category,
          modelId: v.m.id,
          modelName: v.m.modelName,
          cardName: v.c.cardName.trim(),
          firstDimension: v.d1.name,
          secondDimension: v.d2.name,
          dimension: dimText,
          evalItem: v.c.evalItem || '',
          growthScore: v.g,
          freeQty: split.freeQty,
          paidQty: split.paidQty,
          refundQty: 0,
          unitPrice: v.m.channelPrice,
        }],
      });
    });

    for (let i = createdOrders.length - 1; i >= 0; i--) {
      ST.orders.unshift(createdOrders[i]);
    }

    D.saveState(ST);
    D.pushAgentOpLog('模拟学校提单', payBatchNo, `学校：${sc.name}；合并提单卡种：${createdOrders.length}种（共${totalBatchQty}张）；待支付订单金额：${fmtMoney(totalBatchDue)}`);
    closeModal();
    UI.statTab = 'unpaid';
    UI.payBatchKey = '';
    render();
    toast(`学校已提交合并批次 ${payBatchNo}（共 ${createdOrders.length} 种卡 / ${fmtNum(totalBatchQty)} 张），请在「待支付」中查看并完成支付`, 'ok');
  }

  /* =========================================================================
   * 核心弹窗 4：未生产前取消办理（剔除统计并退回钱包） & 生产中/已发货申请退款（多选定制项）
   * ========================================================================= */
  function showAgentCancelModal(orderNo) {
    const o = ST.orders.find(x => x.orderNo === orderNo);
    if (!o || !['待生产', '待支付'].includes(o.status)) return toast('仅「待支付」或「待生产」（确认下单锁批前）订单支持直接取消办理', 'err');
    const m = calcOrderMetrics(o);
    const body = `
      ${kvRow('办理记录', `<span class="mono">${esc(o.orderNo)}</span>`)}
      ${kvRow('学校', `<b>${esc(o.schoolName)}</b>`)}
      ${kvRow('定制张数', `${fmtNum(m.totalQty)} 张（免费 ${fmtNum(m.freeQty)} 张 + 付费 ${fmtNum(m.paidQty)} 张）`)}
      ${m.paidAmount > 0 ? kvRow('退回钱包金额', `<b style="color:var(--color-primary)">${fmtMoney(m.paidAmount)}</b>（确认取消后实时全额退回代理商钱包）`) : ''}
      <div style="margin-top:12px">
        <label style="display:block;font-size:12.5px;color:var(--color-text-secondary);margin-bottom:6px">取消说明 <span style="color:#f5222d">*</span></label>
        <input class="ipt" id="ag-cancel-reason" style="width:100%" maxlength="200" placeholder="请输入确认下单前取消原因（取消后自动剔除办理统计计数并释放免费额度）">
        <div class="f-err" id="ag-cancel-err" style="margin-top:5px"></div>
      </div>
    `;
    openModal('取消办理', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn danger" data-act="doAgentCancel:${esc(orderNo)}">确认取消办理</button>
    `, 'sm');
  }

  function executeAgentCancel(orderNo) {
    const o = ST.orders.find(x => x.orderNo === orderNo);
    if (!o || !['待生产', '待支付'].includes(o.status)) return;
    const input = document.getElementById('ag-cancel-reason');
    const reason = (input?.value || '').trim();
    if (!reason) {
      const err = document.getElementById('ag-cancel-err');
      if (err) err.textContent = '请填写取消说明';
      if (input) { input.classList.add('err'); input.focus(); }
      return;
    }
    const t = D.nowStr();
    let refundQty = 0, refundAmt = 0;
    const refundItems = [];
    const cats = new Set();
    (o.items || []).forEach(it => {
      const p = Number(it.paidQty || 0);
      if (p > 0) {
        refundQty += p;
        refundAmt += p * Number(it.unitPrice || 0);
        it.refundQty = p;
        cats.add(it.category);
        refundItems.push({
          category: it.category,
          modelName: it.modelName,
          cardName: it.cardName,
          unitPrice: Number(it.unitPrice || 0),
          qty: p,
        });
      }
    });
    refundAmt = Number(refundAmt.toFixed(2));

    o.status = '已取消';
    o.cancelActor = 'AGENT';
    o.cancelTime = t;
    o.cancelReason = reason;
    o.excludedFromStats = true; // 严格执行：未确认下单前取消自动剔除统计计数并释放免费额度

    if (refundQty > 0 && o.walletPaid) {
      const refundNo = D.genNo('MCR', 8);
      const walletTxNo = D.genNo('WL', 8);
      ST.refunds.unshift({
        refundNo,
        applyNo: '',
        orderNo: o.orderNo,
        batchNo: '',
        schoolId: o.schoolId,
        schoolName: o.schoolName,
        categories: [...cats],
        refundQty,
        refundAmount: refundAmt,
        channel: '退回代理商钱包余额',
        walletTxNo,
        refundType: '代理商取消全额',
        countingRule: '剔除统计计数',
        status: '退款成功',
        operator: '林晓雨（ag_lin）',
        createdAt: t,
        okAt: t,
        reason,
        items: refundItems,
      });
      if (refundAmt > 0) {
        ST.walletTxns.push({
          txNo: walletTxNo,
          type: '退款退回',
          method: '未生产取消全额退回钱包',
          amount: refundAmt,
          time: t,
          orderNo: o.orderNo,
          refundNo,
          refNo: refundNo,
          summary: `确认下单前自主取消全额退回钱包 · ${o.schoolName}（${refundQty}张）`,
          operator: '林晓雨（ag_lin）',
        });
      }
    }

    D.saveState(ST);
    D.pushAgentOpLog('取消办理', o.orderNo, `确认下单前取消办理：学校=${o.schoolName}；原因=${reason}（已剔除办理统计计数${refundAmt > 0 ? `，已退回钱包 ${fmtMoney(refundAmt)}` : ''}）`);
    closeModal();
    render();
    toast(`已取消办理 ${o.orderNo}${refundAmt > 0 ? `，${fmtMoney(refundAmt)} 已退回代理商钱包` : ''}`, 'ok');
  }

  let refundDraft = null;

  function calcRefundDraftTotals() {
    if (!refundDraft) return { qty: 0, amount: 0 };
    let qty = 0, amount = 0;
    refundDraft.entries.forEach(en => {
      if (en.refundable > 0 && en.checked && en.selQty > 0) {
        qty += en.selQty;
        amount += en.selQty * en.unitPrice;
      }
    });
    return { qty, amount: Number(amount.toFixed(2)) };
  }

  function refreshRefundDraftDom() {
    if (!refundDraft) return;
    const { qty, amount } = calcRefundDraftTotals();
    const sumEl = document.getElementById('ag-rf-sum');
    const okBtn = document.getElementById('ag-rf-ok');
    if (sumEl) {
      sumEl.innerHTML = qty > 0
        ? `已选 <b>${fmtNum(qty)}</b> 张付费积分卡 · 申请退回钱包 <b style="color:var(--color-primary)">${fmtMoney(amount)}</b>`
        : '请勾选需申请退款的积分卡定制项';
    }
    if (okBtn) {
      okBtn.textContent = qty > 0 ? `提交申请（${fmtMoney(amount)}）` : '提交退款申请';
      okBtn.disabled = qty <= 0;
    }
    refundDraft.entries.forEach((en, idx) => {
      const subEl = document.getElementById(`ag-rf-sub-${idx}`);
      if (subEl && en.refundable > 0) {
        subEl.textContent = fmtMoney(en.checked ? en.selQty * en.unitPrice : 0);
      }
    });
  }

  function openApplyRefundModal(orderNo) {
    const o = ST.orders.find(x => x.orderNo === orderNo);
    if (!o || !canApplyRefundOrder(o)) return toast('仅「生产中」或「已发货」（收货前）且有可退付费张数的订单可发起退款申请', 'err');
    const m = calcOrderMetrics(o);
    refundDraft = {
      orderNo: o.orderNo,
      entries: (o.items || []).map(it => {
        const pending = getItemPendingApplyQty(o.orderNo, it.itemId);
        const refundable = getItemRefundablePaidQty(o.orderNo, it);
        return {
          itemId: it.itemId,
          category: it.category,
          modelName: it.modelName,
          cardName: it.cardName,
          freeQty: Number(it.freeQty || 0),
          paidQty: Number(it.paidQty || 0),
          refundedQty: Number(it.refundQty || 0),
          pendingQty: pending,
          refundable,
          unitPrice: Number(it.unitPrice || 0),
          checked: refundable > 0,
          selQty: refundable,
        };
      }),
    };

    const itemsHtml = refundDraft.entries.map((en, idx) => {
      const ok = en.refundable > 0;
      let why = '';
      if (!ok) {
        if (en.paidQty <= 0) why = '免费赠送项（¥0.00）';
        else if (en.pendingQty > 0 && en.paidQty - en.refundedQty <= en.pendingQty) why = `退款申请审核中（${en.pendingQty} 张）`;
        else why = '已全额退款';
      }
      return `<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--color-border);border-radius:6px;margin-bottom:8px;background:${ok ? '#fff' : '#f7f8fa'};opacity:${ok ? '1' : '.72'}">
        <input type="checkbox" data-ag-rf-chk="${idx}" ${ok && en.checked ? 'checked' : ''} ${ok ? '' : 'disabled'} style="width:16px;height:16px;accent-color:var(--color-primary)">
        <div style="flex:1;min-width:0">
          <div style="font-size:13px;font-weight:600;color:var(--color-text-primary)">${esc(en.category)} · ${esc(en.modelName)}（${esc(en.cardName)}）</div>
          <div style="font-size:12px;color:var(--color-text-muted);margin-top:2px">
            渠道单价 ${fmtMoney(en.unitPrice)}/张 · 付费 ${fmtNum(en.paidQty)} 张${en.freeQty > 0 ? `（另含免费赠送 ${fmtNum(en.freeQty)} 张）` : ''}${en.refundedQty > 0 ? ` · 已退 ${fmtNum(en.refundedQty)} 张` : ''}${en.pendingQty > 0 ? ` · 审核中 ${fmtNum(en.pendingQty)} 张` : ''}
          </div>
        </div>
        ${ok ? `
          <div style="display:flex;align-items:center;gap:6px">
            <span style="font-size:12px;color:var(--color-text-secondary)">退卡张数</span>
            <input type="number" class="ipt" data-ag-rf-qty="${idx}" min="1" max="${en.refundable}" step="1" value="${en.selQty}" style="width:86px;height:30px;text-align:center">
            <span style="font-size:12px;color:var(--color-text-muted)">/ ${fmtNum(en.refundable)} 张</span>
          </div>
          <b id="ag-rf-sub-${idx}" style="min-width:76px;text-align:right;color:var(--color-primary)">${fmtMoney(en.selQty * en.unitPrice)}</b>
        ` : `<span class="tag tag-gray">${esc(why)}</span>`}
      </div>`;
    }).join('');

    const body = `
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:2px 0 12px;border-bottom:1px dashed var(--color-border);margin-bottom:12px">
        <span class="mono" style="font-weight:600">${esc(o.orderNo)}</span>
        <b>${esc(o.schoolName)}</b>
        ${statusTag(o.status)}
        <span style="margin-left:auto;color:var(--color-text-primary)">实付 <b>${fmtMoney(m.paidAmount)}</b>${m.refundAmount > 0 ? `<span style="color:var(--color-text-muted);font-size:12px">（已退 ${fmtMoney(m.refundAmount)}）</span>` : ''}</span>
      </div>
      <div class="sec-hd" style="margin-top:0"><span>选择申请退款积分卡</span><span style="font-size:12px;font-weight:400;color:var(--color-text-muted)">审核通过后原路退回至本代理商钱包余额</span></div>
      ${itemsHtml}
      <div class="f-row" style="margin-top:12px;margin-bottom:0">
        <label class="req">申请说明：</label>
        <div class="f-ctl">
          <input class="ipt" id="ag-rf-reason" style="width:100%" maxlength="200" placeholder="请填写收货前申请退款说明（提交后由运营后台审核）">
          <div class="f-err" id="ag-rf-err"></div>
        </div>
      </div>
    `;
    const { qty, amount } = calcRefundDraftTotals();
    const foot = `
      <span id="ag-rf-sum" style="margin-right:auto;font-size:12.5px;color:var(--color-text-secondary)">${qty > 0 ? `已选 <b>${fmtNum(qty)}</b> 张付费积分卡 · 申请退回钱包 <b style="color:var(--color-primary)">${fmtMoney(amount)}</b>` : '请勾选需申请退款的积分卡定制项'}</span>
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" id="ag-rf-ok" data-act="submitApplyRefund" ${qty <= 0 ? 'disabled' : ''}>${qty > 0 ? `提交申请（${fmtMoney(amount)}）` : '提交退款申请'}</button>
    `;
    openModal('申请退款', body, foot);
  }

  function submitApplyRefund() {
    if (!refundDraft) return;
    const o = ST.orders.find(x => x.orderNo === refundDraft.orderNo);
    if (!o) return;
    const { qty } = calcRefundDraftTotals();
    if (qty <= 0) return toast('请至少选择 1 张可退付费积分卡', 'err');
    const input = document.getElementById('ag-rf-reason');
    const reason = (input?.value || '').trim();
    if (!reason) {
      const err = document.getElementById('ag-rf-err');
      if (err) err.textContent = '请填写申请说明';
      if (input) { input.classList.add('err'); input.focus(); }
      return;
    }

    const t = D.nowStr();
    const createdNos = [];
    refundDraft.entries.forEach(en => {
      if (en.refundable > 0 && en.checked && en.selQty > 0) {
        const applyNo = D.genNo('MCA', 8);
        const amt = Number((en.selQty * en.unitPrice).toFixed(2));
        ST.refundApplies.unshift({
          applyNo,
          orderNo: o.orderNo,
          batchNo: o.batchNo || '',
          itemId: en.itemId,
          schoolId: o.schoolId,
          schoolName: o.schoolName,
          category: en.category,
          modelName: en.modelName,
          cardName: en.cardName,
          applyQty: en.selQty,
          unitPrice: en.unitPrice,
          refundAmount: amt,
          reason,
          status: '待审核',
          applicant: '林晓雨（ag_lin）',
          applyTime: t,
          auditor: '',
          auditTime: '',
          auditRemark: '',
          refundNo: '',
        });
        createdNos.push(applyNo);
      }
    });

    D.saveState(ST);
    D.pushAgentOpLog('申请退款', createdNos.join('、'), `办理记录：${o.orderNo}；学校：${o.schoolName}；申请说明：${reason}`);
    refundDraft = null;
    closeModal();
    render();
    toast(`退款申请 ${createdNos[0]} 已提交，等待平台运营审核`, 'ok');
  }

  function withdrawRefundApply(applyNo) {
    const r = ST.refundApplies.find(x => x.applyNo === applyNo);
    if (!r || r.status !== '待审核') return toast('仅「待审核」状态的退款申请可撤回', 'err');
    r.status = '已撤回';
    r.withdrawTime = D.nowStr();
    D.saveState(ST);
    D.pushAgentOpLog('撤回退款申请', applyNo, `办理记录：${r.orderNo}；学校：${r.schoolName}；撤回金额：${fmtMoney(r.refundAmount)}`);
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
    return buildMultiSheetXlsxBytes([{ name: sheetTitle, headers, rows }]);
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
    const rfidPkg = pkgs.find(p => p.category === 'RFID积分卡' || String(p.name || '').includes('RFID'));
    const qrPkg = pkgs.find(p => p.category === '二维码积分卡' || String(p.name || '').includes('二维码'));
    let rfidPdfName = rfidPkg?.files?.vector?.name || `${b.schoolName}_RFID标准积分卡_正反面矢量版式_85.5x54mm.pdf`;
    let qrPdfName = qrPkg?.files?.vector?.name || `${b.schoolName}_二维码标准积分卡_正反面矢量版式_85.5x54mm.pdf`;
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
        fileName: `${batchNo}_【${b.schoolName}】德育积分卡制作包.zip`,
        sizeText: '3.24 MB',
      };
      D.saveState(ST);
    }
    return { cache: ST.pkgExportCache[batchNo], batch: b };
  }

  function showExportPkgModal(batchNo, regen = false) {
    if (ST.exportEnabled === false) return toast('当前账号未开通制作包明细导出权限', 'err');
    const res = ensurePkgCache(batchNo, regen);
    if (!res) return toast('未找到该批次', 'err');
    const { cache } = res;
    if (regen) toast('已重新生成最新制作包', 'ok');
    const body = `
      <div class="mpk-banner">
        <div>
          <b>本批次制作包已生成</b>
          <span>文件保留至 ${esc(cache.expireAt)}；固定卡片规格：85.5mm × 54mm（正反双面矢量版式）</span>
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
    const res = ensurePkgCache(batchNo, false);
    if (!res) return;
    const { cache, batch } = res;
    const headers = ['序号', '订单批次号', '办理记录编号', '学校名称', '产品款式', '点评卡名称', '指标维度', '指定点评项', '积分值', '办理张数', '赠送张数', '付费张数', '退款张数', '卡片规格', '制作备注'];
    const widths = [8, 22, 22, 22, 18, 18, 18, 22, 10, 12, 12, 12, 12, 24, 24];
    const rfidRows = [], qrRows = [];
    const rfidOrders = new Set(), qrOrders = new Set();
    let rfidSeq = 1, qrSeq = 1, rfidQty = 0, qrQty = 0;

    batch.orders.forEach(o => {
      (o.items || []).forEach(it => {
        const isOpsCancel = it.opsCancelled || o.cancelActor === 'OPS';
        const isRfid = it.category === 'RFID积分卡';
        const itemQty = Number(it.freeQty || 0) + Number(it.paidQty || 0);
        const row = [
          isRfid ? rfidSeq++ : qrSeq++,
          batch.batchNo,
          o.orderNo,
          batch.schoolName,
          it.modelName,
          it.cardName,
          it.dimension,
          it.evalItem || '--',
          `+${it.growthScore}`,
          itemQty,
          Number(it.freeQty || 0),
          Number(it.paidQty || 0),
          Number(it.refundQty || 0),
          '85.5mm×54mm（正面+反面）',
          isOpsCancel ? '后台已取消（保留制作计数）' : '正常制作',
        ];
        if (isRfid) {
          rfidRows.push(row);
          rfidOrders.add(o.orderNo);
          rfidQty += itemQty;
        } else {
          qrRows.push(row);
          qrOrders.add(o.orderNo);
          qrQty += itemQty;
        }
      });
    });

    const makeTitleRows = (catLabel, orderCnt, itemCnt, cardQty) => [
      { text: `${batch.schoolName}订单明细导出`, style: 1, height: 26 },
      { text: batch.schoolName, style: 1, height: 22 },
      { text: `订单批次号:${batch.batchNo} | 产品类别:${catLabel} | 订单数量:${orderCnt} | 定制项数:${itemCnt} | 制作张数:${cardQty}`, style: 4, height: 22 },
    ];

    const xlsxBytes = buildMultiSheetXlsxBytes([
      {
        name: 'RFID积分卡',
        headers,
        widths,
        rows: rfidRows,
        titleRows: makeTitleRows('RFID积分卡', rfidOrders.size, rfidRows.length, rfidQty),
        emptyText: '本批次暂无RFID积分卡定制记录',
      },
      {
        name: '二维码积分卡',
        headers,
        widths,
        rows: qrRows,
        titleRows: makeTitleRows('二维码积分卡', qrOrders.size, qrRows.length, qrQty),
        emptyText: '本批次暂无二维码积分卡定制记录',
      },
    ]);
    const { rfidPdfName, qrPdfName } = resolveBatchVectorPdfNames(batch);
    const zipBytes = buildZipBytes([
      { name: `${batch.schoolName}_德育积分卡制作明细.xlsx`, data: xlsxBytes },
      { name: rfidPdfName, data: buildCardVectorPdfBytes(batch.batchNo, 'RFID') },
      { name: qrPdfName, data: buildCardVectorPdfBytes(batch.batchNo, 'QR') },
    ]);
    downloadBlob(zipBytes, cache.fileName, 'application/zip');
    D.pushAgentOpLog('导出积分卡制作包', batch.batchNo, `学校：${batch.schoolName}；制作张数：${batch.totalQty}张（Excel含RFID积分卡/二维码积分卡双Sheet及两类独立矢量PDF，保留后台取消记录）`);
    toast(`正在下载 ${cache.fileName}`, 'ok');
  }

  function showShipModal(batchNo) {
    if (!ST.shipEnabled) return toast('当前账号未开通批次发货权限（可在右上角演示说明中一键开启体验）', 'err');
    const b = buildStatBatches().find(x => x.batchNo === batchNo);
    if (!b || b.status !== '生产中') return;
    const body = `
      <div class="f-row">
        <label class="req">物流公司：</label>
        <div class="f-ctl">
          <select class="sel" id="sh-carrier" style="max-width:300px;width:100%">
            ${D.CARRIERS.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="f-row" style="margin-bottom:4px">
        <label class="req">物流单号：</label>
        <div class="f-ctl">
          <input class="ipt" id="sh-tn" maxlength="30" style="max-width:300px;width:100%" placeholder="请输入物流快递单号">
          <div class="f-err" id="sh-err-t"></div>
        </div>
      </div>
    `;
    openModal('发货', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="doShipBatch:${esc(batchNo)}">确认发货</button>
    `, 'sm');
  }

  function executeShipBatch(batchNo) {
    const cr = document.getElementById('sh-carrier')?.value || '顺丰速运';
    const tnInput = document.getElementById('sh-tn');
    const tn = (tnInput?.value || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6,30}$/.test(tn)) {
      const err = document.getElementById('sh-err-t');
      if (err) err.textContent = '请输入有效的物流单号（至少 6 位字母或数字）';
      if (tnInput) { tnInput.classList.add('err'); tnInput.focus(); }
      return;
    }
    const t = D.nowStr();
    ST.orders.filter(o => o.batchNo === batchNo).forEach(o => {
      if (o.status !== '已取消') o.status = '已发货';
      o.carrier = cr;
      o.trackingNo = tn;
      o.shipTime = t;
    });
    D.saveState(ST);
    D.pushAgentOpLog('批次发货', batchNo, `承运商：${cr}；物流单号：${tn}`);
    closeModal();
    render();
    toast(`批次 ${batchNo} 已完成发货`, 'ok');
  }

  /* =========================================================================
   * 抽屉详情：退款单详情抽屉 / 退款申请详情抽屉 / 钱包关联消费订单抽屉 / 卡号二维码弹窗
   * ========================================================================= */
  function showCardQrModal(orderNo, seq) {
    const o = ST.orders.find(x => x.orderNo === orderNo);
    if (!o) return;
    const card = buildOrderCards(o).find(c => c.seq === Number(seq));
    if (!card) return;
    const bigSvg = makeQrSvg(card.qrUrl, 196);
    const body = `
      <div style="display:flex;flex-direction:column;align-items:center;padding:14px;background:#fafbfe;border:1px solid var(--color-border);border-radius:8px;margin-bottom:14px">
        <div style="padding:12px;background:#fff;border:1px solid var(--color-divider);border-radius:8px;box-shadow:0 2px 8px rgba(15,23,42,.05)">${bigSvg}</div>
        <div class="mono" style="margin-top:10px;font-size:13px;font-weight:600;color:var(--color-text-primary)">${esc(card.cardNo)}</div>
      </div>
      ${kvRow('学校', `<b>${esc(o.schoolName)}</b>`)}
      ${kvRow('产品类别 / 款式', `${esc(card.category)} · ${esc(card.modelName)}`)}
      ${kvRow('点评卡名称', `${esc(card.cardName)}（<span class="tag tag-green">+${card.growthScore}</span>）`)}
      ${kvRow('积分卡卡号', `<span class="mono">${esc(card.cardNo)}</span>${copyBtnHtml(card.cardNo)}`)}
      ${kvRow('二维码地址', `<span class="mono">${esc(card.qrUrl)}</span>${copyBtnHtml(card.qrUrl)}`)}
      ${kvRow('卡片状态', statusTag(card.status))}
    `;
    openModal('积分卡二维码', body, `
      <button type="button" class="btn" data-act="downloadCardQrSvg:${esc(o.orderNo)}:${card.seq}">下载二维码图片</button>
      <button type="button" class="btn pri" data-act="closeModal">关闭</button>
    `, 'sm');
  }

  function showRefundDrawer(refundNo) {
    const r = (ST.refunds || []).find(x => x.refundNo === refundNo);
    if (!r) return toast('未找到该退款单', 'err');
    const tpLabel = normalizeRefundTypeLabel(r.refundType);
    const stLabel = r.status === '已退款' ? '退款成功' : (r.status || '退款成功');
    const ord = ST.orders.find(o => o.orderNo === r.orderNo);
    const items = (r.items && r.items.length)
      ? r.items
      : (ord?.items || []).filter(it => Number(it.refundQty || 0) > 0).map(it => ({
          category: it.category,
          modelName: it.modelName,
          cardName: it.cardName,
          unitPrice: Number(it.unitPrice || 0),
          qty: Number(it.refundQty || 0),
        }));

    const body = `
      ${kvRow('退款单编号', `<span class="mono">${esc(r.refundNo)}</span>${copyBtnHtml(r.refundNo)}`)}
      ${kvRow('办理记录编号', `<button type="button" class="act" data-act="jumpOrderDetail:${esc(r.orderNo)}"><span class="mono">${esc(r.orderNo)}</span></button>`)}
      ${kvRow('学校', `<b>${esc(r.schoolName)}</b>`)}
      ${kvRow('退款金额', `<b class="amt">${fmtMoney(r.refundAmount)}</b>`)}
      ${kvRow('退款类型', esc(tpLabel))}
      ${r.applyNo ? kvRow('关联退款申请', `<button type="button" class="act" data-act="jumpApplyDrawer:${esc(r.applyNo)}"><span class="mono">${esc(r.applyNo)}</span></button>`) : ''}
      ${kvRow('操作人', esc(r.operator || '—'))}
      ${r.reason ? kvRow('退款说明', esc(r.reason)) : ''}
      ${kvRow('退款单状态', statusTag(stLabel))}
      ${kvRow('退回账户', `代理商钱包可用余额${r.walletTxNo ? `（流水 <span class="mono">${esc(r.walletTxNo)}</span>）` : ''}`)}
      ${kvRow('发起时间', esc(r.createdAt))}
      ${kvRow('退款成功时间', esc(r.okAt || r.createdAt))}

      <div class="sec-t" style="margin-top:16px"><span>退款积分卡明细</span><span class="sub">共 ${fmtNum(r.refundQty)} 张</span></div>
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="sub-table">
          <thead><tr><th>产品类别</th><th>产品款式</th><th>点评卡名称</th><th>单价</th><th>退款张数</th><th>退款金额</th></tr></thead>
          <tbody>
            ${items.map(it => `<tr>
              <td>${esc(it.category)}</td>
              <td>${esc(it.modelName)}</td>
              <td><b>${esc(it.cardName)}</b></td>
              <td class="amt">${fmtMoney(it.unitPrice)}</td>
              <td>${fmtNum(it.qty)} 张</td>
              <td class="amt">${fmtMoney(it.qty * it.unitPrice)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
    openDrawer(`<span>退款单</span> ${statusTag(stLabel)}`, body, false, true, '', true);
  }

  function showRefundApplyDrawer(applyNo) {
    const a = (ST.refundApplies || []).find(x => x.applyNo === applyNo);
    if (!a) return toast('未找到该退款申请', 'err');
    const ord = ST.orders.find(o => o.orderNo === a.orderNo);
    const m = ord ? calcOrderMetrics(ord) : null;

    const body = `
      ${kvRow('申请编号', `<span class="mono">${esc(a.applyNo)}</span>${copyBtnHtml(a.applyNo)}`)}
      ${kvRow('办理记录编号', `<button type="button" class="act" data-act="jumpOrderDetail:${esc(a.orderNo)}"><span class="mono">${esc(a.orderNo)}</span></button>`)}
      ${kvRow('学校', `<b>${esc(a.schoolName)}</b>`)}
      ${kvRow('申请人', esc(a.applicant || '林晓雨（ag_lin）'))}
      ${kvRow('申请时间', esc(a.applyTime))}
      ${kvRow('申请金额', `<b class="amt" style="color:var(--color-primary)">${fmtMoney(a.refundAmount)}</b>`)}
      ${kvRow('申请说明', esc(a.reason || '—'))}
      ${kvRow('申请状态', statusTag(a.status))}
      ${a.auditor ? kvRow('审核人', esc(a.auditor)) : ''}
      ${a.auditTime ? kvRow('审核时间', esc(a.auditTime)) : ''}
      ${a.auditRemark ? kvRow(a.status === '已驳回' ? '驳回原因' : '审核意见', esc(a.auditRemark)) : ''}
      ${a.withdrawTime ? kvRow('撤回时间', esc(a.withdrawTime)) : ''}
      ${a.refundNo ? kvRow('关联退款单', `<button type="button" class="act" data-act="jumpRefundDrawer:${esc(a.refundNo)}"><span class="mono">${esc(a.refundNo)}</span></button> ${statusTag('退款成功')}`) : ''}

      <div class="sec-t" style="margin-top:16px"><span>申请退款积分卡</span><span class="sub">共 ${fmtNum(a.applyQty)} 张</span></div>
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px;margin-bottom:14px">
        <table class="sub-table">
          <thead><tr><th>产品类别</th><th>产品款式</th><th>点评卡名称</th><th>单价</th><th>申请张数</th><th>申请金额</th></tr></thead>
          <tbody>
            <tr>
              <td>${esc(a.category)}</td>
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
        ${kvRow('关联批次号', ord.batchNo ? `<span class="mono">${esc(ord.batchNo)}</span>` : '—')}
        ${kvRow('原单张数 / 实付', `共 ${fmtNum(m.totalQty)} 张（赠送 ${fmtNum(m.freeQty)} + 付费 ${fmtNum(m.paidQty)}） · 实付 ${fmtMoney(m.paidAmount)}`)}
      ` : ''}
    `;
    const footExtra = a.status === '待审核'
      ? `<button type="button" class="btn danger" data-act="withdrawRefundApply:${esc(a.applyNo)}">撤回申请</button>`
      : '';
    openDrawer(`<span>退款申请</span> ${statusTag(a.status)}`, body, false, true, footExtra, true);
  }

  function showOrderOrBatchConsumeDrawer(targetKey, isSub = false) {
    let orders = [];
    let title = '';
    if (targetKey.startsWith('BATCH:')) {
      const bNo = targetKey.slice(6);
      orders = ST.orders.filter(o => o.batchNo === bNo);
      title = `关联积分卡采购批次 · ${bNo}`;
    } else {
      const oNo = targetKey.startsWith('ORDER:') ? targetKey.slice(6) : targetKey;
      const found = ST.orders.find(o => o.orderNo === oNo);
      if (found) orders = [found];
      title = `关联积分卡采购订单 · ${oNo}`;
    }
    if (!orders.length) return toast('未找到关联德育积分卡订单', 'err');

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
        <span>办理总张数：<b class="hl">${fmtNum(metrics.totalQty)}</b> 张</span>
        <span>免费赠送：<b>${fmtNum(metrics.freeQty)}</b> 张</span>
        <span>付费购买：<b>${fmtNum(metrics.paidQty)}</b> 张</span>
        <span>钱包扣款：<b>${fmtMoney(metrics.paidAmount)}</b></span>
        <span>已退张数：<b>${fmtNum(metrics.refundQty)}</b> 张</span>
        <span>已退回钱包：<b>${fmtMoney(metrics.refundAmount)}</b></span>
      </div>

      <div class="sec-t"><span>积分卡定制与消费明细</span></div>
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="sub-table">
          <thead><tr><th>产品类别</th><th>产品款式</th><th>点评卡名称</th><th>指标维度</th><th>指定点评项</th><th>积分值</th><th>赠送张数</th><th>付费张数</th><th>渠道单价</th><th>钱包扣款</th><th>已退张数</th></tr></thead>
          <tbody>
            ${orders.flatMap(o => (o.items || []).map(it => `<tr>
              <td>${esc(it.category)}</td>
              <td>${esc(it.modelName)}</td>
              <td><b>${esc(it.cardName)}</b></td>
              <td>${esc(it.dimension)}</td>
              <td>${esc(it.evalItem || '--')}</td>
              <td><span class="tag tag-green">+${it.growthScore}</span></td>
              <td>${fmtNum(it.freeQty)}</td>
              <td><b>${fmtNum(it.paidQty)}</b></td>
              <td class="amt">${fmtMoney(it.unitPrice)}</td>
              <td class="amt">${fmtMoney(it.paidQty * it.unitPrice)}</td>
              <td>${fmtNum(it.refundQty || 0)}</td>
            </tr>`)).join('')}
          </tbody>
        </table>
      </div>
    `;
    const footExtra = `<button type="button" class="btn pri" data-act="jumpOrderDetail:${esc(headOrder.orderNo)}">查看完整办理记录详情</button>`;
    openDrawer(title, body, isSub, false, footExtra);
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
   * 钱包管理：双通道充值与收银台（保持原有线上对公直连 + 线下回单审核闭环）
   * ========================================================================= */
  let rcDraft = null;
  function openRechargeModal(initChannel = 'ONLINE_CORP') {
    const wl = D.computeUnifiedWallet(ST);
    rcDraft = {
      channelType: initChannel,
      onlineMode: 'B2B_GATEWAY',
      b2bBank: D.B2B_BANKS[0],
      amount: '5000.00',
      payerName: ST.agentName,
      payerBank: '招商银行杭州高新支行 · 571908452710201',
      bankSerial: '',
      arrivalDate: D.todayStr(),
      voucherUrl: '',
      voucherName: '',
      remark: '',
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
    const pbankEl = document.getElementById('rc-pbank');
    if (pbankEl) rcDraft.payerBank = pbankEl.value.trim();
    const serEl = document.getElementById('rc-serial');
    if (serEl) rcDraft.bankSerial = serEl.value.trim();
    const dtEl = document.getElementById('rc-date');
    if (dtEl) rcDraft.arrivalDate = dtEl.value || rcDraft.arrivalDate;
    const rmkEl = document.getElementById('rc-remark');
    if (rmkEl) rcDraft.remark = rmkEl.value.trim();
  }

  function isBankSerialDuplicate(serial) {
    const s = String(serial || '').trim().toUpperCase();
    if (!s) return false;
    return (ST.rechargeOrders || []).some(r => !['已驳回', '已撤回', '已关闭'].includes(r.status) && String(r.bankSerial || '').toUpperCase() === s);
  }

  function renderRechargeModal() {
    const d = rcDraft;
    if (!d) return;
    const isOnline = d.channelType === 'ONLINE_CORP';
    const numAmt = Number(d.amount) > 0 ? Number(d.amount) : 0;
    const afterBal = Number((d.curAvail + numAmt).toFixed(2));
    const R = D.PLATFORM_RECEIVER;

    const channelSection = isOnline ? `
      <div class="f-row">
        <label class="req">对公直连方式：</label>
        <div class="f-ctl" style="flex-direction:row;gap:16px;align-items:center;min-height:32px">
          <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
            <input type="radio" name="rc-online-mode" value="B2B_GATEWAY" data-rc-omode="B2B_GATEWAY" ${d.onlineMode === 'B2B_GATEWAY' ? 'checked' : ''}>
            <span>企业网银 B2B 网关直接支付</span>
          </label>
          <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
            <input type="radio" name="rc-online-mode" value="VIRTUAL_SUB" data-rc-omode="VIRTUAL_SUB" ${d.onlineMode === 'VIRTUAL_SUB' ? 'checked' : ''}>
            <span>专属对公虚拟子账户直连识别</span>
          </label>
        </div>
      </div>
      ${d.onlineMode === 'B2B_GATEWAY' ? `
        <div class="f-row">
          <label class="req">付款企业网银：</label>
          <div class="f-ctl">
            <select class="sel" id="rc-b2b-bank" style="max-width:360px;width:100%">
              ${D.B2B_BANKS.map(b => `<option value="${esc(b)}" ${d.b2bBank === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}
            </select>
            <span class="f-tip">提交后生成平台对公充值支付单（WP编号），调起企业网银复核支付后银企网关自动回调实时入账</span>
          </div>
        </div>
      ` : `
        <div class="bank-acct-card">
          <div style="font-weight:700;color:var(--color-primary);margin-bottom:6px">本代理商专属银企直连虚拟子账户（免传回单 · 自动对账秒级入账）</div>
          <div>收款户名：<b>${esc(R.companyName)}</b>　｜　开户行：<b>${esc(R.subBankName)}</b></div>
          <div style="margin-top:4px">专属对公识别子账号：<b class="mono" style="font-size:14px;color:var(--color-primary)">${esc(R.subVirtualNo)}</b></div>
        </div>
      `}
      <div class="f-row">
        <label class="req">付款企业户名：</label>
        <div class="f-ctl">
          <input class="ipt" id="rc-payer" value="${esc(d.payerName)}" readonly style="max-width:360px;width:100%;background:#f5f7fa">
          <span class="f-tip">对公直接支付须使用本代理商签约企业同名对公账户发起</span>
        </div>
      </div>
      <div class="f-row">
        <label class="req">付款对公账号：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.payerBank ? 'err' : ''}" id="rc-pbank" maxlength="80" value="${esc(d.payerBank)}" style="max-width:360px;width:100%" placeholder="请输入付款开户行及对公账号">
          <div class="f-err">${esc(d.errors.payerBank || '')}</div>
        </div>
      </div>
    ` : `
      <div class="bank-acct-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <b style="color:var(--color-text-primary)">平台线下对公收款账户信息（汇款后请填写流水号并上传回单）</b>
          <button type="button" class="lk" data-act="copyPlatBank">复制收款账户</button>
        </div>
        <div>收款户名：<b>${esc(R.companyName)}</b></div>
        <div>开户银行：<b>${esc(R.bankName)}</b>　｜　收款账号：<b class="mono">${esc(R.bankNo)}</b></div>
      </div>

      <div class="f-row">
        <label class="req">付款户名：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.payerName ? 'err' : ''}" id="rc-payer" maxlength="60" value="${esc(d.payerName)}" style="max-width:360px;width:100%" placeholder="请输入汇款方对公户名">
          <div class="f-err">${esc(d.errors.payerName || '')}</div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">付款开户行及账号：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.payerBank ? 'err' : ''}" id="rc-pbank" maxlength="80" value="${esc(d.payerBank)}" style="max-width:360px;width:100%" placeholder="请输入开户银行及账号">
          <div class="f-err">${esc(d.errors.payerBank || '')}</div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">银行回单流水号：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.bankSerial ? 'err' : ''}" id="rc-serial" maxlength="40" value="${esc(d.bankSerial)}" style="max-width:360px;width:100%" placeholder="请输入银行电子回单流水号（唯一防重校验）">
          <div class="f-err">${esc(d.errors.bankSerial || '')}</div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">实际打款日期：</label>
        <div class="f-ctl">
          <input type="date" class="ipt" id="rc-date" value="${esc(d.arrivalDate)}" style="width:180px">
        </div>
      </div>
      <div class="f-row">
        <label class="req">银行电子回单：</label>
        <div class="f-ctl">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <label class="btn">${d.voucherUrl ? '更换回单凭证' : '上传电子回单'}<input type="file" id="rc-file" accept="image/jpeg,image/png,application/pdf" hidden></label>
            <button type="button" class="btn" data-act="fillSampleReceipt">填入示例银行回单</button>
            <span class="f-tip">${esc(d.voucherName || '支持 JPG / PNG / PDF，不超过 10MB')}</span>
          </div>
          ${d.voucherUrl ? `<img src="${esc(d.voucherUrl)}" alt="银行回单预览" style="max-width:300px;border-radius:6px;border:1px solid var(--color-border);margin-top:6px">` : ''}
          <div class="f-err">${esc(d.errors.voucher || '')}</div>
        </div>
      </div>
    `;

    const body = `
      <div class="rc-channel-grid">
        <button type="button" class="rc-ch-card ${isOnline ? 'active' : ''}" data-act="switchRcChannel:ONLINE_CORP">
          <div class="rc-ch-title"><span>① 线上对公直接支付</span><span class="tag tag-green">实时入账</span></div>
          <div class="rc-ch-desc">生成平台对公充值支付单（WP），支持企业网银 B2B 网关或银企直连专属子账户，回调自动对账入账</div>
        </button>
        <button type="button" class="rc-ch-card ${!isOnline ? 'active' : ''}" data-act="switchRcChannel:OFFLINE_AUDIT">
          <div class="rc-ch-title"><span>② 线下对公打款审核</span><span class="tag tag-purple">后台审核</span></div>
          <div class="rc-ch-desc">线下网银汇款至平台公示对公账户后，登记银行流水号并上传电子回单，经运营后台财务审核入账</div>
        </button>
      </div>

      <div class="sum-strip">
        <span>当前钱包可用余额：<b>${fmtMoney(d.curAvail)}</b></span>
        <span>充值入账后预计可用余额：<b class="hl">${fmtMoney(afterBal)}</b></span>
      </div>

      <div class="f-row">
        <label class="req">充值金额（元）：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.amount ? 'err' : ''}" id="rc-amount" inputmode="decimal" style="width:220px;font-weight:600" value="${esc(d.amount)}" placeholder="请输入充值金额">
          <div class="amt-presets">
            ${['2000.00', '5000.00', '10000.00', '20000.00'].map(v => `<button type="button" class="amt-chip ${Number(d.amount) === Number(v) ? 'active' : ''}" data-act="pickRcAmt:${v}">¥${Number(v).toLocaleString()}</button>`).join('')}
          </div>
          <div class="f-err">${esc(d.errors.amount || '')}</div>
        </div>
      </div>

      ${channelSection}

      <div class="f-row" style="margin-bottom:0">
        <label>充值备注：</label>
        <div class="f-ctl">
          <input class="ipt" id="rc-remark" maxlength="100" value="${esc(d.remark)}" style="max-width:460px;width:100%" placeholder="选填，如：德育积分卡采购备货款">
        </div>
      </div>
    `;

    openModal('钱包充值', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="submitRecharge">${isOnline ? '生成支付单并前往支付' : '提交线下充值审核'}</button>
    `);
  }

  function submitRecharge() {
    pullRechargeDraft();
    const d = rcDraft;
    if (!d) return;
    d.errors = {};
    const amtNum = Number(d.amount);
    if (!/^\d+(\.\d{1,2})?$/.test(d.amount) || !(amtNum >= 0.01 && amtNum <= 9999999.99)) {
      d.errors.amount = '请输入有效的充值金额（0.01 ~ 9,999,999.99，最多 2 位小数）';
    }
    if (!d.payerName) d.errors.payerName = '请输入付款户名';
    if (!d.payerBank) d.errors.payerBank = '请输入付款开户行及账号';

    if (d.channelType === 'OFFLINE_AUDIT') {
      if (!d.bankSerial || d.bankSerial.length < 6) {
        d.errors.bankSerial = '请输入有效的银行回单流水号（至少 6 位）';
      } else if (isBankSerialDuplicate(d.bankSerial)) {
        d.errors.bankSerial = '该银行流水号已登记入账或正在审核中，请核对后勿重复提交';
      }
      if (!d.voucherUrl) d.errors.voucher = '请上传银行电子回单凭证';
    }

    if (Object.keys(d.errors).length) {
      renderRechargeModal();
      return;
    }

    const amt = Number(amtNum.toFixed(2));
    const t = D.nowStr();
    const R = D.PLATFORM_RECEIVER;

    if (d.channelType === 'ONLINE_CORP') {
      const payOrderNo = D.genNo('WP', 8);
      const subMethod = d.onlineMode === 'B2B_GATEWAY' ? d.b2bBank : '专属对公虚拟子账户直连汇款';
      const receiverAccount = d.onlineMode === 'B2B_GATEWAY'
        ? `${R.companyName}（${R.bankNo}）`
        : `${R.companyName}（专户 ${R.subVirtualNo}）`;

      ST.rechargeOrders.unshift({
        payOrderNo,
        channelType: 'ONLINE_CORP',
        channelLabel: '线上对公直接支付',
        subMethod,
        amount: amt,
        payerName: d.payerName,
        payerBank: d.payerBank,
        receiverAccount,
        bankSerial: '',
        status: '待支付',
        walletTxNo: '',
        createdAt: t,
        finishedAt: '',
        operator: '林晓雨（ag_lin）',
        voucherUrl: '',
        remark: d.remark || '线上对公直连充值支付单',
      });
      D.saveState(ST);
      render();
      openOnlineCashierModal(payOrderNo);
    } else {
      const appNo = D.genNo('WRA', 8);
      ST.rechargeOrders.unshift({
        payOrderNo: appNo,
        channelType: 'OFFLINE_AUDIT',
        channelLabel: '线下打款后台审核',
        subMethod: '线下对公银行转账（上传回单）',
        amount: amt,
        payerName: d.payerName,
        payerBank: d.payerBank,
        receiverAccount: `${R.companyName}（${R.bankNo}）`,
        bankSerial: d.bankSerial,
        status: '待审核',
        walletTxNo: '',
        createdAt: t,
        finishedAt: '',
        operator: '林晓雨（ag_lin）',
        auditor: '',
        auditRemark: '',
        voucherUrl: d.voucherUrl,
        remark: d.remark || '线下对公转账凭证审核充值',
      });
      D.saveState(ST);
      D.pushAgentOpLog('钱包充值', appNo, `提交线下对公打款充值申请：金额=${fmtMoney(amt)}；银行流水号=${d.bankSerial}；状态=待运营后台审核`);
      closeModal();
      UI.walletTab = 'recharges';
      render();
      toast(`线下充值申请单 ${appNo} 已提交，待运营后台审核通过后入账`, 'ok');
    }
  }

  function openOnlineCashierModal(payOrderNo) {
    const r = ST.rechargeOrders.find(x => x.payOrderNo === payOrderNo);
    if (!r || r.status !== '待支付') return;
    const body = `
      <div class="cashier-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <span class="tag tag-blue">银企直连 · 企业对公支付收银台</span>
          <span style="font-size:12px;color:var(--color-text-muted)">支付单有效期：30 分钟</span>
        </div>
        <div style="font-size:24px;font-weight:700;color:var(--color-primary);margin-bottom:4px">${fmtMoney(r.amount)}</div>
        <div style="font-size:12.5px;color:var(--color-text-secondary)">充值支付单号：<b class="mono">${esc(r.payOrderNo)}</b>　｜　支付方式：<b>${esc(r.subMethod)}</b></div>
      </div>

      <div class="kv-grid">
        <div class="kv-item"><span>付款企业户名</span><span><b>${esc(r.payerName)}</b></span></div>
        <div class="kv-item"><span>付款对公账户</span><span>${esc(r.payerBank)}</span></div>
        <div class="kv-item" style="grid-column:span 2"><span>收款方对公专户</span><span><b>${esc(r.receiverAccount)}</b></span></div>
        <div class="kv-item" style="grid-column:span 2"><span>对账核销机制</span><span>企业网银经办与复核授权支付完成后，银行网关自动推送电子回单与银行交易流水号，实时核销入账</span></div>
      </div>
    `;
    openModal(`线上对公直接支付 · ${r.payOrderNo}`, body, `
      <button type="button" class="btn" data-act="closeModal">稍后支付（保留待支付单）</button>
      <button type="button" class="btn ok" data-act="completeOnlinePay:${esc(r.payOrderNo)}">完成企业网银支付（模拟银行网关成功回调）</button>
    `);
  }

  function completeOnlinePay(payOrderNo) {
    const r = ST.rechargeOrders.find(x => x.payOrderNo === payOrderNo);
    if (!r || r.status !== '待支付') return;
    const t = D.nowStr();
    const bankSerial = 'B2B' + t.replace(/\D/g, '') + String(Math.floor(1000 + Math.random() * 8999));
    const walletTxNo = D.genNo('WL', 8);

    r.status = '已入账';
    r.bankSerial = bankSerial;
    r.walletTxNo = walletTxNo;
    r.finishedAt = t;
    r.voucherUrl = D.makeBankReceiptSvg(r.payerName, r.amount, bankSerial, t, '企业网银 B2B 线上对公支付电子回单');

    ST.walletTxns.push({
      txNo: walletTxNo,
      type: '充值',
      method: `线上对公直接支付（${r.subMethod.slice(0, 8)}）`,
      amount: Number(r.amount),
      time: t,
      payOrderNo: r.payOrderNo,
      bankSerial,
      refNo: r.payOrderNo,
      summary: `线上对公支付单充值实时入账（银行流水 ${bankSerial}）`,
      operator: '林晓雨（ag_lin）',
    });

    D.saveState(ST);
    D.pushAgentOpLog('钱包充值', r.payOrderNo, `线上对公直接支付充值成功：支付方式=${r.subMethod}；入账金额=${fmtMoney(r.amount)}；银行交易流水号=${bankSerial}；钱包流水号=${walletTxNo}`);
    closeModal();
    render();
    toast(`线上对公支付成功！已实时入账 ${fmtMoney(r.amount)}`, 'ok');
  }

  function closeOnlinePayOrder(payOrderNo) {
    const r = ST.rechargeOrders.find(x => x.payOrderNo === payOrderNo);
    if (!r || r.status !== '待支付') return;
    r.status = '已关闭';
    r.finishedAt = D.nowStr();
    D.saveState(ST);
    render();
    toast(`已关闭未支付充值单 ${payOrderNo}`, 'ok');
  }

  function withdrawOfflineRecharge(payOrderNo) {
    const r = ST.rechargeOrders.find(x => x.payOrderNo === payOrderNo);
    if (!r || r.status !== '待审核') return;
    r.status = '已撤回';
    r.finishedAt = D.nowStr();
    r.auditRemark = '代理商主动撤回线下充值审核申请';
    D.saveState(ST);
    D.pushAgentOpLog('撤回充值申请', payOrderNo, `撤回线下对公充值申请：原申报金额=${fmtMoney(r.amount)}；银行流水号=${r.bankSerial}`);
    render();
    toast(`已撤回线下充值申请 ${payOrderNo}`, 'ok');
  }

  function showRechargeDetailModal(payOrderNo) {
    const r = ST.rechargeOrders.find(x => x.payOrderNo === payOrderNo);
    if (!r) return toast('未找到该充值支付单', 'err');
    const body = `
      <div class="kv-grid">
        <div class="kv-item"><span>单据编号</span><span><b class="mono">${esc(r.payOrderNo)}</b></span></div>
        <div class="kv-item"><span>单据状态</span><span>${statusTag(r.status)}</span></div>
        <div class="kv-item"><span>充值通道</span><span>${esc(r.channelLabel)}（${esc(r.subMethod)}）</span></div>
        <div class="kv-item"><span>充值金额</span><span><b style="color:var(--color-success)">+${fmtMoney(r.amount)}</b></span></div>
        <div class="kv-item"><span>付款企业户名</span><span>${esc(r.payerName)}</span></div>
        <div class="kv-item"><span>付款对公账号</span><span>${esc(r.payerBank)}</span></div>
        <div class="kv-item" style="grid-column:span 2"><span>收款对公账户</span><span>${esc(r.receiverAccount)}</span></div>
        <div class="kv-item"><span>渠道/银行流水号</span><span><span class="mono">${esc(r.bankSerial || '--')}</span></span></div>
        <div class="kv-item"><span>关联钱包流水号</span><span><span class="mono">${esc(r.walletTxNo || '--')}</span></span></div>
        <div class="kv-item"><span>发起时间</span><span>${esc(r.createdAt)}</span></div>
        <div class="kv-item"><span>完成/审核时间</span><span>${esc(r.finishedAt || '--')}</span></div>
        ${r.auditRemark ? `<div class="kv-item" style="grid-column:span 2"><span>审核意见</span><span>${esc(r.auditRemark)}</span></div>` : ''}
      </div>
      ${r.voucherUrl ? `<div style="text-align:center;padding:12px;background:#f8fafc;border:1px solid var(--color-divider);border-radius:8px"><img src="${esc(r.voucherUrl)}" alt="电子回单凭证" style="max-width:100%;border-radius:6px"></div>` : ''}
    `;
    openModal(`充值单据与银行凭证详情 · ${r.payOrderNo}`, body, `
      ${r.status === '待支付' ? `<button type="button" class="btn ok" data-act="openOnlineCashier:${esc(r.payOrderNo)}">继续支付</button>` : ''}
      <button type="button" class="btn pri" data-act="closeModal">关闭</button>
    `);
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
   * 演示说明面板（#demo-fab + demoPanelRender）
   * ========================================================================= */
  const DEMO_DOCS = {
    mcStat: {
      t: '德育积分卡 · 办理统计',
      d: '涵盖「办理汇总 / 全部订单 / 待支付 / 待生产 / 生产中 / 已发货 / 已收货」7 个页签，仅展示当前代理商合作学校数据，右上角保留「+ 模拟学校提单」按钮。\n【学校合并批次待支付与支付子页面】\n1. 学校一次多选/添加多种积分卡提交生卡需求后，合并为一个提单批次进入代理商端「待支付」（及「全部订单」）；\n2. 点击「查看」可查看该批次每种积分卡的具体配置与数量；点击「支付」进入《批次订单支付》子页面，展示待下单制作明细、单价、订单金额、代理商账户可用余额及充值入口，必选收货地址（代理商地址/学校地址，无默认选中，点击实时读取默认地址并在缺失/不全时拦截提示，完整时回显收货人、联系电话、收货地址），选择邮费（到付/固定价），核算合计数量与金额后完成钱包扣款并转入「待生产」。\n【双通道取消与制作包导出】\n未确认下单前取消自动剔除统计并释放免费额度；锁批后（收货前）售后退款审核通过或运营后台取消保留统计计数与双 Sheet + 双 PDF 制作包记录。',
    },
    mcOrder: {
      t: '德育积分卡 · 办理明细',
      d: '全面对齐运营后台「德育积分卡 · 办理明细」与双栏《办理记录详情》独立子页面（剔除所属代理商、运营模式、家长与学生冗余字段）。\n【主要交互】\n1. 点击任意「办理记录编号」或「详情」进入双栏详情子页面，完整展示基本信息、金额、点评卡配置、全量积分卡卡号（MCK）与专属二维码（支持高清二维码预览/下载及导出本单全量卡号二维码 Excel）、办理进度时间轴、物流跟踪及关联退款申请/退款单；\n2. 待生产记录支持「取消办理」（确认前取消自动剔除统计并退回钱包）；生产中/已发货记录支持「申请退款」（提交后进入退款申请待平台审核）。',
    },
    mcRefund: {
      t: '德育积分卡 · 退款单',
      d: '全面对齐运营后台「德育积分卡 · 退款单」页面结构与右侧详情抽屉（剔除运营模式与代理商筛选项）。\n涵盖「代理商取消全额」「运管部分」「运管全额」「代理商申请退款」四类统计卡片筛选；所有退款均实时退回本代理商钱包可用余额，点击「办理记录」可直接跨页跳转至对应订单的《办理记录详情》子页面。',
    },
    mcRefundApply: {
      t: '德育积分卡 · 退款申请',
      d: '本代理商对生产中、已发货（收货前）德育积分卡提交的售后退款申请台账（对齐运营后台「退款审核」结构，剔除代理商列）。\n待审核状态下支持主动「撤回」；平台运营审核通过后自动生成「退款单」并将对应渠道货款退回本代理商钱包可用余额（可在下方演示操作中一键模拟平台审核通过体验完整闭环）。',
    },
    walletMgmt: {
      t: '财务管理 · 钱包管理',
      d: '本代理商统一资金池管理中心，实时记录当前钱包可用余额、消息动态、全量收支流水及双通道充值支付单（线上对公直接支付 WP + 线下打款后台审核 WRA）。点击任意消费或退款退回记录可滑出《关联积分卡采购订单》抽屉穿透查看定制明细。',
    },
  };

  window.renderDemo = function () {
    if (typeof window.demoPanelRender !== 'function') return;
    const doc = DEMO_DOCS[UI.page] || DEMO_DOCS.mcStat;
    const pendingRefund = (ST.refundApplies || []).find(x => x.status === '待审核');
    const pendingOfflineRc = (ST.rechargeOrders || []).find(x => x.channelType === 'OFFLINE_AUDIT' && x.status === '待审核');
    const prodBatch = buildStatBatches().find(b => b.status === '生产中');
    const shipBatch = buildStatBatches().find(b => b.status === '已发货');

    const acts = [
      `<button type="button" onclick="mcDemoAct('newOrder')">模拟学校提单</button>`,
      `<button type="button" onclick="mcDemoAct('toggleShip')">${ST.shipEnabled ? '关闭代理商发货权限（当前已开）' : '开通代理商批次发货权限'}</button>`,
      prodBatch ? `<button type="button" onclick="mcDemoAct('opsCancel')">模拟运营后台收货前取消（保留计数退钱包）</button>` : '',
      shipBatch ? `<button type="button" onclick="mcDemoAct('schoolSign')">模拟学校签收已发货批次（${esc(shipBatch.batchNo)}）</button>` : '',
      pendingRefund ? `<button type="button" onclick="mcDemoAct('approveRefund')">模拟平台审核通过退款申请（${esc(pendingRefund.applyNo)}）</button>` : '',
      pendingOfflineRc ? `<button type="button" onclick="mcDemoAct('approveOfflineRc')">模拟平台财务审核通过线下充值（+${fmtMoney(pendingOfflineRc.amount)}）</button>` : '',
      `<button type="button" onclick="mcDemoAct('toggleEmpty')">${UI.forceEmpty ? '恢复正常列表数据' : '预览 · 无数据空态'}</button>`,
      `<button type="button" onclick="mcDemoAct('resetAll')">重置本模块全部演示数据</button>`,
    ].filter(Boolean).join('');

    window.demoPanelRender({
      key: 'agent-mc-' + UI.page + '-' + UI.statTab + '-' + UI.walletTab,
      t: doc.t,
      d: doc.d,
      acts,
      gen: '',
    });
  };

  window.mcDemoAct = function (kind) {
    if (kind === 'newOrder') {
      openNewOrderModal();
    } else if (kind === 'toggleShip') {
      ST.shipEnabled = !ST.shipEnabled;
      D.saveState(ST);
      render();
      toast(ST.shipEnabled ? '已开通代理商批次发货权限' : '已关闭代理商批次发货权限', 'ok');
    } else if (kind === 'opsCancel') {
      const target = ST.orders.find(o => o.status === '生产中');
      if (!target) return toast('当前没有生产中的订单可模拟后台取消', 'err');
      const t = D.nowStr();
      let refQty = 0, refAmt = 0;
      const refundItems = [];
      const cats = new Set();
      (target.items || []).forEach(it => {
        const rem = Math.max(0, Number(it.paidQty || 0) - Number(it.refundQty || 0));
        if (rem > 0) {
          refQty += rem;
          refAmt += rem * Number(it.unitPrice || 0);
          it.refundQty = Number(it.paidQty || 0);
          cats.add(it.category);
          refundItems.push({ category: it.category, modelName: it.modelName, cardName: it.cardName, unitPrice: Number(it.unitPrice || 0), qty: rem });
        }
        it.opsCancelled = true;
      });
      refAmt = Number(refAmt.toFixed(2));
      target.status = '已取消';
      target.cancelActor = 'OPS';
      target.cancelTime = t;
      target.cancelReason = '演示：运营后台在收货前取消该笔订单（保留统计计数与制作包明细，货款原路退回钱包）';
      target.excludedFromStats = false;
      if (refQty > 0) {
        const refundNo = D.genNo('MCR', 8), walletTxNo = D.genNo('WL', 8);
        ST.refunds.unshift({
          refundNo, applyNo: '', orderNo: target.orderNo, batchNo: target.batchNo,
          schoolId: target.schoolId, schoolName: target.schoolName, categories: [...cats],
          refundQty: refQty, refundAmount: refAmt, channel: '退回代理商钱包余额', walletTxNo,
          refundType: '运管全额', countingRule: '保留统计计数', status: '退款成功',
          operator: '平台运营审核', createdAt: t, okAt: t,
          reason: '运营后台收货前取消，保留统计计数，货款退回代理商钱包',
          items: refundItems,
        });
        ST.walletTxns.push({
          txNo: walletTxNo, type: '退款退回', method: '后台取消原路退回钱包', amount: refAmt, time: t,
          batchNo: target.batchNo, orderNo: target.orderNo, refundNo, refNo: refundNo,
          summary: `运营后台收货前取消订单退回钱包 · ${target.schoolName}（${refQty}张）`, operator: '平台运营审核',
        });
      }
      D.saveState(ST);
      render();
      toast(`已模拟运营后台收货前取消 ${target.orderNo}：保留统计计数，退回钱包 ${fmtMoney(refAmt)}`, 'ok');
    } else if (kind === 'schoolSign') {
      const b = buildStatBatches().find(x => x.status === '已发货');
      if (!b) return toast('当前没有已发货批次', 'err');
      const t = D.nowStr();
      ST.orders.filter(o => o.batchNo === b.batchNo).forEach(o => {
        if (o.status !== '已取消') o.status = '已收货';
        o.recvTime = t;
      });
      D.saveState(ST);
      render();
      toast(`已模拟学校签收批次 ${b.batchNo}`, 'ok');
    } else if (kind === 'approveRefund') {
      const a = (ST.refundApplies || []).find(x => x.status === '待审核');
      if (!a) return toast('当前没有待审核的退款申请', 'err');
      const t = D.nowStr();
      const refundNo = D.genNo('MCR', 8), walletTxNo = D.genNo('WL', 8);
      a.status = '已通过';
      a.auditor = '平台运营审核';
      a.auditTime = t;
      a.auditRemark = '演示：平台审核通过，款项已实时退回代理商钱包余额';
      a.refundNo = refundNo;

      const ord = ST.orders.find(o => o.orderNo === a.orderNo);
      const it = (ord?.items || []).find(i => i.itemId === a.itemId) || ord?.items?.[0];
      if (it) it.refundQty = Math.min(Number(it.paidQty || 0), Number(it.refundQty || 0) + Number(a.applyQty || 0));
      if (ord && (ord.items || []).every(x => Number(x.paidQty || 0) - Number(x.refundQty || 0) <= 0)) {
        ord.status = '已取消';
        ord.cancelActor = 'OPS';
        ord.cancelTime = t;
        ord.cancelReason = '售后退款全额审核通过关单（保留批次统计计数）';
        ord.excludedFromStats = false;
      }

      ST.refunds.unshift({
        refundNo, applyNo: a.applyNo, orderNo: a.orderNo, batchNo: a.batchNo,
        schoolId: a.schoolId, schoolName: a.schoolName, categories: [a.category],
        refundQty: a.applyQty, refundAmount: a.refundAmount, channel: '退回代理商钱包余额', walletTxNo,
        refundType: '代理商部分', countingRule: '保留统计计数', status: '退款成功',
        operator: '平台运营审核', auditor: '平台运营审核', createdAt: t, okAt: t,
        reason: a.reason,
        items: [{ category: a.category, modelName: a.modelName, cardName: a.cardName, unitPrice: a.unitPrice, qty: a.applyQty }],
      });
      ST.walletTxns.push({
        txNo: walletTxNo, type: '退款退回', method: '售后退款原路退回钱包', amount: Number(a.refundAmount), time: t,
        batchNo: a.batchNo, orderNo: a.orderNo, refundNo, refNo: refundNo,
        summary: `积分卡退款申请审核通过退回钱包 · ${a.schoolName}（${a.cardName} ${a.applyQty}张）`, operator: '平台运营审核',
      });
      D.saveState(ST);
      render();
      toast(`已模拟审核通过 ${a.applyNo}，${fmtMoney(a.refundAmount)} 已退回钱包并生成退款单 ${refundNo}`, 'ok');
    } else if (kind === 'approveOfflineRc') {
      const r = (ST.rechargeOrders || []).find(x => x.channelType === 'OFFLINE_AUDIT' && x.status === '待审核');
      if (!r) return toast('当前没有待审核的线下充值单', 'err');
      const t = D.nowStr();
      const walletTxNo = D.genNo('WL', 8);
      r.status = '已入账';
      r.finishedAt = t;
      r.walletTxNo = walletTxNo;
      r.auditor = '平台财务审核';
      r.auditRemark = '演示：银行对公收款流水与电子回单核对无误，准予入账';
      ST.walletTxns.push({
        txNo: walletTxNo, type: '充值', method: '线下对公打款（后台审核入账）', amount: Number(r.amount), time: t,
        payOrderNo: r.payOrderNo, bankSerial: r.bankSerial, refNo: r.payOrderNo,
        summary: `线下对公打款审核通过入账（银行流水 ${r.bankSerial}）`, operator: '平台财务审核',
      });
      D.saveState(ST);
      render();
      toast(`线下充值单 ${r.payOrderNo} 已审核入账 +${fmtMoney(r.amount)}`, 'ok');
    } else if (kind === 'toggleEmpty') {
      UI.forceEmpty = !UI.forceEmpty;
      render();
      toast(UI.forceEmpty ? '已切换为无数据空态预览' : '已恢复正常数据展示');
    } else if (kind === 'resetAll') {
      ST = D.resetState();
      UI.forceEmpty = false;
      UI.orderDetailNo = '';
      closeModal();
      closeDrawer();
      render();
      toast('已重置德育积分卡与钱包演示数据', 'ok');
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
    if (UI.page === 'mcStat') root.innerHTML = renderStatPage();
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

    // 退款单单行即时筛选
    if (el.id === 'rf-tp-sel') { UI.rf.tp = el.value; setP('mc_refund', 1); render(); return; }
    if (el.id === 'rf-dt-sel') { UI.rf.dt = el.value; setP('mc_refund', 1); render(); return; }
    if (el.id === 'rf-d1') { UI.rf.d1 = el.value; setP('mc_refund', 1); render(); return; }
    if (el.id === 'rf-d2') { UI.rf.d2 = el.value; setP('mc_refund', 1); render(); return; }

    // 退款申请单行即时筛选
    if (el.id === 'ra-dt-sel') { UI.ra.dt = el.value; setP('mc_apply', 1); render(); return; }
    if (el.id === 'ra-d1') { UI.ra.d1 = el.value; setP('mc_apply', 1); render(); return; }
    if (el.id === 'ra-d2') { UI.ra.d2 = el.value; setP('mc_apply', 1); render(); return; }

    // 申请退款弹窗多选复选框
    if (el.dataset?.agRfChk != null && refundDraft) {
      const idx = Number(el.dataset.agRfChk);
      if (refundDraft.entries[idx]) {
        refundDraft.entries[idx].checked = el.checked;
        refreshRefundDraftDom();
      }
      return;
    }

    if (el.dataset?.rcOmode && rcDraft) {
      pullRechargeDraft();
      rcDraft.onlineMode = el.dataset.rcOmode;
      renderRechargeModal();
      return;
    }
    if (el.id === 'rc-file' && rcDraft) {
      const file = el.files?.[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) return toast('电子回单文件不能超过 10MB', 'err');
      pullRechargeDraft();
      rcDraft.voucherName = file.name;
      if (file.type.startsWith('image/')) {
        const rd = new FileReader();
        rd.onload = () => { rcDraft.voucherUrl = String(rd.result || ''); delete rcDraft.errors.voucher; renderRechargeModal(); };
        rd.readAsDataURL(file);
      } else {
        rcDraft.voucherUrl = D.makeBankReceiptSvg(rcDraft.payerName, Number(rcDraft.amount || 5000), rcDraft.bankSerial || 'PDF-RECEIPT', rcDraft.arrivalDate);
        delete rcDraft.errors.voucher;
        renderRechargeModal();
      }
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
    if (el.dataset?.agRfQty != null && refundDraft) {
      const idx = Number(el.dataset.agRfQty);
      const en = refundDraft.entries[idx];
      if (en) {
        let v = Math.floor(Number(el.value || 0));
        if (!Number.isFinite(v) || v < 1) v = 1;
        if (v > en.refundable) v = en.refundable;
        en.selQty = v;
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
      case 'statTab': UI.statTab = p1; UI.payBatchKey = ''; render(); break;
      case 'openPayBatch':
        openPayBatchSubpage(raw.slice('openPayBatch:'.length));
        break;
      case 'cancelPayBatch':
        UI.payBatchKey = '';
        render();
        window.scrollTo(0, 0);
        break;
      case 'pickPayAddr': {
        UI.payDraft.addrType = p1;
        UI.payDraft.addrErr = '';
        const b = buildStatBatches().find(x => x.key === UI.payBatchKey);
        if (b) {
          const info = resolveDefaultShippingAddress(p1, b.schoolId);
          if (!info.complete) toast(info.warnMsg, 'err');
        }
        render();
        break;
      }
      case 'pickPayPostage':
        UI.payDraft.postageType = p1;
        render();
        break;
      case 'submitPayBatch':
        submitPayBatch();
        break;
      case 'jumpPayFromOrder': {
        const ord = ST.orders.find(x => x.orderNo === p1);
        if (ord && ord.status === '待支付') {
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
      case 'rfKpi':
        UI.rf.kpi = (UI.rf.kpi === p1 ? '' : p1);
        setP('mc_refund', 1);
        render();
        break;
      case 'raKpi':
        UI.ra.kpi = (UI.ra.kpi === p1 ? '' : p1);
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
        const nextF = {
          academicYear: sumA.academicYear || D.DEFAULT_ACADEMIC_YEAR,
          prov: sumA.prov || '',
          city: sumA.city || '',
          dist: sumA.dist || '',
          school: schoolName,
        };
        UI.filters.mc_order = { ...nextF };
        UI.applied.mc_order = { ...nextF };
        UI.orderKpi = '';
        UI.orderDetailNo = '';
        closeModal();
        navigateShell('mcTransactionDetails', { jumpFilter: JSON.stringify(nextF) });
        break;
      }
      case 'viewBatch':
        UI.showTrackInBatchModal = false;
        showBatchDetailModal(raw.slice('viewBatch:'.length));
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
        showConfirmBatchModal(p1);
        break;
      case 'doConfirmBatch':
        executeConfirmBatch(p1);
        break;
      case 'exportPkg':
        showExportPkgModal(p1, false);
        break;
      case 'regenPkgZip':
        showExportPkgModal(p1, true);
        break;
      case 'downloadPkgZip':
        triggerBatchZipDownload(p1);
        break;
      case 'shipModal':
        showShipModal(p1);
        break;
      case 'doShipBatch':
        executeShipBatch(p1);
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
      case 'previewCardQr':
        showCardQrModal(p1, p2);
        break;
      case 'downloadCardQrSvg': {
        const ord = ST.orders.find(x => x.orderNo === p1);
        const card = ord ? buildOrderCards(ord).find(c => c.seq === Number(p2)) : null;
        if (card) {
          const svgStr = makeQrSvg(card.qrUrl, 320);
          downloadBlob(new TextEncoder().encode(svgStr), `${card.cardNo}_二维码.svg`, 'image/svg+xml;charset=utf-8');
          toast(`已下载 ${card.cardNo}_二维码.svg`, 'ok');
        }
        break;
      }
      case 'downloadOrderVector': {
        const ord = ST.orders.find(x => x.orderNo === p1);
        if (ord) {
          const isRfid = (ord.items?.[0]?.category || '') === 'RFID积分卡';
          const pdfBytes = buildCardVectorPdfBytes(ord.batchNo || ord.orderNo, isRfid ? 'RFID' : 'QR');
          const fileName = `${ord.schoolName}_${ord.items?.[0]?.modelName || '德育积分卡'}_正反面矢量版式_85.5x54mm.pdf`;
          downloadBlob(pdfBytes, fileName, 'application/pdf');
          toast(`已下载 ${fileName}`, 'ok');
        }
        break;
      }
      case 'exportOrderCardsXlsx': {
        const ord = ST.orders.find(x => x.orderNo === p1);
        if (ord) {
          const cards = buildOrderCards(ord);
          const headers = ['序号', '积分卡卡号', '产品类别', '产品款式', '点评卡名称', '指标维度', '指定点评项', '积分值', '是否免费赠送', '单价(元)', '专属二维码地址', '状态'];
          const rows = cards.map(c => [c.seq, c.cardNo, c.category, c.modelName, c.cardName, c.dimension, c.evalItem, `+${c.growthScore}`, c.isFree ? '是' : '否', c.unitPrice.toFixed(2), c.qrUrl, c.status]);
          const fn = `${ord.orderNo}_${ord.schoolName}_积分卡号与二维码明细.xlsx`;
          downloadBlob(buildSimpleXlsxBytes('积分卡号与二维码明细', headers, rows), fn, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
          D.pushAgentOpLog('导出数据', ord.orderNo, `导出积分卡卡号与二维码明细（共 ${rows.length} 张）`);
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
        showAgentCancelModal(p1);
        break;
      case 'doAgentCancel':
        executeAgentCancel(p1);
        break;
      case 'openApplyRefundModal':
        openApplyRefundModal(p1);
        break;
      case 'submitApplyRefund':
        submitApplyRefund();
        break;
      case 'withdrawRefundApply':
        withdrawRefundApply(p1);
        break;
      case 'openRechargeModal':
        openRechargeModal('ONLINE_CORP');
        break;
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
      case 'fillSampleReceipt':
        if (rcDraft) {
          pullRechargeDraft();
          if (!rcDraft.amount) rcDraft.amount = '5000.00';
          if (!rcDraft.bankSerial) rcDraft.bankSerial = 'CMB' + Date.now();
          rcDraft.voucherName = `${rcDraft.payerName}_电子银行回单.png`;
          rcDraft.voucherUrl = D.makeBankReceiptSvg(rcDraft.payerName, Number(rcDraft.amount || 5000), rcDraft.bankSerial, rcDraft.arrivalDate);
          delete rcDraft.errors.voucher;
          delete rcDraft.errors.bankSerial;
          renderRechargeModal();
        }
        break;
      case 'submitRecharge':
        submitRecharge();
        break;
      case 'openOnlineCashier':
        openOnlineCashierModal(p1);
        break;
      case 'completeOnlinePay':
        completeOnlinePay(p1);
        break;
      case 'closeOnlinePayOrder':
        closeOnlinePayOrder(p1);
        break;
      case 'withdrawOfflineRecharge':
        withdrawOfflineRecharge(p1);
        break;
      case 'openRechargeDetail':
        showRechargeDetailModal(p1);
        break;
      case 'openWithdrawInfo':
        showWithdrawInfoModal(p1);
        break;
      case 'goWalletPage':
        closeModal();
        navigateShell('walletMgmt');
        break;
      case 'goWalletRecharge':
        closeModal();
        navigateShell('walletMgmt', { openRecharge: '1' });
        break;
      case 'goWithdrawPage':
        closeModal();
        navigateShell('withdrawals');
        break;
      case 'goBadgeSettle':
        closeModal();
        navigateShell('settleDetails');
        break;
      case 'exportOrdersXlsx': {
        const headers = ['办理记录编号', '办理学年', '所在区域', '学校名称', '产品类别', '办理张数', '赠送张数', '付费张数', '退款张数', '实付金额', '关联批次号', '记录状态', '提交时间'];
        const rows = (ST.orders || []).map(o => {
          const m = calcOrderMetrics(o);
          return [o.orderNo, orderAcademicYear(o), o.province + o.city + o.district, o.schoolName, m.categories.join('、'), m.totalQty, m.freeQty, m.paidQty, m.refundQty, m.paidAmount.toFixed(2), o.batchNo || '--', o.status, o.submitTime];
        });
        downloadBlob(buildSimpleXlsxBytes('德育积分卡办理明细', headers, rows), '德育积分卡办理明细.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '德育积分卡办理明细', `导出办理明细 Excel（共 ${rows.length} 条）`);
        toast('已导出 德育积分卡办理明细.xlsx', 'ok');
        break;
      }
      case 'exportRefundsXlsx': {
        const list = getFilteredRefunds(false);
        const headers = ['退款单编号', '办理记录编号', '学校', '退款金额', '退款类型', '退款张数', '退款单状态', '退回账户', '钱包流水号', '操作人', '发起时间'];
        const rows = list.map(r => [r.refundNo, r.orderNo, r.schoolName, Number(r.refundAmount).toFixed(2), normalizeRefundTypeLabel(r.refundType), r.refundQty, r.status || '退款成功', r.channel, r.walletTxNo || '--', r.operator || '--', r.createdAt]);
        downloadBlob(buildSimpleXlsxBytes('德育积分卡退款单', headers, rows), '德育积分卡退款单.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '德育积分卡退款单', `导出退款单 Excel（共 ${rows.length} 条）`);
        toast('已导出 德育积分卡退款单.xlsx', 'ok');
        break;
      }
      case 'exportRefundApplyXlsx': {
        const list = getFilteredApplies(false);
        const headers = ['申请编号', '办理记录编号', '关联批次号', '学校', '产品类别', '点评卡名称', '退款张数', '申请金额', '申请状态', '审核意见', '申请人', '申请时间'];
        const rows = list.map(r => [r.applyNo, r.orderNo, r.batchNo || '--', r.schoolName, r.category, r.cardName, r.applyQty, Number(r.refundAmount).toFixed(2), r.status, r.auditRemark || '--', r.applicant, r.applyTime]);
        downloadBlob(buildSimpleXlsxBytes('德育积分卡退款申请', headers, rows), '德育积分卡退款申请.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '德育积分卡退款申请', `导出退款申请 Excel（共 ${rows.length} 条）`);
        toast('已导出 德育积分卡退款申请.xlsx', 'ok');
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
        const headers = ['支付单或申请单号', '充值通道', '支付方式', '充值金额', '付款户名', '付款账户', '银行或渠道流水号', '状态', '关联钱包流水号', '发起时间', '完成时间'];
        const rows = (ST.rechargeOrders || []).map(r => [r.payOrderNo, r.channelLabel, r.subMethod, Number(r.amount).toFixed(2), r.payerName, r.payerBank, r.bankSerial || '--', r.status, r.walletTxNo || '--', r.createdAt, r.finishedAt || '--']);
        downloadBlob(buildSimpleXlsxBytes('钱包充值记录与支付单', headers, rows), '代理商钱包充值对账单.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '钱包充值对账单', `导出钱包充值与支付单 Excel（共 ${rows.length} 条）`);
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
    closeModal();
    closeDrawer();
    UI.page = target === 'mcRefundFlow' ? 'mcRefund' : target;
    if (UI.page !== 'mcStat') {
      UI.payBatchKey = '';
    } else if (params.payBatchKey) {
      UI.payBatchKey = params.payBatchKey;
      UI.payDraft = { batchKey: params.payBatchKey, addrType: '', postageType: 'COD', addrErr: '' };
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
      setTimeout(() => openRechargeModal('ONLINE_CORP'), 40);
    } else if (params.openRefundNo) {
      setTimeout(() => showRefundDrawer(params.openRefundNo), 40);
    } else if (params.openApplyNo) {
      setTimeout(() => showRefundApplyDrawer(params.openApplyNo), 40);
    }
  }

  window.addEventListener('message', e => {
    if (e.origin !== location.origin) return;
    if (e.data?.channel === 'zxh-shell-nav-v1') {
      const target = e.data.target || 'mcStat';
      switchTarget(target, e.data.params || {});
    }
  });

  window.addEventListener('storage', e => {
    if ([D.AGENT_BIZ_KEY, D.CATALOG_KEY, D.PKG_KEY_V3, D.PKG_KEY_V2, D.CHANNEL_STATE_KEY, D.WD_KEY, D.AGS_KEY, D.BADGE_SYNC_KEY].includes(e.key)) {
      ST = D.loadState();
      render();
    }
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

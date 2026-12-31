(() => {
  'use strict';

  const D = window.MCData;
  const HUB = window.ZXHMoralCrossHub;
  const LEGACY_WORD = '\u79ef\u5206\u5361';
  const EXPORT_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px"><path d="M9.5 2.5h4V6.5"/><path d="M7.5 8.5L13.5 2.5"/><path d="M13.5 9.5v3a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3"/></svg>';
  const EXPORT_BTN_LABEL = EXPORT_ICON_SVG + '导出';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtMoney = n => '¥' + Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtNum = n => Number(n || 0).toLocaleString('zh-CN');
  const dispCat = c => String(c || '').replaceAll(LEGACY_WORD, '点评卡');
  const isRfidCat = c => /RFID/i.test(String(c || ''));
  const dispEvalItem = v => (v && v !== '通用' && v !== '德育通用表扬' && v !== '--') ? String(v) : '--';
  const sortCategoriesQrFirst = (cats = []) => [...cats].sort((a, b) => {
    const rank = x => /二维码/.test(String(x || '')) ? 1 : /RFID/i.test(String(x || '')) ? 2 : 9;
    return rank(a) - rank(b);
  });

  const JUMP_ORDER_STORAGE_KEY = 'zxh_mc_order_jump_v1';
  const JUMP_NAV_TARGET_KEY = 'zxh_mc_nav_target_v1';
  const KPI_CIRCLE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/></svg>';

  const CP_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15h-.5A1.5 1.5 0 013 13.5v-9A1.5 1.5 0 014.5 3h9A1.5 1.5 0 0115 4.5V5"/></svg>';
  const CP_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  let BIZ = D.loadBiz();
  const UI = {
    page: 'mcStat', // mcStat | mcOrder | mcRefund | mcRefundAudit | agentWallet
    statTab: 'sum', // sum | all | waitProd | prod | ship | signed | done
    orderDetailNo: '',
    orderKpi: '',
    orderCardFilter: { kw: '', cat: '', st: '', page: 1, size: 10 },
    rf: { q: '', tp: '', mode: '', agentId: '', agentKw: '', kpi: '', dt: 'm', d1: '', d2: '' },
    ra: { q: '', status: '', agentId: '', kpi: '', dt: 'm', d1: '', d2: '' },
    rpo: { q: '', paySt: '', cbSt: '', channel: '', d1: '', d2: '', kpi: '' },
    walletTab: 'accounts', // accounts | rechargeAudit
    filters: {
      stat_sum: { academicYear: D.DEFAULT_ACADEMIC_YEAR },
    },
    applied: {
      stat_sum: { academicYear: D.DEFAULT_ACADEMIC_YEAR },
    },
    pages: {},
    pageSizes: {},
    drawerAgentId: '',
    drawerFilter: { type: '', kw: '', d1: '', d2: '' },
    activeBatchMpNo: '',
    batchTrackOpen: false,
    placeOrderDraft: null, // { mpNo, snapKey, shipTarget, withholdReason, errors }
    submitProdDraft: null, // { mpNo, snapKey }
  };

  function toast(msg, type = '') {
    document.querySelectorAll('.mc-toast').forEach(e => e.remove());
    const el = document.createElement('div');
    el.className = 'mc-toast' + (type ? ' ' + type : '');
    el.innerHTML = `<span>${type === 'err' ? '✕' : type === 'ok' ? '✓' : 'ⓘ'}</span><span>${esc(msg)}</span>`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  // 即时悬浮提示
  (() => {
    let tip = null, cur = null;
    const hide = () => { if (tip) tip.classList.remove('on'); cur = null; };
    document.addEventListener('mouseover', e => {
      const el = e.target.closest && e.target.closest('[data-tip]');
      if (el === cur) return;
      if (!el) { hide(); return; }
      const text = el.getAttribute('data-tip');
      if (!text) { hide(); return; }
      cur = el;
      if (!tip) {
        tip = document.createElement('div');
        tip.className = 'hv-tip';
        document.body.appendChild(tip);
      }
      tip.textContent = text;
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, gap = 8;
      const up = r.top - h - gap >= 4, cx = r.left + r.width / 2;
      const left = Math.max(8, Math.min(cx - w / 2, window.innerWidth - w - 8));
      tip.style.left = left + 'px';
      tip.style.top = (up ? r.top - h - gap : r.bottom + gap) + 'px';
      tip.style.setProperty('--ax', (cx - left) + 'px');
      tip.className = 'hv-tip on ' + (up ? 'up' : 'dn');
    });
    window.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
  })();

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

  function statusTag(st) {
    const map = {
      '待下单': 'tag-red',
      '待生产': 'tag-orange',
      '生产中': 'tag-blue',
      '已发货': 'tag-purple',
      '已签收': 'tag-cyan',
      '已完成': 'tag-green',
      '已取消': 'tag-gray',
      '退款成功': 'tag-green',
      '已退款': 'tag-green',
      '待审核': 'tag-orange',
      '已通过': 'tag-green',
      '已入账': 'tag-green',
      '已驳回': 'tag-red',
      '已撤回': 'tag-gray',
      '正常': 'tag-green',
      '待使用': 'tag-blue',
      '已使用': 'tag-green',
      '已停用': 'tag-gray',
      '售前退单销毁': 'tag-red',
    };
    return `<span class="tag ${map[st] || 'tag-gray'}">${esc(st)}</span>`;
  }

  function kvRow(k, vHtml) {
    return `<div class="kv"><span class="k">${esc(k)}</span><span class="v">${vHtml || '—'}</span></div>`;
  }

  const DT_WINDOW_LABELS = { today: '今天', w: '近 7 天', m: '近 30 天', all: '全部时间' };
  function getAnchorDate() {
    const now = new Date();
    const ref = new Date('2026-12-15T23:59:59');
    return now > ref ? now : ref;
  }
  function matchQuickDateWindow(st, timeStr) {
    if (!st || !st.dt || st.dt === 'all') return true;
    if (!timeStr || timeStr === '--') return false;
    const dayPart = String(timeStr).slice(0, 10);
    if (st.dt === 'custom') {
      if (!st.d1 && !st.d2) return true;
      if (st.d1 && dayPart < st.d1) return false;
      if (st.d2 && dayPart > st.d2) return false;
      return true;
    }
    const end = getAnchorDate();
    const pad = n => String(n).padStart(2, '0');
    const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const start = new Date(end.getTime());
    if (st.dt === 'w') start.setDate(start.getDate() - 6);
    else if (st.dt === 'm') start.setDate(start.getDate() - 29);
    const minDay = fmt(start);
    return dayPart >= minDay;
  }
  function quickDateTipText(st) {
    if (!st || st.dt === 'm' || !st.dt) return '';
    if (st.dt === 'custom') {
      if (!st.d1 && !st.d2) return '不限时间';
      return `${st.d1 || '不限'} ~ ${st.d2 || '不限'}`;
    }
    return DT_WINDOW_LABELS[st.dt] || '';
  }

  // 1:1 对齐智能校徽完整分页器（共 X 条、页码按钮、10/20/50/100 条/页、跳至 N 页）
  function atPaginate(rows, scope, unit = '条', defaultSize = 10) {
    const size = UI.pageSizes[scope] || defaultSize;
    const total = rows.length;
    if (!total) return { slice: [], pagerHtml: '', total: 0 };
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
    for (let i = from; i <= to; i++) {
      btns.push(`<span class="pg ${i === cur ? 'on' : ''}" data-act="page:${scope}:${i}">${i}</span>`);
    }
    if (to < maxPage - 1) btns.push(`<span class="pg disabled">…</span>`);
    if (to < maxPage) btns.push(`<span class="pg" data-act="page:${scope}:${maxPage}">${maxPage}</span>`);
    btns.push(`<span class="pg ${cur >= maxPage ? 'disabled' : ''}" ${cur >= maxPage ? '' : `data-act="page:${scope}:${cur + 1}"`}>›</span>`);

    const pagerHtml = `<div class="at-pager">
      <div>共 ${total} ${esc(unit)} · 第 ${cur} / ${maxPage} 页</div>
      <div class="pg-right">
        <div class="pgs">${btns.join('')}</div>
        <select class="size-sel" data-pgsize-scope="${esc(scope)}" aria-label="每页条数">
          ${[10, 20, 50, 100].map(sz => `<option value="${sz}" ${sz === size ? 'selected' : ''}>${sz} 条/页</option>`).join('')}
        </select>
        <span class="pg-jump">跳至 <input type="number" min="1" max="${maxPage}" value="${cur}" data-pgjump-scope="${esc(scope)}"> 页</span>
      </div>
    </div>`;
    return { slice, pagerHtml, total };
  }

  function makeQrSvg(seedStr, px = 22) {
    const N = 21;
    let h = 2166136261;
    const s = String(seedStr || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    const nextBit = () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
      h = (h ^ (h >>> 13)) >>> 0;
      return h & 1;
    };
    const inFinder = (r, c, fr, fc) => r >= fr && r < fr + 7 && c >= fc && c < fc + 7;
    const finderOn = (r, c, fr, fc) => {
      const dr = r - fr, dc = c - fc;
      if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true;
      if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return true;
      return false;
    };
    let rects = '';
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        let on = false;
        if (inFinder(r, c, 0, 0)) on = finderOn(r, c, 0, 0);
        else if (inFinder(r, c, 0, N - 7)) on = finderOn(r, c, 0, N - 7);
        else if (inFinder(r, c, N - 7, 0)) on = finderOn(r, c, N - 7, 0);
        else if ((r === 7 && (c < 8 || c >= N - 8)) || (c === 7 && (r < 8 || r >= N - 8)) || (r >= N - 8 && c === 7) || (r === N - 8 && c < 8)) on = false;
        else if (r === 6 || c === 6) on = ((r + c) % 2 === 0);
        else on = Boolean(nextBit());
        if (on) rects += `<rect x="${c}" y="${r}" width="1" height="1"/>`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges"><rect width="${N}" height="${N}" fill="#ffffff"/><g fill="#111827">${rects}</g></svg>`;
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

  function getOrderUsedCount(o) {
    if (!o) return 0;
    const directUsed = Number(o.usedCount || 0);
    if (directUsed > 0) return directUsed;
    return (o.items || []).reduce((s, it) => s + Number(it.usedCount || 0), 0);
  }

  function isOrderOverOneYear(o) {
    if (!o) return false;
    const baseStr = o.payTime || o.submitTime;
    if (!baseStr) return false;
    const baseMs = Date.parse(String(baseStr).replace(' ', 'T'));
    if (!Number.isFinite(baseMs)) return false;
    return (Date.now() - baseMs) > 365 * 86400000;
  }

  function buildOrderCards(o) {
    if (!o) return [];
    const cards = [];
    let seq = 1;
    let remainingUsed = o.status === '已取消' ? 0 : getOrderUsedCount(o);
    (o.items || []).forEach(it => {
      const tot = Number(it.paidQty || 0) + Number(it.freeQty || 0);
      const refN = Number(it.refundQty || 0);
      const remainActive = Math.max(0, tot - refN);
      for (let i = 0; i < tot; i++) {
        const cardNo = formatUnifiedCardNo(o, it, seq);
        const qrUrl = `https://mc.zhixiaohui.com/q/${cardNo}`;
        let st = '待使用';
        if (o.status === '已取消' || i >= remainActive) {
          st = '售前退单销毁';
        } else if (remainingUsed > 0) {
          st = '已使用';
          remainingUsed--;
        }
        cards.push({
          seq,
          cardNo,
          qrUrl,
          category: dispCat(it.category),
          modelName: dispCat(it.modelName),
          cardName: dispCat(it.cardName),
          dimension: it.dimension || '--',
          evalItem: dispEvalItem(it.evalItem),
          growthScore: Number(it.growthScore || 1),
          isFree: false,
          unitPrice: o.mode === '直营' ? 0 : Number(it.unitPrice || 0),
          status: st,
        });
        seq++;
      }
    });
    return cards;
  }

  function buildOrderTimeline(o) {
    const m = calcOrderMetrics(o);
    const linkedRefunds = (BIZ.refunds || []).filter(r => r.orderNo === o.orderNo);
    const events = [];

    if (o.status === '已取消') {
      const actorMap = { SCHOOL: '学校自主取消', AGENT: '代理商自主取消', OPS: '运营取消办理' };
      const actorLabel = actorMap[o.cancelActor] || '运营取消办理';
      const note = `${actorLabel}${m.refundAmount > 0 ? ` · 实付 ${fmtMoney(m.refundAmount)} 已退回代理商钱包` : ''}`;
      events.push({ ts: o.cancelTime || o.confirmTime || o.submitTime, title: '已取消', desc: note, cls: 'gray' });
    }
    if (o.status === '已完成') {
      events.push({ ts: o.completeTime || o.recvTime || o.shipTime || o.confirmTime, title: '已完成', desc: o.completeReason || '已签收满 7 个自然日或已有卡片投入使用，系统自动流转为已完成', cls: '' });
    }
    if (o.status === '已签收' || (o.status === '已完成' && o.recvTime)) {
      events.push({ ts: o.recvTime || o.shipTime || o.confirmTime, title: '已签收', desc: '物流已签收确认（满 7 个自然日或任一卡使用自动流转为已完成）', cls: '' });
    }
    if (o.shipTime) {
      events.push({ ts: o.shipTime, title: '已发货', desc: `${o.carrier || '顺丰速运'} ${o.trackingNo || ''}`, cls: '' });
    }
    linkedRefunds.forEach(r => {
      if (o.status !== '已取消') {
        events.push({ ts: r.createdAt, title: D.normalizeRefundType(r.refundType), desc: `退款单 ${r.refundNo} · 退回 ${r.refundQty} 张（${fmtMoney(r.refundAmount)}）`, cls: 'amber' });
      }
    });
    if (o.confirmTime) {
      const confirmDesc = o.mode === '代理' && o.walletTxNo
        ? `订单批次 ${o.batchNo || '--'} · 实付 ${fmtMoney(m.paidAmount)} · 钱包流水 ${o.walletTxNo}`
        : `订单批次 ${o.batchNo || '--'}${o.mode === '直营' ? ' · 直营零元（¥0.00）' : ''}`;
      events.push({ ts: o.confirmTime, title: o.mode === '代理' ? '支付并生产' : '确认生产', desc: confirmDesc, cls: '' });
    } else if (o.payTime) {
      const payDesc = o.mode === '直营'
        ? `直营批次确认生产（¥0.00）`
        : `实付 ${fmtMoney(m.paidAmount)}${o.walletTxNo ? ` · 钱包流水 ${o.walletTxNo}` : ''}`;
      events.push({ ts: o.payTime, title: '支付并生产', desc: payDesc, cls: '' });
    }
    const subNote = `提报批次 ${o.mpNo || '--'} · 办理张数 ${fmtNum(m.totalQty)} 张`;
    events.push({ ts: o.submitTime, title: '提报生卡', desc: subNote, cls: '' });
    return events;
  }

  function modeBadgeHtml(mode, agentName = '') {
    const isAgent = mode === '代理';
    const cls = isAgent ? 'tag-cyan' : 'tag-blue';
    const tipAttr = isAgent && agentName
      ? ` data-tip="代理商：${esc(agentName)}" aria-label="代理（代理商：${esc(agentName)}）"`
      : '';
    return `<span class="tag ${cls}"${tipAttr}>${esc(mode)}</span>`;
  }

  function modeSchoolCell(mode, schoolName, agentName = '') {
    return `<span class="sc-cell">${modeBadgeHtml(mode, agentName)}<span title="${esc(schoolName)}">${esc(schoolName)}</span></span>`;
  }

  function copyBtnHtml(no) {
    return `<button type="button" class="copy" data-act="copyText:${esc(no)}" data-tip="复制" aria-label="复制">${CP_IC}</button>`;
  }

  function txTypeTag(t) {
    const map = { '充值': 'tag-green', '消费': 'tag-blue', '退款退回': 'tag-cyan', '提现': 'tag-orange' };
    return `<span class="tag ${map[t] || 'tag-gray'}">${esc(t)}</span>`;
  }

  function orderAcademicYear(o) {
    return o?.academicYear || D.DEFAULT_ACADEMIC_YEAR;
  }

  function calcOrderMetrics(o) {
    let rfidQty = 0, qrQty = 0, paidQty = 0, refundQty = 0, paidAmount = 0, refundAmount = 0;
    (o.items || []).forEach(it => {
      const sub = Number(it.paidQty || 0) + Number(it.freeQty || 0);
      if (isRfidCat(it.category)) rfidQty += sub;
      else qrQty += sub;
      paidQty += sub;
      const rQ = Math.min(Number(it.refundQty || 0), sub);
      refundQty += rQ;
      if (o.mode === '代理') {
        const u = Number(it.unitPrice || 0);
        paidAmount += sub * u;
        refundAmount += rQ * u;
      }
    });
    return {
      rfidQty,
      qrQty,
      totalQty: rfidQty + qrQty,
      remainQty: Math.max(0, rfidQty + qrQty - refundQty),
      freeQty: 0,
      paidQty,
      refundQty,
      paidAmount: Number(paidAmount.toFixed(2)),
      refundAmount: Number(refundAmount.toFixed(2)),
      netPaidAmount: Math.max(0, Number((paidAmount - refundAmount).toFixed(2))),
      categories: sortCategoriesQrFirst([...new Set((o.items || []).map(x => dispCat(x.category)))]),
      itemCount: (o.items || []).length,
    };
  }

  // 严格按提报批次 MP 逐批独立构建（绝不按 schoolId 合并多笔订单！）
  function buildMpBatches() {
    const mps = D.deriveMpsFromOrders(BIZ);
    BIZ.mps = mps;
    const batches = mps.map(mp => {
      const mpOrders = (BIZ.orders || []).filter(o => o.mpNo === mp.mpNo);
      const activeOrders = mpOrders.filter(o => o.status !== '已取消');
      // 统计口径：若批次尚未全部取消，汇总有效 DK + 生产后运营取消保留计数的 DK；若已全部取消，展示原批次明细以便「已取消」筛选核查
      const statOrders = activeOrders.length
        ? mpOrders.filter(o => !o.excludedFromStats)
        : mpOrders;

      let rfidQty = 0, qrQty = 0, totalQty = 0, freeQty = 0, paidQty = 0, refundQty = 0, paidAmount = 0, refundAmount = 0, itemCount = 0;
      const catSet = new Set();

      statOrders.forEach(o => {
        const m = calcOrderMetrics(o);
        rfidQty += m.rfidQty;
        qrQty += m.qrQty;
        totalQty += m.totalQty;
        freeQty += m.freeQty;
        paidQty += m.paidQty;
        refundQty += m.refundQty;
        if (o.status === '待生产' && o.mode === '代理' && !o.payTime && !o.walletTxNo && HUB?.resolveChannelUnitPrice) {
          (o.items || []).forEach(it => {
            const pr = HUB.resolveChannelUnitPrice(it.modelId || it.category, o.mode, o.agentId);
            const u = pr.ok ? pr.unitPrice : Number(it.unitPrice || 0);
            paidAmount += (Number(it.paidQty || 0) + Number(it.freeQty || 0)) * u;
          });
        } else {
          paidAmount += m.paidAmount;
        }
        refundAmount += m.refundAmount;
        itemCount += m.itemCount;
        m.categories.forEach(c => catSet.add(c));
      });

      return {
        key: mp.mpNo,
        mpNo: mp.mpNo,
        batchNo: mp.mcNo || '',
        mcNo: mp.mcNo || '',
        displayNo: mp.mcNo || mp.mpNo,
        status: mp.status,
        schoolId: mp.schoolId,
        schoolName: mp.schoolName,
        province: mp.province,
        city: mp.city,
        district: mp.district,
        region: `${mp.province || ''}${mp.city || ''}${mp.district || ''}`,
        mode: mp.mode,
        agentId: mp.agentId || '',
        agentName: mp.agentName || '',
        academicYear: mp.academicYear || D.DEFAULT_ACADEMIC_YEAR,
        submitTime: mp.submitTime || '',
        payTime: mp.payTime || '',
        confirmTime: mp.confirmTime || '',
        sortTime: mp.confirmTime || mp.payTime || mp.submitTime || '',
        shipTarget: mp.shipTarget || (mp.mode === '直营' ? 'SCHOOL' : 'SCHOOL'),
        shipReceiver: mp.shipReceiver || '',
        shipPhone: mp.shipPhone || '',
        shipAddress: mp.shipAddress || '',
        carrier: mp.carrier || '',
        trackingNo: mp.trackingNo || '',
        shipTime: mp.shipTime || '',
        recvTime: mp.recvTime || '',
        walletPaid: Boolean(mp.walletPaid),
        orders: mpOrders,
        activeOrders,
        orderCount: activeOrders.length || mpOrders.length,
        rfidQty,
        qrQty,
        totalQty,
        freeQty,
        paidQty,
        refundQty,
        paidAmount: Number(paidAmount.toFixed(2)),
        refundAmount: Number(refundAmount.toFixed(2)),
        itemCount,
        categories: sortCategoriesQrFirst([...catSet]),
        mpRecord: mp,
      };
    });

    const rank = { '待生产': 1, '生产中': 2, '已发货': 3, '已签收': 4, '已完成': 5, '已取消': 6 };
    const opsBatches = batches.filter(b => b.status !== '待下单' && b.status !== '待支付' && b.status !== '待确认');
    opsBatches.sort((a, b) => {
      const ra = rank[a.status] || 9, rb = rank[b.status] || 9;
      if (ra !== rb) return ra - rb;
      return String(b.sortTime || '').localeCompare(String(a.sortTime || ''));
    });
    return opsBatches;
  }

  function academicYearSelectHtml(scope, f, includeAll = false) {
    const cur = includeAll ? (f.academicYear ?? '') : (f.academicYear || D.DEFAULT_ACADEMIC_YEAR);
    return `<div class="f-item"><label>办理学年</label>
      <select class="sel" data-f-scope="${scope}" data-f-key="academicYear" style="width:132px">
        ${includeAll ? `<option value="" ${cur === '' ? 'selected' : ''}>全部学年</option>` : ''}
        ${D.ACADEMIC_YEARS.map(yr => `<option value="${esc(yr)}" ${cur === yr ? 'selected' : ''}>${esc(yr)}</option>`).join('')}
      </select>
    </div>`;
  }

  function regionSelectorsHtml(scope, f) {
    const provs = Object.keys(D.REGIONS);
    const cities = f.prov && D.REGIONS[f.prov] ? Object.keys(D.REGIONS[f.prov]) : [];
    const dists = f.prov && f.city && D.REGIONS[f.prov]?.[f.city] ? D.REGIONS[f.prov][f.city] : [];
    return `<div class="f-item"><label>所在区域</label>
      <select class="sel" data-f-scope="${scope}" data-f-key="prov" style="width:98px"><option value="">省份</option>${provs.map(p => `<option value="${esc(p)}" ${f.prov === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
      <select class="sel" data-f-scope="${scope}" data-f-key="city" style="width:98px" ${!f.prov ? 'disabled' : ''}><option value="">城市</option>${cities.map(c => `<option value="${esc(c)}" ${f.city === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select class="sel" data-f-scope="${scope}" data-f-key="dist" style="width:98px" ${!f.city ? 'disabled' : ''}><option value="">区县</option>${dists.map(d => `<option value="${esc(d)}" ${f.dist === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
    </div>`;
  }

  function agentOptionsHtml(selected) {
    return `<option value="">全部代理商</option>` + BIZ.wallets.map(w => `<option value="${esc(w.agentId)}" ${selected === w.agentId ? 'selected' : ''}>${esc(w.agentName)}</option>`).join('');
  }

  function dateRangeHtml(scope, f, label = '下单时间') {
    return `<div class="f-item"><label>${esc(label)}</label>
      <div class="date-range-box">
        <input type="date" data-f-scope="${scope}" data-f-key="d1" value="${esc(f.d1 || '')}" ${f.d2 ? `max="${esc(f.d2)}"` : ''} placeholder="开始日期">
        <span style="color:var(--color-text-muted)">至</span>
        <input type="date" data-f-scope="${scope}" data-f-key="d2" value="${esc(f.d2 || '')}" ${f.d1 ? `min="${esc(f.d1)}"` : ''} placeholder="结束日期">
      </div>
    </div>`;
  }

  function matchDateRange(timeStr, d1, d2) {
    if (!d1 && !d2) return true;
    if (!timeStr || timeStr === '--') return false;
    const dayPart = String(timeStr).slice(0, 10);
    if (d1 && dayPart < d1) return false;
    if (d2 && dayPart > d2) return false;
    return true;
  }

  function permBtnHtml(label, actStr, permId, danger = false) {
    const allowed = D.hasOpsPerm(permId);
    if (!allowed) {
      return `<button type="button" class="lk${danger ? ' danger' : ''}" style="opacity:.42;cursor:not-allowed" data-act="noPermTip:${esc(label)}" data-tip="当前角色暂无「${esc(label)}」权限">${esc(label)}</button>`;
    }
    return `<button type="button" class="lk${danger ? ' danger' : ''}" data-act="${esc(actStr)}">${esc(label)}</button>`;
  }

  function hasConfirmProdPerm() {
    return D.hasOpsPerm('德育点评卡/办理统计/确认生产') || D.hasOpsPerm('德育点评卡/办理统计/提交生产') || D.hasOpsPerm('德育点评卡/办理统计/支付并生产');
  }

  function batchRowActions(b) {
    const viewBtn = `<button type="button" class="lk" data-act="viewBatch:${esc(b.mpNo)}">查看</button>`;
    if (b.status === '待生产') {
      const actLabel = b.mode === '代理' ? '支付并生产' : '确认生产';
      const btn = hasConfirmProdPerm()
        ? `<button type="button" class="lk" data-act="submitProdModal:${esc(b.mpNo)}">${actLabel}</button>`
        : `<button type="button" class="lk" style="opacity:.42;cursor:not-allowed" data-act="noPermTip:${actLabel}" data-tip="当前角色暂无「${actLabel}」权限">${actLabel}</button>`;
      return `${viewBtn}${btn}`;
    }
    if (b.status === '生产中') {
      return `${permBtnHtml('明细导出', `exportPkg:${b.mpNo}`, '德育点评卡/办理统计/明细导出')}${permBtnHtml('发货', `shipModal:${b.mpNo}`, '德育点评卡/办理统计/发货')}${viewBtn}`;
    }
    if (b.status === '已发货') {
      return `${permBtnHtml('明细导出', `exportPkg:${b.mpNo}`, '德育点评卡/办理统计/明细导出')}${viewBtn}`;
    }
    if (b.status === '已签收' || b.status === '已完成') {
      return `${permBtnHtml('明细导出', `exportPkg:${b.mpNo}`, '德育点评卡/办理统计/明细导出')}${viewBtn}`;
    }
    return viewBtn;
  }

  function renderStatPage() {
    const batches = buildMpBatches();
    if (UI.statTab === 'waitOrder') UI.statTab = 'waitProd';
    const counts = {
      all: batches.length,
      waitProd: batches.filter(b => b.status === '待生产').length,
      prod: batches.filter(b => b.status === '生产中').length,
      ship: batches.filter(b => b.status === '已发货').length,
      signed: batches.filter(b => b.status === '已签收').length,
      done: batches.filter(b => b.status === '已完成').length,
    };

    const tabs = [
      ['sum', '办理汇总', null],
      ['all', '全部订单', counts.all],
      ['waitProd', '待生产', counts.waitProd],
      ['prod', '生产中', counts.prod],
      ['ship', '已发货', counts.ship],
      ['signed', '已签收', counts.signed],
      ['done', '已完成', counts.done],
    ];

    let cardHtml = '';
    if (UI.statTab === 'sum') {
      const scope = 'stat_sum', f = getF(scope), a = getA(scope);
      const curYr = a.academicYear || D.DEFAULT_ACADEMIC_YEAR;
      const schoolMap = {};
      BIZ.orders.forEach(o => {
        if (o.excludedFromStats) return;
        if (orderAcademicYear(o) !== curYr) return;
        const m = calcOrderMetrics(o);
        const s = schoolMap[o.schoolId] || (schoolMap[o.schoolId] = {
          schoolId: o.schoolId,
          schoolName: o.schoolName,
          province: o.province, city: o.city, district: o.district,
          region: `${o.province}${o.city}${o.district}`,
          mode: o.mode,
          agentId: o.agentId || '',
          agentName: o.agentName || '--',
          rfidQty: 0, qrQty: 0, totalQty: 0, freeQty: 0, paidQty: 0, paidAmount: 0, refundQty: 0, refundAmount: 0,
        });
        s.rfidQty += m.rfidQty;
        s.qrQty += m.qrQty;
        s.totalQty += m.totalQty;
        s.freeQty += m.freeQty;
        s.paidQty += m.paidQty;
        s.paidAmount = Number((s.paidAmount + m.paidAmount).toFixed(2));
        s.refundQty += m.refundQty;
        s.refundAmount = Number((s.refundAmount + m.refundAmount).toFixed(2));
      });
      const rows = Object.values(schoolMap).filter(r =>
        (!a.prov || r.province === a.prov) &&
        (!a.city || r.city === a.city) &&
        (!a.dist || r.district === a.dist) &&
        (!a.school || r.schoolName.includes(a.school.trim())) &&
        (!a.mode || r.mode === a.mode) &&
        (!a.agentId || r.agentId === a.agentId)
      );
      const sum = rows.reduce((acc, r) => ({
        rfid: acc.rfid + r.rfidQty, qr: acc.qr + r.qrQty, total: acc.total + r.totalQty,
        free: acc.free + r.freeQty, paid: acc.paid + r.paidQty, paidAmt: acc.paidAmt + r.paidAmount,
        ref: acc.ref + r.refundQty, refAmt: acc.refAmt + r.refundAmount,
      }), { rfid: 0, qr: 0, total: 0, free: 0, paid: 0, paidAmt: 0, ref: 0, refAmt: 0 });

      const pg = atPaginate(rows, scope, '条', 10);
      cardHtml = `
        <div class="card flush">
          <div class="filter-bar">
            ${academicYearSelectHtml(scope, f, false)}
            ${regionSelectorsHtml(scope, f)}
            <div class="f-item"><label>学校名称</label><input class="ipt" style="width:144px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="请输入学校名称"></div>
            <div class="f-item"><label>运营模式</label><select class="sel" data-f-scope="${scope}" data-f-key="mode"><option value="">全部</option><option value="直营" ${f.mode === '直营' ? 'selected' : ''}>直营</option><option value="代理" ${f.mode === '代理' ? 'selected' : ''}>代理</option></select></div>
            <div class="f-item"><label>代理商</label><select class="sel" style="width:176px" data-f-scope="${scope}" data-f-key="agentId" ${f.mode === '直营' ? 'disabled' : ''}>${agentOptionsHtml(f.agentId)}</select></div>
            <div class="f-actions">
              <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
              <button type="button" class="btn" data-act="reset:${scope}">重置</button>
            </div>
          </div>
          <div class="sum-strip">
            <span>办理学年：<b>${esc(curYr)}</b></span>
            <span>学校数：<b>${rows.length}</b></span>
            <span>二维码点评卡：<b>${fmtNum(sum.qr)}</b> 张</span>
            <span>RFID点评卡：<b>${fmtNum(sum.rfid)}</b> 张</span>
            <span>办理张数：<b class="hl">${fmtNum(sum.total)}</b> 张</span>
            <span>付费金额：<b>${fmtMoney(sum.paidAmt)}</b></span>
            <span>退款张数：<b>${fmtNum(sum.ref)}</b> 张</span>
            <span>退款金额：<b>${fmtMoney(sum.refAmt)}</b></span>
            <span style="margin-left:auto"><button type="button" class="btn sm" data-act="exportStatXlsx">${EXPORT_BTN_LABEL}</button></span>
          </div>
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>所在区域</th><th>学校名称</th><th>所属代理商</th><th>办理张数</th><th class="amt">付费金额</th><th>退款张数</th><th class="amt">退款金额</th><th>操作</th></tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(r => `<tr>
                  <td>${esc(r.region)}</td>
                  <td>${modeSchoolCell(r.mode, r.schoolName, r.mode === '代理' ? r.agentName : '')}</td>
                  <td>${esc(r.mode === '直营' ? '--' : r.agentName)}</td>
                  <td><b>${fmtNum(r.totalQty)}</b></td>
                  <td class="amt">${r.mode === '直营' ? '¥0.00' : fmtMoney(r.paidAmount)}</td>
                  <td>${fmtNum(r.refundQty)}</td>
                  <td class="amt">${r.mode === '直营' ? '¥0.00' : fmtMoney(r.refundAmount)}</td>
                  <td><button type="button" class="lk" data-act="jumpSchoolOrders:${esc(r.schoolName)}">办理详情</button></td>
                </tr>`).join('') : `<tr><td colspan="8" style="text-align:center;color:var(--color-text-muted);padding:36px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    } else if (UI.statTab === 'all') {
      const scope = 'stat_all', f = getF(scope), a = getA(scope);
      const kwNo = (a.batchNo || '').trim().toLowerCase();
      const filtered = batches.filter(b =>
        (!a.prov || b.province === a.prov) &&
        (!a.city || b.city === a.city) &&
        (!a.dist || b.district === a.dist) &&
        (!a.school || b.schoolName.includes(a.school.trim())) &&
        (!a.category || b.categories.includes(dispCat(a.category))) &&
        (!kwNo || b.mpNo.toLowerCase().includes(kwNo) || (b.mcNo || '').toLowerCase().includes(kwNo)) &&
        (!a.status || b.status === a.status) &&
        (!a.mode || b.mode === a.mode) &&
        (!a.agentId || b.agentId === a.agentId) &&
        matchDateRange(b.sortTime, a.d1, a.d2)
      );
      const sum = filtered.reduce((acc, r) => ({
        rfid: acc.rfid + r.rfidQty, qr: acc.qr + r.qrQty, total: acc.total + r.totalQty,
        free: acc.free + r.freeQty, paid: acc.paid + r.paidQty, paidAmt: acc.paidAmt + r.paidAmount,
        ref: acc.ref + r.refundQty, refAmt: acc.refAmt + r.refundAmount,
      }), { rfid: 0, qr: 0, total: 0, free: 0, paid: 0, paidAmt: 0, ref: 0, refAmt: 0 });
      const pg = atPaginate(filtered, scope, '条', 10);
      cardHtml = `
        <div class="card flush">
          <div class="filter-bar">
            ${regionSelectorsHtml(scope, f)}
            <div class="f-item"><label>学校名称</label><input class="ipt" style="width:136px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="请输入学校名称"></div>
            <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="二维码点评卡" ${dispCat(f.category) === '二维码点评卡' ? 'selected' : ''}>二维码点评卡</option><option value="RFID点评卡" ${dispCat(f.category) === 'RFID点评卡' ? 'selected' : ''}>RFID点评卡</option></select></div>
            <div class="f-item"><label>订单批次号</label><input class="ipt" style="width:164px" data-f-scope="${scope}" data-f-key="batchNo" value="${esc(f.batchNo || '')}" placeholder="请输入订单批次号"></div>
            <div class="f-item"><label>状态</label><select class="sel" data-f-scope="${scope}" data-f-key="status"><option value="">全部状态</option>${['待生产', '生产中', '已发货', '已签收', '已完成', '已取消'].map(s => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
            <div class="f-item"><label>运营模式</label><select class="sel" data-f-scope="${scope}" data-f-key="mode"><option value="">全部</option><option value="直营" ${f.mode === '直营' ? 'selected' : ''}>直营</option><option value="代理" ${f.mode === '代理' ? 'selected' : ''}>代理</option></select></div>
            <div class="f-item"><label>代理商</label><select class="sel" style="width:170px" data-f-scope="${scope}" data-f-key="agentId" ${f.mode === '直营' ? 'disabled' : ''}>${agentOptionsHtml(f.agentId)}</select></div>
            ${dateRangeHtml(scope, f, '确认生产时间')}
            <div class="f-actions">
              <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
              <button type="button" class="btn" data-act="reset:${scope}">重置</button>
            </div>
          </div>
          <div class="sum-strip">
            <span>批次总数：<b>${filtered.length}</b></span>
            <span>二维码点评卡：<b>${fmtNum(sum.qr)}</b> 张</span>
            <span>RFID点评卡：<b>${fmtNum(sum.rfid)}</b> 张</span>
            <span>办理张数：<b class="hl">${fmtNum(sum.total)}</b> 张</span>
            <span>付费金额：<b>${fmtMoney(sum.paidAmt)}</b></span>
            <span>退款张数：<b>${fmtNum(sum.ref)}</b> 张</span>
            <span>退款金额：<b>${fmtMoney(sum.refAmt)}</b></span>
            <span style="margin-left:auto"><button type="button" class="btn sm" data-act="exportStatXlsx">${EXPORT_BTN_LABEL}</button></span>
          </div>
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>订单批次号</th><th>状态</th><th>所在区域</th><th>学校名称</th><th>所属代理商</th><th>产品类别</th><th>类型总数</th><th>办理张数</th><th class="amt">付费金额</th><th>退款张数</th><th class="amt">退款金额</th><th>确认生产时间</th><th>操作</th></tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(b => `<tr>
                  <td>${b.mcNo ? `<span class="mono">${esc(b.mcNo)}</span>` : '--'}</td>
                  <td>${statusTag(b.status)}</td>
                  <td>${esc(b.region)}</td>
                  <td>${modeSchoolCell(b.mode, b.schoolName, b.agentName)}</td>
                  <td>${esc(b.mode === '直营' ? '--' : (b.agentName || '--'))}</td>
                  <td>${esc(b.categories.join('、') || '--')}</td>
                  <td>${b.itemCount} 款</td>
                  <td><b>${fmtNum(b.totalQty)}</b></td>
                  <td class="amt">${b.mode === '直营' ? '¥0.00' : fmtMoney(b.paidAmount)}</td>
                  <td>${fmtNum(b.refundQty)}</td>
                  <td class="amt">${b.mode === '直营' ? '¥0.00' : fmtMoney(b.refundAmount)}</td>
                  <td>${esc(b.confirmTime || '--')}</td>
                  <td>${batchRowActions(b)}</td>
                </tr>`).join('') : `<tr><td colspan="13" style="text-align:center;color:var(--color-text-muted);padding:36px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    } else {
      const statusMap = {
        waitProd: '待生产',
        prod: '生产中',
        ship: '已发货',
        signed: '已签收',
        done: '已完成',
      };
      const targetSt = statusMap[UI.statTab] || '待生产';
      const hasMc = ['prod', 'ship', 'signed', 'done'].includes(UI.statTab);
      const scope = 'stat_' + UI.statTab, f = getF(scope), a = getA(scope);
      const kwNo = (a.batchNo || '').trim().toLowerCase();
      const timeGetter = b => (b.confirmTime || b.sortTime);
      const timeColLabel = '确认生产时间';

      const filtered = batches.filter(b =>
        b.status === targetSt &&
        (!a.prov || b.province === a.prov) &&
        (!a.city || b.city === a.city) &&
        (!a.dist || b.district === a.dist) &&
        (!a.school || b.schoolName.includes(a.school.trim())) &&
        (!a.category || b.categories.includes(dispCat(a.category))) &&
        (!kwNo || (b.mcNo || '').toLowerCase().includes(kwNo)) &&
        (!a.mode || b.mode === a.mode) &&
        (!a.agentId || b.agentId === a.agentId) &&
        (!hasMc || matchDateRange(timeGetter(b), a.d1, a.d2))
      );
      const pg = atPaginate(filtered, scope, '条', 10);

      cardHtml = `
        <div class="card flush">
          <div class="filter-bar">
            ${regionSelectorsHtml(scope, f)}
            <div class="f-item"><label>学校名称</label><input class="ipt" style="width:140px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="请输入学校名称"></div>
            <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="二维码点评卡" ${dispCat(f.category) === '二维码点评卡' ? 'selected' : ''}>二维码点评卡</option><option value="RFID点评卡" ${dispCat(f.category) === 'RFID点评卡' ? 'selected' : ''}>RFID点评卡</option></select></div>
            ${hasMc ? `<div class="f-item"><label>订单批次号</label><input class="ipt" style="width:168px" data-f-scope="${scope}" data-f-key="batchNo" value="${esc(f.batchNo || '')}" placeholder="请输入订单批次号"></div>` : ''}
            <div class="f-item"><label>运营模式</label><select class="sel" data-f-scope="${scope}" data-f-key="mode"><option value="">全部</option><option value="直营" ${f.mode === '直营' ? 'selected' : ''}>直营</option><option value="代理" ${f.mode === '代理' ? 'selected' : ''}>代理</option></select></div>
            <div class="f-item"><label>代理商</label><select class="sel" style="width:172px" data-f-scope="${scope}" data-f-key="agentId" ${f.mode === '直营' ? 'disabled' : ''}>${agentOptionsHtml(f.agentId)}</select></div>
            ${hasMc ? dateRangeHtml(scope, f, timeColLabel) : ''}
            <div class="f-actions">
              <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
              <button type="button" class="btn" data-act="reset:${scope}">重置</button>
            </div>
          </div>
          <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:10px 16px;border-bottom:1px solid var(--color-divider);background:#fafbfe">
            <button type="button" class="btn sm" data-act="exportStatXlsx">${EXPORT_BTN_LABEL}</button>
          </div>
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr>
                ${hasMc ? '<th>订单批次号</th>' : ''}
                <th>所在区域</th>
                <th>学校名称</th>
                <th>所属代理商</th>
                ${hasMc ? `<th>${esc(timeColLabel)}</th>` : ''}
                <th>类型总数</th>
                <th>办理张数</th>
                <th class="amt">付费金额</th>
                ${hasMc ? '<th>退款张数</th><th class="amt">退款金额</th>' : ''}
                <th>操作</th>
              </tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(b => `<tr>
                  ${hasMc ? `<td><span class="mono">${esc(b.mcNo)}</span></td>` : ''}
                  <td>${esc(b.region)}</td>
                  <td>${modeSchoolCell(b.mode, b.schoolName, b.agentName)}</td>
                  <td>${esc(b.mode === '直营' ? '--' : (b.agentName || '--'))}</td>
                  ${hasMc ? `<td>${esc(timeGetter(b) || '--')}</td>` : ''}
                  <td>${b.orderCount} 款</td>
                  <td><b>${fmtNum(b.totalQty)}</b></td>
                  <td class="amt">${b.mode === '直营' ? '¥0.00' : fmtMoney(b.paidAmount)}</td>
                  ${hasMc ? `<td>${fmtNum(b.refundQty)}</td><td class="amt">${b.mode === '直营' ? '¥0.00' : fmtMoney(b.refundAmount)}</td>` : ''}
                  <td>${batchRowActions(b)}</td>
                </tr>`).join('') : `<tr><td colspan="${hasMc ? 11 : 7}" style="text-align:center;color:var(--color-text-muted);padding:36px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    }

    return `
      <div class="page-head">
        <div><h1>办理统计</h1></div>
      </div>
      <div class="ptabs">
        ${tabs.map(([k, label, cnt]) => `<button type="button" class="${UI.statTab === k ? 'on' : ''}" data-act="statTab:${k}">${esc(label)}${cnt !== null ? `<span class="n">${cnt}</span>` : ''}</button>`).join('')}
      </div>
      ${cardHtml}
    `;
  }

  /* =========================================================================
   * 页面 2：德育点评卡 -> 办理明细（6 态 KPI + 单条 DK 取消/退款 + 详情子页）
   * ========================================================================= */
  function renderOrderDetailSubpage(o) {
    const m = calcOrderMetrics(o);
    const pendingAudits = (BIZ.refundAudits || []).filter(a => a.orderNo === o.orderNo && a.status === '待审核');
    const allAudits = (BIZ.refundAudits || []).filter(a => a.orderNo === o.orderNo);
    const linkedRefunds = (BIZ.refunds || []).filter(r => r.orderNo === o.orderNo);
    const canFullCancel = canCancelOrder(o);
    const canPartRefund = canRefundOrder(o);

    const styleQtyMap = new Map();
    (o.items || []).forEach(it => {
      const k = dispCat(it.modelName || it.category || '德育点评卡');
      styleQtyMap.set(k, (styleQtyMap.get(k) || 0) + Number(it.freeQty || 0) + Number(it.paidQty || 0));
    });
    const styleSummary = [...styleQtyMap.entries()].map(([name, qty]) => `${name} × ${fmtNum(qty)} 张`).join('、');
    const grossAmt = o.mode === '直营'
      ? 0
      : Number((o.items || []).reduce((s, it) => s + (Number(it.freeQty || 0) + Number(it.paidQty || 0)) * Number(it.unitPrice || 0), 0).toFixed(2));
    const unitSnapshotText = o.mode === '直营'
      ? '¥0.00（直营项目）'
      : [...new Map((o.items || []).map(it => [dispCat(it.category), `${dispCat(it.category)} ${fmtMoney(it.unitPrice)} / 张`])).values()].join(' · ');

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

    const linkedRefundsHtml = linkedRefunds.length
      ? linkedRefunds.map(r => `<span style="display:inline-flex;align-items:center;margin-right:10px"><button type="button" class="act" data-act="openRefundDrawer:${esc(r.refundNo)}"><span class="mono">${esc(r.refundNo)}</span></button>${copyBtnHtml(r.refundNo)}</span>`).join('')
      : '--';

    const basicCardHtml = `
      <div class="card">
        <div class="sec-t">基本信息</div>
        ${kvRow('办理记录编号', `<span class="mono">${esc(o.orderNo)}</span>${copyBtnHtml(o.orderNo)}`)}
        ${kvRow('学校', `${esc(o.schoolName)} ${modeBadgeHtml(o.mode, o.agentName)}`)}
        ${o.mode === '代理' ? kvRow('所属代理商', esc(o.agentName || '—')) : ''}
        ${kvRow('款式 / 数量', `${esc(styleSummary || '—')}（共 ${fmtNum(m.totalQty)} 张${m.refundQty > 0 ? `，已退 ${fmtNum(m.refundQty)} 张，有效 ${fmtNum(m.remainQty)} 张` : ''}）`)}
        ${kvRow('关联退款单', linkedRefundsHtml)}
        ${kvRow('点评卡版式文件', `<button type="button" class="act" data-act="downloadOrderVector:${esc(o.orderNo)}">下载 PDF</button>`)}
        ${kvRow('记录状态', statusTag(o.status))}
        ${(o.batchNo || o.trackingNo || o.shipAddress) ? `
          <div class="sec-t">生产与收货物流</div>
          ${kvRow('订单批次号', o.batchNo ? `<span class="mono">${esc(o.batchNo)}</span>${copyBtnHtml(o.batchNo)}` : '—')}
          ${kvRow('确认生产时间', esc(o.confirmTime || '—'))}
          ${o.shipAddress ? kvRow('收货信息', `${o.shipTarget === 'AGENT' ? '【代理商地址】' : '【学校地址】'}${esc(o.shipReceiver)} ${esc(o.shipPhone)} · ${esc(o.shipAddress)}`) : ''}
          ${kvRow('物流单号', o.trackingNo ? `<span class="mono">${esc(o.trackingNo)}</span>${copyBtnHtml(o.trackingNo)}（${esc(o.carrier || '顺丰速运')}）` : '—')}
          ${kvRow('发货时间', esc(o.shipTime || '—'))}
          ${kvRow('签收时间', esc(o.recvTime || (o.shipTime ? '运输中' : '—')))}
        ` : ''}
        ${(o.status === '已取消' || o.cancelTime || o.cancelReason || linkedRefunds.length > 0) ? `
          <div class="sec-t">取消 / 退款信息</div>
          ${kvRow('取消 / 退款时间', esc(o.cancelTime || linkedRefunds[0]?.createdAt || '—'))}
          ${kvRow('操作来源', o.cancelActor === 'SCHOOL' ? '学校取消' : o.cancelActor === 'AGENT' ? '代理商取消' : '运营售后处理')}
          ${kvRow('操作人', esc(o.cancelOperator || linkedRefunds[0]?.operator || '—'))}
          ${kvRow('关联退款单号', linkedRefundsHtml)}
          ${kvRow('取消 / 退款原因', esc(o.cancelReason || linkedRefunds[0]?.reason || '—'))}
        ` : ''}
      </div>
    `;

    const amountCardHtml = `
      <div class="card">
        <div class="sec-t">结算金额</div>
        ${kvRow('渠道单价', esc(unitSnapshotText))}
        ${kvRow('办理张数', `${fmtNum(m.totalQty)} 张${m.refundQty > 0 ? `（已退 ${fmtNum(m.refundQty)} 张，有效 ${fmtNum(m.remainQty)} 张）` : ''}`)}
        ${o.mode === '代理' ? kvRow('商品总价', fmtMoney(grossAmt)) : ''}
        ${kvRow(o.status === '待生产' && o.mode === '代理' && !o.payTime && !o.walletTxNo ? '应付金额' : '实付金额', `${fmtMoney(o.status === '待生产' && o.mode === '代理' && !o.payTime && !o.walletTxNo ? m.paidAmount : m.netPaidAmount)}${o.status === '待生产' && o.mode === '代理' && !o.payTime && !o.walletTxNo ? '<span class="sub2" style="display:inline;margin-left:6px">待支付并生产</span>' : (o.mode === '代理' && o.walletTxNo ? `<span class="sub2" style="display:inline;margin-left:6px">钱包流水 <span class="mono">${esc(o.walletTxNo)}</span></span>` : '')}`)}
        ${m.refundAmount > 0 ? kvRow('已退款金额', `${fmtMoney(m.refundAmount)}<span class="sub2" style="display:inline;margin-left:6px">已退 ${fmtNum(m.refundQty)} 张 · 退回代理商钱包</span>`) : ''}
      </div>
    `;

    const customItemsCardHtml = `
      <div class="card">
        <div class="sec-t">点评卡明细 <span class="sub">共 ${(o.items || []).length} 款</span></div>
        <div class="at-tbl-scroll">
          <table class="sub-table">
            <thead><tr><th>产品类别</th><th>产品款式</th><th>点评卡名称</th><th>指标维度</th><th>指定点评项</th><th>点评面值</th><th>办理张数</th><th>已退张数</th></tr></thead>
            <tbody>
              ${(o.items || []).map(it => `<tr>
                <td>${esc(dispCat(it.category))}</td>
                <td>${esc(dispCat(it.modelName))}</td>
                <td><b>${esc(dispCat(it.cardName))}</b></td>
                <td>${esc(it.dimension)}</td>
                <td>${esc(dispEvalItem(it.evalItem))}</td>
                <td><span class="tag tag-green">+${it.growthScore}</span></td>
                <td><b>${fmtNum(Number(it.paidQty || 0) + Number(it.freeQty || 0))}</b></td>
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
          <span>点评卡卡号与二维码明细</span>
          <span class="sub">共 ${fmtNum(allCards.length)} 张 · 号段 <span class="mono">${esc(firstCardNo)}</span> ～ <span class="mono">${esc(lastCardNo)}</span></span>
        </div>
        <div class="at-filter-bar" style="padding:8px 0 10px">
          <input class="at-search" id="od-card-kw" style="min-width:200px" value="${esc(cf.kw || '')}" placeholder="搜索点评卡卡号 / 点评卡名称">
          <select id="od-card-st">
            <option value="">全部卡片状态</option>
            ${['待使用', '已使用', '已停用', '售前退单销毁'].map(s => `<option value="${s}" ${cf.st === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
          ${(cf.kw || cf.cat || cf.st) ? `<button type="button" class="act" data-act="resetOrderCardFilter">清除筛选</button>` : ''}
        </div>
        <div style="display:flex;align-items:center;justify-content:flex-start;margin-bottom:10px">
          <button type="button" class="btn sm" data-act="exportOrderCardsXlsx:${esc(o.orderNo)}">导出本单卡号与二维码</button>
        </div>
        <div class="at-tbl-scroll">
          <table class="sub-table">
            <thead><tr><th>序号</th><th>点评卡名称</th><th>款式</th><th>点评卡卡号</th><th>二维码</th><th>卡片状态</th></tr></thead>
            <tbody>
              ${cardSlice.length ? cardSlice.map(c => `<tr>
                <td>${c.seq}</td>
                <td>${esc(c.cardName)} <span style="color:var(--color-text-muted)">(+${c.growthScore})</span></td>
                <td>${esc(c.category)}</td>
                <td><span class="mono">${esc(c.cardNo)}</span>${copyBtnHtml(c.cardNo)}</td>
                <td>${c.status === '售前退单销毁' ? `<span class="lk act-off" data-tip="售前退单销毁卡号不支持查看二维码">查看二维码</span>` : `<button type="button" class="act" data-act="previewCardQr:${esc(o.orderNo)}:${c.seq}">查看二维码</button>`}</td>
                <td>${statusTag(c.status)}</td>
              </tr>`).join('') : `<tr><td colspan="6" class="empty" style="padding:24px;text-align:center;color:var(--color-text-muted)">暂无对应数据</td></tr>`}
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
    if (o.trackingNo && ['已发货', '已签收', '已完成'].includes(o.status)) {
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
          ${kvRow('物流状态', ['已签收', '已完成'].includes(o.status) ? '<span class="tag tag-green">已签收</span>' : '<span class="tag tag-blue">运输中</span>')}
          <div class="tl" style="margin-top:14px">
            ${tracks.map(tk => `<div class="tl-item ${tk.cls || ''}">
              <div class="t1">${esc(tk.stage)}<span class="ts">${esc(tk.ts)}</span></div>
              <div class="t2">${esc(tk.desc)}</div>
            </div>`).join('')}
          </div>
        </div>
      `;
    }

    const refundsSideCardHtml = linkedRefunds.length ? `
      <div class="card">
        <div class="sec-t">关联退款单</div>
        ${linkedRefunds.map(r => kvRow(
          '',
          `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            ${statusTag(r.status === '已退款' ? '退款成功' : (r.status || '退款成功'))}
            <button type="button" class="act" data-act="openRefundDrawer:${esc(r.refundNo)}"><span class="mono">${esc(r.refundNo)}</span></button>${copyBtnHtml(r.refundNo)}
          </div>
          <div class="sub2">${esc(D.normalizeRefundType(r.refundType))} · <span class="amt">${fmtMoney(r.refundAmount)}</span> · ${fmtNum(r.refundQty)} 张 · ${esc((r.createdAt || '').slice(0, 16))}</div>`
        ).replace('<span class="k"></span>', '')).join('')}
      </div>
    ` : '';

    const auditsCardHtml = allAudits.length ? `
      <div class="card">
        <div class="sec-t">退款申请</div>
        ${allAudits.map(a => kvRow(
          '',
          `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            ${statusTag(a.status)}
            <button type="button" class="act" data-act="openAuditDrawer:${esc(a.auditNo)}:${a.status === '待审核' ? 'audit' : 'view'}"><span class="mono">${esc(a.auditNo)}</span></button>
          </div>
          <div class="sub2"><span class="amt">${fmtMoney(a.refundAmount)}</span> · ${fmtNum(a.applyQty)} 张 · ${esc((a.applyTime || '').slice(0, 16))}</div>`
        ).replace('<span class="k"></span>', '')).join('')}
      </div>
    ` : '';

    const topActionsHtml = [
      ...pendingAudits.map(a => `<button type="button" class="btn pri" data-act="openAuditDrawer:${esc(a.auditNo)}:audit">审核退款申请</button>`),
      canPartRefund && D.hasOpsPerm('德育点评卡/办理明细/退款') ? `<button type="button" class="btn pri" data-act="opsRefundOrder:${esc(o.orderNo)}">直接退款</button>` : '',
      canFullCancel && D.hasOpsPerm('德育点评卡/办理明细/取消办理') ? `<button type="button" class="btn danger" data-act="opsCancelOrder:${esc(o.orderNo)}">取消办理</button>` : '',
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
            ${modeBadgeHtml(o.mode, o.agentName)}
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
          ${refundsSideCardHtml}
          ${auditsCardHtml}
        </div>
      </div>
    `;
  }

  function getFilteredOpsOrders() {
    const scope = 'mc_order', a = getA(scope);
    const opsOrders = (BIZ.orders || []).filter(o => o && o.status !== '待下单' && o.status !== '待支付' && o.status !== '待确认');
    const baseWithoutStatus = [...opsOrders]
      .sort((x, y) => String(y.submitTime || '').localeCompare(String(x.submitTime || '')))
      .filter(o => {
        const m = calcOrderMetrics(o);
        const cardNames = (o.items || []).map(i => i.cardName).join(' ');
        const kw = (a.kw || '').trim().toLowerCase();
        const schKw = (a.school || '').trim();
        return (!a.academicYear || orderAcademicYear(o) === a.academicYear) &&
          (!schKw || o.schoolName.includes(schKw)) &&
          (!kw || o.orderNo.toLowerCase().includes(kw) || (o.mpNo || '').toLowerCase().includes(kw) || o.schoolName.toLowerCase().includes(kw) || (o.batchNo || '').toLowerCase().includes(kw) || cardNames.toLowerCase().includes(kw)) &&
          (!a.category || m.categories.includes(dispCat(a.category))) &&
          (!a.mode || o.mode === a.mode) &&
          (!a.agentId || o.agentId === a.agentId) &&
          matchDateRange(o.submitTime, a.d1, a.d2);
      });

    const activeSt = UI.orderKpi || a.status || '';
    const list = baseWithoutStatus.filter(o => {
      if (!activeSt) return true;
      return o.status === activeSt;
    });
    return { opsOrders, baseWithoutStatus, list };
  }

  function renderOrdersPage() {
    if (UI.orderDetailNo) {
      const targetOrder = BIZ.orders.find(x => x.orderNo === UI.orderDetailNo);
      if (targetOrder) return renderOrderDetailSubpage(targetOrder);
      UI.orderDetailNo = '';
    }

    const scope = 'mc_order', f = getF(scope);
    const { opsOrders, baseWithoutStatus, list } = getFilteredOpsOrders();

    const kpiDefs = [
      { f: '待生产', label: '待生产', ic: 'c3', color: '#fa8c16', sub: '待按批确认生产' },
      { f: '生产中', label: '生产中', ic: 'c1', color: 'var(--color-primary)', sub: '已生成订单批次制卡中' },
      { f: '已发货', label: '已发货', ic: 'c5', color: '#722ed1', sub: '批次已寄出 · 待学校签收' },
      { f: '已签收', label: '已签收', ic: 'c6', color: '#13c2c2', sub: '物流已签收 · 满7日同时间自动完成' },
      { f: '已完成', label: '已完成', ic: 'c2', color: '#52c41a', sub: '已签收满7日自动完成 / 生产后退单' },
      { f: '已取消', label: '已取消', ic: 'c0', color: 'var(--color-text-muted)', sub: '待生产阶段整单取消' },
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
      </div>
      <div class="kpi-bar-hd"><span>全部办理记录 <b style="font-variant-numeric:tabular-nums">${opsOrders.length}</b> 单</span><span class="hint">点击卡片筛选，再点取消</span></div>
      <div class="kpi-bar cols-6">${kpiBarHtml}</div>
      <div class="card flush">
        <div class="filter-bar">
          <div class="f-item"><input class="ipt" style="width:225px" data-f-scope="${scope}" data-f-key="kw" value="${esc(f.kw || '')}" placeholder="办理记录编号 / 订单批次号 / 点评卡名称"></div>
          <div class="f-item"><select class="sel" data-f-scope="${scope}" data-f-key="status"><option value="">全部状态</option>${['待生产', '生产中', '已发货', '已签收', '已完成', '已取消'].map(s => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
          <div class="f-item"><input class="ipt" style="width:150px" data-f-scope="${scope}" data-f-key="school" value="${esc(f.school || '')}" placeholder="全部学校"></div>
          <div class="f-item"><select class="sel" data-f-scope="${scope}" data-f-key="mode"><option value="">全部运营模式</option><option value="直营" ${f.mode === '直营' ? 'selected' : ''}>直营</option><option value="代理" ${f.mode === '代理' ? 'selected' : ''}>代理</option></select></div>
          <div class="f-item"><select class="sel" style="width:172px" data-f-scope="${scope}" data-f-key="agentId" ${f.mode === '直营' ? 'disabled' : ''}>${agentOptionsHtml(f.agentId)}</select></div>
          ${dateRangeHtml(scope, f, '提交时间')}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
          </div>
        </div>
        <div class="at-filter-bar" style="padding:8px 16px;border-bottom:1px solid var(--color-border-light);display:flex;align-items:center;justify-content:flex-end;gap:8px">
          <button type="button" class="btn sm" data-act="exportOrdersXlsx">${EXPORT_BTN_LABEL}</button>
        </div>
        <div class="at-tbl-scroll">
          <table class="mc-tbl">
            <thead><tr><th>办理记录编号</th><th>学校名称</th><th>所属代理商</th><th>产品类别</th><th>点评卡名称</th><th>办理张数</th><th>退款张数</th><th class="amt">实付金额</th><th>订单批次号</th><th>记录状态</th><th>提交时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(o => {
                const m = calcOrderMetrics(o);
                const cardNamesText = (o.items || []).map(i => dispCat(i.cardName || '--')).join('、');
                const showRefund = canRefundOrder(o);
                const showCancel = canCancelOrder(o);
                return `<tr${o.status === '已取消' ? ' style="opacity:.7"' : ''}>
                  <td><span class="mono" style="color:var(--color-text-primary)">${esc(o.orderNo)}</span></td>
                  <td>${modeSchoolCell(o.mode, o.schoolName, o.agentName)}</td>
                  <td>${esc(o.mode === '直营' ? '--' : (o.agentName || '--'))}</td>
                  <td>${esc(m.categories.join('、'))}</td>
                  <td style="max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(cardNamesText)}">${esc(cardNamesText)}</td>
                  <td><b>${fmtNum(m.totalQty)}</b></td>
                  <td>${fmtNum(m.refundQty)}</td>
                  <td class="amt">${(o.mode === '直营' || (o.status === '待生产' && !o.payTime && !o.walletTxNo)) ? '¥0.00' : fmtMoney(m.netPaidAmount)}</td>
                  <td>${o.batchNo ? `<span class="mono">${esc(o.batchNo)}</span>` : '--'}</td>
                  <td>${statusTag(o.status)}</td>
                  <td>${esc(o.submitTime)}</td>
                  <td style="white-space:nowrap">
                    <button type="button" class="act" data-act="openOrderDetail:${esc(o.orderNo)}">详情</button>
                    ${showRefund ? permBtnHtml('退款', `opsRefundOrder:${o.orderNo}`, '德育点评卡/办理明细/退款') : ''}
                    ${showCancel ? permBtnHtml('取消', `opsCancelOrder:${o.orderNo}`, '德育点评卡/办理明细/取消办理', true) : ''}
                  </td>
                </tr>`;
              }).join('') : `<tr><td colspan="12" style="text-align:center;color:var(--color-text-muted);padding:40px 0">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 3：德育点评卡 -> 退款单（严格统一 6 种规范退款类型 + 所属代理商列）
   * ========================================================================= */
  function getFilteredRefunds(ignoreKpi = false) {
    const st = UI.rf;
    const q = (st.q || '').trim().toLowerCase();
    return [...BIZ.refunds]
      .sort((x, y) => String(y.createdAt || '').localeCompare(String(x.createdAt || '')))
      .filter(r => {
        const tpLabel = D.normalizeRefundType(r.refundType);
        if (q && !(r.refundNo + ' ' + r.orderNo + ' ' + (r.mpNo || '') + ' ' + r.schoolName + ' ' + (r.agentName || '')).toLowerCase().includes(q)) return false;
        if (st.tp && tpLabel !== st.tp) return false;
        if (st.mode && r.mode !== st.mode) return false;
        if (st.agentId && r.agentId !== st.agentId) return false;
        if (!st.agentId && st.agentKw) {
          const ak = st.agentKw.trim().toLowerCase();
          if (ak && !(r.agentName || '').toLowerCase().includes(ak)) return false;
        }
        if (!matchQuickDateWindow(st, r.createdAt)) return false;
        if (!ignoreKpi && st.kpi && tpLabel !== st.kpi) return false;
        return true;
      });
  }

  function renderRefundsPage() {
    const st = UI.rf;
    const base = getFilteredRefunds(true);
    const list = getFilteredRefunds(false);
    const sortedAgents = [...BIZ.wallets].sort((x, y) => String(x.createdAt || '').localeCompare(String(y.createdAt || '')));

    const kpiCards = [
      { f: '学校取消退款', label: '学校取消退款', ic: 'c0', color: 'var(--color-text-primary)', sub: '学校整单取消待生产记录 · 退回预充值钱包' },
      { f: '代理商取消退款', label: '代理商取消退款', ic: 'c6', color: '#13c2c2', sub: '代理商整单取消待生产记录 · 退回预充值钱包' },
      { f: '运营取消退款', label: '运营取消退款', ic: 'c3', color: '#fa8c16', sub: '运营整单取消待生产记录 · 退回预充值钱包' },
      { f: '运营全额退款', label: '运营全额退款', ic: 'c5', color: '#722ed1', sub: '运营生产后整单全额退款 · 退回预充值钱包' },
      { f: '代理商申请退款', label: '代理商申请退款', ic: 'c2', color: '#52c41a', sub: '代理商整单退款申请通过 · 退回预充值钱包' },
    ];
    const kpisHtml = kpiCards.map(k => {
      const cnt = base.filter(r => D.normalizeRefundType(r.refundType) === k.f).length;
      return `<div class="card kpi kpi-click ${st.kpi === k.f ? 'sel' : ''}" tabindex="0" data-act="rfKpi:${esc(k.f)}">
        <div class="kpi-label"><span class="kpi-ic ${k.ic}">${KPI_CIRCLE_SVG}</span>${esc(k.label)}</div>
        <div class="kpi-value" style="color:${k.color}">${cnt}<em>单</em></div>
        <div class="kpi-sub">${esc(k.sub)}</div>
      </div>`;
    }).join('');

    const tipParts = [];
    if (st.kpi) tipParts.push(st.kpi);
    if (st.tp) tipParts.push(`类型：${st.tp}`);
    if (st.mode) tipParts.push(`模式：${st.mode}`);
    if (st.agentId) tipParts.push(sortedAgents.find(a => a.agentId === st.agentId)?.agentName || st.agentKw);
    else if (st.agentKw) tipParts.push(`代理商「${st.agentKw}」`);
    if (st.q) tipParts.push(`关键词「${st.q}」`);
    const dtTxt = quickDateTipText(st);
    if (dtTxt) tipParts.push(`时间：${dtTxt}`);

    const totalRefundAmt = list.reduce((s, r) => s + Number(r.refundAmount || 0), 0);
    const totalRefundCards = list.reduce((s, r) => s + Number(r.refundQty || 0), 0);
    const pg = atPaginate(list, 'mc_refund', '单', 10);
    return `
      <div class="page-head"><div><h1>退款单</h1></div></div>
      <div class="kpi-bar-hd"><span>全部退款单 <b style="font-variant-numeric:tabular-nums">${BIZ.refunds.length}</b> 单　｜　当前筛选共 <b>${list.length}</b> 单 · 累计退款张数 <b>${fmtNum(totalRefundCards)}</b> 张 · 累计退款金额 <b>${fmtMoney(totalRefundAmt)}</b></span><span class="hint">点击卡片筛选，再点取消</span></div>
      <div class="kpi-bar cols-5">${kpisHtml}</div>
      <div class="card flush">
        <div class="at-filter-bar">
          <input class="at-search" id="rf-q-input" value="${esc(st.q || '')}" placeholder="退款单编号 / 办理记录编号 / 学校">
          <select id="rf-tp-sel">
            <option value="">全部退款类型</option>
            ${D.REFUND_TYPES_6.map(tp => `<option value="${esc(tp)}" ${st.tp === tp ? 'selected' : ''}>${esc(tp)}</option>`).join('')}
          </select>
          <select id="rf-mode-sel">
            <option value="">全部运营模式</option>
            <option value="直营" ${st.mode === '直营' ? 'selected' : ''}>直营</option>
            <option value="代理" ${st.mode === '代理' ? 'selected' : ''}>代理</option>
          </select>
          <div class="mc-combo" id="rf-agent-combo" style="width:176px">
            <input class="ipt" id="rf-agent-input" autocomplete="off" value="${esc(st.agentKw || '')}" placeholder="全部代理商" ${st.mode === '直营' ? 'disabled' : ''}>
            ${st.agentKw && st.mode !== '直营' ? `<button type="button" class="mc-combo-clear" data-act="clearRfAgentCombo" title="清除代理商筛选">×</button>` : ''}
            <button type="button" class="mc-combo-arr" data-act="toggleRfAgentCombo" aria-label="展开代理商下拉" ${st.mode === '直营' ? 'disabled' : ''}><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>
            <div class="mc-combo-dd" id="rf-agent-dd">
              ${renderAgentComboDropdownHtml(sortedAgents, st.agentKw, st.agentId).replace(/data-combo-pick=/g, 'data-rf-combo-pick=')}
            </div>
          </div>
          <select id="rf-dt-sel" title="按发起时间筛选">
            <option value="today" ${st.dt === 'today' ? 'selected' : ''}>今天</option>
            <option value="w" ${st.dt === 'w' ? 'selected' : ''}>近 7 天</option>
            <option value="m" ${st.dt === 'm' ? 'selected' : ''}>近 30 天</option>
            <option value="all" ${st.dt === 'all' ? 'selected' : ''}>全部时间</option>
            <option value="custom" ${st.dt === 'custom' ? 'selected' : ''}>自定义区间</option>
          </select>
          ${st.dt === 'custom' ? `
            <input type="date" id="rf-d1" value="${esc(st.d1 || '')}" ${st.d2 ? `max="${esc(st.d2)}"` : ''} placeholder="开始日期">
            <input type="date" id="rf-d2" value="${esc(st.d2 || '')}" ${st.d1 ? `min="${esc(st.d1)}"` : ''} placeholder="结束日期">
          ` : ''}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="queryRfFilters">查询</button>
            <button type="button" class="btn" data-act="resetRfFilters">重置</button>
          </div>
        </div>
        <div class="at-filter-bar" style="padding:8px 16px;border-top:1px solid var(--color-border-light);display:flex;align-items:center;justify-content:flex-end;gap:8px">
          <button type="button" class="btn sm" data-act="exportRefundsXlsx">${EXPORT_BTN_LABEL}</button>
        </div>
        ${tipParts.length ? `<span class="fb-active-tip"><span>已筛选：${esc(tipParts.join(' · '))}</span><i data-act="resetRfFilters" title="清除全部筛选">×</i></span>` : ''}
        <div class="at-tbl-scroll">
          <table class="at-table">
            <thead><tr><th>退款单编号</th><th>办理记录</th><th>学校</th><th>运营模式</th><th>所属代理商</th><th class="amt">退款金额</th><th>退款类型</th><th>退款张数</th><th>退款单状态</th><th>操作人</th><th>发起时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(r => {
                const tpLabel = D.normalizeRefundType(r.refundType);
                const stLabel = r.status === '已退款' ? '退款成功' : (r.status || '退款成功');
                return `<tr>
                  <td><span class="mono">${esc(r.refundNo)}</span></td>
                  <td><button type="button" class="act" data-act="jumpOrderDetail:${esc(r.orderNo)}" title="查看办理记录详情"><span class="mono">${esc(r.orderNo)}</span></button></td>
                  <td>${esc(r.schoolName)}</td>
                  <td>${modeBadgeHtml(r.mode || '代理', r.agentName)}</td>
                  <td>${esc(r.mode === '直营' ? '--' : (r.agentName || '--'))}</td>
                  <td class="amt">${fmtMoney(r.refundAmount)}</td>
                  <td>${esc(tpLabel)}</td>
                  <td>${fmtNum(r.refundQty)} 张</td>
                  <td>${statusTag(stLabel)}</td>
                  <td>${esc(r.operator || '—')}</td>
                  <td style="white-space:nowrap;font-variant-numeric:tabular-nums">${esc(r.createdAt)}</td>
                  <td><button type="button" class="act" data-act="openRefundDrawer:${esc(r.refundNo)}">详情</button></td>
                </tr>`;
              }).join('') : `<tr><td colspan="12" class="empty">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 4：德育点评卡 -> 退款审核（待审核行同时展示「审核」与「详情」按钮）
   * ========================================================================= */
  function getFilteredAudits(ignoreKpi = false) {
    const st = UI.ra;
    const q = (st.q || '').trim().toLowerCase();
    const effStatus = (!ignoreKpi && st.kpi) ? st.kpi : (st.status || '');
    return [...BIZ.refundAudits]
      .sort((x, y) => String(y.applyTime || '').localeCompare(String(x.applyTime || '')))
      .filter(a => {
        if (q && !(a.auditNo + ' ' + a.orderNo + ' ' + a.schoolName + ' ' + a.agentName).toLowerCase().includes(q)) return false;
        if (st.agentId && a.agentId !== st.agentId) return false;
        if (!matchQuickDateWindow(st, a.applyTime)) return false;
        if (effStatus && a.status !== effStatus) return false;
        return true;
      });
  }

  function renderRefundAuditPage() {
    const st = UI.ra;
    const base = getFilteredAudits(true);
    const list = getFilteredAudits(false);
    const canAuditPerm = D.hasOpsPerm('德育点评卡/退款审核/审核');

    const kpiDefs = [
      { f: '待审核', label: '待审核', ic: 'c3', color: '#fa8c16', sub: '申请退卡张数已锁定' },
      { f: '已通过', label: '已通过', ic: 'c2', color: '#52c41a', sub: '已生成退款单退回代理商预充值钱包' },
      { f: '已驳回', label: '已驳回', ic: 'c4', color: '#f5222d', sub: '驳回原因实时通知代理商' },
      { f: '已撤回', label: '已撤回', ic: 'c0', color: 'var(--color-text-muted)', sub: '代理商在审核前主动撤回' },
    ];
    const kpisHtml = kpiDefs.map(k => {
      const cnt = base.filter(a => a.status === k.f).length;
      const activeSel = (st.kpi || st.status) === k.f;
      return `<div class="card kpi kpi-click ${activeSel ? 'sel' : ''}" tabindex="0" data-act="raKpi:${esc(k.f)}">
        <div class="kpi-label"><span class="kpi-ic ${k.ic}">${KPI_CIRCLE_SVG}</span>${esc(k.label)}</div>
        <div class="kpi-value" style="color:${k.color}">${cnt}<em>单</em></div>
        <div class="kpi-sub">${esc(k.sub)}</div>
      </div>`;
    }).join('');

    const tipParts = [];
    if (st.kpi || st.status) tipParts.push(st.kpi || st.status);
    if (st.agentId) tipParts.push(BIZ.wallets.find(w => w.agentId === st.agentId)?.agentName || st.agentId);
    if (st.q) tipParts.push(`关键词「${st.q}」`);
    const dtTxt = quickDateTipText(st);
    if (dtTxt) tipParts.push(`时间：${dtTxt}`);

    const pg = atPaginate(list, 'mc_audit', '单', 10);
    return `
      <div class="page-head"><div><h1>退款审核</h1></div></div>
      <div class="kpi-bar-hd"><span>全部退款申请 <b style="font-variant-numeric:tabular-nums">${BIZ.refundAudits.length}</b> 单</span><span class="hint">点击卡片筛选，再点取消</span></div>
      <div class="kpi-bar">${kpisHtml}</div>
      <div class="card flush">
        <div class="at-filter-bar">
          <input class="at-search" id="ra-q-input" value="${esc(st.q || '')}" placeholder="申请编号 / 办理记录编号 / 学校 / 代理商">
          <select id="ra-st-sel">
            <option value="">全部申请状态</option>
            ${['待审核', '已通过', '已驳回', '已撤回'].map(s => `<option value="${s}" ${(st.status || st.kpi) === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
          <select id="ra-agent-sel" style="width:176px">${agentOptionsHtml(st.agentId)}</select>
          <select id="ra-dt-sel" title="按申请时间筛选">
            <option value="today" ${st.dt === 'today' ? 'selected' : ''}>今天</option>
            <option value="w" ${st.dt === 'w' ? 'selected' : ''}>近 7 天</option>
            <option value="m" ${st.dt === 'm' ? 'selected' : ''}>近 30 天</option>
            <option value="all" ${st.dt === 'all' ? 'selected' : ''}>全部时间</option>
            <option value="custom" ${st.dt === 'custom' ? 'selected' : ''}>自定义区间</option>
          </select>
          ${st.dt === 'custom' ? `
            <input type="date" id="ra-d1" value="${esc(st.d1 || '')}" ${st.d2 ? `max="${esc(st.d2)}"` : ''} placeholder="开始日期">
            <input type="date" id="ra-d2" value="${esc(st.d2 || '')}" ${st.d1 ? `min="${esc(st.d1)}"` : ''} placeholder="结束日期">
          ` : ''}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="queryRaFilters">查询</button>
            <button type="button" class="btn" data-act="resetRaFilters">重置</button>
          </div>
        </div>
        <div class="at-filter-bar" style="padding:8px 16px;border-top:1px solid var(--color-border-light);display:flex;align-items:center;justify-content:flex-end;gap:8px">
          <button type="button" class="btn sm" data-act="exportAuditsXlsx">${EXPORT_BTN_LABEL}</button>
        </div>
        ${tipParts.length ? `<span class="fb-active-tip"><span>已筛选：${esc(tipParts.join(' · '))}</span><i data-act="resetRaFilters" title="清除全部筛选">×</i></span>` : ''}
        <div class="at-tbl-scroll">
          <table class="at-table">
            <thead><tr><th>申请编号</th><th>办理记录</th><th>学校</th><th>所属代理商</th><th class="amt">申请金额</th><th>退款张数</th><th>申请状态</th><th>申请人</th><th>申请时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(a => `<tr>
                <td><span class="mono">${esc(a.auditNo)}</span></td>
                <td><button type="button" class="act" data-act="jumpOrderDetail:${esc(a.orderNo)}" title="查看办理记录详情"><span class="mono">${esc(a.orderNo)}</span></button></td>
                <td>${esc(a.schoolName)}</td>
                <td>${esc(a.agentName)}</td>
                <td class="amt">${fmtMoney(a.refundAmount)}</td>
                <td>${fmtNum(a.applyQty)} 张</td>
                <td>${statusTag(a.status)}</td>
                <td>${esc(a.applicant || '—')}</td>
                <td style="white-space:nowrap;font-variant-numeric:tabular-nums">${esc(a.applyTime)}</td>
                <td>
                  ${a.status === '待审核'
                    ? (canAuditPerm
                        ? `<button type="button" class="act" data-act="openAuditDrawer:${esc(a.auditNo)}:audit">审核</button>`
                        : `<button type="button" class="act" style="opacity:.42;cursor:not-allowed" data-act="noPermTip:退款审核" data-tip="当前角色暂无退款审核权限">审核</button>`)
                    : `<button type="button" class="act" data-act="openAuditDrawer:${esc(a.auditNo)}:view">详情</button>`}
                </td>
              </tr>`).join('') : `<tr><td colspan="10" class="empty">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  function renderAgentComboDropdownHtml(formalAgents, kw, selectedAgentId) {
    const q = String(kw || '').trim().toLowerCase();
    const isExactPicked = selectedAgentId && formalAgents.some(a => a.agentId === selectedAgentId && a.agentName.toLowerCase() === q);
    const matches = isExactPicked ? formalAgents : formalAgents.filter(a => !q || a.agentName.toLowerCase().includes(q) || (a.username || '').toLowerCase().includes(q));
    if (!matches.length) return `<div class="mc-combo-empty">无匹配正式代理商</div>`;
    return matches.map(ag => `<div class="mc-combo-opt ${selectedAgentId === ag.agentId ? 'selected' : ''}" data-combo-pick="${esc(ag.agentId)}" data-combo-name="${esc(ag.agentName)}">
      <span>${esc(ag.agentName)}</span>
    </div>`).join('');
  }

  /* =========================================================================
   * 页面 5：财务结算 -> 代理商账户（同源 FIN_HUB.wraList & wlList）
   * ========================================================================= */
  function renderWalletPage() {
    D.syncAgentsFromCatalog?.(BIZ);
    const walletRows = [...BIZ.wallets]
      .sort((x, y) => String(x.createdAt || '').localeCompare(String(y.createdAt || '')) || String(x.agentId || '').localeCompare(String(y.agentId || '')))
      .map(w => ({
        ...w,
        stats: D.computeWalletStats(BIZ, w.agentId),
      }));
    const totBal = walletRows.reduce((s, r) => s + r.stats.balance, 0);
    const totRec = walletRows.reduce((s, r) => s + r.stats.recharge, 0);
    const totCon = walletRows.reduce((s, r) => s + r.stats.consume, 0);
    const totRef = walletRows.reduce((s, r) => s + r.stats.refundBack, 0);
    const pendingApps = BIZ.rechargeApps.filter(a => a.status === '待审核').length;
    const levelNames = [...new Set(walletRows.map(r => r.levelName).filter(Boolean))];
    const canRechargeEntry = D.hasOpsPerm('财务结算/代理商账户/充值录入');
    const canRechargeAudit = D.hasOpsPerm('财务结算/代理商结算明细/充值审核');

    let tabBody = '';
    if (UI.walletTab === 'accounts') {
      const scope = 'wl_acc', f = getF(scope), a = getA(scope);
      const filtered = walletRows.filter(r => {
        if (a.agentId) {
          if (r.agentId !== a.agentId) return false;
        } else if (a.kw) {
          const kw = a.kw.trim().toLowerCase();
          if (kw && !r.agentName.toLowerCase().includes(kw) && !(r.username || '').toLowerCase().includes(kw)) return false;
        }
        return !a.level || r.levelName === a.level;
      });
      const pg = atPaginate(filtered, scope, '条', 10);
      const inputVal = f.kw || '';
      tabBody = `
        <div class="card flush">
          <div class="filter-bar">
            <div class="f-item">
              <label>代理商</label>
              <div class="mc-combo" id="wl-agent-combo">
                <input class="ipt" id="wl-agent-input" autocomplete="off" value="${esc(inputVal)}" placeholder="请选择或输入代理商名称">
                ${inputVal ? `<button type="button" class="mc-combo-clear" data-act="clearAgentCombo" title="清空">×</button>` : ''}
                <button type="button" class="mc-combo-arr" data-act="toggleAgentCombo" aria-label="展开代理商下拉"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>
                <div class="mc-combo-dd" id="wl-agent-dd">
                  ${renderAgentComboDropdownHtml(walletRows, inputVal, f.agentId)}
                </div>
              </div>
            </div>
            <div class="f-item"><label>代理等级</label><select class="sel" data-f-scope="${scope}" data-f-key="level"><option value="">全部等级</option>${levelNames.map(lv => `<option value="${esc(lv)}" ${f.level === lv ? 'selected' : ''}>${esc(lv)}</option>`).join('')}</select></div>
            <div class="f-actions">
              <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
              <button type="button" class="btn" data-act="reset:${scope}">重置</button>
            </div>
          </div>
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>代理商名称</th><th>登录账号</th><th>代理等级</th><th class="amt">当前钱包余额</th><th class="amt">累计充值金额</th><th class="amt">累计点评卡消费</th><th class="amt">累计退款退回</th><th class="amt">累计提现金额</th><th>流水笔数</th><th>最近变动时间</th><th>操作</th></tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(r => `<tr>
                  <td><b>${esc(r.agentName)}</b></td>
                  <td><span class="mono">${esc(r.username || '--')}</span></td>
                  <td>${esc(r.levelName)}</td>
                  <td class="amt"><b style="color:var(--color-primary)">${fmtMoney(r.stats.balance)}</b></td>
                  <td class="amt">${fmtMoney(r.stats.recharge)}</td>
                  <td class="amt">${fmtMoney(r.stats.consume)}</td>
                  <td class="amt">${fmtMoney(r.stats.refundBack)}</td>
                  <td class="amt">${fmtMoney(r.stats.withdraw)}</td>
                  <td><button type="button" class="lk" data-act="openLedgerDrawer:${esc(r.agentId)}"><b>${r.stats.count}</b> 笔</button></td>
                  <td>${esc(r.stats.lastTime)}</td>
                  <td>
                    ${canRechargeEntry
                      ? `<button type="button" class="lk" data-act="openRechargeModal:${esc(r.agentId)}">充值</button>`
                      : `<button type="button" class="lk" style="opacity:.42;cursor:not-allowed" data-act="noPermTip:充值录入" data-tip="当前角色暂无充值录入权限">充值</button>`}
                    <button type="button" class="lk" data-act="openLedgerDrawer:${esc(r.agentId)}">收支明细</button>
                  </td>
                </tr>`).join('') : `<tr><td colspan="11" style="text-align:center;color:var(--color-text-muted);padding:36px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    } else {
      const scope = 'wl_app', f = getF(scope), a = getA(scope);
      const list = [...BIZ.rechargeApps]
        .sort((x, y) => String(y.submitTime || '').localeCompare(String(x.submitTime || '')))
        .filter(r => {
          const kw = (a.kw || '').trim().toLowerCase();
          return (!kw || r.appNo.toLowerCase().includes(kw) || r.agentName.toLowerCase().includes(kw) || String(r.bankSerial || '').toLowerCase().includes(kw)) &&
            (!a.payMethod || r.payMethod === a.payMethod) &&
            (!a.status || r.status === a.status) &&
            matchDateRange(r.submitTime, a.d1, a.d2);
        });
      const pg = atPaginate(list, scope, '条', 10);
      tabBody = `
        <div class="card flush">
          <div class="filter-bar">
            <div class="f-item"><label>关键词</label><input class="ipt" style="width:220px" data-f-scope="${scope}" data-f-key="kw" value="${esc(f.kw || '')}" placeholder="申请单号 / 代理商名称 / 银行流水号"></div>
            <div class="f-item"><label>打款方式</label><select class="sel" data-f-scope="${scope}" data-f-key="payMethod"><option value="">全部方式</option><option value="对公银行转账" ${f.payMethod === '对公银行转账' ? 'selected' : ''}>对公银行转账</option><option value="线下银行汇款" ${f.payMethod === '线下银行汇款' ? 'selected' : ''}>线下银行汇款</option></select></div>
            <div class="f-item"><label>审核状态</label><select class="sel" data-f-scope="${scope}" data-f-key="status"><option value="">全部状态</option>${['待审核', '已入账', '已驳回', '已撤回'].map(s => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
            ${dateRangeHtml(scope, f, '提交时间')}
            <div class="f-actions">
              <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
              <button type="button" class="btn" data-act="reset:${scope}">重置</button>
            </div>
          </div>
          <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:10px 16px;border-bottom:1px solid var(--color-divider);background:#fafbfe">
            <button type="button" class="btn sm" data-act="exportRechargeAuditXlsx">${EXPORT_BTN_LABEL}</button>
          </div>
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>充值申请单号</th><th>代理商名称</th><th class="amt">申请充值金额</th><th>打款方式</th><th>付款户名</th><th>付款开户行</th><th>付款账号</th><th>银行流水号</th><th>提交时间</th><th>状态</th><th>审核人</th><th>操作</th></tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(r => {
                  const bankName = r.payerBankName || String(r.payerBank || '').split(' ')[0] || '--';
                  const rawAcct = r.payerAccountNo != null && r.payerAccountNo !== '' ? String(r.payerAccountNo) : String(r.payerBank || '').split(' ').slice(1).join('');
                  const acctNo = rawAcct.replace(/[^\d]/g, '') || '--';
                  return `<tr>
                    <td><span class="mono">${esc(r.appNo)}</span></td>
                    <td>${esc(r.agentName)}</td>
                    <td class="amt"><b style="color:var(--color-success)">+${fmtMoney(r.amount)}</b></td>
                    <td>${esc(r.payMethod)}</td>
                    <td>${esc(r.payerName || '--')}</td>
                    <td>${esc(bankName)}</td>
                    <td><span class="mono">${esc(acctNo)}</span></td>
                    <td><span class="mono">${esc(r.bankSerial)}</span></td>
                    <td>${esc(r.submitTime)}</td>
                    <td>${statusTag(r.status)}</td>
                    <td>${esc(r.auditor || '--')}</td>
                    <td style="white-space:nowrap">
                      ${r.status === '待审核'
                        ? (canRechargeAudit
                            ? `<button type="button" class="lk" data-act="openRechargeAppAudit:${esc(r.appNo)}">审核</button>`
                            : `<button type="button" class="lk" style="opacity:.42;cursor:not-allowed" data-act="noPermTip:充值审核" data-tip="当前角色暂无充值审核权限">审核</button>`)
                        : `<button type="button" class="lk" data-act="previewVoucherApp:${esc(r.appNo)}">详情</button>`}
                    </td>
                  </tr>`;
                }).join('') : `<tr><td colspan="12" style="text-align:center;color:var(--color-text-muted);padding:36px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    }

    if (UI.onlyAudit || UI.walletTab === 'rechargeAudit') {
      return tabBody;
    }

    return `
      <div class="page-head">
        <div><h1>代理商账户</h1></div>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">全部代理商钱包总余额</div>
          <div class="kpi-val" style="color:var(--color-primary)">${fmtMoney(totBal)}</div>
          <div class="kpi-sub">共 ${walletRows.length} 个代理商钱包账户</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">累计充值入账总额</div>
          <div class="kpi-val">${fmtMoney(totRec)}</div>
          <div class="kpi-sub">线上对公充值 + 线下转账核验入账</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">累计点评卡消费总额</div>
          <div class="kpi-val">${fmtMoney(totCon)}</div>
          <div class="kpi-sub">订单退款已退回钱包 ${fmtMoney(totRef)}</div>
        </div>
        <div class="kpi-card clickable" data-act="walletTab:rechargeAudit">
          <div class="kpi-label">待审核线下充值申请</div>
          <div class="kpi-val" style="color:${pendingApps > 0 ? 'var(--color-warning)' : 'var(--color-text-primary)'}">${pendingApps} <span style="font-size:13px;font-weight:400">笔</span></div>
          <div class="kpi-sub">点击前往核对银行流水号与打款回单</div>
        </div>
      </div>
      <div class="ptabs">
        <button type="button" class="${UI.walletTab === 'accounts' ? 'on' : ''}" data-act="walletTab:accounts">钱包账户列表<span class="n">${walletRows.length}</span></button>
        <button type="button" class="${UI.walletTab === 'rechargeAudit' ? 'on' : ''}" data-act="walletTab:rechargeAudit">充值申请审核<span class="n">${pendingApps}</span></button>
      </div>
      ${tabBody}
    `;
  }

  /* =========================================================================
   * 财务结算 › 充值支付单（线上公对公支付单 WP + 银行异步回调流水 + 主动查单/按原单补记幂等锁）
   * ========================================================================= */
  const RPO_STORE_KEY = 'zxh_ops_recharge_pay_orders_v1';

  function defaultRechargePayOrders() {
    return [
      {
        payOrderNo: 'WP2026122113400404',
        agentId: 'agent-hangzhou-approved-demo',
        agentName: '杭州启航教育科技有限公司',
        amount: 15000,
        channel: '企业网银（对公）',
        bankName: '中国建设银行企业网银',
        bankFlowNo: 'CCB2026122113428812',
        payStatus: '回调异常',
        callbackStatus: '回调异常',
        walletTxNo: '',
        bookWay: '',
        createdAt: '2026-12-21 13:40:04',
        paidAt: '2026-12-21 13:42:18',
        callbackAt: '2026-12-21 13:43:05',
        operator: '陈启明',
        callbacks: [
          { seq: 1, trigger: '银行异步回调', time: '2026-12-21 13:42:22', code: 'BANK_SUCCESS', signOk: true, result: '处理超时（网关 504）', summary: 'amt=15000.00&bankFlow=CCB2026122113428812&status=SUCCESS' },
          { seq: 2, trigger: '银行重试回调', time: '2026-12-21 13:43:05', code: 'BANK_SUCCESS', signOk: true, result: '未送达（待人工查单/补记）', summary: 'retry=1&amt=15000.00&bankFlow=CCB2026122113428812' }
        ]
      },
      {
        payOrderNo: 'WP2026121510120504',
        agentId: 'agent-hangzhou-approved-demo',
        agentName: '杭州启航教育科技有限公司',
        amount: 10000,
        channel: '企业网银（对公）',
        bankName: '中国工商银行企业网银',
        bankFlowNo: '',
        payStatus: '待支付',
        callbackStatus: '未回调',
        walletTxNo: '',
        bookWay: '',
        createdAt: '2026-12-15 10:12:05',
        paidAt: '',
        callbackAt: '',
        operator: '陈启明',
        callbacks: []
      },
      {
        payOrderNo: 'WP2026120110000011',
        agentId: 'agent-mingde-demo',
        agentName: '浙江明德教辅服务有限公司',
        amount: 25000,
        channel: '企业网银（对公）',
        bankName: '招商银行企业网银',
        bankFlowNo: 'CMB2026120110035619',
        payStatus: '支付成功',
        callbackStatus: '回调成功',
        walletTxNo: 'WL2026120110000011',
        bookWay: '异步回调自动入账',
        createdAt: '2026-12-01 10:00:00',
        paidAt: '2026-12-01 10:03:12',
        callbackAt: '2026-12-01 10:03:15',
        operator: '林明德',
        callbacks: [
          { seq: 1, trigger: '银行异步回调', time: '2026-12-01 10:03:15', code: 'BANK_SUCCESS', signOk: true, result: '验签通过并入账 WL2026120110000011', summary: 'amt=25000.00&bankFlow=CMB2026120110035619&status=SUCCESS' }
        ]
      },
      {
        payOrderNo: 'WP2026112808301201',
        agentId: 'agent-hangzhou-approved-demo',
        agentName: '杭州启航教育科技有限公司',
        amount: 30000,
        channel: '企业网银（对公）',
        bankName: '中国工商银行企业网银',
        bankFlowNo: 'ICBC2026112808324410',
        payStatus: '支付成功',
        callbackStatus: '回调成功',
        walletTxNo: 'WL2026112808301201',
        bookWay: '异步回调自动入账',
        createdAt: '2026-11-28 08:30:12',
        paidAt: '2026-11-28 08:32:09',
        callbackAt: '2026-11-28 08:32:11',
        operator: '陈启明',
        callbacks: [
          { seq: 1, trigger: '银行异步回调', time: '2026-11-28 08:32:11', code: 'BANK_SUCCESS', signOk: true, result: '验签通过并入账 WL2026112808301201', summary: 'amt=30000.00&bankFlow=ICBC2026112808324410&status=SUCCESS' }
        ]
      },
      {
        payOrderNo: 'WP2026121009182209',
        agentId: 'agent-hangzhou-approved-demo',
        agentName: '杭州启航教育科技有限公司',
        amount: 8000,
        channel: '企业网银（对公）',
        bankName: '中国农业银行企业网银',
        bankFlowNo: '',
        payStatus: '已关闭',
        callbackStatus: '未回调',
        walletTxNo: '',
        bookWay: '',
        createdAt: '2026-12-10 09:18:22',
        paidAt: '',
        callbackAt: '',
        operator: '陈启明',
        callbacks: [
          { seq: 1, trigger: '系统超时关单', time: '2026-12-10 09:48:22', code: 'ORDER_TIMEOUT', signOk: true, result: '超 30 分钟未支付自动关闭', summary: 'payOrderNo=WP2026121009182209&action=AUTO_CLOSE' }
        ]
      },
      {
        payOrderNo: 'WP2026050108581001',
        agentId: 'agent-hangzhou-approved-demo',
        agentName: '杭州启航教育科技有限公司',
        amount: 20000,
        channel: '企业网银（对公）',
        bankName: '中国工商银行企业网银',
        bankFlowNo: 'ICBC2026050109001128',
        payStatus: '支付成功',
        callbackStatus: '回调成功',
        walletTxNo: 'WL2026050108581001',
        bookWay: '异步回调自动入账',
        createdAt: '2026-05-01 08:58:10',
        paidAt: '2026-05-01 09:00:05',
        callbackAt: '2026-05-01 09:00:07',
        operator: '陈启明',
        callbacks: [
          { seq: 1, trigger: '银行异步回调', time: '2026-05-01 09:00:07', code: 'BANK_SUCCESS', signOk: true, result: '验签通过并入账 WL2026050108581001', summary: 'amt=20000.00&bankFlow=ICBC2026050109001128&status=SUCCESS' }
        ]
      }
    ];
  }

  function loadRechargePayOrders() {
    let list = null;
    try {
      const raw = localStorage.getItem(RPO_STORE_KEY);
      if (raw) list = JSON.parse(raw);
    } catch {}
    if (!Array.isArray(list) || !list.length) {
      list = defaultRechargePayOrders();
      try { localStorage.setItem(RPO_STORE_KEY, JSON.stringify(list)); } catch {}
    }
    return list;
  }

  function saveRechargePayOrders(list) {
    try { localStorage.setItem(RPO_STORE_KEY, JSON.stringify(list)); } catch {}
  }

  function rpoStatusTag(st) {
    const map = {
      '支付成功': 'tag-green',
      '待支付': 'tag-orange',
      '回调异常': 'tag-red',
      '已关闭': 'tag-gray',
      '回调成功': 'tag-green',
      '未回调': 'tag-gray'
    };
    return `<span class="tag ${map[st] || 'tag-gray'}">${esc(st || '--')}</span>`;
  }

  function getFilteredRpoList() {
    const f = UI.rpo;
    const kw = String(f.q || '').trim().toLowerCase();
    return loadRechargePayOrders().filter(r => {
      if (f.kpi === 'success' && r.payStatus !== '支付成功') return false;
      if (f.kpi === 'abnormal' && r.payStatus !== '回调异常') return false;
      if (f.kpi === 'pendingOrClosed' && r.payStatus !== '待支付' && r.payStatus !== '已关闭') return false;
      if (f.paySt && r.payStatus !== f.paySt) return false;
      if (f.cbSt && r.callbackStatus !== f.cbSt) return false;
      if (f.channel && r.channel !== f.channel) return false;
      if (f.d1 && String(r.createdAt || '').slice(0, 10) < f.d1) return false;
      if (f.d2 && String(r.createdAt || '').slice(0, 10) > f.d2) return false;
      if (kw) {
        const hay = [r.payOrderNo, r.bankFlowNo, r.agentName, r.walletTxNo, r.bankName].join(' ').toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    }).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  function renderRechargePayOrderPage() {
    const all = loadRechargePayOrders();
    const succList = all.filter(r => r.payStatus === '支付成功');
    const abnList = all.filter(r => r.payStatus === '回调异常');
    const waitCnt = all.filter(r => r.payStatus === '待支付').length;
    const closedCnt = all.filter(r => r.payStatus === '已关闭').length;
    const sumAmt = arr => arr.reduce((s, x) => s + Number(x.amount || 0), 0);

    const list = getFilteredRpoList();
    const pg = atPaginate(list, 'rpo', '笔', 10);
    const f = UI.rpo;

    return `
      <div class="page-head">
        <div><h1>充值支付单</h1></div>
      </div>
      <div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">
        <div class="kpi-card clickable ${!f.kpi ? 'active' : ''}" data-act="rpoKpi:">
          <div class="kpi-label">全部线上支付单</div>
          <div class="kpi-val">${fmtMoney(sumAmt(all))}</div>
          <div class="kpi-sub">共 ${all.length} 笔企业网银对公支付单</div>
        </div>
        <div class="kpi-card clickable ${f.kpi === 'success' ? 'active' : ''}" data-act="rpoKpi:success">
          <div class="kpi-label">支付成功已入账</div>
          <div class="kpi-val" style="color:var(--color-success)">${fmtMoney(sumAmt(succList))}</div>
          <div class="kpi-sub">共 ${succList.length} 笔（已幂等入账代理商钱包）</div>
        </div>
        <div class="kpi-card clickable ${f.kpi === 'abnormal' ? 'active' : ''}" data-act="rpoKpi:abnormal">
          <div class="kpi-label">回调异常 / 待补记</div>
          <div class="kpi-val" style="color:#dc2626">${fmtMoney(sumAmt(abnList))}</div>
          <div class="kpi-sub">共 ${abnList.length} 笔银行已付未送达回调</div>
        </div>
        <div class="kpi-card clickable ${f.kpi === 'pendingOrClosed' ? 'active' : ''}" data-act="rpoKpi:pendingOrClosed">
          <div class="kpi-label">待支付 / 已关闭</div>
          <div class="kpi-val">${waitCnt + closedCnt} 笔</div>
          <div class="kpi-sub">待支付 ${waitCnt} 笔 · 超时关闭 ${closedCnt} 笔</div>
        </div>
      </div>

      <div class="card flush">
        <div class="filter-bar">
          <div class="f-item"><label>关键词</label><input class="ipt" id="rpo-q" style="width:240px" value="${esc(f.q)}" placeholder="支付单号 WP / 银行流水号 / 代理商"></div>
          <div class="f-item"><label>支付状态</label><select class="sel" id="rpo-payst">
            <option value="">全部支付状态</option>
            ${['待支付', '支付成功', '回调异常', '已关闭'].map(s => `<option value="${s}" ${f.paySt === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select></div>
          <div class="f-item"><label>回调状态</label><select class="sel" id="rpo-cbst">
            <option value="">全部回调状态</option>
            ${['回调成功', '回调异常', '未回调'].map(s => `<option value="${s}" ${f.cbSt === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select></div>
          <div class="f-item"><label>支付渠道</label><select class="sel" id="rpo-ch">
            <option value="">全部支付渠道</option>
            <option value="企业网银（对公）" ${f.channel === '企业网银（对公）' ? 'selected' : ''}>企业网银（对公）</option>
          </select></div>
          <div class="f-item"><label>下单时间</label><input type="date" class="ipt" id="rpo-d1" value="${esc(f.d1)}"><span style="color:var(--color-text-muted);margin:0 4px">~</span><input type="date" class="ipt" id="rpo-d2" value="${esc(f.d2)}"></div>
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="rpoSearch">查询</button>
            <button type="button" class="btn" data-act="rpoReset">重置</button>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 16px;border-bottom:1px solid var(--color-border-light);background:#fafbfe">
          <span style="font-size:12px;color:var(--color-text-muted)">同一支付单（WP）异步回调、主动查单、人工按原单补记三路共享全局幂等锁，确保每笔最多入账 1 次。</span>
          <button type="button" class="btn sm" data-act="rpoExport">导出充值支付单</button>
        </div>

        <div class="at-tbl-scroll">
          <table class="mc-tbl">
            <thead>
              <tr>
                <th>支付单号（WP）</th>
                <th>代理商名称</th>
                <th class="amt">充值金额</th>
                <th>支付渠道</th>
                <th>银行通道流水号</th>
                <th>支付状态</th>
                <th>回调状态</th>
                <th>钱包入账流水（WL）</th>
                <th>下单时间</th>
                <th>支付 / 回调时间</th>
                <th class="sticky-r">操作</th>
              </tr>
            </thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(r => `
                <tr>
                  <td><span class="mono">${esc(r.payOrderNo)}</span>${copyBtnHtml(r.payOrderNo)}</td>
                  <td>${esc(r.agentName)}</td>
                  <td class="amt"><b>${fmtMoney(r.amount)}</b></td>
                  <td>${esc(r.channel)}</td>
                  <td>${r.bankFlowNo ? `<span class="mono">${esc(r.bankFlowNo)}</span>${copyBtnHtml(r.bankFlowNo)}` : '--'}</td>
                  <td>${rpoStatusTag(r.payStatus)}</td>
                  <td>${rpoStatusTag(r.callbackStatus)}</td>
                  <td>${r.walletTxNo ? `<span class="mono">${esc(r.walletTxNo)}</span>${copyBtnHtml(r.walletTxNo)}` : '--'}</td>
                  <td class="mono">${esc(r.createdAt || '--')}</td>
                  <td class="mono">${esc(r.callbackAt || r.paidAt || '--')}</td>
                  <td class="sticky-r" style="white-space:nowrap">
                    ${r.payStatus === '回调异常' ? `<button type="button" class="lk" data-act="rpoManualBook:${esc(r.payOrderNo)}">按原单补记</button>` : ''}
                    ${(r.payStatus === '待支付' || r.payStatus === '回调异常') ? `<button type="button" class="lk" data-act="rpoQueryBank:${esc(r.payOrderNo)}">查询结果</button>` : ''}
                    <button type="button" class="lk" data-act="rpoDetail:${esc(r.payOrderNo)}">详情</button>
                  </td>
                </tr>
              `).join('') : `<tr><td colspan="11" style="text-align:center;color:var(--color-text-muted);padding:36px 0">暂无符合条件的线上充值支付单</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  function showRpoDetailDrawer(payOrderNo) {
    const r = loadRechargePayOrders().find(x => x.payOrderNo === payOrderNo);
    if (!r) return toast('未找到该充值支付单', 'err');
    const cbs = Array.isArray(r.callbacks) ? r.callbacks : [];
    const body = `
      <div class="sec-t" style="margin-top:0">支付单基本信息</div>
      ${kvRow('支付单号（WP）', `<span class="mono">${esc(r.payOrderNo)}</span>${copyBtnHtml(r.payOrderNo)}`)}
      ${kvRow('代理商名称', esc(r.agentName))}
      ${kvRow('充值金额', `<b style="color:#16a34a">${fmtMoney(r.amount)}</b>`)}
      ${kvRow('支付渠道 / 银行', `${esc(r.channel)} · ${esc(r.bankName || '--')}`)}
      ${kvRow('银行通道流水号', r.bankFlowNo ? `<span class="mono">${esc(r.bankFlowNo)}</span>${copyBtnHtml(r.bankFlowNo)}` : '--')}
      ${kvRow('支付状态', rpoStatusTag(r.payStatus))}
      ${kvRow('回调状态', rpoStatusTag(r.callbackStatus))}
      ${kvRow('钱包入账流水（WL）', r.walletTxNo ? `<span class="mono">${esc(r.walletTxNo)}</span>${copyBtnHtml(r.walletTxNo)}` : '--')}
      ${kvRow('入账方式', esc(r.bookWay || '--'))}
      ${kvRow('发起经办人', esc(r.operator || '--'))}
      ${kvRow('下单时间', esc(r.createdAt || '--'))}
      ${kvRow('支付完成时间', esc(r.paidAt || '--'))}
      ${kvRow('最近回调时间', esc(r.callbackAt || '--'))}

      <div class="sec-t">银行支付回调流水 <span class="sub">共 ${cbs.length} 条</span></div>
      <div class="at-tbl-scroll">
        <table class="sub-table">
          <thead><tr><th>序号</th><th>触发方式</th><th>回调时间</th><th>通道返回码</th><th>验签</th><th>处理结果</th></tr></thead>
          <tbody>
            ${cbs.length ? cbs.map(c => `
              <tr>
                <td>${c.seq}</td>
                <td>${esc(c.trigger)}</td>
                <td class="mono">${esc(c.time)}</td>
                <td class="mono">${esc(c.code)}</td>
                <td>${c.signOk ? '<span class="tag tag-green">通过</span>' : '<span class="tag tag-red">失败</span>'}</td>
                <td>
                  <div>${esc(c.result)}</div>
                  <div class="mono" style="font-size:11px;color:var(--color-text-muted);margin-top:2px;word-break:break-all">${esc(c.summary || '')}</div>
                </td>
              </tr>
            `).join('') : `<tr><td colspan="6" style="text-align:center;padding:18px;color:var(--color-text-muted)">暂无银行回调通知记录</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
    let foot = '';
    if (r.payStatus === '待支付' || r.payStatus === '回调异常') {
      foot += `<button type="button" class="btn" data-act="rpoQueryBank:${esc(r.payOrderNo)}">查询银行结果</button>`;
    }
    if (r.payStatus === '回调异常') {
      foot += `<button type="button" class="btn pri" data-act="rpoManualBook:${esc(r.payOrderNo)}">按原单补记入账</button>`;
    }
    openDrawer('充值支付单与回调流水详情', body, false, foot);
  }

  function handleRpoQueryBank(payOrderNo) {
    const list = loadRechargePayOrders();
    const r = list.find(x => x.payOrderNo === payOrderNo);
    if (!r) return;
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    r.callbacks = Array.isArray(r.callbacks) ? r.callbacks : [];
    if (r.payStatus === '待支付') {
      r.callbacks.push({
        seq: r.callbacks.length + 1,
        trigger: '运营主动查单',
        time: now,
        code: 'BANK_WAIT_PAY',
        signOk: true,
        result: '银行返回尚未支付，保持待支付',
        summary: `query=${r.payOrderNo}&status=WAIT_PAY`
      });
      saveRechargePayOrders(list);
      render();
      if (document.querySelector('#mc-drawer-root .mc-drawer')) showRpoDetailDrawer(payOrderNo);
      toast('银行查单结果：该支付单尚未完成付款，状态保持「待支付」', 'ok');
    } else if (r.payStatus === '回调异常') {
      r.callbacks.push({
        seq: r.callbacks.length + 1,
        trigger: '运营主动查单',
        time: now,
        code: 'BANK_SUCCESS',
        signOk: true,
        result: '银行已确认扣款成功，可执行「按原单补记」入账',
        summary: `query=${r.payOrderNo}&bankFlow=${r.bankFlowNo}&status=SUCCESS`
      });
      saveRechargePayOrders(list);
      render();
      if (document.querySelector('#mc-drawer-root .mc-drawer')) showRpoDetailDrawer(payOrderNo);
      toast('银行查单确认已扣款成功（流水 ' + r.bankFlowNo + '），可点击「按原单补记」入账', 'ok');
    }
  }

  function handleRpoManualBook(payOrderNo) {
    const list = loadRechargePayOrders();
    const r = list.find(x => x.payOrderNo === payOrderNo);
    if (!r) return;
    if (r.payStatus === '支付成功' || r.walletTxNo) {
      return toast('幂等校验拦截：该支付单已入账（' + (r.walletTxNo || '已生效') + '），严禁重复入账', 'err');
    }
    const body = `
      <div style="font-size:13.5px;color:#374151;line-height:1.7">
        <div>确认对回调异常支付单 <b class="mono">${esc(r.payOrderNo)}</b> 执行「按原单补记入账」吗？</div>
        <div style="margin-top:8px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:12.5px">
          <div>代理商：<b>${esc(r.agentName)}</b></div>
          <div>补记金额：<b style="color:#16a34a">${fmtMoney(r.amount)}</b></div>
          <div>银行通道流水：<span class="mono">${esc(r.bankFlowNo || '--')}</span></div>
          <div style="color:#64748b;margin-top:4px">幂等约束：提交时将锁定支付单唯一键（WP），仅生成 1 笔钱包入账流水（WL），若期间银行重试回调已先入账则自动拦截不重复加账。</div>
        </div>
      </div>
    `;
    openModal('确认按原单补记入账', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="rpoConfirmBook:${esc(r.payOrderNo)}">确认补记入账</button>
    `, 'sm');
  }

  function confirmRpoManualBook(payOrderNo) {
    const list = loadRechargePayOrders();
    const r = list.find(x => x.payOrderNo === payOrderNo);
    if (!r) return;
    if (r.payStatus === '支付成功' || r.walletTxNo) {
      closeModal();
      return toast('幂等校验拦截：该支付单已完成入账，不重复记账', 'err');
    }
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const wlNo = 'WL' + now.replace(/[-: ]/g, '').slice(0, 14) + String(Math.floor(Math.random() * 90 + 10));
    r.payStatus = '支付成功';
    r.callbackStatus = '回调成功';
    r.walletTxNo = wlNo;
    r.bookWay = '运营按原单补记';
    r.callbackAt = now;
    r.callbacks = Array.isArray(r.callbacks) ? r.callbacks : [];
    r.callbacks.push({
      seq: r.callbacks.length + 1,
      trigger: '运营按原单补记',
      time: now,
      code: 'MANUAL_BOOK_OK',
      signOk: true,
      result: '幂等锁校验通过，补记入账 ' + wlNo,
      summary: `payOrderNo=${r.payOrderNo}&walletTxNo=${wlNo}&amt=${Number(r.amount).toFixed(2)}`
    });
    saveRechargePayOrders(list);
    closeModal();
    render();
    if (document.querySelector('#mc-drawer-root .mc-drawer')) showRpoDetailDrawer(payOrderNo);
    toast('按原单补记成功，已入账钱包流水 ' + wlNo, 'ok');
  }

  function render() {
    const root = document.getElementById('mc-root');
    if (!root) return;
    if (UI.page === 'mcStat') root.innerHTML = renderStatPage();
    else if (UI.page === 'mcOrder') root.innerHTML = renderOrdersPage();
    else if (UI.page === 'mcRefund') root.innerHTML = renderRefundsPage();
    else if (UI.page === 'mcRefundAudit') root.innerHTML = renderRefundAuditPage();
    else if (UI.page === 'agentWallet') root.innerHTML = renderWalletPage();
    else if (UI.page === 'rechargePayOrder') root.innerHTML = renderRechargePayOrderPage();
    else root.innerHTML = renderStatPage();
  }

  /* =========================================================================
   * 弹窗与抽屉交互：批次详情、逐批去下单、提交生产、发货、确认收货、制作包导出(.zip)
   * ========================================================================= */
  function openModal(title, bodyHtml, footHtml, sizeClass = '', titleHtml = '') {
    const host = document.getElementById('mc-modal-root');
    host.innerHTML = `<div class="mc-mask" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="mc-dlg ${sizeClass}">
        <div class="mc-dh">${titleHtml || `<span>${esc(title)}</span>`}<button type="button" class="mc-dx" data-act="closeModal" aria-label="关闭">×</button></div>
        <div class="mc-db">${bodyHtml}</div>
        ${footHtml ? `<div class="mc-df">${footHtml}</div>` : ''}
      </div>
    </div>`;
  }
  function closeModal() {
    UI.activeBatchMpNo = '';
    UI.batchTrackOpen = false;
    UI.placeOrderDraft = null;
    UI.submitProdDraft = null;
    opsRefundDraft = null;
    document.getElementById('mc-modal-root').innerHTML = '';
  }

  function openDrawer(title, bodyHtml, isSub = false, extraFootHtml = '') {
    const host = document.getElementById(isSub ? 'mc-subdrawer-root' : 'mc-drawer-root');
    const closeAct = isSub ? 'closeSubDrawer' : 'closeDrawer';
    host.innerHTML = `<div class="mc-drawer-mask ${isSub ? 'sub-level' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="mc-drawer ${isSub ? 'sub-drawer' : ''} drawer show">
        <div class="mc-dh"><span>${esc(title)}</span><button type="button" class="mc-dx" data-act="${closeAct}" aria-label="关闭">×</button></div>
        <div class="mc-db">${bodyHtml}</div>
        ${extraFootHtml ? `<div class="mc-df">${extraFootHtml}</div>` : ''}
      </div>
    </div>`;
  }

  function openAtDrawer(title, tagHtml, bodyHtml, footHtml = '') {
    const host = document.getElementById('mc-drawer-root');
    host.innerHTML = `<div class="mc-drawer-mask at-mask" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="mc-drawer at-drawer drawer show" style="width:640px;max-width:96vw">
        <div class="at-drawer-hd"><h3>${esc(title)}</h3>${tagHtml || ''}<button type="button" class="x" data-act="closeDrawer" aria-label="关闭">×</button></div>
        <div class="at-drawer-bd">${bodyHtml}</div>
        ${footHtml ? `<div class="at-drawer-ft">${footHtml}</div>` : ''}
      </div>
    </div>`;
  }
  function closeDrawer() {
    document.getElementById('mc-subdrawer-root').innerHTML = '';
    document.getElementById('mc-drawer-root').innerHTML = '';
    UI.drawerAgentId = '';
  }
  function closeSubDrawer() { document.getElementById('mc-subdrawer-root').innerHTML = ''; }

  function buildBatchLogisticsTracks(b) {
    const carrier = b.carrier || '顺丰速运';
    const shipDay = (b.shipTime || '2026-12-09 16:10:00').slice(0, 10);
    const shipHm = (b.shipTime || '2026-12-09 16:10:00').slice(0, 16);
    const d0 = new Date(shipDay + 'T00:00:00');
    const fmtDay = offset => {
      if (Number.isNaN(d0.getTime())) return shipDay;
      const d = new Date(d0.getTime() + offset * 86400000);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const transitTs = `${fmtDay(1)} 07:40`;
    const dispatchTs = b.recvTime ? `${b.recvTime.slice(0, 10)} 08:20` : `${fmtDay(1)} 14:30`;
    const tracks = [];
    if (['已签收', '已完成'].includes(b.status)) {
      tracks.push({
        cls: '',
        stage: '签收',
        ts: (b.recvTime || `${fmtDay(2)} 09:15`).slice(0, 16),
        desc: `收件方已签收确认 · ${b.schoolName}`,
      });
    }
    tracks.push({
      cls: 'amber',
      stage: '派件',
      ts: dispatchTs,
      desc: `快递员派送中 · ${b.district || '市区'}网点`,
    });
    tracks.push({
      cls: 'gray',
      stage: '在途',
      ts: transitTs,
      desc: `到达【${b.city || '市'}转运中心】`,
    });
    tracks.push({
      cls: 'gray',
      stage: '揽收',
      ts: shipHm,
      desc: `${carrier}已揽收 · 制卡中心`,
    });
    return tracks;
  }

  function renderBatchLogisticsStripHtml(b) {
    if (!['已发货', '已签收', '已完成'].includes(b.status)) return '';
    const carrier = b.carrier || '顺丰速运';
    const tn = b.trackingNo || '--';
    const shipAt = b.shipTime || '--';
    const shipTag = ['已签收', '已完成'].includes(b.status)
      ? '<span class="tag tag-green">已签收</span>'
      : '<span class="tag tag-blue">运输中</span>';
    const tracks = buildBatchLogisticsTracks(b);
    const popHtml = UI.batchTrackOpen
      ? `<div class="cd-trk-pop" role="dialog" aria-label="物流轨迹">
          <div class="hd"><span>物流轨迹</span><button type="button" data-act="closeBatchTrack" title="关闭" aria-label="关闭物流轨迹">×</button></div>
          <div class="tl">
            ${tracks.map(tk => `<div class="tl-item ${tk.cls}">
              <div class="t1">${esc(tk.stage)}<span class="ts">${esc(tk.ts)}</span></div>
              <div class="t2">${esc(tk.desc)}</div>
            </div>`).join('')}
          </div>
        </div>`
      : '';
    return `<div class="cd-ship" id="mc-batch-ship">
      <span><span class="k">承运商</span>${esc(carrier)}</span>
      <span><span class="k">物流单号</span><span class="mono">${esc(tn)}</span>${tn !== '--' ? copyBtnHtml(tn) : ''}</span>
      <span><span class="k">发货时间</span>${esc(shipAt)}</span>
      <span><span class="k">物流状态</span>${shipTag}</span>
      <button type="button" class="cd-trk-btn" data-act="toggleBatchTrack">${UI.batchTrackOpen ? '收起物流' : '查看物流'}</button>
      ${popHtml}
    </div>`;
  }

  function refreshBatchLogisticsStrip() {
    const stripEl = document.getElementById('mc-batch-ship');
    if (!stripEl || !UI.activeBatchMpNo) return;
    const b = buildMpBatches().find(x => x.mpNo === UI.activeBatchMpNo || x.mcNo === UI.activeBatchMpNo);
    if (!b) return;
    stripEl.outerHTML = renderBatchLogisticsStripHtml(b);
  }

  function showBatchDetailModal(mpOrMcNo, openTrack = false) {
    BIZ = D.loadBiz();
    const b = buildMpBatches().find(x => x.mpNo === mpOrMcNo || (x.mcNo && x.mcNo === mpOrMcNo));
    if (!b) return toast('未找到该批次数据', 'err');
    UI.activeBatchMpNo = b.mpNo;
    UI.batchTrackOpen = Boolean(openTrack);

    const allItems = [];
    [...b.orders].sort((x, y) => {
      const rank = o => isRfidCat((o.items || [])[0]?.category) ? 2 : 1;
      return rank(x) - rank(y);
    }).forEach(o => {
      (o.items || []).forEach(it => {
        allItems.push({ ...it, orderNo: o.orderNo, orderStatus: o.status, cancelActor: o.cancelActor });
      });
    });

    const titlePlain = `订单批次详情-${b.schoolName}`;
    const titleHtml = `<span class="mc-dh-title"><span>订单批次详情-${esc(b.schoolName)}</span>${modeBadgeHtml(b.mode, b.agentName)}${statusTag(b.status)}</span>`;
    const shipStripHtml = renderBatchLogisticsStripHtml(b);

    const body = `
      ${shipStripHtml}
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="mc-tbl" style="min-width:860px">
          <thead><tr><th>办理记录编号</th><th>产品类别</th><th>产品款式</th><th>点评卡名称</th><th>指标维度</th><th>指定点评项</th><th>点评面值</th><th>办理张数</th><th>退款张数</th><th>状态</th></tr></thead>
          <tbody>
            ${allItems.map(it => {
              const tot = Number(it.freeQty || 0) + Number(it.paidQty || 0);
              return `<tr>
                <td><button type="button" class="act" data-act="jumpOrderDetail:${esc(it.orderNo)}"><span class="mono">${esc(it.orderNo)}</span></button></td>
                <td>${esc(dispCat(it.category))}</td>
                <td>${esc(dispCat(it.modelName))}</td>
                <td><b>${esc(dispCat(it.cardName))}</b></td>
                <td>${esc(it.dimension)}</td>
                <td>${esc(dispEvalItem(it.evalItem))}</td>
                <td><span class="tag tag-green">+${it.growthScore}</span></td>
                <td><b>${fmtNum(tot)}</b></td>
                <td>${fmtNum(it.refundQty || 0)}</td>
                <td>${statusTag(it.orderStatus)}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
    openModal(titlePlain, body, '', 'wide batch-detail-dlg', titleHtml);
  }

  // 解析学校/代理商默认收货地址
  function resolveShippingAddress(batch, shipTarget) {
    if (shipTarget === 'AGENT' && batch.mode === '代理') {
      const agShip = D.getAgentDefaultShip(batch.agentId, batch.agentName);
      const name = String(agShip.name || '').trim();
      const tel = String(agShip.tel || '').trim();
      const addr = String(agShip.addr || '').trim();
      return {
        target: 'AGENT',
        name,
        tel,
        addr,
        missingName: !name,
        missingTel: !tel,
        missingAddr: !addr,
        hasCompleteAddr: Boolean(name && tel && addr),
      };
    }
    const sc = BIZ.schools.find(s => s.id === batch.schoolId);
    const ship = sc?.ship || {};
    const name = String(ship.name || batch.shipReceiver || '').trim();
    const tel = String(ship.tel || batch.shipPhone || '').trim();
    const addr = String(ship.addr || batch.shipAddress || '').trim();
    return {
      target: 'SCHOOL',
      name,
      tel,
      addr,
      missingName: !name,
      missingTel: !tel,
      missingAddr: !addr,
      hasCompleteAddr: Boolean(name && tel && addr),
    };
  }

  // 2A. 《待下单 -> 去下单》弹窗（直营 ¥0 校验地址；代理核验「代扣代理商钱包」权限 + buildMpQuoteSnapshot 快照一致性 + 幂等扣款）
  function showPlaceOrderModal(mpNo) {
    if (!D.hasOpsPerm('德育点评卡/办理统计/下单')) {
      return toast('当前角色暂无下单权限', 'err');
    }
    BIZ = D.loadBiz();
    const b = buildMpBatches().find(x => x.mpNo === mpNo);
    if (!b) return toast('未找到该提报批次', 'err');
    if (b.status !== '待下单') return toast(`该批次当前状态为「${b.status}」，无需重复下单`, 'err');

    const snap = HUB.buildMpQuoteSnapshot(b.mpRecord);
    UI.placeOrderDraft = {
      mpNo: b.mpNo,
      snapKey: snap.snapshotKey,
      shipTarget: b.mode === '直营' ? 'SCHOOL' : (b.shipTarget || 'SCHOOL'),
      withholdReason: '',
      errors: {},
    };
    renderPlaceOrderModal();
  }

  function renderPlaceOrderModal() {
    const draft = UI.placeOrderDraft;
    if (!draft) return;
    const b = buildMpBatches().find(x => x.mpNo === draft.mpNo);
    if (!b) return;
    const snap = HUB.buildMpQuoteSnapshot(b.mpRecord);
    const isAgent = b.mode === '代理';
    const sh = resolveShippingAddress(b, isAgent ? draft.shipTarget : 'SCHOOL');
    const wlStats = isAgent ? D.computeWalletStats(BIZ, b.agentId) : null;
    const needWithhold = isAgent && snap.payableYuan > 0;
    const hasWithholdPerm = !needWithhold || D.hasOpsPerm('德育点评卡/办理统计/代扣代理商钱包');
    const afterBal = isAgent ? Number(((wlStats?.balance || 0) - snap.payableYuan).toFixed(2)) : 0;
    const insufficientBal = needWithhold && (wlStats?.balance || 0) < snap.payableYuan;

    let permBanner = '';
    if (!snap.canConfirm) {
      permBanner = `<div style="padding:9px 12px;margin-bottom:14px;border-radius:6px;background:#fff1f0;border:1px solid #ffa39e;color:#cf1322;font-size:12.5px">${esc(snap.blockReason)}</div>`;
    } else if (needWithhold && !hasWithholdPerm) {
      permBanner = `<div style="padding:9px 12px;margin-bottom:14px;border-radius:6px;background:#fff7e6;border:1px solid #ffd591;color:#d46b08;font-size:12.5px">当前角色未开通「代扣代理商钱包」权限，无法确认正额代理订单（可切换至具备该权限的角色后操作）。</div>`;
    } else if (insufficientBal) {
      permBanner = `<div style="padding:9px 12px;margin-bottom:14px;border-radius:6px;background:#fff1f0;border:1px solid #ffa39e;color:#cf1322;font-size:12.5px">代理商「${esc(b.agentName)}」钱包余额不足（可用 ${fmtMoney(wlStats?.balance || 0)}，应扣 ${fmtMoney(snap.payableYuan)}），请先充值后再下单。</div>`;
    }

    const body = `
      ${permBanner}
      <div class="kv-grid" style="margin-bottom:14px">
        <div class="kv-item"><span>学校名称</span><span>${modeSchoolCell(b.mode, b.schoolName, b.agentName)}</span></div>
        <div class="kv-item"><span>有效生卡明细</span><span><b>${snap.validSpeciesCount || 0}</b> 款 · 办理张数 <b>${fmtNum(snap.totalQty)}</b> 张</span></div>
        <div class="kv-item"><span>本批应付金额</span><span><b style="color:var(--color-primary)">${fmtMoney(snap.payableYuan)}</b></span></div>
        ${isAgent ? `
          <div class="kv-item"><span>所属代理商</span><span>${esc(b.agentName)}</span></div>
          <div class="kv-item"><span>代理商钱包余额</span><span>可用 <b>${fmtMoney(wlStats?.balance || 0)}</b> → 扣款后 <b style="color:${afterBal < 0 ? 'var(--color-danger)' : 'var(--color-primary)'}">${fmtMoney(afterBal)}</b></span></div>
        ` : ''}
      </div>

      ${isAgent ? `
        <div class="ok-row">
          <label><i>*</i>收货对象</label>
          <div class="ok-v" style="display:flex;align-items:center;gap:18px;height:32px">
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:13px">
              <input type="radio" name="po-ship-target" value="SCHOOL" ${draft.shipTarget === 'SCHOOL' ? 'checked' : ''}> 学校地址
            </label>
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:13px">
              <input type="radio" name="po-ship-target" value="AGENT" ${draft.shipTarget === 'AGENT' ? 'checked' : ''}> 代理商地址
            </label>
          </div>
        </div>
      ` : ''}

      <div class="ok-row">
        <label><i>*</i>收货人</label>
        <div class="ok-v ${sh.missingName ? 'is-empty' : ''}">
          <input type="text" readonly value="${esc(sh.name)}" placeholder="未维护收货人姓名" aria-label="收货人">
          ${sh.missingName ? '<div class="ok-err">收货人姓名未维护</div>' : ''}
        </div>
      </div>
      <div class="ok-row">
        <label><i>*</i>联系方式</label>
        <div class="ok-v ${sh.missingTel ? 'is-empty' : ''}">
          <input type="text" readonly value="${esc(sh.tel)}" placeholder="未维护收货人联系方式" aria-label="收货人联系方式">
          ${sh.missingTel ? '<div class="ok-err">收货人联系方式未维护</div>' : ''}
        </div>
      </div>
      <div class="ok-row" style="margin-bottom:${needWithhold ? '14px' : '4px'}">
        <label><i>*</i>收货地址</label>
        <div class="ok-v ${sh.missingAddr ? 'is-empty' : ''}">
          <textarea readonly placeholder="未维护收货地址" aria-label="收货地址">${esc(sh.addr)}</textarea>
          ${sh.missingAddr ? '<div class="ok-err">收货地址未维护，请先维护默认收货地址</div>' : ''}
        </div>
      </div>

      ${needWithhold ? `
        <div class="ok-row" style="margin-bottom:4px">
          <label><i>*</i>代扣原因</label>
          <div class="ok-v">
            <input type="text" id="po-reason" class="ipt ${draft.errors.reason ? 'err' : ''}" style="background:#fff;color:var(--color-text-primary);cursor:text;height:32px" maxlength="100" value="${esc(draft.withholdReason)}" placeholder="请输入代扣代理商钱包原因（必填，1～100 字）">
            ${draft.errors.reason ? `<div class="ok-err">${esc(draft.errors.reason)}</div>` : ''}
          </div>
        </div>
      ` : ''}
    `;

    const disableConfirm = !snap.canConfirm || !hasWithholdPerm;
    const confirmLabel = needWithhold ? `确认代扣并下单（${fmtMoney(snap.payableYuan)}）` : '确认下单';
    openModal('批次下单确认', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="doPlaceOrder:${esc(b.mpNo)}" ${disableConfirm ? `disabled title="${esc(!snap.canConfirm ? snap.blockReason : '当前角色无代扣代理商钱包权限')}"` : ''}>${esc(confirmLabel)}</button>
    `);
  }

  function executePlaceOrder(mpNo) {
    if (!D.hasOpsPerm('德育点评卡/办理统计/下单')) {
      return toast('当前角色暂无下单权限', 'err');
    }
    const draft = UI.placeOrderDraft;
    if (!draft || draft.mpNo !== mpNo) return;
    const reasonEl = document.getElementById('po-reason');
    if (reasonEl) draft.withholdReason = reasonEl.value.trim();

    // 重新读取最新跨端同源状态，执行幂等防重与快照一致性核验
    const latestBiz = D.loadBiz();
    const latestBatches = (() => { BIZ = latestBiz; return buildMpBatches(); })();
    const latestB = latestBatches.find(x => x.mpNo === mpNo);
    if (!latestB) {
      closeModal();
      render();
      return toast('订单有变化，请刷新后重试', 'err');
    }
    if (latestB.status !== '待下单' || latestB.walletPaid) {
      closeModal();
      render();
      return toast('该批次已完成下单，请勿重复操作', 'err');
    }

    const freshSnap = HUB.buildMpQuoteSnapshot(latestB.mpRecord);
    if (!freshSnap.canConfirm || freshSnap.snapshotKey !== draft.snapKey) {
      closeModal();
      render();
      return toast('订单有变化，请刷新后重试', 'err');
    }

    const isAgent = latestB.mode === '代理';
    const needWithhold = isAgent && freshSnap.payableYuan > 0;
    if (needWithhold && !D.hasOpsPerm('德育点评卡/办理统计/代扣代理商钱包')) {
      return toast('当前角色未开通「代扣代理商钱包」权限', 'err');
    }

    const sh = resolveShippingAddress(latestB, isAgent ? draft.shipTarget : 'SCHOOL');
    if (!sh.hasCompleteAddr) {
      return toast('收货地址未完善，请维护收货地址后再下单', 'err');
    }

    if (needWithhold) {
      if (!draft.withholdReason) {
        draft.errors.reason = '请填写代扣原因';
        renderPlaceOrderModal();
        document.getElementById('po-reason')?.focus();
        return;
      }
      const stats = D.computeWalletStats(BIZ, latestB.agentId);
      if (stats.balance < freshSnap.payableYuan) {
        return toast(`代理商钱包余额不足（可用 ${fmtMoney(stats.balance)}，应扣 ${fmtMoney(freshSnap.payableYuan)}）`, 'err');
      }
    }

    const opsU = D.currentOpsUser();
    const t = D.nowStr();
    let walletTxNo = '';
    const firstActiveOrder = latestB.activeOrders[0];

    if (needWithhold) {
      walletTxNo = D.genNo('WL');
      BIZ.ledgers.push({
        txNo: walletTxNo,
        wlNo: walletTxNo,
        agentId: latestB.agentId,
        type: '消费',
        bizType: '点评卡支付',
        amount: -freshSnap.payableYuan,
        time: t,
        orderNo: firstActiveOrder?.orderNo || '',
        mpNo: latestB.mpNo,
        refNo: latestB.mpNo,
        summary: `运营代扣点评卡采购款 · ${latestB.schoolName}（批次 ${latestB.mpNo}，原因：${draft.withholdReason}）`,
        operator: opsU.label,
      });
    }

    BIZ.orders.forEach(o => {
      if (o.mpNo === mpNo && o.status === '待下单') {
        o.status = '待生产';
        o.payTime = t;
        o.payOperator = opsU.label;
        o.shipTarget = sh.target;
        o.shipReceiver = sh.name;
        o.shipPhone = sh.tel;
        o.shipAddress = sh.addr;
        if (walletTxNo) {
          o.walletTxNo = walletTxNo;
          o.withholdReason = draft.withholdReason;
        }
        if (isAgent && HUB?.resolveChannelUnitPrice) {
          (o.items || []).forEach(it => {
            const pr = HUB.resolveChannelUnitPrice(it.modelId || it.category, o.mode, o.agentId);
            if (pr.ok) it.unitPrice = pr.unitPrice;
          });
        }
      }
    });

    if (isAgent) D.computeWalletStats(BIZ, latestB.agentId);
    D.saveBiz(BIZ);

    if (latestB.mode === '直营') {
      D.recordOpsTodoHandled({
        bizNo: latestB.mpNo,
        opsTodoCategory: '点评卡下单',
        opsHandledTitle: `已确认直营学校点评卡订单 ${latestB.mpNo}`,
        opsTargetPage: 'moralCard.statistics',
      });
      D.mirrorOpsLog('点评卡确认下单', latestB.mpNo, `直营学校：${latestB.schoolName}；收货人：${sh.name} ${sh.tel}；状态：待下单 -> 待生产`);
    } else {
      D.mirrorOpsLog('点评卡代扣下单', latestB.mpNo, `学校：${latestB.schoolName}（${latestB.agentName}）；代扣金额：${fmtMoney(freshSnap.payableYuan)}；原因：${draft.withholdReason || '--'}；状态：待下单 -> 待生产`);
    }

    closeModal();
    render();
    toast(`批次 ${mpNo} 已完成下单，进入「待生产」`, 'ok');
  }

  // 2B. 《待生产 -> 提交生产》弹窗（严格单条 MP 生成 1 个独立 MC，绝不跨 MP 合并）
  function computeActiveDkSig(mpBatch) {
    const isAgent = mpBatch && mpBatch.mode === '代理';
    let payableYuan = 0;
    const parts = (mpBatch.activeOrders || [])
      .map(o => {
        const m = calcOrderMetrics(o);
        let ordPay = 0;
        if (isAgent) {
          (o.items || []).forEach(it => {
            const qty = Math.max(0, Number(it.paidQty || 0) + Number(it.freeQty || 0));
            const pr = HUB?.resolveChannelUnitPrice ? HUB.resolveChannelUnitPrice(it.modelId || it.category, o.mode, o.agentId) : { ok: false };
            const unitP = pr.ok ? Number(pr.unitPrice || 0) : Number(it.unitPrice || 0);
            ordPay = Number((ordPay + qty * unitP).toFixed(2));
          });
        }
        payableYuan = Number((payableYuan + ordPay).toFixed(2));
        return `${o.orderNo}:${o.status}:${m.totalQty}:${m.paidQty}:${ordPay.toFixed(2)}`;
      })
      .sort()
      .join('|');
    return `${payableYuan.toFixed(2)}#${parts}`;
  }

  function renderSubmitProdModalBody() {
    const draft = UI.submitProdDraft;
    if (!draft) return;
    const b = buildMpBatches().find(x => x.mpNo === draft.mpNo);
    if (!b) return;
    const isAgent = b.mode === '代理';

    // ① 收货地址选择区：检查学校默认地址与代理商收货地址完整性
    const schoolSh = resolveShippingAddress(b, 'SCHOOL');
    const agentSh = isAgent ? resolveShippingAddress(b, 'AGENT') : null;
    const bothComplete = isAgent && schoolSh.hasCompleteAddr && agentSh.hasCompleteAddr;
    let target = draft.shipTarget || 'SCHOOL';
    if (!isAgent) {
      target = 'SCHOOL';
    } else if (!bothComplete) {
      if (schoolSh.hasCompleteAddr && !agentSh.hasCompleteAddr) target = 'SCHOOL';
      else if (!schoolSh.hasCompleteAddr && agentSh.hasCompleteAddr) target = 'AGENT';
    }
    draft.shipTarget = target;
    const sh = resolveShippingAddress(b, target);
    const addrComplete = Boolean(sh.hasCompleteAddr);

    // ② 有效款式明细表（二维码点评卡在前、RFID点评卡在后）与金额核算
    const lineRows = [];
    let payableYuan = 0;
    let totalCards = 0;
    (b.activeOrders || []).forEach(o => {
      (o.items || []).forEach(it => {
        const qty = Math.max(0, Number(it.paidQty || 0) + Number(it.freeQty || 0));
        let unitP = 0;
        if (isAgent) {
          if (HUB?.resolveChannelUnitPrice) {
            const pr = HUB.resolveChannelUnitPrice(it.modelId || it.category, o.mode, o.agentId);
            unitP = pr.ok ? Number(pr.unitPrice || 0) : Number(it.unitPrice || 0);
          } else {
            unitP = Number(it.unitPrice || 0);
          }
        }
        const subAmt = Number((qty * unitP).toFixed(2));
        payableYuan = Number((payableYuan + subAmt).toFixed(2));
        totalCards += qty;
        lineRows.push({
          category: dispCat(it.category),
          cardName: dispCat(it.cardName),
          dimension: it.dimension || '--',
          evalItem: dispEvalItem(it.evalItem),
          growthScore: Number(it.growthScore || 1),
          qty,
          unitPrice: unitP,
          subAmt,
        });
      });
    });
    lineRows.sort((x, y) => {
      const rank = c => /二维码/.test(c) ? 1 : /RFID/i.test(c) ? 2 : 9;
      return rank(x.category) - rank(y.category);
    });

    const wlStats = isAgent ? D.computeWalletStats(BIZ, b.agentId) : null;
    const curBal = isAgent ? Number(wlStats?.balance || 0) : 0;
    const afterBal = isAgent ? Number((curBal - payableYuan).toFixed(2)) : 0;
    const insufficientBal = isAgent && payableYuan > 0 && curBal < payableYuan;

    const shipSwitchHtml = isAgent
      ? (bothComplete
          ? `<button type="button" class="btn sm ${target === 'SCHOOL' ? 'pri' : ''}" data-act="pickProdShipTarget:SCHOOL">学校默认地址</button>
             <button type="button" class="btn sm ${target === 'AGENT' ? 'pri' : ''}" data-act="pickProdShipTarget:AGENT">代理商收货地址</button>`
          : `<button type="button" class="btn sm" disabled style="background:#f3f4f6;color:#9ca3af;border-color:#e5e7eb;cursor:not-allowed">${target === 'AGENT' ? '代理商收货地址' : '学校默认地址'}</button>
             <span style="font-size:12px;color:var(--color-text-muted);line-height:28px">仅单一收货地址完整，已默认锁定</span>`)
      : `<button type="button" class="btn sm" disabled style="background:#f3f4f6;color:#9ca3af;border-color:#e5e7eb;cursor:not-allowed">学校默认地址</button>`;

    const payInfoHtml = isAgent ? `
      <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--color-border-light)">
        <div style="font-size:13.5px;font-weight:600;color:var(--color-text-primary);margin-bottom:10px">代理商钱包支付与订单信息</div>
        ${insufficientBal ? `<div style="padding:9px 12px;margin-bottom:12px;border-radius:6px;background:#fff1f0;border:1px solid #ffa39e;color:#cf1322;font-size:12.5px">代理商「${esc(b.agentName)}」钱包可用余额不足（当前可用 ${fmtMoney(curBal)}，本次应付 ${fmtMoney(payableYuan)}），请先充值后再支付并生产。</div>` : ''}
        <div class="kv-grid" style="margin-bottom:12px">
          <div class="kv-item"><span>所属代理商</span><span><b>${esc(b.agentName || '--')}</b></span></div>
          <div class="kv-item"><span>当前钱包可用余额</span><span><b>${fmtMoney(curBal)}</b></span></div>
          <div class="kv-item"><span>本次应付总额</span><span><b style="color:var(--color-primary)">${fmtMoney(payableYuan)}</b>（${lineRows.length} 款 · 共 ${fmtNum(totalCards)} 张）</span></div>
          <div class="kv-item"><span>扣款后预计可用余额</span><span><b style="color:${afterBal < 0 ? '#cf1322' : '#16a34a'}">${fmtMoney(afterBal)}</b></span></div>
        </div>
      </div>
    ` : `
      <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--color-border-light)">
        <div style="font-size:13.5px;font-weight:600;color:var(--color-text-primary);margin-bottom:10px">确认生产明细</div>
        <div class="kv-grid" style="margin-bottom:12px">
          <div class="kv-item"><span>学校名称</span><span>${modeSchoolCell(b.mode, b.schoolName, '')}</span></div>
          <div class="kv-item"><span>本批结算金额</span><span><b style="color:var(--color-primary)">¥0.00</b>（直营零元，无需扣款 · ${lineRows.length} 款共 ${fmtNum(totalCards)} 张）</span></div>
        </div>
      </div>
    `;

    const itemsTblHtml = `
      <div style="max-height:220px;overflow:auto;border:1px solid var(--color-border-light);border-radius:6px">
        <table class="mc-tbl" style="margin:0">
          <thead><tr><th>产品类别</th><th>点评卡名称</th><th>点评维度</th><th>点评项</th><th>面值</th><th>办理张数</th><th class="amt">${isAgent ? '渠道单价' : '单价'}</th><th class="amt">小计金额</th></tr></thead>
          <tbody>
            ${lineRows.map(r => `<tr>
              <td>${esc(r.category)}</td>
              <td><b>${esc(r.cardName)}</b></td>
              <td>${esc(r.dimension)}</td>
              <td>${esc(r.evalItem)}</td>
              <td>+${r.growthScore}</td>
              <td><b>${fmtNum(r.qty)}</b></td>
              <td class="amt">${fmtMoney(r.unitPrice)}</td>
              <td class="amt"><b>${fmtMoney(r.subAmt)}</b></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;

    const body = `
      ${draft.staleDetected ? `<div style="padding:9px 12px;margin-bottom:12px;border-radius:6px;background:#fff7e6;border:1px solid #ffd591;color:#ad6800;font-size:12.5px"><b>该批次明细或金额已发生变化，请重新确认</b>（弹窗已为您刷新为最新有效明细与金额）。</div>` : ''}
      <div style="font-size:13.5px;font-weight:600;color:var(--color-text-primary);margin-bottom:12px">收货地址确认（${esc(b.schoolName)}）</div>
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">
        <label style="width:108px;flex:none;text-align:right;font-size:13px;color:var(--color-text-primary)"><i style="font-style:normal;color:#f5222d;margin-right:3px">*</i>收货方</label>
        <div style="flex:1;display:flex;gap:10px;flex-wrap:wrap;align-items:center">${shipSwitchHtml}</div>
      </div>
      ${addrComplete ? `
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">
          <label style="width:108px;flex:none;text-align:right;font-size:13px;color:var(--color-text-primary)"><i style="font-style:normal;color:#f5222d;margin-right:3px">*</i>收货人</label>
          <input readonly value="${esc(sh.name)}" style="flex:1;height:32px;border:1px solid var(--color-input-border,#d9d9d9);border-radius:6px;padding:0 12px;font-size:13px;background:#f5f6f8;color:#6b7280;cursor:not-allowed">
        </div>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">
          <label style="width:108px;flex:none;text-align:right;font-size:13px;color:var(--color-text-primary)"><i style="font-style:normal;color:#f5222d;margin-right:3px">*</i>联系方式</label>
          <input readonly value="${esc(sh.tel)}" style="flex:1;height:32px;border:1px solid var(--color-input-border,#d9d9d9);border-radius:6px;padding:0 12px;font-size:13px;background:#f5f6f8;color:#6b7280;cursor:not-allowed">
        </div>
        <div style="display:flex;align-items:flex-start;gap:12px;margin-bottom:4px">
          <label style="width:108px;flex:none;text-align:right;font-size:13px;color:var(--color-text-primary);line-height:32px"><i style="font-style:normal;color:#f5222d;margin-right:3px">*</i>详细地址</label>
          <textarea readonly style="flex:1;height:60px;border:1px solid var(--color-input-border,#d9d9d9);border-radius:6px;padding:7px 12px;font-size:13px;line-height:1.5;background:#f5f6f8;color:#6b7280;cursor:not-allowed;resize:none;font-family:inherit">${esc(sh.addr)}</textarea>
        </div>
      ` : `<div style="margin-left:120px;padding:10px 12px;border:1px solid #ffccc7;border-radius:4px;background:#fff2f0;color:#f5222d;font-size:12.5px">默认收货地址信息不完整，请先在对应账号档案中完善收货人、电话与详细地址后再操作。</div>`}
      ${payInfoHtml}
      ${itemsTblHtml}
    `;

    const modalTitle = isAgent ? '支付并生产' : '确认生产';
    const confirmLabel = isAgent ? `确认支付并生产（${fmtMoney(payableYuan)}）` : '确认生产';
    const disableConfirm = !addrComplete || insufficientBal || !lineRows.length;
    openModal(modalTitle, body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="doSubmitProd:${esc(b.mpNo)}" ${disableConfirm ? 'disabled' : ''}>${esc(confirmLabel)}</button>
    `, 'wide');
  }

  function showSubmitProdModal(mpNo) {
    if (!hasConfirmProdPerm()) {
      return toast('当前角色暂无确认生产权限', 'err');
    }
    BIZ = D.loadBiz();
    const b = buildMpBatches().find(x => x.mpNo === mpNo);
    if (!b) return toast('未找到该批次', 'err');
    if (b.status !== '待生产') return toast(`该批次当前状态为「${b.status}」，无法操作`, 'err');
    if (!b.activeOrders.length || b.totalQty <= 0) {
      return toast('该批次下已无有效办理记录，无法操作', 'err');
    }
    UI.submitProdDraft = {
      mpNo: b.mpNo,
      snapKey: computeActiveDkSig(b),
      shipTarget: b.mode === '直营' ? 'SCHOOL' : (b.shipTarget || 'SCHOOL'),
      staleDetected: false,
    };
    renderSubmitProdModalBody();
  }

  function executeSubmitProd(mpNo) {
    if (!hasConfirmProdPerm()) {
      return toast('当前角色暂无确认生产权限', 'err');
    }
    const draft = UI.submitProdDraft;
    BIZ = D.loadBiz();
    const b = buildMpBatches().find(x => x.mpNo === mpNo);
    if (!b) {
      closeModal();
      render();
      return toast('该批次明细或金额已发生变化，请重新确认', 'err');
    }
    if (b.status === '生产中' || b.mcNo) {
      closeModal();
      render();
      return toast('该批次已确认生产，请勿重复操作', 'err');
    }
    if (b.status !== '待生产' || !b.activeOrders.length || b.totalQty <= 0) {
      closeModal();
      render();
      return toast('该批次明细或金额已发生变化，请重新确认', 'err');
    }
    const liveSnapKey = computeActiveDkSig(b);
    if (!draft || draft.mpNo !== mpNo || liveSnapKey !== draft.snapKey) {
      if (draft) {
        draft.snapKey = liveSnapKey;
        draft.staleDetected = true;
      }
      renderSubmitProdModalBody();
      return toast('该批次明细或金额已发生变化，请重新确认', 'err');
    }

    const isAgent = b.mode === '代理';
    const target = isAgent ? (draft.shipTarget || b.shipTarget || 'SCHOOL') : 'SCHOOL';
    const sh = resolveShippingAddress(b, target);
    if (!sh.hasCompleteAddr) {
      return toast('请先完善收货地址后再操作', 'err');
    }

    // 代理模式：核算应付总额并校验钱包余额
    let payableYuan = 0;
    if (isAgent) {
      (b.activeOrders || []).forEach(o => {
        (o.items || []).forEach(it => {
          const qty = Math.max(0, Number(it.paidQty || 0) + Number(it.freeQty || 0));
          const pr = HUB?.resolveChannelUnitPrice ? HUB.resolveChannelUnitPrice(it.modelId || it.category, o.mode, o.agentId) : { ok: false };
          const unitP = pr.ok ? Number(pr.unitPrice || 0) : Number(it.unitPrice || 0);
          payableYuan = Number((payableYuan + qty * unitP).toFixed(2));
        });
      });
      if (payableYuan > 0) {
        const stats = D.computeWalletStats(BIZ, b.agentId);
        if (stats.balance < payableYuan) {
          return toast(`代理商「${b.agentName}」钱包余额不足（可用 ${fmtMoney(stats.balance)}，应付 ${fmtMoney(payableYuan)}）`, 'err');
        }
      }
    }

    const opsU = D.currentOpsUser();
    const mcNo = D.genNo('MC');
    const t = D.nowStr();
    let walletTxNo = '';
    const firstActiveOrder = b.activeOrders[0];

    if (isAgent && payableYuan > 0) {
      walletTxNo = D.genNo('WL');
      BIZ.ledgers.push({
        txNo: walletTxNo,
        wlNo: walletTxNo,
        agentId: b.agentId,
        type: '消费',
        bizType: '点评卡支付',
        amount: -payableYuan,
        time: t,
        orderNo: firstActiveOrder?.orderNo || '',
        mpNo: b.mpNo,
        refNo: mcNo,
        summary: `点评卡支付 · ${b.schoolName}（订单批次 ${mcNo}，共 ${b.totalQty} 张）`,
        operator: opsU.label,
      });
    }

    BIZ.orders.forEach(o => {
      if (o.mpNo === mpNo && o.status === '待生产') {
        o.batchNo = mcNo;
        o.status = '生产中';
        o.confirmTime = t;
        o.shipTarget = target;
        o.shipReceiver = sh.name;
        o.shipPhone = sh.tel;
        o.shipAddress = sh.addr;
        if (isAgent) {
          o.payTime = t;
          o.payOperator = opsU.label;
          if (walletTxNo) o.walletTxNo = walletTxNo;
          if (HUB?.resolveChannelUnitPrice) {
            (o.items || []).forEach(it => {
              const pr = HUB.resolveChannelUnitPrice(it.modelId || it.category, o.mode, o.agentId);
              if (pr.ok) it.unitPrice = pr.unitPrice;
            });
          }
        }
      }
    });

    if (isAgent) D.computeWalletStats(BIZ, b.agentId);
    D.saveBiz(BIZ);
    if (isAgent) {
      D.mirrorOpsLog('支付并生产', mcNo, `学校：${b.schoolName}（${b.agentName}）；有效款式：${b.activeOrders.length}款（${b.totalQty}张）；钱包扣款：${fmtMoney(payableYuan)}（流水 ${walletTxNo || '--'}）；状态：待生产 -> 生产中`);
    } else {
      D.mirrorOpsLog('确认生产', mcNo, `直营学校：${b.schoolName}；有效款式：${b.activeOrders.length}款（${b.totalQty}张）；直营零元 ¥0.00；状态：待生产 -> 生产中`);
    }
    closeModal();
    render();
    toast(isAgent
      ? `已支付并生产，扣款 ${fmtMoney(payableYuan)}，生成订单批次号 ${mcNo}`
      : `已确认生产，生成订单批次号 ${mcNo}`, 'ok');
  }

  // 3. 发货弹窗与代确认收货弹窗
  function showShipModal(mpNo) {
    if (!D.hasOpsPerm('德育点评卡/办理统计/发货')) return toast('当前角色暂无发货权限', 'err');
    BIZ = D.loadBiz();
    const b = buildMpBatches().find(x => x.mpNo === mpNo || x.mcNo === mpNo);
    if (!b || b.status !== '生产中') return toast('当前批次状态不支持发货', 'err');
    const body = `
      <div class="f-row">
        <label class="req">物流公司：</label>
        <div class="f-ctl">
          <select class="sel" id="ship-carrier" style="width:260px">
            <option value="顺丰速运">顺丰速运</option>
            <option value="京东物流">京东物流</option>
            <option value="中通快递">中通快递</option>
            <option value="圆通速递">圆通速递</option>
            <option value="邮政EMS">邮政EMS</option>
          </select>
        </div>
      </div>
      <div class="f-row" style="margin-bottom:0">
        <label class="req">物流单号：</label>
        <div class="f-ctl">
          <input class="ipt" id="ship-tracking" type="text" maxlength="32" style="width:300px" placeholder="请输入 6～32 位字母或数字单号">
          <div class="f-err" id="ship-err"></div>
        </div>
      </div>
    `;
    openModal('填写发货物流', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="doShipBatch:${esc(b.mpNo)}">确认发货</button>
    `, 'sm');
  }

  function executeShipBatch(mpNo) {
    if (!D.hasOpsPerm('德育点评卡/办理统计/发货')) return toast('当前角色暂无发货权限', 'err');
    const carrier = document.getElementById('ship-carrier')?.value || '顺丰速运';
    const tracking = String(document.getElementById('ship-tracking')?.value ?? '').trim();
    const errEl = document.getElementById('ship-err');
    if (!/^[A-Za-z0-9]{6,32}$/.test(tracking)) {
      if (errEl) errEl.textContent = '请输入有效的物流单号（6～32 位字母或数字，保留前导零）';
      return;
    }
    BIZ = D.loadBiz();
    const batches = buildMpBatches();
    const b = batches.find(x => x.mpNo === mpNo);
    if (!b || b.status !== '生产中') {
      closeModal();
      render();
      return toast('该批次状态已更新，请刷新后查看', 'err');
    }
    const dup = batches.some(x => x.mpNo !== mpNo && x.carrier === carrier && String(x.trackingNo || '').toUpperCase() === tracking.toUpperCase());
    if (dup) {
      if (errEl) errEl.textContent = `同一承运商下物流单号「${tracking}」已存在，请核对`;
      return;
    }

    const t = D.nowStr();
    BIZ.orders.forEach(o => {
      if (o.mpNo === mpNo) {
        if (o.status === '生产中') o.status = '已发货';
        o.carrier = carrier;
        o.trackingNo = tracking;
        o.shipTime = t;
      }
    });
    D.saveBiz(BIZ);
    D.mirrorOpsLog('点评卡批次发货', b.mcNo || b.mpNo, `学校：${b.schoolName}；承运商：${carrier}；物流单号：${tracking}`);
    closeModal();
    render();
    toast('批次已登记发货', 'ok');
  }

  function showConfirmRecvModal(mpNo) {
    if (!D.hasOpsPerm('德育点评卡/办理统计/代确认收货')) return toast('当前角色暂无代确认收货权限', 'err');
    BIZ = D.loadBiz();
    const b = buildMpBatches().find(x => x.mpNo === mpNo || x.mcNo === mpNo);
    if (!b || b.status !== '已发货') return toast('当前批次状态不支持确认收货', 'err');
    const body = `
      ${kvRow('生产批次号', `<span class="mono">${esc(b.mcNo || b.mpNo)}</span>`)}
      ${kvRow('学校名称', `${esc(b.schoolName)} ${modeBadgeHtml(b.mode, b.agentName)}`)}
      ${kvRow('发货物流', `${esc(b.carrier || '顺丰速运')} · <span class="mono">${esc(b.trackingNo || '--')}</span>`)}
      ${kvRow('发货时间', esc(b.shipTime || '--'))}
    `;
    openModal('代确认收货', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="doConfirmRecv:${esc(b.mpNo)}">确认已签收</button>
    `, 'sm');
  }

  function executeConfirmRecv(mpNo) {
    if (!D.hasOpsPerm('德育点评卡/办理统计/代确认收货')) return toast('当前角色暂无代确认收货权限', 'err');
    BIZ = D.loadBiz();
    const b = buildMpBatches().find(x => x.mpNo === mpNo);
    if (!b || b.status !== '已发货') {
      closeModal();
      render();
      return toast('该批次状态已变更，请刷新查看', 'err');
    }
    const hasPendingMca = (BIZ.refundAudits || []).some(a => a.status === '待审核' && (a.mpNo === mpNo || b.orders.some(o => o.orderNo === a.orderNo)));
    if (hasPendingMca) {
      return toast('该批次存在待审核的退款申请，请先处理退款审核后再确认收货', 'err');
    }
    const t = D.nowStr();
    BIZ.orders.forEach(o => {
      if (o.mpNo === mpNo) {
        if (o.status === '已发货') o.status = '已签收';
        o.recvTime = t;
      }
    });
    D.saveBiz(BIZ);
    D.mirrorOpsLog('点评卡代确认签收', b.mcNo || b.mpNo, `学校：${b.schoolName}；物流单号：${b.trackingNo || '--'}；状态：已发货 -> 已签收`);
    closeModal();
    render();
    toast('已确认签收', 'ok');
  }

  // 4. 明细导出（真实 .zip：Excel 按 RFID点评卡 / 二维码点评卡 拆分为 2 个 Sheet + 2 份矢量 PDF）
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

  function buildMultiSheetXlsxBytes(sheets) {
    const xmlEsc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const colLetter = i => (i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(65 + i - 26));
    const visualWidth = v => {
      const s = String(v ?? '');
      let w = 0;
      for (let i = 0; i < s.length; i++) w += s.charCodeAt(i) > 255 ? 2.1 : 1.05;
      return Math.ceil(w);
    };

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4"><font><sz val="10"/><color rgb="FF1D2129"/><name val="Microsoft YaHei"/></font><font><b/><sz val="12"/><color rgb="FF1D2129"/><name val="Microsoft YaHei"/></font><font><b/><sz val="10"/><color rgb="FF1D2129"/><name val="Microsoft YaHei"/></font><font><sz val="10"/><color rgb="FF4E5969"/><name val="Microsoft YaHei"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F5FA"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD0D7E2"/></left><right style="thin"><color rgb="FFD0D7E2"/></right><top style="thin"><color rgb="FFD0D7E2"/></top><bottom style="thin"><color rgb="FFD0D7E2"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs></styleSheet>`;

    const cellStr = (r, c, v, st = 3) => `<c r="${colLetter(c)}${r}" s="${st}" t="inlineStr"><is><t>${xmlEsc(v)}</t></is></c>`;
    const cellVal = (r, c, v, st = 3) => {
      if (typeof v === 'number' && Number.isFinite(v)) {
        return `<c r="${colLetter(c)}${r}" s="${st}"><v>${v}</v></c>`;
      }
      return cellStr(r, c, v, st);
    };

    const sheetEntries = sheets.map((sh, idx) => {
      const colCount = Math.max(1, (sh.headers || []).length);
      const lastCol = colLetter(colCount - 1);
      const presetWidths = Array.isArray(sh.widths) ? sh.widths : [];
      const colWidths = (sh.headers || []).map((h, cIdx) => {
        let maxW = Math.max(presetWidths[cIdx] || 10, visualWidth(h) + 5);
        (sh.rows || []).forEach(row => {
          maxW = Math.max(maxW, Math.min(44, visualWidth(row[cIdx]) + 4));
        });
        return maxW;
      });
      const colsXml = `<cols>${colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;

      const rowXmlList = [];
      const mergeRefs = [];
      let curRow = 1;

      if (Array.isArray(sh.titleRows) && sh.titleRows.length) {
        sh.titleRows.forEach(tr => {
          const st = tr.style ?? 1;
          const ht = tr.height ?? 24;
          const cells = Array.from({ length: colCount }, (_, cIdx) => cellStr(curRow, cIdx, cIdx === 0 ? tr.text : '', st)).join('');
          rowXmlList.push(`<row r="${curRow}" ht="${ht}" customHeight="1">${cells}</row>`);
          if (colCount > 1) mergeRefs.push(`A${curRow}:${lastCol}${curRow}`);
          curRow++;
        });
      }

      rowXmlList.push(`<row r="${curRow}" ht="25" customHeight="1">${sh.headers.map((h, i) => cellStr(curRow, i, h, 2)).join('')}</row>`);
      curRow++;

      if (Array.isArray(sh.rows) && sh.rows.length) {
        sh.rows.forEach(row => {
          rowXmlList.push(`<row r="${curRow}" ht="22" customHeight="1">${sh.headers.map((_, cIdx) => cellVal(curRow, cIdx, row[cIdx] ?? '', 3)).join('')}</row>`);
          curRow++;
        });
      } else if (sh.emptyText) {
        const emptyCells = Array.from({ length: colCount }, (_, cIdx) => cellStr(curRow, cIdx, cIdx === 0 ? sh.emptyText : '', 3)).join('');
        rowXmlList.push(`<row r="${curRow}" ht="24" customHeight="1">${emptyCells}</row>`);
        if (colCount > 1) mergeRefs.push(`A${curRow}:${lastCol}${curRow}`);
        curRow++;
      }

      const mergeXml = mergeRefs.length
        ? `<mergeCells count="${mergeRefs.length}">${mergeRefs.map(ref => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
        : '';
      const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${colsXml}<sheetData>${rowXmlList.join('')}</sheetData>${mergeXml}</worksheet>`;
      return {
        idx: idx + 1,
        title: String(sh.name || `Sheet${idx + 1}`).slice(0, 28),
        fileName: `xl/worksheets/sheet${idx + 1}.xml`,
        relTarget: `worksheets/sheet${idx + 1}.xml`,
        xml,
      };
    });

    const stylesRelId = `rId${sheetEntries.length + 1}`;
    const wbXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${
      sheetEntries.map(s => `<sheet name="${xmlEsc(s.title)}" sheetId="${s.idx}" r:id="rId${s.idx}"/>`).join('')
    }</sheets></workbook>`;
    const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${
      sheetEntries.map(s => `<Relationship Id="rId${s.idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${s.relTarget}"/>`).join('')
    }<Relationship Id="${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
    const ctXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${
      sheetEntries.map(s => `<Override PartName="/${s.fileName}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
    }</Types>`;

    return buildZipBytes([
      { name: '[Content_Types].xml', data: ctXml },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: wbXml },
      { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
      { name: 'xl/styles.xml', data: stylesXml },
      ...sheetEntries.map(s => ({ name: s.fileName, data: s.xml })),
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

  function buildCardVectorPdfBytes(batchNo, categoryCode) {
    const label = categoryCode === 'RFID' ? 'RFID Moral Evaluation Card (13.56MHz)' : 'QR Code Moral Evaluation Card';
    const content = `BT /F1 12 Tf 24 140 Td (${label} - Vector Print Layout 85.5mm x 54mm) Tj 0 -24 Td (Batch: ${batchNo} | Front + Back Composite Print PDF) Tj ET`;
    const pdf = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 260]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${content.length}>>stream\n${content}\nendstream\nendobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\nxref\n0 6\n0000000000 65535 f \ntrailer<</Size 6/Root 1 0 R>>\nstartxref\n9\n%%EOF`;
    return new TextEncoder().encode(pdf);
  }

  function resolveBatchVectorPdfNames(batch) {
    const schoolObj = BIZ.schools.find(s => s.id === batch.schoolId) || {
      id: batch.schoolId,
      name: batch.schoolName,
      mode: batch.mode,
      agentId: batch.agentId,
    };
    const cfg = D.resolveSchoolPkgConfig?.(schoolObj);
    const ownerLabel = batch.mode === '代理' ? (batch.agentName || batch.schoolName) : batch.schoolName;
    const pkgs = Array.isArray(cfg?.packages) ? cfg.packages : [];
    const rfidPkg = pkgs.find(p => isRfidCat(p.category) || p.productId === 'product-mc-rfid-1' || /RFID/i.test(p.name || ''));
    const qrPkg = pkgs.find(p => !isRfidCat(p.category) && (p.productId === 'product-mc-qr-1' || /二维码/.test(p.name || '') || /二维码/.test(p.category || '')));
    let rfidPdfName = dispCat(rfidPkg?.files?.vector?.name || `${ownerLabel}_RFID标准点评卡_正反面矢量版式_85.5x54mm.pdf`);
    let qrPdfName = dispCat(qrPkg?.files?.vector?.name || `${ownerLabel}_二维码标准点评卡_正反面矢量版式_85.5x54mm.pdf`);
    if (!/\.pdf$/i.test(rfidPdfName)) rfidPdfName += '.pdf';
    if (!/\.pdf$/i.test(qrPdfName)) qrPdfName += '.pdf';
    if (rfidPdfName === qrPdfName) {
      rfidPdfName = `RFID点评卡_${rfidPdfName}`;
      qrPdfName = `二维码点评卡_${qrPdfName}`;
    }
    return { rfidPdfName, qrPdfName };
  }

  function sanitizeFolderPart(s) {
    return String(s || '点评卡').replace(/[\\/:*?"<>|]/g, '_').trim() || '点评卡';
  }

  function getBatchValidPkgOrders(batch) {
    const orders = (batch && Array.isArray(batch.orders) ? batch.orders : [])
      .filter(o => {
        if (!o || o.excludedFromStats || o.status === '已取消' || o.voidReason === 'PRESALE_DESTROY') return false;
        const m = calcOrderMetrics(o);
        if (m.remainQty <= 0) return false;
        const activeCards = buildOrderCards(o).filter(c => c.status !== '售前退单销毁');
        return activeCards.length > 0;
      });
    return orders.sort((a, b) => {
      const aRfid = (a.items || []).some(it => isRfidCat(it.category)) ? 1 : 0;
      const bRfid = (b.items || []).some(it => isRfidCat(it.category)) ? 1 : 0;
      if (aRfid !== bRfid) return aRfid - bRfid;
      return (Number(a.seqNo) || 0) - (Number(b.seqNo) || 0);
    });
  }

  function buildBatchPkgStructure(batch) {
    const validOrders = getBatchValidPkgOrders(batch);
    const rootFolder = `${batch.mcNo}_【${sanitizeFolderPart(batch.schoolName)}】德育点评卡制作包`;
    const { rfidPdfName, qrPdfName } = resolveBatchVectorPdfNames(batch);
    const folders = [];
    let totalCards = 0;
    let qrCards = 0;
    let rfidCards = 0;
    validOrders.forEach((o, idx) => {
      const activeCards = buildOrderCards(o).filter(c => c.status !== '售前退单销毁');
      if (!activeCards.length) return;
      const it0 = (o.items || [])[0] || {};
      const isRfid = (o.items || []).some(it => isRfidCat(it.category));
      const sheetName = isRfid ? 'RFID点评卡' : '二维码点评卡';
      const cardName = dispCat(it0.cardName || sheetName);
      const subFolder = `${String(idx + 1).padStart(2, '0')}_${sanitizeFolderPart(cardName)}_${sheetName}`;
      const xlsxName = `${sanitizeFolderPart(cardName)}_${sheetName}明细.xlsx`;
      const pdfName = `${sanitizeFolderPart(cardName)}_${isRfid ? rfidPdfName : qrPdfName}`;
      totalCards += activeCards.length;
      if (isRfid) rfidCards += activeCards.length;
      else qrCards += activeCards.length;
      folders.push({
        order: o,
        isRfid,
        sheetName,
        cardName,
        subFolder,
        xlsxName,
        pdfName,
        activeCards,
      });
    });
    return { rootFolder, folders, totalCards, qrCards, rfidCards, itemCount: folders.length };
  }

  function ensurePkgCache(mpOrMcNo, forceRegen = false) {
    const b = buildMpBatches().find(x => x.mpNo === mpOrMcNo || (x.mcNo && x.mcNo === mpOrMcNo));
    if (!b || !b.mcNo) return null;
    const key = b.mcNo;
    const struct = buildBatchPkgStructure(b);
    BIZ.pkgExportCache ||= {};
    if (!BIZ.pkgExportCache[key] || forceRegen) {
      const exp = new Date(Date.now() + 7 * 86400 * 1000);
      const pad = n => String(n).padStart(2, '0');
      const expireAt = `${exp.getFullYear()}-${pad(exp.getMonth() + 1)}-${pad(exp.getDate())} ${pad(exp.getHours())}:${pad(exp.getMinutes())}`;
      const estMb = Math.max(0.18, Number((0.45 * struct.itemCount + struct.totalCards * 0.0012).toFixed(2)));
      BIZ.pkgExportCache[key] = {
        batchNo: key,
        mpNo: b.mpNo,
        schoolName: b.schoolName,
        expireAt,
        totalQty: struct.totalCards,
        itemCount: struct.itemCount,
        fileName: `${struct.rootFolder}.zip`,
        sizeText: `${estMb.toFixed(2)} MB`,
      };
      D.saveBiz(BIZ);
    } else {
      BIZ.pkgExportCache[key].fileName = dispCat(BIZ.pkgExportCache[key].fileName);
    }
    return { cache: BIZ.pkgExportCache[key], batch: b, struct };
  }

  function showExportPkgModal(mpOrMcNo, regen = false) {
    if (!D.hasOpsPerm('德育点评卡/办理统计/明细导出')) return toast('当前角色暂无明细导出权限', 'err');
    const res = ensurePkgCache(mpOrMcNo, regen);
    if (!res) return toast('未找到该生产批次', 'err');
    const { cache, batch, struct } = res;
    if (regen) {
      D.mirrorOpsLog('重新生成制卡包', batch.mcNo, `学校：${batch.schoolName}；批次：${batch.mcNo}；已剔除退款/取消记录，有效点评卡种类：${struct.itemCount} 种，有效制作张数：${struct.totalCards} 张（两级文件夹结构）`);
      toast('制作包已重新生成（已自动剔除已退款/已取消记录）', 'ok');
    }
    const treeHtml = struct.folders.length
      ? `<div style="margin-top:12px;padding:10px 12px;background:#fafbfe;border:1px solid var(--color-divider);border-radius:8px;font-size:12.5px;line-height:1.7">
          <div style="font-weight:600;color:var(--color-text-primary);margin-bottom:6px">制作包目录结构（1 个批次大文件夹 → 按学校生卡的每种点评卡拆分子文件夹）</div>
          <div class="mono" style="color:var(--color-text-primary)">📁 ${esc(struct.rootFolder)}/</div>
          ${struct.folders.map((f, i) => `
            <div style="padding-left:18px;margin-top:4px">
              <div class="mono" style="color:var(--color-primary);font-weight:600">${i === struct.folders.length - 1 ? '└─' : '├─'} 📁 ${esc(f.subFolder)}/ <span style="font-weight:400;color:var(--color-text-muted)">(${fmtNum(f.activeCards.length)} 张)</span></div>
              <div class="mono" style="padding-left:20px;color:var(--color-text-secondary)">├─ 📄 ${esc(f.xlsxName)} <span style="color:var(--color-text-muted)">（单 Sheet：${esc(f.sheetName)}，含卡号 + 二维码地址）</span></div>
              <div class="mono" style="padding-left:20px;color:var(--color-text-secondary)">└─ 📐 ${esc(f.pdfName)} <span style="color:var(--color-text-muted)">（对应 PDF 矢量版式文件）</span></div>
            </div>
          `).join('')}
        </div>`
      : `<div style="margin-top:12px;padding:12px;background:#fff7e6;border:1px solid #ffd591;border-radius:8px;font-size:12.5px;color:#ad6800">本批次所有点评卡均已退款或取消，当前无有效制卡记录。</div>`;
    const body = `
      <div class="mpk-banner">
        <div>
          <b>本批次制作包已生成</b>
          <span>文件保留至 ${esc(cache.expireAt)}；卡片规格：85.5mm × 54mm（二维码点评卡在前、RFID点评卡在后；重新生成将严格剔除已退款/已取消记录及对应矢量文件）</span>
        </div>
      </div>
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="mc-tbl" style="min-width:100%">
          <thead><tr><th>制作包文件名称</th><th>有效点评卡种类 / 制作张数</th><th>预计大小</th><th>操作</th></tr></thead>
          <tbody>
            <tr>
              <td style="white-space:normal;word-break:break-all"><b>${esc(cache.fileName)}</b></td>
              <td>${cache.itemCount} 种 · 共 ${fmtNum(cache.totalQty)} 张</td>
              <td>${esc(cache.sizeText)}</td>
              <td>
                <button type="button" class="btn sm pri" data-act="downloadPkgZip:${esc(batch.mpNo)}" ${struct.folders.length ? '' : 'disabled'}>下载</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      ${treeHtml}
    `;
    const regenSvg = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px"><path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 20v-4h-4"/></svg>';
    const foot = `
      <button type="button" class="btn" data-act="regenPkgZip:${esc(batch.mpNo)}">${regenSvg}重新生成制作包</button>
      <button type="button" class="btn" data-act="closeModal">关闭</button>
    `;
    openModal('明细导出', body, foot);
  }

  function downloadBlob(bytes, fileName, mime) {
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 400);
  }

  function triggerBatchZipDownload(mpOrMcNo) {
    const res = ensurePkgCache(mpOrMcNo, false);
    if (!res) return;
    const { cache, batch, struct } = res;
    if (!struct.folders.length) {
      return toast('本批次所有记录已退款或取消，无有效制卡文件可下载', 'err');
    }
    const headers = ['学校名称', '点评卡名称', '款式', '一级维度', '二级维度', '点评项', '面值', '卡号', '二维码地址'];
    const widths = [20, 20, 16, 14, 16, 22, 10, 24, 38];
    const zipEntries = [];

    struct.folders.forEach(f => {
      const rows = f.activeCards.map(c => {
        const isRfid = isRfidCat(c.category);
        const dimParts = String(c.dimension || '--').split(/[-－/]/);
        const dim1 = (dimParts[0] || '--').trim();
        const dim2 = (dimParts.slice(1).join('-') || '--').trim();
        return [
          batch.schoolName,
          dispCat(c.cardName),
          isRfid ? 'RFID点评卡' : '二维码点评卡',
          dim1,
          dim2,
          dispEvalItem(c.evalItem),
          Number(c.growthScore || 1),
          c.cardNo,
          c.qrUrl,
        ];
      });
      const singleSheet = {
        name: f.sheetName,
        headers,
        widths,
        rows,
        titleRows: [
          { text: `${batch.schoolName} · ${f.cardName}（${f.sheetName}，规格 85.5mm × 54mm）`, style: 1, height: 26 },
          { text: `订单批次号:${batch.mcNo} | 点评卡种类:${f.cardName} | 有效制卡张数:${rows.length}`, style: 4, height: 22 },
        ],
        emptyText: `本种类暂无 ${f.sheetName} 定制记录`,
      };
      const xlsxBytes = buildMultiSheetXlsxBytes([singleSheet]);
      const pdfBytes = buildCardVectorPdfBytes(batch.mcNo, f.isRfid ? 'RFID' : 'QR');
      const dirPrefix = `${struct.rootFolder}/${f.subFolder}`;
      zipEntries.push({ name: `${dirPrefix}/${f.xlsxName}`, data: xlsxBytes });
      zipEntries.push({ name: `${dirPrefix}/${f.pdfName}`, data: pdfBytes });
    });

    const zipBytes = buildZipBytes(zipEntries);
    downloadBlob(zipBytes, cache.fileName, 'application/zip');
    D.mirrorOpsLog('导出制卡包', batch.mcNo, `学校：${batch.schoolName}；有效种类：${struct.itemCount} 种，有效制作张数：${struct.totalCards} 张（二维码点评卡 ${struct.qrCards} 张、RFID点评卡 ${struct.rfidCards} 张，两级文件夹结构）`);
    toast(`正在下载 ${cache.fileName}`, 'ok');
  }

  // 5. 模拟学校提交点评卡需求（二维码点评卡排首位，面值 1～999，未指定点评项显示 --）
  let newOrderDraft = null;
  function getAvailableMoralModels(mode, agentId) {
    const rawModels = HUB?.getMoralCatalogModels ? HUB.getMoralCatalogModels() : [
      { id: 'product-mc-qr-1', category: '二维码点评卡', modelName: '二维码标准点评卡', supplyPrice: 1.20, status: '启用' },
      { id: 'product-mc-rfid-1', category: 'RFID点评卡', modelName: 'RFID标准点评卡', supplyPrice: 3.50, status: '启用' },
    ];
    const models = [...rawModels].sort((a, b) => {
      const aR = isRfidCat(a.category) ? 1 : 0;
      const bR = isRfidCat(b.category) ? 1 : 0;
      return aR - bR;
    });
    return models.map(m => {
      const pr = HUB?.resolveChannelUnitPrice ? HUB.resolveChannelUnitPrice(m.id, mode, agentId) : { ok: true, unitPrice: mode === '直营' ? 0 : m.supplyPrice };
      return {
        id: m.id,
        category: dispCat(m.category),
        modelName: dispCat(m.modelName),
        status: m.status || '启用',
        authorized: pr.ok || !/未获得型号/.test(pr.error || ''),
        unitPrice: mode === '直营' ? 0 : (pr.ok ? pr.unitPrice : Number(m.supplyPrice || 0)),
      };
    });
  }

  function openNewOrderModal() {
    const defSchool = BIZ.schools.find(s => s.mode === '直营') || BIZ.schools[0];
    const models = getAvailableMoralModels(defSchool.mode, defSchool.agentId);
    const m0 = models.find(x => x.status === '启用') || models[0];
    newOrderDraft = {
      schoolId: defSchool.id,
      modelId: m0?.id || '',
      cardName: '文明礼仪示范卡',
      dimension: '德育-礼仪',
      evalItem: '',
      growthScore: '2',
      totalQty: '300',
      errors: {},
    };
    renderNewOrderModal();
  }

  function renderNewOrderModal() {
    const d = newOrderDraft;
    const sc = BIZ.schools.find(s => s.id === d.schoolId) || BIZ.schools[0];
    const models = getAvailableMoralModels(sc.mode, sc.agentId);
    if (!models.some(m => m.id === d.modelId)) d.modelId = (models.find(m => m.status === '启用') || models[0])?.id || '';
    const curModel = models.find(m => m.id === d.modelId);
    const qtyNum = /^\d+$/.test(String(d.totalQty).trim()) ? Number(d.totalQty) : 0;
    const unitPrice = curModel ? curModel.unitPrice : 0;
    const payable = sc.mode === '直营' ? 0 : Number((unitPrice * qtyNum).toFixed(2));
    const evalOpts = D.DIMENSIONS[d.dimension] || [];

    const body = `
      <div class="f-row">
        <label class="req">提报学校：</label>
        <div class="f-ctl">
          <select class="sel" id="no-school" style="width:340px">
            ${BIZ.schools.map(s => `<option value="${esc(s.id)}" ${s.id === d.schoolId ? 'selected' : ''}>【${esc(s.mode)}】${esc(s.name)}${s.agentName ? '（' + esc(s.agentName) + '）' : ''}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="f-row">
        <label class="req">点评卡款式：</label>
        <div class="f-ctl">
          <select class="sel" id="no-model" style="width:340px">
            ${models.map(m => `<option value="${esc(m.id)}" ${m.id === d.modelId ? 'selected' : ''}>${esc(m.category)} · ${esc(m.modelName)}${m.status !== '启用' ? '（已停用）' : ''}（${sc.mode === '直营' ? '--' : fmtMoney(m.unitPrice) + '/张'}）</option>`).join('')}
          </select>
          ${d.errors.model ? `<div class="f-err">${esc(d.errors.model)}</div>` : ''}
        </div>
      </div>
      <div class="f-row">
        <label class="req">点评卡名称：</label>
        <div class="f-ctl">
          <div class="ipt-counter-wrap">
            <input class="ipt ${d.errors.cardName ? 'err' : ''}" id="no-cardname" maxlength="12" value="${esc(d.cardName)}" placeholder="请输入 1～12 字点评卡名称">
            <span class="ipt-counter" id="no-cardname-cnt">${String(d.cardName || '').length}/12</span>
          </div>
          <div class="f-err" id="no-err-cardname">${esc(d.errors.cardName || '')}</div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">指标维度：</label>
        <div class="f-ctl">
          <select class="sel" id="no-dim" style="width:340px">
            ${Object.keys(D.DIMENSIONS).map(k => `<option value="${esc(k)}" ${d.dimension === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="f-row">
        <label>点评项：</label>
        <div class="f-ctl">
          <select class="sel" id="no-eval" style="width:340px">
            <option value="">--（不指定具体点评项）</option>
            ${evalOpts.map(opt => `<option value="${esc(opt)}" ${d.evalItem === opt ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="f-row">
        <label class="req">点评面值：</label>
        <div class="f-ctl">
          <div class="growth-box">
            <span class="growth-plus">+</span>
            <input class="ipt ${d.errors.growth ? 'err' : ''}" id="no-growth" type="text" style="width:140px" value="${esc(d.growthScore)}" placeholder="正整数 1～999">
          </div>
          <div class="f-err" id="no-err-growth">${esc(d.errors.growth || '')}</div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">提报张数：</label>
        <div class="f-ctl">
          <div style="display:flex;align-items:center;gap:8px">
            <input class="ipt ${d.errors.qty ? 'err' : ''}" id="no-total-qty" type="text" style="width:140px" value="${esc(d.totalQty)}" placeholder="正整数">
            <span>张</span>
          </div>
          <span class="f-tip">${sc.mode === '直营' ? '直营学校实付 ¥0.00，提交即进入「待生产」' : `按办理张数 × 渠道单价计费，预计代理渠道应付 <b class="hl">${fmtMoney(payable)}</b>`}</span>
          ${d.errors.qty ? `<div class="f-err">${esc(d.errors.qty)}</div>` : ''}
        </div>
      </div>
    `;
    openModal('模拟学校提交点评卡办理记录', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="submitNewOrder">确认提交</button>
    `);
  }

  function pullNewOrderDraft() {
    if (!newOrderDraft) return;
    newOrderDraft.schoolId = document.getElementById('no-school')?.value || newOrderDraft.schoolId;
    newOrderDraft.modelId = document.getElementById('no-model')?.value || newOrderDraft.modelId;
    newOrderDraft.cardName = document.getElementById('no-cardname')?.value ?? '';
    newOrderDraft.dimension = document.getElementById('no-dim')?.value || '德育-礼仪';
    newOrderDraft.evalItem = document.getElementById('no-eval')?.value ?? '';
    newOrderDraft.growthScore = String(document.getElementById('no-growth')?.value ?? '').trim();
    newOrderDraft.totalQty = String(document.getElementById('no-total-qty')?.value ?? '').trim();
  }

  function submitNewOrder() {
    pullNewOrderDraft();
    const d = newOrderDraft;
    d.errors = {};
    const sc = BIZ.schools.find(s => s.id === d.schoolId);
    const models = getAvailableMoralModels(sc.mode, sc.agentId);
    const m = models.find(x => x.id === d.modelId);
    if (!m) d.errors.model = '请选择有效德育点评卡款式';
    else if (m.status !== '启用') d.errors.model = `所选款式「${m.modelName}」在产品型号管理中处于停用状态，禁止提报`;

    if (!String(d.cardName || '').trim()) d.errors.cardName = '请输入点评卡名称';
    const gCheck = HUB.validateRawPositiveInt(d.growthScore, 1, 999, '点评面值');
    if (!gCheck.ok) d.errors.growth = gCheck.error;
    const qCheck = HUB.validateRawPositiveInt(d.totalQty, 1, 100000, '提报张数');
    if (!qCheck.ok) d.errors.qty = qCheck.error;

    if (Object.keys(d.errors).length) {
      renderNewOrderModal();
      return;
    }

    const t = D.nowStr();
    const mpNo = D.genNo('MP');
    const orderNo = D.genNo('DK');
    const initSt = '待生产';

    BIZ.orders.unshift({
      orderNo,
      seqNo: 1,
      mpNo,
      batchNo: '',
      academicYear: D.DEFAULT_ACADEMIC_YEAR,
      schoolId: sc.id,
      schoolName: sc.name,
      province: sc.province,
      city: sc.city,
      district: sc.district,
      mode: sc.mode,
      agentId: sc.agentId,
      agentName: sc.agentName,
      status: initSt,
      submitTime: t,
      submitUser: '学校德育主任',
      payTime: '',
      confirmTime: '',
      walletTxNo: '',
      cancelActor: '',
      excludedFromStats: false,
      items: [{
        itemId: 'it-' + Date.now(),
        category: m.category,
        modelId: m.id,
        modelName: m.modelName,
        cardName: d.cardName.trim(),
        dimension: d.dimension,
        evalItem: d.evalItem,
        growthScore: gCheck.value,
        freeQty: 0,
        paidQty: qCheck.value,
        refundQty: 0,
        unitPrice: sc.mode === '直营' ? 0 : m.unitPrice,
      }],
    });
    D.saveBiz(BIZ);
    closeModal();
    render();
    toast(sc.mode === '直营'
      ? `直营学校已提交批次 ${mpNo}（记录 ${orderNo}，已直接进入「待生产」）`
      : `代理学校已提交批次 ${mpNo}（记录 ${orderNo}，已直接进入「待生产」，待支付并生产）`, 'ok');
  }

  // 6. 办理明细：单条 DK 取消办理 & 直接退款
  function getItemPendingAuditQty(orderNo, itemId) {
    return (BIZ.refundAudits || [])
      .filter(a => a.orderNo === orderNo && (!itemId || !a.itemId || a.itemId === itemId) && a.status === '待审核')
      .reduce((s, a) => s + Number(a.applyQty || 0), 0);
  }

  function getItemRefundablePaidQty(orderNo, it) {
    const paid = Number(it.paidQty || 0);
    const refunded = Number(it.refundQty || 0);
    const pending = getItemPendingAuditQty(orderNo, it.itemId);
    return Math.max(0, paid - refunded - pending);
  }

  function getItemRefundableTotalQty(orderNo, it) {
    const total = Number(it.paidQty || 0) + Number(it.freeQty || 0);
    const refunded = Number(it.refundQty || 0);
    const pending = getItemPendingAuditQty(orderNo, it.itemId);
    return Math.max(0, total - refunded - pending);
  }

  function canRefundOrder(o) {
    if (!o || !['生产中', '已发货', '已签收', '已完成'].includes(o.status) || o.mode !== '代理') return false;
    if (o.voidReason === 'PRESALE_DESTROY') return false;
    const m = calcOrderMetrics(o);
    if (m.paidAmount <= 0 || m.remainQty <= 0) return false;
    return (o.items || []).some(it => getItemRefundableTotalQty(o.orderNo, it) > 0);
  }

  function hasPendingRefundAudit(orderNo) {
    return (BIZ.refundAudits || []).some(a => a.orderNo === orderNo && a.status === '待审核');
  }

  function canCancelOrder(o) {
    if (!o) return false;
    if (o.status === '待生产') return true;
    if (!['生产中', '已发货', '已签收', '已完成'].includes(o.status)) return false;
    if (o.voidReason === 'PRESALE_DESTROY' || o.cancelTime) return false;
    const m = calcOrderMetrics(o);
    return m.paidAmount <= 0 && m.remainQty > 0;
  }

  function showOpsCancelModal(orderNo) {
    if (!D.hasOpsPerm('德育点评卡/办理明细/取消办理')) return toast('当前角色暂无取消办理权限', 'err');
    BIZ = D.loadBiz();
    const o = BIZ.orders.find(x => x.orderNo === orderNo);
    if (!o) return;
    if (hasPendingRefundAudit(o.orderNo)) {
      return toast('当前办理记录存在待审核的退款申请，请先处理退款审核后再操作', 'err');
    }
    if (!canCancelOrder(o)) return toast('当前记录状态不支持取消办理', 'err');
    if (['生产中', '已发货', '已签收', '已完成'].includes(o.status) && isOrderOverOneYear(o)) {
      return toast('该订单已超过 1 年售后期限，不可取消或退款', 'err');
    }
    const m = calcOrderMetrics(o);
    const isUnpaidPreProd = o.status === '待生产';
    const itemsHtml = (o.items || []).map(it => {
      const qty = Number(it.paidQty || 0) + Number(it.freeQty || 0);
      const unitP = Number(it.unitPrice || 0);
      const lineAmt = isUnpaidPreProd ? 0 : Number((qty * unitP).toFixed(2));
      return `<div style="padding:10px 12px;border:1px solid var(--color-border);border-radius:6px;margin-bottom:8px;background:#fff">
        <div style="display:flex;align-items:center;gap:10px">
          <div style="flex:1;min-width:0">
            <div style="font-size:13px;font-weight:600;color:var(--color-text-primary)">${esc(dispCat(it.category))} · ${esc(dispCat(it.modelName))}（${esc(dispCat(it.cardName))}）</div>
            <div style="font-size:12px;color:var(--color-text-muted);margin-top:2px">
              ${isUnpaidPreProd ? `未扣款，直接取消无需退款 · 本单共 <b>${fmtNum(qty)}</b> 张` : `渠道单价 ${fmtMoney(unitP)}/张 · 本单共 <b>${fmtNum(qty)}</b> 张`}
            </div>
          </div>
          <div style="text-align:right;white-space:nowrap">
            <div style="font-size:13.5px;font-weight:700;color:var(--color-primary)">${fmtMoney(lineAmt)}</div>
          </div>
        </div>
      </div>`;
    }).join('');
    const body = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:2px 0 12px;border-bottom:1px dashed var(--color-border);margin-bottom:12px">
        <span class="mono" style="font-weight:600">${esc(o.orderNo)}</span>
        <span>${modeSchoolCell(o.mode, o.schoolName, o.agentName)}</span>
        ${statusTag(o.status)}
      </div>
      <div class="sec-hd" style="margin-top:0"><span>整单取消明细</span></div>
      ${itemsHtml}
      <div class="f-row" style="margin-top:12px;margin-bottom:0">
        <label class="req">取消说明：</label>
        <div class="f-ctl">
          <input class="ipt" id="ops-cancel-reason" style="width:100%" maxlength="100" placeholder="请输入取消说明（1～100 字）">
          <div class="f-err" id="ops-cancel-err"></div>
        </div>
      </div>
    `;
    openModal('整单取消办理', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn danger" data-act="doOpsCancelOrder:${esc(orderNo)}">确认整单取消</button>
    `);
  }

  function executeOpsCancelOrder(orderNo) {
    if (!D.hasOpsPerm('德育点评卡/办理明细/取消办理')) return toast('当前角色暂无取消办理权限', 'err');
    BIZ = D.loadBiz();
    const o = BIZ.orders.find(x => x.orderNo === orderNo);
    if (!o) return;
    if (hasPendingRefundAudit(o.orderNo)) {
      return toast('当前办理记录存在待审核的退款申请，请先处理退款审核后再操作', 'err');
    }
    if (!canCancelOrder(o)) return toast('该记录状态已更新，请刷新后重试', 'err');
    if (['生产中', '已发货', '已签收', '已完成'].includes(o.status) && isOrderOverOneYear(o)) {
      closeModal();
      render();
      return toast('该订单已超过 1 年售后期限，不可取消或退款', 'err');
    }
    const input = document.getElementById('ops-cancel-reason');
    const reason = (input?.value || '').trim();
    if (!reason) {
      const err = document.getElementById('ops-cancel-err');
      if (err) err.textContent = '请填写取消说明';
      if (input) { input.classList.add('err'); input.focus(); }
      return;
    }

    const opsU = D.currentOpsUser();
    const prevSt = o.status;
    const isPreProd = prevSt === '待下单' || prevSt === '待生产';
    const wasPaid = !isPreProd && Boolean(o.payTime || o.walletTxNo);
    const t = D.nowStr();
    let addRefundQty = 0;
    let addRefundAmt = 0;
    const refundedItems = [];
    const refundedCats = new Set();

    (o.items || []).forEach(it => {
      const tot = Number(it.paidQty || 0) + Number(it.freeQty || 0);
      it.freeQty = 0;
      it.paidQty = tot;
      const remQty = Math.max(0, tot - Number(it.refundQty || 0));
      if (wasPaid && o.mode === '代理' && remQty > 0 && Number(it.unitPrice || 0) > 0) {
        addRefundQty += remQty;
        addRefundAmt += remQty * Number(it.unitPrice || 0);
        it.refundQty = tot;
        refundedCats.add(dispCat(it.category));
        refundedItems.push({
          category: dispCat(it.category),
          modelName: dispCat(it.modelName),
          cardName: dispCat(it.cardName),
          dimension: it.dimension || '--',
          evalItem: dispEvalItem(it.evalItem),
          growthScore: Number(it.growthScore || 1),
          unitPrice: Number(it.unitPrice || 0),
          paidQty: remQty,
          freeQty: 0,
          qty: remQty,
        });
      } else {
        it.refundQty = tot;
      }
      it.opsCancelled = true;
    });
    addRefundAmt = Number(addRefundAmt.toFixed(2));

    o.status = isPreProd ? '已取消' : '已完成';
    if (!isPreProd) {
      o.completeTime = o.completeTime || t;
      o.completeReason = '售后整单取消完成';
    }
    o.cancelActor = 'OPS';
    o.cancelOperator = `平台-${opsU.name || opsU.label}`;
    o.cancelTime = t;
    o.cancelReason = reason;
    o.excludedFromStats = isPreProd;
    if (['生产中', '已发货', '已签收', '已完成'].includes(prevSt)) {
      o.voidReason = 'PRESALE_DESTROY';
      o.voidCount = (o.items || []).reduce((s, it) => s + Number(it.freeQty || 0) + Number(it.paidQty || 0), 0);
    }

    if (wasPaid && o.mode === '代理' && addRefundQty > 0 && addRefundAmt > 0) {
      const refundNo = D.genNo('MR');
      const walletTxNo = D.genNo('WL');
      BIZ.refunds.unshift({
        refundNo,
        orderNo: o.orderNo,
        mpNo: o.mpNo || '',
        batchNo: o.batchNo || '',
        schoolName: o.schoolName,
        mode: o.mode,
        agentId: o.agentId,
        agentName: o.agentName,
        categories: [...refundedCats],
        refundQty: addRefundQty,
        refundAmount: addRefundAmt,
        channel: '代理商预充值钱包',
        walletTxNo,
        refundType: '运营取消退款',
        countingRule: isPreProd ? '剔除统计计数' : '保留统计计数',
        status: '退款成功',
        operator: opsU.label,
        createdAt: t,
        okAt: t,
        reason,
        items: refundedItems,
      });
      BIZ.ledgers.push({
        txNo: walletTxNo,
        wlNo: walletTxNo,
        agentId: o.agentId,
        type: '退款退回',
        bizType: '点评卡退款',
        amount: addRefundAmt,
        time: t,
        orderNo: o.orderNo,
        mpNo: o.mpNo || '',
        refundNo,
        refNo: refundNo,
        summary: `运营取消退款退回钱包 · ${o.schoolName}（${addRefundQty}张）`,
        operator: opsU.label,
      });
      D.computeWalletStats(BIZ, o.agentId);
    }

    D.saveBiz(BIZ);

    // 若直营待下单 MP 下所有 DK 已全部取消，仅清理该 MP 对应的待办
    if (prevSt === '待下单' && o.mode === '直营' && o.mpNo) {
      const stillWait = BIZ.orders.some(x => x.mpNo === o.mpNo && x.status === '待下单');
      if (!stillWait) {
        D.recordOpsTodoHandled({
          bizNo: o.mpNo,
          opsTodoCategory: '点评卡下单',
          opsHandledTitle: `直营批次 ${o.mpNo} 已取消办理`,
          opsTargetPage: 'moralCard.orders',
        });
      }
    }

    D.mirrorOpsLog('取消办理', o.orderNo, `原状态：${prevSt}；学校：${o.schoolName}${addRefundAmt > 0 ? `；运营取消退款：${fmtMoney(addRefundAmt)}` : ''}；原因：${reason}`);
    closeModal();
    render();
    toast(`已取消办理 · ${o.orderNo}`, 'ok');
  }

  // 6B. 直接退款弹窗（仅支持整单全额退款，只读展示整单张数与全额应退金额）
  let opsRefundDraft = null;

  function calcOpsRefundDraftTotals() {
    if (!opsRefundDraft) return { qty: 0, amount: 0, hasInvalid: false };
    let qty = 0, amount = 0;
    opsRefundDraft.entries.forEach(en => {
      if (en.refundable > 0) {
        en.selQty = en.refundable;
        qty += en.refundable;
        amount += en.refundable * en.unitPrice;
      } else {
        en.selQty = 0;
      }
    });
    return { qty, amount: Number(amount.toFixed(2)), hasInvalid: false };
  }

  function refreshOpsRefundSummaryDom() {
    if (!opsRefundDraft) return;
    const { qty, amount } = calcOpsRefundDraftTotals();
    const sumEl = document.getElementById('ops-refund-sum');
    const okBtn = document.getElementById('ops-refund-ok');
    if (sumEl) {
      sumEl.innerHTML = qty > 0
        ? `整单全额退款 <b>${fmtNum(qty)}</b> 张 · 退回代理商钱包 <b style="color:var(--color-primary)">${fmtMoney(amount)}</b>`
        : '当前记录无可退点评卡';
    }
    if (okBtn) {
      okBtn.textContent = qty > 0 ? `确认整单退款 ${fmtMoney(amount)}` : '确认退款';
      okBtn.disabled = qty <= 0;
    }
  }

  function showOpsRefundModal(orderNo) {
    if (!D.hasOpsPerm('德育点评卡/办理明细/退款')) return toast('当前角色暂无直接退款权限', 'err');
    BIZ = D.loadBiz();
    const o = BIZ.orders.find(x => x.orderNo === orderNo);
    if (!o) return;
    if (hasPendingRefundAudit(o.orderNo)) {
      return toast('当前办理记录存在待审核的退款申请，请先处理退款审核后再操作', 'err');
    }
    if (!canRefundOrder(o)) return toast('当前记录无可退点评卡', 'err');
    if (['生产中', '已发货', '已签收', '已完成'].includes(o.status) && isOrderOverOneYear(o)) {
      return toast('该订单已超过 1 年售后期限，不可取消或退款', 'err');
    }
    const m = calcOrderMetrics(o);
    opsRefundDraft = {
      orderNo: o.orderNo,
      entries: (o.items || []).map(it => {
        const pending = getItemPendingAuditQty(o.orderNo, it.itemId);
        const totalQty = Number(it.paidQty || 0) + Number(it.freeQty || 0);
        const refundable = getItemRefundableTotalQty(o.orderNo, it);
        return {
          itemId: it.itemId,
          category: dispCat(it.category),
          modelName: dispCat(it.modelName),
          cardName: dispCat(it.cardName),
          totalQty,
          refundedQty: Number(it.refundQty || 0),
          pendingQty: pending,
          refundable,
          unitPrice: Number(it.unitPrice || 0),
          checked: refundable > 0,
          selQty: refundable,
        };
      }),
    };

    const itemsHtml = opsRefundDraft.entries.map(en => {
      const ok = en.refundable > 0;
      const lineAmt = Number((en.refundable * en.unitPrice).toFixed(2));
      return `<div style="padding:10px 12px;border:1px solid var(--color-border);border-radius:6px;margin-bottom:8px;background:${ok ? '#fff' : '#f7f8fa'}">
        <div style="display:flex;align-items:center;gap:10px">
          <div style="flex:1;min-width:0">
            <div style="font-size:13px;font-weight:600;color:var(--color-text-primary)">${esc(en.category)} · ${esc(en.modelName)}（${esc(en.cardName)}）</div>
            <div style="font-size:12px;color:var(--color-text-muted);margin-top:2px">
              渠道单价 ${fmtMoney(en.unitPrice)}/张 · 本单共 <b>${fmtNum(en.refundable)}</b> 张
            </div>
          </div>
          <div style="text-align:right;white-space:nowrap">
            <div style="font-size:13.5px;font-weight:700;color:var(--color-primary)">${fmtMoney(lineAmt)}</div>
          </div>
        </div>
      </div>`;
    }).join('');

    const body = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:2px 0 12px;border-bottom:1px dashed var(--color-border);margin-bottom:12px">
        <span class="mono" style="font-weight:600">${esc(o.orderNo)}</span>
        <span>${modeSchoolCell(o.mode, o.schoolName, o.agentName)}</span>
        ${statusTag(o.status)}
      </div>
      <div class="sec-hd" style="margin-top:0"><span>整单退款明细</span></div>
      ${itemsHtml}
      <div class="f-row" style="margin-top:12px;margin-bottom:0">
        <label class="req">退款说明：</label>
        <div class="f-ctl">
          <input class="ipt" id="ops-refund-reason" style="width:100%" maxlength="100" placeholder="请输入退款说明（1～100 字）">
          <div class="f-err" id="ops-refund-err"></div>
        </div>
      </div>
    `;
    const { qty, amount } = calcOpsRefundDraftTotals();
    const foot = `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" id="ops-refund-ok" data-act="doOpsRefundOrder:${esc(orderNo)}" ${qty <= 0 ? 'disabled' : ''}>${qty > 0 ? `确认整单退款 ${fmtMoney(amount)}` : '确认退款'}</button>
    `;
    openModal('整单直接退款', body, foot);
    refreshOpsRefundSummaryDom();
  }

  function promptConfirmOpsRefundOrder(orderNo) {
    if (!D.hasOpsPerm('德育点评卡/办理明细/退款')) return toast('当前角色暂无直接退款权限', 'err');
    BIZ = D.loadBiz();
    const o = BIZ.orders.find(x => x.orderNo === orderNo);
    if (!o || !opsRefundDraft || opsRefundDraft.orderNo !== orderNo) return;
    if (!['待生产', '生产中', '已发货', '已签收', '已完成'].includes(o.status)) {
      closeModal();
      render();
      return toast('该记录状态已变更，不支持线上退款', 'err');
    }
    if (hasPendingRefundAudit(o.orderNo)) {
      return toast('当前办理记录存在待审核的退款申请，请先处理退款审核后再操作', 'err');
    }
    if (['生产中', '已发货', '已签收', '已完成'].includes(o.status) && isOrderOverOneYear(o)) {
      closeModal();
      render();
      return toast('该订单已超过 1 年售后期限，不可取消或退款', 'err');
    }
    const { qty: addRefundQty, amount: addRefundAmt } = calcOpsRefundDraftTotals();
    if (addRefundQty <= 0) {
      return toast('当前记录无可退点评卡', 'err');
    }
    const input = document.getElementById('ops-refund-reason');
    const reason = (input?.value || '').trim();
    if (!reason) {
      const err = document.getElementById('ops-refund-err');
      if (err) err.textContent = '请填写退款说明';
      if (input) { input.classList.add('err'); input.focus(); }
      return;
    }
    opsRefundDraft.reason = reason;
    const isPreProd = o.status === '待生产';
    const body = `
      <div style="padding:12px 14px;background:#fff2f0;border:1px solid #ffccc7;border-radius:8px;color:#cf1322;font-size:13px;line-height:1.8">
        <div style="font-weight:700;font-size:14px;margin-bottom:6px">请再次确认整单退款操作（不可撤销）</div>
        <div>1. 本次退款金额 <b>${fmtMoney(addRefundAmt)}</b> 将原路退回至原付款代理商「<b>${esc(o.agentName || '--')}</b>」预充值钱包；</div>
        <div>2. 整单共 <b>${fmtNum(addRefundQty)}</b> 张点评卡卡号将全部标记为「<b>售前退单销毁</b>」，并立即从学校端「卡片统计」撤回隐藏，扫码与刷卡一律拦截且不可恢复；</div>
        <div>3. 退款完成后，本条办理记录状态将更新为「<b>${isPreProd ? '已取消' : '已完成'}</b>」，退款说明：${esc(reason)}。</div>
      </div>
    `;
    openModal('整单退款二次确认', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn danger" data-act="confirmDoOpsRefundOrder:${esc(orderNo)}">确认执行整单退款</button>
    `, 'sm');
  }

  function executeOpsRefundOrder(orderNo) {
    if (!D.hasOpsPerm('德育点评卡/办理明细/退款')) return toast('当前角色暂无直接退款权限', 'err');
    BIZ = D.loadBiz();
    const o = BIZ.orders.find(x => x.orderNo === orderNo);
    if (!o || !opsRefundDraft || opsRefundDraft.orderNo !== orderNo) return;
    if (!['待生产', '生产中', '已发货', '已签收', '已完成'].includes(o.status)) {
      closeModal();
      render();
      return toast('该记录状态已变更，不支持线上退款', 'err');
    }
    if (hasPendingRefundAudit(o.orderNo)) {
      return toast('当前办理记录存在待审核的退款申请，请先处理退款审核后再操作', 'err');
    }
    if (['生产中', '已发货', '已签收', '已完成'].includes(o.status) && isOrderOverOneYear(o)) {
      closeModal();
      render();
      return toast('该订单已超过 1 年售后期限，不可取消或退款', 'err');
    }
    const { qty: addRefundQty, amount: addRefundAmt } = calcOpsRefundDraftTotals();
    if (addRefundQty <= 0) {
      return toast('当前记录无可退点评卡', 'err');
    }
    for (const en of opsRefundDraft.entries) {
      const it = (o.items || []).find(x => x.itemId === en.itemId);
      const liveMax = it ? getItemRefundableTotalQty(o.orderNo, it) : 0;
      if (en.selQty > liveMax) {
        return toast('订单状态已发生变化，请刷新后重试', 'err');
      }
    }

    const input = document.getElementById('ops-refund-reason');
    const reason = String(opsRefundDraft.reason || input?.value || '').trim();
    if (!reason) {
      return toast('请填写退款说明', 'err');
    }

    const opsU = D.currentOpsUser();
    const prevSt = o.status;
    const t = D.nowStr();
    const refundedCats = new Set();
    opsRefundDraft.entries.forEach(en => {
      if (en.refundable > 0 && en.selQty > 0) {
        const target = (o.items || []).find(x => x.itemId === en.itemId);
        if (target) {
          const tot = Number(target.paidQty || 0) + Number(target.freeQty || 0);
          target.freeQty = 0;
          target.paidQty = tot;
          target.refundQty = tot;
          target.opsCancelled = true;
          refundedCats.add(dispCat(target.category));
        }
      }
    });

    const isCancelFull = prevSt === '待生产';
    if (['生产中', '已发货', '已签收', '已完成'].includes(prevSt)) {
      o.voidReason = 'PRESALE_DESTROY';
      o.voidCount = (o.items || []).reduce((s, it) => s + Number(it.refundQty || 0), 0);
      o.completeTime = o.completeTime || t;
      o.completeReason = '售后整单退款完成';
    }
    o.status = isCancelFull ? '已取消' : '已完成';
    o.cancelActor = 'OPS';
    o.cancelOperator = `平台-${opsU.name || opsU.label}`;
    o.cancelTime = t;
    o.cancelReason = reason;
    o.excludedFromStats = isCancelFull;

    const refundType = isCancelFull ? '运营取消退款' : '运营全额退款';
    const refundItems = opsRefundDraft.entries
      .filter(en => en.refundable > 0 && en.checked && en.selQty > 0)
      .map(en => {
        const target = (o.items || []).find(x => x.itemId === en.itemId) || {};
        return {
          category: en.category,
          modelName: en.modelName,
          cardName: en.cardName,
          dimension: target.dimension || '--',
          evalItem: dispEvalItem(target.evalItem),
          growthScore: Number(target.growthScore || 1),
          unitPrice: en.unitPrice,
          paidQty: Number(en.selQty || 0),
          freeQty: 0,
          qty: en.selQty,
        };
      });
    const refundNo = D.genNo('MR');
    const walletTxNo = D.genNo('WL');
    BIZ.refunds.unshift({
      refundNo,
      orderNo: o.orderNo,
      mpNo: o.mpNo || '',
      batchNo: o.batchNo || '',
      schoolName: o.schoolName,
      mode: o.mode,
      agentId: o.agentId,
      agentName: o.agentName,
      categories: [...refundedCats],
      refundQty: addRefundQty,
      refundAmount: addRefundAmt,
      channel: '代理商预充值钱包',
      walletTxNo,
      refundType,
      countingRule: isCancelFull ? '剔除统计计数' : '保留统计计数',
      status: '退款成功',
      operator: opsU.label,
      createdAt: t,
      okAt: t,
      reason,
      items: refundItems,
    });
    if (addRefundAmt > 0) {
      BIZ.ledgers.push({
        txNo: walletTxNo,
        wlNo: walletTxNo,
        agentId: o.agentId,
        type: '退款退回',
        bizType: '点评卡退款',
        amount: addRefundAmt,
        time: t,
        orderNo: o.orderNo,
        mpNo: o.mpNo || '',
        refundNo,
        refNo: refundNo,
        summary: `${refundType}退回钱包 · ${o.schoolName}（${addRefundQty}张）`,
        operator: opsU.label,
      });
      D.computeWalletStats(BIZ, o.agentId);
    }

    D.saveBiz(BIZ);
    D.mirrorOpsLog('点评卡直接退款', refundNo, `${refundType} ${fmtMoney(addRefundAmt)}（${addRefundQty}张）· ${o.schoolName}：${reason}`);
    opsRefundDraft = null;
    closeModal();
    render();
    toast(`退款成功，${fmtMoney(addRefundAmt)} 已退回「${o.agentName}」钱包`, 'ok');
  }

  // 7. 跨页跳转辅助 + 二维码大图预览 + 钱包二级关联订单抽屉
  function jumpToOrderDetail(orderNo) {
    const o = BIZ.orders.find(x => x.orderNo === orderNo);
    if (!o) return toast('未找到该办理记录', 'err');
    closeModal();
    closeDrawer();
    UI.orderDetailNo = orderNo;
    UI.orderCardFilter = { kw: '', cat: '', st: '', page: 1, size: 10 };
    if (UI.page === 'mcOrder') {
      render();
      window.scrollTo(0, 0);
      return;
    }
    try { sessionStorage.setItem(JUMP_NAV_TARGET_KEY, JSON.stringify({ type: 'orderDetail', orderNo })); } catch {}
    if (window.parent && window.parent !== window && window.parent.UnifiedShell?.navigate) {
      window.parent.UnifiedShell.navigate('moralCard.orders');
    } else {
      try { sessionStorage.removeItem(JUMP_NAV_TARGET_KEY); } catch {}
      UI.page = 'mcOrder';
      render();
      window.scrollTo(0, 0);
    }
  }

  function jumpToRefundDrawer(refundNo) {
    const r = BIZ.refunds.find(x => x.refundNo === refundNo);
    if (!r) return toast('未找到该退款单', 'err');
    closeModal();
    closeDrawer();
    showRefundDrawer(refundNo);
  }

  function jumpToAuditDrawer(auditNo) {
    const a = BIZ.refundAudits.find(x => x.auditNo === auditNo);
    if (!a) return toast('未找到该退款申请', 'err');
    closeModal();
    closeDrawer();
    if (UI.page === 'mcRefundAudit') {
      render();
      showAuditDrawer(auditNo, 'audit');
      return;
    }
    try { sessionStorage.setItem(JUMP_NAV_TARGET_KEY, JSON.stringify({ type: 'auditDrawer', auditNo })); } catch {}
    if (window.parent && window.parent !== window && window.parent.UnifiedShell?.navigate) {
      window.parent.UnifiedShell.navigate('moralCard.refundAudit');
    } else {
      try { sessionStorage.removeItem(JUMP_NAV_TARGET_KEY); } catch {}
      UI.page = 'mcRefundAudit';
      render();
      showAuditDrawer(auditNo, 'audit');
    }
  }

  function showCardQrModal(orderNo, seq) {
    const o = BIZ.orders.find(x => x.orderNo === orderNo);
    if (!o) return;
    const card = buildOrderCards(o).find(c => c.seq === Number(seq));
    if (!card) return;
    const bigSvg = makeQrSvg(card.qrUrl, 196);
    const body = `
      <div style="display:flex;flex-direction:column;align-items:center;padding:14px;background:#fafbfe;border:1px solid var(--color-border);border-radius:8px;margin-bottom:14px">
        <div style="padding:12px;background:#fff;border:1px solid var(--color-divider);border-radius:8px;box-shadow:0 2px 8px rgba(15,23,42,.05)">${bigSvg}</div>
        <div class="mono" style="margin-top:10px;font-size:13px;font-weight:600;color:var(--color-text-primary)">${esc(card.cardNo)}</div>
      </div>
      ${kvRow('学校', `${esc(o.schoolName)} ${modeBadgeHtml(o.mode, o.agentName)}`)}
      ${kvRow('卡片类型', esc(card.category))}
      ${kvRow('点评卡名称', `${esc(card.cardName)}（<span class="tag tag-green">+${card.growthScore}</span>）`)}
      ${kvRow('点评卡卡号', `<span class="mono">${esc(card.cardNo)}</span>${copyBtnHtml(card.cardNo)}`)}
      ${kvRow('二维码地址', `<span class="mono">${esc(card.qrUrl)}</span>${copyBtnHtml(card.qrUrl)}`)}
      ${kvRow('卡片状态', statusTag(card.status))}
    `;
    openModal('德育点评卡二维码', body, `
      <button type="button" class="btn pri" data-act="closeModal">关闭</button>
    `, 'sm');
  }

  function showOrderDetailDrawer(orderNo, isSubDrawer = false) {
    if (!isSubDrawer) {
      jumpToOrderDetail(orderNo);
      return;
    }
    const o = BIZ.orders.find(x => x.orderNo === orderNo);
    if (!o) return toast('未找到该关联订单', 'err');
    const m = calcOrderMetrics(o);
    const cards = buildOrderCards(o);
    const body = `
      ${kvRow('办理记录编号', `<span class="mono">${esc(o.orderNo)}</span>${copyBtnHtml(o.orderNo)}<button type="button" class="lk" style="margin-left:8px" data-act="jumpOrderDetail:${esc(o.orderNo)}">前往办理记录详情 ›</button>`)}
      ${kvRow('学校', `${esc(o.schoolName)} ${modeBadgeHtml(o.mode, o.agentName)}`)}
      ${o.mode === '代理' ? kvRow('所属代理商', esc(o.agentName || '—')) : ''}
      ${kvRow('办理张数', `${fmtNum(m.totalQty)} 张`)}
      ${kvRow('实付金额', fmtMoney(m.paidAmount))}
      ${m.refundAmount > 0 ? kvRow('已退款金额', `${fmtMoney(m.refundAmount)}（已退 ${fmtNum(m.refundQty)} 张）`) : ''}
      ${kvRow('卡号区间', cards.length ? `<span class="mono">${esc(cards[0].cardNo)}</span> ～ <span class="mono">${esc(cards[cards.length - 1].cardNo)}</span>` : '—')}
      ${kvRow('记录状态', statusTag(o.status))}
      <div class="sec-t">点评卡消费明细</div>
      <div class="at-tbl-scroll">
        <table class="sub-table">
          <thead><tr><th>产品类别</th><th>产品款式</th><th>点评卡名称</th><th>点评项</th><th>点评面值</th><th>办理张数</th><th class="amt">单价</th><th class="amt">实付小计</th></tr></thead>
          <tbody>
            ${(o.items || []).map(it => {
              const tot = Number(it.paidQty || 0) + Number(it.freeQty || 0);
              return `<tr>
              <td>${esc(dispCat(it.category))}</td>
              <td>${esc(dispCat(it.modelName))}</td>
              <td><b>${esc(dispCat(it.cardName))}</b></td>
              <td>${esc(dispEvalItem(it.evalItem))}</td>
              <td><span class="tag tag-green">+${it.growthScore}</span></td>
              <td>${fmtNum(tot)}</td>
              <td class="amt">${o.mode === '直营' ? '¥0.00' : fmtMoney(it.unitPrice)}</td>
              <td class="amt">${o.mode === '直营' ? '¥0.00' : fmtMoney(tot * it.unitPrice)}</td>
            </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
    openDrawer(`关联德育点评卡订单 · ${o.orderNo}`, body, true, '');
  }

  // 8. 退款单详情抽屉（右侧 640px 滑出，仅保留右上角 × 关闭，无底部按钮栏）
  function resolveRefundBreakdownItems(r) {
    const o = BIZ.orders.find(x => x.orderNo === r.orderNo);
    const ordIt0 = (o && Array.isArray(o.items) && o.items[0]) ? o.items[0] : null;
    if (Array.isArray(r.items) && r.items.length) {
      return r.items.map(it => {
        const totQ = Number(it.qty || it.paidQty || r.refundQty || 0);
        const unitP = Number(it.unitPrice ?? ordIt0?.unitPrice ?? 0);
        return {
          category: dispCat(it.category || ordIt0?.category || '二维码点评卡'),
          modelName: dispCat(it.modelName || ordIt0?.modelName || '二维码标准点评卡'),
          cardName: dispCat(it.cardName || ordIt0?.cardName || '德育点评卡'),
          dimension: it.dimension || ordIt0?.dimension || '德育-礼仪',
          evalItem: dispEvalItem(it.evalItem !== undefined ? it.evalItem : ordIt0?.evalItem),
          growthScore: Number(it.growthScore || ordIt0?.growthScore || 1),
          unitPrice: unitP,
          paidQty: totQ,
          freeQty: 0,
          qty: totQ,
          subtotal: Number((totQ * unitP).toFixed(2)),
        };
      });
    }
    if (ordIt0) {
      const totQ = Number(r.refundQty || ordIt0.refundQty || 0);
      const unitP = Number(ordIt0.unitPrice || 0);
      return [{
        category: dispCat(ordIt0.category),
        modelName: dispCat(ordIt0.modelName),
        cardName: dispCat(ordIt0.cardName),
        dimension: ordIt0.dimension || '德育-礼仪',
        evalItem: dispEvalItem(ordIt0.evalItem),
        growthScore: Number(ordIt0.growthScore || 1),
        unitPrice: unitP,
        paidQty: totQ,
        freeQty: 0,
        qty: totQ,
        subtotal: Number((totQ * unitP).toFixed(2)),
      }];
    }
    const cat0 = dispCat((r.categories || [])[0] || '二维码点评卡');
    const unitP = r.refundQty > 0 ? Number((r.refundAmount / r.refundQty).toFixed(2)) : 0;
    return [{
      category: cat0,
      modelName: isRfidCat(cat0) ? 'RFID标准点评卡' : '二维码标准点评卡',
      cardName: '德育点评卡',
      dimension: '德育-礼仪',
      evalItem: '--',
      growthScore: 2,
      unitPrice: unitP,
      paidQty: Number(r.refundQty || 0),
      freeQty: 0,
      qty: Number(r.refundQty || 0),
      subtotal: Number(r.refundAmount || 0),
    }];
  }

  function showRefundDrawer(refundNo) {
    BIZ = D.loadBiz();
    const r = BIZ.refunds.find(x => x.refundNo === refundNo);
    if (!r) return;
    const tpLabel = D.normalizeRefundType(r.refundType);
    const stLabel = r.status === '已退款' ? '退款成功' : (r.status || '退款成功');
    const rfItems = resolveRefundBreakdownItems(r);
    const linkedAudit = r.auditNo ? BIZ.refundAudits.find(a => a.auditNo === r.auditNo) : null;
    const linkedOrder = BIZ.orders.find(x => x.orderNo === r.orderNo);
    const effBatchNo = r.batchNo || linkedOrder?.batchNo || '';
    const destroyedCards = effBatchNo && linkedOrder ? buildOrderCards(linkedOrder).filter(c => c.status === '售前退单销毁') : [];

    const body = `
      <div class="sec-t" style="margin-top:0">主信息</div>
      ${kvRow('退款单编号', `<span class="mono">${esc(r.refundNo)}</span>${copyBtnHtml(r.refundNo)}`)}
      ${kvRow('退款单状态', statusTag(stLabel))}
      ${kvRow('退款类型', esc(tpLabel))}
      ${kvRow('退款金额', `<b style="color:var(--color-primary)">${fmtMoney(r.refundAmount)}</b>`)}
      ${kvRow('退款总张数', `<b>${fmtNum(r.refundQty)}</b> 张`)}
      ${kvRow('操作人', esc(r.operator || r.applicant || '--'))}
      ${kvRow('发起时间', esc(r.createdAt || '--'))}
      ${kvRow('完成入账时间', esc(r.okAt || r.createdAt || '--'))}

      <div class="sec-t">关联业务信息</div>
      ${kvRow('办理记录编号', `<button type="button" class="act" data-act="jumpOrderDetail:${esc(r.orderNo)}"><span class="mono">${esc(r.orderNo)}</span></button>${copyBtnHtml(r.orderNo)}`)}
      ${kvRow('关联订单批次号', effBatchNo ? `<span class="mono">${esc(effBatchNo)}</span>${copyBtnHtml(effBatchNo)}` : '--')}
      ${kvRow('关联退款申请单', r.auditNo ? `<button type="button" class="act" data-act="jumpAuditDrawer:${esc(r.auditNo)}"><span class="mono">${esc(r.auditNo)}</span></button>${copyBtnHtml(r.auditNo)}` : '--')}
      ${kvRow('学校', esc(r.schoolName || '--'))}
      ${kvRow('运营模式', modeBadgeHtml(r.mode || '代理', r.agentName))}
      ${kvRow('所属代理商', esc(r.mode === '直营' ? '--' : (r.agentName || '--')))}

      <div class="sec-t">退回渠道与资金流水</div>
      ${kvRow('退回渠道', '代理商预充值钱包')}
      ${kvRow('收款代理商', esc(r.mode === '直营' ? '--' : (r.agentName || '--')))}
      ${kvRow('钱包入账流水', r.walletTxNo ? `<span class="mono">${esc(r.walletTxNo)}</span>${copyBtnHtml(r.walletTxNo)}` : '--')}

      <div class="sec-t">退款说明 / 审核意见</div>
      ${kvRow('退款说明', esc(r.reason || '--'))}
      ${linkedAudit?.auditRemark ? kvRow('审核意见', esc(linkedAudit.auditRemark)) : ''}

      <div class="sec-t">退卡明细表 <span class="sub">共 ${fmtNum(r.refundQty)} 张</span></div>
      ${destroyedCards.length ? `<div style="margin-bottom:8px;padding:6px 10px;background:#fff7e6;border:1px solid #ffd591;border-radius:6px;font-size:12px;color:#ad4e00">已生成批次未交付退卡共 <b>${fmtNum(destroyedCards.length)}</b> 张（<span class="mono">${esc(destroyedCards[0].cardNo)}</span>${destroyedCards.length > 1 ? ` ～ <span class="mono">${esc(destroyedCards[destroyedCards.length - 1].cardNo)}</span>` : ''}）已标记为「售前退单销毁」，不流入学校端。</div>` : ''}
      <div class="at-tbl-scroll">
        <table class="sub-table">
          <thead><tr><th>点评卡名称</th><th>款式</th><th>一级维度</th><th>二级维度</th><th>点评项</th><th>面值</th><th class="amt">渠道单价</th><th>退卡张数</th><th class="amt">退款小计</th></tr></thead>
          <tbody>
            ${rfItems.map(it => {
              const dimParts = String(it.dimension || '--').split(/[-－/]/);
              const d1 = (dimParts[0] || '--').trim();
              const d2 = (dimParts.slice(1).join('-') || '--').trim();
              return `<tr>
                <td><b>${esc(it.cardName)}</b></td>
                <td>${esc(isRfidCat(it.category) ? 'RFID点评卡' : '二维码点评卡')}</td>
                <td>${esc(d1)}</td>
                <td>${esc(d2)}</td>
                <td>${esc(dispEvalItem(it.evalItem))}</td>
                <td><span class="tag tag-green">+${Number(it.growthScore || 1)}</span></td>
                <td class="amt">${fmtMoney(it.unitPrice)}</td>
                <td>${fmtNum(it.qty)} 张</td>
                <td class="amt"><b>${fmtMoney(it.subtotal)}</b></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
    openAtDrawer('退款单详情', statusTag(stLabel), body, '');
  }

  // 8B. 退款审核弹窗与乐观锁审核（审核通过统一写入「代理商申请退款」并退回代理商预充值钱包）
  function showAuditDrawer(auditNo, mode = 'audit') {
    BIZ = D.loadBiz();
    const a = BIZ.refundAudits.find(x => x.auditNo === auditNo);
    if (!a) return toast('未找到该退款申请', 'err');
    const o = BIZ.orders.find(x => x.orderNo === a.orderNo);
    const om = o ? calcOrderMetrics(o) : { totalQty: a.applyQty, paidQty: a.applyQty, freeQty: 0, refundQty: 0, paidAmount: a.refundAmount, refundAmount: 0 };
    const rf = a.refundNo ? BIZ.refunds.find(x => x.refundNo === a.refundNo) : null;
    const ordIt = (o?.items || []).find(i => i.itemId === a.itemId) || o?.items?.[0] || {};
    const dimParts = String(a.dimension || ordIt.dimension || '德育-礼仪').split(/[-－/]/);
    const d1 = (dimParts[0] || '--').trim();
    const d2 = (dimParts.slice(1).join('-') || '--').trim();
    const evalTxt = dispEvalItem(a.evalItem !== undefined ? a.evalItem : ordIt.evalItem);
    const growthNum = Number(a.growthScore || ordIt.growthScore || 2);
    const canAudit = a.status === '待审核' && D.hasOpsPerm('德育点评卡/退款审核/审核');
    const isAuditMode = canAudit && mode === 'audit';

    let resultHtml = '';
    if (!isAuditMode && a.status !== '待审核') {
      resultHtml = `
        <div class="sec-t">审核与处理结果</div>
        <div class="kv-grid">
          ${a.status === '已撤回'
            ? `<div class="kv-item"><span>撤回时间</span><span>${esc(a.withdrawTime || '--')}</span></div>`
            : `<div class="kv-item"><span>审核人</span><span>${esc(a.auditor || '--')}</span></div>
               <div class="kv-item"><span>审核时间</span><span>${esc(a.auditTime || '--')}</span></div>
               <div class="kv-item" style="grid-column:1/-1"><span>${a.status === '已驳回' ? '驳回原因' : '审核意见'}</span><span>${esc(a.auditRemark || '--')}</span></div>`}
          ${rf ? `<div class="kv-item" style="grid-column:1/-1"><span>关联退款单</span><span><button type="button" class="act" data-act="jumpRefundDrawer:${esc(rf.refundNo)}"><span class="mono">${esc(rf.refundNo)}</span></button>${copyBtnHtml(rf.refundNo)} ${statusTag('退款成功')}</span></div>` : ''}
        </div>
      `;
    }

    const decisionHtml = isAuditMode ? `
      <div class="sec-t">审核决策</div>
      <div class="f-row">
        <label class="req">审核结果：</label>
        <div class="f-ctl" style="display:flex;flex-direction:row;gap:24px;align-items:center;justify-content:flex-start;min-height:32px">
          <label style="width:auto;min-width:0;text-align:left;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;font-weight:400"><input type="radio" name="mca-decision" value="1" checked> 审核通过并退款</label>
          <label style="width:auto;min-width:0;text-align:left;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;font-weight:400"><input type="radio" name="mca-decision" value="0"> 驳回申请</label>
        </div>
      </div>
      <div class="f-row" style="margin-bottom:0">
        <label>审核意见：</label>
        <div class="f-ctl" style="align-items:flex-start;text-align:left">
          <textarea class="ipt" id="audit-remark" rows="3" maxlength="200" style="width:100%;height:auto;padding:8px 10px" placeholder="请输入审核意见（驳回申请时必填，1～200 字）"></textarea>
          <div class="f-err" id="audit-err"></div>
        </div>
      </div>
    ` : '';

    const body = `
      <div class="kv-grid">
        <div class="kv-item"><span>退款申请编号</span><span><span class="mono">${esc(a.auditNo)}</span>${copyBtnHtml(a.auditNo)}</span></div>
        <div class="kv-item"><span>申请状态</span><span>${statusTag(a.status)}</span></div>
        <div class="kv-item"><span>关联办理记录</span><span><button type="button" class="act" data-act="jumpOrderDetail:${esc(a.orderNo)}"><span class="mono">${esc(a.orderNo)}</span></button>${copyBtnHtml(a.orderNo)}</span></div>
        <div class="kv-item"><span>订单当前状态</span><span>${o ? statusTag(o.status) : '--'}</span></div>
        <div class="kv-item"><span>学校名称</span><span>${esc(a.schoolName)}</span></div>
        <div class="kv-item"><span>所属代理商</span><span>${esc(a.agentName)}</span></div>
        <div class="kv-item"><span>申请人</span><span>${esc(a.applicant || '--')}</span></div>
        <div class="kv-item"><span>申请时间</span><span>${esc(a.applyTime)}</span></div>
        <div class="kv-item"><span>订单实付金额</span><span><b>${fmtMoney(om.paidAmount)}</b>${om.refundAmount > 0 ? `（已退 ${fmtMoney(om.refundAmount)}）` : ''}</span></div>
        <div class="kv-item"><span>申请退款金额</span><span><b style="color:var(--color-primary)">${fmtMoney(a.refundAmount)}</b>（退回代理商预充值钱包）</span></div>
        <div class="kv-item" style="grid-column:1/-1"><span>申请退款说明</span><span>${esc(a.reason || '--')}</span></div>
      </div>
      <div class="sec-t">申请退款点评卡明细</div>
      <div class="at-tbl-scroll" style="margin-bottom:6px">
        <table class="sub-table">
          <thead><tr><th>点评卡名称</th><th>款式</th><th>一级维度</th><th>二级维度</th><th>点评项</th><th>面值</th><th class="amt">原实付单价</th><th>申请退卡张数</th><th class="amt">申请退款金额</th></tr></thead>
          <tbody>
            <tr>
              <td><b>${esc(dispCat(a.cardName))}</b></td>
              <td>${esc(isRfidCat(a.category) ? 'RFID点评卡' : '二维码点评卡')}</td>
              <td>${esc(d1)}</td>
              <td>${esc(d2)}</td>
              <td>${esc(evalTxt)}</td>
              <td><span class="tag tag-green">+${growthNum}</span></td>
              <td class="amt">${fmtMoney(a.unitPrice)}</td>
              <td>${fmtNum(a.applyQty)} 张</td>
              <td class="amt"><b>${fmtMoney(a.refundAmount)}</b></td>
            </tr>
          </tbody>
        </table>
      </div>
      ${resultHtml}
      ${decisionHtml}
    `;

    let foot = `<button type="button" class="btn" data-act="closeModal">${isAuditMode ? '取消' : '关闭'}</button>`;
    if (isAuditMode) {
      foot += `<button type="button" class="btn pri" data-act="submitRefundAuditModal:${esc(a.auditNo)}">确认提交</button>`;
    } else if (canAudit) {
      foot += `<button type="button" class="btn pri" data-act="openAuditDrawer:${esc(a.auditNo)}:audit">进入审核</button>`;
    }
    openModal(isAuditMode ? '退款审核' : '退款申请详情', body, foot, 'lg');
  }

  function showAuditActionModal(auditNo) {
    showAuditDrawer(auditNo, 'audit');
  }

  function executeRefundAudit(auditNo, approve) {
    if (!D.hasOpsPerm('德育点评卡/退款审核/审核')) return toast('当前角色暂无退款审核权限', 'err');
    const input = document.getElementById('audit-remark');
    const remark = (input?.value || '').trim();
    if (!approve && !remark) {
      const err = document.getElementById('audit-err');
      if (err) err.textContent = '驳回申请时请填写审核意见（1～200 字）';
      if (input) { input.classList.add('err'); input.focus(); }
      return;
    }

    // 共享乐观锁：重读最新 FIN_HUB 与 BIZ，若代理商已撤回或另一运营已审结，先操作者生效
    BIZ = D.loadBiz();
    const a = BIZ.refundAudits.find(x => x.auditNo === auditNo);
    if (!a || a.status !== '待审核') {
      closeModal();
      render();
      if (a) showAuditDrawer(a.auditNo, 'view');
      return toast(`该退款申请状态已变更为「${a?.status || '已处理'}」，无法重复审核`, 'err');
    }

    const order = BIZ.orders.find(o => o.orderNo === a.orderNo);
    const ordIt = (order?.items || []).find(i => i.itemId === a.itemId) || order?.items?.[0] || {};

    const opsU = D.currentOpsUser();
    const t = D.nowStr();
    a.auditor = opsU.label;
    a.auditTime = t;
    a.auditRemark = remark;
    const rawApplicant = String(a.applicant || 'ag_zhou');
    const appAcctMatch = rawApplicant.match(/[（(]([^）)]+)[）)]/);
    const applicantId = a.applicantId || (appAcctMatch ? appAcctMatch[1] : rawApplicant);
    const applicantName = a.applicantName || rawApplicant.replace(/[（(].*[）)]/, '').trim();

    if (!approve) {
      a.status = '已驳回';
      D.saveBiz(BIZ);
      D.mirrorOpsLog('驳回点评卡退款审核', a.auditNo, `驳回 · ${a.schoolName}（${a.agentName}）：${remark}`);
      D.pushAgentSharedNotice?.({
        type: 'MC_REFUND_REJECTED',
        category: '退款审核',
        title: '德育点评卡退款申请已驳回',
        body: `申请单 ${a.auditNo}（${a.schoolName} · ${a.applyQty}张 · ${fmtMoney(a.refundAmount)}）已被驳回，原因：${remark}`,
        bizNo: a.auditNo,
        agentId: a.agentId,
        agentName: a.agentName,
        applicantId,
        applicantName,
        targetPage: 'mcRefund',
        opsTodoCategory: '退款审核',
        opsHandledTitle: `已驳回点评卡退款申请 ${a.auditNo}`,
        opsTargetPage: 'moralCard.refund',
      });
      closeModal();
      render();
      toast(`已驳回退款申请 · ${a.auditNo}`, 'ok');
      return;
    }

    if (approve && order && ['生产中', '已发货', '已签收', '已完成'].includes(order.status) && isOrderOverOneYear(order)) {
      return toast('该订单已超过 1 年售后期限，不可取消或退款', 'err');
    }

    a.status = '已通过';
    const refundNo = D.genNo('MR');
    const walletTxNo = D.genNo('WL');
    a.refundNo = refundNo;

    const applyQtyNum = Number(a.applyQty || 0);
    if (order) {
      const prevSt = order.status;
      const item = (order.items || []).find(i => i.itemId === a.itemId) || order.items?.[0];
      if (item) {
        const tot = Number(item.paidQty || 0) + Number(item.freeQty || 0);
        item.freeQty = 0;
        item.paidQty = tot;
        item.refundQty = Math.min(tot, Number(item.refundQty || 0) + applyQtyNum);
      }
      if (['生产中', '已发货', '已签收', '已完成'].includes(prevSt)) {
        order.voidReason = 'PRESALE_DESTROY';
        order.voidCount = (order.items || []).reduce((s, it) => s + Number(it.paidQty || 0) + Number(it.freeQty || 0), 0);
        order.completeTime = order.completeTime || t;
        order.completeReason = '售后整单退款审核通过完成';
      }
      (order.items || []).forEach(it => {
        const tot = Number(it.paidQty || 0) + Number(it.freeQty || 0);
        it.freeQty = 0;
        it.paidQty = tot;
        it.refundQty = tot;
        it.opsCancelled = true;
      });
      order.status = prevSt === '待生产' ? '已取消' : '已完成';
      order.cancelActor = 'OPS';
      order.cancelOperator = `平台-${opsU.name || opsU.label}`;
      order.cancelTime = t;
      order.cancelReason = a.reason;
      order.excludedFromStats = prevSt === '待生产';
    }

    const rfType = '代理商申请退款';
    BIZ.refunds.unshift({
      refundNo,
      orderNo: a.orderNo,
      mpNo: a.mpNo || order?.mpNo || '',
      batchNo: a.batchNo || order?.batchNo || '',
      auditNo: a.auditNo,
      applicant: a.applicant || '',
      schoolName: a.schoolName,
      mode: '代理',
      agentId: a.agentId,
      agentName: a.agentName,
      categories: [dispCat(a.category)],
      refundQty: a.applyQty,
      refundAmount: a.refundAmount,
      channel: '代理商预充值钱包',
      walletTxNo,
      refundType: rfType,
      countingRule: '保留统计计数',
      status: '退款成功',
      operator: opsU.label,
      createdAt: t,
      okAt: t,
      reason: a.reason,
      items: [{
        category: dispCat(a.category),
        modelName: dispCat(a.modelName),
        cardName: dispCat(a.cardName),
        dimension: a.dimension || ordIt.dimension || '德育-礼仪',
        evalItem: dispEvalItem(a.evalItem !== undefined ? a.evalItem : ordIt.evalItem),
        growthScore: Number(a.growthScore || ordIt.growthScore || 2),
        unitPrice: Number(a.unitPrice || 0),
        paidQty: applyQtyNum,
        freeQty: 0,
        qty: applyQtyNum,
      }],
    });

    BIZ.ledgers.push({
      txNo: walletTxNo,
      wlNo: walletTxNo,
      agentId: a.agentId,
      type: '退款退回',
      bizType: '点评卡退款',
      amount: Number(a.refundAmount),
      time: t,
      orderNo: a.orderNo,
      mpNo: a.mpNo || order?.mpNo || '',
      refundNo,
      refNo: refundNo,
      summary: `代理商申请退款审核通过退回钱包 · ${a.schoolName}（${a.applyQty}张）`,
      operator: opsU.label,
    });
    D.computeWalletStats(BIZ, a.agentId);
    D.saveBiz(BIZ);
    D.mirrorOpsLog('通过点评卡退款审核', a.auditNo, `通过 · 创建退款单 ${refundNo}（${rfType} ${fmtMoney(a.refundAmount)}，退回代理商预充值钱包）· ${a.schoolName}${remark ? `；意见：${remark}` : ''}`);
    D.pushAgentSharedNotice?.({
      type: 'MC_REFUND_APPROVED',
      category: '退款审核',
      title: '德育点评卡退款申请审核通过',
      body: `申请单 ${a.auditNo}（${a.schoolName} · ${a.applyQty}张）已审核通过，退款 ${fmtMoney(a.refundAmount)} 已退回预充值钱包（退款单 ${refundNo}）。`,
      bizNo: a.auditNo,
      agentId: a.agentId,
      agentName: a.agentName,
      applicantId,
      applicantName,
      targetPage: 'mcRefundApply',
      opsTodoCategory: '退款审核',
      opsHandledTitle: `已通过点评卡退款申请 ${a.auditNo}`,
      opsTargetPage: 'moralCard.refundAudit',
    });
    closeModal();
    render();
    toast(`已通过：退款单 ${refundNo} 已生成并退回代理商预充值钱包`, 'ok');
  }

  // 9. 代理商账户：后台线下充值录入（纯文本保留付款账号前导零、真实文件头校验、全局银行流水号查重）
  let rechargeDraft = null;
  function openRechargeModal(agentId) {
    if (!D.hasOpsPerm('财务结算/代理商账户/充值录入')) return toast('当前角色暂无充值录入权限', 'err');
    BIZ = D.loadBiz();
    const w = BIZ.wallets.find(x => x.agentId === agentId);
    if (!w) return;
    const stats = D.computeWalletStats(BIZ, agentId);
    rechargeDraft = {
      agentId,
      agentName: w.agentName,
      curBalance: stats.balance,
      payMethod: '对公银行转账',
      amount: '',
      payerName: w.agentName + '有限公司',
      payerBankName: '招商银行杭州高新支行',
      payerAccountNo: '057108230008801',
      bankSerial: '',
      arrivalDate: '2026-12-15',
      voucherUrl: '',
      voucherName: '',
      voucherMime: '',
      remark: '',
      errors: {},
    };
    renderRechargeModal();
  }

  function renderRechargeModal() {
    const d = rechargeDraft;
    const parsedAmt = HUB.validateRawMoney(d.amount, 0.01, 9999999.99, '充值金额');
    const afterBal = Number((d.curBalance + (parsedAmt.ok ? parsedAmt.value : 0)).toFixed(2));
    const body = `
      <div class="kv-grid" style="grid-template-columns:1fr">
        <div class="kv-item"><span>充值代理商</span><span><b>${esc(d.agentName)}</b></span></div>
        <div class="kv-item"><span>当前可用余额</span><span><b>${fmtMoney(d.curBalance)}</b>　→　充值后预计余额：<b style="color:var(--color-primary)">${fmtMoney(afterBal)}</b></span></div>
      </div>

      <div class="f-row">
        <label class="req">打款方式：</label>
        <div class="f-ctl">
          <select class="sel" id="rc-method" style="width:260px">
            <option value="对公银行转账" ${d.payMethod === '对公银行转账' ? 'selected' : ''}>对公银行转账</option>
            <option value="线下银行汇款" ${d.payMethod === '线下银行汇款' ? 'selected' : ''}>线下银行汇款</option>
          </select>
        </div>
      </div>

      <div class="f-row">
        <label class="req">充值金额（元）：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.amount ? 'err' : ''}" id="rc-amount" type="text" inputmode="decimal" style="width:240px" value="${esc(d.amount)}" placeholder="0.01 ～ 9,999,999.99">
          <div class="f-err">${esc(d.errors.amount || '')}</div>
        </div>
      </div>

      <div class="f-row">
        <label class="req">付款户名：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.payerName ? 'err' : ''}" id="rc-payer" type="text" maxlength="60" style="width:340px" value="${esc(d.payerName)}" placeholder="请输入打款方银行户名">
          <div class="f-err">${esc(d.errors.payerName || '')}</div>
        </div>
      </div>

      <div class="f-row">
        <label class="req">付款开户行：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.payerBankName ? 'err' : ''}" id="rc-bank-name" type="text" maxlength="60" style="width:340px" value="${esc(d.payerBankName)}" placeholder="请输入付款开户银行名称">
          <div class="f-err">${esc(d.errors.payerBankName || '')}</div>
        </div>
      </div>

      <div class="f-row">
        <label class="req">付款账号：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.payerAccountNo ? 'err' : ''}" id="rc-account-no" type="text" maxlength="32" style="width:340px" value="${esc(d.payerAccountNo)}" placeholder="9～32 位纯数字，如 571908452710201">
          <div class="f-err">${esc(d.errors.payerAccountNo || '')}</div>
        </div>
      </div>

      <div class="f-row">
        <label class="req">银行流水号：</label>
        <div class="f-ctl">
          <input class="ipt ${d.errors.bankSerial ? 'err' : ''}" id="rc-serial" type="text" maxlength="40" style="width:340px" value="${esc(d.bankSerial)}" placeholder="请输入至少 6 位银行流水号（全局防重）">
          <div class="f-err">${esc(d.errors.bankSerial || '')}</div>
        </div>
      </div>

      <div class="f-row">
        <label class="req">实际到账日期：</label>
        <div class="f-ctl">
          <input type="date" class="ipt" id="rc-date" style="width:180px" value="${esc(d.arrivalDate)}">
        </div>
      </div>

      <div class="f-row">
        <label class="req">银行回单凭证：</label>
        <div class="f-ctl">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <label class="btn">${d.voucherUrl ? '更换回单凭证' : '上传回单凭证'}<input type="file" id="rc-file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" hidden></label>
            <span style="font-size:12px;color:var(--color-text-secondary)">${esc(d.voucherName || '支持 JPG / JPEG / PNG（≤10MB）或 PDF（≤20MB）')}</span>
          </div>
          ${d.voucherUrl && d.voucherMime !== 'application/pdf' ? `<img src="${esc(d.voucherUrl)}" alt="银行回单预览" style="max-width:300px;border-radius:6px;border:1px solid var(--color-border);margin-top:6px">` : ''}
          <div class="f-err">${esc(d.errors.voucher || '')}</div>
        </div>
      </div>

      <div class="f-row" style="margin-bottom:0">
        <label>备注：</label>
        <div class="f-ctl">
          <textarea class="ipt" id="rc-remark" rows="2" maxlength="200" style="width:340px" placeholder="选填备注">${esc(d.remark)}</textarea>
        </div>
      </div>
    `;
    openModal('代理商钱包充值录入', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="submitRecharge">确认入账</button>
    `);
  }

  function pullRechargeDraft() {
    if (!rechargeDraft) return;
    rechargeDraft.payMethod = document.getElementById('rc-method')?.value || '对公银行转账';
    rechargeDraft.amount = String(document.getElementById('rc-amount')?.value ?? '').trim();
    rechargeDraft.payerName = String(document.getElementById('rc-payer')?.value ?? '').trim();
    rechargeDraft.payerBankName = String(document.getElementById('rc-bank-name')?.value ?? '').trim();
    rechargeDraft.payerAccountNo = String(document.getElementById('rc-account-no')?.value ?? '').trim();
    rechargeDraft.bankSerial = String(document.getElementById('rc-serial')?.value ?? '').trim();
    rechargeDraft.arrivalDate = document.getElementById('rc-date')?.value || '2026-12-15';
    rechargeDraft.remark = String(document.getElementById('rc-remark')?.value ?? '').trim();
  }

  function isBankSerialDuplicate(serial, ignoreAppNo = '') {
    const s = String(serial || '').trim().toUpperCase();
    if (!s) return false;
    if ((BIZ.ledgers || []).some(l => String(l.bankSerial || '').trim().toUpperCase() === s)) return true;
    if ((BIZ.rechargeApps || []).some(a => a.appNo !== ignoreAppNo && ['已入账', '待审核'].includes(a.status) && String(a.bankSerial || '').trim().toUpperCase() === s)) return true;
    const fin = HUB?.readFinHub ? HUB.readFinHub() : null;
    if (fin && Array.isArray(fin.wpList) && fin.wpList.some(w => w.creditedWlNo && String(w.bankSerial || '').trim().toUpperCase() === s)) return true;
    return false;
  }

  function submitRecharge() {
    if (!D.hasOpsPerm('财务结算/代理商账户/充值录入')) return toast('当前角色暂无充值录入权限', 'err');
    pullRechargeDraft();
    BIZ = D.loadBiz();
    const d = rechargeDraft;
    d.errors = {};
    const amtCheck = HUB.validateRawMoney(d.amount, 0.01, 9999999.99, '充值金额');
    if (!amtCheck.ok) d.errors.amount = amtCheck.error;
    if (!d.payerName) d.errors.payerName = '请输入付款户名';
    if (!d.payerBankName) d.errors.payerBankName = '请输入付款开户行';
    if (!d.payerAccountNo) d.errors.payerAccountNo = '请输入付款账号';
    else if (!/^\d{9,32}$/.test(d.payerAccountNo)) d.errors.payerAccountNo = '付款账号须为 9～32 位纯数字（禁止包含点号、空格或字母）';
    if (!d.bankSerial || !/^[0-9A-Za-z_-]{6,40}$/.test(d.bankSerial)) {
      d.errors.bankSerial = '请输入 6～40 位有效银行流水号';
    } else if (isBankSerialDuplicate(d.bankSerial)) {
      d.errors.bankSerial = '该银行流水号已存在或正在审核中，请勿重复录入';
    }
    if (!d.voucherUrl) d.errors.voucher = '请上传银行打款回单凭证';

    if (Object.keys(d.errors).length) {
      renderRechargeModal();
      return;
    }

    const opsU = D.currentOpsUser();
    const amt = amtCheck.value;
    const txNo = D.genNo('WL');
    const t = D.nowStr();
    const fullBank = `${d.payerBankName} ${d.payerAccountNo}`;
    BIZ.ledgers.push({
      txNo,
      wlNo: txNo,
      agentId: d.agentId,
      type: '充值',
      bizType: '线下充值',
      amount: amt,
      time: t,
      payMethod: d.payMethod,
      payerName: d.payerName,
      payerBankName: d.payerBankName,
      payerAccountNo: d.payerAccountNo,
      payerBank: fullBank,
      bankSerial: d.bankSerial,
      voucherUrl: d.voucherUrl,
      refNo: d.bankSerial,
      summary: `${d.payMethod}人工录入充值${d.remark ? '（' + d.remark + '）' : ''}`,
      operator: opsU.label,
    });
    D.computeWalletStats(BIZ, d.agentId);
    D.saveBiz(BIZ);
    D.mirrorOpsLog('代理商钱包充值', d.agentName, `打款方式：${d.payMethod}；充值金额：${fmtMoney(amt)}；付款账号：${d.payerAccountNo}；银行流水号：${d.bankSerial}`);
    closeModal();
    render();
    toast(`已为「${d.agentName}」充值入账 ${fmtMoney(amt)}`, 'ok');
  }

  // 10. 线下充值申请审核（WR）与回单预览
  function buildRechargeAppInfoGridHtml(a) {
    const bankName = a.payerBankName || String(a.payerBank || '').split(' ')[0] || '--';
    const rawAcct = a.payerAccountNo != null && a.payerAccountNo !== '' ? String(a.payerAccountNo) : String(a.payerBank || '').split(' ').slice(1).join('');
    const acctNo = rawAcct.replace(/[^\d]/g, '') || '--';
    const recvName = a.receiveAccountName || '智小徽教育科技（浙江）有限公司';
    const recvBank = a.receiveBankName || '中国工商银行杭州高新支行';
    const recvAcct = String(a.receiveAccountNo || '1202026209900188801').replace(/[^\d]/g, '') || '--';
    const payDate = a.arrivalDate || (a.arrivalTime ? String(a.arrivalTime).slice(0, 10) : '--');
    return `
      <div class="kv-grid">
        <div class="kv-item"><span>充值申请单号</span><span class="mono">${esc(a.appNo)}</span></div>
        <div class="kv-item"><span>状态</span><span>${statusTag(a.status)}</span></div>
        <div class="kv-item"><span>代理商名称</span><span>${esc(a.agentName)}</span></div>
        <div class="kv-item"><span>申请充值金额</span><span><b style="color:var(--color-success)">+${fmtMoney(a.amount)}</b></span></div>
        <div class="kv-item"><span>打款方式</span><span>${esc(a.payMethod || '--')}</span></div>
        <div class="kv-item"><span>实际打款日期</span><span>${esc(payDate)}</span></div>
        <div class="kv-item"><span>提交时间</span><span>${esc(a.submitTime || a.applyTime || '--')}</span></div>
        <div class="kv-item"><span>付款户名</span><span>${esc(a.payerName || '--')}</span></div>
        <div class="kv-item"><span>付款开户行</span><span>${esc(bankName)}</span></div>
        <div class="kv-item"><span>付款账号</span><span class="mono">${esc(acctNo)}</span></div>
        <div class="kv-item"><span>银行流水号</span><span class="mono">${esc(a.bankSerial || '--')}</span></div>
        <div class="kv-item"><span>平台收款户名</span><span>${esc(recvName)}</span></div>
        <div class="kv-item"><span>平台收款开户行</span><span>${esc(recvBank)}</span></div>
        <div class="kv-item"><span>平台收款账号</span><span class="mono">${esc(recvAcct)}</span></div>
        <div class="kv-item"><span>备注</span><span>${esc(a.remark || '--')}</span></div>
        <div class="kv-item"><span>审核人</span><span>${esc(a.auditor || '--')}</span></div>
        <div class="kv-item"><span>审核时间</span><span>${esc(a.auditTime || '--')}</span></div>
        <div class="kv-item" style="grid-column:1 / -1"><span>审核意见</span><span>${esc(a.auditRemark || '--')}</span></div>
      </div>`;
  }

  function previewVoucherByApp(appNo) {
    BIZ = D.loadBiz();
    const a = BIZ.rechargeApps.find(x => x.appNo === appNo);
    if (!a) return;
    const body = `
      ${buildRechargeAppInfoGridHtml(a)}
      <div style="text-align:center;padding:10px;background:#f8fafc;border:1px solid var(--color-divider);border-radius:8px">
        <img src="${esc(a.voucherUrl)}" alt="银行电子回单" style="max-width:100%;border-radius:6px">
      </div>
    `;
    openModal('充值申请详情与银行回单', body, `<button type="button" class="btn pri" data-act="closeModal">关闭</button>`);
  }

  function showRechargeAppAuditModal(appNo) {
    if (!D.hasOpsPerm('财务结算/代理商结算明细/充值审核')) return toast('当前角色暂无充值审核权限', 'err');
    BIZ = D.loadBiz();
    const a = BIZ.rechargeApps.find(x => x.appNo === appNo);
    if (!a) return;
    if (a.status !== '待审核') {
      render();
      return toast(`该充值申请状态已变更为「${a.status}」，请刷新查看`, 'err');
    }
    const body = `
      ${buildRechargeAppInfoGridHtml(a)}
      <div style="text-align:center;padding:10px;background:#f8fafc;border:1px solid var(--color-divider);border-radius:8px;margin-bottom:14px">
        <img src="${esc(a.voucherUrl)}" alt="银行电子回单" style="max-width:100%;max-height:220px;border-radius:6px">
      </div>
      <div class="f-row">
        <label class="req">审核结果：</label>
        <div class="f-ctl" style="display:flex;flex-direction:row;gap:24px;align-items:center;justify-content:flex-start;min-height:32px">
          <label style="width:auto;min-width:0;text-align:left;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;font-weight:400"><input type="radio" name="rcapp-decision" value="1" checked> 审核通过并入账</label>
          <label style="width:auto;min-width:0;text-align:left;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;font-weight:400"><input type="radio" name="rcapp-decision" value="0"> 驳回申请</label>
        </div>
      </div>
      <div class="f-row" style="margin-bottom:0">
        <label>审核意见：</label>
        <div class="f-ctl">
          <textarea class="ipt" id="rcapp-remark" rows="3" maxlength="200" style="width:100%" placeholder="请输入审核意见（驳回时必填）"></textarea>
          <div class="f-err" id="rcapp-err"></div>
        </div>
      </div>
    `;
    openModal('充值申请审核', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="submitRechargeAppAudit:${esc(appNo)}">确认提交</button>
    `);
  }

  function executeRechargeAppAudit(appNo, approve) {
    if (!D.hasOpsPerm('财务结算/代理商结算明细/充值审核')) return toast('当前角色暂无充值审核权限', 'err');
    const remark = (document.getElementById('rcapp-remark')?.value || '').trim();
    if (!approve && !remark) {
      const err = document.getElementById('rcapp-err');
      if (err) err.textContent = '请输入驳回原因';
      return;
    }

    // 共享乐观锁：重读最新状态，防代理商撤回或并发重复入账
    BIZ = D.loadBiz();
    const a = BIZ.rechargeApps.find(x => x.appNo === appNo);
    if (!a || a.status !== '待审核') {
      closeModal();
      render();
      return toast(`该充值申请状态已变更为「${a?.status || '已处理'}」，无法重复审核`, 'err');
    }
    if (approve && isBankSerialDuplicate(a.bankSerial, a.appNo)) {
      return toast('该申请单的银行流水号已被入账使用，禁止重复入账', 'err');
    }

    const opsU = D.currentOpsUser();
    const t = D.nowStr();
    a.auditor = opsU.label;
    a.auditTime = t;
    a.auditRemark = remark;
    const rawApplicant = String(a.applicant || a.submitter || 'ag_zhou');
    const appAcctMatch = rawApplicant.match(/[（(]([^）)]+)[）)]/);
    const applicantId = a.applicantId || (appAcctMatch ? appAcctMatch[1] : rawApplicant);
    const applicantName = a.applicantName || rawApplicant.replace(/[（(].*[）)]/, '').trim();

    if (!approve) {
      a.status = '已驳回';
      D.saveBiz(BIZ);
      D.mirrorOpsLog('驳回代理商充值申请', a.appNo, `代理商：${a.agentName}；原因：${remark}`);
      D.pushAgentSharedNotice?.({
        type: 'WRA_RECHARGE_REJECTED',
        category: '钱包充值',
        title: '线下充值申请已驳回',
        body: `充值申请单 ${a.appNo}（申请金额 ${fmtMoney(a.amount)}）已被驳回，原因：${remark}`,
        bizNo: a.appNo,
        agentId: a.agentId,
        agentName: a.agentName,
        applicantId,
        applicantName,
        targetPage: 'agentWallet',
        opsTodoCategory: '充值审核',
        opsHandledTitle: `已驳回线下充值申请 ${a.appNo}`,
        opsTargetPage: 'adminTrade.agentSettle',
        opsTargetParams: { slView: 'rechargeAudit' },
      });
      closeModal();
      render();
      toast('已驳回该充值申请（钱包余额未变动）', 'ok');
      return;
    }

    a.status = '已入账';
    const txNo = D.genNo('WL');
    a.walletTxNo = txNo;
    BIZ.ledgers.push({
      txNo,
      wlNo: txNo,
      agentId: a.agentId,
      type: '充值',
      bizType: '线下充值',
      amount: Number(a.amount),
      time: t,
      payMethod: a.payMethod,
      payerName: a.payerName,
      payerBankName: a.payerBankName || '',
      payerAccountNo: a.payerAccountNo != null ? String(a.payerAccountNo) : '',
      payerBank: a.payerBank || [a.payerBankName, a.payerAccountNo].filter(Boolean).join(' '),
      bankSerial: a.bankSerial,
      voucherUrl: a.voucherUrl,
      refNo: a.appNo,
      summary: `${a.payMethod}充值申请审核入账（${a.appNo}）`,
      operator: opsU.label,
    });
    D.computeWalletStats(BIZ, a.agentId);
    D.saveBiz(BIZ);
    D.mirrorOpsLog('审核通过钱包充值申请', a.appNo, `代理商：${a.agentName}；入账金额：${fmtMoney(a.amount)}；银行流水号：${a.bankSerial}`);
    D.pushAgentSharedNotice?.({
      type: 'WRA_RECHARGE_APPROVED',
      category: '钱包充值',
      title: '线下充值申请审核通过',
      body: `充值申请单 ${a.appNo} 已审核通过，${fmtMoney(a.amount)} 已入账钱包余额（流水 ${txNo}）。`,
      bizNo: a.appNo,
      agentId: a.agentId,
      agentName: a.agentName,
      applicantId,
      applicantName,
      targetPage: 'agentWallet',
      opsTodoCategory: '充值审核',
      opsHandledTitle: `已通过线下充值申请 ${a.appNo}`,
      opsTargetPage: 'adminTrade.agentSettle',
      opsTargetParams: { slView: 'rechargeAudit' },
    });
    closeModal();
    render();
    toast(`审核通过，已向「${a.agentName}」钱包入账 ${fmtMoney(a.amount)}`, 'ok');
  }

  // 11. 收支明细抽屉
  function openLedgerDrawer(agentId) {
    BIZ = D.loadBiz();
    UI.drawerAgentId = agentId;
    UI.drawerFilter = { type: '', kw: '', d1: '', d2: '' };
    renderLedgerDrawer();
  }

  function renderLedgerDrawer() {
    const agentId = UI.drawerAgentId;
    const w = BIZ.wallets.find(x => x.agentId === agentId);
    if (!w) return;
    const stats = D.computeWalletStats(BIZ, agentId);
    const df = UI.drawerFilter;
    const rows = stats.txs.filter(t => {
      const kw = (df.kw || '').trim().toLowerCase();
      return (!df.type || t.type === df.type) &&
        (!kw || t.txNo.toLowerCase().includes(kw) || (t.refNo || '').toLowerCase().includes(kw) || (t.orderNo || '').toLowerCase().includes(kw) || (t.mpNo || '').toLowerCase().includes(kw) || (t.bankSerial || '').toLowerCase().includes(kw) || (t.summary || '').toLowerCase().includes(kw)) &&
        matchDateRange(t.time, df.d1, df.d2);
    });

    const body = `
      <div class="sum-strip" style="margin-bottom:12px">
        <span>当前钱包余额：<b class="hl">${fmtMoney(stats.balance)}</b></span>
        <span>累计充值：<b>${fmtMoney(stats.recharge)}</b></span>
        <span>累计点评卡消费：<b>${fmtMoney(stats.consume)}</b></span>
        <span>累计退款退回：<b>${fmtMoney(stats.refundBack)}</b></span>
        <span>累计提现：<b>${fmtMoney(stats.withdraw)}</b></span>
        <span>流水总笔数：<b>${stats.count}</b> 笔</span>
      </div>

      <div class="filter-bar" style="padding:10px 14px">
        <div class="f-item"><label>流水类型</label>
          <select class="sel" id="ld-type">
            <option value="">全部类型</option>
            ${['充值', '消费', '退款退回', '提现'].map(t => `<option value="${t}" ${df.type === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="f-item"><label>单号/摘要</label><input class="ipt" id="ld-kw" style="width:190px" value="${esc(df.kw)}" placeholder="WL流水号 / 关联单号 / 银行流水"></div>
        <div class="f-item"><label>时间</label>
          <div class="date-range-box">
            <input type="date" id="ld-d1" value="${esc(df.d1)}">
            <span>至</span>
            <input type="date" id="ld-d2" value="${esc(df.d2)}">
          </div>
        </div>
        <button type="button" class="btn pri sm" data-act="filterLedger">查询</button>
        <button type="button" class="btn sm" data-act="resetLedger">重置</button>
      </div>

      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="mc-tbl" style="min-width:780px">
          <thead><tr><th>钱包流水号</th><th>变动时间</th><th>类型</th><th class="amt">变动金额</th><th class="amt">变动后余额</th><th>关联单号 / 银行流水</th><th>摘要说明</th><th>操作</th></tr></thead>
          <tbody>
            ${rows.length ? rows.map(t => {
              const isPos = Number(t.amount) >= 0;
              const amtHtml = `<b style="color:${isPos ? 'var(--color-success)' : 'var(--color-text-primary)'}">${isPos ? '+' : '-'}${fmtMoney(Math.abs(t.amount))}</b>`;
              let opHtml = '--';
              if (t.orderNo) {
                opHtml = `<button type="button" class="lk" data-act="openSubOrderDrawer:${esc(t.orderNo)}">关联订单</button>`;
              } else if (t.type === '充值' && t.voucherUrl) {
                opHtml = `<button type="button" class="lk" data-act="previewTxVoucher:${esc(t.txNo)}">查看凭证</button>`;
              } else if (t.type === '提现') {
                opHtml = `<button type="button" class="lk" data-act="previewWithdrawTx:${esc(t.txNo)}">提现详情</button>`;
              }
              return `<tr>
                <td><span class="mono">${esc(t.txNo)}</span></td>
                <td>${esc(t.time)}</td>
                <td>${txTypeTag(t.type)}</td>
                <td class="amt">${amtHtml}</td>
                <td class="amt">${fmtMoney(t.balanceAfter)}</td>
                <td>${t.orderNo ? `<button type="button" class="lk" data-act="openSubOrderDrawer:${esc(t.orderNo)}"><span class="mono">${esc(t.mpNo || t.orderNo)}</span></button>` : `<span class="mono">${esc(t.refNo || t.bankSerial || '--')}</span>`}</td>
                <td class="wrap" title="${esc(dispCat(t.summary))}">${esc(dispCat(t.summary))}</td>
                <td>${opHtml}</td>
              </tr>`;
            }).join('') : `<tr><td colspan="8" style="text-align:center;color:var(--color-text-muted);padding:28px 0">暂无对应数据</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
    openDrawer(`收支明细 · ${w.agentName}`, body, false);
  }

  function previewLedgerVoucher(txNo) {
    const t = BIZ.ledgers.find(x => x.txNo === txNo);
    if (!t) return;
    const acctDisplay = t.payerAccountNo ? `${t.payerBankName || ''} ${t.payerAccountNo}`.trim() : (t.payerBank || '--');
    const body = `
      <div class="kv-grid">
        <div class="kv-item"><span>钱包流水号</span><span class="mono">${esc(t.txNo)}</span></div>
        <div class="kv-item"><span>入账时间</span><span>${esc(t.time)}</span></div>
        <div class="kv-item"><span>充值方式</span><span>${esc(t.payMethod || '对公银行转账')}</span></div>
        <div class="kv-item"><span>入账金额</span><span><b style="color:var(--color-success)">+${fmtMoney(t.amount)}</b></span></div>
        <div class="kv-item"><span>付款户名</span><span>${esc(t.payerName || '--')}</span></div>
        <div class="kv-item"><span>付款开户行与账号</span><span class="mono">${esc(acctDisplay)}</span></div>
        <div class="kv-item"><span>银行流水号</span><span class="mono">${esc(t.bankSerial || t.refNo)}</span></div>
        <div class="kv-item"><span>经办人</span><span>${esc(t.operator || '--')}</span></div>
      </div>
      ${t.voucherUrl ? `<div style="text-align:center;padding:10px;background:#f8fafc;border:1px solid var(--color-divider);border-radius:8px"><img src="${esc(t.voucherUrl)}" alt="银行回单" style="max-width:100%;border-radius:6px"></div>` : ''}
    `;
    openModal('充值回单凭证详情', body, `<button type="button" class="btn pri" data-act="closeModal">关闭</button>`);
  }

  function previewWithdrawModal(txNo) {
    const t = BIZ.ledgers.find(x => x.txNo === txNo);
    if (!t) return;
    const body = `
      <div class="kv-grid">
        <div class="kv-item"><span>提现单号</span><span class="mono">${esc(t.withdrawNo || t.refNo)}</span></div>
        <div class="kv-item"><span>钱包流水号</span><span class="mono">${esc(t.txNo)}</span></div>
        <div class="kv-item"><span>提现出账金额</span><span><b>${fmtMoney(Math.abs(t.amount))}</b></span></div>
        <div class="kv-item"><span>提现状态</span><span>${statusTag('已通过')}</span></div>
        <div class="kv-item"><span>收款对公账户</span><span>${esc(t.payerBank || '--')}</span></div>
        <div class="kv-item"><span>出账时间</span><span>${esc(t.time)}</span></div>
      </div>
    `;
    openModal('钱包提现出账详情', body, `<button type="button" class="btn pri" data-act="closeModal">关闭</button>`);
  }

  function consumeJumpOrderFilter() {
    try {
      const raw = sessionStorage.getItem(JUMP_ORDER_STORAGE_KEY);
      if (!raw) return false;
      sessionStorage.removeItem(JUMP_ORDER_STORAGE_KEY);
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        UI.orderDetailNo = '';
        UI.orderKpi = '';
        UI.filters.mc_order = { ...parsed };
        UI.applied.mc_order = { ...parsed };
        setP('mc_order', 1);
        return true;
      }
    } catch {}
    return false;
  }

  function consumeNavTarget() {
    try {
      const raw = sessionStorage.getItem(JUMP_NAV_TARGET_KEY);
      if (!raw) return null;
      sessionStorage.removeItem(JUMP_NAV_TARGET_KEY);
      return JSON.parse(raw);
    } catch {}
    return null;
  }

  function renderKeepFocus(focusId, cursorPos = null) {
    render();
    if (!focusId) return;
    const next = document.getElementById(focusId);
    if (next) {
      next.focus();
      if (typeof cursorPos === 'number' && typeof next.setSelectionRange === 'function') {
        try { next.setSelectionRange(cursorPos, cursorPos); } catch {}
      }
    }
  }

  /* =========================================================================
   * 全局事件绑定与跨端同源实时监听
   * ========================================================================= */
  document.addEventListener('change', async e => {
    const el = e.target;
    if (el.name === 'po-ship-target' && UI.placeOrderDraft) {
      const reasonEl = document.getElementById('po-reason');
      if (reasonEl) UI.placeOrderDraft.withholdReason = reasonEl.value;
      UI.placeOrderDraft.shipTarget = el.value;
      renderPlaceOrderModal();
      return;
    }
    if (el.dataset?.pgsizeScope) {
      const sc = el.dataset.pgsizeScope;
      UI.pageSizes[sc] = Number(el.value) || 10;
      setP(sc, 1);
      render();
      return;
    }
    if (el.dataset?.pgjumpScope) {
      const sc = el.dataset.pgjumpScope;
      const n = Math.floor(Number(el.value || 1));
      if (Number.isFinite(n) && n >= 1) setP(sc, n);
      render();
      return;
    }
    if (el.id === 'od-card-cat') {
      UI.orderCardFilter.cat = el.value;
      UI.orderCardFilter.page = 1;
      render();
      return;
    }
    if (el.id === 'od-card-st') {
      UI.orderCardFilter.st = el.value;
      UI.orderCardFilter.page = 1;
      render();
      return;
    }
    if (el.id === 'od-card-size') {
      UI.orderCardFilter.size = Number(el.value) || 10;
      UI.orderCardFilter.page = 1;
      render();
      return;
    }
    if (el.id === 'rf-tp-sel') {
      UI.rf.tp = el.value;
      UI.rf.kpi = '';
      setP('mc_refund', 1);
      render();
      return;
    }
    if (el.id === 'rf-mode-sel') {
      UI.rf.mode = el.value;
      if (el.value === '直营') { UI.rf.agentId = ''; UI.rf.agentKw = ''; }
      setP('mc_refund', 1);
      render();
      return;
    }
    if (el.id === 'rf-dt-sel') {
      UI.rf.dt = el.value;
      if (el.value !== 'custom') { UI.rf.d1 = ''; UI.rf.d2 = ''; }
      setP('mc_refund', 1);
      render();
      return;
    }
    if (el.id === 'rf-d1' || el.id === 'rf-d2') {
      UI.rf[el.id === 'rf-d1' ? 'd1' : 'd2'] = el.value;
      setP('mc_refund', 1);
      render();
      return;
    }
    if (el.id === 'ra-st-sel') {
      UI.ra.status = el.value;
      UI.ra.kpi = '';
      setP('mc_audit', 1);
      render();
      return;
    }
    if (el.id === 'ra-agent-sel') {
      UI.ra.agentId = el.value;
      setP('mc_audit', 1);
      render();
      return;
    }
    if (el.id === 'ra-dt-sel') {
      UI.ra.dt = el.value;
      if (el.value !== 'custom') { UI.ra.d1 = ''; UI.ra.d2 = ''; }
      setP('mc_audit', 1);
      render();
      return;
    }
    if (el.id === 'ra-d1' || el.id === 'ra-d2') {
      UI.ra[el.id === 'ra-d1' ? 'd1' : 'd2'] = el.value;
      setP('mc_audit', 1);
      render();
      return;
    }
    if (el.dataset?.fScope && el.dataset?.fKey) {
      const scope = el.dataset.fScope, key = el.dataset.fKey;
      const f = getF(scope);
      f[key] = el.value;
      if (key === 'prov') { f.city = ''; f.dist = ''; render(); }
      else if (key === 'city') { f.dist = ''; render(); }
      else if (key === 'mode') {
        if (el.value === '直营') f.agentId = '';
        render();
      } else if (key === 'agentId' && el.value) {
        if (f.mode === '直营') f.mode = '代理';
        render();
      } else if (key === 'd1' || key === 'd2') { render(); }
      return;
    }
    if (el.dataset.rfChk !== undefined && opsRefundDraft) {
      const idx = Number(el.dataset.rfChk);
      const en = opsRefundDraft.entries[idx];
      if (en && en.refundable > 0) {
        en.checked = Boolean(el.checked);
        const qtyInput = document.querySelector(`[data-rf-qty="${idx}"]`);
        if (qtyInput) qtyInput.disabled = !en.checked;
        refreshOpsRefundSummaryDom();
      }
      return;
    }
    if (['no-school', 'no-model', 'no-dim'].includes(el.id)) {
      pullNewOrderDraft();
      if (el.id === 'no-dim') newOrderDraft.evalItem = '';
      renderNewOrderModal();
      return;
    }
    if (el.id === 'rc-file' && rechargeDraft) {
      const file = el.files?.[0];
      if (!file) return;
      pullRechargeDraft();
      const vRes = await HUB.validateUploadFileBinary(file, 'VOUCHER');
      el.value = '';
      if (!vRes.ok) {
        // 校验失败保留原已上传有效回单，不覆盖为空
        rechargeDraft.errors.voucher = vRes.error;
        toast(vRes.error, 'err');
        renderRechargeModal();
        return;
      }
      delete rechargeDraft.errors.voucher;
      rechargeDraft.voucherName = vRes.name;
      rechargeDraft.voucherMime = vRes.mime;
      rechargeDraft.voucherUrl = vRes.mime === 'application/pdf'
        ? D.makeBankReceiptSvg(rechargeDraft.payerName || rechargeDraft.agentName, Number(rechargeDraft.amount || 10000), rechargeDraft.bankSerial || 'PDF-VOUCHER', rechargeDraft.arrivalDate)
        : vRes.dataUrl;
      renderRechargeModal();
    }
  });

  document.addEventListener('focusin', e => {
    if (e.target.id === 'wl-agent-input') {
      document.getElementById('wl-agent-combo')?.classList.add('open');
    } else if (e.target.id === 'rf-agent-input' && !e.target.disabled) {
      document.getElementById('rf-agent-combo')?.classList.add('open');
    }
  });

  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'rf-q-input') {
      const pos = el.selectionStart;
      UI.rf.q = el.value;
      setP('mc_refund', 1);
      renderKeepFocus('rf-q-input', pos);
      return;
    }
    if (el.id === 'ra-q-input') {
      const pos = el.selectionStart;
      UI.ra.q = el.value;
      setP('mc_audit', 1);
      renderKeepFocus('ra-q-input', pos);
      return;
    }
    if (el.id === 'od-card-kw') {
      const pos = el.selectionStart;
      UI.orderCardFilter.kw = el.value;
      UI.orderCardFilter.page = 1;
      renderKeepFocus('od-card-kw', pos);
      return;
    }
    if (el.id === 'rf-agent-input') {
      UI.rf.agentKw = el.value;
      UI.rf.agentId = '';
      setP('mc_refund', 1);
      const sortedAgents = [...BIZ.wallets].sort((x, y) => String(x.createdAt || '').localeCompare(String(y.createdAt || '')));
      const pos = el.selectionStart;
      renderKeepFocus('rf-agent-input', pos);
      const combo = document.getElementById('rf-agent-combo');
      const dd = document.getElementById('rf-agent-dd');
      if (combo) combo.classList.add('open');
      if (dd) dd.innerHTML = renderAgentComboDropdownHtml(sortedAgents, el.value, '').replace(/data-combo-pick=/g, 'data-rf-combo-pick=');
      return;
    }
    if (el.dataset.rfQty !== undefined && opsRefundDraft) {
      const idx = Number(el.dataset.rfQty);
      const en = opsRefundDraft.entries[idx];
      if (en && en.refundable > 0) {
        // 原样保留用户输入字符串，严禁静默剥离小数点或负号
        en.rawQty = el.value;
        refreshOpsRefundSummaryDom();
      }
      return;
    }
    if (el.id === 'po-reason' && UI.placeOrderDraft) {
      UI.placeOrderDraft.withholdReason = el.value;
      if (el.value.trim()) delete UI.placeOrderDraft.errors.reason;
      el.classList.toggle('err', !el.value.trim());
      return;
    }
    if (el.id === 'ops-cancel-reason') {
      const err = document.getElementById('ops-cancel-err');
      if (err && el.value.trim()) err.textContent = '';
      el.classList.toggle('err', !el.value.trim());
      return;
    }
    if (el.id === 'ops-refund-reason') {
      const err = document.getElementById('ops-refund-err');
      if (err && el.value.trim()) err.textContent = '';
      el.classList.toggle('err', !el.value.trim());
      return;
    }
    if (el.id === 'audit-remark') {
      const err = document.getElementById('audit-err');
      if (err && el.value.trim()) err.textContent = '';
      el.classList.toggle('err', false);
      return;
    }
    if (el.id === 'wl-agent-input') {
      const f = getF('wl_acc');
      f.kw = el.value;
      f.agentId = '';
      const combo = document.getElementById('wl-agent-combo');
      const dd = document.getElementById('wl-agent-dd');
      const sortedAgents = [...BIZ.wallets].sort((x, y) => String(x.createdAt || '').localeCompare(String(y.createdAt || '')) || String(x.agentId || '').localeCompare(String(y.agentId || '')));
      if (combo) combo.classList.add('open');
      if (dd) dd.innerHTML = renderAgentComboDropdownHtml(sortedAgents, el.value, '');
      return;
    }
    if (el.id === 'no-cardname') {
      const cnt = document.getElementById('no-cardname-cnt');
      if (cnt) cnt.textContent = `${el.value.length}/12`;
      const err = document.getElementById('no-err-cardname');
      if (err) err.textContent = el.value.trim() ? '' : '请输入点评卡名称';
      el.classList.toggle('err', !el.value.trim());
    } else if (el.id === 'no-growth') {
      const chk = HUB.validateRawPositiveInt(el.value, 1, 999, '点评面值');
      const err = document.getElementById('no-err-growth');
      if (err) err.textContent = chk.ok ? '' : chk.error;
      el.classList.toggle('err', !chk.ok);
    } else if (el.id === 'no-total-qty' && newOrderDraft) {
      newOrderDraft.totalQty = el.value;
    } else if (el.id === 'rc-amount' && rechargeDraft) {
      rechargeDraft.amount = el.value;
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (UI.batchTrackOpen) {
        e.stopPropagation();
        UI.batchTrackOpen = false;
        refreshBatchLogisticsStrip();
        return;
      }
      if (document.getElementById('mc-modal-root')?.innerHTML) {
        closeModal();
        return;
      }
      if (document.getElementById('mc-subdrawer-root')?.innerHTML) {
        closeSubDrawer();
        return;
      }
      if (document.getElementById('mc-drawer-root')?.innerHTML) {
        closeDrawer();
      }
    }
  }, true);

  document.addEventListener('click', e => {
    if (e.target.classList?.contains('mc-drawer-mask')) {
      if (e.target.classList.contains('sub-level')) closeSubDrawer();
      else closeDrawer();
      return;
    }

    if (UI.batchTrackOpen && !e.target.closest('.cd-trk-pop, .cd-trk-btn')) {
      UI.batchTrackOpen = false;
      refreshBatchLogisticsStrip();
    }

    const rfComboPick = e.target.closest('[data-rf-combo-pick]');
    if (rfComboPick) {
      UI.rf.agentId = rfComboPick.dataset.rfComboPick;
      UI.rf.agentKw = rfComboPick.dataset.comboName;
      if (UI.rf.mode === '直营') UI.rf.mode = '代理';
      setP('mc_refund', 1);
      document.getElementById('rf-agent-combo')?.classList.remove('open');
      render();
      return;
    }
    if (e.target.id === 'rf-agent-input' && !e.target.disabled) {
      document.getElementById('rf-agent-combo')?.classList.add('open');
      return;
    }
    if (!e.target.closest('#rf-agent-combo')) {
      document.getElementById('rf-agent-combo')?.classList.remove('open');
    }

    const comboPick = e.target.closest('[data-combo-pick]');
    if (comboPick) {
      const f = getF('wl_acc');
      f.agentId = comboPick.dataset.comboPick;
      f.kw = comboPick.dataset.comboName;
      document.getElementById('wl-agent-combo')?.classList.remove('open');
      render();
      return;
    }
    if (e.target.id === 'wl-agent-input') {
      document.getElementById('wl-agent-combo')?.classList.add('open');
      return;
    }
    if (!e.target.closest('#wl-agent-combo')) {
      document.getElementById('wl-agent-combo')?.classList.remove('open');
    }

    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const raw = btn.dataset.act;
    const [act, p1, p2] = raw.split(':');
    switch (act) {
      case 'noPermTip':
        toast(`当前角色暂无「${p1 || '当前操作'}」权限`, 'err');
        break;
      case 'copyText': {
        const text = raw.slice('copyText:'.length);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).catch(() => {});
        }
        toast('已复制：' + text);
        clearTimeout(btn._t);
        btn.classList.add('ok');
        btn.innerHTML = CP_OK;
        btn._t = setTimeout(() => {
          btn.classList.remove('ok');
          btn.innerHTML = CP_IC;
        }, 1500);
        break;
      }
      case 'toggleBatchTrack':
        UI.batchTrackOpen = !UI.batchTrackOpen;
        refreshBatchLogisticsStrip();
        break;
      case 'closeBatchTrack':
        UI.batchTrackOpen = false;
        refreshBatchLogisticsStrip();
        break;
      case 'toggleAgentCombo': {
        const combo = document.getElementById('wl-agent-combo');
        if (combo) {
          const isOpen = combo.classList.toggle('open');
          if (isOpen) document.getElementById('wl-agent-input')?.focus();
        }
        break;
      }
      case 'clearAgentCombo': {
        const f = getF('wl_acc');
        f.agentId = '';
        f.kw = '';
        render();
        document.getElementById('wl-agent-input')?.focus();
        document.getElementById('wl-agent-combo')?.classList.add('open');
        break;
      }
      case 'toggleRfAgentCombo': {
        const combo = document.getElementById('rf-agent-combo');
        if (combo && UI.rf.mode !== '直营') {
          const isOpen = combo.classList.toggle('open');
          if (isOpen) document.getElementById('rf-agent-input')?.focus();
        }
        break;
      }
      case 'clearRfAgentCombo':
        UI.rf.agentId = '';
        UI.rf.agentKw = '';
        setP('mc_refund', 1);
        render();
        break;
      case 'statTab':
        BIZ = D.loadBiz();
        UI.statTab = p1;
        render();
        break;
      case 'walletTab':
        BIZ = D.loadBiz();
        UI.walletTab = p1;
        render();
        break;
      case 'orderKpi':
        UI.orderKpi = UI.orderKpi === p1 ? '' : p1;
        getF('mc_order').status = UI.orderKpi;
        getA('mc_order').status = UI.orderKpi;
        setP('mc_order', 1);
        render();
        break;
      case 'rfKpi':
        UI.rf.kpi = UI.rf.kpi === p1 ? '' : p1;
        UI.rf.tp = '';
        setP('mc_refund', 1);
        render();
        break;
      case 'queryRfFilters':
        BIZ = D.loadBiz();
        setP('mc_refund', 1);
        render();
        break;
      case 'resetRfFilters':
        UI.rf = { q: '', tp: '', mode: '', agentId: '', agentKw: '', kpi: '', dt: 'm', d1: '', d2: '' };
        setP('mc_refund', 1);
        render();
        break;
      case 'raKpi':
        UI.ra.kpi = UI.ra.kpi === p1 ? '' : p1;
        UI.ra.status = '';
        setP('mc_audit', 1);
        render();
        break;
      case 'queryRaFilters':
        BIZ = D.loadBiz();
        setP('mc_audit', 1);
        render();
        break;
      case 'resetRaFilters':
        UI.ra = { q: '', status: '', agentId: '', kpi: '', dt: 'm', d1: '', d2: '' };
        setP('mc_audit', 1);
        render();
        break;
      case 'query':
        BIZ = D.loadBiz();
        UI.applied[p1] = { ...getF(p1) };
        if (p1 === 'mc_order') UI.orderKpi = UI.applied.mc_order.status || '';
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
      case 'openOrderDetail':
        BIZ = D.loadBiz();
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
        UI.orderCardFilter = { ...UI.orderCardFilter, kw: '', cat: '', st: '', page: 1 };
        render();
        break;
      case 'previewCardQr':
        showCardQrModal(p1, p2);
        break;
      case 'downloadCardQrSvg': {
        const o = BIZ.orders.find(x => x.orderNo === p1);
        const card = o ? buildOrderCards(o).find(c => c.seq === Number(p2)) : null;
        if (card) {
          const svgBytes = new TextEncoder().encode(makeQrSvg(card.qrUrl, 360));
          downloadBlob(svgBytes, `${card.cardNo}_二维码.svg`, 'image/svg+xml');
          toast(`已下载 ${card.cardNo}_二维码.svg`, 'ok');
        }
        break;
      }
      case 'downloadOrderVector': {
        const o = BIZ.orders.find(x => x.orderNo === p1);
        if (o) {
          const isRfid = (o.items || []).some(it => isRfidCat(it.category));
          const { rfidPdfName, qrPdfName } = resolveBatchVectorPdfNames({
            schoolId: o.schoolId,
            schoolName: o.schoolName,
            mode: o.mode,
            agentId: o.agentId,
            agentName: o.agentName,
          });
          const pdfBytes = buildCardVectorPdfBytes(o.batchNo || o.orderNo, isRfid ? 'RFID' : 'QR');
          const fname = isRfid ? rfidPdfName : qrPdfName;
          downloadBlob(pdfBytes, fname, 'application/pdf');
          toast(`已下载版式文件 ${fname}`, 'ok');
        }
        break;
      }
      case 'exportOrderCardsXlsx': {
        const o = BIZ.orders.find(x => x.orderNo === p1);
        if (o) {
          const cards = buildOrderCards(o);
          const rowsHtml = cards.map(c => {
            const svgStr = makeQrSvg(c.qrUrl, 68);
            const dataUri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
            return `<tr style="height:78px">
              <td style="text-align:center;vertical-align:middle">${esc(c.cardName)}</td>
              <td style="text-align:center;vertical-align:middle">${esc(isRfidCat(c.category) ? 'RFID点评卡' : '二维码点评卡')}</td>
              <td style="text-align:center;vertical-align:middle;mso-number-format:'\\@'">${esc(c.cardNo)}</td>
              <td style="text-align:left;vertical-align:middle;mso-number-format:'\\@'">${esc(c.qrUrl)}</td>
              <td style="text-align:center;vertical-align:middle"><img src="${dataUri}" width="68" height="68" alt="${esc(c.cardNo)}"></td>
              <td style="text-align:center;vertical-align:middle">${esc(c.status)}</td>
            </tr>`;
          }).join('');
          const htmlBook = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>table{border-collapse:collapse;font-family:"Microsoft YaHei",sans-serif;font-size:12px}th,td{border:1px solid #d9d9d9;padding:6px 10px;text-align:center;vertical-align:middle}th{background:#f5f7fa;font-weight:700}</style></head><body><table><thead><tr><th>点评卡名称</th><th>款式</th><th>卡号</th><th>二维码地址</th><th>二维码图片</th><th>卡片状态</th></tr></thead><tbody>${rowsHtml}</tbody></table></body></html>`;
          downloadBlob(new Blob(['\ufeff' + htmlBook], { type: 'application/vnd.ms-excel;charset=utf-8' }), `${o.orderNo}_德育点评卡卡号与二维码明细.xls`, 'application/vnd.ms-excel;charset=utf-8');
          const cName = dispCat((o.items && o.items[0] && o.items[0].cardName) || '德育点评卡');
          D.mirrorOpsLog('导出卡号与二维码', `办理记录 ${o.orderNo}`, `导出办理记录 ${o.orderNo}（学校：${o.schoolName}，${cName}）本单卡号与二维码明细表（共 ${cards.length} 张）。`, o.orderNo);
          toast(`已导出本单 ${cards.length} 张德育点评卡卡号与二维码明细`, 'ok');
        }
        break;
      }
      case 'jumpOrderDetail': jumpToOrderDetail(p1); break;
      case 'jumpRefundDrawer': jumpToRefundDrawer(p1); break;
      case 'jumpAuditDrawer': jumpToAuditDrawer(p1); break;
      case 'jumpSchoolOrders': {
        const sumApplied = getA('stat_sum');
        const targetSchoolName = raw.slice('jumpSchoolOrders:'.length);
        const yr = sumApplied.academicYear || '';
        const schOrders = (BIZ.orders || [])
          .filter(o => o && o.status !== '待下单' && o.status !== '待支付' && o.status !== '待确认' && o.schoolName === targetSchoolName && (!yr || orderAcademicYear(o) === yr))
          .sort((x, y) => String(y.submitTime || '').localeCompare(String(x.submitTime || '')));
        let totQty = 0, rfQty = 0, paidAmt = 0, rfAmt = 0;
        const rowsHtml = schOrders.map(o => {
          const m = calcOrderMetrics(o);
          const isDirect = o.mode === '直营';
          totQty += m.totalQty;
          rfQty += m.refundQty;
          paidAmt += isDirect ? 0 : m.paidAmount;
          rfAmt += isDirect ? 0 : m.refundAmount;
          const firstIt = o.items?.[0] || {};
          return `<tr>
            <td class="mono">${esc(o.orderNo)}</td>
            <td>${esc(m.categories.join('、') || '--')}</td>
            <td>${esc(firstIt.cardName || '--')}</td>
            <td><b>${fmtNum(m.totalQty)}</b></td>
            <td>${fmtNum(m.refundQty)}</td>
            <td class="amt">${isDirect ? '¥0.00' : fmtMoney(Number(firstIt.unitPrice || 0))}</td>
            <td class="amt">${isDirect ? '¥0.00' : fmtMoney(m.paidAmount)}</td>
            <td class="mono">${esc(o.batchNo || '--')}</td>
            <td>${statusTag(o.status)}</td>
            <td>${esc(o.submitTime || '--')}</td>
          </tr>`;
        }).join('');
        const headO = schOrders[0] || {};
        const bodyHtml = `
          <div class="sum-strip" style="margin-bottom:12px">
            <span>学校名称：<b>${esc(targetSchoolName)}</b></span>
            <span>运营模式：<b>${esc(headO.mode || '--')}</b></span>
            <span>所属代理商：<b>${esc(headO.agentName || '--')}</b></span>
            <span>办理学年：<b>${esc(yr || '全部学年')}</b></span>
            <span>办理张数：<b>${fmtNum(totQty)} 张</b>${rfQty > 0 ? `（已退 ${fmtNum(rfQty)} 张）` : ''}</span>
            <span>实付总额：<b>${fmtMoney(paidAmt)}</b></span>
            <span>已退总额：<b>${fmtMoney(rfAmt)}</b></span>
          </div>
          <div style="max-height:420px;overflow:auto;border:1px solid var(--color-border-light);border-radius:6px">
            <table class="mc-tbl">
              <thead><tr><th>办理记录编号</th><th>产品类别</th><th>点评卡名称</th><th>办理张数</th><th>退款张数</th><th class="amt">单价</th><th class="amt">实付金额</th><th>订单批次号</th><th>记录状态</th><th>提交时间</th></tr></thead>
              <tbody>${rowsHtml || '<tr><td colspan="10" style="text-align:center;color:var(--color-text-muted);padding:28px 0">暂无办理明细记录</td></tr>'}</tbody>
            </table>
          </div>
        `;
        openModal(`${targetSchoolName} · 办理详情`, bodyHtml, `<button type="button" class="btn pri" data-act="closeModal">关闭</button>`, 'xl');
        break;
      }
      case 'viewBatch': showBatchDetailModal(raw.slice('viewBatch:'.length), false); break;
      case 'viewBatchTrack': showBatchDetailModal(raw.slice('viewBatchTrack:'.length), true); break;
      case 'placeOrderModal': showPlaceOrderModal(p1); break;
      case 'doPlaceOrder': executePlaceOrder(p1); break;
      case 'submitProdModal': showSubmitProdModal(p1); break;
      case 'pickProdShipTarget':
        if (UI.submitProdDraft) {
          UI.submitProdDraft.shipTarget = p1 || 'SCHOOL';
          renderSubmitProdModalBody();
        }
        break;
      case 'doSubmitProd': executeSubmitProd(p1); break;
      case 'shipModal': showShipModal(p1); break;
      case 'doShipBatch': executeShipBatch(p1); break;
      case 'confirmRecvModal': showConfirmRecvModal(p1); break;
      case 'doConfirmRecv': executeConfirmRecv(p1); break;
      case 'exportPkg': showExportPkgModal(p1, false); break;
      case 'regenPkgZip': showExportPkgModal(p1, true); break;
      case 'downloadPkgZip': triggerBatchZipDownload(p1); break;
      case 'openNewOrderModal': openNewOrderModal(); break;
      case 'submitNewOrder': submitNewOrder(); break;
      case 'openOrderDrawer': jumpToOrderDetail(p1); break;
      case 'openSubOrderDrawer': showOrderDetailDrawer(p1, true); break;
      case 'opsCancelOrder': showOpsCancelModal(p1); break;
      case 'doOpsCancelOrder': executeOpsCancelOrder(p1); break;
      case 'opsRefundOrder': showOpsRefundModal(p1); break;
      case 'doOpsRefundOrder': promptConfirmOpsRefundOrder(p1); break;
      case 'confirmDoOpsRefundOrder': executeOpsRefundOrder(p1); break;
      case 'openRefundDrawer': showRefundDrawer(p1); break;
      case 'openAuditDrawer': showAuditDrawer(p1, p2 || 'audit'); break;
      case 'viewRefundAudit': showAuditDrawer(p1, 'view'); break;
      case 'approveRefundAudit': showAuditActionModal(p1, true); break;
      case 'rejectRefundAudit': showAuditActionModal(p1, false); break;
      case 'submitRefundAuditModal': {
        const dec = document.querySelector('input[name="mca-decision"]:checked')?.value === '1';
        executeRefundAudit(p1, dec);
        break;
      }
      case 'doRefundAudit': executeRefundAudit(p1, p2 === '1'); break;
      case 'openRechargeModal': openRechargeModal(p1); break;
      case 'fillSampleReceipt':
        if (rechargeDraft) {
          pullRechargeDraft();
          if (!rechargeDraft.amount) rechargeDraft.amount = '10000.00';
          if (!rechargeDraft.bankSerial) rechargeDraft.bankSerial = 'ICBC' + Date.now();
          rechargeDraft.voucherName = `${rechargeDraft.agentName}_银行电子回单.png`;
          rechargeDraft.voucherMime = 'image/svg+xml';
          rechargeDraft.voucherUrl = D.makeBankReceiptSvg(rechargeDraft.payerName || rechargeDraft.agentName, Number(rechargeDraft.amount || 10000), rechargeDraft.bankSerial, rechargeDraft.arrivalDate);
          delete rechargeDraft.errors.voucher;
          renderRechargeModal();
        }
        break;
      case 'submitRecharge': submitRecharge(); break;
      case 'previewVoucherApp': previewVoucherByApp(p1); break;
      case 'openRechargeAppAudit': showRechargeAppAuditModal(p1); break;
      case 'submitRechargeAppAudit': {
        const dec = document.querySelector('input[name="rcapp-decision"]:checked')?.value === '1';
        executeRechargeAppAudit(p1, dec);
        break;
      }
      case 'approveRechargeApp': showRechargeAppAuditModal(p1); break;
      case 'rejectRechargeApp': showRechargeAppAuditModal(p1); break;
      case 'doRechargeAppAudit': executeRechargeAppAudit(p1, p2 === '1'); break;
      case 'openLedgerDrawer': openLedgerDrawer(p1); break;
      case 'filterLedger':
        UI.drawerFilter = {
          type: document.getElementById('ld-type')?.value || '',
          kw: document.getElementById('ld-kw')?.value || '',
          d1: document.getElementById('ld-d1')?.value || '',
          d2: document.getElementById('ld-d2')?.value || '',
        };
        renderLedgerDrawer();
        break;
      case 'resetLedger':
        UI.drawerFilter = { type: '', kw: '', d1: '', d2: '' };
        renderLedgerDrawer();
        break;
      case 'previewTxVoucher': previewLedgerVoucher(p1); break;
      case 'previewWithdrawTx': previewWithdrawModal(p1); break;
      case 'exportStatXlsx': {
        const batches = buildMpBatches();
        if (UI.statTab === 'sum') {
          const a = getA('stat_sum');
          const filtered = batches.filter(b =>
            (!a.prov || b.province === a.prov) &&
            (!a.city || b.city === a.city) &&
            (!a.dist || b.district === a.dist) &&
            (!a.school || b.schoolName.includes(a.school.trim())) &&
            (!a.mode || b.mode === a.mode) &&
            (!a.agentId || b.agentId === a.agentId)
          );
          const map = {};
          filtered.forEach(b => {
            if (!map[b.schoolName]) map[b.schoolName] = { region: b.region, schoolName: b.schoolName, mode: b.mode, agentName: b.mode === '直营' ? '--' : (b.agentName || '--'), qrQty: 0, rfidQty: 0, totalQty: 0, paidAmount: 0, refundQty: 0, refundAmount: 0 };
            const r = map[b.schoolName];
            r.qrQty += b.qrQty; r.rfidQty += b.rfidQty; r.totalQty += b.totalQty;
            r.paidAmount += (b.mode === '直营' ? 0 : b.paidAmount); r.refundQty += b.refundQty; r.refundAmount += (b.mode === '直营' ? 0 : b.refundAmount);
          });
          const rows = Object.values(map).map(r => [r.region, r.schoolName, r.mode, r.agentName, r.qrQty, r.rfidQty, r.totalQty, r.paidAmount.toFixed(2), r.refundQty, r.refundAmount.toFixed(2)]);
          if (!rows.length) { toast('当前筛选条件下暂无可导出数据', 'err'); break; }
          downloadBlob(buildSimpleXlsxBytes('德育点评卡办理汇总', ['所在区域', '学校名称', '运营模式', '所属代理商', '二维码点评卡(张)', 'RFID点评卡(张)', '办理张数', '付费金额(元)', '退款张数', '退款金额(元)'], rows), '德育点评卡办理汇总.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
          D.mirrorOpsLog('导出数据', '德育点评卡 › 办理统计', `导出办理汇总报表共 ${rows.length} 条记录`);
          toast('已导出德育点评卡办理汇总.xlsx', 'ok');
        } else {
          const tabStatusMap = { waitProd: '待生产', prod: '生产中', ship: '已发货', signed: '已签收', done: '已完成' };
          const targetSt = tabStatusMap[UI.statTab] || '';
          const scope = UI.statTab === 'all' ? 'stat_all' : ('stat_' + UI.statTab);
          const a = getA(scope);
          const kwNo = (a.batchNo || '').trim().toLowerCase();
          const list = batches.filter(b =>
            (!targetSt || b.status === targetSt) &&
            (!a.prov || b.province === a.prov) &&
            (!a.city || b.city === a.city) &&
            (!a.dist || b.district === a.dist) &&
            (!a.school || b.schoolName.includes(a.school.trim())) &&
            (!a.category || b.categories.includes(dispCat(a.category))) &&
            (!kwNo || (b.mcNo || '').toLowerCase().includes(kwNo)) &&
            (!a.status || b.status === a.status) &&
            (!a.mode || b.mode === a.mode) &&
            (!a.agentId || b.agentId === a.agentId) &&
            matchDateRange(b.sortTime, a.d1, a.d2)
          );
          if (!list.length) { toast('当前筛选条件下暂无可导出数据', 'err'); break; }
          const headers = ['订单批次号', '所在区域', '学校名称', '运营模式', '所属代理商', '类型总数', '二维码点评卡(张)', 'RFID点评卡(张)', '办理张数', '付费金额(元)', '退款张数', '退款金额(元)', '状态'];
          const rows = list.map(b => [b.mcNo || '--', b.region, b.schoolName, b.mode, b.mode === '直营' ? '--' : (b.agentName || '--'), b.orderCount, b.qrQty, b.rfidQty, b.totalQty, (b.mode === '直营' ? 0 : b.paidAmount).toFixed(2), b.refundQty, (b.mode === '直营' ? 0 : b.refundAmount).toFixed(2), b.status]);
          const title = `德育点评卡办理统计（${targetSt || '全部订单'}）`;
          downloadBlob(buildSimpleXlsxBytes(title, headers, rows), `${title}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
          D.mirrorOpsLog('导出数据', '德育点评卡 › 办理统计', `导出${title}共 ${rows.length} 条记录`);
          toast(`已导出 ${title}.xlsx`, 'ok');
        }
        break;
      }
      case 'exportRechargeAuditXlsx': {
        const a = getA('wallet_apps');
        const kw = (a.kw || '').trim().toLowerCase();
        const list = (BIZ.rechargeApps || []).filter(r =>
          (!kw || String(r.appNo || '').toLowerCase().includes(kw) || String(r.agentName || '').toLowerCase().includes(kw) || String(r.bankSerial || '').toLowerCase().includes(kw)) &&
          (!a.payMethod || r.payMethod === a.payMethod) &&
          (!a.status || r.status === a.status) &&
          matchDateRange(r.submitTime, a.d1, a.d2)
        );
        if (!list.length) { toast('当前筛选条件下暂无可导出数据', 'err'); break; }
        const headers = ['充值申请单号', '代理商名称', '申请充值金额(元)', '打款方式', '付款户名', '付款开户行', '付款账号', '银行流水号', '提交时间', '状态', '审核人'];
        const rows = list.map(r => [r.appNo, r.agentName, Number(r.amount || 0).toFixed(2), r.payMethod || '--', r.payerName || '--', r.payerBankName || '--', r.payerAccountNo || '--', r.bankSerial || '--', r.submitTime || '--', r.status || '--', r.auditor || '--']);
        downloadBlob(buildSimpleXlsxBytes('代理商线下充值审核明细', headers, rows), '代理商线下充值审核明细.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.mirrorOpsLog('导出数据', '财务结算 › 充值审核', `导出代理商线下充值审核明细共 ${rows.length} 条记录`);
        toast('已导出代理商线下充值审核明细.xlsx', 'ok');
        break;
      }
      case 'exportOrdersXlsx': {
        if (!D.hasOpsPerm('德育点评卡/办理明细/导出')) { toast('当前角色暂无导出权限', 'err'); break; }
        const { list } = getFilteredOpsOrders();
        if (!list.length) { toast('当前筛选结果为空，无可导出记录', 'err'); break; }
        const headers = ['办理记录编号', '订单批次号', '学校名称', '运营模式', '所属代理商', '款式', '点评卡名称', '点评维度', '点评项', '点评面值', '办理张数', '退款张数', '实付金额(元)', '记录状态', '提交时间'];
        const rows = list.map(o => {
          const m = calcOrderMetrics(o);
          const it0 = (o.items && o.items[0]) || {};
          return [o.orderNo, o.batchNo || '--', o.schoolName, o.mode, o.mode === '直营' ? '--' : (o.agentName || '--'), sortCategoriesQrFirst(m.categories).join('、'), dispCat(it0.cardName || '--'), it0.dimension || '--', dispEvalItem(it0.evalItem), it0.growthScore != null ? Number(it0.growthScore) : '--', m.totalQty, m.refundQty, (o.mode === '直营' ? 0 : m.netPaidAmount).toFixed(2), o.status, o.submitTime];
        });
        downloadBlob(buildSimpleXlsxBytes('德育点评卡办理明细', headers, rows), '德育点评卡办理明细报表.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.mirrorOpsLog('导出办理明细', '', `导出办理明细报表共 ${list.length} 条记录`);
        toast('已导出德育点评卡办理明细报表.xlsx', 'ok');
        break;
      }
      case 'exportRefundsXlsx': {
        if (!D.hasOpsPerm('德育点评卡/退款单/导出')) { toast('当前角色暂无导出权限', 'err'); break; }
        const list = getFilteredRefunds(false);
        if (!list.length) { toast('当前筛选结果为空，无可导出记录', 'err'); break; }
        const headers = ['退款单编号', '办理记录编号', '学校', '运营模式', '所属代理商', '退款金额(元)', '退款类型', '退款张数', '退回渠道', '关联钱包流水', '退款单状态', '操作人', '发起时间', '退款成功时间', '退款说明'];
        const rows = list.map(r => [r.refundNo, r.orderNo, r.schoolName, r.mode, r.mode === '直营' ? '--' : (r.agentName || '--'), r.refundAmount.toFixed(2), D.normalizeRefundType(r.refundType), r.refundQty, '代理商预充值钱包', r.walletTxNo || '--', r.status === '已退款' ? '退款成功' : (r.status || '退款成功'), r.operator || '—', r.createdAt, r.okAt || r.createdAt, r.reason || '—']);
        downloadBlob(buildSimpleXlsxBytes('德育点评卡退款单', headers, rows), '德育点评卡退款单报表.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.mirrorOpsLog('导出点评卡退款单', '', `导出德育点评卡退款单报表共 ${list.length} 条记录`);
        toast('已导出德育点评卡退款单报表.xlsx', 'ok');
        break;
      }
      case 'exportAuditsXlsx': {
        if (!D.hasOpsPerm('德育点评卡/退款审核/导出')) { toast('当前角色暂无导出权限', 'err'); break; }
        const list = getFilteredAudits(false);
        if (!list.length) { toast('当前筛选结果为空，无可导出记录', 'err'); break; }
        const headers = ['申请编号', '办理记录编号', '学校', '所属代理商', '申请金额(元)', '退款张数', '申请状态', '申请人', '申请时间', '申请说明', '审核人', '审核时间', '审核意见/驳回原因', '关联退款单'];
        const rows = list.map(a => [a.auditNo, a.orderNo, a.schoolName, a.agentName, a.refundAmount.toFixed(2), a.applyQty, a.status, a.applicant || '—', a.applyTime, a.reason || '—', a.auditor || '—', a.auditTime || '—', a.auditRemark || '—', a.refundNo || '—']);
        downloadBlob(buildSimpleXlsxBytes('德育点评卡退款申请', headers, rows), '德育点评卡退款申请报表.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.mirrorOpsLog('导出点评卡退款审核', '', `导出德育点评卡退款申请报表共 ${list.length} 条记录`);
        toast('已导出德育点评卡退款申请报表.xlsx', 'ok');
        break;
      }
      case 'rpoKpi':
        UI.rpo.kpi = p1 || '';
        setP('rpo', 1);
        render();
        break;
      case 'rpoSearch':
        UI.rpo.q = document.getElementById('rpo-q')?.value || '';
        UI.rpo.paySt = document.getElementById('rpo-payst')?.value || '';
        UI.rpo.cbSt = document.getElementById('rpo-cbst')?.value || '';
        UI.rpo.channel = document.getElementById('rpo-ch')?.value || '';
        UI.rpo.d1 = document.getElementById('rpo-d1')?.value || '';
        UI.rpo.d2 = document.getElementById('rpo-d2')?.value || '';
        if (UI.rpo.d1 && UI.rpo.d2 && UI.rpo.d1 > UI.rpo.d2) {
          toast('开始日期不能晚于结束日期', 'err');
          break;
        }
        setP('rpo', 1);
        render();
        break;
      case 'rpoReset':
        UI.rpo = { q: '', paySt: '', cbSt: '', channel: '', d1: '', d2: '', kpi: '' };
        setP('rpo', 1);
        render();
        break;
      case 'rpoDetail':
        showRpoDetailDrawer(p1);
        break;
      case 'rpoQueryBank':
        handleRpoQueryBank(p1);
        break;
      case 'rpoManualBook':
        handleRpoManualBook(p1);
        break;
      case 'rpoConfirmBook':
        confirmRpoManualBook(p1);
        break;
      case 'rpoExport': {
        const list = getFilteredRpoList();
        if (!list.length) { toast('当前筛选结果为空，无可导出记录', 'err'); break; }
        const headers = ['支付单号(WP)', '代理商名称', '充值金额(元)', '支付渠道', '银行通道流水号', '支付状态', '回调状态', '钱包入账流水(WL)', '入账方式', '下单时间', '支付/回调时间'];
        const rows = list.map(r => [r.payOrderNo, r.agentName, Number(r.amount || 0).toFixed(2), r.channel, r.bankFlowNo || '--', r.payStatus, r.callbackStatus, r.walletTxNo || '--', r.bookWay || '--', r.createdAt || '--', r.callbackAt || r.paidAt || '--']);
        downloadBlob(buildSimpleXlsxBytes('线上充值支付单', headers, rows), '线上充值支付单报表.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.mirrorOpsLog('导出充值支付单', '', `导出线上充值支付单报表共 ${list.length} 条记录`);
        toast('已导出线上充值支付单报表.xlsx', 'ok');
        break;
      }
      case 'closeModal': closeModal(); break;
      case 'closeDrawer': closeDrawer(); break;
      case 'closeSubDrawer': closeSubDrawer(); break;
    }
  });

  function applyRouteNavParams(pg, navParams) {
    if (!navParams || typeof navParams !== 'object') return;
    if (pg === 'mcStat') {
      if (navParams.statTab) UI.statTab = navParams.statTab;
      if (navParams.openMpNo) {
        UI.statTab = navParams.statTab || 'waitProd';
      }
    } else if (pg === 'agentWallet') {
      if (navParams.walletTab) UI.walletTab = navParams.walletTab;
    }
  }

  function applyPendingNavTarget(pg, navParams = null) {
    applyRouteNavParams(pg, navParams);
    const nav = consumeNavTarget();
    if (pg === 'mcOrder') {
      const hadFilter = consumeJumpOrderFilter();
      if (nav && nav.type === 'orderDetail' && nav.orderNo) {
        UI.orderDetailNo = nav.orderNo;
        UI.orderCardFilter = { kw: '', cat: '', st: '', page: 1, size: 10 };
      } else if (!hadFilter) {
        UI.orderDetailNo = '';
      }
      render();
      window.scrollTo(0, 0);
      return;
    }
    render();
    if (pg === 'mcStat' && navParams?.openMpNo) {
      const hit = buildMpBatches().find(b => b.mpNo === navParams.openMpNo);
      if (hit && hit.status === '待生产') showSubmitProdModal(hit.mpNo);
      else if (hit) showBatchDetailModal(hit.mpNo, false);
    } else if (pg === 'mcRefund' && nav && nav.type === 'refundDrawer' && nav.refundNo) {
      showRefundDrawer(nav.refundNo);
    } else if (pg === 'mcRefundAudit') {
      if (navParams?.openAuditNo) showAuditDrawer(navParams.openAuditNo, 'audit');
      else if (nav && nav.type === 'auditDrawer' && nav.auditNo) showAuditDrawer(nav.auditNo, 'audit');
    } else if (pg === 'agentWallet' && navParams?.openAppNo) {
      const hitApp = BIZ.rechargeApps.find(a => a.appNo === navParams.openAppNo);
      if (hitApp && hitApp.status === '待审核' && D.hasOpsPerm('财务结算/代理商结算明细/充值审核')) {
        showRechargeAppAuditModal(hitApp.appNo, true);
      } else if (hitApp) {
        previewVoucherByApp(hitApp.appNo);
      }
    }
  }

  function switchPage(pg, navParams = null) {
    if (!pg) return;
    BIZ = D.loadBiz();
    closeModal();
    closeDrawer();
    UI.page = pg;
    applyPendingNavTarget(pg, navParams);
  }

  window.addEventListener('message', e => {
    if (e.origin !== location.origin) return;
    if (e.data?.channel === 'zxh-moral-card-nav-v1' && e.data.page) {
      switchPage(e.data.page, e.data.navParams || null);
      return;
    }
    if (e.data?.channel === 'zxh-ops-user-changed-v1' || e.data?.channel === 'zxh-top-audit-completed-v1') {
      BIZ = D.loadBiz();
      render();
      if (UI.placeOrderDraft) renderPlaceOrderModal();
      return;
    }
    if (e.data?.channel === 'zxh-demo-action-v1') {
      const act = e.data.action;
      if (act === 'openNewOrderModal') {
        openNewOrderModal();
      } else if (act === 'fillSampleReceipt') {
        if (!rechargeDraft && BIZ.wallets?.length) openRechargeModal(BIZ.wallets[0].agentId);
        if (rechargeDraft) {
          pullRechargeDraft();
          if (!rechargeDraft.amount) rechargeDraft.amount = '10000.00';
          if (!rechargeDraft.bankSerial) rechargeDraft.bankSerial = 'ICBC' + Date.now();
          rechargeDraft.voucherName = `${rechargeDraft.agentName}_银行电子回单.png`;
          rechargeDraft.voucherMime = 'image/svg+xml';
          rechargeDraft.voucherUrl = D.makeBankReceiptSvg(rechargeDraft.payerName || rechargeDraft.agentName, Number(rechargeDraft.amount || 10000), rechargeDraft.bankSerial, rechargeDraft.arrivalDate);
          delete rechargeDraft.errors.voucher;
          renderRechargeModal();
          toast('已填入示例银行电子回单凭证', 'ok');
        }
      } else if (act === 'simulateBatchChanged') {
        BIZ = D.loadBiz();
        const waitProdMp = buildMpBatches().find(b => b.status === '待生产' && b.activeOrders.length > 0);
        if (!waitProdMp) { toast('当前暂无待生产批次可模拟变更', 'err'); return; }
        UI.statTab = 'waitProd';
        render();
        showSubmitProdModal(waitProdMp.mpNo);
        // 模拟在运营打开确认生产弹窗后、点击确认前，该批次下 1 条待生产明细发生并发取消
        const fresh = D.loadBiz();
        const target = fresh.orders.find(x => x.mpNo === waitProdMp.mpNo && x.status === '待生产');
        if (target) {
          target.status = '已取消';
          target.cancelActor = 'OPS';
          target.cancelTime = D.nowStr();
          target.cancelReason = '确认生产前并发取消该款式记录';
          target.excludedFromStats = true;
          D.saveBiz(fresh);
        }
        toast('已模拟待生产批次明细并发变更，请点击弹窗「确认生产」验证快照拦截！');
      } else if (act === 'simulateOverOneYearBlockRefund' || act === 'simulateUsedCardBlockRefund') {
        BIZ = D.loadBiz();
        const target = BIZ.orders.find(o => ['生产中', '已发货', '已签收', '已完成'].includes(o.status) && o.mode === '代理' && !hasPendingRefundAudit(o.orderNo))
          || BIZ.orders.find(o => ['生产中', '已发货', '已签收', '已完成'].includes(o.status));
        if (!target) { toast('当前暂无生产中/已发货/已签收/已完成办理记录可模拟', 'err'); return; }
        const oldD = new Date(Date.now() - 400 * 86400000);
        const pad = n => String(n).padStart(2, '0');
        const oldStr = `${oldD.getFullYear()}-${pad(oldD.getMonth() + 1)}-${pad(oldD.getDate())} 10:00:00`;
        target.submitTime = oldStr;
        if (target.payTime) target.payTime = oldStr;
        D.saveBiz(BIZ);
        render();
        if (canRefundOrder(target)) showOpsRefundModal(target.orderNo);
        else showOpsCancelModal(target.orderNo);
      } else if (act === 'simulateMcaBlockCancel') {
        BIZ = D.loadBiz();
        const target = BIZ.orders.find(o => ['待生产', '生产中', '已发货'].includes(o.status) && o.mode === '代理') || BIZ.orders.find(o => ['待生产', '生产中', '已发货'].includes(o.status));
        if (!target) { toast('暂无可演示的办理记录', 'err'); return; }
        if (!hasPendingRefundAudit(target.orderNo)) {
          const it = (target.items || [])[0] || { category: 'RFID点评卡', modelName: 'RFID标准点评卡', cardName: '礼仪示范卡', unitPrice: 3.5, paidQty: 100 };
          const qty = Math.max(1, Number(it.paidQty || 0) + Number(it.freeQty || 0));
          BIZ.refundAudits.unshift({
            auditNo: D.genNo('MA'),
            orderNo: target.orderNo,
            mpNo: target.mpNo || '',
            batchNo: target.batchNo || '',
            itemId: it.itemId || '',
            schoolName: target.schoolName,
            mode: target.mode || '代理',
            agentId: target.agentId || 'agent-suzhou-borui',
            agentName: target.agentName || '苏州博睿校园服务',
            category: dispCat(it.category),
            modelName: dispCat(it.modelName),
            cardName: dispCat(it.cardName),
            unitPrice: Number(it.unitPrice || 3.5),
            applyQty: qty,
            refundAmount: Number((qty * Number(it.unitPrice || 3.5)).toFixed(2)),
            status: '待审核',
            applicant: '吴敏（sz_borui）',
            applicantId: 'sz_borui',
            applyTime: D.nowStr(),
            reason: '代理商发起整单退款申请（待审核）',
          });
          D.saveBiz(BIZ);
          render();
        }
        showOpsCancelModal(target.orderNo);
      } else if (e.data.toast) {
        toast(e.data.toast, e.data.level === 'err' ? 'err' : '');
      }
    }
  });

  window.addEventListener('storage', e => {
    const watchKeys = [
      D.BIZ_KEY,
      'zxh_moral_cross_mp_hub_v5',
      'zxh_moral_finance_hub_v5',
      'zxh_phase2_moral_card_catalog_v1',
      D.PKG_KEY,
      D.ROLES_PERM_KEY,
      D.ACTIVE_USER_KEY,
    ];
    if (watchKeys.includes(e.key)) {
      if (e.newValue === e.oldValue) return;
      // 若正在打开《批次下单确认》或《提交生产确认》，保留原快照以便点击确认时触发「订单有变化，请刷新后重试」
      if (UI.placeOrderDraft || UI.submitProdDraft) {
        if (e.key === D.ROLES_PERM_KEY || e.key === D.ACTIVE_USER_KEY) {
          BIZ = D.loadBiz();
          render();
          if (UI.placeOrderDraft) renderPlaceOrderModal();
        }
        return;
      }
      const wasOpen = document.getElementById('wl-agent-combo')?.classList.contains('open');
      const wasFocused = document.activeElement?.id === 'wl-agent-input';
      BIZ = D.loadBiz();
      render();
      if (wasOpen) document.getElementById('wl-agent-combo')?.classList.add('open');
      if (wasFocused) document.getElementById('wl-agent-input')?.focus();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (UI.placeOrderDraft || UI.submitProdDraft) return;
    if (document.getElementById('mc-modal-root')?.innerHTML || document.getElementById('mc-drawer-root')?.innerHTML) return;
    BIZ = D.loadBiz();
    render();
  });

  function boot() {
    const params = new URLSearchParams(location.search);
    const pg = params.get('page') || 'mcStat';
    UI.onlyAudit = params.get('onlyAudit') === '1';
    if (UI.onlyAudit) UI.walletTab = 'rechargeAudit';
    const navParams = {};
    ['statTab', 'openMpNo', 'openAuditNo', 'walletTab', 'openAppNo'].forEach(k => {
      if (params.get(k)) navParams[k] = params.get(k);
    });
    UI.page = pg;
    applyPendingNavTarget(pg, Object.keys(navParams).length ? navParams : null);
    document.body.setAttribute('data-unified-ready', 'true');
    window.UnifiedContent = {
      requestLeave(fn) { if (typeof fn === 'function') fn(); },
    };
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ channel: 'zxh-content-v1', type: 'ready' }, location.origin);
      } catch {}
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();

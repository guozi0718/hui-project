(() => {
  'use strict';

  const D = window.MCAgentData;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtMoney = n => '¥' + Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtNum = n => Number(n || 0).toLocaleString('zh-CN');

  let ST = D.loadState();

  const UI = {
    page: 'mcStat', // mcStat | mcOrder | mcRefundApply | mcRefundFlow | walletMgmt
    statTab: 'sum', // sum | all | wait | prod | ship | done
    orderStatusKpi: '',
    refundApplyKpi: '',
    walletTab: 'ledgers', // ledgers | recharges
    filters: {},
    applied: {},
    pages: {},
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

  function getF(scope) { return UI.filters[scope] || (UI.filters[scope] = {}); }
  function getA(scope) { return UI.applied[scope] || (UI.applied[scope] = {}); }
  function getP(scope) { return UI.pages[scope] || 1; }
  function setP(scope, p) { UI.pages[scope] = Math.max(1, p); }

  function statusTag(st) {
    const map = {
      '待生产': 'tag-orange',
      '生产中': 'tag-blue',
      '已发货': 'tag-purple',
      '已收货': 'tag-green',
      '已取消': 'tag-gray',
      '退款成功': 'tag-green',
      '已退款': 'tag-green',
      '待支付': 'tag-orange',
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

  // 构建代理商端办理统计批次列表（无待确认状态；学校/代理商确认下单前取消自动剔除；运营后台收货前取消与售后退款保留统计计数）
  function buildStatBatches() {
    if (UI.forceEmpty) return [];
    const validOrders = (ST.orders || []).filter(o => !o.excludedFromStats);
    const waitPools = {};
    const confirmedMap = {};

    validOrders.forEach(o => {
      const m = calcOrderMetrics(o);
      if (!o.batchNo) {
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
          sortTime: o.submitTime,
          orders: [],
          rfidQty: 0, qrQty: 0, rfidFree: 0, rfidPaid: 0, rfidRef: 0, qrFree: 0, qrPaid: 0, qrRef: 0,
          totalQty: 0, freeQty: 0, paidQty: 0, refundQty: 0, dueAmount: 0, paidAmount: 0, refundAmount: 0, itemCount: 0,
          categoriesSet: new Set(),
        });
        pool.orders.push(o);
        if (o.submitTime > pool.sortTime) pool.sortTime = o.submitTime;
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
          tracks: o.tracks || [],
          walletTxNo: o.walletTxNo || '',
          orders: [],
          rfidQty: 0, qrQty: 0, rfidFree: 0, rfidPaid: 0, rfidRef: 0, qrFree: 0, qrPaid: 0, qrRef: 0,
          totalQty: 0, freeQty: 0, paidQty: 0, refundQty: 0, dueAmount: 0, paidAmount: 0, refundAmount: 0, itemCount: 0,
          categoriesSet: new Set(),
        });
        if (o.status !== '已取消') b.status = o.status;
        if (o.carrier) { b.carrier = o.carrier; b.trackingNo = o.trackingNo; b.shipTime = o.shipTime; b.tracks = o.tracks || b.tracks; }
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

    const all = [...Object.values(waitPools), ...Object.values(confirmedMap)].map(x => ({
      ...x,
      categories: [...x.categoriesSet],
      orderCount: x.orders.length,
    }));

    const rank = { '待生产': 1, '生产中': 2, '已发货': 3, '已收货': 4 };
    all.sort((a, b) => {
      const ra = rank[a.status] || 9, rb = rank[b.status] || 9;
      if (ra !== rb) return ra - rb;
      return String(b.sortTime || '').localeCompare(String(a.sortTime || ''));
    });
    return all;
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

  function schoolSelectHtml(scope, f, key = 'schoolId') {
    return `<div class="f-item"><label>学校名称</label>
      <select class="sel" data-f-scope="${scope}" data-f-key="${key}" style="width:168px">
        <option value="">全部合作学校</option>
        ${ST.schools.map(s => `<option value="${esc(s.id)}" ${f[key] === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
      </select>
    </div>`;
  }

  function dateRangeHtml(scope, f, label = '下单时间') {
    return `<div class="f-item"><label>${esc(label)}</label>
      <div class="date-range-box">
        <input type="date" data-f-scope="${scope}" data-f-key="d1" value="${esc(f.d1 || '')}" ${f.d2 ? `max="${esc(f.d2)}"` : ''}>
        <span style="color:var(--color-text-muted)">至</span>
        <input type="date" data-f-scope="${scope}" data-f-key="d2" value="${esc(f.d2 || '')}" ${f.d1 ? `min="${esc(f.d1)}"` : ''}>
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

  function batchRowActions(b) {
    if (b.status === '待生产') {
      return `<button type="button" class="lk" data-act="viewBatch:${esc(b.key)}">查看</button><button type="button" class="lk" data-act="confirmBatch:${esc(b.schoolId)}">确认下单并支付</button>`;
    }
    const expBtn = ST.exportEnabled ? `<button type="button" class="lk" data-act="exportPkg:${esc(b.batchNo)}">明细导出</button>` : '';
    const shipBtn = (b.status === '生产中' && ST.shipEnabled) ? `<button type="button" class="lk" data-act="shipModal:${esc(b.batchNo)}">发货</button>` : '';
    return `${expBtn}${shipBtn}<button type="button" class="lk" data-act="viewBatch:${esc(b.key)}">查看</button>`;
  }

  /* =========================================================================
   * 页面 1：德育积分卡 -> 办理统计（无待确认状态；仅当前代理商合作学校；无学生/家长字段）
   * ========================================================================= */
  function renderStatPage() {
    const batches = buildStatBatches();
    const counts = {
      all: batches.length,
      wait: batches.filter(b => b.status === '待生产').length,
      prod: batches.filter(b => b.status === '生产中').length,
      ship: batches.filter(b => b.status === '已发货').length,
      done: batches.filter(b => b.status === '已收货').length,
    };

    const tabs = [
      ['sum', '办理汇总', null],
      ['all', '全部订单', counts.all],
      ['wait', '待生产', counts.wait],
      ['prod', '生产中', counts.prod],
      ['ship', '已发货', counts.ship],
      ['done', '已收货', counts.done],
    ];

    let bodyHtml = '';
    if (UI.statTab === 'sum') {
      const scope = 'stat_sum', f = getF(scope), a = getA(scope);
      const schoolMap = {};
      batches.forEach(b => {
        if (a.category && !b.categories.includes(a.category)) return;
        const s = schoolMap[b.schoolId] || (schoolMap[b.schoolId] = {
          schoolId: b.schoolId,
          schoolName: b.schoolName,
          province: b.province, city: b.city, district: b.district,
          region: b.region,
          rfidQty: 0, qrQty: 0, rfidFree: 0, rfidPaid: 0, rfidRef: 0, qrFree: 0, qrPaid: 0, qrRef: 0,
          totalQty: 0, freeQty: 0, paidQty: 0, dueAmount: 0, paidAmount: 0, refundQty: 0, refundAmount: 0,
        });
        s.rfidQty += b.rfidQty; s.qrQty += b.qrQty;
        s.rfidFree += b.rfidFree; s.rfidPaid += b.rfidPaid; s.rfidRef += b.rfidRef;
        s.qrFree += b.qrFree; s.qrPaid += b.qrPaid; s.qrRef += b.qrRef;
        s.totalQty += b.totalQty; s.freeQty += b.freeQty; s.paidQty += b.paidQty;
        s.dueAmount = Number((s.dueAmount + b.dueAmount).toFixed(2));
        s.paidAmount = Number((s.paidAmount + b.paidAmount).toFixed(2));
        s.refundQty += b.refundQty;
        s.refundAmount = Number((s.refundAmount + b.refundAmount).toFixed(2));
      });
      const rows = Object.values(schoolMap).filter(r =>
        (!a.prov || r.province === a.prov) &&
        (!a.city || r.city === a.city) &&
        (!a.dist || r.district === a.dist) &&
        (!a.schoolId || r.schoolId === a.schoolId)
      );
      const sum = rows.reduce((acc, r) => ({
        rfid: acc.rfid + r.rfidQty, qr: acc.qr + r.qrQty, total: acc.total + r.totalQty,
        free: acc.free + r.freeQty, paid: acc.paid + r.paidQty, paidAmt: acc.paidAmt + r.paidAmount,
        ref: acc.ref + r.refundQty, refAmt: acc.refAmt + r.refundAmount,
      }), { rfid: 0, qr: 0, total: 0, free: 0, paid: 0, paidAmt: 0, ref: 0, refAmt: 0 });

      const pg = paginate(rows, scope);
      bodyHtml = `
        <div class="filter-bar">
          ${regionSelectorsHtml(scope, f)}
          ${schoolSelectHtml(scope, f)}
          <div class="f-item"><label>产品类别</label>
            <select class="sel" data-f-scope="${scope}" data-f-key="category">
              <option value="">全部类别</option>
              <option value="RFID积分卡" ${f.category === 'RFID积分卡' ? 'selected' : ''}>RFID积分卡</option>
              <option value="二维码积分卡" ${f.category === '二维码积分卡' ? 'selected' : ''}>二维码积分卡</option>
            </select>
          </div>
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
          </div>
        </div>
        <div class="sum-strip">
          <span>汇总统计</span>
          <span>合作学校：<b>${rows.length}</b> 所</span>
          <span>RFID积分卡：<b>${fmtNum(sum.rfid)}</b> 张</span>
          <span>二维码积分卡：<b>${fmtNum(sum.qr)}</b> 张</span>
          <span>办理张数：<b class="hl">${fmtNum(sum.total)}</b> 张</span>
          <span>赠送张数：<b>${fmtNum(sum.free)}</b> 张</span>
          <span>付费张数：<b>${fmtNum(sum.paid)}</b> 张</span>
          <span>已付渠道货款：<b>${fmtMoney(sum.paidAmt)}</b></span>
          <span>退款张数：<b>${fmtNum(sum.ref)}</b> 张</span>
          <span>已退回钱包：<b>${fmtMoney(sum.refAmt)}</b></span>
        </div>
        <div class="card flush">
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>所在区域</th><th>学校名称</th><th>RFID积分卡（张）</th><th>二维码积分卡（张）</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>钱包已付金额</th><th>退款张数</th><th>退款退回金额</th><th>操作</th></tr></thead>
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
                  <td>
                    <button type="button" class="lk" data-act="viewSchoolSummary:${esc(r.schoolId)}">办理详情</button>
                    <button type="button" class="lk" data-act="jumpSchoolOrders:${esc(r.schoolId)}">查看明细</button>
                  </td>
                </tr>`).join('') : `<tr><td colspan="11" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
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
        (!a.schoolId || b.schoolId === a.schoolId) &&
        (!a.category || b.categories.includes(a.category)) &&
        (!a.batchNo || (b.batchNo || '').toLowerCase().includes(a.batchNo.trim().toLowerCase())) &&
        (!a.status || b.status === a.status) &&
        (!a.d1 && !a.d2 ? true : matchDateRange(b.confirmTime || b.sortTime, a.d1, a.d2))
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
          ${schoolSelectHtml(scope, f)}
          <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="RFID积分卡" ${f.category === 'RFID积分卡' ? 'selected' : ''}>RFID积分卡</option><option value="二维码积分卡" ${f.category === '二维码积分卡' ? 'selected' : ''}>二维码积分卡</option></select></div>
          <div class="f-item"><label>订单批次号</label><input class="ipt" style="width:165px" data-f-scope="${scope}" data-f-key="batchNo" value="${esc(f.batchNo || '')}" placeholder="请输入订单批次号"></div>
          <div class="f-item"><label>状态</label><select class="sel" data-f-scope="${scope}" data-f-key="status"><option value="">全部状态</option>${['待生产', '生产中', '已发货', '已收货'].map(s => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
          ${dateRangeHtml(scope, f, '时间')}
          <div class="f-actions">
            <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
            <button type="button" class="btn" data-act="reset:${scope}">重置</button>
          </div>
        </div>
        <div class="sum-strip">
          <span>汇总统计</span>
          <span>批次/待锁批数：<b>${filtered.length}</b></span>
          <span>RFID积分卡：<b>${fmtNum(sum.rfid)}</b> 张</span>
          <span>二维码积分卡：<b>${fmtNum(sum.qr)}</b> 张</span>
          <span>办理张数：<b class="hl">${fmtNum(sum.total)}</b> 张</span>
          <span>赠送张数：<b>${fmtNum(sum.free)}</b> 张</span>
          <span>付费张数：<b>${fmtNum(sum.paid)}</b> 张</span>
          <span>已付金额：<b>${fmtMoney(sum.paidAmt)}</b></span>
          <span>退款张数：<b>${fmtNum(sum.ref)}</b> 张</span>
          <span>退款金额：<b>${fmtMoney(sum.refAmt)}</b></span>
        </div>
        <div class="card flush">
          <div class="at-tbl-scroll">
            <table class="mc-tbl">
              <thead><tr><th>订单批次号</th><th>状态</th><th>所在区域</th><th>学校名称</th><th>确认下单时间</th><th>产品类别</th><th>点评卡项数</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>渠道货款</th><th>退款张数</th><th>退款金额</th><th>操作</th></tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(b => {
                  const isWait = b.status === '待生产';
                  return `<tr>
                    <td>${isWait ? '<span style="color:var(--color-text-muted)">--</span>' : `<span class="mono"><b>${esc(b.batchNo)}</b></span>`}</td>
                    <td>${statusTag(b.status)}</td>
                    <td>${esc(b.region)}</td>
                    <td><b>${esc(b.schoolName)}</b></td>
                    <td>${isWait ? '<span style="color:var(--color-text-muted)">--</span>' : esc(b.confirmTime)}</td>
                    <td>${esc(b.categories.join('、') || '--')}</td>
                    <td>${b.itemCount} 项</td>
                    <td><b>${fmtNum(b.totalQty)}</b></td>
                    <td>${fmtNum(b.freeQty)}</td>
                    <td>${fmtNum(b.paidQty)}</td>
                    <td>${isWait ? `${fmtMoney(b.dueAmount)}<div class="sub-muted">待钱包支付</div>` : fmtMoney(b.paidAmount)}</td>
                    <td>${isWait ? '--' : b.refundQty}</td>
                    <td>${isWait ? '--' : fmtMoney(b.refundAmount)}</td>
                    <td>${batchRowActions(b)}</td>
                  </tr>`;
                }).join('') : `<tr><td colspan="14" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
              </tbody>
            </table>
          </div>
          ${pg.pagerHtml}
        </div>`;
    } else {
      const statusMap = { wait: '待生产', prod: '生产中', ship: '已发货', done: '已收货' };
      const targetSt = statusMap[UI.statTab];
      const isWait = UI.statTab === 'wait';
      const timeHeader = { wait: '最近提单时间', prod: '确认下单时间', ship: '发货时间', done: '收货时间' }[UI.statTab];
      const scope = 'stat_' + UI.statTab, f = getF(scope), a = getA(scope);
      const filtered = batches.filter(b =>
        b.status === targetSt &&
        (!a.prov || b.province === a.prov) &&
        (!a.city || b.city === a.city) &&
        (!a.dist || b.district === a.dist) &&
        (!a.schoolId || b.schoolId === a.schoolId) &&
        (!a.category || b.categories.includes(a.category)) &&
        (!a.batchNo || (b.batchNo || '').toLowerCase().includes(a.batchNo.trim().toLowerCase())) &&
        (isWait ? true : matchDateRange(b.confirmTime, a.d1, a.d2))
      );
      const pg = paginate(filtered, scope);
      bodyHtml = `
        <div class="filter-bar">
          ${regionSelectorsHtml(scope, f)}
          ${schoolSelectHtml(scope, f)}
          <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="RFID积分卡" ${f.category === 'RFID积分卡' ? 'selected' : ''}>RFID积分卡</option><option value="二维码积分卡" ${f.category === '二维码积分卡' ? 'selected' : ''}>二维码积分卡</option></select></div>
          ${!isWait ? `<div class="f-item"><label>订单批次号</label><input class="ipt" style="width:170px" data-f-scope="${scope}" data-f-key="batchNo" value="${esc(f.batchNo || '')}" placeholder="请输入订单批次号"></div>` : ''}
          ${!isWait ? dateRangeHtml(scope, f, '确认时间') : ''}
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
                <th>${esc(timeHeader)}</th>
                <th>记录数</th><th>RFID积分卡（张）</th><th>二维码积分卡（张）</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th>
                <th>${isWait ? '待付渠道货款' : '已付渠道货款'}</th>
                ${!isWait ? '<th>退款张数</th><th>退款金额</th>' : ''}
                <th>操作</th>
              </tr></thead>
              <tbody>
                ${pg.slice.length ? pg.slice.map(b => {
                  const tVal = isWait ? b.sortTime : (UI.statTab === 'ship' ? (b.shipTime || b.confirmTime) : UI.statTab === 'done' ? (b.recvTime || b.shipTime || b.confirmTime) : b.confirmTime);
                  return `<tr>
                    ${!isWait ? `<td><span class="mono"><b>${esc(b.batchNo)}</b></span></td>` : ''}
                    <td>${esc(b.region)}</td>
                    <td><b>${esc(b.schoolName)}</b></td>
                    <td>${esc(tVal || '--')}</td>
                    <td>${b.orderCount}</td>
                    <td>${fmtNum(b.rfidQty)}</td>
                    <td>${fmtNum(b.qrQty)}</td>
                    <td><b>${fmtNum(b.totalQty)}</b></td>
                    <td>${fmtNum(b.freeQty)}</td>
                    <td>${fmtNum(b.paidQty)}</td>
                    <td>${fmtMoney(isWait ? b.dueAmount : b.paidAmount)}</td>
                    ${!isWait ? `<td>${b.refundQty}</td><td>${fmtMoney(b.refundAmount)}</td>` : ''}
                    <td>${batchRowActions(b)}</td>
                  </tr>`;
                }).join('') : `<tr><td colspan="${isWait ? 10 : 13}" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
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
          <p class="ph-desc">本代理商合作学校德育积分卡批次办理与生产履约统计（无待确认状态，不涉及家长与学生信息；确认下单锁批时从代理商钱包扣除授权渠道货款；确认前取消剔除统计，运营后台收货前取消保留统计）</p>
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
   * 页面 2：德育积分卡 -> 办理明细（无家长/学生/照片/运营模式字段）
   * ========================================================================= */
  function renderOrdersPage() {
    const scope = 'mc_order', f = getF(scope), a = getA(scope);
    const allOrders = UI.forceEmpty ? [] : [...(ST.orders || [])].sort((x, y) => String(y.submitTime).localeCompare(String(x.submitTime)));

    const kpiCounts = {
      all: allOrders.length,
      '待生产': allOrders.filter(o => o.status === '待生产').length,
      '生产中': allOrders.filter(o => o.status === '生产中').length,
      '已发货': allOrders.filter(o => o.status === '已发货').length,
      '已收货': allOrders.filter(o => o.status === '已收货').length,
      '已取消': allOrders.filter(o => o.status === '已取消').length,
    };

    const list = allOrders.filter(o => {
      const m = calcOrderMetrics(o);
      const cardNames = (o.items || []).map(i => `${i.cardName} ${i.dimension} ${i.evalItem || ''}`).join(' ');
      const kw = (a.kw || '').trim().toLowerCase();
      const effStatus = UI.orderStatusKpi || a.status || '';
      return (!kw || o.orderNo.toLowerCase().includes(kw) || o.schoolName.toLowerCase().includes(kw) || (o.batchNo || '').toLowerCase().includes(kw) || cardNames.toLowerCase().includes(kw)) &&
        (!a.schoolId || o.schoolId === a.schoolId) &&
        (!a.category || m.categories.includes(a.category)) &&
        (!effStatus || o.status === effStatus) &&
        matchDateRange(o.submitTime, a.d1, a.d2);
    });

    const pg = paginate(list, scope);
    const kpiDefs = [
      ['', '全部办理记录', kpiCounts.all, '点击状态卡片可快捷筛选', 'var(--color-text-primary)'],
      ['待生产', '待生产（待锁批付款）', kpiCounts['待生产'], '学校已提单，待确认下单扣钱包', '#fa8c16'],
      ['生产中', '生产中', kpiCounts['生产中'], '已扣钱包货款，工厂制卡中', '#2f6bff'],
      ['已发货', '已发货', kpiCounts['已发货'], '批次在途寄往合作学校', '#722ed1'],
      ['已收货', '已收货', kpiCounts['已收货'], '学校已签收完结', '#00b42a'],
      ['已取消', '已取消', kpiCounts['已取消'], '含确认前取消与后台收货前取消', '#667085'],
    ];

    return `
      <div class="page-head">
        <div>
          <h1>办理明细</h1>
          <p class="ph-desc">本代理商合作学校提交的德育积分卡定制需求及采购订单明细（仅记录代理商与平台间的钱包渠道结算，代理商与学校线下付款不在系统展示）</p>
        </div>
        <div class="ph-actions">
          <button type="button" class="btn" data-act="exportOrdersXlsx">导出明细</button>
          <button type="button" class="btn pri" data-act="openNewOrderModal">+ 模拟学校提单</button>
        </div>
      </div>

      <div class="kpi-grid cols-6">
        ${kpiDefs.map(([stKey, label, val, sub, color]) => `
          <div class="kpi-card clickable ${UI.orderStatusKpi === stKey && stKey !== '' ? 'active' : ''}" data-act="toggleOrderKpi:${stKey}">
            <div class="kpi-label"><span>${esc(label)}</span></div>
            <div class="kpi-val" style="color:${color}">${val}</div>
            <div class="kpi-sub">${esc(sub)}</div>
          </div>
        `).join('')}
      </div>

      <div class="filter-bar">
        <div class="f-item"><label>关键词</label><input class="ipt" style="width:230px" data-f-scope="${scope}" data-f-key="kw" value="${esc(f.kw || '')}" placeholder="办理记录编号 / 批次号 / 点评卡名称"></div>
        ${schoolSelectHtml(scope, f)}
        <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="RFID积分卡" ${f.category === 'RFID积分卡' ? 'selected' : ''}>RFID积分卡</option><option value="二维码积分卡" ${f.category === '二维码积分卡' ? 'selected' : ''}>二维码积分卡</option></select></div>
        <div class="f-item"><label>记录状态</label><select class="sel" data-f-scope="${scope}" data-f-key="status"><option value="">全部状态</option>${['待生产', '生产中', '已发货', '已收货', '已取消'].map(s => `<option value="${s}" ${(UI.orderStatusKpi || f.status) === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        ${dateRangeHtml(scope, f, '提交时间')}
        <div class="f-actions">
          <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
          <button type="button" class="btn" data-act="reset:${scope}">重置</button>
        </div>
      </div>

      <div class="card flush">
        <div class="at-tbl-scroll">
          <table class="mc-tbl">
            <thead><tr><th>办理记录编号</th><th>学校名称</th><th>产品类别</th><th>点评卡定制内容</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>退款张数</th><th>渠道应付 / 钱包实付</th><th>关联批次号</th><th>记录状态</th><th>提交时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(o => {
                const m = calcOrderMetrics(o);
                const firstIt = o.items?.[0];
                const summary = firstIt ? `${firstIt.cardName}（${firstIt.dimension}${firstIt.evalItem ? '·' + firstIt.evalItem : ''} · +${firstIt.growthScore}）${o.items.length > 1 ? ` 等${o.items.length}项` : ''}` : '--';
                const canConfirmPay = o.status === '待生产';
                const canAgentCancel = o.status === '待生产';
                const hasRefundablePaid = ['生产中', '已发货'].includes(o.status) && (m.paidQty - m.refundQty) > 0;
                const cancelSub = o.status === '已取消'
                  ? `<div class="sub-muted">${o.excludedFromStats ? '确认前取消·剔除统计' : '后台取消·保留统计'}</div>`
                  : '';
                return `<tr>
                  <td><button type="button" class="lk mono" data-act="openOrderDrawer:${esc(o.orderNo)}"><b>${esc(o.orderNo)}</b></button></td>
                  <td><b>${esc(o.schoolName)}</b></td>
                  <td>${esc(m.categories.join('、'))}</td>
                  <td class="wrap" title="${esc(summary)}">${esc(summary)}</td>
                  <td><b>${fmtNum(m.totalQty)}</b></td>
                  <td>${fmtNum(m.freeQty)}</td>
                  <td>${fmtNum(m.paidQty)}</td>
                  <td>${m.refundQty}</td>
                  <td>
                    <b>${fmtMoney(m.dueAmount)}</b>
                    <div class="sub-muted">${o.walletPaid ? `钱包已付 ${fmtMoney(m.paidAmount)}` : (o.status === '已取消' ? '未扣款已关闭' : '待锁批扣款')}</div>
                  </td>
                  <td>${o.batchNo ? `<span class="mono">${esc(o.batchNo)}</span>` : '--'}</td>
                  <td>${statusTag(o.status)}${cancelSub}</td>
                  <td>${esc(o.submitTime)}</td>
                  <td>
                    <button type="button" class="lk" data-act="openOrderDrawer:${esc(o.orderNo)}">详情</button>
                    ${canConfirmPay ? `<button type="button" class="lk" data-act="confirmBatch:${esc(o.schoolId)}">确认下单并支付</button>` : ''}
                    ${canAgentCancel ? `<button type="button" class="lk danger" data-act="agentCancelOrder:${esc(o.orderNo)}">取消办理</button>` : ''}
                    ${hasRefundablePaid ? `<button type="button" class="lk" data-act="openApplyRefundModal:${esc(o.orderNo)}">申请退款</button>` : ''}
                  </td>
                </tr>`;
              }).join('') : `<tr><td colspan="13" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 3：德育积分卡 -> 退款申请（代理商在生产中/已发货阶段提交的售后退款申请）
   * ========================================================================= */
  function renderRefundApplyPage() {
    const scope = 'mc_rapply', f = getF(scope), a = getA(scope);
    const allApps = UI.forceEmpty ? [] : [...(ST.refundApplies || [])].sort((x, y) => String(y.applyTime).localeCompare(String(x.applyTime)));

    const kpis = [
      ['', '全部退款申请', allApps.length, '点击卡片按状态筛选', 'var(--color-text-primary)'],
      ['待审核', '待审核', allApps.filter(x => x.status === '待审核').length, '待运营后台审核，可撤回', '#fa8c16'],
      ['已通过', '已通过', allApps.filter(x => x.status === '已通过').length, '已生成退款流水退回钱包', '#00b42a'],
      ['已驳回', '已驳回', allApps.filter(x => x.status === '已驳回').length, '可查看驳回原因并重新申请', '#cf1322'],
      ['已撤回', '已撤回', allApps.filter(x => x.status === '已撤回').length, '本代理商主动撤回', '#667085'],
    ];

    const list = allApps.filter(r => {
      const kw = (a.kw || '').trim().toLowerCase();
      const effSt = UI.refundApplyKpi || a.status || '';
      return (!kw || r.applyNo.toLowerCase().includes(kw) || r.orderNo.toLowerCase().includes(kw) || (r.batchNo || '').toLowerCase().includes(kw) || r.cardName.toLowerCase().includes(kw)) &&
        (!a.schoolId || r.schoolId === a.schoolId) &&
        (!a.category || r.category === a.category) &&
        (!effSt || r.status === effSt) &&
        matchDateRange(r.applyTime, a.d1, a.d2);
    });

    const pg = paginate(list, scope);
    return `
      <div class="page-head">
        <div>
          <h1>退款申请</h1>
          <p class="ph-desc">本代理商对已锁批生产中或已发货（收货前）德育积分卡发起的退款申请台账；运营后台审核通过后款项原路退回至代理商钱包可用余额（不涉及学生与家长信息）</p>
        </div>
        <div class="ph-actions">
          <button type="button" class="btn" data-act="exportRefundApplyXlsx">导出申请记录</button>
        </div>
      </div>

      <div class="kpi-grid cols-5">
        ${kpis.map(([stKey, label, val, sub, color]) => `
          <div class="kpi-card clickable ${UI.refundApplyKpi === stKey && stKey !== '' ? 'active' : ''}" data-act="toggleRefundApplyKpi:${stKey}">
            <div class="kpi-label"><span>${esc(label)}</span></div>
            <div class="kpi-val" style="color:${color}">${val}</div>
            <div class="kpi-sub">${esc(sub)}</div>
          </div>
        `).join('')}
      </div>

      <div class="filter-bar">
        <div class="f-item"><label>关键词</label><input class="ipt" style="width:230px" data-f-scope="${scope}" data-f-key="kw" value="${esc(f.kw || '')}" placeholder="申请编号 / 办理记录编号 / 批次号 / 点评卡"></div>
        ${schoolSelectHtml(scope, f)}
        <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="RFID积分卡" ${f.category === 'RFID积分卡' ? 'selected' : ''}>RFID积分卡</option><option value="二维码积分卡" ${f.category === '二维码积分卡' ? 'selected' : ''}>二维码积分卡</option></select></div>
        <div class="f-item"><label>申请状态</label><select class="sel" data-f-scope="${scope}" data-f-key="status"><option value="">全部状态</option>${['待审核', '已通过', '已驳回', '已撤回'].map(s => `<option value="${s}" ${(UI.refundApplyKpi || f.status) === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        ${dateRangeHtml(scope, f, '申请时间')}
        <div class="f-actions">
          <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
          <button type="button" class="btn" data-act="reset:${scope}">重置</button>
        </div>
      </div>

      <div class="card flush">
        <div class="at-tbl-scroll">
          <table class="mc-tbl">
            <thead><tr><th>申请编号</th><th>关联办理记录 / 批次</th><th>学校名称</th><th>产品类别 / 款式</th><th>点评卡名称</th><th>申请退卡张数</th><th>申请退回金额</th><th>申请状态</th><th>审核结果 / 意见</th><th>申请人</th><th>申请时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(r => `<tr>
                <td><span class="mono"><b>${esc(r.applyNo)}</b></span></td>
                <td>
                  <button type="button" class="lk mono" data-act="openOrderDrawer:${esc(r.orderNo)}">${esc(r.orderNo)}</button>
                  <div class="sub-muted">批次 ${esc(r.batchNo || '--')}</div>
                </td>
                <td><b>${esc(r.schoolName)}</b></td>
                <td>${esc(r.category)}<div class="sub-muted">${esc(r.modelName)}</div></td>
                <td><b>${esc(r.cardName)}</b></td>
                <td>${fmtNum(r.applyQty)} 张</td>
                <td><b style="color:var(--color-primary)">${fmtMoney(r.refundAmount)}</b></td>
                <td>${statusTag(r.status)}</td>
                <td class="wrap">${esc(r.auditRemark || (r.status === '待审核' ? '等待运营后台审核' : '--'))}</td>
                <td>${esc(r.applicant)}</td>
                <td>${esc(r.applyTime)}</td>
                <td>
                  <button type="button" class="lk" data-act="openRefundApplyDrawer:${esc(r.applyNo)}">详情</button>
                  ${r.status === '待审核' ? `<button type="button" class="lk danger" data-act="withdrawRefundApply:${esc(r.applyNo)}">撤回</button>` : ''}
                </td>
              </tr>`).join('') : `<tr><td colspan="12" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 4：德育积分卡 -> 退款流水（仅代理商线上钱包退款流水，彻底剔除微信/学生/家长字段）
   * ========================================================================= */
  function renderRefundFlowPage() {
    const scope = 'mc_rflow', f = getF(scope), a = getA(scope);
    const allFlows = UI.forceEmpty ? [] : [...(ST.refundFlows || [])].sort((x, y) => String(y.successAt || y.createdAt).localeCompare(String(x.successAt || x.createdAt)));
    const totalAmt = allFlows.reduce((s, r) => s + Number(r.refundAmount || 0), 0);
    const totalCards = allFlows.reduce((s, r) => s + Number(r.refundQty || 0), 0);

    const list = allFlows.filter(r => {
      const kw = (a.kw || '').trim().toLowerCase();
      return (!kw || r.flowNo.toLowerCase().includes(kw) || (r.refundNo || '').toLowerCase().includes(kw) || (r.applyNo || '').toLowerCase().includes(kw) || r.orderNo.toLowerCase().includes(kw) || (r.walletTxNo || '').toLowerCase().includes(kw)) &&
        (!a.schoolName || r.schoolName === a.schoolName) &&
        (!a.category || r.category === a.category) &&
        matchDateRange(r.successAt || r.createdAt, a.d1, a.d2);
    });

    const pg = paginate(list, scope);
    return `
      <div class="page-head">
        <div>
          <h1>退款流水</h1>
          <p class="ph-desc">本代理商德育积分卡线上退款入账流水台账（德育积分卡仅代理商与平台存在线上资金结算，退款统一原路退回至代理商钱包可用余额，无微信退款单及家长/学生字段）</p>
        </div>
        <div class="ph-actions">
          <button type="button" class="btn" data-act="exportRefundFlowXlsx">导出退款流水</button>
          <button type="button" class="btn" data-act="goWalletPage">查看钱包收支流水</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label"><span>退款成功总笔数</span></div>
          <div class="kpi-val" style="color:var(--color-success)">${allFlows.length} <small style="font-size:13px;font-weight:500">笔</small></div>
          <div class="kpi-sub">全部实时回写代理商钱包流水</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>累计退回钱包金额</span></div>
          <div class="kpi-val" style="color:var(--color-primary)">${fmtMoney(totalAmt)}</div>
          <div class="kpi-sub">已计入当前钱包可用余额</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>累计退卡张数</span></div>
          <div class="kpi-val">${fmtNum(totalCards)} <small style="font-size:13px;font-weight:500">张</small></div>
          <div class="kpi-sub">含售后审核通过与后台收货前取消</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>线上退款渠道</span></div>
          <div class="kpi-val" style="font-size:17px;margin-top:9px">代理商钱包余额</div>
          <div class="kpi-sub">免第三方支付网关延迟，秒级到账</div>
        </div>
      </div>

      <div class="filter-bar">
        <div class="f-item"><label>关键词</label><input class="ipt" style="width:245px" data-f-scope="${scope}" data-f-key="kw" value="${esc(f.kw || '')}" placeholder="退款流水号 / 申请编号 / 办理记录 / 钱包流水号"></div>
        <div class="f-item"><label>学校名称</label>
          <select class="sel" data-f-scope="${scope}" data-f-key="schoolName" style="width:168px">
            <option value="">全部合作学校</option>
            ${ST.schools.map(s => `<option value="${esc(s.name)}" ${f.schoolName === s.name ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        <div class="f-item"><label>产品类别</label><select class="sel" data-f-scope="${scope}" data-f-key="category"><option value="">全部类别</option><option value="RFID积分卡" ${f.category === 'RFID积分卡' ? 'selected' : ''}>RFID积分卡</option><option value="二维码积分卡" ${f.category === '二维码积分卡' ? 'selected' : ''}>二维码积分卡</option></select></div>
        ${dateRangeHtml(scope, f, '入账时间')}
        <div class="f-actions">
          <button type="button" class="btn pri" data-act="query:${scope}">查询</button>
          <button type="button" class="btn" data-act="reset:${scope}">重置</button>
        </div>
      </div>

      <div class="card flush">
        <div class="at-tbl-scroll">
          <table class="mc-tbl">
            <thead><tr><th>退款流水单编号</th><th>关联退款单 / 申请单</th><th>关联办理记录 / 批次</th><th>学校名称</th><th>产品类别 / 点评卡</th><th>退卡张数</th><th>退款金额</th><th>退回渠道</th><th>钱包入账流水号</th><th>退款类型</th><th>状态</th><th>入账时间</th><th>操作</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(r => `<tr>
                <td><span class="mono"><b>${esc(r.flowNo)}</b></span></td>
                <td><span class="mono">${esc(r.refundNo)}</span><div class="sub-muted">申请单 ${esc(r.applyNo)}</div></td>
                <td>
                  <button type="button" class="lk mono" data-act="openOrderDrawer:${esc(r.orderNo)}">${esc(r.orderNo)}</button>
                  <div class="sub-muted">批次 ${esc(r.batchNo || '--')}</div>
                </td>
                <td><b>${esc(r.schoolName)}</b></td>
                <td>${esc(r.category)}<div class="sub-muted">${esc(r.cardName)}</div></td>
                <td>${fmtNum(r.refundQty)} 张</td>
                <td><b style="color:var(--color-success)">+${fmtMoney(r.refundAmount)}</b></td>
                <td>${esc(r.channel)}</td>
                <td><span class="mono">${esc(r.walletTxNo)}</span></td>
                <td>${esc(r.refundType)}</td>
                <td>${statusTag(r.status)}</td>
                <td>${esc(r.successAt || r.createdAt)}</td>
                <td><button type="button" class="lk" data-act="openRefundFlowDrawer:${esc(r.flowNo)}">详情</button></td>
              </tr>`).join('') : `<tr><td colspan="13" style="text-align:center;color:var(--color-text-muted);padding:32px 0">暂无对应数据</td></tr>`}
            </tbody>
          </table>
        </div>
        ${pg.pagerHtml}
      </div>
    `;
  }

  /* =========================================================================
   * 页面 5：财务管理 -> 钱包管理（统一资金池 + 消息记录数 + 双通道充值支付单 + 关联消费订单抽屉）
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
                    const targetKey = t.batchNo ? `BATCH:${t.batchNo}` : `ORDER:${t.orderNo}`;
                    refCell = `<button type="button" class="lk mono" data-act="openConsumeDrawer:${esc(targetKey)}"><b>${esc(t.batchNo || t.orderNo)}</b></button>`;
                    opCell = `<button type="button" class="lk" data-act="openConsumeDrawer:${esc(targetKey)}">查看消费订单</button>`;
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
          <div class="kpi-sub">收货前退款审核通过及后台取消退回</div>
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
  function openModal(title, bodyHtml, footHtml, size = '') {
    const root = document.getElementById('mc-modal-root');
    root.innerHTML = `<div class="mc-mask" data-mask-close="modal">
      <div class="mc-dlg ${size}" role="dialog" aria-modal="true">
        <div class="mc-dh"><span>${esc(title)}</span><button type="button" class="mc-dx" data-act="closeModal" aria-label="关闭">×</button></div>
        <div class="mc-db">${bodyHtml}</div>
        <div class="mc-df">${footHtml}</div>
      </div>
    </div>`;
  }
  function closeModal() { document.getElementById('mc-modal-root').innerHTML = ''; }

  function openDrawer(title, bodyHtml, isSub = false) {
    const root = document.getElementById(isSub ? 'mc-subdrawer-root' : 'mc-drawer-root');
    root.innerHTML = `<div class="mc-drawer-mask ${isSub ? 'sub-level' : ''}" data-mask-close="${isSub ? 'subdrawer' : 'drawer'}">
      <div class="mc-drawer ${isSub ? 'sub-drawer' : ''}" role="dialog" aria-modal="true">
        <div class="mc-dh"><span>${esc(title)}</span><button type="button" class="mc-dx" data-act="${isSub ? 'closeSubDrawer' : 'closeDrawer'}" aria-label="关闭">×</button></div>
        <div class="mc-db">${bodyHtml}</div>
        <div class="mc-df"><button type="button" class="btn pri" data-act="${isSub ? 'closeSubDrawer' : 'closeDrawer'}">关闭</button></div>
      </div>
    </div>`;
  }
  function closeDrawer() {
    document.getElementById('mc-subdrawer-root').innerHTML = '';
    document.getElementById('mc-drawer-root').innerHTML = '';
  }
  function closeSubDrawer() { document.getElementById('mc-subdrawer-root').innerHTML = ''; }

  /* =========================================================================
   * 核心业务弹窗 1：办理统计 -> 查看学校汇总详情 / 查看批次详情（含物流轨迹）
   * ========================================================================= */
  function showSchoolSummaryModal(schoolId) {
    const sc = ST.schools.find(s => s.id === schoolId);
    if (!sc) return;
    const batches = buildStatBatches().filter(b => b.schoolId === schoolId);
    const items = [];
    batches.forEach(b => {
      b.orders.forEach(o => {
        (o.items || []).forEach(it => {
          items.push({ batchNo: b.batchNo || '待确认锁批', status: o.status, orderNo: o.orderNo, ...it });
        });
      });
    });
    const rfidSum = items.filter(x => x.category === 'RFID积分卡');
    const qrSum = items.filter(x => x.category === '二维码积分卡');
    const agg = arr => arr.reduce((a, x) => ({
      total: a.total + Number(x.freeQty || 0) + Number(x.paidQty || 0),
      free: a.free + Number(x.freeQty || 0),
      paid: a.paid + Number(x.paidQty || 0),
      ref: a.ref + Number(x.refundQty || 0),
    }), { total: 0, free: 0, paid: 0, ref: 0 });
    const rA = agg(rfidSum), qA = agg(qrSum);

    const body = `
      <div class="sum-strip">
        <span>学校：<b>${esc(sc.name)}</b></span>
        <span>RFID积分卡：<b>${fmtNum(rA.total)}</b> 张（赠${rA.free} / 付${rA.paid} / 退${rA.ref}）</span>
        <span>二维码积分卡：<b>${fmtNum(qA.total)}</b> 张（赠${qA.free} / 付${qA.paid} / 退${qA.ref}）</span>
      </div>
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="mc-tbl" style="min-width:860px">
          <thead><tr><th>批次 / 状态</th><th>产品类别</th><th>款式</th><th>点评卡名称</th><th>指标维度</th><th>指定点评项</th><th>奖励成长值</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>退款张数</th></tr></thead>
          <tbody>
            ${items.length ? items.map(it => `<tr>
              <td><span class="mono">${esc(it.batchNo)}</span> ${statusTag(it.status)}</td>
              <td>${esc(it.category)}</td>
              <td>${esc(it.modelName)}</td>
              <td><b>${esc(it.cardName)}</b></td>
              <td>${esc(it.dimension)}</td>
              <td>${esc(it.evalItem || '--')}</td>
              <td><span class="tag tag-green">+${it.growthScore}</span></td>
              <td><b>${Number(it.freeQty || 0) + Number(it.paidQty || 0)}</b></td>
              <td>${it.freeQty || 0}</td>
              <td>${it.paidQty || 0}</td>
              <td>${it.refundQty || 0}</td>
            </tr>`).join('') : `<tr><td colspan="11" style="text-align:center;padding:24px;color:var(--color-text-muted)">暂无定制记录</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
    openModal(`办理详情 · ${sc.name}`, body, `
      <button type="button" class="btn" data-act="jumpSchoolOrders:${esc(schoolId)}">前往办理明细</button>
      <button type="button" class="btn pri" data-act="closeModal">关闭</button>
    `, 'wide');
  }

  let currentViewingBatchKey = '';
  function showBatchDetailModal(key) {
    currentViewingBatchKey = key;
    const b = buildStatBatches().find(x => x.key === key);
    if (!b) return toast('未找到对应批次或学校待生产池', 'err');
    const sc = ST.schools.find(s => s.id === b.schoolId) || {};
    const rows = [];
    b.orders.forEach(o => {
      (o.items || []).forEach(it => {
        rows.push({ orderNo: o.orderNo, orderStatus: o.status, cancelActor: o.cancelActor, submitTime: o.submitTime, ...it });
      });
    });

    const shipBar = (b.carrier && ['已发货', '已收货'].includes(b.status)) ? `
      <div class="ship-strip">
        <span>承运商：<b>${esc(b.carrier)}</b></span>
        <span>物流单号：<b class="mono">${esc(b.trackingNo)}</b></span>
        <span>发货时间：<b>${esc(b.shipTime || '--')}</b></span>
        ${b.recvTime ? `<span>签收时间：<b>${esc(b.recvTime)}</b></span>` : ''}
        <button type="button" class="lk" style="margin-left:auto" data-act="toggleBatchTrack">${UI.showTrackInBatchModal ? '收起物流轨迹 ▲' : '查看物流轨迹 ▼'}</button>
      </div>
      ${UI.showTrackInBatchModal ? `<div class="ship-tracks">
        ${(b.tracks || []).map(tk => `<div class="trk-row"><b>${esc(tk[1])}</b> <span style="color:var(--color-text-muted);margin-left:8px">${esc(tk[0])}</span><div style="color:var(--color-text-secondary);margin-top:2px">${esc(tk[2])}</div></div>`).join('')}
      </div>` : ''}
    ` : '';

    const body = `
      ${shipBar}
      <div class="kv-grid">
        <div class="kv-item"><span>订单批次号</span><span><b class="mono">${esc(b.batchNo || '--（待确认锁批）')}</b></span></div>
        <div class="kv-item"><span>当前状态</span><span>${statusTag(b.status)}</span></div>
        <div class="kv-item"><span>合作学校</span><span><b>${esc(b.schoolName)}</b>（${esc(b.region)}）</span></div>
        <div class="kv-item"><span>确认下单时间</span><span>${esc(b.confirmTime || '--')}</span></div>
        <div class="kv-item"><span>学校收货信息</span><span>${esc(sc.receiver || '--')} · ${esc(sc.phone || '--')} · ${esc(sc.address || '--')}</span></div>
        <div class="kv-item"><span>钱包结算状态</span><span>${b.status === '待生产' ? `待锁批扣款（预计扣款 ${fmtMoney(b.dueAmount)}）` : `已从代理商钱包扣款 ${fmtMoney(b.paidAmount)}（流水 ${esc(b.walletTxNo || '--')}）`}</span></div>
      </div>

      <div class="sum-strip">
        <span>RFID积分卡：<b>${fmtNum(b.rfidQty)}</b> 张</span>
        <span>二维码积分卡：<b>${fmtNum(b.qrQty)}</b> 张</span>
        <span>办理总张数：<b class="hl">${fmtNum(b.totalQty)}</b> 张</span>
        <span>赠送张数：<b>${fmtNum(b.freeQty)}</b> 张</span>
        <span>付费张数：<b>${fmtNum(b.paidQty)}</b> 张</span>
        <span>退款张数：<b>${fmtNum(b.refundQty)}</b> 张</span>
      </div>

      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="mc-tbl" style="min-width:900px">
          <thead><tr><th>办理记录编号</th><th>产品类别</th><th>款式名称</th><th>点评卡名称</th><th>指标维度</th><th>指定点评项</th><th>奖励成长值</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>退款张数</th><th>渠道单价</th><th>记录状态</th></tr></thead>
          <tbody>
            ${rows.map(r => `<tr>
              <td><span class="mono">${esc(r.orderNo)}</span></td>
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
              <td>${fmtMoney(r.unitPrice)}</td>
              <td>${r.opsCancelled || r.cancelActor === 'OPS' ? '<span class="tag tag-cyan">后台已取消·保留计数</span>' : statusTag(r.orderStatus)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
    const foot = `
      ${b.status === '待生产' ? `<button type="button" class="btn pri" data-act="confirmBatch:${esc(b.schoolId)}">确认下单并钱包支付</button>` : ''}
      ${b.batchNo && ST.exportEnabled ? `<button type="button" class="btn" data-act="exportPkg:${esc(b.batchNo)}">明细导出</button>` : ''}
      <button type="button" class="btn" data-act="closeModal">关闭</button>
    `;
    openModal(`${b.status}批次详情 · ${b.schoolName}`, body, foot, 'wide');
  }

  /* =========================================================================
   * 核心业务弹窗 2：确认下单并钱包支付（核对收货地址 + 钱包余额校验 + 余额不足引导去充值）
   * ========================================================================= */
  function showConfirmBatchModal(schoolId) {
    const pool = buildStatBatches().find(b => b.status === '待生产' && b.schoolId === schoolId);
    if (!pool) return toast('该校当前没有待生产的德育积分卡记录', 'err');
    const sc = ST.schools.find(s => s.id === schoolId) || {};
    const wl = D.computeUnifiedWallet(ST);
    const payable = pool.dueAmount;
    const lack = Number((payable - wl.availableBalance).toFixed(2));
    const insufficient = lack > 0;

    const body = `
      ${insufficient ? `
        <div class="warn-banner">
          <div>
            <b>当前代理商钱包可用余额不足，无法完成批次付款！</b>
            <div style="margin-top:2px">本次批次应付渠道货款 <b>${fmtMoney(payable)}</b>，当前钱包可用余额 <b>${fmtMoney(wl.availableBalance)}</b>，尚差 <b>${fmtMoney(lack)}</b>。请先前往钱包充值。</div>
          </div>
          <button type="button" class="btn pri" data-act="goWalletRecharge">去钱包充值</button>
        </div>
      ` : `
        <div class="mpk-banner">
          <div>
            <b>请核对学校收货地址与本批次采购扣款明细</b>
            <span>确认下单后将锁定该校当前全部 ${pool.orderCount} 笔待生产订单为一个生产批次，并从代理商钱包扣除授权渠道货款 <b>${fmtMoney(payable)}</b>（若收货地址有误请联系学校修改）</span>
          </div>
        </div>
      `}

      <div class="kv-grid">
        <div class="kv-item"><span>合作学校</span><span><b>${esc(pool.schoolName)}</b></span></div>
        <div class="kv-item"><span>收货人及电话</span><span>${esc(sc.receiver || '校方总务处')} · ${esc(sc.phone || '--')}</span></div>
        <div class="kv-item" style="grid-column:span 2"><span>学校收货地址</span><span>${esc(sc.address || pool.region)}</span></div>
        <div class="kv-item"><span>本次汇总张数</span><span>共 <b>${fmtNum(pool.totalQty)}</b> 张（免费赠送 ${fmtNum(pool.freeQty)} 张 + 付费购买 <b>${fmtNum(pool.paidQty)}</b> 张）</span></div>
        <div class="kv-item"><span>应付渠道货款</span><span><b style="color:var(--color-danger);font-size:14px">${fmtMoney(payable)}</b></span></div>
        <div class="kv-item"><span>当前钱包可用余额</span><span><b style="color:var(--color-primary)">${fmtMoney(wl.availableBalance)}</b></span></div>
        <div class="kv-item"><span>支付后预计可用余额</span><span><b>${insufficient ? '余额不足' : fmtMoney(wl.availableBalance - payable)}</b></span></div>
      </div>

      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="mc-tbl" style="min-width:740px">
          <thead><tr><th>办理记录编号</th><th>产品类别</th><th>款式</th><th>点评卡名称</th><th>指标维度</th><th>奖励成长值</th><th>赠送张数</th><th>付费张数</th><th>授权渠道单价</th><th>应付小计</th></tr></thead>
          <tbody>
            ${pool.orders.flatMap(o => (o.items || []).map(it => `<tr>
              <td><span class="mono">${esc(o.orderNo)}</span></td>
              <td>${esc(it.category)}</td>
              <td>${esc(it.modelName)}</td>
              <td><b>${esc(it.cardName)}</b></td>
              <td>${esc(it.dimension)}</td>
              <td><span class="tag tag-green">+${it.growthScore}</span></td>
              <td>${it.freeQty}</td>
              <td><b>${it.paidQty}</b></td>
              <td>${fmtMoney(it.unitPrice)}</td>
              <td><b>${fmtMoney(it.paidQty * it.unitPrice)}</b></td>
            </tr>`)).join('')}
          </tbody>
        </table>
      </div>
    `;
    const foot = insufficient
      ? `<button type="button" class="btn" data-act="closeModal">取消</button><button type="button" class="btn pri" data-act="goWalletRecharge">去钱包充值</button>`
      : `<button type="button" class="btn" data-act="closeModal">取消</button><button type="button" class="btn pri" data-act="doConfirmBatch:${esc(schoolId)}">确认支付 ${fmtMoney(payable)} 并锁定批次</button>`;

    openModal(`确认下单并钱包支付 · ${pool.schoolName}`, body, foot, 'wide');
  }

  function executeConfirmBatch(schoolId) {
    const pool = buildStatBatches().find(b => b.status === '待生产' && b.schoolId === schoolId);
    if (!pool) return;
    const wl = D.computeUnifiedWallet(ST);
    const payable = pool.dueAmount;
    if (wl.availableBalance < payable) {
      showConfirmBatchModal(schoolId);
      return toast('钱包可用余额不足，请先充值钱包', 'err');
    }

    const t = D.nowStr();
    const batchNo = D.genNo('MC', 8);
    let walletTxNo = '';

    if (payable > 0) {
      walletTxNo = D.genNo('WL', 8);
      ST.walletTxns.push({
        txNo: walletTxNo,
        type: '消费',
        method: '代理商钱包余额扣款',
        amount: -payable,
        time: t,
        batchNo,
        orderNo: pool.orders[0]?.orderNo || '',
        refNo: batchNo,
        summary: `确认下单采购德育积分卡 · ${pool.schoolName}（${pool.orderCount}笔合并锁批，付费${pool.paidQty}张，赠送${pool.freeQty}张）`,
        operator: '林晓雨（ag_lin）',
      });
    }

    pool.orders.forEach(o => {
      o.batchNo = batchNo;
      o.status = '生产中';
      o.confirmTime = t;
      o.walletPaid = true;
      o.walletTxNo = walletTxNo;
    });

    D.saveState(ST);
    D.pushAgentOpLog('确认下单', batchNo, `德育积分卡批次确认下单：学校=${pool.schoolName}；包含记录=${pool.orderCount}笔；办理总张数=${pool.totalQty}张（赠送${pool.freeQty}张/付费${pool.paidQty}张）；钱包扣款=${fmtMoney(payable)}`);
    closeModal();
    render();
    toast(`已确认下单并锁定批次 ${batchNo}，钱包已扣款 ${fmtMoney(payable)}`, 'ok');
  }

  /* =========================================================================
   * 核心业务弹窗 3：模拟学校提交积分卡定制单（1:1 对齐图1四字段 + 校验提示 + 支持多项）
   * ========================================================================= */
  let newOrderDraft = null;
  function makeEmptyCardItem(models) {
    const m0 = models.find(x => x.status === '启用') || models[0];
    return {
      uid: 'draft-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      modelId: m0?.id || '',
      cardName: '',
      dimension: '美育-音乐',
      evalItem: '',
      growthScore: '',
      freeQty: 50,
      paidQty: 500,
      errors: {},
    };
  }

  function openNewOrderModal() {
    const models = D.getAuthorizedMoralModels();
    newOrderDraft = {
      schoolId: ST.schools[0]?.id || 'sc-sy1x',
      items: [makeEmptyCardItem(models)],
    };
    renderNewOrderModal();
  }

  function pullNewOrderDraft() {
    if (!newOrderDraft) return;
    const scEl = document.getElementById('no-school');
    if (scEl) newOrderDraft.schoolId = scEl.value;
    newOrderDraft.items.forEach((it, idx) => {
      it.modelId = document.getElementById(`no-model-${idx}`)?.value || it.modelId;
      it.cardName = document.getElementById(`no-name-${idx}`)?.value ?? it.cardName;
      it.dimension = document.getElementById(`no-dim-${idx}`)?.value || it.dimension;
      it.evalItem = document.getElementById(`no-eval-${idx}`)?.value ?? it.evalItem;
      it.growthScore = document.getElementById(`no-growth-${idx}`)?.value ?? it.growthScore;
      it.freeQty = Number(document.getElementById(`no-free-${idx}`)?.value || 0);
      it.paidQty = Number(document.getElementById(`no-paid-${idx}`)?.value || 0);
    });
  }

  function renderNewOrderModal() {
    const d = newOrderDraft;
    if (!d) return;
    const models = D.getAuthorizedMoralModels();
    let totalCards = 0, totalDue = 0;
    d.items.forEach(it => {
      const m = models.find(x => x.id === it.modelId) || models[0];
      totalCards += Number(it.freeQty || 0) + Number(it.paidQty || 0);
      totalDue += Number(it.paidQty || 0) * Number(m?.channelPrice || 0);
    });

    const itemsHtml = d.items.map((it, idx) => {
      const curModel = models.find(x => x.id === it.modelId) || models[0];
      const evalOpts = D.DIMENSIONS[it.dimension] || [];
      const e = it.errors || {};
      return `
        <div class="item-card">
          <div class="item-card-hd">
            <span>定制点评卡项 #${idx + 1}（${esc(curModel?.category || '德育积分卡')} · 授权渠道价 ${fmtMoney(curModel?.channelPrice || 0)}/张）</span>
            ${d.items.length > 1 ? `<button type="button" class="lk danger" data-act="removeOrderItem:${idx}">移除该项</button>` : ''}
          </div>

          <div class="f-row">
            <label class="req">产品类别与款式：</label>
            <div class="f-ctl">
              <select class="sel" id="no-model-${idx}" data-no-rerender="1" style="max-width:340px;width:100%">
                ${models.map(m => `<option value="${esc(m.id)}" ${m.id === it.modelId ? 'selected' : ''}>${esc(m.category)} · ${esc(m.modelName)}（渠道价 ${fmtMoney(m.channelPrice)}/张）</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="f-row">
            <label class="req">点评卡名称：</label>
            <div class="f-ctl">
              <div class="ipt-counter-wrap">
                <input class="ipt ${e.cardName ? 'err' : ''}" id="no-name-${idx}" data-no-name="${idx}" maxlength="12" value="${esc(it.cardName)}" placeholder="请输入">
                <span class="ipt-counter" id="no-cnt-${idx}">${(it.cardName || '').length}/12</span>
              </div>
              <div class="f-err" id="no-err-name-${idx}">${esc(e.cardName || '')}</div>
            </div>
          </div>

          <div class="f-row">
            <label class="req">指标维度：</label>
            <div class="f-ctl">
              <select class="sel" id="no-dim-${idx}" data-no-dim="${idx}" style="max-width:340px;width:100%">
                ${Object.keys(D.DIMENSIONS).map(k => `<option value="${esc(k)}" ${it.dimension === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="f-row">
            <label>指定点评项：</label>
            <div class="f-ctl">
              <select class="sel" id="no-eval-${idx}" style="max-width:340px;width:100%">
                <option value="">请选择</option>
                ${evalOpts.map(opt => `<option value="${esc(opt)}" ${it.evalItem === opt ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="f-row">
            <label class="req">奖励成长值：</label>
            <div class="f-ctl">
              <div class="growth-box">
                <span class="growth-plus">+</span>
                <input class="ipt ${e.growth ? 'err' : ''}" id="no-growth-${idx}" data-no-growth="${idx}" type="number" min="1" max="999" step="1" style="width:140px" value="${esc(it.growthScore)}" placeholder="请输入">
              </div>
              <div class="f-err" id="no-err-growth-${idx}">${esc(e.growth || '')}</div>
            </div>
          </div>

          <div class="f-row">
            <label class="req">定制数量：</label>
            <div class="f-ctl" style="flex-direction:row;align-items:center;flex-wrap:wrap;gap:10px">
              <span>免费赠送</span>
              <input class="ipt" id="no-free-${idx}" data-no-rerender="1" type="number" min="0" max="5000" style="width:96px" value="${esc(it.freeQty)}">
              <span>张　付费购买</span>
              <input class="ipt" id="no-paid-${idx}" data-no-rerender="1" type="number" min="0" max="100000" style="width:110px" value="${esc(it.paidQty)}">
              <span>张</span>
              ${e.qty ? `<div class="f-err" style="flex-basis:100%">${esc(e.qty)}</div>` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    const body = `
      <div class="f-row">
        <label class="req">提单合作学校：</label>
        <div class="f-ctl">
          <select class="sel" id="no-school" style="max-width:340px;width:100%">
            ${ST.schools.map(s => `<option value="${esc(s.id)}" ${s.id === d.schoolId ? 'selected' : ''}>${esc(s.name)}（${esc(s.province + s.city + s.district)}）</option>`).join('')}
          </select>
          <span class="f-tip">学校按已配「德育积分卡套餐」提交点评卡定制信息后直接进入「待生产」（无待确认状态），由代理商在「确认下单并支付」锁批时统一从钱包扣款</span>
        </div>
      </div>

      ${itemsHtml}

      <div style="margin-bottom:14px">
        <button type="button" class="btn sm" data-act="addOrderItem">+ 继续添加一张点评卡定制项</button>
      </div>

      <div class="sum-strip" style="margin-bottom:0">
        <span>点评卡项数：<b>${d.items.length}</b> 项</span>
        <span>办理总张数：<b>${fmtNum(totalCards)}</b> 张</span>
        <span>锁批预计钱包扣款：<b class="hl">${fmtMoney(totalDue)}</b></span>
      </div>
    `;

    openModal('模拟学校提交德育积分卡定制需求', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="submitNewOrder">提交进入待生产</button>
    `);
  }

  function submitNewOrder() {
    pullNewOrderDraft();
    const d = newOrderDraft;
    const models = D.getAuthorizedMoralModels();
    let hasErr = false;

    d.items.forEach(it => {
      it.errors = {};
      if (!String(it.cardName || '').trim()) {
        it.errors.cardName = '请输入点评卡名称';
        hasErr = true;
      }
      const g = Number(it.growthScore);
      if (!String(it.growthScore ?? '').trim() || !Number.isInteger(g) || g < 1) {
        it.errors.growth = '请输入奖励分值';
        hasErr = true;
      }
      if (it.freeQty < 0 || it.paidQty < 0 || (it.freeQty + it.paidQty) < 1) {
        it.errors.qty = '办理总张数须大于等于 1 张';
        hasErr = true;
      }
    });

    if (hasErr) {
      renderNewOrderModal();
      return;
    }

    const sc = ST.schools.find(s => s.id === d.schoolId) || ST.schools[0];
    const orderNo = D.genNo('DK', 8);
    const t = D.nowStr();

    ST.orders.unshift({
      orderNo,
      batchNo: '',
      schoolId: sc.id,
      schoolName: sc.name,
      province: sc.province, city: sc.city, district: sc.district,
      status: '待生产',
      walletPaid: false,
      walletTxNo: '',
      submitTime: t,
      confirmTime: '',
      cancelActor: '',
      excludedFromStats: false,
      items: d.items.map((it, i) => {
        const m = models.find(x => x.id === it.modelId) || models[0];
        return {
          itemId: `it-${Date.now()}-${i}`,
          category: m.category,
          modelId: m.id,
          modelName: m.modelName,
          cardName: it.cardName.trim(),
          dimension: it.dimension,
          evalItem: it.evalItem,
          growthScore: Number(it.growthScore),
          freeQty: Number(it.freeQty || 0),
          paidQty: Number(it.paidQty || 0),
          refundQty: 0,
          unitPrice: m.channelPrice,
        };
      }),
    });

    D.saveState(ST);
    closeModal();
    render();
    toast(`学校定制需求单 ${orderNo} 已提交进入「待生产」，可点击「确认下单并支付」锁批付款`, 'ok');
  }

  /* =========================================================================
   * 核心业务弹窗 4：确认前代理商取消办理（剔除统计） & 锁批后收货前申请退款（保留统计）
   * ========================================================================= */
  function showAgentCancelModal(orderNo) {
    const o = ST.orders.find(x => x.orderNo === orderNo);
    if (!o || o.status !== '待生产') return toast('仅「待生产」（尚未确认下单锁批）状态支持直接取消办理', 'err');
    const m = calcOrderMetrics(o);
    const body = `
      <div class="kv-grid">
        <div class="kv-item"><span>办理记录编号</span><span><b class="mono">${esc(o.orderNo)}</b></span></div>
        <div class="kv-item"><span>合作学校</span><span><b>${esc(o.schoolName)}</b></span></div>
        <div class="kv-item"><span>办理总张数</span><span>${fmtNum(m.totalQty)} 张（赠${m.freeQty} / 付${m.paidQty}）</span></div>
        <div class="kv-item"><span>钱包扣款状态</span><span>尚未锁批扣款（无资金冻结）</span></div>
      </div>
      <div class="f-row">
        <label class="req">取消原因：</label>
        <div class="f-ctl">
          <textarea class="ipt" id="ag-cancel-reason" rows="3" maxlength="200" style="width:100%" placeholder="请输入取消原因（必填）">学校重新调整点评卡名称与分值，在确认下单前取消原提单</textarea>
          <div class="f-err" id="ag-cancel-err"></div>
        </div>
      </div>
      <div class="f-tip" style="color:#d46b08;background:#fff7e6;padding:8px 12px;border-radius:6px;border:1px solid #ffd591">
        统计口径提示：代理商/学校在「确认下单」前取消记录，系统将<b>自动剔除</b>该记录在「办理统计」中的张数计数。
      </div>
    `;
    openModal('取消办理（确认下单前）', body, `
      <button type="button" class="btn" data-act="closeModal">返回</button>
      <button type="button" class="btn danger" data-act="doAgentCancel:${esc(orderNo)}">确认取消办理</button>
    `);
  }

  function executeAgentCancel(orderNo) {
    const o = ST.orders.find(x => x.orderNo === orderNo);
    if (!o || o.status !== '待生产') return;
    const reason = (document.getElementById('ag-cancel-reason')?.value || '').trim();
    if (!reason) {
      const err = document.getElementById('ag-cancel-err');
      if (err) err.textContent = '请输入取消原因';
      return;
    }
    o.status = '已取消';
    o.cancelActor = 'AGENT';
    o.cancelTime = D.nowStr();
    o.cancelReason = reason;
    o.excludedFromStats = true; // 严格遵循：代理商/学校确认下单前取消，自动剔除统计数据！
    D.saveState(ST);
    D.pushAgentOpLog('取消办理', o.orderNo, `确认下单前取消德育积分卡记录：学校=${o.schoolName}；原因=${reason}（已剔除办理统计张数）`);
    closeModal();
    render();
    toast('已取消该笔待生产记录（已自动从办理统计中剔除）', 'ok');
  }

  let refundDraft = null;
  function openApplyRefundModal(orderNo) {
    const o = ST.orders.find(x => x.orderNo === orderNo);
    if (!o || !['生产中', '已发货'].includes(o.status)) return toast('仅「生产中」或「已发货」（收货前）订单可发起退款申请', 'err');
    const refundableItems = (o.items || []).filter(it => (Number(it.paidQty || 0) - Number(it.refundQty || 0)) > 0);
    if (!refundableItems.length) return toast('该订单无剩余可退付费张数', 'err');
    const first = refundableItems[0];
    const maxQty = Number(first.paidQty || 0) - Number(first.refundQty || 0);
    refundDraft = {
      orderNo: o.orderNo,
      itemId: first.itemId,
      applyQty: maxQty,
      reason: '',
      errors: {},
    };
    renderApplyRefundModal();
  }

  function renderApplyRefundModal() {
    const d = refundDraft;
    const o = ST.orders.find(x => x.orderNo === d.orderNo);
    if (!o) return;
    const refundableItems = (o.items || []).filter(it => (Number(it.paidQty || 0) - Number(it.refundQty || 0)) > 0);
    const curItem = refundableItems.find(it => it.itemId === d.itemId) || refundableItems[0];
    d.itemId = curItem.itemId;
    const maxQty = Number(curItem.paidQty || 0) - Number(curItem.refundQty || 0);
    const estAmt = Number((Math.min(maxQty, Math.max(0, Number(d.applyQty || 0))) * Number(curItem.unitPrice || 0)).toFixed(2));

    const body = `
      <div class="kv-grid">
        <div class="kv-item"><span>办理记录编号</span><span><b class="mono">${esc(o.orderNo)}</b></span></div>
        <div class="kv-item"><span>关联生产批次</span><span><b class="mono">${esc(o.batchNo || '--')}</b>（${statusTag(o.status)}）</span></div>
        <div class="kv-item"><span>合作学校</span><span><b>${esc(o.schoolName)}</b></span></div>
        <div class="kv-item"><span>退款退回路径</span><span><b style="color:var(--color-primary)">代理商钱包可用余额</b></span></div>
      </div>

      <div class="f-row">
        <label class="req">选择定制项：</label>
        <div class="f-ctl">
          <select class="sel" id="rf-item" style="max-width:420px;width:100%">
            ${refundableItems.map(it => {
              const rem = Number(it.paidQty || 0) - Number(it.refundQty || 0);
              return `<option value="${esc(it.itemId)}" ${it.itemId === curItem.itemId ? 'selected' : ''}>${esc(it.category)} · ${esc(it.cardName)}（可退付费张数 ${rem} 张，单价 ${fmtMoney(it.unitPrice)}）</option>`;
            }).join('')}
          </select>
        </div>
      </div>

      <div class="f-row">
        <label class="req">申请退卡张数：</label>
        <div class="f-ctl">
          <div style="display:flex;align-items:center;gap:10px">
            <input class="ipt ${d.errors.qty ? 'err' : ''}" id="rf-qty" type="number" min="1" max="${maxQty}" value="${esc(d.applyQty)}" style="width:140px">
            <span class="f-tip">最多可退 <b>${maxQty}</b> 张　｜　预计退回钱包：<b style="color:var(--color-primary)">${fmtMoney(estAmt)}</b></span>
          </div>
          <div class="f-err">${esc(d.errors.qty || '')}</div>
        </div>
      </div>

      <div class="f-row">
        <label class="req">退款原因说明：</label>
        <div class="f-ctl">
          <textarea class="ipt ${d.errors.reason ? 'err' : ''}" id="rf-reason" rows="3" maxlength="200" style="width:100%" placeholder="请说明收货前申请退款原因（必填，提交后由运营后台审核）">${esc(d.reason)}</textarea>
          <div class="f-err">${esc(d.errors.reason || '')}</div>
        </div>
      </div>
    `;
    openModal('申请退款（德育积分卡）', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="submitApplyRefund">提交退款申请</button>
    `);
  }

  function submitApplyRefund() {
    if (!refundDraft) return;
    const d = refundDraft;
    d.itemId = document.getElementById('rf-item')?.value || d.itemId;
    d.applyQty = Number(document.getElementById('rf-qty')?.value || 0);
    d.reason = (document.getElementById('rf-reason')?.value || '').trim();
    d.errors = {};

    const o = ST.orders.find(x => x.orderNo === d.orderNo);
    const it = (o?.items || []).find(x => x.itemId === d.itemId);
    if (!o || !it) return;
    const maxQty = Number(it.paidQty || 0) - Number(it.refundQty || 0);
    if (!Number.isInteger(d.applyQty) || d.applyQty < 1 || d.applyQty > maxQty) {
      d.errors.qty = `请输入 1 ~ ${maxQty} 之间的整数退卡张数`;
    }
    if (!d.reason) d.errors.reason = '请填写退款原因说明';
    if (Object.keys(d.errors).length) {
      renderApplyRefundModal();
      return;
    }

    const applyNo = D.genNo('MCA', 8);
    const amt = Number((d.applyQty * Number(it.unitPrice || 0)).toFixed(2));
    const t = D.nowStr();

    ST.refundApplies.unshift({
      applyNo,
      orderNo: o.orderNo,
      batchNo: o.batchNo || '',
      itemId: it.itemId,
      schoolId: o.schoolId,
      schoolName: o.schoolName,
      category: it.category,
      modelName: it.modelName,
      cardName: it.cardName,
      applyQty: d.applyQty,
      unitPrice: it.unitPrice,
      refundAmount: amt,
      reason: d.reason,
      status: '待审核',
      applicant: '林晓雨（ag_lin）',
      applyTime: t,
      auditor: '',
      auditTime: '',
      auditRemark: '',
      refundFlowNo: '',
    });

    D.saveState(ST);
    D.pushAgentOpLog('申请退款', applyNo, `德育积分卡申请退款：办理记录=${o.orderNo}；学校=${o.schoolName}；定制项=${it.category}-${it.cardName}；退卡=${d.applyQty}张；申请退回钱包=${fmtMoney(amt)}；原因=${d.reason}`);
    closeModal();
    render();
    toast(`退款申请 ${applyNo} 已提交，可在「退款申请」菜单查看审核进度`, 'ok');
  }

  function withdrawRefundApply(applyNo) {
    const r = ST.refundApplies.find(x => x.applyNo === applyNo);
    if (!r || r.status !== '待审核') return toast('仅「待审核」状态的申请可撤回', 'err');
    r.status = '已撤回';
    r.auditRemark = '代理商于 ' + D.nowStr() + ' 主动撤回退款申请';
    D.saveState(ST);
    D.pushAgentOpLog('撤回退款申请', applyNo, `撤回德育积分卡退款申请：办理记录=${r.orderNo}；学校=${r.schoolName}；原申请退回=${fmtMoney(r.refundAmount)}`);
    render();
    toast(`已撤回退款申请 ${applyNo}`, 'ok');
  }

  /* =========================================================================
   * 核心业务弹窗 5：制作包导出 (.zip 含 .xlsx 定制明细 + 85.5x54mm PDF 矢量版式) & 发货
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

  function buildSimpleXlsxBytes(sheetTitle, headers, rows) {
    const xmlEsc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const colLetter = i => (i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(65 + i - 26));
    const cellStr = (r, c, v) => `<c r="${colLetter(c)}${r}" t="inlineStr"><is><t>${xmlEsc(v)}</t></is></c>`;
    const headXml = `<row r="1">${headers.map((h, i) => cellStr(1, i, h)).join('')}</row>`;
    const bodyXml = rows.map((row, rIdx) => `<row r="${rIdx + 2}">${row.map((val, cIdx) => cellStr(rIdx + 2, cIdx, val)).join('')}</row>`).join('');
    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${headXml}${bodyXml}</sheetData></worksheet>`;
    const wbXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEsc(sheetTitle.slice(0, 28))}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
    const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;
    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
    const ctXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;
    return buildZipBytes([
      { name: '[Content_Types].xml', data: ctXml },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: wbXml },
      { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
      { name: 'xl/worksheets/sheet1.xml', data: sheetXml },
    ]);
  }

  function buildCardVectorPdfBytes(batchNo) {
    const content = `BT /F1 12 Tf 24 120 Td (Moral Education Points Card Vector Spec 85.5mm x 54mm) Tj 0 -22 Td (Batch: ${batchNo} | Front + Back Print Layout) Tj ET`;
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
        sizeText: '2.48 MB',
      };
      D.saveState(ST);
    }
    return { cache: ST.pkgExportCache[batchNo], batch: b };
  }

  function showExportPkgModal(batchNo, regen = false) {
    if (!ST.exportEnabled) return toast('当前代理商未开通制作包明细导出权限', 'err');
    const res = ensurePkgCache(batchNo, regen);
    if (!res) return toast('未找到该批次', 'err');
    const { cache } = res;
    if (regen) toast('已重新生成最新制作包', 'ok');
    const body = `
      <div class="mpk-banner">
        <div>
          <b>本批次制作包已生成</b>
          <span>文件保留至 ${esc(cache.expireAt)}；卡片规格：85.5mm × 54mm（正反双面矢量印刷版式，保留运营后台收货前取消记录）</span>
        </div>
      </div>
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
        <table class="mc-tbl" style="min-width:600px">
          <thead><tr><th>制作包文件名称</th><th>点评卡项数 / 制作总张数</th><th>预计大小</th><th>操作</th></tr></thead>
          <tbody>
            <tr>
              <td><b>${esc(cache.fileName)}</b></td>
              <td>${cache.itemCount} 项 · 共 ${fmtNum(cache.totalQty)} 张</td>
              <td>${esc(cache.sizeText)}</td>
              <td>
                <button type="button" class="btn pri sm" data-act="downloadPkgZip:${esc(batchNo)}">下载</button>
                <button type="button" class="btn sm" style="margin-left:6px" data-act="regenPkgZip:${esc(batchNo)}">重新生成制作包</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
    openModal('明细导出', body, `<button type="button" class="btn" data-act="closeModal">关闭</button>`);
  }

  function triggerBatchZipDownload(batchNo) {
    const res = ensurePkgCache(batchNo, false);
    if (!res) return;
    const { cache, batch } = res;
    const headers = ['序号', '订单批次号', '办理记录编号', '学校名称', '产品类别', '产品款式', '点评卡名称', '指标维度', '指定点评项', '奖励成长值', '办理张数', '赠送张数', '付费张数', '退款张数', '卡片规格', '制作说明'];
    const rows = [];
    let seq = 1;
    batch.orders.forEach(o => {
      (o.items || []).forEach(it => {
        const isOpsCancel = it.opsCancelled || o.cancelActor === 'OPS';
        rows.push([
          seq++, batch.batchNo, o.orderNo, batch.schoolName,
          it.category, it.modelName, it.cardName, it.dimension, it.evalItem || '--', `+${it.growthScore}`,
          Number(it.freeQty || 0) + Number(it.paidQty || 0), it.freeQty || 0, it.paidQty || 0, it.refundQty || 0,
          '85.5mm×54mm（正面+反面）',
          isOpsCancel ? '运营后台收货前取消（保留批次制作计数）' : '正常制作',
        ]);
      });
    });
    const xlsxBytes = buildSimpleXlsxBytes('德育积分卡制作明细', headers, rows);
    const pdfBytes = buildCardVectorPdfBytes(batch.batchNo);
    const zipBytes = buildZipBytes([
      { name: `${batch.schoolName}_德育积分卡制作明细.xlsx`, data: xlsxBytes },
      { name: `${batch.schoolName}_正反面印刷版式_85.5x54mm.pdf`, data: pdfBytes },
    ]);
    downloadBlob(zipBytes, cache.fileName, 'application/zip');
    D.pushAgentOpLog('导出数据', batch.batchNo, `导出德育积分卡制作包：${cache.fileName}（共${batch.itemCount}项 ${batch.totalQty}张）`);
    toast(`已下载 ${cache.fileName}`, 'ok');
  }

  function showShipModal(batchNo) {
    if (!ST.shipEnabled) return toast('当前代理商未开通批次发货权限（可在右上角演示说明中一键开启体验）', 'err');
    const b = buildStatBatches().find(x => x.batchNo === batchNo);
    if (!b || b.status !== '生产中') return;
    const body = `
      <div class="kv-grid">
        <div class="kv-item"><span>订单批次号</span><span><b class="mono">${esc(b.batchNo)}</b></span></div>
        <div class="kv-item"><span>收货学校</span><span><b>${esc(b.schoolName)}</b>（共 ${fmtNum(b.totalQty)} 张）</span></div>
      </div>
      <div class="f-row">
        <label class="req">承运商：</label>
        <div class="f-ctl">
          <select class="sel" id="sh-carrier" style="max-width:280px;width:100%">
            <option value="">请选择承运商</option>
            ${D.CARRIERS.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
          </select>
          <div class="f-err" id="sh-err-c"></div>
        </div>
      </div>
      <div class="f-row">
        <label class="req">物流单号：</label>
        <div class="f-ctl">
          <input class="ipt" id="sh-tn" maxlength="24" style="max-width:280px;width:100%" placeholder="请输入 8-24 位字母或数字单号">
          <div class="f-err" id="sh-err-t"></div>
        </div>
      </div>
    `;
    openModal('批次发货登记', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="doShipBatch:${esc(batchNo)}">确认发货</button>
    `);
  }

  function executeShipBatch(batchNo) {
    const cr = document.getElementById('sh-carrier')?.value || '';
    const tn = (document.getElementById('sh-tn')?.value || '').trim().toUpperCase();
    let bad = false;
    if (!cr) { document.getElementById('sh-err-c').textContent = '请选择承运商'; bad = true; }
    if (!/^[A-Z0-9]{8,24}$/.test(tn)) { document.getElementById('sh-err-t').textContent = '请输入 8-24 位字母或数字物流单号'; bad = true; }
    if (bad) return;
    const t = D.nowStr();
    ST.orders.filter(o => o.batchNo === batchNo).forEach(o => {
      if (o.status !== '已取消') o.status = '已发货';
      o.carrier = cr;
      o.trackingNo = tn;
      o.shipTime = t;
      o.tracks = [[t.slice(0, 16), '已揽收', `${cr}已揽收（批次装箱寄往 ${o.schoolName}）`]];
    });
    D.saveState(ST);
    D.pushAgentOpLog('批次发货', batchNo, `德育积分卡批次发货：承运商=${cr}；物流单号=${tn}`);
    closeModal();
    render();
    toast(`批次 ${batchNo} 已登记发货`, 'ok');
  }

  /* =========================================================================
   * 抽屉详情：办理记录详情 / 钱包关联消费订单抽屉 / 退款申请详情 / 退款流水详情
   * ========================================================================= */
  function showOrderOrBatchConsumeDrawer(targetKey, isSub = false) {
    // targetKey 支持 BATCH:MC... 或 ORDER:DK... 或直接传 DK...
    let orders = [];
    let title = '';
    if (targetKey.startsWith('BATCH:')) {
      const bNo = targetKey.slice(6);
      orders = ST.orders.filter(o => o.batchNo === bNo);
      title = `关联积分卡消费批次 · ${bNo}`;
    } else {
      const oNo = targetKey.startsWith('ORDER:') ? targetKey.slice(6) : targetKey;
      const found = ST.orders.find(o => o.orderNo === oNo);
      if (found) orders = [found];
      title = isSub ? `关联积分卡采购订单 · ${oNo}` : `办理记录详情 · ${oNo}`;
    }
    if (!orders.length) return toast('未找到关联德育积分卡订单', 'err');

    const headOrder = orders[0];
    const metrics = orders.map(calcOrderMetrics).reduce((acc, m) => ({
      totalQty: acc.totalQty + m.totalQty,
      freeQty: acc.freeQty + m.freeQty,
      paidQty: acc.paidQty + m.paidQty,
      refundQty: acc.refundQty + m.refundQty,
      dueAmount: Number((acc.dueAmount + m.dueAmount).toFixed(2)),
      paidAmount: Number((acc.paidAmount + m.paidAmount).toFixed(2)),
      refundAmount: Number((acc.refundAmount + m.refundAmount).toFixed(2)),
    }), { totalQty: 0, freeQty: 0, paidQty: 0, refundQty: 0, dueAmount: 0, paidAmount: 0, refundAmount: 0 });

    const orderNos = orders.map(o => o.orderNo);
    const linkedFlows = (ST.refundFlows || []).filter(f => orderNos.includes(f.orderNo));

    const body = `
      <div class="kv-grid">
        <div class="kv-item"><span>${orders.length > 1 ? '合并生产批次号' : '办理记录编号'}</span><span><b class="mono">${esc(orders.length > 1 ? headOrder.batchNo : headOrder.orderNo)}</b></span></div>
        <div class="kv-item"><span>当前状态</span><span>${statusTag(headOrder.status)} ${headOrder.status === '已取消' ? `<span class="tag ${headOrder.excludedFromStats ? 'tag-gray' : 'tag-cyan'}">${headOrder.excludedFromStats ? '确认前取消·已剔除统计' : '后台取消·保留统计'}</span>` : ''}</span></div>
        <div class="kv-item"><span>合作学校</span><span><b>${esc(headOrder.schoolName)}</b>（${esc(headOrder.province + headOrder.city + headOrder.district)}）</span></div>
        <div class="kv-item"><span>关联生产批次</span><span><b class="mono">${esc(headOrder.batchNo || '--（尚未确认锁批）')}</b></span></div>
        <div class="kv-item"><span>提单时间</span><span>${esc(headOrder.submitTime)}</span></div>
        <div class="kv-item"><span>确认下单时间</span><span>${esc(headOrder.confirmTime || '--')}</span></div>
        <div class="kv-item"><span>钱包付款流水</span><span>${headOrder.walletPaid ? `<span class="mono">${esc(headOrder.walletTxNo || '--')}</span>（代理商钱包余额扣款）` : '尚未扣款（锁批确认下单时扣款）'}</span></div>
        <div class="kv-item"><span>卡片印刷规格</span><span>CR80 标准卡 85.5mm × 54mm（正面 + 反面 PDF）</span></div>
        ${headOrder.carrier ? `<div class="kv-item" style="grid-column:span 2"><span>物流发货信息</span><span>${esc(headOrder.carrier)} · <span class="mono">${esc(headOrder.trackingNo)}</span>（发货时间：${esc(headOrder.shipTime)}）</span></div>` : ''}
        ${headOrder.cancelReason ? `<div class="kv-item" style="grid-column:span 2"><span>取消原因</span><span>${esc(headOrder.cancelReason)}</span></div>` : ''}
      </div>

      <div class="sum-strip">
        <span>办理总张数：<b class="hl">${fmtNum(metrics.totalQty)}</b> 张</span>
        <span>免费赠送：<b>${fmtNum(metrics.freeQty)}</b> 张</span>
        <span>付费购买：<b>${fmtNum(metrics.paidQty)}</b> 张</span>
        <span>钱包消费金额：<b>${fmtMoney(headOrder.walletPaid ? metrics.paidAmount : metrics.dueAmount)}</b>${headOrder.walletPaid ? '' : '（待付）'}</span>
        <span>已退张数：<b>${fmtNum(metrics.refundQty)}</b> 张</span>
        <span>已退回钱包：<b>${fmtMoney(metrics.refundAmount)}</b></span>
      </div>

      <div class="sec-hd"><span>消费购买明细 · 德育积分卡定制内容</span></div>
      <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px;margin-bottom:14px">
        <table class="mc-tbl" style="min-width:780px">
          <thead><tr><th>办理记录编号</th><th>产品类别</th><th>款式名称</th><th>点评卡名称</th><th>指标维度</th><th>指定点评项</th><th>奖励成长值</th><th>赠送张数</th><th>付费张数</th><th>授权渠道单价</th><th>金额小计</th><th>已退张数</th></tr></thead>
          <tbody>
            ${orders.flatMap(o => (o.items || []).map(it => `<tr>
              <td><span class="mono">${esc(o.orderNo)}</span></td>
              <td>${esc(it.category)}</td>
              <td>${esc(it.modelName)}</td>
              <td><b>${esc(it.cardName)}</b></td>
              <td>${esc(it.dimension)}</td>
              <td>${esc(it.evalItem || '--')}</td>
              <td><span class="tag tag-green">+${it.growthScore}</span></td>
              <td>${it.freeQty}</td>
              <td><b>${it.paidQty}</b></td>
              <td>${fmtMoney(it.unitPrice)}</td>
              <td><b>${fmtMoney(it.paidQty * it.unitPrice)}</b></td>
              <td>${it.refundQty || 0}</td>
            </tr>`)).join('')}
          </tbody>
        </table>
      </div>

      ${linkedFlows.length ? `
        <div class="sec-hd"><span>关联线上退款流水（退回代理商钱包）</span></div>
        <div class="at-tbl-scroll" style="border:1px solid var(--color-divider);border-radius:8px">
          <table class="mc-tbl" style="min-width:640px">
            <thead><tr><th>退款流水编号</th><th>退卡张数</th><th>退回钱包金额</th><th>钱包入账流水号</th><th>退款类型</th><th>入账时间</th></tr></thead>
            <tbody>
              ${linkedFlows.map(r => `<tr>
                <td><span class="mono"><b>${esc(r.flowNo)}</b></span></td>
                <td>${r.refundQty} 张</td>
                <td><b style="color:var(--color-success)">+${fmtMoney(r.refundAmount)}</b></td>
                <td><span class="mono">${esc(r.walletTxNo)}</span></td>
                <td>${esc(r.refundType)}</td>
                <td>${esc(r.successAt || r.createdAt)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
    `;
    openDrawer(title, body, isSub);
  }

  function showRefundApplyDrawer(applyNo) {
    const r = ST.refundApplies.find(x => x.applyNo === applyNo);
    if (!r) return;
    const body = `
      <div class="kv-grid">
        <div class="kv-item"><span>申请编号</span><span><b class="mono">${esc(r.applyNo)}</b></span></div>
        <div class="kv-item"><span>申请状态</span><span>${statusTag(r.status)}</span></div>
        <div class="kv-item"><span>关联办理记录</span><span><button type="button" class="lk mono" data-act="openSubConsumeDrawer:ORDER:${esc(r.orderNo)}">${esc(r.orderNo)}（查看原订单）</button></span></div>
        <div class="kv-item"><span>关联生产批次</span><span><span class="mono">${esc(r.batchNo || '--')}</span></span></div>
        <div class="kv-item"><span>合作学校</span><span><b>${esc(r.schoolName)}</b></span></div>
        <div class="kv-item"><span>产品类别 / 款式</span><span>${esc(r.category)} · ${esc(r.modelName)}</span></div>
        <div class="kv-item"><span>点评卡名称</span><span><b>${esc(r.cardName)}</b></span></div>
        <div class="kv-item"><span>申请退卡张数</span><span><b>${fmtNum(r.applyQty)} 张</b>（单价 ${fmtMoney(r.unitPrice)}）</span></div>
        <div class="kv-item"><span>申请退回金额</span><span><b style="color:var(--color-primary)">${fmtMoney(r.refundAmount)}</b>（退回代理商钱包）</span></div>
        <div class="kv-item"><span>关联退款流水</span><span><span class="mono">${esc(r.refundFlowNo || '--')}</span></span></div>
        <div class="kv-item"><span>申请人</span><span>${esc(r.applicant)}</span></div>
        <div class="kv-item"><span>申请时间</span><span>${esc(r.applyTime)}</span></div>
        <div class="kv-item"><span>审核时间</span><span>${esc(r.auditTime || '--')}</span></div>
        <div class="kv-item"><span>审核结果说明</span><span>${esc(r.auditRemark || '--')}</span></div>
      </div>
      <div class="card"><b>申请原因：</b><p style="margin-top:6px;color:var(--color-text-secondary)">${esc(r.reason)}</p></div>
    `;
    openDrawer(`退款申请详情 · ${r.applyNo}`, body, false);
  }

  function showRefundFlowDrawer(flowNo) {
    const r = ST.refundFlows.find(x => x.flowNo === flowNo);
    if (!r) return;
    const body = `
      <div class="kv-grid">
        <div class="kv-item"><span>退款流水单编号</span><span><b class="mono">${esc(r.flowNo)}</b></span></div>
        <div class="kv-item"><span>退款状态</span><span>${statusTag(r.status)}</span></div>
        <div class="kv-item"><span>关联退款单号</span><span><span class="mono">${esc(r.refundNo)}</span></span></div>
        <div class="kv-item"><span>关联退款申请单</span><span><span class="mono">${esc(r.applyNo)}</span></span></div>
        <div class="kv-item"><span>关联办理记录</span><span><button type="button" class="lk mono" data-act="openSubConsumeDrawer:ORDER:${esc(r.orderNo)}">${esc(r.orderNo)}（查看原订单）</button></span></div>
        <div class="kv-item"><span>关联批次号</span><span><span class="mono">${esc(r.batchNo || '--')}</span></span></div>
        <div class="kv-item"><span>合作学校</span><span><b>${esc(r.schoolName)}</b></span></div>
        <div class="kv-item"><span>产品类别 / 点评卡</span><span>${esc(r.category)} · ${esc(r.cardName)}</span></div>
        <div class="kv-item"><span>退卡张数</span><span><b>${fmtNum(r.refundQty)} 张</b></span></div>
        <div class="kv-item"><span>退回钱包金额</span><span><b style="color:var(--color-success)">+${fmtMoney(r.refundAmount)}</b></span></div>
        <div class="kv-item"><span>退款入账渠道</span><span>${esc(r.channel)}</span></div>
        <div class="kv-item"><span>钱包入账流水号</span><span><b class="mono">${esc(r.walletTxNo)}</b></span></div>
        <div class="kv-item"><span>创建时间</span><span>${esc(r.createdAt)}</span></div>
        <div class="kv-item"><span>入账完成时间</span><span>${esc(r.successAt || r.createdAt)}</span></div>
      </div>
      <div class="card"><b>流水说明：</b><p style="margin-top:6px;color:var(--color-text-secondary)">${esc(r.remark || '--')}</p></div>
    `;
    openDrawer(`退款流水详情 · ${r.flowNo}`, body, false);
  }

  /* =========================================================================
   * 核心业务弹窗 6：钱包管理 -> 双通道充值（① 线上对公直接支付单 + 收银台回调；② 线下打款上传回单后台审核）
   * ========================================================================= */
  let rcDraft = null;
  function openRechargeModal(initChannel = 'ONLINE_CORP') {
    const wl = D.computeUnifiedWallet(ST);
    rcDraft = {
      channelType: initChannel, // ONLINE_CORP | OFFLINE_AUDIT
      onlineMode: 'B2B_GATEWAY', // B2B_GATEWAY | VIRTUAL_SUB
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
          <input class="ipt" id="rc-remark" maxlength="100" value="${esc(d.remark)}" style="max-width:460px;width:100%" placeholder="选填，如：2026秋季学校德育积分卡备货预充值">
        </div>
      </div>
    `;

    openModal('代理商钱包充值', body, `
      <button type="button" class="btn" data-act="closeModal">取消</button>
      <button type="button" class="btn pri" data-act="submitRecharge">${isOnline ? '生成对公支付单并去支付' : '提交线下充值审核申请'}</button>
    `);
  }

  function submitRecharge() {
    pullRechargeDraft();
    const d = rcDraft;
    if (!d) return;
    d.errors = {};
    if (!/^\d+(\.\d{1,2})?$/.test(d.amount) || Number(d.amount) <= 0 || Number(d.amount) > 9999999.99) {
      d.errors.amount = '请输入有效的充值金额（0.01 ~ 9,999,999.99，最多 2 位小数）';
    }
    if (!d.payerBank) d.errors.payerBank = '请输入付款开户行及账号';

    if (d.channelType === 'OFFLINE_AUDIT') {
      if (!d.payerName) d.errors.payerName = '请输入付款户名';
      if (!d.bankSerial || d.bankSerial.length < 6) {
        d.errors.bankSerial = '请输入至少 6 位有效银行回单流水号';
      } else if (isBankSerialDuplicate(d.bankSerial)) {
        d.errors.bankSerial = '该银行流水号已存在充值记录中，请勿重复提交';
      }
      if (!d.voucherUrl) d.errors.voucher = '请上传银行电子回单凭证';
    }

    if (Object.keys(d.errors).length) {
      renderRechargeModal();
      return;
    }

    const amt = Number(Number(d.amount).toFixed(2));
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
   * 演示说明面板（#demo-fab + demoPanelRender）与演示快捷闭环动作
   * ========================================================================= */
  const DEMO_DOCS = {
    mcStat: {
      t: '德育积分卡 · 办理统计',
      d: '面向本代理商合作学校的德育积分卡批次统计与履约跟踪页面（无「待确认」状态，不涉及任何学生姓名、班级、家长手机号或证件照字段）。\n【产品类别与定制项】\n德育积分卡分为「RFID积分卡」与「二维码积分卡」两类；每张定制点评卡包含：点评卡名称（1-12字）、指标维度、指定点评项（选填）、奖励成长值（+正整数）以及办理张数、赠送张数、付费张数、退款张数。\n【确认下单与钱包扣款】\n学校在学校端按代理商配置的套餐提交定制需求后，订单直接进入「待生产」。代理商在「待生产」或「全部订单」点击「确认下单并支付」时，按运营后台为本代理商授权的「渠道拿货价 × 付费张数」从代理商钱包可用余额一次性扣款并锁定生产批次进入「生产中」；余额不足时自动拦截并引导一键前往钱包充值。\n【双通道取消与退款计数规则】\n1. 学校或代理商在「确认下单」锁批前取消订单：未扣钱包款项，系统自动剔除该记录在「办理统计」中的张数计数；\n2. 锁批进入生产后（收货前）代理商申请退款审核通过、或运营后台在收货前取消订单：款项原路退回至代理商钱包可用余额，但严格保留「办理统计」与「明细导出」制作包中的办理张数计数，仅累加退款张数与退款金额。',
    },
    mcOrder: {
      t: '德育积分卡 · 办理明细',
      d: '记录本代理商合作学校提交的每一笔德育积分卡定制订单。本期代理商与学校之间的线下收款不在系统体现，线上仅记录代理商向平台支付的钱包渠道采购款。\n【主要操作】\n1. 待生产记录：支持「确认下单并支付」（合并锁批扣钱包）或「取消办理」（确认前取消不扣款，自动剔除统计计数）；\n2. 生产中 / 已发货（收货前）记录：有剩余未退付费张数时支持「申请退款」，提交后进入「退款申请」待运营后台审核；\n3. 点击右上角「+ 模拟学校提单」可体验图1点评卡四字段（含0/12字数计数与必填红字校验）提单全流程。',
    },
    mcRefundApply: {
      t: '德育积分卡 · 退款申请',
      d: '汇总本代理商对生产中、已发货（收货前）德育积分卡提交的售后退款申请单（剔除校徽特有的学生、家长、校徽EPC等无效字段）。\n【审核与资金退回流转】\n待审核状态下代理商可主动「撤回」；运营后台审核通过后，自动生成线上「退款流水」并将对应渠道货款原路退回至代理商钱包可用余额，可在下方演示操作中一键模拟运营后台审核通过体验完整闭环。',
    },
    mcRefundFlow: {
      t: '德育积分卡 · 退款流水',
      d: '记录德育积分卡线上退款入账流水。由于德育积分卡仅代理商通过钱包向平台线上付款，因此退款流水全部为「退回代理商钱包余额」记录（自动剔除微信退款单号、wechat_jsapi、家长及学生等无效字段），每笔退款流水均与钱包入账流水号（WL）1:1 关联对账。',
    },
    walletMgmt: {
      t: '财务管理 · 钱包管理',
      d: '本代理商的统一资金池管理中心，实时记录当前钱包可用余额、消息与待办单据数、全量收支流水及充值支付单对账信息。\n【统一可用资金池口径】\n当前钱包可用余额 ＝ 智能校徽结算可提现净额（已冻结 ¥2,000.00 退款预留金并扣除提现冻结）＋ 钱包累计充值入账 ＋ 德育积分卡退款退回 − 德育积分卡采购消费。校徽分润可直接用于购买德育积分卡，富余资金统一在「提现申请」提现（不做钱包退款）。\n【双通道充值与支付单对账】\n1. 线上对公直接支付：生成平台对公充值支付单（WP编号），支持企业网银 B2B 网关支付与银企直连专属对公虚拟子账户，银行回调后自动记录渠道/银行交易流水号并实时入账钱包；\n2. 线下对公打款后台审核：线下汇款至平台公示对公账户后，填写银行回单流水号（全局唯一防重校验）并上传电子回单生成充值申请单（WRA编号），经运营后台财务审核通过后入账。\n【关联消费订单抽屉】\n在「钱包收支流水」页签点击任意消费或退款退回记录的批次号或「查看消费订单」，右侧滑出关联订单抽屉，清晰穿透查看具体合作学校、点评卡定制明细、赠送/付费张数与扣款金额。',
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
      `<button type="button" onclick="mcDemoAct('newOrder')">模拟学校提交点评卡需求单</button>`,
      `<button type="button" onclick="mcDemoAct('toggleShip')">${ST.shipEnabled ? '关闭代理商发货权限（当前已开）' : '开通代理商批次发货权限'}</button>`,
      prodBatch ? `<button type="button" onclick="mcDemoAct('opsCancel')">模拟运营后台收货前取消（保留计数退钱包）</button>` : '',
      shipBatch ? `<button type="button" onclick="mcDemoAct('schoolSign')">模拟学校签收已发货批次（${esc(shipBatch.batchNo)}）</button>` : '',
      pendingRefund ? `<button type="button" onclick="mcDemoAct('approveRefund')">模拟运营后台审核通过退款申请（${esc(pendingRefund.applyNo)}）</button>` : '',
      pendingOfflineRc ? `<button type="button" onclick="mcDemoAct('approveOfflineRc')">模拟后台财务审核通过线下充值（+${fmtMoney(pendingOfflineRc.amount)}）</button>` : '',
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
      (target.items || []).forEach(it => {
        const rem = Math.max(0, Number(it.paidQty || 0) - Number(it.refundQty || 0));
        refQty += rem;
        refAmt += rem * Number(it.unitPrice || 0);
        it.refundQty = Number(it.paidQty || 0);
        it.opsCancelled = true;
      });
      refAmt = Number(refAmt.toFixed(2));
      target.status = '已取消';
      target.cancelActor = 'OPS';
      target.cancelTime = t;
      target.cancelReason = '演示：运营后台在收货前取消该笔订单（保留统计计数与制作包明细，货款原路退回钱包）';
      target.excludedFromStats = false;
      if (refQty > 0) {
        const flowNo = D.genNo('MRT', 8), refundNo = D.genNo('MCR', 8), walletTxNo = D.genNo('WL', 8);
        ST.refundFlows.unshift({
          flowNo, refundNo, applyNo: '--（后台取消直退）', orderNo: target.orderNo, batchNo: target.batchNo,
          schoolName: target.schoolName, category: target.items[0]?.category || 'RFID积分卡',
          modelName: target.items[0]?.modelName || '', cardName: target.items[0]?.cardName || '',
          refundQty: refQty, refundAmount: refAmt, channel: '退回代理商钱包余额', walletTxNo,
          refundType: '运营后台收货前取消', status: '退款成功', createdAt: t, successAt: t,
          remark: '运营后台收货前取消，保留统计计数，货款退回代理商钱包',
        });
        ST.walletTxns.push({
          txNo: walletTxNo, type: '退款退回', method: '后台取消原路退回钱包', amount: refAmt, time: t,
          batchNo: target.batchNo, orderNo: target.orderNo, refundFlowNo: flowNo, refNo: flowNo,
          summary: `运营后台收货前取消订单退回钱包 · ${target.schoolName}（${refQty}张）`, operator: '运营后台退回',
        });
      }
      D.saveState(ST);
      render();
      toast(`已模拟运营后台收货前取消 ${target.orderNo}：保留统计计数，已退回钱包 ${fmtMoney(refAmt)}`, 'ok');
    } else if (kind === 'schoolSign') {
      const b = buildStatBatches().find(x => x.status === '已发货');
      if (!b) return toast('当前没有已发货批次', 'err');
      const t = D.nowStr();
      ST.orders.filter(o => o.batchNo === b.batchNo).forEach(o => {
        if (o.status !== '已取消') o.status = '已收货';
        o.recvTime = t;
        o.tracks ||= [];
        o.tracks.unshift([t.slice(0, 16), '已签收', `${o.schoolName}校方已确认签收，批次转已收货`]);
      });
      D.saveState(ST);
      render();
      toast(`已模拟学校签收批次 ${b.batchNo}`, 'ok');
    } else if (kind === 'approveRefund') {
      const a = (ST.refundApplies || []).find(x => x.status === '待审核');
      if (!a) return toast('当前没有待审核的退款申请', 'err');
      const t = D.nowStr();
      const flowNo = D.genNo('MRT', 8), refundNo = D.genNo('MCR', 8), walletTxNo = D.genNo('WL', 8);
      a.status = '已通过';
      a.auditor = '运营后台审核';
      a.auditTime = t;
      a.auditRemark = '演示：运营后台审核通过，款项已原路退回代理商钱包余额';
      a.refundFlowNo = flowNo;

      const ord = ST.orders.find(o => o.orderNo === a.orderNo);
      const it = (ord?.items || []).find(i => i.itemId === a.itemId) || ord?.items?.[0];
      if (it) it.refundQty = Math.min(Number(it.paidQty || 0), Number(it.refundQty || 0) + Number(a.applyQty || 0));

      ST.refundFlows.unshift({
        flowNo, refundNo, applyNo: a.applyNo, orderNo: a.orderNo, batchNo: a.batchNo,
        schoolName: a.schoolName, category: a.category, modelName: a.modelName, cardName: a.cardName,
        refundQty: a.applyQty, refundAmount: a.refundAmount, channel: '退回代理商钱包余额', walletTxNo,
        refundType: '售后退款审核通过', status: '退款成功', createdAt: t, successAt: t,
        remark: `退款申请 ${a.applyNo} 审核通过，退回代理商钱包余额`,
      });
      ST.walletTxns.push({
        txNo: walletTxNo, type: '退款退回', method: '售后退款原路退回钱包', amount: Number(a.refundAmount), time: t,
        batchNo: a.batchNo, orderNo: a.orderNo, refundFlowNo: flowNo, refNo: flowNo,
        summary: `积分卡退款申请审核通过退回钱包 · ${a.schoolName}（${a.cardName} ${a.applyQty}张）`, operator: '运营后台审核',
      });
      D.saveState(ST);
      render();
      toast(`已模拟审核通过 ${a.applyNo}，${fmtMoney(a.refundAmount)} 已退回钱包并生成退款流水`, 'ok');
    } else if (kind === 'approveOfflineRc') {
      const r = (ST.rechargeOrders || []).find(x => x.channelType === 'OFFLINE_AUDIT' && x.status === '待审核');
      if (!r) return toast('当前没有待审核的线下充值单', 'err');
      const t = D.nowStr();
      const walletTxNo = D.genNo('WL', 8);
      r.status = '已入账';
      r.finishedAt = t;
      r.walletTxNo = walletTxNo;
      r.auditor = '运营后台财务';
      r.auditRemark = '演示：银行对公收款流水与电子回单核对无误，准予入账';
      ST.walletTxns.push({
        txNo: walletTxNo, type: '充值', method: '线下对公打款（后台审核入账）', amount: Number(r.amount), time: t,
        payOrderNo: r.payOrderNo, bankSerial: r.bankSerial, refNo: r.payOrderNo,
        summary: `线下对公打款审核通过入账（银行流水 ${r.bankSerial}）`, operator: '运营后台财务',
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
    const root = document.getElementById('mc-root');
    if (!root) return;
    if (UI.page === 'mcStat') root.innerHTML = renderStatPage();
    else if (UI.page === 'mcOrder') root.innerHTML = renderOrdersPage();
    else if (UI.page === 'mcRefundApply') root.innerHTML = renderRefundApplyPage();
    else if (UI.page === 'mcRefundFlow') root.innerHTML = renderRefundFlowPage();
    else if (UI.page === 'walletMgmt') root.innerHTML = renderWalletPage();
    else root.innerHTML = renderStatPage();

    if (document.getElementById('demo-pop')?.classList.contains('show')) {
      window.renderDemo?.();
    }
  }

  function navigateShell(pageId, extraParams = {}) {
    if (window.parent && window.parent !== window && window.parent.UnifiedShell?.navigate) {
      window.parent.UnifiedShell.navigate(pageId, extraParams);
    } else {
      const map = {
        mcStatisticsHandle: 'mcStat',
        mcTransactionDetails: 'mcOrder',
        mcRefundApply: 'mcRefundApply',
        mcRefundTransaction: 'mcRefundFlow',
        walletMgmt: 'walletMgmt',
      };
      if (map[pageId]) {
        UI.page = map[pageId];
        render();
        if (extraParams.openRecharge === '1') openRechargeModal('ONLINE_CORP');
      } else {
        toast('请在统一外壳中跳转至对应模块');
      }
    }
  }

  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset?.fScope && el.dataset?.fKey) {
      const scope = el.dataset.fScope, key = el.dataset.fKey;
      const f = getF(scope);
      f[key] = el.value;
      if (scope === 'mc_order' && key === 'status') UI.orderStatusKpi = '';
      if (scope === 'mc_rapply' && key === 'status') UI.refundApplyKpi = '';
      if (key === 'prov') { f.city = ''; f.dist = ''; render(); }
      else if (key === 'city') { f.dist = ''; render(); }
      else if (key === 'd1' || key === 'd2') { render(); }
      return;
    }
    if (el.dataset?.noDim != null && newOrderDraft) {
      const idx = Number(el.dataset.noDim);
      pullNewOrderDraft();
      if (newOrderDraft.items[idx]) newOrderDraft.items[idx].evalItem = '';
      renderNewOrderModal();
      return;
    }
    if (el.dataset?.noRerender && newOrderDraft) {
      pullNewOrderDraft();
      renderNewOrderModal();
      return;
    }
    if (el.id === 'rf-item' && refundDraft) {
      refundDraft.itemId = el.value;
      const o = ST.orders.find(x => x.orderNo === refundDraft.orderNo);
      const it = (o?.items || []).find(x => x.itemId === el.value);
      if (it) refundDraft.applyQty = Math.max(1, Number(it.paidQty || 0) - Number(it.refundQty || 0));
      refundDraft.reason = document.getElementById('rf-reason')?.value || refundDraft.reason;
      renderApplyRefundModal();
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
    if (el.dataset?.noName != null) {
      const idx = Number(el.dataset.noName);
      const cnt = document.getElementById(`no-cnt-${idx}`);
      if (cnt) cnt.textContent = `${el.value.length}/12`;
      const err = document.getElementById(`no-err-name-${idx}`);
      const empty = !el.value.trim();
      if (err) err.textContent = empty ? '请输入点评卡名称' : '';
      el.classList.toggle('err', empty);
      return;
    }
    if (el.dataset?.noGrowth != null) {
      const idx = Number(el.dataset.noGrowth);
      const v = Number(el.value);
      const ok = String(el.value).trim() !== '' && Number.isInteger(v) && v >= 1;
      const err = document.getElementById(`no-err-growth-${idx}`);
      if (err) err.textContent = ok ? '' : '请输入奖励分值';
      el.classList.toggle('err', !ok);
      return;
    }
    if (el.id === 'rf-qty' && refundDraft) {
      refundDraft.applyQty = Number(el.value || 0);
      refundDraft.reason = document.getElementById('rf-reason')?.value || '';
      renderApplyRefundModal();
      return;
    }
    if (el.id === 'rc-amount' && rcDraft) {
      rcDraft.amount = el.value;
    }
  });

  document.addEventListener('click', e => {
    if (e.target.dataset?.maskClose === 'modal') { closeModal(); return; }
    if (e.target.dataset?.maskClose === 'drawer') { closeDrawer(); return; }
    if (e.target.dataset?.maskClose === 'subdrawer') { closeSubDrawer(); return; }

    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const raw = btn.dataset.act;
    const [act, p1, p2] = raw.split(':');

    switch (act) {
      case 'statTab': UI.statTab = p1; render(); break;
      case 'walletTab': UI.walletTab = p1; render(); break;
      case 'toggleOrderKpi':
        UI.orderStatusKpi = (UI.orderStatusKpi === p1 ? '' : p1);
        getF('mc_order').status = UI.orderStatusKpi;
        getA('mc_order').status = UI.orderStatusKpi;
        setP('mc_order', 1);
        render();
        break;
      case 'toggleRefundApplyKpi':
        UI.refundApplyKpi = (UI.refundApplyKpi === p1 ? '' : p1);
        getF('mc_rapply').status = UI.refundApplyKpi;
        getA('mc_rapply').status = UI.refundApplyKpi;
        setP('mc_rapply', 1);
        render();
        break;
      case 'query':
        UI.applied[p1] = { ...getF(p1) };
        setP(p1, 1);
        render();
        break;
      case 'reset':
        UI.filters[p1] = {};
        UI.applied[p1] = {};
        if (p1 === 'mc_order') UI.orderStatusKpi = '';
        if (p1 === 'mc_rapply') UI.refundApplyKpi = '';
        setP(p1, 1);
        render();
        break;
      case 'page':
        setP(p1, Number(p2));
        render();
        break;
      case 'viewSchoolSummary':
        showSchoolSummaryModal(p1);
        break;
      case 'jumpSchoolOrders':
        closeModal();
        UI.filters.mc_order = { schoolId: p1 };
        UI.applied.mc_order = { schoolId: p1 };
        UI.orderStatusKpi = '';
        navigateShell('mcTransactionDetails');
        break;
      case 'viewBatch':
        UI.showTrackInBatchModal = false;
        showBatchDetailModal(raw.slice('viewBatch:'.length));
        break;
      case 'toggleBatchTrack':
        UI.showTrackInBatchModal = !UI.showTrackInBatchModal;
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
      case 'addOrderItem':
        if (newOrderDraft) {
          pullNewOrderDraft();
          newOrderDraft.items.push(makeEmptyCardItem(D.getAuthorizedMoralModels()));
          renderNewOrderModal();
        }
        break;
      case 'removeOrderItem':
        if (newOrderDraft && newOrderDraft.items.length > 1) {
          pullNewOrderDraft();
          newOrderDraft.items.splice(Number(p1), 1);
          renderNewOrderModal();
        }
        break;
      case 'submitNewOrder':
        submitNewOrder();
        break;
      case 'openOrderDrawer':
        showOrderOrBatchConsumeDrawer('ORDER:' + p1, false);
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
      case 'openRefundApplyDrawer':
        showRefundApplyDrawer(p1);
        break;
      case 'withdrawRefundApply':
        withdrawRefundApply(p1);
        break;
      case 'openRefundFlowDrawer':
        showRefundFlowDrawer(p1);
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
        const headers = ['办理记录编号', '关联批次号', '学校名称', '产品类别', '办理张数', '赠送张数', '付费张数', '退款张数', '应付渠道货款', '钱包实付', '记录状态', '提交时间'];
        const rows = (ST.orders || []).map(o => {
          const m = calcOrderMetrics(o);
          return [o.orderNo, o.batchNo || '--', o.schoolName, m.categories.join('、'), m.totalQty, m.freeQty, m.paidQty, m.refundQty, m.dueAmount.toFixed(2), m.paidAmount.toFixed(2), o.status, o.submitTime];
        });
        downloadBlob(buildSimpleXlsxBytes('德育积分卡办理明细', headers, rows), '代理商德育积分卡办理明细.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '德育积分卡办理明细', `导出办理明细 Excel（共 ${rows.length} 条）`);
        toast('已导出 代理商德育积分卡办理明细.xlsx', 'ok');
        break;
      }
      case 'exportRefundApplyXlsx': {
        const headers = ['申请编号', '关联办理记录', '关联批次号', '学校名称', '产品类别', '点评卡名称', '申请退卡张数', '申请退回金额', '申请状态', '审核意见', '申请人', '申请时间'];
        const rows = (ST.refundApplies || []).map(r => [r.applyNo, r.orderNo, r.batchNo || '--', r.schoolName, r.category, r.cardName, r.applyQty, Number(r.refundAmount).toFixed(2), r.status, r.auditRemark || '--', r.applicant, r.applyTime]);
        downloadBlob(buildSimpleXlsxBytes('德育积分卡退款申请', headers, rows), '代理商德育积分卡退款申请.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '德育积分卡退款申请', `导出退款申请 Excel（共 ${rows.length} 条）`);
        toast('已导出 代理商德育积分卡退款申请.xlsx', 'ok');
        break;
      }
      case 'exportRefundFlowXlsx': {
        const headers = ['退款流水编号', '关联退款单号', '关联申请单号', '关联办理记录', '学校名称', '产品类别', '退卡张数', '退款金额', '退回渠道', '钱包入账流水号', '退款类型', '状态', '入账时间'];
        const rows = (ST.refundFlows || []).map(r => [r.flowNo, r.refundNo, r.applyNo, r.orderNo, r.schoolName, r.category, r.refundQty, Number(r.refundAmount).toFixed(2), r.channel, r.walletTxNo, r.refundType, r.status, r.successAt || r.createdAt]);
        downloadBlob(buildSimpleXlsxBytes('德育积分卡退款流水', headers, rows), '代理商德育积分卡退款流水.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        D.pushAgentOpLog('导出数据', '德育积分卡退款流水', `导出退款流水 Excel（共 ${rows.length} 条）`);
        toast('已导出 代理商德育积分卡退款流水.xlsx', 'ok');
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

  function switchTarget(target, params = {}) {
    if (!target) return;
    ST = D.loadState();
    closeModal();
    closeDrawer();
    UI.page = target;
    render();
    if (params.openRecharge === '1') {
      setTimeout(() => openRechargeModal('ONLINE_CORP'), 40);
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
    if ([D.AGENT_BIZ_KEY, D.CATALOG_KEY, D.PKG_KEY, D.WD_KEY, D.AGS_KEY, D.BADGE_SYNC_KEY].includes(e.key)) {
      ST = D.loadState();
      render();
    }
  });

  function boot() {
    D.syncWalletDeltaSummary(ST);
    const params = new URLSearchParams(location.search);
    const target = params.get('target') || 'mcStat';
    UI.page = target;
    render();
    if (params.get('openRecharge') === '1') {
      setTimeout(() => openRechargeModal('ONLINE_CORP'), 60);
    }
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

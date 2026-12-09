/* 第二期专属增量补丁（仅作用于 admin-trade#stat 办理统计）：
 * 1. 已发货增「确认下单时间」列（发货时间前），已收货增「确认下单时间」「发货时间」列（收货时间前）
 * 2. 生产中 / 已发货 / 已收货将时间筛选融入顶部主筛选区 #cf-form 末尾，复用运营指标自定义日期范围组件样式：
 *    - 支持选某一天或一段时间；可选全部日期（过去、现在、未来无限制）；开始日期不可晚于结束日期
 *    - 与主「查询」「重置」联动组合（重置即清空时间）
 * 3. 生产中 / 已发货 / 已收货订单详情弹窗「退款张数」列改为「总数（赠送X，付费Y）」拆解格式
 */
(() => {
  'use strict';

  const DEFAULT_TYPE = { making: 'prodAt', shipped: 'prodAt', recv: 'prodAt' };
  const draftState = {
    making: { type: 'prodAt', d1: '', d2: '' },
    shipped: { type: 'prodAt', d1: '', d2: '' },
    recv: { type: 'prodAt', d1: '', d2: '' },
  };
  const appliedState = {
    making: { type: 'prodAt', d1: '', d2: '' },
    shipped: { type: 'prodAt', d1: '', d2: '' },
    recv: { type: 'prodAt', d1: '', d2: '' },
  };

  let popEl = null;
  let calYear = new Date().getFullYear();
  let calMonth = new Date().getMonth(); // 0..11
  let pickStep = 0; // 0 = waiting start, 1 = waiting end

  const pad2 = n => String(n).padStart(2, '0');
  const fmtDay = (y, m, d) => `${y}-${pad2(m + 1)}-${pad2(d)}`;

  function injectStyle() {
    if (document.getElementById('p2-st-style')) return;
    const st = document.createElement('style');
    st.id = 'p2-st-style';
    st.textContent =
      '#cf-form.p2-has-time .cf-acts{grid-column:1/-1;justify-content:flex-end}' +
      '#p2-st-timef .p2-time-ctl{display:flex;align-items:center;gap:8px;flex:1;min-width:0}' +
      '#p2-st-timef .p2-time-ctl select.su-sel{flex:0 0 auto;width:auto;min-width:118px}' +
      /* 对齐运营指标自定义日期范围控件风格 */
      '.p2-dr-box{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 10px;border:1px solid #dcdfe6;border-radius:4px;background:#fff;cursor:pointer;transition:border-color .15s,box-shadow .15s;min-width:236px;max-width:270px;box-sizing:border-box}' +
      '.p2-dr-box:hover,.p2-dr-box.open{border-color:#01a239;box-shadow:0 0 0 2px #e2fbdc}' +
      '.p2-dr-val{flex:1;font-size:12.5px;color:#1f2329;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.p2-dr-val.ph{color:#86909c}' +
      '.p2-dr-x{display:none;width:16px;height:16px;border-radius:50%;align-items:center;justify-content:center;font-size:12px;color:#86909c;background:#f2f3f5;line-height:1}' +
      '.p2-dr-box.has-val:hover .p2-dr-x{display:inline-flex}' +
      '.p2-dr-x:hover{background:#e5e6eb;color:#1f2329}' +
      '.p2-dr-ico{color:#01a239;flex:none;display:inline-flex;align-items:center}' +
      '.p2-cal-pop{position:fixed;z-index:2000;width:280px;background:#fff;border:1px solid #e5e8ef;border-radius:8px;box-shadow:0 10px 28px rgba(15,30,80,.14);padding:12px;font-size:12.5px;color:#1f2329;user-select:none}' +
      '.p2-cal-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}' +
      '.p2-cal-hd button{border:0;background:transparent;width:26px;height:26px;border-radius:4px;cursor:pointer;color:#4e5969;font-size:14px}' +
      '.p2-cal-hd button:hover{background:#f2f5fa;color:#01a239}' +
      '.p2-cal-hd b{font-size:13px;font-weight:600}' +
      '.p2-cal-wk{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;color:#86909c;font-size:11.5px;margin-bottom:4px}' +
      '.p2-cal-days{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}' +
      '.p2-cal-d{height:28px;border:0;background:transparent;border-radius:4px;cursor:pointer;font-size:12px;color:#1f2329}' +
      '.p2-cal-d:hover{background:#f2fbf3;color:#01a239}' +
      '.p2-cal-d.out{color:#c0c4cc}' +
      '.p2-cal-d.in{background:#e8f8ec;color:#018738;border-radius:0}' +
      '.p2-cal-d.edge{background:#01a239;color:#fff;font-weight:600;border-radius:4px}' +
      '.p2-cal-ft{display:flex;align-items:center;justify-content:space-between;margin-top:8px;padding-top:8px;border-top:1px solid #eef0f4;font-size:11.5px;color:#86909c}' +
      '.p2-cal-ft button{border:1px solid #dcdfe6;background:#fff;color:#4e5969;border-radius:4px;padding:2px 8px;font-size:11.5px;cursor:pointer}' +
      '.p2-cal-ft button:hover{border-color:#01a239;color:#01a239}';
    document.head.appendChild(st);
  }

  function closeCal() {
    if (popEl) { popEl.remove(); popEl = null; }
    document.querySelector('.p2-dr-box.open')?.classList.remove('open');
    pickStep = 0;
  }

  function renderCal(anchor, tab) {
    const cur = draftState[tab];
    if (!popEl) {
      popEl = document.createElement('div');
      popEl.className = 'p2-cal-pop';
      document.body.appendChild(popEl);
    }
    const r = anchor.getBoundingClientRect();
    const top = Math.min(window.innerHeight - 310, r.bottom + 6);
    const left = Math.max(12, Math.min(window.innerWidth - 292, r.left));
    popEl.style.top = Math.max(12, top) + 'px';
    popEl.style.left = left + 'px';

    const first = new Date(calYear, calMonth, 1);
    const startWk = first.getDay();
    const daysInMon = new Date(calYear, calMonth + 1, 0).getDate();
    const prevDays = new Date(calYear, calMonth, 0).getDate();
    const cells = [];
    for (let i = startWk - 1; i >= 0; i--) {
      const d = prevDays - i;
      const pm = calMonth === 0 ? 11 : calMonth - 1;
      const py = calMonth === 0 ? calYear - 1 : calYear;
      cells.push({ ds: fmtDay(py, pm, d), n: d, out: true });
    }
    for (let d = 1; d <= daysInMon; d++) {
      cells.push({ ds: fmtDay(calYear, calMonth, d), n: d, out: false });
    }
    while (cells.length < 42) {
      const d = cells.length - (startWk + daysInMon) + 1;
      const nm = calMonth === 11 ? 0 : calMonth + 1;
      const ny = calMonth === 11 ? calYear + 1 : calYear;
      cells.push({ ds: fmtDay(ny, nm, d), n: d, out: true });
    }

    popEl.innerHTML =
      '<div class="p2-cal-hd">' +
        '<div><button type="button" data-cal="py" title="上一年">«</button><button type="button" data-cal="pm" title="上一月">‹</button></div>' +
        '<b>' + calYear + '年 ' + (calMonth + 1) + '月</b>' +
        '<div><button type="button" data-cal="nm" title="下一月">›</button><button type="button" data-cal="ny" title="下一年">»</button></div>' +
      '</div>' +
      '<div class="p2-cal-wk"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>' +
      '<div class="p2-cal-days">' +
        cells.map(c => {
          const isEdge = (cur.d1 && c.ds === cur.d1) || (cur.d2 && c.ds === cur.d2);
          const isIn = cur.d1 && cur.d2 && c.ds > cur.d1 && c.ds < cur.d2;
          const cls = 'p2-cal-d' + (c.out ? ' out' : '') + (isEdge ? ' edge' : isIn ? ' in' : '');
          return `<button type="button" class="${cls}" data-ds="${c.ds}">${c.n}</button>`;
        }).join('') +
      '</div>' +
      '<div class="p2-cal-ft">' +
        '<span>' + (pickStep === 1 ? '请选择结束日期（再点同日为单日）' : '可选单日或区间，支持任意日期') + '</span>' +
        '<button type="button" data-cal="today">今日</button>' +
      '</div>';

    popEl.onclick = e => {
      e.stopPropagation();
      const btn = e.target.closest('button');
      if (!btn) return;
      const act = btn.dataset.cal;
      if (act === 'py') { calYear--; renderCal(anchor, tab); return; }
      if (act === 'ny') { calYear++; renderCal(anchor, tab); return; }
      if (act === 'pm') { if (calMonth === 0) { calMonth = 11; calYear--; } else calMonth--; renderCal(anchor, tab); return; }
      if (act === 'nm') { if (calMonth === 11) { calMonth = 0; calYear++; } else calMonth++; renderCal(anchor, tab); return; }
      if (act === 'today') {
        const now = new Date();
        const td = fmtDay(now.getFullYear(), now.getMonth(), now.getDate());
        cur.d1 = td; cur.d2 = td;
        updateRangeDisplay(tab);
        closeCal();
        return;
      }
      const ds = btn.dataset.ds;
      if (!ds) return;
      if (pickStep === 0) {
        cur.d1 = ds;
        cur.d2 = ds;
        pickStep = 1;
        updateRangeDisplay(tab);
        renderCal(anchor, tab);
      } else {
        if (ds < cur.d1) {
          if (typeof toast === 'function') toast('开始日期不能晚于结束日期，请重新选择');
          cur.d1 = ds;
          cur.d2 = ds;
          updateRangeDisplay(tab);
          renderCal(anchor, tab);
          return;
        }
        cur.d2 = ds;
        pickStep = 0;
        updateRangeDisplay(tab);
        closeCal();
      }
    };
  }

  function updateRangeDisplay(tab) {
    const box = document.querySelector('#p2-st-timef .p2-dr-box');
    const val = document.querySelector('#p2-st-timef .p2-dr-val');
    if (!box || !val) return;
    const cur = draftState[tab];
    if (cur.d1 && cur.d2) {
      val.textContent = cur.d1 === cur.d2 ? cur.d1 : `${cur.d1} 至 ${cur.d2}`;
      val.classList.remove('ph');
      box.classList.add('has-val');
    } else if (cur.d1) {
      val.textContent = `${cur.d1} 至 —`;
      val.classList.remove('ph');
      box.classList.add('has-val');
    } else {
      val.textContent = '开始日期 至 结束日期';
      val.classList.add('ph');
      box.classList.remove('has-val');
    }
  }

  function batchTimes(batchNo) {
    if (typeof ORDERS === 'undefined') return { prodAt: '', shipAt: '', arrAt: '' };
    const os = ORDERS.filter(o => o.batch === batchNo);
    const pick = (k, first) => {
      const vals = os.map(o => o[k] ? (typeof fullTs === 'function' ? fullTs(o[k], o.no) : String(o[k])) : '').filter(Boolean).sort();
      return vals.length ? (first ? vals[0] : vals[vals.length - 1]) : '—';
    };
    return { prodAt: pick('prodAt', true), shipAt: pick('shipAt', false), arrAt: pick('arrAt', false) };
  }

  function ensureInlineTimeFilter() {
    injectStyle();
    const cfForm = document.getElementById('cf-form');
    if (!cfForm) return;
    const acts = cfForm.querySelector('.cf-acts');
    let field = document.getElementById('p2-st-timef');
    const tab = typeof ST !== 'undefined' ? ST.tab : '';
    const isBatch = tab === 'making' || tab === 'shipped' || tab === 'recv';

    document.getElementById('p2-st-timebar')?.remove();
    closeCal();

    if (!isBatch) {
      cfForm.classList.remove('p2-has-time');
      if (field) field.style.display = 'none';
      return;
    }

    cfForm.classList.add('p2-has-time');
    if (!field) {
      field = document.createElement('div');
      field.id = 'p2-st-timef';
      field.className = 'su-f su-span2';
      if (acts) cfForm.insertBefore(field, acts);
      else cfForm.appendChild(field);
    }
    field.style.display = '';

    const cur = draftState[tab];
    const typeOpts = tab === 'making'
      ? [['prodAt', '确认下单时间']]
      : tab === 'shipped'
        ? [['prodAt', '确认下单时间'], ['shipAt', '发货时间']]
        : [['prodAt', '确认下单时间'], ['shipAt', '发货时间'], ['arrAt', '收货时间']];

    field.innerHTML =
      '<label for="p2-st-tt">时间筛选</label>' +
      '<div class="p2-time-ctl">' +
        '<select class="su-sel" id="p2-st-tt">' +
          typeOpts.map(([v, t]) => `<option value="${v}" ${cur.type === v ? 'selected' : ''}>${t}</option>`).join('') +
        '</select>' +
        '<div class="p2-dr-box" tabindex="0" role="button" aria-label="选择日期范围">' +
          '<span class="p2-dr-val ph">开始日期 至 结束日期</span>' +
          '<span class="p2-dr-x" title="清空日期">×</span>' +
          '<span class="p2-dr-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></span>' +
        '</div>' +
      '</div>';

    updateRangeDisplay(tab);
    field.querySelector('#p2-st-tt').onchange = e => { cur.type = e.target.value; };
    const box = field.querySelector('.p2-dr-box');
    field.querySelector('.p2-dr-x').onclick = e => {
      e.stopPropagation();
      cur.d1 = ''; cur.d2 = '';
      updateRangeDisplay(tab);
      closeCal();
    };
    box.onclick = e => {
      e.stopPropagation();
      if (popEl) { closeCal(); return; }
      const base = cur.d1 ? new Date(cur.d1 + 'T00:00:00') : new Date();
      calYear = base.getFullYear();
      calMonth = base.getMonth();
      pickStep = 0;
      box.classList.add('open');
      renderCal(box, tab);
    };
  }

  document.addEventListener('click', () => closeCal());
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCal(); });

  function enhanceBatchTable() {
    const tab = typeof ST !== 'undefined' ? ST.tab : '';
    const isBatch = tab === 'making' || tab === 'shipped' || tab === 'recv';
    ensureInlineTimeFilter();
    if (!isBatch) return;

    const thTr = document.querySelector('#st-th tr');
    const tb = document.getElementById('st-tb');
    if (!thTr || !tb) return;

    const ths = [...thTr.children];
    const timeIdx = ths.findIndex(th => /发货时间|收货时间/.test(th.textContent));
    if (tab === 'shipped' && timeIdx >= 0 && !ths.some(th => th.textContent.trim() === '确认下单时间')) {
      const th = document.createElement('th');
      th.textContent = '确认下单时间';
      thTr.insertBefore(th, ths[timeIdx]);
    } else if (tab === 'recv' && timeIdx >= 0 && !ths.some(th => th.textContent.trim() === '确认下单时间')) {
      const th1 = document.createElement('th'); th1.textContent = '确认下单时间';
      const th2 = document.createElement('th'); th2.textContent = '发货时间';
      thTr.insertBefore(th1, ths[timeIdx]);
      thTr.insertBefore(th2, ths[timeIdx]);
    }

    const cur = appliedState[tab];
    const rows = [...tb.querySelectorAll('tr')];
    let visibleCount = 0;
    rows.forEach(tr => {
      const tds = [...tr.children];
      if (tds.length < 6) return;
      const batchNo = (tds[0].textContent || '').trim();
      const times = batchTimes(batchNo);

      if (tab === 'shipped' && timeIdx >= 0 && tds.length === 12) {
        const td = document.createElement('td');
        td.className = 'mono';
        td.style.whiteSpace = 'nowrap';
        td.textContent = times.prodAt;
        tr.insertBefore(td, tds[timeIdx]);
      } else if (tab === 'recv' && timeIdx >= 0 && tds.length === 12) {
        const td1 = document.createElement('td'); td1.className = 'mono'; td1.style.whiteSpace = 'nowrap'; td1.textContent = times.prodAt;
        const td2 = document.createElement('td'); td2.className = 'mono'; td2.style.whiteSpace = 'nowrap'; td2.textContent = times.shipAt;
        tr.insertBefore(td1, tds[timeIdx]);
        tr.insertBefore(td2, tds[timeIdx]);
      }

      const targetDay = String(times[cur.type] || '').slice(0, 10);
      const hit = (!cur.d1 || (targetDay && targetDay >= cur.d1)) && (!cur.d2 || (targetDay && targetDay <= cur.d2));
      tr.style.display = hit ? '' : 'none';
      if (hit) visibleCount++;

      // 3. 主列表「退款张数」列：大于0时展示「总数（赠送X 付费Y）」，为0时仅展示「0」
      const refColIdx = [...thTr.children].findIndex(th => th.textContent.trim() === '退款张数');
      if (refColIdx >= 0 && tr.children[refColIdx]) {
        const refTd = tr.children[refColIdx];
        const rawNum = Number((refTd.textContent || '').trim().split('（')[0]);
        if (Number.isFinite(rawNum) && rawNum > 0) {
          const bOrders = typeof ORDERS !== 'undefined' ? ORDERS.filter(o => o.batch === batchNo) : [];
          let giftCnt = 0, paidCnt = 0;
          bOrders.forEach(o => {
            (o.items || []).forEach(it => {
              if (it.st === '已退款') {
                if (it.free) giftCnt++;
                else paidCnt++;
              }
            });
          });
          if (giftCnt + paidCnt === 0) paidCnt = rawNum;
          const totalRef = giftCnt + paidCnt;
          refTd.textContent = `${totalRef}（赠送${giftCnt} 付费${paidCnt}）`;
          refTd.style.whiteSpace = 'nowrap';
        }
      }
    });

    const emptyOld = tb.querySelector('.p2-empty-row');
    if (emptyOld) emptyOld.remove();
    if ((cur.d1 || cur.d2) && visibleCount === 0) {
      const tr = document.createElement('tr');
      tr.className = 'p2-empty-row';
      tr.innerHTML = `<td colspan="${thTr.children.length}" style="text-align:center;padding:32px 12px;color:#86909c">暂无对应数据</td>`;
      tb.appendChild(tr);
    }
  }

  function enhanceOrderDetailRefundCol() {
    if (typeof CD_B === 'undefined' || !CD_B) return;
    const ths = [...document.querySelectorAll('#cd-th th')];
    const refIdx = ths.findIndex(th => th.textContent.trim() === '退款张数');
    if (refIdx < 0) return;
    const batchOrders = typeof ORDERS !== 'undefined' ? ORDERS.filter(o => o.batch === CD_B) : [];
    const rows = [...document.querySelectorAll('#cd-tb tr')];
    rows.forEach((tr, rowIdx) => {
      const tds = [...tr.children];
      if (!tds[refIdx]) return;
      const num = Number((tds[refIdx].textContent || '').trim());
      if (!Number.isFinite(num) || num <= 0) return;
      const stuName = (tds[4]?.textContent || '').trim();
      const matched = batchOrders.find(o => o.stu === stuName) || batchOrders[rowIdx];
      let giftCnt = 0, paidCnt = num;
      if (matched && Array.isArray(matched.items)) {
        const rfs = matched.items.filter(x => x.st === '已退款');
        if (rfs.length) {
          giftCnt = rfs.filter(x => x.free).length;
          paidCnt = rfs.length - giftCnt;
        }
      }
      tds[refIdx].textContent = `${num}（赠送${giftCnt} 付费${paidCnt}）`;
      tds[refIdx].style.whiteSpace = 'nowrap';
    });
  }

  function hook() {
    if (typeof window.cfQuery === 'function' && !window.cfQuery.__p2Patched) {
      const origQ = window.cfQuery;
      const wrappedQ = function () {
        const tab = typeof ST !== 'undefined' ? ST.tab : '';
        if (draftState[tab]) {
          const d = draftState[tab];
          if (d.d1 && d.d2 && d.d1 > d.d2) {
            if (typeof toast === 'function') toast('开始日期不能晚于结束日期');
            return;
          }
          appliedState[tab] = { ...d };
        }
        return origQ.apply(this, arguments);
      };
      wrappedQ.__p2Patched = true;
      window.cfQuery = wrappedQ;
    }
    if (typeof window.cfReset === 'function' && !window.cfReset.__p2Patched) {
      const origR = window.cfReset;
      const wrappedR = function () {
        const tab = typeof ST !== 'undefined' ? ST.tab : '';
        if (draftState[tab]) {
          draftState[tab] = { type: DEFAULT_TYPE[tab], d1: '', d2: '' };
          appliedState[tab] = { type: DEFAULT_TYPE[tab], d1: '', d2: '' };
        }
        return origR.apply(this, arguments);
      };
      wrappedR.__p2Patched = true;
      window.cfReset = wrappedR;
    }
    if (typeof window.renderStat === 'function' && !window.renderStat.__p2Patched) {
      const orig = window.renderStat;
      const wrapped = function () {
        const res = orig.apply(this, arguments);
        try { enhanceBatchTable(); } catch {}
        return res;
      };
      wrapped.__p2Patched = true;
      window.renderStat = wrapped;
    }
    if (typeof window.renderCd === 'function' && !window.renderCd.__p2Patched) {
      const origCd = window.renderCd;
      const wrappedCd = function () {
        const res = origCd.apply(this, arguments);
        try { enhanceOrderDetailRefundCol(); } catch {}
        return res;
      };
      wrappedCd.__p2Patched = true;
      window.renderCd = wrappedCd;
    }
    if (typeof ST !== 'undefined' && document.getElementById('page-stat')?.classList.contains('show')) {
      try { enhanceBatchTable(); } catch {}
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(hook, 40), { once: true });
  } else {
    setTimeout(hook, 40);
  }
})();

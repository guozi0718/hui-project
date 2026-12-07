/* 第二期专属增量补丁（仅作用于 admin-trade#stat 办理统计）：
 * 1. 已发货增「确认下单时间」列（发货时间前），已收货增「确认下单时间」「发货时间」列（收货时间前）
 * 2. 生产中 / 已发货 / 已收货增加盘点对账时间筛选（支持按流转节点时间段筛选）
 * 3. 生产中 / 已发货 / 已收货订单详情弹窗「退款张数」列改为「总数（赠送X，付费Y）」拆解格式
 */
(() => {
  'use strict';

  const patchState = {
    making: { type: 'prodAt', d1: '', d2: '' },
    shipped: { type: 'shipAt', d1: '', d2: '' },
    recv: { type: 'arrAt', d1: '', d2: '' },
  };

  function batchTimes(batchNo) {
    if (typeof ORDERS === 'undefined') return { prodAt: '', shipAt: '', arrAt: '' };
    const os = ORDERS.filter(o => o.batch === batchNo);
    const pick = (k, first) => {
      const vals = os.map(o => o[k] ? (typeof fullTs === 'function' ? fullTs(o[k], o.no) : String(o[k])) : '').filter(Boolean).sort();
      return vals.length ? (first ? vals[0] : vals[vals.length - 1]) : '—';
    };
    return { prodAt: pick('prodAt', true), shipAt: pick('shipAt', false), arrAt: pick('arrAt', false) };
  }

  function ensureTimeFilterBar() {
    const cfForm = document.getElementById('cf-form');
    if (!cfForm) return;
    let bar = document.getElementById('p2-st-timebar');
    const tab = typeof ST !== 'undefined' ? ST.tab : '';
    const isBatch = tab === 'making' || tab === 'shipped' || tab === 'recv';
    if (!isBatch) {
      if (bar) bar.style.display = 'none';
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'p2-st-timebar';
      bar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 16px 10px;border-top:1px dashed #eef0f4;background:#fafbfd;font-size:12.5px;color:#4e5969';
      cfForm.insertAdjacentElement('afterend', bar);
    }
    bar.style.display = 'flex';
    const cur = patchState[tab];
    const typeOpts = tab === 'making'
      ? [['prodAt', '按确认下单时间']]
      : tab === 'shipped'
        ? [['shipAt', '按发货时间'], ['prodAt', '按确认下单时间']]
        : [['arrAt', '按收货时间'], ['shipAt', '按发货时间'], ['prodAt', '按确认下单时间']];

    bar.innerHTML =
      '<span style="font-weight:500;color:#1f2329">盘点时间筛选：</span>' +
      '<select id="p2-st-tt" style="height:28px;border:1px solid #dcdfe6;border-radius:6px;padding:0 8px;font-size:12px;background:#fff">' +
      typeOpts.map(([v, t]) => `<option value="${v}" ${cur.type === v ? 'selected' : ''}>${t}</option>`).join('') +
      '</select>' +
      '<input id="p2-st-d1" type="date" value="' + cur.d1 + '" style="height:28px;border:1px solid #dcdfe6;border-radius:6px;padding:0 8px;font-size:12px;background:#fff">' +
      '<span>至</span>' +
      '<input id="p2-st-d2" type="date" value="' + cur.d2 + '" style="height:28px;border:1px solid #dcdfe6;border-radius:6px;padding:0 8px;font-size:12px;background:#fff">' +
      '<button type="button" id="p2-st-apply" style="height:28px;padding:0 12px;border:1px solid #01a239;border-radius:6px;background:#01a239;color:#fff;font-size:12px;cursor:pointer">筛选</button>' +
      '<button type="button" id="p2-st-clear" style="height:28px;padding:0 10px;border:1px solid #dcdfe6;border-radius:6px;background:#fff;color:#4e5969;font-size:12px;cursor:pointer">清空时间</button>';

    bar.querySelector('#p2-st-tt').onchange = e => { cur.type = e.target.value; };
    bar.querySelector('#p2-st-d1').onchange = e => { cur.d1 = e.target.value; };
    bar.querySelector('#p2-st-d2').onchange = e => { cur.d2 = e.target.value; };
    bar.querySelector('#p2-st-apply').onclick = () => { if (typeof renderStat === 'function') renderStat(); };
    bar.querySelector('#p2-st-clear').onclick = () => { cur.d1 = ''; cur.d2 = ''; if (typeof renderStat === 'function') renderStat(); };
  }

  function enhanceBatchTable() {
    const tab = typeof ST !== 'undefined' ? ST.tab : '';
    const isBatch = tab === 'making' || tab === 'shipped' || tab === 'recv';
    ensureTimeFilterBar();
    if (!isBatch) return;

    const thTr = document.querySelector('#st-th tr');
    const tb = document.getElementById('st-tb');
    if (!thTr || !tb) return;

    // 1. 表头补齐：已发货在发货时间前增确认下单时间；已收货在收货时间前增确认下单时间、发货时间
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

    // 2. 数据行补齐对应时间列 + 按盘点时间筛选过滤
    const cur = patchState[tab];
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
      tds[refIdx].textContent = `${num}（赠送${giftCnt}，付费${paidCnt}）`;
      tds[refIdx].style.whiteSpace = 'nowrap';
    });
  }

  function hook() {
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

/* 第二期新增二级页面：智能校徽 → 批次订单（置于「办理统计」下方，仅第二期原型启用）
 * 核心业务规则：
 * 1. 全量批次订单一屏总览（只要生成有效办理订单即展示：未确认下单前按学校归集为待确认/待生产行、订单编号显示「—」；确认下单后按 18 位 FH 批次编号一行流转生产中/已发货/已收货）。
 * 2. 列表字段：订单编号、状态、学校名称、年级/班级、办理人数、办理张数、赠送张数、付费张数、人均张数、操作（明细导出、详情）。
 * 3. 双通道取消/退款计数规则：
 *    - 家长在未确认下单前取消：自动剔除数据计数（不计入办理人数、办理张数、赠送张数、付费张数、人均张数）；
 *    - 运营后台在收货前取消/退款：不剔除数据计数（仍保留计入办理人数、办理张数、赠送张数、付费张数、人均张数，详情中保留展示并标注运营取消）。
 * 4. 操作列：
 *    - 明细导出：仅确认下单后（生产中 / 已发货 / 已收货）可点击，逻辑同办理统计明细导出（首次自动取学校账号校徽活动配置最新编号规则生成 .zip，下载取原包，重生成取最新规则）；未确认下单前（待确认 / 待生产）置灰不可点；
 *    - 详情：查看该批次/待成批记录下每个家长每次下单的具体信息（含家长、打码手机号查看留痕、年级、班级、学生、证件照水印查看留痕、款式、张数、实付金额、状态及 EPC/二维码）。
 */
(() => {
  'use strict';

  const BO_TABS = [
    ['', '全部'],
    ['待确认', '待确认'],
    ['待生产', '待生产'],
    ['生产中', '生产中'],
    ['已发货', '已发货'],
    ['已收货', '已收货'],
  ];

  const boDef = () => ({ st: '', r1: '', r2: '', r3: '', sc: '', g: '', c: '', bq: '', mode: '', ag: '', d1: '', d2: '' });
  let BO = boDef();
  let BOD = boDef();

  const bodDef = () => ({ g: '', c: '', stu: '', pa: '', d1: '', d2: '' });
  let CUR_ROW_KEY = '';
  let DETAIL_A = bodDef();
  let DETAIL_D = bodDef();
  let DETAIL_TEL = new Set();
  let DETAIL_TRK = false;

  /* 判定是否为「家长在未确认下单前取消」（自动剔除计数） */
  function isParentPreConfirmCancelled(o) {
    if (!o) return true;
    if (o.status === '待支付') return true;
    if (o.cancelType === '支付超时自动取消') return true;
    if (!o.batch) {
      if (o.cancelType === '家长自主取消') return true;
      if ((o.flow || []).some(f => /家长自主取消/.test(String(f[2] || '') + String(f[1] || '')))) return true;
      if (typeof REFUNDS !== 'undefined' && (o.refunds || []).length) {
        const allParentRf = o.items && o.items.length && o.items.every(it => {
          if (it.st !== '已退款' && !it.rf) return false;
          const rf = REFUNDS.find(r => r.no === it.rf);
          return rf && rf.type === '家长取消全额';
        });
        if (allParentRf) return true;
      }
    }
    return false;
  }

  /* 判定是否为「运营后台（或代理商后台）在收货前取消/退款」（不剔除数据计数） */
  function isOpsPreReceiptCancelledOrder(o) {
    if (!o || isParentPreConfirmCancelled(o)) return false;
    if (o.status === '已取消') return true;
    const refundedCnt = (o.items || []).filter(it => it.st === '已退款' || !!it.rf).length;
    return refundedCnt > 0;
  }

  /* 解析单笔已生成有效订单所属的批次订单行键与状态 */
  function resolveOrderGroup(o) {
    if (!o || isParentPreConfirmCancelled(o)) return null;
    if (o.batch) {
      return { kind: 'batch', batchNo: o.batch, sc: o.sc };
    }
    // 未确认下单前（无 batch）
    if (o.status === '待确认') return { kind: 'pre', st: '待确认', sc: o.sc };
    if (o.status === '待生产') return { kind: 'pre', st: '待生产', sc: o.sc };
    // 未确认下单前由运营后台取消（如运管代取消 / 运管全额退款关单）：保留在取消前阶段，不剔除数据计数
    if (o.status === '已取消') {
      const hadReviewPass = (o.flow || []).some(f => f[1] === '审核通过');
      const stage = o.preConfirmStage || (hadReviewPass || o.paid > 0 ? '待生产' : '待确认');
      return { kind: 'pre', st: stage, sc: o.sc };
    }
    return null;
  }

  /* 为未确认下单前（待确认 / 待生产）补充多年级、多班级演示订单 + 家长取消（剔除计数）与运营取消（不剔除计数）对照种子 */
  function seedPreConfirmDemoOrders() {
    if (typeof ORDERS === 'undefined' || ORDERS.__boPreSeeded) return;
    ORDERS.__boPreSeeded = true;

    const extras = [
      // 待确认多班级有效单
      {
        no: 'SS2026080911203401', sc: '市实验一小', stu: '周思琪', cls: '一(2)班', parent: '周建华',
        claim: '已认领', src: '名册带出', style: '女生款', qty: 2, needPhoto: true, photo: 'PH-SY01-3401', vec: 'VF-SY01-GIRL-v3',
        unit: 1500, total: 3000, disc: 1500, due: 1500, paid: 1500, payNo: 'PM2026080911203401',
        payAt: typeof agoMD === 'function' ? agoMD(1, '10:15') : '12-08 10:15',
        deadline: typeof agoMD === 'function' ? agoMD(1, '10:45') : '12-08 10:45',
        status: '待确认',
        items: [
          { bg: '2026991000000000101', free: true, unit: 1500, epc: '', st: '随主单推进', vAt: '', rf: '' },
          { bg: '2026991000000000102', free: false, unit: 1500, epc: '', st: '随主单推进', vAt: '', rf: '' },
        ],
        refunds: [],
        flow: [[typeof agoMD === 'function' ? agoMD(1, '10:15') : '12-08 10:15', '支付成功', '实付 ¥15.00', ''], [typeof agoMD === 'function' ? agoMD(1, '10:12') : '12-08 10:12', '提交办理', '', '']],
      },
      // 未确认下单前 · 运营后台取消种子（不剔除数据计数）
      {
        no: 'SS2026080911203402', sc: '市实验一小', stu: '谢博涵', cls: '三(2)班', parent: '谢志远',
        claim: '已认领', src: '名册带出', style: '男生款', qty: 1, needPhoto: true, photo: 'PH-SY01-3402', vec: 'VF-SY01-BOY-v3',
        unit: 1500, total: 1500, disc: 1500, due: 0, paid: 0, payNo: '', payAt: '', deadline: '',
        status: '已取消', preConfirmStage: '待确认', cancelType: '运管代取消',
        cancelAt: typeof agoMD === 'function' ? agoMD(1, '11:20') : '12-08 11:20',
        items: [
          { bg: '2026991000000000201', free: true, unit: 1500, epc: '', st: '随主单推进', vAt: '', rf: '' },
        ],
        refunds: [],
        flow: [
          [typeof agoMD === 'function' ? agoMD(1, '11:20') : '12-08 11:20', '已取消', '运管代取消（无实付金额，无需退款）', 'gray'],
          [typeof agoMD === 'function' ? agoMD(1, '09:40') : '12-08 09:40', '提交办理', '首张免费，无需支付', ''],
        ],
      },
      // 未确认下单前 · 家长自主取消种子（自动剔除数据计数，不计入列表统计）
      {
        no: 'SS2026080911203403', sc: '市实验一小', stu: '袁思齐', cls: '四(1)班', parent: '袁海涛',
        claim: '已认领', src: '名册带出', style: '男生款', qty: 1, needPhoto: true, photo: 'PH-SY01-3403', vec: 'VF-SY01-BOY-v3',
        unit: 1500, total: 1500, disc: 1500, due: 0, paid: 0, payNo: '', payAt: '', deadline: '',
        status: '已取消', preConfirmStage: '待生产', cancelType: '家长自主取消',
        cancelAt: typeof agoMD === 'function' ? agoMD(2, '16:10') : '12-07 16:10',
        items: [
          { bg: '2026991000000000301', free: true, unit: 1500, epc: '', st: '已退款', vAt: '', rf: '' },
        ],
        refunds: [],
        flow: [
          [typeof agoMD === 'function' ? agoMD(2, '16:10') : '12-07 16:10', '已取消', '家长自主取消（提交生产前）', 'gray'],
          [typeof agoMD === 'function' ? agoMD(2, '15:00') : '12-07 15:00', '提交办理', '首张免费，无需支付', ''],
        ],
      },
      // 城南外国语 待生产 补充多年级订单
      {
        no: 'SS2026080911203404', sc: '城南外国语', stu: '陆晨曦', cls: '二(2)班', parent: '陆明远',
        claim: '已认领', src: '名册带出', style: '女生款', qty: 2, needPhoto: true, photo: 'PH-CN02-3404', vec: 'VF-CN02-GIRL-v2',
        unit: 1500, total: 3000, disc: 1500, due: 1500, paid: 1500, payNo: 'PM2026080911203404',
        payAt: typeof agoMD === 'function' ? agoMD(2, '14:22') : '12-07 14:22',
        deadline: typeof agoMD === 'function' ? agoMD(2, '14:52') : '12-07 14:52',
        status: '待生产',
        items: [
          { bg: '2026991000000000401', free: true, unit: 1500, epc: '', st: '随主单推进', vAt: '', rf: '' },
          { bg: '2026991000000000402', free: false, unit: 1500, epc: '', st: '随主单推进', vAt: '', rf: '' },
        ],
        refunds: [],
        flow: [[typeof agoMD === 'function' ? agoMD(2, '14:22') : '12-07 14:22', '支付成功', '实付 ¥15.00', ''], [typeof agoMD === 'function' ? agoMD(2, '14:18') : '12-07 14:18', '提交办理', '', '']],
      },
    ];
    extras.forEach(ex => {
      if (!ORDERS.some(o => o.no === ex.no)) ORDERS.push(ex);
    });
  }

  const STATUS_RANK = { '待确认': 1, '待生产': 2, '生产中': 3, '已发货': 4, '已收货': 5 };
  const STATUS_TAG_CLS = { '待确认': 'tag-warn', '待生产': 'tag-blue', '生产中': 'tag-purple', '已发货': 'tag-cyan', '已收货': 'tag-on' };

  function statusTagHtml(st) {
    const tone = STATUS_TAG_CLS[st] || 'gray';
    return `<span class="tag ${tone}">${st}</span>`;
  }

  function orderCreateTs(o) {
    if (!o) return '';
    const fl = o.flow || [];
    const raw = fl.length ? fl[fl.length - 1][0] : (o.payAt || o.prodAt || '');
    return typeof fullTs === 'function' ? fullTs(raw, o.no) : String(raw || '');
  }

  /* 聚合全部批次订单记录（按过滤条件 f 计算；年级/班级筛选同步收窄行内订单计数与年级/班级列文案） */
  function buildAllBatchOrderRows(f) {
    if (typeof ORDERS === 'undefined' || typeof SCHOOLS === 'undefined') return [];
    const groups = new Map();

    // 1) 先收集所有已成批订单（按 batch 聚合状态）
    const batchMap = {};
    ORDERS.forEach(o => {
      if (o.batch) (batchMap[o.batch] = batchMap[o.batch] || []).push(o);
    });
    Object.keys(batchMap).forEach(b => {
      const os = batchMap[b];
      const stageKey = typeof stStage === 'function' ? stStage(os) : 'making';
      const st = { making: '生产中', shipped: '已发货', recv: '已收货' }[stageKey] || '生产中';
      const sc = os[0].sc;
      const prodTimes = os.map(o => o.prodAt ? (typeof fullTs === 'function' ? fullTs(o.prodAt, o.no) : o.prodAt) : '').filter(Boolean).sort();
      groups.set('B:' + b, {
        key: 'B:' + b,
        isBatch: true,
        orderNo: b,
        st,
        sc,
        s: typeof stSchool === 'function' ? stSchool(sc) : { name: sc, region: ['', '', ''], grades: [] },
        time: prodTimes[0] || orderCreateTs(os[0]),
        orders: os.filter(o => !isParentPreConfirmCancelled(o)),
      });
    });

    // 2) 再收集未确认下单前的有效订单（家长未确认前取消自动剔除；运营后台取消保留计数）
    ORDERS.forEach(o => {
      if (o.batch) return;
      const g = resolveOrderGroup(o);
      if (!g || g.kind !== 'pre') return;
      const key = `P:${g.st}:${g.sc}`;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          isBatch: false,
          orderNo: '',
          st: g.st,
          sc: g.sc,
          s: typeof stSchool === 'function' ? stSchool(g.sc) : { name: g.sc, region: ['', '', ''], grades: [] },
          time: '',
          orders: [],
        });
      }
      groups.get(key).orders.push(o);
    });

    // 更新未成批行的最新下单时间
    groups.forEach(grp => {
      if (!grp.isBatch) {
        const ts = grp.orders.map(orderCreateTs).filter(Boolean).sort();
        grp.time = ts[ts.length - 1] || '';
      }
    });

    const gIdx = f.g === '' || f.g == null ? -1 : +f.g;
    const clsVal = f.c || '';

    const out = [];
    groups.forEach(grp => {
      if (!grp.orders.length) return;
      if (typeof suSchHit === 'function' && !suSchHit(grp.s, f)) return;
      if (f.bq) {
        if (!grp.orderNo || !grp.orderNo.toUpperCase().includes(f.bq.toUpperCase())) return;
      }
      if (f.d1 || f.d2) {
        const day = String(grp.time || '').slice(0, 10);
        if ((f.d1 && (!day || day < f.d1)) || (f.d2 && (!day || day > f.d2))) return;
      }

      // 按所选年级/班级过滤行内订单（运营取消不剔除；家长未确认前取消已在上面剔除）
      const scopedOrders = grp.orders.filter(o => {
        if (gIdx >= 0 && (typeof gradeOf === 'function' ? gradeOf(o.cls) : -1) !== gIdx) return false;
        if (clsVal && o.cls !== clsVal) return false;
        return true;
      });
      if (!scopedOrders.length) return;

      const items = scopedOrders.flatMap(o => o.items || []);
      const stus = new Set(scopedOrders.map(o => o.stu)).size;
      const cards = items.length;
      const free = items.filter(x => x.free).length;
      const paid = items.filter(x => !x.free).length;
      const avg = stus ? String(+(cards / stus).toFixed(2)) : '0';
      const opsCancelCnt = scopedOrders.filter(isOpsPreReceiptCancelledOrder).length;
      const scopeLabel = clsVal
        ? clsVal
        : (gIdx >= 0 && typeof SC_GRADES !== 'undefined' ? `${SC_GRADES[gIdx]}年级` : '全部');

      out.push({
        key: grp.key,
        isBatch: grp.isBatch,
        orderNo: grp.orderNo,
        st: grp.st,
        sc: grp.sc,
        s: grp.s,
        time: grp.time,
        scope: scopeLabel,
        orders: scopedOrders,
        allOrders: grp.orders,
        stus,
        cards,
        free,
        paid,
        avg,
        opsCancelCnt,
      });
    });

    // 排序：最新时间倒序，同时间按状态阶段顺序
    out.sort((a, b) => (b.time || '').localeCompare(a.time || '') || (STATUS_RANK[a.st] - STATUS_RANK[b.st]));
    return out;
  }

  function boRows() {
    const all = buildAllBatchOrderRows(BO);
    return BO.st ? all.filter(r => r.st === BO.st) : all;
  }

  function syncBoDateBounds() {
    const d1 = document.getElementById('bo-d1'), d2 = document.getElementById('bo-d2');
    if (d1 && d2) {
      if (d1.value) d2.dataset.dtpMin = d1.value; else delete d2.dataset.dtpMin;
      if (d2.value) d1.dataset.dtpMax = d2.value; else delete d1.dataset.dtpMax;
    }
    const md1 = document.getElementById('mbod-d1'), md2 = document.getElementById('mbod-d2');
    if (md1 && md2) {
      if (md1.value) md2.dataset.dtpMin = md1.value; else delete md2.dataset.dtpMin;
      if (md2.value) md1.dataset.dtpMax = md2.value; else delete md1.dataset.dtpMax;
    }
  }

  function boForm() {
    if (!document.getElementById('bo-form')) return;
    const o = (id, vals, v, dis, phText = '请选择') => {
      const el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = `<option value="">${phText}</option>` + vals.map(x => `<option value="${x[0]}"${x[0] === v ? ' selected' : ''}>${x[1]}</option>`).join('');
      el.value = v;
      el.disabled = !!dis;
      el.classList.toggle('ph', !v);
    };
    const p = a => a.map(x => [x, x]);
    const uniq = typeof stUniq === 'function' ? stUniq : a => [...new Set(a)];
    o('bo-r1', p(uniq(SCHOOLS.map(s => s.region[0]))), BOD.r1);
    o('bo-r2', p(uniq(SCHOOLS.filter(s => !BOD.r1 || s.region[0] === BOD.r1).map(s => s.region[1]))), BOD.r2, !BOD.r1);
    o('bo-r3', p(uniq(SCHOOLS.filter(s => (!BOD.r1 || s.region[0] === BOD.r1) && (!BOD.r2 || s.region[1] === BOD.r2)).map(s => s.region[2]))), BOD.r3, !BOD.r2);
    const s = BOD.sc && typeof stSchool === 'function' ? stSchool(BOD.sc) : null;
    o('bo-g', s ? SC_GRADES.map((g, i) => [String(i), g + '年级']).filter((_, i) => s.grades[i]) : [], BOD.g, !s);
    o('bo-c', s && BOD.g !== '' && typeof suClasses === 'function' ? suClasses(s, +BOD.g).map(c => [c.cls, c.cls]) : [], BOD.c, !s || BOD.g === '');
    o('bo-st', p(['待确认', '待生产', '生产中', '已发货', '已收货']), BOD.st, false, '全部状态');
    o('bo-mode', p(['直营', '代理']), BOD.mode);
    const agIn = document.getElementById('bo-ag-in');
    if (agIn) agIn.disabled = BOD.mode === '直营';
  }

  function boScFit() {
    if (BOD.sc && typeof suSchHit === 'function' && !suSchHit(stSchool(BOD.sc), Object.assign({}, BOD, { sc: '' }))) {
      BOD.sc = ''; BOD.g = ''; BOD.c = '';
      if (typeof cbClear === 'function') cbClear('bo-sc');
    }
  }

  window.boForm = boForm;
  window.boGrade = function (v) { BOD.g = v; BOD.c = ''; boForm(); };
  window.boClass = function (v) { BOD.c = v; boForm(); };
  window.boStatus = function (v) { BOD.st = v; };
  window.boDate = function (idx, v) { BOD['d' + idx] = v; syncBoDateBounds(); };
  window.bodClass = function (v) { DETAIL_D.c = v; };

  window.boRegion = function (lv, v) {
    if (lv === 1) { BOD.r1 = v; BOD.r2 = ''; BOD.r3 = ''; }
    else if (lv === 2) { BOD.r2 = v; BOD.r3 = ''; }
    else BOD.r3 = v;
    boScFit(); boForm();
  };

  window.boMode = function (v) {
    BOD.mode = v;
    if (v === '直营' && BOD.ag) { BOD.ag = ''; if (typeof cbClear === 'function') cbClear('bo-ag'); }
    boScFit(); boForm();
  };

  window.boTab = function (st) {
    BO.st = st; BOD.st = st;
    const stSel = document.getElementById('bo-st');
    if (stSel) { stSel.value = st; stSel.classList.toggle('ph', !st); }
    if (typeof PG !== 'undefined' && PG.bo) PG.bo.page = 1;
    renderBatchOrders();
  };

  window.boQuery = function () {
    const d1 = document.getElementById('bo-d1')?.value || '';
    const d2 = document.getElementById('bo-d2')?.value || '';
    if (d1 && d2 && d1 > d2) { if (typeof toast === 'function') toast('开始日期不能晚于结束日期'); return; }
    BOD.d1 = d1; BOD.d2 = d2;
    BOD.bq = (document.getElementById('bo-bq')?.value || '').trim().toUpperCase();
    if (typeof cbClose === 'function') { cbClose('bo-sc'); cbClose('bo-ag'); }
    BO = Object.assign({}, BOD);
    if (typeof PG !== 'undefined' && PG.bo) PG.bo.page = 1;
    renderBatchOrders();
  };

  window.boReset = function () {
    BO = boDef(); BOD = boDef();
    if (typeof cbClear === 'function') { cbClear('bo-sc'); cbClear('bo-ag'); }
    if (typeof setVal === 'function') {
      setVal('bo-bq', ''); setVal('bo-d1', ''); setVal('bo-d2', '');
    }
    syncBoDateBounds();
    if (typeof PG !== 'undefined' && PG.bo) PG.bo.page = 1;
    renderBatchOrders();
  };

  window.renderBatchOrders = function () {
    const sec = document.getElementById('page-batchOrders');
    if (!sec) return;
    boForm();

    const rows = boRows();
    const sumStus = rows.reduce((a, r) => a + r.stus, 0);
    const sumCards = rows.reduce((a, r) => a + r.cards, 0);
    const sumFree = rows.reduce((a, r) => a + r.free, 0);
    const sumPaid = rows.reduce((a, r) => a + r.paid, 0);
    const sumAvg = sumStus ? String(+(sumCards / sumStus).toFixed(2)) : '0';

    const sumEl = document.getElementById('bo-sum');
    if (sumEl) {
      sumEl.innerHTML =
        `<span>汇总统计</span>` +
        `<span>批次/记录数：${rows.length}</span>` +
        `<span>办理人数：${sumStus}</span>` +
        `<span>办理张数：${sumCards}</span>` +
        `<span>赠送张数：${sumFree}</span>` +
        `<span>付费张数：${sumPaid}</span>` +
        `<span>人均张数：${sumAvg}</span>`;
    }

    const page = typeof pgSlice === 'function' ? pgSlice('bo', rows, '条记录') : rows;
    const R = v => `<td class="amt"><span style="font-variant-numeric:tabular-nums">${v}</span></td>`;
    const scTd = s => (typeof scCell === 'function' && typeof modeTag === 'function') ? scCell(s.name, modeTag(s.name)) : `<td>${s.name}</td>`;
    const canExport = typeof opCan === 'function' ? opCan('stExport') : true;

    const tb = document.getElementById('bo-tb');
    if (!tb) return;
    tb.innerHTML = rows.length
      ? page.map(r => {
          const noHtml = r.isBatch
            ? `<span class="mono">${r.orderNo}</span>${typeof cp === 'function' ? cp(r.orderNo) : ''}`
            : `<span style="color:#9AA3B2" title="尚未确认下单生成正式批次号">—</span>`;
          const expBtn = !canExport
            ? ''
            : r.isBatch
              ? `<button class="act" onclick="openPkg('${r.orderNo}')">明细导出</button>`
              : `<button class="act bo-act-dis" disabled title="待确认下单生成正式批次后可导出制作明细">明细导出</button>`;
          const detailBtn = `<button class="act" onclick="openBatchOrderDetail('${r.key}')">详情</button>`;
          return `<tr>` +
            `<td style="white-space:nowrap">${noHtml}</td>` +
            `<td style="white-space:nowrap">${statusTagHtml(r.st)}</td>` +
            scTd(r.s) +
            `<td style="white-space:nowrap">${r.scope}</td>` +
            R(r.stus) +
            R(r.cards) +
            R(r.free) +
            R(r.paid) +
            R(r.avg) +
            `<td style="white-space:nowrap">${expBtn}${detailBtn}</td>` +
          `</tr>`;
        }).join('')
      : `<tr><td colspan="10" class="empty">暂无符合条件的批次订单</td></tr>`;
  };

  /* ---------- 批次订单《详情》弹窗：查看每个家长每次下单的具体信息 ---------- */
  function findRowByKey(key) {
    const all = buildAllBatchOrderRows(boDef());
    return all.find(r => r.key === key) || null;
  }

  function renderDetailShipBar(grp) {
    const el = document.getElementById('mbod-ship');
    if (!el) return;
    if (!grp || !grp.isBatch || typeof SHIPMENTS === 'undefined') {
      el.style.display = 'none'; el.innerHTML = ''; DETAIL_TRK = false; return;
    }
    const so = grp.allOrders.find(o => o.shipNo);
    const sh = so && SHIPMENTS[so.shipNo];
    if (!sh) {
      el.style.display = 'none'; el.innerHTML = ''; DETAIL_TRK = false; return;
    }
    const at = grp.allOrders.map(o => o.shipAt ? fullTs(o.shipAt, o.no) : '').filter(Boolean).sort().pop() || '—';
    el.style.display = '';
    el.innerHTML =
      `<span><span class="k">承运商</span>${sh.carrier}</span>` +
      `<span><span class="k">物流单号</span><span class="mono">${sh.tn}</span>${typeof cp === 'function' ? cp(sh.tn) : ''}</span>` +
      `<span><span class="k">发货时间</span><span style="font-variant-numeric:tabular-nums">${at}</span></span>` +
      `<span><span class="k">物流状态</span>${typeof tag === 'function' ? tag(sh.st, T_SHIP) : sh.st}</span>` +
      `<button class="act cd-trk-btn" onclick="boToggleTrk()">${DETAIL_TRK ? '收起物流' : '查看物流'}</button>` +
      (DETAIL_TRK
        ? `<div class="cd-trk-pop" role="dialog" aria-label="物流轨迹"><div class="hd">物流轨迹<i onclick="boToggleTrk(false)" title="关闭">×</i></div><div class="tl">` +
          sh.tracks.map(tk => `<div class="tl-item ${(typeof T_TRACK !== 'undefined' && T_TRACK[tk[1]]) || ''}"><div class="t1">${tk[1]}<span class="ts">${typeof flowTs === 'function' ? flowTs(tk[0]) : tk[0]}</span></div><div class="t2">${tk[2]}${tk[3] ? ' · ' + tk[3] : ''}</div></div>`).join('') +
          `</div></div>`
        : '');
  }

  window.boToggleTrk = function (force) {
    DETAIL_TRK = typeof force === 'boolean' ? force : !DETAIL_TRK;
    renderDetailShipBar(findRowByKey(CUR_ROW_KEY));
  };

  function bodForm(grp) {
    if (!grp) return;
    const s = grp.s;
    const o = (id, allLabel, vals, v, dis) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = `<option value="">${allLabel}</option>` + vals.map(x => `<option value="${x[0]}"${x[0] === v ? ' selected' : ''}>${x[1]}</option>`).join('');
      el.value = v;
      el.disabled = !!dis;
    };
    o('mbod-g', '全部年级', SC_GRADES.map((g, i) => [String(i), g + '年级']).filter((_, i) => suClasses(s, i).length), DETAIL_D.g);
    o('mbod-c', '全部班级', DETAIL_D.g === '' ? [] : suClasses(s, +DETAIL_D.g).map(c => [c.cls, sdClsNo(c.cls)]), DETAIL_D.c, DETAIL_D.g === '');
  }

  window.bodGrade = function (v) {
    DETAIL_D.g = v; DETAIL_D.c = '';
    bodForm(findRowByKey(CUR_ROW_KEY));
  };

  window.bodQuery = function () {
    const d1 = document.getElementById('mbod-d1')?.value || '';
    const d2 = document.getElementById('mbod-d2')?.value || '';
    if (d1 && d2 && d1 > d2) { if (typeof toast === 'function') toast('开始日期不能晚于结束日期'); return; }
    DETAIL_D.stu = (document.getElementById('mbod-stu')?.value || '').trim();
    DETAIL_D.pa = (document.getElementById('mbod-pa')?.value || '').trim();
    DETAIL_D.d1 = d1; DETAIL_D.d2 = d2;
    DETAIL_A = Object.assign({}, DETAIL_D);
    if (typeof PG !== 'undefined' && PG.bod) PG.bod.page = 1;
    renderBod();
  };

  window.bodReset = function () {
    DETAIL_A = bodDef(); DETAIL_D = bodDef();
    if (typeof setVal === 'function') {
      setVal('mbod-stu', ''); setVal('mbod-pa', ''); setVal('mbod-d1', ''); setVal('mbod-d2', '');
    }
    syncBoDateBounds();
    bodForm(findRowByKey(CUR_ROW_KEY));
    if (typeof PG !== 'undefined' && PG.bod) PG.bod.page = 1;
    renderBod();
  };

  window.bodTel = function (no) {
    if (DETAIL_TEL.has(no)) DETAIL_TEL.delete(no);
    else {
      const o = ORDERS.find(x => x.no === no);
      DETAIL_TEL.add(no);
      if (o && typeof viewOnce === 'function' && viewOnce('bod-tel:' + no) && typeof addLog === 'function') {
        addLog('查看手机号', no, `家长 ${o.parent} · 学生 ${o.stu} · ${o.cls} · 批次订单详情`);
      }
    }
    renderBod();
  };

  function bodTelCell(r) {
    const on = DETAIL_TEL.has(r.no);
    const shown = on ? r.tel : (typeof telMask === 'function' ? telMask(r.tel) : (r.tel.slice(0, 3) + '****' + r.tel.slice(7)));
    return `<span style="font-variant-numeric:tabular-nums">${shown}</span>` +
      `<button class="tel-eye" onclick="bodTel('${r.no}')" title="${on ? '隐藏手机号' : '查看手机号'}" aria-label="${on ? '隐藏' : '查看'}${r.o.parent}的手机号">` +
      (on
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.9 3.8M6.6 6.6C3.9 8.3 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M2 2l20 20"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>') +
      `</button>`;
  }

  function orderStatusCellHtml(o, grpSt) {
    if (o.status === '已取消') {
      return `<span class="tag tag-warn" title="运营后台在收货前取消，保留计入批次统计数据">运营取消（不剔除计数）</span>`;
    }
    const rfCnt = (o.items || []).filter(x => x.st === '已退款' || !!x.rf).length;
    if (rfCnt > 0) {
      return `${statusTagHtml(grpSt)} <span class="tag tag-warn" style="margin-left:4px" title="运营后台在收货前发起退款 ${rfCnt} 张，保留计入批次统计数据">含运营退 ${rfCnt} 张（不剔除）</span>`;
    }
    return statusTagHtml(grpSt);
  }

  function renderBod() {
    const grp = findRowByKey(CUR_ROW_KEY);
    if (!grp) return;
    const isBatch = grp.isBatch;

    const mapped = grp.allOrders.map(o => {
      const its = o.items || [];
      const gi = typeof gradeOf === 'function' ? gradeOf(o.cls) : 0;
      const tel = typeof parentTel === 'function' ? parentTel(o.parent) : '13800138000';
      const t = orderCreateTs(o);
      return {
        no: o.no,
        o,
        t,
        gi,
        tel,
        cards: its.length,
        free: its.filter(x => x.free).length,
        paid: its.filter(x => !x.free).length,
        amt: its.reduce((a, x) => a + (x.free ? 0 : (x.unit || 1500)), 0),
        epc: its.map(x => x.epc).filter(Boolean),
        qr: its.filter(x => x.bg).map(x => typeof qrUrl === 'function' ? qrUrl(x.bg) : `https://s.ygzykj.com/s/${x.bg}`),
      };
    }).filter(r =>
      (DETAIL_A.g === '' || r.gi === +DETAIL_A.g) &&
      (!DETAIL_A.c || r.o.cls === DETAIL_A.c) &&
      (!DETAIL_A.stu || r.o.stu.includes(DETAIL_A.stu)) &&
      (!DETAIL_A.pa || r.o.parent.includes(DETAIL_A.pa) || r.tel === DETAIL_A.pa) &&
      (!DETAIL_A.d1 || r.t.slice(0, 10) >= DETAIL_A.d1) &&
      (!DETAIL_A.d2 || r.t.slice(0, 10) <= DETAIL_A.d2)
    ).sort((a, b) => (b.t || '').localeCompare(a.t || ''));

    // 弹窗顶部实时汇总统计条（体现家长每次下单合计，运营取消不剔除）
    const stus = new Set(mapped.map(r => r.o.stu)).size;
    const cards = mapped.reduce((a, r) => a + r.cards, 0);
    const free = mapped.reduce((a, r) => a + r.free, 0);
    const paid = mapped.reduce((a, r) => a + r.paid, 0);
    const avg = stus ? String(+(cards / stus).toFixed(2)) : '0';
    const opsCnt = mapped.filter(r => isOpsPreReceiptCancelledOrder(r.o)).length;

    const sumEl = document.getElementById('mbod-sum');
    if (sumEl) {
      sumEl.innerHTML =
        `<span>汇总统计</span>` +
        `<span>下单笔数：${mapped.length}</span>` +
        `<span>办理人数：${stus}</span>` +
        `<span>办理张数：${cards}</span>` +
        `<span>赠送张数：${free}</span>` +
        `<span>付费张数：${paid}</span>` +
        `<span>人均张数：${avg}</span>` +
        (opsCnt ? `<span style="color:#d46b08">含运营后台收货前取消/退款 ${opsCnt} 笔（不剔除数据计数）</span>` : '');
    }

    const thEl = document.getElementById('bod-th');
    if (thEl) {
      thEl.innerHTML =
        `<tr>` +
          `<th>办理记录编号</th><th>下单时间</th><th>下单家长</th><th>家长联系电话</th>` +
          `<th>年级</th><th>班级</th><th>学生姓名</th><th>证件照</th><th>办理款式</th>` +
          `<th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>实付金额</th><th>状态说明</th>` +
          (isBatch ? `<th>EPC编号（十六进制）</th><th>二维码地址</th>` : '') +
        `</tr>`;
    }

    const page = typeof pgSlice === 'function' ? pgSlice('bod', mapped, '条下单记录') : mapped;
    const ln = a => a.length ? a.map(x => `<div class="cd-ln mono">${x}</div>`).join('') : '—';
    const R = v => `<td><span style="font-variant-numeric:tabular-nums">${v}</span></td>`;
    const colCnt = isBatch ? 16 : 14;

    const tw = document.getElementById('bod-tw');
    if (tw) { tw.scrollTop = 0; tw.scrollLeft = 0; }
    const tb = document.getElementById('bod-tb');
    if (!tb) return;

    tb.innerHTML = mapped.length
      ? page.map(r => {
          const photoHtml = (r.o.needPhoto && r.o.photo)
            ? `<button class="cd-phb" title="查看证件照" aria-label="查看${r.o.stu}的证件照" onclick="openPhotoPreview('${r.no}')"><img src="assets/photo-placeholder-blurred.png" alt=""><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></i></button>`
            : '—';
          return `<tr>` +
            `<td style="white-space:nowrap"><span class="mono">${r.no}</span>${typeof cp === 'function' ? cp(r.no) : ''}</td>` +
            `<td style="white-space:nowrap;font-variant-numeric:tabular-nums">${r.t || '—'}</td>` +
            `<td>${r.o.parent}</td>` +
            `<td style="white-space:nowrap">${bodTelCell(r)}</td>` +
            `<td>${SC_GRADES[r.gi] ? SC_GRADES[r.gi] + '年级' : '—'}</td>` +
            `<td>${typeof sdClsNo === 'function' ? sdClsNo(r.o.cls) : r.o.cls}</td>` +
            `<td>${r.o.stu}</td>` +
            `<td>${photoHtml}</td>` +
            `<td>${r.o.style || '标准款'}</td>` +
            R(r.cards) +
            R(r.free) +
            R(r.paid) +
            `<td class="amt">${typeof fmt === 'function' ? fmt(r.amt) : ('¥' + (r.amt / 100).toFixed(2))}</td>` +
            `<td style="white-space:nowrap">${orderStatusCellHtml(r.o, grp.st)}</td>` +
            (isBatch ? `<td>${ln(r.epc)}</td><td style="text-align:left">${ln(r.qr)}</td>` : '') +
          `</tr>`;
        }).join('')
      : `<tr><td colspan="${colCnt}" class="empty">暂无符合条件的家长下单记录</td></tr>`;
  }

  window.openBatchOrderDetail = function (key) {
    const grp = findRowByKey(key);
    if (!grp) return;
    if (typeof viewCtx === 'function' && typeof VIEW_N !== 'undefined') viewCtx('bod:' + (++window.VIEW_N));
    CUR_ROW_KEY = key;
    DETAIL_TEL = new Set();
    DETAIL_TRK = false;
    // 默认继承主列表已选的年级、班级筛选
    DETAIL_A = Object.assign(bodDef(), { g: BO.g || '', c: BO.c || '' });
    DETAIL_D = Object.assign(bodDef(), { g: BO.g || '', c: BO.c || '' });
    if (typeof PG !== 'undefined' && PG.bod) PG.bod.page = 1;
    if (typeof setVal === 'function') {
      setVal('mbod-stu', ''); setVal('mbod-pa', ''); setVal('mbod-d1', ''); setVal('mbod-d2', '');
    }
    syncBoDateBounds();

    const modalEl = document.getElementById('m-bod');
    modalEl.classList.toggle('mk', true);
    const titleNo = grp.isBatch ? ` · <span class="mono" style="font-weight:500;font-size:13.5px">${grp.orderNo}</span>` : ' · <span style="font-weight:400;font-size:13px;color:#64748b">待确认下单成批</span>';
    document.getElementById('mbod-hd').innerHTML =
      `批次订单详情-${grp.sc} ${typeof modeTag === 'function' ? modeTag(grp.sc) : ''} ${statusTagHtml(grp.st)}${titleNo}`;

    renderDetailShipBar(grp);
    bodForm(grp);
    renderBod();
    if (typeof ov === 'function') ov(true);
    modalEl.classList.add('show');
  };

  /* ---------- 注入 DOM、样式、分页器与路由钩子 ---------- */
  function mountDom() {
    if (document.getElementById('page-batchOrders')) return;

    const stStyle = document.createElement('style');
    stStyle.id = 'p2-bo-style';
    stStyle.textContent =
      '#bo-form .bo-acts{grid-column:3/-1;display:flex;justify-content:flex-end;gap:12px}' +
      '#bo-form .p2-cd-dt{max-width:308px}' +
      '.bo-act-dis{color:#c0c4cc!important;cursor:not-allowed!important;text-decoration:none!important}' +
      '#m-bod .modal-box{width:1120px;max-width:95vw;display:flex;flex-direction:column;overflow:hidden;height:84vh}' +
      '#m-bod .modal-hd{flex:none;padding-bottom:4px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}' +
      '#m-bod .modal-bd{flex:1;min-height:0;display:flex;flex-direction:column}' +
      '#m-bod .modal-bd>*{flex:none}' +
      '#m-bod .modal-bd>.un-tw{flex:1;overflow:auto}' +
      '#m-bod #bod-tw table{width:max-content;min-width:100%}' +
      '#m-bod #bod-tw th,#m-bod #bod-tw td{white-space:nowrap}' +
      '#m-bod .pager{padding:12px 0 0}' +
      '#mbod-sum{margin:0 0 12px;padding:8px 12px;border-radius:6px}';
    document.head.appendChild(stStyle);

    // 1. 注入主页面 section#page-batchOrders（紧接 #page-stat 之后）
    const statSec = document.getElementById('page-stat');
    if (!statSec) return;
    const sec = document.createElement('section');
    sec.className = 'page';
    sec.id = 'page-batchOrders';
    sec.innerHTML =
      '<div class="page-head"><div><h1>批次订单</h1></div></div>' +
      '<div class="card flush">' +
        '<div class="su-form" id="bo-form">' +
          '<div class="su-f su-span2"><label>所在区域</label>' +
            '<select class="su-sel" id="bo-r1" onchange="boRegion(1,this.value)" aria-label="所在区域：省"></select>' +
            '<select class="su-sel" id="bo-r2" onchange="boRegion(2,this.value)" aria-label="所在区域：市"></select>' +
            '<select class="su-sel" id="bo-r3" onchange="boRegion(3,this.value)" aria-label="所在区域：区县"></select>' +
          '</div>' +
          '<div class="su-f"><label>学校名称</label>' +
            '<div class="fb-combo su-combo" id="bo-sc-cb">' +
              '<input id="bo-sc-in" placeholder="请选择" autocomplete="off" onfocus="cbOpen(\'bo-sc\')" oninput="cbInput(\'bo-sc\')" onkeydown="if(event.key===\'Escape\')cbClose(\'bo-sc\')">' +
              '<i class="cb-x" onclick="cbSet(\'bo-sc\',\'\')" title="清除学校">×</i>' +
              '<div class="fb-combo-dd" id="bo-sc-dd"></div>' +
            '</div>' +
          '</div>' +
          '<div class="su-f"><label for="bo-bq" style="width:auto">订单编号</label>' +
            '<input class="su-in" id="bo-bq" maxlength="20" placeholder="请输入批次订单编号" onkeydown="if(event.key===\'Enter\')boQuery()">' +
          '</div>' +
          '<div class="su-f"><label for="bo-g">年级</label><select class="su-sel" id="bo-g" onchange="boGrade(this.value)"></select></div>' +
          '<div class="su-f"><label for="bo-c">班级</label><select class="su-sel" id="bo-c" onchange="boClass(this.value)"></select></div>' +
          '<div class="su-f"><label for="bo-st">状态</label><select class="su-sel" id="bo-st" onchange="boStatus(this.value)"></select></div>' +
          '<div class="su-f"><label for="bo-mode">运营模式</label><select class="su-sel" id="bo-mode" onchange="boMode(this.value)"></select></div>' +
          '<div class="su-f"><label>代理商</label>' +
            '<div class="fb-combo su-combo" id="bo-ag-cb">' +
              '<input id="bo-ag-in" placeholder="请选择" autocomplete="off" onfocus="cbOpen(\'bo-ag\')" oninput="cbInput(\'bo-ag\')" onkeydown="if(event.key===\'Escape\')cbClose(\'bo-ag\')">' +
              '<i class="cb-x" onclick="cbSet(\'bo-ag\',\'\')" title="清除代理商">×</i>' +
              '<div class="fb-combo-dd" id="bo-ag-dd"></div>' +
            '</div>' +
          '</div>' +
          '<div class="su-f su-span2"><label>下单时间</label>' +
            '<div class="cd-dt p2-cd-dt">' +
              '<input type="date" id="bo-d1" aria-label="下单时间：开始日期" placeholder="开始日期" onchange="boDate(1,this.value)">' +
              '<span style="color:#86909c;font-size:12px;flex:none">至</span>' +
              '<input type="date" id="bo-d2" aria-label="下单时间：结束日期" placeholder="结束日期" onchange="boDate(2,this.value)">' +
            '</div>' +
          '</div>' +
          '<div class="su-acts bo-acts">' +
            '<button class="btn btn-primary su-btn" onclick="boQuery()">查询</button>' +
            '<button class="btn su-btn" onclick="boReset()">重置</button>' +
          '</div>' +
        '</div>' +
        '<div class="su-sum" id="bo-sum"></div>' +
        '<div class="at-tbl-scroll"><table>' +
          '<thead><tr>' +
            '<th>订单编号</th><th>状态</th><th>学校名称</th><th>年级/班级</th>' +
            '<th>办理人数</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th><th>人均张数</th><th>操作</th>' +
          '</tr></thead>' +
          '<tbody id="bo-tb"></tbody>' +
        '</table></div>' +
        '<div class="pager" id="bo-pager"><div id="bo-pginfo">共 0 条记录</div><div class="pg-right"><div class="pgs" id="bo-pglist"></div><select class="size-sel" id="bo-pgsize" onchange="pgSize(\'bo\',this.value)" aria-label="每页条数"><option value="10">10 条/页</option><option value="20" selected>20 条/页</option><option value="50">50 条/页</option><option value="100">100 条/页</option></select><span class="pg-jump">跳至 <input type="number" id="bo-pgjump" min="1" onkeydown="if(event.key===\'Enter\'){pgJump(\'bo\');this.blur()}" onblur="pgJump(\'bo\')"> 页</span></div></div>' +
      '</div>';
    statSec.insertAdjacentElement('afterend', sec);

    // 2. 注入 admin-trade 内部侧栏菜单按钮（紧跟「办理统计」下方）
    const statNavBtn = document.querySelector('.menu-item[data-page="stat"]');
    if (statNavBtn && !document.querySelector('.menu-item[data-page="batchOrders"]')) {
      const btn = document.createElement('button');
      btn.className = 'menu-item';
      btn.dataset.page = 'batchOrders';
      btn.textContent = '批次订单';
      btn.addEventListener('click', () => { if (typeof switchPage === 'function') switchPage('batchOrders'); });
      statNavBtn.insertAdjacentElement('afterend', btn);
    }

    // 3. 注入《批次订单详情》大弹窗 #m-bod
    const cdModal = document.getElementById('m-cd');
    if (cdModal && !document.getElementById('m-bod')) {
      const m = document.createElement('div');
      m.className = 'modal';
      m.id = 'm-bod';
      m.onclick = e => { if (e.target === m && typeof closeModal === 'function') closeModal(); };
      m.innerHTML =
        '<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="mbod-hd">' +
          '<div class="modal-hd"><span id="mbod-hd">批次订单详情</span><button class="x" style="margin-left:auto;font-size:18px;color:#86909c" onclick="closeModal()" aria-label="关闭">×</button></div>' +
          '<div class="modal-bd">' +
            '<div class="cd-ship" id="mbod-ship" style="display:none"></div>' +
            '<div class="cd-form">' +
              '<div class="su-f"><label for="mbod-g">年级</label><select class="su-sel" id="mbod-g" onchange="bodGrade(this.value)"></select></div>' +
              '<div class="su-f"><label for="mbod-c">班级</label><select class="su-sel" id="mbod-c" onchange="bodClass(this.value)"></select></div>' +
              '<div class="su-f"><label for="mbod-stu">学生姓名</label><input class="su-in" id="mbod-stu" maxlength="20" placeholder="请输入学生姓名" onkeydown="if(event.key===\'Enter\')bodQuery()"></div>' +
              '<div class="su-acts"><button class="btn btn-primary su-btn" onclick="bodQuery()">查询</button><button class="btn su-btn" onclick="bodReset()">重置</button></div>' +
              '<div class="su-f"><label for="mbod-pa">家长信息</label><input class="su-in" id="mbod-pa" maxlength="20" placeholder="请输入家长姓名或手机号" onkeydown="if(event.key===\'Enter\')bodQuery()"></div>' +
              '<div class="su-f cd-span2"><label>下单时间</label><div class="cd-dt">' +
                '<input type="date" id="mbod-d1" aria-label="下单时间：开始">' +
                '<span style="color:#86909c;font-size:12px">至</span>' +
                '<input type="date" id="mbod-d2" aria-label="下单时间：结束">' +
              '</div></div>' +
            '</div>' +
            '<div class="su-sum" id="mbod-sum"></div>' +
            '<div class="un-tw" id="bod-tw"><table class="un-table"><thead id="bod-th"></thead><tbody id="bod-tb"></tbody></table></div>' +
            '<div class="pager" id="bod-pager"><div id="bod-pginfo">共 0 条下单记录</div><div class="pg-right"><div class="pgs" id="bod-pglist"></div><select class="size-sel" id="bod-pgsize" onchange="pgSize(\'bod\',this.value)" aria-label="每页条数"><option value="10" selected>10 条/页</option><option value="20">20 条/页</option><option value="50">50 条/页</option><option value="100">100 条/页</option></select><span class="pg-jump">跳至 <input type="number" id="bod-pgjump" min="1" onkeydown="if(event.key===\'Enter\'){pgJump(\'bod\');this.blur()}" onblur="pgJump(\'bod\')"> 页</span></div></div>' +
          '</div>' +
          '<div class="modal-ft"><button class="btn" onclick="closeModal()">关闭</button></div>' +
        '</div>';
      cdModal.insertAdjacentElement('afterend', m);
    }

    if (window.DTP && typeof window.DTP.scan === 'function') {
      window.DTP.scan(sec);
      const mbod = document.getElementById('m-bod');
      if (mbod) window.DTP.scan(mbod);
    }
    ['bo-d1', 'bo-d2', 'mbod-d1', 'mbod-d2'].forEach(id => {
      document.getElementById(id)?.addEventListener('change', syncBoDateBounds);
    });
  }

  function registerIntegrations() {
    seedPreConfirmDemoOrders();
    mountDom();

    // 注册页面标题、权限映射、分页器、联想下拉与演示说明
    if (typeof titles !== 'undefined') titles.batchOrders = ['智能校徽', '批次订单'];
    if (typeof PAGE_PERM !== 'undefined') PAGE_PERM.batchOrders = '智能校徽/办理统计';
    if (typeof PG !== 'undefined') {
      PG.bo = { page: 1, size: 20 };
      PG.bod = { page: 1, size: 10 };
    }
    if (typeof PG_RENDER !== 'undefined') {
      PG_RENDER.bo = () => renderBatchOrders();
      PG_RENDER.bod = () => renderBod();
    }
    if (typeof CB_CFG !== 'undefined' && typeof SCHOOLS !== 'undefined') {
      CB_CFG['bo-sc'] = {
        get opts() { return SCHOOLS.filter(s => suSchHit(s, Object.assign({}, BOD, { sc: '' }))).map(s => ({ v: s.name, n: s.name })); },
        empty: '无匹配学校',
        val: () => BOD.sc,
        onSet: v => { if (v !== BOD.sc) { BOD.sc = v; BOD.g = ''; BOD.c = ''; } boForm(); },
      };
      CB_CFG['bo-ag'] = {
        opts: Object.keys(AGENTS).map(k => ({ v: k, n: AGENTS[k].name })),
        empty: '无匹配代理商',
        val: () => BOD.ag,
        onSet: v => {
          BOD.ag = v;
          if (v) {
            BOD.mode = '代理';
            boScFit();
          }
          boForm();
        },
      };
    }
    if (typeof demoInfo !== 'undefined') {
      demoInfo.batchOrders = {
        t: '批次订单',
        d: '全量批次订单总览：只要家长下单生成有效订单即归入展示（未确认下单前为待确认 / 待生产，确认下单后生成 FH 批次号流转生产中 / 已发货 / 已收货）。\n【退款与取消计数规则】\n1. 家长在未确认下单前取消：自动剔除数据计数；\n2. 运营后台在收货前取消/退款：不剔除数据计数，并在详情中保留展示。',
        a: [
          ['预览 · 当前账号只有「查看」权限（明细导出不显示）', "demoViewOnly('stat');renderBatchOrders()"],
          ['恢复 · 清除权限预览', 'demoPermClear();renderBatchOrders()'],
        ],
      };
    }

    if (typeof window.rerenderAll === 'function' && !window.rerenderAll.__boPatched) {
      const origRerender = window.rerenderAll;
      window.rerenderAll = function () {
        const res = origRerender.apply(this, arguments);
        try { renderBatchOrders(); } catch {}
        return res;
      };
      window.rerenderAll.__boPatched = true;
    }

    if (typeof window.switchPage === 'function' && !window.switchPage.__boPatched) {
      const origSwitch = window.switchPage;
      window.switchPage = function (pg) {
        if (pg === 'batchOrders') {
          try { renderBatchOrders(); } catch {}
        }
        return origSwitch.apply(this, arguments);
      };
      window.switchPage.__boPatched = true;
    }

    document.addEventListener('click', e => {
      if (DETAIL_TRK && !e.target.closest('.cd-trk-pop,.cd-trk-btn')) {
        DETAIL_TRK = false;
        renderDetailShipBar(findRowByKey(CUR_ROW_KEY));
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && DETAIL_TRK) {
        e.stopPropagation();
        DETAIL_TRK = false;
        renderDetailShipBar(findRowByKey(CUR_ROW_KEY));
      }
    }, true);

    renderBatchOrders();

    // 若初始 URL 指定了 ?page=batchOrders 或 #batchOrders，立即激活
    const p = new URLSearchParams(location.search).get('page') || location.hash.replace(/^#/, '').split('/')[0];
    if (p === 'batchOrders' && typeof window.switchPage === 'function') {
      window.switchPage('batchOrders');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(registerIntegrations, 45), { once: true });
  } else {
    setTimeout(registerIntegrations, 45);
  }
})();

/* 第二期新增页签：智能校徽 → 办理统计 → 「全部订单」Tab（置于「待确认」Tab 之前，仅第二期原型启用）
 * 核心业务规则：
 * 1. 页签位置：位于「办理统计」顶部页签栏中「办理汇总」之后、「待确认」之前（顺序：办理汇总 → 全部订单 → 待确认 → 待生产 → 生产中 → 已发货 → 已收货），页签角标实时显示当前筛选下的总记录数。
 * 2. 单表全状态总览：通过列表「状态」列直观区分并实时反映状态流转；只要生成有效办理订单即归入展示（未确认下单前按学校归集为待确认/待生产行，订单编号与确认下单时间均显示「--」；确认下单后按 18 位 FH 批次编号一行流转生产中/已发货/已收货）。
 * 3. 列表 15 列字段：订单编号、状态、所在区域、学校名称、确认下单时间、年级/班级、办理人数、办理张数、赠送张数、付费张数、付费金额、退款张数、退款金额、人均张数、操作。
 *    （所有无数据项统一展示「--」，数字 0 例外直接展示 0；付费金额、退款金额大于 0 时展示具体数字如 15、56.9，不带货币符号与多余末尾零）。
 * 4. 筛选「下单时间」：固定筛选列表「确认下单时间」列，当设置下单时间筛选时，没有确认下单时间（显示「--」）的待确认与待生产记录不展示。
 * 5. 双通道取消/退款计数及明细导出规则：
 *    - 家长在未确认下单前取消：自动剔除数据计数（不计入人数、张数、付费金额、退款张数与退款金额）；
 *    - 运营后台在收货前取消/退款：不剔除数据计数（原记录保留计入办理人数、办理张数、赠送张数、付费张数、付费金额、人均张数，其中已由后台取消/退款的部分同步计入退款张数与退款金额）；
 *    - 明细导出（生产中 / 已发货 / 已收货）：此时家长无法取消但运营后台在收货前依旧可以取消，明细导出（含首次生成与重新生成制作包）保持不剔除后台取消的数据记录。
 * 6. 列表默认稳定排序规则：先按状态流转顺序（待确认 → 待生产 → 生产中 → 已发货 → 已收货），再按各状态内时间倒序（待确认、待生产取该池内最近一笔有效订单的提交时间倒序；生产中、已发货、已收货取确认下单时间倒序），同状态同时间按批次编号/学校编码稳定兜底。
 * 7. 操作列按钮与详情弹窗完全对齐「办理统计」各对应状态页签（共用《订单详情》《确认下单》《导出制作明细》《发货》弹窗）。
 */
(() => {
  'use strict';

  const boDef = () => ({ st: '', r1: '', r2: '', r3: '', sc: '', g: '', c: '', bq: '', mode: '', ag: '', d1: '', d2: '' });
  let BO = boDef();
  let BOD = boDef();
  let FROM_BO_CD = false;
  window.__P2_BATCH_CONFIRM_TS = window.__P2_BATCH_CONFIRM_TS || {}; // 记录本次会话内点击「确认下单」的真实确认下单时间（display: YYYY-MM-DD HH:mm:ss, exact: YYYY-MM-DD HH:mm:ss.SSS）

  /* 金额格式化：为 0 展示 0，不为 0 展示具体数字（最多保留 2 位小数、去掉末尾多余 0，如 56.9、15） */
  function fmtPlainAmt(cents) {
    const n = Number(cents || 0);
    if (!n) return '0';
    return String(+(n / 100).toFixed(2));
  }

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

  /* 解析单笔已生成有效订单所属的行键与状态 */
  function resolveOrderGroup(o) {
    if (!o || isParentPreConfirmCancelled(o)) return null;
    if (o.batch) {
      return { kind: 'batch', batchNo: o.batch, sc: o.sc };
    }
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
      {
        no: 'SS2026080911203400', sc: '运河实验学校', stu: '许沐辰', cls: '二(2)班', parent: '许志宏',
        claim: '已认领', src: '名册带出', style: '男生款', qty: 1, needPhoto: false, photo: '', vec: 'VF-YH05-BOY-v1',
        unit: 1500, total: 1500, disc: 1500, due: 0, paid: 0, payNo: '', payAt: '', deadline: '',
        status: '待确认',
        items: [
          { bg: '2026991000000000091', free: true, unit: 1500, epc: '', st: '随主单推进', vAt: '', rf: '' },
        ],
        refunds: [],
        flow: [[typeof todayHM === 'function' ? todayHM(180) : '今日 08:45', '提交办理', '首张免费，无需支付', '']],
      },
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
      // 未确认下单前 · 家长自主取消种子（自动剔除数据计数）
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
    const tone = STATUS_TAG_CLS[st] || 'tag-off';
    return `<span class="tag ${tone}">${st}</span>`;
  }

  /* 提取单笔有效订单的提交时间（取 flow 中「提交办理」节点或最早创建节点的时间戳） */
  function orderSubmitTs(o) {
    if (!o) return '';
    const fl = o.flow || [];
    const subRow = [...fl].reverse().find(f => f[1] === '提交办理') || fl[fl.length - 1];
    const raw = subRow ? subRow[0] : (o.payAt || o.prodAt || '');
    return typeof fullTs === 'function' ? fullTs(raw, o.no) : String(raw || '');
  }

  /* 聚合「全部订单」页签记录（按过滤条件 f 计算；年级/班级筛选同步收窄行内订单计数与年级/班级列文案） */
  function buildAllBatchOrderRows(f) {
    if (typeof ORDERS === 'undefined' || typeof SCHOOLS === 'undefined') return [];
    const groups = new Map();
    const confirmTsMap = window.__P2_BATCH_CONFIRM_TS || {};

    // 1) 已确认下单生成的正式批次（按 batch 聚合状态）
    const batchMap = {};
    ORDERS.forEach(o => {
      if (o.batch) (batchMap[o.batch] = batchMap[o.batch] || []).push(o);
    });
    Object.keys(batchMap).forEach(b => {
      const os = batchMap[b];
      const stageKey = typeof stStage === 'function' ? stStage(os) : 'making';
      const st = { making: '生产中', shipped: '已发货', recv: '已收货' }[stageKey] || '生产中';
      const sc = os[0].sc;
      const prodTimes = os.map(o => o.prodAt ? (typeof fullTs === 'function' ? fullTs(o.prodAt, o.no) : String(o.prodAt)) : '').filter(Boolean).sort();
      const baseConfirmTime = (confirmTsMap[b] && confirmTsMap[b].display) || prodTimes[0] || orderSubmitTs(os[0]) || '';
      const exactConfirmTs = (confirmTsMap[b] && confirmTsMap[b].exact) || baseConfirmTime;
      groups.set('B:' + b, {
        key: 'B:' + b,
        isBatch: true,
        orderNo: b,
        st,
        sc,
        s: typeof stSchool === 'function' ? stSchool(sc) : { name: sc, region: ['', '', ''], grades: [] },
        confirmTime: baseConfirmTime,
        sortTs: exactConfirmTs,
        orders: os.filter(o => !isParentPreConfirmCancelled(o)),
      });
    });

    // 2) 未确认下单前的有效订单（家长未确认前取消自动剔除；运营后台收货前取消保留计数；未确认下单前无「确认下单时间」）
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
          confirmTime: '',
          sortTs: '',
          orders: [],
        });
      }
      groups.get(key).orders.push(o);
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
      // 筛选「下单时间」：仅筛选列表「确认下单时间」列，没有确认下单时间的记录（待确认、待生产）不展示
      if (f.d1 || f.d2) {
        if (!grp.confirmTime) return;
        const day = String(grp.confirmTime).slice(0, 10);
        if (!day || (f.d1 && day < f.d1) || (f.d2 && day > f.d2)) return;
      }

      const scopedOrders = grp.orders.filter(o => {
        if (gIdx >= 0 && (typeof gradeOf === 'function' ? gradeOf(o.cls) : -1) !== gIdx) return false;
        if (clsVal && o.cls !== clsVal) return false;
        return true;
      });
      if (!scopedOrders.length) return;

      // 待确认、待生产：取每个预订单池内最新一笔有效订单的提交时间，作逆序排序（最新时间在上，最老时间在下）
      let rowSortTs = grp.sortTs || grp.confirmTime || '';
      if (!grp.isBatch) {
        const validPool = grp.st === '待生产' && typeof stProdItems === 'function'
          ? scopedOrders.filter(o => o.status === '待生产' && stProdItems(o).length > 0)
          : scopedOrders.filter(o => o.status === '待确认' && (typeof stItems !== 'function' || stItems(o).length > 0));
        const pool = validPool.length ? validPool : scopedOrders.filter(o => o.status !== '已取消');
        const tsList = (pool.length ? pool : scopedOrders).map(orderSubmitTs).filter(Boolean).sort();
        rowSortTs = tsList[tsList.length - 1] || '';
      }

      const items = scopedOrders.flatMap(o => o.items || []);
      const stus = new Set(scopedOrders.map(o => o.stu)).size;
      const cards = items.length;
      const free = items.filter(x => x.free).length;
      const paid = items.filter(x => !x.free).length;
      const payOf = x => x.free ? 0 : (x.unit || 0);
      const amt = items.reduce((a, x) => a + payOf(x), 0);
      // 退款张数与退款金额：家长未确认前取消已在上方自动剔除；此处仅统计保留在行内的记录中已退款或由运营后台在收货前取消的校徽
      const rfItems = scopedOrders.flatMap(o =>
        (o.items || []).filter(x => x.st === '已退款' || o.status === '已取消')
      );
      const rfn = rfItems.length;
      const rfamt = rfItems.reduce((a, x) => a + payOf(x), 0);
      const avg = stus ? String(+(cards / stus).toFixed(2)) : '0';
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
        confirmTime: grp.confirmTime,
        sortTs: rowSortTs,
        scope: scopeLabel,
        orders: scopedOrders,
        allOrders: grp.orders,
        stus,
        cards,
        free,
        paid,
        amt,
        rfn,
        rfamt,
        avg,
      });
    });

    // 整体排序：状态流转顺序（待确认 → 待生产 → 生产中 → 已发货 → 已收货）+ 各状态内时间逆序/倒序（最新时间在上、最老时间在下，采用标准 ASCII 比较避免 locale 标点干扰）+ 稳定兜底键
    out.sort((a, b) => {
      const sr = (STATUS_RANK[a.st] || 99) - (STATUS_RANK[b.st] || 99);
      if (sr !== 0) return sr;
      const ta = a.sortTs || '';
      const tb = b.sortTs || '';
      if (ta !== tb) return ta < tb ? 1 : -1;
      if (a.isBatch && b.isBatch) {
        return a.orderNo < b.orderNo ? 1 : a.orderNo > b.orderNo ? -1 : 0;
      }
      return String((a.s && a.s.code) || a.sc || '').localeCompare(String((b.s && b.s.code) || b.sc || ''), 'zh-CN');
    });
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
  }

  function boLoad() {
    const show = (key, v, txt) => {
      if (typeof setVal === 'function') setVal(key + '-in', txt);
      const inp = document.getElementById(key + '-in');
      if (inp) inp.title = v ? txt : '';
      document.getElementById(key + '-cb')?.classList.toggle('has-val', !!v);
    };
    show('bo-sc', BOD.sc, BOD.sc || '');
    show('bo-ag', BOD.ag, BOD.ag && typeof AGENTS !== 'undefined' && AGENTS[BOD.ag] ? AGENTS[BOD.ag].name : '');
    if (typeof setVal === 'function') {
      setVal('bo-bq', BOD.bq || '');
      setVal('bo-d1', BOD.d1 || '');
      setVal('bo-d2', BOD.d2 || '');
    }
    syncBoDateBounds();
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

  window.boQuery = function () {
    const d1 = document.getElementById('bo-d1')?.value || '';
    const d2 = document.getElementById('bo-d2')?.value || '';
    if (d1 && d2 && d1 > d2) { if (typeof toast === 'function') toast('开始日期不能晚于结束日期'); return; }
    BOD.d1 = d1; BOD.d2 = d2;
    BOD.bq = (document.getElementById('bo-bq')?.value || '').trim().toUpperCase();
    if (typeof cbClose === 'function') { cbClose('bo-sc'); cbClose('bo-ag'); }
    BO = Object.assign({}, BOD);
    if (typeof PG !== 'undefined' && PG.st) PG.st.page = 1;
    if (typeof renderStat === 'function') renderStat();
  };

  window.boReset = function () {
    BO = boDef(); BOD = boDef();
    if (typeof cbClear === 'function') { cbClear('bo-sc'); cbClear('bo-ag'); }
    if (typeof setVal === 'function') {
      setVal('bo-bq', ''); setVal('bo-d1', ''); setVal('bo-d2', '');
    }
    syncBoDateBounds();
    if (typeof PG !== 'undefined' && PG.st) PG.st.page = 1;
    if (typeof renderStat === 'function') renderStat();
  };

  /* 统一打开与「办理统计」完全一致的《订单详情》弹窗（#m-cd），并自动带入当前主列表的年级/班级筛选条件 */
  window.openBoCd = function (sc, st, batchNo) {
    FROM_BO_CD = true;
    if (typeof openCd === 'function') {
      openCd(sc, st, batchNo || '');
      if (BO.g !== '' && typeof CD !== 'undefined' && typeof CDD !== 'undefined') {
        CD.g = BO.g; CDD.g = BO.g;
        CD.c = BO.c || ''; CDD.c = BO.c || '';
        if (typeof cdForm === 'function') cdForm();
        if (typeof renderCd === 'function') renderCd();
      }
    }
  };

  /* 按状态对齐「办理统计」各状态的操作列按钮 */
  function buildActionButtons(r) {
    const scEsc = String(r.sc || '').replace(/'/g, '');
    const canConfirm = typeof opCan === 'function' ? opCan('stConfirm') : true;
    const canExport = typeof opCan === 'function' ? opCan('stExport') : true;
    const canShip = typeof opCan === 'function' ? opCan('stShip') : true;

    if (r.st === '待确认') {
      return `<button class="act" onclick="openBoCd('${scEsc}','待确认','')">查看</button>`;
    }
    if (r.st === '待生产') {
      const canDoConfirm = canConfirm && (typeof stProdOrders !== 'function' || stProdOrders(r.sc).length > 0);
      return `<button class="act" onclick="openBoCd('${scEsc}','待生产','')">查看</button>` +
        (canDoConfirm ? `<button class="act" onclick="openStConfirm('${scEsc}')">确认下单</button>` : '');
    }
    if (r.st === '生产中') {
      return (canExport ? `<button class="act" onclick="openPkg('${r.orderNo}')">明细导出</button>` : '') +
        (canShip ? `<button class="act" onclick="openStShip('${r.orderNo}')">发货</button>` : '') +
        `<button class="act" onclick="openBoCd('${scEsc}','生产中','${r.orderNo}')">查看</button>`;
    }
    if (r.st === '已发货') {
      return (canExport ? `<button class="act" onclick="openPkg('${r.orderNo}')">明细导出</button>` : '') +
        `<button class="act" onclick="openBoCd('${scEsc}','已发货','${r.orderNo}')">查看</button>`;
    }
    return (canExport ? `<button class="act" onclick="openPkg('${r.orderNo}')">明细导出</button>` : '') +
      `<button class="act" onclick="openBoCd('${scEsc}','已收货','${r.orderNo}')">查看</button>`;
  }

  /* 渲染「办理统计 → 全部订单」页签内容（复用 #page-stat 内的 #st-tabs、#su-sum、#st-th、#st-tb 与 #st-pager） */
  function renderAllOrdersTab() {
    if (typeof ST === 'undefined' || typeof ST_TABS === 'undefined') return;
    const counts = {};
    ST_TABS.forEach(([k]) => {
      if (k === 'sum') return;
      const prev = ST.tab;
      ST.tab = k;
      counts[k] = typeof window.stRows === 'function' ? window.stRows().length : 0;
      ST.tab = prev;
    });
    const tabsEl = document.getElementById('st-tabs');
    if (tabsEl) {
      tabsEl.innerHTML = ST_TABS.map(([k, n]) =>
        `<button role="tab" class="${ST.tab === k ? 'on' : ''}" onclick="stTab('${k}')">${n}${k === 'sum' ? '' : ` <span class="n">${counts[k]}</span>`}</button>`
      ).join('');
    }

    const suFormEl = document.getElementById('su-form');
    const cfFormEl = document.getElementById('cf-form');
    const boFormEl = document.getElementById('bo-form');
    const noteEl = document.getElementById('st-note');
    if (suFormEl) suFormEl.style.display = 'none';
    if (cfFormEl) cfFormEl.style.display = 'none';
    if (noteEl) noteEl.style.display = 'none';
    if (boFormEl) boFormEl.style.display = '';
    boForm();

    const rows = boRows();
    const sumStus = rows.reduce((a, r) => a + r.stus, 0);
    const sumCards = rows.reduce((a, r) => a + r.cards, 0);
    const sumFree = rows.reduce((a, r) => a + r.free, 0);
    const sumPaid = rows.reduce((a, r) => a + r.paid, 0);
    const sumAmt = rows.reduce((a, r) => a + r.amt, 0);
    const sumRfn = rows.reduce((a, r) => a + r.rfn, 0);
    const sumRfAmt = rows.reduce((a, r) => a + r.rfamt, 0);
    const sumAvg = sumStus ? String(+(sumCards / sumStus).toFixed(2)) : '0';

    const sumEl = document.getElementById('su-sum');
    if (sumEl) {
      sumEl.style.display = '';
      sumEl.innerHTML =
        `<span>汇总统计</span>` +
        `<span>批次/记录数：${rows.length}</span>` +
        `<span>办理人数：${sumStus}</span>` +
        `<span>办理张数：${sumCards}</span>` +
        `<span>赠送张数：${sumFree}</span>` +
        `<span>付费张数：${sumPaid}</span>` +
        `<span>付费金额：${fmtPlainAmt(sumAmt)}</span>` +
        `<span>退款张数：${sumRfn}</span>` +
        `<span>退款金额：${fmtPlainAmt(sumRfAmt)}</span>` +
        `<span>人均张数：${sumAvg}</span>`;
    }

    const thEl = document.getElementById('st-th');
    if (thEl) {
      thEl.innerHTML =
        '<tr>' +
          '<th>订单编号</th><th>状态</th><th>所在区域</th><th>学校名称</th><th>确认下单时间</th><th>年级/班级</th>' +
          '<th>办理人数</th><th>办理张数</th><th>赠送张数</th><th>付费张数</th>' +
          '<th>付费金额</th><th>退款张数</th><th>退款金额</th><th>人均张数</th><th>操作</th>' +
        '</tr>';
    }

    const page = typeof pgSlice === 'function' ? pgSlice('st', rows, '条记录') : rows;
    const emptyPh = '<span style="color:#9AA3B2">--</span>';
    const R = v => `<td class="amt"><span style="font-variant-numeric:tabular-nums">${v === '' || v == null ? '--' : v}</span></td>`;
    const regTd = s => {
      const txt = String((typeof stRegionTxt === 'function' ? stRegionTxt(s) : (s && s.region ? s.region.join('') : '')) || '').trim();
      return `<td style="white-space:nowrap">${txt && txt !== '—' ? txt : emptyPh}</td>`;
    };
    const scTd = s => {
      if (!s || !s.name) return `<td style="white-space:nowrap">${emptyPh}</td>`;
      return (typeof scCell === 'function' && typeof modeTag === 'function') ? scCell(s.name, modeTag(s.name)) : `<td>${s.name}</td>`;
    };

    const tb = document.getElementById('st-tb');
    if (!tb) return;
    tb.innerHTML = rows.length
      ? page.map(r => {
          const noHtml = r.isBatch && r.orderNo
            ? `<span class="mono">${r.orderNo}</span>${typeof cp === 'function' ? cp(r.orderNo) : ''}`
            : `<span style="color:#9AA3B2" title="尚未确认下单生成正式批次号">--</span>`;
          const timeHtml = r.isBatch && r.confirmTime
            ? `<td style="white-space:nowrap;font-variant-numeric:tabular-nums">${r.confirmTime}</td>`
            : `<td style="white-space:nowrap">${emptyPh}</td>`;
          const scopeHtml = r.scope ? r.scope : emptyPh;
          const actHtml = buildActionButtons(r) || emptyPh;
          return `<tr>` +
            `<td style="white-space:nowrap">${noHtml}</td>` +
            `<td style="white-space:nowrap">${r.st ? statusTagHtml(r.st) : emptyPh}</td>` +
            regTd(r.s) +
            scTd(r.s) +
            timeHtml +
            `<td style="white-space:nowrap">${scopeHtml}</td>` +
            R(r.stus) +
            R(r.cards) +
            R(r.free) +
            R(r.paid) +
            R(fmtPlainAmt(r.amt)) +
            R(r.rfn) +
            R(fmtPlainAmt(r.rfamt)) +
            R(r.avg) +
            `<td style="white-space:nowrap">${actHtml}</td>` +
          `</tr>`;
        }).join('')
      : `<tr><td colspan="15" class="empty">暂无符合条件的批次订单</td></tr>`;
  }

  window.renderBatchOrders = function () {
    if (typeof renderStat === 'function') renderStat();
  };

  /* ---------- 在 #page-stat 内挂载「全部订单」专属查询表单 ---------- */
  function mountDom() {
    if (document.getElementById('bo-form')) return;

    if (!document.getElementById('p2-bo-style')) {
      const stStyle = document.createElement('style');
      stStyle.id = 'p2-bo-style';
      stStyle.textContent =
        '#bo-form .bo-acts{grid-column:4/-1;display:flex;justify-content:flex-end;gap:12px}' +
        '@media(max-width:1100px){#bo-form .bo-acts{grid-column:1/-1}}' +
        '#bo-form .p2-cd-dt{max-width:308px}';
      document.head.appendChild(stStyle);
    }

    const statSec = document.getElementById('page-stat');
    if (!statSec) return;
    const cardFlush = statSec.querySelector('.card.flush');
    const cfFormEl = document.getElementById('cf-form');
    if (!cardFlush || !cfFormEl) return;

    // 确保表格被横向平滑滚动容器包裹，15 列完整可滑
    const directTbl = cardFlush.querySelector(':scope > table');
    if (directTbl && !directTbl.parentElement.classList.contains('at-tbl-scroll')) {
      const wrap = document.createElement('div');
      wrap.className = 'at-tbl-scroll';
      directTbl.parentNode.insertBefore(wrap, directTbl);
      wrap.appendChild(directTbl);
    }

    const boFormDiv = document.createElement('div');
    boFormDiv.className = 'su-form';
    boFormDiv.id = 'bo-form';
    boFormDiv.style.display = 'none';
    boFormDiv.innerHTML =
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
      '<div class="su-f"><label for="bo-g">年级</label><select class="su-sel" id="bo-g" onchange="boGrade(this.value)"></select></div>' +
      '<div class="su-f"><label for="bo-c">班级</label><select class="su-sel" id="bo-c" onchange="boClass(this.value)"></select></div>' +
      '<div class="su-f"><label for="bo-bq" style="width:auto">订单编号</label>' +
        '<input class="su-in" id="bo-bq" maxlength="20" placeholder="请输入批次订单编号" onkeydown="if(event.key===\'Enter\')boQuery()">' +
      '</div>' +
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
      '</div>';

    cfFormEl.insertAdjacentElement('afterend', boFormDiv);

    if (window.DTP && typeof window.DTP.scan === 'function') {
      window.DTP.scan(boFormDiv);
    }
    ['bo-d1', 'bo-d2'].forEach(id => {
      document.getElementById(id)?.addEventListener('change', syncBoDateBounds);
    });
  }

  function registerIntegrations() {
    seedPreConfirmDemoOrders();

    // 1. 将「全部订单」作为页签插入 ST_TABS，位置严格放在「待确认」Tab 前（办理汇总 → 全部订单 → 待确认 → 待生产 → 生产中 → 已发货 → 已收货）
    if (typeof ST_TABS !== 'undefined' && Array.isArray(ST_TABS) && !ST_TABS.some(t => t[0] === 'all')) {
      const cfmIdx = ST_TABS.findIndex(t => t[0] === 'cfm');
      if (cfmIdx >= 0) ST_TABS.splice(cfmIdx, 0, ['all', '全部订单']);
      else ST_TABS.splice(1, 0, ['all', '全部订单']);
    }
    if (typeof CFS !== 'undefined' && typeof cfDef === 'function' && !CFS.all) {
      CFS.all = { a: cfDef(), d: cfDef() };
    }

    mountDom();

    // 2. 接入 stRows / stTab / renderStat
    if (typeof window.stRows === 'function' && !window.stRows.__boAllTabPatched) {
      const origStRows = window.stRows;
      window.stRows = function () {
        if (typeof ST !== 'undefined' && ST.tab === 'all') {
          return boRows();
        }
        return origStRows.apply(this, arguments);
      };
      window.stRows.__boAllTabPatched = true;
    }

    if (typeof window.stTab === 'function' && !window.stTab.__boAllTabPatched) {
      const origStTab = window.stTab;
      window.stTab = function (t) {
        if (t === 'all') boLoad();
        return origStTab.apply(this, arguments);
      };
      window.stTab.__boAllTabPatched = true;
    }

    if (typeof window.renderStat === 'function' && !window.renderStat.__boAllTabPatched) {
      const origRenderStat = window.renderStat;
      window.renderStat = function () {
        const isAll = typeof ST !== 'undefined' && ST.tab === 'all';
        const boFormEl = document.getElementById('bo-form');
        if (!isAll) {
          if (boFormEl) boFormEl.style.display = 'none';
          return origRenderStat.apply(this, arguments);
        }
        renderAllOrdersTab();
      };
      window.renderStat.__boAllTabPatched = true;
    }

    // 3. 统一《订单详情》弹窗（#m-cd）双取消口径与「--」无数据占位
    if (typeof window.openCd === 'function' && !window.openCd.__boPatched) {
      const origOpenCd = window.openCd;
      window.openCd = function () {
        const fromBo = FROM_BO_CD;
        FROM_BO_CD = false;
        window.__CD_FROM_BO = fromBo;
        return origOpenCd.apply(this, arguments);
      };
      window.openCd.__boPatched = true;
    }

    if (typeof window.cdRows === 'function' && !window.cdRows.__boPatched) {
      const origCdRows = window.cdRows;
      window.cdRows = function () {
        if (window.__CD_FROM_BO && !CD_B) {
          const os = ORDERS.filter(o => {
            if (o.batch || o.sc !== CD_SC) return false;
            const g = resolveOrderGroup(o);
            return g && g.kind === 'pre' && g.st === CD_ST;
          });
          return os.map(o => {
            const its = o.items || [];
            const rf = its.filter(x => x.st === '已退款');
            const ok = its.filter(x => x.st !== '已退款');
            return {
              no: o.no, o, t: cdTs(o), gi: gradeOf(o.cls), tel: parentTel(o.parent),
              cards: its.length, free: its.filter(x => x.free).length, paid: its.filter(x => !x.free).length,
              rfn: rf.length, rfEpc: rf.map(x => x.epc).filter(Boolean),
              epc: ok.map(x => x.epc).filter(Boolean),
              qr: ok.filter(x => x.bg).map(x => qrUrl(x.bg)),
            };
          }).filter(r =>
            (CD.g === '' || r.gi === +CD.g) &&
            (!CD.c || r.o.cls === CD.c) &&
            (!CD.stu || r.o.stu.includes(CD.stu)) &&
            (!CD.pa || r.o.parent.includes(CD.pa) || r.tel === CD.pa) &&
            (!CD.d1 || r.t.slice(0, 10) >= CD.d1) &&
            (!CD.d2 || r.t.slice(0, 10) <= CD.d2)
          ).sort((x, y) => x.t < y.t ? 1 : x.t > y.t ? -1 : 0);
        }
        return origCdRows.apply(this, arguments);
      };
      window.cdRows.__boPatched = true;
    }

    if (typeof window.renderCd === 'function' && !window.renderCd.__boEmptyDashPatched) {
      const origRenderCd = window.renderCd;
      window.renderCd = function () {
        const res = origRenderCd.apply(this, arguments);
        try {
          const cdTb = document.getElementById('cd-tb');
          if (cdTb) {
            cdTb.querySelectorAll('td').forEach(td => {
              if (td.children.length === 0 && td.textContent.trim() === '—') {
                td.innerHTML = '<span style="color:#9AA3B2">--</span>';
              }
            });
          }
        } catch {}
        return res;
      };
      window.renderCd.__boEmptyDashPatched = true;
    }

    if (typeof window.cdShip === 'function' && !window.cdShip.__boEmptyDashPatched) {
      const origCdShip = window.cdShip;
      window.cdShip = function () {
        const res = origCdShip.apply(this, arguments);
        try {
          const shipEl = document.getElementById('mcd-ship');
          if (shipEl) {
            shipEl.querySelectorAll('span').forEach(sp => {
              if (sp.children.length === 0 && sp.textContent.trim() === '—') {
                sp.textContent = '--';
              }
            });
          }
        } catch {}
        return res;
      };
      window.cdShip.__boEmptyDashPatched = true;
    }

    // 4. 注册联想下拉配置（学校名称 / 代理商）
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

    // 5. 拦截确认下单提交：记录真实确认下单时间（展示精确到秒，排序精确到毫秒），与各页签实时同步
    if (typeof window.stConfirmDo === 'function' && !window.stConfirmDo.__boPatched) {
      const origConfirmDo = window.stConfirmDo;
      window.stConfirmDo = function () {
        const prev = new Set((typeof ORDERS !== 'undefined' ? ORDERS : []).map(o => o.batch).filter(Boolean));
        const res = origConfirmDo.apply(this, arguments);
        try {
          const created = (typeof ORDERS !== 'undefined' ? ORDERS : []).find(o => o.batch && !prev.has(o.batch));
          if (created && created.batch) {
            const baseNow = typeof nowFull === 'function'
              ? nowFull()
              : (() => {
                  const d = new Date(), p = n => String(n).padStart(2, '0');
                  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
                })();
            window.__P2_BATCH_CONFIRM_TS = window.__P2_BATCH_CONFIRM_TS || {};
            window.__P2_BATCH_CONFIRM_TS[created.batch] = {
              display: baseNow,
              exact: `${baseNow}.${String(Date.now() % 1000).padStart(3, '0')}`,
            };
            if (typeof renderStat === 'function') renderStat();
          }
        } catch {}
        return res;
      };
      window.stConfirmDo.__boPatched = true;
    }

    // 6. 兼容旧路由参数（page=batchOrders 或 statTab=all）并立即刷新办理统计页签栏
    const sp = new URLSearchParams(location.search);
    const p = sp.get('page') || location.hash.replace(/^#/, '').split('/')[0];
    const statTabParam = sp.get('statTab') || (p === 'batchOrders' ? 'all' : '');
    if (p === 'batchOrders' && typeof window.switchPage === 'function') {
      window.switchPage('stat');
    }
    if (statTabParam && typeof window.stTab === 'function') {
      window.stTab(statTabParam);
    } else if (typeof window.renderStat === 'function') {
      window.renderStat();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', registerIntegrations, { once: true });
  } else {
    registerIntegrations();
  }
})();

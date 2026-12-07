/* 办理统计全量核对补齐模块（六页签 + 运营模式标签 + 行数徽标 + 未办/办理详情 + 制作包导出 + 发货 + 订单详情脱敏水印与物流轨迹） */
(() => {
  'use strict';

  const TABS = ['办理汇总', '待确认', '待生产', '生产中', '已发货', '已收货'];
  const YEARS = [
    { id: '2026', name: '2026-2027学年' },
    { id: '2025', name: '2025-2026学年' },
    { id: '2024', name: '2024-2025学年' },
  ];
  const AGENT_MAP = {
    0: { mode: '直营', agent: '' },
    1: { mode: '代理', agent: '杭州启航教育' },
    2: { mode: '代理', agent: '厦门代理商（演示）' },
    3: { mode: '直营', agent: '' },
    4: { mode: '代理', agent: '苏州博睿校园服务' },
    5: { mode: '代理', agent: '杭州启航教育' },
  };
  const ALL_AGENTS = ['杭州启航教育', '厦门代理商（演示）', '苏州博睿校园服务'];
  const schoolMeta = idx => AGENT_MAP[idx] || { mode: '直营', agent: '' };
  const modeTag = idx => {
    const m = schoolMeta(idx);
    return m.mode === '代理'
      ? `<span class="tag tag-b" title="代理商：${esc(m.agent)}" style="margin-right:5px;cursor:help">代理</span>`
      : `<span class="tag tag-g" style="margin-right:5px">直营</span>`;
  };
  const schoolWithTag = idx => `${modeTag(idx)}${esc(SCH[idx] || '未知学校')}`;
  const maskPhone = p => {
    const s = String(p || '');
    return s.length >= 7 ? s.slice(0, 3) + '****' + s.slice(-4) : s;
  };
  const fmtMinute = () => {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const plusDays = (n) => {
    const d = new Date(Date.now() + n * 86400000);
    const p = x => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  // 为每条订单补齐学年字段（兼容前两学年演示）
  if (typeof orders !== 'undefined' && Array.isArray(orders)) {
    orders.forEach((o, i) => {
      if (!o.academicYear) o.academicYear = i % 9 === 0 ? 2025 : 2026;
    });
  }

  // 各页签独立筛选状态（查询生效 + 草稿联动）
  const defaultTabQ = ti => ({
    year: '2026',
    r0: '', r1: '', r2: '',
    school: '',
    grade: '',
    cls: '',
    mode: '',
    agent: '',
    batch: '',
    timeType: ti === 4 ? '按发货时间' : ti === 5 ? '按收货时间' : '按确认下单时间',
    d1: '', d2: '',
  });
  const ST = {
    applied: Array.from({ length: 6 }, (_, i) => defaultTabQ(i)),
    draft: Array.from({ length: 6 }, (_, i) => defaultTabQ(i)),
    page: [1, 1, 1, 1, 1, 1],
    size: [20, 20, 20, 20, 20, 20],
    groupsByTab: [[], [], [], [], [], []],
    // 弹窗会话态
    missingCtx: null, // { school, year, grade, cls, backToDrill, q, page, size }
    drillCtx: null,   // { school, year, grade, cls, draftGrade, draftCls, mode:'class'|'student', classKey:'', studentQ:'', page:1, size:10 }
    prodCtx: null,    // { status, school, batch, orders, q, draft, page, size, revealedPhones:Set, loggedPhones:Set, loggedPhotos:Set, logisticsOpen:false }
    exportCtx: null,  // { batch, school, orders, expireAt }
    shipCtx: null,    // { batch, school, orders, carrier, tracking, trackMsg, trackOk }
    confirmCtx: null, // { school, orders }
  };

  function schoolCandidates(q) {
    return SCH.map((name, idx) => ({ idx, name, reg: REG[idx] || '', ...schoolMeta(idx) })).filter(s => {
      if (q.r0 && !s.reg.startsWith(q.r0)) return false;
      if (q.r1 && !s.reg.includes(q.r1)) return false;
      if (q.r2 && !s.reg.includes(q.r2)) return false;
      if (q.mode && s.mode !== q.mode) return false;
      if (q.agent && s.agent !== q.agent) return false;
      return true;
    });
  }

  function regionParts(level, q) {
    const all = REG.map(r => r.split(' '));
    if (level === 0) return [...new Set(all.map(a => a[0]).filter(Boolean))];
    if (level === 1) return q.r0 ? [...new Set(all.filter(a => a[0] === q.r0).map(a => a[1]).filter(Boolean))] : [];
    return q.r0 && q.r1 ? [...new Set(all.filter(a => a[0] === q.r0 && a[1] === q.r1).map(a => a[2]).filter(Boolean))] : [];
  }

  function gradesForSchool(schoolIdx) {
    if (schoolIdx === '' || schoolIdx == null) return [];
    const set = new Set(orders.filter(o => o.school === Number(schoolIdx)).map(o => o.grade));
    return OPTS['年级'].filter(g => set.has(g));
  }

  function classesForSchoolGrade(schoolIdx, grade) {
    if (schoolIdx === '' || !grade) return [];
    const set = new Set(orders.filter(o => o.school === Number(schoolIdx) && o.grade === grade).map(o => o.cls));
    return [...set].sort();
  }

  // 生成某校某班在读学生池（用于计算未办学生明细）
  function rosterForSchool(schoolIdx, gradeFilter = '', clsFilter = '') {
    const grades = gradeFilter ? [gradeFilter] : OPTS['年级'].slice(0, 4);
    const classes = clsFilter ? [clsFilter] : ['1班', '2班', '3班'];
    const list = [];
    let seq = 0;
    grades.forEach((g, gi) => {
      classes.forEach((c, ci) => {
        for (let k = 0; k < 5; k++) {
          seq++;
          const name = KID[(schoolIdx * 3 + gi * 2 + ci + k) % KID.length] + (k >= 2 ? String(k) : '');
          list.push({ id: `R-${schoolIdx}-${g}-${c}-${k}`, name, grade: g, cls: c });
        }
      });
    });
    return list;
  }

  function filterOrdersForTab(ti, q) {
    return orders.filter(o => {
      if (window.ZxhDataAccess?.canSchool(o.school) === false) return false;
      if (ti === 0) {
        if (o.status === '已取消') return false;
        if (q.year && String(o.academicYear || 2026) !== String(q.year)) return false;
        if (q.grade && o.grade !== q.grade) return false;
        if (q.cls && o.cls !== q.cls) return false;
      } else {
        if (o.status !== TABS[ti]) return false;
        if ((ti === 1 || ti === 2) && liveBadges(o).length === 0) return false;
      }
      const reg = REG[o.school] || '';
      if (q.r0 && !reg.startsWith(q.r0)) return false;
      if (q.r1 && !reg.includes(q.r1)) return false;
      if (q.r2 && !reg.includes(q.r2)) return false;
      const meta = schoolMeta(o.school);
      if (q.mode && meta.mode !== q.mode) return false;
      if (q.agent && meta.agent !== q.agent) return false;
      if (q.school !== '' && String(o.school) !== String(q.school)) return false;
      if (ti >= 3) {
        if (q.batch && !String(o.batch || '').toLowerCase().includes(q.batch.trim().toLowerCase())) return false;
        const raw = ti === 3
          ? o.confirmTime
          : (q.timeType === '按确认下单时间' ? o.confirmTime : q.timeType === '按发货时间' ? o.shipTime : o.receiveTime);
        const day = String(raw || '').slice(0, 10);
        if (q.d1 && day < q.d1) return false;
        if (q.d2 && day > q.d2) return false;
      }
      return true;
    });
  }

  function buildTabGroups(ti, q) {
    const matches = filterOrdersForTab(ti, q);
    if (ti >= 3) {
      const map = new Map();
      matches.forEach(o => {
        const key = o.batch || ('B-' + o.id);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(o);
      });
      const sortKey = g => {
        const o = g[0];
        return ti === 3 ? o.confirmTime : ti === 4 ? o.shipTime : o.receiveTime;
      };
      return { matches, groups: [...map.values()].sort((a, b) => String(sortKey(b)).localeCompare(String(sortKey(a)))) };
    }
    if (ti === 0) {
      const cands = schoolCandidates(q).filter(s => q.school === '' || String(s.idx) === String(q.school));
      const groups = cands.map(s => ({ school: s.idx, orders: matches.filter(o => o.school === s.idx) }));
      return { matches, groups };
    }
    const map = new Map();
    matches.forEach(o => {
      if (!map.has(o.school)) map.set(o.school, []);
      map.get(o.school).push(o);
    });
    return { matches, groups: [...map.values()] };
  }

  function renderFilters(ti) {
    const d = ST.draft[ti];
    const r0Opts = regionParts(0, d);
    const r1Opts = regionParts(1, d);
    const r2Opts = regionParts(2, d);
    const cands = schoolCandidates(d);
    const grades = gradesForSchool(d.school);
    const clss = classesForSchoolGrade(d.school, d.grade);

    const fi = (label, html, span2 = false) => `<div class="fi ${span2 ? 'span2' : ''}"><label>${label}</label><div class="ctl">${html}</div></div>`;
    const mkSel = (k, opts, val, empty = '全部', disabled = false) =>
      `<select class="sel" data-sh-f="${k}" ${disabled ? 'disabled' : ''}>${empty !== null ? `<option value="">${empty}</option>` : ''}${opts.map(o => {
        const v = typeof o === 'object' ? o.id : o;
        const t = typeof o === 'object' ? o.name : o;
        return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(t)}</option>`;
      }).join('')}</select>`;

    const items = [];
    if (ti === 0) items.push(fi('办理学年', mkSel('year', YEARS, d.year, null)));
    items.push(fi('所在区域', [
      mkSel('r0', r0Opts, d.r0, '省'),
      mkSel('r1', r1Opts, d.r1, '市', !d.r0),
      mkSel('r2', r2Opts, d.r2, '区/县', !d.r1),
    ].join(''), true));
    items.push(fi('学校名称', mkSel('school', cands.map(s => ({ id: s.idx, name: s.name })), d.school, '全部学校')));
    if (ti === 0) {
      items.push(fi('年级', mkSel('grade', grades, d.grade, '全部年级', d.school === '')));
      items.push(fi('班级', mkSel('cls', clss, d.cls, '全部班级', !d.grade)));
    }
    if (ti >= 3) {
      items.push(fi('订单批次号', `<input class="ipt" data-sh-f="batch" value="${esc(d.batch)}" placeholder="请输入订单批次号">`));
    }
    items.push(fi('运营模式', mkSel('mode', ['直营', '代理'], d.mode, '全部模式')));
    items.push(fi('代理商', mkSel('agent', ALL_AGENTS, d.agent, '全部代理商', d.mode === '直营')));

    if (ti === 3) {
      items.push(fi('确认下单时间', `<input class="ipt" type="date" data-sh-f="d1" value="${esc(d.d1)}" max="${esc(d.d2)}"><span>至</span><input class="ipt" type="date" data-sh-f="d2" value="${esc(d.d2)}" min="${esc(d.d1)}">`, true));
    } else if (ti === 4 || ti === 5) {
      const timeOpts = ti === 4 ? ['按发货时间', '按确认下单时间'] : ['按收货时间', '按发货时间', '按确认下单时间'];
      items.push(fi('时间筛选', `${mkSel('timeType', timeOpts, d.timeType, null)}<input class="ipt" type="date" data-sh-f="d1" value="${esc(d.d1)}" max="${esc(d.d2)}"><span>至</span><input class="ipt" type="date" data-sh-f="d2" value="${esc(d.d2)}" min="${esc(d.d1)}">`, true));
    }

    return `<div class="filters"><div class="fgrid">${items.join('')}</div><div class="factions"><button type="button" class="btn pri" data-sh="query">查询</button><button type="button" class="btn" data-sh="reset">重置</button></div></div>`;
  }

  function renderPager(total, page, size, key) {
    const pages = Math.max(1, Math.ceil(total / size));
    const cur = Math.min(Math.max(1, page), pages);
    if (!total) return '';
    return `<div class="pager"><span>共 ${total} 条数据</span><span class="sp"></span>
      <select class="sel" data-sh-size="${key}" style="width:86px">${[10, 20, 50].map(n => `<option value="${n}" ${n === size ? 'selected' : ''}>${n} 条/页</option>`).join('')}</select>
      <button type="button" class="btn sm" data-sh="pg:${key}:${cur - 1}" ${cur <= 1 ? 'disabled' : ''}>‹</button>
      <span>${cur} / ${pages}</span>
      <button type="button" class="btn sm" data-sh="pg:${key}:${cur + 1}" ${cur >= pages ? 'disabled' : ''}>›</button>
    </div>`;
  }

  function renderMainStats() {
    const ti = state.tabIdx.statisticsHandle || 0;
    // 实时计算各页签行数（除办理汇总外，页签名后带行数）
    const tabCounts = TABS.map((_, idx) => {
      const res = buildTabGroups(idx, ST.applied[idx]);
      ST.groupsByTab[idx] = res.groups;
      return { count: res.groups.length, matches: res.matches, groups: res.groups };
    });

    const cur = tabCounts[ti];
    const q = ST.applied[ti];
    const page = ST.page[ti];
    const size = ST.size[ti];
    const tabsHtml = `<div class="rtabs">${TABS.map((name, i) => `<span class="${i === ti ? 'on' : ''}" data-sh="tab:${i}">${name}${i > 0 ? `（${tabCounts[i].count}）` : ''}</span>`).join('')}</div>`;
    let h = tabsHtml + renderFilters(ti);

    if (ti === 1) h += '<div class="info">待学校确认校徽办理信息是否准确</div>';
    if (ti === 2) h += '<div class="info">确认下单后将锁定订单批次，请在「生产中」导出明细交厂商生产</div>';

    let cols = [], rows = [];
    if (ti === 0) {
      const mAll = metrics(cur.matches);
      const yrLabel = YEARS.find(y => y.id === q.year)?.name || '2026-2027学年';
      h += `<div class="summary"><span class="tt">汇总统计</span><span>办理学年：<b>${esc(yrLabel)}</b></span><span>办理人数：<b>${mAll.people}</b></span><span>办理张数：<b>${mAll.total}</b></span><span>赠送张数：<b>${mAll.gift}</b></span><span>付费张数：<b>${mAll.paid}</b></span></div>`;
      cols = ['所在区域', '学校名称', '年级/班级', '在读学生数', '未办人数', '办理人数', '赠送张数', '付费张数', '人均张数', '总张数', '操作'];
      rows = cur.groups.map((g, i) => {
        const m = metrics(g.orders);
        const roster = rosterForSchool(g.school, q.grade, q.cls);
        const missingCnt = Math.max(0, roster.length - m.people);
        const scopeTxt = q.grade ? (q.cls ? `${q.grade} / ${q.cls}` : `${q.grade} / 全部班级`) : '全部';
        return [
          REG[g.school],
          schoolWithTag(g.school),
          scopeTxt,
          roster.length,
          missingCnt > 0 ? `<a class="lk" data-sh="missing:${g.school}">${missingCnt}</a>` : '0',
          m.people,
          m.gift,
          m.paid,
          m.people ? (m.total / m.people).toFixed(2) : '—',
          m.total,
          `<a class="lk" data-sh="drill:${g.school}">办理详情</a>`,
        ];
      });
    } else if (ti === 1 || ti === 2) {
      cols = ['所在区域', '学校名称', '订单数', '办理张数', '赠送张数', '付费张数', '付费金额', '操作'];
      rows = cur.groups.map((os, i) => {
        const o = os[0], m = metrics(os);
        const ops = `<a class="lk" data-sh="prod:${ti}:${i}">查看</a>` + (ti === 2 ? `<a class="lk" data-sh="confirmOpen:${i}">确认下单</a>` : '');
        return [REG[o.school], schoolWithTag(o.school), m.orders, m.total, m.gift, m.paid, yuan(m.amount), ops];
      });
    } else {
      const timeCols = ti === 3 ? ['确认下单时间'] : ti === 4 ? ['确认下单时间', '发货时间'] : ['确认下单时间', '发货时间', '收货时间'];
      cols = ['订单批次号', '学校名称', ...timeCols, '订单数', '办理人数', '办理张数', '赠送张数', '付费张数', '付费金额', '退款张数', '退款金额', '操作'];
      rows = cur.groups.map((os, i) => {
        const o = os[0], m = metrics(os);
        const timeVals = ti === 3 ? [o.confirmTime] : ti === 4 ? [o.confirmTime, o.shipTime] : [o.confirmTime, o.shipTime, o.receiveTime];
        const ops = `<a class="lk" data-sh="expOpen:${ti}:${i}">明细导出</a>` + (ti === 3 ? `<a class="lk" data-sh="shipOpen:${i}">发货</a>` : '') + `<a class="lk" data-sh="prod:${ti}:${i}">查看</a>`;
        return [o.batch, schoolWithTag(o.school), ...timeVals, m.orders, m.people, m.total, m.gift, m.paid, yuan(m.amount), m.refund, yuan(m.refundAmount), ops];
      });
    }

    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / size));
    ST.page[ti] = Math.min(Math.max(1, page), pages);
    const slice = rows.slice((ST.page[ti] - 1) * size, ST.page[ti] * size);
    return h + gridTable(cols, slice) + renderPager(total, ST.page[ti], size, 'main');
  }

  // ===== 弹窗 1：未办学生明细 =====
  function renderMissingModal() {
    const c = ST.missingCtx;
    if (!c) return;
    const regParts = (REG[c.school] || '').split(' ');
    const cityDistrict = (regParts[1] || '') + (regParts[2] || '');
    const title = `未办学生明细-${cityDistrict}${SCH[c.school]}-${c.grade || '全部年级'}-${c.cls || '全部班级'}`;
    const yrLabel = YEARS.find(y => y.id === c.year)?.name || '2026-2027学年';
    const doneNames = new Set(orders.filter(o => o.school === c.school && o.status !== '已取消' && String(o.academicYear || 2026) === String(c.year)).map(o => o.student));
    const allMissing = rosterForSchool(c.school, c.grade, c.cls).filter(s => !doneNames.has(s.name));
    const filtered = allMissing.filter(s => !c.q || s.name.includes(c.q.trim()));
    const pages = Math.max(1, Math.ceil(filtered.length / c.size));
    c.page = Math.min(Math.max(1, c.page), pages);
    const rows = filtered.slice((c.page - 1) * c.size, c.page * c.size).map((s, i) => [(c.page - 1) * c.size + i + 1, esc(s.name), esc(s.grade), esc(s.cls)]);

    const body = `
      <div class="summary"><span class="tt">统计范围</span><span>办理学年：<b>${esc(yrLabel)}</b></span><span>未办人数：<b>${allMissing.length}</b> 人</span></div>
      <div class="compact">
        <input class="ipt" data-sh-m="missingQ" value="${esc(c.q)}" placeholder="请输入学生姓名" style="width:220px">
        <button type="button" class="btn pri" data-sh="missingQuery">查询</button>
        <button type="button" class="btn" data-sh="missingReset">重置</button>
        <span style="flex:1"></span>
        <button type="button" class="btn" data-sh="missingExportAsk">导出</button>
      </div>
      ${gridTable(['序号', '学生姓名', '年级', '班级'], rows)}
      ${renderPager(filtered.length, c.page, c.size, 'missing')}
    `;
    modal(title, body, [['关闭', 'shClose']], 3);
    layer.querySelector('.x').dataset.do = 'shClose';
  }

  // ===== 弹窗 2：办理详情（班级统计 + 弹层内切换学生明细） =====
  function renderDrillModal() {
    const c = ST.drillCtx;
    if (!c) return;
    const yrLabel = YEARS.find(y => y.id === c.year)?.name || '2026-2027学年';
    const titleHtml = `办理详情-${esc(SCH[c.school])} ${modeTag(c.school)}`;

    if (c.mode === 'class') {
      const allSchoolOrders = orders.filter(o => o.school === c.school && o.status !== '已取消' && String(o.academicYear || 2026) === String(c.year) && (!c.grade || o.grade === c.grade) && (!c.cls || o.cls === c.cls));
      const m = metrics(allSchoolOrders);
      const grades = OPTS['年级'].slice(0, 4);
      const clss = ['1班', '2班', '3班'];
      const gList = c.grade ? [c.grade] : grades;
      const cList = c.cls ? [c.cls] : clss;
      const rows = [];
      gList.forEach(g => {
        cList.forEach(cl => {
          const os = allSchoolOrders.filter(o => o.grade === g && o.cls === cl);
          const cm = metrics(os);
          const enrolled = rosterForSchool(c.school, g, cl).length;
          const miss = Math.max(0, enrolled - cm.people);
          rows.push([
            g, cl, enrolled,
            miss > 0 ? `<a class="lk" data-sh="drillMissing:${g}|${cl}">${miss}</a>` : '0',
            cm.people, cm.gift, cm.paid,
            cm.people ? (cm.total / cm.people).toFixed(2) : '—',
            cm.total,
            `<a class="lk" data-sh="drillStu:${g}|${cl}">查看明细</a>`,
          ]);
        });
      });

      const body = `
        <div class="summary"><span class="tt">汇总统计</span><span>办理学年：<b>${esc(yrLabel)}</b></span><span>办理人数：<b>${m.people}</b></span><span>办理张数：<b>${m.total}</b></span><span>赠送张数：<b>${m.gift}</b></span><span>付费张数：<b>${m.paid}</b></span></div>
        <div class="info" style="margin-bottom:12px">按办理学年及年级、班级 ID 查询；如所选学年尚未生效，仍可包含已提前办理的在校学生。</div>
        <div class="filters"><div class="fgrid">
          <div class="fi"><label>办理学年</label><div class="ctl"><input class="ipt" value="${esc(yrLabel)}" disabled></div></div>
          <div class="fi"><label>年级</label><div class="ctl"><select class="sel" data-sh-m="drillGrade"><option value="">全部年级</option>${grades.map(g => `<option value="${g}" ${c.draftGrade === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div></div>
          <div class="fi"><label>班级</label><div class="ctl"><select class="sel" data-sh-m="drillCls" ${!c.draftGrade ? 'disabled' : ''}><option value="">全部班级</option>${clss.map(cl => `<option value="${cl}" ${c.draftCls === cl ? 'selected' : ''}>${cl}</option>`).join('')}</select></div></div>
        </div><div class="factions"><button type="button" class="btn pri" data-sh="drillQuery">查询</button><button type="button" class="btn" data-sh="drillReset">重置</button></div></div>
        ${gridTable(['年级', '班级', '在读学生数', '未办人数', '办理人数', '赠送张数', '付费张数', '人均张数', '总张数', '操作'], rows)}
      `;
      modal('办理详情', body, [['关闭', 'shClose']], 3);
      layer.querySelector('.dh').innerHTML = `${titleHtml}<span class="x" data-do="shClose">×</span>`;
    } else {
      const [g, cl] = c.classKey.split('|');
      const os = orders.filter(o => o.school === c.school && o.status !== '已取消' && o.grade === g && o.cls === cl);
      const stuMap = new Map();
      os.forEach(o => {
        if (!stuMap.has(o.student)) stuMap.set(o.student, []);
        stuMap.get(o.student).push(o);
      });
      const list = [...stuMap.entries()].map(([name, arr]) => {
        const m = metrics(arr);
        const lastTime = arr.map(x => x.created).sort().at(-1) || '';
        return { name, total: m.total, gift: m.gift, paid: m.paid, times: arr.length, lastTime };
      }).filter(x => !c.studentQ || x.name.includes(c.studentQ.trim()))
        .sort((a, b) => String(b.lastTime).localeCompare(String(a.lastTime)));

      const body = `
        <div style="margin-bottom:10px;display:flex;align-items:center;gap:12px">
          <a class="lk" data-sh="drillBack">← 返回</a>
          <span style="color:var(--t2)">当前：${esc(SCH[c.school])} · ${esc(g)} ${esc(cl)}</span>
        </div>
        <div class="compact">
          <input class="ipt" data-sh-m="drillStuQ" value="${esc(c.studentQ)}" placeholder="请输入学生姓名" style="width:220px">
          <button type="button" class="btn pri" data-sh="drillStuQuery">查询</button>
          <button type="button" class="btn" data-sh="drillStuReset">重置</button>
        </div>
        ${gridTable(['序号', '学生姓名', '办理张数', '赠送张数', '付费张数', '办理次数', '最近一次下单时间'], list.map((x, i) => [i + 1, esc(x.name), x.total, x.gift, x.paid, x.times, x.lastTime]))}
      `;
      modal('学生明细', body, [['关闭', 'shClose']], 3);
      layer.querySelector('.dh').innerHTML = `${titleHtml} · ${esc(g)}${esc(cl)}<span class="x" data-do="shClose">×</span>`;
    }
  }

  // ===== 弹窗 3：导出制作明细 =====
  function renderExportModal() {
    const c = ST.exportCtx;
    if (!c) return;
    const byStyle = new Map();
    c.orders.forEach(o => {
      const k = o.style || '别针款-方形';
      if (!byStyle.has(k)) byStyle.set(k, []);
      byStyle.get(k).push(o);
    });
    const packs = [...byStyle.entries()].map(([style, os]) => {
      const people = new Set(os.map(o => o.studentId)).size;
      const sizeMb = (people * 1.35 + 2.4).toFixed(1);
      return { name: `${c.batch}_【${style}】智能校徽_完整字段版.zip`, people, sizeMb: Number(sizeMb), os, style };
    });
    const totalPeople = packs.reduce((s, p) => s + p.people, 0);
    const totalMb = packs.reduce((s, p) => s + p.sizeMb, 0).toFixed(1);

    const body = `
      <p class="context" style="margin-bottom:10px">${esc(SCH[c.school])} · ${esc(c.batch)}</p>
      <div class="info" style="display:flex;align-items:center;justify-content:space-between;width:100%;margin-bottom:12px">
        <span>本批次制作包已生成，文件保留截止时间：<b>${esc(c.expireAt)}</b>（生成后保留 7 天）</span>
        <button type="button" class="btn sm" data-sh="expRegen">重新生成制作包</button>
      </div>
      <div style="font-size:12.5px;color:var(--t2);margin-bottom:8px">合计：办理人数 <b>${totalPeople}</b> 人 · 文件总大小 <b>${totalMb} MB</b></div>
      ${gridTable(['制作包名称', '办理人数', '文件大小', '操作'], packs.map((p, i) => [esc(p.name), `${p.people} 人`, `${p.sizeMb.toFixed(1)} MB`, `<a class="lk" data-sh="expDown:${i}">下载</a>`]))}
    `;
    modal('导出制作明细', body, [['关闭', 'shClose']], 3);
    layer.querySelector('.x').dataset.do = 'shClose';
  }

  // ===== 弹窗 4：确认下单 =====
  function renderConfirmBatchModal() {
    const c = ST.confirmCtx;
    if (!c) return;
    const o = c.orders[0];
    const body = `
      <div class="warnbar">请确认学校收货地址，若地址有误，请联系学校进行更改</div>
      ${kv([
        ['学校', schoolWithTag(c.school)],
        ['收货人', esc(o.contact)],
        ['收货人联系方式', esc(o.contactPhone)],
        ['收货地址', esc(String(o.address || '').slice(0, 50))],
      ])}
    `;
    modal('确认下单', body, [['取消', 'shClose'], ['确定', 'shConfirmSave', true]], 1);
    layer.querySelector('.x').dataset.do = 'shClose';
  }

  // ===== 弹窗 5：发货 =====
  function renderShipModal() {
    const c = ST.shipCtx;
    if (!c) return;
    const carriers = OPTS['承运商'].filter(x => x !== 'EMS');
    const canTrack = !!(c.carrier && c.tracking.trim());
    const body = `
      ${kv([['订单批次', esc(c.batch)], ['学校', schoolWithTag(c.school)]])}
      <div class="frm" style="margin-top:10px">
        ${field('承运商', `<select class="sel" data-sh-m="shipCarrier"><option value="">请选择承运商</option>${carriers.map(x => `<option value="${esc(x)}" ${c.carrier === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`, true)}
        ${field('物流单号', `<input class="ipt" data-sh-m="shipTracking" value="${esc(c.tracking)}" placeholder="8–20位字母或数字（自动转大写）" maxlength="20">`, true)}
        ${field('', `<button type="button" class="btn" data-sh="shipTrack" ${canTrack ? '' : 'disabled'}>查询</button>`)}
      </div>
      ${c.trackMsg ? `<p class="tip" style="color:${c.trackOk ? '#018830' : '#d97706'};margin-top:6px">${esc(c.trackMsg)}</p>` : ''}
    `;
    modal('发货', body, [['取消', 'shClose'], ['确定', 'shShipSave', true]], 1);
    layer.querySelector('.x').dataset.do = 'shClose';
  }

  // ===== 弹窗 6：办理统计订单详情（含脱敏眼睛、模糊证件照水印、物流信息与浮层、5（赠送1，付费4）退款拆解） =====
  function watermarkSvg(name, user, time) {
    const wm = `${name} ${user} · ${time}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="520" viewBox="0 0 420 520"><rect width="420" height="520" fill="#e8eef7"/><circle cx="210" cy="185" r="68" fill="#94a3b8"/><path d="M95 430c18-88 68-130 115-130s97 42 115 130z" fill="#94a3b8"/><g fill="rgba(15,23,42,0.28)" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="14" transform="rotate(-28 210 260)"><text x="-40" y="60">${wm}    ${wm}</text><text x="-60" y="150">${wm}    ${wm}</text><text x="-40" y="240">${wm}    ${wm}</text><text x="-60" y="330">${wm}    ${wm}</text><text x="-40" y="420">${wm}    ${wm}</text><text x="-60" y="510">${wm}    ${wm}</text></g></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  const BLUR_PLACEHOLDER = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="48" viewBox="0 0 36 48"><defs><filter id="b"><feGaussianBlur stdDeviation="2.2"/></filter></defs><rect width="36" height="48" rx="4" fill="#dbe5f4"/><g filter="url(#b)"><circle cx="18" cy="17" r="7" fill="#64748b"/><path d="M6 42c2-10 7-15 12-15s10 5 12 15z" fill="#64748b"/></g></svg>');

  function renderProdModal() {
    const c = ST.prodCtx;
    if (!c) return;
    const post = ['生产中', '已发货', '已收货'].includes(c.status);
    const shipped = ['已发货', '已收货'].includes(c.status);
    const grades = [...new Set(c.orders.map(o => o.grade))];
    const clss = c.draft.grade ? [...new Set(c.orders.filter(o => o.grade === c.draft.grade).map(o => o.cls))] : [];

    const filtered = c.orders.filter(o => {
      const q = c.q;
      if (q.grade && o.grade !== q.grade) return false;
      if (q.cls && o.cls !== q.cls) return false;
      if (q.student && !o.student.includes(q.student.trim())) return false;
      if (q.parent) {
        const kw = q.parent.trim();
        if (/^\d+$/.test(kw)) {
          if (kw.length !== 11 || String(o.phone) !== kw) return false;
        } else if (!o.parent.includes(kw)) return false;
      }
      const d = String(o.created || '').slice(0, 10);
      if (q.d1 && d < q.d1) return false;
      if (q.d2 && d > q.d2) return false;
      return true;
    }).sort((a, b) => String(b.created).localeCompare(String(a.created)));

    const pages = Math.max(1, Math.ceil(filtered.length / c.size));
    c.page = Math.min(Math.max(1, c.page), pages);
    const pageRows = filtered.slice((c.page - 1) * c.size, c.page * c.size);

    const o0 = c.orders[0];
    const logisticsBar = shipped ? `
      <div style="position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:14px;background:#f7f9fc;border:1px solid var(--line);border-radius:6px;padding:9px 14px;margin-bottom:12px;font-size:12.5px">
        <span>承运商：<b>${esc(o0.carrier || '顺丰速运')}</b></span>
        <span>物流单号：<b class="mono">${esc(o0.tracking || 'SF12345678001')}</b> <a class="lk" data-sh="copyTrack:${esc(o0.tracking || 'SF12345678001')}">复制</a></span>
        <span>发货时间：<b>${esc(o0.shipTime || '')}</b></span>
        <span>物流状态：<span class="tag ${c.status === '已收货' ? 'tag-g' : 'tag-b'}">${c.status === '已收货' ? '已签收' : '运输中'}</span></span>
        <button type="button" class="btn sm" data-sh="toggleLogistics" style="margin-left:auto">查看物流 ▾</button>
        ${c.logisticsOpen ? `<div id="sh-logistics-pop" style="position:absolute;right:12px;top:44px;width:360px;background:#fff;border:1px solid var(--line);border-radius:8px;box-shadow:0 12px 28px rgba(0,0,0,.16);padding:12px 14px;z-index:40">
          <div style="font-weight:600;margin-bottom:8px;display:flex;justify-content:space-between"><span>物流轨迹</span><span style="color:var(--t3);font-weight:400">${esc(o0.carrier)} · ${esc(o0.tracking)}</span></div>
          <div style="display:flex;flex-direction:column;gap:8px;font-size:12px;color:var(--t2)">
            ${c.status === '已收货' ? `<div><b style="color:#018830">【已签收】</b> ${esc(o0.receiveTime)} · ${esc(SCH[c.school])}门卫室已签收</div>` : ''}
            <div><b>【派件中】</b> ${esc(o0.shipTime)} · 派件员正在派送至 ${esc(SCH[c.school])}</div>
            <div><b>【运输中】</b> ${esc(o0.shipTime)} · 快件已到达区域集散中心</div>
            <div><b>【已揽收】</b> ${esc(o0.shipTime)} · ${esc(o0.carrier)}已揽收</div>
          </div>
        </div>` : ''}
      </div>` : '';

    const filterHtml = `<div class="filters"><div class="fgrid">
      <div class="fi"><label>年级</label><div class="ctl"><select class="sel" data-sh-m="prodGrade"><option value="">全部年级</option>${grades.map(g => `<option value="${g}" ${c.draft.grade === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div></div>
      <div class="fi"><label>班级</label><div class="ctl"><select class="sel" data-sh-m="prodCls" ${!c.draft.grade ? 'disabled' : ''}><option value="">全部班级</option>${clss.map(cl => `<option value="${cl}" ${c.draft.cls === cl ? 'selected' : ''}>${cl}</option>`).join('')}</select></div></div>
      <div class="fi"><label>学生姓名</label><div class="ctl"><input class="ipt" data-sh-m="prodStudent" value="${esc(c.draft.student)}" placeholder="请输入学生姓名"></div></div>
      <div class="fi"><label>家长信息</label><div class="ctl"><input class="ipt" data-sh-m="prodParent" value="${esc(c.draft.parent)}" placeholder="家长姓名或完整11位手机号"></div></div>
      <div class="fi span2"><label>下单时间</label><div class="ctl"><input class="ipt" type="date" data-sh-m="prodD1" value="${esc(c.draft.d1)}" max="${esc(c.draft.d2)}"><span>至</span><input class="ipt" type="date" data-sh-m="prodD2" value="${esc(c.draft.d2)}" min="${esc(c.draft.d1)}"></div></div>
    </div><div class="factions"><button type="button" class="btn pri" data-sh="prodQuery">查询</button><button type="button" class="btn" data-sh="prodReset">重置</button></div></div>`;

    const cols = ['下单时间', '下单家长', '年级', '班级', '学生姓名', '家长联系电话', '证件照', '办理总数', '赠送张数', '付费张数', ...(post ? ['退款张数', '退款校徽EPC编号', 'EPC编号（十六进制）', '二维码地址'] : [])];
    const rows = pageRows.map(o => {
      const m = metrics([o]);
      const showFull = c.revealedPhones.has(o.id);
      const phoneCell = `<span>${esc(showFull ? o.phone : maskPhone(o.phone))}</span> <a class="lk" data-sh="eyePhone:${o.id}" title="${showFull ? '隐藏手机号' : '查看完整手机号'}" style="margin-left:4px">${showFull ? '🙈' : '👁'}</a>`;
      const photoCell = `<img src="${BLUR_PLACEHOLDER}" alt="模糊占位图" data-sh="viewPhoto:${o.id}" style="width:28px;height:36px;border-radius:4px;cursor:pointer;vertical-align:middle" title="点击查看带水印证件照">`;
      return [
        o.created, o.parent, o.grade, o.cls, o.student, phoneCell, photoCell, m.total, m.gift, m.paid,
        ...(post ? [
          fmtRefundQty(m),
          o.badges.filter(b => b.refund).map(b => b.epc).join('<br>') || '—',
          o.badges.map(b => b.epc).join('<br>'),
          o.badges.map(b => 'https://example.com/badge/' + b.epc).join('<br>'),
        ] : []),
      ];
    });

    const body = `${logisticsBar}${filterHtml}${gridTable(cols, rows)}${renderPager(filtered.length, c.page, c.size, 'prod')}`;
    modal(`${c.status}订单详情`, body, [['关闭', 'shClose']], 3);
    layer.querySelector('.dh').innerHTML = `${esc(c.status)}订单详情-${esc(SCH[c.school])} ${modeTag(c.school)}${c.batch ? `<span style="font-size:12px;color:var(--t3);margin-left:8px">${esc(c.batch)}</span>` : ''}<span class="x" data-do="shClose">×</span>`;
  }

  function openWatermarkPreview(orderId) {
    const src = watermarkSvg('演示运营', 'ops_liu', fmtMinute());
    const old = document.getElementById('sh-wm-mask');
    if (old) old.remove();
    const wrap = document.createElement('div');
    wrap.id = 'sh-wm-mask';
    wrap.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.72);z-index:999;display:flex;align-items:center;justify-content:center;padding:24px';
    wrap.innerHTML = `<div style="background:#fff;border-radius:10px;padding:14px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.35)">
      <img src="${src}" alt="证件照水印预览" draggable="false" oncontextmenu="return false" style="max-width:340px;max-height:70vh;border-radius:6px;user-select:none;-webkit-user-drag:none;display:block">
      <div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;color:#4e5969">
        <span>含查看水印 · 禁止下载与右键保存</span>
        <button type="button" class="btn sm" id="sh-wm-close">关闭</button>
      </div>
    </div>`;
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.id === 'sh-wm-close') wrap.remove(); });
    document.body.append(wrap);
  }

  // 接管 statsHTML（仅在运营端 statisticsHandle 生效）
  const prevStats = window.statsHTML;
  window.statsHTML = function () {
    if (state.active !== 'statisticsHandle') return prevStats();
    return renderMainStats();
  };

  // 事件委托
  window.addEventListener('change', e => {
    const f = e.target.closest('[data-sh-f]');
    if (f && state.active === 'statisticsHandle') {
      const ti = state.tabIdx.statisticsHandle || 0;
      const d = ST.draft[ti];
      const k = f.dataset.shF;
      d[k] = f.value;
      if (k === 'r0') { d.r1 = ''; d.r2 = ''; }
      if (k === 'r1') { d.r2 = ''; }
      if (k === 'mode' && d.mode === '直营') { d.agent = ''; }
      if (k === 'agent' && d.agent) { d.mode = '代理'; }
      const allowed = new Set(schoolCandidates(d).map(s => String(s.idx)));
      if (d.school !== '' && !allowed.has(String(d.school))) { d.school = ''; d.grade = ''; d.cls = ''; }
      if (k === 'school') { d.grade = ''; d.cls = ''; }
      if (k === 'grade') { d.cls = ''; }
      render();
      return;
    }
    const sz = e.target.closest('[data-sh-size]');
    if (sz) {
      const key = sz.dataset.shSize;
      const val = Number(sz.value) || 10;
      if (key === 'main') { const ti = state.tabIdx.statisticsHandle || 0; ST.size[ti] = val; ST.page[ti] = 1; render(); }
      else if (key === 'missing' && ST.missingCtx) { ST.missingCtx.size = val; ST.missingCtx.page = 1; renderMissingModal(); }
      else if (key === 'prod' && ST.prodCtx) { ST.prodCtx.size = val; ST.prodCtx.page = 1; renderProdModal(); }
      return;
    }
    const mf = e.target.closest('[data-sh-m]');
    if (mf) {
      const k = mf.dataset.shM;
      if (k === 'drillGrade' && ST.drillCtx) { ST.drillCtx.draftGrade = mf.value; ST.drillCtx.draftCls = ''; renderDrillModal(); }
      else if (k === 'drillCls' && ST.drillCtx) { ST.drillCtx.draftCls = mf.value; }
      else if (k === 'prodGrade' && ST.prodCtx) { ST.prodCtx.draft.grade = mf.value; ST.prodCtx.draft.cls = ''; renderProdModal(); }
      else if (k === 'prodCls' && ST.prodCtx) { ST.prodCtx.draft.cls = mf.value; }
      else if (k === 'prodD1' && ST.prodCtx) { ST.prodCtx.draft.d1 = mf.value; renderProdModal(); }
      else if (k === 'prodD2' && ST.prodCtx) { ST.prodCtx.draft.d2 = mf.value; renderProdModal(); }
      else if (k === 'shipCarrier' && ST.shipCtx) { ST.shipCtx.carrier = mf.value; ST.shipCtx.trackMsg = ''; renderShipModal(); }
    }
  }, true);

  window.addEventListener('input', e => {
    const f = e.target.closest('[data-sh-f]');
    if (f && f.dataset.shF === 'batch') { ST.draft[state.tabIdx.statisticsHandle || 0].batch = f.value; return; }
    const mf = e.target.closest('[data-sh-m]');
    if (!mf) return;
    const k = mf.dataset.shM;
    if (k === 'missingQ' && ST.missingCtx) ST.missingCtx.q = mf.value;
    else if (k === 'drillStuQ' && ST.drillCtx) ST.drillCtx.studentQ = mf.value;
    else if (k === 'prodStudent' && ST.prodCtx) ST.prodCtx.draft.student = mf.value;
    else if (k === 'prodParent' && ST.prodCtx) ST.prodCtx.draft.parent = mf.value;
    else if (k === 'shipTracking' && ST.shipCtx) {
      mf.value = mf.value.toUpperCase();
      ST.shipCtx.tracking = mf.value;
      const btn = layer?.querySelector('[data-sh="shipTrack"]');
      if (btn) btn.disabled = !(ST.shipCtx.carrier && ST.shipCtx.tracking.trim());
    }
  }, true);

  window.addEventListener('click', e => {
    // 点击浮层外部关闭物流轨迹浮层
    if (ST.prodCtx?.logisticsOpen && !e.target.closest('#sh-logistics-pop') && !e.target.closest('[data-sh="toggleLogistics"]')) {
      ST.prodCtx.logisticsOpen = false;
      renderProdModal();
      return;
    }
    const btn = e.target.closest('[data-sh],[data-do="shClose"],[data-do="shConfirmSave"],[data-do="shShipSave"]');
    if (!btn) return;
    const doAct = btn.dataset.do;
    if (doAct === 'shClose') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (ST.missingCtx?.backToDrill) {
        ST.missingCtx = null;
        renderDrillModal();
        return;
      }
      ST.missingCtx = null; ST.drillCtx = null; ST.prodCtx = null; ST.exportCtx = null; ST.shipCtx = null; ST.confirmCtx = null;
      closeLayer();
      return;
    }
    if (doAct === 'shConfirmSave' && ST.confirmCtx) {
      e.preventDefault(); e.stopImmediatePropagation();
      const os = ST.confirmCtx.orders.filter(o => o.status === '待生产' && liveBadges(o).length > 0);
      if (!os.length) { ST.confirmCtx = null; closeLayer(); render(); return; }
      const batch = today().replaceAll('-', '') + pad(++batchSequence, 5);
      os.forEach(o => { o.batch = batch; o.status = '生产中'; o.confirmTime = now(); });
      logDemo('确认下单', batch, `${SCH[ST.confirmCtx.school]}，${os.length} 单`);
      window.ZxhChannel?.persist?.();
      ST.confirmCtx = null;
      closeLayer();
      render();
      toast(`已确认下单 · ${batch}`);
      return;
    }
    if (doAct === 'shShipSave' && ST.shipCtx) {
      e.preventDefault(); e.stopImmediatePropagation();
      const c = ST.shipCtx;
      if (!c.carrier) return error('请选择承运商');
      if (!c.tracking.trim()) return error('请输入物流单号');
      if (!/^[A-Z0-9]{8,20}$/.test(c.tracking.trim())) return error('物流单号为 8–20 位字母或数字');
      if (c.orders.some(o => o.status !== '生产中')) return error('该批次已发货');
      c.orders.forEach(o => { o.status = '已发货'; o.carrier = c.carrier; o.tracking = c.tracking.trim(); o.shipTime = now(); });
      logDemo('批次发货', c.batch, `${c.carrier} ${c.tracking.trim()}`);
      window.ZxhChannel?.persist?.();
      ST.shipCtx = null;
      closeLayer();
      render();
      toast(`已发货 · ${c.tracking.trim()}`);
      return;
    }

    const raw = btn.dataset.sh;
    if (!raw) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const [act, p1, p2] = raw.split(':');
    const ti = state.tabIdx.statisticsHandle || 0;

    if (act === 'tab') { state.tabIdx.statisticsHandle = Number(p1); render(); }
    else if (act === 'query') { ST.applied[ti] = { ...ST.draft[ti] }; ST.page[ti] = 1; render(); }
    else if (act === 'reset') { ST.draft[ti] = defaultTabQ(ti); ST.applied[ti] = defaultTabQ(ti); ST.page[ti] = 1; render(); }
    else if (act === 'pg') {
      const target = Number(p2);
      if (p1 === 'main') { ST.page[ti] = Math.max(1, target); render(); }
      else if (p1 === 'missing' && ST.missingCtx) { ST.missingCtx.page = Math.max(1, target); renderMissingModal(); }
      else if (p1 === 'prod' && ST.prodCtx) { ST.prodCtx.page = Math.max(1, target); renderProdModal(); }
    }
    else if (act === 'missing') {
      const q = ST.applied[0];
      ST.missingCtx = { school: Number(p1), year: q.year, grade: q.grade, cls: q.cls, backToDrill: false, q: '', page: 1, size: 10 };
      renderMissingModal();
    }
    else if (act === 'missingQuery' && ST.missingCtx) { ST.missingCtx.page = 1; renderMissingModal(); }
    else if (act === 'missingReset' && ST.missingCtx) { ST.missingCtx.q = ''; ST.missingCtx.page = 1; renderMissingModal(); }
    else if (act === 'missingExportAsk' && ST.missingCtx) {
      const c = ST.missingCtx;
      ask('确认导出当前未办学生明细吗？确认后不可取消！', () => {
        const done = new Set(orders.filter(o => o.school === c.school && o.status !== '已取消').map(o => o.student));
        const list = rosterForSchool(c.school, c.grade, c.cls).filter(s => !done.has(s.name) && (!c.q || s.name.includes(c.q.trim())));
        const csv = '\ufeff序号,学生姓名,年级,班级\r\n' + list.map((s, i) => `${i + 1},"${s.name}","${s.grade}","${s.cls}"`).join('\r\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a'); a.href = url; a.download = `未办学生明细-${SCH[c.school]}.csv`; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        logDemo('导出数据', `未办学生明细-${SCH[c.school]}`, `导出 ${list.length} 条`);
        toast('导出成功');
        renderMissingModal();
      }, '确认导出', () => renderMissingModal());
    }
    else if (act === 'drill') {
      const q = ST.applied[0];
      ST.drillCtx = { school: Number(p1), year: q.year, grade: q.grade, cls: q.cls, draftGrade: q.grade, draftCls: q.cls, mode: 'class', classKey: '', studentQ: '' };
      renderDrillModal();
    }
    else if (act === 'drillQuery' && ST.drillCtx) { ST.drillCtx.grade = ST.drillCtx.draftGrade; ST.drillCtx.cls = ST.drillCtx.draftCls; renderDrillModal(); }
    else if (act === 'drillReset' && ST.drillCtx) { ST.drillCtx.grade = ''; ST.drillCtx.cls = ''; ST.drillCtx.draftGrade = ''; ST.drillCtx.draftCls = ''; renderDrillModal(); }
    else if (act === 'drillMissing' && ST.drillCtx) {
      const [g, cl] = p1.split('|');
      ST.missingCtx = { school: ST.drillCtx.school, year: ST.drillCtx.year, grade: g, cls: cl, backToDrill: true, q: '', page: 1, size: 10 };
      renderMissingModal();
    }
    else if (act === 'drillStu' && ST.drillCtx) { ST.drillCtx.mode = 'student'; ST.drillCtx.classKey = p1; ST.drillCtx.studentQ = ''; renderDrillModal(); }
    else if (act === 'drillBack' && ST.drillCtx) { ST.drillCtx.mode = 'class'; renderDrillModal(); }
    else if (act === 'drillStuQuery' && ST.drillCtx) { renderDrillModal(); }
    else if (act === 'drillStuReset' && ST.drillCtx) { ST.drillCtx.studentQ = ''; renderDrillModal(); }
    else if (act === 'confirmOpen') {
      const os = ST.groupsByTab[2][Number(p1)] || [];
      if (!os.length) return;
      ST.confirmCtx = { school: os[0].school, orders: os };
      renderConfirmBatchModal();
    }
    else if (act === 'expOpen') {
      const os = ST.groupsByTab[Number(p1)][Number(p2)] || [];
      if (!os.length) return;
      ST.exportCtx = { batch: os[0].batch, school: os[0].school, orders: os, expireAt: plusDays(7) };
      renderExportModal();
    }
    else if (act === 'expRegen' && ST.exportCtx) {
      ST.exportCtx.expireAt = plusDays(7);
      renderExportModal();
      toast('制作包已重新生成');
    }
    else if (act === 'expDown' && ST.exportCtx) {
      logDemo('导出数据', ST.exportCtx.batch, `${SCH[ST.exportCtx.school]} 制作包下载`);
      toast('已开始下载制作包（本地演示）');
    }
    else if (act === 'shipOpen') {
      const os = ST.groupsByTab[3][Number(p1)] || [];
      if (!os.length) return;
      ST.shipCtx = { batch: os[0].batch, school: os[0].school, orders: os, carrier: '', tracking: '', trackMsg: '', trackOk: false };
      renderShipModal();
    }
    else if (act === 'shipTrack' && ST.shipCtx) {
      const c = ST.shipCtx;
      if (/^[A-Z0-9]{8,20}$/.test(c.tracking.trim())) {
        c.trackOk = true; c.trackMsg = `已查询到物流信息：${c.carrier}已揽收`;
      } else {
        c.trackOk = false; c.trackMsg = '未查询到物流信息，请核对承运商与物流单号';
      }
      renderShipModal();
    }
    else if (act === 'prod') {
      const os = ST.groupsByTab[Number(p1)][Number(p2)] || [];
      if (!os.length) return;
      const emptyQ = { grade: '', cls: '', student: '', parent: '', d1: '', d2: '' };
      ST.prodCtx = {
        status: TABS[Number(p1)],
        school: os[0].school,
        batch: Number(p1) >= 3 ? os[0].batch : '',
        orders: os,
        q: { ...emptyQ },
        draft: { ...emptyQ },
        page: 1,
        size: 10,
        revealedPhones: new Set(),
        loggedPhones: new Set(),
        loggedPhotos: new Set(),
        logisticsOpen: false,
      };
      renderProdModal();
    }
    else if (act === 'prodQuery' && ST.prodCtx) { ST.prodCtx.q = { ...ST.prodCtx.draft }; ST.prodCtx.page = 1; renderProdModal(); }
    else if (act === 'prodReset' && ST.prodCtx) {
      const emptyQ = { grade: '', cls: '', student: '', parent: '', d1: '', d2: '' };
      ST.prodCtx.q = { ...emptyQ }; ST.prodCtx.draft = { ...emptyQ }; ST.prodCtx.page = 1; renderProdModal();
    }
    else if (act === 'eyePhone' && ST.prodCtx) {
      const c = ST.prodCtx;
      if (c.revealedPhones.has(p1)) c.revealedPhones.delete(p1);
      else {
        c.revealedPhones.add(p1);
        if (!c.loggedPhones.has(p1)) { c.loggedPhones.add(p1); logDemo('查看手机号', p1, '查看订单详情家长完整手机号'); }
      }
      renderProdModal();
    }
    else if (act === 'viewPhoto' && ST.prodCtx) {
      const c = ST.prodCtx;
      if (!c.loggedPhotos.has(p1)) { c.loggedPhotos.add(p1); logDemo('查看证件照', p1, '查看带水印证件照预览'); }
      openWatermarkPreview(p1);
    }
    else if (act === 'toggleLogistics' && ST.prodCtx) {
      ST.prodCtx.logisticsOpen = !ST.prodCtx.logisticsOpen;
      renderProdModal();
    }
    else if (act === 'copyTrack') {
      navigator.clipboard?.writeText(p1).then(() => toast('物流单号已复制')).catch(() => toast('复制失败'));
    }
  }, true);

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const wm = document.getElementById('sh-wm-mask');
      if (wm) { wm.remove(); return; }
      if (ST.prodCtx?.logisticsOpen) { ST.prodCtx.logisticsOpen = false; renderProdModal(); }
    }
  }, true);

  if (state.active === 'statisticsHandle') render();
})();

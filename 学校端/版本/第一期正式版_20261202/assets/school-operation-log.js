/* 学校端操作日志（参考运营后台最新正式版样式与交互；统一展示流水账详情，不展示通知快照；列表与详情均不展示操作端与所属机构） */
(() => {
  'use strict';

  const KEY = 'zxh-school-oplog-v2';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const SCHOOL_ACCOUNTS = [
    { name: '陈老师', account: 'sch_chen', label: '陈老师（sch_chen）', status: '' },
    { name: '刘婧老师', account: 'sch_liu', label: '刘婧老师（sch_liu）', status: '' },
    { name: '王教务', account: 'sch_wang', label: '王教务（sch_wang）', status: '' },
    { name: '张主任', account: 'sch_zhang', label: '张主任（sch_zhang）', status: '已停用' }
  ];

  const TYPE_GROUPS = [
    { group: '家校通知', items: ['发布通知', '发布定时通知', '修改通知', '删除通知', '删除定时通知'] },
    { group: '学校反馈', items: ['提出反馈'] }
  ];

  function tagClass(type) {
    if (type === '发布通知' || type === '新增') return 'green';
    if (type === '发布定时通知' || type === '定时发布' || type === '提出反馈') return 'blue';
    if (type === '修改通知' || type === '编辑' || type === '修改') return 'warn';
    if (type === '删除通知' || type === '删除定时通知' || type === '删除') return 'red';
    if (type === '保存配置' || type === '设置') return 'purple';
    return 'off';
  }

  function normalizeActor(raw) {
    const s = String(raw || '').trim();
    if (!s) return '刘婧老师（sch_liu）';
    if (s.includes('刘婧')) return '刘婧老师（sch_liu）';
    if (s.includes('陈老师')) return '陈老师（sch_chen）';
    if (s.includes('王教务')) return '王教务（sch_wang）';
    if (s.includes('张主任')) return '张主任（sch_zhang）';
    // 剔除可能混入的操作端或机构后缀（如 " · xxx"）
    return s.split(/\s*[·|]\s*/)[0].trim();
  }

  function relTime(daysAgo, h, m, s) {
    const d = new Date(Date.now() - daysAgo * 86400000);
    d.setHours(h, m, s, 0);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  function fmtDate(d) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  // 将通知结构化数据转为纯文本流水账详情（不展示通知预览快照与人员明细表）
  function formatNoticeLedger(s, actionType) {
    if (!s || typeof s !== 'object') return '';
    const textBlocks = (s.blocks || []).filter(b => b.kind === 'text');
    const imgBlocks = (s.blocks || []).filter(b => b.kind === 'image');
    const vidBlocks = (s.blocks || []).filter(b => b.kind === 'video');
    const lnkBlocks = (s.blocks || []).filter(b => b.kind === 'link');
    const blockParts = [];
    if (textBlocks.length) blockParts.push(`文字 ${textBlocks.length} 块`);
    if (imgBlocks.length) blockParts.push(`图片 ${imgBlocks.length} 块`);
    if (vidBlocks.length) blockParts.push(`视频 ${vidBlocks.length} 块`);
    if (lnkBlocks.length) blockParts.push(`链接 ${lnkBlocks.length} 块`);

    const firstText = textBlocks.length ? String(textBlocks[0].text || '').replace(/\s+/g, ' ').trim() : '';
    const brief = firstText.length > 80 ? firstText.slice(0, 80) + '…' : firstText;

    const atts = (s.attachments || []).map(a =>
      a.kind === 'link' ? `链接「${a.title || a.url}」` : `${a.kind === 'video' ? '视频' : '图片'}「${a.name}」`
    );

    const lines = [
      `操作动作：${actionType || '发布通知'}`,
      `通知标题：${s.title || '—'}`,
      `通知类型：${s.kind || '美文通知'}`,
      `发布名义：${s.identity || '学校名义'}`,
      `全文背景：${s.theme || '默认'}`,
      `封面图：${s.cover ? s.cover.name : '未设置'}`,
      `正文内容：共 ${(s.blocks || []).length} 块${blockParts.length ? '（' + blockParts.join('、') + '）' : ''}${brief ? '；摘要：' + brief : ''}`,
      `附件清单：${atts.length ? `共 ${atts.length} 份（${atts.join('、')}）` : '无'}`
    ];
    if (s.publishSettings) {
      const p = s.publishSettings;
      lines.push(`查收方式：${p.ack || '无需确认'}`);
      lines.push(`定时发送：${p.schedule || '关闭（立即发送）'}`);
      lines.push(`发布对象：${p.audienceSummary || '—'}`);
    }
    return lines.join('\n');
  }

  function formatRowSummary(item) {
    if (item.summary) return item.summary;
    const lines = String(item.detail || '—').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    return lines.length ? lines.join(' ｜ ') : '—';
  }

  function buildSeed() {
    return [
      {
        id: 'LOG-001',
        time: relTime(0, 15, 22, 18),
        actor: '陈老师（sch_chen）',
        type: '发布通知',
        object: '家校携手，赴一场秋日之约',
        summary: '发布美文通知《家校携手，赴一场秋日之约》 ｜ 正文3块、附件3份 ｜ 对象：五年级2班、三年级2班（学生20人，教师2人） ｜ 需确认收到',
        detail: [
          '操作动作：发布通知（立即发送）',
          '通知标题：家校携手，赴一场秋日之约',
          '通知类型：美文通知',
          '发布名义：学校名义',
          '全文背景：护眼绿',
          '封面图：校园秋景.png',
          '正文内容：共 3 块（文字 2 块、图片 1 块）；摘要：各位家长您好！为进一步加强家校沟通，我校定于本周五下午 14:30 在学校大礼堂举办“家校携手，赴一场秋日之约”家长开放日活动，欢迎各位家长准时参加。',
          '附件清单：共 3 份（图片「活动流程示意图.png」、视频「安全课堂.mp4」、链接「秋季开放日活动报名表」）',
          '查收方式：需确认收到',
          '定时发送：关闭（立即发送）',
          '发布对象：五年级2班、三年级2班（学生 20 人，教师 2 人，共 22 人）'
        ].join('\n'),
        ip: '115.236.18.42'
      },
      {
        id: 'LOG-002',
        time: relTime(1, 10, 14, 35),
        actor: '陈老师（sch_chen）',
        type: '修改通知',
        object: '期中家长会时间与教室安排提醒',
        summary: '修改通知《期中家长会时间与教室安排提醒》 ｜ 更新正文教室安排与附件1份 ｜ 对象：一年级1班等3个班（学生36人，教师4人） ｜ 需手写签字',
        detail: [
          '操作动作：修改通知（已发布且 0 人阅读状态下编辑保存）',
          '通知标题：期中家长会时间与教室安排提醒',
          '通知类型：美文通知',
          '发布名义：学校名义',
          '全文背景：素雅白',
          '变更流水：更新正文说明（原定阶梯教室调整至各班本班教室进行）；更新图片附件「各班教室分布图.jpg」；重新选择发布对象。',
          '查收方式：需手写签字',
          '定时发送：关闭（已发布，定时开关锁定）',
          '发布对象：一年级1班、二年级1班、三年级2班（学生 36 人，教师 4 人，共 40 人）'
        ].join('\n'),
        ip: '115.236.18.42'
      },
      {
        id: 'LOG-003',
        time: relTime(2, 16, 40, 12),
        actor: '王教务（sch_wang）',
        type: '发布定时通知',
        object: '12月防寒保暖与错峰放学温馨提示',
        summary: '发布定时通知《12月防寒保暖与错峰放学温馨提示》 ｜ 预定 2026-12-08 08:30 发送 ｜ 对象：全校班级（学生45人，教师6人）',
        detail: [
          '操作动作：发布定时通知',
          '通知标题：12月防寒保暖与错峰放学温馨提示',
          '通知类型：美文通知',
          '发布名义：学校名义',
          '全文背景：暖米色',
          '封面图：冬日校园.jpg',
          '正文内容：共 1 块（文字 1 块）；摘要：近期气温骤降，请家长提醒孩子及时增添衣物，注意防寒保暖。12 月起下午放学实行错峰离校：低年级 16:40、中年级 16:55、高年级 17:10。',
          '附件清单：无',
          '查收方式：无需确认（仅阅读）',
          '定时发送：开启（预定 2026-12-08 08:30:00）',
          '发布对象：全校班级（学生 45 人，教师 6 人，共 51 人）'
        ].join('\n'),
        ip: '115.236.18.45'
      },
      {
        id: 'LOG-004',
        time: relTime(3, 9, 20, 10),
        actor: '陈老师（sch_chen）',
        type: '删除通知',
        object: '已取消的社团活动安排',
        summary: '删除通知“已取消的社团活动安排”',
        detail: '删除通知“已取消的社团活动安排”',
        ip: '115.236.18.42'
      },
      {
        id: 'LOG-005',
        time: relTime(4, 14, 5, 48),
        actor: '王教务（sch_wang）',
        type: '删除定时通知',
        object: '关于周三消防演练的临时调整通知（待发送定时任务）',
        summary: '删除通知“关于周三消防演练的临时调整通知（待发送定时任务）”',
        detail: '删除通知“关于周三消防演练的临时调整通知（待发送定时任务）”',
        ip: '115.236.18.45'
      },
      {
        id: 'LOG-006',
        time: relTime(5, 16, 10, 0),
        actor: '刘婧老师（sch_liu）',
        type: '提出反馈',
        object: 'SW26000001',
        summary: '提出问题反馈：二层电子班牌反复黑屏，重启后仍无法恢复，烦请技术支持尽快排查。',
        detail: [
          '反馈编号：SW26000001',
          '反馈类型：问题反馈',
          '反馈正文：二层电子班牌反复黑屏，重启后仍无法恢复，烦请技术支持尽快排查。',
          '附件数量：2 张图片'
        ].join('\n'),
        ip: '115.236.18.40'
      },
      {
        id: 'LOG-007',
        time: relTime(12, 11, 5, 32),
        actor: '张主任（sch_zhang）',
        type: '提出反馈',
        object: 'SW26000002',
        summary: '提出问题反馈：学生名单导入后生僻字显示异常，导出表格中部分生僻字显示为问号。',
        detail: [
          '反馈编号：SW26000002',
          '反馈类型：问题反馈',
          '反馈正文：学生名单导入后生僻字显示异常，导出表格中部分生僻字显示为问号。',
          '附件数量：1 张图片'
        ].join('\n'),
        ip: '115.236.18.51'
      }
    ];
  }

  let host = null;
  let drawerEl = null;
  let maskEl = null;
  let openCombo = null;
  let comboQuery = { type: '', actor: '' };
  let q = { keyword: '', type: '', actor: '', range: '30d', d1: '', d2: '' };
  let page = 1;
  let size = 20;

  function toast(msg) {
    document.querySelector('.oplog-toast')?.remove();
    const el = document.createElement('div');
    el.className = 'oplog-toast';
    el.textContent = msg;
    document.body.append(el);
    setTimeout(() => el.remove(), 2200);
  }

  function readAll() {
    const seed = buildSeed();
    let saved = [];
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
      if (Array.isArray(raw)) saved = raw;
    } catch {}

    const merged = saved
      .filter(x => !x.source || x.source === 'school' || x.source === 'school-web')
      .map((x, idx) => {
        const ledger = x.noticeSnapshot ? formatNoticeLedger(x.noticeSnapshot, x.type) : String(x.detail || '—');
        const firstSum = x.noticeSnapshot
          ? `${x.type || '发布通知'}《${x.noticeSnapshot.title || x.object || ''}》 ｜ 正文${(x.noticeSnapshot.blocks || []).length}块、附件${(x.noticeSnapshot.attachments || []).length}份${x.noticeSnapshot.publishSettings ? ' ｜ ' + x.noticeSnapshot.publishSettings.audienceSummary : ''}`
          : '';
        return {
          id: x.id || ('SAVED-' + idx),
          time: x.time || '',
          actor: normalizeActor(x.actor),
          type: x.type || '操作记录',
          object: x.object || '—',
          summary: x.summary || firstSum,
          detail: ledger,
          ip: x.ip || '115.236.18.42'
        };
      })
      .concat(seed);

    merged.sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')));
    return merged;
  }

  function withinRange(timeStr) {
    const ms = Date.parse(String(timeStr || '').replace(' ', 'T') + '+08:00');
    if (!Number.isFinite(ms)) return true;
    const now = new Date();
    if (q.range === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      return ms >= start;
    }
    if (q.range === '7d') return Date.now() - ms <= 7 * 86400000;
    if (q.range === '30d') return Date.now() - ms <= 30 * 86400000;
    if (q.range === 'custom') {
      if (q.d1) {
        const s = Date.parse(q.d1 + 'T00:00:00+08:00');
        if (Number.isFinite(s) && ms < s) return false;
      }
      if (q.d2) {
        const e = Date.parse(q.d2 + 'T23:59:59+08:00');
        if (Number.isFinite(e) && ms > e) return false;
      }
      return true;
    }
    return true;
  }

  function isMonoObject(obj) {
    return /^[A-Z]{2,4}\d{6,}$/.test(String(obj || '').trim());
  }

  function exportCSV(rows) {
    if (!rows.length) { toast('当前无数据可导出'); return; }
    const head = ['操作时间', '操作人', '操作类型', '操作对象', '操作详情', '来源 IP'];
    const csv = [head, ...rows.map(r => [
      r.time, r.actor, r.type, r.object, r.detail, r.ip || '115.236.18.42'
    ])].map(cols => cols.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `操作日志_${fmtDate(new Date())}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    toast('已导出当前筛选结果');
  }

  function ensureOverlays() {
    if (!drawerEl || !drawerEl.isConnected) {
      maskEl = document.createElement('div');
      maskEl.className = 'oplog-drawer-mask';
      drawerEl = document.createElement('aside');
      drawerEl.className = 'oplog-drawer';
      drawerEl.setAttribute('role', 'dialog');
      drawerEl.setAttribute('aria-modal', 'true');
      drawerEl.setAttribute('aria-label', '操作日志详情');
      document.body.append(maskEl, drawerEl);
      maskEl.addEventListener('click', closeDrawer);
    }
  }

  function closeDrawer() {
    maskEl?.classList.remove('open');
    drawerEl?.classList.remove('open');
  }

  function openDetail(item) {
    ensureOverlays();
    const isCode = isMonoObject(item.object);
    // 严格按学校端规范：不展示操作端与所属机构字段，统一以流水账文本展示操作详情（无通知快照 Tab）
    const baseRows = [
      ['操作时间', `<span class="oplog-mono">${esc(item.time || '—')}</span>`],
      ['操作人', esc(item.actor || '—')],
      ['操作类型', `<span class="oplog-tag ${tagClass(item.type)}">${esc(item.type || '—')}</span>`],
      ['操作对象', isCode ? `<span class="oplog-mono">${esc(item.object)}</span><button type="button" class="oplog-copy-btn" data-copy="${esc(item.object)}">复制</button>` : esc(item.object || '—')],
      ['操作详情', `<span class="oplog-full-detail">${esc(item.detail || '—')}</span>`],
      ['来源 IP', `<span class="oplog-mono">${esc(item.ip || '115.236.18.42')}</span>`]
    ];

    const bodyHtml = baseRows.map(([k, v]) => `<div class="oplog-kv"><span class="k">${k}</span><div class="v">${v}</div></div>`).join('');

    drawerEl.innerHTML =
      `<div class="oplog-drawer-hd">` +
        `<h3>操作日志详情</h3>` +
        `<button type="button" class="oplog-drawer-x" data-oplog-dclose aria-label="关闭">✕</button>` +
      `</div>` +
      `<div class="oplog-drawer-bd" id="oplog-dd-body">${bodyHtml}</div>`;

    drawerEl.querySelector('[data-oplog-dclose]')?.addEventListener('click', closeDrawer);
    drawerEl.querySelector('#oplog-dd-body')?.addEventListener('click', e => {
      const cp = e.target.closest('[data-copy]');
      if (cp) { navigator.clipboard?.writeText(cp.dataset.copy).catch(() => {}); toast('已复制'); }
    });

    maskEl.classList.add('open');
    drawerEl.classList.add('open');
  }

  function renderTypeDropdown(allTypes) {
    const kw = comboQuery.type.trim().toLowerCase();
    const known = new Set(TYPE_GROUPS.flatMap(g => g.items));
    const extras = allTypes.filter(t => !known.has(t));
    const groups = extras.length ? [...TYPE_GROUPS, { group: '其他业务操作', items: extras }] : TYPE_GROUPS;
    let html = '';
    for (const g of groups) {
      const hits = g.items.filter(item => !kw || item.toLowerCase().includes(kw) || g.group.toLowerCase().includes(kw));
      if (!hits.length) continue;
      html += `<div class="oplog-combo-grp">${esc(g.group)}</div>`;
      html += hits.map(t => `<button type="button" class="oplog-combo-opt ${q.type === t ? 'selected' : ''}" data-pick-type="${esc(t)}"><span>${esc(t)}</span></button>`).join('');
    }
    return html || '<div class="oplog-combo-empty">无匹配操作类型</div>';
  }

  function renderActorDropdown(allActors) {
    const kw = comboQuery.actor.trim().toLowerCase();
    const list = [...SCHOOL_ACCOUNTS];
    const knownLabels = new Set(list.map(a => a.label));
    for (const a of allActors) {
      if (!knownLabels.has(a)) {
        const m = a.match(/^(.+?)（(.+?)）$/);
        list.push({ name: m ? m[1] : a, account: m ? m[2] : '', label: a, status: '' });
      }
    }
    const hits = list.filter(a => !kw || a.label.toLowerCase().includes(kw) || a.account.toLowerCase().includes(kw));
    if (!hits.length) return '<div class="oplog-combo-empty">无匹配操作人</div>';
    return hits.map(a =>
      `<button type="button" class="oplog-combo-opt ${q.actor === a.label ? 'selected' : ''}" data-pick-actor="${esc(a.label)}">` +
        `<span>${esc(a.name)}${a.status ? `<span class="oplog-combo-off">${esc(a.status)}</span>` : ''}</span>` +
        `<span class="acc">${esc(a.account)}</span>` +
      `</button>`
    ).join('');
  }

  function draw() {
    if (!host?.isConnected) return;
    const all = readAll();
    const allTypes = [...new Set(all.map(x => x.type).filter(Boolean))];
    const allActors = [...new Set(all.map(x => x.actor).filter(Boolean))];

    const rows = all.filter(x => {
      if (q.type && x.type !== q.type) return false;
      if (q.actor && x.actor !== q.actor) return false;
      if (!withinRange(x.time)) return false;
      if (q.keyword) {
        const kw = q.keyword.toLowerCase();
        return [x.object, x.detail, x.summary, x.actor, x.type, x.ip].join(' ').toLowerCase().includes(kw);
      }
      return true;
    });

    const pages = Math.max(1, Math.ceil(rows.length / size));
    page = Math.min(Math.max(1, page), pages);
    const current = rows.slice((page - 1) * size, page * size);

    const tbody = current.length
      ? current.map((x, i) => {
          const line = formatRowSummary(x);
          return `
            <tr data-row-idx="${i}">
              <td class="oplog-time oplog-mono">${esc(x.time || '—')}</td>
              <td class="oplog-actor">${esc(x.actor || '—')}</td>
              <td><span class="oplog-tag ${tagClass(x.type)}">${esc(x.type || '—')}</span></td>
              <td><div class="oplog-obj ${isMonoObject(x.object) ? 'oplog-mono' : ''}" title="${esc(x.object || '—')}">${esc(x.object || '—')}</div></td>
              <td class="oplog-detail-cell"><div class="oplog-detail-line" title="${esc(line)}">${esc(line)}</div></td>
              <td class="oplog-ip oplog-mono">${esc(x.ip || '115.236.18.42')}</td>
              <td><button type="button" class="oplog-act-btn" data-open-detail="${i}">详情</button></td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="7" class="oplog-empty">暂无对应数据</td></tr>`;

    const activeParts = [];
    if (q.keyword) activeParts.push(`关键词：${q.keyword}`);
    if (q.type) activeParts.push(`操作类型：${q.type}`);
    if (q.actor) activeParts.push(`操作人：${q.actor}`);
    if (q.range !== '30d') {
      const rLabel = q.range === 'today' ? '今天' : q.range === '7d' ? '近 7 天' : `${q.d1 || '不限'} ~ ${q.d2 || '不限'}`;
      activeParts.push(`时间：${rLabel}`);
    }

    host.innerHTML =
      `<div class="school-oplog">` +
        `<div class="oplog-card">` +
          `<div class="oplog-title-bar"><h1>操作日志</h1><span class="oplog-title-sub">本校业务操作流水留痕</span></div>` +
          `<div class="oplog-filter-bar">` +
            `<input type="text" class="oplog-search" data-oplog-kw value="${esc(q.keyword)}" placeholder="操作对象 / 详情关键词" aria-label="搜索操作日志">` +
            `<div class="oplog-combo ${openCombo === 'type' ? 'open' : ''}" data-combo="type">` +
              `<input type="text" class="oplog-combo-in" data-combo-in="type" value="${esc(openCombo === 'type' ? comboQuery.type : q.type)}" placeholder="全部操作类型" aria-label="操作类型">` +
              (q.type ? `<button type="button" class="oplog-combo-clear" data-combo-clear="type" aria-label="清空操作类型">×</button>` : `<button type="button" class="oplog-combo-arrow" data-combo-toggle="type" aria-label="展开操作类型">${openCombo === 'type' ? '▴' : '▾'}</button>`) +
              `<div class="oplog-combo-dd">${renderTypeDropdown(allTypes)}</div>` +
            `</div>` +
            `<div class="oplog-combo ${openCombo === 'actor' ? 'open' : ''}" data-combo="actor">` +
              `<input type="text" class="oplog-combo-in" data-combo-in="actor" value="${esc(openCombo === 'actor' ? comboQuery.actor : q.actor)}" placeholder="全部操作人" aria-label="操作人">` +
              (q.actor ? `<button type="button" class="oplog-combo-clear" data-combo-clear="actor" aria-label="清空操作人">×</button>` : `<button type="button" class="oplog-combo-arrow" data-combo-toggle="actor" aria-label="展开操作人">${openCombo === 'actor' ? '▴' : '▾'}</button>`) +
              `<div class="oplog-combo-dd">${renderActorDropdown(allActors)}</div>` +
            `</div>` +
            `<select class="oplog-select" data-oplog-range title="按操作时间筛选" aria-label="按操作时间筛选">` +
              [['today', '今天'], ['7d', '近 7 天'], ['30d', '近 30 天'], ['custom', '自定义区间']].map(([v, t]) => `<option value="${v}" ${q.range === v ? 'selected' : ''}>${t}</option>`).join('') +
            `</select>` +
            (q.range === 'custom'
              ? `<span class="oplog-custom-dates"><input type="date" class="oplog-date" data-oplog-d1 value="${esc(q.d1)}" aria-label="开始日期"><span>~</span><input type="date" class="oplog-date" data-oplog-d2 value="${esc(q.d2)}" aria-label="结束日期"></span>`
              : '') +
            `<div class="oplog-grow"></div>` +
            `<button type="button" class="oplog-exp-btn" data-oplog-export>导出当前结果</button>` +
          `</div>` +
          (activeParts.length ? `<div class="oplog-active-tip"><span>已筛选：${esc(activeParts.join(' ｜ '))}</span><button type="button" class="clear-all" data-oplog-clear-all aria-label="清除全部筛选">×</button></div>` : '') +
          `<div class="oplog-table-wrap">` +
            `<table class="oplog-table">` +
              `<thead><tr>` +
                `<th style="width:152px">操作时间</th>` +
                `<th style="width:152px">操作人</th>` +
                `<th style="width:112px">操作类型</th>` +
                `<th style="width:176px">操作对象</th>` +
                `<th>操作详情</th>` +
                `<th style="width:116px">来源 IP</th>` +
                `<th style="width:62px">操作</th>` +
              `</tr></thead>` +
              `<tbody>${tbody}</tbody>` +
            `</table>` +
          `</div>` +
          (rows.length
            ? `<div class="oplog-pager">` +
                `<span>共 ${rows.length} 条 · 第 ${page} / ${pages} 页</span>` +
                `<div class="oplog-pg-right">` +
                  `<select class="oplog-size-sel" data-oplog-size aria-label="每页条数">${[10, 20, 50, 100].map(n => `<option value="${n}" ${n === size ? 'selected' : ''}>${n} 条/页</option>`).join('')}</select>` +
                  `<button type="button" class="oplog-pg" data-oplog-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>上一页</button>` +
                  `<span class="oplog-pg-info">${page} / ${pages}</span>` +
                  `<button type="button" class="oplog-pg" data-oplog-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>下一页</button>` +
                `</div>` +
              `</div>`
            : '') +
        `</div>` +
      `</div>`;

    const kwInput = host.querySelector('[data-oplog-kw]');
    kwInput?.addEventListener('input', e => {
      q.keyword = e.target.value;
      page = 1;
      const pos = e.target.selectionStart;
      draw();
      const next = host.querySelector('[data-oplog-kw]');
      if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch {} }
    });

    host.querySelectorAll('[data-combo-in]').forEach(inp => {
      const kind = inp.dataset.comboIn;
      inp.addEventListener('focus', () => {
        if (openCombo !== kind) {
          openCombo = kind;
          comboQuery[kind] = '';
          draw();
          host.querySelector(`[data-combo-in="${kind}"]`)?.focus();
        }
      });
      inp.addEventListener('input', e => {
        openCombo = kind;
        comboQuery[kind] = e.target.value;
        const dd = host.querySelector(`[data-combo="${kind}"] .oplog-combo-dd`);
        if (dd) dd.innerHTML = kind === 'type' ? renderTypeDropdown(allTypes) : renderActorDropdown(allActors);
      });
    });

    host.querySelectorAll('[data-combo-toggle]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const kind = btn.dataset.comboToggle;
        openCombo = openCombo === kind ? null : kind;
        comboQuery[kind] = '';
        draw();
      });
    });

    host.querySelectorAll('[data-combo-clear]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const kind = btn.dataset.comboClear;
        q[kind] = '';
        comboQuery[kind] = '';
        openCombo = null;
        page = 1;
        draw();
      });
    });

    host.querySelector('.oplog-filter-bar')?.addEventListener('click', e => {
      const pt = e.target.closest('[data-pick-type]');
      if (pt) { q.type = pt.dataset.pickType; openCombo = null; comboQuery.type = ''; page = 1; draw(); return; }
      const pa = e.target.closest('[data-pick-actor]');
      if (pa) { q.actor = pa.dataset.pickActor; openCombo = null; comboQuery.actor = ''; page = 1; draw(); }
    });

    host.querySelector('[data-oplog-range]')?.addEventListener('change', e => { q.range = e.target.value; page = 1; draw(); });
    host.querySelector('[data-oplog-d1]')?.addEventListener('change', e => { q.d1 = e.target.value; page = 1; draw(); });
    host.querySelector('[data-oplog-d2]')?.addEventListener('change', e => { q.d2 = e.target.value; page = 1; draw(); });
    host.querySelector('[data-oplog-export]')?.addEventListener('click', () => exportCSV(rows));
    host.querySelector('[data-oplog-clear-all]')?.addEventListener('click', () => {
      q = { keyword: '', type: '', actor: '', range: '30d', d1: '', d2: '' };
      page = 1;
      draw();
    });

    host.querySelectorAll('[data-row-idx]').forEach(tr => {
      tr.addEventListener('click', () => {
        const item = current[Number(tr.dataset.rowIdx)];
        if (item) openDetail(item);
      });
    });

    host.querySelector('[data-oplog-size]')?.addEventListener('change', e => { size = Number(e.target.value) || 20; page = 1; draw(); });
    host.querySelectorAll('[data-oplog-page]').forEach(b => b.addEventListener('click', () => {
      const p = Number(b.dataset.oplogPage);
      if (p >= 1 && p <= pages) { page = p; draw(); }
    }));
  }

  document.addEventListener('click', e => {
    if (openCombo && !e.target.closest('.oplog-combo')) { openCombo = null; draw(); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drawerEl?.classList.contains('open')) closeDrawer();
  });

  function mount(root) { host = root; draw(); }

  window.addEventListener('storage', e => { if (e.key === KEY && host) draw(); });
  window.addEventListener('message', e => {
    if (e.origin === location.origin && e.data?.channel === 'zxh-content-v1' && e.data?.type === 'refresh' && host) draw();
  });

  window.SchoolOperationLog = {
    mount,
    draw,
    append(entry) {
      try {
        const list = JSON.parse(localStorage.getItem(KEY) || '[]');
        const detailText = entry.noticeSnapshot
          ? formatNoticeLedger(entry.noticeSnapshot, entry.type)
          : String(entry.detail || '—');
        list.unshift({
          id: 'LOG-' + Date.now(),
          time: entry.time || new Date().toLocaleString('sv-SE', { hour12: false }),
          actor: normalizeActor(entry.actor),
          type: entry.type || '提出反馈',
          object: entry.object || '—',
          detail: detailText,
          ip: entry.ip || '115.236.18.42',
          source: 'school-web'
        });
        localStorage.setItem(KEY, JSON.stringify(list.slice(0, 500)));
        draw();
      } catch {}
    }
  };
})();

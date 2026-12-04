/* 学校端操作日志（仅展示学校 Web 端操作日志；详情抽屉 100% 对齐运营后台双 Tab 快照预览与人员明细样式） */
(() => {
  'use strict';

  const KEY = 'zxh-school-oplog-v2';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const svgImg = (title, bg1, bg2, sub = '点击查看大图') => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="260" viewBox="0 0 600 260"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="600" height="260" rx="12" fill="url(#g)"/><circle cx="520" cy="48" r="56" fill="rgba(255,255,255,0.16)"/><circle cx="80" cy="220" r="70" fill="rgba(255,255,255,0.12)"/><text x="36" y="128" fill="#ffffff" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="28" font-weight="600">${title}</text><text x="36" y="168" fill="rgba(255,255,255,0.88)" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="16">${sub}</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  const IMG_AUTUMN = svgImg('家校携手，赴一场秋日之约', '#059669', '#10b981', '阳光实验学校 · 封面图 900×383px');
  const IMG_MAP = svgImg('校园开放日流程与导览图', '#2563eb', '#38bdf8', '正文配图 · 宽 1080px');
  const IMG_ROOM = svgImg('期中家长会教室分布图', '#0284c7', '#22c55e', '附件图片 · 点击查看大图');
  const IMG_WINTER = svgImg('12月防寒保暖与错峰放学提示', '#d97706', '#f59e0b', '阳光实验学校 · 封面图 900×383px');

  const SCHOOL_ACCOUNTS = [
    { name: '陈老师', account: 'sch_chen', label: '陈老师（sch_chen）', status: '' },
    { name: '刘婧老师', account: 'sch_liu', label: '刘婧老师（sch_liu）', status: '' },
    { name: '王教务', account: 'sch_wang', label: '王教务（sch_wang）', status: '' },
    { name: '张主任', account: 'sch_zhang', label: '张主任（sch_zhang）', status: '已停用' }
  ];

  const TYPE_GROUPS = [
    { group: '家校通知', items: ['发布通知', '发布定时通知', '修改通知', '删除通知', '删除定时通知'] },
    { group: '学校反馈', items: ['提出反馈'] },
    { group: '学生管理', items: ['批量导入学生'] }
  ];

  function tagClass(type) {
    if (type === '发布通知') return 'green';
    if (type === '发布定时通知' || type === '定时发布') return 'blue';
    if (type === '修改通知') return 'warn';
    if (type === '删除通知' || type === '删除定时通知') return 'red';
    if (type === '提出反馈') return 'cyan';
    if (type === '批量导入学生') return 'purple';
    return 'off';
  }

  function normalizeActor(raw) {
    const s = String(raw || '').trim();
    if (!s) return '刘婧老师（sch_liu）';
    if (s.includes('刘婧')) return '刘婧老师（sch_liu）';
    if (s.includes('陈老师')) return '陈老师（sch_chen）';
    if (s.includes('王教务')) return '王教务（sch_wang）';
    if (s.includes('张主任')) return '张主任（sch_zhang）';
    return s;
  }

  function relTime(daysAgo, h, m, s) {
    const d = new Date(Date.now() - daysAgo * 86400000);
    d.setHours(h, m, s, 0);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  function noticeRowSummary(s) {
    const blkCount = (s.blocks || []).length;
    const attCount = (s.attachments || []).length;
    const parts = [`[${s.kind}] ${s.title}`, `正文${blkCount}块`, `附件${attCount}份`];
    if (s.publishSettings) {
      parts.push(`对象：${s.publishSettings.audienceSummary}`);
      parts.push(`${s.publishSettings.ack}`);
      if (s.publishSettings.schedule && s.publishSettings.schedule.startsWith('开启')) {
        parts.push(s.publishSettings.schedule);
      }
    }
    return parts.join(' ｜ ');
  }

  function noticePlainText(s) {
    const lines = [
      `【通知标题】${s.title}`,
      `【通知类型】${s.kind}`,
      `【发布名义】${s.identity}`,
      `【全文背景】${s.theme}`,
      `【封面图】${s.cover ? s.cover.name : '未设置'}`
    ];
    (s.blocks || []).forEach((b, i) => {
      if (b.kind === 'text') lines.push(`正文块${i + 1}[文字]：${b.text}`);
      else if (b.kind === 'image') lines.push(`正文块${i + 1}[图片]：${b.name}`);
      else if (b.kind === 'video') lines.push(`正文块${i + 1}[视频]：${b.name}`);
      else if (b.kind === 'link') lines.push(`正文块${i + 1}[链接]：${b.title}（${b.url}）`);
    });
    const atts = (s.attachments || []).map(a => a.kind === 'link' ? `[链接]${a.title}(${a.url})` : `[${a.kind === 'video' ? '视频' : '图片'}]${a.name}`);
    lines.push(`【附件】${atts.length ? atts.join('、') : '无'}`);
    if (s.publishSettings) {
      const p = s.publishSettings;
      lines.push(`【发布设置】查收方式：${p.ack}；定时发送：${p.schedule}；发布对象：${p.audienceSummary}`);
    }
    return lines.join('\n');
  }

  // 生成抽屉 Tab 2 全部人员明细（与运营后台一致）
  const SUR = ['王','李','张','刘','陈','杨','赵','黄','周','吴','徐','孙','胡','朱','高','林','何','郭','马','罗'];
  const GIV = ['子轩','梓涵','一诺','浩然','雨桐','宇航','思琪','欣怡','晨曦','嘉豪','可欣','明轩','沐宸','语桐','致远','乐乐'];
  function buildFullPersonnel(p) {
    const out = [];
    let seed = 17;
    const next = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (const g of p.studentGroups || []) {
      const count = g.count || 0;
      for (let i = 0; i < count; i++) {
        const name = (g.members && g.members[i]) || (SUR[Math.floor(next() * SUR.length)] + GIV[Math.floor(next() * GIV.length)]);
        const phone = '13' + (5 + Math.floor(next() * 5)) + String(10000000 + Math.floor(next() * 89999999));
        out.push({ name, role: 'student', roleLabel: '学生', group: g.name, phone });
      }
    }
    for (const g of p.teacherGroups || []) {
      const count = g.count || 0;
      for (let i = 0; i < count; i++) {
        const name = (g.members && g.members[i]) || (SUR[Math.floor(next() * SUR.length)] + '老师');
        const phone = '13' + (5 + Math.floor(next() * 5)) + String(10000000 + Math.floor(next() * 89999999));
        out.push({ name, role: 'teacher', roleLabel: '教师', group: g.name, phone });
      }
    }
    return out;
  }

  function buildSeed() {
    const snap1 = {
      title: '家校携手，赴一场秋日之约',
      kind: '美文通知',
      identity: '阳光实验学校（学校名义）',
      theme: '护眼绿',
      themeClass: 'theme-green',
      cover: { name: '校园秋景.png', src: IMG_AUTUMN },
      blocks: [
        { kind: 'text', text: '各位家长您好！为进一步加强家校沟通，我校定于本周五下午 14:30 在学校大礼堂举办“家校携手，赴一场秋日之约”家长开放日活动，欢迎各位家长准时参加。' },
        { kind: 'image', name: '开放日流程导览图.png', src: IMG_MAP, caption: '校园开放日签到与入场动线指引' },
        { kind: 'text', text: '请提前 15 分钟签到入场，绿色出行，车辆请有序停放至校外指定区域。' }
      ],
      attachments: [
        { kind: 'image', name: '活动流程示意图.png', size: '1.4 MB', src: IMG_MAP },
        { kind: 'video', name: '安全课堂.mp4', size: '18.6 MB', duration: '02:15' },
        { kind: 'link', title: '秋季开放日活动报名表', url: 'https://example.school.cn/autumn-open-day' }
      ],
      publishSettings: {
        ack: '需确认收到',
        schedule: '关闭（立即发送）',
        audienceSummary: '五年级2班、三年级2班（学生 20 人，教师 2 人）',
        studentTotal: 20,
        teacherTotal: 2,
        studentGroups: [
          { name: '五年级2班', count: 10 },
          { name: '三年级2班', count: 10 }
        ],
        teacherGroups: [
          { name: '教务处', count: 2, members: ['陈老师', '刘婧老师'] }
        ]
      }
    };

    const snap2 = {
      title: '期中家长会时间与教室安排提醒',
      kind: '美文通知',
      identity: '阳光实验学校（学校名义）',
      theme: '素雅白',
      themeClass: 'theme-white',
      cover: null,
      blocks: [
        { kind: 'text', text: '各位家长：本周六上午 09:00 召开 2026 秋季期中家长会，原定阶梯教室调整至各班本班教室进行，请各位家长知悉并准时到场。' }
      ],
      attachments: [
        { kind: 'image', name: '各班教室分布图.jpg', size: '860 KB', src: IMG_ROOM }
      ],
      publishSettings: {
        ack: '需手写签字',
        schedule: '关闭（立即发送）',
        audienceSummary: '一年级1班、二年级1班、三年级2班（学生 36 人，教师 4 人）',
        studentTotal: 36,
        teacherTotal: 4,
        studentGroups: [
          { name: '一年级1班', count: 12 },
          { name: '二年级1班', count: 12 },
          { name: '三年级2班', count: 12 }
        ],
        teacherGroups: [
          { name: '年级组长', count: 4, members: ['陈老师', '王教务', '刘婧老师', '张主任'] }
        ]
      }
    };

    const snap3 = {
      title: '12月防寒保暖与错峰放学温馨提示',
      kind: '美文通知',
      identity: '阳光实验学校（学校名义）',
      theme: '暖米色',
      themeClass: 'theme-warm',
      cover: { name: '冬日校园.jpg', src: IMG_WINTER },
      blocks: [
        { kind: 'text', text: '近期气温骤降，请家长提醒孩子及时增添衣物，注意防寒保暖。12 月起下午放学实行错峰离校：低年级 16:40、中年级 16:55、高年级 17:10，请按时到指定接送区等候。' }
      ],
      attachments: [],
      publishSettings: {
        ack: '无需确认（仅阅读）',
        schedule: '开启（2026-12-08 08:30:00）',
        audienceSummary: '全校班级（学生 45 人，教师 6 人）',
        studentTotal: 45,
        teacherTotal: 6,
        studentGroups: [
          { name: '一年级（全）', count: 15 },
          { name: '二年级（全）', count: 15 },
          { name: '三年级（全）', count: 15 }
        ],
        teacherGroups: [
          { name: '全体班主任', count: 6 }
        ]
      }
    };

    return [
      { id: 'LOG-001', time: relTime(0, 15, 22, 18), actor: '陈老师（sch_chen）', type: '发布通知', object: snap1.title, detail: noticeRowSummary(snap1), noticeSnapshot: snap1, ip: '115.236.18.42' },
      { id: 'LOG-002', time: relTime(1, 10, 14, 35), actor: '陈老师（sch_chen）', type: '修改通知', object: snap2.title, detail: noticeRowSummary(snap2), noticeSnapshot: snap2, ip: '115.236.18.42' },
      { id: 'LOG-003', time: relTime(2, 16, 40, 12), actor: '王教务（sch_wang）', type: '发布定时通知', object: snap3.title, detail: noticeRowSummary(snap3), noticeSnapshot: snap3, ip: '115.236.18.45' },
      { id: 'LOG-004', time: relTime(3, 9, 20, 10), actor: '陈老师（sch_chen）', type: '删除通知', object: '已取消的社团活动安排', detail: '删除通知“已取消的社团活动安排”', ip: '115.236.18.42' },
      { id: 'LOG-005', time: relTime(4, 14, 5, 48), actor: '王教务（sch_wang）', type: '删除定时通知', object: '关于周三消防演练的临时调整通知（待发送定时任务）', detail: '删除通知“关于周三消防演练的临时调整通知（待发送定时任务）”', ip: '115.236.18.45' },
      { id: 'LOG-006', time: relTime(5, 16, 10, 0), actor: '刘婧老师（sch_liu）', type: '提出反馈', object: 'SW26000001', detail: '学校端提出问题反馈：二层电子班牌反复黑屏，重启后仍无法恢复，烦请技术支持尽快排查。', ip: '115.236.18.40' },
      { id: 'LOG-007', time: relTime(7, 11, 28, 19), actor: '刘婧老师（sch_liu）', type: '批量导入学生', object: '三年级二班等 6 个班级', detail: '批量导入学生完成：新增 7 名学生、追加 1 名已有学生家长、人工确认去重合并 4 条重复学生记录、跳过 2 条异常行。', ip: '115.236.18.40' },
      { id: 'LOG-008', time: relTime(12, 11, 5, 32), actor: '张主任（sch_zhang）', type: '提出反馈', object: 'SW26000002', detail: '学校端提出问题反馈：学生名单导入后生僻字显示异常，导出表格中部分生僻字显示为问号。', ip: '115.236.18.51' }
    ];
  }

  let host = null;
  let drawerEl = null;
  let maskEl = null;
  let lbEl = null;
  let openCombo = null;
  let comboQuery = { type: '', actor: '' };
  let q = { keyword: '', type: '', actor: '', range: '30d', d1: '', d2: '' };
  let page = 1;
  let size = 20;
  let pmState = { all: [], role: 'all', group: '', q: '', page: 1, size: 8 };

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
      .map((x, idx) => ({
        id: x.id || ('SAVED-' + idx),
        time: x.time || '',
        actor: normalizeActor(x.actor),
        type: x.type || '操作记录',
        object: x.object || '—',
        detail: x.noticeSnapshot ? noticeRowSummary(x.noticeSnapshot) : (x.detail || '—'),
        noticeSnapshot: x.noticeSnapshot || null,
        ip: x.ip || '115.236.18.42'
      }))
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

  function firstLine(text) {
    const lines = String(text || '—').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    return lines.length ? lines[0] : '—';
  }

  function isMonoObject(obj) {
    return /^[A-Z]{2,4}\d{6,}$/.test(String(obj || '').trim());
  }

  function exportCSV(rows) {
    if (!rows.length) { toast('暂无可导出数据'); return; }
    const head = ['操作时间', '操作人', '操作类型', '操作对象', '操作详情', '来源 IP'];
    const csv = [['学校端操作日志'], head, ...rows.map(r => [
      r.time, r.actor, r.type, r.object,
      r.noticeSnapshot ? noticePlainText(r.noticeSnapshot) : r.detail,
      r.ip || '115.236.18.42'
    ])].map(cols => cols.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '学校端操作日志.csv';
    document.body.append(a);
    a.click();
    a.remove();
    toast(`已导出当前结果（共 ${rows.length} 条）`);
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
    if (!lbEl || !lbEl.isConnected) {
      lbEl = document.createElement('div');
      lbEl.className = 'oplog-lb-mask';
      lbEl.innerHTML = `<div class="oplog-lb-box"><img id="oplog-lb-img" alt="图片预览"><div class="oplog-lb-ft"><span id="oplog-lb-cap"></span><button type="button" class="oplog-lb-close" data-lb-close>关闭预览</button></div></div>`;
      document.body.append(lbEl);
      lbEl.addEventListener('click', e => {
        if (e.target === lbEl || e.target.closest('[data-lb-close]')) closeLightbox();
      });
    }
  }

  function openLightbox(src, cap) {
    ensureOverlays();
    lbEl.querySelector('#oplog-lb-img').src = src;
    lbEl.querySelector('#oplog-lb-cap').textContent = cap || '图片预览';
    lbEl.classList.add('show');
  }

  function closeLightbox() { lbEl?.classList.remove('show'); }
  function closeDrawer() { maskEl?.classList.remove('open'); drawerEl?.classList.remove('open'); }

  function renderInlinePersonnel() {
    if (!drawerEl) return;
    const kw = pmState.q.trim().toLowerCase();
    const list = pmState.all.filter(p => {
      if (pmState.role !== 'all' && p.role !== pmState.role) return false;
      if (pmState.group && p.group !== pmState.group) return false;
      if (kw && ![p.name, p.group, p.phone].join(' ').toLowerCase().includes(kw)) return false;
      return true;
    });
    const pages = Math.max(1, Math.ceil(list.length / pmState.size));
    pmState.page = Math.min(Math.max(1, pmState.page), pages);
    const slice = list.slice((pmState.page - 1) * pmState.size, pmState.page * pmState.size);

    const tbody = drawerEl.querySelector('#nb-pm-tbody');
    if (tbody) {
      tbody.innerHTML = slice.length
        ? slice.map((p, idx) => `
            <tr>
              <td>${(pmState.page - 1) * pmState.size + idx + 1}</td>
              <td>${esc(p.name)}</td>
              <td><span class="oplog-tag ${p.role === 'student' ? 'green' : 'blue'}">${esc(p.roleLabel)}</span></td>
              <td>${esc(p.group)}</td>
              <td class="oplog-mono">${esc(p.phone)}</td>
            </tr>
          `).join('')
        : `<tr><td colspan="5" style="text-align:center;color:#86909c;padding:20px">暂无匹配人员</td></tr>`;
    }
    const tot = drawerEl.querySelector('#nb-pm-total');
    if (tot) tot.textContent = `共 ${list.length} 人 · 第 ${pmState.page} / ${pages} 页`;
    const prev = drawerEl.querySelector('#nb-pm-prev');
    const next = drawerEl.querySelector('#nb-pm-next');
    if (prev) prev.disabled = pmState.page <= 1;
    if (next) next.disabled = pmState.page >= pages;
  }

  function renderNoticeSnapshotHTML(s) {
    const blocksHtml = (s.blocks || []).map(b => {
      if (b.kind === 'text') return `<p class="nb-pv-p">${esc(b.text)}</p>`;
      if (b.kind === 'image') {
        return `<figure class="nb-pv-fig"><img src="${esc(b.src)}" alt="${esc(b.name)}" data-preview-src="${esc(b.src)}" data-preview-cap="${esc(b.caption || b.name)}">${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}</figure>`;
      }
      if (b.kind === 'video') {
        return `<div class="nb-pv-video"><span class="nb-pv-play">▶</span><div class="nb-pv-vname">${esc(b.name)}</div><div class="nb-pv-vsub">${esc(b.duration || '')} ${b.size ? '· ' + esc(b.size) : ''}</div></div>`;
      }
      if (b.kind === 'link') {
        return `<div class="nb-att-item"><span class="nb-att-ico lnk">链接</span><div class="nb-att-body"><div class="nb-att-name">${esc(b.title || '外部链接')}</div><div class="nb-att-sub"><a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.url)}</a></div></div><button type="button" class="nb-copy-btn" data-copy-link="${esc(b.url)}">复制链接</button></div>`;
      }
      return '';
    }).join('');

    const attHtml = (s.attachments && s.attachments.length) ? `
      <div class="nb-pv-att-hd">附件（${s.attachments.length} 份）</div>
      <div class="nb-att-list">
        ${s.attachments.map(a => {
          if (a.kind === 'image') {
            return `<div class="nb-att-item"><img class="nb-att-thumb" src="${esc(a.src)}" alt="${esc(a.name)}" data-preview-src="${esc(a.src)}" data-preview-cap="${esc(a.name)}"><div class="nb-att-body"><div class="nb-att-name">${esc(a.name)}</div><div class="nb-att-sub">图片附件 ${a.size ? '· ' + esc(a.size) : ''}</div></div></div>`;
          }
          if (a.kind === 'video') {
            return `<div class="nb-att-item"><span class="nb-att-ico vid">MP4</span><div class="nb-att-body"><div class="nb-att-name">${esc(a.name)}</div><div class="nb-att-sub">视频附件 ${a.duration ? '· ' + esc(a.duration) : ''} ${a.size ? '· ' + esc(a.size) : ''}</div></div></div>`;
          }
          return `<div class="nb-att-item"><span class="nb-att-ico lnk">链接</span><div class="nb-att-body"><div class="nb-att-name">${esc(a.title || '链接')}</div><div class="nb-att-sub"><a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.url)}</a></div></div><button type="button" class="nb-copy-btn" data-copy-link="${esc(a.url)}">复制链接</button></div>`;
        }).join('')}
      </div>
    ` : '';

    const tab1Html = `
      <div class="nb-preview ${esc(s.themeClass || 'theme-white')}">
        ${s.cover ? `<img class="nb-pv-cover" src="${esc(s.cover.src)}" alt="${esc(s.cover.name)}" data-preview-src="${esc(s.cover.src)}" data-preview-cap="${esc(s.cover.name)}">` : ''}
        <div class="nb-pv-inner">
          <div class="nb-pv-title">${esc(s.title)}</div>
          <div class="nb-pv-meta">
            <span class="oplog-tag green">${esc(s.kind)}</span>
            <span>${esc(s.identity)}</span>
            <span>背景：${esc(s.theme)}</span>
          </div>
          <div class="nb-pv-body">${blocksHtml}</div>
          ${attHtml}
        </div>
      </div>`;

    const hasPublish = !!s.publishSettings;
    let tab2Html = '';
    let totalPeople = 0;
    if (hasPublish) {
      const p = s.publishSettings;
      const stuGroups = p.studentGroups || [];
      const teaGroups = p.teacherGroups || [];
      totalPeople = (p.studentTotal || 0) + (p.teacherTotal || 0);
      tab2Html = `
        <div class="nb-set-card">
          <div class="nb-kv-list">
            <div class="nb-kv"><span class="k">背景</span><span class="v">${esc(s.theme)}</span></div>
            <div class="nb-kv"><span class="k">查收方式</span><span class="v">${esc(p.ack)}</span></div>
            <div class="nb-kv"><span class="k">发布名义</span><span class="v">${esc(s.identity)}</span></div>
            <div class="nb-kv"><span class="k">定时发送</span><span class="v">${esc(p.schedule)}</span></div>
          </div>
        </div>
        <div class="nb-set-card">
          <div class="nb-aud-hd">
            <div class="nb-aud-title">发布对象全部人员明细（共 ${totalPeople} 人）</div>
            <span style="font-size:12px;color:#86909c">学生 ${p.studentTotal || 0} 人 · 教师 ${p.teacherTotal || 0} 人</span>
          </div>
          <div class="nb-grp-pills">
            <button type="button" class="nb-grp-chip active" data-nb-grp="">全部分组（${stuGroups.length + teaGroups.length}）</button>
            ${stuGroups.map(g => `<button type="button" class="nb-grp-chip" data-nb-grp="${esc(g.name)}"><span class="dot stu"></span>${esc(g.name)}（${g.count}）</button>`).join('')}
            ${teaGroups.map(g => `<button type="button" class="nb-grp-chip" data-nb-grp="${esc(g.name)}"><span class="dot tea"></span>${esc(g.name)}（${g.count}）</button>`).join('')}
          </div>
          <div class="nb-pm-bar">
            <div class="pm-role-tabs">
              <button type="button" data-nb-role="all" class="active">全部 (${totalPeople})</button>
              <button type="button" data-nb-role="student">学生 (${p.studentTotal || 0})</button>
              <button type="button" data-nb-role="teacher">教师 (${p.teacherTotal || 0})</button>
            </div>
            <input class="pm-search" id="nb-pm-q" placeholder="搜索姓名 / 班级 / 部门 / 手机号" autocomplete="off">
          </div>
          <div class="nb-pm-wrap">
            <table class="pm-tbl">
              <thead><tr><th style="width:48px">序号</th><th>姓名</th><th style="width:68px">身份</th><th>所属班级 / 部门</th><th style="width:112px">联系电话</th></tr></thead>
              <tbody id="nb-pm-tbody"></tbody>
            </table>
            <div class="nb-pm-ft">
              <span id="nb-pm-total"></span>
              <div style="display:flex;gap:6px">
                <button type="button" class="pg-btn" id="nb-pm-prev">上一页</button>
                <button type="button" class="pg-btn" id="nb-pm-next">下一页</button>
              </div>
            </div>
          </div>
        </div>`;
    }

    return `
      <div class="nb-wrap">
        <div class="nb-tabs">
          <button type="button" class="nb-tab active" data-nb-tab="content">通知内容快照</button>
          ${hasPublish ? `<button type="button" class="nb-tab" data-nb-tab="publish">发布设置与对象明细 <span class="cnt">${totalPeople}人</span></button>` : ''}
        </div>
        <div class="nb-pane active" data-nb-pane="content">${tab1Html}</div>
        ${hasPublish ? `<div class="nb-pane" data-nb-pane="publish">${tab2Html}</div>` : ''}
      </div>`;
  }

  function openDetail(item) {
    ensureOverlays();
    const isCode = isMonoObject(item.object);
    const baseRows = [
      ['操作时间', `<span class="oplog-mono">${esc(item.time || '—')}</span>`],
      ['操作人', esc(item.actor || '—')],
      ['操作类型', `<span class="oplog-tag ${tagClass(item.type)}">${esc(item.type || '—')}</span>`],
      ['操作对象', isCode ? `<span class="oplog-mono">${esc(item.object)}</span><button type="button" class="oplog-copy-btn" data-copy="${esc(item.object)}">复制</button>` : esc(item.object || '—')],
      ['操作详情', item.noticeSnapshot ? `<span style="color:#86909c">请查看下方内容</span>` : `<span class="oplog-full-detail">${esc(item.detail || '—')}</span>`],
      ['来源 IP', `<span class="oplog-mono">${esc(item.ip || '115.236.18.42')}</span>`]
    ];

    let bodyHtml = baseRows.map(([k, v]) => `<div class="oplog-kv"><span class="k">${k}</span><div class="v">${v}</div></div>`).join('');
    if (item.noticeSnapshot) bodyHtml += renderNoticeSnapshotHTML(item.noticeSnapshot);

    drawerEl.innerHTML =
      `<div class="oplog-drawer-hd">` +
        `<h3>操作日志详情</h3>` +
        `<button type="button" class="oplog-drawer-x" data-oplog-dclose aria-label="关闭">✕</button>` +
      `</div>` +
      `<div class="oplog-drawer-bd" id="oplog-dd-body">${bodyHtml}</div>`;

    drawerEl.querySelector('[data-oplog-dclose]')?.addEventListener('click', closeDrawer);

    const ddBody = drawerEl.querySelector('#oplog-dd-body');
    if (item.noticeSnapshot && item.noticeSnapshot.publishSettings) {
      pmState = { all: buildFullPersonnel(item.noticeSnapshot.publishSettings), role: 'all', group: '', q: '', page: 1, size: 8 };
      renderInlinePersonnel();
      ddBody.querySelector('#nb-pm-q')?.addEventListener('input', e => {
        pmState.q = e.target.value;
        pmState.page = 1;
        renderInlinePersonnel();
      });
    }

    ddBody.addEventListener('click', e => {
      const tab = e.target.closest('[data-nb-tab]');
      if (tab) {
        const t = tab.dataset.nbTab;
        ddBody.querySelectorAll('[data-nb-tab]').forEach(b => b.classList.toggle('active', b.dataset.nbTab === t));
        ddBody.querySelectorAll('[data-nb-pane]').forEach(p => p.classList.toggle('active', p.dataset.nbPane === t));
        return;
      }
      const grp = e.target.closest('[data-nb-grp]');
      if (grp) {
        pmState.group = grp.dataset.nbGrp || '';
        pmState.page = 1;
        ddBody.querySelectorAll('[data-nb-grp]').forEach(c => c.classList.toggle('active', c === grp));
        renderInlinePersonnel();
        return;
      }
      const role = e.target.closest('[data-nb-role]');
      if (role) {
        pmState.role = role.dataset.nbRole || 'all';
        pmState.page = 1;
        ddBody.querySelectorAll('[data-nb-role]').forEach(b => b.classList.toggle('active', b === role));
        renderInlinePersonnel();
        return;
      }
      if (e.target.closest('#nb-pm-prev')) { pmState.page = Math.max(1, pmState.page - 1); renderInlinePersonnel(); return; }
      if (e.target.closest('#nb-pm-next')) { pmState.page++; renderInlinePersonnel(); return; }
      const cp = e.target.closest('[data-copy]');
      if (cp) { navigator.clipboard?.writeText(cp.dataset.copy).catch(() => {}); toast('已复制'); return; }
      const lnk = e.target.closest('[data-copy-link]');
      if (lnk) { navigator.clipboard?.writeText(lnk.dataset.copyLink).catch(() => {}); toast('链接已复制'); return; }
      const img = e.target.closest('[data-preview-src]');
      if (img) { openLightbox(img.dataset.previewSrc, img.dataset.previewCap); }
    });

    maskEl.classList.add('open');
    drawerEl.classList.add('open');
  }

  function renderTypeDropdown(allTypes) {
    const kw = comboQuery.type.trim().toLowerCase();
    const known = new Set(TYPE_GROUPS.flatMap(g => g.items));
    const extras = allTypes.filter(t => !known.has(t));
    const groups = extras.length ? [...TYPE_GROUPS, { group: '其他操作', items: extras }] : TYPE_GROUPS;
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
    if (!hits.length) return '<div class="oplog-combo-empty">无匹配学校端账号</div>';
    return `<div class="oplog-combo-grp">学校 Web 端账号</div>` +
      hits.map(a =>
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
        return [x.object, x.detail, x.actor, x.type, x.ip].join(' ').toLowerCase().includes(kw);
      }
      return true;
    });

    const pages = Math.max(1, Math.ceil(rows.length / size));
    page = Math.min(Math.max(1, page), pages);
    const current = rows.slice((page - 1) * size, page * size);

    const tbody = current.length
      ? current.map((x, i) => `
          <tr data-row-idx="${i}">
            <td class="oplog-time oplog-mono">${esc(x.time || '—')}</td>
            <td class="oplog-actor">${esc(x.actor || '—')}</td>
            <td><span class="oplog-tag ${tagClass(x.type)}">${esc(x.type || '—')}</span></td>
            <td><div class="oplog-obj ${isMonoObject(x.object) ? 'oplog-mono' : ''}" title="${esc(x.object || '—')}">${esc(x.object || '—')}</div></td>
            <td class="oplog-detail-cell"><div class="oplog-detail-line" title="${esc(x.detail || '—')}">${esc(firstLine(x.detail))}</div></td>
            <td class="oplog-ip oplog-mono">${esc(x.ip || '115.236.18.42')}</td>
            <td><button type="button" class="oplog-act-btn" data-open-detail="${i}">详情</button></td>
          </tr>
        `).join('')
      : `<tr><td colspan="7" class="oplog-empty">暂无匹配的操作日志</td></tr>`;

    const activeParts = [];
    if (q.keyword) activeParts.push(`关键词「${q.keyword}」`);
    if (q.type) activeParts.push(`操作类型「${q.type}」`);
    if (q.actor) activeParts.push(`操作人「${q.actor}」`);
    if (q.range !== '30d') {
      const rLabel = q.range === 'today' ? '今天' : q.range === '7d' ? '近 7 天' : `自定义区间 ${q.d1 || '不限'} ~ ${q.d2 || '不限'}`;
      activeParts.push(`时间「${rLabel}」`);
    }

    host.innerHTML =
      `<div class="school-oplog">` +
        `<div class="oplog-card">` +
          `<div class="oplog-title-bar"><h1>操作日志</h1><span class="oplog-title-sub">本校操作留痕（仅展示学校 Web 端产生的全部业务操作日志）</span></div>` +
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
          (activeParts.length ? `<div class="oplog-active-tip"><span>当前筛选：${esc(activeParts.join(' · '))}</span><button type="button" class="clear-all" data-oplog-clear-all aria-label="清除全部筛选">×</button></div>` : '') +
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
          `<div class="oplog-pager">` +
            `<span>共 ${rows.length} 条 · 第 ${page} / ${pages} 页</span>` +
            `<div class="oplog-pg-right">` +
              `<select class="oplog-size-sel" data-oplog-size aria-label="每页条数">${[10, 20, 50, 100].map(n => `<option value="${n}" ${n === size ? 'selected' : ''}>${n} 条/页</option>`).join('')}</select>` +
              `<button type="button" class="oplog-pg" data-oplog-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>上一页</button>` +
              `<button type="button" class="oplog-pg" data-oplog-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>下一页</button>` +
            `</div>` +
          `</div>` +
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
    if (e.key === 'Escape') {
      if (lbEl?.classList.contains('show')) closeLightbox();
      else if (drawerEl?.classList.contains('open')) closeDrawer();
    }
  });

  function mount(root) { host = root; draw(); }

  window.SchoolOperationLog = {
    mount,
    draw,
    append(entry) {
      try {
        const list = JSON.parse(localStorage.getItem(KEY) || '[]');
        list.unshift({
          id: 'LOG-' + Date.now(),
          time: entry.time || new Date().toLocaleString('sv-SE', { hour12: false }),
          actor: normalizeActor(entry.actor),
          type: entry.type || '提出反馈',
          object: entry.object || '—',
          detail: entry.detail || '—',
          noticeSnapshot: entry.noticeSnapshot || null,
          ip: entry.ip || '115.236.18.42',
          source: 'school-web'
        });
        localStorage.setItem(KEY, JSON.stringify(list.slice(0, 500)));
        draw();
      } catch {}
    }
  };
})();

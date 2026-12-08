/* 学校端操作日志（严格对齐运营后台 admin-trade#log 框架、列表、分页与 640px 详情抽屉，以及 V1.2 PRD-OL-OP-20261207 文案规范）
 * 规则要点：
 * 1. 汇聚展示本校三端日志：学校端、教师端、家长端（端称谓统一不带“小程序”字样）
 * 2. 列表「操作人」列：主行展示操作人姓名，副行仅展示「操作端」（不展示学校名称）
 * 3. 详情抽屉（640px）：展示「操作端」，不展示「所属学校」/「所属机构」字段；无通知重快照与双 Tab
 * 4. 「操作对象」与「操作详情」列表及详情页展示 100% 严格对齐 V1.2 文档 5.3.1 与 5.3.3 模板
 */
(() => {
  'use strict';

  const KEY = 'zxh-school-oplog-v3';
  const SCHOOL_NAME = '启航小学';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const isBizNo = t => /^(SS|RO|RT|PM|RA|WD|FH)\d|^VF-|^[PTSA][WJ]\d{8}$/.test(String(t || ''));

  const TAG_MAP = {
    '发布通知': 'tag-on',
    '发布定时通知': 'tag-blue',
    '修改通知': 'tag-warn',
    '删除通知': 'tag-off',
    '删除定时通知': 'tag-off',
    '提出反馈': 'tag-blue',
    '反馈追问': 'tag-warn'
  };

  const TYPE_GROUPS = [
    ['家校通知', ['发布通知', '发布定时通知', '修改通知', '删除通知', '删除定时通知']],
    ['用户反馈', ['提出反馈', '反馈追问']]
  ];

  // 本校三端操作人目录（按账号组划分：学校账号 / 教师账号 / 家长账号；不展示学校名称，保留历史已停用账号）
  const ACTORS = [
    { v: 'sch_chen', n: '陈校长', u: 'sch_chen', g: '学校账号', end: '学校端', off: '' },
    { v: 'sch_liu', n: '刘婧', u: 'sch_liu', g: '学校账号', end: '学校端', off: '' },
    { v: 'sch_zhang', n: '张主任', u: 'sch_zhang', g: '学校账号', end: '学校端', off: '已停用' },
    { v: 'tea_li', n: '李明', u: 'tea_li', g: '教师账号', end: '教师端', off: '' },
    { v: 'tea_wang', n: '王芳', u: 'tea_wang', g: '教师账号', end: '教师端', off: '' },
    { v: 'par_sun', n: '孙女士', u: '139****4408', g: '家长账号', end: '家长端', off: '' },
    { v: 'par_zhao', n: '赵先生', u: '138****6612', g: '家长账号', end: '家长端', off: '' }
  ];

  const ACTOR_BY_V = Object.fromEntries(ACTORS.map(a => [a.v, a]));

  function pad2(n) { return String(n).padStart(2, '0'); }

  function agoTs(days, h, m, s) {
    const d = new Date(Date.now() - days * 86400000);
    d.setHours(h, m, s, 0);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function nowTs() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function normalizeEnd(rawEnd, actorKey) {
    const s = String(rawEnd || '').trim();
    if (s.includes('教师') || s.includes('老师')) return '教师端';
    if (s.includes('家长')) return '家长端';
    if (s.includes('学校')) return '学校端';
    const meta = ACTOR_BY_V[actorKey];
    return meta ? meta.end : '学校端';
  }

  function resolveActor(rawActor, rawActorName, rawEnd) {
    const k = String(rawActor || '').trim();
    if (ACTOR_BY_V[k]) return ACTOR_BY_V[k];
    const cleanName = String(rawActorName || k || '刘婧').split(/[（(·|]/)[0].trim() || '刘婧';
    const hit = ACTORS.find(a => a.n === cleanName || cleanName.startsWith(a.n));
    if (hit) return hit;
    const end = normalizeEnd(rawEnd, k);
    return {
      v: k || cleanName,
      n: cleanName,
      u: k || cleanName,
      g: end === '教师端' ? '教师账号' : end === '家长端' ? '家长账号' : '学校账号',
      end,
      off: ''
    };
  }

  // 将实时触发的通知快照对象转换为严格对齐 V1.2 文档 5.3.1 的纯文本流水账
  function formatNoticeSnapshotV12(s, type, actorName) {
    if (!s || typeof s !== 'object') return '';
    const title = String(s.title || '未命名通知').trim();
    const p = s.publishSettings || {};
    if (type === '删除通知') {
      return `删除通知“${title}”`;
    }
    if (type === '删除定时通知') {
      const sched = String(p.schedule || s.scheduleTime || '').replace(/^预定\s*/, '').trim() || '—';
      return `删除定时通知“${title}”（原定发送：${sched}）`;
    }
    const kind = s.kind || '普通通知';
    const identity = s.identity
      ? (s.identity.includes('名义') ? s.identity : `${s.identity}`)
      : (actorName ? `${actorName}（个人名义）` : `${SCHOOL_NAME}（学校名义）`);
    const ackRaw = String(p.ack || '普通');
    const ack = ackRaw.includes('签字') ? '签字' : (ackRaw.includes('确认') ? '确认' : '普通');
    const isSched = type === '发布定时通知' || (p.schedule && !String(p.schedule).includes('关闭'));
    const schedStr = isSched
      ? `预定 ${String(p.schedule || '').replace(/^预定\s*/, '').trim() || agoTs(-1, 9, 0, 0).slice(0, 16)}`
      : '关闭（立即发送）';
    const blocks = Array.isArray(s.blocks) ? s.blocks : [];
    const imgCount = blocks.filter(b => b.kind === 'image').length;
    const blockDesc = imgCount > 0 ? `${blocks.length || 1}块（含${imgCount}图）` : `${blocks.length || 1}块（纯文字）`;
    const atts = Array.isArray(s.attachments) ? s.attachments : [];
    const attNames = atts.map(a => a.name || a.title || a.url).filter(Boolean);
    const attDesc = atts.length ? `${atts.length}份（${attNames.join('、')}）` : '0份';
    const rawAud = String(p.audienceSummary || '');
    const stuMatch = rawAud.match(/学生\s*(\d+)\s*人/);
    const teaMatch = rawAud.match(/教师\s*(\d+)\s*人/);
    const stuCnt = typeof p.studentCount === 'number' ? p.studentCount : (stuMatch ? Number(stuMatch[1]) : 0);
    const teaCnt = typeof p.teacherCount === 'number' ? p.teacherCount : (teaMatch ? Number(teaMatch[1]) : 0);
    const audience = `学生${stuCnt}人，教师${teaCnt}人`;
    return `通知类型：${kind}；发布名义：${identity}；查收方式：${ack}；定时发送：${schedStr}；正文：${blockDesc}；附件：${attDesc}；发布对象：${audience}。`;
  }

  // 种子数据（100% 严格对齐 V1.2 文档 5.3.1 与 5.3.3 的操作对象与操作详情模板，覆盖学校端 + 教师端 + 家长端）
  function buildSeeds() {
    return [
      {
        t: agoTs(0, 10, 42, 18),
        actor: 'sch_chen',
        actorName: '陈校长',
        end: '学校端',
        type: '发布通知',
        target: `${SCHOOL_NAME} - 关于开展2026年秋季校园开放日的通知`,
        detail: `通知类型：美文通知；发布名义：${SCHOOL_NAME}（学校名义）；查收方式：签字；定时发送：关闭（立即发送）；正文：3块（含1图）；附件：2份（校园平面导览图.png、开放日日程安排链接）；发布对象：学生212人，教师28人。`,
        ip: '183.129.160.44'
      },
      {
        t: agoTs(0, 9, 15, 4),
        actor: 'sch_chen',
        actorName: '陈校长',
        end: '学校端',
        type: '修改通知',
        target: `${SCHOOL_NAME} - 关于召开2026年秋季期中家长会的通知`,
        detail: '修改通知“关于召开2026年秋季期中家长会的通知”：正文内容已修改（原1块→现2块）；附件新增《校园安全宣讲短片.mp4》（现共1份）；发布对象：学生320人，教师12人→学生363人，教师12人；查收方式：普通→确认。',
        ip: '183.129.160.44'
      },
      {
        t: agoTs(1, 16, 28, 55),
        actor: 'sch_liu',
        actorName: '刘婧',
        end: '学校端',
        type: '发布定时通知',
        target: `${SCHOOL_NAME} - 关于元旦放假及假期安全提醒的通知`,
        detail: `通知类型：美文通知；发布名义：${SCHOOL_NAME}（学校名义）；查收方式：确认；定时发送：预定 2026-12-30 09:00；正文：2块（含1图）；附件：1份（假期安全须知长图.png）；发布对象：学生410人，教师26人。`,
        ip: '183.129.160.52'
      },
      {
        t: agoTs(1, 15, 12, 30),
        actor: 'tea_li',
        actorName: '李明',
        end: '教师端',
        type: '发布定时通知',
        target: `${SCHOOL_NAME} - 二年级1班周一升旗仪式着装提醒`,
        detail: '通知类型：普通通知；发布名义：李明老师（个人名义）；查收方式：普通；定时发送：预定 2026-12-09 19:30；正文：1块（纯文字）；附件：0份；发布对象：学生44人，教师0人。',
        ip: '117.136.79.42'
      },
      {
        t: agoTs(1, 14, 5, 31),
        actor: 'sch_chen',
        actorName: '陈校长',
        end: '学校端',
        type: '删除通知',
        target: `${SCHOOL_NAME} - 关于临时取消周五课后托管的紧急通知`,
        detail: '删除通知“关于临时取消周五课后托管的紧急通知”',
        ip: '183.129.160.44'
      },
      {
        t: agoTs(2, 16, 12, 44),
        actor: 'par_zhao',
        actorName: '赵先生',
        end: '家长端',
        type: '反馈追问',
        target: 'PW26000018',
        detail: '追问产品体验反馈（第2轮）：今早07:55仍延迟至07:58收到到校推送，设备号已附截图。（附图1张）',
        ip: '112.97.62.145'
      },
      {
        t: agoTs(2, 11, 22, 9),
        actor: 'sch_zhang',
        actorName: '张主任',
        end: '学校端',
        type: '删除定时通知',
        target: `${SCHOOL_NAME} - 关于冬季作息时间调整的预发通知`,
        detail: '删除定时通知“关于冬季作息时间调整的预发通知”（原定发送：2026-12-30 09:00）',
        ip: '183.129.160.61'
      },
      {
        t: agoTs(2, 10, 8, 40),
        actor: 'tea_wang',
        actorName: '王芳',
        end: '教师端',
        type: '发布通知',
        target: `${SCHOOL_NAME} - 三年级2班语文默写及周末阅读打卡提醒`,
        detail: '通知类型：普通通知；发布名义：王芳老师（个人名义）；查收方式：普通；定时发送：关闭（立即发送）；正文：1块（纯文字）；附件：0份；发布对象：学生42人，教师0人。',
        ip: '223.104.212.88'
      },
      {
        t: agoTs(3, 14, 18, 22),
        actor: 'tea_wang',
        actorName: '王芳',
        end: '教师端',
        type: '修改通知',
        target: `${SCHOOL_NAME} - 三年级2班秋季研学集合时间提醒`,
        detail: '修改通知“三年级2班秋季研学集合时间提醒”：标题：三年级2班研学通知→三年级2班秋季研学集合时间提醒；定时发送：预定 2026-12-10 08:00→预定 2026-12-10 07:30；查收方式：普通→签字。',
        ip: '223.104.212.88'
      },
      {
        t: agoTs(3, 11, 20, 8),
        actor: 'par_zhao',
        actorName: '赵先生',
        end: '家长端',
        type: '提出反馈',
        target: 'PW26000018',
        detail: '提交产品体验反馈：校徽定位轨迹在早高峰进校门时偶尔延迟2分钟推送，麻烦排查。（附图1张）',
        ip: '112.97.62.145'
      },
      {
        t: agoTs(3, 10, 16, 33),
        actor: 'sch_chen',
        actorName: '陈校长',
        end: '学校端',
        type: '提出反馈',
        target: 'SW26000012',
        detail: '提交异常问题：学校端查看已发通知未读名单时，筛选年级后翻页偶尔回到第一页。（附图1张）',
        ip: '183.129.160.44'
      },
      {
        t: agoTs(4, 17, 6, 19),
        actor: 'tea_wang',
        actorName: '王芳',
        end: '教师端',
        type: '提出反馈',
        target: 'TJ26000009',
        detail: '提交功能建议：希望教师端发布家校通知时支持按未读家长一键发送二次提醒。（附图0张）',
        ip: '223.104.212.88'
      },
      {
        t: agoTs(5, 16, 40, 11),
        actor: 'par_sun',
        actorName: '孙女士',
        end: '家长端',
        type: '反馈追问',
        target: 'PJ26000023',
        detail: '追问功能建议（第1轮）：希望家长端放学接送提醒能支持自定义提前10分钟播报。（附图0张）',
        ip: '112.97.65.19'
      },
      {
        t: agoTs(6, 9, 32, 50),
        actor: 'par_sun',
        actorName: '孙女士',
        end: '家长端',
        type: '提出反馈',
        target: 'PJ26000023',
        detail: '提交功能建议：家长端查看考勤打卡记录时，建议支持按月份切换统计视图。（附图1张）',
        ip: '112.97.65.19'
      }
    ];
  }

  function loadStored() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function allLogs() {
    const liveTypes = new Set(TYPE_GROUPS.flatMap(g => g[1]));
    const merged = [...loadStored(), ...buildSeeds()]
      .filter(l => liveTypes.has(l.type))
      .map(l => {
        const meta = resolveActor(l.actor, l.actorName, l.end);
        return {
          t: l.t || l.time || nowTs(),
          actor: meta.v,
          actorName: l.actorName || meta.n,
          end: normalizeEnd(l.end, meta.v),
          type: l.type,
          target: l.target || l.object || '—',
          detail: l.detail || '—',
          ip: l.ip || '—'
        };
      });
    merged.sort((a, b) => String(b.t).localeCompare(String(a.t)));
    return merged;
  }

  // 状态（默认近 30 天，每页 20 条，对齐 admin-trade#log）
  const ST = { q: '', tp: '', ac: '', dt: 'm', d1: '', d2: '', page: 1, size: 20 };
  let host = null;
  let curPageRows = [];
  let ovEl = null;
  let drEl = null;
  let toastTimer = null;

  function showToast(msg) {
    document.querySelectorAll('.oplog-toast').forEach(el => el.remove());
    clearTimeout(toastTimer);
    const d = document.createElement('div');
    d.className = 'oplog-toast';
    d.textContent = msg;
    document.body.appendChild(d);
    toastTimer = setTimeout(() => d.remove(), 2200);
  }

  function inTimeRange(ts) {
    if (!ts) return true;
    const day = String(ts).slice(0, 10);
    const now = new Date();
    const today = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    if (ST.dt === 'today') return day === today;
    if (ST.dt === 'w') {
      const start = new Date(now.getTime() - 6 * 86400000);
      const s = `${start.getFullYear()}-${pad2(start.getMonth() + 1)}-${pad2(start.getDate())}`;
      return day >= s && day <= today;
    }
    if (ST.dt === 'm') {
      const start = new Date(now.getTime() - 29 * 86400000);
      const s = `${start.getFullYear()}-${pad2(start.getMonth() + 1)}-${pad2(start.getDate())}`;
      return day >= s && day <= today;
    }
    if (ST.dt === 'custom') {
      if (ST.d1 && day < ST.d1) return false;
      if (ST.d2 && day > ST.d2) return false;
      return true;
    }
    return true;
  }

  function dtTipLabel() {
    if (ST.dt === 'today') return '今天';
    if (ST.dt === 'w') return '近 7 天';
    if (ST.dt === 'm') return '近 30 天';
    if (ST.dt === 'custom') {
      if (ST.d1 && ST.d2) return `${ST.d1} ~ ${ST.d2}`;
      if (ST.d1) return `${ST.d1} 起`;
      if (ST.d2) return `至 ${ST.d2}`;
      return '自定义区间';
    }
    return '';
  }

  function filteredRows() {
    const kw = ST.q.trim().toLowerCase();
    return allLogs().filter(l => {
      if (kw && !(`${l.target} ${l.detail} ${l.actorName} ${l.end}`).toLowerCase().includes(kw)) return false;
      if (ST.tp && l.type !== ST.tp) return false;
      if (ST.ac && l.actor !== ST.ac) return false;
      if (!inTimeRange(l.t)) return false;
      return true;
    });
  }

  function filterParts() {
    const parts = [];
    if (ST.tp) parts.push(ST.tp);
    if (ST.ac) {
      const a = ACTOR_BY_V[ST.ac];
      parts.push('操作人：' + (a ? a.n : ST.ac));
    }
    if (ST.q.trim()) parts.push(`关键词「${ST.q.trim()}」`);
    if (ST.dt !== 'm') {
      const dt = dtTipLabel();
      if (dt) parts.push('时间：' + dt);
    }
    return parts;
  }

  function tagHtml(type) {
    const cls = TAG_MAP[type] || 'tag-off';
    return `<span class="tag ${cls}">${esc(type)}</span>`;
  }

  function targetHtml(target) {
    if (!target || target === '—') return '—';
    return isBizNo(target) ? `<span class="mono">${esc(target)}</span>` : esc(target);
  }

  // 分组下拉数据与交互（完全对齐 admin-trade#log cbOpen/cbList/cbSet）
  const TYPE_OPTS = TYPE_GROUPS.flatMap(([g, list]) => list.map(t => ({ v: t, n: t, g })));
  const ACTOR_OPTS = [...ACTORS]
    .sort((a, b) => {
      const order = { '学校账号': 0, '教师账号': 1, '家长账号': 2 };
      const gd = (order[a.g] ?? 9) - (order[b.g] ?? 9);
      if (gd !== 0) return gd;
      const od = (a.off ? 1 : 0) - (b.off ? 1 : 0);
      if (od !== 0) return od;
      return a.n.localeCompare(b.n, 'zh-CN');
    });

  const CB = {
    'lg-tp': {
      opts: () => TYPE_OPTS,
      empty: '无匹配操作类型',
      val: () => ST.tp,
      label: o => o.n,
      onSet: v => { ST.tp = v; ST.page = 1; renderTable(); }
    },
    'lg-ac': {
      opts: () => ACTOR_OPTS,
      empty: '无匹配操作人',
      val: () => ST.ac,
      label: o => `${o.n}（${o.u}）`,
      onSet: v => { ST.ac = v; ST.page = 1; renderTable(); }
    }
  };

  function el(id) { return host ? host.querySelector('#' + id) : null; }

  function cbClose(key) {
    const wrap = el(key + '-cb');
    if (wrap) wrap.classList.remove('open');
  }

  function cbCloseAll(exceptKey) {
    Object.keys(CB).forEach(k => { if (k !== exceptKey) cbClose(k); });
  }

  function cbOpen(key) {
    cbCloseAll(key);
    const wrap = el(key + '-cb');
    const inp = el(key + '-in');
    const dd = el(key + '-dd');
    if (!wrap || !inp || !dd) return;
    wrap.classList.add('open');
    const r = inp.getBoundingClientRect();
    dd.style.left = r.left + 'px';
    dd.style.top = (r.bottom + 4) + 'px';
    dd.style.maxHeight = Math.max(160, Math.min(420, window.innerHeight - r.bottom - 16)) + 'px';
    cbList(key);
  }

  function cbList(key) {
    const c = CB[key];
    const dd = el(key + '-dd');
    const inp = el(key + '-in');
    if (!c || !dd || !inp) return;
    const opts = c.opts();
    const cur = c.val();
    const q = cur ? '' : inp.value.trim().toLowerCase();
    const hits = opts.filter(o =>
      !q || (`${o.n} ${o.u || ''} ${o.g || ''} ${o.end || ''}`).toLowerCase().includes(q)
    );
    let lastG = '';
    dd.innerHTML = hits.length
      ? hits.map(o => {
          const grpHtml = o.g && o.g !== lastG ? ((lastG = o.g), `<div class="cb-grp">${esc(o.g)}</div>`) : '';
          const offHtml = o.off ? `<i class="cb-off">${esc(o.off)}</i>` : '';
          const uHtml = o.u ? `<span class="u mono">${esc(o.u)}</span>` : '';
          return `${grpHtml}<div class="cb-opt${cur && o.v === cur ? ' cur' : ''}" data-cb-key="${key}" data-cb-val="${esc(o.v)}"><span>${esc(o.n)}${offHtml}</span>${uHtml}</div>`;
        }).join('')
      : `<div class="cb-empty">${esc(c.empty)}</div>`;
    const curEl = dd.querySelector('.cur');
    dd.scrollTop = curEl ? Math.max(0, curEl.offsetTop - dd.clientHeight / 2) : 0;
  }

  function cbSet(key, v) {
    const c = CB[key];
    const wrap = el(key + '-cb');
    const inp = el(key + '-in');
    if (!c || !wrap || !inp) return;
    const o = c.opts().find(x => x.v === v);
    inp.value = o ? c.label(o) : '';
    inp.title = v ? inp.value : '';
    wrap.classList.toggle('has-val', !!v);
    cbClose(key);
    c.onSet(v);
  }

  function cbClear(key) {
    const wrap = el(key + '-cb');
    const inp = el(key + '-in');
    if (inp) { inp.value = ''; inp.title = ''; }
    if (wrap) wrap.classList.remove('has-val');
  }

  function buildPageButtons(page, pages) {
    const items = [];
    const pushBtn = (p, label, disabled, active) => {
      items.push(`<button type="button" class="pg${active ? ' on' : ''}${disabled ? ' disabled' : ''}" data-pg="${p}" ${disabled ? 'disabled' : ''}>${label}</button>`);
    };
    pushBtn(page - 1, '‹', page <= 1, false);
    const nums = [];
    for (let i = 1; i <= pages; i++) {
      if (i === 1 || i === pages || Math.abs(i - page) <= 2) nums.push(i);
      else if (nums[nums.length - 1] !== '...') nums.push('...');
    }
    nums.forEach(n => {
      if (n === '...') items.push('<span class="pg-dots">…</span>');
      else pushBtn(n, String(n), false, n === page);
    });
    pushBtn(page + 1, '›', page >= pages, false);
    return items.join('');
  }

  function renderTable() {
    if (!host) return;
    const rows = filteredRows();
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / ST.size));
    if (ST.page > pages) ST.page = pages;
    if (ST.page < 1) ST.page = 1;
    const start = (ST.page - 1) * ST.size;
    curPageRows = rows.slice(start, start + ST.size);

    // 表格主体（列表操作人副行仅展示操作端，不展示学校名称；操作详情固定单行省略）
    const tb = el('lg-tb');
    if (tb) {
      tb.innerHTML = total
        ? curPageRows.map((l, idx) => `
            <tr data-row-idx="${idx}">
              <td style="white-space:nowrap;font-variant-numeric:tabular-nums"><span class="mono">${esc(l.t)}</span></td>
              <td style="white-space:nowrap">${esc(l.actorName)}<div class="sub2">${esc(l.end)}</div></td>
              <td style="white-space:nowrap">${tagHtml(l.type)}</td>
              <td class="lg-obj-td" title="${esc(l.target)}">${targetHtml(l.target)}</td>
              <td class="lg-dc"><div class="lg-dt" title="${esc(l.detail)}">${esc(l.detail)}</div></td>
              <td style="white-space:nowrap"><span class="mono" style="color:var(--color-text-muted)">${esc(l.ip || '—')}</span></td>
              <td style="white-space:nowrap"><button type="button" class="act row-main" data-open-idx="${idx}">详情</button></td>
            </tr>`).join('')
        : '<tr><td colspan="7" class="empty">暂无对应数据</td></tr>';
    }

    // 筛选回显胶囊条
    const tip = el('lg-tip');
    const tipTxt = el('lg-tip-txt');
    const parts = filterParts();
    if (tip && tipTxt) {
      if (parts.length) {
        tipTxt.textContent = `已筛选：${parts.join(' · ')}（共 ${total} 条）`;
        tip.style.display = 'inline-flex';
      } else {
        tip.style.display = 'none';
      }
    }

    // 分页栏（无数据时隐藏底部分页栏，对齐全局无数据规范 3.3）
    const pager = el('lg-pager');
    const pgInfo = el('lg-pginfo');
    const pgList = el('lg-pglist');
    const pgJump = el('lg-pgjump');
    if (pager) {
      pager.style.display = total ? 'flex' : 'none';
      if (pgInfo) pgInfo.textContent = `共 ${total} 条`;
      if (pgList) pgList.innerHTML = buildPageButtons(ST.page, pages);
      if (pgJump) { pgJump.max = String(pages); pgJump.value = ''; }
    }
  }

  // 右侧 640px 详情抽屉（展示「操作端」，不展示「所属学校」/「所属机构」；无通知重快照与双 Tab）
  function ensureDrawer() {
    if (ovEl && drEl) return;
    ovEl = document.createElement('div');
    ovEl.className = 'oplog-overlay';
    ovEl.addEventListener('click', closeDrawer);

    drEl = document.createElement('div');
    drEl.className = 'oplog-drawer';
    drEl.setAttribute('role', 'dialog');
    drEl.setAttribute('aria-label', '操作日志详情');
    drEl.innerHTML = `
      <div class="drawer-hd">
        <h3>操作日志详情</h3>
        <button type="button" class="x" aria-label="关闭">✕</button>
      </div>
      <div class="drawer-bd"></div>
    `;
    drEl.querySelector('.x').addEventListener('click', closeDrawer);
    document.body.append(ovEl, drEl);
  }

  function closeDrawer() {
    if (ovEl) ovEl.classList.remove('show');
    if (drEl) drEl.classList.remove('show');
  }

  function kvRow(k, vHtml) {
    return `<div class="kv"><div class="k">${esc(k)}</div><div class="v">${vHtml}</div></div>`;
  }

  function openDetail(item) {
    if (!item) return;
    ensureDrawer();
    const body = drEl.querySelector('.drawer-bd');
    const copyHtml = isBizNo(item.target)
      ? `<button type="button" class="cp-btn" data-cp="${esc(item.target)}">复制</button>`
      : '';
    body.innerHTML =
      kvRow('操作时间', `<span class="mono" style="font-variant-numeric:tabular-nums">${esc(item.t)}</span>`) +
      kvRow('操作人', esc(item.actorName)) +
      kvRow('操作端', esc(item.end)) +
      kvRow('操作类型', tagHtml(item.type)) +
      kvRow('操作对象', targetHtml(item.target) + copyHtml) +
      kvRow('操作详情', `<div class="lg-full-box"><span class="lg-full">${esc(item.detail)}</span></div>`) +
      kvRow('来源 IP', item.ip && item.ip !== '—' ? `<span class="mono">${esc(item.ip)}</span>` : '—');

    body.querySelectorAll('[data-cp]').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = btn.dataset.cp || '';
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(text).then(() => showToast('已复制')).catch(() => showToast('已复制'));
        } else {
          showToast('已复制');
        }
      });
    });

    ovEl.classList.add('show');
    drEl.classList.add('show');
  }

  function exportCSV() {
    const rows = filteredRows();
    if (!rows.length) {
      showToast('当前无数据可导出');
      return;
    }
    const headers = ['操作时间', '操作人', '操作端', '操作类型', '操作对象', '操作详情', '来源 IP'];
    const cell = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const lines = [headers.join(',')].concat(
      rows.map(r => [r.t, r.actorName, r.end, r.type, r.target, r.detail, r.ip].map(cell).join(','))
    );
    const ts = nowTs();
    const fname = `操作日志_${ts.slice(0, 10)}_${ts.slice(11).replace(/:/g, '')}.csv`;
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    showToast(`已导出 ${rows.length} 条 · ${fname}`);
  }

  function resetAll() {
    ST.q = '';
    ST.tp = '';
    ST.ac = '';
    ST.dt = 'm';
    ST.d1 = '';
    ST.d2 = '';
    ST.page = 1;
    const qIn = el('lg-q'); if (qIn) qIn.value = '';
    cbClear('lg-tp');
    cbClear('lg-ac');
    const dtSel = el('lg-dt'); if (dtSel) dtSel.value = 'm';
    const d1 = el('lg-d1'); if (d1) { d1.value = ''; d1.style.display = 'none'; }
    const d2 = el('lg-d2'); if (d2) { d2.value = ''; d2.style.display = 'none'; }
    renderTable();
  }

  function mount(root) {
    host = root;
    host.innerHTML = `
      <div class="school-oplog">
        <div class="page-head">
          <div><h1>操作日志</h1></div>
        </div>
        <div class="lg-card">
          <div class="filter-bar">
            <input class="search" id="lg-q" placeholder="操作对象 / 详情关键词" autocomplete="off">
            <div class="fb-combo" id="lg-tp-cb">
              <input id="lg-tp-in" placeholder="全部操作类型" autocomplete="off">
              <i class="cb-x" id="lg-tp-x" title="清除操作类型筛选">×</i>
              <div class="fb-combo-dd tall" id="lg-tp-dd"></div>
            </div>
            <div class="fb-combo" id="lg-ac-cb">
              <input id="lg-ac-in" placeholder="全部操作人" autocomplete="off">
              <i class="cb-x" id="lg-ac-x" title="清除操作人筛选">×</i>
              <div class="fb-combo-dd tall" id="lg-ac-dd"></div>
            </div>
            <select id="lg-dt" title="按操作时间筛选">
              <option value="today">今天</option>
              <option value="w">近 7 天</option>
              <option value="m" selected>近 30 天</option>
              <option value="custom">自定义区间</option>
            </select>
            <input type="date" id="lg-d1" style="display:none" aria-label="开始日期">
            <input type="date" id="lg-d2" style="display:none" aria-label="结束日期">
            <div class="fb-grow"></div>
            <button type="button" class="btn" id="lg-exp-btn">导出当前结果</button>
          </div>
          <span class="fb-active-tip" id="lg-tip" style="display:none"><span id="lg-tip-txt"></span><i id="lg-tip-x" title="清除全部筛选">×</i></span>
          <div class="lg-table-wrap">
            <table class="lg-table">
              <thead>
                <tr>
                  <th>操作时间</th>
                  <th>操作人</th>
                  <th>操作类型</th>
                  <th>操作对象</th>
                  <th>操作详情</th>
                  <th>来源 IP</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody id="lg-tb"></tbody>
            </table>
          </div>
          <div class="pager" id="lg-pager">
            <div id="lg-pginfo">共 0 条</div>
            <div class="pg-right">
              <div class="pgs" id="lg-pglist"></div>
              <select class="size-sel" id="lg-pgsize" aria-label="每页条数">
                <option value="10">10 条/页</option>
                <option value="20" selected>20 条/页</option>
                <option value="50">50 条/页</option>
                <option value="100">100 条/页</option>
              </select>
              <span class="pg-jump">跳至 <input type="number" id="lg-pgjump" min="1" aria-label="跳转页码"> 页</span>
            </div>
          </div>
        </div>
      </div>
    `;

    // 绑定事件（输入框保持 DOM 稳定，输入不失焦）
    const qIn = el('lg-q');
    qIn.addEventListener('input', () => {
      ST.q = qIn.value;
      ST.page = 1;
      renderTable();
    });

    ['lg-tp', 'lg-ac'].forEach(key => {
      const inp = el(key + '-in');
      const clr = el(key + '-x');
      inp.addEventListener('focus', () => { inp.select(); cbOpen(key); });
      inp.addEventListener('input', () => {
        const c = CB[key];
        if (c.val()) {
          el(key + '-cb').classList.remove('has-val');
          inp.title = '';
          c.onSet('');
        }
        cbOpen(key);
      });
      inp.addEventListener('keydown', e => { if (e.key === 'Escape') cbClose(key); });
      clr.addEventListener('click', e => { e.stopPropagation(); cbSet(key, ''); });
    });

    host.addEventListener('mousedown', e => {
      const opt = e.target.closest('.cb-opt[data-cb-key]');
      if (opt) {
        e.preventDefault();
        cbSet(opt.dataset.cbKey, opt.dataset.cbVal);
      }
    });

    const dtSel = el('lg-dt');
    const d1 = el('lg-d1');
    const d2 = el('lg-d2');
    dtSel.addEventListener('change', () => {
      ST.dt = dtSel.value;
      const custom = ST.dt === 'custom';
      d1.style.display = custom ? '' : 'none';
      d2.style.display = custom ? '' : 'none';
      if (!custom) { ST.d1 = ''; ST.d2 = ''; d1.value = ''; d2.value = ''; }
      ST.page = 1;
      renderTable();
    });
    d1.addEventListener('change', () => { ST.d1 = d1.value; ST.page = 1; renderTable(); });
    d2.addEventListener('change', () => { ST.d2 = d2.value; ST.page = 1; renderTable(); });

    el('lg-exp-btn').addEventListener('click', exportCSV);
    el('lg-tip-x').addEventListener('click', resetAll);

    el('lg-tb').addEventListener('click', e => {
      const btn = e.target.closest('[data-open-idx]');
      if (btn) {
        e.stopPropagation();
        openDetail(curPageRows[Number(btn.dataset.openIdx)]);
        return;
      }
      const tr = e.target.closest('tr[data-row-idx]');
      if (tr) openDetail(curPageRows[Number(tr.dataset.rowIdx)]);
    });

    el('lg-pglist').addEventListener('click', e => {
      const btn = e.target.closest('button.pg[data-pg]');
      if (!btn || btn.disabled) return;
      ST.page = Number(btn.dataset.pg) || 1;
      renderTable();
    });

    el('lg-pgsize').addEventListener('change', e => {
      ST.size = Number(e.target.value) || 20;
      ST.page = 1;
      renderTable();
    });

    const pgJump = el('lg-pgjump');
    const doJump = () => {
      const v = parseInt(pgJump.value, 10);
      if (!isNaN(v) && v >= 1) {
        ST.page = v;
        renderTable();
      } else {
        pgJump.value = '';
      }
    };
    pgJump.addEventListener('keydown', e => { if (e.key === 'Enter') { doJump(); pgJump.blur(); } });
    pgJump.addEventListener('blur', doJump);

    renderTable();
  }

  document.addEventListener('click', e => {
    if (!e.target.closest('.fb-combo')) cbCloseAll();
  });
  window.addEventListener('scroll', e => {
    if (!(e.target && e.target.closest && e.target.closest('.fb-combo-dd'))) cbCloseAll();
  }, true);
  window.addEventListener('resize', () => cbCloseAll());
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drEl && drEl.classList.contains('show')) closeDrawer();
  });

  window.addEventListener('storage', e => { if (e.key === KEY && host) renderTable(); });
  window.addEventListener('message', e => {
    if (e.origin === location.origin && e.data?.channel === 'zxh-content-v1' && e.data?.type === 'refresh' && host) {
      renderTable();
    }
  });

  window.SchoolOperationLog = {
    mount,
    draw: renderTable,
    append(entry) {
      try {
        if (!entry || typeof entry !== 'object') return;
        const type = entry.type || '提出反馈';
        const allowed = new Set(TYPE_GROUPS.flatMap(g => g[1]));
        if (!allowed.has(type)) return;
        const meta = resolveActor(entry.actor, entry.actorName, entry.end);
        const end = normalizeEnd(entry.end, meta.v);
        let target = String(entry.target || entry.object || '').trim();
        if (!target) {
          if (type === '提出反馈' || type === '反馈追问') {
            const pfx = end === '家长端' ? 'P' : end === '教师端' ? 'T' : 'S';
            const kindCh = String(entry.detail || '').includes('功能建议') ? 'J' : 'W';
            const yy = String(new Date().getFullYear()).slice(-2);
            target = `${pfx}${kindCh}${yy}${String(Date.now() % 1000000).padStart(6, '0')}`;
          } else {
            target = `${SCHOOL_NAME} - 未命名通知`;
          }
        } else if (
          ['发布通知', '发布定时通知', '修改通知', '删除通知', '删除定时通知'].includes(type) &&
          !target.includes(' - ')
        ) {
          target = `${SCHOOL_NAME} - ${target}`;
        }
        const detail = entry.noticeSnapshot
          ? formatNoticeSnapshotV12(entry.noticeSnapshot, type, meta.n)
          : String(entry.detail || '—');
        const list = loadStored();
        list.unshift({
          t: entry.t || entry.time || nowTs(),
          actor: meta.v,
          actorName: meta.n,
          end,
          type,
          target,
          detail,
          ip: entry.ip || '183.129.160.44'
        });
        localStorage.setItem(KEY, JSON.stringify(list.slice(0, 500)));
        if (host) renderTable();
      } catch {}
    }
  };
})();

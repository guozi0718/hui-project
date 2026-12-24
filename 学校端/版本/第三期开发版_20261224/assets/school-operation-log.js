/* 学校端操作日志（参考学校端原生 5 列无详情框架：时间 / 操作人 / 操作类型 / 操作对象 / 变更内容）
 * 规则要点：
 * 1. 汇聚展示本校三端日志：学校端（学校 Web）、教师端、家长端（端称谓统一不带“小程序”字样；无「反馈追问」）
 * 2. 「操作人」列：学校 Web 仅展示姓名（如 `陈校长`，不展示来源端）；非学校 Web 展示 `姓名（来源端）`（如 `王芳（教师端）`、`赵先生（家长端）`）
 * 3. 无详情列与详情抽屉，「变更内容」列直接完整换行展示纯文本流水账/变更 Diff
 * 4. 通知类「发布对象」统一为 `学生*人，教师*人`；用户反馈类「操作对象」统一为 10 位反馈记录编号
 */
(() => {
  'use strict';

  const KEY = 'zxh-school-oplog-v3';
  const TENANT_KEY = 'zxh_school_active_tenant_v5';

  function getActiveSchoolId() {
    try {
      const raw = localStorage.getItem(TENANT_KEY) || '2094347208544206848';
      if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.resolveCanonicalSchoolId === 'function') {
        return window.ZXHMoralCrossHub.resolveCanonicalSchoolId(raw) || '2094347208544206848';
      }
      return raw === 'sc-sy1x' ? 'sc-sy1x' : '2094347208544206848';
    } catch {
      return '2094347208544206848';
    }
  }

  function getActiveSchoolName() {
    return getActiveSchoolId() === 'sc-sy1x' ? '市实验一小' : '曲水一中';
  }

  function resolveEntrySchoolId(l) {
    if (!l || typeof l !== 'object') return '2094347208544206848';
    const raw = l.schoolId || l.schoolName || l.school || '';
    if (window.ZXHMoralCrossHub && typeof window.ZXHMoralCrossHub.resolveCanonicalSchoolId === 'function') {
      const cid = window.ZXHMoralCrossHub.resolveCanonicalSchoolId(raw);
      if (cid) return cid;
    }
    if (String(raw).includes('实验一小') || raw === 'sc-sy1x') return 'sc-sy1x';
    return '2094347208544206848';
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const isBizNo = t => /^(SS|RO|RT|PM|RA|WD|FH|MP|MC|DK|RS|RF|QR)\d|^VF-|^[PTSA][WJ]\d{8}$|^\d{10,16}$/.test(String(t || ''));

  const TAG_MAP = {
    '发布通知': 'tag-on',
    '发布定时通知': 'tag-blue',
    '修改通知': 'tag-warn',
    '删除通知': 'tag-danger',
    '删除定时通知': 'tag-danger',
    '提出反馈': 'tag-blue',
    '新建点评卡': 'tag-on',
    '修改点评卡': 'tag-warn',
    '删除点评卡': 'tag-danger',
    '提报生卡': 'tag-blue',
    '取消办理记录': 'tag-danger',
    '确认收货': 'tag-on',
    '查看二维码': 'tag-blue',
    '回收点评卡': 'tag-blue',
    '清点重置': 'tag-on',
    '作废点评卡': 'tag-danger',
    '重新启用点评卡': 'tag-on',
    '导出使用记录': 'tag-blue',
    '德育点评卡': 'tag-blue',
    '学校档案': 'tag-blue',
    '评价项管理': 'tag-warn',
    '评价记录': 'tag-blue',
    '评价报告': 'tag-blue',
    '年级管理': 'tag-blue',
    '班级管理': 'tag-blue',
    '学生管理': 'tag-blue',
    '家长管理': 'tag-blue',
    '教师管理': 'tag-blue',
    '职务管理': 'tag-blue',
    '升班与毕业': 'tag-on',
    '办理离校': 'tag-warn',
    '办理毕业': 'tag-on',
    '还原学生': 'tag-blue',
    '注册审核': 'tag-on',
    '教师审核': 'tag-on',
    '请假审批': 'tag-blue',
    '班次设置': 'tag-warn',
    '排班表设置': 'tag-warn',
    '特殊日期排班': 'tag-warn',
    '放学设置': 'tag-warn',
    '放学二维码': 'tag-blue',
    '预警处理': 'tag-warn',
    '控辍保学台账': 'tag-blue',
    '关爱管理': 'tag-blue',
    '检查项管理': 'tag-warn',
    '班级评价记录': 'tag-blue',
    '班级评价设置': 'tag-warn',
    '角色管理': 'tag-warn',
    '用户管理': 'tag-warn',
    '值周教师管理': 'tag-blue',
    '公众号推送设置': 'tag-warn',
    '学年管理': 'tag-warn'
  };

  const TYPE_GROUPS = [
    ['德育点评卡', ['新建点评卡', '修改点评卡', '删除点评卡', '提报生卡', '取消办理记录', '确认收货', '查看二维码', '回收点评卡', '清点重置', '作废点评卡', '重新启用点评卡', '导出使用记录', '德育点评卡']],
    ['家校通知', ['发布通知', '发布定时通知', '修改通知', '删除通知', '删除定时通知']],
    ['用户反馈', ['提出反馈']],
    ['学校与德育管理', ['学校档案', '评价项管理', '评价记录', '评价报告', '年级管理', '班级管理', '学生管理', '家长管理', '教师管理', '职务管理', '升班与毕业', '办理离校', '办理毕业', '还原学生', '注册审核', '教师审核', '请假审批', '班次设置', '排班表设置', '特殊日期排班', '放学设置', '放学二维码', '预警处理', '控辍保学台账', '关爱管理', '检查项管理', '班级评价记录', '班级评价设置', '角色管理', '用户管理', '值周教师管理', '公众号推送设置', '学年管理']]
  ];

  const ACTORS = [
    { v: 'sch_chen', n: '陈校长', end: '学校端' },
    { v: 'sch_liu', n: '刘婧', end: '学校端' },
    { v: 'sch_zhang', n: '张主任', end: '学校端' },
    { v: 'tea_li', n: '李明', end: '教师端' },
    { v: 'tea_wang', n: '王芳', end: '教师端' },
    { v: 'par_sun', n: '孙女士', end: '家长端' },
    { v: 'par_zhao', n: '赵先生', end: '家长端' }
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

  function fmtDisplayTime(ts) {
    const s = String(ts || '').trim();
    return s.length >= 16 ? s.slice(0, 16) : (s || '—');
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
    return { v: k || cleanName, n: cleanName, end: normalizeEnd(rawEnd, k) };
  }

  // 操作人展示规则：学校 Web（学校端）仅展示姓名；教师端 / 家长端展示「姓名（来源端）」
  function formatActorCell(actorName, end) {
    if (!end || end === '学校端') return esc(actorName);
    return `${esc(actorName)}<span class="lg-actor-src">（${esc(end)}）</span>`;
  }

  function formatNoticeSnapshotV12(s, type, actorName) {
    if (!s || typeof s !== 'object') return '';
    const title = String(s.title || '未命名通知').trim();
    const p = s.publishSettings || {};
    if (type === '删除通知') return `删除通知“${title}”`;
    if (type === '删除定时通知') {
      const sched = String(p.schedule || s.scheduleTime || '').replace(/^预定\s*/, '').trim() || '—';
      return `删除定时通知“${title}”（原定发送：${sched}）`;
    }
    const kind = s.kind || '普通通知';
    const identity = s.identity
      ? String(s.identity)
      : (actorName ? `${actorName}（个人名义）` : `${getActiveSchoolName()}（学校名义）`);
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
    return `通知类型：${kind}；发布名义：${identity}；查收方式：${ack}；定时发送：${schedStr}；正文：${blockDesc}；附件：${attDesc}；发布对象：学生${stuCnt}人，教师${teaCnt}人。`;
  }

  function buildSeeds() {
    const curSid = getActiveSchoolId();
    const curSchoolName = getActiveSchoolName();
    return [
      {
        schoolId: curSid,
        t: agoTs(0, 11, 18, 5),
        actor: 'sch_liu',
        actorName: '刘婧',
        end: '学校端',
        type: '提报生卡',
        target: curSid === 'sc-sy1x' ? 'MP202612140101' : 'MP202612140006',
        detail: curSid === 'sc-sy1x'
          ? '提报生卡批次 MP202612140101（含 DK202612140101 共 1 种点评卡、500 张，状态：待下单）'
          : '提报生卡批次 MP202612140006（含 DK202612140008、DK202612140009 共 2 种点评卡、1000 张，状态：待下单）'
      },
      {
        schoolId: curSid,
        t: agoTs(0, 10, 55, 42),
        actor: 'sch_liu',
        actorName: '刘婧',
        end: '学校端',
        type: '清点重置',
        target: curSid === 'sc-sy1x' ? 'RS20260705001' : 'RS20261211001',
        detail: curSid === 'sc-sy1x'
          ? '回收清点重置批次 RS20260705001：重置点评卡 100100038196（轮次+1并轮换防伪签名，恢复为待使用）'
          : '回收清点重置批次 RS20261211001：共重置 2 张点评卡（轮次+1并轮换防伪签名，全部恢复为待使用）'
      },
      {
        schoolId: curSid,
        t: agoTs(0, 10, 42, 18),
        actor: 'sch_chen',
        actorName: '陈校长',
        end: '学校端',
        type: '发布通知',
        target: `${curSchoolName} - 关于开展2026年秋季校园开放日的通知`,
        detail: `通知类型：美文通知；发布名义：${curSchoolName}（学校名义）；查收方式：签字；定时发送：关闭（立即发送）；正文：3块（含1图）；附件：2份（校园平面导览图.png、开放日日程安排链接）；发布对象：学生212人，教师28人。`
      },
      {
        schoolId: curSid,
        t: agoTs(0, 9, 15, 4),
        actor: 'sch_chen',
        actorName: '陈校长',
        end: '学校端',
        type: '修改通知',
        target: `${curSchoolName} - 关于召开2026年秋季期中家长会的通知`,
        detail: '修改通知“关于召开2026年秋季期中家长会的通知”：正文内容已修改（原1块→现2块）；附件新增《校园安全宣讲短片.mp4》（现共1份）；发布对象：学生320人，教师12人→学生363人，教师12人；查收方式：普通→确认。'
      },
      {
        schoolId: curSid,
        t: agoTs(1, 16, 28, 55),
        actor: 'sch_liu',
        actorName: '刘婧',
        end: '学校端',
        type: '发布定时通知',
        target: `${curSchoolName} - 关于元旦放假及假期安全提醒的通知`,
        detail: `通知类型：美文通知；发布名义：${curSchoolName}（学校名义）；查收方式：确认；定时发送：预定 2026-12-30 09:00；正文：2块（含1图）；附件：1份（假期安全须知长图.png）；发布对象：学生410人，教师26人。`
      },
      {
        schoolId: curSid,
        t: agoTs(1, 15, 12, 30),
        actor: 'tea_li',
        actorName: '李明',
        end: '教师端',
        type: '发布定时通知',
        target: `${curSchoolName} - 二年级1班周一升旗仪式着装提醒`,
        detail: '通知类型：普通通知；发布名义：李明老师（个人名义）；查收方式：普通；定时发送：预定 2026-12-09 19:30；正文：1块（纯文字）；附件：0份；发布对象：学生44人，教师0人。'
      },
      {
        schoolId: curSid,
        t: agoTs(1, 14, 5, 31),
        actor: 'sch_chen',
        actorName: '陈校长',
        end: '学校端',
        type: '删除通知',
        target: `${curSchoolName} - 关于临时取消周五课后托管的紧急通知`,
        detail: '删除通知“关于临时取消周五课后托管的紧急通知”'
      },
      {
        schoolId: curSid,
        t: agoTs(2, 11, 22, 9),
        actor: 'sch_zhang',
        actorName: '张主任',
        end: '学校端',
        type: '删除定时通知',
        target: `${curSchoolName} - 关于冬季作息时间调整的预发通知`,
        detail: '删除定时通知“关于冬季作息时间调整的预发通知”（原定发送：2026-12-30 09:00）'
      },
      {
        schoolId: curSid,
        t: agoTs(2, 10, 8, 40),
        actor: 'tea_wang',
        actorName: '王芳',
        end: '教师端',
        type: '发布通知',
        target: `${curSchoolName} - 三年级2班语文默写及周末阅读打卡提醒`,
        detail: '通知类型：普通通知；发布名义：王芳老师（个人名义）；查收方式：普通；定时发送：关闭（立即发送）；正文：1块（纯文字）；附件：0份；发布对象：学生42人，教师0人。'
      },
      {
        schoolId: curSid,
        t: agoTs(3, 14, 18, 22),
        actor: 'tea_wang',
        actorName: '王芳',
        end: '教师端',
        type: '修改通知',
        target: `${curSchoolName} - 三年级2班秋季研学集合时间提醒`,
        detail: '修改通知“三年级2班秋季研学集合时间提醒”：标题：三年级2班研学通知→三年级2班秋季研学集合时间提醒；定时发送：预定 2026-12-10 08:00→预定 2026-12-10 07:30；查收方式：普通→签字。'
      },
      {
        t: agoTs(3, 11, 20, 8),
        actor: 'par_zhao',
        actorName: '赵先生',
        end: '家长端',
        type: '提出反馈',
        target: 'PW26000018',
        detail: '提交产品体验反馈：校徽定位轨迹在早高峰进校门时偶尔延迟2分钟推送，麻烦排查。（附图1张）'
      },
      {
        t: agoTs(3, 10, 16, 33),
        actor: 'sch_chen',
        actorName: '陈校长',
        end: '学校端',
        type: '提出反馈',
        target: 'SW26000012',
        detail: '提交异常问题：学校端查看已发通知未读名单时，筛选年级后翻页偶尔回到第一页。（附图1张）'
      },
      {
        t: agoTs(4, 17, 6, 19),
        actor: 'tea_wang',
        actorName: '王芳',
        end: '教师端',
        type: '提出反馈',
        target: 'TJ26000009',
        detail: '提交功能建议：希望教师端发布家校通知时支持按未读家长一键发送二次提醒。（附图0张）'
      },
      {
        t: agoTs(6, 9, 32, 50),
        actor: 'par_sun',
        actorName: '孙女士',
        end: '家长端',
        type: '提出反馈',
        target: 'PJ26000023',
        detail: '提交功能建议：家长端查看考勤打卡记录时，建议支持按月份切换统计视图。（附图1张）'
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
    const curSid = getActiveSchoolId();
    const liveTypes = new Set(TYPE_GROUPS.flatMap(g => g[1]));
    const merged = [...loadStored(), ...buildSeeds()]
      .filter(l => liveTypes.has(l.type) && resolveEntrySchoolId(l) === curSid)
      .map(l => {
        const meta = resolveActor(l.actor, l.actorName, l.end);
        return {
          t: l.t || l.time || nowTs(),
          actor: meta.v,
          actorName: l.actorName || meta.n,
          end: normalizeEnd(l.end, meta.v),
          type: l.type,
          target: l.target || l.object || '—',
          detail: l.detail || '—'
        };
      });
    merged.sort((a, b) => String(b.t).localeCompare(String(a.t)));
    return merged;
  }

  // 默认近 30 天、每页 10 条（对齐参考图）
  const ST = { q: '', tp: '', dt: 'm', d1: '', d2: '', page: 1, size: 10 };
  let host = null;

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

  function filteredRows() {
    const kw = ST.q.trim().toLowerCase();
    return allLogs().filter(l => {
      if (kw && !(`${l.target} ${l.detail} ${l.actorName} ${l.end}`).toLowerCase().includes(kw)) return false;
      if (ST.tp && l.type !== ST.tp) return false;
      if (!inTimeRange(l.t)) return false;
      return true;
    });
  }

  function tagHtml(type) {
    const cls = TAG_MAP[type] || 'tag-off';
    return `<span class="tag ${cls}">${esc(type)}</span>`;
  }

  function targetHtml(target) {
    if (!target || target === '—') return '—';
    return isBizNo(target) ? `<span class="lg-obj-mono">${esc(target)}</span>` : esc(target);
  }

  const TYPE_OPTS = TYPE_GROUPS.flatMap(([g, list]) => list.map(t => ({ v: t, n: t, g })));

  function el(id) { return host ? host.querySelector('#' + id) : null; }

  function cbClose() {
    const wrap = el('lg-tp-cb');
    if (wrap) wrap.classList.remove('open');
  }

  function cbOpen() {
    const wrap = el('lg-tp-cb');
    const inp = el('lg-tp-in');
    const dd = el('lg-tp-dd');
    if (!wrap || !inp || !dd) return;
    wrap.classList.add('open');
    const r = inp.getBoundingClientRect();
    dd.style.left = r.left + 'px';
    dd.style.top = (r.bottom + 4) + 'px';
    dd.style.maxHeight = Math.max(160, Math.min(360, window.innerHeight - r.bottom - 16)) + 'px';
    cbList();
  }

  function cbList() {
    const dd = el('lg-tp-dd');
    const inp = el('lg-tp-in');
    if (!dd || !inp) return;
    const q = ST.tp ? '' : inp.value.trim().toLowerCase();
    const hits = TYPE_OPTS.filter(o => !q || (`${o.n} ${o.g}`).toLowerCase().includes(q));
    let lastG = '';
    dd.innerHTML = hits.length
      ? hits.map(o => {
          const grpHtml = o.g !== lastG ? ((lastG = o.g), `<div class="cb-grp">${esc(o.g)}</div>`) : '';
          return `${grpHtml}<div class="cb-opt${ST.tp === o.v ? ' cur' : ''}" data-cb-val="${esc(o.v)}"><span>${esc(o.n)}</span></div>`;
        }).join('')
      : '<div class="cb-empty">无匹配操作类型</div>';
  }

  function cbSet(v) {
    const wrap = el('lg-tp-cb');
    const inp = el('lg-tp-in');
    if (!wrap || !inp) return;
    inp.value = v || '';
    wrap.classList.toggle('has-val', !!v);
    cbClose();
    ST.tp = v || '';
    ST.page = 1;
    renderTable();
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
    const curRows = rows.slice(start, start + ST.size);

    const tb = el('lg-tb');
    if (tb) {
      tb.innerHTML = total
        ? curRows.map(l => `
            <tr>
              <td class="lg-time" title="${esc(l.t)}">${esc(fmtDisplayTime(l.t))}</td>
              <td class="lg-actor">${formatActorCell(l.actorName, l.end)}</td>
              <td style="white-space:nowrap">${tagHtml(l.type)}</td>
              <td class="lg-obj-td">${targetHtml(l.target)}</td>
              <td class="lg-content-td">${esc(l.detail)}</td>
            </tr>`).join('')
        : '<tr><td colspan="5" class="empty">暂无对应数据</td></tr>';
    }

    const pager = el('lg-pager');
    const pgInfo = el('lg-pginfo');
    const pgList = el('lg-pglist');
    const pgJump = el('lg-pgjump');
    const pgTotalPages = el('lg-pgpages');
    if (pager) {
      pager.style.display = total ? 'flex' : 'none';
      if (pgInfo) pgInfo.textContent = `共 ${total} 条数据`;
      if (pgList) pgList.innerHTML = buildPageButtons(ST.page, pages);
      if (pgJump) { pgJump.max = String(pages); pgJump.value = String(ST.page); }
      if (pgTotalPages) pgTotalPages.textContent = `/ ${pages} 页`;
    }
  }

  function mount(root) {
    host = root;
    host.innerHTML = `
      <div class="school-oplog">
        <div class="lg-card">
          <div class="page-head">
            <h1>操作日志</h1>
          </div>
          <div class="filter-bar">
            <input class="search" id="lg-q" placeholder="搜索操作对象或变更内容" autocomplete="off">
            <div class="fb-combo" id="lg-tp-cb">
              <input id="lg-tp-in" placeholder="全部操作类型" autocomplete="off">
              <i class="cb-x" id="lg-tp-x" title="清除操作类型筛选">×</i>
              <div class="fb-combo-dd" id="lg-tp-dd"></div>
            </div>
            <select id="lg-dt" title="按时间筛选">
              <option value="today">今天</option>
              <option value="w">近 7 天</option>
              <option value="m" selected>近 30 天</option>
              <option value="custom">自定义区间</option>
            </select>
            <input type="date" id="lg-d1" style="display:none" aria-label="开始日期">
            <input type="date" id="lg-d2" style="display:none" aria-label="结束日期">
          </div>
          <div class="lg-table-wrap">
            <table class="lg-table">
              <thead>
                <tr>
                  <th style="width:152px">时间</th>
                  <th style="width:140px">操作人</th>
                  <th style="width:128px">操作类型</th>
                  <th style="width:220px">操作对象</th>
                  <th>变更内容</th>
                </tr>
              </thead>
              <tbody id="lg-tb"></tbody>
            </table>
          </div>
          <div class="pager" id="lg-pager">
            <div id="lg-pginfo">共 0 条数据</div>
            <div class="pg-right">
              <select class="size-sel" id="lg-pgsize" aria-label="每页条数">
                <option value="10" selected>10 条/页</option>
                <option value="20">20 条/页</option>
                <option value="50">50 条/页</option>
              </select>
              <div class="pgs" id="lg-pglist"></div>
              <span class="pg-jump">跳至 <input type="number" id="lg-pgjump" min="1" value="1" aria-label="跳转页码"> <span id="lg-pgpages">/ 1 页</span></span>
            </div>
          </div>
        </div>
      </div>
    `;

    const qIn = el('lg-q');
    qIn.addEventListener('input', () => {
      ST.q = qIn.value;
      ST.page = 1;
      renderTable();
    });

    const tpIn = el('lg-tp-in');
    const tpClr = el('lg-tp-x');
    tpIn.addEventListener('focus', () => { tpIn.select(); cbOpen(); });
    tpIn.addEventListener('input', () => {
      if (ST.tp) {
        ST.tp = '';
        el('lg-tp-cb').classList.remove('has-val');
        ST.page = 1;
        renderTable();
      }
      cbOpen();
    });
    tpIn.addEventListener('keydown', e => { if (e.key === 'Escape') cbClose(); });
    tpClr.addEventListener('click', e => { e.stopPropagation(); cbSet(''); });

    host.addEventListener('mousedown', e => {
      const opt = e.target.closest('.cb-opt[data-cb-val]');
      if (opt) {
        e.preventDefault();
        cbSet(opt.dataset.cbVal);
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

    el('lg-pglist').addEventListener('click', e => {
      const btn = e.target.closest('button.pg[data-pg]');
      if (!btn || btn.disabled) return;
      ST.page = Number(btn.dataset.pg) || 1;
      renderTable();
    });

    el('lg-pgsize').addEventListener('change', e => {
      ST.size = Number(e.target.value) || 10;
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
        pgJump.value = String(ST.page);
      }
    };
    pgJump.addEventListener('keydown', e => { if (e.key === 'Enter') { doJump(); pgJump.blur(); } });
    pgJump.addEventListener('blur', doJump);

    renderTable();
  }

  document.addEventListener('click', e => {
    if (!e.target.closest('.fb-combo')) cbClose();
  });
  window.addEventListener('scroll', e => {
    if (!(e.target && e.target.closest && e.target.closest('.fb-combo-dd'))) cbClose();
  }, true);
  window.addEventListener('resize', () => cbClose());

  window.addEventListener('storage', e => { if ((e.key === KEY || e.key === TENANT_KEY) && host) renderTable(); });
  window.addEventListener('zxh-oplog-updated', () => { if (host) renderTable(); });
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
          if (type === '提出反馈') {
            const pfx = end === '家长端' ? 'P' : end === '教师端' ? 'T' : 'S';
            const kindCh = String(entry.detail || '').includes('功能建议') ? 'J' : 'W';
            const yy = String(new Date().getFullYear()).slice(-2);
            target = `${pfx}${kindCh}${yy}${String(Date.now() % 1000000).padStart(6, '0')}`;
          } else {
            target = `${getActiveSchoolName()} - 未命名通知`;
          }
        } else if (
          ['发布通知', '发布定时通知', '修改通知', '删除通知', '删除定时通知'].includes(type) &&
          !target.includes(' - ')
        ) {
          target = `${getActiveSchoolName()} - ${target}`;
        }
        const detail = entry.noticeSnapshot
          ? formatNoticeSnapshotV12(entry.noticeSnapshot, type, meta.n)
          : String(entry.detail || '—');
        const list = loadStored();
        const entrySid = resolveEntrySchoolId(entry.schoolId || entry.schoolName ? entry : { schoolId: getActiveSchoolId() });
        list.unshift({
          schoolId: entrySid,
          schoolName: entrySid === 'sc-sy1x' ? '市实验一小' : '曲水一中',
          t: entry.t || entry.time || nowTs(),
          actor: meta.v,
          actorName: meta.n,
          end,
          type,
          target,
          detail
        });
        localStorage.setItem(KEY, JSON.stringify(list.slice(0, 500)));
        if (host) renderTable();
      } catch {}
    }
  };
})();

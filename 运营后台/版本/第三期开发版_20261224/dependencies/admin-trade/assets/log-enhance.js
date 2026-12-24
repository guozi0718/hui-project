/* 操作日志全端轻量流水账增强脚本（挂载于 admin-trade#log）
 * 1. 通知类去掉重快照，全部改为轻量流水账摘要 / 字段级变更 Diff，并移除草稿/模板5类及账号管理
 * 2. 不同角色展示规则：运营后台列表无副行、详情不展示操作端与所属机构；代理商列表副行仅展示代理商公司名称、详情仅展示「所属代理商」；学校/教师/家长列表副行展示「学校端/教师端/家长端 · 学校名称」、详情展示「操作端」与「所属学校」
 * 3. 端名称统一规范：运营后台 / 代理商端 / 学校端 / 教师端 / 家长端（不带“小程序”字样）
 */
(() => {
  'use strict';

  const EXTRA_GROUPS = [
    ['家校通知', ['发布通知', '代发通知', '发布定时通知', '代发定时通知', '修改通知', '删除通知', '删除定时通知']],
    ['客服管理', ['新增平台客服', '新增代理商客服', '编辑客服', '删除客服', '设置默认客服', '修改关联学校', '修改关联代理商']],
    ['用户反馈', ['回复反馈', '提出反馈', '反馈追问']],
    ['校徽文案配置', ['修改监管账号配置', '修改学校账号配置']],
    ['德育点评卡与钱包', ['配置德育点评卡套餐', '点评卡确认下单', '点评卡代扣下单', '点评卡提交生产', '点评卡批次发货', '点评卡代确认收货', '导出点评卡制作包', '取消点评卡办理', '点评卡直接退款', '通过点评卡退款审核', '驳回点评卡退款审核', '代理商钱包充值', '审核通过钱包充值申请', '驳回代理商充值申请', '钱包充值按原单补记', '登记钱包对账复核', '取消办理']],
  ];

  const EXTRA_TAGS = {
    '发布通知': 'tag-on', '代发通知': 'tag-on', '发布定时通知': 'tag-blue', '代发定时通知': 'tag-blue',
    '修改通知': 'tag-warn', '删除通知': 'tag-off', '删除定时通知': 'tag-off',
    '新增平台客服': 'tag-on', '新增代理商客服': 'tag-on', '编辑客服': 'tag-blue', '删除客服': 'tag-off',
    '设置默认客服': 'tag-warn', '修改关联学校': 'tag-blue', '修改关联代理商': 'tag-blue',
    '回复反馈': 'tag-on', '提出反馈': 'tag-blue', '反馈追问': 'tag-warn',
    '修改监管账号配置': 'tag-blue', '修改学校账号配置': 'tag-blue',
    '配置德育点评卡套餐': 'tag-blue', '点评卡确认下单': 'tag-on', '点评卡代扣下单': 'tag-on', '点评卡提交生产': 'tag-blue',
    '点评卡批次发货': 'tag-blue', '点评卡代确认收货': 'tag-on',
    '导出点评卡制作包': 'tag-on', '取消点评卡办理': 'tag-warn', '点评卡直接退款': 'tag-warn',
    '通过点评卡退款审核': 'tag-on', '驳回点评卡退款审核': 'tag-off',
    '代理商钱包充值': 'tag-on', '审核通过钱包充值申请': 'tag-on',
    '驳回代理商充值申请': 'tag-off', '钱包充值按原单补记': 'tag-on', '登记钱包对账复核': 'tag-blue',
  };

  const EXTRA_ACTORS = [
    { v: 'sch_qihang', n: '陈校长', u: 'sch_qihang', grp: '学校账号', end: '学校端', org: '启航小学' },
    { v: 'sch_sun', n: '刘婧', u: 'sch_sun', grp: '学校账号', end: '学校端', org: '阳光实验学校' },
    { v: 'tea_wang', n: '王芳', u: 'tea_wang', grp: '教师账号', end: '教师端', org: '市实验一小' },
    { v: 'tea_li', n: '李明', u: 'tea_li', grp: '教师账号', end: '教师端', org: '示范小学' },
    { v: 'par_zhao', n: '赵先生', u: '138****6612', grp: '家长账号', end: '家长端', org: '示范小学' },
    { v: 'par_sun', n: '孙女士', u: '139****4408', grp: '家长账号', end: '家长端', org: '启航小学' },
  ];
  const ACTOR_META = Object.fromEntries(EXTRA_ACTORS.map(a => [a.v, a]));

  const pad = n => String(n).padStart(2, '0');
  const agoTs = (days, h, m, s) => {
    const d = new Date(Date.now() - days * 86400000);
    d.setHours(h, m, s, 0);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  function buildLightweightSeeds() {
    return [
      // 家校通知（7 类轻量流水账 / Diff，覆盖运营后台、代理商端、学校端、教师端）
      {
        t: agoTs(0, 10, 42, 18), actor: 'ops_liu', actorName: '刘俊涛', end: '运营后台', org: '平台运营',
        type: '代发通知', target: '示范小学 - 关于开展2026年秋季校园开放日的通知',
        detail: '通知类型：美文通知；发布名义：示范小学（学校名义）；查收方式：签字；定时发送：关闭（立即发送）；正文：3块（含1图）；附件：2份（校园平面导览图.png、开放日日程安排链接）；发布对象：学生212人，教师28人。',
        ip: '115.236.92.14'
      },
      {
        t: agoTs(0, 9, 15, 4), actor: 'ag_hz', actorName: '陈经理', end: '代理商端', org: '杭州启航教育',
        type: '修改通知', target: '阳光实验学校 - 关于召开2026年秋季期中家长会的通知',
        detail: '修改通知“关于召开2026年秋季期中家长会的通知”：正文内容已修改（原1块→现2块）；附件新增《校园安全宣讲短片.mp4》（现共1份）；发布对象：学生320人，教师12人→学生363人，教师12人；查收方式：普通→确认。',
        ip: '122.224.81.203'
      },
      {
        t: agoTs(1, 16, 28, 55), actor: 'ops_chen', actorName: '陈思远', end: '运营后台', org: '平台运营',
        type: '代发定时通知', target: '启航小学 - 关于元旦放假及假期安全提醒的通知',
        detail: '通知类型：美文通知；发布名义：启航小学（学校名义）；查收方式：确认；定时发送：预定 2026-12-30 09:00；正文：2块（含1图）；附件：1份（假期安全须知长图.png）；发布对象：学生410人，教师26人。',
        ip: '115.236.92.18'
      },
      {
        t: agoTs(1, 15, 12, 30), actor: 'tea_li', actorName: '李明', end: '教师端', org: '示范小学',
        type: '发布定时通知', target: '示范小学 - 二年级1班周一升旗仪式着装提醒',
        detail: '通知类型：普通通知；发布名义：李明老师（个人名义）；查收方式：普通；定时发送：预定 2026-12-09 19:30；正文：1块（纯文字）；附件：0份；发布对象：学生44人，教师0人。',
        ip: '117.136.79.42'
      },
      {
        t: agoTs(1, 14, 5, 31), actor: 'sch_qihang', actorName: '陈校长', end: '学校端', org: '启航小学',
        type: '删除通知', target: '启航小学 - 关于临时取消周五课后托管的紧急通知',
        detail: '删除通知“关于临时取消周五课后托管的紧急通知”',
        ip: '183.129.160.44'
      },
      {
        t: agoTs(2, 11, 22, 9), actor: 'ops_liu', actorName: '刘俊涛', end: '运营后台', org: '平台运营',
        type: '删除定时通知', target: '示范小学 - 关于冬季作息时间调整的预发通知',
        detail: '删除定时通知“关于冬季作息时间调整的预发通知”（原定发送：2026-12-30 09:00）',
        ip: '115.236.92.14'
      },
      {
        t: agoTs(2, 10, 8, 40), actor: 'tea_wang', actorName: '王芳', end: '教师端', org: '市实验一小',
        type: '发布通知', target: '市实验一小 - 三年级2班语文默写及周末阅读打卡提醒',
        detail: '通知类型：普通通知；发布名义：王芳老师（个人名义）；查收方式：普通；定时发送：关闭（立即发送）；正文：1块（纯文字）；附件：0份；发布对象：学生42人，教师0人。',
        ip: '223.104.212.88'
      },
      // 客服管理（7 类）
      {
        t: agoTs(3, 17, 12, 46), actor: 'ag_xm', actorName: '林晓雨', end: '代理商端', org: '厦门代理商（演示）',
        type: '修改关联学校', target: '厦门代理商（演示） - 陈思远',
        detail: '新增关联学校：示范小学、阳光实验学校（共2所）；解除关联学校：无。',
        ip: '120.42.108.91'
      },
      {
        t: agoTs(3, 15, 30, 12), actor: 'ops_liu', actorName: '刘俊涛', end: '运营后台', org: '平台运营',
        type: '修改关联代理商', target: '运营平台 - 林晓雨（平台客服）',
        detail: '新增关联代理商：杭州启航教育、苏州博睿校园服务（共2家）；解除关联代理商：泉州代理商（演示）（1家）。',
        ip: '115.236.92.14'
      },
      {
        t: agoTs(4, 14, 22, 5), actor: 'ops_liu', actorName: '刘俊涛', end: '运营后台', org: '平台运营',
        type: '新增平台客服', target: '运营平台 - 华东区平台客服',
        detail: '新增平台客服：华东区平台客服，电话 400-882-0199，工作时间 每周一至周六 8:30-17:00，设为平台默认客服：否。',
        ip: '115.236.92.14'
      },
      {
        t: agoTs(4, 11, 40, 29), actor: 'ag_xm', actorName: '林晓雨', end: '代理商端', org: '厦门代理商（演示）',
        type: '新增代理商客服', target: '厦门代理商（演示） - 思明区专属客服',
        detail: '新增代理商客服：思明区专属客服，电话 13800138210，工作时间 每周一至周五 9:00-18:00，初始关联学校3所。',
        ip: '120.42.108.91'
      },
      {
        t: agoTs(5, 14, 15, 48), actor: 'ag_sz', actorName: '吴女士', end: '代理商端', org: '苏州博睿校园服务',
        type: '编辑客服', target: '苏州博睿校园服务 - 苏州园区客服',
        detail: '客服工作时间由「每周一至周五 8:30-17:30」修改为「每周一至周六 8:30-17:00」，联系电话未变更。',
        ip: '58.210.114.66'
      },
      {
        t: agoTs(5, 11, 18, 29), actor: 'ag_sz', actorName: '吴女士', end: '代理商端', org: '苏州博睿校园服务',
        type: '设置默认客服', target: '苏州博睿校园服务 - 泉州客服',
        detail: '苏州博睿校园服务默认客服由「未设置」切换为「泉州客服(13800138105)」。',
        ip: '58.210.114.66'
      },
      {
        t: agoTs(6, 11, 5, 17), actor: 'ops_zhou', actorName: '周启航', end: '运营后台', org: '平台运营',
        type: '删除客服', target: '运营平台 - 华南临时值班客服',
        detail: '删除平台客服“华南临时值班客服（13900139088）”，名下0家关联代理商受影响。',
        ip: '115.236.92.22'
      },
      // 用户反馈（3 类：提出反馈[代理商/学校/教师/家长]、回复反馈[运营后台/代理商端]、反馈追问[仅代理商端]；操作对象为10位反馈记录编号）
      {
        t: agoTs(2, 16, 12, 44), actor: 'ag_hz', actorName: '陈经理', end: '代理商端', org: '杭州启航教育',
        type: '反馈追问', target: 'AJ26000003',
        detail: '追问功能建议（第2轮）：建议导出方案同时支持按学校与设备类型筛选。（附图1张）',
        ip: '122.224.81.203'
      },
      {
        t: agoTs(2, 15, 37, 12), actor: 'ops_liu', actorName: '刘俊涛', end: '运营后台', org: '平台运营',
        type: '回复反馈', target: 'AJ26000003',
        detail: '回复代理商功能建议（第1轮）：已收到建议，运营正在评估批量导出方案，后续版本优先支持。（附图0张）',
        ip: '115.236.92.14'
      },
      {
        t: agoTs(2, 14, 18, 25), actor: 'ag_hz', actorName: '陈经理', end: '代理商端', org: '杭州启航教育',
        type: '回复反馈', target: 'SW26000008',
        detail: '回复学校问题反馈（第1轮）：已协助排查翻页条件重置问题并完成修复，请刷新重试。（附图0张）',
        ip: '122.224.81.203'
      },
      {
        t: agoTs(3, 11, 20, 8), actor: 'par_zhao', actorName: '赵先生', end: '家长端', org: '示范小学',
        type: '提出反馈', target: 'PW26000012',
        detail: '提交问题反馈：校徽定位轨迹在早高峰进校门时偶尔延迟2分钟推送，麻烦排查。（附图1张）',
        ip: '112.97.62.145'
      },
      {
        t: agoTs(3, 10, 16, 33), actor: 'sch_qihang', actorName: '陈校长', end: '学校端', org: '启航小学',
        type: '提出反馈', target: 'SW26000008',
        detail: '提交问题反馈：学校端查看已发通知未读名单时，筛选年级后翻页偶尔回到第一页。（附图1张）',
        ip: '183.129.160.44'
      },
      // 校徽文案配置（2 类）
      {
        t: agoTs(4, 15, 45, 3), actor: 'ops_zhou', actorName: '周启航', end: '运营后台', org: '平台运营',
        type: '修改监管账号配置', target: '监管账号：示例市教育局',
        detail: '校徽文案替换：关闭→开启；替换类型：学生卡→学生终端；同步下级所有学校：开启→关闭；适用学校：已选3所，脱管重置1所（新城第二小学）。',
        ip: '115.236.92.22'
      },
      {
        t: agoTs(6, 15, 22, 41), actor: 'ops_chen', actorName: '陈思远', end: '运营后台', org: '平台运营',
        type: '修改学校账号配置', target: '学校账号：示范小学',
        detail: '校徽文案替换：关闭→开启；替换类型：智能校徽→电子学生证（单校独立配置）。',
        ip: '115.236.92.18'
      },
    ];
  }

  function formatActorMain(l) {
    if (l.actorName) {
      const acct = (ACTOR_META[l.actor] && ACTOR_META[l.actor].u) || l.actor || '';
      return acct ? `${l.actorName}（${acct}）` : l.actorName;
    }
    const raw = typeof logActorName === 'function' ? String(logActorName(l) || '') : String(l.actor || '');
    if (/[（(].+[）)]/.test(raw)) {
      return raw.replace(/\s*\(/g, '（').replace(/\)/g, '）');
    }
    return l.actor && raw && raw !== l.actor ? `${raw}（${l.actor}）` : raw;
  }

  function resolveEndAndOrg(l) {
    if (l.end && l.org) return { end: l.end, org: l.org };
    const meta = ACTOR_META[l.actor];
    if (meta) return { end: meta.end, org: meta.org };
    if (typeof agOfUser === 'function' && typeof AGENTS !== 'undefined') {
      const ag = agOfUser(l.actor);
      if (ag && AGENTS[ag]) return { end: '代理商端', org: AGENTS[ag].name };
    }
    return { end: l.end || '运营后台', org: l.org || '平台运营' };
  }

  const LIVE_LOG_KEY = 'zxh-ops-live-logs-v1';

  function syncLiveMoralLogs() {
    if (typeof LOGS === 'undefined' || !Array.isArray(LOGS)) return;
    try {
      const live = JSON.parse(localStorage.getItem(LIVE_LOG_KEY) || '[]') || [];
      let added = false;
      live.forEach(item => {
        if (!item || !item.time || !item.type) return;
        const sig = `${item.time}|${item.type}|${item.target}`;
        if (LOGS.some(x => `${x.t}|${x.type}|${x.target}` === sig)) return;
        LOGS.unshift({
          t: item.time,
          actor: item.actorKey || item.username || 'ops_liu',
          actorName: item.actorName || '刘俊涛',
          end: item.end || '运营后台',
          org: item.org || '平台运营',
          type: item.type,
          target: item.target || '',
          detail: item.detail || '',
          ip: item.ip || '115.236.92.14',
        });
        if (typeof LOG_TYPES_LIVE !== 'undefined' && Array.isArray(LOG_TYPES_LIVE) && !LOG_TYPES_LIVE.includes(item.type)) {
          LOG_TYPES_LIVE.push(item.type);
        }
        added = true;
      });
      if (added) {
        LOGS.sort((a, b) => String(b.t).localeCompare(String(a.t)));
        if (typeof CB_CFG !== 'undefined' && CB_CFG['lg-tp'] && typeof logTypeOpts === 'function') {
          CB_CFG['lg-tp'].opts = logTypeOpts(LOG_TYPES_LIVE);
        }
      }
    } catch {}
  }

  function init() {
    // 1. 扩展分组操作类型，并移除「账号管理」
    if (typeof LOG_TYPE_GROUPS !== 'undefined' && Array.isArray(LOG_TYPE_GROUPS)) {
      LOG_TYPE_GROUPS.forEach(g => {
        if (Array.isArray(g[1])) {
          const i = g[1].indexOf('账号管理');
          if (i >= 0) g[1].splice(i, 1);
        }
      });
      EXTRA_GROUPS.forEach(g => {
        if (!LOG_TYPE_GROUPS.some(x => x[0] === g[0])) LOG_TYPE_GROUPS.unshift(g);
      });
    }
    if (typeof LOG_TYPES_LIVE !== 'undefined' && Array.isArray(LOG_TYPES_LIVE)) {
      const idxAcc = LOG_TYPES_LIVE.indexOf('账号管理');
      if (idxAcc >= 0) LOG_TYPES_LIVE.splice(idxAcc, 1);
      EXTRA_GROUPS.flatMap(g => g[1]).forEach(t => {
        if (!LOG_TYPES_LIVE.includes(t)) LOG_TYPES_LIVE.push(t);
      });
      if (typeof CB_CFG !== 'undefined' && CB_CFG['lg-tp'] && typeof logTypeOpts === 'function') {
        CB_CFG['lg-tp'].opts = logTypeOpts(LOG_TYPES_LIVE);
      }
    }
    if (typeof T_LOG !== 'undefined') Object.assign(T_LOG, EXTRA_TAGS);

    // 2. 扩展操作人候选目录（学校账号 / 教师账号 / 家长账号）
    if (typeof LG_OPS !== 'undefined' && Array.isArray(LG_OPS)) {
      EXTRA_ACTORS.forEach(a => {
        if (!LG_OPS.some(x => x.v === a.v)) {
          LG_OPS.push({ v: a.v, n: a.n, u: a.u + ' · ' + a.org, grp: a.grp });
        }
      });
    }

    // 3. 过滤掉原 LOGS 中的「账号管理」，并补齐各端轻量流水账示例与实时点评卡操作日志
    if (typeof LOGS !== 'undefined' && Array.isArray(LOGS)) {
      for (let i = LOGS.length - 1; i >= 0; i--) {
        if (LOGS[i].type === '账号管理') LOGS.splice(i, 1);
      }
      if (!LOGS.some(l => l.type === '代发通知')) {
        LOGS.unshift(...buildLightweightSeeds());
        LOGS.sort((a, b) => String(b.t).localeCompare(String(a.t)));
      }
      syncLiveMoralLogs();
    }

    // 4. 重写 renderLogs：主行统一「姓名（账号）」；运营后台无副行；代理商仅展示代理商公司名称；学校/教师/家长展示「来源端 · 学校名称」
    if (typeof window.renderLogs === 'function' && !window.renderLogs.__enhanced) {
      window.renderLogs = function () {
        syncLiveMoralLogs();
        const rows = lgRows();
        const lgPage = (window.LG_PAGE = pgSlice('lg', rows, '条'));
        document.getElementById('lg-tb').innerHTML = rows.length
          ? lgPage.map((l, i) => {
              const info = resolveEndAndOrg(l);
              const name = formatActorMain(l);
              const sub =
                info.end === '运营后台'
                  ? ''
                  : info.end === '代理商端'
                    ? `<div class="sub2">${logEsc(info.org)}</div>`
                    : `<div class="sub2">${logEsc(info.end)} · ${logEsc(info.org)}</div>`;
              return logRowHtml(l, i, logEsc(name) + sub, T_LOG);
            }).join('')
          : '<tr><td colspan="7" class="empty">暂无对应数据</td></tr>';
        if (typeof setTip === 'function') setTip('lg-tip', lgFilterParts());
      };
      window.renderLogs.__enhanced = true;
    }

    // 5. 重写 openLog：操作人统一「姓名（账号）」；运营后台不展示操作端/所属机构；代理商仅展示「所属代理商」；学校/教师/家长展示「操作端」+「所属学校」
    if (typeof window.openLog === 'function' && !window.openLog.__enhanced) {
      window.openLog = function (i) {
        const l = window.LG_PAGE[i];
        if (!l) return;
        const info = resolveEndAndOrg(l);
        const name = formatActorMain(l);
        const roleFields =
          info.end === '运营后台'
            ? ''
            : info.end === '代理商端'
              ? kv('所属代理商', logEsc(info.org))
              : kv('操作端', logEsc(info.end)) + kv('所属学校', logEsc(info.org));
        const isNo = (typeof logIsNo === 'function' && logIsNo(l.target)) || /^[PTSA][WJ]\d{8}$/.test(String(l.target || ''));
        const targetHtml = !l.target ? '—' : isNo ? '<span class="mono">' + logEsc(l.target) + '</span>' + cp(l.target) : logEsc(l.target);
        const html =
          kv('操作时间', '<span style="font-variant-numeric:tabular-nums">' + l.t + '</span>') +
          kv('操作人', logEsc(name)) +
          roleFields +
          kv('操作类型', tag(l.type, T_LOG)) +
          kv('操作对象', targetHtml) +
          kv('操作详情', '<span class="lg-full">' + logEsc(l.detail) + '</span>') +
          kv('来源 IP', l.ip && l.ip !== '—' ? '<span class="mono">' + logEsc(l.ip) + '</span>' : '—');
        openDrawer('操作日志详情', '', html);
      };
      window.openLog.__enhanced = true;
    }

    window.addEventListener('storage', e => {
      if (e.key === LIVE_LOG_KEY && typeof window.renderLogs === 'function' && document.getElementById('page-log')?.classList.contains('show')) {
        window.renderLogs();
      }
    });

    if (document.getElementById('page-log')?.classList.contains('show')) {
      window.renderLogs();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(init, 30), { once: true });
  } else {
    setTimeout(init, 30);
  }
})();
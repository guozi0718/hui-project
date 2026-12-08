/* agent-trade 嵌入桥接：
   1. 隐藏内层侧边栏(.sider)、顶栏(.topbar)与遗留悬浮按钮(.fab)
   2. 支持 ?embed=1&target=<stat|order|rapply|settle|withdraw|acct|log> 初始直达
   3. 监听 unified-shell 发来的 zxh-shell-nav-v1 切页指令，复用常驻 iframe 调用 switchPage(target)
   4. 在「操作日志(#log)」中无缝汇入本代理商端其余模块（家校通知流水账、客服管理、用户反馈、设备与客户）的示例与实时日志
      —— 框架/列表/详情抽屉 100% 复用 admin-trade#log 规范，列表操作人不展示代理商公司名，详情抽屉不展示所属代理商字段
*/
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const isEmbed = params.get('embed') === '1' || window.parent !== window;

  if (isEmbed) {
    const style = document.createElement('style');
    style.textContent = [
      'body.zxh-embed .sider, body.zxh-embed .topbar, body.zxh-embed .fab { display:none !important; }',
      'body.zxh-embed .layout { display:block !important; min-height:100vh !important; }',
      'body.zxh-embed .main { margin-left:0 !important; width:100% !important; min-height:100vh !important; }',
      'body.zxh-embed .content, body.zxh-embed .pages { padding:16px 20px 28px !important; }'
    ].join('\n');
    document.head.appendChild(style);
    document.body.classList.add('zxh-embed');
  }

  const OPLOG_KEY = 'zxh-unified-oplog-agent';
  function pad2(n) { return String(n).padStart(2, '0'); }
  function recentTs(daysAgo, hh, mm, ss) {
    const d = new Date(Date.now() - daysAgo * 86400000);
    d.setHours(hh, mm, ss, 0);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  // 本端其余模块（家校通知流水账 / 客服管理 / 用户反馈 / 客户与设备）补充演示日志（不展示通知快照，不展示代理商公司名）
  const EXTRA_SEED_LOGS = [
    {
      t: recentTs(0, 16, 45, 1),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '代发通知',
      target: '家校携手，赴一场秋日之约',
      detail: '【明德小学】代发美文通知“家校携手，赴一场秋日之约”\n发布名义：明德小学（学校名义） ｜ 全文背景：简洁白底 ｜ 查收方式：需确认收到 ｜ 定时发送：关闭（立即发送）\n发布对象：全体学生（120人：一年级1班 32人、一年级2班 30人、三年级2班 28人、五年级2班 30人）、全体教师（8人）\n正文内容：含封面图及 5 个正文块——亲爱的家长：教育是一场温暖的同行。诚邀您参加本周的校园开放日，一起走进孩子的学习日常。（含配图 1 张、视频《校园安全课堂.mp4》、链接 1 条）\n附件清单：开放日校园导览图.png（248KB）、校园开放日活动安排.pdf（690KB）、校园开放日在线预约入口（https://www.moe.gov.cn/campus-open-day）'
    },
    {
      t: recentTs(0, 15, 22, 18),
      actor: 'ag_cheng',
      ip: '115.236.18.44',
      type: '修改通知',
      target: '冬季校园传染病防控安全须知',
      detail: '【明德小学】修改美文通知“冬季校园传染病防控安全须知”\n发布名义：明德小学（学校名义） ｜ 全文背景：清新绿底 ｜ 查收方式：需签字确认 ｜ 定时发送：关闭（已发布，定时开关锁定）\n发布对象：全体学生（120人：一年级1班 32人、一年级2班 30人、三年级2班 28人、五年级2班 30人）、全体教师（8人）\n正文内容：含封面图及 2 个正文块——各位家长、老师：冬季为流感、诺如病毒等传染病高发期，请配合学校做好每日晨午检与居家通风。（含配图《科学七步洗手法示意图》）\n附件清单：冬季传染病防控指南.pdf（1.2MB）'
    },
    {
      t: recentTs(1, 14, 10, 9),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '定时代发通知',
      target: '期中家长会时间提醒',
      detail: '【海棠小学】定时代发美文通知“期中家长会时间提醒”\n发布名义：海棠小学（学校名义） ｜ 全文背景：暖色信纸 ｜ 查收方式：需确认收到 ｜ 定时发送：开启（2026-12-09 09:00:00）\n发布对象：全体学生（96人：二年级1班 34人、四年级1班 32人、六年级2班 30人）、全体教师（6人）\n正文内容：无封面图，共 1 个正文块——尊敬的家长：我校定于周六上午 9:00 在各班教室召开期中家长会，请家长提前安排好时间准时参会。\n附件清单：无'
    },
    {
      t: recentTs(1, 11, 20, 7),
      actor: 'ag_zhou',
      ip: '115.236.18.42',
      type: '删除通知',
      target: '已取消的社团活动安排',
      detail: '删除通知“已取消的社团活动安排”'
    },
    {
      t: recentTs(2, 18, 5, 44),
      actor: 'ag_cheng',
      ip: '115.236.18.44',
      type: '删除通知',
      target: '元旦文艺汇演节目征集（待发送定时任务）',
      detail: '删除通知“元旦文艺汇演节目征集（待发送定时任务）”'
    },
    {
      t: recentTs(2, 15, 18, 33),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '回复学校反馈',
      target: '明德小学 - 周女士',
      detail: '家长端 · 问题反馈：已回复“您好，已安排班主任核实处理，请留意后续消息”并自动触发回复通知'
    },
    {
      t: recentTs(3, 11, 27, 11),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '关联学校',
      target: '李强（平台客服）',
      detail: '新增关联学校：示范小学、阳光实验学校'
    },
    {
      t: recentTs(3, 10, 40, 41),
      actor: 'ag_zhou',
      ip: '115.236.18.42',
      type: '提交代理商反馈',
      target: 'AJ26000002',
      detail: '功能建议：建议增加批量导出学校设备状态的功能（附件 1 张）'
    },
    {
      t: recentTs(4, 19, 59, 24),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '设置默认客服',
      target: '林晓雨',
      detail: '将默认客服由“陈思远”改为“林晓雨”；仅服务未绑定专属客服的学校'
    },
    {
      t: recentTs(4, 17, 15, 42),
      actor: 'ag_zhou',
      ip: '115.236.18.42',
      type: '追问代理商反馈',
      target: 'AJ26000004',
      detail: '补充追问：预计首批导入约 300 所学校，请评估排期时间。'
    },
    {
      t: recentTs(5, 15, 20, 8),
      actor: 'ag_wang',
      ip: '115.236.18.42',
      type: '新增客服',
      target: '吴佳怡',
      detail: '客服（吴佳怡）创建成功；联系电话：13800138103；工作时间：每周一至周五 09:00-18:00'
    },
    {
      t: recentTs(5, 11, 5, 30),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '设置默认客服',
      target: '林晓雨',
      detail: '将默认客服由“未设置”改为“林晓雨”；仅服务未绑定专属客服的学校'
    },
    {
      t: recentTs(6, 16, 45, 19),
      actor: 'ag_tang',
      ip: '115.236.18.61',
      type: '编辑客服',
      target: '陈思远',
      detail: '工作时间由“每周一至周五 09:00-18:00”改为“每周一、周二、周三、周四、周六 08:30-17:00”'
    },
    {
      t: recentTs(6, 14, 20, 5),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '删除客服',
      target: '郑浩然',
      detail: '删除客服“郑浩然”，同时解除关联学校：青禾职业技术学校。'
    }
  ];

  function collectExternalLiveLogs() {
    const out = [];
    const defaultActor = (window.ME && window.ME.user) || 'ag_lin';
    const mapActor = u => (window.AGENT_USERS && window.AGENT_USERS[u]) ? u : defaultActor;

    // 1. 家校通知实时日志
    try {
      const nl = JSON.parse(localStorage.getItem('zxh-notice-oplog-agent') || '[]');
      for (const l of nl) {
        out.push({
          t: String(l.time || '').slice(0, 19),
          actor: mapActor(l.actorUser),
          ip: l.ip || '115.236.18.57',
          type: l.type || '代发通知',
          target: l.object || '家校通知',
          detail: l.detail || ''
        });
      }
    } catch {}

    // 2. 客服管理实时日志（仅代理商端操作，排除运营平台及已删除的取消默认客服）
    try {
      const cs = JSON.parse(localStorage.getItem('zxh-cs-shared-v4') || 'null');
      if (cs && Array.isArray(cs.logs)) {
        for (const l of cs.logs) {
          if (l.actorEnd === 'enterprise' || l.action === '取消默认客服') continue;
          const rec = (cs.records || []).find(x => x.id === l.record);
          if (rec && rec.deleted) continue;
          if (l.type === 'platform') {
            const isSchoolBind = l.action === '关联学校' || String(l.module || '').endsWith('-关联学校');
            if (!isSchoolBind) continue;
          } else if (l.type === 'agent' && l.owner !== 'A1' && l.scopeAgent !== 'A1') {
            continue;
          }
          out.push({
            t: String(l.time || '').slice(0, 19),
            actor: defaultActor,
            ip: '115.236.18.57',
            type: l.action || '编辑客服',
            target: (l.name || rec?.name || '客服') + (rec?.type === 'platform' ? '（平台客服）' : ''),
            detail: l.content || l.action || '更新客服信息'
          });
        }
      }
    } catch {}

    // 3. 用户反馈实时日志
    try {
      const fb = JSON.parse(localStorage.getItem('zxh-feedback-oplog-agent') || '[]');
      const typeMap = { '回复反馈': '回复学校反馈', '提交反馈': '提交代理商反馈', '追问反馈': '追问代理商反馈' };
      for (const l of fb) {
        if (!typeMap[l.type]) continue;
        out.push({
          t: String(l.time || '').slice(0, 19),
          actor: defaultActor,
          ip: '115.236.18.57',
          type: typeMap[l.type],
          target: l.module === '学校反馈问题' ? ('学校反馈 - ' + (l.source || '用户')) : (String(l.detail || '').slice(0, 20) || '代理商反馈'),
          detail: l.detail || l.type
        });
      }
    } catch {}

    // 4. 统一框架跨模块写操作日志（channel / yunying-agent 设备与系统设置等）
    try {
      const ul = JSON.parse(localStorage.getItem(OPLOG_KEY) || '[]');
      for (const l of ul) {
        if (l.source === 'agent-trade') continue; // 本页自带 agLogAdd，避免重复
        out.push({
          t: String(l.time || '').slice(0, 19),
          actor: mapActor(l.actorUser),
          ip: l.ip || '115.236.18.42',
          type: l.type || '账号管理',
          target: l.object || '系统操作',
          detail: l.detail || l.type || '操作成功'
        });
      }
    } catch {}

    return out;
  }

  window.__zxhExtraAgentLogs = function () {
    return collectExternalLiveLogs().concat(EXTRA_SEED_LOGS);
  };

  function hookMyLogs() {
    if (window.curPage === 'log' && typeof window.renderLogs === 'function') {
      try { window.renderLogs(); } catch {}
    }
  }

  function goTarget(pg) {
    if (!pg) return;
    hookMyLogs();
    if (typeof window.switchPage === 'function') {
      try { window.switchPage(pg); return; } catch {}
    }
    const btn = document.querySelector('.menu-item[data-page="' + pg + '"]');
    if (btn) btn.click();
  }

  hookMyLogs();
  const initTarget = params.get('target') || location.hash.replace(/^#/, '').split('/')[0];
  if (initTarget) {
    setTimeout(() => goTarget(initTarget), 0);
  }

  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.data?.channel !== 'zxh-shell-nav-v1') return;
    if (e.data.type === 'navigate' && e.data.target) {
      goTarget(e.data.target);
    } else if (e.data.type === 'refresh' && window.curPage === 'log' && typeof window.renderLogs === 'function') {
      window.renderLogs();
    }
  });

  window.addEventListener('storage', () => {
    if (window.curPage === 'log' && typeof window.renderLogs === 'function') {
      window.renderLogs();
    }
  });

  document.body.setAttribute('data-unified-ready', 'true');
  window.UnifiedContent = {
    requestLeave(fn) { if (typeof fn === 'function') fn(); }
  };

  function notifyReady() {
    hookMyLogs();
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ channel: 'zxh-content-v1', type: 'ready' }, location.origin);
      } catch {}
    }
  }
  notifyReady();
  window.addEventListener('load', () => {
    hookMyLogs();
    if (initTarget) goTarget(initTarget);
    notifyReady();
  });
})();

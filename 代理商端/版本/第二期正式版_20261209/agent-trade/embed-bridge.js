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
      'body.zxh-embed .content, body.zxh-embed .pages { padding:16px 20px 28px !important; }',
      'body.zxh-embed > #demo-fab { position:fixed !important; top:14px !important; right:20px !important; z-index:900 !important; display:inline-flex !important; align-items:center; }',
      'body.zxh-embed > #demo-fab .demo-pop { position:fixed !important; top:48px !important; right:20px !important; z-index:910 !important; }'
    ].join('\n');
    document.head.appendChild(style);
    document.body.classList.add('zxh-embed');
    // 将原本放在 .topbar 内的 #demo-fab（演示说明）提升至 body，避免隐藏 .topbar 时把演示说明隐藏掉
    const fab = document.getElementById('demo-fab');
    if (fab && fab.parentElement !== document.body) {
      document.body.appendChild(fab);
    }
  }

  const OPLOG_KEY = 'zxh-unified-oplog-agent';
  function pad2(n) { return String(n).padStart(2, '0'); }
  function recentTs(daysAgo, hh, mm, ss) {
    const d = new Date(Date.now() - daysAgo * 86400000);
    d.setHours(hh, mm, ss, 0);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  // 本端其余模块（家校通知 / 客服管理 / 用户反馈）演示日志：操作对象与操作详情 100% 对齐 PRD-OL-OP-20261207 V1.2 第 5.3 节规范
  const EXTRA_SEED_LOGS = [
    {
      t: recentTs(0, 16, 45, 1),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '代发通知',
      target: '示范小学 - 2026年秋季校园开放日邀请函',
      detail: '通知类型：美文通知；发布名义：示范小学（学校名义）；查收方式：签字；定时发送：关闭（立即发送）；正文：3块（含1图）；附件：2份（校园平面导览图.png、开放日日程安排链接）；发布对象：学生212人，教师28人。'
    },
    {
      t: recentTs(0, 15, 22, 18),
      actor: 'ag_cheng',
      ip: '115.236.18.44',
      type: '修改通知',
      target: '阳光实验学校 - 关于召开2026年秋季期中家长会的通知',
      detail: '修改通知“关于召开2026年秋季期中家长会的通知”：正文内容已修改（原1块→现2块）；附件新增《校园安全宣讲短片.mp4》（现共1份）；发布对象变更为学生363人，教师12人；查收方式：普通→确认。'
    },
    {
      t: recentTs(1, 14, 10, 9),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '代发定时通知',
      target: '启航小学 - 元旦假期安全温馨提醒',
      detail: '通知类型：美文通知；发布名义：启航小学（学校名义）；查收方式：确认；定时发送：预定 2026-12-30 09:00；正文：2块（含1图）；附件：1份（假期安全须知长图.png）；发布对象：学生410人，教师26人。'
    },
    {
      t: recentTs(1, 11, 20, 7),
      actor: 'ag_zhou',
      ip: '115.236.18.42',
      type: '删除通知',
      target: '示范小学 - 关于临时取消周五课后托管的紧急通知',
      detail: '删除通知“关于临时取消周五课后托管的紧急通知”'
    },
    {
      t: recentTs(2, 18, 5, 44),
      actor: 'ag_cheng',
      ip: '115.236.18.44',
      type: '删除定时通知',
      target: '启航小学 - 关于冬季作息时间调整的预发通知',
      detail: '删除定时通知“关于冬季作息时间调整的预发通知”（原定发送：2026-12-30 09:00）'
    },
    {
      t: recentTs(2, 15, 18, 33),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '回复反馈',
      target: 'SW26000001',
      detail: '回复学校端异常问题（第1轮）：已安排区域技术同事远程核查翻页筛选问题，预计今日18:00前修复同步。（附图0张）'
    },
    {
      t: recentTs(3, 11, 27, 11),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '修改关联学校',
      target: '厦门代理商（演示） - 陈思远',
      detail: '新增关联学校：示范小学、阳光实验学校（共2所）；解除关联学校：无。'
    },
    {
      t: recentTs(3, 10, 40, 41),
      actor: 'ag_zhou',
      ip: '115.236.18.42',
      type: '提出反馈',
      target: 'AJ26000002',
      detail: '提交功能建议：希望在代理商端办理明细中支持按学校一键批量导出月度对账单，提升财务核对效率。（附图2张）'
    },
    {
      t: recentTs(4, 17, 15, 42),
      actor: 'ag_zhou',
      ip: '115.236.18.42',
      type: '反馈追问',
      target: 'AJ26000001',
      detail: '追问功能建议（第2轮）：请问批量导出预计在哪个月份上线？我们下个月有12所学校集中对账需求。（附图1张）'
    },
    {
      t: recentTs(5, 15, 20, 8),
      actor: 'ag_wang',
      ip: '115.236.18.42',
      type: '新增代理商客服',
      target: '厦门代理商（演示） - 思明区专属客服',
      detail: '新增代理商客服：思明区专属客服，电话 13800138210，工作时间 每周一至周五 9:00-18:00，初始关联学校3所。'
    },
    {
      t: recentTs(5, 11, 5, 30),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '设置默认客服',
      target: '苏州博睿校园服务 - 泉州客服',
      detail: '苏州博睿校园服务默认客服由「未设置」切换为「泉州客服(13800138105)」。'
    },
    {
      t: recentTs(6, 16, 45, 19),
      actor: 'ag_tang',
      ip: '115.236.18.61',
      type: '编辑客服',
      target: '苏州博睿校园服务 - 苏州园区客服',
      detail: '客服工作时间由「每周一至周五 8:30-17:30」修改为「每周一至周六 8:30-17:00」，联系电话未变更。'
    },
    {
      t: recentTs(6, 14, 20, 5),
      actor: 'ag_lin',
      ip: '115.236.18.57',
      type: '删除客服',
      target: '厦门代理商（演示） - 郑浩然',
      detail: '删除代理商客服“郑浩然（13900139088）”，名下1所关联学校受影响。'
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
        const mappedType = l.type === '定时代发通知' ? '代发定时通知' : (l.type || '代发通知');
        out.push({
          t: String(l.time || '').slice(0, 19),
          actor: mapActor(l.actorUser),
          ip: l.ip || '115.236.18.57',
          type: mappedType,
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
            const isAllowedPlatform = l.action === '关联学校' || l.action === '设置默认客服' || String(l.module || '').endsWith('-关联学校') || String(l.module || '').endsWith('-默认设置客服');
            if (!isAllowedPlatform || (l.scopeAgent && l.scopeAgent !== 'A1')) continue;
          } else if (l.type === 'agent' && l.owner !== 'A1' && l.scopeAgent !== 'A1') {
            continue;
          }
          let mappedCs = l.action || '编辑客服';
          if (mappedCs === '新增客服') mappedCs = '新增代理商客服';
          if (mappedCs === '关联学校' || mappedCs === '修改学校负责机构') mappedCs = '修改关联学校';
          out.push({
            t: String(l.time || '').slice(0, 19),
            actor: defaultActor,
            ip: '115.236.18.57',
            type: mappedCs,
            target: '本代理商 - ' + (l.name || rec?.name || '客服'),
            detail: l.content || l.action || '更新客服信息'
          });
        }
      }
    } catch {}

    // 3. 用户反馈实时日志（操作对象展示 10 位反馈记录编号：[P/T/S/A][W/J][YY][6位流水号]）
    try {
      const fb = JSON.parse(localStorage.getItem('zxh-feedback-oplog-agent') || '[]');
      const typeMap = { '回复反馈': '回复反馈', '提交反馈': '提出反馈', '追问反馈': '反馈追问', '提出反馈': '提出反馈', '反馈追问': '反馈追问' };
      const toFeedbackCode = (l) => {
        const raw = String(l.code || l.object || '').trim();
        if (/^[PTSA][WJ]\d{8}$/.test(raw)) return raw;
        const srcPrefix = l.module === '学校反馈问题'
          ? (/家长/.test(String(l.source || '')) ? 'P' : /教师/.test(String(l.source || '')) ? 'T' : 'S')
          : 'A';
        const typeChar = /建议/.test(String(l.detail || '')) ? 'J' : 'W';
        const yy = String(l.time || '2026').slice(2, 4).replace(/\D/g, '') || '26';
        const digits = raw.replace(/\D/g, '').slice(-6).padStart(6, '0');
        return raw ? (srcPrefix + typeChar + yy + (digits === '000000' ? '000001' : digits)) : '—';
      };
      for (const l of fb) {
        if (!typeMap[l.type]) continue;
        out.push({
          t: String(l.time || '').slice(0, 19),
          actor: defaultActor,
          ip: '115.236.18.57',
          type: typeMap[l.type],
          target: toFeedbackCode(l),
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

  function goTarget(pg, statTab) {
    if (!pg) return;
    let nextTab = statTab || '';
    if (pg === 'batchOrders') {
      pg = 'stat';
      nextTab = nextTab || 'all';
    }
    hookMyLogs();
    if (typeof window.switchPage === 'function') {
      try {
        window.switchPage(pg);
        if (pg === 'stat' && nextTab && typeof window.stTab === 'function') {
          window.stTab(nextTab);
        }
        return;
      } catch {}
    }
    const btn = document.querySelector('.menu-item[data-page="' + pg + '"]');
    if (btn) btn.click();
    if (pg === 'stat' && nextTab && typeof window.stTab === 'function') {
      try { window.stTab(nextTab); } catch {}
    }
  }

  hookMyLogs();
  const initTarget = params.get('target') || location.hash.replace(/^#/, '').split('/')[0];
  const initStatTab = params.get('statTab') || '';
  if (initTarget) {
    setTimeout(() => goTarget(initTarget, initStatTab), 0);
  }

  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.data?.channel !== 'zxh-shell-nav-v1') return;
    if (e.data.type === 'navigate' && e.data.target) {
      goTarget(e.data.target, e.data.statTab || e.data.params?.statTab || e.data.parameters?.statTab || '');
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
    if (initTarget) goTarget(initTarget, initStatTab);
    notifyReady();
  });
})();

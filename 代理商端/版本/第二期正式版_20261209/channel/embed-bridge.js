/* 代理商端融合桥接：
   1. 在 unified-shell 常驻 iframe 中以 ?embed=1&agentPage=<key> 嵌入同事代理商页面
   2. 监听 zxh-shell-nav-v1 切页指令，复用同一 iframe 执行内部路由切换（不销毁重建）
   3. 隐藏同事外框与遗留 .fab，并将「演示代理商/使用人/清除测试数据」双向同步至外层顶栏
   4. 桥接本模块真实写操作至全局操作日志存储 zxh-unified-oplog-agent
*/
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.get('embed') !== '1') return;

  const targetPage = params.get('agentPage') || 'agentSchoolCustomer';

  try {
    sessionStorage.setItem('zxh-demo-portal', 'AGENT');
  } catch {}
  if (location.hash !== '#' + targetPage) {
    try {
      history.replaceState(null, '', location.pathname + location.search + '#' + targetPage);
    } catch {
      location.hash = '#' + targetPage;
    }
  }

  // 隐藏同事原外框（顶栏、左侧菜单、顶部页签、遗留悬浮目录按钮），仅保留纯净业务内容区、弹窗与抽屉
  const style = document.createElement('style');
  style.textContent = `
    html, body { background: #fff !important; min-width: 0 !important; }
    .hd, .sd, .tabs, .fab { display: none !important; }
    .main { margin-left: 0 !important; padding-top: 0 !important; min-height: 100vh !important; }
    .content { padding: 0 !important; }
    .card { border-radius: 0 !important; min-height: 100vh !important; padding: 20px 24px !important; box-shadow: none !important; }
    #demo-reset-layer, .demo-reset-mask { z-index: 9999 !important; }
  `;
  (document.head || document.documentElement).appendChild(style);

  // 写入全局代理商操作日志（与「系统设置 → 操作日志」实时联动）
  function pushUnifiedOpLog(type, object, detail) {
    try {
      const key = 'zxh-unified-oplog-agent';
      const list = JSON.parse(localStorage.getItem(key) || '[]');
      const nowStr = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23'
      }).format(new Date()).replace('T', ' ');
      const memberSel = document.querySelector('[data-ap-member]');
      const actorRaw = memberSel?.selectedOptions?.[0]?.textContent?.trim() || '林晓雨';
      const actorName = actorRaw.replace(/（.*）|\(.*\)/g, '').trim() || '林晓雨';
      list.unshift({
        time: nowStr,
        actorName,
        actorUser: 'ag_lin',
        type: String(type || '客户与账号'),
        object: String(object || '代理商业务'),
        detail: String(detail || type || '操作成功'),
        ip: '115.236.18.42'
      });
      localStorage.setItem(key, JSON.stringify(list.slice(0, 300)));
    } catch {}
  }

  function mapChannelOpType(rawType) {
    const t = String(rawType || '');
    if (/德育积分卡套餐/.test(t)) return '德育积分卡套餐';
    if (/产品与价格/.test(t)) return '产品与价格';
    if (/退款/.test(t)) return '申请退款';
    if (/取消办理/.test(t)) return '取消办理';
    if (/下单/.test(t)) return '确认下单';
    if (/合同/.test(t)) return '学校合同管理';
    if (/新增学校|申请学校|新建学校/.test(t)) return '新增学校客户';
    if (/编辑学校|学校客户|修改学校/.test(t)) return '编辑学校客户';
    if (/角色/.test(t)) return '角色管理';
    if (/账号|密码/.test(t)) return '账号管理';
    return t || '编辑学校客户';
  }

  // 桥接 channel 内部 logDemo 与持久化代理商日志
  let lastLoggedAgentLogCount = -1;
  function syncChannelLogsToUnified() {
    try {
      const agents = window.ZxhChannel?.state?.agents;
      if (!Array.isArray(agents)) return;
      let total = 0;
      const latest = [];
      for (const ag of agents) {
        const logs = Array.isArray(ag.logs) ? ag.logs : [];
        total += logs.length;
        if (logs.length) latest.push({ ag: ag.name || ag.agentName || '代理商', log: logs[0] });
      }
      if (lastLoggedAgentLogCount < 0) {
        lastLoggedAgentLogCount = total;
        return;
      }
      if (total > lastLoggedAgentLogCount && latest.length) {
        lastLoggedAgentLogCount = total;
        const newest = latest.sort((a, b) => String(b.log.time || '').localeCompare(String(a.log.time || '')))[0];
        if (newest?.log) {
          pushUnifiedOpLog(
            mapChannelOpType(newest.log.action || newest.log.type),
            newest.log.target || newest.ag,
            newest.log.detail || newest.log.content || newest.log.action || '更新业务数据'
          );
        }
      }
    } catch {}
  }

  function hookChannelWriteLogging() {
    if (typeof window.logDemo === 'function' && !window.logDemo.__zxhBridged) {
      const orig = window.logDemo;
      window.logDemo = function (type, obj, detail) {
        const res = orig.apply(this, arguments);
        pushUnifiedOpLog(mapChannelOpType(type), obj, detail || type);
        return res;
      };
      window.logDemo.__zxhBridged = true;
    }
    syncChannelLogsToUnified();
  }

  function extractHeaderState() {
    const agentSel = document.querySelector('[data-ap-agent]');
    const memberSel = document.querySelector('[data-ap-member]');
    if (!agentSel || !memberSel) return null;
    const agents = [...agentSel.options]
      .filter(o => !o.disabled)
      .map(o => ({ value: o.value, label: o.textContent.trim() }));
    const members = [...memberSel.options]
      .map(o => ({ value: o.value, label: o.textContent.trim() }));
    return {
      agents,
      agentId: agentSel.value,
      members,
      memberId: memberSel.value
    };
  }

  let lastPayload = '';
  function syncHeaderToParent() {
    const st = extractHeaderState();
    if (!st) return;
    const json = JSON.stringify(st);
    if (json === lastPayload) return;
    lastPayload = json;
    try {
      window.parent.postMessage({ channel: 'zxh-channel-header-v1', type: 'sync', state: st }, location.origin);
    } catch {}
  }

  function notifyReady() {
    if (document.body) document.body.dataset.unifiedReady = 'true';
    try {
      window.parent.postMessage({ channel: 'zxh-content-v1', type: 'ready' }, location.origin);
    } catch {}
    syncHeaderToParent();
    hookChannelWriteLogging();
  }

  // 监听外层统一外壳发来的 SPA 切页指令 & 顶栏联动指令
  window.addEventListener('message', e => {
    if (e.origin !== location.origin) return;
    if (e.data?.channel === 'zxh-shell-nav-v1' && e.data?.type === 'navigate') {
      const next = e.data.target || 'agentSchoolCustomer';
      try { sessionStorage.setItem('zxh-demo-portal', 'AGENT'); } catch {}
      if (typeof window.openPage === 'function') {
        try { window.openPage(next); } catch { location.hash = '#' + next; }
      } else {
        location.hash = '#' + next;
      }
      setTimeout(() => { syncHeaderToParent(); syncChannelLogsToUnified(); }, 60);
      return;
    }
    if (e.data?.channel !== 'zxh-channel-header-v1') return;
    const { type, value } = e.data;
    if (type === 'requestSync') {
      lastPayload = '';
      syncHeaderToParent();
    } else if (type === 'changeAgent' && window.ZxhAgentPortal?.changeAgent) {
      window.ZxhAgentPortal.changeAgent(value);
      setTimeout(() => { lastPayload = ''; syncHeaderToParent(); }, 80);
    } else if (type === 'changeMember' && window.ZxhAgentPortal?.changeMember) {
      window.ZxhAgentPortal.changeMember(value);
      setTimeout(() => { lastPayload = ''; syncHeaderToParent(); }, 80);
    } else if (type === 'openDemoReset') {
      const btn = document.querySelector('[data-demo-reset="open"]');
      if (btn) btn.click();
    }
  });

  let notified = false;
  function waitAndNotify() {
    if (notified) return;
    const card = document.querySelector('.card');
    if (card && card.innerHTML.trim().length > 0) {
      notified = true;
      notifyReady();
      const appEl = document.getElementById('app');
      if (appEl && typeof MutationObserver !== 'undefined') {
        new MutationObserver(() => {
          syncHeaderToParent();
          syncChannelLogsToUnified();
        }).observe(appEl, { childList: true, subtree: true });
      }
      return;
    }
    setTimeout(waitAndNotify, 60);
  }

  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(waitAndNotify, 80);
  });
  window.addEventListener('load', () => {
    setTimeout(() => {
      if (!notified) {
        notified = true;
        notifyReady();
      } else {
        syncHeaderToParent();
        hookChannelWriteLogging();
      }
    }, 180);
  });
})();

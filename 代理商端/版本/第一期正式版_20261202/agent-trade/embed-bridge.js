/* agent-trade 嵌入桥接：
   1. 隐藏内层侧边栏(.sider)、顶栏(.topbar)与遗留悬浮按钮(.fab)
   2. 支持 ?embed=1&target=<stat|order|rapply|settle|withdraw|acct> 初始直达
   3. 监听 unified-shell 发来的 zxh-shell-nav-v1 切页指令，复用常驻 iframe 调用 switchPage(target)
   4. 桥接 addLog() 写操作日志至全局 zxh-unified-oplog-agent，与「系统设置 → 操作日志」实时联动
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
  function nowCn() {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hourCycle: 'h23'
    }).format(new Date()).replace('T', ' ');
  }

  function pushUnifiedOpLog(type, object, detail) {
    try {
      const list = JSON.parse(localStorage.getItem(OPLOG_KEY) || '[]');
      list.unshift({
        time: nowCn(),
        actorName: '林晓雨',
        actorUser: 'ag_lin',
        type: String(type || '办理明细'),
        object: String(object || '智能校徽'),
        detail: String(detail || type || '操作成功'),
        ip: '115.236.18.42'
      });
      localStorage.setItem(OPLOG_KEY, JSON.stringify(list.slice(0, 300)));
    } catch {}
  }

  function hookAddLog() {
    if (typeof window.addLog === 'function' && !window.addLog.__zxhBridged) {
      const orig = window.addLog;
      window.addLog = function (type, target, detail) {
        const res = orig.apply(this, arguments);
        pushUnifiedOpLog(type, target, detail);
        return res;
      };
      window.addLog.__zxhBridged = true;
    }
  }

  function goTarget(pg) {
    if (!pg) return;
    if (typeof window.switchPage === 'function') {
      try { window.switchPage(pg); return; } catch {}
    }
    const btn = document.querySelector('.menu-item[data-page="' + pg + '"]');
    if (btn) btn.click();
  }

  // 初始直达 ?target= 指定页面
  const initTarget = params.get('target') || location.hash.replace(/^#/, '').split('/')[0];
  if (initTarget) {
    setTimeout(() => goTarget(initTarget), 0);
  }

  // 监听统一外壳常驻 iframe 切页指令
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.data?.channel !== 'zxh-shell-nav-v1') return;
    if (e.data.type === 'navigate' && e.data.target) {
      goTarget(e.data.target);
    }
  });

  document.body.setAttribute('data-unified-ready', 'true');
  window.UnifiedContent = {
    requestLeave(fn) { if (typeof fn === 'function') fn(); }
  };

  function notifyReady() {
    hookAddLog();
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ channel: 'zxh-content-v1', type: 'ready' }, location.origin);
      } catch {}
    }
  }
  notifyReady();
  window.addEventListener('load', () => {
    if (initTarget) goTarget(initTarget);
    notifyReady();
  });
})();

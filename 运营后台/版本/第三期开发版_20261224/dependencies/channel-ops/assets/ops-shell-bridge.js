(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.get('embedded') !== '1' && params.get('content') !== '1') return;
  document.documentElement.classList.add('ops-embedded');
  try { sessionStorage.setItem('zxh-demo-portal', 'OPS'); } catch {}

  const LIVE_LOG_KEY = 'zxh-ops-live-logs-v1';

  // 将同事 channel-ops 内部产生的 logDemo 写操作实时同步到全局操作日志存储
  function mirrorLiveLog(type, target, detail) {
    try {
      const list = JSON.parse(localStorage.getItem(LIVE_LOG_KEY) || '[]');
      const d = new Date();
      const pad = n => String(n).padStart(2, '0');
      const time = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      list.unshift({
        time,
        actorKey: 'ops_liu',
        actorName: '刘俊涛',
        username: 'ops_liu',
        end: '运营后台',
        org: '',
        type: String(type || '系统操作'),
        target: String(target || '运营后台'),
        detail: String(detail || '操作已完成'),
        ip: '115.236.92.14'
      });
      localStorage.setItem(LIVE_LOG_KEY, JSON.stringify(list.slice(0, 120)));
    } catch {}
  }

  function hookLogDemo() {
    if (typeof window.logDemo === 'function' && !window.logDemo.__opsMirrored) {
      const orig = window.logDemo;
      const wrapped = function (type, target, detail) {
        const res = orig.apply(this, arguments);
        mirrorLiveLog(type, target, detail);
        return res;
      };
      wrapped.__opsMirrored = true;
      window.logDemo = wrapped;
    }
  }

  function openTarget(target) {
    if (!target) return false;
    try {
      if (typeof closeLayer === 'function') closeLayer();
      if (typeof openPage === 'function' && typeof P !== 'undefined' && P[target]) {
        openPage(target);
        return true;
      }
      const navItem = document.querySelector('.sd [data-page="' + target + '"], .sd [data-k="' + target + '"]');
      if (navItem) { navItem.click(); return true; }
    } catch (err) {
      console.error('[ops-shell-bridge] openTarget failed:', err);
    }
    return false;
  }

  // 接收外层 unified-shell 的瞬切导航指令（单 SPA iframe 复用）
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.data?.channel !== 'zxh-ops-nav-v1') return;
    const target = e.data.page;
    if (target) {
      try { sessionStorage.setItem('zxh-demo-portal', 'OPS'); } catch {}
      openTarget(target);
    }
  });

  function boot() {
    hookLogDemo();
    setTimeout(hookLogDemo, 200);
    window.addEventListener('load', hookLogDemo, { once: true });
    const target = params.get('page');
    if (target) {
      if (!openTarget(target)) {
        setTimeout(() => openTarget(target), 80);
      }
    }
    document.body.setAttribute('data-unified-ready', 'true');
    window.UnifiedContent = {
      requestLeave(fn) {
        if (typeof fn === 'function') fn();
      }
    };
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ channel: 'zxh-content-v1', type: 'ready' }, location.origin);
      } catch {}
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 0), { once: true });
  } else {
    setTimeout(boot, 0);
  }
})();

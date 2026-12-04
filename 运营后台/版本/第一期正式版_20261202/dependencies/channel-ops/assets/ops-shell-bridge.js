(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.get('embedded') !== '1' && params.get('content') !== '1') return;
  document.documentElement.classList.add('ops-embedded');
  try { sessionStorage.setItem('zxh-demo-portal', 'OPS'); } catch {}

  function openTarget(target) {
    if (!target) return false;
    try {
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

  function boot() {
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

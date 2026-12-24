(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.get('embedded') !== '1' && params.get('content') !== '1') return;
  document.documentElement.classList.add('ops-embedded');

  function openTarget(pg) {
    if (!pg) return false;
    try {
      if (typeof switchPage === 'function') {
        switchPage(pg);
        return true;
      }
    } catch (err) {
      console.error('[admin-trade-bridge] switchPage failed:', err);
    }
    return false;
  }

  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.data?.channel !== 'zxh-admin-trade-nav-v1') return;
    if (e.data.page === 'batchOrders') {
      openTarget('stat');
      try { if (typeof stTab === 'function') stTab('all'); } catch {}
      return;
    }
    if (e.data.page) openTarget(e.data.page);
    if (e.data.statTab) {
      try { if (typeof stTab === 'function') stTab(e.data.statTab); } catch {}
    }
  });

  function wrapScrollTables() {
    document.querySelectorAll('.card.flush > table').forEach(tbl => {
      if (tbl.parentElement?.classList.contains('at-tbl-scroll')) return;
      const wrap = document.createElement('div');
      wrap.className = 'at-tbl-scroll';
      tbl.parentNode.insertBefore(wrap, tbl);
      wrap.appendChild(tbl);
    });
  }

  function boot() {
    wrapScrollTables();
    const rawPg = params.get('page') || location.hash.replace(/^#/, '').split('/')[0];
    const pg = rawPg === 'batchOrders' ? 'stat' : rawPg;
    const targetStatTab = rawPg === 'batchOrders' ? 'all' : (params.get('statTab') || '');
    if (pg && !openTarget(pg)) {
      setTimeout(() => {
        openTarget(pg);
        if (targetStatTab && typeof stTab === 'function') stTab(targetStatTab);
      }, 80);
    } else if (targetStatTab && typeof stTab === 'function') {
      stTab(targetStatTab);
    }
    document.body.setAttribute('data-unified-ready', 'true');
    window.UnifiedContent = {
      requestLeave(fn) {
        if (typeof rpGuard === 'function') {
          if (rpGuard(() => { if (typeof fn === 'function') fn(); })) return;
        }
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

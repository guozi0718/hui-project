/* 代理商端融合桥接：在 unified-shell iframe 中以 ?embed=1&agentPage=<key> 嵌入同事代理商页面，隐藏同事外框并将「演示代理商/使用人/清除测试数据」双向同步至外层顶栏 */
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.get('embed') !== '1') return;

  const targetPage = params.get('agentPage') || 'agentSchoolCustomer';

  // 在原脚本执行前锁定为代理商端模式并对齐目标 hash 页面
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

  // 完全隐藏同事原外框（顶栏、左侧菜单、顶部页签），仅保留纯净业务内容区、弹窗与抽屉
  const style = document.createElement('style');
  style.textContent = `
    html, body { background: #fff !important; min-width: 0 !important; }
    .hd, .sd, .tabs { display: none !important; }
    .main { margin-left: 0 !important; padding-top: 0 !important; min-height: 100vh !important; }
    .content { padding: 0 !important; }
    .card { border-radius: 0 !important; min-height: 100vh !important; padding: 20px 24px !important; box-shadow: none !important; }
    #demo-reset-layer, .demo-reset-mask { z-index: 9999 !important; }
  `;
  (document.head || document.documentElement).appendChild(style);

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
  }

  // 监听外层顶栏发来的切换代理商 / 切换使用人 / 清除测试数据指令
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.data?.channel !== 'zxh-channel-header-v1') return;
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
      // 持续观察顶栏状态变化（例如新增/编辑代理商内部账号后使用人下拉实时同步）
      const appEl = document.getElementById('app');
      if (appEl && typeof MutationObserver !== 'undefined') {
        new MutationObserver(() => syncHeaderToParent()).observe(appEl, { childList: true, subtree: true });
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
      }
    }, 180);
  });
})();

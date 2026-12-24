import { decodeSnapshot } from './snapshot-codec.js?v=20261123-customer-owner-filter-r2';

const KEY = 'zxh-operations-v020-shared-data';
const BASELINE = new URL('../资料/工具/运营后台初始演示快照.json', import.meta.url);
const labels = { customer: '客户', contract: '公司合同', school: '学校账号', regulatory: '监管账号', role: '运管角色', user: '运管账号', products: '产品型号', levels: '代理等级', agents: '代理商账号', schools: '学校基础库', filings: '学校合同', schoolApplications: '学校入库申请', schoolRelationApplications: '学校合作申请', agentRoles: '代理角色', agentUsers: '代理内部账号' };
const digest = async raw => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))].map(v => v.toString(16).padStart(2, '0')).join('');

export function createDemoReset({ persistence, onReset }) {
  let overlay = null, busy = false, observedRaw = null, baseline = null, priorFocus = null, priorOverflow = '', reviewVersion = 0;
  const header = () => '<button type="button" class="btn demo-reset-button" data-demo-reset="open">清除测试数据</button>';
  function close() {
    if (busy || !overlay) return;
    overlay.remove(); overlay = null; document.body.style.overflow = priorOverflow;
    if (priorFocus?.isConnected) priorFocus.focus();
  }
  function status(message) { if (overlay) overlay.querySelector('[data-reset-status]').textContent = message; }
  async function review() {
    const currentOverlay = overlay, version = ++reviewVersion;
    baseline = null; currentOverlay.querySelector('[data-demo-reset="confirm"]').disabled = true;
    status('正在读取初始演示数据…');
    try {
      const response = await fetch(BASELINE, { cache: 'no-store' });
      if (!response.ok) throw Error('初始演示数据读取失败，请重试；当前数据未改变');
      const file = await response.json();
      if (file.version !== 20 || file.resource !== '20261126-header-demo-reset' || typeof file.raw !== 'string' || await digest(file.raw) !== file.sha256) throw Error('初始演示数据校验失败，未执行清除');
      const target = decodeSnapshot(file.raw);
      if (!target.models || !target.channel || !target.configs || !target.business || !file.models || !file.channel) throw Error('初始演示数据内容不完整，未执行清除');
      for (const [group, expected] of [['models', file.models], ['channel', file.channel]]) for (const [name, count] of Object.entries(expected)) {
        if (!Array.isArray(target[group][name]) || target[group][name].length !== count) throw Error('初始演示数据内容不完整，未执行清除');
      }
      const raw = localStorage.getItem(KEY), current = decodeSnapshot(raw);
      if (raw !== null && (current?.version !== 20 || !current.models || !current.channel)) throw Error('当前数据无法读取，请先导出备份，未执行清除');
      if (overlay !== currentOverlay || reviewVersion !== version) return;
      observedRaw = raw; baseline = file;
      const rows = Object.entries(labels).map(([name, label]) => {
        const group = name in file.models ? 'models' : 'channel';
        return `<tr><td>${label}</td><td>${current?.[group]?.[name]?.length ?? 0}</td><td>${target[group]?.[name]?.length ?? 0}</td></tr>`;
      }).join('');
      currentOverlay.querySelector('[data-reset-counts]').innerHTML = `<table><thead><tr><th>模块</th><th>当前记录</th><th>初始演示记录</th></tr></thead><tbody>${rows}</tbody></table>`;
      status('核对完成，确认后将先备份再清除。'); currentOverlay.querySelector('[data-demo-reset="confirm"]').disabled = false;
    } catch (error) { if (overlay === currentOverlay && reviewVersion === version) status(error.message || '读取失败，当前数据未改变'); }
  }
  function backup(raw, value) {
    const json = JSON.stringify(value, null, 2);
    // 会话备份失败时不清理；下载文件保留可直接读取的完整JSON。
    sessionStorage.setItem('zxh-demo-reset-before', raw ?? JSON.stringify(value));
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = '运营后台清除前数据备份-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    document.body.append(link);
    try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); }
  }
  async function confirm() {
    if (busy || !baseline) return;
    busy = true;
    overlay.querySelectorAll('button').forEach(button => { button.disabled = true; }); status('正在备份并清除，请稍候…');
    const result = await persistence.resetDemoData({ baseline: baseline.raw, expectedRaw: observedRaw, backup });
    if (result.ok) { onReset(); return; }
    busy = false; baseline = null;
    overlay.querySelectorAll('button').forEach(button => { button.disabled = button.dataset.demoReset === 'confirm'; });
    status(result.message + '；请重新核对后再试。');
  }
  function open() {
    if (overlay) return;
    priorFocus = document.activeElement; priorOverflow = document.body.style.overflow;
    overlay = document.createElement('div'); overlay.className = 'demo-reset-mask';
    overlay.innerHTML = `<section class="demo-reset-dialog" role="dialog" aria-modal="true" aria-labelledby="demo-reset-title"><header><h3 id="demo-reset-title">清除测试数据</h3><button type="button" class="demo-reset-close" aria-label="关闭清除测试数据" data-demo-reset="close">×</button></header><div class="demo-reset-body"><p>将当前浏览器的运管端、代理商端恢复为初始演示数据。</p><div class="demo-reset-warning">清除所有模块后来新增的测试记录，并还原对初始数据的修改和删除。客户、学校、合同、账号、权限、产品与价格、活动及订单等共享数据一并恢复。</div><p class="demo-reset-note">确认前会下载完整 JSON 备份。未保存表单将关闭且不包含在备份中；其他已打开的原型页面须刷新后继续操作。</p><div class="demo-reset-counts" data-reset-counts></div><p class="demo-reset-status" data-reset-status role="status" aria-live="polite"></p></div><footer><button type="button" class="btn" data-demo-reset="review">重新核对</button><span></span><button type="button" class="btn" data-demo-reset="close">取消</button><button type="button" class="btn pri" data-demo-reset="confirm" disabled>备份并清除</button></footer></section>`;
    document.body.append(overlay); document.body.style.overflow = 'hidden';
    overlay.querySelector('[data-demo-reset="close"]').focus(); review();
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-demo-reset]');
    if (!button) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const action = button.dataset.demoReset;
    if (action === 'open') open(); else if (action === 'close') close(); else if (action === 'review' && !busy) review(); else if (action === 'confirm') confirm();
  }, true);
  window.addEventListener('keydown', event => {
    if (!overlay) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); }
    if (event.key === 'Tab') {
      const buttons = [...overlay.querySelectorAll('button:not(:disabled)')];
      if (!buttons.length) { event.preventDefault(); return; }
      const first = buttons[0], last = buttons.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  }, true);
  return { header, open };
}

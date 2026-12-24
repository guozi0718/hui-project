// 展示样例独立于业务数据；不订阅审核事件，也不保存通知或已读状态。
const bell = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 01-3.4 0"/></svg>';
const info = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 10v7m0-10v1"/></svg>';
const samples = [
  ['cooperation', '学校合作申请已通过', '松柏实验学校｜合作申请已审核通过，已建立合作关系，可在学校客户管理中查看。', '2026-11-25 10:20', '周启航（ag_zhou）'],
  ['entry', '学校入库申请已通过', '明德小学｜学校已入库并建立合作，已生成学校客户，可在学校客户管理中查看。', '2026-11-25 09:45', '周启航（ag_zhou）'],
  ['cooperation', '学校合作申请已驳回', '望江中学｜驳回原因：学校已与其他渠道建立合作关系，暂不支持重复建立合作。', '2026-11-24 16:30', '林佳怡（ag_lin）'],
  ['entry', '学校入库申请已驳回', '育才小学｜驳回原因：统一社会信用代码有误，请核对学校资料后重新提交。', '2026-11-24 14:10', '林佳怡（ag_lin）'],
  ['entry', '学校入库申请已通过', '文澜学校｜学校已入库，本次仅新建学校，尚未建立合作关系，可另行申请已有学校合作。', '2026-11-24 11:00', '周启航（ag_zhou）'],
  ['withdrawal', '提现审核已通过', 'WD2026111715084129｜提现 ¥3,000.00 已审核通过，等待平台打款至对公账户', '2026-11-23 10:12', '周启航（ag_zhou）'],
  ['refund', '退款已到账', '唐若溪 · 滨江二小｜¥15.00 已原路退回，退款单 RO2026072421905386', '2026-11-23 09:30', '周启航（ag_zhou）'],
  ['refund', '退款申请已通过', '唐若溪 · 滨江二小｜¥15.00 将原路退回，退款单 RO2026072421905386', '2026-11-22 15:20', '周启航（ag_zhou）'],
  ['refund', '退款申请已驳回', '高梓睿 · 滨江二小｜驳回原因：校徽已到校且无质量问题，不符合退款条件；所选校徽已解锁，可重新申请', '2026-11-22 10:30', '林佳怡（ag_lin）'],
  ['withdrawal', '提现申请已驳回', 'WD2026111111203847｜驳回原因：发票项目名称只开了「服务费」，请按要求重开后重新申请；实扣 ¥840.00 已退回可提现金额', '2026-11-17 16:45', '林佳怡（ag_lin）', true],
  ['withdrawal', '提现已打款', 'WD2026102409153620｜¥5,000.00 已打款至对公账户，打款流水号 BK2026102710304512', '2026-11-01 10:30', '周启航（ag_zhou）'],
  ['withdrawal', '提现审核已通过', 'WD2026102409153620｜提现 ¥5,000.00 已审核通过，等待平台打款至对公账户', '2026-10-30 14:02', '周启航（ag_zhou）'],
].map(([category, title, body, time, applicant, sms], i) => ({ id: 'notification-demo-' + i, category, title, body, time, applicant, sms }));
const escape = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const sampleToday = Date.parse('2026-11-25T23:59:59+08:00');

export function createAgentNotifications() {
  let identity = '', enabled = false, panel = null, tab = 'unread', category = 'all', days = '180', read = new Set(), previousOverflow = '';
  const unread = () => samples.filter(item => !read.has(item.id)).length;
  const buttonHTML = () => `<button type="button" class="ap-notice-bell" data-an="open" aria-label="消息通知，${unread()} 条未读" title="消息通知" aria-haspopup="dialog" aria-controls="agent-notifications" aria-expanded="${!!panel}">${bell}${unread() ? '<span class="ap-notice-dot" aria-hidden="true"></span>' : ''}</button>`;
  const updateBell = () => {
    const button = document.querySelector('[data-an="open"]');
    if (button) button.outerHTML = buttonHTML();
  };
  const filtered = () => samples.filter(item => {
    const inTab = tab === 'all' || (tab === 'read' ? read.has(item.id) : !read.has(item.id));
    const age = sampleToday - Date.parse(item.time.replace(' ', 'T') + ':00+08:00');
    return inTab && (category === 'all' || item.category === category) && age <= Number(days) * 86400000;
  });
  function renderPanel() {
    if (!panel) return;
    const list = filtered();
    panel.innerHTML = `<div class="ap-notice-outside" data-an="close" aria-hidden="true"></div>
      <section class="ap-notice-drawer" id="agent-notifications" role="dialog" aria-modal="true" aria-labelledby="agent-notifications-title" tabindex="-1">
        <div class="ap-notice-hd"><h3 id="agent-notifications-title">${bell}消息通知</h3><button type="button" class="ap-notice-act" data-an="readAll" ${unread() ? '' : 'disabled'}>全部已读</button><button type="button" class="ap-notice-close" data-an="close" aria-label="关闭消息通知">×</button></div>
        <div class="ap-notice-tabs" role="tablist" aria-label="消息状态">${[['unread', '未读'], ['read', '已读'], ['all', '全部消息']].map(([key, label]) => `<button type="button" role="tab" aria-selected="${tab === key}" class="${tab === key ? 'on' : ''}" data-an="tab:${key}">${label}${key === 'unread' ? `<em>${unread()}</em>` : ''}</button>`).join('')}</div>
        <div class="ap-notice-filters"><select class="ap-notice-select" data-an-category aria-label="消息类别">${[['all', '全部类别'], ['refund', '退款'], ['withdrawal', '提现'], ['cooperation', '合作申请'], ['entry', '学校入库申请']].map(([value, label]) => `<option value="${value}" ${category === value ? 'selected' : ''}>${label}</option>`).join('')}</select><select class="ap-notice-select" data-an-days aria-label="时间范围">${[['7', '近 7 天'], ['30', '近 30 天'], ['180', '近 180 天']].map(([value, label]) => `<option value="${value}" ${days === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
        <div class="ap-notice-keep">${info}系统将保留过去 180 天的消息提示</div>
        <div class="ap-notice-body" role="tabpanel" aria-label="${{ unread: '未读', read: '已读', all: '全部消息' }[tab]}">${list.length ? list.map(item => `<button type="button" class="ap-notice-item ${read.has(item.id) ? '' : 'unread'}" data-an="read:${item.id}"><span class="ap-notice-title"><span>${escape(item.title)}</span>${item.sms ? '<span class="ap-notice-sms">已短信通知申请人</span>' : ''}</span><span class="ap-notice-text">${escape(item.body)}</span><span class="ap-notice-time">${escape(item.time)} · 申请人 ${escape(item.applicant)}</span></button>`).join('') : '<div class="ap-notice-empty">暂无' + (tab === 'unread' ? '未读' : tab === 'read' ? '已读' : '') + '消息</div>'}</div>
        <div class="ap-notice-ft" aria-live="polite">${list.length} 条 · ${list.filter(item => !read.has(item.id)).length} 未读</div>
      </section>`;
    updateBell();
  }
  function close(restoreFocus = true) {
    if (!panel) return;
    panel.remove(); panel = null;
    document.body.style.overflow = previousOverflow;
    updateBell();
    if (restoreFocus) document.querySelector('[data-an="open"]')?.focus();
  }
  function open() {
    if (!enabled || panel) return;
    panel = document.createElement('div'); panel.className = 'ap-notice-layer';
    previousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    document.body.append(panel); renderPanel();
    panel.querySelector('[data-an="close"].ap-notice-close').focus();
  }
  document.addEventListener('click', event => {
    const el = event.target.closest('[data-an]');
    if (!el || !enabled) return;
    const [action, value] = el.dataset.an.split(':');
    if (action === 'open') return open();
    if (action === 'close') return close();
    if (action === 'tab') tab = value;
    else if (action === 'readAll') samples.forEach(item => read.add(item.id));
    else if (action === 'read') read.add(value);
    else return;
    renderPanel();
    (panel.querySelector(`[data-an="${el.dataset.an}"]`) || panel.querySelector('[role="tab"][aria-selected="true"]'))?.focus();
  });
  document.addEventListener('change', event => {
    if (!panel) return;
    const el = event.target;
    if (el.hasAttribute('data-an-category')) category = el.value;
    else if (el.hasAttribute('data-an-days')) days = el.value;
    else return;
    renderPanel();
    panel.querySelector(el.hasAttribute('data-an-category') ? '[data-an-category]' : '[data-an-days]').focus();
  });
  document.addEventListener('keydown', event => {
    if (!panel) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); return close(); }
    if (event.key !== 'Tab') return;
    const focusable = [...panel.querySelectorAll('button:not(:disabled), select, [tabindex="0"]')], first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
  }, true);
  return {
    header(context) {
      const next = context.enabled ? context.agentId + ':' + context.memberId : '';
      if (identity !== next) { close(false); identity = next; tab = 'unread'; category = 'all'; days = '180'; read = new Set(); }
      enabled = context.enabled;
      if (!enabled) close(false);
      return enabled ? buttonHTML() : '';
    },
  };
}

import { Channel as C, S, M, Rules as R, stamp } from './channel-store.js?v=20261123-customer-owner-filter-r2';

import { agentPermissionTree, updateAgentPermissionTree } from './agent-permission-tree.js';
export function createAgentContractPermissions() {
  let session = null, saving = false;
  const E = esc, clone = structuredClone;
  const btn = (text, action, primary = false) => `<button type="button" class="btn${primary ? ' pri' : ''}" data-acp="${action}">${text}</button>`;
  function current(id, write = false) {
    if (C.portalMode === 'AGENT' || window.ZxhFeatureAccess?.canPage?.('contractManagement') === false) throw new Error('当前账号无权维护公司合同权限');
    const con = M.contract.find(x => x.id === id && !x.deleted && x.recordType !== 'SCHOOL_FILING');
    if (!con) throw new Error('公司合同不存在或已删除');
    if (con.status === 'VOID') throw new Error('作废合同不允许管理权限');
    return con;
  }
  function syncContractPermMirror() {
    try {
      const mirror = JSON.parse(localStorage.getItem('zxh_phase2_agent_perm_mirror_v5') || '{}') || {};
      mirror.contracts ||= {};
      S.agents.filter(a => !a.deleted).forEach(ag => {
        const con = M.contract.find(x => x.id === ag.contractId && !x.deleted);
        if (!con) return;
        const p = R.Contract.getAgentContractPermissions(con);
        const entry = { contractId: con.id, enabled: p.enabled, featureIds: p.featureIds, updatedAt: stamp() };
        mirror.contracts[ag.id] = entry;
        if (ag.agentName) mirror.contracts[ag.agentName] = entry;
      });
      mirror.updatedAt = stamp();
      localStorage.setItem('zxh_phase2_agent_perm_mirror_v5', JSON.stringify(mirror));
    } catch {}
  }
  function open(con, mode) {
    C.reloadSnapshot?.(); con = current(con?.id, mode !== 'view');
    syncContractPermMirror();
    const permissions = R.Contract.getAgentContractPermissions(con);
    session = { id: con.id, mode, base: JSON.stringify([con.permissionScopes, con.permissions?.AGENT]), draft: { enabled: permissions.enabled, ids: [...permissions.featureIds], description: con.permissions?.AGENT?.description || '代理商学校业务' } };
    closeLayer(); openPage('agentContractPermissions');
  }
  function toggle(label, id, checked, disabled, children = '') {
    return `<div class="permission-branch"><div class="node${disabled ? ' permission-disabled' : ''}">${children ? `<button type="button" class="ar open" data-acp="toggle" aria-expanded="true" aria-label="收起${E(label)}">›</button>` : '<span class="ar"></span>'}<label class="chk"><input type="checkbox" ${id} ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>${E(label)}</label></div>${children ? `<div class="kids open">${children}</div>` : ''}</div>`;
  }
  function renderPage() {
    if (!session) return C.ui.note('请从合同权限管理进入。');
    try { current(session.id); } catch (ex) { return C.ui.note(ex.message) + btn('返回', 'back'); }
    const d = session.draft, readonly = session.mode === 'view';
    const header = `<div class="page-sticky-header">${btn('← 返回', 'back')}<h2>${session.mode === 'description' ? '编辑代理商端角色描述' : readonly ? '查看代理商端权限' : '设置代理商端权限'}</h2><div class="r">${readonly ? '' : btn('取消', 'back') + btn('保存', 'save', true)}</div></div>`;
    if (session.mode === 'description') return header + `<div class="ch-form frm">${C.ui.f('角色描述', 'description', d.description, 50, false)}<div class="form-error" role="alert"></div></div>`;
    const groups = agentPermissionTree({ ids: d.ids, attribute: 'data-acp-feature', readonly: readonly || !d.enabled });
    queueMicrotask(aggregate);
    return header + `<div class="tree school-permission-tree" data-acp-tree>${toggle('代理商端', 'data-acp-enabled', d.enabled, readonly, groups)}</div><div class="form-error" role="alert"></div>`;
  }
  function aggregate() {
    updateAgentPermissionTree(document.querySelector('[data-acp-tree]'), 'data-acp-feature');
  }
  function read() {
    if (session.mode === 'description') session.draft.description = String(document.querySelector('[data-cf="description"]')?.value || '').trim();
    else { session.draft.enabled = !!document.querySelector('[data-acp-enabled]')?.checked; session.draft.ids = [...document.querySelectorAll('[data-acp-feature]:checked')].map(x => x.dataset.acpFeature); }
  }
  async function save() {
    if (!session || session.mode === 'view' || saving) return;
    read(); const captured = clone(session);
    if (captured.draft.description.length > 50) throw new Error('角色描述最多50字');
    if (captured.draft.enabled && !captured.draft.ids.includes('SCHOOL_VIEW')) throw new Error('请保留学校客户及申请记录基础权限');
    const commit = async () => {
      if (saving) return; saving = true;
      try {
        const result = await C.withLatest(() => {
          const con = current(captured.id, true);
          if (JSON.stringify([con.permissionScopes, con.permissions?.AGENT]) !== captured.base) return { ok: false, message: '合同权限已被更新，请重新打开后修改' };
          con.permissions ||= {};
          con.permissions.AGENT = { ...con.permissions.AGENT, description: captured.draft.description, ...(captured.mode === 'description' ? {} : { featureIds: captured.draft.ids, permissionVersion: 3 }), updatedBy: window.ZxhServiceSettings?.personalName || '演示运营', updatedAt: stamp() };
          if (captured.mode !== 'description') {
            con.permissionScopes = [...(con.permissionScopes || ['SCHOOL']).filter(x => x !== 'AGENT'), ...(captured.draft.enabled ? ['AGENT'] : [])];
            S.agents.filter(a => !a.deleted && a.contractId === con.id).forEach(a => C.logAgent(a, '合同权限同步', C.agentState(a).label));
          }
          return { ok: true };
        });
        if (!result.ok) throw new Error(result.message);
        syncContractPermMirror();
        session = null; C.ui.done('权限已保存', true); openPage('contractAuth');
      } catch (ex) { error(ex.message); } finally { saving = false; }
    };
    const affected = S.agents.filter(a => !a.deleted && a.contractId === captured.id);
    if (affected.length) return C.ui.confirm('确认合同权限影响', `<p>影响 ${affected.length} 个代理商：${E(affected.map(x => x.agentName).join('、'))}。保存后立即按新权限生效。</p>`, commit, () => { closeLayer(); render(); });
    return commit();
  }
  window.addEventListener('click', event => {
    const el = event.target.closest('[data-acp]'); if (!el) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (el.dataset.acp === 'toggle') { const on = el.classList.toggle('open'); el.setAttribute('aria-expanded', String(on)); el.closest('.node').nextElementSibling.classList.toggle('open', on); }
    else if (el.dataset.acp === 'back') { session = null; openPage('contractAuth'); }
    else if (el.dataset.acp === 'save') save().catch(ex => error(ex.message));
  }, true);
  window.addEventListener('change', event => {
    const el = event.target;
    if (!session || session.mode !== 'edit' || !el.closest('[data-acp-tree]')) return;
    if (el.hasAttribute('data-acp-enabled')) { read(); render(); return; }
    updateAgentPermissionTree(el.closest('[data-acp-tree]'), 'data-acp-feature', el); read();
  }, true);
  P.agentContractPermissions = { t: '代理商端权限', type: 'agent-contract-permissions' };
  CUSTOM['agent-contract-permissions'] = renderPage;
  return { open };
}

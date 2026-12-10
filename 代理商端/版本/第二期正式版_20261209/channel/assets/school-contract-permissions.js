import { Channel as C, S, M, stamp } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import * as A from './channel-agent-service.js?v=20261123-contract-pages-permissions';
import * as T from './channel-agent-team.js?v=20261123-contract-pages-permissions';

// 两端查看和维护同一份学校合同权限，不扩展为代理商端授权。
export function createSchoolContractPermissions(identity) {
  let session = null, saving = false;
  const E = esc, clone = structuredClone;
  const button = (label, action, primary = false) => `<button type="button" class="btn${primary ? ' pri' : ''}" data-scp="${E(action)}">${E(label)}</button>`;
  const link = (label, action) => `<button type="button" class="lk" data-scp="${E(action)}">${E(label)}</button>`;
  const filing = id => S.filings.find(row => row.id === id && !row.deleted);
  const contract = id => M.contract.find(row => row.id === id && !row.deleted);
  const config = id => contract(id)?.permissions?.SCHOOL || filing(id)?.permissions?.SCHOOL || {};
  const tree = () => window.ZxhSchoolPermissions.tree;
  function allowed(id, write = false, feature = write ? 'SCHOOL_CONTRACT_PERMISSION' : 'SCHOOL_CONTRACT_PERMISSION_VIEW') {
    const who = identity(), row = filing(id), raw = contract(id);
    if (!row || !raw) throw new Error('合同不存在或已删除');
    if (who.portal === 'AGENT') {
      if (row.agentId !== who.agentId || A.schoolById(row.schoolId)?.currentAgentId !== who.agentId) throw new Error('只能管理本代理合作学校的合同权限');
      T.requirePermission(who.agentId, who.memberId, feature);
    } else if (!window.ZxhFeatureAccess.canPage('contractManagement')) throw new Error('当前账号无权管理合同');
    if (write && row.status === 'VOID') throw new Error('作废合同只可查看权限');
    return row;
  }
  function open(id) {
    C.reloadSnapshot?.(); allowed(id);
    session = { id, mode: 'manage', who: clone(identity()), draft: clone(config(id)) };
    closeLayer();
    openPage(identity().portal === 'AGENT' ? 'agentSchoolContractPermissions' : 'schoolContractPermissions');
  }
  function renderNodes(items, prefix = '', readonly = false) {
    return items.map((node, index) => {
      const id = prefix ? prefix + '/' + index : String(index), has = !!node.c?.length;
      const checked = node.locked || session.draft.featureStates?.[id] !== false;
      return `<div class="permission-branch"><div class="node${node.locked || readonly ? ' permission-disabled' : ''}">${has ? `<button type="button" class="ar open" data-scp="toggle" aria-expanded="true" aria-label="收起${E(node.t)}">›</button>` : '<span class="ar"></span>'}<label class="chk"><input type="checkbox" data-scp-node="${id}" ${node.locked ? 'data-scp-locked ' : ''}${node.locked || readonly ? 'disabled ' : ''}${checked ? 'checked' : ''}>${E(node.t)}</label></div>${has ? `<div class="kids open">${renderNodes(node.c, id, readonly)}</div>` : ''}</div>`;
    }).join('');
  }
  function aggregate() {
    for (const branch of [...document.querySelectorAll('[data-scp-tree] .permission-branch')].reverse()) {
      const parent = branch.querySelector(':scope>.node input'), kids = [...branch.querySelectorAll(':scope>.kids input')];
      if (!kids.length || parent.hasAttribute('data-scp-locked')) continue;
      parent.checked = kids.every(child => child.checked);
      parent.indeterminate = !parent.checked && kids.some(child => child.checked || child.indeterminate);
    }
  }
  function renderPage() {
    if (!session) return C.ui.note('请从合同列表进入权限管理。');
    try { allowed(session.id); } catch (ex) { return C.ui.note(ex.message) + button('返回列表', 'back'); }
    const row = filing(session.id), data = config(session.id), manage = session.mode === 'manage';
    const writable = row.status !== 'VOID' && (identity().portal !== 'AGENT' || T.allowed(identity().agentId, identity().memberId, 'SCHOOL_CONTRACT_PERMISSION'));
    const describable = row.status !== 'VOID' && (identity().portal !== 'AGENT' || T.allowed(identity().agentId, identity().memberId, 'SCHOOL_CONTRACT_DESCRIPTION'));
    const header = `<div class="page-sticky-header">${button('← 返回', manage ? 'back' : 'cancel')}<h2>${manage ? '权限管理' : session.mode === 'view' ? '查看学校端权限' : session.mode === 'description' ? '编辑角色描述' : '设置学校端权限'}</h2><div class="r">${manage || session.mode === 'view' ? '' : button('取消', 'cancel') + button('保存', 'save', true)}</div></div>`;
    if (manage) return header + (C.portalMode === 'AGENT' ? '' : C.ui.note(`${row.name}（${row.code || row.id}）`)) + C.ui.table(['管理端区分', '角色描述', '最近修改人', '最近修改时间', '操作'], [['学校管理端', E(data.description || '—'), E(data.updatedBy || '—'), E(data.updatedAt || '—'), (writable ? link('设置权限', 'edit') : '') + link('查看权限', 'view') + (describable ? link('编辑', 'description') : '')]]);
    if (session.mode === 'description') return header + `<div class="ch-form frm">${C.ui.f('角色描述', 'description', session.draft.description || '', 50, false)}<div class="form-error" role="alert"></div></div>`;
    queueMicrotask(aggregate);
    return header + `<div class="tree school-permission-tree" data-scp-tree>${renderNodes(tree(), '', session.mode === 'view')}</div><div class="form-error" role="alert"></div>`;
  }
  async function save() {
    if (!session || !['edit', 'description'].includes(session.mode) || saving) return;
    const captured = clone(session);
    if (captured.mode === 'description') {
      captured.draft.description = String(document.querySelector('[data-cf="description"]')?.value || '').trim();
      if (captured.draft.description.length > 50) throw new Error('角色描述最多50字');
    } else {
      captured.draft.featureStates = Object.fromEntries([...document.querySelectorAll('[data-scp-node]')].map(input => [input.dataset.scpNode, input.hasAttribute('data-scp-locked') || input.checked]));
    }
    saving = true;
    try {
      const result = await C.withLatest(() => {
        if (JSON.stringify(identity()) !== JSON.stringify(captured.who)) return { ok: false, message: '当前身份已变化，请重新打开权限管理' };
        const row = allowed(captured.id, true, captured.mode === 'description' ? 'SCHOOL_CONTRACT_DESCRIPTION' : 'SCHOOL_CONTRACT_PERMISSION'), raw = contract(row.id);
        if (JSON.stringify(config(row.id)) !== captured.base) return { ok: false, message: '合同权限已被更新，请重新打开后修改' };
        const next = { ...config(row.id), ...(captured.mode === 'description' ? { description: captured.draft.description } : { featureStates: captured.draft.featureStates }), updatedBy: identity().portal === 'AGENT' ? T.member(identity().agentId, identity().memberId)?.name || A.agentById(identity().agentId)?.contactName || '代理商管理员' : window.ZxhServiceSettings?.personalName || '演示运营', updatedAt: stamp() };
        raw.permissions ||= {}; row.permissions ||= {};
        raw.permissions.SCHOOL = clone(next); row.permissions.SCHOOL = clone(next);
        C.logAgent(A.agentById(row.agentId), '学校合同权限修改', `${row.name}；${captured.mode === 'description' ? '角色描述' : '学校端权限'}`, next.updatedBy);
        return { ok: true };
      });
      if (!result.ok) throw new Error(result.message);
      C.reloadSnapshot?.(); session.mode = 'manage'; session.draft = clone(config(session.id)); render(); toast('权限已保存');
    } finally { saving = false; }
  }
  window.addEventListener('click', event => {
    const target = event.target.closest('[data-scp]'); if (!target) return;
    event.preventDefault(); event.stopImmediatePropagation();
    try {
      const action = target.dataset.scp;
      if (action.startsWith('open:')) return open(action.slice(5));
      if (!session) return;
      if (action === 'back') { const parent = identity().portal === 'AGENT' ? 'agentSchoolContract' : 'contractManagement'; session = null; return openPage(parent); }
      if (action === 'toggle') { const expanded = target.classList.toggle('open'); target.setAttribute('aria-expanded', String(expanded)); target.parentElement.nextElementSibling.classList.toggle('open', expanded); return; }
      if (action === 'cancel') { session.mode = 'manage'; session.draft = clone(config(session.id)); return render(); }
      if (['edit', 'description', 'view'].includes(action)) { allowed(session.id, action !== 'view', action === 'description' ? 'SCHOOL_CONTRACT_DESCRIPTION' : action === 'edit' ? 'SCHOOL_CONTRACT_PERMISSION' : 'SCHOOL_CONTRACT_PERMISSION_VIEW'); session.mode = action; session.draft = clone(config(session.id)); session.base = JSON.stringify(config(session.id)); return render(); }
      if (action === 'save') save().catch(ex => error(ex.message));
    } catch (ex) { error(ex.message); }
  }, true);
  window.addEventListener('change', event => {
    const input = event.target.closest('[data-scp-node]'); if (!input || session?.mode !== 'edit') return;
    for (const child of input.closest('.node').nextElementSibling?.querySelectorAll('input:not(:disabled)') || []) child.checked = input.checked;
    aggregate();
  }, true);
  P.schoolContractPermissions = { t: '权限管理', type: 'school-contract-permissions' };
  CUSTOM['school-contract-permissions'] = renderPage;
  return { open, render: renderPage, clear: () => { session = null; }, hasDraft: () => !!session && ['edit', 'description'].includes(session.mode) };
}

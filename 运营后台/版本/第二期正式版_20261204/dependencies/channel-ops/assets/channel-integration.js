import { createAgentContractPermissions } from './agent-contract-permissions.js?v=20261124-permission-tree';
import './channel-entity-deletion.js?v=20261125-contract-delete';
import { Channel as C, S as DB, M, Rules as R, stamp, day, splitRegion, schoolRegion, isProductSelectable } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import './channel-pages.js?v=20261123-contract-pages-permissions';
import { ownershipFor, openingProblem, openSchoolAccount, editSchoolAccount } from './channel-school-opening.js?v=20261123-contract-pages-permissions';
import { accessFor, saveFiling, customersForSchool } from './channel-agent-service.js?v=20261123-contract-pages-permissions';

const B0 = window.ZxhBase, ctx = B0.context, U = C.ui, E = esc;
const customerNameDefaults = new WeakMap();
const schoolById = id => DB.schools.find(x => x.id === id);
const agentById = id => DB.agents.find(x => x.id === id);
const schoolOwner = school => ownershipFor(school);
const hasSchoolOwnership = school => !!school && (schoolOwner(school).fixed || ['直营', '公司直营', '代理'].includes(school.channelRelation));
const customerOwner = customer => {
  const school = schoolById(customer.schoolId);
  if (school) return schoolOwner(school);
  if (customer.agentId) return { fixed: true, type: 'AGENT', agentId: customer.agentId };
  return { fixed: customer.channelType === 'DIRECT', type: 'DIRECT', agentId: '' };
};
function contractSchoolAgent(draft) {
  if (draft.customer === '' || draft.customer == null) return null;
  const customer = M.customer[Number(draft.customer)];
  if (customer?.type !== '学校客户') return null;
  const school = schoolById(customer.schoolId);
  const agentId = school ? school.currentAgentId : customer.agentId;
  return agentId ? { customer, agentId, agentName: agentById(agentId)?.agentName || '所属代理商' } : null;
}
C.isAgentSchoolContract = draft => ctx.index === null && !!contractSchoolAgent(draft);
const nativeOptions = (items, value = '', empty = '请选择') => `<option value="">${empty}</option>` + items.map(([id, name]) => `<option value="${E(id)}" ${String(id) === String(value) ? 'selected' : ''}>${E(name)}</option>`).join('');
const nativeSelect = (key, items, value, disabled = false) => `<select class="sel" data-field="${key}" ${disabled ? 'disabled' : ''}>${nativeOptions(items, value)}</select>`;
function registerSchoolYears() {
  const years = window.ZxhPhase4?.schoolYears, currentYear = Number(day().slice(0, 4));
  if (years) M.school.forEach((_, index) => { years[index] ||= [currentYear + 1, currentYear]; });
}
registerSchoolYears();

window.ZxhRegions.types.push('代理商客户');
OPTS['客户类型'] = [...window.ZxhRegions.types];
P.contractManagement.filters.find(f => f.l === '客户类型').opts = [...OPTS['客户类型']];
const oldScope = window.ZxhRegions.scopeRegion, oldAllows = window.ZxhRegions.allows;
window.ZxhRegions.scopeRegion = (client, draft) => client?.type === '代理商客户' ? draft.region || '' : oldScope(client, draft);
window.ZxhRegions.allows = (con, region) => {
  if (M.customer[Number(con?.customer)]?.type === '代理商客户' || con?.recordType === 'SCHOOL_FILING') {
    const scope = splitRegion(con.region).join(' '); return region === scope || region.startsWith(scope + ' ');
  }
  return oldAllows(con, region);
};
DB.agents.forEach(agent => { agent.disableReason ||= agent.manualDisableReason || ''; });
// 申请记录的旧字段明确迁移，使用已知ID映射，不根据展示名称推断归属。
DB.schoolApplications.forEach(app => {
  app.agentId ||= app.applicantAgentId === 'agent-hangzhou-qihang' ? 'agent-hangzhou-approved-demo' : app.applicantAgentId;
  app.agent ||= app.applicantAgentName; app.materials ||= (app.evidenceFiles || []).map(name => ({ name, sample: true })); app.reviewReason ??= app.reviewOpinion || '';
});
// 一个原客户只关联一个原学校账号时，可直接沿其已有数字外键建立稳定ID镜像。
M.customer.filter(x => x.type === '学校客户' && !x.schoolId).forEach(customer => {
  const accounts = M.school.filter(account => !account.deleted && M.customer[Number(account.customer)]?.id === customer.id);
  if (accounts.length === 1) customer.schoolId = accounts[0].masterSchoolId;
});

C.schoolSystemLabel = account => {
  const school = schoolById(account.masterSchoolId);
  return school ? school.enabledStages.some(stage => ['小学', '初中'].includes(stage)) ? school.schoolSystem : '不适用' : account.system;
};
C.schoolOwnershipLabel = account => {
  const school = schoolById(account.masterSchoolId);
  const ownerId = school ? school.currentAgentId : account.agentId;
  return ownerId ? agentById(ownerId)?.agentName || '代理商资料不可用' : '公司直营';
};
C.customerTypeCell = customer => {
  return E(customer.type);
};
C.schoolById = schoolById;
C.customerOwnershipCategory = customer => {
  if (customer.type !== '学校客户') return '';
  const owner = customerOwner(customer);
  return owner.type === 'AGENT' ? '代理商' : owner.fixed ? '公司直营' : '未确定归属';
};
C.customerOwnershipCell = customer => {
  if (customer.type !== '学校客户') return '';
  const owner = customerOwner(customer);
  if (owner.type !== 'AGENT') return owner.fixed ? '公司直营' : '未确定归属';
  return E(agentById(owner.agentId)?.agentName || '代理商资料异常');
};
// 合同标识读取原签约代理ID，不跟随学校或客户的当前渠道归属。
C.contractSchoolSigningCell = contract => {
  if (contract.signingParty === 'COMPANY') return '公司直营';
  const filing = DB.filings.find(row => row.id === contract.id);
  const originalAgentId = contract.signingAgentId || contract.agentId || filing?.agentId;
  if (originalAgentId) return E('代理商：' + (agentById(originalAgentId)?.agentName || '原签约代理商资料缺失'));
  return contract.recordType === 'SCHOOL_FILING' || filing ? '原签约代理商资料缺失' : '公司直营';
};
C.contractStateLabel = contract => contract.status === 'VOID' ? '作废' : '正常';

C.entityBody = (kind, d, old, html) => {
  if (kind === 'customer') {
    if (d.type === '学校客户') {
      const school = schoolById(d.schoolId);
      const picker = field('关联学校', nativeSelect('schoolId', DB.schools.filter(x => old ? x.id === d.schoolId : x.status === '启用' && !hasSchoolOwnership(x) && !customersForSchool(x.id).length).map(x => [x.id, x.name + '（' + (x.creditCode || '信用代码待补全') + '）']), d.schoolId, !!old).replace('<select ', '<select required '), true);
      const box = document.createElement('div'); box.innerHTML = html;
      const typeRow = box.querySelector('[data-field="type"]')?.closest('.fr');
      typeRow?.insertAdjacentHTML('afterend', picker);
      const owner = schoolOwner(school);
      if (old && school && owner.fixed) {
        d.ownershipType = owner.type; d.ownershipAgentId = owner.agentId;
      }
      const ownership = field('学校归属', old
        ? `<span class="ch-master-readonly">${E(!school ? '选择学校后带出' : owner.type === 'AGENT' ? `代理商：${agentById(owner.agentId)?.agentName || '代理商资料异常'}` : '公司直营')}</span>`
        : nativeSelect('ownershipType', [['DIRECT', '公司直营'], ['AGENT', '代理商']], d.ownershipType || '', !school).replace('<select ', '<select required '), !old && !!school);
      const agents = DB.agents.filter(x => !x.deleted && C.agentState(x).canLogin && accessFor(x.id).canApplyRelationship);
      const agentPicker = !old && school && d.ownershipType === 'AGENT'
        ? field('关联代理商', nativeSelect('ownershipAgentId', agents.map(x => [x.id, x.agentName]), d.ownershipAgentId || '').replace('<select ', '<select required '), true) : '';
      const schoolRow = box.querySelector('[data-field="schoolId"]')?.closest('.fr');
      schoolRow?.insertAdjacentHTML('afterend', ownership + agentPicker);
      const regionRow = box.querySelector('.region-fields')?.closest('.fr');
      if (regionRow) regionRow.querySelector('.ctl').innerHTML = `<span class="ch-master-readonly">${E(school ? schoolRegion(school) : '选择学校后带出')}</span>`;
      html = box.innerHTML;
    }
    html = `<div class="ch-customer-form">${html}</div>`;
  }
  if (kind === 'contract') {
    const customer = d.customer === '' ? null : M.customer[Number(d.customer)];
    const owner = !old && contractSchoolAgent(d);
    if (customer) {
      // 新合同按学校当前归属确定签约方；历史公司合同保留原签约方。
      d.signingParty = owner ? 'AGENT' : 'COMPANY';
      d.signingCustomerId = customer.id;
      if (owner) d.signingAgentId = owner.agentId;
      else if (!old) { delete d.signingAgentId; delete d.code; delete d.remark; }
      if (customer.type === '学校客户') {
        const box = document.createElement('div'); box.innerHTML = html;
        const customerRow = box.querySelector('[data-field="customer"]')?.closest('.fr');
        customerRow?.insertAdjacentHTML('afterend', `<div class="ch-contract-signing">`
          + field('签约主体', `<span class="ch-master-readonly">${!customerOwner(customer).fixed ? '未确定归属' : owner ? `代理商：${E(owner.agentName)}` : '公司直营'}</span>`)
          + '</div>');
        if (owner) {
          box.querySelector('[data-field="name"]')?.setAttribute('maxlength', '100');
          d.start ||= day(); d.amount = d.amount === '' ? '0.00' : d.amount;
          const start = box.querySelector('[data-field="start"]'); start?.setAttribute('value', d.start);
          const amount = box.querySelector('[data-field="amount"]'); amount?.setAttribute('value', d.amount); amount?.setAttribute('required', '');
          const amountRow = amount?.closest('.fr'); amountRow?.querySelector('label')?.classList.add('req');
          amountRow?.insertAdjacentHTML('afterend', field('备注', `<textarea class="ipt" data-field="remark" maxlength="200">${E(d.remark || '')}</textarea>`));
        }
        html = box.innerHTML;
      }
    }
    if (customer?.type === '代理商客户') html += '<p class="tip">代理商的账号类型及期限来自本合同；代理负责区域在代理档案维护。</p>';
    html = `<div class="ch-company-contract-form">${old ? field('合同编号', `<span class="ch-master-readonly">${E(old.code || old.id)}</span>`) : ''}${html}</div>`;
  }
  if (kind === 'school') {
    const master = schoolById(d.masterSchoolId), owner = ownershipFor(master), fixed = !!old || owner.fixed;
    d.ownershipType ||= owner.type; d.ownershipAgentId ??= owner.agentId;
    const agents = DB.agents.filter(x => !x.deleted && (x.id === d.ownershipAgentId || C.agentState(x).canLogin && accessFor(x.id).canOpenAccounts));
    const ownership = field('学校归属', `<span class="ch-master-readonly">${E(master ? owner.type === 'AGENT' ? agentById(owner.agentId)?.agentName || '代理商资料异常' : '公司直营' : '选择客户后带出')}</span>`);
    const agentPicker = '';
    if (!old) {
      const clients = M.customer.map((x, i) => [x, i]).filter(([x]) => C.customerAvailable(x) && x.type === '学校客户' && !!x.schoolId
        && (x.id === M.customer[Number(d.customer)]?.id || !C.accountFor(x.schoolId)));
      const contracts = M.contract.map((x, i) => [x, i]).filter(([x]) => !x.deleted && String(x.customer) === String(d.customer)
        && R.Contract.getContractState({ status: x.status || 'ACTIVE', startDate: x.start, endDate: x.end }, day()).code === 'ACTIVE'
        && (x.recordType !== 'SCHOOL_FILING' || d.ownershipType === 'AGENT' && x.schoolId === master?.id && x.agentId === d.ownershipAgentId));
      html = html.replace(/<select[^>]*data-field="customer"[\s\S]*?<\/select>/, nativeSelect('customer', clients.map(([x, i]) => [i, x.name]), d.customer).replace('<select ', '<select required '))
        .replace(/<select[^>]*data-field="contract"[\s\S]*?<\/select>/, nativeSelect('contract', contracts.map(([x, i]) => [i, x.name]), d.contract, d.customer === '').replace('<select ', '<select required '));
    }
    html = '<p class="tip ch-master-tip">选择学校客户后带出学校资料；修改学校资料请前往学校基础库。</p>' + ownership + agentPicker + html;
  }
  return html;
};
function assignMaster(d, master) {
  if (!master) return;
  Object.assign(d, { masterSchoolId: master.id, schoolId: master.id, name: master.name, credit: master.creditCode, address: master.detailAddress,
    stages: [...master.enabledStages], system: master.schoolSystem || '六三制', region: [master.province, master.city, master.district].join(' ') });
}
C.prepareEntity = (kind, d) => {
  if (kind === 'customer' && d.type === '学校客户') {
    const school = schoolById(d.schoolId);
    if (school) d.region = [school.province, school.city, school.district].join(' ');
  }
  if (kind === 'school') {
    assignMaster(d, schoolById(d.masterSchoolId));
    const owner = ownershipFor(schoolById(d.masterSchoolId)); d.ownershipType ||= owner.type; d.ownershipAgentId ??= owner.agentId;
    d.customerId = M.customer[Number(d.customer)]?.id; d.contractId = M.contract[Number(d.contract)]?.id;
  }
};
C.entityProblem = (kind, d, old) => {
  if (C.portalMode === 'AGENT') return '请通过代理商端对应模块维护本人学校资料';
  if (['regulatory', 'user'].includes(kind) && DB.agentUsers.some(x => !x.deleted && x.username?.toLowerCase() === d.username?.trim().toLowerCase())) return '用户名已被代理商内部账号占用';
  if (kind === 'customer') {
    if (d.type === '学校客户' && !d.schoolId) return '请选择关联学校';
    if (old && d.schoolId !== old.schoolId) return '关联学校创建后不可更换';
    if (old && C.customerUsed(old.id) && (d.type !== old.type || d.id !== old.id)) return '客户已被代理商或有效邀请引用，客户类型不可修改';
    if (d.type === '学校客户' && d.schoolId) {
      const school = schoolById(d.schoolId); if (!school || school.status !== '启用') return '关联的基础库学校不可用';
      if (customersForSchool(school.id).some(x => x !== old)) return '该学校已存在学校客户，请使用已有客户';
      if (!old) {
        if (hasSchoolOwnership(school)) return '该学校已有归属，请重新选择无归属的学校';
        if (!['DIRECT', 'AGENT'].includes(d.ownershipType)) return '请选择学校归属';
        if (d.ownershipType === 'AGENT') {
          const agent = agentById(d.ownershipAgentId);
          if (!agent || agent.deleted || !C.agentState(agent).canLogin || !accessFor(agent.id).canApplyRelationship) return '请选择当前可合作的代理商';
        }
      }
    }
  }
  if (kind === 'contract') {
    const client = M.customer[Number(d.customer)];
    if (d.recordType === 'SCHOOL_FILING') return '学校合同备案仅可查看';
    const owner = !old && contractSchoolAgent(d);
    if (!old && client?.type === '学校客户' && !customerOwner(client).fixed) return '请先确认学校客户归属，再添加合同';
    if (d.signingParty !== (owner ? 'AGENT' : 'COMPANY') || d.signingCustomerId !== client?.id || owner && d.signingAgentId !== owner.agentId) return '签约主体已变化，请重新选择所属客户';
    if ((!old || d.customer !== old.customer) && client?.type === '学校客户' && !C.customerAvailable(client)) return '学校客户已停用，不能新增合同';
    if (!old && client?.schoolId && schoolById(client.schoolId)?.status !== '启用') return '学校已停用，不能新增合同';
    if (client?.type === '代理商客户') {
      if (!window.ZxhRegions.valid(d.region, 3)) return '请选择合同生效省、市、区县';
    }
  }
  if (kind === 'school') {
    const school = schoolById(d.masterSchoolId), con = M.contract[Number(d.contract)];
    const usernameProblem = C.schoolUsernameProblem(d.username, old); if (usernameProblem) return usernameProblem;
    if (!school) return '请选择已关联学校的学校客户';
    if (old && d.masterSchoolId !== old.masterSchoolId) return '已开户学校主数据关联不可更换';
    if (old && (d.ownershipType && d.ownershipType !== ownershipFor(school).type || d.ownershipAgentId && d.ownershipAgentId !== (school.currentAgentId || ''))) return '学校已有归属，不能通过编辑账号变更渠道';
    if (!old) {
      const owner = ownershipFor(school);
      return openingProblem({ ...d, ownershipType: d.ownershipType || owner.type, ownershipAgentId: d.ownershipAgentId ?? owner.agentId,
        customerId: M.customer[Number(d.customer)]?.id, contractId: con?.id });
    }
  }
  return '';
};
C.afterEntity = (kind, entity) => {
  if (!['customer', 'contract', 'school'].includes(kind)) return;
  if (kind === 'customer') {
    entity.status ||= 'ENABLED';
    if (entity.schoolId) {
      const school = schoolById(entity.schoolId), owner = schoolOwner(school);
      entity.agentId = owner.agentId || ''; entity.channelType = owner.type === 'AGENT' ? 'AGENT' : owner.fixed ? 'DIRECT' : '';
      if (school) school.referenced = true;
    }
  }
  if (kind === 'contract') { entity.customerId = M.customer[Number(entity.customer)]?.id; entity.signingParty = 'COMPANY'; entity.signingCustomerId = entity.customerId; entity.permissionScopes ||= ['SCHOOL']; entity.status ||= 'ACTIVE'; DB.agents.filter(a => !a.deleted && a.contractId === entity.id).forEach(agent => C.logAgent(agent, '合同更新同步', `当前状态：${C.agentState(agent).label}`)); }
  if (kind === 'school') { const master = schoolById(entity.masterSchoolId); if (master) master.referenced = true; entity.customerId = M.customer[Number(entity.customer)]?.id; entity.contractId = M.contract[Number(entity.contract)]?.id; const index = M.school.indexOf(entity); SCH[index] = entity.name; REG[index] = entity.region; registerSchoolYears(); }
  logDemo('保存' + ({ customer: '客户', contract: '合同', school: '学校账号' })[kind], entity.name || entity.id, 'v0.20统一数据');
};
C.confirmEntity = (kind, d, old, commit) => {
  if (!old) return false;
  const agents = kind === 'contract' ? DB.agents.filter(a => !a.deleted && a.contractId === old.id) : kind === 'customer' ? DB.agents.filter(a => !a.deleted && a.customerId === old.id) : [];
  const fields = kind === 'contract' ? ['type', 'status'] : ['status'];
  const changed = fields.filter(key => {
    const fallback = key === 'status' ? kind === 'customer' ? 'ENABLED' : 'ACTIVE' : '';
    return (old[key] || fallback) !== (d[key] || fallback);
  });
  if (!agents.length || !changed.length) return false;
  U.confirm('确认关联账号影响', kv([['变更项', E(changed.map(k => ({ type: '合同类型', end: '到期日期', status: '状态' })[k]).join('、'))], ['关联代理商', E(agents.map(a => a.agentName).join('、'))]]) + '<p>保存后同步更新关联账号的合同信息及可用权限；合同期限不影响代理商登录。</p>', commit, () => { closeLayer(); if (kind === 'customer') B0.openEditor('customer', M.customer.indexOf(old)); else render(); });
  return true;
};

let schoolOpeningBusy = false;
let agentContractBusy = false;
let schoolCustomerBusy = false;
C.saveEntity = (kind, d, old, finish, showError) => {
  if (kind === 'customer' && !old && d.type === '学校客户') {
    if (schoolCustomerBusy) return true;
    schoolCustomerBusy = true;
    const draft = structuredClone(d);
    C.withLatest(() => {
      const problem = C.entityProblem('customer', draft, null);
      if (problem) return { ok: false, message: problem };
      const school = schoolById(draft.schoolId), owner = schoolOwner(school);
      const agentId = draft.ownershipType === 'AGENT' ? owner.fixed ? owner.agentId : draft.ownershipAgentId : '';
      const agent = agentId ? agentById(agentId) : null;
      const changedAt = stamp();
      if (!owner.fixed) Object.assign(school, { currentAgentId: agentId, currentAgent: agent?.agentName || '',
        channelRelation: agent ? '代理' : '公司直营', ownershipConfirmedAt: changedAt,
        ownershipConfirmedBy: '演示运营', ownershipSource: 'OPS_CUSTOMER_CREATE', updatedAt: changedAt });
      school.referenced = true;
      const next = { ...draft, id: window.ZxhCustomerNumbers.generate(),
        created: changedAt, by: '演示运营', status: 'ENABLED', agentId,
        channelType: agent ? 'AGENT' : 'DIRECT' };
      delete next.ownershipType; delete next.ownershipAgentId;
      M.customer.push(next);
      logDemo('保存客户', next.name, `学校归属：${agent?.agentName || '公司直营'}`);
      return { ok: true, customerId: next.id };
    }).then(result => {
      if (!result.ok) return showError(result.message);
      C.reloadSnapshot?.(); finish();
    }).catch(ex => showError(ex.message || '保存未完成，请重试')).finally(() => { schoolCustomerBusy = false; });
    return true;
  }
  if (kind === 'contract' && !old && contractSchoolAgent(d)) {
    if (agentContractBusy) return true;
    agentContractBusy = true;
    const draft = structuredClone(d);
    C.withLatest(() => {
      const customer = C.customerById(draft.signingCustomerId), school = schoolById(customer?.schoolId);
      if (!customer || !school || school.currentAgentId !== draft.signingAgentId) return { ok: false, message: '学校代理关系已变化，请重新选择所属客户' };
      const type = Object.entries(R.Contract.CONTRACT_TYPE_LABELS).find(([, label]) => label === draft.type)?.[0];
      const filing = saveFiling(draft.signingAgentId, { schoolId: school.id, code: draft.code, name: draft.name,
        type, startDate: draft.start, endDate: draft.end, amount: String(draft.amount), remark: draft.remark || '',
        notice: draft.notice, people: draft.people }, window.ZxhServiceSettings?.personalName || '演示运营');
      return { ok: true, id: filing.id };
    }).then(result => {
      if (!result.ok) return showError(result.message);
      C.reloadSnapshot?.(); finish();
    }).catch(ex => showError(ex.message || '保存未完成，请重试')).finally(() => { agentContractBusy = false; });
    return true;
  }
  if (kind !== 'school') return false;
  if (schoolOpeningBusy) return true;
  if (old) {
    schoolOpeningBusy = true;
    editSchoolAccount(d, old.id).then(result => {
      if (!result.ok) return showError(result.message);
      U.setDialog(null); finish();
    }).catch(ex => showError(ex.message || '保存未完成，请重试')).finally(() => { schoolOpeningBusy = false; });
    return true;
  }
  const snapshot = structuredClone(d);
  schoolOpeningBusy = true;
  openSchoolAccount(snapshot).then(result => {
    if (!result.ok) return showError(result.message);
    U.setDialog(null); finish();
  }).catch(ex => showError(ex.message || '开户未完成，请重试')).finally(() => { schoolOpeningBusy = false; });
  return true;
};

function decorateSchool() {
  if (state.active !== 'schoolUserUpdate' || ctx.kind !== 'school' || !ctx.draft) return;
  const frm = document.querySelector('.card>.frm'), d = ctx.draft; if (!frm || frm.dataset.channelMaster) return; frm.dataset.channelMaster = '1';
  const master = schoolById(d.masterSchoolId), fields = { name: master?.name, credit: master?.creditCode, address: master?.detailAddress };
  Object.entries(fields).forEach(([key, val]) => { const ctl = frm.querySelector(`[data-field="${key}"]`); if (!ctl) return; ctl.disabled = true; if (val != null) ctl.value = val; ctl.placeholder = '选择基础库学校后带出'; });
  const stage = frm.querySelector('[data-stage]')?.closest('.fr'); if (stage) { stage.querySelectorAll('[data-stage]').forEach(el => el.disabled = true); stage.querySelector('.school-stage-wrap')?.remove(); const span = document.createElement('span'); span.className = 'ch-master-readonly'; span.textContent = master?.enabledStages.join('、') || '选择学校后带出'; stage.querySelector('.ctl').append(span); }
  const system = frm.querySelector('[data-field="system"]'); if (system) { system.disabled = true; const row = system.closest('.fr'); row.querySelectorAll('[data-school-system]').forEach(el => el.disabled = true); row.querySelector('.school-system-options')?.remove(); const label = document.createElement('span'); label.className = 'ch-master-readonly'; label.textContent = master?.schoolSystem || (master ? '不适用' : '选择学校后带出'); system.after(label); }
  const region = frm.querySelector('.region-fields,.school-region-static')?.closest('.fr'); if (region) { region.querySelectorAll('select,input').forEach(el => el.disabled = true); if (!region.querySelector('.school-region-static')) { region.querySelector('.ctl').insertAdjacentHTML('afterbegin', `<span>${E(master ? schoolRegion(master) : '选择学校后带出')}</span>`); region.querySelectorAll('.region-fields').forEach(el => el.hidden = true); } }
  const picker = frm.querySelector('[data-field="customer"]')?.closest('.fr'); if (picker) { frm.prepend(picker); const tip = frm.querySelector('.ch-master-tip'); if (tip) picker.after(tip); }
  if (master) Object.assign(d, { stages: [...master.enabledStages], system: master.schoolSystem || '六三制' });
}
const oldRender = render;
render = function () { oldRender(); document.querySelector('.proto-tag')?.replaceChildren(document.createTextNode('原型 v0.20 · 本地演示')); decorateSchool(); };

window.addEventListener('change', ev => {
  const el = ev.target;
  if (el.dataset.field === 'schoolId' && ctx.kind === 'customer' && ctx.draft?.type === '学校客户') {
    ev.stopImmediatePropagation();
    const previousName = String(document.querySelector('.ch-customer-form [data-field="name"]')?.value ?? ctx.draft.name ?? '').trim();
    B0.read();
    const school = schoolById(el.value);
    ctx.draft.region = school ? [school.province, school.city, school.district].join(' ') : '';
    ctx.draft.ownershipType = '';
    ctx.draft.ownershipAgentId = '';
    if (!previousName || previousName === customerNameDefaults.get(ctx.draft)) ctx.draft.name = school?.name || '';
    customerNameDefaults.set(ctx.draft, school?.name || '');
    B0.refreshEditor(); return;
  }
  if (el.dataset.field === 'ownershipType' && ctx.kind === 'customer' && ctx.index === null && ctx.draft?.type === '学校客户') {
    ev.stopImmediatePropagation(); B0.read(); ctx.draft.ownershipAgentId = ''; B0.refreshEditor(); return;
  }
  if (el.dataset.field === 'customer' && ctx.kind === 'school' && ctx.index === null) {
    ev.stopImmediatePropagation(); B0.read(); const d = ctx.draft;
    const customer = M.customer[Number(el.value)], master = schoolById(customer?.schoolId);
    d.masterSchoolId = master?.id || ''; d.contract = '';
    assignMaster(d, master);
    const owner = ownershipFor(master); d.ownershipType = owner.type; d.ownershipAgentId = owner.agentId;
    render(); return;
  }
}, true);

// 代理商客户合同仅管理代理商端权限，其他客户合同沿用原权限表。
const oldList = renderList;
renderList = function (key, config) {
  const html = oldList(key, config); if (key !== 'contractAuth') return html;
  const con = M.contract[ctx.contract]; if (!con) return html;
  const box = document.createElement('div'); box.innerHTML = html; const tbody = box.querySelector('tbody');
  if (M.customer[Number(con.customer)]?.type === '代理商客户') tbody?.replaceChildren();
  const p = con.permissions?.AGENT, isOn = R.Contract.getAgentContractPermissions(con).enabled;
  tbody?.insertAdjacentHTML('beforeend', `<tr><td>代理商端</td><td>${E(p?.description || '代理商学校业务')}<small>${isOn ? '已授权' : '未授权'}</small></td><td>${E(p?.updatedBy || '—')}</td><td>${E(p?.updatedAt || '—')}</td><td class="op">${U.a('设置权限', 'agentPermission:edit')}${U.a('查看权限', 'agentPermission:view')}${U.a('编辑描述', 'agentPermission:description')}</td></tr>`);
  return box.innerHTML;
};
const agentContractPermissions = createAgentContractPermissions();
window.addEventListener('click', ev => {
  const el = ev.target.closest('[data-ch^="agentPermission:"]'); if (!el) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  try { agentContractPermissions.open(M.contract[ctx.contract], el.dataset.ch.split(':')[1]); }
  catch (ex) { error(ex.message); }
}, true);

C.showCustomer = id => {
  const d = C.customerById(id); if (!d) return toast('客户不存在'); U.setDialog({ kind: 'customerView' });
  U.open('客户详情', kv([['客户编号', E(d.id)], ['客户名称', E(d.name)], ['客户类型', E(d.type)], ['区域', E(d.region)], ['联系人', E(d.contact)], ['联系方式', E(d.phone)]]), [['关闭', 'close'], ['前往客户管理', 'gotoCustomers']]);
};
C.showContract = id => {
  const d = C.contractById(id); if (!d) return toast('合同不存在'); U.setDialog({ kind: 'contractView' });
  U.open('合同详情（只读）', kv([['合同编号', E(d.id)], ['合同名称', E(d.name)], ['所属客户', E(C.customerById(d.customerId)?.name || '—')], ['合同类型', R.Contract.CONTRACT_TYPE_LABELS[d.type]], ['权限范围', '智能考勤、控辍保学与德育管理平台'], ['生效区域', E(d.region)], ['有效期', d.startDate + ' 至 ' + d.endDate], ['合同状态', C.contractStateLabel(d)], ['代理商端授权', R.Contract.hasAgentContractPermission(d) ? '已授权' : '未授权']]), [['关闭', 'close']]);
};
render();

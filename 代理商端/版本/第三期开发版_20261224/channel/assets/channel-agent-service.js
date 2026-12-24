import { Channel as C, S, M, Rules as R, uid, stamp, day, schoolRegion } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import { contractDeletionProblem } from './channel-rules/contract-deletion.js';

// 两端共用集合；所有写入重新检查稳定ID、归属和合同权限。
const get = (list, id) => list.find(x => x.id === id && !x.deleted);
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const text = value => String(value ?? '').trim();
const dateValid = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
export const agentById = id => get(S.agents, id);
export const schoolById = id => get(S.schools, id);
export function customersForSchool(id) {
  if (!id) return [];
  const linkedIds = new Set();
  M.school.filter(x => !x.deleted && x.masterSchoolId === id).forEach(account => {
    const customerId = account.customerId || M.customer[Number(account.customer)]?.id;
    if (customerId) linkedIds.add(customerId);
  });
  M.contract.filter(x => !x.deleted && x.schoolId === id).forEach(contract => {
    const customerId = contract.customerId || M.customer[Number(contract.customer)]?.id;
    if (customerId) linkedIds.add(customerId);
  });
  S.filings.filter(x => !x.deleted && x.schoolId === id).forEach(filing => {
    if (filing.customerId) linkedIds.add(filing.customerId);
  });
  return M.customer.filter(x => !x.deleted && x.type === '学校客户' && (x.schoolId === id || linkedIds.has(x.id)));
}
export const customerForSchool = id => customersForSchool(id)[0] || null;
export const filingById = id => get(S.filings, id);
// 学校账号同时支持公司签约合同和代理备案合同；合同归属仍由各自原模块维护。
export const schoolContractById = id => {
  const raw = get(M.contract, id);
  return raw ? { ...raw, customerId: M.customer[Number(raw.customer)]?.id,
    type: ({ '付费': 'PAID', '试用': 'TRIAL', '赠送': 'GIFT' })[raw.type] || raw.type,
    startDate: raw.start, endDate: raw.end, status: raw.status || 'ACTIVE' } : null;
};
export function schoolContracts(agentId, schoolId, customerId) {
  return M.contract.map(x => schoolContractById(x.id)).filter(x => x && x.customerId === customerId
    && M.customer.find(c => c.id === customerId && !c.deleted)?.schoolId === schoolId
    && (x.recordType !== 'SCHOOL_FILING' || x.schoolId === schoolId && x.agentId === agentId));
}
export function accessFor(id) {
  const agent = agentById(id), contract = C.contractById(agent?.contractId);
  const access = R.Contract.getAgentContractAccess(contract, day());
  const state = agent ? C.agentState(agent) : { canLogin: false, label: '代理商不存在' };
  if (!state.canLogin) return Object.fromEntries(Object.entries(access).map(([key, value]) => [key, typeof value === 'boolean' ? false : state.label]));
  return access;
}
function actor(id, permission = 'canView') {
  const agent = agentById(id), access = accessFor(id);
  requireThat(agent && access.canView, access.reason || '当前代理商账号不可用');
  requireThat(access[permission], '当前公司合同未授权此功能，请联系运管人员');
  return agent;
}
function featureActor(id, feature) {
  const agent = actor(id);
  requireThat(R.Contract.getAgentContractPermissions(C.contractById(agent.contractId)).featureIds.includes(feature), '当前公司合同未授权此功能，请联系运管人员');
  return agent;
}
function ownedSchool(agent, schoolId, enabled = true) {
  const school = schoolById(schoolId);
  requireThat(school && school.currentAgentId === agent.id, '只能操作本代理已建立合作关系的学校');
  if (enabled) {
    requireThat(school.status === '启用', '学校已停用，不能新增或修改业务');
  }
  return school;
}
function ownRecord(list, agent, id) {
  const record = get(list, id);
  requireThat(record && record.agentId === agent.id, '记录不存在或不属于当前代理商');
  ownedSchool(agent, record.schoolId);
  return record;
}
const audit = (agent, action, detail, operator = agent.agentName) => { C.logAgent(agent, action, detail); agent.logs[0].operator = operator; C.persist?.(); };
function materialRules(files) {
  requireThat(Array.isArray(files), '证明材料格式无效');
  requireThat(files.length <= 5, '最多上传5个附件');
  requireThat(files.every(f => typeof f?.name === 'string' && /\.(pdf|jpe?g|png)$/i.test(f.name) && (!f.size || f.size <= 10 * 1024 * 1024)), '附件支持 JPG、PNG、PDF，单文件不超过10MB');
}
export function submitRelation(agentId, draft) {
  const agent = actor(agentId, 'canApplyRelationship'), school = schoolById(draft.schoolId);
  requireThat(school && !school.currentAgentId && !['直营', '公司直营', '代理'].includes(school.channelRelation), '学校已有渠道关系，不能重复申请');
  requireThat(!C.schoolRelationError(school, agent), C.schoolRelationError(school, agent));
  requireThat(!S.schoolRelationApplications.some(x => x.schoolId === school.id && x.agentId === agent.id && x.status === 'PENDING'), '该学校已有待审核的合作申请，请勿重复提交');
  requireThat(text(draft.contact).length > 0 && text(draft.contact).length <= 30, '请填写30字以内的客户负责人');
  requireThat(/^(1\d{10}|0\d{2,3}-?\d{7,8})$/.test(text(draft.phone)), '请输入正确的手机号或办公电话');
  requireThat(text(draft.note).length <= 200, '申请说明最多200字');
  materialRules(draft.materials || []);
  const app = { id: uid('school-relation'), schoolId: school.id, agentId: agent.id, schoolNameSnapshot: school.name,
    schoolSnapshot: structuredClone(school), contact: text(draft.contact), phone: text(draft.phone), note: text(draft.note), materials: structuredClone(draft.materials || []), status: 'PENDING', submittedAt: stamp(), reviewReason: '' };
  S.schoolRelationApplications.unshift(app); audit(agent, '提交学校合作申请', school.name);
  return app;
}
export function relationImpact(id) {
  const app = get(S.schoolRelationApplications, id), school = schoolById(app?.schoolId), agent = agentById(app?.agentId);
  if (!app || app.status !== 'PENDING') return '申请已处理或不存在，请刷新列表';
  if (school?.currentAgentId) return '学校已建立渠道关系，不能重复绑定，请驳回本次申请';
  const reason = C.schoolRelationError(school, agent);
  if (reason) return reason.replace('；可仅新建学校', '');
  if (!accessFor(agent.id).canApplyRelationship) return '申请代理商的公司合同已撤销学校合作申请权限';
  return '';
}
export function reviewRelation(id, mode, reason) {
  const app = get(S.schoolRelationApplications, id);
  requireThat(app?.status === 'PENDING', '申请已处理或不存在，请刷新列表');
  requireThat(['APPROVE', 'REJECT'].includes(mode), '请选择有效处理方式');
  requireThat(text(reason).length <= 200, '审核意见最多200字');
  if (mode === 'REJECT') requireThat(text(reason), '驳回原因必填');
  if (mode === 'APPROVE') {
    const block = relationImpact(id); requireThat(!block, block);
    const school = schoolById(app.schoolId), agent = agentById(app.agentId);
    requireThat(text(app.contact).length > 0 && text(app.contact).length <= 30, '申请缺少有效客户负责人，请申请人重新提交');
    requireThat(/^(1\d{10}|0\d{2,3}-?\d{7,8})$/.test(text(app.phone)), '申请缺少有效联系方式，请申请人重新提交');
    requireThat(!customersForSchool(school.id).length, '该学校已存在学校客户，请先核对学校归属');
    Object.assign(school, { currentAgentId: agent.id, currentAgent: agent.agentName, channelRelation: '代理', referenced: true, updatedAt: stamp() });
    M.customer.push({ id: window.ZxhCustomerNumbers.generate(), name: school.name, contact: text(app.contact), phone: text(app.phone), status: 'ENABLED',
      type: '学校客户', schoolId: school.id, agentId: agent.id, channelType: 'AGENT', region: schoolRegion(school).replaceAll('·', ' '), sub: false, created: stamp() });
  }
  if (mode === 'APPROVE') closeOtherRelations(app.schoolId, app.id);
  Object.assign(app, { status: mode === 'APPROVE' ? 'APPROVED' : 'REJECTED', reviewReason: text(reason), reviewedAt: stamp(), reviewedBy: '演示运营' });
  const agent = agentById(app.agentId);
  if (agent && mode === 'APPROVE') {
    C.recordAgentChange(agent, '学校关系建立', null, { school: schoolById(app.schoolId), source: '已有学校合作申请审核通过', applicationId: app.id });
    C.persist?.();
  }
  else if (agent) audit(agent, '学校合作申请驳回', `${schoolById(app.schoolId)?.name || app.schoolNameSnapshot}；${text(reason)}`, '演示运营');
  else { logDemo('学校合作申请审核', app.id, mode); C.persist?.(); }
  return app;
}
export function closeOtherRelations(schoolId, approvedId = '') {
  S.schoolRelationApplications.filter(x => x.schoolId === schoolId && x.id !== approvedId && x.status === 'PENDING').forEach(app => {
    Object.assign(app, { status: 'INVALIDATED', reviewReason: '学校已建立其他渠道关系，本申请自动结束', reviewedAt: stamp(), reviewedBy: '系统' });
    const agent = agentById(app.agentId);
    if (agent) audit(agent, '学校合作申请自动结束', `${schoolById(schoolId)?.name || app.schoolNameSnapshot}；${app.reviewReason}`, '系统');
  });
}
export function withdrawRequest(agentId, kind, id) {
  const agent = featureActor(agentId, 'SCHOOL_APPLICATION_WITHDRAW'), entry = kind === 'entry';
  requireThat(['entry', 'relation'].includes(kind), '申请类型无效');
  const app = get(entry ? S.schoolApplications : S.schoolRelationApplications, id);
  requireThat(app?.agentId === agent.id, '只能撤回本代理的申请');
  requireThat(app.status === (entry ? '待审核' : 'PENDING'), '申请已处理或已撤回，不能再次撤回');
  Object.assign(app, { status: entry ? '已撤回' : 'WITHDRAWN', reviewReason: '申请代理商主动撤回', reviewedAt: stamp(), reviewedBy: agent.agentName });
  audit(agent, '撤回学校申请', app.name || app.schoolNameSnapshot || schoolById(app.schoolId)?.name);
  return app;
}
export function applicationCustomerProblem(app) {
  if (!text(app?.contact) || text(app.contact).length > 30) return '申请缺少有效客户负责人，请申请人重新提交';
  if (!/^(1\d{10}|0\d{2,3}-?\d{7,8})$/.test(text(app?.phone))) return '申请缺少有效联系方式，请申请人重新提交';
  return '';
}
export function createEntryCustomer(school, agent, app) {
  requireThat(!applicationCustomerProblem(app), applicationCustomerProblem(app));
  requireThat(school?.currentAgentId === agent?.id, '学校当前代理关系与申请不一致');
  requireThat(!customersForSchool(school.id).length, '该学校已存在学校客户，请使用已有客户');
  const customer = { id: window.ZxhCustomerNumbers.generate(), name: school.name, type: '学校客户',
    schoolId: school.id, agentId: agent.id, channelType: 'AGENT', status: 'ENABLED',
    contact: text(app.contact), phone: text(app.phone), region: schoolRegion(school).replaceAll('·', ' '),
    sub: false, created: stamp(), sourceApplicationId: app.id };
  M.customer.push(customer);
  Object.assign(app, { customerId: customer.id, customerCreatedAt: customer.created });
  return customer;
}
export function submitEntry(agentId, draft) {
  const agent = actor(agentId, 'canApplyEntry');
  requireThat(text(draft.contact).length > 0 && text(draft.contact).length <= 30, '请填写30字以内的客户负责人');
  requireThat(/^(1\d{10}|0\d{2,3}-?\d{7,8})$/.test(text(draft.phone)), '请输入正确的手机号或办公电话');
  const next = { ...structuredClone(R.School.EMPTY_SCHOOL_DRAFT), ...structuredClone(draft), id: uid('school-entry'), status: '启用', currentAgentId: '', channelRelation: '未建立' };
  const errors = C.validateSchool(next, null);
  requireThat(!Object.keys(errors).length, Object.values(errors).join('；'));
  requireThat(!S.schoolApplications.some(x => x.status === '待审核' && (x.creditCode === next.creditCode || x.name.trim() === next.name.trim() && x.district === next.district)), '该学校已有待审核入库申请，请等待运管处理');
  materialRules(draft.materials || []);
  Object.assign(next, { agentId: agent.id, agent: agent.agentName, applicantAgentId: agent.id, source: '代理申请', status: '待审核', submittedAt: stamp(), reviewReason: '', materials: structuredClone(draft.materials || []), contact: text(draft.contact), phone: text(draft.phone) });
  S.schoolApplications.unshift(next); audit(agent, '提交学校入库申请', next.name);
  return next;
}
export function saveCustomer(agentId, draft) {
  const agent = featureActor(agentId, 'SCHOOL_CUSTOMER_UPDATE');
  const old = draft.id ? ownRecord(M.customer, agent, draft.id) : null;
  const school = ownedSchool(agent, draft.schoolId);
  requireThat(!old || old.schoolId === school.id, '客户关联学校不可更换');
  requireThat(!customersForSchool(school.id).some(x => x !== old), '该学校已存在学校客户，请使用已有客户');
  requireThat(text(draft.name).length >= 2 && text(draft.name).length <= 30, '客户名称须为2–30字');
  requireThat(text(draft.contact).length > 0 && text(draft.contact).length <= 30, '请填写30字以内的客户负责人');
  requireThat(/^(1\d{10}|0\d{2,3}-?\d{7,8})$/.test(text(draft.phone)), '请输入正确的手机号或办公电话');
  const next = { id: old?.id || window.ZxhCustomerNumbers.generate(), name: text(draft.name), contact: text(draft.contact), phone: text(draft.phone), status: old?.status || 'ENABLED',
    type: '学校客户', schoolId: school.id, agentId: agent.id, channelType: 'AGENT', region: schoolRegion(school).replaceAll('·', ' '), sub: false, created: old?.created || stamp() };
  if (old) Object.assign(old, next); else M.customer.push(next);
  school.referenced = true; audit(agent, old ? '修改学校客户' : '新增学校客户', school.name);
  return old || next;
}
export function removeSchoolCustomer(agentId, schoolId) {
  const agent = featureActor(agentId, 'SCHOOL_CUSTOMER_DELETE'), school = ownedSchool(agent, schoolId, false);
  const customers = customersForSchool(schoolId), ids = new Set(customers.map(x => x.id));
  requireThat(customers.every(x => x.agentId === agent.id), '学校客户归属已变化，请刷新后操作');
  const linked = x => x.schoolId === schoolId || ids.has(x.customerId) || ids.has(M.customer[Number(x.customer)]?.id);
  requireThat(!M.school.some(x => !x.deleted && (x.masterSchoolId === schoolId || ids.has(x.customerId) || ids.has(M.customer[Number(x.customer)]?.id))), '学校已有账号，暂不可删除客户');
  requireThat(!M.contract.some(x => !x.deleted && linked(x)) && !S.filings.some(x => !x.deleted && linked(x)), '学校客户已关联合同，暂不可删除');
  requireThat(!customers.some(x => C.customerUsed(x.id)), '客户已被其他业务引用，暂不可删除');
  customers.forEach(x => { x.deleted = true; x.updatedAt = stamp(); });
  Object.assign(school, { currentAgentId: '', currentAgent: '', channelRelation: '未建立', updatedAt: stamp() });
  delete school.ownershipConfirmedAt; delete school.ownershipConfirmedBy; delete school.ownershipSource;
  audit(agent, '删除学校客户并解除合作', school.name);
  return { id: schoolId };
}
function filingCompatibility(filing) {
  const customer = C.customerById(filing.customerId), old = M.contract.find(x => x.id === filing.id);
  const next = { id: filing.id, code: filing.code, recordType: 'SCHOOL_FILING', name: filing.name, type: R.Contract.CONTRACT_TYPE_LABELS[filing.type],
    customer: M.customer.indexOf(customer), customerId: filing.customerId, region: customer?.region || '', scope: true,
    start: filing.startDate, end: filing.endDate, amount: filing.amount, created: filing.filedAt,
    notice: filing.notice ?? old?.notice ?? '还剩1个月', people: structuredClone(filing.people ?? old?.people ?? []),
    permissions: structuredClone(filing.permissions || old?.permissions || {}),
    schoolId: filing.schoolId, agentId: filing.agentId, status: filing.status, deleted: !!filing.deleted };
  if (old) Object.assign(old, next); else M.contract.push(next);
}
export function saveFiling(agentId, draft, operator = '') {
  const opsEdit = C.portalMode === 'OPS' && !!operator;
  const agent = opsEdit ? S.agents.find(x => x.id === agentId && !x.deleted) : featureActor(agentId, draft.id ? 'SCHOOL_CONTRACT_UPDATE' : 'SCHOOL_CONTRACT_CREATE');
  requireThat(!!agent, '代理商资料不存在');
  const old = draft.id ? (opsEdit ? S.filings.find(x => x.id === draft.id && !x.deleted && x.agentId === agentId) : ownRecord(S.filings, agent, draft.id)) : null;
  const school = opsEdit ? S.schools.find(x => x.id === draft.schoolId && !x.deleted && x.currentAgentId === agentId) : ownedSchool(agent, draft.schoolId);
  requireThat(!!school, '学校已不属于该代理商');
  if (draft.id) requireThat(!!old && old.status !== 'VOID', '作废合同不可编辑');
  const customer = customerForSchool(school.id);
  requireThat(C.customerAvailable(customer) && customer.agentId === agent.id, '请先完善该学校的客户资料');
  requireThat(!old || old.schoolId === school.id && old.customerId === customer.id, '备案合同关联学校和客户不可更换');
  requireThat(text(draft.name).length >= 2 && text(draft.name).length <= 100, '合同名称须为2–100字');
  requireThat(['PAID', 'TRIAL', 'GIFT'].includes(draft.type), '请选择合同类型');
  requireThat(dateValid(draft.startDate) && dateValid(draft.endDate) && draft.startDate <= draft.endDate, '请选择正确的合同起止日期');
  requireThat(/^\d{1,8}(\.\d{1,2})?$/.test(String(draft.amount)), '合同金额须为0至99999999.99万元，最多两位小数');
  requireThat(text(draft.remark).length <= 200, '备注最多200字');
  const remindersProvided = 'notice' in draft || 'people' in draft;
  if (remindersProvided) {
    requireThat(Array.from({ length: 6 }, (_, i) => `还剩${i + 1}个月`).includes(draft.notice), '请选择合同到期提醒时间');
    requireThat(Array.isArray(draft.people) && draft.people.length >= 1 && draft.people.length <= 3, '请填写1至3组预警接收人');
    requireThat(draft.people.every(person => text(person.name).length >= 1 && text(person.name).length <= 15 && /^1\d{10}$/.test(text(person.phone))), '请填写15字以内的销售跟进人及正确的提醒手机号');
  }
  if (old && M.school.some(x => !x.deleted && x.contractId === old.id)) requireThat(old.startDate === draft.startDate, '已关联学校账号，合同开始日期不可修改');
  const next = { id: old?.id || uid('filing'), code: old ? old.code || old.id : window.ZxhContractNumbers.generate(), name: text(draft.name), schoolId: school.id, customerId: customer.id, agentId: agent.id,
    type: draft.type, startDate: draft.startDate, endDate: draft.endDate, amount: String(draft.amount), status: old?.status || 'ACTIVE', remark: text(draft.remark),
    attachments: structuredClone(old?.attachments || []), filedAt: old?.filedAt || stamp(), updatedAt: stamp(),
    ...(remindersProvided ? { notice: draft.notice, people: structuredClone(draft.people).map(person => ({ name: text(person.name), phone: text(person.phone) })) }
      : old && ('notice' in old || 'people' in old) ? { notice: old.notice, people: structuredClone(old.people || []) } : {}) };
  if (old) Object.assign(old, next); else S.filings.push(next);
  filingCompatibility(old || next); school.referenced = true; audit(agent, old ? '更新学校合同备案' : '新增学校合同备案', `${school.name}；${next.code}`, operator || agent.agentName);
  return old || next;
}
export function removeFiling(agentId, id, operator = '') {
  const ops = C.portalMode === 'OPS' && !!operator;
  if (ops) requireThat(window.ZxhFeatureAccess.canPage('contractManagement'), '当前账号无权删除合同');
  const agent = ops ? S.agents.find(x => x.id === agentId) : featureActor(agentId, 'SCHOOL_CONTRACT_DELETE');
  const filing = S.filings.find(x => x.id === id && !x.deleted && x.agentId === agentId);
  requireThat(!!filing, '合同不存在或已删除');
  // 按原签约代理确认数据范围；学校当前渠道、启停及合同期限不决定能否删除。
  const problem = contractDeletionProblem(filing, M.contract, [...M.school, ...M.regulatory, ...S.agents]);
  requireThat(!problem, problem);
  filing.deleted = true; filing.updatedAt = stamp(); filingCompatibility(filing);
  if (agent) audit(agent, '删除学校合同备案', filing.code, operator || agent.agentName);
  else logDemo('删除学校合同备案', filing.code || filing.id, '删除已保存');
  return filing;
}
export function saveAccount(agentId, draft) {
  const agent = featureActor(agentId, draft.id ? 'SCHOOL_ACCOUNT_UPDATE' : 'SCHOOL_ACCOUNT_CREATE'), old = draft.id ? get(M.school, draft.id) : null;
  requireThat(!draft.id || old, '学校账号不存在或已删除');
  const school = ownedSchool(agent, draft.schoolId), customer = customerForSchool(school.id), filing = schoolContractById(draft.contractId);
  requireThat(!old || old.masterSchoolId === school.id, '开户后不能更换学校');
  requireThat(!C.accountFor(school.id) || C.accountFor(school.id) === old, '该学校已有账号，不能重复开户');
  requireThat(C.customerAvailable(customer) && customer.agentId === agent.id, '请先完善该学校的客户资料');
  requireThat(filing && schoolContracts(agent.id, school.id, customer.id).some(x => x.id === filing.id), '请选择本校公司签约合同或代理备案合同');
  if (!old) {
    requireThat(R.Contract.getContractState(filing, day()).code === 'ACTIVE', '请选择当前有效的学校合同');
    requireThat(window.ZxhRegions.allows(M.contract.find(x => x.id === filing.id), schoolRegion(school).replaceAll('·', ' ')), '学校区域超出关联合同生效范围');
  }
  requireThat(!old || old.contractId === filing.id, '开户后关联合同不可更换');
  requireThat(!old || old.username === text(draft.username), '开户后用户名不可修改');
  requireThat(text(draft.username).length > 0, '请填写学校用户名');
  requireThat(text(draft.username).length <= 15, '学校用户名最多15个字');
  requireThat(!C.schoolUsernameProblem(draft.username, old), C.schoolUsernameProblem(draft.username, old));
  requireThat(['省属', '市直', '区县'].includes(draft.educationLevel), '请选择归属教育局层级');
  requireThat(!old || old.educationLevel === draft.educationLevel, '已开户学校归属教育局层级不可修改');
  requireThat(text(draft.contact).length > 0 && text(draft.contact).length <= 15, '请填写15字以内的联系人');
  requireThat(/^1\d{10}$/.test(text(draft.phone)), '请输入11位手机号');
  requireThat(Array.isArray(draft.reviews) && draft.reviews.length === 3 && draft.reviews.every(x => ['是', '否'].includes(x)), '请补全审核配置');
  if (!old) {
    requireThat(window.ZxhBase.passwordValid(draft.password), '密码长度6–20位，数字、英文、特殊字符至少包含2种');
    requireThat(draft.password === draft.confirmPassword, '两次密码不一致');
  }
  const next = { id: old?.id || window.ZxhSchoolNumbers.generate(), masterSchoolId: school.id, schoolId: school.id, agentId: agent.id,
    customerId: customer.id, contractId: filing.id, customer: M.customer.indexOf(customer), contract: M.contract.findIndex(x => x.id === filing.id),
    name: school.name, username: text(draft.username), region: schoolRegion(school).replaceAll('·', ' '), credit: school.creditCode, address: school.detailAddress,
    stages: [...school.enabledStages], system: school.schoolSystem || '六三制', educationLevel: draft.educationLevel, contact: text(draft.contact), phone: text(draft.phone),
    reviews: [...draft.reviews], logo: draft.logo || null, created: old?.created || stamp(), grades: old?.grades || [], deleted: false };
  window.ZxhBase.updateGrades(next, next.stages, next.system);
  if (old) Object.assign(old, next); else M.school.push(next);
  C.afterEntity?.('school', old || next); school.referenced = true;
  audit(agent, old ? '修改学校账号' : '开通学校账号', `${school.name}；${next.username}`);
  return old || next;
}
export function accountOwned(agentId, accountId) {
  const agent = actor(agentId), account = get(M.school, accountId);
  requireThat(account, '学校账号不存在或已删除'); ownedSchool(agent, account.masterSchoolId, false);
  return account;
}
export function removeAccount(agentId, id) {
  const agent = featureActor(agentId, 'SCHOOL_ACCOUNT_DELETE'), account = accountOwned(agentId, id);
  // 与运管端一致：删除账号，不删除学校主数据及历史记录。
  account.deleted = true; audit(agent, '删除学校账号', `${account.name}；学校主数据和历史记录保留`);
}
export function resetAccountPassword(agentId, id, password, confirmPassword) {
  const agent = featureActor(agentId, 'SCHOOL_ACCOUNT_PASSWORD'), account = accountOwned(agentId, id);
  requireThat(window.ZxhBase.passwordValid(password), '密码长度6–20位，数字、英文、特殊字符至少包含2种');
  requireThat(password === confirmPassword, '两次密码不一致');
  account.passwordResetAt = stamp(); audit(agent, '重置学校账号密码', account.username + '；本地演示，不记录密码');
}
export function activityAccess(agentId, index) {
  const agent = actor(agentId, 'canConfigureActivities'), account = M.school[index];
  requireThat(account && !account.deleted, '学校账号不存在或已删除');
  ownedSchool(agent, account.masterSchoolId);
  const block = C.accountBlock(account); requireThat(!block, block);
  return true;
}
export const API = { accessFor, agentById, schoolById, customerForSchool, filingById, schoolContractById, schoolContracts, submitRelation, relationImpact, reviewRelation, submitEntry,
  saveCustomer, saveFiling, removeFiling, saveAccount, accountOwned, removeAccount, resetAccountPassword, activityAccess };
C.portal = API;

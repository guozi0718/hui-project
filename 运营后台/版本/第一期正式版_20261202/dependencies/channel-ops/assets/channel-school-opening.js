import { Channel as C, S, M, Rules as R, uid, stamp, day } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import { accessFor, closeOtherRelations, schoolContracts } from './channel-agent-service.js?v=20261123-contract-pages-permissions';

const schoolById = id => S.schools.find(x => x.id === id && !x.deleted);
const fail = message => { throw new Error(message); };
// 旧客户建档曾提前写入“公司直营”；未开户、未正式确认归属时允许在本次开户确定渠道。
export function ownershipFor(school) {
  if (!school) return { fixed: false, type: 'DIRECT', agentId: '' };
  if (school.currentAgentId) return { fixed: true, type: 'AGENT', agentId: school.currentAgentId };
  return { fixed: !!school.ownershipConfirmedAt || M.school.some(x => x.masterSchoolId === school.id)
    || school.channelRelation === '代理', type: 'DIRECT', agentId: '' };
}
export function openingProblem(d) {
  if (C.portalMode === 'AGENT' || window.ZxhFeatureAccess?.canPage?.('schoolManagement') === false) return '只有运管端有权代办学校开户';
  const school = schoolById(d.masterSchoolId);
  if (!school) return '请选择学校基础库中的学校';
  if (school.status !== '启用') return '学校已停用，不能新增账号';
  if (C.accountFor(school.id)) return '该学校已有账号，不能重复开户';
  const usernameProblem = C.schoolUsernameProblem(d.username); if (usernameProblem) return usernameProblem;
  if (!['DIRECT', 'AGENT'].includes(d.ownershipType)) return '请选择学校归属';
  const owner = ownershipFor(school), agentId = d.ownershipType === 'AGENT' ? d.ownershipAgentId : '';
  if (owner.fixed && (owner.type !== d.ownershipType || owner.agentId !== agentId)) return '学校已有归属，不能通过开户变更渠道';
  if (school.channelRelation === '代理' && !school.currentAgentId) return '学校代理关系异常，请先核对学校归属';
  const customer = M.customer.find(x => x.id === d.customerId && !x.deleted);
  const con = M.contract.find(x => x.id === d.contractId && !x.deleted);
  if (!C.customerAvailable(customer)) return '请先在客户管理建立有效的学校客户资料';
  if (customer.type === '代理商客户') return '学校账号不能关联代理商公司客户';
  if (customer.schoolId && customer.schoolId !== school.id) return '所选客户不属于该学校';
  if (!con || M.customer[Number(con.customer)]?.id !== customer.id || con.customerId && con.customerId !== customer.id) return '请选择所属客户名下的学校合同';
  if (R.Contract.getContractState({ status: con.status || 'ACTIVE', startDate: con.start, endDate: con.end }, day()).code !== 'ACTIVE') return '学校合同当前无效，请先在对应合同模块维护有效期';
  const region = [school.province, school.city, school.district].join(' ');
  if (!window.ZxhRegions.allows(con, region)) return '学校区域超出关联合同生效范围';
  if (agentId || d.ownershipType === 'AGENT') {
    const agent = S.agents.find(x => x.id === agentId && !x.deleted), access = accessFor(agentId);
    if (!agent || !C.agentState(agent).canLogin) return '请选择当前可用的代理商';
    if (!access.canOpenAccounts || !school.currentAgentId && !access.canApplyRelationship) return '代理商公司合同未授权学校开户或合作关系功能';
    if (customer.type !== '学校客户' || customer.schoolId !== school.id) return '代理学校开户必须关联本校学校客户';
    if (customer.agentId && customer.agentId !== agentId) return '学校客户已属于其他代理商';
    if (!schoolContracts(agentId, school.id, customer.id).some(x => x.id === con.id)) return '请选择该校有效的公司签约合同或代理商备案合同';
  } else {
    if (customer.agentId) return '学校客户已属于代理商，不能按直营开户';
    if (con.recordType === 'SCHOOL_FILING') return '直营学校不能使用代理商备案合同';
  }
  return '';
}
// 保存后的唯一写入入口：在同源锁内重读、复核，再一次写入归属和账号。
export async function openSchoolAccount(draft) {
  const d = structuredClone(draft);
  return C.withLatest(() => {
    const problem = openingProblem(d); if (problem) return { ok: false, message: problem };
    const school = schoolById(d.masterSchoolId), customer = C.customerById(d.customerId), con = M.contract.find(x => x.id === d.contractId);
    const agent = d.ownershipType === 'AGENT' ? S.agents.find(x => x.id === d.ownershipAgentId && !x.deleted) : null;
    if (!String(d.username || '').trim() || String(d.username).trim().length > 15) fail('学校用户名必填，最多15个字');
    if (!window.ZxhBase.passwordValid(d.password) || d.password !== d.password2) fail('请填写有效且一致的开户密码');
    if (!String(d.contact || '').trim() || String(d.contact).length > 15 || !/^1\d{10}$/.test(d.phone || '')) fail('请填写有效的联系人和手机号');
    if (!['省属', '市直', '区县'].includes(d.educationLevel)) fail('请选择归属教育局层级');
    if (!Array.isArray(d.reviews) || d.reviews.length !== 3 || !d.reviews.every(x => ['是', '否'].includes(x))) fail('请补全审核配置');
    const wasBound = !!school.currentAgentId;
    Object.assign(school, { currentAgentId: agent?.id || '', currentAgent: agent?.agentName || '', channelRelation: agent ? '代理' : '公司直营',
      ownershipConfirmedAt: stamp(), ownershipConfirmedBy: '演示运营', ownershipSource: 'OPS_SCHOOL_OPENING', referenced: true, updatedAt: stamp() });
    if (customer.type === '学校客户') Object.assign(customer, { agentId: agent?.id || '', channelType: agent ? 'AGENT' : 'DIRECT' });
    // 明确完成已有真实申请，不伪造申请；其余竞争申请沿用自动结束规则。
    S.schoolRelationApplications.filter(x => x.schoolId === school.id && x.status === 'PENDING' && x.agentId === agent?.id).forEach(app => {
      Object.assign(app, { status: 'APPROVED', reviewReason: '运管代办学校开户时确认合作关系', reviewedAt: stamp(), reviewedBy: '演示运营', reviewSource: 'OPS_SCHOOL_OPENING' });
    });
    closeOtherRelations(school.id);
    const next = { id: window.ZxhSchoolNumbers.generate(), masterSchoolId: school.id, schoolId: school.id, agentId: agent?.id || '',
      customerId: customer.id, contractId: con.id, customer: M.customer.indexOf(customer), contract: M.contract.indexOf(con),
      name: school.name, username: String(d.username).trim(), region: [school.province, school.city, school.district].join(' '),
      credit: school.creditCode, address: school.detailAddress, stages: [...school.enabledStages], system: school.schoolSystem || '六三制',
      educationLevel: d.educationLevel, contact: String(d.contact).trim(), phone: d.phone, reviews: [...d.reviews], logo: d.logo || null,
      supervisor: d.supervisor || '暂无监管单位', grades: [], deleted: false, created: stamp(), by: '演示运营', openingSource: 'OPS_ON_BEHALF' };
    window.ZxhBase.updateGrades(next, next.stages, next.system);
    M.school.push(next);
    C.afterEntity?.('school', next);
    if (agent) C.logAgent(agent, '运管代办学校开户', `${school.name}；${wasBound ? '沿用已有合作关系' : '同时建立合作关系'}；学校账号：${next.username}；合同：${con.name}`);
    else logDemo('运管开通直营学校账号', school.name, next.username);
    return { ok: true, accountId: next.id };
  });
}
export async function editSchoolAccount(draft, accountId) {
  const d = structuredClone(draft);
  return C.withLatest(() => {
    const old = M.school.find(x => x.id === accountId && !x.deleted), index = M.school.indexOf(old);
    if (C.portalMode === 'AGENT' || window.ZxhFeatureAccess?.canPage?.('schoolManagement') === false
      || window.ZxhDataAccess?.canSchool?.(index) === false) fail('当前无权编辑学校账号');
    if (!old) fail('学校账号不存在或已删除');
    if (['masterSchoolId', 'customerId', 'contractId', 'educationLevel', 'username'].some(key => String(old[key] || '') !== String(d[key] || ''))) fail('开户后学校、客户、合同、教育局层级和用户名不可修改');
    const problem = C.schoolUsernameProblem(d.username, old); if (problem) fail(problem);
    if (!String(d.contact || '').trim() || String(d.contact).length > 15 || !/^1\d{10}$/.test(d.phone || '')) fail('请填写有效的联系人和手机号');
    if (!Array.isArray(d.reviews) || d.reviews.length !== 3 || !d.reviews.every(x => ['是', '否'].includes(x))) fail('请补全审核配置');
    Object.assign(old, { contact: String(d.contact).trim(), phone: d.phone, reviews: [...d.reviews], logo: d.logo || null });
    C.afterEntity?.('school', old);
    return { ok: true, accountId: old.id };
  });
}

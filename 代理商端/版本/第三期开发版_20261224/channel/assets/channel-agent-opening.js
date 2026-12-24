import { Channel as C, S, M, Rules as R, uid, stamp, day } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import './channel-persistence.js?v=20261123-customer-owner-filter-r2';
import { priceConflicts } from './channel-rules/continuity.js?v=20261123-customer-owner-filter-r2';

const record = (type, id) => S[type].find(item => item.id === id);
const failed = message => ({ ok: false, message });
const checked = errors => Object.keys(errors).length ? { ok: false, errors } : null;
const usedUsername = username => [...M.school, ...M.regulatory, ...M.user, ...S.agentUsers]
  .some(item => !item.deleted && item.username?.trim().toLowerCase() === username?.trim().toLowerCase());
function audit(application, result, opinion) {
  S.audits.unshift({ id: uid('audit'), applicationId: application.id, agentName: application.agentName,
    result, opinion, operator: '演示运营', operatedAt: stamp() });
}
function endOldRequests(customerId, agent, approvedId) {
  S.applications.filter(item => item.customerId === customerId && item.status === 'PENDING').forEach(item => {
    item.status = item.id === approvedId ? 'APPROVED' : 'CUSTOMER_OPENED';
    item.agentId = agent.id; item.reviewedAt = stamp();
    item.reviewOpinion = item.id === approvedId ? '审核通过并开户' : '该客户已由运管开户，原申请自动结束';
    audit(item, item.id === approvedId ? '通过' : '客户已开户', item.reviewOpinion);
  });
  S.invitations.filter(item => item.customerId === customerId && ['PENDING', 'SUBMITTED'].includes(item.status)).forEach(item => {
    Object.assign(item, { status: item.applicationId === approvedId && approvedId ? 'APPROVED' : 'INVALIDATED',
      agentId: agent.id, closedAt: stamp(), closedReason: '客户已开户，原邀请不能再次提交' });
  });
}
export function openAgent(draft, applicationId = '') {
  const submitted = structuredClone(draft);
  return C.withLatest(() => {
    const app = applicationId ? record('applications', applicationId) : null;
    if (applicationId && app?.status !== 'PENDING') return failed(app?.status === 'CUSTOMER_OPENED' || app?.status === 'APPROVED' ? '该客户已开户，申请不能重复审核' : '申请已处理或不存在，请刷新待审核列表');
    const d = app ? { ...submitted, customerId: app.customerId, username: app.username } : submitted;
    const errors = C.validateOpening(d, applicationId);
    if (checked(errors)) return checked(errors);
    const level = record('levels', d.levelId);
    const conflicts = priceConflicts(S.products, [level], []);
    if (conflicts.length) return { ok: false, errors: { levelId: '该等级产品价格待调整，请先调整等级策略或选择其他等级：' + conflicts.join('；') } };
    const agent = R.Agent.buildAgentFromOpening(d, level, app ? '邀请入驻' : '公司新增', stamp());
    agent.id = uid('agent'); agent.logs = []; C.applyLevel(agent, level); S.agents.push(agent);
    level.authorizedProductIds.forEach(id => { const product = record('products', id); if (product) product.referenced = true; });
    const invitationIds = S.invitations.filter(item => item.customerId === d.customerId && ['PENDING', 'SUBMITTED'].includes(item.status)).map(item => item.id);
    const applicationIds = S.applications.filter(item => item.customerId === d.customerId && item.status === 'PENDING').map(item => item.id);
    endOldRequests(d.customerId, agent, applicationId);
    C.recordAgentChange(agent, app ? '审核通过并开户' : '公司新增并开户', null, { applicationId, invitationIds, applicationIds });
    return { ok: true, agentId: agent.id };
  });
}
export function createInvitation(draft) {
  const d = structuredClone(draft);
  return C.withLatest(() => {
    const errors = R.Agent.validateInvitation(d, C.activeInvitations(), C.customers(), S.agents);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.expiresAt) || d.expiresAt < day()) errors.expiresAt = '请选择有效的邀请链接日期';
    if (d.suggestedLevelId && record('levels', d.suggestedLevelId)?.status !== 'ENABLED') errors.suggestedLevelId = '请选择启用的建议等级，或留空';
    if (checked(errors)) return checked(errors);
    const inv = { customerId: d.customerId, contactName: d.contactName.trim(), phone: d.phone, suggestedLevelId: d.suggestedLevelId || '',
      expiresAt: d.expiresAt, id: uid('invite'), status: 'PENDING', createdAt: stamp(), applicationId: '' };
    S.invitations.unshift(inv); logDemo('生成邀请', C.customerById(d.customerId).name, inv.id);
    return { ok: true, invitationId: inv.id };
  });
}
export function submitApplication(invitationId, draft) {
  const d = structuredClone(draft);
  return C.withLatest(() => {
    const inv = C.activeInvitations().find(item => item.id === invitationId);
    if (!inv || inv.status !== 'PENDING') return failed('邀请已失效、客户已开户或申请已提交，请联系运管');
    if (S.applications.some(item => item.customerId === inv.customerId && item.status === 'PENDING')) return failed('该客户已有待审核申请，请勿重复提交');
    const errors = C.validateOpening({ ...d, levelId: inv.suggestedLevelId, customerId: inv.customerId });
    delete errors.contractId;
    if (!inv.suggestedLevelId) delete errors.levelId;
    if (usedUsername(d.username)) errors.username = '该用户名已占用';
    if (checked(errors)) return checked(errors);
    const app = { id: uid('application'), invitationId: inv.id, customerId: inv.customerId, suggestedLevelId: inv.suggestedLevelId,
      agentName: d.agentName.trim(), intendedRegions: [...d.actualRegions], username: d.username.trim(), contactName: d.contactName.trim(),
      phone: d.phone, explanation: d.explanation, status: 'PENDING', submittedAt: stamp(), credentialSet: true };
    // 本地模拟仅记录已设置凭证，不写入明文密码或密码日志。
    S.applications.push(app); Object.assign(inv, { status: 'SUBMITTED', applicationId: app.id });
    logDemo('提交代理入驻申请', app.agentName, app.id);
    return { ok: true, applicationId: app.id };
  });
}
export function rejectApplication(applicationId, reason) {
  return C.withLatest(() => {
    const app = record('applications', applicationId);
    if (!app || app.status !== 'PENDING') return failed('申请状态已变化，不能重复审核，请刷新列表');
    if (!reason?.trim() || reason.trim().length > 200) return failed('请填写1–200字驳回原因');
    app.status = 'REJECTED'; app.reviewOpinion = reason.trim(); app.reviewedAt = stamp();
    const inv = record('invitations', app.invitationId); if (inv) inv.status = 'REJECTED';
    audit(app, '驳回', app.reviewOpinion); logDemo('驳回代理申请', app.agentName, app.reviewOpinion);
    return { ok: true };
  });
}
export function updateInvitation(invitationId, action) {
  return C.withLatest(() => {
    const inv = C.activeInvitations().find(item => item.id === invitationId);
    if (!inv || inv.status !== 'PENDING') return failed('邀请已提交、过期、撤销或客户已开户，不能继续操作');
    if (action === 'revoke') inv.status = 'REVOKED';
    else if (action === 'resend') inv.resentAt = stamp();
    else return failed('不支持的邀请操作');
    logDemo(action === 'revoke' ? '撤销邀请' : '重新发送邀请', C.customerById(inv.customerId)?.name || '客户', '本地模拟，未发送短信');
    return { ok: true };
  });
}
export function setManualDisabled(agentId, disabled, reason = '') {
  return C.withLatest(() => {
    const agent = record('agents', agentId); if (!agent || agent.deleted) return failed('代理商账号已删除或不存在，请刷新列表');
    if (disabled && (!reason.trim() || reason.trim().length > 200)) return failed('请填写1–200字停用原因');
    if (agent.manualDisabled === disabled) return failed('手动启停状态已变化，请重新查看');
    const before = C.captureAgentLog(agent);
    agent.manualDisabled = disabled; agent.disableReason = disabled ? reason.trim() : ''; agent.manualDisableReason = '';
    const remaining = C.agentState(agent);
    const message = disabled ? '已手动停用代理商' : remaining.canLogin ? '已解除手动停用，账号恢复正常'
      : '仅解除手动停用，账号仍因' + remaining.reasons.map(item => item.label).join('、') + '无法使用';
    C.recordAgentChange(agent, disabled ? '手动停用' : '人工启用', before);
    return { ok: true, message, canLogin: remaining.canLogin };
  });
}


// 当前没有合作学校的账号才允许注销。历史资料保留原ID。
export function deletionImpact(agentId) {
  const agent = record('agents', agentId);
  if (!agent || agent.deleted) return { ok: false, message: '代理商账号已删除或不存在，请刷新列表', blockers: [] };
  const owned = S.schools.filter(x => x.currentAgentId === agentId);
  const blockers = owned.length ? [{ label: '合作学校', count: owned.length, examples: owned.slice(0, 3).map(x => x.name) }] : [];
  const contract = M.contract.find(x => x.id === agent.contractId), currentContract = C.contractById(agent.contractId);
  if (!blockers.length && contract && !contract.deleted && (!currentContract || currentContract.customerId !== agent.customerId))
    return { ok: false, blockers: [{ label: '关联合同', count: 1, examples: [contract.name || contract.id] }], message: '关联合同与所属客户不一致，请先核对后再删除代理商账号' };
  return { ok: !blockers.length, blockers, message: blockers.length ? '当前存在合作学校，暂不可删除' : '',
    contract: currentContract || null, confirmationToken: JSON.stringify([agent, contract || null]) };
}
export function removeAgent(agentId, confirmationToken) {
  if (C.portalMode === 'AGENT') return Promise.resolve(failed('只有运管端可以删除代理商账号'));
  return C.withLatest(() => {
    if (C.portalMode === 'AGENT') return failed('只有运管端可以删除代理商账号');
    const impact = deletionImpact(agentId);
    if (!impact.ok) return failed(impact.message + (impact.blockers.length ? '（' + impact.blockers.map(x => x.label + '：' + x.count).join('；') + '）' : ''));
    if (!confirmationToken || confirmationToken !== impact.confirmationToken) return failed('代理商资料或关联合同已变化，请重新打开删除确认');
    const agent = record('agents', agentId);
    const before = C.captureAgentLog(agent);
    const changedAt = stamp(), operator = window.ZxhServiceSettings?.personalName || '演示运营';
    const contract = M.contract.find(x => x.id === agent.contractId && !x.deleted);
    const voidedContract = contract && contract.status !== 'VOID' ? { id: contract.id, name: contract.name } : null;
    if (voidedContract) Object.assign(contract, { status: 'VOID', voidedAt: changedAt, voidedBy: operator,
      voidReason: '删除代理商账号', updatedAt: changedAt, updatedBy: operator });
    Object.assign(agent, { deleted: true, deletedAt: changedAt, deletedBy: operator });
    C.recordAgentChange(agent, '删除代理商账号', before, { voidedContract });
    return { ok: true, agentId, message: contract ? '代理商账号已删除，关联合同已作废，客户保留' : '代理商账号已删除，客户及历史记录保留' };
  });
}
export function updateBasic(agentId, draft) {
  const d = structuredClone(draft);
  return C.withLatest(() => {
    const agent = record('agents', agentId);
    if (!agent || agent.deleted) return failed('代理商账号已删除或不存在，请刷新列表');
    const name = String(d.agentName || '').trim();
    if (name.length < 2 || name.length > 50 || S.agents.some(x => !x.deleted && x.id !== agentId && x.agentName.trim().toLowerCase() === name.toLowerCase())) return failed('代理商名称需为2–50字且全平台唯一');
    const contactName = String(d.contactName || '').trim();
    const nameUnchanged = contactName === String(agent.contactName || '').trim();
    if (!contactName) return failed('请输入联系人姓名');
    if (!nameUnchanged && contactName.length > 20) return failed('联系人不能超过20个字符');
    if (!/^1\d{10}$/.test(d.phone || '')) return failed('请输入11位手机号');
    const before = C.captureAgentLog(agent);
    Object.assign(agent, { agentName: name, contactName: nameUnchanged ? agent.contactName : contactName, phone: d.phone });
    C.recordAgentChange(agent, '修改基本信息', before);
    return { ok: true };
  });
}
export function resetPassword(agentId) {
  return C.withLatest(() => {
    const agent = record('agents', agentId);
    if (!agent || agent.deleted) return failed('代理商账号已删除或不存在，请刷新列表');
    agent.credentialVersion = (agent.credentialVersion || 0) + 1;
    C.recordAgentChange(agent, '重置密码', null);
    return { ok: true };
  });
}

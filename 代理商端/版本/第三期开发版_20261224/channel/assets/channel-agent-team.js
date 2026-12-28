import { Channel as C, S, M, Rules as R, uid, stamp, day } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import * as A from './channel-agent-service.js?v=20261123-contract-pages-permissions';

const text = x => String(x ?? '').trim();
const fail = (ok, message) => { if (!ok) throw new Error(message); };
const live = (rows, id) => rows.find(x => x.id === id && !x.deleted);
import { portalActionPermission } from './channel-rules/agent-permissions.js';
export { portalActionPermission };
export const permissionNames = () => R.Contract.AGENT_CONTRACT_PERMISSIONS;
export function member(agentId, userId = '') {
  const agent = A.agentById(agentId);
  if (!agent) return null;
  if (!userId) return { id: '', agentId, username: agent.username, name: agent.contactName, phone: agent.phone,
    createdAt: agent.createdAt, createdBy: agent.createdBy, isOwner: true, status: 'ENABLED' };
  const user = live(S.agentUsers, userId);
  return user?.agentId === agentId ? user : null;
}
export function isBaseAdmin(agentId, userId = '') {
  const user = member(agentId, userId);
  if (!user || user.status !== 'ENABLED') return false;
  if (user.isOwner) return true;
  const role = live(S.agentRoles, user.roleId);
  if (!role || role.agentId !== agentId) return false;
  const roleIds = R.Contract.normalizeAgentPermissions(role.featureIds, role.permissionVersion);
  return R.Contract.AGENT_DEFAULT_PERMISSION_IDS.every(id => roleIds.includes(id));
}
export function effectiveFeatures(agentId, userId = '') {
  if (!A.accessFor(agentId).canView) return [];
  const user = member(agentId, userId);
  if (!user || user.status !== 'ENABLED') return [];
  const available = new Set(permissionNames().map(x => x.id));
  const granted = R.Contract.getAgentContractPermissions(C.contractById(A.agentById(agentId).contractId)).featureIds.filter(id => available.has(id));
  if (user.isOwner) return [...granted];
  const role = live(S.agentRoles, user.roleId);
  return role?.agentId === agentId ? granted.filter(id => R.Contract.normalizeAgentPermissions(role.featureIds, role.permissionVersion).includes(id)) : [];
}
export const allowed = (agentId, userId, feature = 'SCHOOL_VIEW') => effectiveFeatures(agentId, userId).includes(feature);
export function requirePermission(agentId, userId, feature = 'SCHOOL_VIEW') {
  fail(allowed(agentId, userId, feature), '当前账号或公司合同未授权此功能');
}
export function canSchool(agentId, userId, index) {
  const account = M.school[index];
  return allowed(agentId, userId) && !!account && !account.deleted && A.schoolById(account.masterSchoolId)?.currentAgentId === agentId;
}
function audit(agentId, userId, action, detail) {
  const agent = A.agentById(agentId);
  C.logAgent(agent, action, detail);
  agent.logs[0].operator = member(agentId, userId)?.name || agent.agentName;
  C.persist?.();
  C.syncAgentPermissionMirror?.(agentId, userId);
}
export function saveRole(agentId, userId, draft) {
  requirePermission(agentId, userId, draft.id ? 'TEAM_ROLE_UPDATE' : 'TEAM_ROLE_CREATE');
  const old = draft.id ? live(S.agentRoles, draft.id) : null;
  fail(!draft.id || old?.agentId === agentId, '角色不存在或不属于当前代理商');
  const name = text(draft.name), description = text(draft.description);
  fail(name.length >= 2 && name.length <= 20, '角色名称需为2–20字');
  fail(description.length <= 100, '角色描述最多100字');
  fail(!S.agentRoles.some(x => !x.deleted && x !== old && x.agentId === agentId && x.name === name), '该角色名称已存在');
  const ids = R.Contract.normalizeAgentPermissions(draft.featureIds || [], 6), features = effectiveFeatures(agentId, userId);
  fail(ids.includes('SCHOOL_VIEW'), '请保留查看合作学校及申请基础权限');
  fail(ids.every(id => features.includes(id)), '角色权限不能超出当前账号及公司合同授权');
  const next = { id: old?.id || uid('agent-role'), agentId, name, description, featureIds: ids, permissionVersion: 6,
    createdAt: old?.createdAt || stamp(), createdBy: old?.createdBy || member(agentId, userId).name, updatedAt: stamp() };
  if (old) Object.assign(old, next); else S.agentRoles.push(next);
  audit(agentId, userId, old ? '编辑代理角色' : '新增代理角色', name);
  return old || next;
}
export function removeRole(agentId, userId, id) {
  requirePermission(agentId, userId, 'TEAM_ROLE_DELETE');
  const role = live(S.agentRoles, id);
  fail(role?.agentId === agentId, '角色不存在或不属于当前代理商');
  fail(!S.agentUsers.some(x => !x.deleted && x.roleId === id), '角色已关联账号，请先调整关联账号的角色');
  role.deleted = true; audit(agentId, userId, '删除代理角色', role.name);
}
function passwordValid(value) {
  return value.length >= 6 && value.length <= 20 && [/[A-Za-z]/, /\d/, /[^A-Za-z\d]/].filter(re => re.test(value)).length >= 2;
}
export function checkPassword(password, confirmPassword) {
  fail(passwordValid(text(password)), '密码6–20位，至少包含数字、英文和特殊字符中的两种');
  fail(password === confirmPassword, '两次输入的密码不一致');
}
export function saveUser(agentId, userId, draft) {
  requirePermission(agentId, userId, draft.id ? 'TEAM_ACCOUNT_UPDATE' : 'TEAM_ACCOUNT_CREATE');
  const old = draft.id ? live(S.agentUsers, draft.id) : null;
  fail(!draft.id || old?.agentId === agentId, '账号不存在或不属于当前代理商');
  fail(!old || old.id !== userId, '当前账号资料请在个人中心修改');
  const username = text(draft.username), name = text(draft.name), phone = text(draft.phone);
  fail(/^[A-Za-z][A-Za-z0-9_]{5,31}$/.test(username), '用户名为6–32位字母、数字、下划线，字母开头');
  fail(!old || old.username === username, '开户后用户名不可修改');
  const all = [...S.agents, ...S.agentUsers, ...M.school, ...M.regulatory, ...M.user];
  fail(!all.some(x => !x.deleted && x !== old && text(x.username).toLowerCase() === username.toLowerCase()), '用户名已占用');
  fail(name.length >= 1 && name.length <= 20, '姓名为1–20字');
  fail(/^1\d{10}$/.test(phone), '请输入11位手机号');
  const role = live(S.agentRoles, draft.roleId);
  fail(role?.agentId === agentId, '请选择本代理的有效角色');
  fail(R.Contract.normalizeAgentPermissions(role.featureIds, role.permissionVersion).every(id => effectiveFeatures(agentId, userId).includes(id)), '不能分配超出当前账号或合同授权的角色');
  if (!old) checkPassword(draft.password, draft.confirmPassword);
  const next = { id: old?.id || uid('agent-user'), agentId, username, name, phone, roleId: role.id,
    status: old?.status || 'ENABLED', createdAt: old?.createdAt || stamp(), createdBy: old?.createdBy || member(agentId, userId).name, updatedAt: stamp() };
  if (old) Object.assign(old, next); else S.agentUsers.push(next);
  audit(agentId, userId, old ? '编辑代理账号' : '新增代理账号', username);
  return old || next;
}
export function userAction(agentId, userId, id, action, draft = {}) {
  requirePermission(agentId, userId, ({ password: 'TEAM_ACCOUNT_PASSWORD', delete: 'TEAM_ACCOUNT_DELETE', toggle: 'TEAM_ACCOUNT_TOGGLE' })[action] || 'TEAM_ACCOUNT_VIEW');
  const user = live(S.agentUsers, id);
  fail(user?.agentId === agentId, '账号不存在或不属于当前代理商');
  fail(user.id !== userId, '不能停用、删除或重置当前登录账号，请使用个人中心');
  if (action === 'password') { checkPassword(draft.password, draft.confirmPassword); user.passwordChangedAt = stamp(); }
  else if (action === 'delete') user.deleted = true;
  else if (action === 'toggle') user.status = user.status === 'ENABLED' ? 'DISABLED' : 'ENABLED';
  else throw new Error('无效账号操作');
  audit(agentId, userId, ({ password: '重置代理账号密码', delete: '删除代理子账号', toggle: '切换代理子账号状态' })[action], user.username);
}
export function saveProfile(agentId, userId, draft) {
  requirePermission(agentId, userId);
  const user = member(agentId, userId), name = text(draft.name), phone = text(draft.phone);
  const nameUnchanged = name === text(user.name);
  fail(name.length >= 1 && (nameUnchanged || name.length <= 20), '姓名为1–20字'); fail(/^1\d{10}$/.test(phone), '请输入11位手机号');
  if (draft.password || draft.confirmPassword || draft.currentPassword) {
    fail(text(draft.currentPassword), '请输入原密码'); checkPassword(draft.password, draft.confirmPassword);
  }
  const savedName = nameUnchanged ? user.name : name;
  if (user.isOwner) Object.assign(A.agentById(agentId), { contactName: savedName, phone });
  else Object.assign(live(S.agentUsers, userId), { name: savedName, phone });
  audit(agentId, userId, '修改个人资料', draft.password ? '更新姓名、手机号及密码（本地演示）' : '更新姓名及手机号');
}

export function initializePortal() {
  // 兼容旧快照：代理端已移除发票模块，清理过时权限，不改发票及操作历史。
  for (const grant of [...M.contract.map(x => x.permissions?.AGENT), ...S.agentRoles]) {
    if (grant?.featureIds) grant.featureIds = grant.featureIds.filter(id => !['INVOICE_VIEW', 'INVOICE_APPLY'].includes(id));
  }
  if (!S.portalMigrations.includes('agent-modules-20261110')) {
    // 只为未修改过的内置合同扩充本次已确认模块；用户自定义授权保持。
    for (const contract of M.contract) {
      const role = contract.permissions?.AGENT;
      if (String(contract.id).startsWith('contract-') && role?.updatedAt === '2026-11-04 09:00' && role.featureIds?.length === 7) {
        role.featureIds = R.Contract.AGENT_DEFAULT_PERMISSION_IDS;
        role.permissionVersion = 3;
      }
    }
    const agent = A.agentById('agent-hangzhou-approved-demo');
    if (agent) {
      const roleId = 'agent-role-hangzhou-service-demo';
      if (!S.agentRoles.some(x => x.id === roleId)) S.agentRoles.push({ id: roleId, agentId: agent.id, name: '学校服务专员', description: '学校资料、办理和设备只读查询',
        featureIds: ['SCHOOL_VIEW', 'AGENT_PROFILE_VIEW', 'SCHOOL_ACCOUNT_VIEW', 'BADGE_STATS_VIEW', 'BADGE_RECORD_VIEW', 'REFUND_FLOW_VIEW', 'BADGE_DEVICE_VIEW', 'ATTENDANCE_DEVICE_VIEW', 'DEVICE_VIDEO_VIEW', 'MC_PRICE_VIEW', 'MC_STAT_VIEW', 'MC_ORDER_VIEW', 'MC_REFUND_VIEW', 'MC_REFUND_APPLY_VIEW', 'SETTLEMENT_VIEW'],
        permissionVersion: 6, createdAt: stamp(), createdBy: agent.contactName });
      if (!S.agentUsers.some(x => x.id === 'agent-user-hangzhou-demo')) S.agentUsers.push({ id: 'agent-user-hangzhou-demo', agentId: agent.id,
        username: 'hz_service_demo', name: '陈服务', phone: '13800006688', roleId, status: 'ENABLED', createdAt: stamp(), createdBy: agent.contactName });
    }
    S.portalMigrations.push('agent-modules-20261110');
  }
  if (!S.portalMigrations.includes('agent-v05-team-20261221')) {
    const agent = A.agentById('agent-hangzhou-approved-demo');
    if (agent) {
      const svcRole = S.agentRoles.find(x => x.id === 'agent-role-hangzhou-service-demo' && !x.deleted);
      if (svcRole && (!svcRole.permissionVersion || svcRole.permissionVersion < 3)) {
        svcRole.featureIds = ['SCHOOL_VIEW', 'AGENT_PROFILE_VIEW', 'SCHOOL_ACCOUNT_VIEW', 'BADGE_STATS_VIEW', 'BADGE_RECORD_VIEW', 'REFUND_FLOW_VIEW', 'BADGE_DEVICE_VIEW', 'ATTENDANCE_DEVICE_VIEW', 'DEVICE_VIDEO_VIEW', 'MC_PRICE_VIEW', 'MC_STAT_VIEW', 'MC_ORDER_VIEW', 'MC_REFUND_VIEW', 'MC_REFUND_APPLY_VIEW', 'SETTLEMENT_VIEW'];
        svcRole.permissionVersion = 6;
      }
      const opsRoleId = 'agent-role-hangzhou-mc-ops';
      if (!S.agentRoles.some(x => x.id === opsRoleId)) {
        S.agentRoles.push({
          id: opsRoleId,
          agentId: agent.id,
          name: '点评卡与财务专员',
          description: '负责学校德育点评卡套餐、订单下单、售后退款及钱包充值经办',
          featureIds: [
            'SCHOOL_VIEW', 'AGENT_PROFILE_VIEW', 'AGENT_ADDRESS_MANAGE',
            'SCHOOL_ACCOUNT_VIEW', 'SCHOOL_MORAL_CARD_PKG',
            'MC_PRICE_VIEW',
            'MC_STAT_VIEW', 'MC_STAT_PAY', 'MC_STAT_CONFIRM', 'MC_STAT_CANCEL', 'MC_STAT_EXPORT',
            'MC_ORDER_VIEW', 'MC_ORDER_EXPORT', 'MC_ORDER_CANCEL', 'MC_REFUND_APPLY',
            'MC_REFUND_VIEW', 'MC_REFUND_EXPORT',
            'MC_REFUND_APPLY_VIEW', 'MC_REFUND_WITHDRAW', 'MC_REFUND_APPLY_EXPORT',
            'SETTLEMENT_VIEW', 'WALLET_RECHARGE', 'WALLET_OFFLINE_APP_OP', 'SETTLEMENT_EXPORT',
            'OPERATION_LOG_VIEW',
          ],
          permissionVersion: 6,
          createdAt: stamp(),
          createdBy: agent.contactName,
        });
      }
      if (!S.agentUsers.some(x => x.id === 'agent-user-hangzhou-lin')) {
        S.agentUsers.push({
          id: 'agent-user-hangzhou-lin',
          agentId: agent.id,
          username: 'ag_lin',
          name: '林晓雨',
          phone: '13858109218',
          roleId: opsRoleId,
          status: 'ENABLED',
          createdAt: stamp(),
          createdBy: agent.contactName,
        });
      }
    }
    S.portalMigrations.push('agent-v05-team-20261221');
  }
  if (!S.portalMigrations.includes('agent-v05-refund-order-20261226')) {
    for (const contract of M.contract) {
      const role = contract.permissions?.AGENT;
      if (role && Array.isArray(role.featureIds) && (!role.permissionVersion || role.permissionVersion < 4)) {
        role.featureIds = R.Contract.normalizeAgentPermissions(role.featureIds, role.permissionVersion || 1);
        role.permissionVersion = 4;
      }
    }
    for (const role of S.agentRoles) {
      if (role && !role.deleted && Array.isArray(role.featureIds) && (!role.permissionVersion || role.permissionVersion < 4)) {
        role.featureIds = R.Contract.normalizeAgentPermissions(role.featureIds, role.permissionVersion || 1);
        role.permissionVersion = 4;
      }
    }
    S.portalMigrations.push('agent-v05-refund-order-20261226');
  }
  if (!S.portalMigrations.includes('agent-v05-moral-contract-repair-20261228')) {
    let repaired = false;
    const defaultAdded = R.Contract.V05_DEFAULT_ADDED_PERMISSION_IDS || [];
    for (const contract of M.contract) {
      const role = contract.permissions?.AGENT;
      if (String(contract.id).startsWith('contract-') && role && Array.isArray(role.featureIds) && role.featureIds.includes('SCHOOL_VIEW') && (!role.permissionVersion || role.permissionVersion < 5)) {
        const merged = Array.from(new Set([...role.featureIds, ...defaultAdded]));
        role.featureIds = R.Contract.normalizeAgentPermissions(merged, 5);
        role.permissionVersion = 5;
        repaired = true;
      }
    }
    const svcRole = S.agentRoles.find(x => x.id === 'agent-role-hangzhou-service-demo' && !x.deleted);
    if (svcRole && (!svcRole.permissionVersion || svcRole.permissionVersion < 5)) {
      const svcRequired = ['SCHOOL_VIEW', 'AGENT_PROFILE_VIEW', 'SCHOOL_ACCOUNT_VIEW', 'BADGE_STATS_VIEW', 'BADGE_RECORD_VIEW', 'REFUND_FLOW_VIEW', 'BADGE_DEVICE_VIEW', 'ATTENDANCE_DEVICE_VIEW', 'DEVICE_VIDEO_VIEW', 'MC_PRICE_VIEW', 'MC_STAT_VIEW', 'MC_ORDER_VIEW', 'MC_REFUND_VIEW', 'MC_REFUND_APPLY_VIEW', 'SETTLEMENT_VIEW'];
      svcRole.featureIds = R.Contract.normalizeAgentPermissions(Array.from(new Set([...(svcRole.featureIds || []), ...svcRequired])), 6);
      svcRole.permissionVersion = 6;
      repaired = true;
    }
    const opsRole = S.agentRoles.find(x => x.id === 'agent-role-hangzhou-mc-ops' && !x.deleted);
    if (opsRole && (!opsRole.permissionVersion || opsRole.permissionVersion < 5)) {
      const opsRequired = [
        'SCHOOL_VIEW', 'AGENT_PROFILE_VIEW', 'AGENT_ADDRESS_MANAGE',
        'SCHOOL_ACCOUNT_VIEW', 'SCHOOL_MORAL_CARD_PKG',
        'MC_PRICE_VIEW',
        'MC_STAT_VIEW', 'MC_STAT_PAY', 'MC_STAT_CONFIRM', 'MC_STAT_CANCEL', 'MC_STAT_EXPORT',
        'MC_ORDER_VIEW', 'MC_ORDER_EXPORT', 'MC_ORDER_CANCEL', 'MC_REFUND_APPLY',
        'MC_REFUND_VIEW', 'MC_REFUND_EXPORT',
        'MC_REFUND_APPLY_VIEW', 'MC_REFUND_WITHDRAW', 'MC_REFUND_APPLY_EXPORT',
        'SETTLEMENT_VIEW', 'WALLET_RECHARGE', 'WALLET_OFFLINE_APP_OP', 'SETTLEMENT_EXPORT',
        'OPERATION_LOG_VIEW',
      ];
      opsRole.featureIds = R.Contract.normalizeAgentPermissions(Array.from(new Set([...(opsRole.featureIds || []), ...opsRequired])), 6);
      opsRole.permissionVersion = 6;
      repaired = true;
    }
    S.portalMigrations.push('agent-v05-moral-contract-repair-20261228');
    if (repaired) C.persist?.();
  }
  if (!S.portalMigrations.includes('agent-v06-wallet-merge-20261228')) {
    let changed = false;
    for (const contract of M.contract) {
      const role = contract.permissions?.AGENT;
      if (role && Array.isArray(role.featureIds)) {
        role.featureIds = R.Contract.normalizeAgentPermissions(role.featureIds, 6);
        role.permissionVersion = 6;
        changed = true;
      }
    }
    for (const role of S.agentRoles) {
      if (role && !role.deleted && Array.isArray(role.featureIds)) {
        role.featureIds = R.Contract.normalizeAgentPermissions(role.featureIds, 6);
        role.permissionVersion = 6;
        changed = true;
      }
    }
    S.portalMigrations.push('agent-v06-wallet-merge-20261228');
    if (changed) C.persist?.();
  }
  C.syncAgentPermissionMirror?.();
}

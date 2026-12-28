export const CONTRACT_TYPE_LABELS = { PAID: '付费', TRIAL: '试用', GIFT: '赠送' };
export const CONTRACT_PLATFORMS = [
  { id: 'SMART_EDUCATION', name: '智能考勤、控辍保学与德育管理平台' },
];

export function getContractPlatformIds(contract) {
  const ids = contract?.platformIds;
  if (!ids || ids.some((id) => ['ATTENDANCE', 'DROPOUT_PREVENTION', 'MORAL_EDUCATION'].includes(id))) return ['SMART_EDUCATION'];
  return ids;
}

export function formatContractPlatforms(contract) {
  return CONTRACT_PLATFORMS.filter((platform) => getContractPlatformIds(contract).includes(platform.id)).map((platform) => platform.name).join('、') || '--';
}

export const CONTRACT_PORTALS = [
  { id: 'SCHOOL', name: '学校管理端' },
  { id: 'DISTRICT', name: '区县教育局端' },
  { id: 'CITY', name: '地市教育局端' },
  { id: 'PROVINCE', name: '省教育厅端' },
  { id: 'MINI', name: '小程序' },
  { id: 'AGENT', name: '代理商端' },
];
export { AGENT_CONTRACT_PERMISSIONS, AGENT_DEFAULT_PERMISSION_IDS, V05_DEFAULT_ADDED_PERMISSION_IDS, normalizeAgentPermissions } from './agent-permissions.js';
import { AGENT_DEFAULT_PERMISSION_IDS, normalizeAgentPermissions } from './agent-permissions.js';

// 合同按北京时间自然日生效，结束日全天有效。
export function beijingDate(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
  const get = type => parts.find(part => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function getContractState(contract, today = beijingDate()) {
  if (!contract) return { code: 'MISSING', label: '未关联合同' };
  if (contract.status === 'VOID') return { code: 'VOID', label: '作废' };
  if (contract.status === 'DISABLED') return { code: 'DISABLED', label: '已停用' };
  if (!contract.startDate || !contract.endDate || contract.startDate > contract.endDate) return { code: 'INVALID', label: '已失效' };
  if (contract.endDate < today) return { code: 'EXPIRED', label: '已到期' };
  if (contract.startDate > today) return { code: 'UPCOMING', label: '未生效' };
  if (contract.status !== 'ACTIVE') return { code: 'INVALID', label: '已失效' };
  return { code: 'ACTIVE', label: '有效' };
}

export function getAgentContractPermissions(contract) {
  if (!contract || contract.recordType === 'SCHOOL_FILING') return { enabled: false, featureIds: [] };
  const saved = contract.permissions?.AGENT?.featureIds;
  // 尚未设置时使用默认授权（批次发货除外）；已保存的按钮授权及关闭状态保持。
  return Array.isArray(saved)
    ? { enabled: Boolean(contract.permissionScopes?.includes('AGENT')), featureIds: normalizeAgentPermissions(saved, contract.permissions?.AGENT?.permissionVersion) }
    : { enabled: true, featureIds: [...AGENT_DEFAULT_PERMISSION_IDS] };
}

export function hasAgentContractPermission(contract) {
  const permission = getAgentContractPermissions(contract);
  return permission.enabled && permission.featureIds.includes('SCHOOL_VIEW');
}

// 代理商端仅按合同是否可用及授权控制访问，合同期限不限制登录或功能。
export function isAgentContractEnabled(contract) {
  return Boolean(contract && !contract.deleted && contract.status === 'ACTIVE');
}
export function getAgentContractAccess(contract) {
  const enabled = isAgentContractEnabled(contract);
  const canView = enabled && hasAgentContractPermission(contract);
  const features = getAgentContractPermissions(contract).featureIds;
  return {
    canView,
    canApplyRelationship: canView && features.includes('SCHOOL_RELATION_APPLY'),
    canApplyEntry: canView && features.includes('SCHOOL_ENTRY_APPLY'),
    canEditCustomers: canView && features.includes('SCHOOL_CUSTOMER_UPDATE'),
    canManageContracts: canView && features.includes('SCHOOL_CONTRACT_CREATE'),
    canOpenAccounts: canView && features.includes('SCHOOL_ACCOUNT_CREATE'),
    canConfigureActivities: canView && features.includes('BADGE_ACTIVITY_VIEW'),
    reason: canView ? '' : enabled ? '当前合同未授权代理商端，请联系运管人员调整合同权限。' : '当前关联合同不存在、已作废或已停用，请联系运管人员处理。',
  };
}

export function enrichContract(contract) {
  const agentPermission = getAgentContractPermissions(contract);
  return {
    region: '浙江省', amount: '', reminderDays: '30',
    recipients: [{ name: '范越', phone: '13800006210' }],
    ...contract,
    permissionScopes: [...(contract.permissionScopes || ['SCHOOL']).filter(id => id !== 'AGENT'), ...(agentPermission.enabled ? ['AGENT'] : [])],
    platformIds: [...getContractPlatformIds(contract)],
    permissions: Object.fromEntries(CONTRACT_PORTALS.map(({ id }) => [id, {
      description: id === 'AGENT' ? '代理商学校业务' : '',
      featureIds: id === 'AGENT' ? [...AGENT_DEFAULT_PERMISSION_IDS] : ['ACCESS'],
      updatedBy: '范越', updatedAt: '2026-11-04 09:00',
      ...contract.permissions?.[id],
      ...(id === 'AGENT' ? { featureIds: agentPermission.featureIds } : {}),
    }])),
  };
}

export function cloneContract(contract) {
  return {
    ...contract,
    platformIds: [...getContractPlatformIds(contract)],
    permissionScopes: [...contract.permissionScopes],
    recipients: contract.recipients.map((recipient) => ({ ...recipient })),
    permissions: Object.fromEntries(Object.entries(contract.permissions).map(([key, role]) => [key, { ...role, featureIds: [...role.featureIds] }])),
  };
}

export function validateContract(draft, customers, linkedAgents = []) {
  const errors = {};
  const customer = customers.find((item) => item.id === draft.customerId);
  if (!customer) errors.customerId = '请选择所属客户';
  if (!draft.name.trim()) errors.name = '请输入合同名称';
  if (!CONTRACT_TYPE_LABELS[draft.type]) errors.type = '请选择合同类型';
  const platformIds = getContractPlatformIds(draft);
  if (!platformIds.length) errors.platformIds = '请勾选权限范围';
  else if (platformIds.length !== 1 || platformIds[0] !== 'SMART_EDUCATION') errors.platformIds = '请选择有效的平台';
  if (!draft.permissionScopes.length) errors.permissionScopes = '请至少授权一个管理端';
  if (draft.permissionScopes.includes('AGENT') && !hasAgentContractPermission(draft)) errors.permissionScopes = '代理商端至少需要“查看合作学校及申请”权限';
  if (!draft.region) errors.region = '请选择生效区域';
  if (!draft.startDate || !draft.endDate) errors.dates = '请选择完整有效期';
  else if (draft.endDate < draft.startDate) errors.dates = '结束日期不能早于开始日期';
  if (draft.amount !== '' && (!/^\d+(\.\d{1,2})?$/.test(String(draft.amount)) || Number(draft.amount) < 0)) errors.amount = '请输入不小于0且最多两位小数的金额';
  if (!draft.reminderDays) errors.reminderDays = '请选择合同到期提醒时间';
  if (!draft.recipients.length || draft.recipients.some((recipient) => !recipient.name.trim() || !/^1\d{10}$/.test(recipient.phone))) errors.recipients = '每位预警接收人需填写姓名和11位手机号';
  if (linkedAgents.some((agent) => agent.customerId !== draft.customerId)) errors.customerId = '合同已被代理商关联，不能更换所属客户';
  return errors;
}

export function getContractImpact(original, next, agents) {
  const labels = { type: '合同类型', startDate: '开始日期', endDate: '结束日期', status: '合同状态', platformIds: '权限范围', permissionScopes: '管理端授权', permissions: '端权限' };
  const serialize = (contract, key) => JSON.stringify(key === 'platformIds' ? [...getContractPlatformIds(contract)].sort() : key === 'permissionScopes' ? [...contract[key]].sort() : contract[key]);
  const changedFields = Object.entries(labels).filter(([key]) => serialize(original, key) !== serialize(next, key)).map(([, label]) => label);
  return { changedFields, affectedAgents: agents.filter((agent) => agent.contractId === original.id) };
}

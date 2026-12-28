import { channelPrice, productChannelPrice, deriveMoralCardCoefficient } from './continuity.js?v=20261118-delete-school-only';
import { cloneContract, enrichContract, getContractState, hasAgentContractPermission, isAgentContractEnabled } from './contract-model.js?v=20261118-delete-school-only';
import { enrichAgentCustomer, INITIAL_OTHER_CUSTOMERS } from './customer-model.js?v=20261118-delete-school-only';

export const AGENT_PENDING_FILTER_DEFAULTS = {
  keyword: '',
  levelId: '全部',
  region: '全部',
  submittedDate: '',
};

export const AGENT_APPROVED_FILTER_DEFAULTS = {
  keyword: '',
  levelId: '全部',
  region: '全部',
  contractType: '全部',
  accountStatus: '全部',
};

export const AGENT_REGION_OPTIONS = {
  PROVINCE: ['浙江省', '江苏省', '安徽省'],
  CITY: ['浙江省·杭州市', '浙江省·宁波市', '浙江省·绍兴市', '浙江省·嘉兴市', '浙江省·金华市', '江苏省·苏州市'],
  DISTRICT: ['浙江省·杭州市·滨江区', '浙江省·杭州市·西湖区', '浙江省·宁波市·鄞州区', '浙江省·绍兴市·越城区', '江苏省·苏州市·吴中区'],
};

export const INITIAL_AGENT_CUSTOMERS = [
  { id: 'customer-hangzhou-qihang', name: '杭州启航教育科技有限公司', status: 'ENABLED', profileComplete: true, missingProfileFields: [] },
  { id: 'customer-jiaxing-xingqiao', name: '嘉兴星桥校园服务有限公司', status: 'ENABLED', profileComplete: false, missingProfileFields: ['统一社会信用代码', '营业执照'] },
  { id: 'customer-shaoxing-xinhang', name: '绍兴新航教育科技有限公司', status: 'ENABLED', profileComplete: false, missingProfileFields: ['营业执照'] },
  { id: 'customer-suzhou-borui', name: '苏州博睿校园服务有限公司', status: 'ENABLED', profileComplete: true, missingProfileFields: [] },
  { id: 'customer-ningbo-yunqi', name: '宁波云启教育科技有限公司', status: 'ENABLED', profileComplete: true, missingProfileFields: [] },
  { id: 'customer-jinhua-zhihui', name: '金华智汇校园服务有限公司', status: 'ENABLED', profileComplete: true, missingProfileFields: [] },
  { id: 'customer-huzhou-tongchuang', name: '湖州同创教育服务有限公司', status: 'ENABLED', profileComplete: true, missingProfileFields: [] },
  { id: 'customer-taizhou-qiming', name: '台州启明校园服务有限公司', status: 'ENABLED', profileComplete: true, missingProfileFields: [] },
].map(enrichAgentCustomer);

export const INITIAL_AGENT_CONTRACTS = [
  { id: 'contract-shaoxing-trial', customerId: 'customer-shaoxing-xinhang', code: 'CO202611040051', name: '绍兴新航代理试用合同', type: 'TRIAL', status: 'ACTIVE', startDate: '2026-11-01', endDate: '2026-11-30', region: '浙江省·绍兴市', permissionScopes: ['AGENT'] },
  { id: 'contract-huzhou-trial', customerId: 'customer-huzhou-tongchuang', code: 'CO202609250040', name: '湖州同创代理试用合同', type: 'TRIAL', status: 'ACTIVE', startDate: '2026-09-25', endDate: '2026-10-25', region: '浙江省·湖州市', permissionScopes: ['AGENT'] },
  { id: 'contract-jiaxing-trial', customerId: 'customer-jiaxing-xingqiao', code: 'CO202611040052', name: '嘉兴星桥代理试用合同', type: 'TRIAL', status: 'ACTIVE', startDate: '2026-11-01', endDate: '2026-11-30', region: '浙江省·嘉兴市', permissionScopes: ['AGENT'] },
  { id: 'contract-hangzhou-paid', customerId: 'customer-hangzhou-qihang', code: 'CO202610230018', name: '杭州启航年度代理合作合同', type: 'PAID', status: 'ACTIVE', startDate: '2026-10-23', endDate: '2027-10-22' },
  { id: 'contract-hangzhou-gift', customerId: 'customer-hangzhou-qihang', code: 'CO202610230019', name: '杭州启航渠道合作支持合同', type: 'GIFT', status: 'ACTIVE', startDate: '2026-10-23', endDate: '2027-03-31' },
  { id: 'contract-shaoxing-gift', customerId: 'customer-shaoxing-xinhang', code: 'CO202610200031', name: '绍兴新航合作支持合同', type: 'GIFT', status: 'ACTIVE', startDate: '2026-10-20', endDate: '2027-04-19' },
  { id: 'contract-suzhou-paid', customerId: 'customer-suzhou-borui', code: 'CO202603010011', name: '苏州博睿城市代理合作合同', type: 'PAID', status: 'ACTIVE', startDate: '2026-03-01', endDate: '2027-02-28', region: '江苏省·苏州市' },
  { id: 'contract-ningbo-expired', customerId: 'customer-ningbo-yunqi', code: 'CO202510120008', name: '宁波云启年度代理合作合同', type: 'PAID', status: 'ACTIVE', startDate: '2025-10-12', endDate: '2026-10-11' },
  { id: 'contract-jinhua-paid', customerId: 'customer-jinhua-zhihui', code: 'CO202606010024', name: '金华智汇渠道合作合同', type: 'PAID', status: 'ACTIVE', startDate: '2026-06-01', endDate: '2027-05-31' },
  { id: 'contract-huzhou-gift', customerId: 'customer-huzhou-tongchuang', code: 'CO202610280042', name: '湖州同创合作支持合同', type: 'GIFT', status: 'ACTIVE', startDate: '2026-10-28', endDate: '2027-04-27' },
  { id: 'contract-taizhou-paid', customerId: 'customer-taizhou-qiming', code: 'CO202607010036', name: '台州启明渠道合作合同', type: 'PAID', status: 'ACTIVE', startDate: '2026-07-01', endDate: '2027-06-30' },
].map(enrichContract);

export const INITIAL_AGENT_INVITATIONS = [
  {
    id: 'invite-jiaxing', customerId: 'customer-jiaxing-xingqiao', contactName: '沈经理', phone: '13700005236',
    suggestedLevelId: 'level-b', expiresAt: '2026-11-06', status: 'PENDING', createdAt: '2026-10-30 09:20',
    link: 'https://agent.ygzx.cn/join/JX2026Q4', applicationId: '',
  },
  {
    id: 'invite-hangzhou', customerId: 'customer-hangzhou-qihang', contactName: '陈经理', phone: '13800006210',
    suggestedLevelId: 'level-a', expiresAt: '2026-11-03', status: 'SUBMITTED', createdAt: '2026-10-23 09:02',
    link: 'https://agent.ygzx.cn/join/HZ2026Q4', applicationId: 'application-hangzhou',
  },
  {
    id: 'invite-old', customerId: 'customer-huzhou-tongchuang', contactName: '周经理', phone: '13600004218',
    suggestedLevelId: 'level-b', expiresAt: '2026-10-12', status: 'EXPIRED', createdAt: '2026-10-05 10:18',
    link: 'https://agent.ygzx.cn/join/HZOLD26', applicationId: '',
  },
];

export const INITIAL_AGENT_APPLICATIONS = [
  {
    id: 'application-hangzhou', invitationId: 'invite-hangzhou', agentName: '杭州启航教育',
    customerId: 'customer-hangzhou-qihang', suggestedLevelId: 'level-a', intendedRegions: ['浙江省'],
    username: 'hz_qihang', contactName: '陈经理', phone: '13800006210',
    statement: '负责浙江省内学校客户拓展与服务，申请关联合同并开通代理商端。', submittedAt: '2026-10-23 09:18', status: 'PENDING',
  },
];

export const INITIAL_AGENT_AUDIT_RECORDS = [
  { id: 'audit-001', agentName: '温州育联科技', customerName: '温州育联科技有限公司', result: 'REJECTED', contractType: '--', opinion: '企业客户状态已停用，请重新建立有效客户后再邀请。', reviewedAt: '2026-10-18 14:30', reviewer: '范越' },
  { id: 'audit-002', agentName: '苏州博睿校园服务', customerName: '苏州博睿校园服务有限公司', result: 'APPROVED', contractType: '付费', opinion: '客户和付费合同有效，同意开户。', reviewedAt: '2026-03-01 10:06', reviewer: '范越' },
];

export const INITIAL_AGENTS = [
  {
    id: 'agent-suzhou-borui', agentName: '苏州博睿校园服务', source: '邀请入驻', customerId: 'customer-suzhou-borui',
    contactName: '吴女士', phone: '18600002034', levelId: 'level-b', actualRegionLevel: 'CITY', actualRegions: ['江苏省·苏州市'],
    contractId: 'contract-suzhou-paid', username: 'sz_borui', manualDisabled: false,
    schoolCount: 18, strategySource: 'LEVEL', supplyPriceCoefficient: 1, authorizedProducts: [{ productId: 'product-k3' }, { productId: 'product-s2' }, { productId: 'product-mc-qr-1' }, { productId: 'product-mc-rfid-1' }], __mcSeeded: true,
    lastLoginAt: '2026-10-29 16:42', createdBy: '范越', createdAt: '2026-03-01 10:06', logs: [
      { id: 'log-sz-1', action: '审核通过并开户', detail: '关联合同 CO202603010011，继承 B级代理策略', operator: '范越', operatedAt: '2026-03-01 10:06' },
    ],
  },
  {
    id: 'agent-ningbo-yunqi', agentName: '宁波云启教育', source: '公司新增', customerId: 'customer-ningbo-yunqi',
    contactName: '林女士', phone: '18600000917', levelId: 'level-b', actualRegionLevel: 'CITY', actualRegions: ['浙江省·宁波市'],
    contractId: 'contract-ningbo-expired', username: 'nb_yunqi', manualDisabled: false,
    schoolCount: 11, strategySource: 'CUSTOM', supplyPriceCoefficient: 1, authorizedProducts: [{ productId: 'product-k3' }],
    lastLoginAt: '2026-10-11 17:23', createdBy: '范越', createdAt: '2025-10-12 09:30', logs: [
      { id: 'log-nb-1', action: '系统停用', detail: '关联合同已于 2026-10-11 到期', operator: '系统', operatedAt: '2026-10-12 00:00' },
    ],
  },
  {
    id: 'agent-jinhua-zhihui', agentName: '金华智汇校园服务', source: '公司新增', customerId: 'customer-jinhua-zhihui',
    contactName: '张经理', phone: '13900008316', levelId: 'level-a', actualRegionLevel: 'CITY', actualRegions: ['浙江省·金华市'],
    contractId: 'contract-jinhua-paid', username: 'jh_zhihui', manualDisabled: true,
    manualDisableReason: '渠道违规处理，暂停新增业务。', schoolCount: 7, strategySource: 'LEVEL', supplyPriceCoefficient: 0.9,
    authorizedProducts: [{ productId: 'product-k3' }, { productId: 'product-k5' }, { productId: 'product-s2' }, { productId: 'product-mc-qr-1' }, { productId: 'product-mc-rfid-1' }], __mcSeeded: true,
    lastLoginAt: '2026-10-24 11:32', createdBy: '范越', createdAt: '2026-06-01 09:12', logs: [
      { id: 'log-jh-1', action: '手动停用', detail: '渠道违规处理，暂停新增业务。', operator: '范越', operatedAt: '2026-10-25 15:20' },
    ],
  },
  {
    id: 'agent-huzhou-tongchuang', agentName: '湖州同创教育', source: '邀请入驻', customerId: 'customer-huzhou-tongchuang',
    contactName: '周经理', phone: '13600004218', levelId: 'level-b', actualRegionLevel: 'CITY', actualRegions: ['浙江省·湖州市'],
    contractId: 'contract-huzhou-trial', username: 'hz_tongchuang', manualDisabled: false,
    schoolCount: 0, strategySource: 'LEVEL', supplyPriceCoefficient: 1, authorizedProducts: [{ productId: 'product-k3' }, { productId: 'product-s2' }, { productId: 'product-mc-qr-1' }, { productId: 'product-mc-rfid-1' }], __mcSeeded: true,
    lastLoginAt: '2026-10-25 18:05', createdBy: '范越', createdAt: '2026-09-25 10:18', logs: [
      { id: 'log-hz-1', action: '系统停用', detail: '关联试用合同已于 2026-10-25 到期', operator: '系统', operatedAt: '2026-10-26 00:00' },
    ],
  },
  {
    id: 'agent-taizhou-qiming', agentName: '台州启明校园服务', source: '公司新增', customerId: 'customer-taizhou-qiming',
    contactName: '赵经理', phone: '13500001628', levelId: 'level-b', actualRegionLevel: 'CITY', actualRegions: ['浙江省·台州市'],
    contractId: 'contract-taizhou-paid', username: 'tz_qiming', manualDisabled: false,
    schoolCount: 4, strategySource: 'LEVEL', supplyPriceCoefficient: 1, authorizedProducts: [{ productId: 'product-k3' }, { productId: 'product-s2' }, { productId: 'product-mc-qr-1' }, { productId: 'product-mc-rfid-1' }], __mcSeeded: true,
    lastLoginAt: '2026-10-27 09:15', createdBy: '范越', createdAt: '2026-07-01 10:10', logs: [
      { id: 'log-tz-1', action: '公司新增并开户', detail: '关联客户及合同，继承B级代理策略', operator: '范越', operatedAt: '2026-07-01 10:10' },
    ],
  },
];

const normalize = (value) => String(value ?? '').trim().toLocaleLowerCase('zh-CN');
const activeInvitationStatuses = new Set(['PENDING', 'SUBMITTED']);

export function cloneAgentManagementData() {
  return {
    customers: [...INITIAL_AGENT_CUSTOMERS, ...INITIAL_OTHER_CUSTOMERS].map((item) => ({ ...item, missingProfileFields: [...item.missingProfileFields] })),
    contracts: INITIAL_AGENT_CONTRACTS.map(cloneContract),
    invitations: INITIAL_AGENT_INVITATIONS.map((item) => ({ ...item })),
    applications: INITIAL_AGENT_APPLICATIONS.map((item) => ({ ...item, intendedRegions: [...item.intendedRegions] })),
    auditRecords: INITIAL_AGENT_AUDIT_RECORDS.map((item) => ({ ...item })),
    agents: INITIAL_AGENTS.map((item) => ({
      ...item,
      actualRegions: [...item.actualRegions],
      authorizedProducts: item.authorizedProducts.map((product) => ({ ...product })),
      logs: item.logs.map((log) => ({ ...log })),
    })),
  };
}

export function getCustomer(customers, customerId) {
  return customers.find((customer) => customer.id === customerId && !customer.deleted) || null;
}

export function getContract(contracts, contractId) {
  return contracts.find((contract) => contract.id === contractId) || null;
}

export function getActiveContracts(contracts, customerId, today = '2026-11-04') {
  return contracts.filter((contract) => contract.customerId === customerId
    && ['PAID', 'TRIAL', 'GIFT'].includes(contract.type)
    && getContractState(contract, today).code === 'ACTIVE'
    && hasAgentContractPermission(contract));
}

export function getAgentAccountState(agent, customers, contracts, today = '2026-11-04') {
  if (!agent || agent.deleted) return { code: 'DELETED', label: '代理商账号已删除', reasons: [{ code: 'DELETED', label: '代理商账号已删除' }], canLogin: false };
  const customer = getCustomer(customers, agent.customerId);
  const contract = getContract(contracts, agent.contractId);
  const reasons = [];
  if (agent.manualDisabled) reasons.push({ code: 'MANUAL_DISABLED', label: '手动停用' });
  if (!customer || customer.type !== 'AGENT') reasons.push({ code: 'CUSTOMER_INVALID', label: '关联代理商客户不存在或已失效' });
  if (!isAgentContractEnabled(contract) || contract.customerId !== agent.customerId) {
    reasons.push({ code: 'CONTRACT_INVALID', label: '合同失效' });
  }
  if (contract && !hasAgentContractPermission(contract)) reasons.push({ code: 'PERMISSION_DISABLED', label: '合同未授权代理商端' });
  return {
    code: reasons[0]?.code || 'NORMAL',
    label: reasons[0]?.label || '正常',
    reasons,
    canLogin: reasons.length === 0,
  };
}

export function invitationStatusLabel(status) {
  return ({ PENDING: '待填写', SUBMITTED: '已提交', EXPIRED: '已过期', REVOKED: '已撤销', REJECTED: '已驳回', APPROVED: '已开户', CUSTOMER_OPENED: '客户已开户', INVALIDATED: '客户已开户' })[status] || status;
}

export function filterPendingApplications(applications, filters, customers, levels) {
  const keyword = normalize(filters.keyword);
  return applications.filter((application) => {
    if (application.status !== 'PENDING') return false;
    const customer = getCustomer(customers, application.customerId);
    const level = levels.find((item) => item.id === application.suggestedLevelId);
    const matchesKeyword = !keyword || [application.agentName, customer?.name, application.contactName, application.phone]
      .some((value) => normalize(value).includes(keyword));
    const matchesLevel = filters.levelId === '全部' || level?.id === filters.levelId;
    const matchesRegion = filters.region === '全部' || application.intendedRegions.some((region) => region.includes(filters.region));
    const matchesDate = !filters.submittedDate || application.submittedAt.startsWith(filters.submittedDate);
    return matchesKeyword && matchesLevel && matchesRegion && matchesDate;
  });
}

export function filterApprovedAgents(agents, filters, customers, contracts, levels, today = '2026-11-04') {
  const keyword = normalize(filters.keyword);
  return agents.filter((agent) => {
    if (agent.deleted) return false;
    const customer = getCustomer(customers, agent.customerId);
    const status = getAgentAccountState(agent, customers, contracts, today);
    const matchesKeyword = !keyword || [agent.agentName, customer?.name, agent.contactName, agent.phone]
      .some((value) => normalize(value).includes(keyword));
    const matchesLevel = filters.levelId === '全部' || agent.levelId === filters.levelId;
    const matchesRegion = filters.region === '全部' || agent.actualRegions.some((region) => region.includes(filters.region));
    const matchesType = !filters.contractType || filters.contractType === '全部' || getContract(contracts, agent.contractId)?.type === filters.contractType;
    const matchesStatus = filters.accountStatus === '全部' || status.code === filters.accountStatus || status.reasons.some((reason) => reason.code === filters.accountStatus);
    return matchesKeyword && matchesLevel && matchesRegion && matchesType && matchesStatus;
  }).sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)));
}

export function validateResponsibleRegions(regions, validateRegion) {
  if (!Array.isArray(regions) || !regions.length) return '请至少选择一个实际负责区域';
  const parts = regions.map(region => typeof region === 'string' ? region.split('·') : []);
  if (parts.some(items => items.length < 1 || items.length > 3 || items.some(item => !item.trim()))) return '请选择有效的省、市或区县';
  if (new Set(parts.map(items => items.join('·'))).size !== parts.length) return '实际负责区域不能重复添加';
  if (validateRegion && parts.some(items => !validateRegion(items.join(' '), items.length))) return '请选择有效的省、市或区县';
  return '';
}

export function validateAgentOpening(draft, context) {
  const {
    agents, applications = [], invitations = [], customers, contracts, levels, excludedApplicationId = '', excludedAgentId = '', today = '2026-11-04', validateRegion,
  } = context;
  const errors = {};
  const name = String(draft.agentName ?? '').trim();
  const username = String(draft.username ?? '').trim();
  const phone = String(draft.phone ?? '').trim();
  const password = String(draft.password ?? '');
  const customer = getCustomer(customers, draft.customerId);
  const level = levels.find((item) => item.id === draft.levelId);
  const regions = Array.isArray(draft.actualRegions) ? draft.actualRegions : [];

  if (!name) errors.agentName = '请输入代理商名称';
  else if (name.length < 2 || name.length > 50) errors.agentName = '代理商名称需为2–50个字符';
  else if (agents.some((agent) => !agent.deleted && agent.id !== excludedAgentId && normalize(agent.agentName) === normalize(name))) errors.agentName = '该代理商名称已存在';

  if (!customer) errors.customerId = '请选择所属客户';
  else if (customer.type !== 'AGENT') errors.customerId = '请选择代理商客户';
  else if (agents.some((agent) => !agent.deleted && agent.id !== excludedAgentId && agent.customerId === customer.id)) errors.customerId = '该客户已开户，不能重复开户';
  // 公司主动开户可以结束同客户的旧邀请及待审申请，最终提交统一处理。

  if (!level || level.status !== 'ENABLED') errors.levelId = '请选择启用的代理等级';
  const regionError = validateResponsibleRegions(regions, validateRegion);
  if (regionError) errors.actualRegions = regionError;

  if (!username) errors.username = '请输入用户名';
  else if (!/^[A-Za-z][A-Za-z0-9_]{5,31}$/.test(username)) errors.username = '请输入6–32位字母、数字或下划线，且以字母开头';
  else if (agents.some((agent) => !agent.deleted && agent.id !== excludedAgentId && normalize(agent.username) === normalize(username))
    || applications.some((application) => application.id !== excludedApplicationId && application.status === 'PENDING' && (excludedApplicationId || application.customerId !== draft.customerId) && normalize(application.username) === normalize(username))) {
    errors.username = '该用户名已存在';
  }

  const contactName = String(draft.contactName ?? '').trim();
  if (!contactName) errors.contactName = '请输入联系人姓名';
  else if (contactName.length > 20) errors.contactName = '联系人不能超过20个字符';
  if (!/^1\d{10}$/.test(phone)) errors.phone = '请输入11位手机号';
  if (password && password.length < 8) errors.password = '密码至少8位';
  if (password && password !== draft.confirmPassword) errors.confirmPassword = '两次输入的密码不一致';

  if (!excludedApplicationId && !excludedAgentId && !password) errors.password = '请输入密码';
  if (!excludedAgentId) {
    // 开户和代理商登录均不以合同期限作为前置。
    const contract = getContract(contracts, draft.contractId);
    if (!draft.contractId) errors.contractId = '请选择关联合同';
    else if (!contract || contract.deleted || contract.customerId !== draft.customerId) errors.contractId = '所选合同不存在或不属于该客户，请重新选择';
    else if (!['PAID', 'TRIAL', 'GIFT'].includes(contract.type) || contract.status !== 'ACTIVE') errors.contractId = '所选合同已作废、停用或不可用，请重新选择';
    else if (!hasAgentContractPermission(contract)) errors.contractId = '所选合同未授权代理商端，请在合同管理补充权限后重新保存';
  }
  return errors;
}

export function validateInvitation(draft, invitations, customers, agents) {
  const errors = {};
  const customer = getCustomer(customers, draft.customerId);
  if (!customer) errors.customerId = '请选择所属客户';
  else if (customer.type !== 'AGENT') errors.customerId = '请选择代理商客户';
  else if (agents.some((agent) => !agent.deleted && agent.customerId === customer.id)) errors.customerId = '该客户已建立代理档案';
  else if (invitations.some((invitation) => invitation.customerId === customer.id && activeInvitationStatuses.has(invitation.status))) errors.customerId = '该客户已有有效邀请，请先处理原邀请';
  const contactName = String(draft.contactName ?? '').trim();
  if (!contactName) errors.contactName = '请输入邀请联系人';
  else if (contactName.length > 20) errors.contactName = '联系人不能超过20个字符';
  if (!/^1\d{10}$/.test(String(draft.phone ?? ''))) errors.phone = '请输入11位手机号';
  if (!draft.expiresAt) errors.expiresAt = '请选择邀请链接有效期';
  return errors;
}

export function validateAgentStrategy(draft, productModels, level) {
  const errors = {}, coefficient = Number(level?.supplyPriceCoefficient), moralCoeff = deriveMoralCardCoefficient(level);
  if (!level || level.deleted || !Number.isFinite(coefficient) || coefficient < 0.10 || coefficient > 9.99 || !Number.isFinite(moralCoeff) || moralCoeff < 0.10 || moralCoeff > 9.99)
    errors.levelId = '代理等级或等级代理系数（0.10～9.99）无效，请先完善代理等级策略';
  const authorizedProducts = Array.isArray(draft.authorizedProducts) ? draft.authorizedProducts : [];
  if (!authorizedProducts.length) errors.authorizedProducts = '请至少选择一个启用的产品型号';
  if (new Set(authorizedProducts.map(x => x.productId)).size !== authorizedProducts.length) errors.authorizedProducts = '产品型号不能重复授权';
  authorizedProducts.forEach(({ productId }) => {
    const product = productModels.find(item => !item.deleted && item.id === productId);
    if (!product) { errors[`product-${productId}`] = '产品型号不存在，请重新选择'; return; }
    if (product.status !== '启用' || product.legacyIncomplete) {
      errors[`product-${productId}`] = `所选产品“${product.modelName}”已停用，请取消勾选后再提交`;
      return;
    }
    const computedPrice = productChannelPrice(product, level);
    const maxP = Number(product.maxPrice);
    if (!errors.levelId) {
      if (!Number.isFinite(computedPrice) || computedPrice < 0.01) {
        errors[`product-${productId}`] = `型号「${product.modelName}（${product.modelCode || productId}）」折后渠道拿货价 ¥${Number(computedPrice || 0).toFixed(2)} 低于 ¥0.01 下限，请先调整产品定价或代理等级系数`;
      } else if (!Number.isFinite(maxP) || computedPrice > maxP) {
        errors[`product-${productId}`] = `型号「${product.modelName}（${product.modelCode || productId}）」折后渠道拿货价 ¥${computedPrice.toFixed(2)} 高于该型号最高销售价 ¥${Number.isFinite(maxP) ? maxP.toFixed(2) : '--'}，请先调整产品定价或代理等级系数`;
      }
    }
  });
  return errors;
}

export function buildAgentFromOpening(draft, level, source, nowLabel = '刚刚') {
  return {
    id: `agent-${Date.now()}`,
    agentName: draft.agentName.trim(),
    source,
    customerId: draft.customerId,
    contactName: draft.contactName.trim(),
    phone: draft.phone.trim(),
    levelId: draft.levelId,
    actualRegionLevel: ({ 1: 'PROVINCE', 2: 'CITY', 3: 'DISTRICT' })[draft.actualRegions[0].split('·').length],
    actualRegions: [...draft.actualRegions],
    contractId: draft.contractId,
    username: draft.username.trim(),
    manualDisabled: false,
    schoolCount: 0,
    strategySource: 'LEVEL',
    supplyPriceCoefficient: Number(level.supplyPriceCoefficient),
    authorizedProducts: level.authorizedProductIds.map((productId) => ({ productId })),
    lastLoginAt: '--',
    createdBy: '范越',
    createdAt: nowLabel,
    logs: [{
      id: `log-${Date.now()}`,
      action: source === '公司新增' ? '公司新增并开户' : '审核通过并开户',
      detail: `关联合同，继承${level.name}策略；账号期限与权限读取合同`,
      operator: '范越',
      operatedAt: nowLabel,
    }],
  };
}
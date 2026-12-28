export const INITIAL_AGENT_LEVELS = [
  {
    id: 'level-a',
    name: 'A级代理',
    description: '重点区域代理',
    sortOrder: 10,
    authorizedProductIds: ['product-k3', 'product-k5', 'product-s2', 'product-mc-qr-1', 'product-mc-rfid-1'],
    supplyPriceCoefficient: 0.9,
    moralCardCoefficient: 0.9,
    moralCardDiscountPct: 90,
    status: 'ENABLED',
    remark: '适用于重点推广渠道，开放智能校徽与德育点评卡全系型号',
    linkedAgentCount: 3,
    createdBy: '范越',
    createdAt: '2026-08-18 09:30',
    updatedBy: '范越',
    updatedAt: '2026-10-26 16:20',
    __mcSeeded: true,
  },
  {
    id: 'level-b',
    name: 'B级代理',
    description: '常规渠道代理',
    sortOrder: 20,
    authorizedProductIds: ['product-k3', 'product-s2', 'product-mc-qr-1', 'product-mc-rfid-1'],
    supplyPriceCoefficient: 1,
    moralCardCoefficient: 1,
    moralCardDiscountPct: 100,
    status: 'ENABLED',
    remark: '适用于常规推广渠道，开放主力校徽与标准德育点评卡型号',
    linkedAgentCount: 2,
    createdBy: '范越',
    createdAt: '2026-08-18 09:35',
    updatedBy: '范越',
    updatedAt: '2026-10-25 14:05',
    __mcSeeded: true,
  },
  {
    id: 'level-c',
    name: 'C级代理',
    description: '培育期代理',
    sortOrder: 30,
    authorizedProductIds: ['product-s2'],
    supplyPriceCoefficient: 1.05,
    moralCardCoefficient: 1,
    moralCardDiscountPct: 100,
    status: 'DISABLED',
    remark: '试运营阶段，仅开放基础型号',
    linkedAgentCount: 0,
    createdBy: '范越',
    createdAt: '2026-08-18 09:40',
    updatedBy: '范越',
    updatedAt: '2026-10-20 10:18',
  },
];

export const INITIAL_LINKED_AGENTS = [
  {
    agentId: 'agent-hangzhou-qihang',
    agentName: '杭州启航教育科技有限公司',
    levelId: 'level-a',
    actualRegionScopeLevel: 'PROVINCE',
    actualRegions: ['浙江省'],
    authorizedProductIds: ['product-k3', 'product-k5'],
    supplyPriceCoefficient: 0.9,
    hasProductOverride: true,
    hasCoefficientOverride: false,
  },
  {
    agentId: 'agent-zhejiang-youxue',
    agentName: '浙江优学科技有限公司',
    levelId: 'level-a',
    actualRegionScopeLevel: 'CITY',
    actualRegions: ['浙江省·杭州市'],
    authorizedProductIds: ['product-k3', 'product-k5', 'product-s2'],
    supplyPriceCoefficient: 0.9,
    hasProductOverride: false,
    hasCoefficientOverride: false,
  },
  {
    agentId: 'agent-jinhua-zhihui',
    agentName: '金华智汇校园服务有限公司',
    levelId: 'level-a',
    actualRegionScopeLevel: 'CITY',
    actualRegions: ['浙江省·金华市'],
    authorizedProductIds: ['product-k3', 'product-k5', 'product-s2'],
    supplyPriceCoefficient: 0.9,
    hasProductOverride: false,
    hasCoefficientOverride: false,
  },
  {
    agentId: 'agent-suzhou-borui',
    agentName: '苏州博睿校园服务有限公司',
    levelId: 'level-b',
    actualRegionScopeLevel: 'CITY',
    actualRegions: ['江苏省·苏州市'],
    authorizedProductIds: ['product-k3', 'product-s2'],
    supplyPriceCoefficient: 1,
    hasProductOverride: false,
    hasCoefficientOverride: false,
  },
  {
    agentId: 'agent-ningbo-yunqi',
    agentName: '宁波云启教育科技有限公司',
    levelId: 'level-b',
    actualRegionScopeLevel: 'CITY',
    actualRegions: ['浙江省·宁波市'],
    authorizedProductIds: ['product-k3'],
    supplyPriceCoefficient: 1,
    hasProductOverride: true,
    hasCoefficientOverride: false,
  },
];

export const EMPTY_AGENT_LEVEL_DRAFT = {
  id: '',
  name: '',
  description: '',
  sortOrder: '10',
  authorizedProductIds: [],
  supplyPriceCoefficient: '1.00',
  moralCardCoefficient: '1.00',
  moralCardDiscountPct: '100.00',
  status: 'ENABLED',
  remark: '',
  linkedAgentCount: 0,
};

export function deriveMoralCardCoefficient(level) {
  const c = Number(level?.moralCardCoefficient);
  if (Number.isFinite(c) && c >= 0.10 && c <= 9.99) {
    return Number(c.toFixed(2));
  }
  const pct = Number(level?.moralCardDiscountPct);
  if (Number.isFinite(pct) && pct >= 10 && pct <= 999) {
    return Number((pct / 100).toFixed(2));
  }
  const supply = Number(level?.supplyPriceCoefficient);
  if (Number.isFinite(supply) && supply >= 0.10 && supply <= 9.99) {
    return Number(supply.toFixed(2));
  }
  return 1.00;
}

export function deriveMoralDiscountPct(level) {
  return Number((deriveMoralCardCoefficient(level) * 100).toFixed(2));
}

const normalize = (value) => String(value ?? '').trim().toLocaleLowerCase('zh-CN');
const coefficientPattern = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/;

function isMoralCardProduct(p) {
  if (!p || p.deleted) return false;
  const cat = String(p.category ?? '');
  return p.productType === '德育点评卡类' || cat.startsWith('RFID') || cat.startsWith('二维码');
}

export function validateAgentLevel(draft, levels, productModels, originalLevel = null) {
  const errors = {};
  const name = String(draft.name ?? '').trim();
  const description = String(draft.description ?? '').trim();
  const remark = String(draft.remark ?? '').trim();
  const sortOrder = Number(draft.sortOrder);
  const coefficientText = String(draft.supplyPriceCoefficient ?? '').trim();
  const moralCoeffRaw = draft.moralCardCoefficient !== undefined && draft.moralCardCoefficient !== null && String(draft.moralCardCoefficient).trim() !== ''
    ? String(draft.moralCardCoefficient).trim()
    : (draft.moralCardDiscountPct !== undefined && draft.moralCardDiscountPct !== null && String(draft.moralCardDiscountPct).trim() !== ''
      ? (Number(draft.moralCardDiscountPct) / 100).toFixed(2)
      : '');

  if (!name) errors.name = '请输入等级名称';
  else if (name.length < 2 || name.length > 20) errors.name = '等级名称需为2–20个字符';
  else if (levels.some((level) => level.id !== draft.id && normalize(level.name) === normalize(name))) errors.name = '该等级名称已存在';

  if (description.length > 50) errors.description = '等级说明不能超过50个字符';
  if (!Number.isInteger(sortOrder) || sortOrder < 1 || sortOrder > 999) errors.sortOrder = '请输入1–999的整数';

  const selectedIds = Array.isArray(draft.authorizedProductIds) ? draft.authorizedProductIds : [];
  if (!selectedIds.length) errors.authorizedProductIds = '请至少选择一个启用的产品型号';
  else {
    const disabledProducts = selectedIds
      .map((id) => productModels.find((item) => item.id === id))
      .filter((product) => !product || product.status !== '启用' || product.legacyIncomplete);
    if (disabledProducts.length) {
      const names = disabledProducts.map((p) => p?.modelName || '未知型号').join('、');
      errors.authorizedProductIds = `所选产品包含已停用或不可用型号（${names}），请取消勾选后再提交`;
    }
  }

  const coefficient = Number(coefficientText);
  if (!coefficientText) errors.supplyPriceCoefficient = '请输入校徽代理系数';
  else if (!coefficientPattern.test(coefficientText) || coefficient < 0.10 || coefficient > 9.99) {
    errors.supplyPriceCoefficient = '校徽代理系数须为 0.10～9.99 的数字（最多两位小数）';
  }

  const moralCoeff = Number(moralCoeffRaw);
  if (!moralCoeffRaw) {
    errors.moralCardCoefficient = '请输入点评卡代理系数';
  } else if (!coefficientPattern.test(moralCoeffRaw) || moralCoeff < 0.10 || moralCoeff > 9.99) {
    errors.moralCardCoefficient = '点评卡代理系数须为 0.10～9.99 的数字（最多两位小数）';
  } else {
    const selectedMoralModels = selectedIds
      .map((id) => productModels.find((item) => item.id === id))
      .filter(isMoralCardProduct);
    const conflictIssues = [];
    selectedMoralModels.forEach((p) => {
      const base = Number(p.supplyPrice);
      const maxP = Number(p.maxPrice);
      if (!Number.isFinite(base)) return;
      const channelUnit = Number((base * moralCoeff).toFixed(2));
      if (channelUnit < 0.01) {
        conflictIssues.push(`型号「${p.modelName}（${p.modelCode || p.id}）」折后渠道拿货价 ¥${channelUnit.toFixed(2)} 低于 ¥0.01 下限`);
      } else if (Number.isFinite(maxP) && channelUnit > maxP) {
        conflictIssues.push(`型号「${p.modelName}（${p.modelCode || p.id}）」折后渠道拿货价 ¥${channelUnit.toFixed(2)} 超出最高销售价 ¥${maxP.toFixed(2)}`);
      }
    });
    if (conflictIssues.length) {
      errors.moralCardCoefficient = `点评卡代理系数价格越界：${conflictIssues.join('；')}，请调整系数或型号定价`;
    }
  }

  if (!['ENABLED', 'DISABLED'].includes(draft.status)) errors.status = '请选择状态';
  if (remark.length > 200) errors.remark = '备注不能超过200个字符';
  return errors;
}

export function filterAndSortAgentLevels(levels, filters) {
  const keyword = normalize(filters.keyword);
  return levels
    .filter((level) => {
      const matchesKeyword = !keyword || normalize(level.name).includes(keyword);
      const matchesStatus = !filters.status || filters.status === '全部' || level.status === filters.status;
      return matchesKeyword && matchesStatus;
    })
    .sort((left, right) => Number(left.sortOrder) - Number(right.sortOrder)
      || String(left.createdAt).localeCompare(String(right.createdAt)));
}

export function calculateAgentLevelChangeImpact(currentLevel, nextLevel, linkedAgents) {
  const fieldLabels = {
    name: '等级名称',
    description: '等级说明',
    sortOrder: '排序',
    authorizedProductIds: '默认产品授权',
    supplyPriceCoefficient: '校徽代理系数',
    moralCardCoefficient: '点评卡代理系数',
    status: '状态',
    remark: '备注',
  };
  const arrayEqual = (left = [], right = []) => left.length === right.length && left.every((item) => right.includes(item));
  const changedFields = Object.entries(fieldLabels)
    .filter(([key]) => key === 'authorizedProductIds'
      ? !arrayEqual(currentLevel[key], nextLevel[key])
      : key === 'moralCardCoefficient'
        ? deriveMoralCardCoefficient(currentLevel).toFixed(2) !== deriveMoralCardCoefficient(nextLevel).toFixed(2)
        : String(currentLevel[key] ?? '') !== String(nextLevel[key] ?? ''))
    .map(([, label]) => label);
  const removedProductIds = currentLevel.authorizedProductIds.filter((id) => !nextLevel.authorizedProductIds.includes(id));
  const agents = linkedAgents.filter((agent) => agent.levelId === currentLevel.id);
  const overwrittenOverrideCount = agents.filter((agent) => agent.hasProductOverride).length;

  return {
    affectedAgentCount: agents.length,
    changedFields,
    removedProductIds,
    overwrittenOverrideCount,
  };
}

export function syncLinkedAgentStrategies(linkedAgents, level) {
  return linkedAgents.map((agent) => agent.levelId === level.id ? {
    ...agent,
    authorizedProductIds: agent.hasProductOverride ? [...agent.authorizedProductIds] : [...level.authorizedProductIds],
    supplyPriceCoefficient: Number(level.supplyPriceCoefficient),
    moralCardCoefficient: deriveMoralCardCoefficient(level),
    moralCardDiscountPct: deriveMoralDiscountPct(level),
    hasProductOverride: !!agent.hasProductOverride,
    hasCoefficientOverride: false,
  } : agent);
}
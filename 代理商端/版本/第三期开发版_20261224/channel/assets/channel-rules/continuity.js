// 渠道价只取当前代理等级系数，销售上限只取产品最高销售价；金额按分比较。
const cents = x => Math.round(Number(x) * 100);
export function channelPrice(base, coefficient) {
  if (!Number.isFinite(Number(base)) || !Number.isFinite(Number(coefficient))) return NaN;
  return Math.round(cents(base) * Math.round(Number(coefficient) * 100) / 100) / 100;
}
const sameIds = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
export function productCoefficient(agent, productId, levels = []) {
  const level = levels.find(x => !x.deleted && x.id === agent?.levelId);
  const coefficient = Number(level?.supplyPriceCoefficient ?? NaN);
  return Number.isFinite(coefficient) && coefficient >= 0.01 && coefficient <= 9.99 ? coefficient : NaN;
}
// 单独维护的产品授权继续保留；价格没有逐代理例外。
export function agentPolicyOverrides(agent, level) {
  return { products: agent.policyOverrides?.products ?? (agent.strategySource === 'CUSTOM'
    && !sameIds((agent.authorizedProducts || []).map(x => x.productId), level?.authorizedProductIds || [])) };
}
export function normalizeAgentPricing(agent, level) {
  const next = structuredClone(agent), flags = agentPolicyOverrides(agent, level);
  // 保留兼容字段作为等级镜像，价格计算始终直接读取等级。
  next.supplyPriceCoefficient = level && !level.deleted ? Number(level.supplyPriceCoefficient) : null;
  next.policyOverrides = flags;
  next.strategySource = flags.products ? 'CUSTOM' : 'LEVEL';
  next.authorizedProducts = (next.authorizedProducts || []).map(auth => {
    const clean = { ...auth };
    for (const key of ['saleLimit', 'supplyPriceCoefficient', 'saleLimitOverride', 'coefficientOverride']) delete clean[key];
    return clean;
  });
  return next;
}
export function projectAgentLevel(agent, previousLevel, level, products, restoreAuthorization = false) {
  const flags = restoreAuthorization ? { products: false } : agentPolicyOverrides(agent, previousLevel);
  const next = normalizeAgentPricing({ ...agent, levelId: level.id, policyOverrides: flags }, level);
  const ids = flags.products ? agent.authorizedProducts.map(x => x.productId) : level.authorizedProductIds;
  next.authorizedProducts = ids.map(productId => ({ productId }));
  return next;
}
export function agentLevelPriceImpacts(before, after, products, levels) {
  return [...new Set([...before.authorizedProducts, ...after.authorizedProducts].map(x => x.productId))].map(productId => {
    const product = products.find(x => x.id === productId), oldAuth = before.authorizedProducts.find(x => x.productId === productId), newAuth = after.authorizedProducts.find(x => x.productId === productId);
    const range = (agent, auth) => auth && product ? { channel: channelPrice(product.supplyPrice, productCoefficient(agent, productId, levels)), limit: Number(product.maxPrice) } : null;
    const oldRange = range(before, oldAuth), newRange = range(after, newAuth);
    return { productId, productName: product?.modelName || productId, oldChannelPrice: oldRange?.channel, newChannelPrice: newRange?.channel,
      oldSaleLimit: oldRange?.limit, newSaleLimit: newRange?.limit, authorization: !oldAuth ? '新增授权' : !newAuth ? '移除授权' : '保留授权', priceIssue: !!newRange && (!Number.isFinite(newRange.channel) || newRange.channel > newRange.limit) };
  });
}
export function productPricingImpacts(before, after, levels, agents) {
  const impacts = [];
  function add(ownerType, owner, coefficient) {
    const oldChannelPrice = channelPrice(before.supplyPrice, coefficient), newChannelPrice = channelPrice(after.supplyPrice, coefficient);
    impacts.push({ ownerType, ownerId: owner.id, ownerName: ownerType === 'LEVEL' ? owner.name : owner.agentName,
      oldCoefficient: coefficient, newCoefficient: coefficient, oldChannelPrice, newChannelPrice,
      oldSaleLimit: Number(before.maxPrice), newSaleLimit: Number(after.maxPrice),
      priceIssue: newChannelPrice > Number(after.maxPrice) });
  }
  levels.filter(x => !x.deleted && x.authorizedProductIds.includes(after.id)).forEach(x => add('LEVEL', x, Number(x.supplyPriceCoefficient)));
  agents.filter(x => !x.deleted && x.authorizedProducts.some(a => a.productId === after.id))
    .forEach(x => add('AGENT', x, productCoefficient(x, after.id, levels)));
  return impacts.sort((a, b) => (a.ownerType + ':' + a.ownerId).localeCompare(b.ownerType + ':' + b.ownerId));
}
export function priceConflicts(products, levels, agents, target = {}, details = null) {
  const conflicts = [];
  function check(owner, ids, coefficient, ownerType, ownerId) {
    const report = (message, extra = {}) => {
      conflicts.push(message);
      details?.push({ ownerType, ownerId, ownerName: owner, ...extra });
    };
    if (!Number.isFinite(coefficient) || coefficient < 0.01 || coefficient > 9.99) {
      report(`${owner}：代理等级或等级供货系数无效，请先完善等级`, { reason: '等级或供货系数无效' }); return;
    }
    for (const id of ids) {
      if (target.productId && target.productId !== id) continue;
      const product = products.find(x => !x.deleted && x.id === id);
      if (!product) { report(`${owner}：授权型号不存在，请先调整产品授权`, { productId: id, reason: '授权型号不存在' }); continue; }
      const channel = cents(channelPrice(product.supplyPrice, coefficient)), max = cents(product.maxPrice);
      if (!Number.isFinite(channel) || !Number.isFinite(max) || channel > max)
        report(`${owner}／${product.modelName}：渠道价¥${(channel / 100).toFixed(2)}超过产品最高销售价¥${(max / 100).toFixed(2)}`,
          { productId: id, productName: product.modelName, channelPrice: Number.isFinite(channel) ? channel / 100 : null,
            maxPrice: Number.isFinite(max) ? max / 100 : null, reason: Number.isFinite(channel) && Number.isFinite(max) ? '渠道价超出最高销售价' : '产品价格资料无效' });
    }
  }
  if (!target.agentOnly) levels.filter(x => !x.deleted && (!target.levelId || x.id === target.levelId)).forEach(x => check(x.name, x.authorizedProductIds, Number(x.supplyPriceCoefficient), 'LEVEL', x.id));
  agents.filter(x => !x.deleted && (!target.levelId || x.levelId === target.levelId)).forEach(x => check(x.agentName, x.authorizedProducts.map(p => p.productId), productCoefficient(x, '', levels), 'AGENT', x.id));
  return conflicts;
}
export function isNewActivity(prior, next, cycle) {
  return !prior || !prior.enabled && next.enabled || Number(next.start) < Number(prior.start) || Number(next.end) > Number(prior.end)
    || Boolean(prior.policyCycle && prior.policyCycle !== cycle);
}
export function canKeepPackage(prior, next) {
  if (!prior || !next.packageId || prior.packageId !== next.packageId || prior.productId !== next.productId || cents(prior.price) !== cents(next.price)) return false;
  // 公司调价不强迫已有套餐重定价；活动范围或日期变化也不改写原售价。
  return true;
}

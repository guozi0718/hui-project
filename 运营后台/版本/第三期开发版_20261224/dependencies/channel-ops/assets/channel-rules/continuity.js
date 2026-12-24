// 渠道价只取当前代理等级策略（智能校徽用拿货基准价系数，德育点评卡用点评卡等级折扣%），销售上限只取产品最高销售价；金额按分比较。
const cents = x => Math.round(Number(x) * 100);
function isMoralProduct(product) {
  if (!product) return false;
  const cat = String(product.category ?? '');
  return product.productType === '德育点评卡类' || cat.startsWith('RFID') || cat.startsWith('二维码');
}
export function deriveMoralDiscountPct(level) {
  const explicit = Number(level?.moralCardDiscountPct);
  if (Number.isFinite(explicit) && explicit >= 0.01 && explicit <= 100) return Number(explicit.toFixed(2));
  const coeff = Number(level?.supplyPriceCoefficient);
  if (!Number.isFinite(coeff) || coeff <= 0) return 100;
  return coeff > 1 ? 100 : Math.max(0.01, Number((coeff * 100).toFixed(2)));
}
export function channelPrice(base, coefficient) {
  if (!Number.isFinite(Number(base)) || !Number.isFinite(Number(coefficient))) return NaN;
  return Math.round(cents(base) * Math.round(Number(coefficient) * 100) / 100) / 100;
}
export function moralChannelPrice(base, discountPct) {
  if (!Number.isFinite(Number(base)) || !Number.isFinite(Number(discountPct)) || Number(discountPct) < 0.01 || Number(discountPct) > 100) return NaN;
  return Number(((Number(base) * Number(discountPct)) / 100).toFixed(2));
}
export function productChannelPrice(product, level) {
  if (!product || !level || level.deleted) return NaN;
  if (isMoralProduct(product)) return moralChannelPrice(product.supplyPrice, deriveMoralDiscountPct(level));
  const coeff = Number(level.supplyPriceCoefficient ?? NaN);
  return Number.isFinite(coeff) && coeff >= 0.01 && coeff <= 9.99 ? channelPrice(product.supplyPrice, coeff) : NaN;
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
  next.moralCardDiscountPct = level && !level.deleted ? deriveMoralDiscountPct(level) : null;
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
    const range = (agent, auth) => {
      if (!auth || !product) return null;
      const lvl = levels.find(x => !x.deleted && x.id === agent?.levelId);
      return { channel: productChannelPrice(product, lvl), limit: Number(product.maxPrice) };
    };
    const oldRange = range(before, oldAuth), newRange = range(after, newAuth);
    return { productId, productName: product?.modelName || productId, oldChannelPrice: oldRange?.channel, newChannelPrice: newRange?.channel,
      oldSaleLimit: oldRange?.limit, newSaleLimit: newRange?.limit, authorization: !oldAuth ? '新增授权' : !newAuth ? '移除授权' : '保留授权', priceIssue: !!newRange && (!Number.isFinite(newRange.channel) || newRange.channel > newRange.limit) };
  });
}
export function productPricingImpacts(before, after, levels, agents) {
  const impacts = [];
  const moral = isMoralProduct(after);
  function add(ownerType, owner, levelObj) {
    const coeffOrRatio = moral ? Number((deriveMoralDiscountPct(levelObj) / 100).toFixed(4)) : Number(levelObj?.supplyPriceCoefficient ?? NaN);
    const oldChannelPrice = productChannelPrice(before, levelObj), newChannelPrice = productChannelPrice(after, levelObj);
    impacts.push({ ownerType, ownerId: owner.id, ownerName: ownerType === 'LEVEL' ? owner.name : owner.agentName,
      oldCoefficient: coeffOrRatio, newCoefficient: coeffOrRatio,
      rateLabel: moral ? `${deriveMoralDiscountPct(levelObj).toFixed(2)}%` : Number(levelObj?.supplyPriceCoefficient ?? 0).toFixed(2),
      oldChannelPrice, newChannelPrice,
      oldSaleLimit: Number(before.maxPrice), newSaleLimit: Number(after.maxPrice),
      priceIssue: newChannelPrice > Number(after.maxPrice) || (moral && newChannelPrice < 0.01) });
  }
  levels.filter(x => !x.deleted && x.authorizedProductIds.includes(after.id)).forEach(x => add('LEVEL', x, x));
  agents.filter(x => !x.deleted && x.authorizedProducts.some(a => a.productId === after.id))
    .forEach(x => add('AGENT', x, levels.find(l => !l.deleted && l.id === x.levelId)));
  return impacts.sort((a, b) => (a.ownerType + ':' + a.ownerId).localeCompare(b.ownerType + ':' + b.ownerId));
}
export function priceConflicts(products, levels, agents, target = {}, details = null) {
  const conflicts = [];
  function check(owner, ids, levelObj, ownerType, ownerId) {
    const report = (message, extra = {}) => {
      conflicts.push(message);
      details?.push({ ownerType, ownerId, ownerName: owner, ...extra });
    };
    const coefficient = Number(levelObj?.supplyPriceCoefficient ?? NaN);
    if (!levelObj || !Number.isFinite(coefficient) || coefficient < 0.01 || coefficient > 9.99) {
      report(`${owner}：代理等级或等级供货系数无效，请先完善等级`, { reason: '等级或供货系数无效' }); return;
    }
    const discountPct = deriveMoralDiscountPct(levelObj);
    if (!Number.isFinite(discountPct) || discountPct < 0.01 || discountPct > 100) {
      report(`${owner}：点评卡等级折扣无效，请先完善等级`, { reason: '点评卡等级折扣无效' }); return;
    }
    for (const id of ids) {
      if (target.productId && target.productId !== id) continue;
      const product = products.find(x => !x.deleted && x.id === id);
      if (!product) { report(`${owner}：授权型号不存在，请先调整产品授权`, { productId: id, reason: '授权型号不存在' }); continue; }
      const chVal = productChannelPrice(product, levelObj);
      const channel = cents(chVal), max = cents(product.maxPrice);
      if (isMoralProduct(product) && Number.isFinite(channel) && channel < 1) {
        report(`${owner}／${product.modelName}：折后渠道价¥${(channel / 100).toFixed(2)}低于¥0.01`,
          { productId: id, productName: product.modelName, channelPrice: channel / 100, maxPrice: max / 100, reason: '折后渠道价低于¥0.01' });
        continue;
      }
      if (!Number.isFinite(channel) || !Number.isFinite(max) || channel > max)
        report(`${owner}／${product.modelName}：渠道价¥${(channel / 100).toFixed(2)}超过产品最高销售价¥${(max / 100).toFixed(2)}`,
          { productId: id, productName: product.modelName, channelPrice: Number.isFinite(channel) ? channel / 100 : null,
            maxPrice: Number.isFinite(max) ? max / 100 : null, reason: Number.isFinite(channel) && Number.isFinite(max) ? '渠道价超出最高销售价' : '产品价格资料无效' });
    }
  }
  if (!target.agentOnly) levels.filter(x => !x.deleted && (!target.levelId || x.id === target.levelId)).forEach(x => check(x.name, x.authorizedProductIds, x, 'LEVEL', x.id));
  agents.filter(x => !x.deleted && (!target.levelId || x.levelId === target.levelId)).forEach(x => check(x.agentName, x.authorizedProducts.map(p => p.productId), levels.find(l => !l.deleted && l.id === x.levelId), 'AGENT', x.id));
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

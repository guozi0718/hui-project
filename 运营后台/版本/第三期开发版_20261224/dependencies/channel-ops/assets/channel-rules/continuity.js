// 渠道价统一取当前代理等级双系数（智能校徽用校徽代理系数，德育点评卡用点评卡代理系数，范围均为 0.10～9.99），销售上限取产品最高销售价；金额按分比较。
const cents = x => Math.round(Number(x) * 100);
export function isMoralProduct(product) {
  if (!product) return false;
  const cat = String(product.category ?? '');
  return product.productType === '德育点评卡类' || cat.startsWith('RFID') || cat.startsWith('二维码');
}
export function deriveMoralCardCoefficient(level) {
  const c = Number(level?.moralCardCoefficient);
  if (Number.isFinite(c) && c >= 0.10 && c <= 9.99) return Number(c.toFixed(2));
  const pct = Number(level?.moralCardDiscountPct);
  if (Number.isFinite(pct) && pct >= 10 && pct <= 999) return Number((pct / 100).toFixed(2));
  const supply = Number(level?.supplyPriceCoefficient);
  if (Number.isFinite(supply) && supply >= 0.10 && supply <= 9.99) return Number(supply.toFixed(2));
  return 1.00;
}
export function deriveMoralDiscountPct(level) {
  return Number((deriveMoralCardCoefficient(level) * 100).toFixed(2));
}
export function channelPrice(base, coefficient) {
  if (!Number.isFinite(Number(base)) || !Number.isFinite(Number(coefficient))) return NaN;
  return Math.round(cents(base) * Math.round(Number(coefficient) * 100) / 100) / 100;
}
export function moralChannelPrice(base, moralCoefficient) {
  const coeff = Number(moralCoefficient);
  if (!Number.isFinite(Number(base)) || !Number.isFinite(coeff) || coeff < 0.10 || coeff > 9.99) return NaN;
  return channelPrice(base, coeff);
}
export function productChannelPrice(product, level) {
  if (!product || !level || level.deleted) return NaN;
  if (isMoralProduct(product)) return moralChannelPrice(product.supplyPrice, deriveMoralCardCoefficient(level));
  const coeff = Number(level.supplyPriceCoefficient ?? NaN);
  return Number.isFinite(coeff) && coeff >= 0.10 && coeff <= 9.99 ? channelPrice(product.supplyPrice, coeff) : NaN;
}
const sameIds = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
export function productCoefficient(agent, productId, levels = [], products = []) {
  const level = levels.find(x => !x.deleted && x.id === agent?.levelId);
  const p = products.find(x => x.id === productId);
  if (p && isMoralProduct(p)) return level ? deriveMoralCardCoefficient(level) : NaN;
  const coefficient = Number(level?.supplyPriceCoefficient ?? NaN);
  return Number.isFinite(coefficient) && coefficient >= 0.10 && coefficient <= 9.99 ? coefficient : NaN;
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
  next.moralCardCoefficient = level && !level.deleted ? deriveMoralCardCoefficient(level) : null;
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
      oldSaleLimit: oldRange?.limit, newSaleLimit: newRange?.limit, authorization: !oldAuth ? '新增授权' : !newAuth ? '移除授权' : '保留授权', priceIssue: !!newRange && (!Number.isFinite(newRange.channel) || newRange.channel < 0.01 || newRange.channel > newRange.limit) };
  });
}
export function productPricingImpacts(before, after, levels, agents) {
  const impacts = [];
  const moral = isMoralProduct(after);
  function add(ownerType, owner, levelObj) {
    const coeffVal = moral ? deriveMoralCardCoefficient(levelObj) : Number(levelObj?.supplyPriceCoefficient ?? NaN);
    const oldChannelPrice = productChannelPrice(before, levelObj), newChannelPrice = productChannelPrice(after, levelObj);
    impacts.push({ ownerType, ownerId: owner.id, ownerName: ownerType === 'LEVEL' ? owner.name : owner.agentName,
      oldCoefficient: coeffVal, newCoefficient: coeffVal,
      rateLabel: Number.isFinite(coeffVal) ? coeffVal.toFixed(2) : '待完善',
      oldChannelPrice, newChannelPrice,
      oldSaleLimit: Number(before.maxPrice), newSaleLimit: Number(after.maxPrice),
      priceIssue: !Number.isFinite(newChannelPrice) || newChannelPrice < 0.01 || newChannelPrice > Number(after.maxPrice) });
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
    if (!levelObj || !Number.isFinite(coefficient) || coefficient < 0.10 || coefficient > 9.99) {
      report(`${owner}：校徽代理系数无效（须为 0.10～9.99），请先完善等级`, { reason: '校徽代理系数无效' }); return;
    }
    const moralCoeff = deriveMoralCardCoefficient(levelObj);
    if (!Number.isFinite(moralCoeff) || moralCoeff < 0.10 || moralCoeff > 9.99) {
      report(`${owner}：点评卡代理系数无效（须为 0.10～9.99），请先完善等级`, { reason: '点评卡代理系数无效' }); return;
    }
    for (const id of ids) {
      if (target.productId && target.productId !== id) continue;
      const product = products.find(x => !x.deleted && x.id === id);
      if (!product) { report(`${owner}：授权型号不存在，请先调整产品授权`, { productId: id, reason: '授权型号不存在' }); continue; }
      const chVal = productChannelPrice(product, levelObj);
      const channel = cents(chVal), max = cents(product.maxPrice);
      if (Number.isFinite(channel) && channel < 1) {
        report(`${owner}／${product.modelName}（${product.modelCode || id}）：折后渠道拿货价¥${(channel / 100).toFixed(2)}低于¥0.01`,
          { productId: id, productName: `${product.modelName}（${product.modelCode || id}）`, channelPrice: channel / 100, maxPrice: max / 100, reason: '折后渠道拿货价低于¥0.01' });
        continue;
      }
      if (!Number.isFinite(channel) || !Number.isFinite(max) || channel > max)
        report(`${owner}／${product.modelName}（${product.modelCode || id}）：折后渠道拿货价¥${Number.isFinite(channel) ? (channel / 100).toFixed(2) : '--'}超过该型号最高销售价¥${Number.isFinite(max) ? (max / 100).toFixed(2) : '--'}`,
          { productId: id, productName: `${product.modelName}（${product.modelCode || id}）`, channelPrice: Number.isFinite(channel) ? channel / 100 : null,
            maxPrice: Number.isFinite(max) ? max / 100 : null, reason: Number.isFinite(channel) && Number.isFinite(max) ? '折后渠道拿货价超出最高销售价' : '产品价格资料无效' });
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

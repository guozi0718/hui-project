import { Channel as C, S, M, Rules as R, uid, stamp, day, touched, isProductSelectable, splitRegion } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import './channel-persistence.js?v=20261123-customer-owner-filter-r2';
import * as A from './channel-agent-service.js?v=20261123-contract-pages-permissions';
import { relationActionPermission, activityWritePermissions } from './channel-rules/agent-permissions.js';
import * as T from './channel-agent-team.js?v=20261123-contract-pages-permissions';
import { priceConflicts, productPricingImpacts, normalizeAgentPricing, projectAgentLevel, agentLevelPriceImpacts, isNewActivity, canKeepPackage } from './channel-rules/continuity.js?v=20261123-customer-owner-filter-r2';
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const validate = errors => requireThat(!Object.keys(errors).length, Object.values(errors).join('；'));
const find = (rows, id) => rows.find(x => x.id === id && !x.deleted);
export function relationAction(action, args, identity) {
  const captured = structuredClone(args);
  return C.withLatest(() => {
    if (identity) {
      const feature = relationActionPermission(action, captured);
      requireThat(feature && captured[0] === identity.agentId, '当前账号无权执行该操作');
      T.requirePermission(identity.agentId, identity.userId, feature);
    }
    const methods = { submitRelation: A.submitRelation, submitEntry: A.submitEntry, reviewRelation: A.reviewRelation, withdrawRequest: A.withdrawRequest, saveCustomer: A.saveCustomer, removeSchoolCustomer: A.removeSchoolCustomer, saveFiling: A.saveFiling, removeFiling: A.removeFiling, saveAccount: A.saveAccount, removeAccount: A.removeAccount, resetAccountPassword: A.resetAccountPassword };
    requireThat(methods[action], '操作不可用');
    const record = methods[action](...captured);
    return { ok: true, recordId: record?.id };
  });
}
export function reviewEntry(applicationId, mode, reason = '') {
  return C.withLatest(() => {
    const app = find(S.schoolApplications, applicationId);
    requireThat(app?.status === '待审核', '申请已处理或撤回，请刷新列表');
    requireThat(['CREATE_LINK', 'CREATE', 'REJECT'].includes(mode), '请选择有效的处理方式');
    requireThat(reason.trim().length <= 200 && (mode !== 'REJECT' || reason.trim()), '驳回原因必填，审核意见最多200字');
    if (mode === 'REJECT') Object.assign(app, { status: '已驳回', reviewReason: reason.trim(), reviewedAt: stamp(), reviewedBy: '演示运营' });
    else {
      requireThat(!R.School.findDuplicateSchool(app, S.schools), '该学校已存在，不能重复入库，请驳回本次申请');
      let school = { ...structuredClone(R.School.EMPTY_SCHOOL_DRAFT), ...structuredClone(app), id: uid('school'), source: '代理申请', status: '启用', channelRelation: '未建立', currentAgentId: '', currentAgent: '', referenced: false };
      const agent = find(S.agents, app.agentId);
      if (mode === 'CREATE_LINK') {
        requireThat(!C.schoolRelationError(school, agent), C.schoolRelationError(school, agent));
        const access = A.accessFor(agent.id);
        requireThat(access.canApplyEntry && access.canApplyRelationship, '申请代理商的公司合同已撤销入库或合作申请权限；可仅新建学校');
        requireThat(!A.applicationCustomerProblem(app), A.applicationCustomerProblem(app));
      }
      validate(C.validateSchool(school, null)); school = C.saveSchool(school, '代理申请');
      if (mode === 'CREATE_LINK') {
        Object.assign(school, { currentAgentId: agent.id, currentAgent: agent.agentName, channelRelation: '代理', referenced: true });
        A.createEntryCustomer(school, agent, app);
        C.recordAgentChange(agent, '学校关系建立', null, { school, source: '新增学校入库并建立合作', applicationId: app.id });
      }
      Object.assign(app, { status: '已通过', schoolId: school.id, reviewMode: mode, reviewReason: reason.trim(), reviewedAt: stamp(), reviewedBy: '演示运营' });
    }
    logDemo('审核学校入库', app.name, mode); return { ok: true };
  });
}
// Repair only the old CREATE_LINK omission from the original application snapshot.
// Existing/deleted customer records and later ownership changes are never overwritten.
function entryCustomerRepairCandidates() {
  return S.schoolApplications.filter(app => {
    const school = find(S.schools, app.schoolId), agent = find(S.agents, app.agentId);
    return !app.deleted && app.status === '已通过' && app.reviewMode === 'CREATE_LINK'
      && !app.customerId && school?.status === '启用' && agent && school.currentAgentId === agent.id
      && !A.applicationCustomerProblem(app) && !A.customersForSchool(school.id).length
      && !M.customer.some(customer => customer.schoolId === school.id);
  });
}
export async function repairEntryCustomers() {
  if (!entryCustomerRepairCandidates().length) return { ok: true, repaired: 0 };
  return C.withLatest(() => {
    let repaired = 0;
    for (const app of entryCustomerRepairCandidates()) {
      if (A.customersForSchool(app.schoolId).length) continue;
      A.createEntryCustomer(find(S.schools, app.schoolId), find(S.agents, app.agentId), app);
      app.customerRepairSource = 'ENTRY_CREATE_LINK_MISSING_CUSTOMER';
      repaired++;
    }
    return { ok: true, repaired };
  });
}
export function saveSchoolMaster(draft, originalToken = '', confirmationToken = '') {
  const d = structuredClone(draft);
  return C.withLatest(() => {
    requireThat(C.portalMode !== 'AGENT' && window.ZxhFeatureAccess?.canPage?.('schoolData') !== false, '当前无权维护学校基础库');
    const old = find(S.schools, d.id);
    requireThat(!d.id || old, '学校不存在或已删除，请重新打开');
    requireThat(!old || JSON.stringify(old) === originalToken, '学校资料已更新，请重新打开后修改');
    validate(C.validateSchool(d, old));
    const account = C.accountFor(d.id), impact = C.schoolAcademicState(d.id, d);
    const changed = old && ['name', 'creditCode', 'province', 'city', 'district', 'detailAddress', 'schoolSystem', 'enabledStages']
      .some(key => JSON.stringify(old[key]) !== JSON.stringify(d[key]));
    if (account && changed) {
      const token = JSON.stringify([old, d, account.id, account.stages, account.system, impact]);
      if (token !== confirmationToken) return { ok: false, requiresConfirmation: true, confirmationToken: token, impact, accountName: account.username };
    }
    const school = C.saveSchool(d);
    return { ok: true, recordId: school.id };
  });
}
export function levelToken(id) {
  return JSON.stringify([find(S.levels, id), S.agents.filter(x => !x.deleted && x.levelId === id).map(x => [x.id, x.strategySource, x.policyOverrides, x.supplyPriceCoefficient, x.moralCardCoefficient, x.moralCardDiscountPct, x.authorizedProducts]), S.products.map(x => [x.id, x.supplyPrice, x.maxPrice, x.status])]);
}
function collectLevelMinSalePriceConflicts(draft, oldLevel) {
  const pricingConflicts = [];
  if (!oldLevel || !draft?.id) return pricingConflicts;
  const levelAgents = S.agents.filter(x => !x.deleted && x.levelId === draft.id);
  if (!levelAgents.length) return pricingConflicts;
  const agentMap = new Map(levelAgents.map(a => [a.id, a]));
  const badgeCoeff = Number(draft.supplyPriceCoefficient);
  const moralCoeff = R.Level.deriveMoralCardCoefficient(draft);

  // 1) 智能校徽：比较该等级下所有代理商管辖学校已配置校徽套餐的最低销售单价
  const badgeMinByProduct = new Map();
  (S.schools || []).forEach(sc => {
    if (!sc || !agentMap.has(sc.currentAgentId)) return;
    const mSchool = (M.school || []).find(ms => ms && (ms.masterSchoolId === sc.id || ms.name === sc.name));
    const pkgs = Array.isArray(mSchool?.packages) ? mSchool.packages : [];
    pkgs.forEach(pkg => {
      const pId = pkg?.productId;
      const sale = Number(pkg?.price);
      if (!pId || !Number.isFinite(sale) || sale <= 0) return;
      const cur = badgeMinByProduct.get(pId);
      if (!cur || sale < cur.minSale) {
        badgeMinByProduct.set(pId, {
          minSale: sale,
          agentName: agentMap.get(sc.currentAgentId)?.name || '关联代理商',
          schoolName: sc.name || mSchool?.name || '学校',
          pkgName: pkg.name || pkg.style || '校徽套餐',
        });
      }
    });
  });

  badgeMinByProduct.forEach((info, productId) => {
    const p = find(S.products, productId);
    if (!p || p.deleted) return;
    const base = Number(p.supplyPrice);
    if (!Number.isFinite(base)) return;
    const newCh = Number((base * badgeCoeff).toFixed(2));
    if (Math.round(newCh * 100) > Math.round(info.minSale * 100)) {
      pricingConflicts.push({
        ownerType: 'AGENT',
        ownerName: info.agentName,
        productName: p.modelName || p.modelCode || productId,
        channelPrice: newCh,
        maxPrice: info.minSale,
        reason: `校徽渠道拿货价（¥${newCh.toFixed(2)}）高于该等级代理商套餐最低销售单价（${info.schoolName}·${info.pkgName} ¥${info.minSale.toFixed(2)}）`,
      });
    }
  });

  // 2) 德育点评卡：比较该等级下所有代理商管辖学校已配置点评卡套餐中存在对外销售单价的最低售价
  let moralPkgStore = null;
  try {
    const raw = localStorage.getItem('zxh_phase2_moral_card_packages_v3') || localStorage.getItem('zxh_phase2_moral_card_packages_v2');
    if (raw) moralPkgStore = JSON.parse(raw);
  } catch {}
  const moralMinByProduct = new Map();
  if (moralPkgStore && typeof moralPkgStore === 'object') {
    (S.schools || []).forEach(sc => {
      if (!sc || !agentMap.has(sc.currentAgentId)) return;
      const cfg = moralPkgStore[`school:${sc.id}`] || moralPkgStore[sc.id] || null;
      const pkgs = Array.isArray(cfg?.packages) ? cfg.packages : [];
      pkgs.forEach(pkg => {
        const pId = pkg?.productId;
        const sale = Number(pkg?.salePrice ?? pkg?.price);
        if (!pId || !Number.isFinite(sale) || sale <= 0) return;
        const cur = moralMinByProduct.get(pId);
        if (!cur || sale < cur.minSale) {
          moralMinByProduct.set(pId, {
            minSale: sale,
            agentName: agentMap.get(sc.currentAgentId)?.name || '关联代理商',
            schoolName: sc.name || '学校',
            pkgName: pkg.name || '点评卡套餐',
          });
        }
      });
    });
  }

  moralMinByProduct.forEach((info, productId) => {
    const p = find(S.products, productId);
    if (!p || p.deleted) return;
    const base = Number(p.supplyPrice);
    if (!Number.isFinite(base)) return;
    const newCh = Number((base * moralCoeff).toFixed(2));
    if (Math.round(newCh * 100) > Math.round(info.minSale * 100)) {
      pricingConflicts.push({
        ownerType: 'AGENT',
        ownerName: info.agentName,
        productName: p.modelName || p.modelCode || productId,
        channelPrice: newCh,
        maxPrice: info.minSale,
        reason: `点评卡渠道拿货价（¥${newCh.toFixed(2)}）高于该等级代理商套餐最低销售单价（${info.schoolName}·${info.pkgName} ¥${info.minSale.toFixed(2)}）`,
      });
    }
  });

  return pricingConflicts;
}

export function saveLevel(draft, token = '') {
  const d = structuredClone(draft);
  return C.withLatest(() => {
    const old = find(S.levels, d.id);
    requireThat(!d.id || old, '等级不存在，请重新打开');
    requireThat(!token || token === levelToken(d.id), '等级策略或关联代理已更新，请重新编辑并确认同步影响');
    validate(R.Level.validateAgentLevel(d, S.levels, S.products, old));
    requireThat(d.authorizedProductIds.some(id => isProductSelectable(find(S.products, id))), '至少选择一个当前启用型号');
    const pricingConflicts = collectLevelMinSalePriceConflicts(d, old);
    if (pricingConflicts.length) {
      return {
        ok: false,
        message: '价格策略冲突：' + pricingConflicts.map(x => `${x.ownerName}「${x.productName}」${x.reason}`).join('；'),
        pricingConflicts,
      };
    }
    C.saveLevel(d); logDemo('保存代理等级', d.name, '策略即时同步'); return { ok: true };
  });
}
export function saveProduct(draft, scope, originalToken = '', confirmationToken = '') {
  const submitted = structuredClone(draft);
  delete submitted.suggestedPrice;
  return C.withLatest(() => {
    const old = find(S.products, submitted.id);
    requireThat(!submitted.id || old, '型号不存在，请重新打开');
    requireThat(!originalToken || originalToken === JSON.stringify(old), '产品型号已被更新，请重新打开后修改');
    const d = scope === 'pricing' ? { ...old, ...Object.fromEntries(['supplyPrice', 'maxPrice'].map(k => [k, submitted[k]])) }
      : scope === 'basic' ? { ...submitted, ...Object.fromEntries(['supplyPrice', 'maxPrice'].map(k => [k, old[k]])) } : submitted;
    if (!old) d.status = '启用';
    if (old && Object.hasOwn(old, 'suggestedPrice')) d.suggestedPrice = old.suggestedPrice;
    // 旧型号资料只保留兼容，不能经旧表单新增或改写学校专属素材。
    for (const key of ['productionStyle', 'productionFiles', 'imageUrl', 'imageName']) {
      if (old && Object.hasOwn(old, key)) d[key] = structuredClone(old[key]);
      else delete d[key];
    }
    const productErrors = R.Product.validateProductModel(d, S.products, scope);
    // 金额格式先校验；最高价低于基准价时，仍先展示实际渠道价冲突明细。
    const priceRelationError = productErrors.maxPrice === '最高销售价不能低于代理拿货基准价' ? productErrors.maxPrice : '';
    if (priceRelationError) delete productErrors.maxPrice;
    validate(productErrors);
    requireThat(!old || old.modelCode === d.modelCode, '型号编码创建后不可修改');
    const priceKeys = ['supplyPrice', 'maxPrice'];
    const priceChanges = old ? priceKeys.filter(k => Number(old[k]) !== Number(d[k]))
      .map(key => ({ key, before: Number(old[key]), after: Number(d[key]) })) : [];
    const relevantAgents = S.agents.filter(x => !x.deleted && x.authorizedProducts.some(a => a.productId === d.id));
    const checkPricing = old && (priceChanges.length || scope === 'pricing');
    const impacts = checkPricing ? productPricingImpacts(old, d, S.levels, S.agents) : [];
    if (checkPricing) {
      for (const impact of impacts) {
        requireThat(Number.isFinite(impact.newChannelPrice) && Number.isFinite(impact.newCoefficient)
          && impact.newCoefficient >= 0.10 && impact.newCoefficient <= 9.99,
          `${impact.ownerType === 'LEVEL' ? '等级' : '代理商'}“${impact.ownerName}”的代理系数无效（须为 0.10～9.99），请先完善等级策略再调价`);
        if (Math.round(impact.newChannelPrice * 100) < 1) {
          requireThat(false, `价格越界拦截：型号「${d.modelName}（${d.modelCode}）」在${impact.ownerType === 'LEVEL' ? '等级' : '代理商'}“${impact.ownerName}”（系数 ${impact.rateLabel}）下折后渠道拿货价为 ¥${impact.newChannelPrice.toFixed(2)}，低于 ¥0.01 下限，请调高代理拿货基准价或调整代理系数`);
        }
        if (Math.round(impact.newChannelPrice * 100) > Math.round(Number(d.maxPrice) * 100)) {
          requireThat(false, `价格越界拦截：型号「${d.modelName}（${d.modelCode}）」在${impact.ownerType === 'LEVEL' ? '等级' : '代理商'}“${impact.ownerName}”（系数 ${impact.rateLabel}）下折后渠道拿货价为 ¥${impact.newChannelPrice.toFixed(2)}，高于该型号最高销售价 ¥${Number(d.maxPrice).toFixed(2)}，请调高最高销售价、调低基准拿货价或调整代理系数`);
        }
      }
      const maximumPriceConflicts = impacts.filter(x => Math.round(x.newChannelPrice * 100) > Math.round(Number(d.maxPrice) * 100) || Math.round(x.newChannelPrice * 100) < 1);
      if (!maximumPriceConflicts.length) requireThat(!priceRelationError, priceRelationError);
      const relevantLevels = S.levels.filter(x => !x.deleted && (x.authorizedProductIds.includes(d.id) || relevantAgents.some(a => a.levelId === x.id)));
      const token = JSON.stringify([JSON.stringify(old), priceKeys.map(k => Number(d[k])), impacts,
        relevantLevels.map(x => [x.id, x.supplyPriceCoefficient, x.moralCardCoefficient, x.moralCardDiscountPct, x.authorizedProductIds]).sort(),
        relevantAgents.map(x => [x.id, x.levelId, x.authorizedProducts.map(a => a.productId)]).sort()]);
      if (maximumPriceConflicts.length || priceChanges.length && confirmationToken !== token) return { ok: false, requiresConfirmation: true,
        confirmationToken: token, impacts, priceChanges, maximumPriceConflicts, maxPrice: Number(d.maxPrice),
        priceRelationError, canSave: !maximumPriceConflicts.length && !priceRelationError, refreshed: !!confirmationToken && confirmationToken !== token };
    }
    requireThat(!priceRelationError, priceRelationError);
    const next = touched({ ...d, id: d.id || uid('product'), modelCode: d.modelCode.trim(), modelName: d.modelName.trim(), versionSpec: d.versionSpec.trim(), createdAt: old?.createdAt || stamp(), createdBy: old?.createdBy || '演示运营' });
    if (scope === 'all') next.legacyIncomplete = false;
    priceKeys.forEach(k => { if (next[k] !== '') next[k] = Number(next[k]).toFixed(2); });
    const before = new Map(relevantAgents.map(agent => [agent.id, C.captureAgentLog(agent)]));
    if (old) Object.assign(old, next); else S.products.push(next);
    C.syncMoralCardCatalogMirror?.();
    if (priceChanges.length) for (const agent of relevantAgents) {
      C.recordAgentChange(agent, '产品定价调整', before.get(agent.id), { productId: next.id });
    }
    const labels = { supplyPrice: '代理拿货基准价', maxPrice: '最高销售价' };
    const detail = priceChanges.map(x => `${labels[x.key]}¥${x.before.toFixed(2)}→¥${x.after.toFixed(2)}`).join('；');
    logDemo('维护产品型号', next.modelName, priceChanges.length
      ? `${detail}；已确认${impacts.length}项等级及代理价格影响；渠道价统一按等级系数计算，最高销售价统一取产品；已有活动售价及历史快照保留`
      : scope === 'pricing' ? '定价未变化' : '保存'); return { ok: true };
  });
}
export function agentLevelPreview(agentId, draft) {
  const agent = find(S.agents, agentId), level = find(S.levels, draft.levelId), previous = find(S.levels, agent?.levelId);
  requireThat(agent && level && previous, '代理或等级已变化，请重新打开');
  const next = projectAgentLevel(agent, previous, level, S.products);
  const impacts = agentLevelPriceImpacts(agent, next, S.products, S.levels);
  const ids = [...new Set([...agent.authorizedProducts, ...next.authorizedProducts].map(x => x.productId))].sort();
  const confirmationToken = JSON.stringify([agent, previous, level,
    ids.map(id => { const p = find(S.products, id); return [id, p?.supplyPrice, p?.maxPrice, p?.status, p?.legacyIncomplete]; })]);
  return { next, impacts, confirmationToken };
}
export function saveAgentPolicy(agentId, draft, kind, token, selectedLevelToken = '', impactToken = '') {
  const d = structuredClone(draft);
  return C.withLatest(() => {
    const agent = find(S.agents, agentId);
    requireThat(agent && JSON.stringify(agent) === token, '代理商资料或产品授权已更新，请重新打开并确认影响');
    const before = C.captureAgentLog(agent);
    if (kind === 'agentStrategy') {
      const level = find(S.levels, agent.levelId);
      const authorizedProducts = (d.authorizedProducts || []).map(({ productId }) => ({ productId }));
      validate(R.Agent.validateAgentStrategy({ authorizedProducts }, S.products, level));
      requireThat(authorizedProducts.every(auth => isProductSelectable(find(S.products, auth.productId)) || agent.authorizedProducts.some(old => old.productId === auth.productId)), '不能新增授权停用或待完善型号');
      const flags = { products: JSON.stringify(authorizedProducts.map(x => x.productId).sort()) !== JSON.stringify([...(level.authorizedProductIds || [])].sort()) };
      const next = normalizeAgentPricing({ ...agent, authorizedProducts, policyOverrides: flags }, level);
      Object.assign(agent, next); agent.authorizedProducts.forEach(auth => { find(S.products, auth.productId).referenced = true; });
      C.recordAgentChange(agent, '调整产品授权', before);
    } else {
      requireThat(kind === 'agentRegion', '操作无效');
      const level = find(S.levels, d.levelId);
      requireThat(level && JSON.stringify(level) === selectedLevelToken, '等级已更新，请重新打开并确认影响');
      requireThat(level.status === 'ENABLED' || level.id === agent.levelId, '不能更换为停用等级');
      const regionError = R.Agent.validateResponsibleRegions(d.actualRegions, (region, depth) => window.ZxhRegions.valid(region, depth));
      requireThat(!regionError, regionError);
      if (level.id !== agent.levelId) {
        const preview = agentLevelPreview(agentId, d);
        requireThat(impactToken && impactToken === preview.confirmationToken, '等级、产品授权或价格已变化，请重新打开并确认最新影响');
        requireThat(preview.next.authorizedProducts.length, '调整后至少保留一个授权产品');
        const conflicts = priceConflicts(S.products, S.levels, [preview.next], { agentOnly: true }); requireThat(!conflicts.length, conflicts.join('；'));
        requireThat(preview.next.authorizedProducts.every(auth => agent.authorizedProducts.some(old => old.productId === auth.productId) || isProductSelectable(find(S.products, auth.productId))), '新等级包含当前停用或待完善型号，请先调整等级授权');
        Object.assign(agent, preview.next);
      }
      agent.actualRegions = [...d.actualRegions]; agent.actualRegionLevel = ({ 1: 'PROVINCE', 2: 'CITY', 3: 'DISTRICT' })[splitRegion(d.actualRegions[0]).length];
      C.recordAgentChange(agent, '调整等级与区域', before);
    }
    C.syncMoralCardCatalogMirror?.();
    return { ok: true };
  });
}
export function packageProblem(p, original, accountIndex, forceCurrent = false) {
  const expandsGrades = original && !(p.grades || []).every(grade => (original.grades || []).includes('全部年级') || (original.grades || []).includes(grade));
  if (!forceCurrent && !expandsGrades && canKeepPackage(original, p)) return '';
  const account = M.school[accountIndex], reason = C.accountBlock(account); if (reason) return reason;
  const model = find(S.products, p.productId), agent = C.agentFor(find(S.schools, account.masterSchoolId));
  if (!isProductSelectable(model)) return '请选择当前启用且资料完整的产品型号';
  if (!C.productsForSchool(accountIndex).some(x => x.id === p.productId)) return '产品型号未授权给该学校所属代理商';
  if (canKeepPackage(original, p)) return '';
  const range = C.priceRange(model, agent);
  if (agent && !Number.isFinite(range.min)) return '代理等级资料待完善，请联系运管完善等级后再新增套餐或修改售价';
  if (agent && (!Number.isFinite(range.max) || range.min > range.max)) return '该型号当前渠道价高于最高可售上限，暂不可新增套餐或修改售价，请联系运管调整产品定价或等级系数；已有套餐可保留原售价';
  if (!/^\d+(\.\d{1,2})?$/.test(String(p.price)) || Number(p.price) < range.min || Number(p.price) > range.max)
    return agent ? `销售单价需在渠道价¥${range.min.toFixed(2)}至产品最高销售价¥${range.max.toFixed(2)}之间` : '公司直营销售单价须不小于0且最多两位小数';
  return '';
}
export function saveActivity(accountId, draft, identity) {
  const d = structuredClone(draft);
  return C.withLatest(() => {
    const index = M.school.findIndex(x => x.id === accountId && !x.deleted), account = M.school[index];
    requireThat(account, '学校账号不存在或已删除');
    if (identity) {
      T.requirePermission(identity.agentId, identity.userId, 'BADGE_ACTIVITY_VIEW'); A.activityAccess(identity.agentId, index);
      const writes = ['BADGE_ACTIVITY_UPDATE', 'BADGE_PACKAGE_CREATE', 'BADGE_PACKAGE_UPDATE', 'BADGE_PACKAGE_DELETE'];
      requireThat(writes.some(id => T.allowed(identity.agentId, identity.userId, id)), '当前账号无权保存活动配置');
      for (const feature of activityWritePermissions(schoolConfigs[index] || newConfig(), d)) T.requirePermission(identity.agentId, identity.userId, feature);
    }
    const prior = schoolConfigs[index];
    requireThat(Number(d.baseRevision || 0) === Number(prior?.revision || 0), '配置已被其他人员更新，请重新进入活动配置后修改；本次未覆盖最新内容');
    requireThat(!C.accountBlock(account), C.accountBlock(account));
    requireThat(d.schoolId === account.masterSchoolId, '配置关联学校已变化，请重新打开');
    const strict = isNewActivity(prior, d, day().slice(0, 7));
    const ids = d.packages.map(p => p.packageId);
    requireThat(ids.every(Boolean) && new Set(ids).size === ids.length, '套餐标识重复，请删除重复套餐后重新新增');
    for (const p of d.packages) {
      const error = packageProblem(p, prior?.packages.find(x => x.packageId === p.packageId), index, strict);
      requireThat(!error, `${p.name}：${error}`);
    }
    const next = { ...d, revision: Number(prior?.revision || 0) + 1, policyCycle: strict ? day().slice(0, 7) : prior?.policyCycle || day().slice(0, 7) };
    delete next.baseRevision; schoolConfigs[index] = next;
    logDemo('校徽活动配置', account.name, '保存配置；已有同型号同售价套餐保留原价，新增或改价套餐按当前价格校验，历史订单保持');
    return { ok: true, config: structuredClone(next) };
  });
}
export async function commitRefund(draft, highConfirmed = false) {
  const d = structuredClone(draft), app = window.ZxhSupplement, portal = window.ZxhAgentPortal;
  const identity = C.business?.isAgent() ? { agentId: portal?.agentId, userId: portal?.memberId } : null;
  const result = await C.withLatest(() => {
    requireThat(app && d.kind === 'refund', '退款申请无效');
    if (identity) {
      T.requirePermission(identity.agentId, identity.userId, 'BADGE_REFUND_APPLY');
      requireThat(T.canSchool(identity.agentId, identity.userId, orders.find(o => o.id === d.id)?.school), '只能为本代理的合作学校发起退款');
    }
    const previous = app.ui.draft; app.ui.draft = d; app.ui.committing = true;
    try { const saved = app.submitOperation(highConfirmed); return saved?.ok ? saved : { ok: false, message: '退款条件已更新或提交失败，请重新选择可退校徽后重试' }; }
    finally { app.ui.committing = false; app.ui.draft = previous; }
  });
  if (!result.ok) { error(result.message); return result; }
  app.ui.draft = null; C.reloadSnapshot(); render(); app.showRefund(result.record.id); return result;
}
// 已提交退款的结果回写与代理当前可用状态无关，按原退款及订单ID继续处理。
export function resolveRefund(id, state) {
  return C.withLatest(() => {
    const result = window.ZxhRefunds.applyResult(id, state, { render: false });
    if (result.ok && result.changed) logDemo('退款结果更新', id, state);
    return result;
  });
}
C.commitRefund = commitRefund;

C.resolveRefund = resolveRefund;

import * as Product from './channel-rules/product-model.js?v=20261123-customer-owner-filter-r2';
import * as Level from './channel-rules/agent-level.js?v=20261123-customer-owner-filter-r2';
import * as School from './channel-rules/school-library.js?v=20261123-customer-owner-filter-r2';
import * as Academics from './channel-rules/school-academics.js?v=20261123-customer-owner-filter-r2';
import * as Agent from './channel-rules/agent-management.js?v=20261123-customer-owner-filter-r2';
import * as Contract from './channel-rules/contract-model.js?v=20261123-customer-owner-filter-r2';
import { channelPrice, productCoefficient, projectAgentLevel, normalizeAgentPricing } from './channel-rules/continuity.js?v=20261123-customer-owner-filter-r2';
import { agentLogState, fixedAgentLog } from './channel-rules/agent-log.js?v=20261123-customer-owner-filter-r2';

export const Rules = { Product, Level, School, Academics, Agent, Contract };
export const M = window.ZxhBase.models;
export const stamp = () => now();
export const day = () => today();
export const uid = (kind) => `${kind}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
export const typeIds = { 部委客户: 'MINISTRY', 省厅客户: 'PROVINCE', 地市客户: 'CITY', '区/县客户': 'DISTRICT', 学校客户: 'SCHOOL', 代理商客户: 'AGENT' };
export const contractTypes = { 付费: 'PAID', 试用: 'TRIAL', 赠送: 'GIFT' };
export const normalizeRegion = (region) => String(region || '').replaceAll(' ', '·');
export const splitRegion = (region) => String(region || '').replaceAll('·', ' ').split(' ').filter(Boolean);
export const legacyStyles = ['别针款-方形', '魔术贴-方形', '夹子款-方形'];
export const legacyProductId = (style) => `product-legacy-${legacyStyles.indexOf(style)}`;
const legacyProductSamples = [
  { modelCode: 'S2-PIN', versionSpec: '13.56MHz · 别针固定款', supplyPrice: '12.00', maxPrice: '39.00', remark: '别针固定式无源校徽，适用于日常校服佩戴。' },
  { modelCode: 'S2-VEL', versionSpec: '13.56MHz · 魔术贴固定款', supplyPrice: '15.00', maxPrice: '49.00', remark: '魔术贴固定式无源校徽，便于拆装与更换校服。' },
  { modelCode: 'S2-CLIP', versionSpec: '13.56MHz · 夹子固定款', supplyPrice: '16.00', maxPrice: '59.00', remark: '夹子固定式无源校徽，适用于免打孔佩戴。' },
];
const seed = Agent.cloneAgentManagementData();
export const S = {
  products: structuredClone(Product.INITIAL_PRODUCT_MODELS), levels: structuredClone(Level.INITIAL_AGENT_LEVELS),
  agents: structuredClone(seed.agents), invitations: structuredClone(seed.invitations),
  applications: structuredClone(seed.applications), audits: structuredClone(seed.auditRecords),
  schools: [], schoolApplications: structuredClone(School.INITIAL_SCHOOL_APPLICATIONS), filings: [],
  schoolRelationApplications: [],
  agentRoles: [], agentUsers: [], portalMigrations: [],
};
legacyStyles.forEach((name, index) => S.products.push({ ...Product.EMPTY_PRODUCT_DRAFT,
  id: legacyProductId(name), productType: '智能校徽类', modelName: name, category: '无源', versionSpec: '标准版',
  ...legacyProductSamples[index], status: '启用', referenced: true, legacyIncomplete: false, legacyStyle: name,
  createdAt: stamp(), createdBy: 'v0.19迁移', updatedAt: stamp(), updatedBy: 'v0.19迁移',
}));

const MORAL_CATALOG_KEY = 'zxh_phase2_moral_card_catalog_v1';
export const AGENT_PERM_MIRROR_KEY = 'zxh_phase2_agent_perm_mirror_v5';

export function syncMoralCardCatalog() {
  try {
    const payload = {
      updatedAt: stamp(),
      products: S.products.filter(p => !p.deleted).map(p => {
        const normCat = Product.normalizeMoralCategory ? Product.normalizeMoralCategory(p.category) : p.category;
        return {
          id: p.id,
          productType: Product.inferProductType(normCat, p.productType),
          modelCode: p.modelCode,
          modelName: String(p.modelName || '').replace(/积分卡/g, '点评卡'),
          category: normCat,
          versionSpec: p.versionSpec,
          supplyPrice: p.supplyPrice,
          maxPrice: p.maxPrice,
          status: p.status,
        };
      }),
      levels: S.levels.filter(l => !l.deleted).map(l => ({
        id: l.id,
        name: l.name,
        supplyPriceCoefficient: l.supplyPriceCoefficient,
        authorizedProductIds: [...(l.authorizedProductIds || [])],
      })),
      agents: S.agents.filter(a => !a.deleted).map(a => ({
        id: a.id,
        agentName: a.agentName,
        levelId: a.levelId,
        supplyPriceCoefficient: a.supplyPriceCoefficient,
        authorizedProductIds: (a.authorizedProducts || []).map(x => x.productId),
      })),
    };
    localStorage.setItem(MORAL_CATALOG_KEY, JSON.stringify(payload));
  } catch {}
}

export function syncAgentPermissionMirror(explicitAgentId, explicitMemberId) {
  try {
    let prev = null;
    try { prev = JSON.parse(localStorage.getItem(AGENT_PERM_MIRROR_KEY) || 'null'); } catch {}
    let activeAgentId = explicitAgentId ?? window.ZxhAgentPortal?.agentId ?? sessionStorage.getItem('zxh-demo-agent') ?? prev?.activeAgentId ?? 'agent-hangzhou-approved-demo';
    let activeMemberId = explicitMemberId ?? window.ZxhAgentPortal?.memberId ?? sessionStorage.getItem('zxh-demo-agent-member') ?? prev?.activeMemberId ?? '';
    const availableList = Contract.AGENT_CONTRACT_PERMISSIONS.map(x => x.id);
    const availableSet = new Set(availableList);
    const agentsMap = {};

    S.agents.filter(ag => !ag.deleted).forEach(ag => {
      const customer = customerById(ag.customerId);
      const contract = contractById(ag.contractId);
      const level = S.levels.find(x => !x.deleted && x.id === ag.levelId);
      const stateInfo = agentState(ag);
      const contractPerm = Contract.getAgentContractPermissions(contract);
      const canViewPortal = Boolean(
        stateInfo?.canLogin &&
        Contract.isAgentContractEnabled(contract) &&
        Contract.hasAgentContractPermission(contract)
      );
      const contractFeatureIds = contractPerm.enabled
        ? contractPerm.featureIds.filter(id => availableSet.has(id))
        : [];
      const coopSchools = S.schools.filter(s => s.currentAgentId === ag.id);

      const members = {
        '': {
          memberId: '',
          username: ag.username || 'hz_qihang_approved',
          name: ag.contactName || ag.agentName,
          phone: ag.phone || '',
          roleId: 'OWNER',
          roleName: '代理商管理员',
          isOwner: true,
          isBaseAdmin: true,
          status: 'ENABLED',
          roleFeatureIds: [...availableList],
          effectiveFeatureIds: canViewPortal ? [...contractFeatureIds] : [],
        },
      };

      S.agentUsers.filter(u => !u.deleted && u.agentId === ag.id).forEach(u => {
        const role = S.agentRoles.find(r => !r.deleted && r.id === u.roleId && r.agentId === ag.id);
        const roleFeatureIds = role
          ? Contract.normalizeAgentPermissions(role.featureIds, role.permissionVersion)
          : [];
        const isFullRole = Boolean(
          role && Contract.AGENT_DEFAULT_PERMISSION_IDS.every(id => roleFeatureIds.includes(id))
        );
        const effectiveFeatureIds = (canViewPortal && u.status === 'ENABLED' && role)
          ? contractFeatureIds.filter(id => roleFeatureIds.includes(id))
          : [];
        members[u.id] = {
          memberId: u.id,
          username: u.username,
          name: u.name,
          phone: u.phone || '',
          roleId: u.roleId || '',
          roleName: role?.name || '角色不存在',
          isOwner: false,
          isBaseAdmin: isFullRole,
          status: u.status || 'ENABLED',
          roleFeatureIds,
          effectiveFeatureIds,
        };
      });

      agentsMap[ag.id] = {
        agentId: ag.id,
        agentName: ag.agentName,
        customerName: customer?.name || ag.agentName,
        customerId: ag.customerId || '',
        creditCode: customer?.enterpriseCredit || customer?.creditCode || '91330108MA2HHZX36K',
        username: ag.username || '',
        contactName: ag.contactName || '',
        phone: ag.phone || '',
        levelId: ag.levelId || '',
        levelName: level?.name || '—',
        supplyPriceCoefficient: level?.supplyPriceCoefficient ?? ag.supplyPriceCoefficient ?? 0.9,
        actualRegions: [...(ag.actualRegions || [])],
        contractId: ag.contractId || '',
        contractCode: contract?.code || contract?.id || '',
        contractName: contract?.name || '',
        contractTerm: contract ? `${contract.startDate || ''} 至 ${contract.endDate || ''}` : '—',
        accountStatusLabel: stateInfo?.label || '正常',
        canViewPortal,
        contractEnabled: Boolean(contractPerm.enabled),
        contractFeatureIds,
        coopSchoolCount: coopSchools.length,
        createdAt: ag.createdAt || '',
        members,
      };
    });

    if (!agentsMap[activeAgentId]) {
      activeAgentId = Object.keys(agentsMap)[0] || activeAgentId;
    }
    if (activeMemberId && !agentsMap[activeAgentId]?.members?.[activeMemberId]) {
      activeMemberId = '';
    }

    const payload = {
      version: 5,
      updatedAt: stamp(),
      activeAgentId,
      activeMemberId,
      agents: agentsMap,
    };
    const json = JSON.stringify(payload);
    if (localStorage.getItem(AGENT_PERM_MIRROR_KEY) !== json) {
      localStorage.setItem(AGENT_PERM_MIRROR_KEY, json);
    }
  } catch {}
}

// 兼容已持久化的旧快照：自动补齐德育点评卡产品类型标识及运营后台产品授权数据
export function completeMoralCardCatalogSamples() {
  let changed = false;
  S.products.forEach(p => {
    const normCat = Product.normalizeMoralCategory ? Product.normalizeMoralCategory(p.category) : p.category;
    if (p.category !== normCat) {
      p.category = normCat;
      changed = true;
    }
    const inferred = Product.inferProductType(p.category, p.productType);
    if (p.productType !== inferred) {
      p.productType = inferred;
      changed = true;
    }
    if (inferred === '德育点评卡类') {
      const nextName = String(p.modelName || '').replace(/积分卡/g, '点评卡');
      const nextRemark = String(p.remark || '').replace(/积分卡/g, '点评卡');
      if (p.modelName !== nextName) { p.modelName = nextName; changed = true; }
      if (p.remark !== nextRemark) { p.remark = nextRemark; changed = true; }
    }
  });
  (Product.INITIAL_MORAL_CARD_MODELS || []).forEach(seedModel => {
    if (!S.products.some(p => p.id === seedModel.id)) {
      S.products.push(structuredClone(seedModel));
      changed = true;
    }
  });
  // 若同源运营后台二期写入了最新产品授权目录，优先同步其产品价格与授权关系
  try {
    const ext = JSON.parse(localStorage.getItem(MORAL_CATALOG_KEY) || 'null');
    if (ext && Array.isArray(ext.products)) {
      ext.products.forEach(ep => {
        if (!ep?.id) return;
        const normCat = Product.normalizeMoralCategory ? Product.normalizeMoralCategory(ep.category) : ep.category;
        const normName = String(ep.modelName || '').replace(/积分卡/g, '点评卡');
        const normType = Product.inferProductType(normCat, ep.productType);
        const normalizedEp = { ...ep, category: normCat, modelName: normName, productType: normType };
        const local = S.products.find(p => p.id === ep.id);
        if (local) {
          ['productType', 'modelCode', 'modelName', 'category', 'versionSpec', 'supplyPrice', 'maxPrice', 'status'].forEach(k => {
            if (normalizedEp[k] != null && String(normalizedEp[k]) !== '' && local[k] !== normalizedEp[k]) {
              local[k] = normalizedEp[k];
              changed = true;
            }
          });
        } else if (normType === '德育点评卡类') {
          S.products.push({ ...Product.EMPTY_PRODUCT_DRAFT, ...normalizedEp, productType: '德育点评卡类', referenced: true });
          changed = true;
        }
      });
    }
  } catch {}

  const moralIds = ['product-mc-qr-1', 'product-mc-rfid-1'];
  if (!S.portalMigrations.includes('agent-moral-card-auth-20261214')) {
    S.levels.forEach(lv => {
      if (['level-a', 'level-b'].includes(lv.id)) {
        lv.authorizedProductIds ||= [];
        moralIds.forEach(mid => {
          if (!lv.authorizedProductIds.includes(mid)) {
            lv.authorizedProductIds.push(mid);
            changed = true;
          }
        });
      }
    });
    S.agents.forEach(ag => {
      if (['level-a', 'level-b'].includes(ag.levelId)) {
        ag.authorizedProducts ||= [];
        moralIds.forEach(mid => {
          if (!ag.authorizedProducts.some(x => x.productId === mid)) {
            ag.authorizedProducts.push({ productId: mid });
            changed = true;
          }
        });
      }
    });
    S.portalMigrations.push('agent-moral-card-auth-20261214');
    changed = true;
  }
  const reorderMoralIds = ids => {
    if (!Array.isArray(ids)) return [];
    const next = [...ids];
    const rfidIdx = next.indexOf('product-mc-rfid-1');
    const qrIdx = next.indexOf('product-mc-qr-1');
    if (rfidIdx >= 0 && qrIdx >= 0 && rfidIdx < qrIdx) {
      next[rfidIdx] = 'product-mc-qr-1';
      next[qrIdx] = 'product-mc-rfid-1';
      return next;
    }
    return next;
  };
  S.levels.forEach(lv => {
    const reordered = reorderMoralIds(lv.authorizedProductIds || []);
    if (JSON.stringify(reordered) !== JSON.stringify(lv.authorizedProductIds || [])) {
      lv.authorizedProductIds = reordered;
      changed = true;
    }
  });
  S.agents.forEach(ag => {
    const curIds = (ag.authorizedProducts || []).map(x => x.productId);
    const reordered = reorderMoralIds(curIds);
    if (JSON.stringify(reordered) !== JSON.stringify(curIds)) {
      ag.authorizedProducts = reordered.map(productId => (ag.authorizedProducts || []).find(x => x.productId === productId) || { productId });
      changed = true;
    }
  });
  (M.contract || []).forEach(contract => {
    const role = contract?.permissions?.AGENT;
    if (String(contract?.id || '').startsWith('contract-') && role && Array.isArray(role.featureIds) && role.featureIds.includes('SCHOOL_VIEW') && (!role.permissionVersion || role.permissionVersion < 5)) {
      const merged = Array.from(new Set([...role.featureIds, ...(Contract.V05_DEFAULT_ADDED_PERMISSION_IDS || [])]));
      role.featureIds = Contract.normalizeAgentPermissions(merged, 5);
      role.permissionVersion = 5;
      changed = true;
    }
  });
  syncMoralCardCatalog();
  syncAgentPermissionMirror();
  return changed;
}

// 仅补齐旧快照中仍待完善的三款演示产品，不重置已保存的型号或历史套餐。
export function completeLegacyProductSamples() {
  let changed = false;
  legacyStyles.forEach((name, index) => {
    const product = S.products.find(item => item.id === legacyProductId(name));
    if (!product) return;
    const missing = key => product[key] == null || String(product[key]).trim() === '';
    if (!product.legacyIncomplete && !['modelCode', 'supplyPrice', 'maxPrice'].some(missing)) return;
    const next = { ...product };
    Object.entries(legacyProductSamples[index]).forEach(([key, value]) => {
      if (next[key] == null || String(next[key]).trim() === '' || key === 'versionSpec' && next[key] === '标准版') next[key] = value;
    });
    if (Object.keys(Product.validateProductModel(next, S.products)).length) return;
    Object.assign(product, next, { status: '启用', legacyIncomplete: false, updatedAt: stamp(), updatedBy: '演示数据补齐' });
    changed = true;
  });
  return changed;
}

// 制作资料归学校套餐维护。兼容旧恢复调用，但不再补图或改变已保存资料。
export function completeProductStyleSamples() { return false; }
export function completeProductImageSamples() { return false; }

export function customers() {
  return M.customer.filter((item) => !item.deleted).map((item) => ({ ...item,
    type: typeIds[item.type], code: item.id, contactName: item.contact,
    status: item.status || 'ENABLED', region: normalizeRegion(item.region),
    profileComplete: Boolean(item.profileComplete || item.enterpriseCredit && item.businessLicense),
    missingProfileFields: [...(!item.enterpriseCredit && !item.profileComplete ? ['统一社会信用代码'] : []), ...(!item.businessLicense && !item.profileComplete ? ['营业执照'] : [])],
  }));
}
export function contracts() {
  return M.contract.filter((item) => !item.deleted && item.recordType !== 'SCHOOL_FILING').map((item) => Contract.enrichContract({ ...item,
    code: item.id, customerId: item.customerId || (/^\d+$/.test(String(item.customer ?? '')) ? M.customer[Number(item.customer)]?.id : undefined),
    type: contractTypes[item.type] || (Contract.CONTRACT_TYPE_LABELS[item.type] ? item.type : undefined),
    startDate: item.start ?? item.startDate, endDate: item.end ?? item.endDate, status: item.status || 'ACTIVE',
    permissionScopes: item.permissionScopes || ['SCHOOL'], permissions: item.permissions || {},
  }));
}
export const customerById = (id) => M.customer.find((item) => item.id === id && !item.deleted);
export const contractById = (id) => contracts().find((item) => item.id === id);
export const accountFor = (schoolId) => M.school.find((item) => item.masterSchoolId === schoolId && !item.deleted);
export const agentFor = (school) => S.agents.find((item) => item.id === school?.currentAgentId);
export const agentState = (agent) => Agent.getAgentAccountState(agent, customers(), contracts(), day());
export function logAgent(agent, action, detail, operator = '演示运营') {
  agent.logs ||= [];
  agent.logs.unshift({ id: uid('log'), action, detail, operator, operatedAt: Channel.operationTimestamp || stamp() });
  logDemo(action, agent.agentName, detail);
}
export function captureAgentLog(agent) {
  return agentLogState(agent, { levels: S.levels, products: S.products,
    customer: customerById(agent.customerId), contract: contractById(agent.contractId), accountState: agentState(agent) });
}
export function recordAgentChange(agent, action, before, extra = {}) {
  const detail = fixedAgentLog(action, before, captureAgentLog(agent), extra);
  if (detail === null) return false;
  logAgent(agent, action, detail, window.ZxhServiceSettings?.personalName || '演示运营');
  return true;
}
export function touched(item) { return { ...item, updatedAt: stamp(), updatedBy: '演示运营' }; }
export function customerUsed(id) { return S.agents.some((item) => item.customerId === id) || S.invitations.some((item) => item.customerId === id && ['PENDING', 'SUBMITTED'].includes(item.status)); }
export function contractUsed(id) { return S.agents.some((item) => item.contractId === id); }
export function isProductSelectable(product) { return product?.status === '启用' && !product.legacyIncomplete; }
export function productsForSchool(index) {
  const account = M.school[index], school = S.schools.find((item) => item.id === account?.masterSchoolId), agent = agentFor(school);
  return S.products.filter((item) => isProductSelectable(item)
    && Product.inferProductType(item.category, item.productType) === '智能校徽类'
    && (!agent || agent.authorizedProducts.some((auth) => auth.productId === item.id)));
}
export function moralProductsForAgent(agentId) {
  const agent = S.agents.find((item) => item.id === agentId && !item.deleted);
  const authIds = new Set((agent?.authorizedProducts || []).map((auth) => auth.productId));
  return S.products
    .filter((item) => !item.deleted
      && Product.inferProductType(item.category, item.productType) === '德育点评卡类'
      && (!agent || authIds.has(item.id)))
    .sort((a, b) => {
      const ca = Product.normalizeMoralCategory ? Product.normalizeMoralCategory(a.category) : a.category;
      const cb = Product.normalizeMoralCategory ? Product.normalizeMoralCategory(b.category) : b.category;
      const oa = ca === '二维码点评卡' ? 0 : (ca === 'RFID点评卡' ? 1 : 2);
      const ob = cb === '二维码点评卡' ? 0 : (cb === 'RFID点评卡' ? 1 : 2);
      return (oa - ob) || String(a.modelCode || '').localeCompare(String(b.modelCode || ''));
    });
}
export function priceRange(product, agent) {
  if (!agent) return { min: 0, max: Infinity };
  if (product && Product.inferProductType(product.category, product.productType) === '德育点评卡类') {
    const hubProf = window.ZXHMoralCrossHub?.resolveAgentProfile?.(agent.id) || null;
    const rawCoeff = hubProf && Number.isFinite(Number(hubProf.moralCardCoefficient)) && Number(hubProf.moralCardCoefficient) >= 0.10 && Number(hubProf.moralCardCoefficient) <= 9.99
      ? Number(hubProf.moralCardCoefficient)
      : (hubProf && Number.isFinite(Number(hubProf.moralCardDiscountPct)) && Number(hubProf.moralCardDiscountPct) > 0
          ? Number((Number(hubProf.moralCardDiscountPct) / 100).toFixed(2))
          : productCoefficient(agent, product.id, S.levels));
    const coeff = Math.min(9.99, Math.max(0.10, Number(Number(rawCoeff || 1).toFixed(2))));
    const max = Number(product.maxPrice);
    const rawMin = channelPrice(product.supplyPrice, coeff);
    const min = Number.isFinite(rawMin) ? Math.max(0.01, Number.isFinite(max) && max > 0 ? Math.min(max, rawMin) : rawMin) : rawMin;
    return { min, max };
  }
  return { min: channelPrice(product.supplyPrice, productCoefficient(agent, product.id, S.levels)),
    max: Number(product.maxPrice) };
}
export function customerAvailable(customer) {
  return !!customer && !customer.deleted && (customer.type === '学校客户' && !!customer.agentId || customer.status !== 'DISABLED');
}
export function accountBlock(account) {
  if (!account || account.deleted) return '学校账号不存在或已删除';
  if (account.disabled === true) return '学校账号已停用';
  const master = S.schools.find((item) => item.id === account.masterSchoolId);
  if (master?.status === '停用') return '学校已停用，不能新增业务';
  const agent = agentFor(master);
  // 学校服务独立于代理管理权限；代理侧登录与操作仍由accessFor/actor校验。
  const customer = account.customerId ? M.customer.find(x => x.id === account.customerId) : M.customer[Number(account.customer)];
  if (!customerAvailable(customer)) return '学校客户不可用';
  const con = account.contractId ? M.contract.find(x => x.id === account.contractId) : M.contract[Number(account.contract)];
  if (con?.recordType === 'SCHOOL_FILING' && (!agent || con.agentId !== agent.id || con.schoolId !== master?.id)) return '学校代理关系与备案合同不一致';
  if (!con || con.deleted || Contract.getContractState({ status: con.status || 'ACTIVE', startDate: con.start, endDate: con.end }, day()).code !== 'ACTIVE') return '学校合同当前无效';
  return '';
}
export function syncSchool(master) {
  M.school.filter((item) => item.masterSchoolId === master.id).forEach((account) => {
    const index = M.school.indexOf(account);
    window.ZxhBase.updateGrades(account, [...master.enabledStages], master.schoolSystem || '六三制');
    Object.assign(account, { name: master.name, credit: master.creditCode, address: master.detailAddress,
      region: [master.province, master.city, master.district].join(' '), schoolId: master.id });
    SCH[index] = account.name; REG[index] = account.region;
  });
}
export function validateSchool(draft, original) {
  const other = S.schools.filter((item) => !(original?.legacy && draft.name === original.name && draft.district === original.district && item.legacy && item.id !== draft.id && item.name === draft.name && item.district === draft.district));
  const errors = School.validateSchoolMaster(draft, other, original);
  if (!window.ZxhRegions.valid([draft.province, draft.city, draft.district].join(' '), 3)) errors.region = '请选择有效的省、市、区县';
  const account = accountFor(draft.id);
  if (account) {
    const message = schoolAcademicState(draft.id, draft).problem;
    if (message) errors.enabledStages = message;
  }
  return errors;
}
export function schoolAcademicState(schoolId, draft) {
  const account = accountFor(schoolId), index = M.school.indexOf(account);
  const grades = Academics.academicUsage(account, window.ZxhPhase4, index, Number(day().slice(0, 4)));
  return Academics.academicChange(account, draft, grades, window.ZxhBase.gradeSpecs);
}
// 所有开户入口使用同一用户名空间，旧重复数据不擅自重命名。
export function schoolUsernameProblem(username, old = null) {
  const value = String(username || '').trim().toLowerCase();
  const records = [...M.school, ...M.regulatory, ...M.user, ...S.agents, ...S.agentUsers,
    ...S.applications.filter(x => x.status === 'PENDING')];
  return value && records.some(x => !x.deleted && x !== old && !(old?.id && x.id === old.id)
    && String(x.username || '').trim().toLowerCase() === value) ? '该学校用户名已存在，请更换' : '';
}
export function saveSchool(draft, source = '平台新增') {
  const original = S.schools.find((item) => item.id === draft.id);
  const next = touched({ ...draft, id: draft.id || uid('school'), source: original?.source || source,
    createdAt: original?.createdAt || stamp(), createdBy: original?.createdBy || '演示运营',
    name: draft.name.trim(), creditCode: draft.creditCode.trim(),
    schoolSystem: draft.enabledStages.some((stage) => ['小学', '初中'].includes(stage)) ? draft.schoolSystem : '',
  });
  if (original) Object.assign(original, next); else S.schools.push(next);
  syncSchool(next); logDemo('学校主数据', next.name, original ? '修改' : '新增');
  return next;
}
export function schoolRegion(school) { return [school.province, school.city, school.district].join('·'); }
export function insideSchool(school, regions) { const full = schoolRegion(school); return regions.some((region) => full === region || full.startsWith(region + '·')); }
export function schoolRelationError(school, agent) {
  if (!school || school.status !== '启用') return '学校未启用，不能建立代理关系';
  if (!agent || !agentState(agent).canLogin) return '申请代理商当前无效，不能建立关系；可仅新建学校';
  if (school.currentAgentId && school.currentAgentId !== agent.id || !school.currentAgentId && ['直营', '公司直营', '代理'].includes(school.channelRelation)) return '学校已归属其他渠道，不能重复建立代理关系';
  return '';
}
export function linkedCount(levelId) { return S.agents.filter((item) => !item.deleted && item.levelId === levelId).length; }
export function activeInvitations() {
  S.invitations.forEach((item) => { if (item.status === 'PENDING' && item.expiresAt.slice(0, 10) < day()) item.status = 'EXPIRED'; });
  return S.invitations;
}
export function levelProducts(level) { return level.authorizedProductIds.map((productId) => ({ productId })); }
export function applyLevel(agent, level, previousLevel = null, restore = false) {
  const next = projectAgentLevel(agent, previousLevel || level, level, S.products, restore || !previousLevel);
  Object.assign(agent, next);
}
export function levelImpact(old, draft) {
  const linked = S.agents.filter((item) => !item.deleted && item.levelId === old.id);
  const fields = [['name', '等级名称'], ['description', '等级说明'], ['sortOrder', '排序'], ['status', '状态'], ['authorizedProductIds', '默认产品授权'], ['supplyPriceCoefficient', '拿货基准价系数'], ['remark', '备注']].filter(([key]) => JSON.stringify(old[key]) !== JSON.stringify(draft[key])).map(([, text]) => text);
  return { linked, fields, removed: old.authorizedProductIds.filter((id) => !draft.authorizedProductIds.includes(id)), overrides: linked.filter((item) => item.policyOverrides?.products).length };
}
export function removeLegacyLevelRegionScopes() {
  let changed = false;
  S.levels.forEach(level => {
    if (Object.hasOwn(level, 'regionScopeLevel')) { delete level.regionScopeLevel; changed = true; }
  });
  return changed;
}
export function saveLevel(draft) {
  const old = S.levels.find((item) => item.id === draft.id);
  const next = touched({ ...draft, id: draft.id || uid('level'), sortOrder: Number(draft.sortOrder), supplyPriceCoefficient: Number(draft.supplyPriceCoefficient), createdAt: old?.createdAt || stamp(), createdBy: old?.createdBy || '演示运营' });
  delete next.regionScopeLevel;
  if (old) delete old.regionScopeLevel;
  if (old) {
    const previous = structuredClone(old);
    const linked = S.agents.filter(item => !item.deleted && item.levelId === old.id);
    const before = new Map(linked.map(agent => [agent.id, captureAgentLog(agent)]));
    Object.assign(old, next);
    linked.forEach(agent => {
      applyLevel(agent, next, previous);
      recordAgentChange(agent, '等级策略同步', before.get(agent.id));
    });
  }
  else S.levels.push(next);
  next.authorizedProductIds.forEach((id) => { const product = S.products.find((item) => item.id === id); if (product) product.referenced = true; });
}
export function validateOpening(draft, applicationId = '', agentId = '') {
  const errors = Agent.validateAgentOpening(draft, { agents: S.agents, applications: S.applications,
    invitations: activeInvitations(), customers: customers(), contracts: contracts(), levels: S.levels,
    excludedApplicationId: applicationId, excludedAgentId: agentId, today: day(), validateRegion: (region, depth) => window.ZxhRegions.valid(region, depth) });
  if ([...M.school, ...M.regulatory, ...M.user, ...S.agentUsers].some((item) => !item.deleted && item.username?.trim().toLowerCase() === draft.username?.trim().toLowerCase())) errors.username = '用户名已被现有学校、监管、运营或代理子账号占用';
  return errors;
}

// 既有数组只追加，不排序、删除或按名称合并；旧账号与主数据一对一明确绑定。
M.customer.forEach((item) => { item.status ||= 'ENABLED'; item.channelType ||= item.type === '学校客户' ? 'DIRECT' : ''; });
M.school.forEach((account) => {
  const [province = '', city = '', district = ''] = splitRegion(account.region);
  const master = { ...structuredClone(School.EMPTY_SCHOOL_DRAFT), id: `master-${account.id}`, name: account.name,
    schoolCode: '', creditCode: account.credit || '', nature: '其他', enabledStages: [...account.stages],
    schoolSystem: account.stages.some((stage) => ['小学', '初中'].includes(stage)) ? account.system : '',
    province, city, district, detailAddress: account.address || '', status: '启用', source: '平台导入',
    channelRelation: '公司直营', currentAgentId: '', currentAgent: '', referenced: true, legacy: true,
    gradeUsage: {}, createdAt: account.created, createdBy: 'v0.19迁移', updatedAt: account.created, updatedBy: 'v0.19迁移' };
  account.masterSchoolId = master.id; account.schoolId = master.id;
  account.customerId = M.customer[Number(account.customer)]?.id;
  account.contractId = M.contract[Number(account.contract)]?.id;
  S.schools.push(master);
});
seed.customers.filter((item) => item.type === 'AGENT').forEach((item) => {
  if (!M.customer.some((row) => row.id === item.id)) M.customer.push({ ...item, type: '代理商客户',
    contact: item.contactName, region: (splitRegion(item.region).length >= 3 ? splitRegion(item.region).slice(0, 3) : splitRegion(item.region).concat([window.ZxhRegions.counties(...splitRegion(item.region).slice(0, 2))[0]?.name || ''])).join(' '),
    created: '2026-10-23 09:00:00', sub: false, status: item.status });
});
seed.contracts.forEach((item) => {
  if (!M.contract.some((row) => row.id === item.id)) M.contract.push({ ...item, type: Contract.CONTRACT_TYPE_LABELS[item.type],
    customer: M.customer.findIndex((row) => row.id === item.customerId), created: item.createdAt || '2026-10-23 09:00:00',
    region: (splitRegion(item.region).length === 3 ? splitRegion(item.region).join(' ') : M.customer.find((row) => row.id === item.customerId)?.region) || '',
    scope: true, start: item.startDate, end: item.endDate, notice: '还剩1个月', people: [{ name: '演示运营', phone: '13800006210' }] });
});
School.INITIAL_SCHOOLS.forEach((item) => { if (!S.schools.some((row) => row.id === item.id)) S.schools.push(structuredClone(item)); });
// 清除原型旧的孤立代理关系，使用正式代理集合中的稳定ID建立明确演示关系。
const hangzhouCustomer = seed.customers.find((item) => item.id === 'customer-hangzhou-qihang');
const hangzhou = { ...structuredClone(seed.applications[0]), id: 'agent-hangzhou-approved-demo', source: '公司新增', customerId: hangzhouCustomer.id,
  agentName: '杭州启航教育', levelId: 'level-a', actualRegions: ['浙江省·杭州市'], actualRegionLevel: 'CITY', contractId: 'contract-hangzhou-paid',
  username: 'hz_qihang_approved', manualDisabled: false, strategySource: 'LEVEL', supplyPriceCoefficient: .9,
  authorizedProducts: levelProducts(S.levels[0]), createdAt: '2026-10-24 10:00:00', createdBy: '演示运营', lastLoginAt: '--', logs: [] };
S.agents.push(hangzhou);
// 杭州的原待审核申请改用未绑定的绍兴客户，避免同客户同时待审与开户。
Object.assign(S.applications[0], { id: 'application-shaoxing', customerId: 'customer-shaoxing-xinhang', agentName: '绍兴新航教育', username: 'sx_xinhang', intendedRegions: ['浙江省·绍兴市'], phone: '13900001234', contactName: '王经理' });
S.invitations.forEach((item) => { if (item.customerId === hangzhou.customerId && item.status === 'SUBMITTED') { item.customerId = 'customer-shaoxing-xinhang'; item.applicationId = 'application-shaoxing'; S.applications[0].invitationId = item.id; } });
S.schools.forEach((school) => {
  if (school.currentAgentId === 'agent-hangzhou-qihang') { school.currentAgentId = hangzhou.id; school.currentAgent = hangzhou.agentName; }
  if (school.currentAgentId && !S.agents.some((item) => item.id === school.currentAgentId)) { school.currentAgentId = ''; school.currentAgent = ''; school.channelRelation = '未建立'; }
});
const caihe = S.schools.find((item) => item.id === 'school-caihe-second');
const schoolCustomer = { id: 'customer-school-caihe-v020', name: caihe.name, type: '学校客户', schoolId: caihe.id, channelType: 'AGENT', agentId: hangzhou.id,
  region: schoolRegion(caihe).replaceAll('·', ' '), contact: '李老师', phone: '13800002026', created: '2026-10-01 10:00:00', status: 'ENABLED', sub: false };
M.customer.push(schoolCustomer);
const filing = { id: 'filing-caihe-v020', code: 'ASC202610010001', agentId: hangzhou.id, schoolId: caihe.id, customerId: schoolCustomer.id,
  name: '采荷第二小学智慧校园服务合同', type: 'PAID', startDate: '2026-10-01', endDate: '2027-09-30', amount: '3.00', status: 'ACTIVE',
  attachments: [{ name: '采荷第二小学服务合同.pdf', sample: true, url: '' }], filedAt: '2026-10-01 10:20:00', remark: '代理商与学校自行签署，平台备案查看。' };
S.filings.push(filing);
M.contract.push({ id: filing.id, recordType: 'SCHOOL_FILING', name: filing.name, type: '付费', customer: M.customer.indexOf(schoolCustomer),
  region: schoolCustomer.region, scope: true, start: filing.startDate, end: filing.endDate, created: filing.filedAt, amount: '3.00',
  notice: '还剩1个月', people: [], status: 'ACTIVE', schoolId: caihe.id, agentId: hangzhou.id });
const account = { id: 'XX20261001110000', masterSchoolId: caihe.id, schoolId: caihe.id, name: caihe.name, username: 'caihe_school',
  customer: M.customer.indexOf(schoolCustomer), contract: M.contract.length - 1, customerId: schoolCustomer.id, contractId: filing.id,
  region: schoolCustomer.region, stages: [...caihe.enabledStages], system: caihe.schoolSystem, credit: caihe.creditCode, address: caihe.detailAddress,
  educationLevel: '区县', contact: '李老师', phone: '13800002026', reviews: ['是', '是', '是'], grades: [], created: '2026-10-01 11:00:00', deleted: false };
window.ZxhBase.updateGrades(account, account.stages, account.system);
M.school.push(account); SCH.push(account.name); REG.push(account.region);

// 旧样例保留历史学校标识码；当前录入只使用必填的统一社会信用代码。
const schoolDemoIds = School.INITIAL_SCHOOLS.map(item => item.id);
export function completeSchoolDemoCodes() {
  const creditCodes = new Set(S.schools.map(item => item.creditCode).filter(Boolean));
  const missing = value => !String(value ?? '').trim() || ['待补全', '—'].includes(String(value).trim());
  let changed = false;
  schoolDemoIds.forEach((id, index) => {
    const school = S.schools.find(item => item.id === id);
    if (!school) return;
    if (missing(school.creditCode)) {
      let sequence = index + 1, code;
      do { code = 'DEMO' + String(sequence++).padStart(14, '0'); } while (creditCodes.has(code));
      school.creditCode = code; creditCodes.add(code); changed = true;
    }
    M.school.filter(item => item.masterSchoolId === id && missing(item.credit)).forEach(item => {
      item.credit = school.creditCode; changed = true;
    });
  });
  return changed;
}
completeSchoolDemoCodes();

export function normalizeAgentPrices() {
  let changed = false;
  S.agents.forEach(agent => {
    const level = S.levels.find(x => !x.deleted && x.id === agent.levelId);
    const next = normalizeAgentPricing(agent, level);
    if (JSON.stringify(next) !== JSON.stringify(agent)) { Object.assign(agent, next); changed = true; }
  });
  return changed;
}
normalizeAgentPrices();
completeMoralCardCatalogSamples();

export const Channel = { S, M, Rules, customers, contracts, customerById, contractById, accountFor, agentFor, agentState,
  customerUsed, contractUsed, syncSchool, validateSchool, saveSchool, schoolAcademicState, schoolUsernameProblem, schoolRelationError, customerAvailable, accountBlock, productsForSchool, moralProductsForAgent, priceRange,
  activeInvitations, linkedCount, levelImpact, saveLevel, applyLevel, validateOpening, logAgent, captureAgentLog, recordAgentChange, day, stamp, uid, legacyProductId, AGENT_PERM_MIRROR_KEY, completeLegacyProductSamples, completeMoralCardCatalogSamples, syncMoralCardCatalog, syncAgentPermissionMirror, completeProductStyleSamples, completeProductImageSamples, completeSchoolDemoCodes, removeLegacyLevelRegionScopes, normalizeAgentPrices };
window.ZxhChannel = Channel;

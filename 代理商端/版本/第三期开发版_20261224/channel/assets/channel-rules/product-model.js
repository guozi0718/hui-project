export const PRODUCT_TYPES = ['智能校徽类', '德育点评卡类'];

export const CATEGORIES_BY_TYPE = {
  智能校徽类: ['有源', '无源', '其他'],
  德育点评卡类: ['二维码点评卡', 'RFID点评卡'],
};

const LEGACY_MORAL_CATEGORY_MAP = {
  RFID积分卡: 'RFID点评卡',
  二维码积分卡: '二维码点评卡',
  RFID点评卡: 'RFID点评卡',
  二维码点评卡: '二维码点评卡',
};

export function normalizeMoralCategory(category) {
  return LEGACY_MORAL_CATEGORY_MAP[category] || category;
}

export function inferProductType(category, explicitType = '') {
  if (explicitType === '德育积分卡类' || explicitType === '德育点评卡类') return '德育点评卡类';
  if (PRODUCT_TYPES.includes(explicitType)) return explicitType;
  const normCat = normalizeMoralCategory(category);
  if (CATEGORIES_BY_TYPE['德育点评卡类'].includes(normCat)) return '德育点评卡类';
  return '智能校徽类';
}

export function formatProductDisplayName(model) {
  if (!model) return '';
  const code = String(model.modelCode ?? '').trim();
  const name = String(model.modelName ?? '').replace(/积分卡/g, '点评卡').trim();
  if (!code) return name;
  if (!name) return code;
  return name.toUpperCase().startsWith(code.toUpperCase()) ? name : `${code} ${name}`;
}

export const INITIAL_MORAL_CARD_MODELS = [
  {
    id: 'product-mc-qr-1',
    productType: '德育点评卡类',
    modelCode: 'MC-QR-01',
    modelName: '二维码标准点评卡',
    category: '二维码点评卡',
    versionSpec: '双面覆膜 · CR80标准卡(85.5×54mm)',
    supplyPrice: '1.20',
    maxPrice: '5.00',
    status: '启用',
    remark: '专属二维码德育点评卡，支持教师端扫码即时发放成长值',
    referenced: true,
    createdAt: '2026-11-02 11:00',
    createdBy: '范越',
    updatedAt: '2026-12-02 14:10',
    updatedBy: '范越',
  },
  {
    id: 'product-mc-rfid-1',
    productType: '德育点评卡类',
    modelCode: 'MC-RFID-01',
    modelName: 'RFID标准点评卡',
    category: 'RFID点评卡',
    versionSpec: '13.56MHz · CR80标准卡(85.5×54mm)',
    supplyPrice: '3.50',
    maxPrice: '10.00',
    status: '启用',
    remark: '高频RFID感应德育点评卡，支持电子班牌及读卡终端刷卡加分',
    referenced: true,
    createdAt: '2026-11-01 09:30',
    createdBy: '范越',
    updatedAt: '2026-12-01 10:15',
    updatedBy: '范越',
  },
];

export const INITIAL_PRODUCT_MODELS = [
  {
    id: 'product-k3',
    productType: '智能校徽类',
    modelCode: 'K3',
    modelName: 'K3 智能校徽',
    category: '有源',
    versionSpec: '4G · 标准版',
    supplyPrice: '100.00',
    maxPrice: '199.00',
    status: '启用',
    remark: '标准定位考勤款',
    referenced: true,
    createdAt: '2026-08-18 10:12',
    createdBy: '范越',
    updatedAt: '2026-10-26 15:38',
    updatedBy: '范越',
  },
  {
    id: 'product-k5',
    productType: '智能校徽类',
    modelCode: 'K5',
    modelName: 'K5 视频校徽',
    category: '有源',
    versionSpec: '4G · 视频版',
    supplyPrice: '180.00',
    maxPrice: '299.00',
    status: '启用',
    remark: '支持视频通话与 SOS',
    referenced: true,
    createdAt: '2026-08-18 10:35',
    createdBy: '范越',
    updatedAt: '2026-10-25 11:20',
    updatedBy: '范越',
  },
  {
    id: 'product-s2',
    productType: '智能校徽类',
    modelCode: 'S2',
    modelName: 'S2 基础校徽',
    category: '无源',
    versionSpec: '13.56MHz · 标准版',
    supplyPrice: '18.00',
    maxPrice: '59.00',
    status: '启用',
    remark: '无电池卡片款，适用于基础考勤场景',
    referenced: true,
    createdAt: '2026-08-20 09:15',
    createdBy: '范越',
    updatedAt: '2026-10-22 09:45',
    updatedBy: '范越',
  },
  ...INITIAL_MORAL_CARD_MODELS,
];

export const EMPTY_PRODUCT_DRAFT = {
  id: '',
  productType: '智能校徽类',
  modelCode: '',
  modelName: '',
  category: '无源',
  versionSpec: '',
  supplyPrice: '',
  maxPrice: '',
  status: '启用',
  remark: '',
  referenced: false,
};

const normalize = (value) => String(value ?? '').trim().toLocaleLowerCase('zh-CN');
const moneyPattern = /^\d+(\.\d{1,2})?$/;

export function validateProductModel(draft, models, scope = 'all') {
  const errors = {};
  const checkBasic = scope === 'all' || scope === 'basic';
  const checkPricing = scope === 'all' || scope === 'pricing';

  if (checkBasic) {
    const productType = inferProductType(draft.category, draft.productType);
    const allowedCategories = CATEGORIES_BY_TYPE[productType] || [];
    const modelCode = String(draft.modelCode ?? '').trim();
    const modelName = String(draft.modelName ?? '').trim();
    const versionSpec = String(draft.versionSpec ?? '').trim();
    const remark = String(draft.remark ?? '').trim();

    const existing = draft.id ? models.find((model) => model.id === draft.id) : null;
    if (!PRODUCT_TYPES.includes(draft.productType || productType)) errors.productType = '请选择产品类型';
    else if (existing && !existing.legacyIncomplete && inferProductType(existing.category, existing.productType) !== (draft.productType || productType)) {
      errors.productType = '产品类型创建后不可修改';
    }

    if (!modelCode) errors.modelCode = '请输入型号编码';
    else if (!/^[A-Z0-9-]{2,32}$/.test(modelCode)) errors.modelCode = '请输入2–32位大写字母、数字或短横线';
    else if (models.some((model) => model.id !== draft.id && normalize(model.modelCode) === normalize(modelCode))) errors.modelCode = '该型号编码已存在';

    if (!modelName) errors.modelName = '请输入型号名称';
    else if (modelName.length < 2 || modelName.length > 50) errors.modelName = '型号名称需为2–50个字符';
    else if (models.some(model => model.id !== draft.id && normalize(model.modelName) === normalize(modelName))) errors.modelName = '该型号名称已存在';

    if (!allowedCategories.includes(draft.category)) errors.category = '请选择与产品类型匹配的产品类别';

    if (versionSpec.length > 100) errors.versionSpec = '版本/规格不能超过100个字符';

    if (remark.length > 200) errors.remark = '备注不能超过200个字符';
  }

  if (checkPricing) {
    const prices = [
      ['supplyPrice', '请输入代理拿货基准价'],
      ['maxPrice', '请输入最高销售价'],
    ];

    prices.forEach(([key, requiredMessage]) => {
      const value = String(draft[key] ?? '').trim();
      if (!value) errors[key] = requiredMessage;
      else if (!moneyPattern.test(value) || Number(value) <= 0) errors[key] = '请输入大于0且最多两位小数的金额';
      else if (Number(value) > 99999.99) errors[key] = '价格不能超过99,999.99元';
    });

    const supplyPrice = Number(draft.supplyPrice);
    const maxPrice = Number(draft.maxPrice);
    if (!errors.maxPrice && !errors.supplyPrice && maxPrice < supplyPrice) errors.maxPrice = '最高销售价不能低于代理拿货基准价';
  }

  return errors;
}

export function filterProductModels(models, filters) {
  const keyword = normalize(filters.keyword);
  const allCategories = [...CATEGORIES_BY_TYPE['智能校徽类'], ...CATEGORIES_BY_TYPE['德育点评卡类']];
  return models.filter((model) => {
    const normCat = normalizeMoralCategory(model.category);
    const pType = inferProductType(normCat, model.productType);
    const filterType = filters.productType === '德育积分卡类' ? '德育点评卡类' : filters.productType;
    const filterCat = normalizeMoralCategory(filters.category);
    const matchesType = !filterType || filterType === '全部' || pType === filterType;
    const matchesKeyword = !keyword
      || normalize(model.modelCode).includes(keyword)
      || normalize(model.modelName).includes(keyword);
    const matchesCategory = !filterCat || filterCat === '全部'
      || (filterCat === '其他' ? !allCategories.includes(normCat) : normCat === filterCat);
    const matchesStatus = !filters.status || filters.status === '全部' || model.status === filters.status;
    return matchesType && matchesKeyword && matchesCategory && matchesStatus;
  });
}

export function formatCurrency(value) {
  return `¥${Number(value).toFixed(2)}`;
}

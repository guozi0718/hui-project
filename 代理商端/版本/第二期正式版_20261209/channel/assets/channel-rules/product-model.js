export const INITIAL_PRODUCT_MODELS = [
  {
    id: 'product-k3',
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
];

export const EMPTY_PRODUCT_DRAFT = {
  id: '',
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
    const modelCode = String(draft.modelCode ?? '').trim();
    const modelName = String(draft.modelName ?? '').trim();
    const versionSpec = String(draft.versionSpec ?? '').trim();
    const remark = String(draft.remark ?? '').trim();

    if (!modelCode) errors.modelCode = '请输入型号编码';
    else if (!/^[A-Z0-9-]{2,32}$/.test(modelCode)) errors.modelCode = '请输入2–32位大写字母、数字或短横线';
    else if (models.some((model) => model.id !== draft.id && normalize(model.modelCode) === normalize(modelCode))) errors.modelCode = '该型号编码已存在';

    if (!modelName) errors.modelName = '请输入型号名称';
    else if (modelName.length < 2 || modelName.length > 50) errors.modelName = '型号名称需为2–50个字符';
    else if (models.some(model => model.id !== draft.id && normalize(model.modelName) === normalize(modelName))) errors.modelName = '该型号名称已存在';

    if (!['有源', '无源'].includes(draft.category)) errors.category = '请选择产品类别';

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
  return models.filter((model) => {
    const matchesKeyword = !keyword
      || normalize(model.modelCode).includes(keyword)
      || normalize(model.modelName).includes(keyword);
    const matchesCategory = !filters.category || filters.category === '全部'
      || (filters.category === '其他' ? !['有源', '无源'].includes(model.category) : model.category === filters.category);
    const matchesStatus = filters.status === '全部' || model.status === filters.status;
    return matchesKeyword && matchesCategory && matchesStatus;
  });
}

export function formatCurrency(value) {
  return `¥${Number(value).toFixed(2)}`;
}

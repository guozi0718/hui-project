export const SCHOOL_STAGES = ['小学', '初中', '高中'];
export const SCHOOL_NATURES = ['公办', '民办', '其他'];
export const SCHOOL_SOURCES = ['平台新增', '平台导入', '代理申请'];

export const REGION_OPTIONS = {
  provinces: ['浙江省', '江苏省'],
  cities: {
    浙江省: ['杭州市', '宁波市', '嘉兴市', '绍兴市', '金华市'],
    江苏省: ['苏州市', '南京市'],
  },
  districts: {
    杭州市: ['滨江区', '西湖区', '拱墅区', '上城区'],
    宁波市: ['鄞州区', '海曙区'],
    嘉兴市: ['南湖区', '秀洲区'],
    绍兴市: ['越城区', '柯桥区'],
    金华市: ['婺城区', '金东区'],
    苏州市: ['姑苏区', '吴中区'],
    南京市: ['鼓楼区', '建邺区'],
  },
};

export const INITIAL_SCHOOLS = [
  {
    id: 'school-qianjiang', name: '杭州市钱江实验学校', shortName: '钱江实验学校', schoolCode: '3133001026',
    creditCode: '12330102MB1Q10260A', nature: '公办', enabledStages: ['小学', '初中'], schoolSystem: '六三制',
    province: '浙江省', city: '杭州市', district: '上城区', detailAddress: '钱江路120号', officePhone: '0571-86002026',
    status: '启用', source: '平台新增', remark: '代理商学校业务演示样例', channelRelation: '代理',
    currentAgent: '杭州启航教育科技有限公司', currentAgentId: 'agent-hangzhou-qihang', accountStatus: '未开户',
    referenced: true, activeActivityCount: 0, gradeUsage: {}, createdBy: '范越', createdAt: '2026-10-28 10:00', updatedBy: '范越', updatedAt: '2026-10-28 10:00',
  },
  {
    id: 'school-binjiang',
    name: '杭州市滨江实验小学',
    shortName: '滨江实验小学',
    schoolCode: '3133000123',
    creditCode: '12330108MB1A08231X',
    nature: '公办',
    enabledStages: ['小学'],
    schoolSystem: '六三制',
    province: '浙江省',
    city: '杭州市',
    district: '滨江区',
    detailAddress: '滨盛路128号',
    officePhone: '0571-88002026',
    status: '启用',
    source: '平台导入',
    remark: '平台首批学校主数据',
    channelRelation: '公司直营',
    currentAgent: '',
    accountStatus: '正式',
    referenced: true,
    activeActivityCount: 2,
    gradeUsage: { 小学: { classes: 36, students: 1628 } },
    createdBy: '范越',
    createdAt: '2026-03-01 09:10',
    updatedBy: '范越',
    updatedAt: '2026-10-25 14:20',
  },
  {
    id: 'school-wenlan',
    name: '杭州市文澜未来小学',
    shortName: '文澜未来小学',
    schoolCode: '3133000456',
    creditCode: '12330106MB0W08129R',
    nature: '民办',
    enabledStages: ['小学'],
    schoolSystem: '六三制',
    province: '浙江省',
    city: '杭州市',
    district: '拱墅区',
    detailAddress: '康桥路88号',
    officePhone: '0571-88201126',
    status: '启用',
    source: '平台新增',
    remark: '',
    channelRelation: '未建立',
    currentAgent: '',
    accountStatus: '未开户',
    referenced: false,
    activeActivityCount: 0,
    gradeUsage: {},
    createdBy: '范越',
    createdAt: '2026-08-12 11:30',
    updatedBy: '范越',
    updatedAt: '2026-10-24 09:40',
  },
  {
    id: 'school-ningbo-experimental',
    name: '宁波市实验初级中学',
    shortName: '宁波实验初中',
    schoolCode: '3133000789',
    creditCode: '12330212MB1N08374Q',
    nature: '公办',
    enabledStages: ['初中'],
    schoolSystem: '六三制',
    province: '浙江省',
    city: '宁波市',
    district: '鄞州区',
    detailAddress: '学府路66号',
    officePhone: '0574-88190086',
    status: '启用',
    source: '平台导入',
    remark: '',
    channelRelation: '代理',
    currentAgent: '宁波云启教育科技有限公司',
    currentAgentId: 'agent-ningbo-yunqi',
    accountStatus: '正式',
    referenced: true,
    activeActivityCount: 1,
    gradeUsage: { 初中: { classes: 12, students: 520 } },
    createdBy: '范越',
    createdAt: '2026-04-18 15:20',
    updatedBy: '范越',
    updatedAt: '2026-10-22 16:10',
  },
  {
    id: 'school-suzhou-high',
    name: '苏州市启明高级中学',
    shortName: '启明高中',
    schoolCode: '3132000234',
    creditCode: '12320508MB1S09261K',
    nature: '公办',
    enabledStages: ['高中'],
    schoolSystem: '',
    province: '江苏省',
    city: '苏州市',
    district: '姑苏区',
    detailAddress: '平江路216号',
    officePhone: '',
    status: '停用',
    source: '平台新增',
    remark: '校区调整中',
    channelRelation: '未建立',
    currentAgent: '',
    accountStatus: '未开户',
    referenced: false,
    activeActivityCount: 0,
    gradeUsage: {},
    createdBy: '范越',
    createdAt: '2026-06-20 10:05',
    updatedBy: '范越',
    updatedAt: '2026-10-20 08:30',
  },
  {
    id: 'school-caihe-second',
    name: '杭州市采荷第二小学',
    shortName: '采荷二小',
    schoolCode: '3133000988',
    creditCode: '12330102MB1C04218D',
    nature: '公办',
    enabledStages: ['小学'],
    schoolSystem: '六三制',
    province: '浙江省',
    city: '杭州市',
    district: '上城区',
    detailAddress: '采荷路42号',
    officePhone: '0571-86042918',
    status: '启用',
    source: '平台导入',
    remark: '已建立代理专属关系',
    channelRelation: '代理',
    currentAgent: '杭州启航教育科技有限公司',
    currentAgentId: 'agent-hangzhou-qihang',
    accountStatus: '正式',
    referenced: true,
    activeActivityCount: 1,
    gradeUsage: { 小学: { classes: 24, students: 1024 } },
    createdBy: '范越',
    createdAt: '2026-05-16 10:20',
    updatedBy: '范越',
    updatedAt: '2026-10-26 11:08',
  },
];

export const INITIAL_SCHOOL_APPLICATIONS = [
  {
    id: 'application-xihu-future',
    name: '西湖未来小学',
    shortName: '西湖未来小学',
    schoolCode: '3133001122',
    creditCode: '52330106MJ8891026P',
    nature: '民办',
    enabledStages: ['小学'],
    schoolSystem: '六三制',
    province: '浙江省',
    city: '杭州市',
    district: '西湖区',
    detailAddress: '文新路168号',
    officePhone: '0571-88991236',
    remark: '学校基础库未查询到，申请新增主数据。',
    applicantAgentId: 'agent-hangzhou-qihang',
    applicantAgentName: '杭州启航教育科技有限公司',
    agentStatus: '启用',
    regionAllowed: true,
    channelAvailable: true,
    evidenceFiles: ['办学许可证.pdf'],
    status: '待审核',
    submittedAt: '2026-10-28 14:20',
    reviewedAt: '',
    reviewOpinion: '',
    reviewAction: '',
  },
  {
    id: 'application-wenlan-duplicate',
    name: '杭州市文澜未来小学',
    shortName: '文澜未来小学',
    schoolCode: '3133000456',
    creditCode: '12330106MB0W08129R',
    nature: '民办',
    enabledStages: ['小学'],
    schoolSystem: '六三制',
    province: '浙江省',
    city: '杭州市',
    district: '拱墅区',
    detailAddress: '康桥路88号',
    officePhone: '',
    remark: '申请建立学校合作关系。',
    applicantAgentId: 'agent-hangzhou-qihang',
    applicantAgentName: '杭州启航教育科技有限公司',
    agentStatus: '启用',
    regionAllowed: true,
    channelAvailable: true,
    evidenceFiles: [],
    status: '待审核',
    submittedAt: '2026-10-28 10:36',
    reviewedAt: '',
    reviewOpinion: '',
    reviewAction: '',
  },
  {
    id: 'application-nanjing-outside',
    name: '南京市建邺未来小学',
    shortName: '建邺未来小学',
    schoolCode: '3132000567',
    creditCode: '12320105MB1N06294H',
    nature: '公办',
    enabledStages: ['小学'],
    schoolSystem: '六三制',
    province: '江苏省',
    city: '南京市',
    district: '建邺区',
    detailAddress: '江东中路199号',
    officePhone: '',
    remark: '',
    applicantAgentId: 'agent-hangzhou-qihang',
    applicantAgentName: '杭州启航教育科技有限公司',
    agentStatus: '启用',
    regionAllowed: false,
    channelAvailable: true,
    evidenceFiles: ['机构证明.png'],
    status: '待审核',
    submittedAt: '2026-10-27 16:08',
    reviewedAt: '',
    reviewOpinion: '',
    reviewAction: '',
  },
  {
    id: 'application-jiaxing-rejected',
    name: '嘉兴市星桥初级中学',
    shortName: '星桥初中',
    schoolCode: '3133000890',
    creditCode: '12330402MB1J07413D',
    nature: '民办',
    enabledStages: ['初中'],
    schoolSystem: '六三制',
    province: '浙江省',
    city: '嘉兴市',
    district: '南湖区',
    detailAddress: '庆丰路91号',
    officePhone: '',
    remark: '',
    applicantAgentId: 'agent-jiaxing-xingqiao',
    applicantAgentName: '嘉兴星桥校园服务有限公司',
    agentStatus: '启用',
    regionAllowed: true,
    channelAvailable: true,
    evidenceFiles: [],
    status: '已驳回',
    submittedAt: '2026-10-20 09:12',
    reviewedAt: '2026-10-20 15:30',
    reviewOpinion: '统一社会信用代码与提交证明不一致，请核实后重新提交。',
    reviewAction: 'REJECT',
  },
];

export const EMPTY_SCHOOL_DRAFT = {
  id: '',
  name: '',
  shortName: '',
  creditCode: '',
  nature: '公办',
  enabledStages: [],
  schoolSystem: '',
  province: '浙江省',
  city: '杭州市',
  district: '滨江区',
  detailAddress: '',
  officePhone: '',
  status: '启用',
  source: '平台新增',
  remark: '',
  channelRelation: '未建立',
  currentAgent: '',
  accountStatus: '未开户',
  referenced: false,
  activeActivityCount: 0,
  gradeUsage: {},
};

export const SCHOOL_FILTER_DEFAULTS = {
  keyword: '', province: '全部', city: '全部', district: '全部',
  stage: '全部', source: '全部', status: '全部',
};

export const APPLICATION_FILTER_DEFAULTS = { keyword: '', agent: '全部', status: '待审核' };

const normalize = (value) => String(value ?? '').trim().toLocaleLowerCase('zh-CN');
const needsSchoolSystem = (stages = []) => stages.includes('小学') || stages.includes('初中');

export function validateSchoolMaster(draft, schools, originalSchool = null) {
  const errors = {};
  const name = String(draft.name ?? '').trim();
  const shortName = String(draft.shortName ?? '').trim();
  const creditCode = String(draft.creditCode ?? '').trim();
  const address = String(draft.detailAddress ?? '').trim();
  const phone = String(draft.officePhone ?? '').trim();
  const remark = String(draft.remark ?? '').trim();

  if (!name) errors.name = '请输入学校标准名称';
  else if (name.length < 2 || name.length > 100) errors.name = '学校标准名称需为2–100个字符';
  if (shortName.length > 30) errors.shortName = '学校简称不能超过30个字符';

  if (!creditCode) errors.creditCode = '请输入统一社会信用代码';
  else if (!/^[A-Z0-9]{18}$/.test(creditCode)) errors.creditCode = '统一社会信用代码需为18位大写字母或数字';
  else if (schools.some((school) => school.id !== draft.id && normalize(school.creditCode) === normalize(creditCode))) errors.creditCode = '该统一社会信用代码已存在';

  if (name && draft.district && schools.some((school) => school.id !== draft.id
    && normalize(school.name) === normalize(name) && school.district === draft.district)) {
    errors.name = '该区县已存在同名学校';
  }
  if (!SCHOOL_NATURES.includes(draft.nature)) errors.nature = '请选择办学性质';
  if (!Array.isArray(draft.enabledStages) || !draft.enabledStages.length) errors.enabledStages = '请至少选择一个开设学段';
  else if (draft.enabledStages.some((stage) => !SCHOOL_STAGES.includes(stage))) errors.enabledStages = '开设学段包含无效选项';
  if (needsSchoolSystem(draft.enabledStages) && !['六三制', '五四制'].includes(draft.schoolSystem)) errors.schoolSystem = '请选择六三制或五四制';

  if (!draft.province || !draft.city || !draft.district) errors.region = '请选择完整的省、市、区县';
  if (!address) errors.detailAddress = '请输入详细地址';
  else if (address.length > 200) errors.detailAddress = '详细地址不能超过200个字符';
  if (phone && !/^(1\d{10}|0\d{2,3}-?\d{7,8})$/.test(phone)) errors.officePhone = '请输入正确的手机号或固定电话';
  if (!['启用', '停用'].includes(draft.status)) errors.status = '请选择状态';
  if (remark.length > 200) errors.remark = '备注不能超过200个字符';
  return errors;
}

export function filterSchools(schools, filters) {
  const keyword = normalize(filters.keyword);
  return schools.filter((school) => {
    const matchesKeyword = !keyword || normalize(school.name).includes(keyword)
      || normalize(school.shortName).includes(keyword)
      || normalize(school.creditCode).includes(keyword);
    return matchesKeyword
      && (filters.province === '全部' || school.province === filters.province)
      && (filters.city === '全部' || school.city === filters.city)
      && (filters.district === '全部' || school.district === filters.district)
      && (filters.stage === '全部' || school.enabledStages.includes(filters.stage))
      && (filters.source === '全部' || school.source === filters.source)
      && (filters.status === '全部' || school.status === filters.status);
  });
}

export function filterSchoolApplications(applications, filters) {
  const keyword = normalize(filters.keyword);
  return applications.filter((application) => {
    const matchesKeyword = !keyword || normalize(application.name).includes(keyword)
      || normalize(application.creditCode).includes(keyword);
    return matchesKeyword
      && (filters.agent === '全部' || application.applicantAgentName === filters.agent)
      && (filters.status === '全部' || application.status === filters.status);
  });
}

export function findDuplicateSchool(application, schools) {
  return (application.creditCode ? schools.find((school) => normalize(school.creditCode) === normalize(application.creditCode)) : null)
    || schools.find((school) => normalize(school.name) === normalize(application.name) && school.district === application.district)
    || null;
}

export function validateSchoolEntrySubmission(application, schools) {
  const errors = validateSchoolMaster({ ...application, status: '启用' }, []);
  if (Object.keys(errors).length) return { errors, duplicateSchool: null };
  return { errors: {}, duplicateSchool: findDuplicateSchool(application, schools) };
}

export function getApplicationRelationshipBlocks(application, duplicateSchool = null) {
  const blocks = [];
  if (application.agentStatus !== '启用') blocks.push('申请代理商状态无效');
  if (!application.channelAvailable && duplicateSchool?.channelRelation !== '未建立') blocks.push('学校已归属其他渠道');
  return blocks;
}

export function applicationToSchool(application, relationMode = 'NONE') {
  return {
    id: `school-${application.id}`,
    name: application.name,
    shortName: application.shortName,
    creditCode: application.creditCode || '',
    nature: application.nature,
    enabledStages: [...application.enabledStages],
    schoolSystem: application.schoolSystem,
    province: application.province,
    city: application.city,
    district: application.district,
    detailAddress: application.detailAddress,
    officePhone: application.officePhone,
    status: '启用',
    source: '代理申请',
    remark: application.remark,
    channelRelation: relationMode === 'AGENT' ? '代理' : '未建立',
    currentAgent: relationMode === 'AGENT' ? application.applicantAgentName : '',
    currentAgentId: relationMode === 'AGENT' ? application.applicantAgentId : '',
    accountStatus: '未开户',
    referenced: relationMode === 'AGENT',
    activeActivityCount: 0,
    gradeUsage: {},
    createdBy: '范越',
    createdAt: '刚刚',
    updatedBy: '范越',
    updatedAt: '刚刚',
  };
}

export function calculateSchoolConfigImpact(currentSchool, nextSchool) {
  const currentStages = currentSchool?.enabledStages || [];
  const nextStages = nextSchool.enabledStages || [];
  const removedStages = currentStages.filter((stage) => !nextStages.includes(stage));
  const addedStages = nextStages.filter((stage) => !currentStages.includes(stage));
  const systemChanged = Boolean(currentSchool && currentSchool.schoolSystem !== nextSchool.schoolSystem);
  const conflicts = [];

  removedStages.forEach((stage) => {
    const usage = currentSchool.gradeUsage?.[stage];
    if (usage && (usage.classes > 0 || usage.students > 0)) conflicts.push({ stage, reason: `已有${usage.classes}个班级、${usage.students}名在读学生` });
  });
  if (systemChanged) {
    ['小学', '初中'].forEach((stage) => {
      const usage = currentSchool.gradeUsage?.[stage];
      if (usage && (usage.classes > 0 || usage.students > 0)) conflicts.push({ stage, reason: `学制变更将影响${usage.classes}个班级、${usage.students}名在读学生` });
    });
  }
  return { removedStages, addedStages, systemChanged, conflicts };
}

export function validateSchoolImportRows(rows, schools) {
  const accepted = [];
  const rejected = [];
  const working = [...schools];
  rows.forEach((row, index) => {
    const candidate = { ...EMPTY_SCHOOL_DRAFT, ...row, id: `import-row-${index}`, source: '平台导入', status: '启用' };
    const errors = validateSchoolMaster(candidate, working);
    if (Object.keys(errors).length) rejected.push({ row: index + 2, name: candidate.name || '未填写', reasons: Object.values(errors) });
    else {
      accepted.push(candidate);
      working.push(candidate);
    }
  });
  return { accepted, rejected };
}

export const SCHOOL_IMPORT_ROWS = [
  {
    name: '杭州市钱塘实验小学', shortName: '钱塘实验小学', schoolCode: '3133001201', creditCode: '12330114MB1Q06742M',
    nature: '公办', enabledStages: ['小学'], schoolSystem: '六三制',
    province: '浙江省', city: '杭州市', district: '上城区', detailAddress: '钱江路218号',
  },
  {
    name: '绍兴市柯桥未来初级中学', shortName: '柯桥未来初中', schoolCode: '3133001202', creditCode: '12330603MB1K05472T',
    nature: '民办', enabledStages: ['初中'], schoolSystem: '六三制',
    province: '浙江省', city: '绍兴市', district: '柯桥区', detailAddress: '育才路99号',
  },
  {
    name: '重复信用代码学校', schoolCode: '3133000123', creditCode: '12330108MB1A08231X', nature: '公办',
    enabledStages: ['小学'], schoolSystem: '六三制', province: '浙江省', city: '杭州市', district: '滨江区', detailAddress: '测试地址1号',
  },
  {
    name: '缺少学制学校', schoolCode: '3133001203', creditCode: '12330106MB1T12345X', nature: '公办',
    enabledStages: ['小学'], schoolSystem: '', province: '浙江省', city: '杭州市', district: '西湖区', detailAddress: '测试地址2号',
  },
];

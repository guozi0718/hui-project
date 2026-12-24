export const CUSTOMER_TYPES = [
  { id: 'PROVINCE', name: '省厅客户' },
  { id: 'CITY', name: '地市客户' },
  { id: 'DISTRICT', name: '区/县客户' },
  { id: 'SCHOOL', name: '学校客户' },
  { id: 'AGENT', name: '代理商客户' },
];

const AGENT_CUSTOMER_CONTACTS = {
  'customer-hangzhou-qihang': ['陈经理', '13800006210', '浙江省·杭州市'],
  'customer-jiaxing-xingqiao': ['沈经理', '13700005236', '浙江省·嘉兴市'],
  'customer-shaoxing-xinhang': ['王经理', '13900001234', '浙江省·绍兴市'],
  'customer-suzhou-borui': ['吴女士', '18600002034', '江苏省·苏州市'],
  'customer-ningbo-yunqi': ['林女士', '18600000917', '浙江省·宁波市'],
  'customer-jinhua-zhihui': ['张经理', '13900008316', '浙江省·金华市'],
  'customer-huzhou-tongchuang': ['周经理', '13600004218', '浙江省·湖州市'],
  'customer-taizhou-qiming': ['赵经理', '13700003218', '浙江省·台州市'],
};

export function enrichAgentCustomer(customer, index) {
  const [contactName = '', phone = '', region = ''] = AGENT_CUSTOMER_CONTACTS[customer.id] || [];
  return { type: 'AGENT', code: `CU20261023${String(index + 18).padStart(4, '0')}`, contactName, phone, region, ...customer };
}

export function getSchoolCustomerChannelLabel(customer, schools = [], agents = []) {
  if (customer.type !== 'SCHOOL') return '';
  const school = schools.find((item) => item.id === customer.schoolId);
  const channel = school ? school.channelRelation : customer.channelType;
  if (channel === '公司直营' || channel === 'DIRECT') return '公司直营';
  if (channel === '代理' || channel === 'AGENT') {
    const agentId = school ? school.currentAgentId : customer.agentId;
    return agents.find((agent) => agent.id === agentId)?.agentName || school?.currentAgent || '代理商待关联';
  }
  return '未建立渠道关系';
}

export const INITIAL_OTHER_CUSTOMERS = [
  { id: 'customer-hebei-education', code: 'CU202610010001', name: '河北省教育厅客户', type: 'PROVINCE', region: '河北省', contactName: '李老师', phone: '13800001101' },
  { id: 'customer-baoding', code: 'CU2026090562038694', name: '保定客户', type: 'CITY', region: '河北省·保定市', contactName: '董老师', phone: '18300001765' },
  { id: 'customer-motuo', code: 'CU2026092114354039', name: '西藏自治区林芝市墨脱县客户', type: 'DISTRICT', region: '西藏自治区·林芝市·墨脱县', contactName: '于浩', phone: '19100007849' },
  { id: 'customer-changli-school', code: 'CU2026102187579381', name: '昌黎县昌黎镇第八完全小学', type: 'SCHOOL', channelType: 'DIRECT', region: '河北省·秦皇岛市·昌黎县', contactName: '王帅', phone: '18100007856' },
  { id: 'customer-ningbo-school', code: 'CU202604180002', name: '宁波市实验初级中学', type: 'SCHOOL', schoolId: 'school-ningbo-experimental', region: '浙江省·宁波市·鄞州区', contactName: '张老师', phone: '13800001986' },
  { id: 'customer-caihe-school', code: 'CU202605160003', name: '杭州市采荷第二小学', type: 'SCHOOL', schoolId: 'school-caihe-second', region: '浙江省·杭州市·上城区', contactName: '李老师', phone: '13800002026' },
].map((customer) => ({ ...customer, status: 'ENABLED', profileComplete: true, missingProfileFields: [] }));

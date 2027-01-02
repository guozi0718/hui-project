import './channel-integration.js?v=20261123-contract-pages-permissions';
import './ops-indicators.js?v=20261123-ops-indicators-home';
import './channel-package.js?v=20261124-package-channel-profit';
import './moral-card-package.js?v=20261216-agent-moral-card';
import { Channel as C, S, M, Rules as R, day, schoolRegion, isProductSelectable } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import * as Continuity from './channel-continuity.js?v=20261123-contract-pages-permissions';
import * as A from './channel-agent-service.js?v=20261123-contract-pages-permissions';
import * as T from './channel-agent-team.js?v=20261123-contract-pages-permissions';
import { installBusiness, sharedPages, nestedPages, seedBusiness, syncFinanceOrders } from './channel-agent-business.js?v=20261217-moral-products';
import { createAdmin } from './channel-agent-admin.js?v=20261123-contract-pages-permissions';
import { entryNextStep } from './channel-rules/application-records.js?v=20261123-customer-owner-filter-r2';
import { createSchoolContractPermissions } from './school-contract-permissions.js?v=20261123-contract-pages-permissions';
import { schoolCooperationSearch } from './channel-rules/school-cooperation-search.js';
import { createAgentNotifications } from './agent-notifications.js?v=20261125-agent-notifications';
import { createDemoReset } from './demo-reset.js?v=20261126-header-demo-reset';

const agentNotifications = createAgentNotifications();
const demoReset = createDemoReset({ persistence: C, onReset: () => {
  clearDrafts();
  try {
    sessionStorage.removeItem('zxh-demo-agent'); sessionStorage.removeItem('zxh-demo-agent-member'); sessionStorage.removeItem('zxh-agent-detail-id');
    sessionStorage.setItem('zxh-demo-reset-success', '1');
  } catch {}
  const target = new URL(location.href); target.searchParams.delete('demoReset'); target.hash = portal === 'AGENT' ? 'agentSchoolCustomer' : 'customerManagement';
  history.replaceState(null, '', target);
  location.reload();
} });

const U = C.ui, E = esc, clone = structuredClone;
const permittedAction = action => { const feature = T.portalActionPermission(action, dlg || {}); return portal !== 'AGENT' || !feature || T.allowed(agentId, memberId, feature); };
const B = (label, action, primary = false, disabled = false) => !permittedAction(action) ? '' : `<button type="button" class="btn ${primary ? 'pri' : ''}" data-ap="${E(action)}" ${disabled ? 'disabled' : ''}>${E(label)}</button>`;
const L = (label, action) => !permittedAction(action) ? '' : `<button type="button" class="lk" data-ap="${E(action)}">${E(label)}</button>`;
const I = U.input, F = U.field, Q = U.select, N = U.note, section = U.section;
const textarea = (key, value = '') => `<textarea class="ipt" data-cf="${key}" maxlength="200">${E(value)}</textarea>`;
const money = value => Number.isFinite(Number(value)) ? `¥${Number(value).toFixed(2)}` : '价格待完善';
const labelType = value => R.Contract.CONTRACT_TYPE_LABELS[value] || '—';
const stateText = value => ({ PENDING: '待审核', APPROVED: '已通过', REJECTED: '已驳回', INVALIDATED: '已失效', WITHDRAWN: '已撤回', '待审核': '待审核', '已通过': '已通过', '已驳回': '已驳回' })[value] || value;
const matches = (keyword, ...values) => !keyword || values.some(v => String(v || '').toLowerCase().includes(keyword.toLowerCase()));
let portal = 'OPS', agentId = 'agent-hangzhou-approved-demo', memberId = '', dlg = null;
try { agentId = sessionStorage.getItem('zxh-demo-agent') || agentId; memberId = sessionStorage.getItem('zxh-demo-agent-member') || ''; } catch {}
const activeAgent = () => A.agentById(agentId);
const access = () => ({ ...A.accessFor(agentId), canView: T.allowed(agentId, memberId),
  ...Object.fromEntries(Object.entries({ canApplyRelationship: 'SCHOOL_RELATION_APPLY', canApplyEntry: 'SCHOOL_ENTRY_APPLY', canEditCustomers: 'SCHOOL_CUSTOMER_UPDATE', canManageContracts: 'SCHOOL_CONTRACT_CREATE', canOpenAccounts: 'SCHOOL_ACCOUNT_CREATE', canConfigureActivities: 'BADGE_ACTIVITY_VIEW', canConfigureMoralPkg: 'SCHOOL_MORAL_CARD_PKG' }).map(([key, feature]) => [key, T.allowed(agentId, memberId, feature)])),
  reason: A.accessFor(agentId).reason || '当前内部账号停用、角色失效或未获授权' });
const ownSchools = () => S.schools.filter(s => s.currentAgentId === agentId);
const schoolCustomer = id => { const customer = A.customerForSchool(id); return customer?.agentId === agentId ? customer : null; };
const schoolName = id => A.schoolById(id)?.name || '学校资料不存在';
const normalizeAgentPage = key => key === 'agentCooperation' ? 'agentPersonalCenter' : key;
const isAgentPage = key => agentPages.some(([k]) => k === normalizeAgentPage(key)) || sharedPages.includes(key) || nestedPages.includes(key);
function tryAction(fn) { try { const result = fn(); if (result?.catch) result.catch(ex => error(ex.message || '操作失败，请重试')); return result; } catch (ex) { error(ex.message || '操作失败，请重试'); } }
function show(title, html, buttons = [['取消', 'close'], ['保存', 'save', true]], { customerForm = false } = {}) {
  U.setDialog(dlg || { kind: 'portalRead' });
  if (customerForm) modal(title, `<div class="frm"><div class="ch-customer-form">${html}</div></div>`, [['关闭', 'close']], 2);
  else U.open(title, html, [['关闭', 'close']]);
  layer.querySelector('.df').innerHTML = buttons.map(([label, action, primary]) => B(label, action, primary)).join('');
  const x = layer.querySelector('.x'); delete x.dataset.ch; delete x.dataset.do; x.dataset.ap = 'close';
}
function finish(message, persisted = false) {
  if (!persisted && C.persist?.() === false) return error('数据已更新或保存失败，请重新打开后重试');
  const backToAccounts = dlg?.kind === 'portalAccount' && state.active === 'agentSchoolAccountForm';
  const backToContracts = dlg?.kind === 'portalFiling' && state.active === 'agentSchoolContractForm';
  dlg = null; U.setDialog(null); closeLayer();
  if (backToAccounts) openPage('agentSchoolAccount'); else if (backToContracts) openPage('agentSchoolContract'); else render();
  toast(message || '保存成功（本地演示）');
}
function pull() {
  if (dlg?.draft) {
    const formPage = dlg.kind === 'portalAccount' && state.active === 'agentSchoolAccountForm'
      || dlg.kind === 'portalFiling' && state.active === 'agentSchoolContractForm';
    Object.assign(dlg.draft, U.read(formPage ? document.querySelector(`[data-channel-page="${state.active}"]`) : layer));
    if (dlg.kind === 'portalFiling') {
      dlg.draft.people = (dlg.draft.people || []).map((person, index) => ({ name: dlg.draft['personName' + index] ?? person.name, phone: dlg.draft['personPhone' + index] ?? person.phone }));
    }
    if (dlg.kind === 'portalEntry') {
      const d = dlg.draft;
      if ('r0' in d) Object.assign(d, { province: d.r0 || '', city: d.r1 || '', district: d.r2 || '' });
    }
    if (dlg.kind === 'portalAccount') dlg.draft.reviews = [0, 1, 2].map(i => dlg.draft['review' + i] ?? dlg.draft.reviews[i]);
  }
  return dlg?.draft;
}
T.initializePortal();
if (memberId && !T.member(agentId, memberId)) memberId = '';
installBusiness({ mode: () => portal, agentId: () => agentId, userId: () => memberId });
const schoolPermissions = createSchoolContractPermissions(() => ({ portal, agentId, memberId }));
C.syncFinanceOrders = syncFinanceOrders;
seedBusiness(); syncFinanceOrders();
const admin = createAdmin({ agentId: () => agentId, userId: () => memberId, B, L, show, finish, cooperationInfo,
  setDialog: value => { dlg = value; U.setDialog(value); } });
function readonly(html) { return `<div class="ap-readonly">${html}</div>`; }
function schoolInfo(s) {
  return s ? U.schoolInfo(s) : N('选择学校后带出学校主数据。');
}
function files(files, key = 'materials', editable = true) {
  return `<div class="ap-files">${files.map((f, i) => `<div>${L(f.name, `file:${key}:${i}`)}${editable ? L('移除', `fileRemove:${key}:${i}`) : ''}</div>`).join('') || '<span class="tip">未上传</span>'}</div>${editable ? `<label class="btn">选择附件<input type="file" data-ap-upload="${key}" accept="image/jpeg,image/png,application/pdf" multiple hidden></label>${N('最多5个 JPG、PNG 或 PDF，单文件不超过10MB；本地会话预览。')}` : ''}`;
}
function unavailable() { return `<div class="ap-unavailable"><h3>当前代理商端不可用</h3><p>${E(access().reason || '请联系公司运管人员确认客户、合同及账号状态。')}</p>${B('查看个人中心', 'nav:agentPersonalCenter')}</div>`; }

// 每所合作学校一行；新合作申请审核通过时同步建立客户资料。
function customersPage() {
  if (!access().canView) return unavailable();
  const v = U.values(), head = U.head('学校客户管理', B('申请记录', 'applications') + B('申请学校入库', 'entryNew', false, !access().canApplyEntry) + B('申请已有学校合作', 'schoolSearch', true, !access().canApplyRelationship));
  const region = [v.customerRegion0, v.customerRegion1, v.customerRegion2].filter(Boolean).join(' ');
  const rows = ownSchools().map(school => ({ school, customer: schoolCustomer(school.id) }))
    .filter(({ school: s, customer: c }) => matches(v.keyword, c?.name || s.name)
      && (!region || (c?.region || schoolRegion(s).replaceAll('·', ' ')).startsWith(region)))
    .sort((a, b) => (b.customer?.created || '').localeCompare(a.customer?.created || ''));
  const columns = P.customerManagement.cols.map((label, index) => ({ label, index })).filter(x => x.label !== '客户类型');
  return head + U.filters([['客户名称', I('keyword', v.keyword)], ['客户区域', U.regions('customerRegion', [v.customerRegion0, v.customerRegion1, v.customerRegion2], 3, true)]])
    + U.listing([...columns.map(x => x.label), '操作'], rows.map(({ school: s, customer: c }) => {
      const customer = c || { id: '—', name: s.name, type: '学校客户', schoolId: s.id, agentId, region: schoolRegion(s).replaceAll('·', ' '), contact: '—', phone: '—' };
      const cells = window.ZxhBase.customerCells(customer);
      cells[1] = E(customer.name);
      return [...columns.map(x => cells[x.index]), (s.status === '启用' ? L('编辑', 'customerEditSchool:' + s.id) : '') + L('删除', 'customerDeleteSchool:' + s.id)];
    }));
}
function searchSchool(keyword = '', page = 1, inputKeyword = keyword) {
  if (C.reloadSnapshot?.() === false && C.persistenceFailure?.()) throw new Error('读取最新学校资料失败，请重试');
  if (!access().canApplyRelationship) throw new Error('当前公司合同未授权申请已有学校合作');
  const agent = activeAgent(), result = schoolCooperationSearch(S.schools, S.schoolRelationApplications, agentId, keyword, school => C.schoolRelationError(school, agent), page);
  dlg = { kind: 'portalSearch', keyword, page: result.page, draft: { keyword: inputKeyword } };
  show('申请已有学校合作', F('学校名称／信用代码', I('keyword', inputKeyword) + B('搜索学校', 'searchRun', true))
    + N('输入学校名称或统一社会信用代码搜索基础库，支持跨区域申请合作；查无学校时可申请入库。')
    + (keyword ? U.table(['学校名称', '统一社会信用代码', '行政区域', '学段', '可申请状态', '操作'], result.rows.map(({ school: s, reason, canApply }) =>
      [E(s.name), E(s.creditCode || '—'), E(schoolRegion(s)), E(s.enabledStages.join('、')), E(reason), canApply ? L('申请合作', 'relationNew:' + s.id) : '—']))
      + `<div class="ch-pager" data-cooperation-search-pager>共 ${result.total} 条，每页10条 ${B('上一页', 'searchRun:prev', false, result.page === 1)} <span>${result.page} / ${result.pages}</span> ${B('下一页', 'searchRun:next', false, result.page === result.pages)}</div>` : ''), [['关闭', 'close'], ...(access().canApplyEntry ? [['学校不存在，申请入库', 'entryNew']] : [])]);
}
function relationForm(id) {
  if (!access().canApplyRelationship) throw new Error('当前未授权学校合作申请');
  const s = A.schoolById(id); if (!s) throw new Error('学校不存在');
  if (S.schoolRelationApplications.some(x => x.schoolId === id && x.agentId === agentId && x.status === 'PENDING')) throw new Error('该学校已有待审核合作申请，请查看申请记录');
  const block = C.schoolRelationError(s, activeAgent()); if (block) throw new Error(block);
  dlg = { kind: 'portalRelation', draft: { schoolId: id, contact: '', phone: '', note: '', materials: [] } }; renderRelation();
}
function renderRelation() {
  const d = dlg.draft;
  show('申请学校合作', section('学校基础资料', schoolInfo(A.schoolById(d.schoolId))) + section('合作申请', U.f('客户负责人', 'contact', d.contact, 30) + U.f('联系方式', 'phone', d.phone, 30) + F('申请说明', textarea('note', d.note)) + F('合作证明材料', files(d.materials)))
    + N('审核通过后建立合作关系并生成学校客户。'), [['取消', 'close'], ['提交申请', 'save', true]]);
}
function entryForm() {
  if (!access().canApplyEntry) throw new Error('当前公司合同未授权学校入库申请');
  dlg = { kind: 'portalEntry', draft: { ...clone(R.School.EMPTY_SCHOOL_DRAFT), contact: '', phone: '', materials: [] } }; renderEntry();
}
function renderEntry() {
  show('申请学校入库', U.schoolFields(dlg.draft, undefined, false)
    + section('客户信息', U.f('客户负责人', 'contact', dlg.draft.contact, 30) + U.f('联系方式', 'phone', dlg.draft.phone, 30))
    + section('申请材料', F('办学许可证／机构证明', files(dlg.draft.materials)))
    + N('支持跨区域申请。提交时校验统一社会信用代码和“学校名称＋区县”是否重复；已有学校请使用合作申请。运管可新建并绑定、仅新建或驳回。'), [['取消', 'close'], ['提交入库申请', 'save', true]]);
}
function applicationRows() {
  if (C.reloadSnapshot?.() === false && C.persistenceFailure?.()) throw new Error('读取最新申请失败，请重试');
  if (!access().canView) throw new Error(access().reason);
  dlg = { kind: 'portalApplications' };
  const relation = S.schoolRelationApplications.filter(x => x.agentId === agentId), entry = S.schoolApplications.filter(x => x.agentId === agentId);
  show('我的学校申请记录', section('已有学校合作申请', U.table(['学校', '申请类型', '提交时间', '状态', '操作'], relation.map(x => [E(schoolName(x.schoolId)), '已有学校合作', x.submittedAt, U.status(stateText(x.status)), L('查看', 'applicationView:relation:' + x.id) + (x.status === 'PENDING' ? L('撤回', 'withdraw:relation:' + x.id) : '')])))
    + section('新学校入库申请', U.table(['申请学校', '统一社会信用代码', '提交时间', '状态', '操作'], entry.map(x => [E(x.name), E(x.creditCode || '—'), x.submittedAt, U.status(x.status), L('查看', 'applicationView:entry:' + x.id) + (x.status === '待审核' ? L('撤回', 'withdraw:entry:' + x.id) : '')]))), [['关闭', 'close']]);
}
function applicationTransferInfo(app) {
  if (!['APPROVED', '已通过'].includes(app.status)) return '';
  const time = value => Date.parse(String(value || '').replace(' ', 'T'));
  const approvedAt = time(app.reviewedAt || app.submittedAt);
  const transfer = (A.schoolById(app.schoolId)?.transferHistory || [])
    .filter(row => row.oldAgentId === app.agentId && time(row.operatedAt) >= approvedAt)
    .sort((a, b) => time(b.operatedAt) - time(a.operatedAt))[0];
  if (!transfer) return '';
  return section('代理商变更记录', F('变更标识', U.status('运管端已变更代理商'))
    + F('变更时间', E(transfer.operatedAt)));
}
function applicationView(kind, id) {
  if (!['entry', 'relation'].includes(kind)) throw new Error('申请类型无效');
  if (C.reloadSnapshot?.() === false && C.persistenceFailure?.()) throw new Error('读取最新申请失败，请重试');
  const app = (kind === 'relation' ? S.schoolRelationApplications : S.schoolApplications).find(x => x.id === id && x.agentId === agentId);
  if (!app || !access().canView) throw new Error('申请不存在或无权查看');
  dlg = { kind: 'portalApplicationView', application: app, draft: { materials: app.materials || [] } };
  const next = kind === 'entry' ? entryFollowUp(app) : { message: '' };
  show('学校申请详情', section(kind === 'entry' || app.schoolSnapshot ? '提交的学校资料' : '学校当前资料（历史申请未保存学校资料快照）', U.schoolInfo(kind === 'entry' ? app : app.schoolSnapshot || A.schoolById(app.schoolId), false))
    + section('申请与处理记录', U.applicationInfo(app, kind)) + applicationTransferInfo(app) + F('证明材料', files(app.materials || [], 'materials', false)) + (next.message ? N(next.message) : ''),
    [['返回记录', 'applications'], ['关闭', 'close'], ...(next.action ? [[next.label, 'applicationNext:' + app.id, true]] : [])]);
}
function entryFollowUp(app) {
  const school = A.schoolById(app.schoolId), pending = S.schoolRelationApplications.find(x => x.agentId === agentId && x.schoolId === app.schoolId && x.status === 'PENDING');
  return entryNextStep(app, school, agentId, access(), pending, schoolCustomer(app.schoolId));
}
function continueEntry(id) {
  if (C.reloadSnapshot?.() === false && C.persistenceFailure?.()) throw new Error('读取最新申请失败，请重试');
  const app = S.schoolApplications.find(x => x.id === id && x.agentId === agentId);
  if (!app || !access().canView) throw new Error('申请不存在或无权查看');
  const next = entryFollowUp(app);
  if (!next.action) throw new Error(next.message || '当前申请不能继续办理');
  if (next.action === 'relation') return relationForm(app.schoolId);
  if (next.action === 'pending') return applicationView('relation', next.applicationId);
  if (next.action === 'customer') return customerForm(app.schoolId);
  return schoolView(app.schoolId);
}
function customerForm(schoolId) {
  if (!access().canEditCustomers) throw new Error('当前公司合同未授权维护学校客户');
  const school = A.schoolById(schoolId), old = A.customerForSchool(schoolId);
  if (!school || school.currentAgentId !== agentId) throw new Error('只能维护本代理合作学校的客户');
  if (school.status !== '启用') throw new Error('学校已停用，不能维护客户资料');
  if (old && old.agentId !== agentId) throw new Error('不能维护其他渠道的客户');
  dlg = { kind: 'portalCustomer', oldId: old?.id, draft: old ? clone(old) : { schoolId, name: school?.name || '', contact: '', phone: '' } }; renderCustomer();
}
function renderCustomer() {
  const d = dlg.draft, s = A.schoolById(d.schoolId);
  show('编辑客户', F('关联学校', Q('schoolId', s ? [[s.id, s.name + '（' + (s.creditCode || '信用代码待补全') + '）']] : [], d.schoolId, '请选择', 'disabled'), true)
    + U.f('客户名称', 'name', d.name, 30) + F('区域', `<span class="ch-master-readonly">${E(s ? schoolRegion(s) : '选择学校后带出')}</span>`, true)
    + U.f('客户负责人', 'contact', d.contact, 30) + U.f('联系方式', 'phone', d.phone, 30),
    [['取消', 'close'], ['确定', 'save', true]], { customerForm: true });
}
function contractsPage() {
  if (!access().canView) return unavailable();
  const v = U.values();
  const contractFor = x => M.contract.find(row => row.id === x.id) || { id: x.id, code: x.code, name: x.name, type: labelType(x.type), customerId: x.customerId, region: C.customerById(x.customerId)?.region || '', start: x.startDate, end: x.endDate, amount: x.amount, people: x.people || [], status: x.status };
  const rows = S.filings.filter(x => !x.deleted && x.agentId === agentId
    && matches(v.contractName, x.name) && (!v.type || x.type === v.type)
    && matches(v.customerName, C.customerById(x.customerId)?.name)
    && [v.contractRegion0, v.contractRegion1, v.contractRegion2].every(part => matches(part, contractFor(x).region))
    && (!v.status || (x.status === 'VOID' ? 'VOID' : 'NORMAL') === v.status))
    .sort((a, b) => (b.filedAt || '').localeCompare(a.filedAt || ''));
  return U.head('学校合同管理', B('新增学校合同', 'filingNew', true, !access().canManageContracts))
    + U.filters([['合同名称', I('contractName', v.contractName)], ['合同类型', Q('type', Object.entries(R.Contract.CONTRACT_TYPE_LABELS), v.type, '全部')],
      ['客户名称', I('customerName', v.customerName)], ['生效区域', U.regions('contractRegion', [v.contractRegion0, v.contractRegion1, v.contractRegion2])],
      ['状态', Q('status', [['NORMAL', '正常'], ['VOID', '作废']], v.status, '全部')]])
    + U.listing([...P.contractManagement.cols, '操作'], rows.map(x => {
      const contract = contractFor(x);
      return [...window.ZxhBase.contractCells(contract, { showCustomerType: false }), (x.status === 'VOID' ? '' : L('权限管理', 'filingPermissions:' + x.id)) + (x.status === 'VOID' ? '' : L('编辑', 'filingEdit:' + x.id)) + L('删除', 'filingDelete:' + x.id)];
    }));
}
function filingForm(id = '') {
  T.requirePermission(agentId, memberId, id ? 'SCHOOL_CONTRACT_UPDATE' : 'SCHOOL_CONTRACT_CREATE');
  const old = A.filingById(id); if (id && old?.agentId !== agentId) throw new Error('不能操作其他代理的合同');
  if (old?.status === 'VOID') throw new Error('作废合同仅可查看和删除');
  dlg = { kind: 'portalFiling', oldId: id, draft: old ? clone(old) : { schoolId: '', code: '', name: '', type: 'PAID', startDate: day(), endDate: '', amount: '0.00', status: 'ACTIVE', attachments: [], remark: '' } };
  const raw = old && M.contract.find(row => row.id === old.id);
  dlg.draft.customerId ||= old?.customerId || '';
  dlg.draft.notice ??= raw?.notice || '';
  dlg.draft.people = clone(dlg.draft.people?.length ? dlg.draft.people : raw?.people?.length ? raw.people : [{ name: '', phone: '' }]);
  closeLayer(); U.setDialog(dlg); openPage('agentSchoolContractForm');
}
function renderFiling() {
  const d = dlg.draft, old = A.filingById(dlg.oldId), linked = old && M.school.some(x => !x.deleted && x.contractId === old.id);
  const customers = M.customer.filter(x => !x.deleted && x.type === '学校客户' && x.agentId === agentId && A.schoolById(x.schoolId)?.currentAgentId === agentId && C.customerAvailable(x));
  const customer = C.customerById(d.customerId), school = A.schoolById(d.schoolId);
  const people = d.people || [{ name: '', phone: '' }];
  const html = `<div class="ch-company-contract-form">`
    + F('所属客户', Q('customerId', (old ? [customer].filter(Boolean) : customers).map(x => [x.id, x.name]), d.customerId, '请选择所属客户', old ? 'disabled' : ''), true)
    + (old ? F('合同编号', `<span class="ch-master-readonly">${E(old.code || old.id)}</span>`) : '')
    + U.f('合同名称', 'name', d.name, 100)
    + F('合同类型', Q('type', Object.entries(R.Contract.CONTRACT_TYPE_LABELS), d.type, '请选择合同类型'), true)
    + F('权限范围', '<label class="chk"><input type="checkbox" checked disabled>智能考勤、控辍保学与德育管理平台</label>', true)
    + F('生效区域', `<span class="ch-master-readonly">${E(school ? schoolRegion(school) : '选择客户后带出')}</span>`, true)
    + F('有效期', I('startDate', d.startDate, `type="date" ${linked ? 'disabled' : ''}`) + ' 至 ' + I('endDate', d.endDate, 'type="date"'), true)
    + U.f('合同金额(万元)', 'amount', d.amount, 12, true, 'type="number" min="0" max="99999999.99" step="0.01" inputmode="decimal"')
    + (customer ? F('备注', textarea('remark', d.remark)) : '')
    + F('合同到期提醒时间', Q('notice', OPTS['合同到期提醒时间'], d.notice), true)
    + people.map((person, index) => `<div data-filing-person="${index}" class="recipient">` + U.f('销售跟进人', 'personName' + index, person.name, 15)
      + U.f('合同到期提醒手机号', 'personPhone' + index, person.phone, 11)
      + (index ? B('移除', 'filingPersonRemove:' + index) : '') + '</div>').join('')
    + B('+增加预警接收人', 'filingPersonAdd')
    + (linked ? N('合同已关联学校账号，所属客户、权限范围和生效区域冻结；开始日期不可修改。') : '') + '</div>';
  return `<div class="contract-page-header page-sticky-header"><div class="contract-title"><button type="button" class="btn page-back" data-ap="filingCancel" aria-label="返回合同列表">← 返回</button><h2>${old ? '编辑合同' : '添加合同'}</h2></div><div class="contract-head-actions">${B('取消', 'filingCancel')}${B('保存', 'save', true)}</div></div><div class="ch-form frm">${html}<div class="form-error" role="alert"></div></div>`;
}
function filingFormPage() {
  if (dlg?.kind !== 'portalFiling') return N('请从学校合同管理进入新增或编辑页面。') + B('返回列表', 'filingCancel');
  if (!T.allowed(agentId, memberId, dlg.oldId ? 'SCHOOL_CONTRACT_UPDATE' : 'SCHOOL_CONTRACT_CREATE')) return N('当前未授权维护学校合同。') + B('返回列表', 'filingCancel');
  return renderFiling();
}
function filingView(id) {
  const f = A.filingById(id); if (!access().canView || f?.agentId !== agentId) throw new Error('合同不存在或无权查看');
  dlg = { kind: 'portalFilingView', draft: { attachments: f.attachments } };
  show('学校合同详情', kv([['合同编号', E(f.code)], ['合同名称', E(f.name)], ['学校', E(schoolName(f.schoolId))], ['学校客户', E(C.customerById(f.customerId)?.name)], ['合同类型', labelType(f.type)], ['有效期', E(f.startDate + ' 至 ' + f.endDate)], ['金额（万元）', Number(f.amount).toFixed(2)], ['合同状态', C.contractStateLabel(f)], ['备注', E(f.remark || '—')]]), [['关闭', 'close']]);
}
function accountsPage() {
  if (!access().canView) return unavailable();
  const v = U.values();
  if (!Object.hasOwn(v, 'addedStart')) {
    const defaults = window.ZxhRangeCalendar.defaultQ();
    Object.assign(v, { addedStart: defaults['添加时间起'], addedEnd: defaults['添加时间止'] });
  }
  const customerFor = account => C.customerById(account.customerId) || M.customer[Number(account.customer)];
  const visible = M.school.filter((x, index) => !x.deleted && A.schoolById(x.masterSchoolId)?.currentAgentId === agentId && T.canSchool(agentId, memberId, index));
  const customers = [...new Map(visible.map(x => customerFor(x)).filter(x => x && !x.deleted).map(x => [x.id, x])).values()];
  const rows = visible.filter(x => (!v.addedStart || String(x.created || '').slice(0, 10) >= v.addedStart)
    && (!v.addedEnd || String(x.created || '').slice(0, 10) <= v.addedEnd)
    && [v.accountRegion0, v.accountRegion1, v.accountRegion2].every(part => matches(part, x.region))
    && matches(v.schoolName, x.name) && (!v.customerId || customerFor(x)?.id === v.customerId)
    && (!v.stage || x.stages.includes(v.stage)))
    .sort((a, b) => String(b.created || '').localeCompare(String(a.created || '')));
  const dates = filterInput({ l: '添加时间', type: 'daterange' }, { '添加时间起': v.addedStart, '添加时间止': v.addedEnd })
    .replace('data-field="添加时间起"', 'data-field="添加时间起" data-cf="addedStart"')
    .replace('data-field="添加时间止"', 'data-field="添加时间止" data-cf="addedEnd"');
  return U.head('学校账号管理', B('添加学校', 'accountNew', true, !access().canOpenAccounts))
    + U.filters([['添加时间', dates], ['归属区域', U.regions('accountRegion', [v.accountRegion0, v.accountRegion1, v.accountRegion2])],
      ['学校名称', I('schoolName', v.schoolName)], ['所属客户', Q('customerId', customers.map(x => [x.id, x.name]), v.customerId, '全部')],
      ['学段', Q('stage', ['小学', '初中', '高中'], v.stage, '全部')]])
    + U.listing([...P.schoolManagement.cols, '操作'], rows.map(x => {
      const cells = window.ZxhBase.schoolAccountCells(x, M.school.indexOf(x));
      cells[2] = E(x.name);
      cells[5] = L(x.username, 'accountView:' + x.id);
      return [...cells, `<div class="ch-agent-row-actions">${access().canConfigureMoralPkg ? L('德育点评卡套餐', 'moralPkg:' + x.id) : ''}${access().canConfigureActivities ? L('校徽活动配置', 'activity:' + x.id) : ''}${L('考勤设置', 'accountAttendance:' + x.id)}${L('编辑', 'accountEdit:' + x.id)}${['SCHOOL_ACCOUNT_PASSWORD', 'SCHOOL_ACCOUNT_DELETE'].some(id => T.allowed(agentId, memberId, id)) ? `<button type="button" class="lk ch-agent-more-trigger" data-ap="accountMore:${E(x.id)}" aria-haspopup="menu" aria-expanded="false">更多 ▾</button>` : ''}</div>`];
    }));
}
function accountForm(id = '') {
  T.requirePermission(agentId, memberId, id ? 'SCHOOL_ACCOUNT_UPDATE' : 'SCHOOL_ACCOUNT_CREATE');
  const old = id ? A.accountOwned(agentId, id) : null;
  dlg = { kind: 'portalAccount', oldId: id, draft: old ? { ...clone(old), schoolId: old.masterSchoolId } : { schoolId: '', customerId: '', contractId: '', username: '', contact: '', phone: '', educationLevel: '', password: '', confirmPassword: '', reviews: ['是', '是', '是'], logo: null } };
  openPage('agentSchoolAccountForm');
}
function renderAccount() {
  const d = dlg.draft, s = A.schoolById(d.schoolId), customer = A.customerForSchool(d.schoolId), editing = !!dlg.oldId;
  const customers = M.customer.filter(x => !x.deleted && x.type === '学校客户' && x.agentId === agentId && x.schoolId && A.schoolById(x.schoolId)?.currentAgentId === agentId && C.customerAvailable(x) && (x.id === d.customerId || !C.accountFor(x.schoolId)));
  const filings = A.schoolContracts(agentId, d.schoolId, customer?.id).filter(x => x.id === d.contractId || R.Contract.getContractState(x, day()).code === 'ACTIVE');
  const masterText = value => `<span class="ch-master-readonly">${E(s ? value || '不适用' : '选择学校后带出')}</span>`;
  const password = (label, key) => F(label, `<span class="school-password-wrap">${I(key, d[key], 'type="password" maxlength="20" autocomplete="new-password"')}<button type="button" class="password-eye" data-ap="accountPasswordVisibility:${key}" aria-label="显示${label}" aria-pressed="false"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 12s4-7 10-7 10 7 10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></span>`, true);
  const html = F('所属客户', Q('customerId', (editing && customer ? [customer] : customers).map(c => [c.id, c.name]), d.customerId || customer?.id, '请选择', editing ? 'disabled' : ''), true)
    + '<p class="tip ch-master-tip">选择学校客户后带出学校资料；修改学校资料请前往学校基础库。</p>'
    + '<div class="grp-t">基础信息</div>'
    + F('学校名称', I('schoolName', s?.name || '', 'disabled placeholder="选择客户后带出"'), true)
    + F('学段', masterText(s?.enabledStages.join('、')), true)
    + F('学制信息', masterText(s?.schoolSystem), true)
    + F('统一社会信用代码', I('credit', s?.creditCode || '', 'disabled placeholder="选择客户后带出"'), true)
    + F('关联合同', Q('contractId', filings.map(f => [f.id, f.name]), d.contractId, '请选择', editing || !customer ? 'disabled' : ''), true)
    + F('归属教育局层级', Q('educationLevel', ['省属', '市直', '区县'], d.educationLevel, '请选择', editing ? 'disabled' : ''), true)
    + F('所在地', masterText(s ? schoolRegion(s) : ''), true)
    + F('详细地址', I('address', s?.detailAddress || '', 'disabled placeholder="选择客户后带出"'))
    + U.f('学校用户名', 'username', d.username, 15, true, editing ? 'disabled' : 'autocomplete="off" placeholder="请输入学校用户名，最多15个字"')
    + (!editing ? password('密码', 'password') + password('确认密码', 'confirmPassword') : '')
    + U.f('联系人姓名', 'contact', d.contact, 15) + U.f('手机号', 'phone', d.phone, 11)
    + F('学校LOGO', (d.logo?.url ? `<span class="logo-preview"><img src="${E(d.logo.url)}" alt="学校LOGO"></span>` : '') + '<label class="btn upload-label school-logo-upload">上传图片<input type="file" data-ap-upload="logo" accept="image/jpeg,image/png" hidden></label>')
    + '<div class="grp-t">审核配置</div>'
    + ['是否开启学生注册审核', '是否开启教师注册审核', '是否开启校徽办理确认'].map((label, i) => F(label, '<span class="school-native">' + Q('review' + i, ['是', '否'], d.reviews[i], null) + '</span>'
      + `<div class="school-review-options">${['是', '否'].map(value => `<label class="chk"><input type="radio" name="account-review-${i}" data-account-review="${i}" value="${value}" ${d.reviews[i] === value ? 'checked' : ''}>${value}</label>`).join('')}</div>`, true)).join('');
  return `<div class="contract-page-header page-sticky-header"><div class="contract-title"><button type="button" class="btn page-back" data-ap="accountCancel">← 返回</button><h2>${editing ? '编辑学校账号' : '添加学校账号'}</h2></div><div class="contract-head-actions">${B('重置', 'accountReset')}${B('保存', 'save', true)}</div></div><div class="frm school-account-form">${html}<div class="form-error" role="alert"></div></div>`;
}
function accountView(id) {
  const x = A.accountOwned(agentId, id);
  if (!access().canView || !T.canSchool(agentId, memberId, M.school.indexOf(x))) return error('无权查看该学校');
  dlg = { kind: 'portalAccountDetail', accountId: id };
  closeLayer(); openPage('agentSchoolAccountDetail');
}
function accountDetailPage() {
  const x = M.school.find(row => row.id === dlg?.accountId && !row.deleted);
  const allowed = () => !!x && access().canView && A.schoolById(x.masterSchoolId)?.currentAgentId === agentId && T.canSchool(agentId, memberId, M.school.indexOf(x));
  if (!allowed()) return N('无权查看或学校账号不存在。') + B('返回列表', 'accountCancel');
  return window.ZxhAccountViews.schoolDetails(M.school.indexOf(x), allowed, B('返回', 'accountCancel'));
}
function agentProductTypeOf(p) {
  return R.Product.inferProductType(p?.category, p?.productType);
}
function agentCategoriesForType(t) {
  return t && R.Product.CATEGORIES_BY_TYPE[t]
    ? [...R.Product.CATEGORIES_BY_TYPE[t]]
    : [...R.Product.CATEGORIES_BY_TYPE['智能校徽类'], ...R.Product.CATEGORIES_BY_TYPE['德育点评卡类']];
}
function renderAuthorizedProductsByType(targetProductType, categoryOptions) {
  if (!access().canView) return unavailable();
  if (targetProductType === '德育点评卡类' && !T.allowed(agentId, memberId, 'MC_PRICE_VIEW')) {
    return '<div class="ap-unavailable"><h3>暂无此功能权限</h3><p>请联系代理商管理员或平台运营人员。</p></div>';
  }
  C.completeMoralCardCatalogSamples?.();
  const agent = activeAgent(), v = U.values();
  const rows = (agent?.authorizedProducts || [])
    .map(auth => ({ auth, product: S.products.find(p => p.id === auth.productId && !p.deleted) }))
    .filter(x => {
      if (!x.product) return false;
      if (agentProductTypeOf(x.product) !== targetProductType) return false;
      if (!matches(v.keyword, x.product.modelCode, x.product.modelName)) return false;
      if (!v.category) return true;
      const normCat = R.Product.normalizeMoralCategory ? R.Product.normalizeMoralCategory(x.product.category) : x.product.category;
      if (v.category === '其他') return !categoryOptions.filter(c => c !== '其他').includes(normCat);
      return normCat === v.category;
    });
  return U.head('产品与价格') + `<div class="ap-policy">${kv([['当前代理等级', E(S.levels.find(x => x.id === agent.levelId)?.name || '—')]])}</div>`
    + U.filters([['型号编码／名称', I('keyword', v.keyword)], ['产品类别', Q('category', categoryOptions, v.category, '全部')]])
    + U.listing(['型号编码', '型号名称', '产品类别', '版本／规格', '渠道价', '最高销售价', '状态'], rows.map(({ product: p }) => {
      const range = C.priceRange(p, agent);
      const normCat = R.Product.normalizeMoralCategory ? R.Product.normalizeMoralCategory(p.category) : p.category;
      return [
        E(p.modelCode),
        E(p.modelName),
        E(normCat),
        E(p.versionSpec || '—'),
        money(range.min),
        money(range.max),
        U.status(isProductSelectable(p) ? '启用' : '停用') + (isProductSelectable(p) && (!Number.isFinite(range.min) || range.min > range.max) ? '<small>价格待调整，暂不可新增套餐</small>' : ''),
      ];
    }))
    + N('渠道价＝产品代理拿货基准价 × 当前代理等级系数。新套餐售价须在渠道价与最高销售价之间，停用型号不能新增使用；历史业务保留原快照。');
}
function productsPage() {
  if (!access().canView || (!T.allowed(agentId, memberId, 'PRODUCT_PRICE_VIEW') && !T.allowed(agentId, memberId, 'MC_PRICE_VIEW'))) {
    return '<div class="ap-unavailable"><h3>暂无访问权限</h3></div>';
  }
  C.completeMoralCardCatalogSamples?.();
  const agent = activeAgent();
  const hubProf = window.ZXHMoralCrossHub?.resolveAgentProfile?.(agentId) || null;
  const rawCoeff = hubProf && Number.isFinite(Number(hubProf.moralCardCoefficient)) && Number(hubProf.moralCardCoefficient) >= 0.10 && Number(hubProf.moralCardCoefficient) <= 9.99
    ? Number(hubProf.moralCardCoefficient)
    : (hubProf && Number.isFinite(Number(hubProf.moralCardDiscountPct)) && Number(hubProf.moralCardDiscountPct) > 0
        ? Number((Number(hubProf.moralCardDiscountPct) / 100).toFixed(2))
        : Number(S.levels.find(x => x.id === agent?.levelId)?.supplyPriceCoefficient ?? agent?.supplyPriceCoefficient ?? 0.9));
  const moralCoeff = Math.min(9.99, Math.max(0.10, Number(Number(rawCoeff || 1).toFixed(2))));
  const v = U.values();
  const productTypeOptions = ['智能校徽', '德育点评卡'];
  const badgeCats = ['有源', '无源', '其他'];
  const moralCats = ['二维码点评卡', 'RFID点评卡'];
  const categoryOptions = v.prodType === '智能校徽'
    ? badgeCats
    : (v.prodType === '德育点评卡' ? moralCats : [...badgeCats, ...moralCats]);
  if (v.category && !categoryOptions.includes(v.category)) {
    v.category = '';
  }

  const authIds = new Set((agent?.authorizedProducts || []).map(a => a.productId));
  if (hubProf && Array.isArray(hubProf.authorizedProductIds)) {
    hubProf.authorizedProductIds.forEach(id => authIds.add(id));
  }

  const catRank = (pTypeDisp, normCat) => {
    if (pTypeDisp === '智能校徽') return normCat === '有源' ? 0 : (normCat === '无源' ? 1 : 2);
    return normCat === '二维码点评卡' ? 0 : (normCat === 'RFID点评卡' ? 1 : 2);
  };

  const rows = S.products
    .filter(p => !p.deleted && authIds.has(p.id))
    .map(p => {
      const rawType = agentProductTypeOf(p);
      const isMoral = rawType === '德育点评卡类';
      const prodTypeDisp = isMoral ? '德育点评卡' : '智能校徽';
      const normCat = R.Product.normalizeMoralCategory ? R.Product.normalizeMoralCategory(p.category) : p.category;
      const statusText = isProductSelectable(p) ? '启用' : '停用';
      let chPrice = NaN;
      let maxPrice = Number(p.maxPrice);
      let priceWarn = false;
      if (isMoral) {
        const supply = Number(p.supplyPrice);
        const rawCh = Number.isFinite(supply) && supply > 0 ? Number((supply * moralCoeff).toFixed(2)) : NaN;
        chPrice = Number.isFinite(rawCh)
          ? Math.max(0.01, Number.isFinite(maxPrice) && maxPrice > 0 ? Math.min(maxPrice, rawCh) : rawCh)
          : NaN;
      } else {
        const range = C.priceRange(p, agent);
        chPrice = range.min;
        maxPrice = range.max;
        priceWarn = isProductSelectable(p) && (!Number.isFinite(range.min) || range.min > range.max);
      }
      return { p, isMoral, prodTypeDisp, normCat, statusText, chPrice, maxPrice, priceWarn };
    })
    .sort((a, b) => (a.isMoral === b.isMoral ? 0 : (a.isMoral ? 1 : -1)) || (catRank(a.prodTypeDisp, a.normCat) - catRank(b.prodTypeDisp, b.normCat)) || String(a.p.modelCode || '').localeCompare(String(b.p.modelCode || '')))
    .filter(item => {
      if (v.prodType && item.prodTypeDisp !== v.prodType) return false;
      if (!matches(v.keyword, item.p.modelCode, item.p.modelName)) return false;
      if (v.category) {
        if (v.category === '其他') {
          if (item.isMoral || ['有源', '无源'].includes(item.normCat)) return false;
        } else if (item.normCat !== v.category) return false;
      }
      if (v.prodStatus && item.statusText !== v.prodStatus) return false;
      return true;
    });

  return U.head('产品与价格')
    + U.filters([
      ['产品类型', Q('prodType', productTypeOptions, v.prodType, '全部')],
      ['型号编码／名称', I('keyword', v.keyword, 'placeholder="请输入型号编码或名称"')],
      ['产品类别', Q('category', categoryOptions, v.category, '全部')],
      ['状态', Q('prodStatus', ['启用', '停用'], v.prodStatus, '全部')],
    ])
    + U.listing(['产品类型', '型号编码', '型号名称', '产品类别', '版本／规格', '渠道价', '最高销售价', '状态'], rows.map(({ p, isMoral, prodTypeDisp, normCat, statusText, chPrice, maxPrice, priceWarn }) => [
      `<span class="tag tag-${isMoral ? 'p' : 'b'}">${E(prodTypeDisp)}</span>`,
      E(p.modelCode || '--'),
      E(p.modelName || '--'),
      E(normCat || '--'),
      E(p.versionSpec || '—'),
      money(chPrice),
      money(maxPrice),
      U.status(statusText) + (priceWarn ? '<small>价格待调整，暂不可新增套餐</small>' : ''),
    ]))
    + N('渠道价与最高销售价均同步自运营后台授权配置；停用型号不可新增使用，历史业务保留原快照。');
}
function moralProductsPage() {
  return productsPage();
}
function productViewDialog(productId) {
  const agent = activeAgent(), auth = (agent?.authorizedProducts || []).find(a => a.productId === productId), p = S.products.find(x => x.id === productId && !x.deleted);
  if (!auth || !p) throw new Error('该产品未向当前代理商授权或不存在');
  const pType = agentProductTypeOf(p), range = C.priceRange(p, agent);
  dlg = { kind: 'portalProductView', productId };
  show('产品与价格详情', kv([
    ['产品类型', `<span class="tag tag-${pType === '德育点评卡类' ? 'p' : 'b'}">${E(pType)}</span>`],
    ['产品类别', E(p.category)],
    ['型号编码', E(p.modelCode)],
    ['型号名称', E(p.modelName)],
    ['版本／规格', E(p.versionSpec || '—')],
    ['渠道价（运营后台授权）', money(range.min)],
    ['最高销售价（运营后台授权）', money(range.max)],
    ['代理内部参考报价', auth.agentSuggestedPrice ? money(auth.agentSuggestedPrice) : '未设置'],
    ['状态', U.status(isProductSelectable(p) ? '启用' : '停用')],
    ['产品说明', E(p.remark || '—')],
    ['渠道备注', E(auth.agentRemark || '—')],
  ]), [['关闭', 'close'], ...(permittedAction('productEditAgent:' + p.id) ? [['编辑', 'productEditAgent:' + p.id, true]] : [])]);
}
function productEditAgentDialog(productId) {
  const agent = activeAgent(), auth = (agent?.authorizedProducts || []).find(a => a.productId === productId), p = S.products.find(x => x.id === productId && !x.deleted);
  if (!auth || !p) throw new Error('该产品未向当前代理商授权或不存在');
  const pType = agentProductTypeOf(p);
  dlg = {
    kind: 'portalProductEdit',
    productId,
    draft: {
      productType: pType,
      category: p.category,
      suggestedPrice: auth.agentSuggestedPrice ?? '',
      agentRemark: auth.agentRemark ?? '',
    },
  };
  renderProductEditAgentDialog();
}
function renderProductEditAgentDialog() {
  const agent = activeAgent(), p = S.products.find(x => x.id === dlg.productId && !x.deleted);
  if (!p) return;
  const d = dlg.draft, pType = agentProductTypeOf(p), catChoices = agentCategoriesForType(pType), range = C.priceRange(p, agent);
  show('编辑产品与价格备注', section('授权产品信息（来源运营后台产品授权）',
      F('产品类型', Q('productType', R.Product.PRODUCT_TYPES, pType, null, 'disabled'), true)
    + F('产品类别', Q('category', catChoices, p.category, null, 'disabled'), true)
    + F('型号编码', I('modelCodeView', p.modelCode, 'disabled'), true)
    + F('型号名称', I('modelNameView', p.modelName, 'disabled'), true)
    + F('版本／规格', I('versionView', p.versionSpec || '—', 'disabled'))
    + F('渠道价', I('channelPriceView', money(range.min), 'disabled'), true)
    + F('最高销售价', I('maxPriceView', money(range.max), 'disabled'), true))
    + section('代理商渠道配置',
      U.f('内部参考报价（元）', 'suggestedPrice', d.suggestedPrice, 12, false, 'inputmode="decimal" placeholder="选填，须在渠道价与最高销售价之间"')
    + F('渠道备注', textarea('agentRemark', d.agentRemark)))
    + N('产品类型、产品类别、渠道价及最高销售价均同步自运营后台「代理商账号 → 产品授权」，不可在代理商端篡改；若填写内部参考报价，金额不得低于渠道价且不得高于最高销售价。'),
    [['取消', 'close'], ['保存', 'save', true]]);
}
function cooperationInfo() {
  const agent = activeAgent(); if (!agent) return [];
  return [['代理等级', S.levels.find(x => x.id === agent.levelId)?.name || '—'],
    ['实际负责区域', (agent.actualRegions || []).join('、') || '—'], ['已合作学校数', ownSchools().length]];
}

// 运管侧只审核已有学校的合作关系，入库审核保持原来的三种处理方式。
function relationsPage() {
  const v = U.values(), rows = S.schoolRelationApplications.filter(x => matches(v.keyword, schoolName(x.schoolId), A.schoolById(x.schoolId)?.creditCode, A.agentById(x.agentId)?.agentName) && (v.status === 'ALL' || x.status === (v.status || 'PENDING')));
  return U.head('学校合作申请') + U.filters([['学校名称／标识码／代理商', I('keyword', v.keyword)], ['审核状态', Q('status', [['PENDING', '待审核'], ['APPROVED', '已通过'], ['REJECTED', '已驳回'], ['INVALIDATED', '已失效'], ['WITHDRAWN', '已撤回'], ['ALL', '全部']], v.status || 'PENDING', null)]])
    + U.listing(['申请学校', '统一社会信用代码', '行政区域', '申请代理商', '申请说明', '提交时间', '审核状态', '操作'], rows.map(x => [E(schoolName(x.schoolId)), E(A.schoolById(x.schoolId)?.creditCode || '—'), E(A.schoolById(x.schoolId) ? schoolRegion(A.schoolById(x.schoolId)) : '—'), E(A.agentById(x.agentId)?.agentName || '代理商不存在'), E(x.note || '—'), x.submittedAt, U.status(stateText(x.status)), L(x.status === 'PENDING' ? '审核' : '查看', 'relationReview:' + x.id)]));
}
function relationReview(id) {
  if (portal !== 'OPS') throw new Error('只有运管端可以审核');
  if (C.reloadSnapshot?.() === false && C.persistenceFailure?.()) throw new Error('读取最新申请失败，请重试');
  const app = S.schoolRelationApplications.find(x => x.id === id); if (!app) throw new Error('申请不存在');
  dlg = { kind: 'portalRelationReview', applicationId: id, draft: { mode: 'APPROVE', reason: '', materials: app.materials || [] } }; renderReview();
}
function renderReview() {
  const app = S.schoolRelationApplications.find(x => x.id === dlg.applicationId), d = dlg.draft, block = A.relationImpact(app.id);
  show(app.status === 'PENDING' ? '学校合作申请审核' : '学校合作申请详情', section(app.schoolSnapshot ? '提交的学校资料' : '学校当前资料（历史申请未保存学校资料快照）', U.schoolInfo(app.schoolSnapshot || A.schoolById(app.schoolId), false))
    + section('申请与处理记录', U.applicationInfo(app, 'relation'))
    + F('证明材料', files(app.materials || [], 'materials', false))
    + (app.status === 'PENDING' ? (block ? `<div class="warnbar">${E(block)}</div>` : N('通过后建立合作关系，并使用申请中的负责人和联系方式建立学校客户。'))
      + F('审核意见', textarea('reason', d.reason)) : ''), app.status === 'PENDING' ? [['取消', 'close'], ['驳回', 'reviewDecision:REJECT'], ['通过并建立代理关系', 'reviewDecision:APPROVE', true]] : [['关闭', 'close']]);
}

let portalSaving = false;
async function commitPortal(action, args, message, complete) {
  if (portalSaving) return; portalSaving = true;
  try {
    const identity = portal === 'AGENT' ? { agentId, userId: memberId } : null;
    const result = await Continuity.relationAction(action, args, identity);
    if (!result.ok) return error(result.message);
    C.reloadSnapshot();
    if (complete) complete(result); else finish(message, true);
  } finally { portalSaving = false; }
}
function saveDialog() {
  const d = pull();
  if (portal === 'AGENT') T.requirePermission(agentId, memberId, T.portalActionPermission('save', dlg) || 'SCHOOL_VIEW');
  switch (dlg.kind) {
    case 'portalRelation': return commitPortal('submitRelation', [agentId, d], '合作申请已提交，待运管审核');
    case 'portalEntry': {
      const [province, city, district] = [d.r0, d.r1, d.r2];
      return commitPortal('submitEntry', [agentId, { ...d, province, city, district, status: '启用' }], '学校入库申请已提交');
    }
    case 'portalCustomer': return commitPortal('saveCustomer', [agentId, d]);
    case 'portalFiling': {
      const old = A.filingById(dlg.oldId), linked = old && M.school.some(x => !x.deleted && x.contractId === old.id);
      if (linked && ['type', 'endDate'].some(k => old[k] !== d[k])) {
        const snapshot = clone(d), previous = dlg;
        return U.confirm('确认学校账号影响', '<p>合同类型、到期日期或状态变更后，将立即重算关联学校账号可用性；历史订单和活动快照保持。</p>', () => commitPortal('saveFiling', [agentId, snapshot], '合同已保存'), () => { dlg = previous; U.setDialog(dlg); closeLayer(); render(); });
      }
      return commitPortal('saveFiling', [agentId, d], '合同已保存');
    }
    case 'portalAccount': return commitPortal('saveAccount', [agentId, { ...d, reviews: [d.review0, d.review1, d.review2] }], dlg.oldId ? '学校账号已更新' : '学校账号已开通');
    case 'portalPassword': return commitPortal('resetAccountPassword', [agentId, dlg.accountId, d.password, d.confirmPassword], '密码重置已记录（本地演示）');
    case 'portalProductEdit': {
      const agent = activeAgent(), auth = (agent?.authorizedProducts || []).find(a => a.productId === dlg.productId), p = S.products.find(x => x.id === dlg.productId && !x.deleted);
      if (!auth || !p) return error('该产品授权已变化，请刷新后重试');
      const range = C.priceRange(p, agent);
      const sp = String(d.suggestedPrice ?? '').trim();
      if (sp !== '') {
        if (!/^\d+(\.\d{1,2})?$/.test(sp) || Number(sp) <= 0) return error('请输入大于0且最多两位小数的参考报价');
        const val = Number(sp);
        if (Number.isFinite(range.min) && val < range.min) return error(`内部参考报价（¥${val.toFixed(2)}）不能低于运营后台授权渠道价（¥${range.min.toFixed(2)}）`);
        if (Number.isFinite(range.max) && val > range.max) return error(`内部参考报价（¥${val.toFixed(2)}）不能高于运营后台授权最高销售价（¥${range.max.toFixed(2)}）`);
        auth.agentSuggestedPrice = val.toFixed(2);
      } else {
        delete auth.agentSuggestedPrice;
      }
      const remark = String(d.agentRemark ?? '').trim();
      if (remark.length > 200) return error('渠道备注不能超过200个字符');
      auth.agentRemark = remark;
      C.logAgent(agent, '产品与价格', `${agentProductTypeOf(p)} · ${p.modelName}（${p.modelCode}）；渠道价：${money(range.min)}；最高销售价：${money(range.max)}；参考报价：${auth.agentSuggestedPrice ? '¥' + auth.agentSuggestedPrice : '未设置'}`);
      return finish('产品与价格备注已保存');
    }
    case 'portalRelationReview': if (portal !== 'OPS') throw new Error('只有运管端可以审核'); return commitPortal('reviewRelation', [dlg.applicationId, d.mode, d.reason], '合作申请已处理');
  }
}
function schoolView(id) {
  if (!access().canView || A.schoolById(id)?.currentAgentId !== agentId) throw new Error('只能查看本代理合作学校');
  const s = A.schoolById(id), c = schoolCustomer(id);
  dlg = { kind: 'portalRead' };
  show('学校客户详情', section('学校基础资料', schoolInfo(s)) + section('客户资料', c ? kv([['客户编号', E(c.id)], ['客户名称', E(c.name)],
    ['客户负责人', E(c.contact)], ['联系方式', E(c.phone)]]) : N('客户资料尚未登记，可通过编辑填写。')),
    [['关闭', 'close'], ...(access().canEditCustomers && s.status === '启用' ? [['编辑', 'customerEditSchool:' + id, true]] : [])]);
}
function handle(action) {
  const [what, ...parts] = action.split(':'), id = parts.join(':');
  const requiredFeature = T.portalActionPermission(action, dlg || {});
  if (portal === 'AGENT' && requiredFeature) T.requirePermission(agentId, memberId, requiredFeature);
  if (what === 'switch') return switchPortal(id);
  if (what === 'close') { dlg = null; U.setDialog(null); closeLayer(); return; }
  if (what === 'accountReset') return accountForm(dlg?.oldId || '');
  if (what === 'accountPasswordVisibility') {
    const input = document.querySelector(`[data-cf="${id}"]`), button = document.querySelector(`[data-ap="${action}"]`);
    if (dlg?.kind !== 'portalAccount' || !['password', 'confirmPassword'].includes(id) || !input) return;
    const visible = input.type === 'password'; input.type = visible ? 'text' : 'password'; button?.setAttribute('aria-pressed', String(visible)); button?.setAttribute('aria-label', (visible ? '隐藏' : '显示') + (id === 'password' ? '密码' : '确认密码')); return;
  }
  if (what === 'accountCancel') { dlg = null; U.setDialog(null); return openPage('agentSchoolAccount'); }
  if (what === 'filingCancel') { dlg = null; U.setDialog(null); closeLayer(); return openPage('agentSchoolContract'); }
  if (what === 'filingPermissions') return schoolPermissions.open(id);
  if (what === 'relationReview') return relationReview(id);
  if (what === 'reviewDecision') {
    if (portal !== 'OPS' || dlg?.kind !== 'portalRelationReview' || !['APPROVE', 'REJECT'].includes(id)) throw new Error('当前申请不可审核，请重新打开');
    pull(); dlg.draft.mode = id;
    if (id === 'REJECT' && !String(dlg.draft.reason || '').trim()) {
      layer.querySelector('[data-cf="reason"]')?.focus();
      return error('驳回原因必填');
    }
    return saveDialog();
  }
  if (what === 'withdraw') {
    if (portal !== 'AGENT') throw new Error('请在代理商端操作');
    return U.confirm('撤回学校申请', '<p>撤回后停止审核，原记录保留；需要时可重新提交申请。</p>', () => commitPortal('withdrawRequest', [agentId, parts[0], parts[1]], '申请已撤回', () => { applicationRows(); toast('申请已撤回'); }));
  }
  if (what === 'nav') return openPage(id);
  if (what === 'save') return saveDialog();
  if (what === 'file') return viewFile(dlg?.draft?.[parts[0]]?.[Number(parts[1])]);
  if (portal !== 'AGENT') return;
  if (what !== 'activityBack' && !access().canView) throw new Error(access().reason);

  switch (what) {
    case 'filingPersonAdd': {
      if (dlg?.kind !== 'portalFiling') return;
      const d = pull(); if (d.people.length >= 3) return error('最多3组预警接收人');
      d.people.push({ name: '', phone: '' }); return render();
    }
    case 'filingPersonRemove': {
      if (dlg?.kind !== 'portalFiling') return;
      const d = pull(), index = Number(id);
      if (index > 0 && index < d.people.length) d.people.splice(index, 1);
      return render();
    }
    case 'accountMore': {
      const account = A.accountOwned(agentId, id), trigger = document.querySelector(`[data-ap="accountMore:${CSS.escape(id)}"]`);
      if (!trigger) return;
      return U.rowActionMenu(trigger, account.name, `${T.allowed(agentId, memberId, 'SCHOOL_ACCOUNT_PASSWORD') ? `<button type="button" role="menuitem" data-ap="accountPassword:${E(id)}">重置密码</button>` : ''}${T.allowed(agentId, memberId, 'SCHOOL_ACCOUNT_DELETE') ? `<button type="button" role="menuitem" class="danger" data-ap="accountDelete:${E(id)}">删除</button>` : ''}`);
    }
    case 'accountAttendance': {
      const account = A.accountOwned(agentId, id), index = M.school.indexOf(account);
      if (!T.canSchool(agentId, memberId, index)) throw new Error('无权设置该学校考勤');
      UX.origin = { page: 'schoolManagement', index, cells: [] };
      return openPage('schoolAttendanceConfig');
    }
    case 'schoolSearch': return searchSchool();
    case 'searchRun': {
      if (dlg?.kind !== 'portalSearch') return;
      const draft = pull();
      return id === 'prev' || id === 'next' ? searchSchool(dlg.keyword, dlg.page + (id === 'next' ? 1 : -1), draft.keyword) : searchSchool(draft.keyword.trim());
    }
    case 'relationNew': return relationForm(id); case 'entryNew': return entryForm();
    case 'applications': return applicationRows(); case 'applicationView': return applicationView(parts[0], parts.slice(1).join(':'));
    case 'applicationNext': return continueEntry(id);
    case 'schoolView': return schoolView(id);
    case 'customerEditSchool': return customerForm(id);
    case 'customerDeleteSchool': return U.confirm('删除学校客户', '<p>确定删除该学校客户并解除合作关系？学校基础资料和历史申请保留。已有合同或学校账号时不可删除。</p>', () => commitPortal('removeSchoolCustomer', [agentId, id], '学校客户已删除，合作关系已解除'));
    case 'filingNew': return filingForm(); case 'filingEdit': return filingForm(id); case 'filingView': return filingView(id);
    case 'filingDelete': return U.confirm('删除学校合同', '<p>确定删除该合同？作废合同可删除；正常合同已关联账号时不能删除。删除后不再出现在学校合同及运管合同列表中。</p>', () => commitPortal('removeFiling', [agentId, id], '合同已删除'), undefined, { confirmLabel: '确定' });
    case 'accountNew': return accountForm(); case 'accountEdit': return accountForm(id); case 'accountView': return accountView(id);
    case 'accountPassword': { const x = A.accountOwned(agentId, id); dlg = { kind: 'portalPassword', accountId: id, draft: { password: '', confirmPassword: '' } }; return show('重置学校账号密码', kv([['学校', E(x.name)], ['用户名', E(x.username)]]) + U.f('新密码', 'password', '', 20, true, 'type="password" autocomplete="new-password"') + U.f('确认密码', 'confirmPassword', '', 20, true, 'type="password" autocomplete="new-password"') + N('密码6–20位，至少包含数字、英文和特殊字符中的两种；操作记录不保存密码。')); }
    case 'accountDelete': return U.confirm('删除学校账号', '<p>确定删除该学校账号？学校主数据、客户、合同及历史业务记录保留。</p>', () => commitPortal('removeAccount', [agentId, id], '学校账号已删除'));
    case 'moralPkg': return C.openAgentSchoolMoralPkg(agentId, memberId, id);
    case 'productView': return productViewDialog(id);
    case 'productEditAgent': return productEditAgentDialog(id);
    case 'activity': { const x = A.accountOwned(agentId, id), index = M.school.indexOf(x); A.activityAccess(agentId, index); UX.school = index; UX.origin = { page: 'schoolManagement', index, cells: [] }; return openPage('schoolConfig'); }
    case 'activityBack': return (async () => {
      if (state.active !== 'schoolConfig') return;
      await C.waitForActivitySave?.();
      if (state.active !== 'schoolConfig') return;
      const closeReminder = () => { U.setDialog(null); closeLayer(); };
      const leave = () => { closeReminder(); UX.dirty = false; UX.packageDraft = null; openPage('agentSchoolAccount'); };
      const dirty = C.hasActivityChanges ? C.hasActivityChanges() : UX.dirty;
      return dirty ? U.confirm('放弃未保存修改', '<p>当前活动配置尚未保存，确认返回学校账号列表？</p>', leave, () => { closeReminder(); render(); }, { dismissFirst: true }) : leave();
    })();
    case 'fileRemove': pull()[parts[0]].splice(Number(parts[1]), 1); return redraw();
  }
}
function redraw() {
  if (!dlg) return;
  if (dlg.kind === 'portalAccount' && state.active === 'agentSchoolAccountForm') return render();
  if (dlg.kind === 'portalFiling' && state.active === 'agentSchoolContractForm') return render();
  ({ portalRelation: renderRelation, portalEntry: renderEntry, portalCustomer: renderCustomer, portalFiling: renderFiling, portalAccount: renderAccount, portalRelationReview: renderReview, portalProductEdit: renderProductEditAgentDialog })[dlg.kind]?.();
}
function viewFile(f) {
  if (!f?.url) return toast('此为样例附件，未附真实原件');
  const url = new URL(f.url, location.href);
  if (!['blob:', 'data:'].includes(url.protocol)) return toast('附件地址不可用');
  // 上传文件只在本地会话有效，不伪装为持久文件服务。
  fetch(url.href).then(r => { if (!r.ok) throw new Error(); window.open(url.href, '_blank', 'noopener'); }).catch(() => toast('本地附件预览已失效，请重新选择文件')); 
}
window.addEventListener('click', ev => {
  const el = ev.target.closest('[data-ap]'); if (!el) return;
  if (!el.dataset.ap.startsWith('accountMore:')) U.closeRowActionMenu?.();
  ev.preventDefault(); ev.stopImmediatePropagation(); tryAction(() => handle(el.dataset.ap));
}, true);
window.addEventListener('change', ev => {
  const el = ev.target;
  if (el.matches('[data-ap-agent]')) { ev.stopImmediatePropagation(); return changeAgent(el.value); }
  if (el.matches('[data-ap-member]')) { ev.stopImmediatePropagation(); return changeMember(el.value); }
  if (el.matches('[data-ap-page]')) { ev.stopImmediatePropagation(); return openPage(el.value); }
  if (el.dataset.cf === 'prodType' && ['agentProducts', 'agentMoralProducts'].includes(state.active)) {
    const filterBox = el.closest('.ch-filters');
    const nextVals = U.read(filterBox || document);
    const badgeCats = ['有源', '无源', '其他'];
    const moralCats = ['二维码点评卡', 'RFID点评卡'];
    const allowedCats = el.value === '智能校徽'
      ? badgeCats
      : (el.value === '德育点评卡' ? moralCats : [...badgeCats, ...moralCats]);
    if (nextVals.category && !allowedCats.includes(nextVals.category)) {
      nextVals.category = '';
    }
    const vals = U.values();
    Object.keys(vals).forEach(k => delete vals[k]);
    Object.assign(vals, nextVals);
    render();
    return;
  }
  if (el.hasAttribute('data-account-review') && dlg?.kind === 'portalAccount') {
    const select = document.querySelector(`[data-cf="review${el.dataset.accountReview}"]`);
    select.value = el.value; pull(); dlg.draft.reviews[Number(el.dataset.accountReview)] = el.value; return;
  }
  if (el.dataset.cf && dlg?.kind.startsWith('portal')) {
    if (dlg.kind === 'portalEntry' && ['r0', 'r1', 'r2'].includes(el.dataset.cf)) return; // 复用运管三级级联。
    pull();
    if (dlg.kind === 'portalAccount') dlg.draft.reviews = [dlg.draft.review0 ?? dlg.draft.reviews[0], dlg.draft.review1 ?? dlg.draft.reviews[1], dlg.draft.review2 ?? dlg.draft.reviews[2]];
    if (el.dataset.cf === 'customerId' && dlg.kind === 'portalFiling') {
      const customer = M.customer.find(x => x.id === el.value);
      dlg.draft.schoolId = customer?.schoolId || '';
      return redraw();
    }
    if (el.dataset.cf === 'customerId' && dlg.kind === 'portalAccount') {
      const customer = M.customer.find(x => x.id === el.value);
      Object.assign(dlg.draft, { customerId: customer?.id || '', schoolId: customer?.schoolId || '', contractId: '', contact: customer?.contact || '', phone: customer?.phone || '' });
      return redraw();
    }
    if (el.dataset.cf === 'schoolId') {
      const s = A.schoolById(el.value), c = A.customerForSchool(el.value);
      if (dlg.kind === 'portalCustomer') dlg.draft.name = s?.name || '';
      if (dlg.kind === 'portalFiling') dlg.draft.name ||= s ? s.name + '服务合同' : '';
      if (dlg.kind === 'portalAccount') Object.assign(dlg.draft, { contractId: '', contact: c?.contact || '', phone: c?.phone || '' });
      return redraw();
    }
    if (el.dataset.cf === 'mode') return redraw();
  }
  if (el.dataset.cset === 'enabledStages' && dlg?.kind === 'portalEntry') { const previous = [...dlg.draft.enabledStages]; pull(); R.Academics.normalizeAcademics(dlg.draft, previous); return renderEntry(); }
  if (el.dataset.apUpload) {
    ev.stopImmediatePropagation(); const target = dlg; pull();
    const selected = [...(el.files || [])], key = el.dataset.apUpload;
    if (key === 'logo') {
      const f = selected[0]; if (!f) return;
      if (!['image/jpeg', 'image/png'].includes(f.type) || f.size > 5 * 1024 * 1024) return error('学校LOGO支持5MB以内 JPG、PNG');
      const reader = new FileReader(); reader.onload = () => { if (dlg !== target) return; dlg.draft.logo = { name: f.name, url: reader.result }; redraw(); }; reader.readAsDataURL(f); return;
    }
    if (!target?.draft?.[key]) return;
    if (target.draft[key].length + selected.length > 5) return error('最多上传5个文件');
    if (selected.some(f => !['image/jpeg', 'image/png', 'application/pdf'].includes(f.type) || f.size > 10 * 1024 * 1024)) return error('支持 JPG、PNG、PDF，单文件不超过10MB');
    target.draft[key].push(...selected.map(f => ({ name: f.name, type: f.type, size: f.size, url: URL.createObjectURL(f) }))); redraw();
  }
}, true);

const agentPages = [['agentSchoolCustomer', '学校客户管理', customersPage], ['agentSchoolContract', '学校合同管理', contractsPage], ['agentSchoolAccount', '学校账号管理', accountsPage], ['agentSchoolAccountDetail', '学校账号详情', accountDetailPage], ['agentSchoolAccountForm', '学校账号', () => dlg?.kind === 'portalAccount' && T.allowed(agentId, memberId, dlg.oldId ? 'SCHOOL_ACCOUNT_UPDATE' : 'SCHOOL_ACCOUNT_CREATE') ? renderAccount() : '<p class="empty">请从学校账号列表进入。</p>'], ['agentProducts', '产品与价格', productsPage], ['agentMoralProducts', '产品与价格', moralProductsPage], ...admin.pages];
agentPages.push(['agentSchoolContractForm', '学校合同', filingFormPage]);
agentPages.push(['agentSchoolContractPermissions', '权限管理', schoolPermissions.render]);
agentPages.forEach(([key, title, view]) => { P[key] = { t: title, type: 'agent-' + key }; CUSTOM['agent-' + key] = () => `<div class="channel-page agent-page" data-channel-page="${key}">${view()}</div>`; });
P.schoolCooperationReview = { t: '学校合作申请', type: 'channel-schoolCooperationReview' };
CUSTOM['channel-schoolCooperationReview'] = () => `<div class="channel-page" data-channel-page="schoolCooperationReview">${relationsPage()}</div>`;
MENU.find(x => x.t === '渠道管理')?.c.push({ k: 'schoolCooperationReview', t: '学校合作申请' });
const opsMenu = clone(MENU), leaf = (k, t) => ({ k, t: t || P[k].t });
const agentMenu = [
  { t: '客户管理', ic: 'user', c: [leaf('agentSchoolCustomer'), leaf('agentSchoolContract'), leaf('agentSchoolAccount'), leaf('simulatLogin')] },
  { t: '智能校徽', ic: 'badge', c: [leaf('statisticsHandle'), leaf('transactionDetails'), leaf('refundTransaction')] },
  leaf('agentProducts'),
  { t: '设备管理', ic: 'device', c: [leaf('agentBadgeDevices'), leaf('agentAttendanceEquipment')] },
  { t: '系统设置', ic: 'setting', c: [leaf('agentPersonalCenter'), leaf('agentRoles'), leaf('agentUsers')] },
];
const saved = { OPS: { tabs: [...state.tabs], active: state.active }, AGENT: { tabs: ['agentSchoolCustomer'], active: 'agentSchoolCustomer' } };
function persistIdentity() {
  try {
    sessionStorage.setItem('zxh-demo-agent', agentId);
    sessionStorage.setItem('zxh-demo-agent-member', memberId);
    sessionStorage.setItem('zxh-demo-portal', portal);
  } catch {}
  C.syncAgentPermissionMirror?.(agentId, memberId);
}
function installMenu() {
  const visible = nodes => nodes.map(node => node.c ? { ...node, c: visible(node.c) } : node).filter(node => node.c ? node.c.length : node.k === 'agentPersonalCenter' || window.ZxhFeatureAccess.canPage(node.k));
  MENU.splice(0, MENU.length, ...clone(portal === 'AGENT' ? visible(agentMenu) : opsMenu)); C.portalMode = portal;
}
function clearDrafts() { closeLayer(); dlg = null; schoolPermissions.clear(); admin.clear(); window.ZxhFinance?.discardDraft?.(); C.clearMoralPkgDraft?.(); U.setDialog(null); const ctx = window.ZxhBase.context; ctx.draft = null; ctx.dirty = false; UX.dirty = false; UX.packageDraft = null; }
function confirmSwitch(title, message, commit) {
  const previousLayer = layer, previousDialog = U.getDialog();
  return U.confirm(title, message, commit, () => {
    closeLayer(); U.setDialog(previousDialog);
    if (previousLayer) { layer = previousLayer; document.body.append(previousLayer); } else render();
  }, { dismissFirst: true });
}
function switchPortal(mode, force = false) {
  if (!['OPS', 'AGENT'].includes(mode) || mode === portal) return;
  if (!force && (UX.dirty || C.hasMoralPkgChanges?.() || dlg?.draft || schoolPermissions.hasDraft() || admin.hasDraft() || window.ZxhBase.context.dirty || layer && window.ZxhFinance?.draft)) return confirmSwitch('切换管理端', '<p>切换后将放弃当前未保存的表单内容，是否继续？</p>', () => switchPortal(mode, true));
  saved[portal] = { tabs: [...state.tabs], active: state.active }; clearDrafts(); portal = mode; installMenu();
  state.tabs = [...saved[mode].tabs]; state.active = saved[mode].active; persistIdentity(); history.replaceState(null, '', '#' + state.active); render();
}
function changeAgent(id, force = false) {
  if (!A.agentById(id)) return;
  if (!force && (UX.dirty || C.hasMoralPkgChanges?.() || dlg?.draft || schoolPermissions.hasDraft() || admin.hasDraft() || layer && window.ZxhFinance?.draft)) return confirmSwitch('切换演示代理商', '<p>切换后将放弃当前未保存内容，是否继续？</p>', () => changeAgent(id, true));
  const isEmbed = new URLSearchParams(location.search).get('embed') === '1';
  const keepKey = isEmbed && isAgentPage(state.active) && !['agentMoralCardPackage', 'agentSchoolAccountDetail', 'agentSchoolAccountForm', 'agentSchoolContractForm', 'agentSchoolContractPermissions', 'schoolConfig'].includes(state.active)
    ? state.active
    : (isEmbed && ['agentMoralCardPackage', 'agentSchoolAccountDetail', 'agentSchoolAccountForm', 'schoolConfig'].includes(state.active) ? 'agentSchoolAccount' : 'agentSchoolCustomer');
  clearDrafts(); agentId = id; memberId = ''; state.tabs = [keepKey]; state.active = keepKey; U.resetQuery(); listState().q = {}; persistIdentity(); render();
}
function changeMember(id, force = false) {
  if (!T.member(agentId, id)) return;
  if (!force && (UX.dirty || C.hasMoralPkgChanges?.() || dlg?.draft || schoolPermissions.hasDraft() || admin.hasDraft() || layer && window.ZxhFinance?.draft)) return confirmSwitch('切换使用人', '<p>将放弃尚未保存的内容，是否继续？</p>', () => changeMember(id, true));
  const isEmbed = new URLSearchParams(location.search).get('embed') === '1';
  const keepKey = isEmbed && isAgentPage(state.active) && state.active !== 'agentMoralCardPackage' ? state.active : (isEmbed && state.active === 'agentMoralCardPackage' ? 'agentSchoolAccount' : 'agentSchoolCustomer');
  clearDrafts(); memberId = id; state.tabs = [keepKey]; state.active = keepKey; U.resetQuery(); listState().q = {}; persistIdentity(); render();
}
const previousPage = pageHTML;
pageHTML = function () {
  if (portal === 'AGENT' && !isAgentPage(state.active) && state.active !== 'schoolConfig') return unavailable();
  if (portal === 'AGENT' && state.active !== 'agentPersonalCenter' && !window.ZxhFeatureAccess.canPage(state.active)) return unavailable();
  return previousPage();
};
const previousRender = render;
render = function () {
  P.schoolAttendanceConfig.parent = portal === 'AGENT' ? 'agentSchoolAccount' : 'schoolManagement';
  if (portal === 'AGENT') {
    const active = normalizeAgentPage(state.active);
    if (active !== state.active) { state.active = active; history.replaceState(null, '', '#' + active); }
    state.tabs = [...new Set(state.tabs.map(normalizeAgentPage))].filter(k => isAgentPage(k) || k === 'schoolConfig');
    if (!isAgentPage(state.active) && state.active !== 'schoolConfig') {
      state.active = 'agentSchoolCustomer'; history.replaceState(null, '', '#' + state.active);
    }
    if (!state.tabs.includes(state.active)) state.tabs.push(state.active);
    installMenu();
  }
  previousRender();
  document.body.classList.toggle('agent-portal', portal === 'AGENT');
  if (portal === 'AGENT' && state.active === 'schoolConfig') {
    const card = document.querySelector('.card'); card?.classList.add('channel-page', 'agent-page', 'ap-activity');
    if (card) card.dataset.channelPage = 'agentSchoolAccount';
  }
  const notificationButton = agentNotifications.header({ enabled: portal === 'AGENT' && !document.body.classList.contains('ch-invite-preview'), agentId, memberId });
  const head = document.querySelector('.hd-r'); if (!head || document.body.classList.contains('ch-invite-preview')) return;
  const toggle = `<div class="ap-portal-switch" role="group" aria-label="管理端切换">${B('运管端', 'switch:OPS', portal === 'OPS')}${B('代理商端', 'switch:AGENT', portal === 'AGENT')}</div>`;
  const originalHeader = head.innerHTML;
  head.innerHTML = toggle + (portal === 'AGENT' ? `<label class="ap-agent-picker"><span>演示代理商</span><select class="sel" data-ap-agent aria-label="演示代理商">${!activeAgent() ? '<option value="" selected disabled>请选择代理商</option>' : ''}${S.agents.filter(a => !a.deleted).map(a => `<option value="${E(a.id)}" ${a.id === agentId ? 'selected' : ''}>${E(a.agentName)}</option>`).join('')}</select></label><label class="ap-member-picker"><span>使用人</span><select class="sel" data-ap-member aria-label="演示使用人"><option value="">${E(activeAgent()?.contactName || '管理员')}（管理员）</option>${S.agentUsers.filter(x => !x.deleted && x.agentId === agentId).map(x => `<option value="${E(x.id)}" ${x.id === memberId ? 'selected' : ''}>${E(x.name)}${x.status === 'DISABLED' ? '（已停用）' : ''}</option>`).join('')}</select></label><select class="sel ap-mobile-page" data-ap-page aria-label="代理商模块">${[...agentPages, ...sharedPages.map(k => [k, P[k].t])].map(([k, t]) => `<option value="${k}" ${(state.active === 'schoolConfig' ? 'agentSchoolAccount' : state.active) === k ? 'selected' : ''}>${t}</option>`).join('')}</select>` : originalHeader);
  head.insertAdjacentHTML('beforeend', `<div class="demo-reset-tools">${demoReset.header()}${notificationButton}</div>`);
  if (portal === 'AGENT') {
    document.querySelector('.fab')?.remove();
    document.querySelectorAll('[data-do],[data-act]').forEach(el => { const action = (el.dataset.do || el.dataset.act || '').split(':')[0], feature = C.business.actionFeature(action); if (feature && !T.allowed(agentId, memberId, feature)) el.remove(); });
    if (state.active === 'schoolConfig') document.querySelectorAll('[data-do="configBack"],[data-act="back"]').forEach(el => { delete el.dataset.do; delete el.dataset.act; el.dataset.ap = 'activityBack'; });
  }
};
const previousOpen = openPage;
window.addEventListener('click', event => {
  if (portal !== 'AGENT' || state.active !== 'agentPersonalCenter' || !admin.hasProfileDraft()) return;
  const tab = event.target.closest('[data-act^="tabgo:"],[data-act^="tabx:"]');
  if (!tab || tab.dataset.act === 'tabgo:agentPersonalCenter' || tab.dataset.act.startsWith('tabx:') && tab.dataset.act !== 'tabx:agentPersonalCenter') return;
  event.preventDefault(); event.stopImmediatePropagation();
  confirmSwitch('放弃未保存修改', '<p>将放弃尚未保存的密码修改，是否继续？</p>', () => { admin.clear(); tab.click(); });
}, true);
openPage = function (key) {
  key = normalizeAgentPage(key);
  if (state.active === 'agentPersonalCenter' && key !== state.active && admin.hasProfileDraft()) {
    return confirmSwitch('放弃未保存修改', '<p>将放弃尚未保存的密码修改，是否继续？</p>', () => { admin.clear(); openPage(key); });
  }
  if (key.startsWith('agent') && isAgentPage(key) && portal !== 'AGENT') switchPortal('AGENT', true);
  if (portal === 'AGENT') {
    if (key === 'schoolManagement') key = 'agentSchoolAccount';
    if (!isAgentPage(key) && key !== 'schoolConfig') return toast('请切换至运管端查看该页面');
    if (key === 'schoolConfig') { try { T.requirePermission(agentId, memberId, 'BADGE_ACTIVITY_VIEW'); A.activityAccess(agentId, UX.school); } catch (ex) { return toast(ex.message); } }
  }
  const result = previousOpen(key); if (P[key]) history.replaceState(null, '', '#' + state.active); return result;
};
const oldConfig = CUSTOM.schoolConfig;
CUSTOM.schoolConfig = function (...args) {
  if (portal !== 'AGENT') return oldConfig(...args);
  try { T.requirePermission(agentId, memberId, 'BADGE_ACTIVITY_VIEW'); A.activityAccess(agentId, UX.school); } catch (ex) { return `<div class="channel-page agent-page"><h3>无法配置校徽活动</h3><p>${E(ex.message)}</p>${B('返回学校账号', 'activityBack')}</div>`; }
  // 原布局管理器需要直接读取card下的返回栏和表单，保持原DOM层级。
  const box = document.createElement('div'); box.innerHTML = oldConfig(...args);
  if (!T.allowed(agentId, memberId, 'BADGE_ACTIVITY_UPDATE')) {
    box.querySelectorAll('.frm input,.frm select,.frm textarea').forEach(el => { el.disabled = true; });
    box.querySelectorAll('.frm [data-switch]').forEach(el => { el.disabled = true; el.setAttribute('aria-disabled', 'true'); });
    box.querySelectorAll('[contenteditable]').forEach(el => el.setAttribute('contenteditable', 'false'));
    box.querySelectorAll('[data-media-remove-video],.rte .bar').forEach(el => el.remove());
  }
  if (!['BADGE_ACTIVITY_UPDATE', 'BADGE_PACKAGE_CREATE', 'BADGE_PACKAGE_UPDATE', 'BADGE_PACKAGE_DELETE'].some(id => T.allowed(agentId, memberId, id))) box.querySelectorAll('[data-do="configSave"]').forEach(el => el.remove());
  return box.innerHTML;
};
// 复用原活动、套餐和文件处理，同时在实际保存前重新核验当前代理及价格权限。
const oldConfigSave = configSave;
configSave = function () {
  if (portal === 'AGENT') {
    try {
      T.requirePermission(agentId, memberId, 'BADGE_ACTIVITY_VIEW');
      A.activityAccess(agentId, UX.school);
      for (const [i, p] of (UX.configDraft?.packages || []).entries()) { const reason = C.packageProblem(p, i); if (reason) throw new Error(reason); }
    } catch (ex) { return error(ex.message); }
  }
  return oldConfigSave();
};
const oldPackageDelete = packageDelete;
packageDelete = function (...args) { if (portal === 'AGENT') { try { T.requirePermission(agentId, memberId, 'BADGE_PACKAGE_DELETE'); A.activityAccess(agentId, UX.school); } catch (ex) { return error(ex.message); } } return oldPackageDelete(...args); };
const oldPackageDialog = packageDialog;
packageDialog = function (...args) { if (portal === 'AGENT') { try { T.requirePermission(agentId, memberId, args[0] == null ? 'BADGE_PACKAGE_CREATE' : 'BADGE_PACKAGE_UPDATE'); A.activityAccess(agentId, UX.school); } catch (ex) { return error(ex.message); } } return oldPackageDialog(...args); };
const oldPackageSave = savePackage;
savePackage = function (...args) { if (portal === 'AGENT') { try { T.requirePermission(agentId, memberId, UX.packageIndex == null ? 'BADGE_PACKAGE_CREATE' : 'BADGE_PACKAGE_UPDATE'); A.activityAccess(agentId, UX.school); } catch (ex) { return error(ex.message); } } return oldPackageSave(...args); };
function route() {
  const key = normalizeAgentPage(decodeURIComponent(location.hash.slice(1)));
  if (portal === 'AGENT' && key === 'invoiceManagement') return openPage('agentSchoolCustomer');
  if (isAgentPage(key) && (key.startsWith('agent') || portal === 'AGENT')) { if (portal !== 'AGENT') switchPortal('AGENT', true); openPage(key); }
  else if (key === 'schoolCooperationReview' || key === 'opsIndicators') { if (portal !== 'OPS') switchPortal('OPS', true); openPage(key); }
}
window.addEventListener('hashchange', route);
if (location.hash.slice(1).startsWith('agent') && isAgentPage(decodeURIComponent(location.hash.slice(1)))) { portal = 'AGENT'; state.tabs = [location.hash.slice(1)]; state.active = location.hash.slice(1); }
else {
  let lastPortal = 'OPS'; try { lastPortal = sessionStorage.getItem('zxh-demo-portal') || 'OPS'; } catch {}
  if (lastPortal === 'AGENT' && (!location.hash || location.hash === '#schoolConfig' || location.hash === '#invoiceManagement' || sharedPages.includes(location.hash.slice(1)) || nestedPages.includes(location.hash.slice(1)))) {
    const key = sharedPages.includes(location.hash.slice(1)) ? location.hash.slice(1) : location.hash === '#invoiceManagement' ? 'agentSchoolCustomer' : 'agentSchoolAccount';
    portal = 'AGENT'; state.tabs = [key]; state.active = key; history.replaceState(null, '', '#' + key);
  }
}
installMenu();
persistIdentity();
C.persist?.();
const entryCustomerRepair = await Continuity.repairEntryCustomers();
if (!entryCustomerRepair.ok) toast(entryCustomerRepair.message || '学校客户资料补齐失败，请刷新后重试');
window.ZxhAgentPortal = { get mode() { return portal; }, get agentId() { return agentId; }, get memberId() { return memberId; }, switchPortal, changeAgent, changeMember };
route(); render();
try { if (sessionStorage.getItem('zxh-demo-reset-success')) { sessionStorage.removeItem('zxh-demo-reset-success'); toast('测试数据已清除，已恢复初始演示数据'); } } catch {}
if (new URLSearchParams(location.search).get('demoReset') === '1') {
  const target = new URL(location.href); target.searchParams.delete('demoReset'); history.replaceState(null, '', target);
  demoReset.open();
}

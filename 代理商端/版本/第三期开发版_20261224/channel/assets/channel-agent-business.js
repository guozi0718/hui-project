import { Channel as C, S, M, Rules as R, stamp, day } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import * as T from './channel-agent-team.js?v=20261123-contract-pages-permissions';

export const sharedPages = ['simulatLogin', 'statisticsHandle', 'transactionDetails', 'refundTransaction'];
export const nestedPages = ['transactionDetailsView', 'orderDetails', 'schoolAttendanceConfig', 'agentMoralCardPackage'];
const pageFeature = { simulatLogin: 'SIMULATE_LOGIN', statisticsHandle: 'BADGE_STATS_VIEW', transactionDetails: 'BADGE_RECORD_VIEW',
  transactionDetailsView: 'BADGE_RECORD_VIEW', orderDetails: 'BADGE_STATS_VIEW', refundTransaction: 'REFUND_FLOW_VIEW',
  refundOrder: 'REFUND_FLOW_VIEW', payOrder: 'BADGE_RECORD_VIEW',
  agentBadgeDevices: 'BADGE_DEVICE_VIEW', agentAttendanceEquipment: 'ATTENDANCE_DEVICE_VIEW', agentRoles: 'TEAM_ROLE_VIEW', agentUsers: 'TEAM_ACCOUNT_VIEW',
  agentSchoolCustomer: 'SCHOOL_VIEW', agentSchoolContract: 'SCHOOL_CONTRACT_VIEW', agentSchoolContractPermissions: 'SCHOOL_CONTRACT_PERMISSION_VIEW', agentSchoolAccount: 'SCHOOL_ACCOUNT_VIEW', agentSchoolAccountDetail: 'SCHOOL_ACCOUNT_VIEW', agentSchoolAccountForm: 'SCHOOL_ACCOUNT_VIEW', agentSchoolContractForm: 'SCHOOL_CONTRACT_VIEW', agentProducts: 'PRODUCT_PRICE_VIEW', agentMoralProducts: 'MC_PRICE_VIEW', schoolConfig: 'BADGE_ACTIVITY_VIEW', agentMoralCardPackage: 'SCHOOL_MORAL_CARD_PKG' };
export function installBusiness({ mode, agentId, userId }) {
  const isAgent = () => mode() === 'AGENT';
  const has = feature => T.allowed(agentId(), userId(), feature);
  const canSchool = index => T.canSchool(agentId(), userId(), index);
  const originalCanSchool = window.ZxhDataAccess.canSchool, originalRegulatory = window.ZxhDataAccess.canRegulatory;
  window.ZxhDataAccess.canSchool = index => isAgent() ? canSchool(index) : originalCanSchool(index);
  window.ZxhDataAccess.canRegulatory = index => isAgent() ? false : originalRegulatory(index);
  const originalPage = window.ZxhFeatureAccess.canPage, originalAction = window.ZxhFeatureAccess.canAction;
  window.ZxhFeatureAccess.canPage = key => !isAgent() ? originalPage(key) : key === 'schoolAttendanceConfig'
    ? has('SCHOOL_ACCOUNT_ATTENDANCE') && UX.origin?.page === 'schoolManagement' && canSchool(UX.origin.index)
    : pageFeature[key] ? has(pageFeature[key]) : key.startsWith('agent') || key === 'schoolConfig' ? has('SCHOOL_VIEW') : false;
  const exportFeature = () => ({ statisticsHandle: 'BADGE_STATS_EXPORT', orderDetails: 'BADGE_STATS_EXPORT', transactionDetails: 'BADGE_RECORD_EXPORT', transactionDetailsView: 'BADGE_RECORD_EXPORT', refundTransaction: 'REFUND_FLOW_EXPORT' })[state.active];
  const actionFeature = key => ({ packageNew: 'BADGE_PACKAGE_CREATE', packageEdit: 'BADGE_PACKAGE_UPDATE', packageDelete: 'BADGE_PACKAGE_DELETE', numberEdit: 'BADGE_ACTIVITY_UPDATE', photoEdit: 'BADGE_ACTIVITY_UPDATE', rich: 'BADGE_ACTIVITY_UPDATE' })[key] || (['export', 'exportTable'].includes(key) ? exportFeature() : null);
  const previousAction = action;
  action = function (key, ...args) {
    const feature = actionFeature(String(key).split(':')[0]);
    if (isAgent() && feature && !has(feature)) return error('当前账号或公司合同未授权此功能');
    return previousAction(key, ...args);
  };
  window.ZxhFeatureAccess.canAction = key => !isAgent() ? originalAction(key) :
    actionFeature(key) ? has(actionFeature(key)) : ['refundOrder'].includes(key) ? has('BADGE_REFUND_APPLY') && has('BADGE_RECORD_VIEW') :
      ['confirmOrder', 'ship', 'productionExport', 'productionDownload', 'cancelOrder', 'activatedRefund'].includes(key) ? false : has('SCHOOL_VIEW');
  const originalLogin = simulateLogin;
  simulateLogin = function () {
    if (!isAgent()) return originalLogin();
    if (!has('SIMULATE_LOGIN')) return error('当前账号未授权模拟登录');
    const username = String(vals(document).loginName || '').trim();
    const targets = [...M.school, ...M.regulatory].filter(x => !x.deleted && String(x.username || '').trim().toLowerCase() === username.toLowerCase());
    const index = targets.length === 1 ? M.school.indexOf(targets[0]) : -1;
    if (!username) return error('请输入学校用户名');
    if (targets.length > 1) return error('账号不唯一，请联系管理员核对');
    if (index < 0 || !canSchool(index)) return error('账号不存在或不属于本代理合作学校');
    const reason = C.accountBlock(M.school[index]); if (reason) return error(reason);
    return originalLogin();
  };
  const finance = window.ZxhFinance;
  C.invoiceProblem = () => isAgent() ? '发票业务由运管端统一处理' : '';
  C.invoiceContext = () => ({});
  const actor = window.ZxhSupplement.actor, operator = actor.name;
  Object.defineProperty(actor, 'name', { configurable: true, get: () => isAgent() ? T.member(agentId(), userId())?.name || '代理商' : operator });
  C.afterBusinessMutation = (action, object, detail) => {
    if (isAgent()) {
      const agent = S.agents.find(x => x.id === agentId()); C.logAgent(agent, action, `${object}；${detail}`);
      agent.logs[0].operator = T.member(agentId(), userId())?.name || agent.agentName;
    }
    queueMicrotask(() => { syncFinanceOrders(); C.persist?.(); });
  };
  // 办理统计仅供代理查看，生产处理和生产资料导出均由运管操作。
  const statsReadOnlyMessage = '办理统计仅支持查看，确认下单、生产明细导出及发货由运管端统一处理';
  for (const [name, original] of [['confirmBatch', confirmBatch], ['saveBatch', saveBatch], ['shipping', shipping], ['saveShip', saveShip],
    ['exportProduction', exportProduction], ['productionDownload', productionDownload]]) {
    const guarded = (...args) => isAgent() ? error(statsReadOnlyMessage) : original(...args);
    if (name === 'confirmBatch') confirmBatch = guarded;
    if (name === 'saveBatch') saveBatch = guarded;
    if (name === 'shipping') shipping = guarded;
    if (name === 'saveShip') saveShip = guarded;
    if (name === 'exportProduction') exportProduction = guarded;
    if (name === 'productionDownload') productionDownload = guarded;
  }
  const statsWriteActions = new Set(['batchConfirm', 'batchSave', 'ship', 'shipSave', 'trackQuery', 'productionExport', 'productionDownload']);
  window.addEventListener('click', event => {
    if (!isAgent()) return;
    const action = event.target.closest('[data-do]')?.dataset.do?.split(':')[0];
    if (!statsWriteActions.has(action)) return;
    event.preventDefault(); event.stopImmediatePropagation(); error(statsReadOnlyMessage);
  }, true);
  const oldStats = statsHTML;
  statsHTML = function (...args) {
    const html = oldStats(...args);
    if (!isAgent()) return html;
    const box = document.createElement('div'); box.innerHTML = html;
    box.querySelectorAll('[data-do]').forEach(el => {
      if (statsWriteActions.has(el.dataset.do.split(':')[0])) el.remove();
    });
    if (state.tabIdx.statisticsHandle === 2) box.querySelector('.info')?.remove();
    return box.innerHTML;
  };
  window.addEventListener('click', event => {
    if (!isAgent()) return;
    const element = event.target.closest('[data-do],[data-act]');
    const action = (element?.dataset.do || element?.dataset.act || '').split(':')[0], feature = actionFeature(action);
    if (feature && !has(feature)) { event.preventDefault(); event.stopImmediatePropagation(); error('当前账号或公司合同未授权此功能'); }
  }, true);
  C.business = { sharedPages, nestedPages, pageFeature, has, canSchool, isAgent, finance, actionFeature };
}

export function seedBusiness() {
  if (S.portalMigrations.includes('agent-business-demo-20261110')) return;
  const account = C.accountFor('school-caihe-second'), index = M.school.indexOf(account);
  if (account && typeof orders !== 'undefined' && orders.length) {
    const template = orders.find(o => o.badges?.length && o.snapshot);
    if (template) for (let n = 0; n < 4; n++) {
      const id = 'SS20261110000090' + String(n).padStart(2, '0');
      if (orders.some(o => o.id === id)) continue;
      const item = structuredClone(template), created = day() + ' 09:' + String(n * 10).padStart(2, '0') + ':00';
      Object.assign(item, { id, school: index, schoolAccountId: account.id, masterSchoolId: account.masterSchoolId,
        agentId: 'agent-hangzhou-approved-demo', academicYear: Number(day().slice(0, 4)), studentId: 'DEMO-CAIHE-' + n,
        student: ['陈晨', '林悦', '周子航', '沈可欣'][n], parent: ['陈家长', '林家长', '周家长', '沈家长'][n],
        parentPhone: '1380000770' + n, phone: '1380000770' + n, status: n === 3 ? '已完成' : '待生产', recordStatus: n === 3 ? '已完成' : '待生产',
        recordStatusAnchor: n === 3 ? '已完成' : '待生产', paymentStatus: '已完成', created, paymentTime: created,
        batch: '', tracking: '', channelTransactionId: 'WX-CAIHE-DEMO-' + n, paidCents: 11800, events: [],
        paymentCallback: { demo: true }, cancelTime: '', refundTime: '', freeQuotaReleased: false });
      const grade = account.grades.find(x => x.available !== false) || account.grades[0];
      if (grade) { item.gradeId = grade.id; item.grade = grade.name; }
      item.cls = '1班'; item.classId = 'DEMO-CAIHE-CLASS-1'; item.entryYear = Number(day().slice(0, 4));
      const classes = window.ZxhPhase4?.classes;
      if (classes && !classes.some(x => x.id === item.classId)) classes.push({ id: item.classId, school: index, gradeId: item.gradeId, name: '1班', number: 1, on: true, deleted: false });
      item.badges = [{ ...structuredClone(template.badges[0]), id: 'XH-CAIHE-DEMO-' + n, epc: 'CA1E' + String(n).padStart(20, '0'),
        price: 118, gift: false, refund: false, recovered: false, disabled: false, blacklisted: false, activated: false }];
      item.snapshot = { ...item.snapshot, student: item.student, schoolName: account.name, academicYear: item.academicYear, gradeId: item.gradeId, classId: item.classId,
        entryYear: item.entryYear, gradeName: item.grade, className: '1班', style: 'K3 智能校徽', badges: structuredClone(item.badges) };
      orders.push(item);
      const relations = window.ZxhPhase4?.relations;
      if (relations && !relations.some(x => x.school === index && x.studentId === item.studentId)) relations.push({ school: index, studentId: item.studentId, name: item.student, year: item.academicYear, gradeId: item.gradeId, classId: item.classId, state: '在读' });
    }
    const years = window.ZxhPhase4?.schoolYears;
    if (years) years[index] ||= [Number(day().slice(0, 4))];
  }
  syncFinanceOrders();
  if (account && typeof orders !== 'undefined') {
    const order = orders.find(x => x.id === 'SS2026111000009003');
    if (order && !window.ZxhRefunds.records.some(x => x.id === 'RO2026111000009003')) {
      const result = window.ZxhRefunds.addRecord({ id: 'RO2026111000009003', orderId: order.id, badgeIds: order.badges.map(x => x.id),
        amount: 11800, state: '退款中', type: '运管全额', operator: '李服务', flowId: 'RT2026111000009003', created: day() + ' 10:00:00' });
      if (result.ok) { result.record.flowState = '退款中'; result.record.note = '演示学校退款申请'; }
    }
    const equipmentRows = dataFor('attendanceEquipment');
    if (!equipmentRows.some(row => String(row[1]).includes(account.id))) equipmentRows.push([account.region, esc(account.name) + '（' + account.id + '）', '学校门口', 3, 2]);
  }
  syncFinanceOrders();
  S.portalMigrations.push('agent-business-demo-20261110');
}
export function syncFinanceOrders() {
  const finance = window.ZxhFinance; if (!finance || typeof orders === 'undefined') return;
  for (const row of finance.orderRows) {
    const order = orders.find(x => x.id === row.id);
    if (order) {
      row.source = order;
      Object.defineProperty(row, 'paid', { configurable: true, enumerable: true, get: () => row.source.paidCents ?? Math.round(row.source.snapshot.badges.reduce((sum, b) => sum + b.price, 0) * 100) });
    }
  }
  for (const order of orders) if (!finance.orderRows.some(x => x.id === order.id)) {
    const row = { id: order.id, school: SCH[order.school], student: order.student, created: order.created, source: order, refunds: [] };
    Object.defineProperty(row, 'paid', { configurable: true, enumerable: true, get: () => row.source.paidCents ?? Math.round(row.source.snapshot.badges.reduce((sum, b) => sum + b.price, 0) * 100) });
    finance.orderRows.push(row);
  }
  // 开票金额继续扣除已申请退款（包括退款中），不能只扣成功退款。
  for (const refund of window.ZxhRefunds?.records || []) {
    const row = finance.orderRows.find(x => x.id === refund.orderId);
    if (!row) continue;
    const existing = row.refunds.find(x => x.id === refund.id), next = { id: refund.id, amount: refund.amount, state: refund.state, created: refund.created };
    if (existing) Object.assign(existing, next); else row.refunds.push(next);
  }
}

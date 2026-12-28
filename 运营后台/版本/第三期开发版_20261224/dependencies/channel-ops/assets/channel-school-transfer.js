import { Channel as C, S, M, Rules as R, day, stamp, uid } from './channel-store.js?v=20261123-customer-owner-filter-r2';
import { accessFor, schoolContracts, closeOtherRelations, saveFiling } from './channel-agent-service.js?v=20261123-contract-pages-permissions';

const schoolById = id => S.schools.find(x => x.id === id && !x.deleted);
const agentById = id => S.agents.find(x => x.id === id && !x.deleted);
const accountFor = id => C.accountFor(id);
const customerFor = (school, account) => account?.customerId
  ? M.customer.find(x => x.id === account.customerId && !x.deleted)
  : M.customer.find(x => x.schoolId === school.id && x.type === '学校客户' && x.agentId === school.currentAgentId && !x.deleted);
const contractState = contract => R.Contract.getContractState({ status: contract.status || 'ACTIVE', startDate: contract.start, endDate: contract.end }, day()).code;
const clean = value => String(value ?? '').trim();
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;

export function transferFilingProblem(draft) {
  if (!draft) return '请补全接手合同';
  const name = clean(draft.name);
  if (name.length < 2 || name.length > 100) return '合同名称须为2–100字';
  if (!['PAID', 'TRIAL', 'GIFT'].includes(draft.type)) return '请选择合同类型';
  if (!validDate(draft.startDate) || !validDate(draft.endDate) || draft.startDate > draft.endDate) return '请选择正确的合同起止日期';
  if (draft.startDate > day() || draft.endDate < day()) return '接手合同须在变更当天有效';
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(String(draft.amount))) return '合同金额须为0至99999999.99万元，最多两位小数';
  if (clean(draft.remark).length > 200) return '备注最多200字';
  if (!Array.from({ length: 6 }, (_, i) => `还剩${i + 1}个月`).includes(draft.notice)) return '请选择合同到期提醒时间';
  if (!Array.isArray(draft.people) || draft.people.length < 1 || draft.people.length > 3) return '请填写1至3组预警接收人';
  if (!draft.people.every(p => clean(p.name).length >= 1 && clean(p.name).length <= 15 && /^1\d{10}$/.test(clean(p.phone)))) return '请填写15字以内的销售跟进人及正确的提醒手机号';
  return '';
}

export function eligibleTransferContracts(schoolId, newAgentId) {
  const school = schoolById(schoolId), account = accountFor(schoolId);
  if (!school || !account) return [];
  const customer = customerFor(school, account);
  if (!customer || customer.type !== '学校客户' || customer.schoolId !== school.id) return [];
  const region = [school.province, school.city, school.district].join(' ');
  return schoolContracts(newAgentId, school.id, customer.id).filter(contract => {
    const raw = M.contract.find(x => x.id === contract.id && !x.deleted);
    return raw && contractState(raw) === 'ACTIVE' && window.ZxhRegions.allows(raw, region);
  });
}

export function transferProblem({ schoolId, oldAgentId, newAgentId, contractId = '', contractMode = 'existing', filingDraft = null, accountId = '', accountContractId = '', contact = '', phone = '' }) {
  if (C.portalMode === 'AGENT') return '只有运管端可以变更合作代理商';
  const school = schoolById(schoolId), oldAgent = agentById(oldAgentId), next = agentById(newAgentId);
  const route = accountFor(schoolId) ? 'schoolManagement' : 'customerManagement';
  if (window.ZxhFeatureAccess?.canPage?.(route) === false) return '当前账号无权变更合作代理商';
  if (!school || !school.currentAgentId || !oldAgent) return '学校当前没有有效的原合作代理商，请刷新后核对';
  if (school.currentAgentId !== oldAgentId) return '学校合作代理商已发生变化，请重新打开详情';
  if (school.status !== '启用') return '学校已停用，暂不能变更合作代理商';
  if (!next || next.id === oldAgentId) return '请选择其他可用代理商';
  if (!C.agentState(next).canLogin || !accessFor(next.id).canApplyRelationship) return '接手代理商当前不可用或未获学校合作权限';
  if (!clean(contact) || clean(contact).length > 30) return '客户负责人须为1–30字';
  if (!/^(1\d{10}|0\d{2,3}-?\d{7,8}(-\d{1,6})?)$/.test(clean(phone))) return '请填写正确的客户联系方式（手机号或办公电话）';
  const account = accountFor(schoolId);
  if ((account?.id || '') !== accountId || (account?.contractId || '') !== accountContractId) return '学校账号或合同已变化，请重新打开详情';
  const customers = M.customer.filter(x => !x.deleted && x.schoolId === school.id && x.type === '学校客户');
  if (customers.some(x => x.agentId && x.agentId !== oldAgentId)) return '学校客户归属与当前合作代理商不一致，请先核对';
  if (account) {
    const customer = customerFor(school, account);
    // 早期学校账号没有独立 agentId，归属由学校和客户确定；有值时仍须一致。
    if (!customer || customer.agentId !== oldAgentId || account.agentId && account.agentId !== oldAgentId) return '学校账号与客户归属不一致，请先核对';
    if (contractMode === 'new') {
      if (!accessFor(next.id).canManageContracts) return '接手代理商当前未获学校合同维护权限';
      const problem = transferFilingProblem(filingDraft); if (problem) return problem;
    } else if (!contractId || !eligibleTransferContracts(school.id, next.id).some(x => x.id === contractId)) return '请选择接手后可用的本校合同，或补全接手代理签约合同';
  }
  return '';
}

export async function transferSchool(draft) {
  const choice = structuredClone(draft);
  return C.withLatest(() => {
    const problem = transferProblem(choice);
    if (problem) return { ok: false, message: problem };
    const school = schoolById(choice.schoolId), oldAgent = agentById(choice.oldAgentId), next = agentById(choice.newAgentId);
    const account = accountFor(school.id), previousContractId = account?.contractId || '';
    const customers = M.customer.filter(x => !x.deleted && x.schoolId === school.id && x.type === '学校客户' && x.agentId === oldAgent.id);
    const changedAt = stamp(), operator = window.ZxhServiceSettings?.personalName || '演示运营';
    Object.assign(school, { currentAgentId: next.id, currentAgent: next.agentName, channelRelation: '代理',
      ownershipConfirmedAt: changedAt, ownershipConfirmedBy: operator, ownershipSource: 'OPS_AGENT_TRANSFER',
      referenced: true, updatedAt: changedAt });
    customers.forEach(customer => Object.assign(customer, { agentId: next.id, channelType: 'AGENT', contact: clean(choice.contact), phone: clean(choice.phone) }));
    const filing = account && choice.contractMode === 'new' ? saveFiling(next.id, { ...choice.filingDraft, schoolId: school.id }, operator) : null;
    const contract = account ? M.contract.find(x => x.id === (filing?.id || choice.contractId) && !x.deleted) : null;
    if (account) Object.assign(account, { agentId: next.id, contractId: contract.id, contract: M.contract.indexOf(contract) });
    const obsolete = M.contract.filter(item => !item.deleted && item.recordType === 'SCHOOL_FILING' && item.schoolId === school.id && item.agentId === oldAgent.id);
    obsolete.forEach(item => {
      item.status = 'VOID'; item.voidedAt = changedAt;
      const filing = S.filings.find(row => row.id === item.id);
      if (filing) Object.assign(filing, { status: 'VOID', voidedAt: changedAt });
    });
    const accountIndex = account ? M.school.indexOf(account) : -1;
    const config = accountIndex >= 0 ? schoolConfigs[accountIndex] : null;
    if (config) { config.enabled = false; config.revision = Number(config.revision || 0) + 1; }
    // 同步关闭该校「德育点评卡办理」功能开关并递增版本号，使旧代理商提交拦截、新代理商默认关闭
    if (account) {
      try {
        const mcKey = 'zxh_phase2_moral_card_packages_v3';
        const mcStore = JSON.parse(localStorage.getItem(mcKey) || '{}') || {};
        const prevMc = mcStore[`SCHOOL:${account.id}`]
          || mcStore[`SCHOOL_MASTER:${school.id}`]
          || (account.name ? mcStore[`SCHOOL_NAME:${account.name}`] : null)
          || mcStore[`AGENT_SCHOOL:${oldAgent.id}:${account.id}`]
          || null;
        const nextRev = Number(prevMc?.revision || 0) + 1;
        const nextMc = {
          ...(prevMc ? structuredClone(prevMc) : {
            schemaV: 8,
            paidDefault: 500,
            paidMin: 300,
            paidMax: 100000,
            startDay: 1,
            endDay: 31,
            packages: [],
          }),
          ownerKey: `SCHOOL:${account.id}`,
          ownerType: 'SCHOOL',
          ownerId: account.id,
          masterSchoolId: school.id,
          ownerName: account.name || school.name,
          agentId: next.id,
          agentName: next.agentName,
          enabled: false,
          revision: nextRev,
          updatedAt: changedAt,
        };
        delete mcStore[`AGENT_SCHOOL:${oldAgent.id}:${account.id}`];
        mcStore[`SCHOOL:${account.id}`] = nextMc;
        if (account.name) mcStore[`SCHOOL_NAME:${account.name}`] = structuredClone(nextMc);
        mcStore[`SCHOOL_MASTER:${school.id}`] = structuredClone(nextMc);
        mcStore[`AGENT_SCHOOL:${next.id}:${account.id}`] = structuredClone(nextMc);
        localStorage.setItem(mcKey, JSON.stringify(mcStore));
      } catch {}
    }
    closeOtherRelations(school.id);
    const record = { id: uid('school-transfer'), schoolId: school.id, schoolName: school.name,
      oldAgentId: oldAgent.id, oldAgentName: oldAgent.agentName, newAgentId: next.id, newAgentName: next.agentName,
      accountId: account?.id || '', oldContractId: previousContractId, newContractId: contract?.id || '',
      operatedAt: changedAt, operator };
    (school.transferHistory ||= []).unshift(record);
    C.logAgent(oldAgent, '合作学校转出', `${school.name} → ${next.agentName}`, operator);
    C.logAgent(next, '合作学校接手', `${school.name} ← ${oldAgent.agentName}`, operator);
    return { ok: true, record };
  });
}
